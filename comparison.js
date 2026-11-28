const svgNamespace = "http://www.w3.org/2000/svg";

function createFeatureCharts() {
  const features = [
    ["waveform", "波形", "相对幅度", "--wave-ink"],
    ["pitch", "基频", "Hz", "--pitch-ink"],
    ["spectrogram", "语谱图", "kHz", "--spectrum-title"],
    ["energy", "能量", "dBFS", "--energy-ink"],
    ["formants", "共振峰", "kHz · F1 实线 / F2 虚线", "--formant-one-ink"],
    ["centroid", "频谱重心", "kHz", "--centroid-ink"],
    ["activity", "发声状态", "", "--text"],
    ["zero-crossing", "过零率", "%", "--crossing-ink"]
  ];
  const tracks = {original: "发音人原录音", reference: "发音人语音修复后参考音"};
  const charts = {original: {}, reference: {}};
  const tabList = document.querySelector(".feature-tabs");
  const list = document.querySelector(".feature-list");
  const tabs = [];
  for (const [index, [key, name, unit, color]] of features.entries()) {
    const feature = document.createElement("section");
    feature.className = "feature";
    feature.id = "feature-" + key;
    feature.style.setProperty("--feature-ink", "var(" + color + ")");
    feature.hidden = true;
    feature.tabIndex = 0;
    feature.setAttribute("role", "tabpanel");

    const tab = document.createElement("button");
    tab.type = "button";
    tab.id = feature.id + "-tab";
    tab.textContent = name;
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", feature.id);
    tab.addEventListener("click", () => selectFeature(index));
    feature.setAttribute("aria-labelledby", tab.id);
    tabs.push({tab, feature});
    tabList.append(tab);

    const heading = document.createElement("div");
    heading.className = "feature-heading";
    const title = document.createElement("h3");
    title.textContent = name;
    heading.append(title);
    if (unit) {
      const caption = document.createElement("span");
      caption.className = "feature-unit";
      caption.textContent = unit;
      heading.append(caption);
    }

    const pair = document.createElement("div");
    pair.className = "feature-pair";
    for (const [kind, label] of Object.entries(tracks)) {
      const figure = document.createElement("figure");
      figure.className = "feature-track " + kind;
      const caption = document.createElement("figcaption");
      caption.textContent = label;
      const svg = document.createElementNS(svgNamespace, "svg");
      svg.id = feature.id + "-" + kind;
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", label + "的" + name);
      figure.append(caption, svg);
      pair.append(figure);
      charts[kind][key] = svg;
    }
    feature.append(heading, pair);
    list.append(feature);
  }

  function selectFeature(index) {
    for (const [position, {tab, feature}] of tabs.entries()) {
      const selected = position === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      feature.hidden = !selected;
    }
  }

  tabList.addEventListener("keydown", event => {
    const index = tabs.findIndex(({tab}) => tab === event.target);
    if (index < 0) return;
    let next;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % tabs.length; break;
      case "ArrowLeft": next = (index + tabs.length - 1) % tabs.length; break;
      case "Home": next = 0; break;
      case "End": next = tabs.length - 1; break;
      default: return;
    }
    event.preventDefault();
    selectFeature(next);
    tabs[next].tab.focus({preventScroll: true});
  });

  const linkedFeature = tabs.findIndex(({feature}) => "#" + feature.id === window.location.hash);
  selectFeature(Math.max(0, linkedFeature));
  return charts;
}

