function makeWave(sampleRate, channels, sampleBytes) {
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  const label = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  label(0, "RIFF");
  view.setUint32(4, 36 + sampleBytes.byteLength, true);
  label(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  label(36, "data");
  view.setUint32(40, sampleBytes.byteLength, true);
  return new Blob([header, sampleBytes], {type: "audio/wav"});
}

function readPcmWave(buffer) {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint32(0) !== 0x52494646 ||
      view.getUint32(8) !== 0x57415645) return null;
  let channels, sampleRate;
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const tag = view.getUint32(offset);
    const size = view.getUint32(offset + 4, true);
    const start = offset + 8;
    if (tag === 0x666d7420 && size >= 16 && start + 16 <= view.byteLength) {
      if (view.getUint16(start, true) !== 1 || view.getUint16(start + 14, true) !== 16) return null;
      channels = view.getUint16(start + 2, true);
      sampleRate = view.getUint32(start + 4, true);
    }
    if (tag === 0x64617461 && channels && sampleRate) {
      const frameCount = Math.floor(Math.min(size, view.byteLength - start) / (channels * 2));
      if (!frameCount) return null;
      const channelPower = new Float64Array(channels);
      for (let frame = 0; frame < frameCount; frame++) {
        for (let channel = 0; channel < channels; channel++) {
          const sample = view.getInt16(start + 2 * (frame * channels + channel), true);
          channelPower[channel] += sample * sample;
        }
      }
      const channel = channelPower.indexOf(Math.max(...channelPower));
      const samples = new Float32Array(frameCount);
      for (let frame = 0; frame < frameCount; frame++) {
        samples[frame] = view.getInt16(start + 2 * (frame * channels + channel), true) / 32768;
      }
      const pcm = new Uint8Array(buffer, start, frameCount * channels * 2);
      return {sampleRate, samples, playable: makeWave(sampleRate, channels, pcm)};
    }
    offset = start + size + size % 2;
  }
  return null;
}

async function decodeRecording(file, targetSampleRate) {
  const bytes = await file.arrayBuffer();
  const wave = readPcmWave(bytes);
  if (wave && (!targetSampleRate || wave.sampleRate === targetSampleRate)) return wave;
  const context = new OfflineAudioContext(1, 1, targetSampleRate ?? 16000);
  const decoded = await context.decodeAudioData(wave ? await wave.playable.arrayBuffer() : bytes);
  const channelCount = decoded.numberOfChannels;
  const channels = Array.from({length: channelCount}, (_, channel) => decoded.getChannelData(channel));
  const powers = channels.map(channel => channel.reduce((sum, value) => sum + value * value, 0));
  const samples = channels[powers.indexOf(Math.max(...powers))].slice();
  const sampleBytes = new ArrayBuffer(2 * decoded.length * channelCount);
  const view = new DataView(sampleBytes);
  for (let frame = 0; frame < decoded.length; frame++) {
    for (let channel = 0; channel < channelCount; channel++) {
      const clipped = Math.max(-1, Math.min(1, channels[channel][frame]));
      view.setInt16(2 * (frame * channelCount + channel), Math.min(32767, Math.round(clipped * 32768)), true);
    }
  }
  const {sampleRate} = decoded;
  return {sampleRate, samples, playable: makeWave(sampleRate, channelCount, sampleBytes)};
}

function lowpassSampler(samples, sampleRate, rate) {
  const kernelRadius = 10;
  const cutoff = .47 * Math.min(1, rate / sampleRate);
  const kernels = Array.from({length: 32}, (_, phase) => {
    const weights = Array.from({length: 2 * kernelRadius + 1}, (_, i) => {
      const distance = i - kernelRadius - phase / 32;
      const angle = 2 * Math.PI * cutoff * distance;
      const sinc = angle === 0 ? 1 : Math.sin(angle) / angle;
      return sinc * (.5 + .5 * Math.cos(Math.PI * distance / (kernelRadius + 1)));
    });
    const total = weights.reduce((sum, value) => sum + value, 0);
    return weights.map(value => value / total);
  });

  return position => {
    const lower = Math.floor(position);
    const weights = kernels[Math.floor((position - lower) * kernels.length)];
    let sample = 0;
    for (let i = 0; i < weights.length; i++) {
      sample += weights[i] * (samples[lower + i - kernelRadius] ?? 0);
    }
    return sample;
  };
}

