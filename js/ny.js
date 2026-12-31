/* Новогодний модуль ТАКА (изолированный, отключается через TakaConfig.NEW_YEAR_MODE = false) */
(function () {
  "use strict";

  const C = window.TakaConfig;
  if (!C || !C.NEW_YEAR_MODE) return;

  document.documentElement.classList.add("ny-active");

  const SANTA_HAT_SVG =
    '<svg viewBox="0 0 64 52" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M12 36 C16 16, 34 8, 52 16 C44 18, 41 25, 42 36 Z" fill="#DC2626"/>' +
      '<path d="M14 36 C18 19, 32 12, 47 16 C35 16, 26 24, 24 36 Z" fill="#EF4444"/>' +
      '<path d="M8 35 C8 31.5, 11 29.5, 15 30 C23 31, 35 31, 44 30 C47.5 29.5, 50 31.5, 50 35 C50 38.5, 47 40.5, 43 40.5 L15 40.5 C11 40.5, 8 38.5, 8 35 Z" fill="#F8FAFC"/>' +
      '<path d="M12 38.5 L45 38.5" stroke="#E2E8F0" stroke-width="1.5" stroke-linecap="round"/>' +
      '<circle cx="53.5" cy="17.5" r="5.5" fill="#F8FAFC"/>' +
      '<circle cx="52.5" cy="16.5" r="2.2" fill="#FFFFFF"/>' +
    '</svg>';

  const GARLAND_SVG =
    '<svg class="ny-garland-svg" viewBox="0 0 760 32" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path class="ny-garland-wire" d="M0 10 Q48 26 96 12 T192 12 T288 12 T384 12 T480 12 T576 12 T672 12 T760 14"/>' +
      '<g>' +
        '<circle class="ny-bulb b1" cx="48" cy="19" r="3" fill="#FBBF24"/>' +
        '<circle class="ny-bulb b2" cx="104" cy="12" r="2.8" fill="#F87171"/>' +
        '<circle class="ny-bulb b3" cx="164" cy="18" r="3" fill="#34D399"/>' +
        '<circle class="ny-bulb b4" cx="226" cy="13" r="2.8" fill="#60A5FA"/>' +
        '<circle class="ny-bulb b1" cx="288" cy="14" r="3" fill="#FBBF24"/>' +
        '<circle class="ny-bulb b2" cx="352" cy="19" r="2.8" fill="#C084FC"/>' +
        '<circle class="ny-bulb b3" cx="418" cy="13" r="3" fill="#F87171"/>' +
        '<circle class="ny-bulb b4" cx="482" cy="15" r="2.8" fill="#34D399"/>' +
        '<circle class="ny-bulb b1" cx="546" cy="19" r="3" fill="#FBBF24"/>' +
        '<circle class="ny-bulb b2" cx="612" cy="13" r="2.8" fill="#60A5FA"/>' +
        '<circle class="ny-bulb b3" cx="678" cy="16" r="3" fill="#F87171"/>' +
        '<circle class="ny-bulb b4" cx="738" cy="15" r="3" fill="#FBBF24"/>' +
      '</g>' +
    '</svg>';

  const TREE_SVG =
    '<svg class="ny-tree-svg" viewBox="0 0 48 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<rect x="21" y="54" width="6" height="8" rx="1.5" fill="#78350F"/>' +
      '<path d="M24 11 L37 30 H11 Z" fill="#15803D"/>' +
      '<path d="M24 21 L41 42 H7 Z" fill="#166534"/>' +
      '<path d="M24 31 L45 55 H3 Z" fill="#14532D"/>' +
      '<path d="M16 28 Q24 32 32 27" stroke="#FDE68A" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>' +
      '<path d="M12 40 Q24 45 36 39" stroke="#FDE68A" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>' +
      '<path d="M8 51 Q24 56 40 50" stroke="#FDE68A" stroke-width="1.2" stroke-linecap="round" opacity="0.75"/>' +
      '<circle class="ny-bulb b2" cx="21" cy="24" r="2.1" fill="#F87171"/>' +
      '<circle class="ny-bulb b1" cx="29" cy="28" r="2" fill="#FBBF24"/>' +
      '<circle class="ny-bulb b3" cx="17" cy="38" r="2.2" fill="#60A5FA"/>' +
      '<circle class="ny-bulb b4" cx="30" cy="40" r="2.1" fill="#F472B6"/>' +
      '<circle class="ny-bulb b1" cx="14" cy="50" r="2.2" fill="#FBBF24"/>' +
      '<circle class="ny-bulb b2" cx="25" cy="49" r="2.3" fill="#EF4444"/>' +
      '<circle class="ny-bulb b3" cx="35" cy="51" r="2.1" fill="#34D399"/>' +
      '<path class="ny-tree-star" d="M24 1.5 L26.1 6.2 L31.2 6.8 L27.4 10.2 L28.4 15.2 L24 12.6 L19.6 15.2 L20.6 10.2 L16.8 6.8 L21.9 6.2 Z" fill="#FBBF24" stroke="#FEF3C7" stroke-width="0.7"/>' +
    '</svg>';

  const CARD_SNOW_SVG =
    '<svg class="ny-card-snow" viewBox="0 0 320 22" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M0 0 H320 V7 C302 15, 286 5, 266 11 C244 17, 224 6, 200 12 C176 18, 154 7, 130 13 C106 18, 86 6, 62 12 C38 17, 18 7, 0 11 Z" fill="#F8FAFC"/>' +
      '<path d="M0 0 H320 V4 C298 10, 278 3, 256 7 C230 12, 206 4, 180 8 C154 12, 128 4, 102 8 C74 12, 46 3, 0 7 Z" fill="#FFFFFF"/>' +
    '</svg>';

  const BTN_SNOW_SVG =
    '<svg class="ny-btn-snow" viewBox="0 0 220 10" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
      '<path d="M0 5 C18 0, 36 1, 56 4 C78 7, 98 0, 124 3 C148 6, 174 0, 196 3 C206 4.5, 214 5, 220 6 L220 10 H0 Z" fill="#F8FAFC" opacity="0.95"/>' +
    '</svg>';

  function createElFromHtml(html, cls) {
    const tmp = document.createElement("div");
    tmp.innerHTML = html.trim();
    const el = tmp.firstElementChild;
    if (el && cls) el.classList.add(cls);
    return el;
  }

  function mountHeaderDecor() {
    const brand = document.querySelector(".hero-brand");
    if (brand && !brand.querySelector(".ny-avatar-hat")) {
      const hat = createElFromHtml(SANTA_HAT_SVG, "ny-avatar-hat");
      if (hat) brand.appendChild(hat);
    }

    const actions = document.getElementById("headerActionsRow");
    if (!actions) return;

    if (!actions.querySelector(".ny-garland-svg")) {
      const garland = createElFromHtml(GARLAND_SVG);
      if (garland) actions.insertBefore(garland, actions.firstChild);
    }

    if (!document.getElementById("nyTreeWidget")) {
      const widget = document.createElement("div");
      widget.id = "nyTreeWidget";
      widget.className = "ny-tree-widget";
      widget.title = "Обратный отсчёт до Нового года";
      widget.innerHTML =
        TREE_SVG +
        '<div class="ny-timer-box">' +
          '<span class="ny-timer-label" id="nyTimerLabel">До Нового года</span>' +
          '<strong class="ny-timer-val" id="nyTimerVal">--д --ч --м</strong>' +
        '</div>';

      const orderBtn = document.getElementById("orderVoiceBtn");
      if (orderBtn && orderBtn.parentElement === actions) {
        actions.insertBefore(widget, orderBtn);
      } else {
        actions.appendChild(widget);
      }
    }
  }

  function updateNewYearTimer() {
    const valEl = document.getElementById("nyTimerVal");
    const lblEl = document.getElementById("nyTimerLabel");
    if (!valEl) return;

    const now = new Date();
    const curYear = now.getFullYear();
    const isJanCelebration = now.getMonth() === 0 && now.getDate() <= 7;

    if (isJanCelebration) {
      if (lblEl) lblEl.textContent = "Праздник";
      valEl.textContent = `С Новым ${curYear} годом!`;
      return;
    }

    const target = new Date(curYear + 1, 0, 1, 0, 0, 0);
    const diffMs = target.getTime() - now.getTime();
    if (diffMs <= 0) {
      if (lblEl) lblEl.textContent = "Праздник";
      valEl.textContent = `С Новым ${curYear + 1} годом!`;
      return;
    }

    const totalSec = Math.floor(diffMs / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    const pad = (n) => String(n).padStart(2, "0");
    if (lblEl) lblEl.textContent = "До Нового года";
    valEl.textContent = days > 0
      ? `${days}д ${pad(hours)}ч ${pad(mins)}м`
      : `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
  }

  function decorateRecentCards() {
    const cards = document.querySelectorAll("#recentTrack .recent-mini-card");
    cards.forEach((card) => {
      if (card.querySelector(".ny-recent-hat")) return;
      const hat = createElFromHtml(SANTA_HAT_SVG, "ny-recent-hat");
      if (hat) card.appendChild(hat);
    });
  }

  function decorateRegularCatalogCards() {
    const cards = document.querySelectorAll("#catalogGrid .title-card.card-regular");
    cards.forEach((card) => {
      if (card.dataset.nyDone === "1") return;
      card.dataset.nyDone = "1";

      const coverWrap = card.querySelector(".card-cover-wrap");
      if (coverWrap && !coverWrap.querySelector(".ny-card-snow")) {
        const snow = createElFromHtml(CARD_SNOW_SVG);
        if (snow) coverWrap.appendChild(snow);
      }

      const btns = card.querySelectorAll(".card-btn");
      btns.forEach((btn) => {
        if (!btn.querySelector(".ny-btn-snow")) {
          const bs = createElFromHtml(BTN_SNOW_SVG);
          if (bs) btn.appendChild(bs);
        }
      });
    });
  }

  let rafScheduled = false;
  function scheduleDecorate() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      decorateRecentCards();
      decorateRegularCatalogCards();
    });
  }

  function init() {
    mountHeaderDecor();
    updateNewYearTimer();
    setInterval(updateNewYearTimer, 1000);
    scheduleDecorate();

    const recentTrack = document.getElementById("recentTrack");
    const catalogGrid = document.getElementById("catalogGrid");
    const obs = new MutationObserver(scheduleDecorate);
    if (recentTrack) obs.observe(recentTrack, { childList: true });
    if (catalogGrid) obs.observe(catalogGrid, { childList: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