function recordingChart(charts) {
  const spectrumColors = [
    "#0a1027", "#261b52", "#512783", "#822d90", "#b43e85",
    "#df576d", "#f9855f", "#ffc37c", "#fff1ae"
  ];
  let data, range, cursors = [], progress = 0, cursorVisible = true;

  function element(parent, name, attributes, text) {
    const node = document.createElementNS(svgNamespace, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }

  function colorSpectrogram(defs, filterId) {
    const filter = element(defs, "filter", {
      id: filterId, x: "0%", y: "0%", width: "100%", height: "100%", "color-interpolation-filters": "sRGB"
    });
    // The spectrogram image stores intensity in its alpha channel.
    element(filter, "feColorMatrix", {
      type: "matrix", values: "0 0 0 1 0  0 0 0 1 0  0 0 0 1 0  0 0 0 0 1"
    });
    const transfer = element(filter, "feComponentTransfer", {});
    for (const [i, channel] of ["feFuncR", "feFuncG", "feFuncB"].entries()) {
      const tableValues = spectrumColors.map(color =>
        parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255).join(" ");
      element(transfer, channel, {type: "table", tableValues});
    }
  }

  function draw() {
    if (!data) return;
    const {duration, envelope, pitch, pitchStep, pitchStart, spectrum, energy, formants, centroid, activity, zeroCrossings} = data;
    const [start, end] = range;
    cursors = [];

    function lane(key, domain, ticks, render) {
      const chart = charts[key];
      const width = chart.clientWidth, height = chart.clientHeight;
      if (width < 90 || height < 45) return;
      chart.replaceChildren();
      chart.setAttribute("viewBox", `0 0 ${width} ${height}`);
      const defs = element(chart, "defs", {});
      const group = element(chart, "g", {class: "plot"});
      const left = 36, right = width - 8, top = 10, bottom = height - 24;
      const time = value => left + (right - left) * (value - start) / (end - start);
      const level = value => bottom - (bottom - top) * (value - domain[0]) / (domain[1] - domain[0]);
      const bounds = {x: left, y: top, width: right - left, height: bottom - top};
      element(group, "rect", {...bounds, rx: 3, class: "chart-lane"});
      const clipId = chart.id + "-clip";
      element(element(defs, "clipPath", {id: clipId}), "rect", bounds);
      const layer = element(group, "g", {"clip-path": "url(#" + clipId + ")"});
      render({layer, bounds, time, level, defs, prefix: chart.id});
      for (const tick of ticks) {
        const lineY = level(tick);
        element(group, "line", {x1: left, y1: lineY, x2: right, y2: lineY, class: "spectrum-gridline"});
        element(group, "text", {x: left - 3, y: lineY + 3, class: "axis-text", "text-anchor": "end"}, +tick.toFixed(1));
      }
      const percents = width < 420 ? [0, 50, 100] : [0, 25, 50, 75, 100];
      for (const percent of percents) {
        const tickX = left + (right - left) * percent / 100;
        element(group, "line", {x1: tickX, y1: top, x2: tickX, y2: bottom, class: "spectrum-gridline"});
        element(group, "text", {x: tickX, y: bottom + 15, class: "axis-text",
          "text-anchor": percent === 0 ? "start" : percent === 100 ? "end" : "middle"}, percent + "%");
      }
      const paths = ["playhead-halo", "playhead"].map(className =>
        element(group, "line", {y1: top, y2: bottom, class: className}));
      cursors.push({left, right, paths});
    }

    function trace(values, view, css, start = duration / values.length / 2, step = duration / values.length, maxJump = Infinity) {
      let path = "", previous = null;
      for (const [i, value] of values.entries()) {
        if (Number.isFinite(value)) {
          const x = view.time(start + i * step), y = view.level(value);
          path += previous !== null && Math.abs(value - previous) <= maxJump
            ? ` L${x},${y}` : ` M${x},${y} l.01,0`;
        }
        previous = value;
      }
      element(view.layer, "path", {d: path.trim(), class: "feature-line " + css});
    }

    lane("waveform", [-1, 1], [-1, 0, 1], view => {
      const points = envelope.map(([low, high], i) => {
        const x = view.time(duration * i / (envelope.length - 1));
        return [[x, view.level(high / 1000)], [x, view.level(low / 1000)]];
      });
      const upper = points.map(([high]) => high.join(",")).join(" L");
      const lower = points.toReversed().map(([, low]) => low.join(",")).join(" L");
      element(view.layer, "path", {d: "M" + upper + " L" + lower + " Z", class: "waveform"});
    });
    lane("pitch", [50, 500], [50, 250, 500],
         view => trace(pitch, view, "pitch", pitchStart, pitchStep));
    lane("spectrogram", [0, spectrum.maxKhz], [0, spectrum.maxKhz / 2, spectrum.maxKhz], ({layer, bounds, time, defs, prefix}) => {
      const filterId = prefix + "-colors";
      colorSpectrogram(defs, filterId);
      element(layer, "image", {
        href: spectrum.image, preserveAspectRatio: "none", filter: "url(#" + filterId + ")",
        x: time(0), y: bounds.y, width: time(duration) - time(0), height: bounds.height
      });
    });
    lane("energy", [-60, 0], [-60, -30, 0],
         view => trace(energy, view, "energy"));
    lane("formants", [0, 4], [0, 2, 4], view => {
      trace(formants.map(pair => pair[0] === null ? null : pair[0] / 1000), view, "formant-one", undefined, undefined, .32);
      trace(formants.map(pair => pair[1] === null ? null : pair[1] / 1000), view, "formant-two", undefined, undefined, .50);
    });
    lane("centroid", [0, spectrum.maxKhz], [0, spectrum.maxKhz],
         view => trace(centroid.map(value => value === null ? null : value / 1000), view, "centroid"));
    lane("activity", null, [], ({layer, bounds, time}) => {
      const colors = ["activity-track", "activity-other", "activity-periodic"];
      const step = duration / activity.length;
      let first = 0;
      for (let i = 1; i <= activity.length; i++) {
        const state = activity[first];
        if (activity[i] === state) continue;
        const x = time(first * step);
        element(layer, "rect", {x, y: bounds.y, width: time(i * step) - x, height: bounds.height, class: colors[state]});
        first = i;
      }
    });
    lane("zero-crossing", [0, 100], [0, 50, 100], view => trace(zeroCrossings, view, "crossing"));
    updateCursor(progress);
  }

  function updateCursor(value, visible = cursorVisible) {
    progress = value;
    if (visible !== cursorVisible) {
      cursorVisible = visible;
      for (const chart of Object.values(charts)) chart.classList.toggle("hide-playheads", !visible);
    }
    if (!visible) return;
    for (const {left, right, paths} of cursors) {
      const x = left + (right - left) * value;
      for (const path of paths) {
        path.setAttribute("x1", x);
        path.setAttribute("x2", x);
      }
    }
  }

  const observer = new ResizeObserver(draw);
  for (const chart of Object.values(charts)) observer.observe(chart);
  return {
    setClip(clip) {
      data = clip?.features;
      range = clip?.range;
      if (clip) draw();
      else {
        for (const chart of Object.values(charts)) chart.replaceChildren();
        cursors = [];
      }
    },
    updateCursor
  };
}

const controls = Object.fromEntries(
  ["previous", "next", "recording-select", "retry", "transcript", "progress", "progress-value", "status", "play-original", "play-reference"]
    .map(id => [id, document.getElementById(id)])
);
const selector = controls["recording-select"];
const referenceRate = document.getElementById("reference-rate");
const playButtonLabels = {original: "播放原录音", reference: "播放参考音"};
const featureCharts = createFeatureCharts();
const panels = Object.fromEntries(Object.entries(featureCharts).map(([kind, charts]) =>
  [kind, {
    kind, chart: recordingChart(charts),
    audio: document.getElementById(kind + "-audio"),
    button: controls["play-" + kind],
    clip: null,
    url: null
  }]
));
const panelList = Object.values(panels);
let samples = [];
let selectedIndex = 0;
let pendingLoad;
let playing;
let animation = 0;
let progress = 0;
const articulation = createArticulation(document.querySelector(".articulation"), seek, stopPlayback);
const assessment = createAssessment(document.querySelector(".assessment"), document.querySelector(".guidance"));

function setStatus(message, failed = false) {
  controls.status.textContent = message;
  controls.status.classList.toggle("error", failed);
  controls.retry.hidden = !failed;
}

function updateChartCursor(panel) {
  panel.chart.updateCursor(progress, !playing || playing.panel === panel);
}

function updateProgress(value, source) {
  progress = Math.max(0, Math.min(1, value));
  controls.progress.value = String(Math.round(1000 * progress));
  const percent = Math.round(100 * progress) + "%";
  controls["progress-value"].textContent = percent;
  controls.progress.setAttribute("aria-valuetext", percent);
  panelList.forEach(updateChartCursor);
  if (source !== "original") articulation.render(progress);
}

function seek(value) {
  articulation.showSentence();
  updateProgress(value);
  if (playing) playing.panel.audio.currentTime = playheadTime(playing.panel);
}

function updateButtons() {
  for (const panel of panelList) {
    const isPlaying = playing?.panel === panel;
    panel.button.disabled = !panel.clip;
    panel.button.textContent = isPlaying ? "暂停" : playButtonLabels[panel.kind];
    panel.button.setAttribute("aria-pressed", String(isPlaying));
  }
  referenceRate.disabled = !panels.reference.clip;
  controls.progress.disabled = !panelList.some(panel => panel.clip);
}

function stopPlayback() {
  const current = playing;
  playing = undefined;
  cancelAnimationFrame(animation);
  current?.panel.audio.pause();
  updateButtons();
}

function playheadTime(panel) {
  const [start, end] = panel.clip.range;
  return start + progress * (end - start);
}

function followPlayback(session) {
  if (session !== playing) return;
  const {audio, clip} = session.panel;
  const [start, end] = clip.range;
  updateProgress((audio.currentTime - start) / (end - start), session.panel.kind);
  if (audio.currentTime >= end || audio.ended) {
    updateProgress(1, session.panel.kind);
    stopPlayback();
  } else {
    animation = requestAnimationFrame(() => followPlayback(session));
  }
}

async function togglePlayback(panel) {
  if (!panel.clip) return;
  const wasPlaying = playing?.panel === panel;
  stopPlayback();
  if (wasPlaying) return;
  if (panel.kind === "reference") articulation.showSentence();
  else articulation.pauseWordPlayback();
  const session = {panel};
  playing = session;
  if (progress >= .999 || panel.kind === "reference") {
    updateProgress(progress >= .999 ? 0 : progress, panel.kind);
  } else panelList.forEach(updateChartCursor);
  updateButtons();
  try {
    panel.audio.currentTime = playheadTime(panel);
    await panel.audio.play();
    followPlayback(session);
  } catch {
    if (playing === session) {
      stopPlayback();
      setStatus("浏览器未能播放音频，可再次点击播放。", true);
    }
  }
}

function clearPanel(panel) {
  panel.clip = null;
  panel.audio.removeAttribute("src");
  panel.audio.load();
  if (panel.url) URL.revokeObjectURL(panel.url);
  panel.url = null;
  panel.chart.setClip(null);
}

async function request(url, signal) {
  const response = await fetch(url, {signal});
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new Error(details.error || "本地服务暂时无法读取音频。");
  }
  return response;
}

