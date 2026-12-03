// Reference-relative acoustic scores. Timing and score scales are heuristic.
const ASSESSMENT_TONES = ["", "一声", "二声", "三声", "四声", "轻声"];
const ASSESSMENT_GLIDES = {yong: "iong", you: "iu", wei: "ui", wen: "un"};

function assessmentParts(pinyin) {
  const spelling = pinyin.slice(0, -1);
  if (/^(m|n|ng|hm|hng)$/.test(spelling)) return {initial: "", final: spelling, tone: Number(pinyin.at(-1))};
  const pair = spelling.slice(0, 2);
  const initial = MANDARIN_ONSETS[pair] ? pair
    : MANDARIN_ONSETS[spelling[0]] ? spelling[0] : "";
  let final = initial ? spelling.slice(initial.length)
    : (ASSESSMENT_GLIDES[spelling] ?? ZERO_INITIAL_FINALS[spelling] ?? spelling);
  if (/^[jqx]$/.test(initial)) final = final.replace(/^u/u, "ü");
  return {initial, final: final.replace("ê", "e"), tone: Number(pinyin.at(-1))};
}

function assessmentFrames(clip) {
  const {features, range} = clip;
  const {duration, energy, activity, cepstra} = features;
  const step = duration / energy.length;
  const width = cepstra.length / energy.length;
  const first = Math.max(0, Math.floor(range[0] / step));
  const last = Math.min(energy.length, Math.ceil(range[1] / step));
  const active = activity.slice(first, last).filter(Boolean).length;
  if (!active || !Number.isInteger(width)) return [];
  const peak = Math.max(...energy.slice(first, last));
  const mean = new Float64Array(width);
  for (let frame = first; frame < last; frame++) {
    if (!activity[frame]) continue;
    for (let k = 0; k < width; k++) mean[k] += cepstra[frame * width + k] / active;
  }
  return Array.from({length: last - first}, (_, i) => {
    const frame = first + i;
    return {
      time: (frame + .5) * step, step, activity: activity[frame], db: energy[frame] - peak,
      cepstra: Array.from(mean, (average, k) => cepstra[frame * width + k] - average * .55)
    };
  }).filter((frame, i, frames) =>
    frame.activity || frames[i - 1]?.activity || frames[i + 1]?.activity);
}

function pronunciationDistance(a, b) {
  if (!a.activity && !b.activity) return .05;
  if (!a.activity || !b.activity) return 1.23;
  let distance = 0;
  for (let k = 0; k < a.cepstra.length; k++) distance += (a.cepstra[k] - b.cepstra[k]) ** 2;
  return Math.sqrt(distance / a.cepstra.length)
    + Math.min(.32, Math.abs(a.db - b.db) * .010)
    + (a.activity === b.activity ? 0 : .20);
}

function alignPronunciation(original, reference) {
  const m = original.length, n = reference.length;
  const steps = new Uint8Array(m * n);
  let previous = new Float64Array(n + 1).fill(Infinity);
  let current = new Float64Array(n + 1);
  previous[0] = 0;
  // Keep neighboring syllables from absorbing long pauses or repeated frames.
  const band = Math.ceil(n * .13) + 2;
  for (let i = 1; i <= m; i++) {
    current.fill(Infinity);
    const center = Math.round(i * n / m);
    for (let j = Math.max(1, center - band); j <= Math.min(n, center + band); j++) {
      const diagonal = previous[j - 1], down = previous[j] + .15, across = current[j - 1] + .15;
      const best = Math.min(diagonal, down, across);
      if (!Number.isFinite(best)) continue;
      const timingPenalty = .60 * Math.abs(i / m - j / n);
      current[j] = best + pronunciationDistance(original[i - 1], reference[j - 1]) + timingPenalty;
      steps[(i - 1) * n + j - 1] = best === diagonal ? 1 : best === down ? 2 : 3;
    }
    [previous, current] = [current, previous];
  }
  if (!Number.isFinite(previous[n])) return null;

  const matches = Array.from({length: n}, () => []);
  for (let i = m - 1, j = n - 1; i >= 0 && j >= 0;) {
    matches[j].push(i);
    const step = steps[i * n + j];
    if (step !== 3) i--;
    if (step !== 2) j--;
  }
  return matches;
}

