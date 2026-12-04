const svgNamespace = "http://www.w3.org/2000/svg";

function createFeatureCharts() {
  const features = [
    ["waveform", "波形", "相对幅度", "--wave-ink"],
    ["pitch", "基频", "Hz", "--pitch-ink"],
    ["spectrogram", "语谱图", "kHz", "--spectrum-title"],
    ["energy", "能量", "dBFS", "--energy-ink"],
    ["formants", "共振峰", "kHz", "--formant-one-ink"],
    ["centroid", "频谱重心", "kHz", "--centroid-ink"],
    ["activity", "发声状态", "", "--text"],
    ["zero-crossing", "过零率", "%", "--crossing-ink"]
  ];
  const featureLegends = {
    formants: [
      {type: "line", color: "var(--formant-one-ink)", label: "F1 第一共振峰"},
      {type: "line", dashed: true, color: "var(--formant-two-ink)", label: "F2 第二共振峰"}
    ],
    activity: [
      {type: "swatch", color: "#3f4b63", label: "低能量"},
      {type: "swatch", color: "#54dcca", label: "有基频"},
      {type: "swatch", color: "#ffae67", label: "其他声段"}
    ]
  };
  const tracks = {original: "发音人原录音", reference: "发音人语音修复后参考音"};
  const charts = {original: {}, reference: {}};
  const tooltips = {original: {}, reference: {}};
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
    tabs.push({key, tab, feature});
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
    if (featureLegends[key]) {
      const legend = document.createElement("div");
      legend.className = "feature-legend";
      for (const entry of featureLegends[key]) {
        const item = document.createElement("span");
        item.className = "legend-item";
        const mark = document.createElement("span");
        if (entry.type === "swatch") {
          mark.className = "legend-swatch";
          mark.style.background = entry.color;
        } else {
          mark.className = "legend-line" + (entry.dashed ? " dashed" : "");
          mark.style.color = entry.color;
        }
        item.append(mark, entry.label);
        legend.append(item);
      }
      heading.append(legend);
    }

    const pair = document.createElement("div");
    pair.className = "feature-pair";
    for (const [kind, label] of Object.entries(tracks)) {
      const figure = document.createElement("figure");
      figure.className = "feature-track " + kind;
      const caption = document.createElement("figcaption");
      caption.textContent = label;
      const tooltip = document.createElement("div");
      tooltip.className = "chart-tooltip";
      tooltip.hidden = true;
      const svg = document.createElementNS(svgNamespace, "svg");
      svg.id = feature.id + "-" + kind;
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", label + "的" + name);
      figure.append(caption, tooltip, svg);
      pair.append(figure);
      charts[kind][key] = svg;
      tooltips[kind][key] = tooltip;
    }
    feature.append(heading, pair);
    list.append(feature);
  }

  function selectFeature(index) {
    if (index < 0 || index >= tabs.length) return;
    for (const [position, {tab, feature}] of tabs.entries()) {
      const selected = position === index;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      feature.hidden = !selected;
    }
  }

  function selectFeatureByKey(key) {
    const index = tabs.findIndex(item => item.key === key);
    if (index >= 0) selectFeature(index);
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
  return {
    charts,
    tooltips,
    selectFeatureByKey,
    selectFeatureByIndex: selectFeature
  };
}

