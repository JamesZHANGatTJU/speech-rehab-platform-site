// Web Audio engine for pure/warble tones, accurate RMS SNR mixing, and pitch-contour extraction.
function createAudiometryAudio() {
  let ctx = null;
  const bufferCache = new Map();
  const stretchedCache = new Map();
  const activeStops = new Set();

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error("当前浏览器不支持 Web Audio API。");
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      return ctx.resume().then(() => ctx);
    }
    return Promise.resolve(ctx);
  }

  function stopAll() {
    for (const stop of [...activeStops]) {
      try { stop(); } catch { /* ignore */ }
    }
    activeStops.clear();
  }

  function registerStop(fn) {
    activeStops.add(fn);
    return () => {
      activeStops.delete(fn);
      fn();
    };
  }

  async function playPureTone({freqHz, dbFs, ear = "both", warble = false, durationSec = 1.0}) {
    stopAll();
    const audioCtx = await ensureContext();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqHz, now);

    let lfo = null;
    if (warble) {
      lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      lfo.type = "sine";
      lfo.frequency.setValueAtTime(5, now);
      lfoGain.gain.setValueAtTime(freqHz * 0.05, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
    }

    const amp = Math.min(0.88, Math.max(0.0005, Math.pow(10, dbFs / 20)));
    const gain = audioCtx.createGain();
    const fade = 0.025;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(amp, now + fade);
    gain.gain.setValueAtTime(amp, now + Math.max(fade, durationSec - fade));
    gain.gain.linearRampToValueAtTime(0.0001, now + durationSec);

    const panner = audioCtx.createStereoPanner();
    panner.pan.setValueAtTime(ear === "left" ? -1 : ear === "right" ? 1 : 0, now);

    osc.connect(gain);
    gain.connect(panner);
    panner.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.01);
    if (lfo) lfo.stop(now + durationSec + 0.01);

    return new Promise(resolve => {
      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        activeStops.delete(abortStop);
        try { osc.disconnect(); gain.disconnect(); panner.disconnect(); } catch { /* ignore */ }
        resolve();
      };
      const abortStop = () => {
        try {
          const t = audioCtx.currentTime;
          gain.gain.cancelScheduledValues(t);
          gain.gain.setValueAtTime(gain.gain.value, t);
          gain.gain.linearRampToValueAtTime(0.0001, t + 0.02);
          osc.stop(t + 0.025);
          if (lfo) lfo.stop(t + 0.025);
        } catch { /* ignore */ }
        cleanup();
      };
      activeStops.add(abortStop);
      osc.onended = cleanup;
    });
  }

  function activeSegmentRms(channel) {
    const step = 240;
    const frameRms = [];
    let peak = 0;
    for (let i = 0; i < channel.length; i += step) {
      const end = Math.min(channel.length, i + step);
      let sum = 0;
      for (let j = i; j < end; j++) sum += channel[j] * channel[j];
      const rms = Math.sqrt(sum / Math.max(1, end - i));
      frameRms.push(rms);
      if (rms > peak) peak = rms;
    }
    const gate = Math.max(0.003, peak * 0.12);
    let activeSum = 0, count = 0;
    for (const r of frameRms) {
      if (r >= gate) {
        activeSum += r * r;
        count++;
      }
    }
    if (count > 0) return Math.sqrt(activeSum / count);
    let total = 0;
    for (let i = 0; i < channel.length; i++) total += channel[i] * channel[i];
    return Math.sqrt(total / Math.max(1, channel.length));
  }

  async function loadBuffer(url) {
    if (bufferCache.has(url)) return bufferCache.get(url);
    const audioCtx = await ensureContext();
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`音频加载失败 (${resp.status})`);
    const raw = await resp.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(raw);
    const rms = activeSegmentRms(decoded.getChannelData(0));
    const entry = {buffer: decoded, rms: Math.max(0.005, rms), url};
    bufferCache.set(url, entry);
    return entry;
  }

  // WSOLA pitch-preserving time-stretch so slow mode (e.g. 0.75x) keeps natural F0 and Mandarin tones intact.
  function wsolaTimeStretch(audioCtx, srcBuffer, rate) {
    const clampedRate = Math.min(1.5, Math.max(0.5, rate));
    if (Math.abs(clampedRate - 1.0) < 0.01) return srcBuffer;
    const sr = srcBuffer.sampleRate;
    const input = srcBuffer.getChannelData(0);
    if (input.length < sr * 0.08) return srcBuffer;

    const winLen = Math.round(0.036 * sr) & ~1;
    const ha = winLen >> 1; // 50% overlap synthesis hop (18ms)
    const hsNom = ha * clampedRate;
    const search = Math.round(0.015 * sr);

    const hann = new Float32Array(winLen);
    for (let i = 0; i < winLen; i++) {
      hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / winLen));
    }

    const outLen = Math.max(winLen + 1, Math.ceil(input.length / clampedRate) + winLen);
    const out = new Float32Array(outLen);
    const norm = new Float32Array(outLen);

    // Seed first window directly
    for (let i = 0; i < winLen && i < input.length; i++) {
      out[i] += input[i] * hann[i];
      norm[i] += hann[i];
    }

    let inPos = 0;
    let outPos = ha;
    let stepIdx = 1;
    while (outPos + winLen < outLen) {
      const targetPos = Math.round(stepIdx * hsNom);
      if (targetPos + winLen >= input.length) break;

      const prevRef = inPos + ha;
      const minOff = Math.max(0, targetPos - search);
      const maxOff = Math.min(input.length - winLen - 1, targetPos + search);
      let bestPos = targetPos;
      if (prevRef + ha < input.length && maxOff > minOff) {
        let bestCorr = -Infinity;
        for (let cand = minOff; cand <= maxOff; cand += 2) {
          let num = 0, d1 = 0, d2 = 0;
          for (let j = 0; j < ha; j += 2) {
            const a = input[prevRef + j];
            const b = input[cand + j];
            num += a * b; d1 += a * a; d2 += b * b;
          }
          const score = d1 > 1e-8 && d2 > 1e-8 ? num / Math.sqrt(d1 * d2) : 0;
          if (score > bestCorr) {
            bestCorr = score;
            bestPos = cand;
          }
        }
      }

      for (let i = 0; i < winLen; i++) {
        out[outPos + i] += input[bestPos + i] * hann[i];
        norm[outPos + i] += hann[i];
      }
      inPos = bestPos;
      outPos += ha;
      stepIdx++;
    }

    const validLen = Math.min(outLen, outPos + ha);
    const result = audioCtx.createBuffer(1, validLen, sr);
    const dest = result.getChannelData(0);
    for (let i = 0; i < validLen; i++) {
      const val = norm[i] > 1e-4 ? out[i] / norm[i] : out[i];
      dest[i] = Math.max(-0.98, Math.min(0.98, val));
    }
    return result;
  }

  async function loadPlaybackEntry(audioCtx, url, rate = 1.0) {
    const base = await loadBuffer(url);
    if (Math.abs(rate - 1.0) < 0.01) return base;
    const key = `${url}@${rate.toFixed(2)}`;
    if (stretchedCache.has(key)) return stretchedCache.get(key);
    const stretched = wsolaTimeStretch(audioCtx, base.buffer, rate);
    const rms = Math.max(0.005, activeSegmentRms(stretched.getChannelData(0)));
    const entry = {buffer: stretched, rms, url};
    stretchedCache.set(key, entry);
    return entry;
  }

  function createShapedNoiseBuffer(audioCtx, durationSec, mode) {
    const sampleRate = audioCtx.sampleRate;
    const length = Math.max(1, Math.ceil(durationSec * sampleRate));
    const buffer = audioCtx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Paul Kellet pink-noise approximation + speech-band shaping
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let lpf = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      let sample = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      if (mode === "ssn") {
        // Gentle speech-spectrum roll-off around ~1-3 kHz
        lpf = lpf * 0.72 + sample * 0.28;
        sample = lpf * 0.85 + sample * 0.15;
      } else if (mode === "ambient") {
        const t = i / sampleRate;
        const mod = 0.78 + 0.28 * Math.sin(2 * Math.PI * 1.4 * t) + 0.18 * Math.sin(2 * Math.PI * 3.7 * t);
        lpf = lpf * 0.65 + sample * 0.35;
        sample = lpf * mod;
      }
      data[i] = sample * 0.18;
    }
    const rms = activeSegmentRms(data);
    if (rms > 0) {
      const scale = 0.12 / rms;
      for (let i = 0; i < length; i++) data[i] = Math.max(-0.95, Math.min(0.95, data[i] * scale));
    }
    return {buffer, rms: 0.12};
  }

  async function buildBabbleBuffer(audioCtx, durationSec, babbleUrls) {
    const sampleRate = audioCtx.sampleRate;
    const length = Math.max(1, Math.ceil(durationSec * sampleRate));
    const mix = audioCtx.createBuffer(1, length, sampleRate);
    const out = mix.getChannelData(0);
    const loaded = await Promise.all(babbleUrls.map(loadBuffer));
    for (const [idx, {buffer}] of loaded.entries()) {
      const src = buffer.getChannelData(0);
      if (!src.length) continue;
      const offset = Math.floor(((idx * 0.37 + Math.random() * 0.5) % 1) * src.length);
      for (let i = 0; i < length; i++) {
        out[i] += src[(i + offset) % src.length] / Math.sqrt(loaded.length);
      }
    }
    const rms = Math.max(0.005, activeSegmentRms(out));
    return {buffer: mix, rms};
  }

  async function playSpeech({url, noiseType = "none", snrDb = 5, babbleUrls = [], rate = 1.0}) {
    stopAll();
    const audioCtx = await ensureContext();
    const target = await loadPlaybackEntry(audioCtx, url, rate);
    const targetDur = target.buffer.duration;
    const leadNoise = noiseType === "none" ? 0 : 0.35;
    const tailNoise = noiseType === "none" ? 0 : 0.30;
    const totalDur = leadNoise + targetDur + tailNoise;

    const now = audioCtx.currentTime;
    const speechSrc = audioCtx.createBufferSource();
    speechSrc.buffer = target.buffer;
    const speechGain = audioCtx.createGain();
    speechGain.gain.setValueAtTime(1.0, now);

    const masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.92, now);
    speechSrc.connect(speechGain);
    speechGain.connect(masterGain);
    masterGain.connect(audioCtx.destination);

    let noiseSrc = null;
    let noiseGainNode = null;
    if (noiseType !== "none") {
      const noiseEntry = noiseType === "babble" && babbleUrls.length
        ? await buildBabbleBuffer(audioCtx, totalDur, babbleUrls)
        : createShapedNoiseBuffer(audioCtx, totalDur, noiseType === "ambient" ? "ambient" : "ssn");
      const desiredNoiseGain = target.rms / (noiseEntry.rms * Math.pow(10, snrDb / 20));
      const clampedGain = Math.min(2.4, Math.max(0.005, desiredNoiseGain));
      noiseSrc = audioCtx.createBufferSource();
      noiseSrc.buffer = noiseEntry.buffer;
      noiseGainNode = audioCtx.createGain();
      noiseGainNode.gain.setValueAtTime(0.0001, now);
      noiseGainNode.gain.linearRampToValueAtTime(clampedGain, now + 0.08);
      noiseGainNode.gain.setValueAtTime(clampedGain, now + Math.max(0.08, totalDur - 0.10));
      noiseGainNode.gain.linearRampToValueAtTime(0.0001, now + totalDur);
      noiseSrc.connect(noiseGainNode);
      noiseGainNode.connect(masterGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + totalDur + 0.01);
    }

    speechSrc.start(now + leadNoise);

    return new Promise(resolve => {
      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        activeStops.delete(abortStop);
        try {
          speechSrc.disconnect();
          speechGain.disconnect();
          noiseSrc?.disconnect();
          noiseGainNode?.disconnect();
          masterGain.disconnect();
        } catch { /* ignore */ }
        resolve();
      };
      const abortStop = () => {
        try {
          const t = audioCtx.currentTime;
          masterGain.gain.cancelScheduledValues(t);
          masterGain.gain.setValueAtTime(masterGain.gain.value, t);
          masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.025);
          speechSrc.stop(t + 0.03);
          noiseSrc?.stop(t + 0.03);
        } catch { /* ignore */ }
        cleanup();
      };
      activeStops.add(abortStop);
      if (noiseSrc) noiseSrc.onended = cleanup;
      else speechSrc.onended = cleanup;
    });
  }

  async function playSequence({urls = [], gapSec = 0.45, rate = 1.0}) {
    if (!urls.length) return;
    if (urls.length === 1) return playSpeech({url: urls[0], rate});
    stopAll();
    const audioCtx = await ensureContext();
    const loaded = await Promise.all(urls.map(u => loadPlaybackEntry(audioCtx, u, rate)));
    const masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.92, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);

    const sources = [];
    const effectiveGap = rate < 0.9 ? Math.max(gapSec, 0.75) : gapSec;
    let offset = audioCtx.currentTime + 0.04;
    for (const entry of loaded) {
      const src = audioCtx.createBufferSource();
      src.buffer = entry.buffer;
      src.connect(masterGain);
      src.start(offset);
      sources.push(src);
      offset += entry.buffer.duration + effectiveGap;
    }

    return new Promise(resolve => {
      let settled = false;
      const cleanup = () => {
        if (settled) return;
        settled = true;
        activeStops.delete(abortStop);
        try {
          for (const s of sources) s.disconnect();
          masterGain.disconnect();
        } catch { /* ignore */ }
        resolve();
      };
      const abortStop = () => {
        try {
          const t = audioCtx.currentTime;
          masterGain.gain.cancelScheduledValues(t);
          masterGain.gain.setValueAtTime(masterGain.gain.value, t);
          masterGain.gain.linearRampToValueAtTime(0.0001, t + 0.025);
          for (const s of sources) {
            try { s.stop(t + 0.03); } catch { /* ignore */ }
          }
        } catch { /* ignore */ }
        cleanup();
      };
      activeStops.add(abortStop);
      const last = sources[sources.length - 1];
      if (last) last.onended = cleanup;
      else cleanup();
    });
  }

  async function extractSinglePitch(url) {
    try {
      const {buffer} = await loadBuffer(url);
      const samples = buffer.getChannelData(0);
      const sr = buffer.sampleRate;
      const win = Math.round(0.04 * sr);
      const hop = Math.round(0.02 * sr);
      const minLag = Math.floor(sr / 420);
      const maxLag = Math.min(win - 1, Math.ceil(sr / 75));
      const points = [];
      for (let off = 0; off + win < samples.length; off += hop) {
        let energy = 0;
        for (let i = 0; i < win; i++) energy += samples[off + i] * samples[off + i];
        const rms = Math.sqrt(energy / win);
        if (rms < 0.015) {
          points.push(null);
          continue;
        }
        let bestLag = -1, bestCorr = 0.38;
        for (let lag = minLag; lag <= maxLag; lag++) {
          let num = 0, d1 = 0, d2 = 0;
          for (let i = 0; i < win - lag; i++) {
            const a = samples[off + i], b = samples[off + i + lag];
            num += a * b; d1 += a * a; d2 += b * b;
          }
          const corr = d1 && d2 ? num / Math.sqrt(d1 * d2) : 0;
          if (corr > bestCorr) {
            bestCorr = corr;
            bestLag = lag;
          }
        }
        points.push(bestLag > 0 ? sr / bestLag : null);
      }
      return points;
    } catch {
      return [];
    }
  }

  async function extractPitchSummary(urlOrUrls) {
    if (Array.isArray(urlOrUrls)) {
      const merged = [];
      for (let i = 0; i < urlOrUrls.length; i++) {
        if (i > 0) merged.push(null, null, null);
        const pts = await extractSinglePitch(urlOrUrls[i]);
        merged.push(...pts);
      }
      return merged;
    }
    return extractSinglePitch(urlOrUrls);
  }

  return {playPureTone, playSpeech, playSequence, stopAll, loadBuffer, extractPitchSummary};
}
