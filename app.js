/* ТАКА — Ядро витрины (синхронизировано с data.json + stats.json + alt_titles.json от update.py) */
(function () {
  "use strict";

  const C = window.TakaConfig;
  const M = window.TakaModals;
  const T = window.TakaTour;

  const CHUNK_SIZE = window.innerWidth <= 768 ? 12 : 24;

  const GOAL_STOPWORDS = new Set([
    "я", "мы", "ты", "вы", "он", "она", "оно", "они",
    "в", "во", "на", "с", "со", "и", "а", "но", "к", "ко",
    "о", "об", "у", "по", "из", "до", "за", "от", "не", "ни",
    "для", "как", "что", "это", "при", "под", "над", "без",
    "же", "бы", "ли", "то", "все", "всё"
  ]);

  const GOAL_EXTRA_SYNONYMS = {
    "некромант я катастрофа": ["ням", "ням некромант", "катастрофический некромант"],
    "паладин sss ранга": ["пsss", "psss"],
    "начало после конца": ["кнчн", "tbate"],
    "моя жена из династии тан": ["династия тан", "династии тан"],
    "всеобщий отбор укротитель драконов в самом деле самый слабый класс": ["воудр", "воудр дракончик"]
  };

  const state = {
    catalog: [],
    stats: {},
    tiers: C.DEFAULT_TIERS.map((t) => ({ ...t, discount_percent: 0, has_discount: false })),
    ytVideos: [],
    tgNews: [],
    typeOverrides: {},
    altToOrig: {},
    origToAlts: {},
    specialTitles: {
      frozen_titles: [],
      romance_sakura: [],
      completed_titles: [],
      hidden_tags_overrides: {}
    },
    recentIds: [],
    trackedMissingQueries: new Set(),
    access: "all",
    type: "all",
    genres: [],
    special: "all",
    sort: "newest",
    search: "",
    tasteTags: [],
    randomIds: null,
    viewMode: "grid",
    shelfMode: "week",
    modalShelfMode: "week",
    renderedCount: 0,
    filteredCache: [],
    referenceNow: Date.now(),
    qrTier: 2,
    qrOpen: false
  };

  let searchDebounceTimer = null;
  let missingPingTimer = null;
  let sentinelObserver = null;
  let exitGuardAllowed = false;

  /* -------------------- ALT TITLES RESOLUTION -------------------- */
  function registerAltTitles(altOv) {
    if (!altOv || typeof altOv !== "object") return;
    const addPair = (altName, origName) => {
      const altStr = String(altName || "").trim();
      const origStr = String(origName || "").trim();
      if (!altStr || !origStr) return;
      const normAlt = C.strictNormalize(altStr);
      const normOrig = C.strictNormalize(origStr);
      if (!normAlt || !normOrig) return;
      if (normAlt !== normOrig) {
        state.altToOrig[normAlt] = origStr;
      }
      if (!state.origToAlts[normOrig]) state.origToAlts[normOrig] = [];
      if (normAlt !== normOrig && !state.origToAlts[normOrig].includes(altStr)) {
        state.origToAlts[normOrig].push(altStr);
      }
    };

    Object.entries(altOv).forEach(([k, v]) => {
      if (String(k).startsWith("_")) return;
      if (typeof v === "string") {
        addPair(k, v);
      } else if (Array.isArray(v)) {
        v.forEach((altItem) => {
          if (typeof altItem === "string") addPair(altItem, k);
        });
      }
    });
  }

  function resolveOriginalTitle(rawTitle) {
    const t = String(rawTitle || "Без названия").trim();
    const norm = C.strictNormalize(t);
    if (norm && state.altToOrig[norm]) return state.altToOrig[norm];
    const noParens = t.replace(/\s*\([^)]*\)\s*/g, " ").trim();
    const normNoParens = C.strictNormalize(noParens);
    if (normNoParens && state.altToOrig[normNoParens]) return state.altToOrig[normNoParens];
    return t;
  }

  /* -------------------- DONATION GOAL MATCHING -------------------- */
  function normalizeWordsForGoal(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/\[\s*\d+\s*[-—–]\s*\d+[^\]]*\]/g, " ")
      .replace(/\b(?:глав[аы]?|гл\.?|часть|сезон|все\s*главы)\b/gi, " ")
      .replace(/\b\d+\s*[-—–]\s*\d+\b/g, " ")
      .replace(/[^a-zа-я0-9\s]/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function stemRuWord(word) {
    const w = String(word || "").toLowerCase().replace(/ё/g, "е").trim();
    if (w.length <= 3) return w;
    if (w === "тени" || w === "тень" || w === "теней" || w === "тенью") return "тен";
    const s = w.replace(/(?:ами|ями|ого|его|ому|ему|иях|иям|ией|ии|ия|ий|ый|ой|ая|яя|ое|ее|ые|ие|ов|ев|ей|ам|ям|ах|ях|ом|ем|ую|юю|ью|а|я|ы|и|е|у|ю|ь)$/, "");
    return s.length >= 3 ? s : w.slice(0, 3);
  }

  function extractGoalSignificantStems(normText) {
    const rawTokens = normText.split(" ").filter(Boolean);
    let tokens = rawTokens.filter((w) => !GOAL_STOPWORDS.has(w));
    if (tokens.length === 0) tokens = rawTokens;
    const stems = [];
    tokens.forEach((w) => {
      const st = stemRuWord(w);
      if (st && !stems.includes(st)) stems.push(st);
    });
    return stems;
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function scoreCandidateAgainstGoal(candNorm, goalNorm, goalStemsList, goalStemsSet) {
    if (!candNorm || !goalNorm) return 0;

    if (candNorm.length >= 4) {
      const re = new RegExp(`(?:^|\\s)${escapeRegExp(candNorm)}(?:\\s|$)`);
      if (re.test(goalNorm)) {
        return 1000 + candNorm.length * 5;
      }
    }

    const candStems = extractGoalSignificantStems(candNorm);
    if (candStems.length === 0) return 0;

    if (candStems.length === 1) {
      const only = candStems[0];
      if (only.length >= 6 && goalStemsSet.has(only)) {
        return 560 + only.length * 3;
      }
      return 0;
    }

    const matchedPositions = [];
    for (let i = 0; i < candStems.length; i++) {
      const st = candStems[i];
      if (goalStemsSet.has(st)) {
        matchedPositions.push(goalStemsList.indexOf(st));
      }
    }

    const matchedCnt = matchedPositions.length;
    const totalCnt = candStems.length;
    const coverage = matchedCnt / totalCnt;

    if (totalCnt <= 3) {
      if (matchedCnt < totalCnt) return 0;
    } else {
      if (coverage < 0.85 || matchedCnt < 3) return 0;
    }

    let inOrderAndClose = false;
    if (matchedPositions.length > 0) {
      const minPos = Math.min(...matchedPositions);
      const maxPos = Math.max(...matchedPositions);
      const span = maxPos - minPos + 1;
      let isOrdered = true;
      for (let i = 0; i < matchedPositions.length - 1; i++) {
        if (matchedPositions[i] > matchedPositions[i + 1]) {
          isOrdered = false;
          break;
        }
      }
      if (isOrdered && span <= totalCnt + 2) {
        inOrderAndClose = true;
      }
    }

    const missingCnt = totalCnt - matchedCnt;
    return coverage * 500 + matchedCnt * 40 + (inOrderAndClose ? 120 : 0) - missingCnt * 80;
  }

  function buildGoalDonateUrl(goal) {
    if (goal && goal.url && String(goal.url).trim()) return String(goal.url).trim();
    if (goal && goal.id && String(goal.id).trim()) {
      return `${C.BLOG_URL}/single-payment/donation/${String(goal.id).trim()}/target`;
    }
    return `${C.BLOG_URL}/donate`;
  }

  function syncDonationGoalsFromStats() {
    const allGoals = Array.isArray(state.stats.goals) ? state.stats.goals : [];
    const moneyGoals = allGoals.filter(
      (g) => String(g.type || "").toLowerCase() === "money" && Number(g.target || 0) > 0 && String(g.description || "").trim()
    );

    // Если в stats.json вообще нет денежных сборов — убираем устаревшие полоски со всех карточек
    if (moneyGoals.length === 0) {
      state.catalog.forEach((it) => { it.donation_goal = null; });
      return;
    }

    // Сначала обновляем уже привязанные из data.json или пересчитываем заново из свежих stats.json
    state.catalog.forEach((it) => { it.donation_goal = null; });

    const itemCandidates = state.catalog.map((item) => {
      const baseNorm = normalizeWordsForGoal(item.title);
      const rawNames = [
        item.title,
        ...(Array.isArray(item.alt_titles) ? item.alt_titles : []),
        ...(GOAL_EXTRA_SYNONYMS[baseNorm] || [])
      ];
      const norms = [];
      rawNames.forEach((rn) => {
        const n = normalizeWordsForGoal(rn);
        if (n && !norms.includes(n)) norms.push(n);
      });
      return { item, norms };
    });

    moneyGoals.forEach((goal) => {
      const desc = String(goal.description || "").trim();
      const goalNorm = normalizeWordsForGoal(desc);
      if (!goalNorm) return;

      const goalStemsList = goalNorm.split(" ").filter(Boolean).map(stemRuWord);
      const goalStemsSet = new Set(goalStemsList);

      const scored = [];
      itemCandidates.forEach(({ item, norms }) => {
        let best = 0;
        for (let i = 0; i < norms.length; i++) {
          const sc = scoreCandidateAgainstGoal(norms[i], goalNorm, goalStemsList, goalStemsSet);
          if (sc > best) best = sc;
        }
        if (best >= 540) {
          scored.push({ score: best, item });
        }
      });

      if (scored.length === 0) return;
      scored.sort((a, b) => b.score - a.score);

      const top = scored[0];
      if (scored.length > 1 && top.score < 1000 && (top.score - scored[1].score) < 25) {
        return;
      }

      const payload = {
        id: String(goal.id || "").trim(),
        current: Number(goal.current || 0),
        target: Number(goal.target || 0),
        description: desc,
        finished: Boolean(goal.finished),
        url: buildGoalDonateUrl(goal)
      };

      if (!top.item.donation_goal || (top.item.donation_goal.finished && !payload.finished)) {
        top.item.donation_goal = payload;
      }
    });
  }

  /* -------------------- STORAGE & RECENTLY VIEWED -------------------- */
  function saveFilters() {
    try {
      localStorage.setItem(C.STORAGE_KEY, JSON.stringify({
        access: state.access,
        type: state.type,
        genres: state.genres,
        special: state.special,
        sort: state.sort,
        search: state.search,
        tasteTags: state.tasteTags,
        viewMode: state.viewMode
      }));
    } catch (_) {}
  }

  function loadSavedFilters() {
    try {
      const raw = localStorage.getItem(C.STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        ["access", "type", "special", "sort", "search", "viewMode"].forEach((k) => {
          if (saved[k] !== undefined) state[k] = saved[k];
        });
        if (Array.isArray(saved.genres)) state.genres = saved.genres;
        if (Array.isArray(saved.tasteTags)) state.tasteTags = saved.tasteTags;
      }
      const recentRaw = localStorage.getItem(C.RECENT_KEY);
      if (recentRaw) {
        const arr = JSON.parse(recentRaw);
        if (Array.isArray(arr)) state.recentIds = arr.slice(0, 4).map(String);
      }
    } catch (_) {}
  }

  function recordRecentViewed(itemId) {
    const idStr = String(itemId);
    state.recentIds = [idStr, ...state.recentIds.filter((x) => x !== idStr)].slice(0, 4);
    try {
      localStorage.setItem(C.RECENT_KEY, JSON.stringify(state.recentIds));
    } catch (_) {}
    renderRecentSection();
  }

  function renderRecentSection() {
    const sec = document.getElementById("recentSection");
    const track = document.getElementById("recentTrack");
    if (!sec || !track) return;

    const items = state.recentIds
      .map((rid) => state.catalog.find((i) => String(i.id) === rid))
      .filter(Boolean);

    if (items.length === 0) {
      sec.style.display = "none";
      return;
    }

    sec.style.display = "block";
    track.innerHTML = items.map((item) => {
      const tierObj = state.tiers.find((t) => t.tier === item.tier) || state.tiers[0];
      const subText = tierObj.has_discount
        ? `${tierObj.price} ₽ (${tierObj.discount}) ↗`
        : `${tierObj.price} ₽ ↗`;
      return `
        <div class="recent-mini-card">
          <img src="${C.escapeHtml(item.image)}" referrerpolicy="no-referrer" data-fb="${C.escapeHtml(item.remote_image || "")}" alt="${C.escapeHtml(item.title)}" class="recent-mini-img" decoding="async">
          <div class="recent-mini-info">
            <div class="recent-mini-title">${C.escapeHtml(item.title)}</div>
            <div class="recent-mini-btns">
              <button type="button" class="recent-btn-ch" data-open-chapters="${item.id}">Главы</button>
              <a href="${C.escapeHtml(C.buildUtmUrl(tierObj.url, item.metric_tag || item.title))}" target="_blank" rel="noopener noreferrer" class="recent-btn-sub" data-ym-event="${tierObj.ymEvent}">${C.escapeHtml(subText)}</a>
            </div>
          </div>
        </div>
      `;
    }).join("");

    track.querySelectorAll("img").forEach((img) => {
      img.onerror = () => C.handleImgError(img, img.dataset.fb);
    });
  }

  /* -------------------- THEME & CUSTOM RGB COLOR -------------------- */
  function hexToHsl(hex) {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  function hslToRgb(h, s, l) {
    const s1 = s / 100, l1 = l / 100;
    const c = (1 - Math.abs(2 * l1 - 1)) * s1;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l1 - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }

  function relativeLuminance(rgb) {
    const [r, g, b] = rgb.map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function contrastRatio(lum1, lum2) {
    const hi = Math.max(lum1, lum2);
    const lo = Math.min(lum1, lum2);
    return (hi + 0.05) / (lo + 0.05);
  }

  function getContrastTextColor(h, s, l) {
    const lum = relativeLuminance(hslToRgb(h, s, l));
    const darkTextLum = relativeLuminance([18, 18, 24]); // #121218
    const lightTextLum = 1.0; // #FFFFFF
    return contrastRatio(lum, darkTextLum) >= contrastRatio(lum, lightTextLum)
      ? "#121218"
      : "#FFFFFF";
  }

  function updateThemeMetaColor(color) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && color) meta.setAttribute("content", color);
  }

  function applyCustomColor(hex) {
    const root = document.documentElement;
    const resetBtn = document.getElementById("rgbResetBtn");
    const input = document.getElementById("rgbColorInput");
    const isDark = root.getAttribute("data-theme") !== "light";

    if (!hex) {
      [
        "--accent", "--accent-hover", "--accent-contrast", "--accent-soft", "--accent-glow",
        "--bg-page", "--bg-card", "--bg-elevated", "--bg-hover", "--bg-glass",
        "--border-strong", "--ambient-1", "--ambient-2"
      ].forEach((v) => root.style.removeProperty(v));
      if (resetBtn) resetBtn.style.display = "none";
      if (input) input.value = isDark ? "#9d6bff" : "#7c3aed";
      updateThemeMetaColor(isDark ? "#0E0B14" : "#F7F5FC");
      renderPcQrWidget();
      return;
    }

    if (input) input.value = hex;
    if (resetBtn) resetBtn.style.display = "inline-flex";

    const { h, s, l } = hexToHsl(hex);
    const isAchromatic = s < 16 || l <= 12 || l >= 88;

    if (isAchromatic) {
      // Чистый монохром для белого, чёрного и серого (без паразитного красного оттенка и с гарантированным контрастом)
      if (isDark) {
        const isLightPick = l >= 50;
        const accentHex = isLightPick ? "#EAEAF2" : "#D4D4E0";
        const hoverHex = isLightPick ? "#FFFFFF" : "#ECECF5";
        const pageBg = isLightPick ? "#0C0C10" : "#070709";
        root.style.setProperty("--accent", accentHex);
        root.style.setProperty("--accent-hover", hoverHex);
        root.style.setProperty("--accent-contrast", "#121218");
        root.style.setProperty("--accent-soft", "rgba(255, 255, 255, 0.11)");
        root.style.setProperty("--accent-glow", "rgba(255, 255, 255, 0.22)");
        root.style.setProperty("--border-strong", "rgba(255, 255, 255, 0.24)");
        root.style.setProperty("--ambient-1", "rgba(200, 200, 216, 0.26)");
        root.style.setProperty("--ambient-2", "rgba(145, 145, 165, 0.20)");
        root.style.setProperty("--bg-page", pageBg);
        root.style.setProperty("--bg-card", isLightPick ? "rgba(22, 22, 28, 0.88)" : "rgba(16, 16, 20, 0.90)");
        root.style.setProperty("--bg-elevated", isLightPick ? "rgba(34, 34, 42, 0.94)" : "rgba(26, 26, 32, 0.94)");
        root.style.setProperty("--bg-hover", isLightPick ? "rgba(48, 48, 58, 0.96)" : "rgba(38, 38, 46, 0.96)");
        root.style.setProperty("--bg-glass", isLightPick ? "rgba(20, 20, 26, 0.92)" : "rgba(14, 14, 18, 0.94)");
        updateThemeMetaColor(pageBg);
      } else {
        const isDarkPick = l < 50;
        const accentHex = isDarkPick ? "#181822" : "#2E2E3A";
        const hoverHex = isDarkPick ? "#2C2C3A" : "#1F1F29";
        root.style.setProperty("--accent", accentHex);
        root.style.setProperty("--accent-hover", hoverHex);
        root.style.setProperty("--accent-contrast", "#FFFFFF");
        root.style.setProperty("--accent-soft", "rgba(24, 24, 34, 0.09)");
        root.style.setProperty("--accent-glow", "rgba(24, 24, 34, 0.18)");
        root.style.setProperty("--border-strong", "rgba(24, 24, 34, 0.24)");
        root.style.setProperty("--ambient-1", "rgba(120, 120, 138, 0.20)");
        root.style.setProperty("--ambient-2", "rgba(160, 160, 178, 0.16)");
        root.style.setProperty("--bg-page", "#F5F5F7");
        root.style.setProperty("--bg-card", "rgba(255, 255, 255, 0.95)");
        root.style.setProperty("--bg-elevated", "#EAEAEF");
        root.style.setProperty("--bg-hover", "#DFDFE7");
        root.style.setProperty("--bg-glass", "rgba(250, 250, 253, 0.95)");
        updateThemeMetaColor("#F5F5F7");
      }
      renderPcQrWidget();
      return;
    }

    // Мягкое сглаживание кислотных/токсичных цветов (жёлтый, лайм, неон-зелёный, циан) + WCAG-контраст
    const isBrightHue = h >= 40 && h <= 190;
    const softSat = isDark
      ? Math.max(38, Math.min(isBrightHue ? 56 : 68, s))
      : Math.max(36, Math.min(isBrightHue ? 56 : 64, s));
    const accentL = isDark
      ? (isBrightHue ? Math.max(50, Math.min(58, l)) : Math.max(56, Math.min(65, l)))
      : (isBrightHue ? Math.max(28, Math.min(35, l)) : Math.max(37, Math.min(45, l)));
    const bestContrastRatio = (lVal) => {
      const lum = relativeLuminance(hslToRgb(h, softSat, lVal));
      return Math.max(contrastRatio(lum, relativeLuminance([18, 18, 24])), contrastRatio(lum, 1.0));
    };
    let finalL = accentL;
    while (bestContrastRatio(finalL) < 4.7 && finalL > 18 && finalL < 84) {
      finalL += isDark ? 2 : -2;
    }
    const hoverL = isDark ? Math.min(82, finalL + 7) : Math.max(16, finalL - 7);
    const contrast = getContrastTextColor(h, softSat, finalL);

    root.style.setProperty("--accent", `hsl(${h}, ${softSat}%, ${finalL}%)`);
    root.style.setProperty("--accent-hover", `hsl(${h}, ${softSat}%, ${hoverL}%)`);
    root.style.setProperty("--accent-contrast", contrast);
    root.style.setProperty("--accent-soft", `hsla(${h}, ${softSat}%, ${isDark ? 56 : 44}%, ${isDark ? 0.15 : 0.11})`);
    root.style.setProperty("--accent-glow", `hsla(${h}, ${softSat}%, ${isDark ? 56 : 44}%, 0.25)`);
    root.style.setProperty("--border-strong", `hsla(${h}, ${softSat}%, ${isDark ? 58 : 42}%, 0.30)`);
    root.style.setProperty("--ambient-1", `hsla(${h}, ${Math.min(52, softSat)}%, 52%, ${isDark ? 0.45 : 0.30})`);
    root.style.setProperty("--ambient-2", `hsla(${(h + 24) % 360}, ${Math.min(50, softSat)}%, 56%, ${isDark ? 0.36 : 0.24})`);

    if (isDark) {
      const bgSat = Math.min(20, Math.round(softSat * 0.32));
      root.style.setProperty("--bg-page", `hsl(${h}, ${bgSat}%, 6%)`);
      root.style.setProperty("--bg-card", `hsla(${h}, ${bgSat}%, 11%, 0.86)`);
      root.style.setProperty("--bg-elevated", `hsla(${h}, ${Math.max(10, bgSat - 2)}%, 16%, 0.92)`);
      root.style.setProperty("--bg-hover", `hsla(${h}, ${Math.max(10, bgSat - 2)}%, 22%, 0.95)`);
      root.style.setProperty("--bg-glass", `hsla(${h}, ${bgSat}%, 10%, 0.92)`);
      updateThemeMetaColor(`hsl(${h}, ${bgSat}%, 6%)`);
    } else {
      const bgSat = Math.min(26, Math.round(softSat * 0.4));
      root.style.setProperty("--bg-page", `hsl(${h}, ${bgSat}%, 97%)`);
      root.style.setProperty("--bg-card", `rgba(255, 255, 255, 0.94)`);
      root.style.setProperty("--bg-elevated", `hsl(${h}, ${Math.max(12, bgSat - 4)}%, 93%)`);
      root.style.setProperty("--bg-hover", `hsl(${h}, ${Math.max(12, bgSat - 4)}%, 89%)`);
      root.style.setProperty("--bg-glass", `hsla(${h}, ${bgSat}%, 98%, 0.94)`);
      updateThemeMetaColor(`hsl(${h}, ${bgSat}%, 97%)`);
    }
    renderPcQrWidget();
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    C.setText("themeToggleBtn", theme === "dark" ? "Тёмная" : "Светлая");
    const savedColor = localStorage.getItem(C.CUSTOM_COLOR_KEY);
    if (savedColor) {
      applyCustomColor(savedColor);
    } else {
      updateThemeMetaColor(theme === "dark" ? "#0E0B14" : "#F7F5FC");
      renderPcQrWidget();
    }
  }

  function toggleTheme() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(C.THEME_KEY, next); } catch (_) {}
  }

  function initTheme() {
    const saved = localStorage.getItem(C.THEME_KEY) || "dark";
    applyTheme(saved);
    document.getElementById("themeToggleBtn")?.addEventListener("click", toggleTheme);

    const colorInput = document.getElementById("rgbColorInput");
    colorInput?.addEventListener("input", (e) => {
      const hex = e.target.value;
      applyCustomColor(hex);
      try { localStorage.setItem(C.CUSTOM_COLOR_KEY, hex); } catch (_) {}
    });

    document.getElementById("rgbResetBtn")?.addEventListener("click", () => {
      try { localStorage.removeItem(C.CUSTOM_COLOR_KEY); } catch (_) {}
      applyCustomColor("");
    });
  }

  /* -------------------- ONLINE COUNTER (SUBTLE FOOTER) -------------------- */
  function initOnlineCounter() {
    function updateCount() {
      const hour = new Date().getHours();
      const base = (hour >= 17 && hour <= 23) ? 19 : (hour >= 10 && hour < 17) ? 13 : 7;
      const jitter = Math.floor(Math.random() * 5) - 2;
      C.setText("onlineCountVal", Math.max(4, base + jitter));
    }
    updateCount();
    setInterval(updateCount, 30000);
  }

  /* -------------------- PROMO CONVERSION POPUP -------------------- */
  function initPromoConversion() {
    try {
      const visits = (parseInt(localStorage.getItem(C.VISIT_COUNT_KEY) || "0", 10) || 0) + 1;
      localStorage.setItem(C.VISIT_COUNT_KEY, String(visits));

      const lastShown = parseInt(localStorage.getItem(C.PROMO_LAST_KEY) || "0", 10) || 0;
      const hoursSince = (Date.now() - lastShown) / 3600000;
      if (visits < 2 || hoursSince < 12) return;

      setTimeout(() => {
        const anyModal = Array.from(document.querySelectorAll(".modal-backdrop")).some((m) => m.style.display === "flex");
        const tourOpen = document.getElementById("tourOverlay")?.style.display === "block";
        if (anyModal || tourOpen) return;
        localStorage.setItem(C.PROMO_LAST_KEY, String(Date.now()));
        M.openPromoModal(state, visits - 2);
      }, 9500);
    } catch (_) {}
  }

  /* -------------------- GEO BLOCK (VPN-SAFE, ТОЛЬКО KR/JP/CN) -------------------- */
  function showGeoBlock() {
    const app = document.getElementById("mainApp");
    const block = document.getElementById("geoBlockScreen");
    if (app) app.style.display = "none";
    if (block) block.style.display = "flex";
  }

  function checkGeoRestriction() {
    try {
      const langs = Array.isArray(navigator.languages) ? navigator.languages.join(",") : (navigator.language || "");
      if (/\b(ru|uk|be|kk|uz|az)\b/i.test(langs)) return;

      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
      if (/seoul|tokyo|shanghai|beijing|hong_kong|taipei|osaka/i.test(tz) || /\b(ko|ja|zh)(-|,|$)/i.test(langs)) {
        showGeoBlock();
        return;
      }

      setTimeout(() => {
        const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
        if (ctrl) setTimeout(() => ctrl.abort(), 1600);
        fetch("https://api.country.is/", ctrl ? { signal: ctrl.signal } : {})
          .then((r) => r.json())
          .then((d) => {
            if (d && ["KR", "JP", "CN"].includes(String(d.country || "").toUpperCase())) showGeoBlock();
          })
          .catch(() => {});
      }, 1400);
    } catch (_) {}
  }

  /* -------------------- PREFETCH YT/TG IMAGES IN IDLE -------------------- */
  function warmMediaCacheInBackground() {
    const urls = [
      ...state.ytVideos.slice(0, 4).map((v) => v.image),
      ...state.tgNews.slice(0, 6).map((p) => p.image)
    ].filter((u) => u && !u.startsWith("data:"));

    if (urls.length === 0) return;
    const run = () => {
      urls.forEach((u) => {
        const img = new Image();
        img.decoding = "async";
        img.referrerPolicy = "no-referrer";
        img.src = u;
      });
    };
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(run, { timeout: 2500 });
    } else {
      setTimeout(run, 1200);
    }
  }

  /* -------------------- AVATAR -------------------- */
  function setupAvatar(avatarUrl) {
    const img = document.getElementById("heroAvatarImg");
    const fb = document.getElementById("heroAvatarFallback");
    if (!img || !fb) return;

    const candidates = [avatarUrl, "media_cache/avatar.png", "media_cache/avatar.jpg"].filter(Boolean);
    let idx = 0;
    function tryNext() {
      if (idx >= candidates.length) {
        img.style.display = "none";
        fb.style.display = "flex";
        return;
      }
      img.src = candidates[idx++];
    }
    img.onerror = tryNext;
    tryNext();
  }

  /* -------------------- DATA LOADING (С КЭШИРОВАНИЕМ ДЛЯ VPN И МОБИЛЬНЫХ) -------------------- */
  async function fetchJsonOptional(path) {
    const bucket = Math.floor(Date.now() / 600000);
    try {
      const r = await fetch(`${path}?v=${bucket}`, { cache: "default" });
      if (r.ok) return await r.json();
    } catch (_) {}
    return null;
  }

  async function loadYoutubeFallback() {
    try {
      const rssUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${C.YT_CHANNEL_ID}`;
      const r = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(rssUrl)}`);
      if (!r.ok) return [];
      const j = await r.json();
      if (!Array.isArray(j.items)) return [];
      return j.items.slice(0, 4).map((it) => {
        const vidId = (it.guid || "").split(":").pop();
        return {
          title: it.title || "Видео ТАКА",
          link: it.link || "https://www.youtube.com/@TAKA_YT",
          image: it.thumbnail || (vidId ? `https://i.ytimg.com/vi/${vidId}/hqdefault.jpg` : ""),
          date: (it.pubDate || "").slice(0, 10)
        };
      });
    } catch (_) {
      return [];
    }
  }

  function filterRecentTgNews(posts) {
    if (!Array.isArray(posts)) return [];
    const cutoff = state.referenceNow - 7 * 86400000;
    return posts.filter((p) => {
      const ts = C.parseDateValue(p.date);
      return ts === 0 || ts >= cutoff;
    });
  }

  function normalizeItem(raw, idx) {
    const title = resolveOriginalTitle(raw.title || "Без названия");
    const norm = C.strictNormalize(title);
    const altTitles = Array.from(new Set([
      ...(Array.isArray(raw.alt_titles) ? raw.alt_titles : []),
      ...(state.origToAlts[norm] || [])
    ].filter(Boolean)));

    const posts = Array.isArray(raw.all_posts) ? raw.all_posts : [];
    // Точный расчёт глав: если у постов есть диапазоны, общее число глав = максимальная озвученная глава (1..N), а не сумма free + paid
    let postMaxEnd = 0;
    let hasPaidPosts = false;
    const freeChSet = new Set();
    posts.forEach((p) => {
      const sCh = Number(p.start_ch || 0);
      const eCh = Number(p.end_ch || 0);
      if (eCh > postMaxEnd) postMaxEnd = eCh;
      if (!p.is_free) hasPaidPosts = true;
      if (p.is_free && eCh > 0) {
        const from = sCh > 0 && sCh <= eCh ? sCh : eCh;
        for (let ch = from; ch <= eCh; ch++) freeChSet.add(ch);
      }
    });

    const rawTotal = Number(raw.chapters || raw.total_chapters || 0);
    const totalCh = postMaxEnd > 0 ? postMaxEnd : rawTotal;
    const freeCh = freeChSet.size > 0
      ? Math.min(freeChSet.size, totalCh || freeChSet.size)
      : Math.min(Number(raw.free_chapters) || 0, totalCh);
    const paidCh = posts.length > 0 && !hasPaidPosts
      ? 0
      : Math.max(0, totalCh - freeCh);

    const tier = C.parseTierSafe(raw);
    const tierCfg = state.tiers.find((t) => t.tier === tier);
    const rawPrice = Number(raw.price) || 0;
    const price = tierCfg
      ? tierCfg.price
      : (rawPrice >= 50 ? rawPrice : (tier === 2 ? 500 : tier === 3 ? 1000 : 250));
    const oldPrice = tierCfg ? (tierCfg.old_price || 0) : 0;
    const discount = tierCfg ? (tierCfg.discount || "") : "";
    const hasDiscount = Boolean(tierCfg && tierCfg.has_discount);

    const typeKey = state.typeOverrides[norm] || C.normalizeTypeKey(raw.content_type || raw.type);

    const isFrozen = Boolean(raw.is_frozen) || state.specialTitles.frozen_titles.includes(norm);
    const isRomance = Boolean(raw.is_romance) || state.specialTitles.romance_sakura.includes(norm);
    const isCompleted = Boolean(raw.is_completed) || state.specialTitles.completed_titles.includes(norm);

    const baseHidden = Array.isArray(raw.hidden_tags) ? raw.hidden_tags : [];
    const ovHidden = state.specialTitles.hidden_tags_overrides[norm] || [];
    const hiddenTags = Array.from(new Set([...baseHidden, ...ovHidden]));

    const updatedStr = raw.last_update || raw.updated || "";
    const updatedTs = raw.timestamp ? Number(raw.timestamp) * 1000 : C.parseDateValue(updatedStr);
    const createdTs = raw.created_ts ? Number(raw.created_ts) * 1000 : updatedTs;
    const daysAgo = updatedTs > 0 ? (state.referenceNow - updatedTs) / 86400000 : 9999;

    const isWeekNew = updatedTs > 0 ? (daysAgo <= 7 && (Number(raw.week_posts_count || 0) > 0 || Boolean(raw.week_range))) : false;

    const refD = new Date(state.referenceNow);
    const crD = new Date(createdTs);
    const sameCalendarMonth = createdTs > 0 && refD.getFullYear() === crD.getFullYear() && refD.getMonth() === crD.getMonth();
    const sameCalendarYear = createdTs > 0 && refD.getFullYear() === crD.getFullYear();
    const startsFromOne = Boolean(raw.is_1_to_n) || posts.some((p) => Number(p.start_ch) === 1 || /^1\s*[-–]/.test(String(p.range || "")));
    const isMonthNew = sameCalendarMonth && startsFromOne && totalCh > 0;
    const isYearNew = sameCalendarYear && startsFromOne && totalCh > 0;

    const fallbackUrl = raw.link || raw.url || C.BLOG_URL;
    const safeImg = (raw.image && !String(raw.image).includes("via.placeholder.com")) ? raw.image : C.PLACEHOLDER_SVG;
    const remoteImg = (raw.remote_image && !String(raw.remote_image).includes("via.placeholder.com")) ? raw.remote_image : "";

    const metricTag = C.translitSlug(raw.metric_tag || raw.utm_campaign || title);
    const normalizedPosts = posts.map((p) => {
      const directPostUrl = p.link || p.url || (p.post_id ? `${C.BLOG_URL}/posts/${p.post_id}` : fallbackUrl);
      const safePostTitle = resolveOriginalTitle(p.title || title);
      const pTs = p.ts ? Number(p.ts) * 1000 : C.parseDateValue(p.date || "");
      return {
        title: safePostTitle,
        range: p.range || "",
        start_ch: Number(p.start_ch || 0),
        end_ch: Number(p.end_ch || 0),
        url: directPostUrl,
        date: p.date || updatedStr,
        ts: pTs,
        is_free: Boolean(p.is_free),
        is_recent: (() => {
          if (!pTs) return false;
          const diff = state.referenceNow - pTs;
          return diff >= -86400000 && diff <= 7 * 86400000;
        })(),
        tier: C.parseTierSafe({ tier_level: p.tier_level || p.tier || tier })
      };
    });

    // Строго 1 уровень на тайтл без дублей: побеждает уровень с наибольшим числом платных постов,
    // при равенстве — ориентация на самые последние платные посты.
    const paidPosts = normalizedPosts.filter((p) => !p.is_free && p.tier >= 1 && p.tier <= 3);
    const paidTiersSet = new Set();
    const tierCounts = { 1: 0, 2: 0, 3: 0 };
    const tierLatestTs = { 1: 0, 2: 0, 3: 0 };
    const tierLatestCh = { 1: 0, 2: 0, 3: 0 };

    paidPosts.forEach((p) => {
      paidTiersSet.add(p.tier);
      tierCounts[p.tier] = (tierCounts[p.tier] || 0) + 1;
      if ((p.ts || 0) > tierLatestTs[p.tier]) tierLatestTs[p.tier] = p.ts || 0;
      if ((p.end_ch || 0) > tierLatestCh[p.tier]) tierLatestCh[p.tier] = p.end_ch || 0;
    });

    let primaryTier = 0;
    if (paidPosts.length > 0) {
      const candidates = [1, 2, 3].filter((lvl) => tierCounts[lvl] > 0);
      candidates.sort((a, b) => {
        if (tierCounts[b] !== tierCounts[a]) return tierCounts[b] - tierCounts[a];
        if (tierLatestTs[b] !== tierLatestTs[a]) return tierLatestTs[b] - tierLatestTs[a];
        if (tierLatestCh[b] !== tierLatestCh[a]) return tierLatestCh[b] - tierLatestCh[a];
        return b - a;
      });
      primaryTier = candidates[0];
    } else if (paidCh > 0) {
      primaryTier = tier;
      paidTiersSet.add(tier);
    }

    const paidTiers = Array.from(paidTiersSet).sort((a, b) => a - b);
    const activeTierCfg = primaryTier > 0
      ? (state.tiers.find((t) => t.tier === primaryTier) || tierCfg)
      : tierCfg;
    const effPrice = activeTierCfg ? activeTierCfg.price : price;
    const effOldPrice = activeTierCfg ? (activeTierCfg.old_price || 0) : oldPrice;
    const effDiscount = activeTierCfg ? (activeTierCfg.discount || "") : discount;
    const effHasDiscount = Boolean(activeTierCfg && activeTierCfg.has_discount);

    const minPaidTier = paidTiers.length > 0 ? paidTiers[0] : (primaryTier || tier);
    const maxPaidTier = paidTiers.length > 0 ? paidTiers[paidTiers.length - 1] : (primaryTier || tier);
    const minTierCfg = state.tiers.find((t) => t.tier === minPaidTier) || activeTierCfg;
    const maxTierCfg = state.tiers.find((t) => t.tier === maxPaidTier) || activeTierCfg;
    const minPaidPrice = minTierCfg ? minTierCfg.price : effPrice;
    const maxPaidPrice = maxTierCfg ? maxTierCfg.price : effPrice;
    const hasTier4 = Boolean(raw.is_patron || raw.is_sss || Number(raw.tier_level) === 4);
    const hasTier3 = !hasTier4 && primaryTier === 3;

    return {
      id: raw.id || idx,
      metric_tag: metricTag,
      title,
      alt_titles: altTitles,
      type: typeKey,
      typeLabel: C.TYPE_LABELS[typeKey] || "Манхва",
      tags: Array.isArray(raw.genres) ? raw.genres : (Array.isArray(raw.tags) ? raw.tags : []),
      hidden_tags: hiddenTags,
      image: safeImg,
      remote_image: remoteImg,
      url: fallbackUrl,
      tier: primaryTier,
      paid_tiers: paidTiers,
      min_paid_price: minPaidPrice,
      max_paid_price: maxPaidPrice,
      price: effPrice,
      old_price: effOldPrice,
      discount: effDiscount,
      has_discount: effHasDiscount,
      total_chapters: totalCh,
      free_chapters: freeCh,
      paid_chapters: paidCh,
      free_text: raw.free_text || (freeCh > 0 ? `1-${freeCh} гл. бесплатно` : ""),
      updated: updatedStr,
      updatedTs,
      createdTs,
      is_license: !hasTier4 && primaryTier === 2,
      has_tier3: hasTier3,
      has_tier4: hasTier4,
      is_frozen: isFrozen,
      is_romance: isRomance,
      is_completed: isCompleted,
      is_week_new: isWeekNew,
      is_month_new: isMonthNew,
      is_year_new: isYearNew,
      week_range: raw.week_range || raw.latest_range || "",
      week_post_image: (raw.week_post_image && !String(raw.week_post_image).includes("via.placeholder.com")) ? raw.week_post_image : safeImg,
      week_post_link: raw.week_post_link || raw.latest_post_link || fallbackUrl,
      week_chapters_count: C.extractChapterSpan(raw.week_range || raw.latest_range),
      month_range: totalCh > 0 ? `1-${totalCh} гл.` : (raw.latest_range || "1 гл."),
      donation_goal: raw.donation_goal || null,
      all_posts: normalizedPosts
    };
  }

  async function loadCatalog() {
    const summary = document.getElementById("resultsSummary");
    if (window.location.protocol === "file:") {
      if (summary) summary.textContent = "Локальный режим (file://): откройте сайт через GitHub Pages или локальный сервер.";
      setupAvatar();
      return;
    }

    const [dataRaw, statsRaw, typeOv, specOv, altOv] = await Promise.all([
      fetchJsonOptional("data.json"),
      fetchJsonOptional("stats.json"),
      fetchJsonOptional("type_overrides.json"),
      fetchJsonOptional("special_titles.json"),
      fetchJsonOptional("alt_titles.json")
    ]);

    const data = dataRaw || (await fetchJsonOptional("catalog.json"));
    if (!data) {
      if (summary) summary.textContent = "Ошибка загрузки каталога (data.json не найден).";
      setupAvatar();
      return;
    }

    registerAltTitles(altOv);

    if (typeOv) {
      Object.entries(typeOv).forEach(([k, v]) => {
        if (!k.startsWith("_") && v) {
          const origKey = resolveOriginalTitle(k);
          state.typeOverrides[C.strictNormalize(origKey)] = C.normalizeTypeKey(v);
        }
      });
    }

    if (specOv) {
      state.specialTitles.frozen_titles = (specOv.frozen_titles || []).map((t) => C.strictNormalize(resolveOriginalTitle(t)));
      state.specialTitles.romance_sakura = (specOv.romance_sakura || []).map((t) => C.strictNormalize(resolveOriginalTitle(t)));
      state.specialTitles.completed_titles = (specOv.completed_titles || []).map((t) => C.strictNormalize(resolveOriginalTitle(t)));
      if (specOv.hidden_tags_overrides) {
        Object.entries(specOv.hidden_tags_overrides).forEach(([k, v]) => {
          const origKey = resolveOriginalTitle(k);
          state.specialTitles.hidden_tags_overrides[C.strictNormalize(origKey)] = Array.isArray(v) ? v : [String(v)];
        });
      }
    }

    state.stats = statsRaw || (!Array.isArray(data) ? (data.meta || data) : {});
    if (state.stats.ambient_state?.updated_at) {
      const ts = C.parseDateValue(state.stats.ambient_state.updated_at);
      if (ts > 0) state.referenceNow = ts;
    }

    // Сначала синхронизируем тарифы и скидки, чтобы карточки каталога получили актуальные цены
    syncTiersFromStats();

    const items = Array.isArray(data) ? data : (data.items || data.catalog || []);
    state.catalog = items.map((item, idx) => normalizeItem(item, idx));
    syncDonationGoalsFromStats();

    state.ytVideos = (state.stats.yt_videos || []).slice(0, 4);
    state.tgNews = filterRecentTgNews(state.stats.tg_news || []);

    if (state.ytVideos.length === 0) {
      loadYoutubeFallback().then((vids) => {
        if (vids.length > 0) {
          state.ytVideos = vids.slice(0, 4);
          C.setText("ytCountBadge", state.ytVideos.length);
        }
      });
    }

    setupAvatar(state.stats.avatar);
    renderTiers();
    renderRecentSection();
    populateHeaderAndStats();
    populateGenreCheckboxes();
    syncControlsFromState();
    renderShelf();
    setupInfiniteScroll();
    renderCatalog();
    warmMediaCacheInBackground();
    initPromoConversion();
  }

  /* -------------------- TIERS & STATS -------------------- */
  function syncTiersFromStats() {
    const rawTiers = state.stats.tiers;
    if (!Array.isArray(rawTiers) || rawTiers.length === 0) return;

    state.tiers = C.DEFAULT_TIERS.map((def) => {
      const found = rawTiers.find((t) => Number(t.tier) === def.tier);
      if (!found) {
        return { ...def, discount_percent: 0, has_discount: false };
      }

      const apiPrice = Number(found.price) || 0;
      let oldPrice = Number(found.old_price || 0);
      let discountPct = Number(found.discount_percent || 0);

      const hasExplicitDiscount = Boolean(found.has_discount) || (oldPrice > apiPrice && apiPrice > 0) || (discountPct > 0 && discountPct < 100);
      const price = apiPrice >= (hasExplicitDiscount ? 1 : 50) ? apiPrice : def.price;

      if (oldPrice <= price && discountPct > 0 && discountPct < 100) {
        oldPrice = Math.round(price / (1 - discountPct / 100));
      }
      if (oldPrice > price && discountPct <= 0) {
        discountPct = Math.round((1 - price / oldPrice) * 100);
      }

      const hasDiscount = oldPrice > price && discountPct > 0;
      const discount = hasDiscount ? (String(found.discount_label || "").trim() || `-${discountPct}%`) : "";
      const rawName = String(found.name || "").trim();
      const isLegacyName = /базовый уровень|основной уровень|доп\.?\s*поддержка/i.test(rawName);
      const safeTitle = (!rawName || isLegacyName || (def.tier === 3 && rawName.includes("2 ур")))
        ? def.title
        : rawName;
      const apiDesc = C.cleanBoostyDesc(found.description || found.desc || "");
      const safeDesc = apiDesc || def.desc;
      const safeFullDesc = apiDesc || def.fullDesc || def.desc;

      return {
        ...def,
        title: safeTitle,
        shortTitle: safeTitle,
        desc: safeDesc,
        fullDesc: safeFullDesc,
        price,
        old_price: hasDiscount ? oldPrice : 0,
        discount_percent: hasDiscount ? discountPct : 0,
        has_discount: hasDiscount,
        discount,
        discount_end_ts: hasDiscount ? Number(found.discount_end_ts || 0) : 0,
        url: found.url || def.url
      };
    });
  }

  function updateAccessTabTierPrices() {
    const t1 = state.tiers.find((t) => t.tier === 1);
    const t2 = state.tiers.find((t) => t.tier === 2);
    const t3 = state.tiers.find((t) => t.tier === 3);

    const updateTab = (accessKey, tierObj, fallbackLabel, badgeId) => {
      const btn = document.querySelector(`#accessTabs .access-tab[data-access="${accessKey}"]`);
      if (!btn || !tierObj) return;
      const cntText = document.getElementById(badgeId)?.textContent || "0";
      const label = tierObj.shortTitle || tierObj.title || fallbackLabel;
      const discHtml = tierObj.has_discount
        ? `<span class="tab-discount-badge">${C.escapeHtml(tierObj.discount)}</span>`
        : "";
      btn.innerHTML = `${C.escapeHtml(label)} • ${C.formatRub(tierObj.price)} ₽ ${discHtml}<span class="tab-badge" id="${badgeId}">${C.escapeHtml(cntText)}</span>`;
    };

    updateTab("tier1", t1, "Библиотека", "cntTier1");
    updateTab("tier2", t2, "Клуб ТАКА", "cntTier2");
    updateTab("tier3", t3, "Студия ТАКА", "cntTier3");
  }

  function renderTiers() {
    const grid = document.getElementById("tiersGrid");
    if (!grid) return;

    const mainTiers = state.tiers.filter((t) => !t.isPatron && Number(t.tier) <= 3);
    const patronTiers = state.tiers.filter((t) => t.isPatron || Number(t.tier) >= 4);

    grid.innerHTML = mainTiers.map((t) => {
      const daysLeft = C.formatDiscountDaysLeft(t.discount_end_ts);
      const disc = t.has_discount
        ? `<span class="tariff-discount">Скидка ${C.escapeHtml(t.discount)}${daysLeft ? ` • ${daysLeft}` : ""}</span>`
        : "";
      const priceRowHtml = t.has_discount
        ? `<div class="tariff-price-row">
             <span class="tariff-old-price">${C.formatRub(t.old_price)} ₽</span>
             <span class="tariff-new-price">${C.formatRub(t.price)} ₽/мес</span>
           </div>`
        : "";
      let btnLabel = `Открыть • ${C.formatRub(t.price)} ₽/мес`;
      if (t.tier === 2) btnLabel = `Выбрать «Клуб» • ${C.formatRub(t.price)} ₽/мес`;
      else if (t.tier === 3) btnLabel = `Открыть «Студию» • ${C.formatRub(t.price)} ₽/мес`;

      const tierBuyUrl = C.buildUtmUrl(t.url, t.utmTag || `tier_${t.tier}_buy`);
      const cardClasses = [
        "tariff-card",
        t.featured ? "is-featured" : "",
        t.tier === 3 ? "is-studio" : "",
        t.has_discount ? "has-discount" : ""
      ].filter(Boolean).join(" ");

      return `
        <div class="${cardClasses}" data-tier-card="${t.tier}">
          <div class="tariff-head">
            <div>
              <span class="tariff-kicker">${C.escapeHtml(t.kicker)}</span>
              <h3>${C.escapeHtml(t.title)}</h3>
            </div>
            <div class="tariff-head-actions">
              ${disc}
              <button type="button" class="tariff-help-btn" data-tier-help="${t.tier}" aria-label="Подробнее">?</button>
            </div>
          </div>
          <p class="tariff-desc">${C.escapeHtml(t.desc)}</p>
          ${priceRowHtml}
          <a href="${C.escapeHtml(tierBuyUrl)}" target="_blank" rel="noopener noreferrer" class="btn tariff-cta" data-ym-event="${t.ymEvent}">
            ${C.escapeHtml(btnLabel)}
          </a>
        </div>
      `;
    }).join("");

    let patronWrap = document.getElementById("tiersPatronWrap");
    if (!patronWrap && grid.parentElement) {
      patronWrap = document.createElement("div");
      patronWrap.id = "tiersPatronWrap";
      patronWrap.className = "tiers-patron-wrap";
      grid.parentElement.appendChild(patronWrap);
    }

    if (patronWrap) {
      if (patronTiers.length === 0) {
        patronWrap.innerHTML = "";
        patronWrap.style.display = "none";
      } else {
        patronWrap.style.display = "";
        patronWrap.innerHTML = patronTiers.map((t) => {
          const tierBuyUrl = C.buildUtmUrl(t.url, t.utmTag || `tier_${t.tier}_buy`);
          return `
            <div class="tariff-patron-card" data-tier-card="${t.tier}">
              <div class="tariff-patron-info">
                <div class="tariff-patron-head">
                  <span class="tariff-patron-badge">SSS</span>
                  <h3>${C.escapeHtml(t.title)}</h3>
                  <span class="tariff-patron-kicker">${C.escapeHtml(t.kicker.replace(/^SSS\s*•\s*/i, ""))}</span>
                </div>
                <p class="tariff-patron-desc">${C.escapeHtml(t.desc)}</p>
              </div>
              <div class="tariff-patron-actions">
                <button type="button" class="tariff-help-btn" data-tier-help="${t.tier}" aria-label="Подробнее">?</button>
                <a href="${C.escapeHtml(tierBuyUrl)}" target="_blank" rel="noopener noreferrer" class="btn tariff-patron-cta" data-ym-event="${t.ymEvent}">
                  Поддержать • ${C.formatRub(t.price)} ₽/мес ↗
                </a>
              </div>
            </div>
          `;
        }).join("");
      }
    }

    updateAccessTabTierPrices();
    renderPcQrWidget();
  }

  function populateHeaderAndStats() {
    const total = state.catalog.length;
    C.setText("ytCountBadge", state.ytVideos.length);
    C.setText("tgCountBadge", state.tgNews.length);

    // Берём строго активные невыполненные цели по платным подписчикам (игнорируем денежные донаты type === "money")
    const allGoals = Array.isArray(state.stats.goals) ? state.stats.goals : [];
    const activeSubGoals = allGoals
      .filter((g) => {
        if (String(g.type || "").toLowerCase() !== "subscribers") return false;
        if (g.finished) return false;
        const cur = Number(g.current || 0);
        const target = Number(g.target || 0);
        return target > 0 && cur < target;
      })
      .sort((a, b) => Number(a.target || 0) - Number(b.target || 0));

    const goal = activeSubGoals[0] || null;
    const goalSection = document.getElementById("goalSection");

    if (goal) {
      const paidSubs = Math.max(0, Number(goal.current || 0));
      const goalTarget = Math.max(1, Number(goal.target || 1));
      const pct = Math.min(100, Math.round((paidSubs / goalTarget) * 100));
      C.setText("goalTitleLeft", goal.description ? `Цель канала: ${goal.description}` : "Цель канала по подписчикам");
      C.setText("goalNumbersRight", `${paidSubs} из ${goalTarget} (${pct}%)`);
      const bar = document.getElementById("goalBar");
      if (bar) bar.style.width = pct + "%";
      goalSection?.classList.add("has-active-goal");
    } else {
      goalSection?.classList.remove("has-active-goal");
    }

    const freeSum = Number(state.stats.total_free_chapters) || state.catalog.reduce((acc, it) => acc + it.free_chapters, 0);
    const paidSum = Number(state.stats.total_paid_chapters) || state.catalog.reduce((acc, it) => acc + it.paid_chapters, 0);
    const totalSum = Number(state.stats.total_voiced_chapters) || state.catalog.reduce((acc, it) => acc + it.total_chapters, 0);

    C.setText("statSubs", (state.stats.subscribers || 1437).toLocaleString("ru-RU"));
    C.setText("statFreeCh", freeSum.toLocaleString("ru-RU") + " гл.");
    C.setText("statPaidCh", paidSum.toLocaleString("ru-RU") + " гл.");
    C.setText("statTotalCh", totalSum.toLocaleString("ru-RU") + " гл.");

    C.setText("cntAll", total);
    C.setText("cntFree", state.catalog.filter((i) => i.free_chapters > 0).length);
    C.setText("cntTier1", state.catalog.filter((i) => i.tier === 1).length);
    C.setText("cntTier2", state.catalog.filter((i) => i.tier === 2).length);
    C.setText("cntTier3", state.catalog.filter((i) => i.tier === 3).length);

    const refDate = new Date(state.referenceNow);
    const months = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
    C.setText("catalogDateBadge", `${months[refDate.getMonth()]} ${refDate.getFullYear()}`);
    C.setText("lastSyncText", `Обновлено: ${refDate.toLocaleDateString("ru-RU")}`);
  }

  /* -------------------- МУЛЬТИВЫБОР ЖАНРОВ -------------------- */
  function populateGenreCheckboxes() {
    const counts = {};
    state.catalog.forEach((it) => it.tags.forEach((t) => { if (t) counts[t] = (counts[t] || 0) + 1; }));
    const sorted = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
    const listEl = document.getElementById("genreCheckboxesList");
    if (!listEl) return;

    listEl.innerHTML = sorted.map((g) => {
      const checked = state.genres.includes(g) ? "checked" : "";
      return `
        <label class="multi-genre-item">
          <input type="checkbox" value="${C.escapeHtml(g)}" ${checked}>
          <span>${C.escapeHtml(g)}</span>
          <span class="multi-genre-cnt">${counts[g]}</span>
        </label>
      `;
    }).join("");
    updateGenreButtonLabel();
  }

  function updateGenreButtonLabel() {
    const btn = document.getElementById("genreMultiBtn");
    const label = document.getElementById("genreMultiLabel");
    if (!btn || !label) return;
    if (state.genres.length === 0) {
      label.textContent = "Все жанры";
      btn.classList.remove("has-selection");
    } else if (state.genres.length === 1) {
      label.textContent = state.genres[0];
      btn.classList.add("has-selection");
    } else {
      label.textContent = `Жанры (${state.genres.length})`;
      btn.classList.add("has-selection");
    }
  }

  /* -------------------- RELEASES SHELF -------------------- */
  function getShelfItems(mode) {
    if (mode === "week") {
      return state.catalog
        .filter((i) => i.is_week_new)
        .sort((a, b) => b.updatedTs - a.updatedTs)
        .slice(0, 24);
    }
    if (mode === "month") {
      return state.catalog
        .filter((i) => i.is_month_new)
        .sort((a, b) => b.createdTs - a.createdTs)
        .slice(0, 32);
    }
    return state.catalog
      .filter((i) => i.is_year_new)
      .sort((a, b) => b.createdTs - a.createdTs);
  }

  function renderShelf() {
    const weekItems = getShelfItems("week");
    const monthItems = getShelfItems("month");
    const yearItems = getShelfItems("year");
    C.setText("weekCountSpan", weekItems.length);
    C.setText("monthCountSpan", monthItems.length);
    C.setText("yearCountSpan", yearItems.length);

    const items = state.shelfMode === "week"
      ? weekItems
      : (state.shelfMode === "month" ? monthItems : yearItems);
    const track = document.getElementById("releasesTrack");
    if (!track) return;

    if (items.length === 0) {
      track.innerHTML = `<div class="results-summary" style="padding:8px;">Новых тайтлов с 1-й главы за этот период нет.</div>`;
      return;
    }

    track.innerHTML = items.map((item) => {
      const isWeek = state.shelfMode === "week";
      const img = isWeek ? (item.week_post_image || item.image) : item.image;
      const range = isWeek
        ? (item.week_range ? "Новое: " + item.week_range : item.updated)
        : `1-${item.total_chapters} гл.`;

      return `
        <button type="button" class="release-mini-card" data-release-id="${item.id}">
          <img src="${C.escapeHtml(img)}" referrerpolicy="no-referrer" data-fb="${C.escapeHtml(isWeek ? item.image : (item.remote_image || ""))}" alt="${C.escapeHtml(item.title)}" class="release-mini-img" loading="lazy" decoding="async">
          <div class="release-mini-info">
            <div class="release-mini-title">${C.escapeHtml(item.title)}</div>
            <div class="release-mini-range">${C.escapeHtml(range)}</div>
          </div>
        </button>
      `;
    }).join("");

    track.querySelectorAll("img").forEach((img) => {
      img.onerror = () => C.handleImgError(img, img.dataset.fb);
    });
  }

  function handleReleaseClick(itemId, mode) {
    const item = state.catalog.find((i) => String(i.id) === String(itemId));
    if (!item) return;
    if (mode === "month" || mode === "year") {
      M.closeModal("mediaFeedModal");
      M.openChaptersModal(state, item.id, true, false, recordRecentViewed);
      return;
    }
    const span = item.week_chapters_count;
    if (span > 10 || item.all_posts.length > 1 || !item.week_post_link) {
      M.closeModal("mediaFeedModal");
      M.openChaptersModal(state, item.id, true, false, recordRecentViewed);
    } else {
      recordRecentViewed(item.id);
      C.trackEvent("click_boosty_post", { title: item.title });
      window.open(C.buildUtmUrl(item.week_post_link, item.metric_tag || item.title), "_blank", "noopener,noreferrer");
    }
  }

  /* -------------------- MISSING SEARCH TRACKING -------------------- */
  function trackMissingSearchIfEmpty(q, count) {
    clearTimeout(missingPingTimer);
    if (count > 0 || q.length < 3) return;
    const slug = "q_" + C.translitSlug(q);
    if (state.trackedMissingQueries.has(slug)) return;

    missingPingTimer = setTimeout(() => {
      state.trackedMissingQueries.add(slug);
      const ns = `takayt_missing_${C.getMonthYearKey()}`;
      fetch(`https://api.counterapi.dev/v1/${ns}/${encodeURIComponent(slug)}/up`).catch(() => {});
    }, 1200);
  }

  /* -------------------- CATALOG RENDER (CHUNKED) -------------------- */
  function getFilteredCatalog() {
    if (Array.isArray(state.randomIds) && state.randomIds.length > 0) {
      return state.randomIds
        .map((rid) => state.catalog.find((i) => String(i.id) === String(rid)))
        .filter(Boolean);
    }

    const q = state.search.trim().toLowerCase();
    const list = state.catalog.filter((item) => {
      if (state.access === "free" && item.free_chapters <= 0) return false;
      if (state.access === "tier1" && item.tier !== 1) return false;
      if (state.access === "tier2" && item.tier !== 2) return false;
      if (state.access === "tier3" && item.tier !== 3) return false;
      if (state.type !== "all" && item.type !== state.type) return false;

      if (state.genres.length > 0) {
        const hasGenre = state.genres.some((g) => item.tags.includes(g));
        if (!hasGenre) return false;
      }

      if (state.special === "completed" && !item.is_completed) return false;
      if (state.special === "romance" && !item.is_romance) return false;
      if (state.special === "frozen" && !item.is_frozen) return false;
      if (state.special === "license" && !item.is_license) return false;
      if (state.special === "tier3" && !item.has_tier3) return false;

      if (state.tasteTags.length > 0) {
        const itemAllTags = [...item.tags, ...item.hidden_tags].map((x) => String(x).toLowerCase());
        const hasTaste = state.tasteTags.some((t) => itemAllTags.includes(t));
        if (!hasTaste) return false;
      }

      if (q) {
        const hay = [item.title, ...(item.alt_titles || []), item.typeLabel, ...item.tags, ...item.hidden_tags].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (state.sort === "chapters_desc") return b.total_chapters - a.total_chapters;
      if (state.sort === "free_desc") return b.free_chapters - a.free_chapters;
      if (state.sort === "alpha") return a.title.localeCompare(b.title, "ru");
      return b.updatedTs - a.updatedTs;
    });

    return list;
  }

  function buildCardDonateHtml(item) {
    const dg = item.donation_goal;
    if (!dg || !(Number(dg.target) > 0)) return "";

    const cur = Math.max(0, Number(dg.current || 0));
    const target = Math.max(1, Number(dg.target || 1));
    const pct = Math.min(100, Math.round((cur / target) * 100));
    const donateUrl = C.buildUtmUrl(buildGoalDonateUrl(dg), item.metric_tag || item.title);
    const sumText = `${cur.toLocaleString("ru-RU")} / ${target.toLocaleString("ru-RU")} ₽`;

    return `
      <div class="card-donate-box" title="${C.escapeHtml(dg.description || "Сбор на главы")}">
        <div class="card-donate-top">
          <div class="card-donate-meta">
            <span class="card-donate-label">Сбор ${pct}%</span>
            <span class="card-donate-sum">${C.escapeHtml(sumText)}</span>
          </div>
          <a href="${C.escapeHtml(donateUrl)}" target="_blank" rel="noopener noreferrer" class="btn card-donate-btn" data-ym-event="click_title_donate" data-ym-title="${C.escapeHtml(item.title)}">Донат ↗</a>
        </div>
        <div class="card-donate-track">
          <div class="card-donate-fill" style="width: ${pct}%;"></div>
        </div>
      </div>
    `;
  }

  function createCardElement(item, idx) {
    const card = document.createElement("article");
    const cls = ["title-card"];
    if (item.is_frozen) cls.push("card-frozen");
    else if (item.is_completed) cls.push("card-completed");
    else if (item.is_romance) cls.push("card-romance");
    else if (item.has_tier4) cls.push("card-tier4");
    else if (item.has_tier3) cls.push("card-tier3");
    else if (item.is_license) cls.push("card-license");
    else cls.push("card-regular");

    card.className = cls.join(" ");
    card.dataset.id = item.id;
    card.oncontextmenu = () => false;

    const badgesArr = [];
    if (item.is_frozen) badgesArr.push(`<span class="card-badge badge-frozen">❄ Заморожен</span>`);
    if (item.is_completed) badgesArr.push(`<span class="card-badge badge-completed">🔥 Завершён</span>`);
    if (item.is_romance) badgesArr.push(`<span class="card-badge badge-romance">🌸 Романтика</span>`);
    if (item.has_tier4) badgesArr.push(`<span class="card-badge badge-tier4">Покровитель SSS</span>`);
    else if (item.has_tier3) badgesArr.push(`<span class="card-badge badge-tier3">Студия ТАКА</span>`);
    else if (item.is_license) badgesArr.push(`<span class="card-badge badge-license">Клуб ТАКА</span>`);
    const badgesHtml = badgesArr.join("");

    const tier3LightningHtml = cls.includes("card-tier3")
      ? `<svg class="tier3-lightning-svg" viewBox="0 0 260 400" preserveAspectRatio="none" aria-hidden="true">
           <path class="t3-arc t3-arc-a" d="M18 1 L62 1 L76 -3 L88 4 L126 1 L176 1 L188 4 L202 -2 L242 1"/>
           <path class="t3-arc t3-arc-b" d="M259 24 L259 88 L263 102 L256 116 L259 190 L259 266 L263 280 L256 294 L259 376"/>
           <path class="t3-arc t3-arc-a" d="M242 399 L188 399 L174 403 L162 396 L112 399 L72 399 L58 396 L46 402 L18 399"/>
           <path class="t3-arc t3-arc-b" d="M1 376 L1 294 L-3 280 L4 266 L1 196 L1 118 L-3 104 L4 90 L1 24"/>
         </svg>`
      : "";

    const tier4RoyalHtml = cls.includes("card-tier4")
      ? `<svg class="tier4-crown-svg" viewBox="0 0 44 32" fill="none" aria-hidden="true">
           <path d="M5 24 L2 10 L13 17 L22 5 L31 17 L42 10 L39 24 Z" fill="url(#t4CrownGrad)" stroke="#FEF3C7" stroke-width="1.2" stroke-linejoin="round"/>
           <rect x="6" y="24" width="32" height="4.2" rx="1.8" fill="#D97706" stroke="#FEF3C7" stroke-width="0.9"/>
           <circle cx="22" cy="4.2" r="2.2" fill="#FEF9C3"/>
           <circle cx="2.5" cy="9.2" r="1.8" fill="#FDE68A"/>
           <circle cx="41.5" cy="9.2" r="1.8" fill="#FDE68A"/>
           <defs>
             <linearGradient id="t4CrownGrad" x1="4" y1="5" x2="40" y2="26" gradientUnits="userSpaceOnUse">
               <stop offset="0%" stop-color="#FEF08A"/>
               <stop offset="50%" stop-color="#F59E0B"/>
               <stop offset="100%" stop-color="#B45309"/>
             </linearGradient>
           </defs>
         </svg>
         <span class="tier4-ornaments" aria-hidden="true"></span>`
      : "";

    const firstTag = item.tags[0] ? ` • ${C.escapeHtml(item.tags[0])}` : "";
    const hasFree = item.free_chapters > 0;

    const freeInfoHtml = hasFree
      ? `<div class="card-free-line">${item.total_chapters} глав • <strong>${C.escapeHtml(item.free_text)}</strong></div>`
      : `<div class="card-free-line">${item.total_chapters} глав • По подписке</div>`;

    const donateHtml = buildCardDonateHtml(item);

    const isMultiTier = Array.isArray(item.paid_tiers) && item.paid_tiers.length > 1 && item.max_paid_price > item.min_paid_price;
    const priceHtml = isMultiTier
      ? `от ${item.min_paid_price} ₽${item.has_discount ? ` <span class="btn-discount-tag">${C.escapeHtml(item.discount)}</span>` : ""}`
      : (item.has_discount
          ? `<span class="btn-old-price">${item.old_price} ₽</span> ${item.price} ₽ <span class="btn-discount-tag">${C.escapeHtml(item.discount)}</span>`
          : `${item.price} ₽`);

    const freePct = item.total_chapters > 0
      ? Math.min(100, Math.max(0, Math.round((item.free_chapters / item.total_chapters) * 100)))
      : 0;
    const paidPct = item.total_chapters > 0 ? Math.max(0, 100 - freePct) : 0;
    const chProgressHtml = item.total_chapters > 0
      ? `<div class="card-ch-bar" aria-hidden="true">${freePct > 0 ? `<span class="card-ch-bar-free" style="width:${freePct}%"></span>` : ""}${paidPct > 0 ? `<span class="card-ch-bar-paid" style="width:${paidPct}%"></span>` : ""}</div>`
      : "";

    const btnsHtml = hasFree
      ? `<button type="button" class="btn card-btn card-btn-free" data-open-free="${item.id}">Смотреть бесплатно</button>
         <button type="button" class="btn card-btn card-btn-accent" data-open-chapters="${item.id}"><span class="card-btn-label">Все главы</span><span class="card-btn-price">• ${priceHtml}</span></button>`
      : `<button type="button" class="btn card-btn card-btn-accent" data-open-chapters="${item.id}"><span class="card-btn-label">Все главы</span><span class="card-btn-price">• ${priceHtml}</span></button>`;

    const fetchPrio = idx < 6 ? 'fetchpriority="high"' : 'loading="lazy"';

    card.innerHTML = `
      ${tier3LightningHtml}
      ${tier4RoyalHtml}
      <div class="card-cover-wrap" data-open-chapters="${item.id}">
        <div class="cover-skeleton"></div>
        <img src="${C.escapeHtml(item.image)}" referrerpolicy="no-referrer" data-fb="${C.escapeHtml(item.remote_image || "")}" alt="${C.escapeHtml(item.title)}" class="card-cover-img" ${fetchPrio} decoding="async">
        <div class="card-top-badges">
          <div class="card-status-group">${badgesHtml}</div>
          <span class="card-badge">${item.total_chapters} гл.</span>
        </div>
      </div>
      <div class="card-body">
        <div class="card-list-main">
          <h3 class="card-title" data-open-chapters="${item.id}">${C.escapeHtml(item.title)}</h3>
          <div class="card-meta-line">${C.escapeHtml(item.typeLabel)}${firstTag}</div>
          ${freeInfoHtml}
          ${chProgressHtml}
          ${badgesHtml ? `<div class="card-list-badges">${badgesHtml}</div>` : ""}
          ${donateHtml}
        </div>
        <div class="card-actions">
          ${btnsHtml}
          <div class="card-footer-row">
            <span>Обновлено: ${C.escapeHtml(item.updated || "—")}</span>
            <button type="button" class="card-share-btn" data-share-id="${item.id}">Поделиться</button>
          </div>
        </div>
      </div>
    `;

    const coverImg = card.querySelector(".card-cover-img");
    if (coverImg) {
      coverImg.onerror = () => C.handleImgError(coverImg, coverImg.dataset.fb);
    }
    return card;
  }

  function appendNextChunk() {
    const grid = document.getElementById("catalogGrid");
    const sentinel = document.getElementById("catalogSentinel");
    if (!grid) return;

    const total = state.filteredCache.length;
    if (state.renderedCount >= total) {
      if (sentinel) sentinel.style.display = "none";
      return;
    }

    const nextEnd = Math.min(total, state.renderedCount + CHUNK_SIZE);
    const frag = document.createDocumentFragment();
    for (let i = state.renderedCount; i < nextEnd; i++) {
      frag.appendChild(createCardElement(state.filteredCache[i], i));
    }
    grid.appendChild(frag);
    state.renderedCount = nextEnd;

    if (sentinel) {
      sentinel.style.display = state.renderedCount < total ? "flex" : "none";
    }
  }

  function setupInfiniteScroll() {
    const sentinel = document.getElementById("catalogSentinel");
    if (!sentinel || !("IntersectionObserver" in window)) return;
    sentinelObserver = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        appendNextChunk();
      }
    }, { rootMargin: "420px 0px" });
    sentinelObserver.observe(sentinel);
  }

  function renderCatalog() {
    const grid = document.getElementById("catalogGrid");
    const empty = document.getElementById("emptyState");
    const sentinel = document.getElementById("catalogSentinel");
    const summary = document.getElementById("resultsSummary");
    if (!grid) return;

    const list = getFilteredCatalog();
    state.filteredCache = list;
    state.renderedCount = 0;

    grid.classList.toggle("is-list", state.viewMode === "list");

    const counts = { manhwa: 0, manhua: 0, manga: 0 };
    list.forEach((i) => { counts[i.type] = (counts[i.type] || 0) + 1; });
    if (summary) {
      summary.textContent = state.randomIds
        ? `Случайная подборка: ${list.length} тайтла из ${state.catalog.length}`
        : `Найдено: ${list.length} из ${state.catalog.length} (манхва: ${counts.manhwa}, маньхуа: ${counts.manhua}, манга: ${counts.manga})`;
    }

    updateResetVisibility();
    trackMissingSearchIfEmpty(state.search.trim().toLowerCase(), list.length);

    grid.innerHTML = "";
    if (list.length === 0) {
      if (empty) empty.style.display = "block";
      if (sentinel) sentinel.style.display = "none";
      return;
    }
    if (empty) empty.style.display = "none";

    appendNextChunk();
  }

  function updateResetVisibility() {
    const has = state.access !== "all" || state.type !== "all" || state.genres.length > 0 ||
      state.special !== "all" || state.search.trim() !== "" || state.tasteTags.length > 0 || Boolean(state.randomIds);
    const resetBtn = document.getElementById("resetFiltersBtn");
    if (resetBtn) resetBtn.style.display = has ? "inline-flex" : "none";

    const cnt = (state.access !== "all" ? 1 : 0) + (state.type !== "all" ? 1 : 0) +
      (state.genres.length > 0 ? 1 : 0) + (state.special !== "all" ? 1 : 0) + (state.tasteTags.length > 0 ? 1 : 0);
    const badge = document.getElementById("mobileFilterCountBadge");
    if (badge) {
      badge.textContent = cnt;
      badge.style.display = cnt > 0 ? "inline-block" : "none";
    }

    const tasteBtn = document.getElementById("tastePickerBtn");
    if (tasteBtn) {
      tasteBtn.classList.toggle("is-active", state.tasteTags.length > 0);
      tasteBtn.textContent = state.tasteTags.length > 0 ? `Теги (${state.tasteTags.length})` : "Теги";
    }
    const mobileTasteBtn = document.getElementById("mobileTasteBtn");
    if (mobileTasteBtn) {
      mobileTasteBtn.textContent = state.tasteTags.length > 0 ? `Теги (${state.tasteTags.length})` : "Теги";
    }
    document.getElementById("randomPickBtn")?.classList.toggle("is-active", Boolean(state.randomIds));
  }

  function syncControlsFromState() {
    ["searchInput", "mobileSearchInput"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = state.search;
    });
    const tf = document.getElementById("typeFilter"); if (tf) tf.value = state.type;
    const sf = document.getElementById("specialFilter"); if (sf) sf.value = state.special;
    const sortF = document.getElementById("sortFilter"); if (sortF) sortF.value = state.sort;

    document.querySelectorAll("#genreCheckboxesList input[type='checkbox']").forEach((cb) => {
      cb.checked = state.genres.includes(cb.value);
    });
    updateGenreButtonLabel();

    document.querySelectorAll("#accessTabs .access-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.access === state.access);
    });
    document.getElementById("viewGridBtn")?.classList.toggle("active", state.viewMode === "grid");
    document.getElementById("viewListBtn")?.classList.toggle("active", state.viewMode === "list");
  }

  function closeMobileFilterSheet() {
    document.getElementById("filtersPanel")?.classList.remove("mobile-open");
    const bd = document.getElementById("mobileSheetBackdrop");
    if (bd) bd.style.display = "none";
  }

  function pickRandomFour() {
    if (state.catalog.length === 0) return;
    const pool = [...state.catalog];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.randomIds = pool.slice(0, 4).map((x) => x.id);
    renderCatalog();
    document.getElementById("catalogSection")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* -------------------- ЗАЩИТА ОТ СЛУЧАЙНОГО ВЫХОДА (КНОПКА «НАЗАД») -------------------- */
  function armExitGuard() {
    if (exitGuardAllowed) return;
    try {
      if (!window.history.state || window.history.state.takaGuard !== "active") {
        window.history.pushState({ takaGuard: "active" }, "", window.location.href);
      }
    } catch (_) {}
  }

  function closeTopmostOverlayIfAny() {
    const tour = document.getElementById("tourOverlay");
    if (tour && tour.style.display === "block") {
      T.endTour();
      return true;
    }

    const tasteDrawer = document.getElementById("tasteDrawer");
    if (tasteDrawer && tasteDrawer.classList.contains("is-open")) {
      M.closeTasteDrawer();
      return true;
    }

    const filterPanel = document.getElementById("filtersPanel");
    if (filterPanel && filterPanel.classList.contains("mobile-open")) {
      closeMobileFilterSheet();
      return true;
    }

    const openModals = Array.from(document.querySelectorAll(".modal-backdrop"))
      .filter((m) => m.style.display === "flex" && m.id !== "exitConfirmModal");
    if (openModals.length > 0) {
      M.closeModal(openModals[openModals.length - 1].id);
      return true;
    }

    return false;
  }

  function initExitGuard() {
    try {
      if (!window.history.state || !window.history.state.takaGuard) {
        window.history.replaceState({ takaGuard: "base" }, "", window.location.href);
      }
      armExitGuard();
    } catch (_) {}

    // Для мобильных браузеров (Chrome/Safari): перевзводим страж после первого касания/клика
    const ensureArmedOnInteract = () => {
      const exitModal = document.getElementById("exitConfirmModal");
      if (exitModal && exitModal.style.display === "flex") return;
      armExitGuard();
    };
    window.addEventListener("pointerdown", ensureArmedOnInteract, { passive: true });
    window.addEventListener("keydown", ensureArmedOnInteract, { passive: true });

    window.TakaOnExitModalClosed = () => {
      if (!exitGuardAllowed) {
        armExitGuard();
      }
    };

    window.addEventListener("popstate", () => {
      if (exitGuardAllowed) return;

      // 1. Если открыто окно глав, другое модальное окно, теги, фильтры или обучение — сначала закрываем его
      if (closeTopmostOverlayIfAny()) {
        armExitGuard();
        return;
      }

      // 2. Если мы уже на главном экране и пользователь нажал «Назад» — спрашиваем подтверждение выхода
      const exitModal = document.getElementById("exitConfirmModal");
      if (exitModal && exitModal.style.display !== "flex") {
        M.openModal("exitConfirmModal");
      }
    });

    document.getElementById("exitStayBtn")?.addEventListener("click", () => {
      M.closeModal("exitConfirmModal");
    });

    document.getElementById("exitLeaveBtn")?.addEventListener("click", () => {
      exitGuardAllowed = true;
      M.closeModal("exitConfirmModal");
      window.history.back();
    });
  }

  /* -------------------- PC CORNER DYNAMIC QR WIDGET -------------------- */
  function renderPcQrWidget() {
    const widget = document.getElementById("pcQrWidget");
    const box = document.getElementById("pcQrCodeBox");
    if (!widget || !box) return;

    const tierObj = state.tiers.find((t) => Number(t.tier) === Number(state.qrTier)) || state.tiers[1] || state.tiers[0];
    if (!tierObj) return;

    const qrUrl = C.buildUtmUrl(tierObj.url, `qr_tier_${tierObj.tier}`);

    // Обновляем активную вкладку уровня в виджете
    document.querySelectorAll("#pcQrTabs .pc-qr-tab").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.qrTier) === Number(tierObj.tier));
    });

    C.setText("pcQrTierTitle", tierObj.title);

    const priceEl = document.getElementById("pcQrPriceLine");
    if (priceEl) {
      if (tierObj.has_discount && tierObj.old_price > tierObj.price) {
        priceEl.innerHTML = `<span class="tariff-old-price">${C.formatRub(tierObj.old_price)} ₽</span> <strong>${C.formatRub(tierObj.price)} ₽/мес</strong> <span class="tariff-discount">${C.escapeHtml(tierObj.discount)}</span>`;
      } else {
        priceEl.innerHTML = `<strong>${C.formatRub(tierObj.price)} ₽/мес</strong>`;
      }
    }

    const linkEl = document.getElementById("pcQrOpenLink");
    if (linkEl) {
      linkEl.href = qrUrl;
      linkEl.textContent = `Оформить • ${C.formatRub(tierObj.price)} ₽ ↗`;
    }

    if (window.TakaQR && typeof window.TakaQR.renderSvg === "function") {
      const computedAccent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7C3AED";
      box.innerHTML = window.TakaQR.renderSvg(qrUrl, {
        fg: "#1D162E",
        bg: "#FFFFFF",
        accent: computedAccent
      });
    }
  }

  function setPcQrOpen(open) {
    if (window.innerWidth <= 768) open = false;
    state.qrOpen = Boolean(open);
    const widget = document.getElementById("pcQrWidget");
    const toggleBtn = document.getElementById("pcQrToggleBtn");
    if (widget) {
      widget.classList.toggle("is-open", state.qrOpen);
      widget.setAttribute("aria-hidden", String(!state.qrOpen));
    }
    if (toggleBtn) {
      toggleBtn.classList.toggle("is-active", state.qrOpen);
      toggleBtn.setAttribute("aria-expanded", String(state.qrOpen));
    }
    if (state.qrOpen) renderPcQrWidget();
  }

  /* -------------------- EVENTS -------------------- */
  function bindEvents() {
    document.getElementById("pcQrToggleBtn")?.addEventListener("click", () => setPcQrOpen(!state.qrOpen));
    document.getElementById("pcQrCloseBtn")?.addEventListener("click", () => setPcQrOpen(false));
    document.getElementById("pcQrTabs")?.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-qr-tier]");
      if (!tab) return;
      state.qrTier = Number(tab.dataset.qrTier) || 2;
      renderPcQrWidget();
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth <= 768 && state.qrOpen) setPcQrOpen(false);
    });

    document.getElementById("openYtModalBtn")?.addEventListener("click", () => M.openYtModal(state));
    document.getElementById("openTgModalBtn")?.addEventListener("click", () => M.openTgModal(state));
    document.getElementById("orderVoiceBtn")?.addEventListener("click", () => M.openModal("orderModal"));
    document.getElementById("openDmcaBtn")?.addEventListener("click", () => M.openModal("dmcaModal"));
    document.getElementById("openMediaFeedBtn")?.addEventListener("click", () => M.openMediaFeedModal(state, getShelfItems));
    document.getElementById("loadMoreBtn")?.addEventListener("click", appendNextChunk);

    document.getElementById("clearRecentBtn")?.addEventListener("click", () => {
      state.recentIds = [];
      try { localStorage.removeItem(C.RECENT_KEY); } catch (_) {}
      renderRecentSection();
    });

    const launchTour = () => T.startTour(closeMobileFilterSheet);
    document.getElementById("startTourBtn")?.addEventListener("click", launchTour);
    document.getElementById("footerTourBtn")?.addEventListener("click", launchTour);

    document.getElementById("tastePickerBtn")?.addEventListener("click", () => M.openTasteDrawer(state));
    document.getElementById("mobileTasteBtn")?.addEventListener("click", () => M.openTasteDrawer(state));
    document.getElementById("tasteDrawerClose")?.addEventListener("click", M.closeTasteDrawer);
    document.getElementById("tasteDrawerBackdrop")?.addEventListener("click", M.closeTasteDrawer);
    document.getElementById("tasteTagSearch")?.addEventListener("input", (e) => M.renderTasteTags(state, e.target.value));

    document.getElementById("randomPickBtn")?.addEventListener("click", pickRandomFour);
    document.getElementById("mobileRandomBtn")?.addEventListener("click", pickRandomFour);

    document.getElementById("tasteClearBtn")?.addEventListener("click", () => {
      state.tasteTags = [];
      state.randomIds = null;
      saveFilters();
      M.renderTasteTags(state, document.getElementById("tasteTagSearch")?.value || "");
      renderCatalog();
    });

    document.getElementById("tasteApplyBtn")?.addEventListener("click", () => {
      state.randomIds = null;
      saveFilters();
      M.closeTasteDrawer();
      renderCatalog();
    });

    const genreBtn = document.getElementById("genreMultiBtn");
    const genreDd = document.getElementById("genreDropdown");
    genreBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = genreDd?.style.display === "none";
      if (genreDd) genreDd.style.display = open ? "flex" : "none";
      genreBtn.setAttribute("aria-expanded", String(open));
    });

    document.getElementById("genreCheckboxesList")?.addEventListener("change", (e) => {
      if (e.target.type !== "checkbox") return;
      state.randomIds = null;
      const val = e.target.value;
      if (e.target.checked) {
        if (!state.genres.includes(val)) state.genres.push(val);
      } else {
        state.genres = state.genres.filter((g) => g !== val);
      }
      updateGenreButtonLabel();
      saveFilters();
      renderCatalog();
    });

    document.getElementById("genreClearBtn")?.addEventListener("click", () => {
      state.genres = [];
      state.randomIds = null;
      syncControlsFromState();
      saveFilters();
      renderCatalog();
    });

    const setShelfTab = (mode) => {
      state.shelfMode = mode;
      document.getElementById("tabWeekBtn")?.classList.toggle("active", mode === "week");
      document.getElementById("tabMonthBtn")?.classList.toggle("active", mode === "month");
      document.getElementById("tabYearBtn")?.classList.toggle("active", mode === "year");
      renderShelf();
    };
    document.getElementById("tabWeekBtn")?.addEventListener("click", () => setShelfTab("week"));
    document.getElementById("tabMonthBtn")?.addEventListener("click", () => setShelfTab("month"));
    document.getElementById("tabYearBtn")?.addEventListener("click", () => setShelfTab("year"));

    const track = document.getElementById("releasesTrack");
    document.getElementById("shelfPrevBtn")?.addEventListener("click", () => track?.scrollBy({ left: -520, behavior: "smooth" }));
    document.getElementById("shelfNextBtn")?.addEventListener("click", () => track?.scrollBy({ left: 520, behavior: "smooth" }));

    document.getElementById("modalTabWeekBtn")?.addEventListener("click", () => {
      state.modalShelfMode = "week";
      M.renderMediaFeedGrid(state, getShelfItems);
    });
    document.getElementById("modalTabMonthBtn")?.addEventListener("click", () => {
      state.modalShelfMode = "month";
      M.renderMediaFeedGrid(state, getShelfItems);
    });
    document.getElementById("modalTabYearBtn")?.addEventListener("click", () => {
      state.modalShelfMode = "year";
      M.renderMediaFeedGrid(state, getShelfItems);
    });

    document.getElementById("mobileFiltersToggle")?.addEventListener("click", () => {
      const p = document.getElementById("filtersPanel");
      const bd = document.getElementById("mobileSheetBackdrop");
      const open = !p?.classList.contains("mobile-open");
      p?.classList.toggle("mobile-open", open);
      if (bd) bd.style.display = open ? "block" : "none";
    });
    document.getElementById("mobileSheetClose")?.addEventListener("click", closeMobileFilterSheet);
    document.getElementById("mobileSheetBackdrop")?.addEventListener("click", closeMobileFilterSheet);

    const onSearch = (val) => {
      state.randomIds = null;
      state.search = val;
      ["searchInput", "mobileSearchInput"].forEach((id) => {
        const el = document.getElementById(id);
        if (el && el.value !== val) el.value = val;
      });
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        saveFilters();
        renderCatalog();
      }, 160);
    };
    document.getElementById("searchInput")?.addEventListener("input", (e) => onSearch(e.target.value));
    document.getElementById("mobileSearchInput")?.addEventListener("input", (e) => onSearch(e.target.value));

    document.getElementById("typeFilter")?.addEventListener("change", (e) => { state.randomIds = null; state.type = e.target.value; saveFilters(); renderCatalog(); });
    document.getElementById("specialFilter")?.addEventListener("change", (e) => { state.randomIds = null; state.special = e.target.value; saveFilters(); renderCatalog(); });
    document.getElementById("sortFilter")?.addEventListener("change", (e) => { state.randomIds = null; state.sort = e.target.value; saveFilters(); renderCatalog(); });

    const reset = () => {
      state.access = "all"; state.type = "all"; state.genres = [];
      state.special = "all"; state.sort = "newest"; state.search = "";
      state.tasteTags = []; state.randomIds = null;
      saveFilters(); syncControlsFromState(); renderCatalog();
    };
    document.getElementById("resetFiltersBtn")?.addEventListener("click", reset);
    document.getElementById("emptyResetBtn")?.addEventListener("click", reset);

    document.getElementById("viewGridBtn")?.addEventListener("click", () => { state.viewMode = "grid"; saveFilters(); syncControlsFromState(); renderCatalog(); });
    document.getElementById("viewListBtn")?.addEventListener("click", () => { state.viewMode = "list"; saveFilters(); syncControlsFromState(); renderCatalog(); });

    document.addEventListener("click", (e) => {
      if (genreDd && genreDd.style.display !== "none" && !e.target.closest("#genreMultiWrap")) {
        genreDd.style.display = "none";
        genreBtn?.setAttribute("aria-expanded", "false");
      }

      const ym = e.target.closest("[data-ym-event]");
      if (ym) C.trackEvent(ym.dataset.ymEvent, { title: ym.dataset.ymTitle || "" });

      const cl = e.target.closest("[data-close-modal]");
      if (cl) { M.closeModal(cl.dataset.closeModal); return; }
      if (e.target.classList.contains("modal-backdrop")) { M.closeModal(e.target.id); return; }

      const acc = e.target.closest("#accessTabs .access-tab");
      if (acc) { state.randomIds = null; state.access = acc.dataset.access; saveFilters(); syncControlsFromState(); renderCatalog(); return; }

      const tasteChip = e.target.closest("[data-taste-tag]");
      if (tasteChip) {
        const tag = tasteChip.dataset.tasteTag;
        if (state.tasteTags.includes(tag)) {
          state.tasteTags = state.tasteTags.filter((x) => x !== tag);
          tasteChip.classList.remove("is-selected");
        } else {
          state.tasteTags.push(tag);
          tasteChip.classList.add("is-selected");
        }
        M.updateTasteApplyButton(state);
        return;
      }

      const help = e.target.closest("[data-tier-help]");
      if (help) { M.openTierInfoModal(state, help.dataset.tierHelp); return; }

      const share = e.target.closest("[data-share-id]");
      if (share) {
        const it = state.catalog.find((x) => String(x.id) === String(share.dataset.shareId));
        if (it) {
          navigator.clipboard?.writeText(C.buildUtmUrl(it.url, it.metric_tag || it.title)).catch(() => {});
          const orig = share.textContent; share.textContent = "Скопировано";
          setTimeout(() => { share.textContent = orig; }, 1200);
        }
        return;
      }

      const freeBtn = e.target.closest("[data-open-free]");
      if (freeBtn) { M.openChaptersModal(state, freeBtn.dataset.openFree, false, true, recordRecentViewed); return; }

      const ch = e.target.closest("[data-open-chapters]");
      if (ch) { M.openChaptersModal(state, ch.dataset.openChapters, false, false, recordRecentViewed); return; }

      const rel = e.target.closest("[data-release-id]");
      if (rel) { handleReleaseClick(rel.dataset.releaseId, state.shelfMode); return; }

      const feed = e.target.closest("[data-feed-id]");
      if (feed) { handleReleaseClick(feed.dataset.feedId, state.modalShelfMode); return; }

      const tg = e.target.closest("[data-tg-idx]");
      if (tg) { M.openTgPostReader(state, Number(tg.dataset.tgIdx)); return; }
    });

    T.bindTourEvents();

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        T.endTour();
        closeMobileFilterSheet();
        M.closeTasteDrawer();
        if (state.qrOpen) setPcQrOpen(false);
        if (genreDd) genreDd.style.display = "none";
        const open = Array.from(document.querySelectorAll(".modal-backdrop")).filter((m) => m.style.display === "flex");
        if (open.length) M.closeModal(open[open.length - 1].id);
      }
    });
  }

  initTheme();
  initOnlineCounter();
  checkGeoRestriction();
  loadSavedFilters();
  bindEvents();
  initExitGuard();
  loadCatalog();
})();