function recordingChart(charts, tooltips, options = {}) {
  const spectrumColors = [
    "#0a1027", "#261b52", "#512783", "#822d90", "#b43e85",
    "#df576d", "#f9855f", "#ffc37c", "#fff1ae"
  ];
  let data, range, cursors = [], progress = 0, cursorVisible = true;
  let highlight = null;
  let highlightLayers = [];
  let trackMeta = new Map();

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
    const transfer = element(defs, "feComponentTransfer", {});
    for (const [i, channel] of ["feFuncR", "feFuncG", "feFuncB"].entries()) {
      const tableValues = spectrumColors.map(color =>
        parseInt(color.slice(1 + 2 * i, 3 + 2 * i), 16) / 255).join(" ");
      element(transfer, channel, {type: "table", tableValues});
    }
  }

  function renderHighlightLayer(entry) {
    const {layer, bounds, time} = entry;
    layer.replaceChildren();
    if (!highlight || !data || !range) return;
    const [wStart, wEnd] = highlight.range;
    const [rStart, rEnd] = range;
    if (!(wEnd > rStart && wStart < rEnd)) return;
    const x1 = Math.max(bounds.x, time(wStart));
    const x2 = Math.min(bounds.x + bounds.width, time(wEnd));
    if (x2 - x1 < 2) return;
    element(layer, "rect", {
      x: x1, y: bounds.y + 1, width: x2 - x1, height: Math.max(2, bounds.height - 2),
      rx: 2, class: "word-highlight"
    });
    if (highlight.label && x2 - x1 >= 10) {
      element(layer, "text", {
        x: (x1 + x2) / 2, y: bounds.y + 12,
        "text-anchor": "middle", class: "word-highlight-label"
      }, highlight.label);
    }
  }

  function readFeatureValue(key, ratio, yRatio) {
    if (!data || !range) return "";
    const [start, end] = range;
    const t = start + ratio * (end - start);
    const pct = Math.round(ratio * 100) + "%";
    const {duration, envelope, pitch, pitchStart, pitchStep, spectrum, energy, formants, centroid, activity, zeroCrossings} = data;
    const norm = Math.max(0, Math.min(1, t / duration));
    if (key === "waveform") {
      const idx = Math.min(envelope.length - 1, Math.max(0, Math.round(norm * (envelope.length - 1))));
      const [low, high] = envelope[idx] ?? [0, 0];
      const amp = Math.max(Math.abs(low), Math.abs(high)) / 1000;
      return `${pct} · 幅度 ${amp.toFixed(2)}`;
    }
    if (key === "pitch") {
      const idx = Math.round((t - pitchStart) / pitchStep);
      const hz = idx >= 0 && idx < pitch.length ? pitch[idx] : null;
      return `${pct} · ` + (Number.isFinite(hz) && hz > 0 ? `${Math.round(hz)} Hz` : "无基频");
    }
    if (key === "spectrogram") {
      const khz = Math.max(0, Math.min(spectrum.maxKhz, (1 - yRatio) * spectrum.maxKhz));
      return `${pct} · ${khz.toFixed(2)} kHz`;
    }
    const frame = Math.min(energy.length - 1, Math.max(0, Math.floor(norm * energy.length)));
    if (key === "energy") {
      const db = energy[frame];
      return `${pct} · ` + (Number.isFinite(db) ? `${db.toFixed(1)} dBFS` : "—");
    }
    if (key === "formants") {
      const [f1, f2] = formants[frame] ?? [null, null];
      const t1 = Number.isFinite(f1) ? (f1 / 1000).toFixed(2) : "—";
      const t2 = Number.isFinite(f2) ? (f2 / 1000).toFixed(2) : "—";
      return `F1 ${t1} / F2 ${t2} kHz`;
    }
    if (key === "centroid") {
      const c = centroid[frame];
      return `${pct} · ` + (Number.isFinite(c) ? `${(c / 1000).toFixed(2)} kHz` : "—");
    }
    if (key === "activity") {
      const state = activity[frame];
      const label = state === 2 ? "有基频" : state === 1 ? "其他声段" : "低能量";
      return `${pct} · ${label}`;
    }
    if (key === "zero-crossing") {
      const zcr = zeroCrossings[frame];
      return `${pct} · ` + (Number.isFinite(zcr) ? `${zcr.toFixed(1)}%` : "—");
    }
    return pct;
  }

  function draw() {
    if (!data) return;
    const {duration, envelope, pitch, pitchStart, pitchStep, spectrum, energy, formants, centroid, activity, zeroCrossings} = data;
    const [start, end] = range;
    cursors = [];
    highlightLayers = [];
    trackMeta = new Map();

    function lane(key, domain, ticks, render) {
      const chart = charts[key];
      const tooltip = tooltips[key];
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

      const hlLayer = element(group, "g", {"clip-path": "url(#" + clipId + ")"});
      const hlEntry = {layer: hlLayer, bounds, time};
      highlightLayers.push(hlEntry);
      renderHighlightLayer(hlEntry);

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
      const hoverLine = element(group, "line", {y1: top, y2: bottom, class: "hover-line", visibility: "hidden"});
      const paths = ["playhead-halo", "playhead"].map(className =>
        element(group, "line", {y1: top, y2: bottom, class: className}));
      cursors.push({left, right, paths});
      trackMeta.set(chart, {key, tooltip, left, right, top, bottom, hoverLine});
    }

    function trace(values, view, css, start = duration / values.length / 2, step = duration / values.length, maxJump = Infinity, areaCss = "") {
      let path = "", areaPath = "", segmentStart = null, lastPoint = null, previous = null;
      const baseY = view.bounds.y + view.bounds.height;
      for (const [i, value] of values.entries()) {
        if (Number.isFinite(value)) {
          const x = view.time(start + i * step), y = view.level(value);
          const connected = previous !== null && Math.abs(value - previous) <= maxJump;
          path += connected ? ` L${x},${y}` : ` M${x},${y} l.01,0`;
          if (areaCss) {
            if (!connected) {
              if (segmentStart !== null && lastPoint !== null) {
                areaPath += ` L${lastPoint[0]},${baseY} L${segmentStart[0]},${baseY} Z`;
              }
              segmentStart = [x, y];
              areaPath += ` M${x},${y}`;
            } else {
              areaPath += ` L${x},${y}`;
            }
            lastPoint = [x, y];
          }
        }
        previous = value;
      }
      if (areaCss && segmentStart !== null && lastPoint !== null) {
        areaPath += ` L${lastPoint[0]},${baseY} L${segmentStart[0]},${baseY} Z`;
        element(view.layer, "path", {d: areaPath.trim(), class: "feature-area " + areaCss});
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
         view => trace(energy, view, "energy", undefined, undefined, Infinity, "energy-area"));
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
    lane("zero-crossing", [0, 100], [0, 50, 100],
         view => trace(zeroCrossings, view, "crossing", undefined, undefined, Infinity, "crossing-area"));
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

  function setHighlight(wordRange, label = "") {
    const next = Array.isArray(wordRange) && Number.isFinite(wordRange[0]) && Number.isFinite(wordRange[1]) && wordRange[1] > wordRange[0]
      ? {range: wordRange, label} : null;
    if (highlight === null && next === null) return;
    if (highlight && next && highlight.label === next.label
        && highlight.range[0] === next.range[0] && highlight.range[1] === next.range[1]) return;
    highlight = next;
    for (const entry of highlightLayers) renderHighlightLayer(entry);
  }

  function bindInteractions(chart) {
    let dragging = false;
    function pointerCoords(event) {
      const meta = trackMeta.get(chart);
      if (!meta) return null;
      const rect = chart.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const svgX = (event.clientX - rect.left) * (chart.viewBox.baseVal.width || rect.width) / rect.width;
      const svgY = (event.clientY - rect.top) * (chart.viewBox.baseVal.height || rect.height) / rect.height;
      const ratio = Math.max(0, Math.min(1, (svgX - meta.left) / (meta.right - meta.left)));
      const yRatio = Math.max(0, Math.min(1, (svgY - meta.top) / (meta.bottom - meta.top)));
      const clampedX = meta.left + ratio * (meta.right - meta.left);
      return {meta, ratio, yRatio, clampedX};
    }

    function showHover(coords) {
      const {meta, ratio, yRatio, clampedX} = coords;
      meta.hoverLine.setAttribute("x1", clampedX);
      meta.hoverLine.setAttribute("x2", clampedX);
      meta.hoverLine.setAttribute("visibility", "visible");
      const text = readFeatureValue(meta.key, ratio, yRatio);
      if (text) {
        meta.tooltip.textContent = text;
        meta.tooltip.hidden = false;
      }
    }

    function hideHover() {
      const meta = trackMeta.get(chart);
      if (!meta) return;
      meta.hoverLine.setAttribute("visibility", "hidden");
      meta.tooltip.hidden = true;
    }

    chart.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !data) return;
      const coords = pointerCoords(event);
      if (!coords) return;
      dragging = true;
      chart.setPointerCapture?.(event.pointerId);
      showHover(coords);
      options.onSeek?.(coords.ratio);
    });
    chart.addEventListener("pointermove", event => {
      if (!data) return;
      const coords = pointerCoords(event);
      if (!coords) return;
      showHover(coords);
      if (dragging) options.onSeek?.(coords.ratio);
    });
    const endDrag = () => { dragging = false; };
    chart.addEventListener("pointerup", endDrag);
    chart.addEventListener("pointercancel", endDrag);
    chart.addEventListener("pointerleave", () => {
      if (!dragging) hideHover();
    });
  }

  const observer = new ResizeObserver(draw);
  for (const chart of Object.values(charts)) {
    observer.observe(chart);
    bindInteractions(chart);
  }
  return {
    setClip(clip) {
      data = clip?.features;
      range = clip?.range;
      if (clip) draw();
      else {
        for (const chart of Object.values(charts)) chart.replaceChildren();
        for (const tip of Object.values(tooltips)) tip.hidden = true;
        cursors = [];
        highlightLayers = [];
        trackMeta = new Map();
      }
    },
    updateCursor,
    setHighlight
  };
}

