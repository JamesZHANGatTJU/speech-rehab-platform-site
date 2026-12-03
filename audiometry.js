// Main controller for the 4-module audiometry platform.
(function () {
  const audioEngine = createAudiometryAudio();
  const stageEl = document.getElementById("stage-panel");
  const reportEl = document.getElementById("report-panel");
  const summaryStripEl = document.getElementById("summary-strip");
  const starCounterEl = document.getElementById("star-counter");
  const starIconSlot = document.getElementById("star-icon-slot");
  const starCountEl = document.getElementById("star-count");
  const audiogramModal = document.getElementById("audiogram-modal");
  const kidsTrophy = document.getElementById("kids-trophy");
  const kidsReportButton = document.getElementById("btn-kids-report");
  starIconSlot.innerHTML = audiometryIconSvg("star", "aud-star");

  const state = {
    bank: null,
    activeModule: "m1",
    feedbackMode: "practice", // practice | test
    themeMode: "standard",    // standard | kids
    speechRate: 1.0,          // 1.0 | 0.75 (slow clear mode)
    stars: 0,
    isPlaying: false,
    lastPitchPoints: [],
    pitchTrial: null,
    // Module 1
    m1Sub: "puretone", // puretone | ling7
    pureTone: {
      ear: "both", // both | left | right
      warble: true,
      freqIndex: 0,
      dbFs: -26,
      lastDirection: null,
      reversals: [],
      heardCountAtStart: 0,
      thresholds: {both: {}, left: {}, right: {}}
    },
    ling7: {
      afc: 4,
      includeSilence: true,
      trials: [],
      cursor: 0,
      results: [],
      finished: false,
      lastAnswer: null
    },
    // Module 2
    m2: {
      sub: "tones", // tones | chars | words | sentences
      afc: 4,
      showPinyin: true,
      trials: [],
      cursor: 0,
      results: [],
      finished: false,
      lastAnswer: null
    },
    m2SubSessions: {tones: null, chars: null, words: null, sentences: null},
    // Module 3
    m3: {
      sub: "words", // tones | chars | words | sentences
      afc: 4,
      showPinyin: true,
      noiseType: "ssn", // ssn | ambient | babble
      snrMode: "adaptive", // fixed | adaptive
      fixedSnr: 5,
      currentSnr: 8,
      lastDirection: null,
      reversals: [],
      trials: [],
      cursor: 0,
      results: [],
      finished: false,
      lastAnswer: null
    },
    // Module 4
    m4: {
      sub: "emotion", // emotion | focus | pragmatics | prosody | talker | voicequality
      afc: 4,
      trials: [],
      cursor: 0,
      results: [],
      finished: false,
      lastAnswer: null
    },
    m4SubSessions: {
      emotion: null,
      focus: null,
      pragmatics: null,
      prosody: null,
      talker: null,
      voicequality: null
    },
    // 不重复题池与轮次
    seenPools: {},
    roundCounts: {},
    // 儿童游戏化
    combo: 0,
    bestCombo: 0,
    kidsSfxEnabled: true,
    kidsReportOpen: false,
    kidsSettingsOpen: new Set()
  };

  const ASSET_VERSION = "20261204-1";

  const STANDARD_MOD_META = {
    m1: ["模块 1", "基础听觉检测", "纯音测听筛查与林氏七音（/a i u m n sh s/）"],
    m2: ["模块 2", "基础言语测听（安静）", "普通话声调、单字、词语与日常短句辨听"],
    m3: ["模块 3", "噪声与多说话人测听", "稳态、嘈杂环境与多人干扰下的 SNR / SRT 评估"],
    m4: ["模块 4", "副语言与语用测听", "情绪、焦点重音、言外之意、句调断句、听声辨人与发声态"]
  };
  const KIDS_MOD_META = {
    m1: ["第 1 关", "声音捕捉", "ling-i"],
    m2: ["第 2 关", "拼音小火车", "focus-how"],
    m3: ["第 3 关", "街头找声音", "env-cafe"],
    m4: ["第 4 关", "心情猜猜乐", "emo-happy"]
  };

  function isKids() {
    return state.themeMode === "kids";
  }

  function kidsQuestBannerHtml(title, subtitle, doneCount = 0, totalCount = 5) {
    if (!isKids()) return "";
    const slots = Math.max(4, Math.min(8, totalCount));
    const lit = Math.min(slots, Math.max(0, doneCount));
    const dots = Array.from({length: slots}, (_, i) =>
      `<span class="kids-star-dot ${i < lit ? "is-lit" : ""}" aria-hidden="true">${i < lit ? "★" : "☆"}</span>`
    ).join("");
    return `
      <div class="kids-quest-banner">
        <div class="kids-quest-left">
          ${audiometryIconSvg(KIDS_MOD_META[state.activeModule][2])}
          <div>
            <strong>${title}</strong>
            <small>${subtitle}</small>
          </div>
        </div>
        ${state.feedbackMode === "practice" ? `<div class="kids-star-slots" aria-label="本关闯关集星进度">
          ${dots}
        </div>` : ""}
      </div>
    `;
  }

  function syncThemeShellText() {
    const kids = isKids();
    const h1 = document.querySelector(".hero-head h1");
    if (h1) {
      h1.textContent = kids ? "小耳朵听听大冒险" : "面向聋人语音的听觉评估与测听平台";
    }
    const meta = kids ? KIDS_MOD_META : STANDARD_MOD_META;
    for (const card of document.querySelectorAll(".module-card")) {
      const m = meta[card.dataset.module];
      if (!m) continue;
      const tag = card.querySelector(".module-tag");
      const title = card.querySelector(".module-title");
      const desc = card.querySelector(".module-desc");
      if (tag) tag.textContent = m[0];
      if (title) title.textContent = m[1];
      if (!kids && desc) desc.textContent = m[2];
      const routeIcon = card.querySelector(".kids-route-icon");
      if (kids && routeIcon && !routeIcon.hasChildNodes()) routeIcon.innerHTML = audiometryIconSvg(m[2]);
    }
  }

  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function audioUrl(file) {
    return "audiometry-audio/" + file + "?v=" + ASSET_VERSION;
  }

  function buildLing7Trials() {
    const items = state.bank.modules.ling7;
    const list = shuffle(items).map(target => ({kind: "sound", target}));
    if (state.ling7.includeSilence) {
      const insertAt = Math.min(list.length, 2 + Math.floor(Math.random() * 4));
      list.splice(insertAt, 0, {
        kind: "silence",
        target: {
          id: "ling_silence",
          phoneme: "静音",
          label: "安静无声",
          cue: "防猜测对照项：本次未播放声音",
          band: "静音对照",
          icon: "ling-silence",
          audioFile: null
        }
      });
    }
    state.ling7.trials = list.map(entry => {
      const silenceOpt = {
        id: "ling_silence", label: "安静无声", phoneme: "无声", cue: "未听到声音", icon: "ling-silence"
      };
      const pool = items.filter(x => x.id !== entry.target.id);
      let options;
      if (state.ling7.afc === 2) {
        if (entry.kind === "silence") {
          options = shuffle([silenceOpt, pool[0]]);
        } else {
          const distractor = state.ling7.includeSilence && Math.random() < 0.35
            ? silenceOpt
            : shuffle(pool)[0];
          options = shuffle([entry.target, distractor]);
        }
      } else {
        if (entry.kind === "silence") {
          options = shuffle([silenceOpt, ...shuffle(pool).slice(0, 3)]);
        } else {
          const others = shuffle(pool).slice(0, state.ling7.includeSilence ? 2 : 3);
          options = shuffle([entry.target, ...others, ...(state.ling7.includeSilence ? [silenceOpt] : [])]);
        }
      }
      return {...entry, options};
    });
    state.ling7.cursor = 0;
    state.ling7.results = [];
    state.ling7.finished = false;
    state.ling7.lastAnswer = null;
  }

  function pickFromPool(poolKey, entries, size, idOf, previousIds) {
    if (!state.seenPools[poolKey]) state.seenPools[poolKey] = new Set();
    if (!state.roundCounts[poolKey]) state.roundCounts[poolKey] = 1;
    let seen = state.seenPools[poolKey];
    let unseen = entries.filter(e => !seen.has(idOf(e)));
    if (!unseen.length) {
      seen = new Set();
      state.seenPools[poolKey] = seen;
      state.roundCounts[poolKey] += 1;
      unseen = entries.slice();
    }
    const preferred = unseen.filter(entry => !previousIds.has(idOf(entry)));
    const remaining = unseen.filter(entry => previousIds.has(idOf(entry)));
    return [...shuffle(preferred), ...shuffle(remaining)].slice(0, size);
  }

  function poolProgressHtml(poolKey, total) {
    const round = state.roundCounts[poolKey] || 1;
    const seen = Math.min(total, state.seenPools[poolKey]?.size || 0);
    return `<span class="trial-badge">第 ${round} 轮 · <span class="pool-progress-label">题库进度 </span>${seen}/${total}</span>`;
  }

  function poolControls(modKey) {
    const sub = state[modKey].sub;
    const total = modKey === "m4" ? state.bank.modules.paralinguistic[sub].length : speechPoolTotal(sub);
    return `${poolProgressHtml(modKey + ":" + sub, total)}
      <button type="button" class="btn-refresh-trials" data-fresh-trials>换一组新题 ↻</button>`;
  }

  function stageSettingsHtml(settings, queueControls = "") {
    if (!isKids()) return `<div class="stage-controls">${settings}${queueControls}</div>`;
    return `
      <div class="kids-stage-tools">
        ${queueControls}
        <details class="kids-stage-options"${state.kidsSettingsOpen.has(state.activeModule) ? " open" : ""}>
          <summary>练习设置</summary>
          <div class="stage-controls">${settings}</div>
        </details>
      </div>
    `;
  }

  function speechPoolTotal(sub) {
    return (state.bank.modules.speech[sub] ?? []).reduce((n, g) => n + g.items.length, 0);
  }

  function buildSpeechTrials(sub, afc, poolKey, previousTrials) {
    const groups = state.bank.modules.speech[sub] ?? [];
    const entries = groups.flatMap(group => group.items.map(target => ({group, target})));
    const previousIds = new Set(previousTrials.filter(trial => trial.sub === sub).map(trial => trial.target.id));
    const picked = pickFromPool(poolKey, entries, 8, e => e.target.id, previousIds);
    return picked.map(({group, target}) => {
      const distractors = shuffle(group.items.filter(item => item.id !== target.id));
      const options = afc === 2
        ? shuffle([target, distractors[0]])
        : shuffle([target, ...distractors.slice(0, 3)]);
      return {
        id: `${sub}_${target.id}`,
        sub,
        contrast: group.contrast,
        target,
        options
      };
    });
  }

  function saveSubSession(modKey) {
    if (modKey === "m2") {
      state.m2SubSessions[state.m2.sub] = {
        afc: state.m2.afc,
        trials: state.m2.trials,
        cursor: state.m2.cursor,
        results: state.m2.results,
        finished: state.m2.finished,
        lastAnswer: state.m2.lastAnswer
      };
    } else if (modKey === "m4") {
      state.m4SubSessions[state.m4.sub] = {
        afc: state.m4.afc,
        trials: state.m4.trials,
        cursor: state.m4.cursor,
        results: state.m4.results,
        finished: state.m4.finished,
        lastAnswer: state.m4.lastAnswer
      };
    }
  }

  function resetM2(forceRebuild = true) {
    const existing = !forceRebuild ? state.m2SubSessions[state.m2.sub] : null;
    if (existing && existing.afc === state.m2.afc) {
      Object.assign(state.m2, existing);
      return;
    }
    state.m2.trials = buildSpeechTrials(state.m2.sub, state.m2.afc, "m2:" + state.m2.sub, state.m2.trials);
    state.m2.cursor = 0;
    state.m2.results = [];
    state.m2.finished = false;
    state.m2.lastAnswer = null;
    saveSubSession("m2");
  }

  function resetM3() {
    state.m3.trials = buildSpeechTrials(state.m3.sub, state.m3.afc, "m3:" + state.m3.sub, state.m3.trials);
    state.m3.cursor = 0;
    state.m3.results = [];
    state.m3.finished = false;
    state.m3.lastAnswer = null;
    state.m3.currentSnr = 8;
    state.m3.lastDirection = null;
    state.m3.reversals = [];
  }

  function m4RoundSize(sub, total) {
    return Math.min(sub === "pragmatics" ? 8 : 6, total);
  }

  function buildM4Trials() {
    const sub = state.m4.sub;
    const raw = state.bank.modules.paralinguistic[sub] ?? [];
    const fixed2Sub = sub === "pragmatics" || sub === "prosody";
    const previousIds = new Set(state.m4.trials.filter(trial => trial.sub === sub).map(trial => trial.id));
    const picked = pickFromPool("m4:" + sub, raw, m4RoundSize(sub, raw.length), item => item.id, previousIds);
    return picked.map(item => {
      const targetOpt = item.options.find(opt => opt.value === item.target);
      const others = shuffle(item.options.filter(opt => opt.value !== item.target));
      const afc = fixed2Sub || item.options.length <= 2 ? 2 : state.m4.afc;
      const options = afc === 2
        ? shuffle([targetOpt, others[0]])
        : shuffle([targetOpt, ...others.slice(0, 3)]);
      return {...item, sub, options};
    });
  }

  function resetM4(forceRebuild = true) {
    const existing = !forceRebuild ? state.m4SubSessions[state.m4.sub] : null;
    const fixed2 = state.m4.sub === "pragmatics" || state.m4.sub === "prosody";
    if (existing && (fixed2 || existing.afc === state.m4.afc)) {
      Object.assign(state.m4, existing);
      state.pitchTrial = existing.lastAnswer?.trial ?? null;
      state.lastPitchPoints = existing.lastAnswer?.pitchPoints ?? [];
      return;
    }
    state.m4.trials = buildM4Trials();
    state.m4.cursor = 0;
    state.m4.results = [];
    state.m4.finished = false;
    state.m4.lastAnswer = null;
    state.lastPitchPoints = [];
    state.pitchTrial = null;
    saveSubSession("m4");
  }

  function updateModuleNavBadges() {
    const ptCount = Object.keys(state.pureTone.thresholds[state.pureTone.ear]).length;
    const l7Done = state.ling7.results.length;
    const m1Stat = state.m1Sub === "puretone"
      ? `${ptCount}/6 频点`
      : `${l7Done}/${state.ling7.trials.length || 0} 题`;
    const m2Stat = state.m2.results.length ? `${state.m2.results.length}/${state.m2.trials.length} 题` : "未开始";
    const m3Stat = state.m3.results.length ? `${state.m3.results.length}/${state.m3.trials.length} 题` : "未开始";
    const m4Stat = state.m4.results.length ? `${state.m4.results.length}/${state.m4.trials.length} 题` : "未开始";
    const map = {m1: m1Stat, m2: m2Stat, m3: m3Stat, m4: m4Stat};
    for (const [k, v] of Object.entries(map)) {
      const el = document.querySelector(`[data-stat="${k}"]`);
      if (el) el.textContent = v;
    }
    for (const tab of document.querySelectorAll(".module-card")) {
      tab.setAttribute("aria-selected", String(tab.dataset.module === state.activeModule));
    }
  }

  function awardStar(correct) {
    if (correct) {
      state.stars += 1;
      starCountEl.textContent = String(state.stars);
    }
    starCounterEl.hidden = state.themeMode !== "kids" && state.stars === 0;
  }

  // --- 儿童游戏化：等级 / 连击 / 音效 / 粒子 ---
  const KIDS_LEVELS = ["萌芽小耳朵", "音符小探险家", "听觉小达人", "超级小耳朵"];
  const STARS_PER_LEVEL = 5;
  let sfxCtx = null;

  function kidsLevelInfo() {
    const idx = Math.min(KIDS_LEVELS.length - 1, Math.floor(state.stars / STARS_PER_LEVEL));
    const maxed = idx === KIDS_LEVELS.length - 1 && state.stars >= STARS_PER_LEVEL * (KIDS_LEVELS.length - 1);
    const inLevel = maxed ? STARS_PER_LEVEL : state.stars % STARS_PER_LEVEL;
    return {level: idx + 1, name: KIDS_LEVELS[idx], inLevel, maxed};
  }

  function playKidsSfx(kind) {
    if (!isKids() || !state.kidsSfxEnabled) return;
    try {
      sfxCtx = sfxCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (sfxCtx.state === "suspended") sfxCtx.resume();
      const notes = kind === "fanfare" ? [523.25, 659.25, 783.99, 1046.5]
        : kind === "correct" ? [659.25, 880, 1174.66]
        : [311.13, 233.08];
      const step = kind === "miss" ? 0.16 : 0.09;
      const t0 = sfxCtx.currentTime + 0.02;
      notes.forEach((freq, i) => {
        const osc = sfxCtx.createOscillator();
        const gain = sfxCtx.createGain();
        osc.type = kind === "miss" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, t0 + i * step);
        gain.gain.setValueAtTime(0.0001, t0 + i * step);
        gain.gain.exponentialRampToValueAtTime(kind === "miss" ? 0.07 : 0.09, t0 + i * step + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + i * step + 0.22);
        osc.connect(gain).connect(sfxCtx.destination);
        osc.start(t0 + i * step);
        osc.stop(t0 + i * step + 0.25);
      });
    } catch (err) {
      console.warn("游戏音效不可用", err);
    }
  }

  function spawnKidsBurst(anchorEl) {
    if (!isKids() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = document.getElementById("kids-burst-layer");
    if (!layer) return;
    const rect = (anchorEl || stageEl).getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + Math.min(rect.height / 2, 160);
    const glyphs = ["★", "✦", "🎉", "⭐", "✨", "🎈"];
    const colors = ["#f59e0b", "#ff6b57", "#0b84d8", "#10b981", "#a855f7", "#f43f5e"];
    for (let i = 0; i < 16; i++) {
      const p = document.createElement("span");
      p.className = "kids-particle";
      p.textContent = glyphs[i % glyphs.length];
      p.style.left = cx + "px";
      p.style.top = cy + "px";
      p.style.color = colors[i % colors.length];
      const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.4;
      const dist = 70 + Math.random() * 90;
      p.style.setProperty("--tx", Math.cos(angle) * dist + "px");
      p.style.setProperty("--ty", Math.sin(angle) * dist - 40 + "px");
      p.style.setProperty("--rot", (Math.random() * 360 - 180) + "deg");
      layer.append(p);
      setTimeout(() => p.remove(), 900);
    }
  }

  function registerAnswerOutcome(correct) {
    if (correct) {
      awardStar(true);
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      playKidsSfx(state.combo >= 3 && state.combo % 3 === 0 ? "fanfare" : "correct");
    } else {
      state.combo = 0;
      playKidsSfx("miss");
    }
  }

  function renderKidsHud() {
    const hud = document.getElementById("kids-hud");
    hud.hidden = !isKids();
    const reportOpen = isKids() && state.kidsReportOpen;
    document.body.classList.toggle("is-kids-report-open", reportOpen);
    kidsReportButton.setAttribute("aria-expanded", String(reportOpen));
    document.getElementById("kids-report-backdrop").hidden = !reportOpen;
    for (const element of document.querySelectorAll(".top-bar, .hero-head, .kids-hud, .module-nav, .stage-panel")) {
      element.inert = reportOpen;
    }
    if (reportOpen) {
      reportEl.setAttribute("role", "dialog");
      reportEl.setAttribute("aria-modal", "true");
      reportEl.setAttribute("aria-label", "家长 / 老师报告");
    } else {
      reportEl.removeAttribute("role");
      reportEl.removeAttribute("aria-modal");
      reportEl.setAttribute("aria-label", "实时听觉评估报告");
    }
    if (!isKids()) return;
    const info = kidsLevelInfo();
    document.getElementById("kids-level-badge").textContent = `Lv.${info.level} ${info.name}`;
    document.getElementById("kids-exp-fill").style.width = `${Math.round((info.inLevel / STARS_PER_LEVEL) * 100)}%`;
    document.getElementById("kids-exp-text").textContent = info.maxed
      ? "经验已满级"
      : `经验 ${info.inLevel} / ${STARS_PER_LEVEL}`;
    const combo = document.getElementById("kids-combo-badge");
    combo.hidden = state.combo < 2;
    combo.textContent = `🔥 ${state.combo} 连击！`;
    const sfxBtn = document.getElementById("btn-kids-sfx");
    sfxBtn.setAttribute("aria-pressed", String(state.kidsSfxEnabled));
    sfxBtn.textContent = state.kidsSfxEnabled ? "音效开" : "音效关";
  }

  function setKidsReportOpen(open) {
    state.kidsReportOpen = Boolean(open) && isKids();
    renderKidsHud();
    renderReport();
    if (state.kidsReportOpen) reportEl.querySelector("#btn-close-kids-report")?.focus();
    else if (isKids()) kidsReportButton.focus();
  }

  function showKidsTrophy(modKey) {
    const results = state[modKey].results;
    const right = results.filter(result => result.correct).length;
    const next = ["m2", "m3", "m4"][["m1", "m2", "m3"].indexOf(state.activeModule)];
    kidsTrophy.querySelector("p").textContent = `本组答对 ${right} / ${results.length} 题，获得 ${right} 颗星星。`;
    const nextButton = kidsTrophy.querySelector("[data-next-quest]");
    nextButton.hidden = !next;
    nextButton.textContent = next ? `挑战下一关 · ${KIDS_MOD_META[next][1]}` : "";
    nextButton.onclick = () => {
      kidsTrophy.close();
      document.querySelector(`[data-module="${next}"]`)?.click();
      document.querySelector(`[data-module="${next}"]`)?.focus();
    };
    kidsTrophy.querySelector("[data-replay-quest]").onclick = () => {
      kidsTrophy.close();
      refreshTrials(modKey);
    };
    kidsTrophy.showModal();
    if (right) {
      playKidsSfx("fanfare");
    }
  }

  async function playCurrentStimulus() {
    audioEngine.stopAll();
    state.isPlaying = true;
    syncPlayButtonState();
    try {
      if (state.activeModule === "m1") {
        if (state.m1Sub === "puretone") {
          const freqs = state.bank.modules.pureTone.frequencies;
          await audioEngine.playPureTone({
            freqHz: freqs[state.pureTone.freqIndex],
            dbFs: state.pureTone.dbFs,
            ear: state.pureTone.ear,
            warble: state.pureTone.warble,
            durationSec: 1.0
          });
        } else {
          const trial = state.ling7.trials[state.ling7.cursor];
          if (trial && trial.kind === "sound" && trial.target.audioFile) {
            await audioEngine.playSpeech({url: audioUrl(trial.target.audioFile), rate: state.speechRate});
          } else {
            await new Promise(r => setTimeout(r, 700));
          }
        }
      } else if (state.activeModule === "m2") {
        const trial = state.m2.trials[state.m2.cursor];
        if (trial) await audioEngine.playSpeech({url: audioUrl(trial.target.audioFile), rate: state.speechRate});
      } else if (state.activeModule === "m3") {
        const trial = state.m3.trials[state.m3.cursor];
        if (trial) {
          const snrDb = state.m3.snrMode === "adaptive" ? state.m3.currentSnr : state.m3.fixedSnr;
          const babbleUrls = (state.bank.noiseTracks ?? []).map(t => audioUrl(t.audioFile));
          await audioEngine.playSpeech({
            url: audioUrl(trial.target.audioFile),
            noiseType: state.m3.noiseType,
            snrDb,
            babbleUrls,
            rate: state.speechRate
          });
        }
      } else if (state.activeModule === "m4") {
        const trial = state.m4.trials[state.m4.cursor];
        if (trial) {
          if (Array.isArray(trial.clips) && trial.clips.length) {
            await audioEngine.playSequence({
              urls: trial.clips.map(c => audioUrl(c.audioFile)),
              gapSec: 0.45,
              rate: state.speechRate
            });
          } else if (trial.audioFile) {
            await audioEngine.playSpeech({url: audioUrl(trial.audioFile), rate: state.speechRate});
          }
        }
      }
    } catch (err) {
      console.error("播放测听音频失败", err);
    } finally {
      state.isPlaying = false;
      syncPlayButtonState();
    }
  }

  function syncPlayButtonState() {
    const btn = stageEl.querySelector(".btn-primary-play");
    if (btn) {
      btn.classList.toggle("is-playing", state.isPlaying);
      const baseText = btn.dataset.idleText || (isKids() ? "听一听声音 🔊" : "播放题目");
      btn.textContent = state.isPlaying ? (isKids() ? "仔细听哦…" : "正在播放…") : baseText;
    }
    const wave = stageEl.querySelector(".wave-indicator");
    if (wave) wave.classList.toggle("is-playing", state.isPlaying);
  }

  function waveIndicatorHtml() {
    return `<span class="wave-indicator ${state.isPlaying ? "is-playing" : ""}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>`;
  }

  function rateSelectorHtml() {
    return `
      <div class="rate-seg" role="group" aria-label="语速切换">
        <button type="button" data-speech-rate="1" aria-pressed="${state.speechRate >= 0.95}">${isKids() ? "小兔正常 1.0×" : "标准 1.0×"}</button>
        <button type="button" data-speech-rate="0.75" aria-pressed="${state.speechRate < 0.95}">${isKids() ? "乌龟慢速 0.75×" : "慢速清晰 0.75×"}</button>
      </div>
    `;
  }

  // --- Module 1 Pure Tone Adaptive Logic ---
  function handlePureToneResponse(heard) {
    const cfg = state.bank.modules.pureTone;
    const freqs = cfg.frequencies;
    const freq = freqs[state.pureTone.freqIndex];
    const pt = state.pureTone;
    const prevDir = pt.lastDirection;
    const dir = heard ? "down" : "up";
    if (prevDir && prevDir !== dir) {
      pt.reversals.push(pt.dbFs);
    }
    pt.lastDirection = dir;

    let doneFreq = false;
    let threshold = pt.dbFs;
    if (heard) {
      if (pt.dbFs <= cfg.minDbFs) {
        doneFreq = true;
        threshold = cfg.minDbFs;
      } else {
        pt.dbFs = Math.max(cfg.minDbFs, pt.dbFs - cfg.stepDownDb);
      }
    } else {
      if (pt.dbFs >= cfg.maxDbFs) {
        doneFreq = true;
        threshold = cfg.maxDbFs;
      } else {
        pt.dbFs = Math.min(cfg.maxDbFs, pt.dbFs + cfg.stepUpDb);
      }
    }
    if (pt.reversals.length >= 2) {
      doneFreq = true;
      const lastTwo = pt.reversals.slice(-2);
      threshold = Math.round((lastTwo[0] + lastTwo[1]) / 2);
    }
    if (doneFreq) {
      pt.thresholds[pt.ear][freq] = threshold;
      pt.reversals = [];
      pt.lastDirection = null;
      pt.dbFs = cfg.startDbFs;
      if (pt.freqIndex < freqs.length - 1) {
        pt.freqIndex += 1;
      }
    }
    render();
  }

  // --- Generic Trial Answer Submission ---
  async function submitChoiceAnswer(modKey, chosenValue) {
    const mod = state[modKey];
    if (mod.finished || mod.lastAnswer || !mod.trials.length) return;
    const trial = mod.trials[mod.cursor];
    if (!trial) return;
    const targetVal = modKey === "ling7"
      ? (trial.kind === "silence" ? "ling_silence" : trial.target.id)
      : modKey === "m4"
      ? trial.target
      : trial.target.id;
    const correct = chosenValue === targetVal;
    const snrUsed = modKey === "m3"
      ? (state.m3.snrMode === "adaptive" ? state.m3.currentSnr : state.m3.fixedSnr)
      : null;

    const trialAudioList = modKey === "m4"
      ? (Array.isArray(trial.clips) && trial.clips.length ? trial.clips.map(c => c.audioFile) : [trial.audioFile])
      : null;

    const record = {
      index: mod.cursor,
      trial,
      chosenValue,
      targetVal,
      correct,
      snrDb: snrUsed,
      audioFile: modKey === "ling7" ? trial.target.audioFile
        : modKey === "m4" ? (trialAudioList[0] || null)
        : trial.target.audioFile,
      audioFiles: trialAudioList
    };
    mod.results.push(record);
    mod.lastAnswer = record;
    if (modKey !== "ling7") state.seenPools[modKey + ":" + trial.sub].add(modKey === "m4" ? trial.id : trial.target.id);
    saveSubSession(modKey);
    if (state.feedbackMode === "practice" && isKids()) {
      registerAnswerOutcome(correct);
      if (correct) spawnKidsBurst(stageEl.querySelector(`[data-choice="${chosenValue}"]`));
    }

    if (modKey === "m3" && state.m3.snrMode === "adaptive") {
      const dir = correct ? "down" : "up";
      if (state.m3.lastDirection && state.m3.lastDirection !== dir) {
        state.m3.reversals.push(state.m3.currentSnr);
      }
      state.m3.lastDirection = dir;
      state.m3.currentSnr = correct
        ? Math.max(-12, state.m3.currentSnr - 2)
        : Math.min(16, state.m3.currentSnr + 2);
    }

    if (state.feedbackMode === "test") {
      advanceTrial(modKey);
      return;
    }
    if (modKey === "m4") {
      state.pitchTrial = trial;
      state.lastPitchPoints = [];
    }
    render();
    stageEl.querySelector("#btn-next-trial")?.focus();
    if (modKey === "m4") {
      const urls = trialAudioList.filter(Boolean).map(audioUrl);
      record.pitchPoints = await audioEngine.extractPitchSummary(urls.length > 1 ? urls : urls[0]).catch(() => []);
      if (state.activeModule === "m4" && mod.lastAnswer === record && state.pitchTrial === trial) {
        state.lastPitchPoints = record.pitchPoints;
        const plot = stageEl.querySelector(".emotion-pitch-feedback");
        if (plot) plot.innerHTML = renderPitchSvg(record.pitchPoints, trial.stylePreset);
        renderReport();
      }
    }
  }

  function advanceTrial(modKey) {
    const mod = state[modKey];
    mod.lastAnswer = null;
    if (mod.cursor < mod.trials.length - 1) {
      mod.cursor += 1;
      state.lastPitchPoints = [];
      state.pitchTrial = null;
    } else {
      mod.finished = true;
    }
    saveSubSession(modKey);
    render();
    if (mod.finished && isKids() && state.feedbackMode === "practice") showKidsTrophy(modKey);
  }

  function optionLabelFor(trial, opt, showPinyin) {
    if (trial.sub === "sentences") return opt.shortLabel || opt.text;
    if (trial.sub === "tones" || trial.sub === "chars" || trial.sub === "words") {
      return opt.text;
    }
    return opt.label || opt.text;
  }

  function optionSubFor(trial, opt, showPinyin) {
    if (trial.sub === "tones") {
      const toneNames = ["", "一声 ˉ", "二声 ˊ", "三声 ˇ", "四声 ˋ"];
      return (showPinyin && opt.pinyin ? opt.pinyin + " · " : "") + (toneNames[opt.tone] || "");
    }
    if ((trial.sub === "chars" || trial.sub === "words") && showPinyin && opt.pinyin) {
      return opt.pinyin;
    }
    if (trial.sub === "sentences") return "情景理解";
    return opt.phoneme ? `${opt.phoneme} · ${opt.cue?.slice(0, 14) || ""}` : "";
  }

  const M4_SUB_DIMS = [
    ["emotion", "情绪识别", "情绪色彩判断"],
    ["focus", "焦点重音", "重音位置判断"],
    ["pragmatics", "言外之意 · 语用", "语用意图判断"],
    ["prosody", "句调与断句", "语调/停顿判断"],
    ["talker", "听声辨人", "说话人声线辨别"],
    ["voicequality", "发声态识别", "发声方式判断"]
  ];

  function renderPitchSvg(points, preset = "") {
    const kids = isKids();
    const axisStroke = kids ? "rgba(70,115,175,0.28)" : "rgba(165,204,255,0.22)";
    const textFill = kids ? "#35507a" : "#9eb5d4";
    const titleFill = kids ? "#1b2d4d" : "#d4e4f7";
    const lineColor = kids ? "#7b4ce2" : "#d0baff";
    const valid = points.filter(v => Number.isFinite(v) && v > 0);
    if (preset === "whisper" && valid.length < 3) {
      return `<svg class="cue-pitch-svg" viewBox="0 0 320 66"><line x1="10" y1="33" x2="310" y2="33" stroke="${axisStroke}" stroke-dasharray="3 3"/><text x="160" y="38" text-anchor="middle" fill="${textFill}" font-size="11">耳语属无周期清气声，几乎无基频 F0 周期线</text></svg>`;
    }
    if (valid.length < 3) {
      return `<svg class="cue-pitch-svg" viewBox="0 0 320 66"><text x="160" y="38" text-anchor="middle" fill="${textFill}" font-size="11">语音基频包络已记录（点击上方可重听对比）</text></svg>`;
    }
    const minHz = Math.max(60, Math.min(...valid) - 20);
    const maxHz = Math.min(440, Math.max(...valid) + 20);
    const span = Math.max(40, maxHz - minHz);
    let d = "";
    let prev = false;
    for (const [i, val] of points.entries()) {
      if (Number.isFinite(val) && val > 0) {
        const x = 10 + (300 * i) / Math.max(1, points.length - 1);
        const y = 56 - (46 * (val - minHz)) / span;
        d += prev ? ` L${x.toFixed(1)},${y.toFixed(1)}` : ` M${x.toFixed(1)},${y.toFixed(1)}`;
        prev = true;
      } else {
        prev = false;
      }
    }
    return `<svg class="cue-pitch-svg" viewBox="0 0 320 66" role="img" aria-label="语调基频变化轮廓">
      <line x1="10" y1="33" x2="310" y2="33" stroke="${axisStroke}" stroke-dasharray="3 3"/>
      <path d="${d.trim()}" fill="none" stroke="${lineColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="12" y="14" fill="${titleFill}" font-size="10">F0 语调走势 (${Math.round(minHz)}–${Math.round(maxHz)} Hz)</text>
    </svg>`;
  }

  function renderStage() {
    if (state.activeModule === "m1") {
      renderModule1Stage();
    } else if (state.activeModule === "m2") {
      renderSpeechStage("m2");
    } else if (state.activeModule === "m3") {
      renderSpeechStage("m3");
    } else {
      renderModule4Stage();
    }
  }

  function renderStageFooter(modKey) {
    const mod = state[modKey];
    if (state.feedbackMode === "practice" && mod.lastAnswer) {
      return `<div class="stage-footer">${renderPracticeFeedback(modKey)}</div>`;
    }
    const done = mod.results.length;
    const total = mod.trials.length || 1;
    const pct = Math.round((done / total) * 100);
    return `
      <div class="stage-footer">
        <div class="trial-progress">
          <div class="trial-progress-top">
            <span>本组作答进度：已完成 ${done} / ${mod.trials.length} 题（${pct}%）</span>
            <span>快捷键：Space 播放 · R 重听 · 1–4 选答</span>
          </div>
          <div class="trial-progress-track"><div class="trial-progress-fill" style="width:${pct}%"></div></div>
        </div>
      </div>
    `;
  }

  function renderModule1Stage() {
    const isPt = state.m1Sub === "puretone";
    let html = `
      <div class="stage-header">
        <div class="subtabs" role="tablist" aria-label="基础听觉子任务">
          <button type="button" data-m1-sub="puretone" aria-selected="${isPt}">纯音测听筛查</button>
          <button type="button" data-m1-sub="ling7" aria-selected="${!isPt}">林氏七音检测</button>
        </div>
        ${stageSettingsHtml(isPt ? `
            <div class="seg-group" role="group" aria-label="耳别选择">
              ${[["both", "双耳"], ["left", "左耳"], ["right", "右耳"]].map(([k, l]) =>
                `<button type="button" data-pt-ear="${k}" aria-pressed="${state.pureTone.ear === k}">${l}</button>`
              ).join("")}
            </div>
            <button type="button" class="toggle-pill" id="pt-warble-toggle" aria-pressed="${state.pureTone.warble}">
              ${state.pureTone.warble ? "啭音（推荐）" : "纯音"}
            </button>
          ` : `
            <div class="seg-group" role="group" aria-label="迫选数量">
              <button type="button" data-l7-afc="2" aria-pressed="${state.ling7.afc === 2}">2AFC</button>
              <button type="button" data-l7-afc="4" aria-pressed="${state.ling7.afc === 4}">4AFC</button>
            </div>
            <button type="button" class="toggle-pill" id="l7-silence-toggle" aria-pressed="${state.ling7.includeSilence}">
              含静音防猜
            </button>
          `)}
      </div>
    `;

    if (isPt) {
      const cfg = state.bank.modules.pureTone;
      const freqs = cfg.frequencies;
      const pt = state.pureTone;
      const curFreq = freqs[pt.freqIndex];
      const curEarMap = pt.thresholds[pt.ear];
      html += `
        ${kidsQuestBannerHtml("捕捉嘟嘟声", "先播放声音，再选择有没有听到。", Object.keys(curEarMap).length, freqs.length)}
        <p class="disclaimer">提示：网页端纯音测听采用设备相对数字声级（dBFS）进行快速筛查与趋势记录，受本机音量与耳机影响，非声学校准 dB HL 临床诊断。</p>
        <div class="puretone-freq-strip">
          ${freqs.map((f, idx) => {
            const val = curEarMap[f];
            return `<button type="button" class="freq-pill ${val !== undefined ? "is-done" : ""}" data-pt-freq="${idx}" ${idx === pt.freqIndex ? 'aria-current="step"' : ""}>
              <strong>${f >= 1000 ? f / 1000 + "k" : f} Hz</strong>
              <small>${val !== undefined ? val + " dBFS" : "待测"}</small>
            </button>`;
          }).join("")}
        </div>
        <dl class="puretone-readout">
          <div><dt>当前测试频率</dt><dd>${curFreq} Hz</dd></div>
          <div><dt>当前相对声级</dt><dd>${pt.dbFs} dBFS</dd></div>
          <div><dt>拐点反转次数</dt><dd>${pt.reversals.length} / 2</dd></div>
        </dl>
        <div class="play-deck">
          <div class="play-deck-left">
            <button type="button" class="btn-primary-play" id="btn-play-main" data-idle-text="${isKids() ? "听一听声音 🔊" : "播放测试音"}">${isKids() ? "听一听声音 🔊" : "播放测试音"}</button>
            ${waveIndicatorHtml()}
            <button type="button" class="btn-secondary" id="btn-pt-reset-freq">重测本频点</button>
          </div>
          <div class="trial-meta">
            <span class="trial-badge">${pt.ear === "both" ? "双耳声场" : pt.ear === "left" ? "左耳" : "右耳"}</span>
            <span class="trial-badge">${pt.warble ? "5Hz 啭音" : "纯正弦音"}</span>
          </div>
        </div>
        <div class="puretone-actions">
          <button type="button" class="btn-heard" id="btn-pt-heard">${isKids() ? "我听到声音啦！🎵" : "我听到了 ✓"}</button>
          <button type="button" class="btn-not-heard" id="btn-pt-unheard">${isKids() ? "还没听到哦 🤫" : "没听到 ✗"}</button>
        </div>
        <div class="stage-footer">
          <div class="trial-progress">
            <div class="trial-progress-top">
              <span>频点测听进度：已完成 ${Object.keys(curEarMap).length} / ${freqs.length} 个频点</span>
              <span>点击上方频点胶囊可跳测或复测</span>
            </div>
            <div class="trial-progress-track"><div class="trial-progress-fill" style="width:${Math.round((Object.keys(curEarMap).length / freqs.length) * 100)}%"></div></div>
          </div>
        </div>
      `;
    } else {
      const mod = state.ling7;
      if (mod.finished) {
        html += renderFinishedBox("ling7", "林氏七音检测已完成！");
      } else {
        const trial = mod.trials[mod.cursor];
        const locked = state.feedbackMode === "practice" && mod.lastAnswer !== null;
        html += `
          ${kidsQuestBannerHtml(
            "听见了哪种声音？",
            "听完后，选出对应的卡片。",
            mod.results.filter(r => r.correct).length,
            mod.trials.length || 6
          )}
          <div class="play-deck">
            <div class="play-deck-left">
              <button type="button" class="btn-primary-play" id="btn-play-main" data-idle-text="${isKids() ? "听一听声音 🔊" : "播放测试音"}">${isKids() ? "听一听声音 🔊" : "播放测试音"}</button>
              ${waveIndicatorHtml()}
              <button type="button" class="btn-secondary" id="btn-replay-main">${isKids() ? "再听一遍 🔁" : "重听 (R)"}</button>
              ${rateSelectorHtml()}
            </div>
            <div class="trial-meta">
              <span class="trial-badge">第 ${mod.cursor + 1} / ${mod.trials.length} 题</span>
              <span class="trial-badge">${mod.afc}AFC 迫选</span>
            </div>
          </div>
          <div class="prompt-banner">
            <span>请仔细聆听后，选择你听到的声音卡片（支持键盘 <strong>1–${trial.options.length}</strong>）</span>
          </div>
          <div class="choice-grid">
            ${trial.options.map((opt, idx) => {
              let cls = "choice-card";
              if (locked) {
                const targetId = trial.kind === "silence" ? "ling_silence" : trial.target.id;
                if (opt.id === targetId) cls += " is-correct";
                else if (mod.lastAnswer.chosenValue === opt.id) cls += " is-wrong";
              }
              return `<button type="button" class="${cls}" data-choice="${opt.id}" ${locked ? "disabled" : ""}>
                <span class="choice-key">${idx + 1}</span>
                ${audiometryIconSvg(opt.icon, "choice-icon")}
                <span class="choice-body">
                  <span class="choice-label">${opt.label}</span>
                  <span class="choice-sub">${opt.phoneme} · ${opt.band || opt.cue || ""}</span>
                </span>
              </button>`;
            }).join("")}
          </div>
          ${renderStageFooter("ling7")}
        `;
      }
    }

    stageEl.innerHTML = html;
    bindStageEvents();
  }

  function renderSpeechStage(modKey) {
    const mod = state[modKey];
    const isNoise = modKey === "m3";
    const subNames = {tones: "声调辨别", chars: "单字辨别", words: "词语辨别", sentences: "短句理解"};
    let html = `
      <div class="stage-header">
        <div class="subtabs" role="tablist" aria-label="言语测听题型">
          ${Object.entries(subNames).map(([k, label]) =>
            `<button type="button" data-speech-sub="${k}" aria-selected="${mod.sub === k}">${label}</button>`
          ).join("")}
        </div>
        ${stageSettingsHtml(`
          <div class="seg-group" role="group" aria-label="迫选数量">
            <button type="button" data-speech-afc="2" aria-pressed="${mod.afc === 2}">2AFC</button>
            <button type="button" data-speech-afc="4" aria-pressed="${mod.afc === 4}">4AFC</button>
          </div>
          <button type="button" class="toggle-pill" id="speech-pinyin-toggle" aria-pressed="${mod.showPinyin}">
            显示拼音
          </button>
        `, poolControls(modKey))}
      </div>
    `;

    if (isNoise) {
      const envs = [
        ["ssn", "env-ssn", "稳态言语谱噪声", "持续模拟语谱宽带底噪"],
        ["ambient", "env-cafe", "嘈杂环境噪声", "模拟餐厅/街区起伏背景声"],
        ["babble", "env-babble", "多说话人干扰", "鸡尾酒会多人交谈竞争"]
      ];
      const curSnr = mod.snrMode === "adaptive" ? mod.currentSnr : mod.fixedSnr;
      html += `
        <div class="noise-bar">
          <div class="noise-env-grid">
            ${envs.map(([k, icon, title, sub]) => `
              <button type="button" class="noise-env-btn" data-noise-env="${k}" aria-pressed="${mod.noiseType === k}">
                ${audiometryIconSvg(icon)}
                <span><strong>${title}</strong><small>${sub}</small></span>
              </button>
            `).join("")}
          </div>
          <div class="snr-controls">
            <div class="snr-chips">
              <button type="button" data-snr-mode="adaptive" aria-pressed="${mod.snrMode === "adaptive"}">自适应阶梯 (测 SRT-50%)</button>
              <button type="button" data-snr-mode="fixed" aria-pressed="${mod.snrMode === "fixed"}">固定信噪比</button>
              ${mod.snrMode === "fixed" ? [10, 5, 0, -5].map(v =>
                `<button type="button" data-fixed-snr="${v}" aria-pressed="${mod.fixedSnr === v}">${v > 0 ? "+" + v : v} dB</button>`
              ).join("") : ""}
            </div>
            <span class="snr-badge">当前 SNR: ${curSnr > 0 ? "+" + curSnr : curSnr} dB</span>
          </div>
        </div>
      `;
    }

    if (mod.finished) {
      html += renderFinishedBox(modKey, `${subNames[mod.sub]}已完成！`);
    } else {
      const trial = mod.trials[mod.cursor];
      const locked = state.feedbackMode === "practice" && mod.lastAnswer !== null;
      html += `
        ${kidsQuestBannerHtml(
          isNoise ? "在热闹声里找答案" : "听一听，选一选",
          isNoise ? "留意背景声中的说话声。" : "听完后，选出你听到的内容。",
          mod.results.filter(r => r.correct).length,
          mod.trials.length || 8
        )}
        <div class="play-deck">
          <div class="play-deck-left">
            <button type="button" class="btn-primary-play" id="btn-play-main" data-idle-text="${isKids() ? "听一听声音 🔊" : "播放题目"}">${isKids() ? "听一听声音 🔊" : "播放题目"}</button>
            ${waveIndicatorHtml()}
            <button type="button" class="btn-secondary" id="btn-replay-main">${isKids() ? "再听一遍 🔁" : "重听 (R)"}</button>
            ${rateSelectorHtml()}
            ${state.feedbackMode === "test" && mod.results.length > 0 ? `<button type="button" class="btn-secondary" id="btn-finish-early">提前交卷看报告</button>` : ""}
          </div>
          <div class="trial-meta">
            <span class="trial-badge">第 ${mod.cursor + 1} / ${mod.trials.length} 题</span>
            <span class="trial-badge">${trial.contrast}</span>
          </div>
        </div>
        <div class="choice-grid">
          ${trial.options.map((opt, idx) => {
            let cls = "choice-card";
            if (locked) {
              if (opt.id === trial.target.id) cls += " is-correct";
              else if (mod.lastAnswer.chosenValue === opt.id) cls += " is-wrong";
            }
            const label = optionLabelFor(trial, opt, mod.showPinyin);
            const sub = optionSubFor(trial, opt, mod.showPinyin);
            const iconName = trial.sub === "tones" && !mod.showPinyin ? `tone-${opt.tone}` : opt.icon;
            return `<button type="button" class="${cls}" data-choice="${opt.id}" ${locked ? "disabled" : ""}>
              <span class="choice-key">${idx + 1}</span>
              ${audiometryIconSvg(iconName, "choice-icon")}
              <span class="choice-body">
                <span class="choice-label">${label}</span>
                ${sub ? `<span class="choice-sub">${sub}</span>` : ""}
              </span>
            </button>`;
          }).join("")}
        </div>
        ${renderStageFooter(modKey)}
      `;
    }

    stageEl.innerHTML = html;
    bindStageEvents();
  }

  function renderModule4Stage() {
    const mod = state.m4;
    const subMeta = Object.fromEntries(M4_SUB_DIMS.map(([k, title, subLabel]) => [k, {title, subLabel}]));
    const activeMeta = subMeta[mod.sub] || M4_SUB_DIMS[0];
    const fixed2Sub = mod.sub === "pragmatics" || mod.sub === "prosody";
    let html = `
      <div class="stage-header">
        <div class="subtabs" role="tablist" aria-label="副语言测听子项">
          ${M4_SUB_DIMS.map(([k, l]) =>
            `<button type="button" data-m4-sub="${k}" aria-selected="${mod.sub === k}">${l}</button>`
          ).join("")}
        </div>
        ${stageSettingsHtml(!fixed2Sub ? `
            <div class="seg-group" role="group" aria-label="迫选数量">
              <button type="button" data-m4-afc="2" aria-pressed="${mod.afc === 2}">2AFC</button>
              <button type="button" data-m4-afc="4" aria-pressed="${mod.afc === 4}">4AFC</button>
            </div>
          ` : `<span class="trial-badge">2AFC 语用/句调对立</span>`, poolControls("m4"))}
      </div>
    `;

    if (mod.finished) {
      html += renderFinishedBox("m4", `${activeMeta.title}已完成！`);
    } else {
      const trial = mod.trials[mod.cursor];
      const locked = state.feedbackMode === "practice" && mod.lastAnswer !== null;
      const isDual = Array.isArray(trial.clips) && trial.clips.length > 0;
      const promptHtml = trial.sub === "emotion" ? `
        <div class="prompt-banner emotion-listening">
          <strong>听声音，猜情绪</strong>
          <span class="choice-sub">留意语调起伏、语速与音色。${state.feedbackMode === "test" ? "交卷后可在作答明细查看原句。" : "选好答案后揭晓原句。"}</span>
        </div>
      ` : isDual ? `
        <div class="prompt-banner">
          <span>${trial.scenario ? `<span class="prompt-scenario">${trial.scenario}</span>` : ""}<strong>连续两句语音辨别</strong></span>
          <div class="dual-clips">
            ${trial.clips.map((c, idx) =>
              `<div class="dual-clip-pill"><small>第 ${idx + 1} 句</small>「${c.text}」</div>`
            ).join("")}
          </div>
        </div>
      ` : `
        <div class="prompt-banner">
          <span>${trial.scenario ? `<span class="prompt-scenario">${trial.scenario}</span> ` : ""}原句文本：<strong>「${trial.text}」</strong></span>
          <span class="choice-sub">请通过语调、音高、停顿与音色特征作答</span>
        </div>
      `;
      html += `
        ${kidsQuestBannerHtml(
          activeMeta.title,
          "听完语音，再选出你听到的线索。",
          mod.results.filter(r => r.correct).length,
          Math.min(8, mod.trials.length || 6)
        )}
        <div class="play-deck">
          <div class="play-deck-left">
            <button type="button" class="btn-primary-play" id="btn-play-main" data-idle-text="${isKids() ? "听一听语音 🔊" : "播放语音"}">${isKids() ? "听一听语音 🔊" : "播放语音"}</button>
            ${waveIndicatorHtml()}
            <button type="button" class="btn-secondary" id="btn-replay-main">${isKids() ? "再听一遍 🔁" : "重听 (R)"}</button>
            ${rateSelectorHtml()}
            ${state.feedbackMode === "test" && mod.results.length > 0 ? `<button type="button" class="btn-secondary" id="btn-finish-early">提前交卷看报告</button>` : ""}
          </div>
          <div class="trial-meta">
            <span class="trial-badge">第 ${mod.cursor + 1} / ${mod.trials.length} 题</span>
          </div>
        </div>
        ${promptHtml}
        <div class="choice-grid">
          ${trial.options.map((opt, idx) => {
            let cls = "choice-card";
            if (locked) {
              if (opt.value === trial.target) cls += " is-correct";
              else if (mod.lastAnswer.chosenValue === opt.value) cls += " is-wrong";
            }
            return `<button type="button" class="${cls}" data-choice="${opt.value}" ${locked ? "disabled" : ""}>
              <span class="choice-key">${idx + 1}</span>
              ${audiometryIconSvg(opt.icon, "choice-icon")}
              <span class="choice-body">
                <span class="choice-label">${opt.label}</span>
                <span class="choice-sub">${activeMeta.subLabel || "副语言判断"}</span>
              </span>
            </button>`;
          }).join("")}
        </div>
        ${renderStageFooter("m4")}
      `;
    }

    stageEl.innerHTML = html;
    bindStageEvents();
  }

  function renderPracticeFeedback(modKey) {
    const mod = state[modKey];
    if (state.feedbackMode !== "practice" || !mod.lastAnswer) return "";
    const ans = mod.lastAnswer;
    const isPass = ans.correct;
    const targetText = modKey === "ling7" ? ans.trial.target.label
      : modKey === "m4" ? (ans.trial.options.find(o => o.value === ans.trial.target)?.label || ans.trial.target)
      : (ans.trial.target.shortLabel || ans.trial.target.text);
    const cheer = state.themeMode === "kids"
      ? (isPass ? "太棒啦！答对了，获得 1 颗小星星 ★" : `没关系，再听一次感受一下！正确答案是「${targetText}」`)
      : (isPass ? `回答正确：${targetText}` : `回答偏差，正确答案应为「${targetText}」`);

    let cueHtml = "";
    if (modKey === "m4") {
      cueHtml = `
        <div class="cue-card">
          ${ans.trial.sub === "emotion" ? `<div><strong>原句文本：</strong>「${ans.trial.text}」</div>` : ""}
          ${ans.trial.revealScenario ? `<div><strong>情景揭晓：</strong>${ans.trial.revealScenario}</div>` : ""}
          ${ans.trial.acousticCue ? `<div><strong>声学线索：</strong>${ans.trial.acousticCue}</div>` : ""}
          <div class="emotion-pitch-feedback">${renderPitchSvg(ans.pitchPoints ?? [], ans.trial.stylePreset)}</div>
        </div>
      `;
    }

    return `
      <div class="feedback-box ${isPass ? "is-pass" : "is-miss"}">
        <div class="feedback-top">
          <span class="feedback-title">${cheer}</span>
          <button type="button" class="btn-next-action" id="btn-next-trial">
            ${mod.cursor < mod.trials.length - 1 ? "下一题 →" : "查看本组结果 →"}
          </button>
        </div>
        ${cueHtml}
      </div>
    `;
  }

  function renderFinishedBox(modKey, heading) {
    const mod = state[modKey];
    const total = mod.results.length;
    const right = mod.results.filter(r => r.correct).length;
    const acc = total ? Math.round((right / total) * 100) : 0;
    return `
      <div class="feedback-box is-neutral">
        <div class="feedback-top">
          <span class="feedback-title">${heading}</span>
          <span class="snr-badge">正确率 ${acc}%（${right} / ${total}）</span>
        </div>
        <p class="choice-sub">${isKids() ? "打开家长 / 老师报告，可查看作答明细并复听。" : "在右侧评估报告中可复听本组录音、查看明细并导出记录。"}</p>
        <div class="play-deck-left">
          <button type="button" class="btn-next-action" data-fresh-trials>换一批新题继续练</button>
        </div>
      </div>
    `;
  }

  // --- Right Panel: Reports & Charts ---
  function dbfsToEstDbHl(dbFs) {
    return Math.max(5, Math.min(90, Math.round((dbFs + 60) * 1.35 + 10)));
  }

  function classifyLossLevel(estDb) {
    if (estDb <= 25) return {label: "参考正常", badge: "正常 (≤25 dB)"};
    if (estDb <= 40) return {label: "轻度损失", badge: "轻度 (26–40 dB)"};
    if (estDb <= 55) return {label: "中度损失", badge: "中度 (41–55 dB)"};
    if (estDb <= 70) return {label: "中重度损失", badge: "中重度 (56–70 dB)"};
    return {label: "重度以上", badge: "重度 (≥71 dB)"};
  }

  function computeEarSummary(map) {
    const ptaFreqs = [500, 1000, 2000, 4000].filter(f => map[f] !== undefined);
    const useFreqs = ptaFreqs.length ? ptaFreqs : Object.keys(map).map(Number);
    if (!useFreqs.length) return null;
    const avgDbfs = useFreqs.reduce((s, f) => s + map[f], 0) / useFreqs.length;
    const estDb = dbfsToEstDbHl(avgDbfs);
    return {
      count: Object.keys(map).length,
      ptaFreqs: useFreqs,
      estDb,
      ...classifyLossLevel(estDb)
    };
  }

  function analyzePureToneClinical() {
    const th = state.pureTone.thresholds;
    const left = computeEarSummary(th.left);
    const right = computeEarSummary(th.right);
    const both = computeEarSummary(th.both);

    const bands = {low: [], mid: [], high: []};
    const allMaps = [th.left, th.right, th.both];
    for (const m of allMaps) {
      for (const f of [250, 500]) if (m[f] !== undefined) bands.low.push(dbfsToEstDbHl(m[f]));
      for (const f of [1000, 2000]) if (m[f] !== undefined) bands.mid.push(dbfsToEstDbHl(m[f]));
      for (const f of [4000, 8000]) if (m[f] !== undefined) bands.high.push(dbfsToEstDbHl(m[f]));
    }
    const maxMean = arr => arr.length ? Math.round(Math.max(...arr) * 0.6 + (arr.reduce((a, b) => a + b, 0) / arr.length) * 0.4) : null;
    const lowLoss = maxMean(bands.low);
    const midLoss = maxMean(bands.mid);
    const highLoss = maxMean(bands.high);
    const anyTested = left || right || both;

    if (!anyTested) {
      return {left, right, both, tested: false, bandSummary: "尚未完成纯音频点测听", missedSounds: [], recommendations: []};
    }

    const impairedBands = [];
    const missedSounds = [];
    const recs = [];
    const addRec = (mod, sub, title, reason) => {
      if (!recs.some(r => r.mod === mod && r.sub === sub)) recs.push({mod, sub, title, reason});
    };

    if (highLoss !== null && highLoss > 28) {
      impairedBands.push(`高频段 4k–8k Hz（约 ${highLoss} dB）`);
      missedSounds.push("微风吹过树叶的沙沙声、小鸟清脆鸣叫、门铃提示音、悄悄话气声及 /s/ /sh/ 高频辅音");
      addRec("m1", "ling7", "林氏七音高频筛查", "重点巩固 /s/、/sh/、/i/ 等高频音素察觉");
      addRec("m2", "chars", "模块 2 · 单字辨别", "强化平翘舌与送气清辅音精细区分");
      addRec("m4", "voicequality", "模块 4 · 发声态识别", "针对耳语清气声与高频细节辨别");
    }
    if (midLoss !== null && midLoss > 28) {
      impairedBands.push(`中频言语核心区 1k–2k Hz（约 ${midLoss} dB）`);
      missedSounds.push("水龙头水流哗啦声、日常对话声响核心能量、普通话元音与双字词细节");
      addRec("m2", "words", "模块 2 · 词语辨别", "先用 0.75× 慢速清晰档重建日常核心词清晰度");
      addRec("m3", "words", "模块 3 · 噪声环境言语", "提升核心言语区在背景噪声中的抗干扰能力");
      addRec("m4", "focus", "模块 4 · 焦点重音与句调", "巩固日常交谈中句子重音与语义停顿把握");
    }
    if (lowLoss !== null && lowLoss > 28) {
      impairedBands.push(`低频段 250–500 Hz（约 ${lowLoss} dB）`);
      missedSounds.push("远处的风声或雷声、冰箱/车辆发动机嗡鸣、鼻音 /m/ /n/ 与声调基频起伏");
      addRec("m2", "tones", "模块 2 · 声调辨别", "针对普通话一至四声基频升降轮廓训练");
      addRec("m1", "ling7", "林氏七音低频筛查", "巩固 /m/、/n/、/u/ 等低频能量察觉");
      addRec("m4", "prosody", "模块 4 · 句调与断句", "强化句末升降调与韵律切分判断");
    }
    if (left && right && Math.abs(left.estDb - right.estDb) >= 12) {
      const worseEar = left.estDb > right.estDb ? "左耳" : "右耳";
      impairedBands.push(`双耳非对称（${worseEar}弱约 ${Math.abs(left.estDb - right.estDb)} dB）`);
      addRec("m3", "sentences", "模块 3 · 多说话人干扰", "训练双耳听觉融合与鸡尾酒会抗竞争分离能力");
    }

    if (!impairedBands.length) {
      return {
        left, right, both, tested: true, lowLoss, midLoss, highLoss,
        bandSummary: "各频段相对阈值均处于正常参考区间（≤25 dB）",
        missedSounds: ["基础声音与微弱环境音察觉良好，可重点跳过基础音素重复测试"],
        recommendations: [
          {mod: "m3", sub: "sentences", title: "模块 3 · 复杂噪声言语", reason: "基础阈正常，建议直接强化多人交谈与噪声抗干扰"},
          {mod: "m4", sub: "pragmatics", title: "模块 4 · 言外之意与副语言", reason: "重点精进讽刺、敷衍、句调断句等高阶语用识别"}
        ],
        skipHint: "可仅抽查或暂缓「林氏七音」基础练习，节省训练时间。"
      };
    }

    const skipParts = [];
    if (highLoss === null || highLoss <= 25) skipParts.push("高频发声态/擦音");
    if (lowLoss === null || lowLoss <= 25) skipParts.push("基础声调");
    const skipHint = skipParts.length
      ? `${skipParts.join("、")}频段相对正常，可抽查即过，集中精力在上方优先模块。`
      : "建议先从上列第一优先级模块开启（可配合 0.75× 慢速清晰档）。";

    return {
      left, right, both, tested: true, lowLoss, midLoss, highLoss,
      bandSummary: "主要受损集中于：" + impairedBands.join("；"),
      missedSounds,
      recommendations: recs.slice(0, 4),
      skipHint
    };
  }

  const audiogramBands = [
    [0, 25, "正常参考", "#43c492"],
    [25, 40, "轻度", "#9ecf59"],
    [40, 55, "中度", "#edbb42"],
    [55, 70, "中重度", "#e78b59"],
    [70, 95, "重度及以上", "#ee7290"]
  ];
  const earNames = {left: "左耳", right: "右耳", both: "双耳"};

  function renderAudiogramSvg(detail = false) {
    const kids = isKids();
    const chartBg = kids ? "#f6faff" : "#081122";
    const chartBorder = kids ? "#8fc8f8" : "#3e6496";
    const limitStroke = kids ? "rgba(16,185,129,0.5)" : "rgba(134,247,180,0.34)";
    const gridStroke = kids ? "rgba(70,120,180,0.22)" : "rgba(170,208,255,0.20)";
    const axisFill = kids ? "#2a436e" : "#cfe0f5";
    const legendFill = kids ? "#243b63" : "#d4e4f7";
    const bananaFill = kids ? "rgba(255,196,61,0.24)" : "rgba(255,214,120,0.13)";
    const bananaStroke = kids ? "rgba(234,154,16,0.55)" : "rgba(255,214,120,0.32)";

    const freqs = state.bank.modules.pureTone.frequencies;
    const [w, h, left, right, top, bottom] = detail ? [880, 435, 58, 850, 24, 395] : [420, 216, 44, 402, 18, 182];
    const xOf = idx => left + ((right - left) * idx) / (freqs.length - 1);
    // Clinical orientation: 0 dB HL (sensitive) at top, 90 dB HL (severe loss) at bottom.
    const yOfHl = hl => top + ((bottom - top) * Math.max(0, Math.min(95, hl))) / 95;
    let grid = "";
    const ticks = detail ? Array.from({length: 10}, (_, i) => i * 10) : [0, 20, 40, 60, 80];
    for (const hl of ticks) {
      const y = yOfHl(hl);
      const isLimit = hl === 20;
      grid += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="${isLimit ? limitStroke : gridStroke}" ${isLimit ? 'stroke-dasharray="4 3"' : ""}/>
               <text x="${left - 5}" y="${y + 4}" text-anchor="end" fill="${axisFill}" font-size="${detail ? 14 : 10}">${hl}</text>`;
    }
    freqs.forEach((f, i) => {
      const x = xOf(i);
      grid += `<line x1="${x}" y1="${top}" x2="${x}" y2="${bottom}" stroke="${gridStroke}"/>
               <text x="${x}" y="${bottom + (detail ? 19 : 15)}" text-anchor="middle" fill="${axisFill}" font-size="${detail ? 14 : 10}">${f >= 1000 ? f / 1000 + "k" : f}</text>`;
    });

    // Speech Banana approximation across 250-8k Hz (20-55 dB HL region)
    const banana = `M ${xOf(0)},${yOfHl(46)} C ${xOf(1)},${yOfHl(54)} ${xOf(2)},${yOfHl(56)} ${xOf(4)},${yOfHl(48)} L ${xOf(5)},${yOfHl(34)} C ${xOf(4)},${yOfHl(22)} ${xOf(2)},${yOfHl(20)} ${xOf(0)},${yOfHl(26)} Z`;
    const envLabels = detail ? [
      [.24, 66, "引擎"], [.7, 50, "犬吠"], [1.1, 33, "/m/"], [1.55, 29, "/u/"],
      [1.9, 37, "/a/"], [2.25, 32, "/o/"], [2.65, 41, "交谈"], [2.95, 28, "/i/"],
      [3.5, 20, "滴水"], [3.7, 34, "/sh/"], [4.27, 30, "/s/"], [4.6, 17, "鸟鸣"]
    ].map(([x, y, label]) =>
      `<text x="${xOf(x)}" y="${yOfHl(y)}" text-anchor="middle" fill="${legendFill}" font-size="14" font-weight="600">${label}</text>`
    ).join("") : `
      <text x="${xOf(0) + 6}" y="${yOfHl(78)}" fill="${kids ? "#c2590a" : "rgba(255,210,141,0.72)"}" font-size="8.5">雷声/引擎</text>
      <text x="${xOf(2)}" y="${yOfHl(38)}" text-anchor="middle" fill="${kids ? "#b45309" : "rgba(255,223,130,0.85)"}" font-size="9">言语香蕉区 · 水声/交谈</text>
      <text x="${xOf(4) + 12}" y="${yOfHl(14)}" text-anchor="middle" fill="${kids ? "#0369a1" : "rgba(103,242,255,0.78)"}" font-size="8.5">风声/鸟鸣/擦音 s</text>
    `;

    const series = [
      ["both", kids ? "#0284c7" : "#67f2ff", "circle"],
      ["left", kids ? "#2563eb" : "#79c4ff", "cross"],
      ["right", kids ? "#e11d48" : "#ff98ad", "ring"]
    ];
    let traces = "";
    for (const [ear, color, shape] of series) {
      const map = state.pureTone.thresholds[ear];
      let path = "";
      let marks = "";
      freqs.forEach((f, i) => {
        if (map[f] === undefined) return;
        const x = xOf(i), y = yOfHl(dbfsToEstDbHl(map[f]));
        path += (path ? " L" : "M") + `${x},${y}`;
        if (shape === "circle") marks += `<circle cx="${x}" cy="${y}" r="4.5" fill="${color}"/>`;
        else if (shape === "cross") marks += `<path d="M${x - 4},${y - 4} L${x + 4},${y + 4} M${x + 4},${y - 4} L${x - 4},${y + 4}" stroke="${color}" stroke-width="2.2"/>`;
        else marks += `<circle cx="${x}" cy="${y}" r="4.5" fill="${chartBg}" stroke="${color}" stroke-width="2.2"/>`;
      });
      if (path) traces += `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.2"/>` + marks;
    }

    const bands = detail ? audiogramBands.map(([lo, hi, , color]) =>
      `<rect x="${left}" y="${yOfHl(lo)}" width="${right - left}" height="${yOfHl(hi) - yOfHl(lo)}" fill="${color}" fill-opacity="0.15"/>`
    ).join("") : "";
    return `<svg class="${detail ? "aud-zoom-svg" : "report-svg"}" viewBox="0 0 ${w} ${h}" role="img" aria-label="纯音参考听力图">
      <rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="4" fill="${chartBg}" stroke="${chartBorder}"/>
      ${bands}
      <path d="${banana}" fill="${bananaFill}" stroke="${bananaStroke}" stroke-dasharray="3 2"/>
      ${grid}${envLabels}${traces}
      <text x="${right - 5}" y="${top + (detail ? 19 : 11)}" text-anchor="end" fill="${legendFill}" font-size="${detail ? 14 : 9.5}">参考估算 dB（○右耳 ✕左耳 ●双耳）</text>
      <text x="${right}" y="${bottom + 28}" text-anchor="end" fill="${axisFill}" font-size="9.5">单位: 频率 Hz · 绿色虚线为参考正常阈值上限 (20 dB)</text>
    </svg>`;
  }

  function openAudiogram(trigger) {
    const freqs = state.bank.modules.pureTone.frequencies;
    const thresholds = state.pureTone.thresholds;
    const ears = ["left", "right", "both"];
    const freqLabel = f => f < 1000 ? f + " Hz" : f / 1000 + " kHz";
    const describe = freqs => ears.map(ear => {
      const values = freqs.map(f => thresholds[ear][f]).filter(Number.isFinite);
      if (!values.length) return `${earNames[ear]}未测`;
      const average = Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
      return `${earNames[ear]} ${average} dBFS（${values.length}/${freqs.length} 点）`;
    }).join(" · ");
    const ranges = [
      ["低频", "听基频升降和鼻音，试做声调辨别或林氏音 /m/、/n/。"],
      ["中频", "比较元音和词语，先在安静环境辨听，再逐步加入噪声。"],
      ["高频", "对比 /s/、/sh/ 等擦音，留意短促的高频细节。"]
    ];
    audiogramModal.querySelector("#audiogram-modal-body").innerHTML = `
      <p class="aud-reference-note">图中纵轴是设备内的相对估算。表格保留原始 dBFS，频带、音素与环境声的位置为示意。请在相同耳机和系统音量下比较训练记录。</p>
      <div class="aud-zoom-plot">${renderAudiogramSvg(true)}</div>
      <ul class="aud-band-legend" aria-label="参考分区">${audiogramBands.map(([, , label, color]) =>
        `<li><i style="background:${color}" aria-hidden="true"></i>${label}</li>`).join("")}</ul>
      <div class="aud-freq-scroll">
        <table class="aud-freq-table">
          <caption>各频点相对阈值（dBFS）</caption>
          <thead><tr><th scope="col">耳别</th>${freqs.map(f => `<th scope="col">${freqLabel(f)}</th>`).join("")}</tr></thead>
          <tbody>${ears.map(ear =>
            `<tr><th scope="row">${earNames[ear]}</th>${freqs.map(f => `<td>${thresholds[ear][f] ?? "—"}</td>`).join("")}</tr>`
          ).join("")}</tbody>
        </table>
      </div>
      <section class="aud-band-section" aria-label="频段结果与练习">
        ${ranges.map(([title, exercise], i) => {
          const band = freqs.slice(i * 2, i * 2 + 2);
          return `<div class="aud-band-card"><strong>${title} · ${freqLabel(band[0])} – ${freqLabel(band[1])}</strong>
            <small>${describe(band)}</small><p>${exercise}</p></div>`;
        }).join("")}
      </section>`;
    audiogramModal.showModal();
    audiogramModal.addEventListener("close", () => trigger.focus(), {once: true});
  }

  function renderSnrCurveSvg() {
    const kids = isKids();
    const chartBg = kids ? "#f6faff" : "#081122";
    const chartBorder = kids ? "#8fc8f8" : "#3e6496";
    const gridStroke = kids ? "rgba(70,120,180,0.22)" : "rgba(170,208,255,0.20)";
    const axisFill = kids ? "#2a436e" : "#cfe0f5";
    const lineColor = kids ? "#0284c7" : "#67f2ff";
    const results = state.m3.results;
    const w = 420, h = 190, left = 40, right = 400, top = 16, bottom = 162;
    const minS = -12, maxS = 16;
    const yOf = s => top + ((bottom - top) * (maxS - s)) / (maxS - minS);
    let grid = "";
    for (const s of [16, 8, 0, -8]) {
      const y = yOf(s);
      grid += `<line x1="${left}" y1="${y}" x2="${right}" y2="${y}" stroke="${gridStroke}"/>
               <text x="${left - 5}" y="${y + 3}" text-anchor="end" fill="${axisFill}" font-size="10">${s > 0 ? "+" + s : s}</text>`;
    }
    let path = "", dots = "";
    const count = Math.max(2, results.length);
    results.forEach((r, i) => {
      if (!Number.isFinite(r.snrDb)) return;
      const x = left + ((right - left) * i) / Math.max(1, count - 1);
      const y = yOf(r.snrDb);
      path += (path ? " L" : "M") + `${x},${y}`;
      const fill = state.feedbackMode === "test" && !state.m3.finished
        ? (kids ? "#7b4ce2" : "#d0baff")
        : (r.correct ? (kids ? "#10b981" : "#86f7b4") : (kids ? "#f43f5e" : "#ff98ad"));
      dots += `<circle cx="${x}" cy="${y}" r="4.5" fill="${fill}" stroke="${chartBg}" stroke-width="1.4"/>`;
    });
    return `<svg class="report-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="信噪比变化轨迹">
      <rect x="${left}" y="${top}" width="${right - left}" height="${bottom - top}" rx="4" fill="${chartBg}" stroke="${chartBorder}"/>
      ${grid}
      ${path ? `<path d="${path}" fill="none" stroke="${lineColor}" stroke-width="2.2"/>` : ""}
      ${dots}
      <text x="${right}" y="${bottom + 18}" text-anchor="end" fill="${axisFill}" font-size="10">纵轴 SNR (dB) · 横轴 题序</text>
    </svg>`;
  }

  function renderReport() {
    const active = state.activeModule;
    const hideLiveScores = state.feedbackMode === "test" && (
      (active === "m1" && state.m1Sub === "ling7" && !state.ling7.finished) ||
      (active === "m2" && !state.m2.finished) ||
      (active === "m3" && !state.m3.finished) ||
      (active === "m4" && !state.m4.finished)
    );

    const modObj = active === "m1" ? state.ling7 : state[active];
    const results = active === "m1" && state.m1Sub === "puretone" ? [] : modObj.results;
    const done = results.length;
    const right = results.filter(r => r.correct).length;
    const accText = hideLiveScores ? "测试中保密" : done ? Math.round((right / done) * 100) + "%" : "—";

    let bodyHtml = "";
    if (active === "m1" && state.m1Sub === "puretone") {
      const doneFreqs = Object.values(state.pureTone.thresholds[state.pureTone.ear]);
      const avg = doneFreqs.length ? Math.round(doneFreqs.reduce((a, b) => a + b, 0) / doneFreqs.length) + " dBFS" : "—";
      const clinical = analyzePureToneClinical();
      const leftTxt = clinical.left ? `约 ${clinical.left.estDb} dB (${clinical.left.label})` : "未测 (切换左耳测)";
      const rightTxt = clinical.right ? `约 ${clinical.right.estDb} dB (${clinical.right.label})` : "未测 (切换右耳测)";
      const clinicalHtml = clinical.tested ? `
        <div class="clinical-box">
          <h3><span>医院参考听损解读与靶向训练建议</span>${clinical.both && !clinical.left && !clinical.right ? `<span class="trial-badge">双耳参考：约 ${clinical.both.estDb} dB (${clinical.both.label})</span>` : ""}</h3>
          <div class="clinical-ears">
            <div class="ear-stat is-left"><strong>左耳 PTA 参考平均损失</strong><span>${leftTxt}</span></div>
            <div class="ear-stat is-right"><strong>右耳 PTA 参考平均损失</strong><span>${rightTxt}</span></div>
          </div>
          <p class="clinical-sounds">
            <strong>主要受影响频段：</strong>${clinical.bandSummary}<br>
            <strong>日常易漏听声音：</strong>${clinical.missedSounds.join("；")}
          </p>
          <div class="rx-list">
            ${clinical.recommendations.map(rec => `
              <div class="rx-row">
                <span><strong>${rec.title}</strong><small>${rec.reason}</small></span>
                <button type="button" class="rx-btn" data-rx-mod="${rec.mod}" data-rx-sub="${rec.sub}">直达练习 →</button>
              </div>
            `).join("")}
          </div>
          <span class="clinical-note">${clinical.skipHint} 注：该 dB 为本机相对声级估算参考，临床精准验配请以医院隔音室声场纯音听阈为准。</span>
        </div>
      ` : `
        <div class="clinical-box">
          <h3>医院参考听损解读与靶向训练建议</h3>
          <p class="clinical-sounds">分别切换到<strong>左耳 / 右耳</strong>（或双耳）完成至少 2 个频点后，系统将自动按 500–4k Hz 参考损失估算左右耳受损分贝、提示生活易漏听声音并生成靶向练习捷径。</p>
        </div>
      `;
      bodyHtml = `
        <dl class="kpi-grid">
          <div class="kpi-card"><dt>已完成频点</dt><dd>${doneFreqs.length} / 6</dd></div>
          <div class="kpi-card"><dt>当前耳别</dt><dd>${state.pureTone.ear === "both" ? "双耳" : state.pureTone.ear === "left" ? "左耳" : "右耳"}</dd></div>
          <div class="kpi-card"><dt>平均相对阈</dt><dd>${avg}</dd></div>
        </dl>
        <div class="chart-box">
          <div class="chart-title-row">
            <h3>纯音参考听力图（250–8000 Hz · 叠加言语香蕉区）</h3>
            <button type="button" class="btn-zoom-chart" id="btn-zoom-audiogram">放大分析</button>
          </div>
          ${renderAudiogramSvg()}
        </div>
        ${clinicalHtml}
      `;
    } else if (active === "m1") {
      const lingItems = state.bank.modules.ling7;
      const resultById = new Map(state.ling7.results.map(r => [r.trial.target.id, r]));
      bodyHtml = `
        <dl class="kpi-grid">
          <div class="kpi-card"><dt>已作答题数</dt><dd>${done} / ${state.ling7.trials.length}</dd></div>
          <div class="kpi-card"><dt>识别正确率</dt><dd>${accText}</dd></div>
          <div class="kpi-card"><dt>反馈模式</dt><dd>${state.feedbackMode === "practice" ? "练习" : "测试"}</dd></div>
        </dl>
        <div class="chart-box">
          <h3>林氏七音低→高频察觉矩阵</h3>
          <div class="ling-matrix">
            ${lingItems.map(item => {
              const rec = resultById.get(item.id);
              const cls = !rec || hideLiveScores ? "" : rec.correct ? "is-pass" : "is-miss";
              const st = !rec ? "待测" : hideLiveScores ? "已答" : rec.correct ? "通过" : "偏差";
              return `<div class="ling-cell ${cls}"><strong>${item.phoneme}</strong><small>${st}</small></div>`;
            }).join("")}
          </div>
        </div>
      `;
    } else if (active === "m2" || active === "m3") {
      const rev = state.m3.reversals;
      const srtText = active === "m3" && state.m3.snrMode === "adaptive"
        ? (rev.length >= 2 ? (rev.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, rev.length)).toFixed(1) + " dB"
          : (state.m3.currentSnr > 0 ? "+" : "") + state.m3.currentSnr + " dB (估算中)")
        : (active === "m3" ? (state.m3.fixedSnr > 0 ? "+" : "") + state.m3.fixedSnr + " dB" : "安静");

      const m2Dims = [
        ["tones", "声调辨别"],
        ["chars", "单字辨别"],
        ["words", "词语辨别"],
        ["sentences", "短句理解"]
      ];
      const m2All = Object.values(state.m2SubSessions).flatMap(s => s?.results ?? []);
      const m2QuietPct = m2All.length ? Math.round((m2All.filter(r => r.correct).length / m2All.length) * 100) : null;

      bodyHtml = `
        <dl class="kpi-grid">
          <div class="kpi-card"><dt>已作答题数</dt><dd>${done} / ${modObj.trials.length}</dd></div>
          <div class="kpi-card"><dt>当前正确率</dt><dd>${accText}</dd></div>
          <div class="kpi-card"><dt>${active === "m3" ? "SRT-50% / SNR" : "测听环境"}</dt><dd>${srtText}</dd></div>
        </dl>
        ${active === "m3" ? `
        <div class="chart-box">
          <h3>SNR 阶梯与作答轨迹</h3>
          ${renderSnrCurveSvg()}
          <small style="color:var(--muted);font-size:11.5px;">${m2QuietPct !== null ? `参考：模块 2 安静言语累计正确率 ${m2QuietPct}%（共 ${m2All.length} 题）` : "提示：完成模块 2 安静言语后，可在此对照噪声衰减幅度"}</small>
        </div>` : `
        <div class="chart-box">
          <h3>言语四维度累计对比</h3>
          <div class="bar-metrics">
            ${m2Dims.map(([subKey, label]) => {
              const sess = subKey === state.m2.sub ? state.m2 : state.m2SubSessions[subKey];
              const list = sess?.results ?? [];
              const subHidden = state.feedbackMode === "test" && sess && !sess.finished && list.length > 0;
              const pct = list.length && !subHidden ? Math.round((list.filter(r => r.correct).length / list.length) * 100) : 0;
              const labelRight = subHidden ? `测验中 (${list.length}题)` : list.length ? `${pct}% (${list.filter(r => r.correct).length}/${list.length})` : "待测";
              return `<div class="bar-row">
                <div class="bar-row-top"><span>${label}${subKey === state.m2.sub ? " · 当前" : ""}</span><span>${labelRight}</span></div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              </div>`;
            }).join("")}
          </div>
        </div>`}
      `;
    } else {
      const m4ShortName = Object.fromEntries(M4_SUB_DIMS.map(([k, title]) => [k, title.replace(" · 语用", "")]));
      const showF0Preview = !hideLiveScores && (state.lastPitchPoints.length > 0 || state.pitchTrial?.stylePreset === "whisper");
      const lastPreset = state.pitchTrial?.stylePreset || "";
      bodyHtml = `
        <dl class="kpi-grid">
          <div class="kpi-card"><dt>已作答题数</dt><dd>${done} / ${state.m4.trials.length}</dd></div>
          <div class="kpi-card"><dt>识别正确率</dt><dd>${accText}</dd></div>
          <div class="kpi-card"><dt>当前维度</dt><dd>${m4ShortName[state.m4.sub] || "副语言"}</dd></div>
        </dl>
        <div class="chart-box">
          <h3>副语言与语用六维度累计表现</h3>
          <div class="bar-metrics is-compact-grid">
            ${M4_SUB_DIMS.map(([subKey, label]) => {
              const sess = subKey === state.m4.sub ? state.m4 : state.m4SubSessions[subKey];
              const list = sess?.results ?? [];
              const subHidden = state.feedbackMode === "test" && sess && !sess.finished && list.length > 0;
              const pct = list.length && !subHidden ? Math.round((list.filter(r => r.correct).length / list.length) * 100) : 0;
              const labelRight = subHidden ? `测验中(${list.length})` : list.length ? `${pct}% (${list.filter(r => r.correct).length}/${list.length})` : "待测";
              return `<div class="bar-row">
                <div class="bar-row-top"><span>${label.replace(" · 语用", "")}${subKey === state.m4.sub ? " · 当前" : ""}</span><span>${labelRight}</span></div>
                <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
              </div>`;
            }).join("")}
          </div>
        </div>
        <div class="chart-box">
          <h3>语调 F0 走势预览</h3>
          ${showF0Preview
            ? renderPitchSvg(state.lastPitchPoints, lastPreset)
            : `<svg class="cue-pitch-svg" viewBox="0 0 320 66"><line x1="10" y1="33" x2="310" y2="33" stroke="rgba(155,194,255,0.16)" stroke-dasharray="3 3"/><text x="160" y="38" text-anchor="middle" fill="#9eb5d4" font-size="11">${hideLiveScores ? "测试模式作答中，交卷后可逐题复听查看音高轨迹" : "作答或点击明细「复听」后，将在此展示语调 F0 轮廓"}</text></svg>`}
        </div>
      `;
    }

    const historyHtml = `
      <div class="chart-box history-box">
        <h3>作答明细（点击可复听）</h3>
        ${results.length ? `
        <ul class="history-list">
          ${results.map((rec, idx) => {
            const hideEmotion = hideLiveScores && rec.trial.sub === "emotion";
            const label = active === "m1" ? rec.trial.target.label
              : active === "m4" ? (hideEmotion ? "情绪识别" : rec.trial.text)
              : (rec.trial.target.shortLabel || rec.trial.target.text);
            const cls = hideLiveScores ? "is-pending" : rec.correct ? "is-pass" : "is-miss";
            const statusText = hideLiveScores ? "已记录" : rec.correct ? "正确" : "偏差";
            const cueNote = active === "m4" && !hideLiveScores && rec.trial.acousticCue
              ? `<small style="display:block;color:var(--muted);margin-top:2px;">${rec.trial.acousticCue}</small>` : "";
            return `<li class="history-item ${cls}">
              <span>#${idx + 1} ${label}${rec.snrDb !== null ? ` (${rec.snrDb}dB)` : ""}${cueNote}</span>
              <span>
                <strong style="margin-right:6px;">${statusText}</strong>
                ${rec.audioFile && !hideLiveScores ? `<button type="button" class="history-replay" data-replay-idx="${idx}">复听</button>` : ""}
              </span>
            </li>`;
          }).join("")}
        </ul>` : `<div class="history-empty">作答后将在此记录每题结果，支持一键复听对比与误差回顾。</div>`}
      </div>
    `;

    reportEl.innerHTML = `
      <div class="report-panel-head">
        <h2>${isKids() ? "家长 / 老师报告" : "实时听觉评估报告"}</h2>
        ${isKids() ? '<button type="button" class="btn-secondary" id="btn-close-kids-report">关闭报告</button>' : ""}
      </div>
      ${bodyHtml}
      ${historyHtml}
      <div class="report-actions">
        <button type="button" class="btn-secondary" id="btn-reset-module">重置本组</button>
        <button type="button" class="btn-secondary" id="btn-export-report"${hideLiveScores ? " disabled" : ""}>导出测听报告 (JSON)</button>
      </div>
    `;
    bindReportEvents(results);
  }

  function bindStageEvents() {
    const settings = stageEl.querySelector(".kids-stage-options");
    if (settings) {
      const module = state.activeModule;
      settings.addEventListener("toggle", () => {
        if (!settings.isConnected) return;
        if (settings.open) state.kidsSettingsOpen.add(module);
        else state.kidsSettingsOpen.delete(module);
      });
    }
    stageEl.querySelector("#btn-play-main")?.addEventListener("click", playCurrentStimulus);
    stageEl.querySelector("#btn-replay-main")?.addEventListener("click", playCurrentStimulus);
    for (const btn of stageEl.querySelectorAll("[data-speech-rate]")) {
      btn.addEventListener("click", () => {
        state.speechRate = Number(btn.dataset.speechRate) || 1.0;
        render();
      });
    }

    // Module 1 events
    for (const btn of stageEl.querySelectorAll("[data-m1-sub]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        state.m1Sub = btn.dataset.m1Sub;
        render();
      });
    }
    for (const btn of stageEl.querySelectorAll("[data-pt-ear]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        state.pureTone.ear = btn.dataset.ptEar;
        state.pureTone.reversals = [];
        state.pureTone.lastDirection = null;
        state.pureTone.dbFs = state.bank.modules.pureTone.startDbFs;
        render();
      });
    }
    stageEl.querySelector("#pt-warble-toggle")?.addEventListener("click", () => {
      state.pureTone.warble = !state.pureTone.warble;
      render();
    });
    for (const btn of stageEl.querySelectorAll("[data-pt-freq]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        state.pureTone.freqIndex = Number(btn.dataset.ptFreq);
        state.pureTone.reversals = [];
        state.pureTone.lastDirection = null;
        state.pureTone.dbFs = state.bank.modules.pureTone.startDbFs;
        render();
      });
    }
    stageEl.querySelector("#btn-pt-heard")?.addEventListener("click", () => handlePureToneResponse(true));
    stageEl.querySelector("#btn-pt-unheard")?.addEventListener("click", () => handlePureToneResponse(false));
    stageEl.querySelector("#btn-pt-reset-freq")?.addEventListener("click", () => {
      const f = state.bank.modules.pureTone.frequencies[state.pureTone.freqIndex];
      delete state.pureTone.thresholds[state.pureTone.ear][f];
      state.pureTone.reversals = [];
      state.pureTone.lastDirection = null;
      state.pureTone.dbFs = state.bank.modules.pureTone.startDbFs;
      render();
    });
    for (const btn of stageEl.querySelectorAll("[data-l7-afc]")) {
      btn.addEventListener("click", () => {
        state.ling7.afc = Number(btn.dataset.l7Afc);
        buildLing7Trials();
        render();
      });
    }
    stageEl.querySelector("#l7-silence-toggle")?.addEventListener("click", () => {
      state.ling7.includeSilence = !state.ling7.includeSilence;
      buildLing7Trials();
      render();
    });

    // Module 2 & 3 events
    for (const btn of stageEl.querySelectorAll("[data-speech-sub]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        if (state.activeModule === "m2") saveSubSession("m2");
        state[state.activeModule].sub = btn.dataset.speechSub;
        if (state.activeModule === "m2") resetM2(false); else resetM3();
        render();
      });
    }
    for (const btn of stageEl.querySelectorAll("[data-speech-afc]")) {
      btn.addEventListener("click", () => {
        state[state.activeModule].afc = Number(btn.dataset.speechAfc);
        if (state.activeModule === "m2") resetM2(true); else resetM3();
        render();
      });
    }
    stageEl.querySelector("#speech-pinyin-toggle")?.addEventListener("click", () => {
      state[state.activeModule].showPinyin = !state[state.activeModule].showPinyin;
      render();
    });
    for (const btn of stageEl.querySelectorAll("[data-noise-env]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        state.m3.noiseType = btn.dataset.noiseEnv;
        render();
      });
    }
    for (const btn of stageEl.querySelectorAll("[data-snr-mode]")) {
      btn.addEventListener("click", () => {
        state.m3.snrMode = btn.dataset.snrMode;
        render();
      });
    }
    for (const btn of stageEl.querySelectorAll("[data-fixed-snr]")) {
      btn.addEventListener("click", () => {
        state.m3.fixedSnr = Number(btn.dataset.fixedSnr);
        render();
      });
    }

    // Module 4 events
    for (const btn of stageEl.querySelectorAll("[data-m4-sub]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        saveSubSession("m4");
        state.m4.sub = btn.dataset.m4Sub;
        resetM4(false);
        render();
      });
    }
    for (const btn of stageEl.querySelectorAll("[data-m4-afc]")) {
      btn.addEventListener("click", () => {
        state.m4.afc = Number(btn.dataset.m4Afc);
        resetM4(true);
        render();
      });
    }

    // Choice buttons
    const modKey = state.activeModule === "m1" ? "ling7" : state.activeModule;
    for (const btn of stageEl.querySelectorAll("[data-choice]")) {
      btn.addEventListener("click", () => submitChoiceAnswer(modKey, btn.dataset.choice));
    }
    stageEl.querySelector("#btn-next-trial")?.addEventListener("click", () => advanceTrial(modKey));
    stageEl.querySelector("#btn-finish-early")?.addEventListener("click", () => {
      state[modKey].finished = true;
      saveSubSession(modKey);
      render();
    });
    for (const button of stageEl.querySelectorAll("[data-fresh-trials]")) {
      button.addEventListener("click", () => refreshTrials(modKey));
    }
  }

  function refreshTrials(modKey) {
    audioEngine.stopAll();
    if (modKey === "ling7") buildLing7Trials();
    else if (modKey === "m2") resetM2();
    else if (modKey === "m3") resetM3();
    else resetM4();
    render();
    (stageEl.querySelector("[data-fresh-trials]") || stageEl.querySelector("#btn-play-main"))?.focus();
  }

  function bindReportEvents(results) {
    reportEl.querySelector("#btn-close-kids-report")?.addEventListener("click", () => setKidsReportOpen(false));
    reportEl.querySelector("#btn-zoom-audiogram")?.addEventListener("click", event => openAudiogram(event.currentTarget));
    for (const btn of reportEl.querySelectorAll("[data-replay-idx]")) {
      btn.addEventListener("click", async () => {
        const rec = results[Number(btn.dataset.replayIdx)];
        if (!rec) return;
        const files = Array.isArray(rec.audioFiles) && rec.audioFiles.length
          ? rec.audioFiles.filter(Boolean)
          : (rec.audioFile ? [rec.audioFile] : []);
        if (!files.length) return;
        if (state.activeModule === "m4") {
          state.pitchTrial = rec.trial;
          const urls = files.map(audioUrl);
          const points = rec.pitchPoints ?? await audioEngine.extractPitchSummary(urls.length > 1 ? urls : urls[0]).catch(() => []);
          if (state.activeModule !== "m4" || state.pitchTrial !== rec.trial) return;
          state.lastPitchPoints = points;
          renderReport();
        }
        const babbleUrls = (state.bank.noiseTracks ?? []).map(t => audioUrl(t.audioFile));
        if (files.length > 1) {
          await audioEngine.playSequence({urls: files.map(audioUrl), gapSec: 0.45, rate: state.speechRate});
        } else {
          await audioEngine.playSpeech({
            url: audioUrl(files[0]),
            noiseType: state.activeModule === "m3" ? state.m3.noiseType : "none",
            snrDb: rec.snrDb ?? 5,
            babbleUrls,
            rate: state.speechRate
          });
        }
      });
    }
    for (const btn of reportEl.querySelectorAll("[data-rx-mod]")) {
      btn.addEventListener("click", () => {
        audioEngine.stopAll();
        const mod = btn.dataset.rxMod;
        const sub = btn.dataset.rxSub;
        if (mod === "m1") {
          state.activeModule = "m1";
          state.m1Sub = sub || "ling7";
        } else if (mod === "m2") {
          saveSubSession("m2");
          state.activeModule = "m2";
          if (sub) state.m2.sub = sub;
          resetM2(false);
        } else if (mod === "m3") {
          state.activeModule = "m3";
          if (sub) state.m3.sub = sub;
          resetM3();
        } else if (mod === "m4") {
          saveSubSession("m4");
          state.activeModule = "m4";
          if (sub) state.m4.sub = sub;
          resetM4(false);
        }
        render();
      });
    }
    reportEl.querySelector("#btn-reset-module")?.addEventListener("click", () => {
      audioEngine.stopAll();
      if (state.activeModule === "m1") {
        if (state.m1Sub === "puretone") {
          state.pureTone.thresholds[state.pureTone.ear] = {};
          state.pureTone.freqIndex = 0;
          state.pureTone.reversals = [];
          state.pureTone.lastDirection = null;
          state.pureTone.dbFs = state.bank.modules.pureTone.startDbFs;
        } else {
          buildLing7Trials();
        }
      } else if (state.activeModule === "m2") resetM2(true);
      else if (state.activeModule === "m3") resetM3();
      else resetM4(true);
      render();
    });
    reportEl.querySelector("#btn-export-report")?.addEventListener("click", () => {
      saveSubSession("m2");
      saveSubSession("m4");
      const m2All = Object.values(state.m2SubSessions).flatMap(s => s?.results ?? []);
      const m4All = Object.values(state.m4SubSessions).flatMap(s => s?.results ?? []);
      const payload = {
        exportedAt: new Date().toISOString(),
        feedbackMode: state.feedbackMode,
        themeMode: state.themeMode,
        speechRate: state.speechRate,
        pureToneThresholdsDbFs: state.pureTone.thresholds,
        pureToneClinicalSummary: analyzePureToneClinical(),
        ling7Results: state.ling7.results.map(r => ({id: r.trial.target.id, correct: r.correct})),
        speechQuietResults: m2All.map(r => ({sub: r.trial.sub, id: r.trial.target.id, correct: r.correct})),
        speechNoiseResults: state.m3.results.map(r => ({
          sub: r.trial.sub, noise: state.m3.noiseType, snrDb: r.snrDb, id: r.trial.target.id, correct: r.correct
        })),
        paralinguisticResults: m4All.map(r => ({
          sub: r.trial.sub, id: r.trial.id, target: r.targetVal, chosen: r.chosenValue, correct: r.correct
        }))
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json"});
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audiometry-report-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  function renderSummaryStrip() {
    if (!summaryStripEl) return;
    const isTest = state.feedbackMode === "test";

    // Tile 1: Module 1
    const ptCount = Object.keys(state.pureTone.thresholds[state.pureTone.ear]).length;
    const l7List = state.ling7.results;
    const l7Hidden = isTest && !state.ling7.finished && l7List.length > 0;
    const l7Pct = l7List.length && !l7Hidden ? Math.round((l7List.filter(r => r.correct).length / l7List.length) * 100) : null;
    const t1Val = l7Pct !== null ? `${l7Pct}%` : ptCount ? `${ptCount}/6 频点` : "待测";
    const t1Sub = `纯音 ${ptCount}/6 频点 · 林氏七音 ${l7List.length}/${state.ling7.trials.length || 0} 题`;
    const t1Bar = l7Pct !== null ? l7Pct : Math.round((ptCount / 6) * 100);

    // Tile 2: Module 2
    saveSubSession("m2");
    const m2Sessions = Object.values(state.m2SubSessions).filter(Boolean);
    const m2Results = m2Sessions.flatMap(s => s.results);
    const m2AnyHidden = isTest && m2Sessions.some(s => !s.finished && s.results.length > 0);
    const m2Pct = m2Results.length && !m2AnyHidden
      ? Math.round((m2Results.filter(r => r.correct).length / m2Results.length) * 100) : null;
    const t2Val = m2AnyHidden ? "测试中" : m2Pct !== null ? `${m2Pct}%` : "待测";
    const t2Sub = `累计已测 ${m2Results.length} 题（声调/字/词/句）`;
    const t2Bar = m2Pct ?? 0;

    // Tile 3: Module 3
    const m3List = state.m3.results;
    const m3Hidden = isTest && !state.m3.finished && m3List.length > 0;
    const m3Pct = m3List.length && !m3Hidden ? Math.round((m3List.filter(r => r.correct).length / m3List.length) * 100) : null;
    const rev = state.m3.reversals;
    const srt = state.m3.snrMode === "adaptive" && rev.length >= 2
      ? (rev.slice(-4).reduce((a, b) => a + b, 0) / Math.min(4, rev.length)).toFixed(1) + " dB"
      : `${(state.m3.snrMode === "adaptive" ? state.m3.currentSnr : state.m3.fixedSnr) > 0 ? "+" : ""}${state.m3.snrMode === "adaptive" ? state.m3.currentSnr : state.m3.fixedSnr} dB`;
    const t3Val = m3Hidden ? "测试中" : m3Pct !== null ? `${m3Pct}%` : "待测";
    const t3Sub = `已完成 ${m3List.length} 题 · SNR/SRT ${srt}`;
    const t3Bar = m3Pct ?? 0;

    // Tile 4: Module 4
    saveSubSession("m4");
    const m4Sessions = Object.values(state.m4SubSessions).filter(Boolean);
    const m4Results = m4Sessions.flatMap(s => s.results);
    const m4AnyHidden = isTest && m4Sessions.some(s => !s.finished && s.results.length > 0);
    const m4Pct = m4Results.length && !m4AnyHidden
      ? Math.round((m4Results.filter(r => r.correct).length / m4Results.length) * 100) : null;
    const t4Val = m4AnyHidden ? "测试中" : m4Pct !== null ? `${m4Pct}%` : "待测";
    const t4Sub = `累计已测 ${m4Results.length} 题（情绪/重音/语用/句调/辨人/发声态）`;
    const t4Bar = m4Pct ?? 0;

    const tiles = [
      ["m1", "基础听觉总览", t1Val, t1Sub, t1Bar],
      ["m2", "安静言语总览", t2Val, t2Sub, t2Bar],
      ["m3", "噪声干扰总览", t3Val, t3Sub, t3Bar],
      ["m4", "副语言语用总览", t4Val, t4Sub, t4Bar]
    ];
    summaryStripEl.innerHTML = tiles.map(([key, title, val, sub, bar]) => `
      <button type="button" class="summary-tile ${state.activeModule === key ? "is-current" : ""}" data-jump-module="${key}">
        <span class="summary-tile-top"><span>${title}</span><span class="summary-tile-val">${val}</span></span>
        <span class="summary-tile-sub">${sub}</span>
        <span class="summary-tile-bar" aria-hidden="true"><i style="width:${bar}%"></i></span>
      </button>
    `).join("");

    for (const tile of summaryStripEl.querySelectorAll("[data-jump-module]")) {
      tile.addEventListener("click", () => {
        audioEngine.stopAll();
        state.activeModule = tile.dataset.jumpModule;
        render();
      });
    }
  }

  function render() {
    if (!state.bank) return;
    syncThemeShellText();
    renderKidsHud();
    updateModuleNavBadges();
    renderStage();
    renderReport();
    renderSummaryStrip();
  }

  // Global navigation & settings listeners
  document.getElementById("kids-trophy-icon").innerHTML = audiometryIconSvg("kids-trophy");
  kidsReportButton.addEventListener("click", () => setKidsReportOpen(true));
  document.getElementById("kids-report-backdrop").addEventListener("click", () => setKidsReportOpen(false));
  document.getElementById("btn-kids-sfx").addEventListener("click", () => {
    state.kidsSfxEnabled = !state.kidsSfxEnabled;
    renderKidsHud();
  });
  document.getElementById("btn-close-audiogram-modal").addEventListener("click", () => audiogramModal.close());
  audiogramModal.addEventListener("click", event => {
    if (event.target === audiogramModal) audiogramModal.close();
  });

  for (const card of document.querySelectorAll(".module-card")) {
    card.addEventListener("click", () => {
      audioEngine.stopAll();
      state.activeModule = card.dataset.module;
      render();
    });
  }
  for (const btn of document.querySelectorAll("[data-feedback-mode]")) {
    btn.addEventListener("click", () => {
      state.feedbackMode = btn.dataset.feedbackMode;
      for (const b of document.querySelectorAll("[data-feedback-mode]")) {
        b.setAttribute("aria-pressed", String(b === btn));
      }
      render();
    });
  }
  for (const btn of document.querySelectorAll("[data-theme-mode]")) {
    btn.addEventListener("click", () => {
      state.themeMode = btn.dataset.themeMode;
      document.body.dataset.theme = state.themeMode;
      if (!isKids()) state.kidsReportOpen = false;
      for (const b of document.querySelectorAll("[data-theme-mode]")) {
        b.setAttribute("aria-pressed", String(b === btn));
      }
      starCounterEl.hidden = !isKids();
      render();
    });
  }

  document.addEventListener("keydown", event => {
    if (audiogramModal.open || kidsTrophy.open || !state.bank || event.ctrlKey || event.altKey || event.metaKey) return;
    if (state.kidsReportOpen) {
      if (event.key === "Escape") setKidsReportOpen(false);
      return;
    }
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (/^[1-4]$/.test(event.key)) {
      const btn = stageEl.querySelectorAll("[data-choice]")[Number(event.key) - 1];
      if (btn && !btn.disabled) btn.click();
    } else if (event.key === "r" || event.key === "R") {
      playCurrentStimulus();
    } else if (event.code === "Space" && tag !== "BUTTON") {
      event.preventDefault();
      playCurrentStimulus();
    }
  });

  async function init() {
    try {
      const resp = await fetch("audiometry-bank.json?v=" + ASSET_VERSION);
      if (!resp.ok) throw new Error("无法加载测听题库清单");
      state.bank = await resp.json();
      buildLing7Trials();
      resetM2();
      resetM3();
      resetM4();
      render();
    } catch (err) {
      stageEl.innerHTML = `<p style="color:var(--attention);">加载测听题库失败：${err.message}</p>`;
    }
  }

  init();
})();
