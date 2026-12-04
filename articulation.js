// Schematic Mandarin articulation targets. Coordinates describe a drawing, not measurements.
const ARTICULATION_REST = {jaw: 5, lips: 0, tipX: 156, tipY: 159, blade: 145, back: 141, velum: 0};
const MANDARIN_ONSETS = {
  b: "bilabial", p: "bilabial", m: "bilabialNasal", f: "labiodental",
  d: "alveolar", t: "alveolar", n: "alveolarNasal", l: "lateral",
  z: "dental", c: "dental", s: "dentalFriction",
  zh: "retroflex", ch: "retroflex", sh: "retroflexFriction", r: "retroflexFriction",
  j: "palatal", q: "palatal", x: "palatalFriction",
  g: "velar", k: "velar", h: "velarFriction"
};
const ARTICULATION_TARGETS = {
  bilabial: ["双唇闭合", "口轮匝肌收缩，上下唇相合，再打开。", {jaw: 0, lips: 5}, [122, 135]],
  bilabialNasal: ["双唇鼻音", "口轮匝肌收缩，双唇闭合。软腭下降，气流经鼻腔。", {jaw: 0, lips: 5, velum: 1}, [122, 135]],
  labiodental: ["唇齿相接", "下唇轻靠上门齿，保留窄缝。", {jaw: 1, lips: -3}, [143, 134]],
  alveolar: ["舌尖抵上齿龈", "舌尖抬起，短暂抵住上齿龈。", {jaw: 3, tipX: 173, tipY: 117}, [174, 117]],
  alveolarNasal: ["舌尖鼻音", "舌尖抵住上齿龈，软腭下降。", {jaw: 3, tipX: 173, tipY: 117, velum: 1}, [174, 117]],
  lateral: ["舌尖抵上齿龈", "舌尖抵住上齿龈，气流从舌两侧通过。", {jaw: 3, tipX: 173, tipY: 117}, [174, 117]],
  dental: ["舌尖前部成阻", "舌尖靠近上门齿背，先成阻再放开。", {jaw: 2, tipX: 157, tipY: 123, blade: 131}, [157, 123]],
  dentalFriction: ["舌尖前部留窄缝", "舌尖靠近上门齿背，气流通过窄缝。", {jaw: 2, tipX: 157, tipY: 129, blade: 133}, [157, 125]],
  retroflex: ["舌尖上抬", "舌尖抬向上齿龈后方，短暂成阻。", {jaw: 5, tipX: 190, tipY: 110, blade: 142}, [191, 110]],
  retroflexFriction: ["舌尖抬向齿龈后方", "舌尖上抬稍向后，上方保留通道。", {jaw: 5, tipX: 189, tipY: 118, blade: 141}, [190, 113]],
  palatal: ["舌面前部抬高", "舌尖放低，舌面前部抬向硬腭前段。", {jaw: 4, tipY: 151, blade: 112, back: 133}, [203, 110]],
  palatalFriction: ["舌面前部留窄缝", "舌尖放低，舌面前部靠近硬腭，留出窄缝。", {jaw: 4, tipY: 151, blade: 119, back: 134}, [203, 113]],
  velar: ["舌根抬向软腭", "舌后部抬起，抵住软腭。", {jaw: 5, back: 114}, [258, 114]],
  velarFriction: ["舌根靠近软腭", "舌后部上抬，在软腭下方留出通道。", {jaw: 5, back: 122}, [258, 118]],
  velarNasal: ["舌根鼻音", "舌后部抬至软腭，气流经鼻腔。", {jaw: 5, back: 119, velum: 1}, [258, 117]],
  a: ["张口", "下颌下降，舌身放低，双唇自然打开。观察下颌下方的舌骨上肌群。", {jaw: 23, tipY: 171, blade: 159, back: 149}],
  o: ["圆唇", "双唇略向前收圆，舌身后缩。", {jaw: 12, lips: 15, tipY: 165, blade: 149, back: 133}],
  e: ["舌身偏后、展唇", "舌身向后略抬，双唇保持自然。", {jaw: 12, lips: -4, tipY: 163, blade: 146, back: 133}],
  ê: ["舌面前移", "舌面前部略抬，双唇自然展开。", {jaw: 12, lips: -4, tipY: 155, blade: 133, back: 142}],
  i: ["前高舌位、展唇", "舌面前部抬高，双唇向两侧舒展。", {jaw: 4, lips: -8, tipY: 150, blade: 120, back: 133}],
  u: ["后高舌位、圆唇", "舌后部抬高，双唇收圆并略向前。", {jaw: 5, lips: 20, tipY: 160, blade: 147, back: 124}],
  ü: ["前高舌位、圆唇", "保持靠前而高的舌位，同时收圆双唇。", {jaw: 5, lips: 19, tipY: 150, blade: 120, back: 135}],
  apical: ["舌尖韵母", "延续靠前的舌尖位置，保持窄通道。", {jaw: 4, tipX: 159, tipY: 134, blade: 137}],
  rhotic: ["卷舌韵母", "舌尖向上、向后抬起，双唇略开。", {jaw: 9, tipX: 187, tipY: 127, blade: 147}]
};
const ZERO_INITIAL_FINALS = {
  yi: "i", ya: "ia", ye: "iê", yao: "iao", you: "iou", yan: "ian", yin: "in",
  yang: "iang", ying: "ing", yong: "ung", yu: "ü", yue: "üê", yuan: "üan", yun: "ün",
  wu: "u", wa: "ua", wo: "uo", wai: "uai", wei: "uei", wan: "uan", wen: "uen", wang: "uang", weng: "ueng"
};
const ASPIRATED = new Set(["p", "t", "k", "c", "ch", "q"]);
const RELEASE_POSES = {
  bilabial: {jaw: 9, lips: 1},
  alveolar: {jaw: 7, tipY: 135},
  velar: {jaw: 8, back: 132},
  dental: {jaw: 5, tipY: 129},
  retroflex: {jaw: 7, tipY: 121},
  palatal: {jaw: 7, blade: 121}
};
const AFFRICATE_PLACES = new Set(["dental", "retroflex", "palatal"]);