const controls = Object.fromEntries(
  ["previous", "next", "recording-select", "retry", "transcript", "progress", "progress-value", "status",
    "play-original", "play-reference", "play-ab", "toggle-loop", "shortcut-toggle", "shortcut-popover"]
    .map(id => [id, document.getElementById(id)])
);
const selector = controls["recording-select"];
const referenceRate = document.getElementById("reference-rate");
const referenceSpeedCache = SpeechSpeed.cache();
// Static exports set this attribute and ship the precomputed data and audio folders.
const staticMedia = document.documentElement.dataset.audioSource === "static";
const playButtonLabels = {original: "播放原录音", reference: "播放参考音"};
const featureUI = createFeatureCharts();

let samples = [];
let selectedIndex = 0;
let pendingLoad;
let playing;
let animation = 0;
let progress = 0;
let loopEnabled = false;
let abMode = false;
let abTimer = 0;
let lastTrackKind = "original";
let transcriptButtons = [];
let currentAssessmentRows = [];
let currentReferenceWordRanges = [];

function clearAbTimer() {
  if (abTimer) {
    clearTimeout(abTimer);
    abTimer = 0;
  }
}

function exitAbMode() {
  clearAbTimer();
  abMode = false;
  updateButtons();
}

const panels = Object.fromEntries(Object.entries(featureUI.charts).map(([kind, charts]) =>
  [kind, {
    kind,
    chart: recordingChart(charts, featureUI.tooltips[kind], {onSeek: value => seek(value)}),
    audio: document.getElementById(kind + "-audio"),
    button: controls["play-" + kind],
    clip: null,
    url: null
  }]
));
const panelList = Object.values(panels);