async function referenceWordRanges(recording, clip, sample) {
  const syllables = sample.syllables ?? [];
  if (!syllables.length) return [];
  const timing = sample.referenceTiming;
  if (timing?.ranges?.length === syllables.length && crypto.subtle) {
    const digest = await recording.arrayBuffer().then(bytes => crypto.subtle.digest("SHA-256", bytes)).catch(() => null);
    if (digest) {
      const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
      if (hex === timing.sourceSha256) return timing.ranges;
    }
  }

  // Older samples use the same reference segmentation as the acoustic assessment.
  const frames = assessmentFrames(clip);
  if (frames.length < 5 * syllables.length) return [];
  const boundaries = referenceBoundaries(frames, syllables);
  return syllables.map((_, i) => {
    const first = frames[boundaries[i]], last = frames[boundaries[i + 1] - 1];
    return [first.time - first.step / 2, last.time + last.step / 2];
  });
}

async function loadClip(panel, sample, signal) {
  const response = await request("./audio/" + panel.kind + "/" + sample.number + (panel.kind === "reference" ? ".wav" : "." + sample.originalFormat), signal);
  const recording = await response.blob();
  const reference = panel.kind === "reference";
  const clip = await prepareClip(recording, signal, reference ? 16000 : undefined);
  const wordRanges = reference ? await referenceWordRanges(recording, clip, sample) : null;
  signal.throwIfAborted();
  if (reference) articulation.setSentenceAudio(clip, wordRanges);
  panel.clip = clip;
  panel.url = URL.createObjectURL(clip.playable);
  panel.audio.src = panel.url;
  panel.chart.setClip(clip);
  updateChartCursor(panel);
  updateButtons();
}

