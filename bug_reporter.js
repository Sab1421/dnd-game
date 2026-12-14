// ================================================================
// 🐞 БАГ-РЕПОРТЕР СО СКРИНШОТАМИ, РАЗМЕТКОЙ, ЛОГАМИ И АДМИН-ИНБОКСОМ (bug_reporter.js)
// ================================================================
(function INIT_BUG_REPORTER_MODULE() {
  const FB_BUGS_URL = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2/bug_reports";
  const LOCAL_BUGS_KEY = "dnd_bug_reports_local";
  const MAX_SCREENSHOTS = 3;

  // --- 1. ПЕРЕХВАТ ОШИБОК JS И СЕТИ (КОЛЬЦЕВОЙ БУФЕР НА 40 СОБЫТИЙ) ---
  const _errorBuffer = [];
  function PUSH_TELEMETRY_LOG(level, msg) {
    const clean = String(msg || '').slice(0, 420);
    if (!clean) return;
    _errorBuffer.push({
      t: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      lvl: level,
      msg: clean
    });
    if (_errorBuffer.length > 40) _errorBuffer.shift();
  }

  window.addEventListener('error', (e) => {
    const loc = e.filename ? ` (${e.filename.split('/').pop()}:${e.lineno})` : '';
    PUSH_TELEMETRY_LOG('ERROR', (e.message || 'Script error') + loc);
  });

  window.addEventListener('unhandledrejection', (e) => {
    const reason = e.reason?.message || String(e.reason || 'Unhandled Promise rejection');
    PUSH_TELEMETRY_LOG('PROMISE', reason);
  });

  const _origConsoleError = console.error;
  console.error = function(...args) {
    try {
      PUSH_TELEMETRY_LOG('CONSOLE.ERR', args.map(a => (a instanceof Error ? a.message : (typeof a === 'object' ? JSON.stringify(a) : String(a)))).join(' '));
    } catch (e) {}
    return _origConsoleError.apply(console, args);
  };

  function ESC(str) {
    return String(str || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Состояние текущего репорта
  window._bugDraft = {
    category: 'map',
    severity: 'medium',
    title: '',
    desc: '',
    steps: '',
    screenshots: [], // массив dataURL (WebP/JPEG)
    includeLogs: true
  };
  window._bugAdminFilter = 'open'; // 'open' | 'in_progress' | 'fixed' | 'closed' | 'all'
  window._bugCloudList = [];

  // --- 2. ЗАХВАТ И СЖАТИЕ СКРИНШОТОВ (АВТО-СНИМОК ИГРЫ + SCREEN CAPTURE + ФАЙЛ + CTRL+V) ---
  function RESIZE_AND_COMPRESS_CANVAS(sourceCanvas, maxSide = 1280, quality = 0.80) {
    const sw = sourceCanvas.width || 800;
    const sh = sourceCanvas.height || 600;
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * k));
    out.height = Math.max(1, Math.round(sh * k));
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#141312';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
    const webp = out.toDataURL('image/webp', quality);
    return webp.startsWith('data:image/webp') ? webp : out.toDataURL('image/jpeg', quality);
  }

  // Надёжный композитный снимок текущего экрана (включая все живые <canvas> карты и открытые окна)
  window.CAPTURE_GAME_SCREENSHOT = async function() {
    const vw = Math.max(360, window.innerWidth || 1280);
    const vh = Math.max(300, window.innerHeight || 720);
    const comp = document.createElement('canvas');
    comp.width = vw;
    comp.height = vh;
    const ctx = comp.getContext('2d');

    const bgCol = getComputedStyle(document.body).backgroundColor || '#191715';
    const panelCol = getComputedStyle(document.documentElement).getPropertyValue('--ui-panel').trim() || '#221f1c';
    const borderCol = getComputedStyle(document.documentElement).getPropertyValue('--ui-border-strong').trim() || '#524a3d';
    const accentCol = getComputedStyle(document.documentElement).getPropertyValue('--ui-accent').trim() || '#d2b278';
    const textCol = getComputedStyle(document.documentElement).getPropertyValue('--ui-text').trim() || '#e5e0d7';

    ctx.fillStyle = bgCol;
    ctx.fillRect(0, 0, vw, vh);

    // 1. Отрисовываем структурные блоки и панели видимого экрана
    const blocks = document.querySelectorAll('.panel, #role-status-bar, .modal.active .modal-content');
    blocks.forEach(el => {
      if (el.closest('#bug-report-modal') || el.closest('#bug-annotate-modal')) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0 || r.bottom < 0 || r.top > vh) return;

      const isModal = !!el.closest('.modal.active');
      if (isModal) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.58)';
        ctx.fillRect(0, 0, vw, vh);
      }

      ctx.fillStyle = panelCol;
      ctx.strokeStyle = isModal ? accentCol : borderCol;
      ctx.lineWidth = isModal ? 2 : 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(r.left, r.top, r.width, r.height, 8);
      else ctx.rect(r.left, r.top, r.width, r.height);
      ctx.fill();
      ctx.stroke();

      // Заголовок панели/окна
      const hEl = el.querySelector('h2, h3');
      if (hEl) {
        const hr = hEl.getBoundingClientRect();
        ctx.fillStyle = accentCol;
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText((hEl.textContent || '').trim().slice(0, 60), Math.max(r.left + 10, hr.left), Math.max(r.top + 20, hr.top + 14));
      }
    });

    // 2. Впечатываем ВСЕ живые <canvas> (редактор карт, боевая карта, мини-превью) в их точных координатах!
    const canvases = document.querySelectorAll('canvas');
    canvases.forEach(cv => {
      if (cv.closest('#bug-report-modal') || cv.closest('#bug-annotate-modal')) return;
      const r = cv.getBoundingClientRect();
      if (r.width <= 4 || r.height <= 4 || r.bottom < 0 || r.top > vh) return;
      try {
        ctx.drawImage(cv, r.left, r.top, r.width, r.height);
      } catch (e) {}
    });

    // 3. Впечатываем видимые <img> внутри карты (фоны локаций, фишки)
    const mapArea = document.getElementById('map-area');
    if (mapArea) {
      const mr = mapArea.getBoundingClientRect();
      if (mr.width > 10 && mr.height > 10) {
        mapArea.querySelectorAll('img').forEach(im => {
          const ir = im.getBoundingClientRect();
          if (ir.width > 2 && ir.height > 2 && im.complete && im.naturalWidth > 0) {
            try { ctx.drawImage(im, ir.left, ir.top, ir.width, ir.height); } catch (e) {}
          }
        });
      }
    }

    // 4. Добавляем последние строки чата и служебный водяной знак диагностики
    const chatBox = document.getElementById('chat-messages');
    if (chatBox) {
      const cr = chatBox.getBoundingClientRect();
      if (cr.width > 20 && cr.height > 20 && !document.querySelector('.modal.active')) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(cr.left + 4, cr.top + 4, cr.width - 8, cr.height - 8);
        ctx.clip();
        ctx.fillStyle = textCol;
        ctx.font = '12px sans-serif';
        const msgs = Array.from(chatBox.children).slice(-8);
        let yCursor = cr.top + 18;
        msgs.forEach(m => {
          const txt = (m.textContent || '').replace(/\s+/g, ' ').trim();
          if (txt && yCursor < cr.bottom - 8) {
            ctx.fillText(txt.slice(0, Math.floor(cr.width / 6.5)), cr.left + 10, yCursor);
            yCursor += 18;
          }
        });
        ctx.restore();
      }
    }

    // Штамп времени и контекста в углу скриншота
    const sess = (typeof GET_SESSION === 'function') ? GET_SESSION() : null;
    const stamp = `Снимок игры • ${new Date().toLocaleString('ru-RU')} • ${vw}x${vh}` + (sess?.roomCode ? ` • Комната #${sess.roomCode}` : '');
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(0, vh - 22, vw, 22);
    ctx.fillStyle = '#e6c88c';
    ctx.font = '11px monospace';
    ctx.fillText(stamp, 10, vh - 7);

    return RESIZE_AND_COMPRESS_CANVAS(comp, 1280, 0.80);
  };

  // Захват реального экрана через браузерный Screen Capture API (100% пиксельный скрин всего UI)
  window.CAPTURE_DISPLAY_SCREENSHOT = async function() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      showMessage('ℹ️ Не поддерживается', 'Ваш браузер не поддерживает захват окна. Используйте <b>«📸 Снимок игры»</b>, <b>Ctrl+V</b> или загрузку файла.');
      return;
    }
    const modal = document.getElementById('bug-report-modal');
    if (modal) modal.style.visibility = 'hidden';

    let stream = null;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: { cursor: 'always' }, audio: false });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      await new Promise(r => setTimeout(r, 150));

      const cv = document.createElement('canvas');
      cv.width = video.videoWidth || 1280;
      cv.height = video.videoHeight || 720;
      cv.getContext('2d').drawImage(video, 0, 0, cv.width, cv.height);
      stream.getTracks().forEach(t => t.stop());

      const dataUrl = RESIZE_AND_COMPRESS_CANVAS(cv, 1280, 0.80);
      ADD_SCREENSHOT_TO_DRAFT(dataUrl);
    } catch (e) {
      PUSH_TELEMETRY_LOG('SCREEN_CAPTURE', e.message || e);
    } finally {
      if (stream) stream.getTracks().forEach(t => t.stop());
      if (modal) modal.style.visibility = 'visible';
      RENDER_BUG_REPORT_MODAL();
    }
  };

  function ADD_SCREENSHOT_TO_DRAFT(dataUrl) {
    if (!dataUrl) return;
    if (window._bugDraft.screenshots.length >= MAX_SCREENSHOTS) {
      window._bugDraft.screenshots.shift();
    }
    window._bugDraft.screenshots.push(dataUrl);
  }

  function READ_IMAGE_FILE_TO_DRAFT(file) {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = img.naturalWidth || img.width;
        cv.height = img.naturalHeight || img.height;
        cv.getContext('2d').drawImage(img, 0, 0);
        ADD_SCREENSHOT_TO_DRAFT(RESIZE_AND_COMPRESS_CANVAS(cv, 1280, 0.80));
        RENDER_BUG_REPORT_MODAL();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  window.HANDLE_BUG_FILE_INPUT = function(inputEl) {
    if (!inputEl || !inputEl.files) return;
    Array.from(inputEl.files).slice(0, MAX_SCREENSHOTS).forEach(f => READ_IMAGE_FILE_TO_DRAFT(f));
    inputEl.value = '';
  };

  window.REMOVE_BUG_SCREENSHOT = function(idx) {
    window._bugDraft.screenshots.splice(idx, 1);
    RENDER_BUG_REPORT_MODAL();
  };

  // --- 3. ВСТРОЕННЫЙ РЕДАКТОР РАЗМЕТКИ СКРИНШОТА (КРАСНЫЙ МАРКЕР + ЗАМАЗЫВАНИЕ) ---
  window.OPEN_BUG_ANNOTATOR = function(shotIdx) {
    const src = window._bugDraft.screenshots[shotIdx];
    if (!src) return;

    let m = document.getElementById('bug-annotate-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'bug-annotate-modal';
      m.style.zIndex = '96500';
      document.body.appendChild(m);
    }

    m.innerHTML = `
      <div class="modal-content" style="max-width:920px; width:96%;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
          <h2 style="margin:0; border:none; padding:0; font-size:1.12rem;">✏️ Выделить баг на скриншоте</h2>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button id="ann-tool-pen" class="btn-small btn-danger" onclick="SET_ANN_TOOL('pen')">🔴 Красный маркер</button>
            <button id="ann-tool-blur" class="btn-small" onclick="SET_ANN_TOOL('blur')">⬛ Замазать личное</button>
            <button class="btn-small" onclick="ANN_UNDO()">↩️ Отменить</button>
          </div>
        </div>
        <div style="background:#0d0c0b; border:1px solid var(--ui-border-strong); border-radius:8px; padding:6px; display:flex; justify-content:center; max-height:66vh; overflow:auto;">
          <canvas id="bug-annotate-canvas" style="max-width:100%; max-height:63vh; cursor:crosshair; touch-action:none; border-radius:4px;"></canvas>
        </div>
        <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:12px;">
          <button onclick="CM('bug-annotate-modal')">Отмена</button>
          <button class="btn-save" onclick="SAVE_BUG_ANNOTATED(${shotIdx})">✅ Сохранить разметку</button>
        </div>
      </div>
    `;
    OM('bug-annotate-modal');

    const cv = document.getElementById('bug-annotate-canvas');
    const ctx = cv.getContext('2d');
    const baseImg = new Image();
    const strokes = [];
    let curStroke = null;
    let tool = 'pen';

    window.SET_ANN_TOOL = (t) => {
      tool = t;
      document.getElementById('ann-tool-pen').className = 'btn-small' + (t === 'pen' ? ' btn-danger' : '');
      document.getElementById('ann-tool-blur').className = 'btn-small' + (t === 'blur' ? ' btn-warn' : '');
    };

    const redraw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(baseImg, 0, 0, cv.width, cv.height);
      strokes.forEach(s => {
        if (!s.pts.length) return;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        if (s.tool === 'pen') {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = Math.max(4, Math.round(cv.width / 220));
          ctx.shadowColor = 'rgba(0,0,0,0.65)';
          ctx.shadowBlur = 4;
        } else {
          ctx.strokeStyle = '#181715';
          ctx.lineWidth = Math.max(18, Math.round(cv.width / 45));
        }
        ctx.beginPath();
        ctx.moveTo(s.pts[0].x, s.pts[0].y);
        for (let i = 1; i < s.pts.length; i++) ctx.lineTo(s.pts[i].x, s.pts[i].y);
        ctx.stroke();
        ctx.restore();
      });
    };

    window.ANN_UNDO = () => { strokes.pop(); redraw(); };
    window.SAVE_BUG_ANNOTATED = (idx) => {
      window._bugDraft.screenshots[idx] = RESIZE_AND_COMPRESS_CANVAS(cv, 1280, 0.80);
      CM('bug-annotate-modal');
      RENDER_BUG_REPORT_MODAL();
    };

    const getPos = (e) => {
      const r = cv.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: ((clientX - r.left) / r.width) * cv.width,
        y: ((clientY - r.top) / r.height) * cv.height
      };
    };

    const startDraw = (e) => {
      e.preventDefault();
      curStroke = { tool, pts: [getPos(e)] };
      strokes.push(curStroke);
      redraw();
    };
    const moveDraw = (e) => {
      if (!curStroke) return;
      e.preventDefault();
      curStroke.pts.push(getPos(e));
      redraw();
    };
    const endDraw = () => { curStroke = null; };

    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      startDraw(e);
    });
    cv.addEventListener('pointermove', moveDraw);
    cv.addEventListener('pointerup', endDraw);
    cv.addEventListener('pointercancel', endDraw);
    cv.addEventListener('lostpointercapture', endDraw);

    baseImg.onload = () => {
      cv.width = baseImg.naturalWidth || 960;
      cv.height = baseImg.naturalHeight || 540;
      redraw();
    };
    baseImg.src = src;
  };

  // --- 4. СБОР ДИАГНОСТИКИ ОКРУЖЕНИЯ ---
  function COLLECT_DIAGNOSTICS_SNAPSHOT() {
    const user = (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const sess = (typeof GET_SESSION === 'function') ? GET_SESSION() : null;
    const cs = (typeof GC === 'function') ? GC() : [];
    const activeChar = (typeof PI !== 'undefined' && cs[PI]) ? cs[PI] : null;
    const activeModals = Array.from(document.querySelectorAll('.modal.active'))
      .map(m => m.id)
      .filter(id => id && id !== 'bug-report-modal');

    let lsBytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      lsBytes += ((k?.length || 0) + (localStorage.getItem(k)?.length || 0)) * 2;
    }

    return {
      userLogin: user?.login || 'guest',
      userName: user?.displayName || 'Гость',
      role: sess?.role || 'lobby',
      roomCode: sess?.roomCode || '—',
      hero: activeChar ? `${activeChar.name || 'Без имени'} (${activeChar.className || '—'} ${activeChar.level || 1} ур.)` : '—',
      openModals: activeModals.join(', ') || 'нет',
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      storageKB: Math.round(lsBytes / 1024),
      userAgent: navigator.userAgent.slice(0, 140),
      logs: window._bugDraft.includeLogs ? _errorBuffer.slice(-15) : []
    };
  }

  // --- 5. МОДАЛЬНОЕ ОКНО «🐞 СООБЩИТЬ ОБ ОШИБКЕ» ---
  function ENSURE_BUG_MODAL() {
    let m = document.getElementById('bug-report-modal');
    if (m) return m;
    m = document.createElement('div');
    m.className = 'modal';
    m.id = 'bug-report-modal';
    m.style.zIndex = '95800';
    m.innerHTML = `<div class="modal-content" id="bug-report-content" style="max-width:680px; width:95%;"></div>`;
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('active'); });
    document.body.appendChild(m);

    // Поддержка вставки скриншота из буфера обмена (Ctrl+V) прямо в окне баг-репорта
    document.addEventListener('paste', (e) => {
      if (!document.getElementById('bug-report-modal')?.classList.contains('active')) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const file = it.getAsFile();
          if (file) READ_IMAGE_FILE_TO_DRAFT(file);
        }
      }
    });

    return m;
  }

  window.OPEN_BUG_REPORT_MODAL = async function(autoCapture = true) {
    ENSURE_BUG_MODAL();
    if (autoCapture && window._bugDraft.screenshots.length === 0) {
      try {
        const autoShot = await window.CAPTURE_GAME_SCREENSHOT();
        ADD_SCREENSHOT_TO_DRAFT(autoShot);
      } catch (e) {}
    }
    RENDER_BUG_REPORT_MODAL();
    OM('bug-report-modal');
  };

  window.TAKE_FRESH_GAME_SHOT = async function() {
    const m = document.getElementById('bug-report-modal');
    if (m) m.style.visibility = 'hidden';
    await new Promise(r => setTimeout(r, 60));
    try {
      const shot = await window.CAPTURE_GAME_SCREENSHOT();
      ADD_SCREENSHOT_TO_DRAFT(shot);
    } finally {
      if (m) m.style.visibility = 'visible';
      RENDER_BUG_REPORT_MODAL();
    }
  };

  window.RENDER_BUG_REPORT_MODAL = function() {
    const cont = document.getElementById('bug-report-content');
    if (!cont) return;
    const d = window._bugDraft;

    const cats = [
      { id: 'map', label: '🗺️ Карта и редактор' },
      { id: 'combat', label: '⚔️ Бой и механики' },
      { id: 'sheet', label: '📋 Лист / Заклинания' },
      { id: 'ui', label: '🎨 Интерфейс и вёрстка' },
      { id: 'sync', label: '💬 Чат / Личка / Сеть' },
      { id: 'hub', label: '🏠 Профиль / Мастерская' },
      { id: 'other', label: '❓ Другое' }
    ];

    const sevs = [
      { id: 'low', label: '🟡 Мелочь' },
      { id: 'medium', label: '🟠 Мешает играть' },
      { id: 'high', label: '🔴 Критично' }
    ];

    const shotsHTML = d.screenshots.map((src, idx) => `
      <div style="position:relative; background:var(--ui-bg); border:1px solid var(--ui-border-strong); border-radius:8px; padding:5px; display:flex; flex-direction:column; gap:5px;">
        <img src="${src}" onclick="OPEN_BUG_ANNOTATOR(${idx})" title="Нажмите, чтобы обвести баг красным маркером"
             style="width:100%; height:96px; object-fit:cover; border-radius:5px; cursor:pointer; display:block;">
        <div style="display:flex; gap:4px;">
          <button class="btn-small" style="flex:1; padding:3px 5px; font-size:0.74rem;" onclick="OPEN_BUG_ANNOTATOR(${idx})">✏️ Обвести</button>
          <button class="btn-small btn-danger" style="padding:3px 7px; font-size:0.74rem;" onclick="REMOVE_BUG_SCREENSHOT(${idx})">✕</button>
        </div>
      </div>
    `).join('');

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--ui-border); padding-bottom:10px; margin-bottom:12px;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.2rem;">🐞 Сообщить об ошибке</h2>
        <button data-custom-bg="1" onclick="CM('bug-report-modal')"
                style="background:transparent; color:var(--ui-muted); border:1px solid var(--ui-border); padding:4px 10px; border-radius:7px; box-shadow:none;">✕</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; text-align:left; max-height:72vh; overflow-y:auto; padding-right:2px;">
        <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:8px;">
          <div>
            <label style="font-size:0.82rem; color:var(--ui-muted); display:block; margin-bottom:4px;">Где случился баг?</label>
            <select onchange="window._bugDraft.category=this.value;" style="width:100%; text-align:left; padding:7px;">
              ${cats.map(c => `<option value="${c.id}" ${d.category === c.id ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="font-size:0.82rem; color:var(--ui-muted); display:block; margin-bottom:4px;">Насколько критично?</label>
            <select onchange="window._bugDraft.severity=this.value;" style="width:100%; text-align:left; padding:7px;">
              ${sevs.map(s => `<option value="${s.id}" ${d.severity === s.id ? 'selected' : ''}>${s.label}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label style="font-size:0.82rem; color:var(--ui-muted); display:block; margin-bottom:4px;">Кратко суть проблемы *</label>
          <input type="text" id="bug-inp-title" value="${ESC(d.title)}" oninput="window._bugDraft.title=this.value;"
                 placeholder="Напр.: При смене класса не открывается выбор подкласса" style="width:100%; text-align:left; padding:8px;">
        </div>

        <div>
          <label style="font-size:0.82rem; color:var(--ui-muted); display:block; margin-bottom:4px;">Подробное описание и как повторить *</label>
          <textarea id="bug-inp-desc" oninput="window._bugDraft.desc=this.value;" style="width:100%; min-height:86px; text-align:left; padding:8px;"
                    placeholder="Что вы нажали, что ожидали увидеть и что произошло на самом деле...">${ESC(d.desc)}</textarea>
        </div>

        <!-- Блок скриншотов -->
        <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:10px 12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
            <span style="font-weight:700; font-size:0.88rem; color:var(--ui-accent);">📸 Скриншоты (${d.screenshots.length}/${MAX_SCREENSHOTS})</span>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button class="btn-small" onclick="TAKE_FRESH_GAME_SHOT()">📸 Снимок игры</button>
              <button class="btn-small" onclick="CAPTURE_DISPLAY_SCREENSHOT()">🖥️ Захват экрана</button>
              <label class="btn-small" style="cursor:pointer; display:inline-flex; align-items:center; gap:4px; padding:5px 9px; border-radius:6px; background:var(--ui-btn-bg); color:var(--ui-btn-text); border:1px solid var(--ui-border-strong); font-weight:600; font-size:0.82rem;">
                📁 Файл
                <input type="file" accept="image/*" multiple style="display:none;" onchange="HANDLE_BUG_FILE_INPUT(this)">
              </label>
            </div>
          </div>

          ${d.screenshots.length
            ? `<div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">${shotsHTML}</div>`
            : `<div style="padding:14px; border:1px dashed var(--ui-border-strong); border-radius:8px; text-align:center; color:var(--ui-muted); font-size:0.82rem;">
                 Нажмите <b>«📸 Снимок игры»</b>, загрузите файл или просто вставьте скриншот из буфера (<b>Ctrl+V</b>).
               </div>`}
          <div style="font-size:0.76rem; color:var(--ui-muted); margin-top:6px;">
            💡 Можно вставить скрин через <b>Ctrl+V</b> и нажать <b>«✏️ Обвести»</b>, чтобы выделить проблемное место красным маркером.
          </div>
        </div>

        <label style="display:flex; align-items:center; gap:8px; font-size:0.82rem; color:var(--ui-muted); cursor:pointer;">
          <input type="checkbox" ${d.includeLogs ? 'checked' : ''} onchange="window._bugDraft.includeLogs=this.checked;">
          <span>Прикрепить технические логи ошибок (${_errorBuffer.length}) и параметры комнаты (поможет быстрее починить баг)</span>
        </label>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:14px; gap:8px;">
        <small style="color:var(--ui-muted);">Горячая клавиша: Alt + B</small>
        <div style="display:flex; gap:8px;">
          <button onclick="CM('bug-report-modal')">Отмена</button>
          <button class="btn-save" id="bug-submit-btn" onclick="SUBMIT_BUG_REPORT()">🚀 Отправить баг-репорт</button>
        </div>
      </div>
    `;
  };

  // --- 6. ОТПРАВКА РЕПОРТА В FIREBASE ---
  window.SUBMIT_BUG_REPORT = async function() {
    const title = (document.getElementById('bug-inp-title')?.value || window._bugDraft.title || '').trim();
    const desc = (document.getElementById('bug-inp-desc')?.value || window._bugDraft.desc || '').trim();

    if (!title && !desc) {
      showMessage('⚠️ Опишите ошибку', 'Укажите хотя бы заголовок или краткое описание того, что пошло не так.');
      return;
    }

    const btn = document.getElementById('bug-submit-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Отправка...'; }

    const diag = COLLECT_DIAGNOSTICS_SNAPSHOT();
    const id = 'bug_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    const report = {
      id,
      status: 'open',
      category: window._bugDraft.category || 'other',
      severity: window._bugDraft.severity || 'medium',
      title: title || desc.slice(0, 60),
      desc: desc || title,
      screenshots: window._bugDraft.screenshots.slice(0, MAX_SCREENSHOTS),
      diag,
      adminNote: '',
      createdAt: Date.now(),
      dateStr: new Date().toLocaleDateString('ru-RU') + ' ' + new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })
    };

    // Сохраняем локально как резервную копию
    try {
      const loc = JSON.parse(localStorage.getItem(LOCAL_BUGS_KEY) || '[]');
      loc.unshift(report);
      localStorage.setItem(LOCAL_BUGS_KEY, JSON.stringify(loc.slice(0, 25)));
    } catch (e) {}

    try {
      const res = await fetch(`${FB_BUGS_URL}/${encodeURIComponent(id)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report)
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
    } catch (e) {
      PUSH_TELEMETRY_LOG('BUG_SEND_ERR', e.message || e);
      if (btn) { btn.disabled = false; btn.textContent = '🚀 Повторить отправку'; }
      showMessage('⚠️ Репорт не отправлен', 'Не удалось связаться с сервером. Черновик сохранён в открытой форме — повторите отправку.');
      return;
    }

    // Очищаем черновик
    window._bugDraft = {
      category: 'map',
      severity: 'medium',
      title: '',
      desc: '',
      steps: '',
      screenshots: [],
      includeLogs: true
    };

    CM('bug-report-modal');
    showMessage(
      '✅ Спасибо! Баг-репорт отправлен',
      'Ваше сообщение и прикреплённые скриншоты переданы администратору. Это поможет сделать сайт стабильнее!'
    );
    if (window.IS_REAL_ADMIN && window.IS_REAL_ADMIN()) {
      SYNC_BUG_REPORTS_FROM_CLOUD();
    }
  };

  // --- 7. АДМИН-ИНБОКС: ПРОСМОТР, СТАТУСЫ, ЛАЙТБОКС СКРИНШОТОВ И ЭКСПОРТ JSON ---
  window.SYNC_BUG_REPORTS_FROM_CLOUD = SYNC_BUG_REPORTS_FROM_CLOUD;
  async function SYNC_BUG_REPORTS_FROM_CLOUD() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    try {
      const res = await fetch(`${FB_BUGS_URL}.json`);
      if (res.ok) {
        const raw = await res.json();
        const cloud = (raw && typeof raw === 'object') ? Object.values(raw).filter(Boolean) : [];
        const local = JSON.parse(localStorage.getItem(LOCAL_BUGS_KEY) || '[]');
        const byId = new Map();
        local.forEach(b => { if (b && b.id) byId.set(b.id, b); });
        cloud.forEach(b => { if (b && b.id) byId.set(b.id, b); });
        window._bugCloudList = Array.from(byId.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        UPDATE_ADMIN_BUG_BADGE();
        if (document.getElementById('admin-panel-modal')?.classList.contains('active') && window._adminTab === 'bugs') {
          RENDER_ADMIN_PANEL_MODAL();
        }
      }
    } catch (e) {}
  }

  function UPDATE_ADMIN_BUG_BADGE() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    const openCnt = (window._bugCloudList || []).filter(b => (b.status || 'open') === 'open').length;
    document.querySelectorAll('[data-admin-ui="admin"]').forEach(btn => {
      if (btn.textContent.includes('Админка')) {
        btn.innerHTML = openCnt > 0
          ? `🛡️ Админка <span style="background:#ef4444; color:#fff; border-radius:9px; padding:1px 6px; font-size:0.74rem; margin-left:3px;">${openCnt}</span>`
          : '🛡️ Админка';
      }
    });
  }

  window.ADMIN_SET_BUG_STATUS = async function(bugId, nextStatus) {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    const item = (window._bugCloudList || []).find(b => b.id === bugId);
    if (item) item.status = nextStatus;
    UPDATE_ADMIN_BUG_BADGE();
    if (typeof RENDER_ADMIN_PANEL_MODAL === 'function') RENDER_ADMIN_PANEL_MODAL();

    await fetch(`${FB_BUGS_URL}/${encodeURIComponent(bugId)}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus })
    }).catch(() => {});
  };

  window.ADMIN_SAVE_BUG_NOTE = async function(bugId) {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    const inp = document.getElementById('bug-note-' + bugId);
    if (!inp) return;
    const note = inp.value.trim();
    const item = (window._bugCloudList || []).find(b => b.id === bugId);
    if (item) item.adminNote = note;

    await fetch(`${FB_BUGS_URL}/${encodeURIComponent(bugId)}.json`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ adminNote: note })
    }).catch(() => {});
    showMessage('💾 Сохранено', 'Заметка по баг-репорту обновлена.');
  };

  window.ADMIN_DELETE_BUG_REPORT = async function(bugId) {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    if (!confirm('Удалить этот баг-репорт навсегда?')) return;
    window._bugCloudList = (window._bugCloudList || []).filter(b => b.id !== bugId);
    try {
      const loc = JSON.parse(localStorage.getItem(LOCAL_BUGS_KEY) || '[]').filter(b => b.id !== bugId);
      localStorage.setItem(LOCAL_BUGS_KEY, JSON.stringify(loc));
    } catch (e) {}
    UPDATE_ADMIN_BUG_BADGE();
    if (typeof RENDER_ADMIN_PANEL_MODAL === 'function') RENDER_ADMIN_PANEL_MODAL();
    await fetch(`${FB_BUGS_URL}/${encodeURIComponent(bugId)}.json`, { method: 'DELETE' }).catch(() => {});
  };

  window.OPEN_BUG_SCREENSHOT_LIGHTBOX = function(src) {
    let m = document.getElementById('bug-lightbox-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'bug-lightbox-modal';
      m.style.zIndex = '96600';
      m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.innerHTML = `
      <div class="modal-content" style="max-width:95vw; width:auto; padding:10px; background:#0d0c0b;">
        <img src="${src}" style="max-width:92vw; max-height:84vh; display:block; border-radius:6px;">
        <div style="text-align:right; margin-top:8px;">
          <button onclick="CM('bug-lightbox-modal')">Закрыть</button>
        </div>
      </div>
    `;
    OM('bug-lightbox-modal');
  };

  window.EXPORT_BUG_REPORTS_JSON = function() {
    const list = (window._bugCloudList || []).map(b => ({
      id: b.id,
      status: b.status,
      category: b.category,
      severity: b.severity,
      title: b.title,
      desc: b.desc,
      date: b.dateStr,
      diag: b.diag,
      screenshotsCount: (b.screenshots || []).length
    }));
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `dnd_bug_reports_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  window.RENDER_ADMIN_BUGS_TAB = function() {
    const all = window._bugCloudList || [];
    const curFilter = window._bugAdminFilter || 'open';
    const filtered = curFilter === 'all' ? all : all.filter(b => (b.status || 'open') === curFilter);

    const catMap = {
      map: '🗺️ Карта', combat: '⚔️ Бой', sheet: '📋 Лист/Магия',
      ui: '🎨 Вёрстка', sync: '💬 Сеть/Чат', hub: '🏠 Профиль/Хаб', other: '❓ Другое'
    };
    const sevBadge = {
      low: '<span style="background:#3a4a38; color:#cce5c8; padding:2px 7px; border-radius:6px; font-size:0.75rem;">🟡 Мелочь</span>',
      medium: '<span style="background:#6e4b26; color:#fae0c3; padding:2px 7px; border-radius:6px; font-size:0.75rem;">🟠 Мешает</span>',
      high: '<span style="background:#7e2c2c; color:#ffd6d6; padding:2px 7px; border-radius:6px; font-size:0.75rem;">🔴 Критично</span>'
    };

    const filterBtns = [
      { id: 'open', label: `🆕 Новые (${all.filter(b => (b.status || 'open') === 'open').length})` },
      { id: 'in_progress', label: `🔧 В работе (${all.filter(b => b.status === 'in_progress').length})` },
      { id: 'fixed', label: `✅ Исправлено (${all.filter(b => b.status === 'fixed').length})` },
      { id: 'closed', label: `📦 Архив (${all.filter(b => b.status === 'closed').length})` },
      { id: 'all', label: `Все (${all.length})` }
    ].map(f => `
      <button class="btn-small" onclick="window._bugAdminFilter='${f.id}'; RENDER_ADMIN_PANEL_MODAL();"
              style="background:${curFilter === f.id ? 'var(--ui-accent)' : 'var(--ui-panel2)'}; color:${curFilter === f.id ? '#181510' : 'var(--ui-text)'}; border:1px solid var(--ui-border-strong);">
        ${f.label}
      </button>
    `).join('');

    const cardsHTML = filtered.length ? filtered.map(b => {
      const shots = Array.isArray(b.screenshots) ? b.screenshots : [];
      const diag = b.diag || {};
      const logs = Array.isArray(diag.logs) ? diag.logs : [];

      return `
        <div style="background:var(--ui-panel2); border:1px solid var(--ui-border); border-radius:10px; padding:12px 14px; margin-bottom:10px; text-align:left;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
              ${sevBadge[b.severity] || sevBadge.medium}
              <span style="background:var(--ui-bg); border:1px solid var(--ui-border); padding:2px 7px; border-radius:6px; font-size:0.76rem; color:var(--ui-accent);">
                ${catMap[b.category] || '❓ Другое'}
              </span>
              <b style="color:var(--ui-text); font-size:1rem;">${ESC(b.title)}</b>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <select onchange="ADMIN_SET_BUG_STATUS('${ESC(b.id)}', this.value)" style="padding:3px 6px; font-size:0.78rem; width:auto;">
                <option value="open" ${(b.status || 'open') === 'open' ? 'selected' : ''}>🆕 Новый</option>
                <option value="in_progress" ${b.status === 'in_progress' ? 'selected' : ''}>🔧 В работе</option>
                <option value="fixed" ${b.status === 'fixed' ? 'selected' : ''}>✅ Исправлено</option>
                <option value="closed" ${b.status === 'closed' ? 'selected' : ''}>📦 Закрыт</option>
              </select>
              <button class="btn-small btn-danger" style="padding:3px 7px;" onclick="ADMIN_DELETE_BUG_REPORT('${ESC(b.id)}')">🗑️</button>
            </div>
          </div>

          <div style="font-size:0.8rem; color:var(--ui-muted); margin-bottom:8px;">
            👤 <b>${ESC(diag.userName || '—')}</b> (${ESC(diag.userLogin || '—')}) •
            Роль: <b>${ESC(diag.role || '—')}</b> •
            Комната: <b>#${ESC(diag.roomCode || '—')}</b> •
            🕒 ${ESC(b.dateStr || '')}
          </div>

          <div style="background:var(--ui-bg); border:1px solid var(--ui-border); border-radius:7px; padding:9px 11px; font-size:0.9rem; white-space:pre-wrap; color:var(--ui-text); margin-bottom:8px;">${ESC(b.desc)}</div>

          ${shots.length ? `
            <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
              ${shots.map((s, idx) => `
                <img src="${s}" loading="lazy" decoding="async" onclick="OPEN_BUG_SCREENSHOT_LIGHTBOX(this.src)" title="Нажмите для увеличения"
                     style="width:140px; height:88px; object-fit:cover; border-radius:6px; border:1px solid var(--ui-border-strong); cursor:zoom-in;">
              `).join('')}
            </div>
          ` : ''}

          <details style="font-size:0.8rem; color:var(--ui-muted); margin-bottom:8px;">
            <summary style="cursor:pointer; color:var(--ui-accent);">🔍 Диагностика и логи ошибок (${logs.length})</summary>
            <div style="background:var(--ui-bg); border:1px solid var(--ui-border); border-radius:6px; padding:8px; margin-top:5px; font-family:monospace; font-size:0.76rem; line-height:1.45;">
              Герой: ${ESC(diag.hero || '—')} | Экран: ${ESC(diag.viewport || '—')} | Хранилище: ${diag.storageKB || 0} КБ<br>
              Открытые окна: ${ESC(diag.openModals || 'нет')}<br>
              ${logs.length ? '<hr style="border-color:var(--ui-border); margin:5px 0;">' + logs.map(l => `[${ESC(l.t)}] <b>${ESC(l.lvl)}</b>: ${ESC(l.msg)}`).join('<br>') : 'Ошибок JS не зафиксировано.'}
            </div>
          </details>

          <div style="display:flex; gap:6px; align-items:center;">
            <input type="text" id="bug-note-${ESC(b.id)}" value="${ESC(b.adminNote || '')}" placeholder="Заметка админа / причина бага..." style="flex:1; padding:5px 8px; font-size:0.82rem; text-align:left;">
            <button class="btn-small" onclick="ADMIN_SAVE_BUG_NOTE('${ESC(b.id)}')">💾 Заметка</button>
          </div>
        </div>
      `;
    }).join('') : `
      <div style="padding:28px; text-align:center; background:var(--ui-panel2); border:1px dashed var(--ui-border); border-radius:10px; color:var(--ui-muted);">
        В этой категории баг-репортов пока нет 🎉
      </div>
    `;

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">${filterBtns}</div>
        <div style="display:flex; gap:6px;">
          <button class="btn-small" onclick="SYNC_BUG_REPORTS_FROM_CLOUD()">🔄 Обновить</button>
          <button class="btn-small" onclick="EXPORT_BUG_REPORTS_JSON()">📥 Экспорт JSON</button>
        </div>
      </div>
      <div style="max-height:56vh; overflow-y:auto; padding-right:4px;">
        ${cardsHTML}
      </div>
    `;
  };

  // --- 8. ВСТРАИВАНИЕ КНОПОК «🐞 БАГ» И ВКЛАДКИ В АДМИНКУ ---
  function CREATE_BUG_BTN(label) {
    const b = document.createElement('button');
    b.className = 'btn-small';
    b.setAttribute('data-bug-report-btn', '1');
    b.title = 'Сообщить об ошибке и прикрепить скриншот (Alt+B)';
    b.textContent = label;
    b.onclick = () => window.OPEN_BUG_REPORT_MODAL(true);
    return b;
  }

  function INJECT_BUG_BUTTONS() {
    // 1. Верхняя панель комнаты
    const bar = document.getElementById('role-status-bar');
    if (bar && bar.style.display !== 'none') {
      bar.querySelectorAll('[data-bug-report-btn]').forEach(el => el.remove());
      const exitBtn = bar.querySelector('button[onclick="SHOW_LOBBY_SCREEN()"]');
      if (exitBtn && exitBtn.parentElement) {
        exitBtn.parentElement.insertBefore(CREATE_BUG_BTN('🐞 Баг'), exitBtn);
      }
    }

    // 2. Лобби
    const lobby = document.getElementById('lobby-screen');
    if (lobby && lobby.style.display !== 'none') {
      const logoutBtn = lobby.querySelector('button[onclick="LOGOUT_ACCOUNT()"]');
      if (logoutBtn && logoutBtn.parentElement) {
        logoutBtn.parentElement.querySelectorAll('[data-bug-report-btn]').forEach(el => el.remove());
        logoutBtn.parentElement.insertBefore(CREATE_BUG_BTN('🐞 Баг'), logoutBtn);
      }
    }

    // 3. Экран входа
    const authPanel = document.querySelector('#auth-overlay-screen .panel');
    if (authPanel && !authPanel.querySelector('[data-bug-report-btn]')) {
      const b = CREATE_BUG_BTN('🐞 Сообщить об ошибке на сайте');
      b.style.cssText = 'width:100%; margin-top:6px; padding:7px;';
      authPanel.appendChild(b);
    }

    UPDATE_ADMIN_BUG_BADGE();
  }

  // Хуки в рендеры и Админ-панель
  const _ORIG_AUTH_BUG = window.RENDER_AUTH_SCREEN;
  if (typeof _ORIG_AUTH_BUG === 'function') {
    window.RENDER_AUTH_SCREEN = function() { _ORIG_AUTH_BUG(); INJECT_BUG_BUTTONS(); };
  }

  const _ORIG_LOBBY_BUG = window.RENDER_LOBBY_HTML;
  if (typeof _ORIG_LOBBY_BUG === 'function') {
    window.RENDER_LOBBY_HTML = function() { _ORIG_LOBBY_BUG(); INJECT_BUG_BUTTONS(); };
  }

  const _ORIG_APPLY_BUG = window.APPLY_ROLE_VIEW;
  if (typeof _ORIG_APPLY_BUG === 'function') {
    window.APPLY_ROLE_VIEW = function() { _ORIG_APPLY_BUG(); INJECT_BUG_BUTTONS(); };
  }

  const _ORIG_SETTINGS_BUG = window.RENDER_UI_SETTINGS_MODAL;
  if (typeof _ORIG_SETTINGS_BUG === 'function') {
    window.RENDER_UI_SETTINGS_MODAL = function() {
      _ORIG_SETTINGS_BUG();
      const cont = document.getElementById('ui-settings-content');
      if (!cont || cont.querySelector('[data-bug-report-btn]')) return;
      const resetBtn = cont.querySelector('button[onclick="RESET_UI_PREFS()"]');
      if (resetBtn && resetBtn.parentElement) {
        const b = CREATE_BUG_BTN('🐞 Нашли баг?');
        b.setAttribute('data-custom-bg', '1');
        b.style.cssText = 'background:var(--ui-panel2); color:var(--ui-accent); border:1px solid var(--ui-border-strong); box-shadow:none;';
        b.onclick = () => { CM('ui-settings-modal'); window.OPEN_BUG_REPORT_MODAL(true); };
        resetBtn.after(b);
      }
    };
  }

  const _ORIG_ADMIN_BUG = window.RENDER_ADMIN_PANEL_MODAL;
  if (typeof _ORIG_ADMIN_BUG === 'function') {
    window.RENDER_ADMIN_PANEL_MODAL = function() {
      _ORIG_ADMIN_BUG();
      const cont = document.getElementById('admin-panel-content');
      if (!cont) return;

      const tabButtons = cont.querySelectorAll('button[onclick*="window._adminTab="]');
      if (tabButtons.length > 0 && !cont.querySelector('[data-admin-tab-bugs]')) {
        const bar = tabButtons[0].parentElement;
        const isAct = (window._adminTab === 'bugs');
        const openCnt = (window._bugCloudList || []).filter(b => (b.status || 'open') === 'open').length;

        const btn = document.createElement('button');
        btn.className = 'btn-small';
        btn.setAttribute('data-admin-tab-bugs', '1');
        btn.style.cssText = `flex:1; min-width:140px; padding:9px; background:${isAct ? '#c9a96e' : '#181715'}; color:${isAct ? '#181510' : '#ccc'}; border:1px solid ${isAct ? '#e0c58e' : '#423c33'};`;
        btn.textContent = openCnt > 0 ? `🐞 Баг-репорты (${openCnt})` : '🐞 Баг-репорты';
        btn.onclick = () => {
          window._adminTab = 'bugs';
          SYNC_BUG_REPORTS_FROM_CLOUD();
          window.RENDER_ADMIN_PANEL_MODAL();
        };
        bar.appendChild(btn);

        if (isAct) {
          tabButtons.forEach(tb => {
            tb.style.background = '#181715';
            tb.style.color = '#ccc';
            tb.style.borderColor = '#423c33';
          });
          const cleanupBtn = bar.querySelector('[data-admin-tab-cleanup]');
          if (cleanupBtn) {
            cleanupBtn.style.background = '#181715';
            cleanupBtn.style.color = '#ccc';
            cleanupBtn.style.borderColor = '#423c33';
          }
          const bodyEl = bar.nextElementSibling;
          const footer = bodyEl?.nextElementSibling;
          if (bodyEl && footer) {
            bodyEl.outerHTML = `<div>${window.RENDER_ADMIN_BUGS_TAB()}</div>`;
          }
        }
      }
    };
  }

  // Горячая клавиша Alt + B
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'b' || e.key === 'B' || e.key === 'и' || e.key === 'И')) {
      e.preventDefault();
      window.OPEN_BUG_REPORT_MODAL(true);
    }
  });

  // Лёгкая фоновая проверка новых баг-репортов (?shallow=true — ~150 байт вместо мегабайт скриншотов!)
  let _lastShallowBugIds = '';
  let _bugFullSyncedOnce = false;
  async function CHECK_BUG_REPORTS_LIGHTWEIGHT() {
    if (!window.IS_REAL_ADMIN || !window.IS_REAL_ADMIN()) return;
    if (document.hidden) return;
    try {
      const res = await fetch(`${FB_BUGS_URL}.json?shallow=true`);
      if (!res.ok) return;
      const keysObj = await res.json();
      const ids = (keysObj && typeof keysObj === 'object') ? Object.keys(keysObj).sort() : [];
      const sig = ids.join(',');
      if (!ids.length) {
        _lastShallowBugIds = '';
        return;
      }
      // Если открыта вкладка багов в Админке ИЛИ появились новые ID — подтягиваем полные данные
      const adminBugsOpen = document.getElementById('admin-panel-modal')?.classList.contains('active') && window._adminTab === 'bugs';
      if (adminBugsOpen || (_bugFullSyncedOnce && sig !== _lastShallowBugIds)) {
        _lastShallowBugIds = sig;
        SYNC_BUG_REPORTS_FROM_CLOUD();
        return;
      }
      _lastShallowBugIds = sig;
    } catch (e) {}
  }

  // При открытии Админки подгружаем баг-репорты ровно 1 раз (дальше по кнопке «Обновить» или при новых ID)
  const _ORIG_OPEN_ADMIN_BUG = window.OPEN_ADMIN_PANEL;
  if (typeof _ORIG_OPEN_ADMIN_BUG === 'function') {
    window.OPEN_ADMIN_PANEL = function() {
      const res = _ORIG_OPEN_ADMIN_BUG.apply(this, arguments);
      if (window.IS_REAL_ADMIN && window.IS_REAL_ADMIN() && !_bugFullSyncedOnce) {
        _bugFullSyncedOnce = true;
        SYNC_BUG_REPORTS_FROM_CLOUD();
      }
      return res;
    };
  }

  // Первичная инициализация кнопок и лёгкая фоновая проверка (без скачивания всех скриншотов каждые 45 сек!)
  setTimeout(() => {
    INJECT_BUG_BUTTONS();
    if (window.IS_REAL_ADMIN && window.IS_REAL_ADMIN()) {
      CHECK_BUG_REPORTS_LIGHTWEIGHT();
      setInterval(CHECK_BUG_REPORTS_LIGHTWEIGHT, 120000);
    }
  }, 1500);
})();