const articulation = createArticulation(document.querySelector(".articulation"), seek, stopPlayback, {
  onSyllableSelect(index, mode) {
    syncActiveSyllable(index, {scroll: mode === "word"});
  }
});

const assessment = createAssessment(document.querySelector(".assessment"), document.querySelector(".guidance"), {
  onSelectSyllable(index) {
    selectSyllableFromUI(index);
  },
  onInspectFeature(index, featureKey) {
    featureUI.selectFeatureByKey(featureKey);
    selectSyllableFromUI(index);
  }
});

function syncActiveSyllable(index, {scroll = false} = {}) {
  const active = Number.isInteger(index) ? index : -1;
  for (const [i, btn] of transcriptButtons.entries()) {
    btn.classList.toggle("is-active", i === active);
  }
  assessment.highlightSyllable(active, {scroll});

  const row = active >= 0 ? currentAssessmentRows[active] : null;
  const origRange = row?.range ?? null;
  const refRange = active >= 0 ? (currentReferenceWordRanges[active] ?? null) : null;
  const label = row?.character ?? "";
  panels.original.chart.setHighlight(origRange, label);
  panels.reference.chart.setHighlight(refRange, label);
}

function selectSyllableFromUI(index) {
  exitAbMode();
  articulation.selectAndPlayWord(index);
  syncActiveSyllable(index, {scroll: true});
}