function referenceBoundaries(frames, syllables) {
  const weights = syllables.map(({pinyin}) => pinyin.endsWith("5") ? .76 : 1);
  const unit = frames.length / weights.reduce((sum, weight) => sum + weight, 0);
  let estimate = 0;
  const boundaries = [0];
  for (let index = 0; index < syllables.length - 1; index++) {
    estimate += weights[index] * unit;
    const radius = Math.max(1, Math.floor(unit * .29));
    const firstAllowed = boundaries.at(-1) + 3;
    const lastAllowed = frames.length - (syllables.length - index - 1) * 3;
    const midpoint = Math.max(firstAllowed, Math.min(lastAllowed, Math.round(estimate)));
    const low = Math.max(firstAllowed, midpoint - radius), high = Math.min(lastAllowed, midpoint + radius);
    let best = midpoint, bestCost = Infinity;
    for (let j = low; j <= high; j++) {
      const [left, right] = [frames[j - 1], frames[j]];
      const cost = .58 * Math.abs(j - estimate) / radius
        + .011 * (left.db + right.db) / 2
        + (left.activity === 2 && right.activity === 2 ? .21 : 0);
      if (cost < bestCost) [best, bestCost] = [j, cost];
    }
    boundaries.push(best);
  }
  return [...boundaries, frames.length];
}

function finalStart(reference, start, end, initial) {
  if (!initial) return start;
  const length = end - start;
  const voiced = /^[mnlr]$/.test(initial);
  const expected = Math.max(1, Math.round(length * (voiced ? .24 : ASPIRATED.has(initial) ? .38 : .29)));
  if (!voiced) {
    for (let i = start + 1; i < Math.min(end - 2, start + length * .62); i++) {
      if (reference[i - 1].activity !== 2 && reference[i].activity === 2
          && reference[i + 1].activity === 2 && reference[i].db > -27) return i;
    }
  }
  return start + expected;
}

function matchedSegment(original, reference, matches, start, end) {
  let low = Infinity, high = -1, count = 0, error = 0, referenceActive = 0;
  const audibleOriginal = new Set();
  for (let j = start; j < end; j++) {
    const target = reference[j];
    if (target.activity) referenceActive++;
    for (const i of matches[j]) {
      low = Math.min(low, i);
      high = Math.max(high, i);
      if (original[i].activity) audibleOriginal.add(i);
      if (!target.activity && !original[i].activity) continue;
      error += pronunciationDistance(original[i], target);
      count++;
    }
  }
  const range = high < low ? null
    : [original[low].time - original[low].step / 2, original[high].time + original[high].step / 2];
  if (referenceActive < 2 || audibleOriginal.size < 2 || !count) return {score: null, range};
  const distance = error / count;
  return {score: Math.round(100 * Math.exp(-((distance / 1.35) ** 1.38))), range};
}

function toneContour(features, range) {
  if (!range) return null;
  const {pitch, pitchStart, pitchStep} = features;
  const [start, end] = range;
  const valid = [];
  const first = Math.max(0, Math.ceil((start - pitchStart) / pitchStep));
  for (let i = first; i < pitch.length && pitchStart + i * pitchStep < end; i++) {
    if (pitch[i] > 0) valid.push([i, 12 * Math.log2(pitch[i])]);
  }
  if (valid.length < 5) return null;
  const firstFrame = valid[0][0], lastFrame = valid.at(-1)[0];
  const span = lastFrame - firstFrame;
  if (span * pitchStep < .055 || valid.length < .64 * (span + 1)
      || span * pitchStep < (end - start) * .38) return null;
  const bins = Array.from({length: 6}, () => []);
  for (const [frame, pitchValue] of valid) {
    bins[Math.min(5, Math.floor((frame - firstFrame) * 6 / span))].push(pitchValue);
  }
  const curve = bins.map(values => {
    values.sort((a, b) => a - b);
    const center = Math.floor(values.length / 2);
    return !values.length ? null : values.length % 2 ? values[center] : (values[center - 1] + values[center]) / 2;
  });
  for (let i = 1; i < curve.length - 1; i++) {
    if (curve[i] === null && curve[i - 1] !== null && curve[i + 1] !== null) {
      curve[i] = (curve[i - 1] + curve[i + 1]) / 2;
    }
  }
  if (curve.some((value, i) => value === null || (i && Math.abs(value - curve[i - 1]) > 9))) return null;
  const center = curve.reduce((sum, value) => sum + value, 0) / curve.length;
  return curve.map(value => value - center);
}

function toneMatch(original, reference, originalRange, referenceRange) {
  const actual = toneContour(original, originalRange);
  const target = toneContour(reference, referenceRange);
  if (!actual || !target) return null;
  const distance = Math.sqrt(actual.reduce((sum, value, i) => sum + (value - target[i]) ** 2, 0) / actual.length);
  return Math.round(100 * Math.exp(-((distance / 4.1) ** 1.5)));
}

