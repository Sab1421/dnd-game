// ================================================================
// ⚡ site_perf_boost.js v1.0 — Лёгкий ускоритель старта и защита от каскадных перерисовок
// • Не затрагивает качество графики, WebP-арты, 3D-шейдеры и 60fps-анимации
// • Схлопывает фоновые каскадные вызовы RENDER_LOBBY_HTML() от облачных модулей (80 мс)
// • При клике/действии пользователя перерисовка идёт мгновенно и синхронно
// ================================================================
(function INIT_SITE_PERF_BOOST() {
  if (window.__SITE_PERF_BOOST_LOADED) return;
  window.__SITE_PERF_BOOST_LOADED = true;

  // 1. Страховка на случай закэшированного старого gm.js (убирает ReferenceError)
  if (typeof window.GET_MY_PRESENCE_LABEL !== 'function') {
    window.GET_MY_PRESENCE_LABEL = function() {
      try {
        const sess = (typeof GET_SESSION === 'function') ? GET_SESSION() : null;
        const u = (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
        if (sess && sess.role === 'gm') {
          const gm = (typeof GET_GM_NAME === 'function') ? GET_GM_NAME() : 'Мастер';
          return `👑 ${gm} (Мастер • #${sess.roomCode || '1001'})`;
        }
        if (sess && sess.role === 'player') {
          const cs = (typeof GC === 'function') ? GC() : [];
          const ch = cs[sess.playerIdx || (typeof PI !== 'undefined' ? PI : 0)];
          const name = (ch && ch.name) ? ch.name : ((u && u.displayName) || 'Игрок');
          return `⚔️ ${name} (Комната #${sess.roomCode || '1001'})`;
        }
        if (u && u.displayName) return `👤 ${u.displayName} (в Лобби)`;
      } catch (e) {}
      return '👤 Гость';
    };
  }

  // 2. Умное схлопывание фоновых каскадов RENDER_LOBBY_HTML() (Firebase-залпы при F5)
  let _lastUserActTs = 0;
  const markUserAct = () => { _lastUserActTs = performance.now(); };
  ['pointerdown', 'click', 'keydown', 'change', 'submit'].forEach(ev => {
    window.addEventListener(ev, markUserAct, true);
  });

  if (typeof window.RENDER_LOBBY_HTML === 'function') {
    const _ORIG_RENDER_LOBBY = window.RENDER_LOBBY_HTML;
    let _bgTimer = 0;
    let _bgRaf = 0;
    let _pendingHidden = false;
    let _inRender = false;

    const runRenderNow = () => {
      if (_bgTimer) { clearTimeout(_bgTimer); _bgTimer = 0; }
      if (_bgRaf) { cancelAnimationFrame(_bgRaf); _bgRaf = 0; }
      _pendingHidden = false;
      if (_inRender) return;
      _inRender = true;
      try {
        return _ORIG_RENDER_LOBBY();
      } finally {
        _inRender = false;
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && _pendingHidden) {
        _pendingHidden = false;
        if (!(typeof GET_SESSION === 'function' && GET_SESSION())) {
          runRenderNow();
        }
      }
    });

    window.RENDER_LOBBY_HTML = function() {
      // Любое действие пользователя, спин кейса или принудительный флаг — синхронно без задержек!
      const isUserDriven = (performance.now() - _lastUserActTs) < 350;
      const isCaseSpin = !!(window._ppUi && window._ppUi.caseSpinning);
      if (isUserDriven || isCaseSpin || window._forceSyncLobbyRender) {
        return runRenderNow();
      }

      // Если вкладка свернута — не перестраиваем DOM вхолостую, обновим при возврате на вкладку
      if (document.hidden) {
        _pendingHidden = true;
        return;
      }

      // Фоновые облачные обновления склеиваем в один плавный рендер (вместо 6–10 перерисовок подряд)
      if (_bgTimer) clearTimeout(_bgTimer);
      _bgTimer = setTimeout(() => {
        _bgTimer = 0;
        if (_bgRaf) return;
        _bgRaf = requestAnimationFrame(() => {
          _bgRaf = 0;
          if (!(typeof GET_SESSION === 'function' && GET_SESSION())) {
            runRenderNow();
          }
        });
      }, 90);
    };
  }
})();