function articulationStages(pinyin) {
  const syllable = pinyin.replace(/[1-5]$/, "");
  const onset = syllable.match(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcs])/u)?.[0] ?? "";
  let final = ZERO_INITIAL_FINALS[syllable] ?? syllable.slice(onset.length);
  if (/^[jqx]$/.test(onset)) final = final.replace(/^u/u, "ü");
  final = ({iu: "iou", ui: "uei", un: "uen", ong: "ung"})[final] ?? final;
  final = final.replace(/^(i|ü)e/u, "$1ê").replace(/^(i|ü)an$/u, "$1ên");
  const steps = [];
  function add(target, label, weight) {
    const [title, detail, pose, marker] = ARTICULATION_TARGETS[target];
    const flow = /Nasal$/.test(target) ? "nasal" : target === "lateral" ? "lateral"
      : /Friction$/.test(target) && onset !== "r" || target === "labiodental" ? "frication" : null;
    const voiced = flow === "nasal" || flow === "lateral" || onset === "r" || label.startsWith("韵母");
    steps.push({target, title, detail, label, weight, pose: {...ARTICULATION_REST, ...pose}, marker, flow, voiced});
  }
  if (onset) {
    const target = MANDARIN_ONSETS[onset];
    const release = RELEASE_POSES[target];
    add(target, "声母 " + onset, release ? .32 : .44);
    if (release) {
      const aspirated = ASPIRATED.has(onset);
      const affricate = AFFRICATE_PLACES.has(target);
      const pose = {...steps[0].pose, ...release};
      if (affricate) {
        steps.push({
          target,
          title: aspirated ? "放开阻碍，先形成摩擦" : "摩擦释放 · 不送气",
          detail: aspirated ? "口腔形成窄缝，气流先产生摩擦，随后送气。"
            : "口腔形成窄缝，有短暂摩擦，随后很快进入韵母。",
          label: aspirated ? "摩擦释放" : "摩擦释放 · 不送气",
          pose, flow: "frication", weight: .18
        });
      }
      if (aspirated || !affricate) {
        steps.push({
          target,
          title: aspirated ? "送气释放" : "短促释放 · 不送气",
          detail: aspirated ? "阻碍打开后，先有一股明显的气流，再进入韵母。"
            : "阻碍打开时气流短促，很快进入韵母。",
          label: aspirated ? "送气" : "释放 · 不送气",
          pose: aspirated ? {...pose, jaw: pose.jaw + 3} : pose,
          flow: aspirated ? "aspiration" : "burst", weight: aspirated ? .37 : .10
        });
      }
    }
  }
  if (final === "er") {
    add("rhotic", "韵母 er", 1);
    return steps;
  }
  if (final === "i" && /^(z|c|s|zh|ch|sh|r)$/.test(onset)) {
    add(onset.length > 1 || onset === "r" ? "rhotic" : "apical", "韵母 i", 1);
    return steps;
  }
  const coda = final.match(/(?:ng|n)$/)?.[0];
  const vowels = coda ? final.slice(0, -coda.length) : final;
  for (const [index, vowel] of [...vowels].entries()) {
    if (ARTICULATION_TARGETS[vowel]) {
      const label = vowels.length > 1 ? "韵母 " + (index + 1) : "韵母";
      add(vowel, label + " · " + vowel, index === 0 && vowels.length > 1 && /[iuü]/u.test(vowel) ? .37 : .72);
    }
  }
  if (coda) add(coda === "n" ? "alveolarNasal" : "velarNasal", "鼻音收尾 " + coda, .42);
  return steps.length ? steps : [{
    title: "保留该字的播放位置", detail: "此字符暂无普通话口型示意。", label: "未注音",
    weight: 1, pose: ARTICULATION_REST
  }];
}

function toneMarks(pinyin) {
  const digits = ["", "\u0304", "\u0301", "\u030c", "\u0300", ""];
  const plain = pinyin.replace(/[1-5]$/, "");
  const position = plain.includes("a") ? plain.indexOf("a")
    : plain.includes("e") ? plain.indexOf("e")
    : plain.includes("ou") ? plain.indexOf("ou")
    : Math.max(plain.search(/[aeiouüê][^aeiouüê]*$/u), /^[mn]+g?$/.test(plain) ? 0 : -1);
  return position < 0 || !pinyin ? plain
    : (plain.slice(0, position + 1) + digits[Number(pinyin.at(-1))] + plain.slice(position + 1)).normalize("NFC");
}

function articulationCanvas(canvas, width, height) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cssScale = canvas.clientWidth ? Math.max(1, Math.min(2.6, canvas.clientWidth / width)) : 1;
  const density = Math.min((window.devicePixelRatio || 1) * cssScale, 4);
  const pixelWidth = Math.round(width * density), pixelHeight = Math.round(height * density);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  return ctx;
}

