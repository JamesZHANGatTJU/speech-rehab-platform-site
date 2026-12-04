importScripts("./speech-speed.js");

self.onmessage = ({data: {id, input, sampleRate, rate}}) => {
  try {
    const result = SpeechSpeed.stretchMono(input, sampleRate, rate);
    self.postMessage({id, ...result}, [result.samples.buffer]);
  } catch (error) {
    self.postMessage({id, error: error.message});
  }
};