function assessPronunciation(syllables, originalClip, referenceClip) {
  if (!syllables.some(item => item.pinyin)) return {message: "暂无逐字拼音，无法划分评测音节。"};
  const original = assessmentFrames(originalClip);
  const reference = assessmentFrames(referenceClip);
  if (original.length < 2 * syllables.length || reference.length < 5 * syllables.length) {
    return {message: "录音中的有效发音片段不足，暂无法评测。"};
  }
  const matches = alignPronunciation(original, reference);
  if (!matches) return {message: "原录音与参考音暂无法对齐。"};
  const boundaries = referenceBoundaries(reference, syllables);
  return {rows: syllables.map(({character, pinyin}, index) => {
    const parts = pinyin ? assessmentParts(pinyin) : {initial: "", final: "", tone: 0};
    const row = {character, pinyin, ...parts, wordScore: null, initialScore: null,
      finalScore: null, toneScore: null, range: null};
    if (!pinyin) return row;
    const start = boundaries[index], end = boundaries[index + 1];
    const cut = finalStart(reference, start, end, parts.initial);
    const whole = matchedSegment(original, reference, matches, start, end);
    const rhyme = matchedSegment(original, reference, matches, cut, end);
    row.wordScore = whole.score;
    row.range = whole.range;
    row.finalScore = rhyme.score;
    if (parts.initial) row.initialScore = matchedSegment(original, reference, matches, start, cut).score;
    const targetRange = [reference[cut].time - reference[cut].step / 2,
      reference[end - 1].time + reference[end - 1].step / 2];
    if (rhyme.score !== null) {
      row.toneScore = toneMatch(originalClip.features, referenceClip.features, rhyme.range, targetRange);
    }
    return row;
  })};
}