function renderTranscript(sample) {
  transcriptButtons = [];
  if (!sample) {
    controls.transcript.textContent = "正在读取示例数据…";
    return;
  }
  const text = sample.text || "";
  const syllables = sample.syllables ?? [];
  const fragment = document.createDocumentFragment();
  let syllableCursor = 0;
  for (const ch of text) {
    const matched = syllables[syllableCursor];
    if (matched && matched.character === ch) {
      const idx = syllableCursor;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sentence-char";
      btn.textContent = ch;
      btn.title = `点击试听「${ch}」`;
      btn.addEventListener("click", () => selectSyllableFromUI(idx));
      transcriptButtons.push(btn);
      fragment.append(btn);
      syllableCursor++;
    } else {
      const punct = document.createElement("span");
      punct.className = "sentence-punct";
      punct.textContent = ch;
      fragment.append(punct);
    }
  }
  controls.transcript.replaceChildren(fragment);
}

function applyTranscriptBadges(rows) {
  for (const [i, btn] of transcriptButtons.entries()) {
    const score = rows?.[i]?.wordScore;
    if (Number.isFinite(score)) {
      btn.dataset.scoreState = score >= 80 ? "pass" : score < 60 ? "attention" : "mid";
    } else {
      delete btn.dataset.scoreState;
    }
  }
}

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
  exitAbMode();
  articulation.showSentence();
  updateProgress(value);
  if (playing && (playing.panel.kind !== "reference" || playing.mapping)) {
    const position = playheadTime(playing.panel);
    playing.panel.audio.currentTime = playing.mapping ? playing.mapping.toMedia(position) : position;
  }
}

function updateButtons() {
  for (const panel of panelList) {
    const isPlaying = playing?.panel === panel;
    panel.button.disabled = !panel.clip;
    panel.button.textContent = isPlaying ? (playing.preparing ? "准备慢速音…" : "暂停") : playButtonLabels[panel.kind];
    panel.button.setAttribute("aria-pressed", String(isPlaying));
  }
  const hasBoth = Boolean(panels.original.clip && panels.reference.clip);
  const hasAny = panelList.some(panel => panel.clip);
  controls["play-ab"].disabled = !hasBoth;
  controls["play-ab"].setAttribute("aria-pressed", String(abMode));
  controls["play-ab"].textContent = abMode ? "停止连播" : "对照连播";
  controls["toggle-loop"].disabled = !hasAny;
  controls["toggle-loop"].setAttribute("aria-pressed", String(loopEnabled));
  referenceRate.disabled = !panels.reference.clip;
  controls.progress.disabled = !hasAny;
  if (typeof syncArticulationModalControls === "function") syncArticulationModalControls();
}

function stopPlayback(keepAb = false) {
  if (!keepAb) clearAbTimer();
  if (!keepAb) abMode = false;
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
  const sourceTime = session.mapping ? session.mapping.toSource(audio.currentTime) : audio.currentTime;
  updateProgress((sourceTime - start) / (end - start), session.panel.kind);
  if (sourceTime >= end || audio.ended) {
    if (abMode) {
      updateProgress(1, session.panel.kind);
      const finishedKind = session.panel.kind;
      stopPlayback(true);
      if (finishedKind === "original" && panels.reference.clip) {
        abTimer = setTimeout(() => {
          abTimer = 0;
          if (abMode) startPanelPlayback(panels.reference, {fromStart: true, keepAb: true});
        }, 280);
      } else if (finishedKind === "reference" && loopEnabled && panels.original.clip) {
        abTimer = setTimeout(() => {
          abTimer = 0;
          if (abMode) startPanelPlayback(panels.original, {fromStart: true, keepAb: true});
        }, 280);
      } else {
        exitAbMode();
      }
      return;
    }
    if (loopEnabled) {
      updateProgress(0, session.panel.kind);
      audio.currentTime = session.mapping ? session.mapping.toMedia(start) : start;
      animation = requestAnimationFrame(() => followPlayback(session));
      return;
    }
    updateProgress(1, session.panel.kind);
    stopPlayback();
  } else {
    animation = requestAnimationFrame(() => followPlayback(session));
  }
}

