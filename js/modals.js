/* Модальные окна, выдвижной ползунок тегов, динамические цены по уровням и выгода в главах ТАКА */
(function () {
  "use strict";

  const C = window.TakaConfig;

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) {
      el.style.display = "flex";
      document.body.style.overflow = "hidden";
    }
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    const wasOpen = Boolean(el && el.style.display === "flex");
    if (el) el.style.display = "none";
    const drawerOpen = document.getElementById("tasteDrawer")?.classList.contains("is-open");
    const anyModal = Array.from(document.querySelectorAll(".modal-backdrop")).some((m) => m.style.display === "flex");
    if (!anyModal && !drawerOpen) {
      document.body.style.overflow = "";
    }
    if (id === "exitConfirmModal" && wasOpen && typeof window.TakaOnExitModalClosed === "function") {
      window.TakaOnExitModalClosed();
    }
  }

  function getTierObj(state, tierNum) {
    return state.tiers.find((t) => Number(t.tier) === Number(tierNum)) || state.tiers[0] || C.DEFAULT_TIERS[0];
  }

  function buildPriceChipHtml(tierObj) {
    if (!tierObj) return "";
    if (tierObj.has_discount && tierObj.old_price > tierObj.price) {
      return `<span class="tier-inline-old">${tierObj.old_price} ₽</span> <strong>${tierObj.price} ₽</strong> <span class="tier-inline-disc">${C.escapeHtml(tierObj.discount)}</span>`;
    }
    return `<strong>${tierObj.price} ₽</strong>`;
  }

  function openChaptersModal(state, itemId, highlightRecent, focusFree, onOpenCallback) {
    const item = state.catalog.find((i) => String(i.id) === String(itemId));
    if (!item) return;
    const body = document.getElementById("chaptersModalBody");
    if (!body) return;

    if (typeof onOpenCallback === "function") {
      onOpenCallback(item.id);
    }

    const utmCampaign = item.metric_tag || C.translitSlug(item.title);
    const posts = item.all_posts.length > 0
      ? item.all_posts
      : [{
          title: item.title,
          range: `1-${item.total_chapters} гл.`,
          start_ch: 1,
          end_ch: item.total_chapters,
          url: item.url,
          date: item.updated,
          is_free: item.free_chapters > 0,
          is_recent: item.is_week_new,
          tier: item.tier
        }];

    const normTitle = C.strictNormalize(item.title);

    // Группируем посты по уровням доступа для динамической разбивки под главами
    const freePosts = [];
    const paidByTier = { 1: [], 2: [], 3: [] };

    const rowsHtml = posts.map((p, idx) => {
      const postUrl = C.buildUtmUrl(p.url, utmCampaign);
      const isFree = Boolean(p.is_free);
      const pTier = isFree ? 0 : (p.tier >= 1 && p.tier <= 3 ? p.tier : item.tier);
      const pTierObj = isFree ? null : getTierObj(state, pTier);

      if (isFree) freePosts.push(p);
      else paidByTier[pTier].push(p);

      const cls = [
        "chapter-row",
        isFree ? "is-free" : `is-paid-glow is-tier-${pTier}`,
        focusFree && isFree ? "is-free-focus" : "",
        p.is_recent ? "is-recent" : ""
      ].filter(Boolean).join(" ");

      const newBadge = p.is_recent ? `<span class="chapter-new-tag">Новое</span>` : "";

      let label = p.range;
      if (!label) {
        const rawT = String(p.title || "");
        label = C.strictNormalize(rawT) === normTitle ? `Выпуск #${idx + 1}` : (rawT || `Выпуск #${idx + 1}`);
      }

      const tierPillHtml = isFree
        ? `<span class="ch-tier-tag ch-tier-free">Бесплатно</span>`
        : `<span class="ch-tier-tag ch-tier-${pTier}">${C.escapeHtml(pTierObj.shortTitle || pTierObj.title)} • ${C.formatRub(pTierObj.price)} ₽${pTierObj.has_discount ? ` ${C.escapeHtml(pTierObj.discount)}` : ""}</span>`;

      return `
        <a href="${C.escapeHtml(postUrl)}" target="_blank" rel="noopener noreferrer" class="${cls}" data-ym-event="${isFree ? "click_free_chapters" : "click_boosty_post"}" data-ym-title="${C.escapeHtml(item.title)}">
          <div class="chapter-row-title">
            <span>${C.escapeHtml(label)}</span>
            ${newBadge}
          </div>
          <div class="chapter-row-meta">
            <span class="chapter-row-date">${C.escapeHtml(p.date || item.updated || "—")}</span>
            ${tierPillHtml}
          </div>
        </a>
      `;
    }).join("");

    // Блок активного сбора на главы
    let donateBannerHtml = "";
    if (item.donation_goal && Number(item.donation_goal.target) > 0) {
      const dg = item.donation_goal;
      const cur = Math.max(0, Number(dg.current || 0));
      const target = Math.max(1, Number(dg.target || 1));
      const pct = Math.min(100, Math.round((cur / target) * 100));
      const rawDonateUrl = dg.url || (dg.id ? `${C.BLOG_URL}/single-payment/donation/${dg.id}/target` : `${C.BLOG_URL}/donate`);
      const donateUrl = C.buildUtmUrl(rawDonateUrl, utmCampaign);
      donateBannerHtml = `
        <div class="chapters-donate-banner">
          <div class="chapters-donate-head">
            <div class="chapters-donate-info">
              <div class="chapters-donate-title">Активный сбор на тайтл • ${cur.toLocaleString("ru-RU")} из ${target.toLocaleString("ru-RU")} ₽ (${pct}%)</div>
              <div class="chapters-donate-desc">${C.escapeHtml(dg.description || "Поддержите выход новых глав!")}</div>
            </div>
            <a href="${C.escapeHtml(donateUrl)}" target="_blank" rel="noopener noreferrer" class="btn card-donate-btn chapters-donate-cta" data-ym-event="click_title_donate" data-ym-title="${C.escapeHtml(item.title)}">Поддержать ↗</a>
          </div>
          <div class="card-donate-track">
            <div class="card-donate-fill" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    }

    const activePaidTiers = [1, 2, 3].filter((lvl) => paidByTier[lvl].length > 0);
    const primaryTierNum = activePaidTiers.length > 0 ? activePaidTiers[0] : item.tier;
    const primaryTierObj = getTierObj(state, primaryTierNum);

    // Триггер после бесплатных глав
    const freeTriggerHtml = (focusFree && item.paid_chapters > 0 && item.free_chapters > 0)
      ? `<div class="chapters-free-trigger">
           <span>После ${item.free_chapters}-й главы — продолжение уже озвучено до <strong>${item.total_chapters}-й</strong></span>
           <a href="${C.escapeHtml(C.buildUtmUrl(primaryTierObj.url, utmCampaign))}" target="_blank" rel="noopener noreferrer" data-ym-event="${primaryTierObj.ymEvent}">Открыть «${C.escapeHtml(primaryTierObj.shortTitle || primaryTierObj.title)}» ↗</a>
         </div>`
      : "";

    // Динамический блок доступности по уровням под списком глав
    let bannerHtml = "";
    if (activePaidTiers.length > 1) {
      // У тайтла главы разложены по разным платным уровням (например, часть в 500 ₽, а следующие в 1000 ₽)
      const breakdownRows = [];

      if (freePosts.length > 0) {
        const freeRanges = C.formatPostsChapterRanges(freePosts);
        breakdownRows.push(`
          <div class="tier-breakdown-row is-free-row">
            <div class="tier-breakdown-left">
              <span class="tier-breakdown-pill is-free">Бесплатно</span>
              <span class="tier-breakdown-range">${C.escapeHtml(freeRanges)}</span>
            </div>
            <span class="tier-breakdown-note">Открыто для всех</span>
          </div>
        `);
      }

      activePaidTiers.forEach((lvl) => {
        const tObj = getTierObj(state, lvl);
        const rangesStr = C.formatPostsChapterRanges(paidByTier[lvl]);
        const subUrl = C.buildUtmUrl(tObj.url, utmCampaign);
        breakdownRows.push(`
          <div class="tier-breakdown-row is-tier-${lvl}-row">
            <div class="tier-breakdown-left">
              <span class="tier-breakdown-pill is-tier-${lvl}">${C.escapeHtml(tObj.shortTitle || tObj.title)}</span>
              <div class="tier-breakdown-info">
                <strong class="tier-breakdown-range">${C.escapeHtml(rangesStr)}</strong>
                <span class="tier-breakdown-price">${buildPriceChipHtml(tObj)}/мес</span>
              </div>
            </div>
            <a href="${C.escapeHtml(subUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary tier-breakdown-btn" data-ym-event="${tObj.ymEvent}">Открыть ↗</a>
          </div>
        `);
      });

      bannerHtml = `
        <div class="chapters-tier-breakdown">
          <div class="tier-breakdown-head">
            <strong>Доступ к главам по уровням подписки</strong>
            <span>Более высокий уровень открывает и все предыдущие главы</span>
          </div>
          <div class="tier-breakdown-list">
            ${breakdownRows.join("")}
          </div>
        </div>
      `;
    } else if (item.paid_chapters > 0) {
      // Все платные главы на одном уровне — компактный баннер с выгодой и скидкой
      const tierObj = primaryTierObj;
      const activePrice = tierObj.price;
      const perCh = activePrice / item.paid_chapters;
      const perChText = perCh < 1 ? "меньше 1 ₽" : `≈ ${Math.round(perCh)} ₽`;
      const paidRanges = activePaidTiers.length === 1 ? C.formatPostsChapterRanges(paidByTier[activePaidTiers[0]]) : "";
      const rangePrefix = paidRanges ? `${paidRanges} — ` : "";
      const daysLeft = C.formatDiscountDaysLeft(tierObj.discount_end_ts);
      const discountSubHtml = tierObj.has_discount
        ? `<span class="tariff-discount">Скидка ${C.escapeHtml(tierObj.discount)}${daysLeft ? ` • ${daysLeft}` : ""}</span> Подписка <span class="tariff-old-price">${tierObj.old_price} ₽</span> <strong>${activePrice} ₽/мес</strong> откроет закрытые выпуски без ожидания`
        : `Подписка ${activePrice} ₽/мес откроет закрытые выпуски без ожидания`;

      bannerHtml = `
        <div class="chapters-subscribe-banner">
          <div>
            <div class="chapters-banner-title">${C.escapeHtml(rangePrefix)}доступно в «${C.escapeHtml(tierObj.title)}» (${perChText} за главу)</div>
            <div class="chapters-banner-sub">${discountSubHtml}</div>
          </div>
          <a href="${C.escapeHtml(C.buildUtmUrl(tierObj.url, utmCampaign))}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" data-ym-event="${tierObj.ymEvent}">Подписаться • ${activePrice} ₽</a>
        </div>`;
    }

    body.innerHTML = `
      <div class="chapters-hero">
        <div class="chapters-cover-box">
          <img src="${C.escapeHtml(item.image)}" referrerpolicy="no-referrer" data-fb="${C.escapeHtml(item.remote_image || "")}" alt="${C.escapeHtml(item.title)}">
        </div>
        <div class="chapters-hero-info">
          <h2>${C.escapeHtml(item.title)}</h2>
          <p class="chapters-hero-sub">Тип: ${C.escapeHtml(item.typeLabel)}. Выберите нужный выпуск — вы перейдёте сразу на пост Boosty.</p>
          <div class="chapters-hero-badges">
            <span class="ch-pill">Озвучено: <strong>${item.total_chapters} гл.</strong></span>
            <span class="ch-pill ch-pill-free">Бесплатно: <strong>${item.free_chapters} гл.</strong></span>
            <span class="ch-pill">Платные: <strong>${item.paid_chapters} гл.</strong></span>
          </div>
        </div>
      </div>
      ${donateBannerHtml}
      ${freeTriggerHtml}
      <div class="chapters-grid-list">${rowsHtml}</div>
      ${bannerHtml}
      ${item.paid_chapters > 0 ? (() => {
        const stickyTier = primaryTierObj;
        const stickyUrl = C.buildUtmUrl(stickyTier.url, utmCampaign);
        const stickyPrice = activePaidTiers.length > 1 ? `от ${stickyTier.price} ₽` : `${stickyTier.price} ₽`;
        const stickyDisc = stickyTier.has_discount ? ` <span class="sticky-disc-pill">${C.escapeHtml(stickyTier.discount)}</span>` : "";
        return `<div class="chapters-mobile-sticky-cta">
          <div class="chapters-sticky-info">
            <strong>Платные: ${item.paid_chapters} гл.</strong>
            <span>${stickyPrice}/мес${stickyDisc}</span>
          </div>
          <a href="${C.escapeHtml(stickyUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary chapters-sticky-btn" data-ym-event="${stickyTier.ymEvent}">Открыть • ${stickyPrice} ↗</a>
        </div>`;
      })() : ""}
    `;

    const heroImg = body.querySelector(".chapters-cover-box img");
    if (heroImg) heroImg.onerror = () => C.handleImgError(heroImg, heroImg.dataset.fb);

    openModal("chaptersModal");

    if (focusFree) {
      const firstFree = body.querySelector(".chapter-row.is-free");
      if (firstFree) {
        setTimeout(() => firstFree.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
      }
    }
  }

  function openYtModal(state) {
    C.trackEvent("open_yt_modal");
    const grid = document.getElementById("ytVideosGrid");
    const vids = state.ytVideos.slice(0, 4);
    if (grid) {
      grid.innerHTML = vids.length === 0
        ? `<p class="modal-text">Видео пока не загружены.</p>`
        : vids.map((v) => {
            const chRange = C.extractChaptersFromTitle(v.title);
            return `
              <article class="yt-video-card">
                <div class="yt-thumb-wrap"><img src="${C.escapeHtml(v.image || v.thumbnail || C.PLACEHOLDER_SVG)}" referrerpolicy="no-referrer" alt="${C.escapeHtml(v.title)}" decoding="async"></div>
                <div class="yt-card-body">
                  <div class="yt-card-meta"><span>${C.escapeHtml(v.date || "")}</span><span>${C.escapeHtml(chRange ? "Главы: " + chRange : "")}</span></div>
                  <h3 class="yt-card-title">${C.escapeHtml(v.title)}</h3>
                  <a href="${C.escapeHtml(v.link || v.url)}" target="_blank" rel="noopener noreferrer" class="btn yt-watch-btn">Смотреть на YouTube ↗</a>
                </div>
              </article>
            `;
          }).join("");
      grid.querySelectorAll("img").forEach((img) => {
        img.onerror = () => C.handleImgError(img, "");
      });
    }
    openModal("ytModal");
  }

  function openTgModal(state) {
    C.trackEvent("open_tg_modal");
    const grid = document.getElementById("tgPostsGrid");
    if (grid) {
      grid.innerHTML = state.tgNews.length === 0
        ? `<p class="modal-text">За последние 7 дней свежих постов не было.</p>`
        : state.tgNews.map((post, idx) => `
            <button type="button" class="tg-post-card" data-tg-idx="${idx}">
              ${post.image ? `<img src="${C.escapeHtml(post.image)}" referrerpolicy="no-referrer" onerror="this.style.display='none';" alt="" class="tg-post-thumb" decoding="async">` : ""}
              <div class="tg-post-preview">
                <div class="tg-post-date">${C.escapeHtml(post.date || "")} • Читать на сайте</div>
                <div class="tg-post-snippet">${C.escapeHtml(post.short_text || post.full_text || post.text || "")}</div>
              </div>
            </button>
          `).join("");
    }
    openModal("tgModal");
  }

  function openTgPostReader(state, idx) {
    const post = state.tgNews[idx];
    const body = document.getElementById("tgPostReaderBody");
    if (!post || !body) return;
    body.innerHTML = `
      <div class="tg-post-date" style="margin-bottom:10px;">${C.escapeHtml(post.date || "")} • Telegram ТАКА</div>
      ${post.image ? `<div class="tg-reader-media"><img src="${C.escapeHtml(post.image)}" referrerpolicy="no-referrer" onerror="this.parentElement.style.display='none';" alt=""></div>` : ""}
      <div class="tg-reader-text">${C.escapeHtml(post.full_text || post.text || "")}</div>
    `;
    openModal("tgPostReaderModal");
  }

  function renderMediaFeedGrid(state, getShelfItems) {
    const grid = document.getElementById("mediaFeedGrid");
    if (!grid) return;
    const mode = state.modalShelfMode;
    const items = getShelfItems(mode);
    document.getElementById("modalTabWeekBtn")?.classList.toggle("active", mode === "week");
    document.getElementById("modalTabMonthBtn")?.classList.toggle("active", mode === "month");
    document.getElementById("modalTabYearBtn")?.classList.toggle("active", mode === "year");

    grid.innerHTML = items.length === 0
      ? `<p class="modal-text">Новинок за этот период нет.</p>`
      : items.map((item) => {
          const img = mode === "week" ? (item.week_post_image || item.image) : item.image;
          const rangeText = mode === "week"
            ? (item.week_range || "Свежее обновление")
            : `1-${item.total_chapters} гл.`;
          return `
            <button type="button" class="media-feed-card" data-feed-id="${item.id}">
              <div class="media-feed-cover"><img src="${C.escapeHtml(img)}" referrerpolicy="no-referrer" data-fb="${C.escapeHtml(item.image)}" alt="${C.escapeHtml(item.title)}" loading="lazy" decoding="async"></div>
              <div class="media-feed-info">
                <div class="media-feed-date">${C.escapeHtml(item.updated || "")}</div>
                <div class="media-feed-title">${C.escapeHtml(item.title)}</div>
                <div class="media-feed-sub">${C.escapeHtml(rangeText)}</div>
              </div>
            </button>
          `;
        }).join("");

    grid.querySelectorAll("img").forEach((img) => {
      img.onerror = () => C.handleImgError(img, img.dataset.fb);
    });
  }

  function openMediaFeedModal(state, getShelfItems) {
    renderMediaFeedGrid(state, getShelfItems);
    openModal("mediaFeedModal");
  }

  function openTierInfoModal(state, tierKey) {
    const t = state.tiers.find((x) => String(x.tier) === String(tierKey));
    const body = document.getElementById("tierInfoBody");
    if (!t || !body) return;
    const daysLeft = C.formatDiscountDaysLeft(t.discount_end_ts);
    const discountHtml = t.has_discount
      ? `<div class="tariff-price-row" style="margin-bottom:10px;">
           <span class="tariff-discount">Скидка ${C.escapeHtml(t.discount)}${daysLeft ? ` • ${daysLeft}` : ""}</span>
           <span class="tariff-old-price">${t.old_price} ₽</span>
           <span class="tariff-new-price">${t.price} ₽/мес</span>
         </div>`
      : "";
    const tierUrl = C.buildUtmUrl(t.url, `modal_tier_${t.tier}`);
    const modalDesc = t.fullDesc || t.desc;
    const modalCta = t.isPatron
      ? `Стать покровителем • ${C.formatRub(t.price)} ₽ ↗`
      : `Оформить на Boosty • ${C.formatRub(t.price)} ₽ ↗`;
    body.innerHTML = `
      <span class="tariff-kicker" style="margin-bottom:4px;">${C.escapeHtml(t.kicker)}</span>
      <h2 class="modal-title-sm">${C.escapeHtml(t.title)} (${C.formatRub(t.price)} ₽/мес)</h2>
      ${discountHtml}
      <p class="modal-text">${C.escapeHtml(modalDesc)}</p>
      <a href="${C.escapeHtml(tierUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-full" data-ym-event="${t.ymEvent}">${C.escapeHtml(modalCta)}</a>
    `;
    openModal("tierInfoModal");
  }

  function openPromoModal(state, variantIdx) {
    const variants = C.PROMO_VARIANTS;
    const v = variants[variantIdx % variants.length];
    const tier2 = state.tiers.find((t) => t.tier === 2) || C.DEFAULT_TIERS[1];

    const daysLeft = C.formatDiscountDaysLeft(tier2.discount_end_ts);
    const badgeText = tier2.has_discount
      ? `Скидка ${tier2.discount} • ${tier2.price} ₽ вместо ${tier2.old_price} ₽${daysLeft ? ` (${daysLeft})` : ""}`
      : v.badge;
    const ctaText = v.cta.replace(/500\s*₽/g, `${tier2.price} ₽`);

    C.setText("promoBadge", badgeText);
    C.setText("promoTitle", v.title);
    C.setText("promoDesc", v.desc);

    const perksEl = document.getElementById("promoPerks");
    if (perksEl) {
      const perDay = Math.max(1, Math.round(tier2.price / 30));
      perksEl.innerHTML = v.perks.map((p) => {
        const text = p.replace(/~16\s*₽/g, `~${perDay} ₽`);
        return `<div class="promo-perk-item"><span class="promo-perk-dot">✓</span><span>${C.escapeHtml(text)}</span></div>`;
      }).join("");
    }
    const ctaEl = document.getElementById("promoCtaLink");
    if (ctaEl) {
      ctaEl.textContent = ctaText;
      ctaEl.href = C.buildUtmUrl(tier2.url, "modal_promo");
    }
    C.trackEvent("promo_popup_shown", { variant: variantIdx % variants.length });
    openModal("promoModal");
  }

  /* ВЫДВИЖНОЙ ПОЛЗУНОК ТЕГОВ */
  function renderTasteTags(state, tagFilterQuery) {
    const grid = document.getElementById("tasteTagsGrid");
    if (!grid) return;

    const counts = {};
    state.catalog.forEach((it) => {
      [...it.tags, ...it.hidden_tags].forEach((tag) => {
        const t = String(tag || "").trim().toLowerCase();
        if (t) counts[t] = (counts[t] || 0) + 1;
      });
    });

    const q = String(tagFilterQuery || "").trim().toLowerCase();
    const sorted = Object.keys(counts)
      .filter((t) => !q || t.includes(q))
      .sort((a, b) => counts[b] - counts[a]);

    grid.innerHTML = sorted.length === 0
      ? `<p class="modal-text">Теги не найдены.</p>`
      : sorted.map((t) => {
          const selected = state.tasteTags.includes(t) ? "is-selected" : "";
          return `<button type="button" class="taste-chip ${selected}" data-taste-tag="${C.escapeHtml(t)}">${C.escapeHtml(t)} (${counts[t]})</button>`;
        }).join("");

    updateTasteApplyButton(state);
  }

  function updateTasteApplyButton(state) {
    const btn = document.getElementById("tasteApplyBtn");
    if (!btn) return;
    if (state.tasteTags.length === 0) {
      btn.textContent = "Показать все тайтлы";
      return;
    }
    const matching = state.catalog.filter((it) => {
      const all = [...it.tags, ...it.hidden_tags].map((x) => String(x).toLowerCase());
      return state.tasteTags.some((t) => all.includes(t));
    }).length;
    btn.textContent = `Показать (${matching})`;
  }

  function openTasteDrawer(state) {
    const searchInput = document.getElementById("tasteTagSearch");
    if (searchInput) searchInput.value = "";
    renderTasteTags(state, "");

    const drawer = document.getElementById("tasteDrawer");
    const backdrop = document.getElementById("tasteDrawerBackdrop");
    if (drawer) drawer.classList.add("is-open");
    if (backdrop) backdrop.classList.add("is-open");
    document.body.style.overflow = "hidden";
  }

  function closeTasteDrawer() {
    const drawer = document.getElementById("tasteDrawer");
    const backdrop = document.getElementById("tasteDrawerBackdrop");
    if (drawer) drawer.classList.remove("is-open");
    if (backdrop) backdrop.classList.remove("is-open");
    const anyModal = Array.from(document.querySelectorAll(".modal-backdrop")).some((m) => m.style.display === "flex");
    if (!anyModal) document.body.style.overflow = "";
  }

  window.TakaModals = {
    openModal,
    closeModal,
    openChaptersModal,
    openYtModal,
    openTgModal,
    openTgPostReader,
    renderMediaFeedGrid,
    openMediaFeedModal,
    openTierInfoModal,
    openPromoModal,
    openTasteDrawer,
    closeTasteDrawer,
    renderTasteTags,
    updateTasteApplyButton
  };
})();