function createAssessment(panel, guidance, callbacks = {}) {
  const passMinimum = 80;
  const attentionBelow = 60;
  panel.querySelector(".assessment-key .assessment-pass").textContent = "≥" + passMinimum + " 通过";
  panel.querySelector(".assessment-key .assessment-attention").textContent = "<" + attentionBelow + " 注意";
  const message = panel.querySelector(".assessment-status");
  const summary = panel.querySelector(".assessment-summary");
  const sentenceMessage = panel.querySelector(".sentence-status");
  const tableScroll = panel.querySelector(".assessment-scroll");
  const table = panel.querySelector(".assessment-table");
  const body = table.querySelector("tbody");
  const evaluation = guidance.querySelector(".guidance-evaluation");
  const exercises = guidance.querySelector(".guidance-exercises");
  const filterGroups = [panel.querySelector(".filter-toggle"), guidance.querySelector(".filter-toggle")].filter(Boolean);

  let currentRows = [];
  let currentMessage = "";
  let filterWeakOnly = false;
  let activeSyllable = -1;

  function isWeakRow(row) {
    return [row.wordScore, row.initialScore, row.finalScore, row.toneScore]
      .some(score => Number.isFinite(score) && score < attentionBelow);
  }

  function scrollWithinContainer(container, item) {
    if (!container || !item) return;
    const cRect = container.getBoundingClientRect();
    const iRect = item.getBoundingClientRect();
    if (iRect.top >= cRect.top + 36 && iRect.bottom <= cRect.bottom - 8) return;
    const targetTop = container.scrollTop + (iRect.top - cRect.top) - Math.max(32, (cRect.height - iRect.height) / 2);
    container.scrollTo({top: Math.max(0, targetTop), behavior: "smooth"});
  }

  function syncFilterControls() {
    const hasRows = currentRows.length > 0;
    const weakCount = currentRows.filter(isWeakRow).length;
    for (const group of filterGroups) {
      group.hidden = !hasRows;
      const allBtn = group.querySelector('[data-filter="all"]');
      const weakBtn = group.querySelector('[data-filter="weak"]');
      if (allBtn) {
        allBtn.textContent = hasRows ? `全部 (${currentRows.length})` : "全部";
        allBtn.setAttribute("aria-pressed", String(!filterWeakOnly));
      }
      if (weakBtn) {
        weakBtn.textContent = hasRows ? `仅看薄弱 (${weakCount})` : "仅看薄弱";
        weakBtn.setAttribute("aria-pressed", String(filterWeakOnly));
      }
    }
  }

  function reset(text) {
    summary.hidden = true;
    sentenceMessage.textContent = "";
    activeSyllable = -1;
    for (const bar of summary.querySelectorAll(".summary-bar > i")) {
      bar.style.width = "0%";
      bar.classList.remove("assessment-pass", "assessment-attention");
    }
    showRows({message: text});
  }

  function formatScore(value, score) {
    const valid = Number.isFinite(score) && score >= 0 && score <= 100;
    const displayed = valid ? Number(score.toFixed(1)) : null;
    value.textContent = valid ? String(displayed) : "—";
    value.classList.toggle("assessment-pass", valid && displayed >= passMinimum);
    value.classList.toggle("assessment-attention", valid && displayed < attentionBelow);
    return displayed;
  }

  function scoreCell(line, label, score) {
    const item = line.insertCell();
    if (label) {
      const caption = document.createElement("small");
      caption.textContent = label;
      item.append(caption);
    }
    const value = document.createElement("span");
    value.className = "assessment-score";
    formatScore(value, score);
    item.append(value);
  }

  function showSentence(result, error = "") {
    sentenceMessage.textContent = error;
    summary.hidden = !result;
    if (!result) return;
    for (const value of summary.querySelectorAll("[data-score]")) {
      const score = result[value.dataset.score];
      const numeric = formatScore(value, value.dataset.score === "fluency" ? score?.overall : score);
      const bar = value.parentElement?.querySelector(".summary-bar > i");
      if (bar) {
        bar.style.width = numeric !== null ? Math.max(2, numeric) + "%" : "0%";
        bar.classList.toggle("assessment-pass", numeric !== null && numeric >= passMinimum);
        bar.classList.toggle("assessment-attention", numeric !== null && numeric < attentionBelow);
      }
    }
  }

  function practiceTip(key, row, stages) {
    const passed = row[key] >= passMinimum;
    if (key === "toneScore") {
      const cue = [
        "",
        "把音高保持得相对平稳。",
        "让音高从较低处逐渐抬起。",
        "先放低音高，再跟着句中参考音练习后半段。",
        "让音高从较高处清楚地落下。",
        "把这一字读得轻短，和前一个字连起来。"
      ][row.tone] || "跟着句中参考音练习音高变化。";
      if (passed) return cue + "在连读中保持这个音高走向。";
      return cue + (Number.isFinite(row.toneScore)
        ? "用「基频」图对照该字附近的音高走向。"
        : "可先跟参考音练习。");
    }

    if (key === "initialScore") {
      if (!row.initial) return "从韵母口型直接起音。";
      const airflow = stages.find(stage => stage.flow === "aspiration" || stage.flow === "burst");
      const cues = [stages[0]?.detail, airflow?.detail].filter(Boolean).join("");
      return (passed ? "连读时保持这个起音动作。" : "参照侧脸图做起音动作。") + cues;
    }
    const vowels = stages.filter(stage => stage.label.startsWith("韵母"));
    const ending = stages.find(stage => stage.label.startsWith("鼻音收尾"));
    const movement = vowels.length > 1 ? "再连贯过渡到后一个口型。" : "";
    const instruction = passed ? "连读时保持韵母的口型和收尾。" : "用正脸图对照唇形。";
    return instruction + (vowels[0]?.detail ?? "") + movement + (ending?.detail ?? "");
  }

  function showGuidance(visibleEntries, text) {
    exercises.replaceChildren();
    if (!currentRows.length) {
      evaluation.textContent = text || "暂时没有可用于生成建议的逐字评分。";
      return;
    }
    if (!visibleEntries.length) {
      evaluation.textContent = "本句暂无低于 60 分的薄弱字，可切回「全部」查看。";
      return;
    }
    evaluation.textContent = "";
    const cards = document.createDocumentFragment();
    for (const {row, index} of visibleEntries) {
      const item = document.createElement("li");
      item.dataset.syllableIndex = String(index);
      if (Number.isFinite(row.wordScore)) {
        item.classList.add(row.wordScore >= passMinimum ? "score-pass"
          : row.wordScore < attentionBelow ? "score-attention" : "score-mid");
      }
      if (index === activeSyllable) item.classList.add("is-active");

      const heading = document.createElement("div");
      heading.className = "guidance-exercise-heading";

      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "guidance-title-btn";
      titleBtn.textContent = row.character + " · " + (toneMarks(row.pinyin) || "—");
      titleBtn.title = "点击播放该字单字示范并定位声学区间";
      titleBtn.addEventListener("click", () => callbacks.onSelectSyllable?.(index));

      const meta = document.createElement("div");
      meta.className = "guidance-exercise-meta";

      const score = document.createElement("span");
      score.className = "assessment-score";
      formatScore(score, row.wordScore);
      const wordScore = document.createElement("span");
      wordScore.className = "guidance-word-score";
      wordScore.append("字级 ", score);
      if (score.textContent !== "—") wordScore.append(" 分");

      const listenBtn = document.createElement("button");
      listenBtn.type = "button";
      listenBtn.className = "guidance-quick-btn";
      listenBtn.textContent = "听本字";
      listenBtn.addEventListener("click", () => callbacks.onSelectSyllable?.(index));

      const pitchBtn = document.createElement("button");
      pitchBtn.type = "button";
      pitchBtn.className = "guidance-quick-btn";
      pitchBtn.textContent = "看基频";
      pitchBtn.addEventListener("click", () => callbacks.onInspectFeature?.(index, "pitch"));

      meta.append(wordScore, listenBtn, pitchBtn);
      heading.append(titleBtn, meta);
      item.append(heading);
      cards.append(item);

      if (!row.pinyin) {
        const note = document.createElement("p");
        note.className = "guidance-components";
        note.textContent = "缺少拼音，暂无法给出声母、韵母和声调建议。";
        item.append(note);
        continue;
      }

      const stages = articulationStages(row.pinyin);
      const details = document.createElement("dl");
      details.className = "guidance-components";
      for (const [key, label, part] of [
        ["initialScore", row.initial ? "声母" : "零声母", row.initial],
        ["finalScore", "韵母", row.final],
        ["toneScore", "声调", ASSESSMENT_TONES[row.tone]]
      ]) {
        const component = document.createElement("div");
        const term = document.createElement("dt");
        const name = document.createElement("span");
        name.textContent = part ? label + " · " + part : label;
        const subscore = document.createElement("span");
        subscore.className = "assessment-score";
        formatScore(subscore, row[key]);
        term.append(name, subscore);
        const tip = document.createElement("dd");
        tip.textContent = practiceTip(key, row, stages);
        component.append(term, tip);
        details.append(component);
      }
      item.append(details);
    }
    exercises.append(cards);
    exercises.scrollTop = 0;
  }

  function renderFiltered() {
    syncFilterControls();
    const entries = currentRows.map((row, index) => ({row, index}));
    const visible = filterWeakOnly ? entries.filter(({row}) => isWeakRow(row)) : entries;

    if (!currentRows.length) {
      message.textContent = currentMessage;
    } else if (!visible.length) {
      message.textContent = "本句暂无低于 60 分的薄弱字，可切回「全部」查看。";
    } else {
      message.textContent = "";
    }

    body.replaceChildren();
    for (const {row, index} of visible) {
      const line = body.insertRow();
      line.dataset.syllableIndex = String(index);
      line.tabIndex = 0;
      if (index === activeSyllable) line.classList.add("is-active");
      line.addEventListener("click", () => callbacks.onSelectSyllable?.(index));
      line.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          callbacks.onSelectSyllable?.(index);
        }
      });

      const head = document.createElement("th");
      head.scope = "row";
      head.textContent = row.character;
      const reading = document.createElement("small");
      reading.textContent = toneMarks(row.pinyin) || "—";
      head.append(reading);
      line.append(head);
      scoreCell(line, "", row.wordScore);
      scoreCell(line, row.initial || (row.pinyin ? "零声母" : ""), row.initialScore);
      scoreCell(line, row.final, row.finalScore);
      scoreCell(line, ASSESSMENT_TONES[row.tone], row.toneScore);
    }
    table.hidden = !visible.length;
    showGuidance(visible, currentMessage);
  }

  function showRows(result) {
    currentRows = result.rows ?? [];
    currentMessage = result.message ?? "";
    renderFiltered();
  }

  function highlightSyllable(index, {scroll = false} = {}) {
    activeSyllable = Number.isInteger(index) ? index : -1;
    let activeRow = null;
    for (const tr of body.rows) {
      const matched = Number(tr.dataset.syllableIndex) === activeSyllable;
      tr.classList.toggle("is-active", matched);
      if (matched) activeRow = tr;
    }
    let activeCard = null;
    for (const li of exercises.children) {
      const matched = Number(li.dataset.syllableIndex) === activeSyllable;
      li.classList.toggle("is-active", matched);
      if (matched) activeCard = li;
    }
    if (scroll) {
      if (activeRow) scrollWithinContainer(tableScroll, activeRow);
      if (activeCard) scrollWithinContainer(exercises, activeCard);
    }
  }

  for (const group of filterGroups) {
    group.addEventListener("click", event => {
      const btn = event.target.closest("button[data-filter]");
      if (!btn) return;
      const nextWeak = btn.dataset.filter === "weak";
      if (nextWeak === filterWeakOnly) return;
      filterWeakOnly = nextWeak;
      renderFiltered();
    });
  }

  return {reset, showSentence, showRows, highlightSyllable};
}