function zeroCrossingRates(samples, sampleRate, activity) {
  const rate = 16000;
  const scale = sampleRate / rate;
  const sampleAt = scale === 1 ? position => samples[position] : lowpassSampler(samples, sampleRate, rate);
  const halfWindow = Math.round(rate * .025 / 2);
  const length = Math.ceil(samples.length / scale);
  return activity.map((state, index) => {
    if (!state) return null;
    const center = Math.round((index + .5) * samples.length / (activity.length * scale));
    const start = Math.max(0, center - halfWindow);
    const end = Math.min(length, center + halfWindow);
    if (end - start < 2) return null;
    let crossings = 0, previous = 0;
    for (let i = start; i < end; i++) {
      const sign = Math.sign(sampleAt(i * scale));
      if (!sign) continue;
      if (previous && sign !== previous) crossings++;
      previous = sign;
    }
    return 100 * crossings / (end - start - 1);
  });
}

function estimateFormants(samples, sampleRate, columnCount, activity) {
  const rate = Math.min(11000, sampleRate);
  const order = 10;
  const size = Math.round(rate * .030);
  const emphasis = Math.exp(-2 * Math.PI * 50 / rate);
  const stepHz = 25;
  const lowpassSample = lowpassSampler(samples, sampleRate, rate);
  const window = Array.from({length: size}, (_, i) => .54 - .46 * Math.cos(2 * Math.PI * i / (size - 1)));
  const binCount = Math.floor(Math.min(4000, .46 * rate) / stepHz) + 1;
  const basis = Array.from({length: binCount}, (_, bin) => {
    const angle = 2 * Math.PI * bin * stepHz / rate;
    return Array.from({length: order + 1}, (_, power) =>
      [Math.cos(power * angle), Math.sin(power * angle)]);
  });
  const forward = new Float64Array(size), backward = new Float64Array(size);
  const coefficients = new Float64Array(order + 1), updated = new Float64Array(order + 1);
  const response = new Float64Array(binCount);

  return activity.map((state, column) => {
    if (state !== 2) return [null, null];
    const scale = sampleRate / rate;
    const first = (column + .5) * samples.length / columnCount - (size - 1) * scale / 2;
    let previous = lowpassSample(first - scale);
    for (let i = 0; i < size; i++) {
      const sample = lowpassSample(first + i * scale);
      forward[i] = backward[i] = (sample - emphasis * previous) * window[i];
      previous = sample;
    }

    // Burg reflection coefficients estimate the windowed vocal-tract envelope.
    coefficients.fill(0);
    coefficients[0] = 1;
    for (let degree = 1; degree <= order; degree++) {
      let cross = 0, energy = 0;
      for (let i = degree; i < size; i++) {
        const f = forward[i], b = backward[i - 1];
        cross += f * b;
        energy += f * f + b * b;
      }
      if (energy < 1e-10) return [null, null];
      const reflection = -2 * cross / energy;
      if (Math.abs(reflection) >= .9999) return [null, null];
      for (let i = 1; i < degree; i++) {
        updated[i] = coefficients[i] + reflection * coefficients[degree - i];
      }
      for (let i = 1; i < degree; i++) coefficients[i] = updated[i];
      coefficients[degree] = reflection;
      for (let i = size - 1; i >= degree; i--) {
        const f = forward[i], b = backward[i - 1];
        forward[i] = f + reflection * b;
        backward[i] = b + reflection * f;
      }
    }
    for (let bin = 0; bin < binCount; bin++) {
      let real = 0, imaginary = 0;
      for (let power = 0; power <= order; power++) {
        real += coefficients[power] * basis[bin][power][0];
        imaginary += coefficients[power] * basis[bin][power][1];
      }
      response[bin] = -10 * Math.log10(Math.max(1e-12, real * real + imaginary * imaginary));
    }

    const peaks = [];
    for (let bin = 7; bin < binCount - 2; bin++) {
      const peak = response[bin];
      if (peak <= response[bin - 1] || peak < response[bin + 1]) continue;
      let left = bin, right = bin;
      while (left > 0 && response[left] > peak - 3) left--;
      while (right < binCount - 1 && response[right] > peak - 3) right++;
      if ((right - left) * stepHz > 450 || left === 0 || right === binCount - 1) continue;
      const before = response[bin - 1], after = response[bin + 1];
      const correction = .5 * (before - after) / (before - 2 * peak + after);
      peaks.push(Math.round((bin + correction) * stepHz));
    }
    const firstPeak = peaks.find(hz => hz >= 175 && hz <= 1300);
    if (firstPeak === undefined) return [null, null];
    const secondPeak = peaks.find(hz => hz >= Math.max(500, firstPeak + 150) && hz <= 3600);
    return [firstPeak, secondPeak ?? null];
  });
}