async function startPanelPlayback(panel, {fromStart = false, keepAb = false} = {}) {
  if (!panel.clip) return;
  stopPlayback(keepAb);
  lastTrackKind = panel.kind;
  if (panel.kind === "reference") {
    articulation.showSentence();
  } else {
    articulation.pauseWordPlayback();
  }
  const rate = panel.kind === "reference" ? Number(referenceRate.value) : 1;
  const session = {panel, preparing: rate < .75};
  playing = session;
  if (fromStart || progress >= .999 || panel.kind === "reference") {
    updateProgress(fromStart || progress >= .999 ? 0 : progress, panel.kind);
  } else {
    panelList.forEach(updateChartCursor);
  }
  updateButtons();
  try {
    if (panel.kind === "reference") {
      session.mapping = await referenceSpeedCache.get(panel.url, rate, panel.clip.playable);
      if (playing !== session) return;
      SpeechSpeed.apply(panel.audio, session.mapping, playheadTime(panel));
    } else {
      panel.audio.currentTime = playheadTime(panel);
    }
    await panel.audio.play();
    if (playing !== session) return;
    session.preparing = false;
    updateButtons();
    followPlayback(session);
  } catch {
    if (playing === session) {
      stopPlayback();
      setStatus("浏览器未能播放音频，可再次点击播放。", true);
    }
  }
}

async function togglePlayback(panel) {
  if (!panel.clip) return;
  const wasPlaying = playing?.panel === panel && !abMode;
  exitAbMode();
  if (wasPlaying) {
    stopPlayback();
    return;
  }
  await startPanelPlayback(panel);
}

function toggleAbPlayback() {
  if (!panels.original.clip || !panels.reference.clip) return;
  if (abMode) {
    exitAbMode();
    stopPlayback();
    return;
  }
  abMode = true;
  startPanelPlayback(panels.original, {fromStart: true, keepAb: true});
}

function clearPanel(panel) {
  panel.clip = null;
  panel.audio.removeAttribute("src");
  panel.audio.load();
  if (panel.kind === "reference") referenceSpeedCache.clear();
  if (panel.url) URL.revokeObjectURL(panel.url);
  panel.url = null;
  panel.chart.setHighlight(null);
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
  const {kind} = panel;
  const extension = kind === "reference" ? "wav" : sample.originalFormat;
  const url = staticMedia ? `./audio/${kind}/${sample.number}.${extension}` : `/api/${kind}/${sample.number}`;
  const response = await request(url, signal);
  const recording = await response.blob();
  const reference = panel.kind === "reference";
  const clip = await prepareClip(recording, signal, reference ? 16000 : undefined);
  const wordRanges = reference ? await referenceWordRanges(recording, clip, sample) : null;
  signal.throwIfAborted();
  if (reference) {
    currentReferenceWordRanges = wordRanges ?? [];
    articulation.setSentenceAudio(clip, wordRanges);
  }
  panel.clip = clip;
  panel.url = URL.createObjectURL(clip.playable);
  panel.audio.src = panel.url;
  panel.chart.setClip(clip);
  updateChartCursor(panel);
  updateButtons();
}

async function loadSentenceAssessment(number, signal) {
  try {
    const url = staticMedia ? `./data/assessment/${number}.json` : `/api/assessment/${number}`;
    const response = await request(url, signal);
    const result = await response.json();
    signal.throwIfAborted();
    assessment.showSentence(result);
  } catch (error) {
    if (!signal.aborted) assessment.showSentence(null, error.message);
  }
}

