(function (root) {
  "use strict";
  const nativeRateFloor = 0.75;
  let decoder;
  let worker;
  let requestId = 0;
  const requests = new Map();

  function stretchMono(input, sampleRate, requestedRate) {
    const rate = Math.max(0.35, Math.min(1, requestedRate));
    if (rate === 1 || input.length < 8) {
      return {samples: input, sourceFrames: [0, input.length], mediaFrames: [0, input.length]};
    }
    const window = Math.min(input.length, Math.max(8, Math.round(sampleRate * 0.032))) & ~1;
    const hop = window / 2;
    const search = Math.round(sampleRate * 0.009);
    const length = Math.round(input.length / rate);
    const samples = new Float32Array(length);
    const norm = new Float32Array(length);
    const weights = Float32Array.from({length: window}, (_, i) => Math.sin(Math.PI * (i + 0.5) / window) ** 2);
    const mediaFrames = [0], sourceFrames = [0];
    const last = input.length - window;
    let previous = 0;
    for (let offset = 0; offset < length; offset += hop) {
      const nominal = Math.min(last, Math.round(offset * rate));
      let best = nominal;
      if (offset && nominal < last) {
        const lower = Math.min(last, Math.max(0, nominal - search, previous + 1));
        const upper = Math.min(last, nominal + search);
        if (lower <= upper) {
          best = Math.max(lower, nominal);
          let bestScore = -Infinity;
          for (let trial = lower; trial <= upper; trial += 2) {
            let cross = 0, left = 0, right = 0;
            for (let j = 0; j < hop; j += 2) {
              const a = input[previous + hop + j], b = input[trial + j];
              cross += a * b;
              left += a * a;
              right += b * b;
            }
            const match = left * right > 1e-10 ? cross / Math.sqrt(left * right) : 0;
            const score = match - 0.13 * Math.abs(trial - nominal) / Math.max(1, search);
            if (score > bestScore) {
              bestScore = score;
              best = trial;
            }
          }
        }
      }
      if (offset) best = Math.max(Math.min(last, previous + 1), best);
      const size = Math.min(window, length - offset);
      for (let i = 0; i < size; i++) {
        const weight = weights[i];
        samples[offset + i] += input[best + i] * weight;
        norm[offset + i] += weight;
      }
      const center = offset + hop;
      const anchor = best + hop;
      if (center < length && anchor > sourceFrames.at(-1) && anchor < input.length) {
        mediaFrames.push(center);
        sourceFrames.push(anchor);
      }
      previous = best;
    }
    for (let i = 0; i < samples.length; i++) samples[i] /= Math.max(1e-10, norm[i]);
    const fade = Math.min(Math.round(sampleRate * 0.005), hop);
    for (let i = 0; i < fade; i++) samples[length - 1 - i] *= i / fade;
    mediaFrames.push(length);
    sourceFrames.push(input.length);
    return {samples, sourceFrames, mediaFrames};
  }

  function mapTime(seconds, from, to, sampleRate) {
    const frame = Math.min(from.at(-1), Math.max(0, seconds * sampleRate));
    let left = 0, right = from.length - 1;
    while (right - left > 1) {
      const middle = (left + right) >> 1;
      if (from[middle] <= frame) left = middle;
      else right = middle;
    }
    const part = (frame - from[left]) / Math.max(1, from[right] - from[left]);
    return (to[left] + part * (to[right] - to[left])) / sampleRate;
  }

  function runWorker(input, sampleRate, rate) {
    try {
      if (!worker) {
        worker = new Worker(new URL("./speech-speed-worker.js", document.baseURI));
        worker.onmessage = ({data}) => {
          const pending = requests.get(data.id);
          requests.delete(data.id);
          if (data.error) pending?.reject(new Error(data.error));
          else pending?.resolve(data);
        };
        worker.onerror = () => {
          worker.terminate();
          worker = undefined;
          for (const pending of requests.values()) pending.reject(new Error("Audio worker failed"));
          requests.clear();
        };
      }
      const id = ++requestId;
      const copy = input.slice();
      return new Promise((resolve, reject) => {
        requests.set(id, {resolve, reject});
        worker.postMessage({id, input: copy, sampleRate, rate}, [copy.buffer]);
      });
    } catch (error) {
      return Promise.reject(error);
    }
  }

  async function process(input, sampleRate, rate) {
    if (typeof document !== "undefined") {
      try {
        return await runWorker(input, sampleRate, rate);
      } catch {
        return stretchMono(input, sampleRate, rate);
      }
    }
    return stretchMono(input, sampleRate, rate);
  }

  function pcmWave(samples, sampleRate) {
    const output = new ArrayBuffer(44 + samples.length * 2);
    const header = new DataView(output);
    const tag = (offset, value) => {
      for (let i = 0; i < value.length; i++) header.setUint8(offset + i, value.charCodeAt(i));
    };
    tag(0, "RIFF");
    header.setUint32(4, output.byteLength - 8, true);
    tag(8, "WAVE");
    tag(12, "fmt ");
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, sampleRate, true);
    header.setUint32(28, sampleRate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    tag(36, "data");
    header.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      header.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), true);
    }
    return new Blob([output], {type: "audio/wav"});
  }

  async function loadInput(url) {
    if (url.startsWith("data:audio/wav;base64,")) {
      const binary = atob(url.slice(url.indexOf(",") + 1));
      return Uint8Array.from(binary, char => char.charCodeAt(0)).buffer;
    }
    const request = await fetch(url);
    if (!request.ok) throw new Error("无法读取慢速播放音频");
    return request.arrayBuffer();
  }

  async function prepare(url, rate, media) {
    if (rate >= nativeRateFloor) {
      return {url, rate, toSource: time => time, toMedia: time => time};
    }
    const Context = root.AudioContext || root.webkitAudioContext;
    if (!decoder) decoder = new Context();
    const bytes = await (media ? media.arrayBuffer() : loadInput(url));
    const decoded = await decoder.decodeAudioData(bytes);
    const {sampleRate} = decoded;
    const {samples, sourceFrames, mediaFrames} = await process(decoded.getChannelData(0), sampleRate, rate);
    const objectUrl = URL.createObjectURL(pcmWave(samples, sampleRate));
    return {
      url: objectUrl,
      rate: 1,
      toSource: time => mapTime(time, mediaFrames, sourceFrames, sampleRate),
      toMedia: time => mapTime(time, sourceFrames, mediaFrames, sampleRate),
      dispose: () => URL.revokeObjectURL(objectUrl)
    };
  }

  function cache() {
    const clips = new Map();
    return {
      get(url, rate, media) {
        if (!clips.has(rate)) {
          const entry = prepare(url, rate, media).catch(error => {
            if (clips.get(rate) === entry) clips.delete(rate);
            throw error;
          });
          clips.set(rate, entry);
        }
        return clips.get(rate);
      },
      clear() {
        for (const entry of clips.values()) entry.then(value => value.dispose?.(), () => {});
        clips.clear();
      }
    };
  }

  function apply(audio, entry, sourceTime) {
    if (audio.getAttribute("src") !== entry.url) audio.src = entry.url;
    audio.preservesPitch = true;
    audio.defaultPlaybackRate = entry.rate;
    audio.playbackRate = entry.rate;
    audio.currentTime = entry.toMedia(sourceTime);
  }

  const api = {stretchMono, mapTime, process, cache, apply};
  if (typeof module === "object") module.exports = api;
  root.SpeechSpeed = api;
})(globalThis);