async function loadSentenceAssessment(number, signal) {
  try {
    const response = await request("./data/assessment/" + number + ".json", signal);
    const result = await response.json();
    signal.throwIfAborted();
    assessment.showSentence(result);
  } catch (error) {
    if (!signal.aborted) assessment.showSentence(null, error.message);
  }
}

async function loadCharacterPractice(sample, signal) {
  const syllables = sample.syllables ?? [];
  try {
    const files = await Promise.all(sample.characterFiles.map(async url => {
      const response = await request(url, signal);
      return response.json();
    }));
    const recordings = Object.assign(Object.create(null), ...files);
    return syllables.map(({wordAudio, ...syllable}) => {
      const bytes = recordings[wordAudio?.fileKey];
      if (typeof bytes !== "string") return syllable;
      const {fileKey, ...timing} = wordAudio;
      return {...syllable, wordAudio: {...timing, url: "data:audio/wav;base64," + bytes}};
    });
  } catch (error) {
    if (!signal.aborted) console.error("单字音频载入失败", error);
    return syllables.map(({wordAudio, ...syllable}) => syllable);
  }
}

async function selectRecording(index) {
  const sample = samples[index];
  if (!sample) return;
  pendingLoad?.abort();
  const controller = new AbortController();
  pendingLoad = controller;
  selectedIndex = index;
  selector.value = String(index);
  controls.previous.disabled = index === 0;
  controls.next.disabled = index === samples.length - 1;
  stopPlayback();
  for (const panel of panelList) clearPanel(panel);
  articulation.setSyllables([]);
  assessment.reset("正在分析逐字发音…");
  updateProgress(0);
  updateButtons();
  controls.transcript.textContent = sample.text;
  setStatus("正在读取原录音和参考音…");
  const syllables = await loadCharacterPractice(sample, controller.signal);
  if (controller.signal.aborted) return;
  articulation.setSyllables(syllables);
  loadSentenceAssessment(sample.number, controller.signal);
  const results = await Promise.allSettled(panelList.map(panel => loadClip(panel, sample, controller.signal)));
  if (controller.signal.aborted) return;
  const errors = results.flatMap((result, index) => result.status === "rejected"
    ? [panelList[index].button.textContent.replace("播放", "") + " · " + result.reason.message]
    : []);
  if (panels.original.clip && panels.reference.clip) {
    try {
      assessment.showRows(assessPronunciation(syllables, panels.original.clip, panels.reference.clip));
    } catch (error) {
      console.error("逐字发音评测失败", error);
      assessment.showRows({message: "暂时无法生成逐字评分。"});
    }
  } else {
    assessment.showRows({message: "逐字评测需要载入原录音和参考音。"});
  }
  setStatus(errors.join("　"), errors.length > 0);
}

