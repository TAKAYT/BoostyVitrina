(function () {
  "use strict";

  const isInputTarget = (el) => {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
  };

  // 1. Блокировка контекстного меню (кроме полей ввода)
  document.addEventListener("contextmenu", (e) => {
    if (isInputTarget(e.target)) return;
    e.preventDefault();
  });

  // 2. Блокировка горячих клавиш DevTools и просмотра исходного кода
  document.addEventListener("keydown", (e) => {
    const key = (e.key || "").toUpperCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;

    if (
      key === "F12" ||
      (ctrlOrMeta && e.shiftKey && (key === "I" || key === "J" || key === "C" || key === "K")) ||
      (ctrlOrMeta && (key === "U" || key === "S"))
    ) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    }
  }, true);

  // 3. Запрет перетаскивания изображений и случайного копирования вне полей ввода
  document.addEventListener("dragstart", (e) => {
    if (isInputTarget(e.target)) return;
    e.preventDefault();
  });

  document.addEventListener("copy", (e) => {
    if (isInputTarget(e.target)) return;
    e.preventDefault();
  });

  // 4. Заглушка для консоли
  try {
    const noop = function () {};
    ["log", "debug", "info", "warn", "table", "dir", "trace"].forEach((m) => {
      if (window.console && typeof window.console[m] === "function") {
        window.console[m] = noop;
      }
    });
  } catch (_) {}

  // 5. Детектор открытого DevTools только на ПК (на телефонах отключён, чтобы не ломать мобильную версию)
  const isDesktop = () => {
    const finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
    return window.innerWidth > 768 && finePointer;
  };

  let overlayEl = null;
  let locked = false;

  function ensureOverlay() {
    if (overlayEl) return overlayEl;
    const div = document.createElement("div");
    div.id = "devtoolsGuardOverlay";
    div.className = "devtools-guard-overlay";
    div.innerHTML = `
      <div class="devtools-guard-card">
        <div class="devtools-guard-icon">🔒</div>
        <h3>Режим разработчика ограничен</h3>
        <p>Закройте инструменты разработчика (DevTools), чтобы продолжить просмотр витрины.</p>
      </div>
    `;
    document.body.appendChild(div);
    overlayEl = div;
    return div;
  }

  function setLocked(state) {
    if (locked === state) return;
    locked = state;
    if (state) {
      const el = ensureOverlay();
      el.classList.add("is-visible");
      document.documentElement.classList.add("devtools-locked");
    } else if (overlayEl) {
      overlayEl.classList.remove("is-visible");
      document.documentElement.classList.remove("devtools-locked");
    }
  }

  function checkDevTools() {
    if (!document.body || !isDesktop()) {
      if (locked) setLocked(false);
      return;
    }

    const threshold = 175;
    const widthDiff = Math.abs(window.outerWidth - window.innerWidth);
    const heightDiff = Math.abs(window.outerHeight - window.innerHeight);
    let detected = widthDiff > threshold || heightDiff > threshold;

    if (!detected) {
      const t0 = performance.now();
      // eslint-disable-next-line no-debugger
      (function () {}).constructor("debugger")();
      if (performance.now() - t0 > 120) {
        detected = true;
      }
    }

    setLocked(detected);
  }

  window.addEventListener("resize", () => {
    if (!isDesktop()) {
      setLocked(false);
      return;
    }
    const widthDiff = Math.abs(window.outerWidth - window.innerWidth);
    const heightDiff = Math.abs(window.outerHeight - window.innerHeight);
    if (widthDiff > 175 || heightDiff > 175) {
      setLocked(true);
    } else if (locked) {
      checkDevTools();
    }
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setInterval(checkDevTools, 1800);
    });
  } else {
    setInterval(checkDevTools, 1800);
  }
})();
