// ================================================================
// ✨ ВИЗУАЛ, ПОГОДА, АНИМАЦИИ КАРТЫ И БОЕВЫЕ ЭФФЕКТЫ (map_vfx_animations.js)
// - Плавные CSS-анимации интерфейса и модальных окон
// - Слой погодных и атмосферных частиц поверх боевой карты (дождь, снег, пепел, туман, светлячки)
// - Визуальные эффекты атак, критов, заклинаний, лечения и тряски карты
// - Анимированный трек перемещения фишек и всплывающие цифры урона/лечения
// ================================================================
(function INIT_MAP_VFX_ANIMATIONS_V1() {
  const LS_VFX_KEY = 'dnd_map_vfx_prefs_v1';

  const DEFAULT_VFX = {
    enabled: true,
    weather: 'none', // 'none' | 'rain' | 'snow' | 'embers' | 'fireflies' | 'fog'
    screenShake: true,
    spellParticles: true,
    smoothUi: true
  };

  window._vfxPrefs = Object.assign({}, DEFAULT_VFX);
  try {
    const saved = JSON.parse(localStorage.getItem(LS_VFX_KEY) || 'null');
    if (saved && typeof saved === 'object') {
      window._vfxPrefs = Object.assign({}, DEFAULT_VFX, saved);
    }
  } catch (e) {}

  function SAVE_VFX_PREFS() {
    try { localStorage.setItem(LS_VFX_KEY, JSON.stringify(window._vfxPrefs)); } catch (e) {}
  }

  // ================================================================
  // 1. ВНЕДРЕНИЕ CSS-АНИМАЦИЙ ИНТЕРФЕЙСА И БОЕВЫХ ЭФФЕКТОВ
  // ================================================================
  function INJECT_VFX_STYLES() {
    if (document.getElementById('dnd-vfx-anim-styles')) return;
    const style = document.createElement('style');
    style.id = 'dnd-vfx-anim-styles';
    style.textContent = `
      @keyframes dndModalPopIn {
        0% { opacity: 0; transform: translateY(10px) scale(0.97); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }
      @keyframes dndMapShake {
        0%, 100% { transform: translate(0, 0); }
        20% { transform: translate(-5px, 3px); }
        40% { transform: translate(5px, -3px); }
        60% { transform: translate(-4px, -2px); }
        80% { transform: translate(3px, 2px); }
      }
      @keyframes dndFloatBadge {
        0% { opacity: 0; transform: translate(-50%, 6px) scale(0.85); }
        18% { opacity: 1; transform: translate(-50%, -4px) scale(1.06); }
        80% { opacity: 1; transform: translate(-50%, -26px) scale(1); }
        100% { opacity: 0; transform: translate(-50%, -40px) scale(0.95); }
      }
      @keyframes dndPulseRing {
        0% { transform: translate(-50%, -50%) scale(0.25); opacity: 0.95; }
        100% { transform: translate(-50%, -50%) scale(2.4); opacity: 0; }
      }
      @keyframes dndFogDrift {
        0% { background-position: 0% 50%; }
        50% { background-position: 100% 50%; }
        100% { background-position: 0% 50%; }
      }

      body.vfx-smooth-ui .modal.active .modal-content {
        animation: dndModalPopIn 0.2s cubic-bezier(0.22, 1, 0.36, 1);
      }
      body.vfx-smooth-ui .btn-small,
      body.vfx-smooth-ui .btn-save,
      body.vfx-smooth-ui .btn-danger {
        transition: transform 0.12s ease, box-shadow 0.16s ease, filter 0.16s ease;
      }
      body.vfx-smooth-ui .btn-small:hover,
      body.vfx-smooth-ui .btn-save:hover {
        transform: translateY(-1px);
      }
      body.vfx-smooth-ui .btn-small:active {
        transform: translateY(0px) scale(0.98);
      }

      .vfx-map-shake {
        animation: dndMapShake 0.34s ease-in-out;
      }

      #vfx-overlay-layer {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        z-index: 42;
      }

      #vfx-weather-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
      }

      #vfx-fog-backdrop {
        position: absolute;
        inset: 0;
        pointer-events: none;
        display: none;
        background: radial-gradient(circle at 30% 40%, rgba(215, 225, 235, 0.16), transparent 55%),
                    radial-gradient(circle at 75% 65%, rgba(195, 210, 225, 0.14), transparent 60%);
        background-size: 180% 180%;
        animation: dndFogDrift 18s ease-in-out infinite;
      }

      .vfx-floating-text {
        position: absolute;
        font-weight: 800;
        font-size: 0.95rem;
        text-shadow: 0 2px 6px rgba(0,0,0,0.95);
        white-space: nowrap;
        pointer-events: none;
        animation: dndFloatBadge 1.35s cubic-bezier(0.18, 0.89, 0.32, 1.28) forwards;
        z-index: 48;
      }

      .vfx-wave-ring {
        position: absolute;
        width: 56px;
        height: 56px;
        border-radius: 50%;
        border: 3px solid #d2b278;
        pointer-events: none;
        animation: dndPulseRing 0.72s ease-out forwards;
        z-index: 45;
      }
    `;
    document.head.appendChild(style);
  }

  function APPLY_UI_ANIM_CLASS() {
    document.body.classList.toggle('vfx-smooth-ui', !!(window._vfxPrefs.enabled && window._vfxPrefs.smoothUi));
  }

  // ================================================================
  // 2. СЛОЙ ПОГОДЫ И АТМОСФЕРНЫХ ЧАСТИЦ НАД КАРТОЙ
  // ================================================================
  let weatherRaf = null;
  let weatherParticles = [];
  let burstParticles = [];

  function GET_MAP_STAGE() {
    return document.getElementById('map-viewport')
      || document.getElementById('battle-map-container')
      || document.querySelector('.map-viewport')
      || document.querySelector('#map-canvas')?.parentElement
      || null;
  }

  function ENSURE_VFX_LAYER() {
    const stage = GET_MAP_STAGE();
    if (!stage) return null;
    if (getComputedStyle(stage).position === 'static') {
      stage.style.position = 'relative';
    }
    let layer = document.getElementById('vfx-overlay-layer');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'vfx-overlay-layer';
      layer.innerHTML = `
        <div id="vfx-fog-backdrop"></div>
        <canvas id="vfx-weather-canvas"></canvas>
      `;
      stage.appendChild(layer);
    } else if (layer.parentElement !== stage) {
      stage.appendChild(layer);
    }
    return layer;
  }

  function RESIZE_VFX_CANVAS() {
    const canvas = document.getElementById('vfx-weather-canvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      if (canvas.width !== Math.round(rect.width)) canvas.width = Math.round(rect.width);
      if (canvas.height !== Math.round(rect.height)) canvas.height = Math.round(rect.height);
    }
  }

  function REBUILD_WEATHER_PARTICLES(w, h) {
    const mode = window._vfxPrefs.enabled ? window._vfxPrefs.weather : 'none';
    weatherParticles = [];
    if (mode === 'none' || mode === 'fog') return;

    const counts = { rain: 110, snow: 75, embers: 55, fireflies: 38 };
    const count = counts[mode] || 50;

    for (let i = 0; i < count; i++) {
      weatherParticles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: mode === 'rain' ? -1.4 - Math.random() * 0.8 : (Math.random() - 0.5) * 0.9,
        vy: mode === 'rain' ? 9 + Math.random() * 5
          : (mode === 'snow' ? 0.9 + Math.random() * 1.4
          : (mode === 'embers' ? -0.7 - Math.random() * 1.3 : (Math.random() - 0.5) * 0.6)),
        size: mode === 'rain' ? 11 + Math.random() * 7 : (1.5 + Math.random() * 2.8),
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  function START_VFX_LOOP() {
    if (weatherRaf) return;
    let lastMode = '';

    const tick = () => {
      weatherRaf = requestAnimationFrame(tick);
      const layer = ENSURE_VFX_LAYER();
      if (!layer) return;

      const fogEl = document.getElementById('vfx-fog-backdrop');
      const mode = window._vfxPrefs.enabled ? window._vfxPrefs.weather : 'none';
      if (fogEl) {
        fogEl.style.display = (mode === 'fog') ? 'block' : 'none';
      }

      const canvas = document.getElementById('vfx-weather-canvas');
      if (!canvas) return;
      RESIZE_VFX_CANVAS();
      const w = canvas.width || 800;
      const h = canvas.height || 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      if (mode !== lastMode) {
        lastMode = mode;
        REBUILD_WEATHER_PARTICLES(w, h);
      }

      ctx.clearRect(0, 0, w, h);

      // Погодные частицы
      if (mode !== 'none' && mode !== 'fog') {
        for (let i = 0; i < weatherParticles.length; i++) {
          const p = weatherParticles[i];
          p.phase += 0.04;
          p.x += p.vx + (mode === 'snow' || mode === 'fireflies' ? Math.sin(p.phase) * 0.45 : 0);
          p.y += p.vy + (mode === 'fireflies' ? Math.cos(p.phase * 0.8) * 0.35 : 0);

          if (p.y > h + 15) { p.y = -10; p.x = Math.random() * w; }
          if (p.y < -15) { p.y = h + 10; p.x = Math.random() * w; }
          if (p.x > w + 15) p.x = -10;
          if (p.x < -15) p.x = w + 10;

          if (mode === 'rain') {
            ctx.strokeStyle = 'rgba(175, 210, 245, 0.42)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
            ctx.stroke();
          } else if (mode === 'snow') {
            ctx.fillStyle = 'rgba(245, 248, 255, 0.72)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else if (mode === 'embers') {
            const alpha = 0.45 + 0.45 * Math.sin(p.phase * 2);
            ctx.fillStyle = `rgba(255, 130, 45, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else if (mode === 'fireflies') {
            const alpha = 0.25 + 0.65 * Math.abs(Math.sin(p.phase));
            ctx.fillStyle = `rgba(195, 245, 110, ${alpha.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Вспышки частиц заклинаний и ударов
      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const b = burstParticles[i];
        b.x += b.vx;
        b.y += b.vy;
        b.vx *= 0.95;
        b.vy *= 0.95;
        b.life -= 1;
        if (b.life <= 0) {
          burstParticles.splice(i, 1);
          continue;
        }
        const a = Math.max(0, b.life / b.maxLife);
        ctx.fillStyle = b.color.replace('ALPHA', a.toFixed(2));
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.size * a + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    weatherRaf = requestAnimationFrame(tick);
  }

  // ================================================================
  // 3. API БОЕВЫХ ЭФФЕКТОВ (УДАР, КРИТ, ЗАКЛИНАНИЕ, ЛЕЧЕНИЕ, ТЕКСТ)
  // ================================================================
  window.TRIGGER_MAP_SHAKE = function() {
    if (!window._vfxPrefs.enabled || !window._vfxPrefs.screenShake) return;
    const stage = GET_MAP_STAGE();
    if (!stage) return;
    stage.classList.remove('vfx-map-shake');
    void stage.offsetWidth;
    stage.classList.add('vfx-map-shake');
  };

  window.SPAWN_MAP_FLOATING_TEXT = function(x, y, text, color) {
    if (!window._vfxPrefs.enabled) return;
    const layer = ENSURE_VFX_LAYER();
    if (!layer) return;
    const rect = layer.getBoundingClientRect();
    const px = (typeof x === 'number') ? x : rect.width * 0.5;
    const py = (typeof y === 'number') ? y : rect.height * 0.45;

    const el = document.createElement('div');
    el.className = 'vfx-floating-text';
    el.style.left = `${px}px`;
    el.style.top = `${py}px`;
    el.style.color = color || '#ffd97d';
    el.textContent = String(text || '');
    layer.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  };

  window.PLAY_MAP_VFX = function(type = 'hit', opts = {}) {
    if (!window._vfxPrefs.enabled) return;
    const layer = ENSURE_VFX_LAYER();
    if (!layer) return;
    const rect = layer.getBoundingClientRect();
    const cx = (typeof opts.x === 'number') ? opts.x : rect.width * 0.5;
    const cy = (typeof opts.y === 'number') ? opts.y : rect.height * 0.48;

    const palettes = {
      hit: { ring: '#e85d5d', particle: 'rgba(245, 95, 85, ALPHA)', shake: false },
      crit: { ring: '#ffb703', particle: 'rgba(255, 195, 40, ALPHA)', shake: true },
      fire: { ring: '#ff6b2b', particle: 'rgba(255, 110, 35, ALPHA)', shake: true },
      frost: { ring: '#7bdff2', particle: 'rgba(135, 225, 250, ALPHA)', shake: false },
      arcane: { ring: '#b583ff', particle: 'rgba(185, 130, 255, ALPHA)', shake: false },
      heal: { ring: '#52b788', particle: 'rgba(95, 220, 145, ALPHA)', shake: false }
    };
    const pal = palettes[type] || palettes.hit;

    const ring = document.createElement('div');
    ring.className = 'vfx-wave-ring';
    ring.style.left = `${cx}px`;
    ring.style.top = `${cy}px`;
    ring.style.borderColor = pal.ring;
    layer.appendChild(ring);
    setTimeout(() => ring.remove(), 750);

    if (window._vfxPrefs.spellParticles) {
      const count = type === 'crit' || type === 'fire' ? 32 : 20;
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const spd = 1.6 + Math.random() * 4.2;
        burstParticles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          size: 2.2 + Math.random() * 2.8,
          life: 28 + Math.floor(Math.random() * 14),
          maxLife: 42,
          color: pal.particle
        });
      }
    }

    if (pal.shake || opts.shake) {
      window.TRIGGER_MAP_SHAKE();
    }
    if (opts.label) {
      window.SPAWN_MAP_FLOATING_TEXT(cx, cy - 12, opts.label, pal.ring);
    }
  };

  window.SET_MAP_WEATHER_VFX = function(weatherMode) {
    window._vfxPrefs.weather = weatherMode || 'none';
    SAVE_VFX_PREFS();
    ENSURE_VFX_LAYER();
    const sel = document.getElementById('vfx-weather-select');
    if (sel) sel.value = window._vfxPrefs.weather;
  };

  // ================================================================
  // 4. ПАНЕЛЬ БЫСТРОГО ВЫБОРА ПОГОДЫ И АНИМАЦИЙ
  // ================================================================
  window.OPEN_VFX_SETTINGS_MODAL = function() {
    let m = document.getElementById('vfx-settings-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'vfx-settings-modal';
      m.style.zIndex = '96500';
      m.innerHTML = `<div class="modal-content" id="vfx-settings-content" style="max-width:480px; width:94%; padding:16px 18px; text-align:left;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');
    RENDER_VFX_SETTINGS_MODAL();
  };

  window.RENDER_VFX_SETTINGS_MODAL = function() {
    const c = document.getElementById('vfx-settings-content');
    if (!c) return;
    const p = window._vfxPrefs;
    c.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px; margin-bottom:12px;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.15rem;">✨ Анимации и погода на карте</h2>
        <button class="btn-small" onclick="document.getElementById('vfx-settings-modal').classList.remove('active')">✕</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px; font-size:0.88rem;">
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" ${p.enabled ? 'checked' : ''} onchange="window._vfxPrefs.enabled=this.checked; SAVE_VFX_PREFS(); APPLY_UI_ANIM_CLASS();"> Включить визуальные эффекты
        </label>
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" ${p.smoothUi ? 'checked' : ''} onchange="window._vfxPrefs.smoothUi=this.checked; SAVE_VFX_PREFS(); APPLY_UI_ANIM_CLASS();"> Плавные анимации окон и кнопок
        </label>
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" ${p.spellParticles ? 'checked' : ''} onchange="window._vfxPrefs.spellParticles=this.checked; SAVE_VFX_PREFS();"> Частицы заклинаний и ударов
        </label>
        <label style="display:flex; align-items:center; gap:8px; cursor:pointer;">
          <input type="checkbox" ${p.screenShake ? 'checked' : ''} onchange="window._vfxPrefs.screenShake=this.checked; SAVE_VFX_PREFS();"> Тряска карты при критах и взрывах
        </label>

        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-top:4px;">
          <span>Погода и атмосфера сцены:</span>
          <select id="vfx-weather-select" onchange="SET_MAP_WEATHER_VFX(this.value)" style="padding:5px 8px;">
            <option value="none" ${p.weather === 'none' ? 'selected' : ''}>☀️ Ясно (без частиц)</option>
            <option value="rain" ${p.weather === 'rain' ? 'selected' : ''}>🌧️ Дождь</option>
            <option value="snow" ${p.weather === 'snow' ? 'selected' : ''}>❄️ Снегопад</option>
            <option value="embers" ${p.weather === 'embers' ? 'selected' : ''}>🔥 Искры и пепел</option>
            <option value="fireflies" ${p.weather === 'fireflies' ? 'selected' : ''}>✨ Лесные светлячки</option>
            <option value="fog" ${p.weather === 'fog' ? 'selected' : ''}>🌫️ Дрейфующий туман</option>
          </select>
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap; padding-top:8px; border-top:1px dashed var(--ui-border,#3e372f);">
          <button class="btn-small" onclick="PLAY_MAP_VFX('crit', {label:'💥 КРИТ 24!'})">💥 Тест крита</button>
          <button class="btn-small" onclick="PLAY_MAP_VFX('fire', {label:'🔥 Огненный шар'})">🔥 Огонь</button>
          <button class="btn-small" onclick="PLAY_MAP_VFX('frost', {label:'❄️ Мороз'})">❄️ Лёд</button>
          <button class="btn-small" onclick="PLAY_MAP_VFX('heal', {label:'💚 +14 HP'})">💚 Лечение</button>
        </div>
      </div>
    `;
  };

  INJECT_VFX_STYLES();
  APPLY_UI_ANIM_CLASS();
  START_VFX_LOOP();
})();
