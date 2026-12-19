(function () {
  "use strict";

  const isInputTarget = (el) => {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
  };

  let fullscreenGraceUntil = 0;

  // 1. Блокировка контекстного меню (кроме полей ввода)
  document.addEventListener("contextmenu", (e) => {
    if (isInputTarget(e.target)) return;
    e.preventDefault();
  });

  // 2. Блокировка горячих клавиш DevTools и просмотра исходного кода (F11 полноэкранный режим разрешён!)
  document.addEventListener("keydown", (e) => {
    const key = (e.key || "").toUpperCase();
    const ctrlOrMeta = e.ctrlKey || e.metaKey;

    if (key === "F11") {
      fullscreenGraceUntil = Date.now() + 2000;
      return;
    }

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

  document.addEventListener("fullscreenchange", () => {
    fullscreenGraceUntil = Date.now() + 2000;
  });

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

  // 5. Детектор открытого DevTools только на ПК (не срабатывает на F11 и на мобильных)
  const isDesktop = () => {
    const finePointer = window.matchMedia && window.matchMedia("(pointer: fine)").matches;
    return window.innerWidth > 768 && finePointer;
  };

  const isFullscreenMode = () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) return true;
    const sw = window.screen ? window.screen.width : 0;
    const sh = window.screen ? window.screen.height : 0;
    return (sw > 0 && sh > 0 && Math.abs(window.innerWidth - sw) <= 24 && Math.abs(window.innerHeight - sh) <= 24);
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

    const inGrace = Date.now() < fullscreenGraceUntil;
    const inFullscreen = isFullscreenMode();

    let detected = false;

    // Эвристику по разнице размеров окна проверяем только вне F11/fullscreen и вне перехода
    if (!inGrace && !inFullscreen) {
      const threshold = 185;
      const widthDiff = Math.abs(window.outerWidth - window.innerWidth);
      const heightDiff = Math.abs(window.outerHeight - window.innerHeight);
      if (widthDiff > threshold || heightDiff > threshold) {
        detected = true;
      }
    }

    // Проверка через debugger работает всегда (включая F11), но срабатывает только при реально открытом DevTools
    if (!detected) {
      const t0 = performance.now();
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
    if (Date.now() < fullscreenGraceUntil || isFullscreenMode()) {
      if (locked) checkDevTools();
      return;
    }
    const widthDiff = Math.abs(window.outerWidth - window.innerWidth);
    const heightDiff = Math.abs(window.outerHeight - window.innerHeight);
    if (widthDiff > 185 || heightDiff > 185) {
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
