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
  bilabial: ["双唇闭合", "上唇与下唇相合，再打开。", {jaw: 0, lips: 5}, [122, 135]],
  bilabialNasal: ["双唇鼻音", "双唇闭合，软腭下降，气流经鼻腔。", {jaw: 0, lips: 5, velum: 1}, [122, 135]],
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
  a: ["张口", "下颌下降，舌身放低，双唇自然打开。", {jaw: 23, tipY: 171, blade: 159, back: 149}],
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
    steps.push({title, detail, label, weight, pose: {...ARTICULATION_REST, ...pose}, marker});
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
          title: aspirated ? "放开阻碍，先形成摩擦" : "摩擦释放 · 不送气",
          detail: aspirated ? "口腔形成窄缝，气流先产生摩擦，随后送气。"
            : "口腔形成窄缝，有短暂摩擦，随后很快进入韵母。",
          label: aspirated ? "摩擦释放" : "摩擦释放 · 不送气",
          pose, flow: "frication", weight: .18
        });
      }
      if (aspirated || !affricate) {
        steps.push({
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
  const density = Math.min(window.devicePixelRatio || 1, 3);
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

function paintArticulation(canvas, pose, marker, profile, flow, flowProgress) {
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
  const profileReady = profile.complete && profile.naturalWidth > 0;
  if (profileReady) {
    // Keep the mannequin's upper face anchored while its lower jaw rotates.
    ctx.save();
    ctx.clip(new Path2D("M0 0H440V270H177L183 229Q197 228 203 215L211 189L225 153Q188 155 156 172L0 181Z"));
    ctx.drawImage(profile, 99, 7, 248, 248);
    ctx.restore();
    ctx.save();
    ctx.translate(229, 156);
    ctx.rotate(-jaw * .0045);
    ctx.translate(-229, -156);
    ctx.clip(new Path2D("M0 180L156 172Q188 154 225 153L237 178L260 219L233 237L188 223L0 237Z"));
    ctx.drawImage(profile, 99, 7, 248, 248);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(50, 65);
  ctx.scale(.66, .84);
  const gradient = ctx.createLinearGradient(136, 45, 310, 198);
  gradient.addColorStop(0, "#955962");
  gradient.addColorStop(1, "#452d4b");
  if (!profileReady) path(`M148 37 Q218 9 279 48 Q312 75 312 118 L318 204 L284 209 L270 183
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
  if (velum > .4) {
    ctx.setLineDash([4, 4]);
    path("M281 143 Q289 122 268 103 Q235 72 153 91", "", "#8be8f1", 1.8);
    ctx.setLineDash([]);
  }
  ctx.restore();

  const mouthX = 50 + .66 * lipX;
  const mouthY = 65 + .84 * (135 + lowerLipY) / 2;
  if (flow) paintOralFlow(ctx, mouthX, mouthY, flow, flowProgress);

  function label(text, x, y, anchorX, anchorY, color) {
    const targetX = 50 + .66 * anchorX;
    const targetY = 65 + .84 * anchorY;
    const onLeft = x < targetX;
    const lineStart = x + (onLeft ? 6 : -6);
    path(`M${lineStart} ${y} L${targetX} ${targetY}`, "", color, 1.8);
    ctx.textAlign = onLeft ? "right" : "left";
    ctx.strokeStyle = "#0b1022";
    ctx.lineWidth = 3.5;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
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
    ctx.beginPath();
    ctx.arc(50 + .66 * centerX, 65 + .84 * y, 5, 0, Math.PI * 2);
    ctx.strokeStyle = "#fceab6";
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}

function paintOralFlow(ctx, x, y, kind, progress) {
  const aspiration = kind === "aspiration";
  const strength = Math.sin(Math.PI * progress);
  if (strength < .02) return;
  const reach = (aspiration ? 79 : kind === "frication" ? 29 : 15) * (.55 + progress * .45);
  const spread = aspiration ? 15 : 4;
  ctx.save();
  ctx.globalAlpha = strength * (aspiration ? 1 : .7);
  const fade = ctx.createLinearGradient(x - reach, y, x, y);
  fade.addColorStop(0, "#8de6f200");
  fade.addColorStop(1, aspiration ? "#c8fbff" : "#dbccb6");
  ctx.strokeStyle = fade;
  ctx.lineWidth = aspiration ? 2.4 : 1.5;
  for (const offset of [-1, 0, 1]) {
    ctx.beginPath();
    ctx.moveTo(x - 3, y + offset * 1.8);
    ctx.bezierCurveTo(x - reach * .35, y + offset * spread * .33,
                      x - reach * .66, y + offset * spread,
                      x - reach, y + offset * spread + 1);
    ctx.stroke();
  }
  ctx.restore();
}

function createArticulation(panel, onSeek) {
  const sideCanvas = panel.querySelector(".articulation-side canvas");
  const frontCanvas = panel.querySelector(".articulation-front canvas");
  const syllableList = panel.querySelector(".articulation-syllables");
  const stageList = panel.querySelector(".articulation-stages");
  const currentReading = panel.querySelector(".articulation-reading");
  const action = panel.querySelector(".articulation-action");
  const instruction = panel.querySelector(".articulation-instruction");
  const profile = new Image();
  profile.src = "./articulation-profile.png";
  const frontModel = new Image();
  frontModel.src = "./articulation-front.png";
  let lastProgress = 0;
  let timeline = [], syllableButtons = [], stageButtons = [], duration = 0;
  let activeSyllable = -1, activeStage = -1;
  const button = (label, target) => {
    const item = document.createElement("button");
    item.type = "button";
    item.setAttribute("aria-label", label);
    item.addEventListener("click", () => onSeek((target.start + target.end) / (2 * duration)));
    return item;
  };

  function render(progress) {
    lastProgress = progress;
    if (!timeline.length) {
      paintArticulation(sideCanvas, ARTICULATION_REST, undefined, profile);
      paintFrontArticulation(frontCanvas, ARTICULATION_REST, frontModel);
      return;
    }
    const position = progress * duration;
    const index = timeline.findIndex(stage => position < stage.end);
    const current = timeline[index < 0 ? timeline.length - 1 : index];
    if (activeSyllable !== current.syllable) {
      syllableButtons[activeSyllable]?.removeAttribute("aria-current");
      activeSyllable = current.syllable;
      syllableButtons[activeSyllable].setAttribute("aria-current", "true");
      currentReading.textContent = current.character + (current.pinyin ? " · " + toneMarks(current.pinyin) : "");
      stageButtons = timeline.filter(stage => stage.syllable === activeSyllable).map(stage => {
        const item = button(stage.label, stage);
        item.textContent = stage.label;
        return item;
      });
      stageList.replaceChildren(...stageButtons);
    }
    if (activeStage !== current.index) {
      activeStage = current.index;
      for (const [i, item] of stageButtons.entries()) {
        if (i === current.part) item.setAttribute("aria-current", "step");
        else item.removeAttribute("aria-current");
      }
      action.textContent = current.title;
      action.classList.toggle("aspirating", current.flow === "aspiration");
      instruction.textContent = current.detail;
    }
    const previous = timeline[current.index - 1]?.pose ?? current.pose;
    const flowProgress = (position - current.start) / (current.end - current.start);
    const fraction = Math.min(1, flowProgress / .45);
    const eased = fraction * fraction * (3 - 2 * fraction);
    const pose = Object.fromEntries(Object.keys(current.pose)
      .map(key => [key, previous[key] + (current.pose[key] - previous[key]) * eased]));
    paintArticulation(sideCanvas, pose, eased > .6 ? current.marker : undefined, profile, current.flow, flowProgress);
    paintFrontArticulation(frontCanvas, pose, frontModel, current.flow, flowProgress);
  }

  function setSyllables(syllables) {
    duration = 0;
    timeline = [];
    activeSyllable = activeStage = -1;
    stageList.replaceChildren();
    syllableButtons = syllables.map(({character, pinyin}, syllable) => {
      const stages = articulationStages(pinyin);
      const weight = stages.reduce((sum, stage) => sum + stage.weight, 0);
      for (const [part, stage] of stages.entries()) {
        const start = duration;
        duration += stage.weight * (pinyin.endsWith("5") ? .74 : 1) / weight;
        timeline.push({...stage, start, end: duration, index: timeline.length, syllable, part, character, pinyin});
      }
      const first = timeline[timeline.length - stages.length];
      const item = button(character + (pinyin ? " " + toneMarks(pinyin) : "（未注音）"), first);
      const reading = document.createElement("small");
      reading.textContent = toneMarks(pinyin) || "—";
      item.append(character, reading);
      return item;
    });
    syllableList.replaceChildren(...syllableButtons);
    if (!timeline.length) {
      currentReading.textContent = "";
      action.textContent = "等待发音文本";
      action.classList.remove("aspirating");
      instruction.textContent = "选择一条带普通话注音的录音后，可查看动作。";
    }
    render(0);
  }

  profile.addEventListener("load", () => render(lastProgress));
  frontModel.addEventListener("load", () => render(lastProgress));
  setSyllables([]);
  return {setSyllables, render};
}
