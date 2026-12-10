// ================================================================
// 🔔 ЕДИНАЯ СИСТЕМА УВЕДОМЛЕНИЙ САЙТА (site_notifications.js)
// Браузерные Web Push / Notification API, звуковые сигналы (Web Audio),
// пульсирующий индикатор во вкладке при свернутом окне, единый Центр
// уведомлений и связка с Личкой, Друзьями/Инвайтами/LFG, Форумом и Боем
// Хранится локально + опционально синхронизируется в campaign_v2/user_notif_prefs/{login}
// ================================================================
(function INIT_SITE_NOTIFICATIONS_V1_1() {
  if (window.__SITE_NOTIFICATIONS_LOADED) return;
  window.__SITE_NOTIFICATIONS_LOADED = true;
  const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
  const LS_PREFS_KEY = 'dnd_site_notif_prefs_v1';
  const LS_FEED_KEY = 'dnd_site_notif_feed_v1';

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

  const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
  const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
  const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };

  const DEFAULT_PREFS = {
    enabled: true,
    sound: true,
    soundVolume: 0.35,
    browserPush: false,
    tabAlert: true,
    categories: {
      dm: true,
      social: true,
      forum: true,
      combat: true,
      system: true
    },
    quietHours: {
      enabled: false,
      start: '23:00',
      end: '08:00'
    }
  };

  window._snPrefs = Object.assign({}, DEFAULT_PREFS, {
    categories: Object.assign({}, DEFAULT_PREFS.categories),
    quietHours: Object.assign({}, DEFAULT_PREFS.quietHours)
  });
  window._snFeed = []; // [{ id, cat, title, body, ts, read, actionType, actionPayload }]
  window._snUi = {
    filter: 'all', // 'all' | 'unread' | 'dm' | 'social' | 'forum' | 'combat'
    showSettings: false
  };

  let baseDocTitle = document.title || 'D&D Таверна';
  let tabBlinkTimer = null;
  let tabBlinkState = false;
  let audioCtx = null;
  let seenKeys = new Set();
  let initializedSnapshot = false;
  let toastTimer = null;

  // ================================================================
  // 1. НАСТРОЙКИ И ЛЕНТА УВЕДОМЛЕНИЙ
  // ================================================================
  function LOAD_LOCAL_STATE() {
    try {
      const p = JSON.parse(localStorage.getItem(LS_PREFS_KEY) || 'null');
      if (p && typeof p === 'object') {
        window._snPrefs = Object.assign({}, DEFAULT_PREFS, p, {
          categories: Object.assign({}, DEFAULT_PREFS.categories, p.categories || {}),
          quietHours: Object.assign({}, DEFAULT_PREFS.quietHours, p.quietHours || {})
        });
      }
      const f = JSON.parse(localStorage.getItem(LS_FEED_KEY) || '[]');
      if (Array.isArray(f)) {
        window._snFeed = f.slice(0, 80);
      }
    } catch (e) {}
  }

  function SAVE_LOCAL_STATE() {
    try {
      localStorage.setItem(LS_PREFS_KEY, JSON.stringify(window._snPrefs));
      localStorage.setItem(LS_FEED_KEY, JSON.stringify((window._snFeed || []).slice(0, 80)));
    } catch (e) {}
  }

  function SYNC_PREFS_TO_CLOUD() {
    const k = CUR_LOGIN();
    if (!k) return;
    if (window.firebase && firebase.apps && firebase.apps.length) {
      firebase.database().ref(`campaign_v2/user_notif_prefs/${k}`).set(window._snPrefs).catch(() => {});
    } else {
      fetch(`${FB_ROOT}/user_notif_prefs/${encodeURIComponent(k)}.json`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(window._snPrefs)
      }).catch(() => {});
    }
  }

  function LOAD_PREFS_FROM_CLOUD() {
    const k = CUR_LOGIN();
    if (!k) return;
    fetch(`${FB_ROOT}/user_notif_prefs/${encodeURIComponent(k)}.json`)
      .then(r => r.ok ? r.json() : null)
      .then(val => {
        if (val && typeof val === 'object') {
          window._snPrefs = Object.assign({}, DEFAULT_PREFS, val, {
            categories: Object.assign({}, DEFAULT_PREFS.categories, val.categories || {}),
            quietHours: Object.assign({}, DEFAULT_PREFS.quietHours, val.quietHours || {})
          });
          SAVE_LOCAL_STATE();
          RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
        }
      }).catch(() => {});
  }

  function IS_QUIET_HOURS_NOW() {
    const qh = window._snPrefs && window._snPrefs.quietHours;
    if (!qh || !qh.enabled) return false;
    const now = new Date();
    const curMin = now.getHours() * 60 + now.getMinutes();
    const parseHM = str => {
      const m = String(str || '00:00').match(/^(\d{1,2}):(\d{2})$/);
      if (!m) return 0;
      return (Math.min(23, parseInt(m[1], 10)) * 60) + Math.min(59, parseInt(m[2], 10));
    };
    const startMin = parseHM(qh.start);
    const endMin = parseHM(qh.end);
    if (startMin === endMin) return false;
    if (startMin < endMin) return curMin >= startMin && curMin < endMin;
    return curMin >= startMin || curMin < endMin;
  }

  function UNREAD_NOTIF_COUNT() {
    return (window._snFeed || []).filter(n => n && !n.read).length;
  }

  // ================================================================
  // 2. ЗВУКОВЫЕ СИГНАЛЫ (WEB AUDIO API) И PUSH / ВКЛАДКА
  // ================================================================
  function PLAY_NOTIF_CHIME(cat) {
    const prefs = window._snPrefs;
    if (!prefs || !prefs.enabled || !prefs.sound) return;
    if (IS_QUIET_HOURS_NOW()) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

      const now = audioCtx.currentTime;
      const vol = Math.max(0.02, Math.min(0.8, Number(prefs.soundVolume) || 0.35));

      const tone = (freq, startOffset, dur, type = 'triangle') => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + startOffset);
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(vol, now + startOffset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
      };

      if (cat === 'combat') {
        tone(587.33, 0, 0.14, 'sawtooth');
        tone(880, 0.12, 0.22, 'triangle');
      } else if (cat === 'dm') {
        tone(659.25, 0, 0.16, 'sine');
        tone(783.99, 0.13, 0.22, 'sine');
      } else {
        tone(523.25, 0, 0.16, 'triangle');
        tone(659.25, 0.12, 0.22, 'triangle');
      }
    } catch (e) {}
  }

  function SEND_BROWSER_PUSH(title, body, tag) {
    const prefs = window._snPrefs;
    if (!prefs || !prefs.enabled || !prefs.browserPush) return;
    if (IS_QUIET_HOURS_NOW()) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      const n = new Notification(title, {
        body: String(body || '').slice(0, 180),
        tag: tag || undefined,
        renotify: true,
        silent: true
      });
      n.onclick = () => {
        try { window.focus(); } catch (e) {}
        window.OPEN_SITE_NOTIFICATIONS_MODAL();
        n.close();
      };
    } catch (e) {}
  }

  function START_TAB_ALERT(badgeText) {
    const prefs = window._snPrefs;
    if (!prefs || !prefs.enabled || !prefs.tabAlert) return;
    if (document.visibilityState === 'visible') return;
    if (tabBlinkTimer) return;
    const alertLabel = badgeText || '🔔 Новое уведомление';
    tabBlinkTimer = setInterval(() => {
      if (document.visibilityState === 'visible' && UNREAD_NOTIF_COUNT() === 0) {
        STOP_TAB_ALERT();
        return;
      }
      tabBlinkState = !tabBlinkState;
      document.title = tabBlinkState ? `${alertLabel} — ${baseDocTitle}` : baseDocTitle;
    }, 1100);
  }

  function STOP_TAB_ALERT() {
    if (tabBlinkTimer) {
      clearInterval(tabBlinkTimer);
      tabBlinkTimer = null;
    }
    tabBlinkState = false;
    document.title = baseDocTitle;
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      STOP_TAB_ALERT();
    }
  });

  // ================================================================
  // 3. ЕДИНАЯ ТОЧКА ВХОДА: PUSH_SITE_NOTIFICATION
  // ================================================================
  window.PUSH_SITE_NOTIFICATION = function(opts = {}) {
    const cat = opts.cat || 'system';
    const prefs = window._snPrefs || DEFAULT_PREFS;
    if (!prefs.enabled) return;
    if (prefs.categories && prefs.categories[cat] === false) return;

    const dedupeKey = opts.dedupeKey ? String(opts.dedupeKey) : '';
    if (dedupeKey && seenKeys.has(dedupeKey)) return;
    if (dedupeKey) {
      seenKeys.add(dedupeKey);
      if (seenKeys.size > 400) {
        const first = seenKeys.values().next().value;
        seenKeys.delete(first);
      }
    }

    const item = {
      id: 'sn_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      cat,
      title: String(opts.title || 'Уведомление').slice(0, 110),
      body: String(opts.body || '').slice(0, 260),
      ts: Number(opts.ts) || Date.now(),
      read: false,
      actionType: opts.actionType || 'center',
      actionPayload: opts.actionPayload || null
    };

    window._snFeed = [item].concat((window._snFeed || []).filter(x => x && x.id)).slice(0, 80);
    SAVE_LOCAL_STATE();
    UPDATE_NOTIF_BADGES();
    RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();

    if (opts.silent !== true) {
      PLAY_NOTIF_CHIME(cat);
      SEND_BROWSER_PUSH(item.title, item.body, item.cat);
      START_TAB_ALERT(`🔔 ${item.title}`);
      if (opts.toast !== false && !IS_QUIET_HOURS_NOW()) {
        SHOW_SN_TOAST(item);
      }
    }
  };

  function SHOW_SN_TOAST(item) {
    let box = document.getElementById('sn-live-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'sn-live-toast';
      box.style.cssText = [
        'position:fixed', 'top:18px', 'right:20px', 'max-width:340px',
        'background:var(--ui-panel,#221f1c)', 'border:2px solid var(--ui-accent,#d2b278)',
        'border-radius:11px', 'padding:11px 14px', 'color:var(--ui-text,#e5e0d7)',
        'box-shadow:0 12px 30px rgba(0,0,0,0.88)', 'z-index:96300',
        'cursor:pointer', 'text-align:left'
      ].join(';');
      document.body.appendChild(box);
    }
    const catIcon = item.cat === 'dm' ? '✉️' : (item.cat === 'social' ? '🤝' : (item.cat === 'forum' ? '🏛️' : (item.cat === 'combat' ? '⚔️' : '🔔')));
    box.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:3px;">
        <span style="font-size:0.8rem; color:var(--ui-accent,#d2b278); font-weight:700;">${catIcon} ${ESC(item.title)}</span>
        <span style="font-size:0.7rem; color:var(--ui-muted,#888);">сейчас</span>
      </div>
      <div style="font-size:0.85rem; line-height:1.35;">${ESC(item.body)}</div>
    `;
    box.style.display = 'block';
    box.onclick = () => {
      box.style.display = 'none';
      window.SN_TRIGGER_ACTION(item.id);
    };
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (box) box.style.display = 'none'; }, 5500);
  }

  // ================================================================
  // 4. ДЕЙСТВИЯ ИЗ ЦЕНТРА УВЕДОМЛЕНИЙ И НАСТРОЙКИ
  // ================================================================
  window.SN_MARK_READ = function(id) {
    (window._snFeed || []).forEach(n => { if (!id || n.id === id) n.read = true; });
    SAVE_LOCAL_STATE();
    UPDATE_NOTIF_BADGES();
    if (UNREAD_NOTIF_COUNT() === 0) STOP_TAB_ALERT();
    RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
  };

  window.SN_CLEAR_FEED = function() {
    window._snFeed = [];
    SAVE_LOCAL_STATE();
    UPDATE_NOTIF_BADGES();
    STOP_TAB_ALERT();
    RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
  };

  window.SN_TRIGGER_ACTION = function(id) {
    const item = (window._snFeed || []).find(n => n.id === id);
    if (!item) return;
    item.read = true;
    SAVE_LOCAL_STATE();
    UPDATE_NOTIF_BADGES();
    if (UNREAD_NOTIF_COUNT() === 0) STOP_TAB_ALERT();

    const modal = document.getElementById('site-notif-modal');
    if (modal) modal.classList.remove('active');

    const p = item.actionPayload || {};
    if (item.actionType === 'dm' && p.peer && typeof window.OPEN_USER_DM_MODAL === 'function') {
      window.OPEN_USER_DM_MODAL(p.peer);
    } else if (item.actionType === 'social' && typeof window.OPEN_PARTY_SOCIAL_MODAL === 'function') {
      window.OPEN_PARTY_SOCIAL_MODAL(p.tab || 'invites');
    } else if (item.actionType === 'forum' && typeof window.SET_HUB_MAIN_TAB === 'function') {
      window.SET_HUB_MAIN_TAB('forum');
      if (p.threadId && typeof window.TF_OPEN_THREAD === 'function') {
        setTimeout(() => window.TF_OPEN_THREAD(p.threadId, 'last'), 80);
      }
    } else {
      window.OPEN_SITE_NOTIFICATIONS_MODAL();
    }
  };

  window.SN_TOGGLE_PREF = function(key, subKey) {
    const prefs = window._snPrefs;
    if (key === 'categories' && subKey) {
      prefs.categories[subKey] = !prefs.categories[subKey];
    } else if (key === 'quiet_enabled') {
      prefs.quietHours.enabled = !prefs.quietHours.enabled;
    } else {
      prefs[key] = !prefs[key];
    }
    SAVE_LOCAL_STATE();
    SYNC_PREFS_TO_CLOUD();
    RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
  };

  window.SN_UPDATE_QUIET_TIME = function() {
    const sEl = document.getElementById('sn-qh-start');
    const eEl = document.getElementById('sn-qh-end');
    const vEl = document.getElementById('sn-vol-range');
    if (sEl) window._snPrefs.quietHours.start = sEl.value || '23:00';
    if (eEl) window._snPrefs.quietHours.end = eEl.value || '08:00';
    if (vEl) window._snPrefs.soundVolume = parseFloat(vEl.value) || 0.35;
    SAVE_LOCAL_STATE();
    SYNC_PREFS_TO_CLOUD();
  };

  window.SN_REQUEST_BROWSER_PUSH = function() {
    if (!('Notification' in window)) {
      showMessage('⚠️ Не поддерживается', 'Этот браузер не поддерживает системные уведомления Notification API.');
      return;
    }
    if (Notification.permission === 'granted') {
      window._snPrefs.browserPush = true;
      SAVE_LOCAL_STATE();
      SYNC_PREFS_TO_CLOUD();
      SEND_BROWSER_PUSH('🔔 Уведомления включены', 'Браузерные Push-уведомления активны для D&D Таверны.', 'test_push');
      RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
      return;
    }
    Notification.requestPermission().then(perm => {
      window._snPrefs.browserPush = (perm === 'granted');
      SAVE_LOCAL_STATE();
      SYNC_PREFS_TO_CLOUD();
      if (perm === 'granted') {
        SEND_BROWSER_PUSH('🔔 Уведомления разрешены', 'Теперь вы будете получать Push-оповещения при новых событиях.', 'test_push');
      } else {
        showMessage('🔕 Доступ не выдан', 'Разрешите уведомления для сайта в настройках браузера, чтобы получать системные оповещения.');
      }
      RENDER_NOTIF_MODAL_IF_OPEN(); if (typeof window.SN_REFRESH_PROFILE_SETTINGS === 'function') window.SN_REFRESH_PROFILE_SETTINGS();
    }).catch(() => {});
  };


  window.SN_OPEN_SETTINGS_IN_PROFILE = function() { window.SN_OPEN_EXTERNAL_NOTIFS_IN_PROFILE(); };
  window.SN_OPEN_EXTERNAL_NOTIFS_IN_PROFILE = function() {
    const modal = document.getElementById('site-notif-modal');
    if (modal) modal.classList.remove('active');
    if (typeof window.SET_HUB_MAIN_TAB === 'function') {
      window.SET_HUB_MAIN_TAB('profile');
    }
    if (typeof window.PP_SET_SUBTAB === 'function') {
      window.PP_SET_SUBTAB('notifs');
    }
    setTimeout(() => {
      const target = document.getElementById('sn-profile-settings-box') || document.getElementById('ext-notif-profile-box')
        || Array.from(document.querySelectorAll('#lobby-screen .panel, #lobby-screen div')).find(el => {
          const txt = (el.textContent || '');
          return el.children.length > 0 && el.children.length < 12 && (txt.includes('Discord') || txt.includes('Telegram')) && txt.includes('уведом');
        });
      if (target && typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const prevOutline = target.style.outline;
        target.style.outline = '2px solid var(--ui-accent, #d2b278)';
        setTimeout(() => { target.style.outline = prevOutline || ''; }, 2400);
      }
    }, 180);
  };

  window.SN_TEST_NOTIFICATION = function() {
    window.PUSH_SITE_NOTIFICATION({
      cat: 'system',
      title: 'Тестовое оповещение',
      body: 'Звук, тост, индикатор вкладки и Push-канал проверены!',
      toast: true
    });
  };

  // ================================================================
  // 5. МОДАЛЬНОЕ ОКНО ЦЕНТРА УВЕДОМЛЕНИЙ
  // ================================================================
  window.OPEN_SITE_NOTIFICATIONS_MODAL = function() {
    let m = document.getElementById('site-notif-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'site-notif-modal';
      m.style.zIndex = '96400';
      m.innerHTML = `<div class="modal-content" id="site-notif-content" style="max-width:740px; width:96%; padding:16px 18px;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');
    RENDER_SITE_NOTIFICATIONS_MODAL();
  };

  function RENDER_NOTIF_MODAL_IF_OPEN() {
    if (document.getElementById('site-notif-modal')?.classList.contains('active')) {
      RENDER_SITE_NOTIFICATIONS_MODAL();
    }
  }

  function FORMAT_TIME_SHORT(ts) {
    const d = new Date(Number(ts) || Date.now());
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }


  window.SN_REFRESH_PROFILE_SETTINGS = function() {
    const host = document.getElementById('sn-profile-settings-box');
    if (host) host.outerHTML = window.SN_BUILD_PROFILE_SETTINGS_HTML();
  };

  window.SN_BUILD_PROFILE_SETTINGS_HTML = function() {
    const prefs = window._snPrefs || DEFAULT_PREFS;
    const perm = (typeof Notification !== 'undefined') ? Notification.permission : 'n/a';
    const permLbl = perm === 'granted' ? 'вкл.' : (perm === 'denied' ? 'запрещено' : 'выкл.');
    return `
      <div id="sn-profile-settings-box" style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:11px; padding:13px 15px; margin-bottom:14px; display:flex; flex-direction:column; gap:10px; text-align:left;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <div>
            <b style="color:var(--ui-accent,#e6c88c); font-size:0.95rem;">🔔 Настройки уведомлений на сайте</b>
            <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:2px;">Звук, Browser Push, мигание вкладки и тихие часы — работают, пока открыта вкладка сайта.</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn-small" onclick="SN_TEST_NOTIFICATION()">🔊 Тест</button>
            <button class="btn-small btn-save" onclick="SN_REQUEST_BROWSER_PUSH()">🌐 Browser Push (${permLbl})</button>
          </div>
        </div>

        <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.84rem; color:var(--ui-text,#ddd);">
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" style="width:auto;" ${prefs.enabled ? 'checked' : ''} onchange="SN_TOGGLE_PREF('enabled'); SN_REFRESH_PROFILE_SETTINGS();"> Все уведомления включены
          </label>
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" style="width:auto;" ${prefs.sound ? 'checked' : ''} onchange="SN_TOGGLE_PREF('sound'); SN_REFRESH_PROFILE_SETTINGS();"> Звуковой сигнал
          </label>
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" style="width:auto;" ${prefs.browserPush ? 'checked' : ''} onchange="SN_TOGGLE_PREF('browserPush'); SN_REFRESH_PROFILE_SETTINGS();"> Push в браузере
          </label>
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" style="width:auto;" ${prefs.tabAlert ? 'checked' : ''} onchange="SN_TOGGLE_PREF('tabAlert'); SN_REFRESH_PROFILE_SETTINGS();"> Мигание вкладки
          </label>
        </div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; font-size:0.82rem; color:var(--ui-muted,#aaa);">
          <span>Громкость звука:</span>
          <input type="range" id="sn-vol-range" min="0.05" max="0.8" step="0.05" value="${prefs.soundVolume}" onchange="SN_UPDATE_QUIET_TIME()" style="width:140px;">
          <span style="margin-left:6px; border-left:1px solid var(--ui-border,#3e372f); padding-left:10px; display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; color:var(--ui-text,#ddd);">
              <input type="checkbox" style="width:auto;" ${prefs.quietHours.enabled ? 'checked' : ''} onchange="SN_TOGGLE_PREF('quiet_enabled'); SN_REFRESH_PROFILE_SETTINGS();"> 🌙 Тихие часы:
            </label>
            <input type="time" id="sn-qh-start" value="${ESC(prefs.quietHours.start)}" onchange="SN_UPDATE_QUIET_TIME()" style="padding:3px 6px; width:auto;">
            <span>—</span>
            <input type="time" id="sn-qh-end" value="${ESC(prefs.quietHours.end)}" onchange="SN_UPDATE_QUIET_TIME()" style="padding:3px 6px; width:auto;">
          </span>
        </div>

        <div style="display:flex; gap:7px; flex-wrap:wrap; font-size:0.81rem;">
          ${[
            ['dm', '✉️ Личка'],
            ['social', '🤝 Друзья и инвайты'],
            ['forum', '🏛️ Форум'],
            ['combat', '⚔️ Бой и проверки']
          ].map(([k, lbl]) => `
            <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 9px; border-radius:7px; cursor:pointer;">
              <input type="checkbox" style="width:auto;" ${prefs.categories[k] !== false ? 'checked' : ''} onchange="SN_TOGGLE_PREF('categories','${k}'); SN_REFRESH_PROFILE_SETTINGS();"> ${lbl}
            </label>
          `).join('')}
        </div>
      </div>`;
  };

  window.RENDER_SITE_NOTIFICATIONS_MODAL = RENDER_SITE_NOTIFICATIONS_MODAL;
  function RENDER_SITE_NOTIFICATIONS_MODAL() {
    const cont = document.getElementById('site-notif-content');
    if (!cont) return;
    const prefs = window._snPrefs;
    const ui = window._snUi;

    const settingsHTML = '';

    const filters = [
      ['all', 'Все'],
      ['unread', 'Непрочитанные'],
      ['dm', '✉️ Личка'],
      ['social', '🤝 Друзья/Инвайты'],
      ['forum', '🏛️ Форум'],
      ['combat', '⚔️ Бой']
    ];

    const list = (window._snFeed || []).filter(n => {
      if (!n) return false;
      if (ui.filter === 'unread') return !n.read;
      if (ui.filter === 'all') return true;
      return n.cat === ui.filter;
    });

    const catIcon = c => c === 'dm' ? '✉️' : (c === 'social' ? '🤝' : (c === 'forum' ? '🏛️' : (c === 'combat' ? '⚔️' : '🔔')));

    const feedHTML = list.length ? list.map(n => `
      <div onclick="SN_TRIGGER_ACTION('${ESC_JS(n.id)}')"
           style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; padding:10px 12px; margin-bottom:7px; border-radius:9px; cursor:pointer; text-align:left;
                  background:${n.read ? 'var(--ui-panel2,#161412)' : 'rgba(210,178,120,0.1)'};
                  border:1px solid ${n.read ? 'var(--ui-border,#3e372f)' : 'var(--ui-accent,#d2b278)'};">
        <div style="min-width:0; flex:1;">
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <span>${catIcon(n.cat)}</span>
            <b style="color:var(--ui-accent,#d2b278); font-size:0.9rem;">${ESC(n.title)}</b>
            ${!n.read ? '<span style="background:#a84848; color:#fff; font-size:0.64rem; padding:1px 6px; border-radius:7px; font-weight:700;">NEW</span>' : ''}
          </div>
          ${n.body ? `<div style="font-size:0.84rem; color:var(--ui-text,#e5e0d7); margin-top:3px; line-height:1.35;">${ESC(n.body)}</div>` : ''}
        </div>
        <div style="font-size:0.74rem; color:var(--ui-muted,#888); white-space:nowrap;">${FORMAT_TIME_SHORT(n.ts)}</div>
      </div>
    `).join('') : `<div style="padding:26px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:9px;">Уведомлений в этом разделе пока нет.</div>`;

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:11px; flex-wrap:wrap;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.2rem;">🔔 Центр уведомлений</h2>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn-small" title="Открыть настройки уведомлений в Профиле" onclick="SN_OPEN_SETTINGS_IN_PROFILE()">⚙️ Настройки в Профиле</button>
          <button class="btn-small" onclick="SN_MARK_READ(null)">✓ Прочитать всё</button>
          <button class="btn-small btn-danger" onclick="SN_CLEAR_FEED()">🗑️ Очистить</button>
          <button class="btn-small" onclick="document.getElementById('site-notif-modal').classList.remove('active')">✕</button>
        </div>
      </div>

      ${settingsHTML}



      <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:10px;">
        ${filters.map(([k, lbl]) => `
          <button class="btn-small ${ui.filter === k ? 'btn-save' : ''}" style="padding:4px 9px; font-size:0.78rem;"
                  onclick="window._snUi.filter='${k}'; RENDER_SITE_NOTIFICATIONS_MODAL();">${lbl}</button>
        `).join('')}
      </div>

      <div style="max-height:56vh; overflow-y:auto; padding-right:2px;">
        ${feedHTML}
      </div>
    `;
  }

  // ================================================================
  // 6. КНОПКА В ШАПКЕ ХАБА + АВТО-ПОДКЛЮЧЕНИЕ К СОБЫТИЯМ САЙТА
  // ================================================================
  function UPDATE_NOTIF_BADGES() {
    const cnt = UNREAD_NOTIF_COUNT();
    const el = document.getElementById('sn-hub-nav-badge');
    if (el) {
      el.textContent = String(cnt);
      el.style.display = cnt > 0 ? 'inline-block' : 'none';
    }
  }

  function INJECT_HUB_NOTIF_BUTTON() {
    if (!CUR_USER()) return;
    const nav = document.querySelector('.hub-nav-bar');
    if (!nav || nav.querySelector('#sn-hub-nav-btn')) {
      UPDATE_NOTIF_BADGES();
      return;
    }
    const dmBtn = nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
    if (!dmBtn || !dmBtn.parentElement) return;

    const cnt = UNREAD_NOTIF_COUNT();
    const btn = document.createElement('button');
    btn.id = 'sn-hub-nav-btn';
    btn.className = 'btn-small';
    btn.title = 'Лента оповещений (настройки находятся в Профиле)';
    btn.innerHTML = `🔔 Оповещения <span id="sn-hub-nav-badge" style="display:${cnt > 0 ? 'inline-block' : 'none'}; background:#a84848; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.7rem; margin-left:3px; font-weight:bold;">${cnt}</span>`;
    btn.onclick = () => window.OPEN_SITE_NOTIFICATIONS_MODAL();
    dmBtn.after(btn);
  }

  // Хук в тосты Лички из home_hub.js
  const _ORIG_DM_TOAST = window.SHOW_HUB_DM_TOAST;
  if (typeof _ORIG_DM_TOAST === 'function') {
    window.SHOW_HUB_DM_TOAST = function(peerKey, text) {
      _ORIG_DM_TOAST(peerKey, text);
      const pk = SAFE_KEY(peerKey);
      const prof = (window._hubProfilesCache && window._hubProfilesCache[pk]) || {};
      const sender = prof.displayName || pk || 'Игрок';
      window.PUSH_SITE_NOTIFICATION({
        cat: 'dm',
        title: `Личное сообщение от ${sender}`,
        body: String(text || 'Новое сообщение в чате').replace(/\[img:[^\]]+\]/gi, '🖼️ Изображение'),
        dedupeKey: `dm:${pk}:${String(text || '').slice(0, 40)}:${Math.floor(Date.now() / 3000)}`,
        actionType: 'dm',
        actionPayload: { peer: pk }
      });
    };
  }

  // Хук в тосты Друзей / Инвайтов из party_social.js (если загружен после или до)
  const _ORIG_PS_TOAST = window.SHOW_SOCIAL_TOAST;
  if (typeof _ORIG_PS_TOAST === 'function') {
    window.SHOW_SOCIAL_TOAST = function(title, subtitle, targetTab) {
      _ORIG_PS_TOAST(title, subtitle, targetTab);
      window.PUSH_SITE_NOTIFICATION({
        cat: 'social',
        title: String(title || 'Событие партии'),
        body: String(subtitle || ''),
        dedupeKey: `soc:${title}:${subtitle}`,
        actionType: 'social',
        actionPayload: { tab: targetTab || 'invites' }
      });
    };
  }

  // Хук в смену хода в бою из combat.js
  const _ORIG_GM_NEXT_TURN_SN = window.GM_NEXT_TURN;
  if (typeof _ORIG_GM_NEXT_TURN_SN === 'function') {
    window.GM_NEXT_TURN = function() {
      const res = _ORIG_GM_NEXT_TURN_SN.apply(this, arguments);
      try {
        const st = (typeof GET_MAP_STATE === 'function') ? GET_MAP_STATE() : null;
        if (st && st.tokens && st.turnOrder && st.turnOrder.active) {
          const tok = st.tokens[st.turnOrder.currentIdx];
          if (tok) {
            window.PUSH_SITE_NOTIFICATION({
              cat: 'combat',
              title: `Раунд ${st.turnOrder.round || 1}: ход «${tok.name || 'Боец'}»`,
              body: tok.isPlayer ? 'Очередь хода перешла к игроку!' : 'Ход вражеского существа.',
              toast: false,
              dedupeKey: `turn:${CUR_ROOM() || 'local'}:${st.turnOrder.round}:${st.turnOrder.currentIdx}:${tok.name}`
            });
          }
        }
      } catch (e) {}
      return res;
    };
  }

  // Хук в RENDER_LOBBY_HTML для установки кнопки в шапку хаба
  const _ORIG_LOBBY_SN = window.RENDER_LOBBY_HTML;
  if (typeof _ORIG_LOBBY_SN === 'function') {
    window.RENDER_LOBBY_HTML = function() {
      _ORIG_LOBBY_SN();
      INJECT_HUB_NOTIF_BUTTON();
    };
  }

  LOAD_LOCAL_STATE();
  LOAD_PREFS_FROM_CLOUD();
  INJECT_HUB_NOTIF_BUTTON();
  UPDATE_NOTIF_BADGES();
})();