function pronunciationCepstra(powers, columns, frequencies, sampleRate, fftSize) {
  const bands = 24, coefficients = 10;
  const mel = hz => 2595 * Math.log10(1 + hz / 700);
  const edges = Array.from({length: bands + 2}, (_, i) =>
    700 * (10 ** ((mel(80) + (mel(7400) - mel(80)) * i / (bands + 1)) / 2595) - 1));
  const filters = edges.slice(0, bands).map((low, band) => {
    const mid = edges[band + 1], high = edges[band + 2], bins = [];
    for (let bin = Math.ceil(low * fftSize / sampleRate); bin < frequencies; bin++) {
      const hz = bin * sampleRate / fftSize;
      if (hz >= high) break;
      bins.push([(frequencies - 1 - bin) * columns,
        hz <= mid ? (hz - low) / (mid - low) : (high - hz) / (high - mid)]);
    }
    return bins;
  });
  const basis = Array.from({length: coefficients}, (_, c) =>
    filters.map((_, band) => Math.cos(Math.PI * (c + 1) * (band + .5) / bands) / bands));
  const result = new Float32Array(columns * coefficients);
  const logs = new Float64Array(bands);
  for (let column = 0; column < columns; column++) {
    for (const [band, bins] of filters.entries()) {
      let power = 0;
      for (const [offset, weight] of bins) power += powers[offset + column] * weight;
      logs[band] = Math.log(Math.max(1e-10, power));
    }
    for (let c = 0; c < coefficients; c++) {
      let value = 0;
      for (let band = 0; band < bands; band++) value += basis[c][band] * logs[band];
      result[column * coefficients + c] = value;
    }
  }
  return result;
}

