// ================================================================
// 🧹 БОЛЬШАЯ ЧИСТКА: ПАМЯТЬ, КЭШИ КАРТ, LOCALSTORAGE И FIREBASE (big_cleanup.js)
// ================================================================
(function INIT_BIG_CLEANUP_MODULE() {
  const FB_BASE_URL = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";

  // Ключи, которые НИКОГДА не удаляются при обычной и глубокой чистке
  const PROTECTED_KEYS = new Set([
    'dnd_current_user',
    'dnd_session',
    'dnd_accounts',
    'dnd_site_admins',
    'dnd_chars',
    'dnd_characters',
    'dnd_active_player_idx',
    'dnd_rooms',
    'dnd_user_ui_prefs_v2',
    'dnd_site_updates',
    'dnd_last_seen_update_id',
    'dnd_bug_reports_local',
    'dnd_lorebook',
    'dnd_gm_notes'
  ]);

  function ESC(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function FORMAT_BYTES(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return b + ' Б';
    if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' КБ';
    return (b / (1024 * 1024)).toFixed(2) + ' МБ';
  }

  // --- 1. АНАЛИЗАТОР ПАМЯТИ И ХРАНИЛИЩА ---
  window.ANALYZE_STORAGE_AND_RAM = function() {
    let totalBytes = 0;
    let charsBytes = 0;
    let logsBytes = 0;
    let staleBytes = 0;
    let otherBytes = 0;
    const staleKeys = [];
    const heavyKeys = [];

    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) || '';
      const size = (k.length + v.length) * 2; // UTF-16 bytes
      totalBytes += size;

      if (size > 80 * 1024) {
        heavyKeys.push({ key: k, size });
      }

      if (k === 'dnd_characters' || k === 'dnd_chars') {
        charsBytes += size;
      } else if (/chat|sys_messages|dialog_log|undo/i.test(k)) {
        logsBytes += size;
      } else if (
        !PROTECTED_KEYS.has(k) &&
        (/^debug_|^dnd_.*_(?:old|tmp)$/.test(k))
      ) {
        staleBytes += size;
        staleKeys.push(k);
      } else {
        otherBytes += size;
      }
    }

    heavyKeys.sort((a, b) => b.size - a.size);

    const imgCacheCount = window._mbImgCache ? Object.keys(window._mbImgCache).length : 0;
    const patCacheCount = window._mbPatternCache ? Object.keys(window._mbPatternCache).length : 0;
    const undoCount = Array.isArray(window._mbUndoStack) ? window._mbUndoStack.length : 0;

    return {
      totalBytes,
      quotaBytes: 5 * 1024 * 1024,
      percent: Math.min(100, Math.round((totalBytes / (5 * 1024 * 1024)) * 100)),
      charsBytes,
      logsBytes,
      staleBytes,
      otherBytes,
      staleKeys,
      heavyKeys: heavyKeys.slice(0, 6),
      imgCacheCount,
      patCacheCount,
      undoCount
    };
  };

  // --- 2. УРОВЕНЬ 1: ОЧИСТКА RAM И ГРАФИЧЕСКИХ КЭШЕЙ (БЕЗОПАСНО ДЛЯ ВСЕХ) ---
  window.CLEANUP_RAM_AND_CACHES = async function(silent = false) {
    let freedItems = 0;

    // 2.1. Кэш текстур и объектов конструктора карт
    if (window._mbImgCache && typeof window._mbImgCache === 'object') {
      for (const k of Object.keys(window._mbImgCache)) {
        const entry = window._mbImgCache[k];
        if (entry && entry.img) {
          if (entry.img.tagName === 'IMG') {
            entry.img.onload = null;
            entry.img.onerror = null;
            entry.img.src = '';
          } else if (entry.img.tagName === 'CANVAS') {
            entry.img.width = 0;
            entry.img.height = 0;
          }
        }
        delete window._mbImgCache[k];
        freedItems++;
      }
    }

    if (window._mbPatternCache) {
      freedItems += Object.keys(window._mbPatternCache).length;
      window._mbPatternCache = {};
    }

    window._mbUniqueStampsCache = null;
    window._mbStampMapCache = null;
    window._mbBrokenTileKeys = {};
    window._mbTerrainCacheKey = '';
    window._mbFullMapCacheKey = '';

    // 2.2. Освобождение offscreen-холстов (GPU память)
    [
      '_mbFullMapCache', '_mbTerrainCache', '_mbMaskCanvas',
      '_mbLayerCanvas', '_mbLightCanvas', '_mbSoftBrushCanvas'
    ].forEach(cName => {
      if (window[cName] && window[cName].tagName === 'CANVAS') {
        window[cName].width = 0;
        window[cName].height = 0;
        window[cName] = null;
        freedItems++;
      }
    });

    // 2.3. Стек отмены конструктора карт и кэши портретов/NPC
    if (Array.isArray(window._mbUndoStack)) {
      freedItems += window._mbUndoStack.length;
      window._mbUndoStack = [];
    }
    if (window._npcImgCache) {
      freedItems += Object.keys(window._npcImgCache).length;
      window._npcImgCache = {};
    }
    if (window._vnPortraitCache) {
      freedItems += Object.keys(window._vnPortraitCache).length;
      window._vnPortraitCache = {};
    }

    // 2.4. Временный sessionStorage (кроме auth/session)
    try {
      const keepSess = ['dnd_session', 'dnd_current_user'];
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const sk = sessionStorage.key(i);
        if (sk && !keepSess.includes(sk)) {
          sessionStorage.removeItem(sk);
          freedItems++;
        }
      }
    } catch (e) {}

    // 2.5. Cache API браузера (если есть)
    try {
      if ('caches' in window) {
        const names = await caches.keys();
        for (const n of names) {
          await caches.delete(n);
          freedItems++;
        }
      }
    } catch (e) {}

    // Перерисовываем текущую карту с чистого листа
    if (typeof DRAW_MB_CANVAS === 'function' && document.getElementById('mb-editor-canvas')) {
      DRAW_MB_CANVAS();
    }
    if (typeof RENDER_MAP_AREA === 'function') {
      RENDER_MAP_AREA();
    }

    if (!silent) {
      showMessage(
        '🧹 Кэш памяти очищен!',
        `Освобождено графических буферов и временных объектов: <b>${freedItems}</b>.<br><br>Все персонажи, комнаты и настройки полностью сохранены.`
      );
    }
    return freedItems;
  };

  // --- 3. СЖАТИЕ ТЯЖЁЛЫХ BASE64-КАРТИНОК В LOCALSTORAGE ---
  function COMPRESS_DATA_URL(dataUrl, maxSide = 512, quality = 0.80) {
    return new Promise((resolve) => {
      if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
        resolve(dataUrl);
        return;
      }
      // Если уже меньше 140 КБ — не трогаем
      if (dataUrl.length < 140 * 1024) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const k = Math.min(1, maxSide / Math.max(nw, nh));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(nw * k));
          canvas.height = Math.max(1, Math.round(nh * k));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const webp = canvas.toDataURL('image/webp', quality);
          const best = (webp.startsWith('data:image/webp') && webp.length < dataUrl.length)
            ? webp
            : canvas.toDataURL('image/jpeg', quality);
          resolve(best.length < dataUrl.length ? best : dataUrl);
        } catch (e) {
          resolve(dataUrl);
        }
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  // --- 4. УРОВЕНЬ 2: ГЛУБОКАЯ ЧИСТКА LOCALSTORAGE + ОПТИМИЗАЦИЯ КАРТИНОК ---
  window.CLEANUP_LOCAL_STORAGE = async function(options = {}) {
    const {
      removeStale = true,
      trimLogs = true,
      compressImages = true,
      silent = false
    } = options;

    const before = ANALYZE_STORAGE_AND_RAM().totalBytes;
    let removedKeysCount = 0;

    // 4.1. Удаление устаревших ключей и зависших попапов
    if (removeStale) {
      const info = ANALYZE_STORAGE_AND_RAM();
      info.staleKeys.forEach(k => {
        localStorage.removeItem(k);
        removedKeysCount++;
      });
      // Активные опросы, события и диалоги не являются кэшем:
      // их удаление нарушает синхронизацию текущей игры.
    }

    // 4.2. Обрезка раздутых историй чата, системного лога и диалогов NPC
    if (trimLogs) {
      const trimJsonArray = (key, maxItems) => {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) return;
          const arr = JSON.parse(raw);
          if (Array.isArray(arr) && arr.length > maxItems) {
            localStorage.setItem(key, JSON.stringify(arr.slice(-maxItems)));
          }
        } catch (e) {}
      };
      trimJsonArray('dnd_chat_messages', 120);
      trimJsonArray('dnd_sys_messages', 80);
      trimJsonArray('dnd_npc_dialog_log', 60);
    }

    // 4.3. Сжатие слишком больших аватаров персонажей и фонов карт
    if (compressImages) {
      try {
        const rawChars = localStorage.getItem('dnd_chars');
        if (rawChars && rawChars.length > 250 * 1024) {
          const chars = JSON.parse(rawChars);
          if (Array.isArray(chars)) {
            let changed = false;
            for (const c of chars) {
              if (c && typeof c.avatar === 'string' && c.avatar.length > 140 * 1024) {
                const nextAv = await COMPRESS_DATA_URL(c.avatar, 420, 0.80);
                if (nextAv.length < c.avatar.length) {
                  c.avatar = nextAv;
                  changed = true;
                }
              }
            }
            if (changed) {
              if (localStorage.getItem('dnd_chars') === rawChars) {
                localStorage.setItem('dnd_chars', JSON.stringify(chars));
              }
            }
          }
        }
      } catch (e) {}

      try {
        const rawMap = localStorage.getItem('dnd_map_state');
        if (rawMap && rawMap.length > 350 * 1024) {
          const st = JSON.parse(rawMap);
          if (st && typeof st.bgImage === 'string' && st.bgImage.length > 260 * 1024) {
            const nextBg = await COMPRESS_DATA_URL(st.bgImage, 1280, 0.82);
            if (nextBg.length < st.bgImage.length) {
              st.bgImage = nextBg;
              if (localStorage.getItem('dnd_map_state') === rawMap) {
                localStorage.setItem('dnd_map_state', JSON.stringify(st));
              }
            }
          }
        }
      } catch (e) {}
    }

    const after = ANALYZE_STORAGE_AND_RAM().totalBytes;
    const saved = Math.max(0, before - after);

    if (!silent) {
      showMessage(
        '✨ Хранилище очищено и сжато!',
        `Освобождено места: <b>${FORMAT_BYTES(saved)}</b> (было ${FORMAT_BYTES(before)}, стало ${FORMAT_BYTES(after)}).<br>` +
        `Удалено мусорных/зависших ключей: <b>${removedKeysCount}</b>.`
      );
    }
    return { before, after, saved, removedKeysCount };
  };

  // --- 5. УРОВЕНЬ 3: СКАНЕР И ЧИСТКА FIREBASE (ТОЛЬКО ДЛЯ АДМИНА) ---
  window._fbCleanupScanResult = null;

  window.SCAN_FIREBASE_BLOAT = async function() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    window._fbCleanupScanResult = { loading: true };
    if (typeof RENDER_ADMIN_PANEL_MODAL === 'function') RENDER_ADMIN_PANEL_MODAL();

    try {
      const [roomsSnapRes, bugRes] = await Promise.all([
        fetch(`${FB_BASE_URL}/rooms.json?shallow=true`),
        fetch(`${FB_BASE_URL}/bug_reports.json`)
      ]);

      const activeRooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
      const activeCodes = new Set(activeRooms.map(r => String(r.code)));
      if (activeCodes.size === 0) activeCodes.add('1001');

      let orphanedRooms = [];
      if (roomsSnapRes.ok) {
        const keysObj = await roomsSnapRes.json();
        if (keysObj && typeof keysObj === 'object') {
          orphanedRooms = Object.keys(keysObj).filter(code => !activeCodes.has(String(code)));
        }
      }

      let oldClosedBugs = [];
      let totalBugs = 0;
      if (bugRes.ok) {
        const bugsObj = await bugRes.json();
        if (bugsObj && typeof bugsObj === 'object') {
          const allBugs = Object.values(bugsObj).filter(Boolean);
          totalBugs = allBugs.length;
          const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
          const now = Date.now();
          oldClosedBugs = allBugs.filter(b =>
            (b.status === 'closed' || b.status === 'fixed') &&
            (now - (Number(b.createdAt) || now) > thirtyDaysMs)
          );
        }
      }

      window._fbCleanupScanResult = {
        loading: false,
        scannedAt: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
        orphanedRooms,
        oldClosedBugs,
        totalBugs
      };
    } catch (e) {
      window._fbCleanupScanResult = { loading: false, error: String(e.message || e) };
    }

    if (typeof RENDER_ADMIN_PANEL_MODAL === 'function') RENDER_ADMIN_PANEL_MODAL();
  };

  window.CLEANUP_FIREBASE_ORPHANS = async function() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    const scan = window._fbCleanupScanResult;
    if (!scan || !Array.isArray(scan.orphanedRooms) || !scan.orphanedRooms.length) return;
    if (!confirm(`Удалить из Firebase ${scan.orphanedRooms.length} заброшенных веток комнат (${scan.orphanedRooms.join(', ')})?`)) return;

    for (const code of scan.orphanedRooms) {
      await fetch(`${FB_BASE_URL}/rooms/${encodeURIComponent(code)}.json`, { method: 'DELETE' }).catch(() => {});
    }
    showMessage('✅ Firebase очищен', `Удалено заброшенных веток комнат: <b>${scan.orphanedRooms.length}</b>.`);
    await window.SCAN_FIREBASE_BLOAT();
  };

  window.CLEANUP_FIREBASE_OLD_BUGS = async function() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    const scan = window._fbCleanupScanResult;
    if (!scan || !Array.isArray(scan.oldClosedBugs) || !scan.oldClosedBugs.length) return;
    if (!confirm(`Удалить ${scan.oldClosedBugs.length} старых решённых баг-репортов из Firebase?`)) return;

    for (const b of scan.oldClosedBugs) {
      if (b.id) {
        await fetch(`${FB_BASE_URL}/bug_reports/${encodeURIComponent(b.id)}.json`, { method: 'DELETE' }).catch(() => {});
      }
    }
    showMessage('✅ Репорты очищены', `Удалено старых закрытых баг-репортов: <b>${scan.oldClosedBugs.length}</b>.`);
    await window.SCAN_FIREBASE_BLOAT();
  };

  // --- 6. ЭКСТРЕННЫЙ СБРОС ЛОКАЛЬНОГО КЭША ---
  window.FACTORY_RESET_LOCAL_CACHE = function(keepAccount = true) {
    const msg = keepAccount
      ? 'Сбросить все локальные кэши, настройки вида и локальные слепки карт, но СОХРАНИТЬ ваш логин и сессию?'
      : 'ВНИМАНИЕ! Полностью очистить ВСЁ локальное хранилище браузера для этого сайта (потребуется заново войти в аккаунт)?';
    if (!confirm(msg)) return;

    const savedUser = keepAccount ? localStorage.getItem('dnd_current_user') : null;
    const savedSess = keepAccount ? localStorage.getItem('dnd_session') : null;
    const savedAccs = keepAccount ? localStorage.getItem('dnd_accounts') : null;

    localStorage.clear();
    if (keepAccount) {
      if (savedUser) localStorage.setItem('dnd_current_user', savedUser);
      if (savedSess) localStorage.setItem('dnd_session', savedSess);
      if (savedAccs) localStorage.setItem('dnd_accounts', savedAccs);
    }
    location.reload();
  };

  // --- 7. РЕНДЕР ВКЛАДКИ «🧹 БОЛЬШАЯ ЧИСТКА» В АДМИН-ПАНЕЛИ ---
  window.RENDER_ADMIN_CLEANUP_TAB = function() {
    const st = ANALYZE_STORAGE_AND_RAM();
    const scan = window._fbCleanupScanResult;
    const barColor = st.percent > 80 ? '#a84848' : (st.percent > 55 ? '#b58454' : '#4f8558');

    const heavyListHTML = st.heavyKeys.length
      ? st.heavyKeys.map(h => `
          <div style="display:flex; justify-content:space-between; padding:4px 8px; background:var(--ui-bg); border:1px solid var(--ui-border); border-radius:6px; font-size:0.8rem;">
            <span style="font-family:monospace; color:var(--ui-text);">${ESC(h.key)}</span>
            <b style="color:var(--ui-accent);">${FORMAT_BYTES(h.size)}</b>
          </div>`).join('')
      : '<div style="color:var(--ui-muted); font-size:0.82rem;">Тяжёлых ключей (>80 КБ) не обнаружено</div>';

    let fbBlockHTML = `
      <p style="color:var(--ui-muted); font-size:0.85rem; margin:6px 0 10px 0;">
        Проверка Firebase на наличие удалённых («сиротских») комнат и старых закрытых баг-репортов.
      </p>
      <button class="btn-cast" style="width:100%;" onclick="SCAN_FIREBASE_BLOAT()">🔍 Просканировать базу Firebase</button>
    `;

    if (scan) {
      if (scan.loading) {
        fbBlockHTML = `<div style="padding:16px; text-align:center; color:var(--ui-accent);">⏳ Сканирование веток Firebase...</div>`;
      } else if (scan.error) {
        fbBlockHTML = `
          <div style="color:#e07070; font-size:0.85rem; margin-bottom:8px;">Ошибка сканирования: ${ESC(scan.error)}</div>
          <button class="btn-small" onclick="SCAN_FIREBASE_BLOAT()">🔄 Повторить</button>
        `;
      } else {
        fbBlockHTML = `
          <div style="display:flex; flex-direction:column; gap:8px; font-size:0.86rem;">
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--ui-bg); padding:8px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              <span>🏚️ Заброшенных веток комнат: <b>${scan.orphanedRooms.length}</b></span>
              ${scan.orphanedRooms.length
                ? `<button class="btn-small btn-danger" onclick="CLEANUP_FIREBASE_ORPHANS()">🗑️ Удалить (${scan.orphanedRooms.length})</button>`
                : `<span style="color:#6bb875;">✅ Чисто</span>`}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; background:var(--ui-bg); padding:8px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              <span>🐞 Старых закрытых багов (>30 дн.): <b>${scan.oldClosedBugs.length}</b> (всего: ${scan.totalBugs})</span>
              ${scan.oldClosedBugs.length
                ? `<button class="btn-small btn-danger" onclick="CLEANUP_FIREBASE_OLD_BUGS()">🗑️ Удалить</button>`
                : `<span style="color:#6bb875;">✅ Чисто</span>`}
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:2px;">
              <small style="color:var(--ui-muted);">Проверено в ${ESC(scan.scannedAt)}</small>
              <button class="btn-small" onclick="SCAN_FIREBASE_BLOAT()">🔄 Обновить</button>
            </div>
          </div>
        `;
      }
    }

    return `
      <div style="display:flex; flex-direction:column; gap:14px; text-align:left;">
        <!-- Сводка по памяти и квоте -->
        <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
            <b style="color:var(--ui-accent); font-size:1rem;">📊 Состояние памяти и localStorage</b>
            <span style="font-size:0.86rem; color:var(--ui-text);">
              Занято: <b>${FORMAT_BYTES(st.totalBytes)}</b> / 5.00 МБ (${st.percent}%)
            </span>
          </div>
          <div style="width:100%; height:10px; background:var(--ui-bg); border-radius:6px; overflow:hidden; border:1px solid var(--ui-border); margin-bottom:10px;">
            <div style="width:${st.percent}%; height:100%; background:${barColor}; transition:width 0.3s;"></div>
          </div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; font-size:0.82rem;">
            <div style="background:var(--ui-bg); padding:7px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              🖼️ Текстур в RAM: <b>${st.imgCacheCount}</b> (паттернов: ${st.patCacheCount})
            </div>
            <div style="background:var(--ui-bg); padding:7px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              🧙 Персонажи: <b>${FORMAT_BYTES(st.charsBytes)}</b>
            </div>
            <div style="background:var(--ui-bg); padding:7px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              💬 Логи и чаты: <b>${FORMAT_BYTES(st.logsBytes)}</b>
            </div>
            <div style="background:var(--ui-bg); padding:7px 10px; border-radius:7px; border:1px solid var(--ui-border);">
              🗑️ Устаревший мусор: <b>${FORMAT_BYTES(st.staleBytes)}</b> (${st.staleKeys.length} кл.)
            </div>
          </div>
        </div>

        <!-- 3 уровня очистки -->
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px;">
          <!-- Уровень 1 -->
          <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
            <div>
              <h3 style="margin:0 0 6px 0; font-size:0.98rem;">1️⃣ Кэш RAM и Canvas</h3>
              <p style="color:var(--ui-muted); font-size:0.84rem; margin:0;">
                Выгружает сжатые текстуры тайлов, портреты, offscreen-холсты и историю Undo редактора карт. Убирает тормоза при долгой игре.
              </p>
            </div>
            <button class="btn-save" style="width:100%;" onclick="CLEANUP_RAM_AND_CACHES(false).then(() => RENDER_ADMIN_PANEL_MODAL())">
              🧹 Очистить кэш памяти
            </button>
          </div>

          <!-- Уровень 2 -->
          <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
            <div>
              <h3 style="margin:0 0 6px 0; font-size:0.98rem;">2️⃣ Оптимизация хранилища</h3>
              <p style="color:var(--ui-muted); font-size:0.84rem; margin:0;">
                Удаляет старые ключи миграций, обрезает длинные логи, сбрасывает зависшие опросы и пережимает тяжёлые Base64-аватары в WebP.
              </p>
            </div>
            <button class="btn-warn" style="width:100%;" onclick="CLEANUP_LOCAL_STORAGE().then(() => RENDER_ADMIN_PANEL_MODAL())">
              ✨ Сжать и почистить хранилище
            </button>
          </div>

          <!-- Уровень 3 -->
          <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
            <div>
              <h3 style="margin:0 0 6px 0; font-size:0.98rem;">3️⃣ Облако Firebase</h3>
              ${fbBlockHTML}
            </div>
          </div>
        </div>

        <!-- Самые тяжёлые ключи + экстренный сброс -->
        <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:12px;">
          <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:12px;">
            <div style="font-weight:700; font-size:0.88rem; margin-bottom:6px; color:var(--ui-accent);">📦 Самые тяжёлые ключи в localStorage</div>
            <div style="display:flex; flex-direction:column; gap:4px;">${heavyListHTML}</div>
          </div>
          <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
            <div>
              <div style="font-weight:700; font-size:0.88rem; color:#e07070;">⚠️ Экстренный сброс кэша</div>
              <div style="font-size:0.8rem; color:var(--ui-muted); margin-top:3px;">Если интерфейс завис после обновления или переполнилась квота браузера.</div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn-small btn-danger" style="flex:1;" onclick="FACTORY_RESET_LOCAL_CACHE(true)">🔄 Сброс (сохранить вход)</button>
              <button class="btn-small btn-danger" onclick="FACTORY_RESET_LOCAL_CACHE(false)">💥 Полный сброс</button>
            </div>
          </div>
        </div>
      </div>
    `;
  };

  // --- 8. ХУКИ В ПАССИВНЫЕ МЕСТА (АДМИНКА + НАСТРОЙКИ ВИДА + АВТО-ГИГИЕНА) ---
  const _ORIG_ADMIN_RENDER = window.RENDER_ADMIN_PANEL_MODAL;
  if (typeof _ORIG_ADMIN_RENDER === 'function') {
    window.RENDER_ADMIN_PANEL_MODAL = function() {
      _ORIG_ADMIN_RENDER();
      const cont = document.getElementById('admin-panel-content');
      if (!cont) return;

      // Добавляем кнопку вкладки «🧹 Большая чистка» в панель вкладок админки
      const tabButtons = cont.querySelectorAll('button[onclick*="window._adminTab="]');
      if (tabButtons.length > 0 && !cont.querySelector('[data-admin-tab-cleanup]')) {
        const bar = tabButtons[0].parentElement;
        const isAct = (window._adminTab === 'cleanup');
        const btn = document.createElement('button');
        btn.className = 'btn-small';
        btn.setAttribute('data-admin-tab-cleanup', '1');
        btn.style.cssText = `flex:1; min-width:130px; padding:9px; background:${isAct ? '#c9a96e' : '#181715'}; color:${isAct ? '#181510' : '#ccc'}; border:1px solid ${isAct ? '#e0c58e' : '#423c33'};`;
        btn.textContent = '🧹 Большая чистка';
        btn.onclick = () => {
          window._adminTab = 'cleanup';
          window.RENDER_ADMIN_PANEL_MODAL();
        };
        bar.appendChild(btn);

        if (isAct) {
          // Подсвечиваем только активную вкладку
          tabButtons.forEach(tb => {
            tb.style.background = '#181715';
            tb.style.color = '#ccc';
            tb.style.borderColor = '#423c33';
          });
          // Заменяем тело вкладки между панелью вкладок и футером закрытия
          const footer = bar.nextElementSibling?.nextElementSibling;
          const bodyEl = bar.nextElementSibling;
          if (bodyEl && footer) {
            bodyEl.outerHTML = `<div>${window.RENDER_ADMIN_CLEANUP_TAB()}</div>`;
          }
        }
      }
    };
  }

  // Добавляем безопасную кнопку «🧹 Очистить кэш» в окно «⚙️ Настройки вида» для всех игроков
  const _ORIG_SETTINGS_RENDER = window.RENDER_UI_SETTINGS_MODAL;
  if (typeof _ORIG_SETTINGS_RENDER === 'function') {
    window.RENDER_UI_SETTINGS_MODAL = function() {
      _ORIG_SETTINGS_RENDER();
      const cont = document.getElementById('ui-settings-content');
      if (!cont) return;
      const resetBtn = cont.querySelector('button[onclick="RESET_UI_PREFS()"]');
      if (resetBtn && resetBtn.parentElement && !cont.querySelector('[data-user-cleanup-btn]')) {
        const cleanBtn = document.createElement('button');
        cleanBtn.className = 'btn-small';
        cleanBtn.setAttribute('data-user-cleanup-btn', '1');
        cleanBtn.setAttribute('data-custom-bg', '1');
        cleanBtn.style.cssText = 'background:var(--ui-panel2); color:var(--ui-text); border:1px solid var(--ui-border-strong); box-shadow:none;';
        cleanBtn.title = 'Освободить оперативную память от старых кэшей карт и портретов (персонажи не удаляются)';
        cleanBtn.textContent = '🧹 Очистить кэш';
        cleanBtn.onclick = () => window.CLEANUP_RAM_AND_CACHES(false);
        resetBtn.after(cleanBtn);
      }
    };
  }

  // Тихая авто-гигиена при переполнении localStorage (> 4.2 МБ из 5 МБ)
  setTimeout(() => {
    try {
      const info = ANALYZE_STORAGE_AND_RAM();
      if (info.totalBytes > 4.2 * 1024 * 1024) {
        window.CLEANUP_LOCAL_STORAGE({ removeStale: true, trimLogs: true, compressImages: true, silent: true });
      }
    } catch (e) {}
  }, 4500);
})();