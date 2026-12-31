/* Конфигурация, константы и утилиты ТАКА */
(function () {
  "use strict";

  const BLOG_URL = "https://boosty.to/darktaka";
  // Быстрый откат новогоднего оформления: поменяйте true на false
  const NEW_YEAR_MODE = true;
  const YT_CHANNEL_ID = "UCVIQOnICNIBcLshYisdechQ";
  const STORAGE_KEY = "taka_vitrina_filters_v6";
  const THEME_KEY = "taka_theme_v5";
  const CUSTOM_COLOR_KEY = "taka_custom_color_v5";
  const TOUR_DONE_KEY = "taka_tour_done_v5";
  const VISIT_COUNT_KEY = "taka_visit_count_v5";
  const PROMO_LAST_KEY = "taka_promo_last_v5";
  const RECENT_KEY = "taka_recent_viewed_v5";

  const PLACEHOLDER_SVG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600" viewBox="0 0 400 600">' +
        '<rect width="400" height="600" fill="#181322"/>' +
        '<text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#9D6BFF" font-family="sans-serif" font-size="28" font-weight="800">ТАКА</text>' +
      "</svg>"
    );

  const TYPE_LABELS = {
    manhwa: "Манхва",
    manhua: "Маньхуа",
    manga: "Манга"
  };

  const DEFAULT_TIERS = [
    {
      tier: 1,
      id: "3988840",
      kicker: "1 УРОВЕНЬ • СТАРТ",
      title: "Библиотека",
      shortTitle: "Библиотека",
      desc: "Новые главы до выхода в открытый доступ и все тайтлы первого уровня.",
      fullDesc: "Новые главы до выхода в открытый доступ и все тайтлы первого уровня.",
      price: 250,
      old_price: 0,
      discount: "",
      discount_end_ts: 0,
      url: "https://boosty.to/darktaka/purchase/3988840?ssource=DIRECT&share=subscription_link",
      utmTag: "tier_1_buy",
      ymEvent: "click_tariff_250",
      featured: false,
      priority: false,
      isPatron: false
    },
    {
      tier: 2,
      id: "3988841",
      kicker: "2 УРОВЕНЬ • ХИТ • ОПТИМАЛЬНЫЙ ВЫБОР",
      title: "Клуб ТАКА",
      shortTitle: "Клуб ТАКА",
      desc: "Всё из «Библиотеки» плюс тайтлы второго уровня и многие запрещённые тайтлы. Закрытый чат в Telegram, доп. ролики и стримы.",
      fullDesc: "Всё из «Библиотеки» плюс тайтлы второго уровня. Здесь продолжаются многие запрещённые тайтлы. Ещё у нас есть закрытый чат в Telegram, дополнительные ролики и стримы.",
      price: 500,
      old_price: 0,
      discount: "",
      discount_end_ts: 0,
      url: "https://boosty.to/darktaka/purchase/3988841?ssource=DIRECT&share=subscription_link",
      utmTag: "tier_2_buy",
      ymEvent: "click_tariff_500",
      featured: true,
      priority: true,
      isPatron: false
    },
    {
      tier: 3,
      id: "3979820",
      kicker: "3 УРОВЕНЬ • ВСЕ ОЗВУЧКИ • СПЕЦПРОЕКТЫ",
      title: "Студия ТАКА",
      shortTitle: "Студия ТАКА",
      desc: "Все озвучки ТАКА и всё, что входит в «Клуб». Попробуй спецпроекты с детальным монтажом и звуковыми эффектами.",
      fullDesc: "Все озвучки ТАКА и всё, что входит в «Клуб». Попробуй спецпроекты с детальным монтажом и звуковыми эффектами.",
      price: 1000,
      old_price: 0,
      discount: "",
      discount_end_ts: 0,
      url: "https://boosty.to/darktaka/purchase/3979820?ssource=DIRECT&share=subscription_link",
      utmTag: "tier_3_buy",
      ymEvent: "click_tariff_1000",
      featured: false,
      priority: true,
      isPatron: false
    },
    {
      tier: 4,
      id: "4235265",
      kicker: "SSS • ПОДДЕРЖКА КОМАНДЫ",
      title: "Покровитель SSS",
      shortTitle: "Покровитель SSS",
      desc: "Все озвучки уже есть в «Студии». Для тех, кто хочет поддержать меня и команду ещё сильнее — личное голосовое при вступлении и ник в закрепе.",
      fullDesc: "Все озвучки уже есть в «Студии». Этот уровень для тех, кто хочет поддержать меня и команду ещё сильнее. Лично поблагодарю тебя голосовым сообщением при вступлении. Если захочешь, укажу твой ник в закрепе.",
      price: 10000,
      old_price: 0,
      discount: "",
      discount_end_ts: 0,
      url: "https://boosty.to/darktaka/purchase/4235265?ssource=DIRECT&share=subscription_link",
      utmTag: "tier_4_buy",
      ymEvent: "click_tariff_10000",
      featured: false,
      priority: false,
      isPatron: true
    }
  ];

  const PROMO_VARIANTS = [
    {
      badge: "Для постоянных читателей",
      title: "Снова заглянули на витрину?",
      desc: "Откройте «Клуб ТАКА» — все главы из «Библиотеки», запрещённые тайтлы и новые серии раньше всех без ожидания на YouTube.",
      perks: ["Всё из «Библиотеки» + тайтлы «Клуба ТАКА»", "Закрытый Telegram-чат, доп. ролики и стримы", "Ежедневные обновления озвучки"],
      cta: "Открыть «Клуб ТАКА» • 500 ₽/мес ↗"
    },
    {
      badge: "Выгода «Клуба ТАКА»",
      title: "Не ждите выхода серий на YouTube",
      desc: "Большинство новых глав выходят на Boosty на недели раньше. Подписка «Клуб ТАКА» открывает максимум серий и комьюнити.",
      perks: ["Доступ к 3 100+ платным главам", "Запрещённые тайтлы и эксклюзивные серии", "Всего ~16 ₽ в день за всю базу"],
      cta: "Оформить «Клуб ТАКА» • 500 ₽ ↗"
    },
    {
      badge: "Оптимальный выбор",
      title: "Хватит искать бесплатные куски",
      desc: "Вы уже знаете, что озвучка заходит — заберите доступ к завершённым и онгоинг проектам ТАКА в «Клубе» или «Студии».",
      perks: ["160+ тайтлов в одном месте", "Удобный переход к нужной главе", "Поддержка выхода новых серий и спецпроектов"],
      cta: "Вступить в «Клуб ТАКА» ↗"
    },
    {
      badge: "Секретный бонус",
      title: "Присоединяйтесь к закрытому комьюнити",
      desc: "Участники «Клуба ТАКА» общаются в закрытом Telegram-чате, смотрят дополнительные ролики и участвуют в стримах.",
      perks: ["Закрытый чат в Telegram и стримы", "Все главы без рекламы и пауз", "Быстрый доступ ко всей «Библиотеке»"],
      cta: "Вступить в «Клуб ТАКА» • 500 ₽ ↗"
    }
  ];

  function trackEvent(eventName, params) {
    try {
      if (typeof window.ym === "function") {
        window.ym(114099972, "reachGoal", eventName, params || {});
      }
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function strictNormalize(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/(\d+\s*[-–]\s*\d+\s*глав.*)/gi, "")
      .replace(/[^a-zа-я0-9]/gi, "");
  }

  function normalizeTypeKey(rawType) {
    const s = String(rawType || "").trim().toLowerCase();
    if (s === "manhua" || s === "маньхуа") return "manhua";
    if (s === "manga" || s === "манга") return "manga";
    return "manhwa";
  }

  function parseTierSafe(raw) {
    if (!raw || typeof raw !== "object") return 1;

    if (raw.tier_level !== undefined && raw.tier_level !== null) {
      const tl = parseInt(String(raw.tier_level).replace(/\D/g, ""), 10);
      if (tl >= 1 && tl <= 3) return tl;
    }

    const subId = String(raw.tier_id || raw.subscription_level_id || raw.level_id || "").trim();
    if (subId === "3979820") return 3;
    if (subId === "3988841") return 2;
    if (subId === "3988840") return 1;

    const priceNum = Number(raw.price || 0);
    if (priceNum >= 750) return 3;
    if (priceNum >= 380) return 2;

    const tierStr = String(raw.tier || "").toLowerCase();
    if (tierStr.includes("1000") || tierStr.includes("3 ур") || tierStr.includes("студия") || tierStr.includes("доп.поддержка") || tierStr.includes("доп. поддержка")) return 3;
    if (tierStr.includes("500") || tierStr.includes("2 ур") || tierStr.includes("клуб") || tierStr.includes("основной")) return 2;

    if (Array.isArray(raw.all_posts) && raw.all_posts.length > 0) {
      let maxPaid = 0;
      for (let i = 0; i < raw.all_posts.length; i++) {
        const p = raw.all_posts[i];
        if (p && !p.is_free) {
          const pt = Number(p.tier_level || p.tier || 1);
          if (pt > maxPaid && pt <= 3) maxPaid = pt;
        }
      }
      if (maxPaid >= 1 && maxPaid <= 3) return maxPaid;
    }

    const parsed = parseInt(String(raw.tier ?? 1).replace(/\D/g, ""), 10) || 1;
    return parsed >= 1 && parsed <= 3 ? parsed : 1;
  }

  function translitSlug(text) {
    const map = {
      а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "e", ж: "zh",
      з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o",
      п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "h", ц: "ts",
      ч: "ch", ш: "sh", щ: "sch", ъ: "", ы: "y", ь: "", э: "e", ю: "yu", я: "ya"
    };
    const slug = String(text || "")
      .toLowerCase()
      .split("")
      .map((ch) => (map[ch] !== undefined ? map[ch] : ch))
      .join("")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48);
    return slug || "catalog";
  }

  // Чистая генерация UTM-ссылки: только чистое английское utm_campaign без лишних параметров
  function buildUtmUrl(rawUrl, campaignOrTitle) {
    if (!rawUrl) return BLOG_URL;
    try {
      const url = new URL(rawUrl, BLOG_URL);
      ["utm_source", "utm_medium", "utm_content", "utm_term", "from", "title", "month"].forEach((k) => {
        url.searchParams.delete(k);
      });
      const cleanTag = translitSlug(campaignOrTitle);
      url.searchParams.set("utm_campaign", cleanTag);
      return url.toString();
    } catch (_) {
      return rawUrl;
    }
  }

  function parseDateValue(dateStr) {
    if (!dateStr) return 0;
    const m = String(dateStr).match(/(\d{2})[.\/-](\d{2})[.\/-](\d{4})/);
    if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime();
    const iso = Date.parse(dateStr);
    return Number.isNaN(iso) ? 0 : iso;
  }

  function extractChapterSpan(rangeStr) {
    const nums = String(rangeStr || "").match(/\d+/g);
    if (!nums || nums.length === 0) return 0;
    if (nums.length === 1) return 1;
    const a = Number(nums[0]);
    const b = Number(nums[nums.length - 1]);
    return b >= a ? b - a + 1 : 1;
  }

  function extractChaptersFromTitle(title) {
    const m = String(title || "").match(/(\d+\s*[-–]\s*\d+\s*(?:гл|глав\w*)?|\d+\s*гл\w*)/i);
    return m ? m[1].replace(/\s+/g, "") : "";
  }

  // Извлекает [start, end] глав из поста и склеивает соседние интервалы для удобной подписи под главами
  function formatPostsChapterRanges(posts) {
    if (!Array.isArray(posts) || posts.length === 0) return "";
    const intervals = [];
    for (let i = 0; i < posts.length; i++) {
      const p = posts[i];
      let a = Number(p.start_ch || 0);
      let b = Number(p.end_ch || 0);
      if (!(a > 0 && b > 0)) {
        const nums = String(p.range || "").match(/\d+/g);
        if (nums && nums.length >= 2) {
          a = Number(nums[0]);
          b = Number(nums[nums.length - 1]);
        } else if (nums && nums.length === 1) {
          a = Number(nums[0]);
          b = a;
        }
      }
      if (a > 0 && b >= a) {
        intervals.push([a, b]);
      }
    }

    if (intervals.length === 0) {
      return posts.length === 1 ? "1 выпуск" : `${posts.length} вып.`;
    }

    intervals.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const merged = [intervals[0].slice()];
    for (let i = 1; i < intervals.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = intervals[i];
      if (cur[0] <= prev[1] + 1) {
        if (cur[1] > prev[1]) prev[1] = cur[1];
      } else {
        merged.push(cur.slice());
      }
    }

    const parts = merged.map(([s, e]) => (s === e ? `${s}` : `${s}–${e}`));
    return parts.join(", ") + " гл.";
  }

  function formatDiscountDaysLeft(endTs) {
    const ts = Number(endTs || 0);
    if (!ts) return "";
    const diffSec = ts - Math.floor(Date.now() / 1000);
    if (diffSec <= 0) return "";
    const days = Math.ceil(diffSec / 86400);
    if (days === 1) return "1 день";
    if (days >= 2 && days <= 4) return `${days} дня`;
    return `${days} дн.`;
  }

  function formatRub(val) {
    const n = Number(val) || 0;
    return n.toLocaleString("ru-RU");
  }

  function cleanBoostyDesc(text) {
    return String(text || "")
      .replace(/таййтл/gi, "тайтл")
      .replace(/\u00a0/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function setText(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function getMonthYearKey() {
    const d = new Date();
    return `${d.getUTCFullYear()}_${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  }

  function handleImgError(imgEl, fallbackUrl) {
    if (!imgEl) return;
    if (fallbackUrl && !imgEl.dataset.triedFb) {
      imgEl.dataset.triedFb = "1";
      imgEl.src = fallbackUrl;
      return;
    }
    if (!imgEl.dataset.retried) {
      imgEl.dataset.retried = "1";
      const orig = imgEl.src;
      if (orig && !orig.startsWith("data:")) {
        setTimeout(() => {
          const sep = orig.includes("?") ? "&" : "?";
          imgEl.src = orig + sep + "r=1";
        }, 500);
        return;
      }
    }
    imgEl.onerror = null;
    imgEl.src = PLACEHOLDER_SVG;
  }

  window.TakaConfig = {
    BLOG_URL,
    NEW_YEAR_MODE,
    YT_CHANNEL_ID,
    STORAGE_KEY,
    THEME_KEY,
    CUSTOM_COLOR_KEY,
    TOUR_DONE_KEY,
    VISIT_COUNT_KEY,
    PROMO_LAST_KEY,
    RECENT_KEY,
    PLACEHOLDER_SVG,
    TYPE_LABELS,
    DEFAULT_TIERS,
    PROMO_VARIANTS,
    trackEvent,
    escapeHtml,
    strictNormalize,
    normalizeTypeKey,
    parseTierSafe,
    translitSlug,
    buildUtmUrl,
    parseDateValue,
    extractChapterSpan,
    extractChaptersFromTitle,
    formatPostsChapterRanges,
    formatDiscountDaysLeft,
    formatRub,
    cleanBoostyDesc,
    setText,
    getMonthYearKey,
    handleImgError
  };
})();