function analyzeRecording({samples, sampleRate}) {
  const duration = samples.length / sampleRate;
  const envelope = Array.from({length: 440}, (_, bin) => {
    const start = Math.floor(bin * samples.length / 440);
    const end = Math.max(start + 1, Math.floor((bin + 1) * samples.length / 440));
    let low = 1, high = -1;
    for (let i = start; i < end; i++) {
      low = Math.min(low, samples[i]);
      high = Math.max(high, samples[i]);
    }
    return [Math.round(low * 1000), Math.round(high * 1000)];
  });

  const columnCount = Math.min(900, Math.ceil(duration / .020));
  const fftSize = 512;
  const frequencyCount = fftSize / 2 + 1;
  const windowSize = Math.min(fftSize, Math.round(sampleRate * .025));
  const window = Array.from({length: windowSize}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (windowSize - 1)));
  const reverseBits = Array.from({length: fftSize}, (_, index) => {
    let reverse = 0;
    for (let bit = fftSize; bit > 1; bit >>= 1) {
      reverse = (reverse << 1) | (index & 1);
      index >>= 1;
    }
    return reverse;
  });
  const cosine = Array.from({length: fftSize / 2}, (_, i) => Math.cos(-2 * Math.PI * i / fftSize));
  const sine = Array.from({length: fftSize / 2}, (_, i) => Math.sin(-2 * Math.PI * i / fftSize));
  const real = new Float64Array(fftSize);
  const imaginary = new Float64Array(fftSize);
  const powers = new Float32Array(columnCount * frequencyCount);
  const energy = [];
  const centroid = [];
  let maxPower = 0, peakEnergy = -120;
  for (let column = 0; column < columnCount; column++) {
    const center = Math.round((column + .5) * samples.length / columnCount);
    const first = center - Math.floor(windowSize / 2);
    let squares = 0;
    real.fill(0);
    imaginary.fill(0);
    for (let i = 0; i < windowSize; i++) {
      const sample = samples[first + i] ?? 0;
      real[reverseBits[i]] = sample * window[i];
      squares += sample * sample;
    }
    const db = 10 * Math.log10(Math.max(1e-12, squares / windowSize));
    peakEnergy = Math.max(peakEnergy, db);
    energy.push(Math.max(-60, db));
    for (let block = 2; block <= fftSize; block *= 2) {
      const half = block / 2;
      for (let i = 0; i < fftSize; i += block) {
        for (let j = 0; j < half; j++) {
          const a = i + j, b = a + half, angle = j * fftSize / block;
          const re = real[b] * cosine[angle] - imaginary[b] * sine[angle];
          const im = real[b] * sine[angle] + imaginary[b] * cosine[angle];
          real[b] = real[a] - re;
          imaginary[b] = imaginary[a] - im;
          real[a] += re;
          imaginary[a] += im;
        }
      }
    }
    let magnitudeSum = 0, weightedFrequency = 0;
    for (let i = 0; i < frequencyCount; i++) {
      const power = real[i] * real[i] + imaginary[i] * imaginary[i];
      powers[(frequencyCount - 1 - i) * columnCount + column] = power;
      maxPower = Math.max(maxPower, power);
      const magnitude = Math.sqrt(power);
      magnitudeSum += magnitude;
      weightedFrequency += magnitude * i * sampleRate / fftSize;
    }
    centroid.push(magnitudeSum ? Math.round(weightedFrequency / magnitudeSum) : null);
  }
  const pixels = Uint8ClampedArray.from(powers, power =>
    255 * Math.max(0, (10 * Math.log10(Math.max(1e-12, power) / Math.max(1e-12, maxPower)) + 65) / 65));
  if (!maxPower) pixels.fill(0);

  const activityThreshold = Math.max(-53, peakEnergy - 26);
  const firstActive = energy.findIndex(db => db > activityThreshold);
  const lastActive = energy.findLastIndex(db => db > activityThreshold);
  const captionRange = firstActive < 0 ? [0, duration] :
    [Math.max(0, firstActive * duration / columnCount - .035),
     Math.min(duration, (lastActive + 1) * duration / columnCount + .035)];

  // Estimate F0 with YIN after averaging adjacent samples to about 8 kHz.
  const stride = Math.max(1, Math.round(sampleRate / 8000));
  const pitchRate = sampleRate / stride;
  const reduced = new Float32Array(Math.floor(samples.length / stride));
  for (let i = 0; i < reduced.length; i++) {
    let sum = 0;
    for (let j = 0; j < stride; j++) sum += samples[i * stride + j];
    reduced[i] = sum / stride;
  }
  const minLag = Math.max(2, Math.floor(pitchRate / 500));
  const maxLag = Math.ceil(pitchRate / 65);
  const matchSize = Math.round(pitchRate * .024);
  const halfWindow = Math.floor((matchSize + maxLag) / 2);
  const hop = Math.max(1, Math.round(pitchRate * .015));
  const scores = new Float64Array(maxLag + 1);
  const pitch = [];
  let minimumPitch = Infinity, maximumPitch = -Infinity;
  for (let start = 0; start + matchSize + maxLag <= reduced.length; start += hop) {
    const middle = (start + halfWindow) / pitchRate;
    const frameEnergy = energy[Math.min(energy.length - 1, Math.floor(middle / duration * energy.length))];
    let hz = null;
    if (frameEnergy > activityThreshold) {
      let cumulative = 0;
      for (let lag = 1; lag <= maxLag; lag++) {
        let difference = 0;
        for (let i = start; i < start + matchSize; i++) {
          const delta = reduced[i] - reduced[i + lag];
          difference += delta * delta;
        }
        cumulative += difference;
        scores[lag] = cumulative > 0 ? difference * lag / cumulative : 1;
      }
      for (let lag = minLag; lag < maxLag; lag++) {
        const before = scores[lag - 1], value = scores[lag], after = scores[lag + 1];
        if (value >= .20 || value >= before || value > after) continue;
        const curvature = before - 2 * value + after;
        const correction = curvature > 0 ? (before - after) / (2 * curvature) : 0;
        const estimate = pitchRate / (lag + correction);
        if (estimate >= 65 && estimate <= 500) hz = Math.round(estimate * 10) / 10;
        break;
      }
    }
    if (hz !== null) {
      minimumPitch = Math.min(minimumPitch, hz);
      maximumPitch = Math.max(maximumPitch, hz);
    }
    pitch.push(hz);
  }
  const hzMin = Number.isFinite(minimumPitch) ? Math.floor(minimumPitch / 50) * 50 : 50;
  const hzMax = Number.isFinite(maximumPitch) ? Math.max(hzMin + 50, Math.ceil(maximumPitch / 50) * 50) : 300;
  const tickStep = hzMax - hzMin > 200 ? 100 : 50;
  const hzTicks = [];
  for (let hz = hzMin; hz <= hzMax; hz += tickStep) hzTicks.push(hz);
  const activity = energy.map((db, index) => {
    if (db <= activityThreshold) {
      centroid[index] = null;
      return 0;
    }
    const position = (index + .5) * duration / columnCount;
    const pitchIndex = Math.round((position - halfWindow / pitchRate) / (hop / pitchRate));
    return Number.isFinite(pitch[pitchIndex]) ? 2 : 1;
  });
  const formants = estimateFormants(samples, sampleRate, columnCount, activity);
  const zeroCrossings = zeroCrossingRates(samples, sampleRate, activity);
  const cepstra = pronunciationCepstra(powers, columnCount, frequencyCount, sampleRate, fftSize);
  return {
    duration, envelope, pitch, pitchStart: halfWindow / pitchRate, pitchStep: hop / pitchRate,
    hzMin, hzMax, hzTicks, energy, pixels, columnCount, frequencyCount, captionRange,
    centroid, activity, formants, zeroCrossings, cepstra
  };
}