function activeAnatomyParts(pose, marker, flow) {
  const active = new Set();
  if (pose.velum > .4) active.add("软腭");
  if (Math.abs(pose.lips) >= 3 || flow) active.add("嘴唇");
  if (pose.jaw >= 11) active.add("下颌");
  if (marker) {
    const [mx] = marker;
    if (mx <= 145) active.add("嘴唇");
    else if (mx <= 195) active.add("舌尖");
    else if (mx <= 235) active.add("硬腭");
    else active.add("软腭");
  } else {
    if (pose.tipY <= 145 || Math.abs(pose.tipX - ARTICULATION_REST.tipX) > 6) active.add("舌尖");
    if (pose.blade <= 135) active.add("硬腭");
    if (pose.back <= 130) active.add("软腭");
  }
  return active;
}

function paintArticulation(canvas, pose, marker, flow, flowProgress = 0, highlightParts = null, showAir = true) {
  const ctx = articulationCanvas(canvas, 440, 270);
  if (!ctx) return;
  function path(shape, fill, stroke, line = 1.5) {
    const outline = new Path2D(shape);
    if (fill) { ctx.fillStyle = fill; ctx.fill(outline); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(outline); }
  }
  const {jaw, lips, tipX, tipY, blade, back, velum} = pose;
  const lipX = 124 - lips;
  const lowerLipY = lips < 0 && jaw < 2 ? 134 : 135 + jaw * .8;
  ctx.save();
  ctx.translate(50, 65);
  ctx.scale(.66, .84);
  const gradient = ctx.createLinearGradient(136, 45, 310, 198);
  gradient.addColorStop(0, "#955962");
  gradient.addColorStop(1, "#452d4b");
  path(`M148 37 Q218 9 279 48 Q312 75 312 118 L318 204 L284 209 L270 183
    Q230 ${186 + jaw} 175 ${183 + jaw * .8} Q130 ${181 + jaw * .8} ${lipX} ${lowerLipY}
    L${lipX} 135 Q123 122 129 112 L122 104 L105 100 Q101 97 110 86 Q125 73 128 56 Q136 43 148 37Z`,
    gradient, "#d48989", 1.6);
  path("M131 94 Q151 62 196 67 Q243 65 267 99 L267 108 Q234 84 204 88 Q161 87 140 105Z",
    "#304253de", "#d7acb39c", 1.25);
  path(`M${lipX} 135 Q145 129 162 119 Q187 100 229 100 Q252 100 270 115
    Q288 124 295 148 L298 185 Q280 175 261 177 Q219 ${183 + jaw * .6} 162 ${163 + jaw}
    Q138 ${149 + jaw} ${lipX} ${lowerLipY}Z`, "#231922", "#bc7b86");
  path("M150 128 Q181 100 229 100 Q247 99 258 106", "", "#e8b6a1", 3);
  const softPalate = ctx.createLinearGradient(262, 107, 293, 132);
  softPalate.addColorStop(0, "#e9b2b4");
  softPalate.addColorStop(1, "#9d6272");
  path(`M256 106 Q274 108 289 ${114 + velum * 13} Q295 ${115 + velum * 18} 289 ${124 + velum * 18}
    Q286 ${129 + velum * 16} 281 ${121 + velum * 12} Q271 113 256 112Z`, softPalate, "#f1bbbd", 1);
  path(`M153 ${158 + jaw} Q178 ${173 + jaw} 223 ${176 + jaw * .6} Q259 ${178 + jaw * .33} 280 161`,
    "", "#e2b69a", 6);
  const tongue = ctx.createLinearGradient(181, 118, 208, 187 + jaw);
  tongue.addColorStop(0, "#f0a1ad");
  tongue.addColorStop(.42, "#cb7286");
  tongue.addColorStop(1, "#8e3e57");
  path(`M${tipX} ${tipY} C${tipX + 14} ${tipY - 2} 178 ${blade + 2} 205 ${blade}
    C230 ${blade - 6} 240 ${back} 261 ${back} Q282 ${back + 5} 287 157 Q294 173 277 180
    Q226 ${184 + jaw * .65} 168 ${168 + jaw * .68} Q${tipX - 7} ${tipY + 10} ${tipX} ${tipY}Z`,
    tongue, "#eda0ad", 1.5);
  path(`M${lipX} 135 Q${lipX + 5} 125 145 128 M${lipX} ${lowerLipY} Q${lipX + 6} ${lowerLipY + 7} 143 ${lowerLipY + 8}`,
    "", "#cb797b", 4);
  path("M143 124 L155 122 L154 135 L144 136Z", "#fff1df", "#b98a83", 1);
  path(`M145 ${145 + jaw} L154 ${144 + jaw} L159 ${153 + jaw} L149 ${154 + jaw}Z`,
    "#fff1df", "#b98a83", 1);
  if (velum > .4 && showAir) {
    ctx.save();
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -flowProgress * 18;
    path("M281 143 Q289 122 268 103 Q235 72 153 91", "", "#8be8f1", 2.1);
    ctx.setLineDash([]);
    // Subtle nasal exit arrowhead near nostril.
    path("M158 87 L150 91 L157 95", "", "#a6f4fc", 1.8);
    ctx.restore();
  }
  ctx.restore();

  const mouthX = 50 + .66 * lipX;
  const mouthY = 65 + .84 * (135 + lowerLipY) / 2;
  if (showAir && flow && flow !== "nasal") paintOralFlow(ctx, mouthX, mouthY, flow, flowProgress);

  const activeParts = highlightParts;
  function label(text, x, y, anchorX, anchorY, color) {
    const targetX = 50 + .66 * anchorX;
    const targetY = 65 + .84 * anchorY;
    const onLeft = x < targetX;
    const lineStart = x + (onLeft ? 6 : -6);
    const isHighlighted = !activeParts || activeParts.size === 0 || activeParts.has(text);
    ctx.save();
    ctx.globalAlpha = isHighlighted ? 1 : .44;
    path(`M${lineStart} ${y} L${targetX} ${targetY}`, "", color, isHighlighted && activeParts?.size ? 2.2 : 1.7);
    if (isHighlighted && activeParts?.size) {
      ctx.beginPath();
      ctx.arc(targetX, targetY, 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.textAlign = onLeft ? "right" : "left";
    ctx.strokeStyle = "#0b1022";
    ctx.lineWidth = 3.5;
    if (isHighlighted && activeParts?.size) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
    }
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  ctx.save();
  ctx.font = '700 30px "Microsoft YaHei UI", sans-serif';
  ctx.textBaseline = "middle";
  label("硬腭", 81, 101, 221, 99, "#f6cdbc");
  label("嘴唇", 81, 147, lipX - 4, 132, "#ffbaa6");
  label("软腭", 356, 121, 285, 118 + velum * 10, "#f1c3d0");
  label("舌尖", 91, 231, tipX - 4, tipY, "#ffb2d1");
  label("下颌", 344, 227, 261, 174 + jaw * .22, "#edbb88");
  ctx.restore();
  if (marker) {
    const [x, y] = marker;
    const centerX = x === 122 ? lipX : x;
    const mx = 50 + .66 * centerX;
    const my = 65 + .84 * y;
    const pulse = 5 + 4.5 * Math.sin(Math.PI * flowProgress);
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(252, 234, 182, ${(0.42 * (1 - flowProgress * .5)).toFixed(3)})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(mx, my, 4.8, 0, Math.PI * 2);
    ctx.strokeStyle = "#fceab6";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }
}

function paintOralFlow(ctx, x, y, kind, progress) {
  const aspiration = kind === "aspiration";
  const frication = kind === "frication" || kind === "lateral";
  const strength = Math.sin(Math.PI * progress);
  if (strength < .02) return;
  const reach = (aspiration ? 82 : frication ? 32 : 16) * (.55 + progress * .45);
  const spread = aspiration ? 16 : frication ? 6 : 4;
  ctx.save();
  ctx.globalAlpha = strength * (aspiration ? 1 : .75);
  const fade = ctx.createLinearGradient(x - reach, y, x, y);
  fade.addColorStop(0, "#8de6f200");
  fade.addColorStop(1, aspiration ? "#d0fcff" : kind === "lateral" ? "#a7edbc" : frication ? "#f2e1c4" : "#dbccb6");
  ctx.strokeStyle = fade;
  ctx.lineWidth = aspiration ? 2.5 : 1.5;
  const offsets = aspiration ? [-1.3, -.5, .5, 1.3] : [-1, 0, 1];
  for (const offset of offsets) {
    ctx.beginPath();
    ctx.moveTo(x - 3, y + offset * 1.6);
    ctx.bezierCurveTo(x - reach * .35, y + offset * spread * .33,
                      x - reach * .66, y + offset * spread,
                      x - reach, y + offset * spread + 1);
    ctx.stroke();
  }
  if (aspiration) {
    ctx.fillStyle = "#c9fbff";
    for (const [ratio, dy] of [[.45, -4], [.68, 3], [.85, -1.5]]) {
      const px = x - reach * ratio;
      const py = y + dy * (.5 + progress * .7);
      ctx.globalAlpha = strength * (1 - ratio * .55);
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function timeArticulationStages(stages, start, length) {
  const weight = stages.reduce((sum, stage) => sum + stage.weight, 0);
  let position = start;
  return stages.map(stage => {
    const from = position;
    position += stage.weight * length / weight;
    return {...stage, start: from, end: position};
  });
}

function timeSyllableStages(phases, start, end, initialEnd) {
  const finalPart = phases.findIndex(({label}) => label.startsWith("韵母") || label.startsWith("鼻音收尾"));
  if (finalPart > 0 && initialEnd > start && initialEnd < end) {
    return [
      ...timeArticulationStages(phases.slice(0, finalPart), start, initialEnd - start),
      ...timeArticulationStages(phases.slice(finalPart), initialEnd, end - initialEnd)
    ];
  }
  return timeArticulationStages(phases, start, end - start);
}

function hasWordRange(range) {
  return Array.isArray(range) && Number.isFinite(range[0]) && Number.isFinite(range[1]) && range[1] > range[0];
}

function articulationMotion(stage, fraction) {
  const arrive = stage.part < 0 ? 0.86 : stage.flow === "burst" || stage.flow === "aspiration" ? 0.58 : 0.64;
  const step = Math.min(1, fraction / arrive);
  return step < 0.5 ? 4 * step ** 3 : 1 - (-2 * step + 2) ** 3 / 2;
}

function createArticulation(panel, onSeek, beforeWordPlayback, callbacks = {}) {
  const sideCanvas = panel.querySelector(".articulation-side canvas");
  const frontCanvas = panel.querySelector(".articulation-front canvas");
  const syllableList = panel.querySelector(".articulation-syllables");
  const stageList = panel.querySelector(".articulation-stages");
  const currentReading = panel.querySelector(".articulation-reading");
  const wordPlay = panel.querySelector(".articulation-word-play");
  const wordLoopBtn = panel.querySelector(".articulation-word-loop");
  const wordAudio = panel.querySelector(".articulation-word-audio");
  const wordCache = SpeechSpeed.cache();
  const wordControls = [];
  const viewRoots = [];
  const articulationNotes = new Map();
  let noteStatus = "";
  let wordRate = 0.5;

  let wordSelected = false, sentenceProgress = 0, sentenceStart = 0, sentenceEnd = 0;
  let tracks = [], sentenceStages = [], syllableButtons = [], stageButtons = [];
  let activeSyllable = -1, activeStage = null, activeAsWord = false;
  let wordStages = [], wordPosition = 0, wordFrame = 0, wordPaused = false;
  let wordLoopEnabled = false, wordLoopTimer = 0;
  let referenceClip = null, wordRanges = [], wordClip = null, wordPlayback = null;
  let mirror = null, mirrorStageButtons = [], mirrorSyllableButtons = [];
  let model = null, fallback = false;
  let view = "both";
  const overlays = {air: true, touch: true, voice: false, muscle: true};

  function setFallback() {
    if (fallback) return;
    fallback = true;
    model?.dispose();
    model = null;
    for (const root of viewRoots) root.querySelector("[data-art-stage]").removeAttribute("data-atlas-ready");
    syncViewControls();
    draw();
  }

  function syncViewControls() {
    for (const root of viewRoots) {
      const stage = root.querySelector("[data-art-stage]");
      stage.dataset.viewMode = view;
      const viewSelect = root.querySelector("[data-art-view-select]");
      viewSelect.value = view;
      for (const input of root.querySelectorAll("[data-art-overlay]")) {
        input.checked = overlays[input.dataset.artOverlay];
        input.disabled = fallback && ["voice", "muscle"].includes(input.dataset.artOverlay);
      }
    }
  }

  function setView(nextView) {
    if (!["both", "side", "front"].includes(nextView)) return;
    view = nextView;
    syncViewControls();
    model?.setView(view);
    draw();
  }

  function moveScene() {
    if (!model) return;
    const root = mirror?.isOpen() ? mirror.root : panel;
    const slot = root.querySelector("[data-art-scene]");
    if (model.element.parentElement !== slot) slot.append(model.element);
    model.resize();
    draw();
  }

  async function initializeScene() {
    try {
      const {createArticulationProjections} = await import("./articulation-projections.mjs");
      model = await createArticulationProjections();
      for (const root of viewRoots) root.querySelector("[data-art-stage]").setAttribute("data-atlas-ready", "");
      model.setView(view);
      model.setOverlays(overlays);
      moveScene();
    } catch {
      setFallback();
    }
  }

  function bindViewControls(root) {
    viewRoots.push(root);
    for (const stage of articulationNotes.values()) appendNote(root, stage);
    root.querySelector("[data-art-note-status]").textContent = noteStatus;
    if (model) root.querySelector("[data-art-stage]").setAttribute("data-atlas-ready", "");
    root.querySelector("[data-art-view-select]").addEventListener("change", event => setView(event.target.value));
    for (const input of root.querySelectorAll("[data-art-overlay]")) {
      input.addEventListener("change", () => {
        overlays[input.dataset.artOverlay] = input.checked;
        syncViewControls();
        model?.setOverlays(overlays);
        if (fallback) draw();
      });
    }
    syncViewControls();
  }

  function syncMirrorSyllables() {
    if (!mirror?.syllableList) return;
    mirrorSyllableButtons = tracks.map(({character, pinyin}, syllable) => {
      const item = createButton(character + (pinyin ? " " + toneMarks(pinyin) : ""), () => selectAndPlayWord(syllable));
      const reading = document.createElement("small");
      reading.textContent = toneMarks(pinyin) || "—";
      item.append(character, reading);
      if (syllable === activeSyllable) item.setAttribute("aria-current", "true");
      if (syllableButtons[syllable]?.dataset.scoreState) {
        item.dataset.scoreState = syllableButtons[syllable].dataset.scoreState;
      }
      return item;
    });
    mirror.syllableList.replaceChildren(...mirrorSyllableButtons);
  }

  function syncMirrorStages(phases) {
    if (!mirror?.stageList) return;
    mirrorStageButtons = (phases || []).map(({label}, part) => {
      const item = createButton(label, () => inspectStage(activeSyllable, part));
      item.textContent = label;
      return item;
    });
    mirror.stageList.replaceChildren(...mirrorStageButtons);
  }

  function createButton(label, click) {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("aria-label", label);
    item.addEventListener("click", click);
    return item;
  }

  function clearWordLoopTimer() {
    if (wordLoopTimer) {
      clearTimeout(wordLoopTimer);
      wordLoopTimer = 0;
    }
  }

  function syncWordProgress() {
    const duration = wordSelected ? wordStages.at(-1)?.end || 0 : 0;
    const steps = wordSelected ? wordStages.filter(stage => stage.part >= 0) : [];
    const index = steps.indexOf(activeStage);
    const position = duration ? Math.min(duration, wordPosition) : 0;
    for (const {slider, previous, next, reading, rate} of wordControls) {
      slider.disabled = !duration;
      slider.max = String(duration || 1);
      slider.value = String(position);
      previous.disabled = !steps.length || index === 0 || index < 0 && position === 0;
      next.disabled = !steps.length || index >= steps.length - 1 || position >= duration;
      reading.value = duration ? (index >= 0 ? `${index + 1} / ${steps.length} 步` : "准备 / 回位") : "请选择单字";
      rate.value = String(wordRate);
    }
  }

  function focusWordTime(time) {
    if (!wordSelected || !wordStages.length) return;
    stopWordPlayback();
    wordPosition = Math.max(0, Math.min(wordStages.at(-1).end, time));
    wordPaused = wordPosition < wordStages.at(-1).end;
    draw();
    syncWordButton();
  }

  function bindWordControls(root) {
    const slider = root.querySelector("[data-word-scrub]");
    const previous = root.querySelector("[data-word-prev]");
    const next = root.querySelector("[data-word-next]");
    const reading = root.querySelector("[data-word-position]");
    const rate = root.querySelector("[data-word-rate]");
    wordControls.push({slider, previous, next, reading, rate});
    slider.addEventListener("input", () => focusWordTime(Number(slider.value)));
    const stepBy = direction => {
      const steps = wordStages.filter(stage => stage.part >= 0);
      let index = steps.indexOf(activeStage);
      if (index < 0) index = wordPosition < steps[0]?.start ? -1 : steps.length;
      const target = steps[Math.max(0, Math.min(steps.length - 1, index + direction))];
      if (target) focusWordTime(target.start + (target.end - target.start) * .78);
    };
    previous.addEventListener("click", () => stepBy(-1));
    next.addEventListener("click", () => stepBy(1));
    rate.addEventListener("change", () => {
      const nextRate = Number(rate.value);
      const wasPlaying = Boolean(wordPlayback);
      if (wasPlaying) pauseWordPlayback();
      wordRate = nextRate;
      syncWordButton();
      if (wasPlaying) playWord();
    });
  }

  function syncWordButton() {
    wordPlay.hidden = !wordSelected;
    wordPlay.disabled = !wordClip;
    if (wordLoopBtn) {
      wordLoopBtn.hidden = !wordSelected || !wordClip;
      wordLoopBtn.setAttribute("aria-pressed", String(wordLoopEnabled));
      if (!wordLoopTimer) {
        wordLoopBtn.textContent = wordLoopEnabled ? "停止循环" : "单字循环";
      }
    }
    syncWordProgress();
    wordPlay.textContent = !wordClip ? "本字暂无克隆音频"
      : wordPlayback ? (wordPlayback.mapping ? "暂停本字" : "准备慢速音…") : wordPaused ? "继续本字"
      : wordPosition ? "重播本字" : "播放本字";
    if (mirror?.wordPlay) {
      mirror.wordPlay.disabled = !wordSelected || !wordClip;
      mirror.wordPlay.textContent = !wordSelected ? "请先点击下方单字" : wordPlay.textContent;
    }
    if (mirror?.wordLoop) {
      mirror.wordLoop.disabled = !wordSelected || !wordClip;
      mirror.wordLoop.setAttribute("aria-pressed", String(wordLoopEnabled));
      mirror.wordLoop.textContent = wordLoopBtn?.textContent || (wordLoopEnabled ? "停止循环" : "单字循环");
    }
  }

  function stopWordPlayback() {
    clearWordLoopTimer();
    wordPlayback = null;
    cancelAnimationFrame(wordFrame);
    wordFrame = 0;
    wordAudio.pause();
  }

  function pauseWordPlayback() {
    clearWordLoopTimer();
    if (!wordPlayback) return;
    if (wordPlayback.mapping) wordPosition = Math.min(wordPlayback.mapping.toSource(wordAudio.currentTime), wordClip.duration);
    stopWordPlayback();
    wordPaused = true;
    draw();
    syncWordButton();
  }

  function unloadWordClip() {
    stopWordPlayback();
    if (wordClip) {
      wordAudio.removeAttribute("src");
      wordAudio.load();
    }
    wordCache.clear();
    wordClip = null;
  }

  function inspectStage(syllable, part) {
    if (!wordSelected) {
      const stage = tracks[syllable].sentence[part];
      if (!stage) return;
      const time = stage.start + (stage.end - stage.start) * .78;
      onSeek((time - sentenceStart) / (sentenceEnd - sentenceStart));
      return;
    }
    const stage = wordStages.find(stage => stage.part === part);
    if (stage) focusWordTime(stage.start + (stage.end - stage.start) * .78);
  }

  function showSyllable(syllable) {
    if (activeSyllable === syllable && activeAsWord === wordSelected) return;
    if (activeSyllable !== syllable) clearArticulationNotes();
    syllableButtons[activeSyllable]?.removeAttribute("aria-current");
    activeSyllable = syllable;
    activeAsWord = wordSelected;
    syllableButtons[syllable].setAttribute("aria-current", "true");
    const track = tracks[syllable];
    const {character} = track;
    const pinyin = wordSelected ? track.isolatedPinyin : track.pinyin;
    const phases = wordSelected ? track.wordPhases : track.phases;
    currentReading.textContent = character + (pinyin ? " · " + toneMarks(pinyin) : "");
    stageButtons = phases.map(({label}, part) => {
      const item = createButton(label, () => inspectStage(syllable, part));
      item.textContent = label;
      return item;
    });
    stageList.replaceChildren(...stageButtons);
    for (const [i, btn] of mirrorSyllableButtons.entries()) {
      if (i === syllable) btn.setAttribute("aria-current", "true");
      else btn.removeAttribute("aria-current");
    }
    syncMirrorStages(phases);
    if (mirror?.reading) mirror.reading.textContent = currentReading.textContent;
    callbacks.onSyllableSelect?.(syllable, wordSelected ? "word" : "sentence");
  }

  function appendNote(root, stage) {
    const note = document.createElement("li");
    const title = document.createElement("strong");
    const detail = document.createElement("p");
    title.textContent = stage.title;
    detail.textContent = stage.detail;
    if (stage.flow) note.dataset.flow = stage.flow;
    note.append(title, detail);
    root.querySelector("[data-art-notes]").append(note);
  }

  function setNoteStatus(message) {
    if (noteStatus === message) return;
    noteStatus = message;
    for (const root of viewRoots) root.querySelector("[data-art-note-status]").textContent = message;
  }

  function clearArticulationNotes() {
    articulationNotes.clear();
    for (const root of viewRoots) {
      const list = root.querySelector("[data-art-notes]");
      list.replaceChildren();
      list.closest("aside").scrollTop = 0;
    }
    setNoteStatus("");
  }

  function showStage(stage) {
    if (activeStage === stage) return;
    activeStage = stage;
    for (const [i, item] of stageButtons.entries()) {
      if (i === stage.part) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    for (const [i, item] of mirrorStageButtons.entries()) {
      if (i === stage.part) item.setAttribute("aria-current", "step");
      else item.removeAttribute("aria-current");
    }
    const track = tracks[stage.syllable];
    const phases = wordSelected ? track.wordPhases : track.phases;
    for (const phase of phases.slice(0, stage.part + 1)) {
      const key = phase.title + "\n" + phase.detail;
      if (articulationNotes.has(key)) continue;
      articulationNotes.set(key, phase);
      for (const root of viewRoots) appendNote(root, phase);
    }
  }

  function draw() {
    const stages = wordSelected ? wordStages : sentenceStages;
    const mirrorActive = Boolean(mirror && (!mirror.isOpen || mirror.isOpen()));
    const mirrorSide = mirrorActive && mirror.sideCanvas?.clientWidth ? mirror.sideCanvas : null;
    const mirrorFront = mirrorActive && mirror.frontCanvas?.clientWidth ? mirror.frontCanvas : null;
    if (!stages.length) {
      if (model) {
        model.frame(null, null, 1, 0);
        return;
      }
      if (sideCanvas.clientWidth) paintArticulation(sideCanvas, ARTICULATION_REST);
      if (frontCanvas.clientWidth) paintFrontArticulation(frontCanvas, ARTICULATION_REST);
      if (mirrorSide) paintArticulation(mirrorSide, ARTICULATION_REST);
      if (mirrorFront) paintFrontArticulation(mirrorFront, ARTICULATION_REST);
      return;
    }
    const position = wordSelected ? wordPosition : sentenceStart + sentenceProgress * (sentenceEnd - sentenceStart);
    const next = stages.findIndex(stage => position < stage.end);
    const index = next < 0 ? stages.length - 1 : next > 0 && position < stages[next].start ? next - 1 : next;
    const current = stages[index];
    showSyllable(current.syllable);
    showStage(current);

    const previousStage = stages[index - 1] ?? current;
    const previous = previousStage.pose;
    const flowProgress = Math.max(0, Math.min(1, (position - current.start) / Math.max(.001, current.end - current.start)));
    const eased = articulationMotion(current, flowProgress);
    if (model) {
      model.frame(previousStage, current, eased, flowProgress);
      if (wordSelected) syncWordProgress();
      return;
    }
    const pose = Object.fromEntries(Object.keys(current.pose)
      .map(key => [key, previous[key] + (current.pose[key] - previous[key]) * eased]));
    const marker = overlays.touch && eased > .6 ? current.marker : undefined;
    const flow = overlays.air ? current.flow : null;
    const activeParts = current.part >= 0 && overlays.touch ? activeAnatomyParts(current.pose, marker, flow) : new Set();
    if (sideCanvas.clientWidth) paintArticulation(sideCanvas, pose, marker, flow, flowProgress, activeParts, overlays.air);
    if (frontCanvas.clientWidth) paintFrontArticulation(frontCanvas, pose, flow, flowProgress);
    if (mirrorSide) paintArticulation(mirrorSide, pose, marker, flow, flowProgress, activeParts, overlays.air);
    if (mirrorFront) paintFrontArticulation(mirrorFront, pose, flow, flowProgress);
    if (wordSelected) syncWordProgress();
  }

  function render(progress) {
    sentenceProgress = progress;
    if (!wordSelected) draw();
  }

  function finishWordPlayback() {
    if (!wordPlayback?.mapping || !wordAudio.ended || wordAudio.getAttribute("src") !== wordPlayback.mapping.url) return;
    wordPosition = wordClip.duration;
    stopWordPlayback();
    wordPaused = false;
    draw();
    syncWordButton();
    if (wordLoopEnabled && wordSelected && wordClip) {
      const targetSyllable = activeSyllable;
      if (wordLoopBtn) wordLoopBtn.textContent = "循环中 · 跟读停顿…";
      wordLoopTimer = setTimeout(() => {
        wordLoopTimer = 0;
        if (wordLoopBtn) wordLoopBtn.textContent = wordLoopEnabled ? "停止循环" : "单字循环";
        if (wordLoopEnabled && wordSelected && activeSyllable === targetSyllable && wordClip) {
          wordPosition = 0;
          playWord();
        }
      }, 2260);
    }
  }

  async function playWord() {
    if (!wordClip) return;
    clearWordLoopTimer();
    if (wordPlayback) {
      pauseWordPlayback();
      return;
    }
    setNoteStatus("");
    beforeWordPlayback();
    if (!wordPaused) wordPosition = 0;
    wordPaused = false;
    const playback = {};
    wordPlayback = playback;
    activeStage = null;
    draw();
    syncWordButton();

    function advance() {
      if (wordPlayback !== playback) return;
      wordPosition = Math.min(playback.mapping.toSource(wordAudio.currentTime), wordClip.duration);
      draw();
      if (wordAudio.ended) finishWordPlayback();
      else wordFrame = requestAnimationFrame(advance);
    }
    try {
      playback.mapping = await wordCache.get(wordClip.url, wordRate);
      if (wordPlayback !== playback) return;
      SpeechSpeed.apply(wordAudio, playback.mapping, wordPosition);
      await wordAudio.play();
      if (wordPlayback !== playback) return;
      syncWordButton();
      advance();
    } catch {
      if (wordPlayback !== playback) return;
      stopWordPlayback();
      syncWordButton();
      setNoteStatus("暂时无法播放本字，点击重试。");
    }
  }

  function selectWord(syllable) {
    unloadWordClip();
    wordSelected = true;
    wordPosition = 0;
    wordPaused = false;
    const track = tracks[syllable];
    wordStages = [];
    if (track) {
      wordClip = track.wordAudio;
      const {speechStart = .18, speechEnd = .82, duration = 1} = wordClip ?? {};
      const rest = {pose: ARTICULATION_REST, syllable, part: -1};
      const phases = timeArticulationStages(track.wordPhases, speechStart, speechEnd - speechStart);
      wordStages = [
        {...rest, start: 0, end: speechStart, title: "准备发音", detail: "从放松口型开始。"},
        ...phases,
        {...rest, start: speechEnd, end: duration, title: "放松回位", detail: "发完这一字后，发音器官回到放松位置。"}
      ];
    }
    draw();
    syncWordButton();
  }

  function selectAndPlayWord(syllable) {
    if (syllable < 0 || syllable >= tracks.length) return;
    selectWord(syllable);
    if (wordClip) playWord();
    else beforeWordPlayback();
  }

  function replayCurrentWord() {
    if (!wordSelected) return false;
    if (!wordClip) return false;
    stopWordPlayback();
    wordPaused = false;
    wordPosition = 0;
    playWord();
    return true;
  }

  function setScoreBadges(rows) {
    for (const [index, button] of syllableButtons.entries()) {
      const row = rows?.[index];
      const score = row?.wordScore;
      let state = "none";
      if (Number.isFinite(score)) {
        state = score >= 80 ? "pass" : score < 60 ? "attention" : "mid";
      }
      button.dataset.scoreState = state;
      if (mirrorSyllableButtons[index]) mirrorSyllableButtons[index].dataset.scoreState = state;
    }
  }

  function layoutSentence() {
    const aligned = referenceClip && wordRanges.some(hasWordRange);
    let position = 0;
    sentenceStages = tracks.flatMap((track, index) => {
      const range = wordRanges[index];
      if (aligned && !hasWordRange(range)) {
        track.sentence = [];
      } else if (aligned) {
        track.sentence = timeSyllableStages(track.phases, ...range);
      } else {
        const end = position + (track.pinyin.endsWith("5") ? .74 : 1);
        track.sentence = timeSyllableStages(track.phases, position, end);
        position = end;
      }
      return track.sentence;
    });
    [sentenceStart, sentenceEnd] = aligned ? referenceClip.range : [0, position];
  }

  function setSentenceAudio(clip, ranges) {
    referenceClip = clip;
    wordRanges = ranges;
    layoutSentence();
    if (!wordSelected) draw();
  }

  function showSentence() {
    if (!wordSelected) return;
    wordSelected = false;
    unloadWordClip();
    draw();
    syncWordButton();
  }

  function setSyllables(syllables) {
    unloadWordClip();
    referenceClip = null;
    wordRanges = [];
    wordSelected = false;
    sentenceProgress = 0;
    activeSyllable = -1;
    activeStage = null;
    clearArticulationNotes();
    stageList.replaceChildren();
    tracks = syllables.map(({character, pinyin, isolatedPinyin = pinyin, wordAudio = null}, syllable) => {
      const stages = reading => articulationStages(reading).map((stage, part) => ({...stage, syllable, part}));
      const phases = stages(pinyin);
      const wordPhases = isolatedPinyin === pinyin ? phases : stages(isolatedPinyin);
      return {character, pinyin, isolatedPinyin, wordAudio, phases, wordPhases, sentence: []};
    });
    layoutSentence();
    syllableButtons = tracks.map(({character, pinyin}, syllable) => {
      const label = "第 " + (syllable + 1) + " 字 " + character + (pinyin ? " " + toneMarks(pinyin) : "（未注音）");
      const item = createButton(label, () => selectAndPlayWord(syllable));
      const reading = document.createElement("small");
      reading.textContent = toneMarks(pinyin) || "—";
      item.append(character, reading);
      return item;
    });
    syllableList.replaceChildren(...syllableButtons);
    syncMirrorSyllables();
    if (!tracks.length) {
      currentReading.textContent = "";
      setNoteStatus("选择一条带普通话注音的录音后，可查看动作。");
      if (mirror?.reading) mirror.reading.textContent = "";
    }
    syncWordButton();
    draw();
  }

  function setZoomMirror(config) {
    mirror = config;
    if (!mirror) return;
    bindViewControls(mirror.root);
    bindWordControls(mirror.root);
    syncMirrorSyllables();
    if (activeSyllable >= 0 && tracks[activeSyllable]) {
      const track = tracks[activeSyllable];
      syncMirrorStages(wordSelected ? track.wordPhases : track.phases);
      if (mirror.reading) mirror.reading.textContent = currentReading.textContent;
    }
    syncWordButton();
    draw();
  }

  function toggleWordLoop() {
    wordLoopEnabled = !wordLoopEnabled;
    if (!wordLoopEnabled) clearWordLoopTimer();
    syncWordButton();
  }

  wordPlay.addEventListener("click", playWord);
  wordLoopBtn?.addEventListener("click", toggleWordLoop);
  wordAudio.addEventListener("ended", finishWordPlayback);
  bindViewControls(panel);
  bindWordControls(panel);
  setSyllables([]);
  initializeScene();
  window.addEventListener("pagehide", event => {
    if (!event.persisted) model?.dispose();
  });
  return {
    setSyllables,
    render,
    setSentenceAudio,
    pauseWordPlayback,
    showSentence,
    selectAndPlayWord,
    replayCurrentWord,
    setScoreBadges,
    setZoomMirror,
    setView,
    moveScene,
    toggleWordPlay: playWord,
    toggleWordLoop,
    redraw: draw,
    getActiveSyllable: () => activeSyllable,
    isWordSelected: () => wordSelected
  };
}
