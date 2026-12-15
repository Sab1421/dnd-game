// ================================================================
// 🎲 dice_fx.js v21.0 — СВЕРХЛЁГКИЙ ЗАГРУЗЧИК (0 МС В ФОНЕ, 0 ЛИШНИХ СКАНОВ DOM!)
// • 0 мс на F5 и 0 КБ при наведении мышкой: Three.js + 3D-башни + HD-лотки + dice_fx_3d.js грузятся ТОЛЬКО по клику!
// • Точечные наблюдатели чата (WeakSet: каждое сообщение проверяется ровно 1 раз!)
// • Кэш каталога скинов O(1) + синхрон 3D-бросков комнаты (только при активной сессии)
// ================================================================
(function INIT_DICE_FX_SHELL() {
  if (window.__DICE_FX_SHELL || window.__DICE_FX_3D_LOADED) return;
  window.__DICE_FX_SHELL = true;

  const FB_ROOT = 'https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2';
  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const DEFAULT_DICE_SKIN = {
    id: 'dc_com_stone', name: 'Треснувший Камень', rarity: 'common',
    img: 'assets/dice/dc_com_stone.webp', hasPedestal: true, glow: '#9ca3af'
  };

  let savedThrowPower = 'normal', savedLightPreset = 'standard', savedSoundOn = true, savedSyncRolls = true, savedTrayId = 'classic_oak';
  try {
    const sp = localStorage.getItem('dnd_dice_throw_power_v1');
    if (['light', 'normal', 'strong'].includes(sp)) savedThrowPower = sp;
    const lp = localStorage.getItem('dnd_dice_light_preset_v1');
    if (['soft', 'standard', 'bright'].includes(lp)) savedLightPreset = lp;
    const sx = localStorage.getItem('dnd_dice_sfx_v1');
    if (sx === '0' || sx === 'false') savedSoundOn = false;
    const sy = localStorage.getItem('dnd_dice_room_sync_v1');
    if (sy === '0' || sy === 'false') savedSyncRolls = false;
    const stId = localStorage.getItem('dnd_dice_tray_skin_v1');
    if (stId && /^[a-z0-9_]{3,36}$/.test(stId)) savedTrayId = stId;
  } catch (e) {}

  window._dfxClientId = window._dfxClientId || ('dc_' + Math.random().toString(36).slice(2, 10));
  window._diceState = Object.assign({
    sides: 20, count: 1, mod: 0, mode: 'normal',
    throwPower: savedThrowPower, lightPreset: savedLightPreset,
    soundOn: savedSoundOn, syncRolls: savedSyncRolls,
    trayId: savedTrayId, postToChat: true, gmSecret: false, showSkinPicker: false, showTrayPicker: false,
    skinFilter: 'all', formulaDraft: '', inspectSides: 20,
    inspectViewMode: '3d', inspectAutoSpin: true, inspectShowAura: true,
    history: []
  }, window._diceState || {});

  const _me = document.currentScript || document.querySelector('script[src*="dice_fx.js"]');
  let _baseDir = '', _verQ = '?v=33';
  if (_me && _me.src) {
    const qIdx = _me.src.indexOf('?');
    const clean = qIdx >= 0 ? _me.src.slice(0, qIdx) : _me.src;
    _verQ = qIdx >= 0 ? _me.src.slice(qIdx) : '?v=33';
    const sl = clean.lastIndexOf('/');
    _baseDir = sl >= 0 ? clean.slice(0, sl + 1) : '';
  }

  function ENSURE_THUMB_CSS() {
    if (document.getElementById('dice-fx-thumb-css')) return;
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
        background: rgba(18,16,20,0.86) !important;
        border: 1px solid var(--ui-border-strong, #695c4c) !important;
        color: var(--ui-text, #e5e0d7) !important;
        border-radius: 7px !important; opacity: 0.90;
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
      .dfx-chat-card {
        display: flex; align-items: center; gap: 9px;
        width: 100%; max-width: 100%; box-sizing: border-box;
        margin: 2px 0 0; padding: 6px 9px 6px 7px;
        border-radius: 8px;
        background: rgba(12, 11, 16, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.11);
        border-left: 3px solid var(--dfx-rc-col, #d2b278);
        box-shadow: 0 2px 8px rgba(0,0,0,0.36);
        text-align: left;
      }
      .dfx-chat-card.is-crit20 {
        background: linear-gradient(105deg, rgba(66,42,8,0.88) 0%, rgba(24,16,6,0.90) 100%);
        border-color: rgba(253,224,71,0.55); border-left-color: #fde047;
        box-shadow: 0 0 14px rgba(250,204,21,0.22), 0 2px 10px rgba(0,0,0,0.48);
      }
      .dfx-chat-card.is-crit1 {
        background: linear-gradient(105deg, rgba(66,14,16,0.88) 0%, rgba(24,9,11,0.90) 100%);
        border-color: rgba(248,113,113,0.55); border-left-color: #f87171;
        box-shadow: 0 0 14px rgba(248,113,113,0.20), 0 2px 10px rgba(0,0,0,0.48);
      }
      .dfx-chat-icon {
        width: 32px; height: 32px; flex-shrink: 0; border-radius: 7px;
        background: rgba(8,7,12,0.82); border: 1px solid rgba(255,255,255,0.14);
        display: flex; align-items: center; justify-content: center; padding: 3px; box-sizing: border-box;
        cursor: pointer; transition: transform 0.16s ease, border-color 0.16s ease;
      }
      .dfx-chat-icon:hover { transform: scale(1.08); border-color: var(--dfx-rc-col, #fff); }
      .dfx-chat-icon img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .dfx-chat-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; line-height: 1.25; }
      .dfx-chat-top { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; font-size: 0.8rem; color: #e5e0d7; }
      .dfx-chat-formula { font-weight: 800; color: #fff; white-space: nowrap; }
      .dfx-chat-chip {
        display: inline-block; padding: 0 5px; border-radius: 5px; font-size: 0.71rem; font-weight: 700;
        background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #e5e0d7;
      }
      .dfx-chat-chip.is-drop { opacity: 0.45; text-decoration: line-through; }
      .dfx-chat-sub {
        display: flex; align-items: center; gap: 5px; flex-wrap: nowrap;
        min-width: 0; overflow: hidden; font-size: 0.72rem; color: #aaa296;
      }
      .dfx-chat-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; display: inline-block; }
      .dfx-chat-skin {
        cursor: pointer; font-weight: 700; color: var(--dfx-rc-col, #d2b278);
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
      }
      .dfx-chat-skin:hover { text-decoration: underline; }
      .dfx-chat-total {
        min-width: 32px; padding: 3px 8px; border-radius: 7px; text-align: center;
        font-size: 1.05rem; font-weight: 900; line-height: 1.15; flex-shrink: 0;
        background: rgba(0,0,0,0.52); border: 1px solid rgba(255,255,255,0.16);
        color: var(--dfx-rc-col, #fde68a); text-shadow: 0 1px 4px rgba(0,0,0,0.9);
      }
      .dfx-chat-card.is-crit20 .dfx-chat-total { color: #fde047; border-color: #fde047; background: rgba(180,83,9,0.34); }
      .dfx-chat-card.is-crit1 .dfx-chat-total { color: #fca5a5; border-color: #f87171; background: rgba(153,27,27,0.38); }
    `;
    document.head.appendChild(st);
  }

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

  let _loadPromise = null;
  function LOAD_SCRIPT(url) {
    return new Promise((resolve) => {
      const sc = document.createElement('script');
      sc.src = url; sc.async = true;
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
  function PRELOAD_HD_MODULES() {
    const jobs = [];
    if (!(window.__DICE_TOWER_DRAGON_V2 && window.__DICE_TOWER_DRAGON_V2.version === '3.0')) {
      jobs.push(LOAD_SCRIPT(_baseDir + 'dice_tower_dragon.js?v=2'));
    }
    if (!(window.__DICE_TOWER_CTHULHU_V2 && window.__DICE_TOWER_CTHULHU_V2.version === '3.0')) {
      jobs.push(LOAD_SCRIPT(_baseDir + 'dice_tower_cthulhu.js?v=2'));
    }
    if (!window.__DICE_TRAYS_HD_INIT) {
      jobs.push(LOAD_SCRIPT(_baseDir + 'dice_trays_hd.js?v=3'));
    }
    return jobs.length ? Promise.all(jobs) : Promise.resolve([]);
  }
  function ENSURE_DICE_3D_READY() {
    if (window.__DICE_FX_3D_LOADED) return Promise.resolve(true);
    if (_loadPromise) return _loadPromise;
    // Ленивая подгрузка по клику: сначала параллельно Three.js + обе 3D-башни + HD-лотки,
    // и сразу после перехватчика dice_trays_hd.js — сам dice_fx_3d.js (100% HD-графика без нагрузки на F5!)
    _loadPromise = Promise.all([
      PRELOAD_THREE(),
      PRELOAD_HD_MODULES()
    ]).then(() => LOAD_SCRIPT(_baseDir + 'dice_fx_3d.js' + _verQ))
      .then((ok3d) => {
        if (!ok3d && !window.__DICE_FX_3D_LOADED) _loadPromise = null;
        return !!window.__DICE_FX_3D_LOADED;
      });
    return _loadPromise;
  }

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
  MAKE_LAZY('OPEN_TRAY_INSPECT_MODAL', false);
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
  window.DICE_SET_SYNC_ROLLS = function(val) {
    window._diceState.syncRolls = !!val;
    try { localStorage.setItem('dnd_dice_room_sync_v1', val ? '1' : '0'); } catch (e) {}
    UPDATE_ROOM_DICE_SYNC();
  };
  window.DICE_SET_TRAY_SKIN = function(tid) {
    const clean = (tid && /^[a-z0-9_]{3,36}$/.test(String(tid))) ? String(tid) : 'classic_oak';
    window._diceState.trayId = clean;
    try { localStorage.setItem('dnd_dice_tray_skin_v1', clean); } catch (e) {}
  };

  // ================================================================
  // 🗂️ O(1) КЭШ КАТАЛОГА СКИНОВ (без повторной сортировки 55 скинов!)
  // ================================================================
  let _skinMapCache = null;
  function FIND_SKIN_IN_CATALOG(idOrName) {
    if (!idOrName) return null;
    if (!_skinMapCache) {
      const cat = (typeof window.PP_GET_DICE_SKIN_CATALOG === 'function') ? window.PP_GET_DICE_SKIN_CATALOG() : null;
      if (cat && Array.isArray(cat.skins) && cat.skins.length) {
        _skinMapCache = new Map();
        for (let i = 0; i < cat.skins.length; i++) {
          const s = cat.skins[i];
          if (s.id) _skinMapCache.set(String(s.id).toLowerCase(), s);
          if (s.name) _skinMapCache.set(String(s.name).trim().toLowerCase(), s);
        }
      }
    }
    if (!_skinMapCache) return null;
    return _skinMapCache.get(String(idOrName).trim().toLowerCase()) || null;
  }

  window.DICE_INSPECT_BY_REF = function(skinIdOrName) {
    const found = FIND_SKIN_IN_CATALOG(skinIdOrName);
    if (found && typeof window.PP_INSPECT_DICE_SKIN === 'function') {
      window.PP_INSPECT_DICE_SKIN(found.id);
      return;
    }
    const fallback = found || Object.assign({}, DEFAULT_DICE_SKIN, { name: String(skinIdOrName || 'Кость') });
    window.OPEN_DICE_INSPECT_MODAL(fallback, { owned: !!(found && found.owned), equipped: false });
  };

  // ================================================================
  // 📡 СИНХРОНИЗАЦИЯ 3D-БРОСКОВ В КОМНАТЕ (0 нагрузки вне комнаты / при выкл.)
  // ================================================================
  function GET_ROOM_SYNC_KEY() {
    const s = (typeof window.GET_SESSION === 'function') ? window.GET_SESSION() : null;
    if (!s) return '';
    const raw = s.roomId || s.roomCode || s.code || s.id || s.room || s.name || '';
    return String(raw).toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');
  }
  window.DICE_GET_ROOM_SYNC_KEY = GET_ROOM_SYNC_KEY;

  let _syncRoomKey = '';
  let _syncRef = null;
  let _syncCb = null;
  let _syncPoll = 0;
  let _syncJoinedAt = 0;
  const _seenRollIds = new Set();

  function STOP_ROOM_SYNC() {
    if (_syncRef && _syncCb) { try { _syncRef.off('value', _syncCb); } catch (e) {} }
    if (_syncPoll) { clearInterval(_syncPoll); _syncPoll = 0; }
    _syncRef = null; _syncCb = null; _syncRoomKey = '';
  }

  function HANDLE_INCOMING_ROOM_ROLL(data) {
    if (!data || typeof data !== 'object' || !data.rollId) return;
    if (_seenRollIds.has(data.rollId)) return;
    _seenRollIds.add(data.rollId);
    if (_seenRollIds.size > 60) {
      const first = _seenRollIds.values().next().value;
      _seenRollIds.delete(first);
    }
    if (data.senderId && data.senderId === window._dfxClientId) return;
    if (data.isSecret) return;
    const ts = Number(data.ts) || 0;
    if (!ts || ts < _syncJoinedAt - 1800 || (Date.now() - ts) > 14000) return;
    if (window._diceState.syncRolls === false) return;
    if (document.hidden) return;
    const skinObj = FIND_SKIN_IN_CATALOG(data.skinId || data.skinName) || {
      id: data.skinId || 'dc_com_stone',
      name: data.skinName || 'Кость',
      rarity: data.skinRarity || 'common',
      img: data.skinImg || DEFAULT_DICE_SKIN.img,
      glow: data.skinGlow || '#d2b278'
    };
    window.DICE_ROLL_VISUAL({
      sides: Number(data.sides) || 20,
      count: Number(data.count) || 1,
      mod: parseInt(data.mod, 10) || 0,
      mode: data.mode || 'normal',
      label: data.label || '',
      throwPower: data.throwPower || 'normal',
      trayOverride: data.trayId || '',
      skinOverride: skinObj,
      isRemote: true,
      remoteRaw: Array.isArray(data.raw) ? data.raw : null,
      remoteRoller: data.rollerName || 'Сопартиец',
      remoteIsGm: !!data.isGm,
      postToChat: false
    });
  }

  function ATTACH_FIREBASE_SYNC(rk) {
    if (window.firebase && firebase.apps && firebase.apps.length) {
      try {
        _syncRef = firebase.database().ref(`campaign_v2/room_dice_rolls/${rk}`);
        _syncCb = (snap) => { HANDLE_INCOMING_ROOM_ROLL(snap && snap.val ? snap.val() : null); };
        _syncRef.on('value', _syncCb);
        return true;
      } catch (e) {}
    }
    return false;
  }

  function UPDATE_ROOM_DICE_SYNC() {
    if (window._diceState.syncRolls === false) { STOP_ROOM_SYNC(); return; }
    const rk = GET_ROOM_SYNC_KEY();
    if (!rk) { STOP_ROOM_SYNC(); return; }
    if (rk === _syncRoomKey) {
      if (!_syncRef && ATTACH_FIREBASE_SYNC(rk) && _syncPoll) {
        clearInterval(_syncPoll); _syncPoll = 0;
      }
      return;
    }
    STOP_ROOM_SYNC();
    _syncRoomKey = rk;
    _syncJoinedAt = Date.now();
    if (ATTACH_FIREBASE_SYNC(rk)) return;
    _syncPoll = setInterval(() => {
      if (document.hidden || window._diceState.syncRolls === false) return;
      if (GET_ROOM_SYNC_KEY() !== rk) { STOP_ROOM_SYNC(); return; }
      if (ATTACH_FIREBASE_SYNC(rk)) { clearInterval(_syncPoll); _syncPoll = 0; return; }
      fetch(`${FB_ROOT}/room_dice_rolls/${encodeURIComponent(rk)}.json`)
        .then(r => r.ok ? r.json() : null)
        .then(d => { if (d) HANDLE_INCOMING_ROOM_ROLL(d); })
        .catch(() => {});
    }, 4500);
  }
  window.DICE_REFRESH_ROOM_SYNC = UPDATE_ROOM_DICE_SYNC;

  // ================================================================
  // 🎨 ТОЧЕЧНЫЙ ДЕКОРАТОР КАРТОЧЕК ЧАТА (WeakSet — каждое сообщение 1 раз!)
  // ================================================================
  const RAR_COL_MAP = { common: '#9ca3af', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#fbbf24', mythic: '#ff4d8d' };
  const ROLL_MSG_RE = /(👑\s*\[ГМ\]\s*)?🎲\s*(?:([^:\n]{1,42}):\s*)?(\d+d\d+(?:[+-]\d+)?)(?:\s*\((Преим\.|Помеха)\))?(?:\s*\[([^\]]+)\])?\s*=\s*(-?\d+)(?:\s*(💥[^(\n]*|💀[^(\n]*))?\s*\(([^)\n]+)\)/;
  const _checkedNodes = new WeakSet();

  function BUILD_CHAT_ROLL_CARD_HTML(m) {
    const isGm = !!m[1];
    const lbl = (m[2] || '').trim();
    const formula = m[3];
    const modeTxt = m[4] || '';
    const rawStr = m[5] || '';
    const total = m[6];
    const critRaw = (m[7] || '').trim();
    const skinName = (m[8] || '').trim();
    const isCrit20 = critRaw.includes('💥');
    const isCrit1 = critRaw.includes('💀');
    const found = FIND_SKIN_IN_CATALOG(skinName);
    const rar = (found && found.rarity) || 'common';
    const rCol = isCrit20 ? '#fde047' : (isCrit1 ? '#f87171' : (RAR_COL_MAP[rar] || '#d2b278'));
    const imgUrl = (found && found.img) || DEFAULT_DICE_SKIN.img;
    const inspectRef = (found && found.id) || skinName;

    let chipsHtml = '';
    if (rawStr) {
      const nums = rawStr.split(',').map(x => parseInt(x.trim(), 10)).filter(n => !isNaN(n));
      if (nums.length > 1) {
        let winIdx = -1;
        if (modeTxt === 'Преим.') winIdx = nums.indexOf(Math.max(...nums));
        else if (modeTxt === 'Помеха') winIdx = nums.indexOf(Math.min(...nums));
        chipsHtml = nums.map((n, idx) => `<span class="dfx-chat-chip ${winIdx >= 0 && idx !== winIdx ? 'is-drop' : ''}">${n}</span>`).join('');
      }
    }
    const critBadge = isCrit20
      ? `<span style="color:#fde047; font-weight:900;">💥 Крит успех!</span>`
      : (isCrit1 ? `<span style="color:#fca5a5; font-weight:900;">💀 Крит неудача</span>` : '');
    const gmBadge = isGm ? `<span style="color:#fbbf24; font-weight:800;">👑 ГМ</span>` : '';
    const lblHtml = lbl ? `<span style="color:#d6cfc2;">${ESC(lbl)}:</span>` : '';
    const modeHtml = modeTxt ? `<span style="color:#93c5fd; font-size:0.7rem;">(${ESC(modeTxt)})</span>` : '';
    const cardCls = isCrit20 ? 'is-crit20' : (isCrit1 ? 'is-crit1' : '');

    return `<div class="dfx-chat-card ${cardCls}" style="--dfx-rc-col:${rCol};" data-dfx-roll-card="1">` +
      `<div class="dfx-chat-icon" title="Нажмите для 3D-осмотра: ${ESC(skinName)}" onclick="event.stopPropagation(); DICE_INSPECT_BY_REF('${ESC_JS(inspectRef)}')">` +
        `<img src="${ESC(imgUrl)}" alt="${ESC(skinName)}" loading="lazy">` +
      `</div>` +
      `<div class="dfx-chat-body">` +
        `<div class="dfx-chat-top">${gmBadge}${lblHtml}<span class="dfx-chat-formula">🎲 ${ESC(formula)}</span>${modeHtml}${chipsHtml}</div>` +
        `<div class="dfx-chat-sub"><span class="dfx-chat-dot" style="background:${rCol};"></span>` +
          `<span class="dfx-chat-skin" title="Открыть 3D-осмотр скина: ${ESC(skinName)}" onclick="event.stopPropagation(); DICE_INSPECT_BY_REF('${ESC_JS(inspectRef)}')">${ESC(skinName)}</span>${critBadge}` +
        `</div>` +
      `</div>` +
      `<div class="dfx-chat-total">${ESC(total)}</div>` +
    `</div>`;
  }

  function UPGRADE_ROLL_NODE(el) {
    if (!el || el.nodeType !== 1) return;
    const txtNodeTarget = el.querySelector ? (el.querySelector('.pp-ch-msg-text') || el.querySelector('.hub-chat-text') || el) : el;
    if (_checkedNodes.has(txtNodeTarget)) return;
    _checkedNodes.add(txtNodeTarget);
    if (txtNodeTarget.querySelector && txtNodeTarget.querySelector('.dfx-chat-card')) {
      if (txtNodeTarget.classList) txtNodeTarget.classList.add('has-roll-card');
      return;
    }
    const txt = txtNodeTarget.textContent || '';
    if (txt.indexOf('🎲') === -1 || txt.indexOf('=') === -1) return;
    const m = txt.match(ROLL_MSG_RE);
    if (!m) return;
    ENSURE_THUMB_CSS();
    const cardHtml = BUILD_CHAT_ROLL_CARD_HTML(m);
    const fullMatch = m[0];
    if (txtNodeTarget.classList) txtNodeTarget.classList.add('has-roll-card');
    const walker = document.createTreeWalker(txtNodeTarget, NodeFilter.SHOW_TEXT);
    let targetNode = null;
    while (walker.nextNode()) {
      if (walker.currentNode.nodeValue && walker.currentNode.nodeValue.indexOf('🎲') !== -1) {
        targetNode = walker.currentNode;
        break;
      }
    }
    if (targetNode) {
      const nv = targetNode.nodeValue;
      const idx = nv.indexOf(fullMatch);
      if (idx >= 0) {
        const before = nv.slice(0, idx).trim();
        const after = nv.slice(idx + fullMatch.length).trim();
        const wrap = document.createElement('div');
        wrap.style.width = '100%';
        wrap.innerHTML = (before ? `<div style="font-size:0.76rem; color:#c8c2b8; margin-bottom:3px;">${ESC(before)}</div>` : '') + cardHtml + (after ? `<div style="font-size:0.78rem; margin-top:3px;">${ESC(after)}</div>` : '');
        targetNode.parentNode.replaceChild(wrap, targetNode);
        return;
      }
    }
    const idxAll = txt.indexOf(fullMatch);
    const prefix = idxAll > 0 ? txt.slice(0, idxAll).trim() : '';
    txtNodeTarget.innerHTML = (prefix ? `<div style="font-size:0.75rem; color:#c8c2b8; margin-bottom:3px;">${ESC(prefix)}</div>` : '') + cardHtml;
  }

  const _chatObserved = new WeakSet();
  function ATTACH_CHAT_OBSERVER(container) {
    if (!container || _chatObserved.has(container)) return;
    _chatObserved.add(container);
    Array.from(container.children).forEach(UPGRADE_ROLL_NODE);
    const cObs = new MutationObserver((muts) => {
      for (let i = 0; i < muts.length; i++) {
        const added = muts[i].addedNodes;
        for (let j = 0; j < added.length; j++) {
          const nd = added[j];
          if (nd && nd.nodeType === 1) UPGRADE_ROLL_NODE(nd);
        }
      }
    });
    cObs.observe(container, { childList: true });
  }

  function RENAME_PROFILE_INSPECT_BTNS(root) {
    if (!root || !root.querySelectorAll) return;
    const btns = root.querySelectorAll('.dfx4-test-btn');
    for (let i = 0; i < btns.length; i++) {
      if (btns[i].textContent && btns[i].textContent.trim() === '👁️ Осмотр') {
        btns[i].textContent = '👁️ 3D-осмотр';
      }
    }
  }

  function INJECT_DICE_BUTTONS() {
    ENSURE_THUMB_CSS();

    const nav = document.querySelector('.hub-nav-bar');
    if (nav && !document.getElementById('dice-hub-nav-btn')) {
      const anchor = nav.querySelector('#sn-hub-nav-btn') || nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
      if (anchor) {
        const btn = document.createElement('button');
        btn.id = 'dice-hub-nav-btn'; btn.className = 'btn-small';
        btn.title = '3D-Лоток кубиков D&D и скины'; btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        anchor.after(btn);
      }
    }

    const leftCol = document.getElementById('left-column');
    if (leftCol && !document.getElementById('dice-game-btn')) {
      const btn = document.createElement('button');
      btn.id = 'dice-game-btn'; btn.textContent = '🎲 Кубики и скины';
      btn.title = 'Открыть 3D-лоток кубиков и сменить скин прямо в комнате';
      btn.onclick = () => window.OPEN_DICE_TRAY();
      const invBtn = leftCol.querySelector('button[onclick*="openInventory"]');
      if (invBtn) invBtn.after(btn); else leftCol.appendChild(btn);
    }

    const gmMenu = document.getElementById('gm-left-menu');
    if (gmMenu && !document.getElementById('dice-gm-btn')) {
      const firstPanel = gmMenu.querySelector('.panel');
      const btnWrap = (firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]')) || firstPanel || gmMenu;
      if (btnWrap) {
        const btn = document.createElement('button');
        btn.id = 'dice-gm-btn'; btn.textContent = '🎲 Кубики и скины (3D)';
        btn.title = '3D-броски кубиков ГМ (в т.ч. скрытые за ширмой) и выбор скина кубов';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        btnWrap.appendChild(btn);
      }
    }

    ATTACH_CHAT_OBSERVER(document.getElementById('chat-messages'));
    ATTACH_CHAT_OBSERVER(document.getElementById('hub-chat-messages'));
    UPDATE_ROOM_DICE_SYNC();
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

  // Сверхлёгкий наблюдатель: игнорирует 99% мутаций за <0.01 мс и не сканирует весь DOM!
  let _obsTimer = 0;
  const _obs = new MutationObserver((muts) => {
    let needUI = false;
    for (let i = 0; i < muts.length; i++) {
      const added = muts[i].addedNodes;
      for (let j = 0; j < added.length; j++) {
        const nd = added[j];
        if (!nd || nd.nodeType !== 1) continue;
        const id = nd.id || '';
        const cl = typeof nd.className === 'string' ? nd.className : '';
        if (cl.indexOf('dfx4-card-stage') !== -1 || cl.indexOf('pp-') !== -1 || id.indexOf('profile') !== -1) {
          RENAME_PROFILE_INSPECT_BTNS(nd);
        }
        if (id === 'hub-chat-messages' || id === 'chat-messages') {
          ATTACH_CHAT_OBSERVER(nd);
        } else if (cl.indexOf('hub-chat-msg') !== -1 || cl.indexOf('pp-ch-msg-text') !== -1) {
          UPGRADE_ROLL_NODE(nd);
        } else if (
          id === 'gm-left-menu' || id === 'home-hub-overlay' ||
          cl.indexOf('hub-nav-bar') !== -1 ||
          (!document.getElementById('dice-hub-nav-btn') && nd.querySelector && nd.querySelector('.hub-nav-bar')) ||
          (!document.getElementById('dice-gm-btn') && nd.querySelector && nd.querySelector('#gm-left-menu'))
        ) {
          needUI = true;
        }
      }
    }
    if (!needUI || _obsTimer) return;
    _obsTimer = setTimeout(() => { _obsTimer = 0; INJECT_DICE_BUTTONS(); }, 600);
  });

  const startWatch = () => {
    INJECT_DICE_BUTTONS();
    RENAME_PROFILE_INSPECT_BTNS(document);
    if (document.body) _obs.observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch);
  else startWatch();
})();
