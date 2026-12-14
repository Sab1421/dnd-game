// ================================================================
// 🎲 dice_fx.js v19.0 — СВЕРХЛЁГКИЙ ЗАГРУЗЧИК (~6 КБ, 0 МС НА F5!)
// • При загрузке сайта НЕ качает Three.js, НЕ парсит 3D-движок и НЕ трогает WebGL!
// • Вся 3D-графика и 55 скинов (dice_fx_3d.js + three.min.js) подгружаются
//   параллельно и мгновенно ТОЛЬКО при наведении/клике на «Кубы», «Осмотр» или броске!
// ================================================================
(function INIT_DICE_FX_SHELL() {
  if (window.__DICE_FX_SHELL || window.__DICE_FX_3D_LOADED) return;
  window.__DICE_FX_SHELL = true;

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const DEFAULT_DICE_SKIN = {
    id: 'dc_com_stone', name: 'Треснувший Камень', rarity: 'common',
    img: 'assets/dice/dc_com_stone.webp', hasPedestal: true, glow: '#9ca3af'
  };

  let savedThrowPower = 'normal', savedLightPreset = 'standard', savedSoundOn = true;
  try {
    const sp = localStorage.getItem('dnd_dice_throw_power_v1');
    if (['light', 'normal', 'strong'].includes(sp)) savedThrowPower = sp;
    const lp = localStorage.getItem('dnd_dice_light_preset_v1');
    if (['soft', 'standard', 'bright'].includes(lp)) savedLightPreset = lp;
    const sx = localStorage.getItem('dnd_dice_sfx_v1');
    if (sx === '0' || sx === 'false') savedSoundOn = false;
  } catch (e) {}

  window._diceState = Object.assign({
    sides: 20, count: 1, mod: 0, mode: 'normal',
    throwPower: savedThrowPower, lightPreset: savedLightPreset, soundOn: savedSoundOn,
    postToChat: true, gmSecret: false, showSkinPicker: false,
    skinFilter: 'all', formulaDraft: '', inspectSides: 20, history: []
  }, window._diceState || {});

  // Запоминаем путь и ?v=... прямо из тега <script src="dice_fx.js?v=...">
  const _me = document.currentScript || document.querySelector('script[src*="dice_fx.js"]');
  let _baseDir = '', _verQ = '?v=28';
  if (_me && _me.src) {
    const qIdx = _me.src.indexOf('?');
    const clean = qIdx >= 0 ? _me.src.slice(0, qIdx) : _me.src;
    _verQ = qIdx >= 0 ? _me.src.slice(qIdx) : '?v=28';
    const sl = clean.lastIndexOf('/');
    _baseDir = sl >= 0 ? clean.slice(0, sl + 1) : '';
  }

  function ENSURE_THUMB_CSS() {
    if (document.getElementById('dice-fx-css-v65') || document.getElementById('dice-fx-thumb-css')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-thumb-css';
    st.textContent = `
      .dfx4-card-stage {
        position: relative; height: 146px; border-radius: 10px;
        background: radial-gradient(ellipse at 50% 24%, rgba(255,255,255,0.05) 0%, #141218 58%, #0c0b0f 100%);
        border: 1px solid var(--ui-border, #3e372f);
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; cursor: pointer; transition: border-color 0.2s ease;
      }
      .dfx4-card-stage:hover { border-color: var(--ui-accent, #d2b278); }
      .dfx4-test-btn {
        position: absolute; top: 7px; right: 7px; z-index: 7;
        padding: 3px 8px !important; font-size: 0.7rem !important;
        background: rgba(18,16,20,0.85) !important;
        border: 1px solid var(--ui-border-strong, #695c4c) !important;
        color: var(--ui-text, #e5e0d7) !important;
        border-radius: 7px !important; opacity: 0.88;
      }
      .dfx4-card-stage:hover .dfx4-test-btn { opacity: 1; border-color: var(--ui-accent, #d2b278) !important; }
      .dfx6-thumb-wrap { position: relative; display: inline-flex; align-items: center; justify-content: center; user-select: none; }
      .dfx6-thumb-img { display: block; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 8px 14px rgba(0,0,0,0.72)); transition: transform 0.22s ease; }
      .dfx4-card-stage:hover .dfx6-thumb-img { transform: translateY(-3px) scale(1.05); }
      .dfx6-loader-ov {
        position: fixed; inset: 0; z-index: 99200;
        background: radial-gradient(ellipse at 50% 44%, rgba(16,13,20,0.89) 0%, rgba(5,4,8,0.96) 100%);
        display: flex; align-items: center; justify-content: center;
        color: #e6c88c; font: 700 1rem/1.4 Georgia, serif; letter-spacing: 0.4px;
      }
    `;
    document.head.appendChild(st);
  }

  // Лёгкие превью карточек в Профиле (работают мгновенно без 3D-движка!)
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 118, opts = {}) {
    ENSURE_THUMB_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const imgUrl = s.img || DEFAULT_DICE_SKIN.img;
    if (opts.static) {
      return `<img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }
    return `<span class="dfx6-thumb-wrap" style="width:${size}px; height:${size}px;"><img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" class="dfx6-thumb-img" loading="lazy"></span>`;
  };
  window.DICE_RENDER_PREVIEW_SVG = (skinCfg, size = 64) => window.DICE_RENDER_SHOWCASE_HTML(skinCfg, size, { static: true });
  window.DICE_ACTIVATE_FX_IN = function() {};

  // Параллельная ленивая подгрузка Three.js + dice_fx_3d.js (вызывается 1 раз при первом взаимодействии с кубами!)
  let _loadPromise = null;
  function LOAD_SCRIPT(url) {
    return new Promise((resolve) => {
      const sc = document.createElement('script');
      sc.src = url;
      sc.async = true;
      sc.onload = () => resolve(true);
      sc.onerror = () => resolve(false);
      document.head.appendChild(sc);
    });
  }
  function PRELOAD_THREE() {
    if (window.THREE && window.THREE.WebGLRenderer) return Promise.resolve(true);
    return LOAD_SCRIPT('https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js')
      .then(ok => (ok && window.THREE) ? true : LOAD_SCRIPT('https://unpkg.com/three@0.147.0/build/three.min.js'));
  }
  function ENSURE_DICE_3D_READY() {
    if (window.__DICE_FX_3D_LOADED) return Promise.resolve(true);
    if (_loadPromise) return _loadPromise;
    _loadPromise = Promise.all([
      LOAD_SCRIPT(_baseDir + 'dice_fx_3d.js' + _verQ),
      PRELOAD_THREE()
    ]).then(([ok3d]) => {
      if (!ok3d && !window.__DICE_FX_3D_LOADED) _loadPromise = null;
      return !!window.__DICE_FX_3D_LOADED;
    });
    return _loadPromise;
  }

  // Лёгкие заглушки — при первом вызове мгновенно подгружают 3D-движок и перенаправляют вызов!
  function MAKE_LAZY(fnName, showSpinner) {
    window[fnName] = function() {
      const args = arguments;
      if (window.__DICE_FX_3D_LOADED) return;
      let sp = null;
      if (showSpinner && !document.getElementById('dice-fx-overlay')) {
        ENSURE_THUMB_CSS();
        sp = document.createElement('div');
        sp.id = 'dice-fx-overlay';
        sp.className = 'dfx6-loader-ov';
        sp.innerHTML = '<div>🎲 Загрузка 3D-лотка...</div>';
        document.body.appendChild(sp);
      }
      return ENSURE_DICE_3D_READY().then((ok) => {
        if (sp && sp.isConnected && !ok) sp.remove();
        if (ok && typeof window[fnName] === 'function' && window[fnName] !== thisFn) {
          return window[fnName].apply(window, args);
        }
      });
    };
    const thisFn = window[fnName];
  }

  MAKE_LAZY('OPEN_DICE_TRAY', false);
  MAKE_LAZY('OPEN_DICE_INSPECT_MODAL', false);
  MAKE_LAZY('DICE_ROLL_VISUAL', true);
  MAKE_LAZY('DICE_TRAY_ROLL_NOW', true);
  MAKE_LAZY('DICE_QUICK_PRESET', true);
  MAKE_LAZY('DICE_ROLL_FORMULA_INPUT', true);
  MAKE_LAZY('DICE_EQUIP_SKIN_IN_TRAY', false);
  window.RENDER_DICE_TRAY_IF_OPEN = function() {};
  window.RENDER_DICE_TRAY = function() {};
  window.DICE_SET_THROW_POWER = function(pw) {
    const clean = ['light', 'normal', 'strong'].includes(pw) ? pw : 'normal';
    window._diceState.throwPower = clean;
    try { localStorage.setItem('dnd_dice_throw_power_v1', clean); } catch (e) {}
  };
  window.DICE_SET_LIGHT_PRESET = function(lp) {
    const clean = ['soft', 'standard', 'bright'].includes(lp) ? lp : 'standard';
    window._diceState.lightPreset = clean;
    try { localStorage.setItem('dnd_dice_light_preset_v1', clean); } catch (e) {}
  };
  window.DICE_TOGGLE_SOUND = function() {
    const next = window._diceState.soundOn === false;
    window._diceState.soundOn = next;
    try { localStorage.setItem('dnd_dice_sfx_v1', next ? '1' : '0'); } catch (e) {}
  };

  function INJECT_DICE_BUTTONS() {
    ENSURE_THUMB_CSS();
    const attachHoverPreload = (btn) => {
      btn.addEventListener('mouseenter', () => { ENSURE_DICE_3D_READY(); }, { once: true, passive: true });
    };

    const nav = document.querySelector('.hub-nav-bar');
    if (nav && !nav.querySelector('#dice-hub-nav-btn')) {
      const anchor = nav.querySelector('#sn-hub-nav-btn') || nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
      if (anchor) {
        const btn = document.createElement('button');
        btn.id = 'dice-hub-nav-btn'; btn.className = 'btn-small';
        btn.title = '3D-Лоток кубиков D&D и скины'; btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        attachHoverPreload(btn);
        anchor.after(btn);
      }
    }

    const leftCol = document.getElementById('left-column');
    if (leftCol && !leftCol.querySelector('#dice-game-btn')) {
      const btn = document.createElement('button');
      btn.id = 'dice-game-btn'; btn.textContent = '🎲 Кубики и скины';
      btn.title = 'Открыть 3D-лоток кубиков и сменить скин прямо в комнате';
      btn.onclick = () => window.OPEN_DICE_TRAY();
      attachHoverPreload(btn);
      const invBtn = leftCol.querySelector('button[onclick*="openInventory"]');
      if (invBtn) invBtn.after(btn); else leftCol.appendChild(btn);
    }

    const gmMenu = document.getElementById('gm-left-menu');
    if (gmMenu && !gmMenu.querySelector('#dice-gm-btn')) {
      const firstPanel = gmMenu.querySelector('.panel');
      const btnWrap = (firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]')) || firstPanel || gmMenu;
      if (btnWrap) {
        const btn = document.createElement('button');
        btn.id = 'dice-gm-btn'; btn.textContent = '🎲 Кубики и скины (3D)';
        btn.title = '3D-броски кубиков ГМ (в т.ч. скрытые за ширмой) и выбор скина кубов';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        attachHoverPreload(btn);
        btnWrap.appendChild(btn);
      }
    }
  }

  ['RENDER_LOBBY_HTML', 'RENDER_GM_LEFT_COLUMN', 'APPLY_ROLE_VIEW'].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig === 'function') {
      window[fnName] = function() {
        const r = orig.apply(this, arguments);
        INJECT_DICE_BUTTONS();
        return r;
      };
    }
  });

  // Лёгкий дебаунсированный наблюдатель (450мс) только для динамически появляющейся навигации Хаба/ГМ
  let _obsTimer = 0;
  const _obs = new MutationObserver(() => {
    if (_obsTimer) return;
    _obsTimer = setTimeout(() => { _obsTimer = 0; INJECT_DICE_BUTTONS(); }, 450);
  });

  const startWatch = () => {
    INJECT_DICE_BUTTONS();
    if (document.body) _obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch);
  else startWatch();
})();