async function loadCatalog() {
  try {
    const response = await request("./data/samples.json?v=20261129-20");
    const catalog = await response.json();
    samples = catalog.filter(sample => !/[A-Za-zＡ-Ｚａ-ｚ]/u.test(sample.text));
    if (!samples.length) {
      controls.transcript.textContent = "没有符合条件的录音。";
      assessment.reset("暂无可评测的录音。");
      return;
    }
    selector.replaceChildren(...samples.map((sample, index) =>
      new Option(sample.number + " · " + sample.text, String(index))));
    selector.disabled = false;
    selectRecording(0);
  } catch (error) {
    controls.transcript.textContent = "示例数据读取失败";
    assessment.reset("无法读取录音清单。");
    setStatus(error.message, true);
  }
}

for (const panel of panelList) {
  panel.button.addEventListener("click", () => togglePlayback(panel));
}
referenceRate.addEventListener("change", () => {
  const rate = Number(referenceRate.value);
  const {audio} = panels.reference;
  audio.preservesPitch = true;
  audio.defaultPlaybackRate = rate;
  audio.playbackRate = rate;
});
selector.addEventListener("change", () => selectRecording(Number(selector.value)));
controls.previous.addEventListener("click", () => selectRecording(selectedIndex - 1));
controls.next.addEventListener("click", () => selectRecording(selectedIndex + 1));
controls.retry.addEventListener("click", () =>
  samples.length ? selectRecording(selectedIndex) : loadCatalog());
controls.progress.addEventListener("input", () => seek(Number(controls.progress.value) / 1000));
loadCatalog();