async function staticWordAudio(sample, signal) {
  const syllables = sample.syllables ?? [];
  try {
    const packs = await Promise.all((sample.characterFiles ?? []).map(async url => {
      const response = await request(url, signal);
      return response.json();
    }));
    const files = Object.assign(Object.create(null), ...packs);
    return syllables.map(({wordAudio, ...syllable}) => {
      const waveform = files[wordAudio?.fileKey];
      if (typeof waveform !== "string") return syllable;
      const {fileKey, ...timing} = wordAudio;
      return {...syllable, wordAudio: {...timing, url: "data:audio/wav;base64," + waveform}};
    });
  } catch (error) {
    if (!signal.aborted) console.warn("无法读取单字音频包", error.message);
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
  exitAbMode();
  stopPlayback();
  currentAssessmentRows = [];
  currentReferenceWordRanges = [];
  for (const panel of panelList) clearPanel(panel);
  renderTranscript(sample);
  articulation.setSyllables([]);
  assessment.reset("正在分析逐字发音…");
  updateProgress(0);
  updateButtons();
  setStatus("正在读取原录音和参考音…");
  const syllables = staticMedia ? await staticWordAudio(sample, controller.signal) : sample.syllables ?? [];
  if (controller.signal.aborted) return;
  articulation.setSyllables(syllables);
  loadSentenceAssessment(sample.number, controller.signal);
  const results = await Promise.allSettled(panelList.map(panel => loadClip(panel, sample, controller.signal)));
  if (controller.signal.aborted) return;
  const errors = results.flatMap((result, idx) => result.status === "rejected"
    ? [panelList[idx].button.textContent.replace("播放", "") + " · " + result.reason.message]
    : []);
  if (panels.original.clip && panels.reference.clip) {
    try {
      const evalResult = assessPronunciation(syllables, panels.original.clip, panels.reference.clip);
      currentAssessmentRows = evalResult.rows ?? [];
      assessment.showRows(evalResult);
      articulation.setScoreBadges(currentAssessmentRows);
      applyTranscriptBadges(currentAssessmentRows);
      syncActiveSyllable(articulation.getActiveSyllable());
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
    const response = await request(staticMedia ? "./data/samples.json" : "/api/samples");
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
controls["play-ab"].addEventListener("click", toggleAbPlayback);
controls["toggle-loop"].addEventListener("click", () => {
  loopEnabled = !loopEnabled;
  updateButtons();
});

const shortcutBtn = controls["shortcut-toggle"];
const shortcutPopover = controls["shortcut-popover"];
function setShortcutPopover(open) {
  shortcutPopover.hidden = !open;
  shortcutBtn.setAttribute("aria-expanded", String(open));
}
shortcutBtn.addEventListener("click", event => {
  event.stopPropagation();
  setShortcutPopover(shortcutPopover.hidden);
});
document.addEventListener("click", event => {
  if (!shortcutPopover.hidden && !shortcutPopover.contains(event.target) && event.target !== shortcutBtn) {
    setShortcutPopover(false);
  }
});

document.addEventListener("keydown", event => {
  if (event.ctrlKey || event.metaKey || artModal?.open) return;
  const target = event.target;
  const tag = target?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || target?.isContentEditable) return;

  if (event.key === "Escape" && !shortcutPopover.hidden) {
    setShortcutPopover(false);
    return;
  }
  if (event.altKey && event.key === "ArrowLeft") {
    event.preventDefault();
    if (selectedIndex > 0) selectRecording(selectedIndex - 1);
    return;
  }
  if (event.altKey && event.key === "ArrowRight") {
    event.preventDefault();
    if (selectedIndex < samples.length - 1) selectRecording(selectedIndex + 1);
    return;
  }
  if (event.altKey) return;

  if (event.code === "Space") {
    if (tag === "BUTTON") return;
    event.preventDefault();
    if (playing) {
      exitAbMode();
      stopPlayback();
    } else if (articulation.isWordSelected()) {
      document.querySelector(".articulation-word-play")?.click();
    } else {
      const targetPanel = panels[lastTrackKind]?.clip ? panels[lastTrackKind] : panels.original;
      togglePlayback(targetPanel);
    }
    return;
  }
  if (/^[1-8]$/.test(event.key)) {
    featureUI.selectFeatureByIndex(Number(event.key) - 1);
    return;
  }
  if (event.key === "r" || event.key === "R") {
    if (articulation.replayCurrentWord()) return;
    const targetPanel = panels[lastTrackKind]?.clip ? panels[lastTrackKind] : panels.original;
    if (targetPanel.clip) {
      exitAbMode();
      startPanelPlayback(targetPanel, {fromStart: true});
    }
    return;
  }
  if (event.key === "l" || event.key === "L") {
    if (!controls["toggle-loop"].disabled) {
      loopEnabled = !loopEnabled;
      updateButtons();
    }
  }
});

referenceRate.addEventListener("change", () => {
  const modalRate = document.getElementById("art-modal-rate");
  if (modalRate) modalRate.value = referenceRate.value;
  const ref = panels.reference;
  if (playing?.panel === ref) {
    if (playing.mapping) {
      const [start, end] = ref.clip.range;
      const time = playing.mapping.toSource(ref.audio.currentTime);
      updateProgress((time - start) / (end - start), "reference");
    }
    startPanelPlayback(ref, {keepAb: abMode});
  }
});

// Articulation High-Resolution Zoom Modal
const artModal = document.getElementById("articulation-modal");
const artModalSentenceBtn = document.getElementById("art-modal-sentence-play");
const artModalRate = document.getElementById("art-modal-rate");
const artZoomButton = document.getElementById("articulation-zoom-open");

function syncArticulationModalControls() {
  if (!artModalSentenceBtn) return;
  const refClip = panels.reference.clip;
  const isRefPlaying = playing?.panel === panels.reference && !abMode;
  artModalSentenceBtn.disabled = !refClip;
  artModalSentenceBtn.textContent = isRefPlaying ? (playing.preparing ? "准备整句慢速音…" : "暂停整句参考音") : "播放整句参考音";
  artModalSentenceBtn.setAttribute("aria-pressed", String(isRefPlaying));
  if (artModalRate) {
    artModalRate.disabled = !refClip;
    artModalRate.value = referenceRate.value;
  }
}

function openArticulationModal(viewMode) {
  if (!artModal || artModal.open) return;
  artModal.showModal();
  if (viewMode) articulation.setView(viewMode);
  articulation.moveScene();
  syncArticulationModalControls();
  requestAnimationFrame(() => articulation.redraw());
}

if (artModal) {
  articulation.setZoomMirror({
    root: artModal,
    isOpen: () => artModal.open,
    sideCanvas: document.getElementById("art-modal-side-canvas"),
    frontCanvas: document.getElementById("art-modal-front-canvas"),
    reading: document.getElementById("art-modal-reading"),
    stageList: document.getElementById("art-modal-stages"),
    syllableList: document.getElementById("art-modal-syllables"),
    wordPlay: document.getElementById("art-modal-word-play"),
    wordLoop: document.getElementById("art-modal-word-loop")
  });
  artZoomButton.addEventListener("click", () => openArticulationModal());
  document.querySelector(".articulation-side")?.addEventListener("click", () => openArticulationModal("side"));
  document.querySelector(".articulation-front")?.addEventListener("click", () => openArticulationModal("front"));
  document.getElementById("art-modal-close").addEventListener("click", () => artModal.close());
  artModal.addEventListener("click", event => {
    if (event.target === artModal) artModal.close();
  });
  artModal.addEventListener("close", () => {
    articulation.moveScene();
    requestAnimationFrame(() => articulation.redraw());
    artZoomButton.focus();
  });
  document.getElementById("art-modal-word-play")?.addEventListener("click", () => articulation.toggleWordPlay());
  document.getElementById("art-modal-word-loop")?.addEventListener("click", () => articulation.toggleWordLoop());
  artModalSentenceBtn?.addEventListener("click", () => togglePlayback(panels.reference));
  artModalRate?.addEventListener("change", () => {
    referenceRate.value = artModalRate.value;
    referenceRate.dispatchEvent(new Event("change"));
  });
  window.addEventListener("resize", () => {
    if (artModal.open) articulation.redraw();
  });
}

selector.addEventListener("change", () => selectRecording(Number(selector.value)));
controls.previous.addEventListener("click", () => selectRecording(selectedIndex - 1));
controls.next.addEventListener("click", () => selectRecording(selectedIndex + 1));
controls.retry.addEventListener("click", () =>
  samples.length ? selectRecording(selectedIndex) : loadCatalog());
controls.progress.addEventListener("input", () => seek(Number(controls.progress.value) / 1000));
loadCatalog();