const workerCode = new Blob([
  lowpassSampler.toString(), ";", zeroCrossingRates.toString(), ";",
  estimateFormants.toString(), ";", pronunciationCepstra.toString(),
  "; const analyzeRecording = ", analyzeRecording.toString(),
  "; onmessage = ({data}) => { const result = analyzeRecording(data); postMessage(result, [result.pixels.buffer, result.cepstra.buffer]); };"
], {type: "text/javascript"});

function computeFeatures(samples, sampleRate, signal) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(workerCode);
    let worker;
    const abort = () => finish(reject, signal.reason);
    function finish(callback, result) {
      signal.removeEventListener("abort", abort);
      worker?.terminate();
      URL.revokeObjectURL(url);
      callback(result);
    }
    try {
      worker = new Worker(url);
      worker.onmessage = event => finish(resolve, event.data);
      worker.onerror = event => finish(reject, new Error(event.message || "声学分析失败"));
      signal.addEventListener("abort", abort, {once: true});
      worker.postMessage({samples, sampleRate});
    } catch (error) {
      finish(reject, error);
    }
  }).catch(error => {
    if (signal.aborted) throw error;
    return analyzeRecording({samples, sampleRate});
  });
}

function spectrumImage(pixels, columns, frequencies) {
  const surface = document.createElement("canvas");
  surface.width = columns;
  surface.height = frequencies;
  const context = surface.getContext("2d");
  const image = context.createImageData(columns, frequencies);
  image.data.fill(255);
  for (let i = 0; i < pixels.length; i++) image.data[4 * i + 3] = pixels[i];
  context.putImageData(image, 0, 0);
  return surface.toDataURL("image/png");
}


async function prepareClip(recording, signal, targetSampleRate) {
  const {samples, sampleRate, playable} = await decodeRecording(recording, targetSampleRate);
  signal.throwIfAborted();
  const {pixels, columnCount, frequencyCount, captionRange, ...features} =
    await computeFeatures(samples, sampleRate, signal);
  signal.throwIfAborted();
  const [start, end] = captionRange;
  const range = end > start ? captionRange : [0, features.duration];
  const spectrum = {image: spectrumImage(pixels, columnCount, frequencyCount), maxKhz: sampleRate / 2000};
  return {playable, samples, sampleRate, features: {...features, spectrum}, range};
}
