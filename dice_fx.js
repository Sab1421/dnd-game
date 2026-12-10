// ================================================================
// 🎲 ВИЗУАЛЬНАЯ МЕХАНИКА КУБОВ И 55 .WEBP АРТ-СКИНОВ D&D (dice_fx.js v3.0)
// Цельные .webp спрайты (без разрезов!), две логичные системы анимаций:
//  • Кубы БЕЗ пьедестала — невесомая левитация + плавное вращение + тень на полу
//  • Кубы С пьедесталом — неподвижная статуэтка + маскированный блик по граням
//    + живые 60fps Canvas-частицы (искры, магма, звёздные флэры, молнии, туман)
// 60fps Canvas-броски с редкостными VFX, Нат 20 / Нат 1, Web Audio, чат и история.
// ================================================================
(function INIT_DICE_FX_V3() {
  if (window.__DICE_FX_LOADED) return;
  window.__DICE_FX_LOADED = true;

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const DEFAULT_DICE_SKIN = {
    id: 'dc_com_stone',
    name: 'Треснувший Камень',
    rarity: 'common',
    img: 'assets/dice/dc_com_stone.webp',
    hasPedestal: true,
    glow: '#9ca3af',
    bg1: '#57534e',
    bg2: '#292524',
    edge: '#a8a29e',
    text: '#f5f5f4'
  };

  window._diceState = {
    sides: 20,
    count: 1,
    mod: 0,
    mode: 'normal', // 'normal' | 'adv' | 'dis' (for d20)
    postToChat: true,
    history: []
  };

  const IMG_CACHE = {};
  function LOAD_IMG(src) {
    if (!src) return null;
    if (IMG_CACHE[src]) return IMG_CACHE[src];
    const im = new Image();
    im._ready = false;
    im._failed = false;
    im.onload = () => { im._ready = true; };
    im.onerror = () => { im._failed = true; };
    im.src = src;
    IMG_CACHE[src] = im;
    return im;
  }

  function GET_EQUIPPED_SKIN(overrideSkin) {
    if (overrideSkin && typeof overrideSkin === 'object' && (overrideSkin.img || overrideSkin.bg1)) {
      return Object.assign({}, DEFAULT_DICE_SKIN, overrideSkin);
    }
    if (typeof window.PP_GET_ACTIVE_DICE_SKIN === 'function') {
      const s = window.PP_GET_ACTIVE_DICE_SKIN();
      if (s && (s.img || s.bg1)) return Object.assign({}, DEFAULT_DICE_SKIN, s);
    }
    return DEFAULT_DICE_SKIN;
  }

  function HEX_RGBA(hex, alpha) {
    const h = String(hex || '#ffffff').replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) || 255;
    const g = parseInt(h.slice(2, 4), 16) || 255;
    const b = parseInt(h.slice(4, 6), 16) || 255;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // Подбор стиля частиц и блика по тематике каждого куба
  function RESOLVE_DICE_FX_PROFILE(skin) {
    const id = String(skin.id || '').toLowerCase();
    const rar = skin.rarity || 'common';
    if (id.includes('magma') || id.includes('hellfire') || id.includes('dwarven') || id.includes('forge') || id.includes('phoenix') || id.includes('demon')) {
      return { sheen: 'sh-fire', vfx: 'embers' };
    }
    if (id.includes('solar') || id.includes('seraph') || id.includes('celestial') || id.includes('starcore')) {
      return { sheen: 'sh-gold', vfx: 'solar' };
    }
    if (id.includes('storm') || id.includes('lightning')) {
      return { sheen: 'sh-electric', vfx: 'sparks' };
    }
    if (id.includes('bramble') || id.includes('forest') || id.includes('necrotic') || id.includes('emerald')) {
      return { sheen: 'sh-bio', vfx: 'spores' };
    }
    if (id.includes('rainbow') || id.includes('opal') || id.includes('prism') || id.includes('eldritch') || id.includes('nebula')) {
      return { sheen: 'sh-prism', vfx: 'cosmic' };
    }
    if (id.includes('astral') || id.includes('chrono') || id.includes('astrolabe') || id.includes('starlight') || id.includes('void')) {
      return { sheen: 'sh-cosmic', vfx: 'cosmic' };
    }
    if (id.includes('amethyst') || id.includes('blood')) {
      return { sheen: 'sh-gem', vfx: 'motes' };
    }
    if (rar === 'rare') return { sheen: 'sh-crystal', vfx: 'none' };
    return { sheen: 'sh-metal', vfx: 'none' };
  }

  // ================================================================
  // 1. CSS: ПЛАВНОЕ ВРАЩЕНИЕ ДЛЯ ПАРЯЩИХ КУБОВ + МАСКИРОВАННЫЙ СВЕТ ДЛЯ ПЬЕДЕСТАЛОВ
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v3')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v3';
    st.textContent = `
      @keyframes dfxLevitate {
        0%, 100% { transform: translateY(2px); }
        50%      { transform: translateY(-6px); }
      }
      @keyframes dfxShadowBreath {
        0%, 100% { transform: translateX(-50%) scaleX(1);    opacity: 0.48; }
        50%      { transform: translateX(-50%) scaleX(0.76); opacity: 0.24; }
      }
      @keyframes dfxFloatSpin {
        0%   { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes dfxSheenSweep {
        0%   { background-position: -170% -170%; }
        46%  { background-position: 185% 185%; }
        100% { background-position: 185% 185%; }
      }
      @keyframes dfxSheenBreath {
        0%, 100% { opacity: 0.14; }
        50%      { opacity: 0.56; }
      }
      @keyframes dfxSheenPrism {
        0%   { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }
      @keyframes dfxBackAura {
        0%, 100% { opacity: 0.24; transform: scale(0.94); }
        50%      { opacity: 0.52; transform: scale(1.06); }
      }

      .dfx-showcase {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        vertical-align: middle;
        user-select: none;
        overflow: visible;
      }

      /* Деликатная аура за кубом (мягкий свет, никогда не обрезается квадратом) */
      .dfx-aura {
        position: absolute;
        inset: -8%;
        border-radius: 50%;
        pointer-events: none;
        z-index: 1;
        background: radial-gradient(circle, var(--dfx-glow-soft, rgba(192,132,252,0.34)) 0%, transparent 68%);
        animation: dfxBackAura 3.6s ease-in-out infinite;
      }

      /* Тень на полу под парящими кубами (без пьедестала) */
      .dfx-floor {
        position: absolute;
        left: 50%;
        bottom: -2%;
        width: 58%;
        height: 14%;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, var(--dfx-floor-col, rgba(0,0,0,0.68)) 0%, transparent 72%);
        pointer-events: none;
        z-index: 1;
        animation: dfxShadowBreath 3.6s ease-in-out infinite;
      }

      /* Обёртка спрайта + маскированного блика (вращается/парит единым целым!) */
      .dfx-bob {
        position: relative;
        width: 100%;
        height: 100%;
        z-index: 2;
        transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .dfx-bob.is-floating {
        animation: dfxLevitate 3.6s ease-in-out infinite;
      }
      .pp-cos-card:hover .dfx-bob.is-pedestal,
      .dfx-showcase:hover .dfx-bob.is-pedestal {
        transform: translateY(-2px) scale(1.055);
      }

      .dfx-rotor {
        position: relative;
        width: 100%;
        height: 100%;
        transform-origin: 50% 50%;
      }
      /* Кручение ТОЛЬКО для кубов БЕЗ пьедестала */
      .dfx-rotor.spin-epic      { animation: dfxFloatSpin 16s linear infinite; }
      .dfx-rotor.spin-legendary { animation: dfxFloatSpin 13.5s linear infinite; }
      .dfx-rotor.spin-mythic    { animation: dfxFloatSpin 11s linear infinite; }

      /* Для Обычных/Необычных/Редких без пьедестала — мягкое вращение при наведении */
      .pp-cos-card:hover .dfx-rotor.spin-hover,
      .dfx-showcase:hover .dfx-rotor.spin-hover {
        animation: dfxFloatSpin 4.2s linear infinite;
      }
      .pp-cos-card:hover .dfx-rotor.spin-epic,
      .pp-cos-card:hover .dfx-rotor.spin-legendary,
      .pp-cos-card:hover .dfx-rotor.spin-mythic,
      .dfx-showcase:hover .dfx-rotor.spin-epic,
      .dfx-showcase:hover .dfx-rotor.spin-legendary,
      .dfx-showcase:hover .dfx-rotor.spin-mythic {
        animation-duration: 5.5s;
      }

      .dfx-sprite {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        -webkit-user-drag: none;
      }

      /* Маскированный блик — подсвечивает ТОЛЬКО нарисованную поверхность куба/пьедестала! */
      .dfx-sheen {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 3;
        -webkit-mask-image: var(--dfx-mask); mask-image: var(--dfx-mask);
        -webkit-mask-size: contain; mask-size: contain;
        -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
        -webkit-mask-position: center; mask-position: center;
        mix-blend-mode: screen;
        opacity: 0.82;
      }
      .dfx-sheen.sh-metal {
        background: linear-gradient(125deg, transparent 36%, rgba(255,255,255,0.42) 50%, transparent 64%);
        background-size: 260% 260%;
        opacity: 0;
        transition: opacity 0.25s;
      }
      .pp-cos-card:hover .dfx-sheen.sh-metal,
      .dfx-showcase:hover .dfx-sheen.sh-metal {
        opacity: 0.72;
        animation: dfxSheenSweep 2.4s ease-in-out infinite;
      }
      .dfx-sheen.sh-crystal {
        background: linear-gradient(122deg, transparent 35%, rgba(224,242,254,0.58) 49%, rgba(125,211,252,0.32) 54%, transparent 67%);
        background-size: 260% 260%;
        animation: dfxSheenSweep 4.4s ease-in-out infinite;
      }
      .dfx-sheen.sh-gold {
        background: linear-gradient(125deg, transparent 34%, rgba(255,251,235,0.68) 49%, rgba(251,191,36,0.38) 54%, transparent 68%);
        background-size: 260% 260%;
        animation: dfxSheenSweep 3.8s ease-in-out infinite;
      }
      .dfx-sheen.sh-fire {
        background: radial-gradient(circle at 50% 56%, rgba(254,240,138,0.52) 0%, rgba(249,115,22,0.44) 44%, transparent 80%);
        animation: dfxSheenBreath 2.3s ease-in-out infinite;
      }
      .dfx-sheen.sh-electric {
        background: linear-gradient(112deg, transparent 34%, rgba(224,242,254,0.75) 48%, rgba(56,189,248,0.45) 53%, transparent 66%);
        background-size: 260% 260%;
        animation: dfxSheenSweep 2.9s ease-in-out infinite;
      }
      .dfx-sheen.sh-bio {
        background: radial-gradient(circle at 50% 52%, rgba(134,239,172,0.48) 0%, rgba(34,197,94,0.34) 48%, transparent 80%);
        animation: dfxSheenBreath 3.0s ease-in-out infinite;
      }
      .dfx-sheen.sh-gem {
        background: linear-gradient(128deg, transparent 35%, rgba(255,255,255,0.58) 49%, var(--dfx-glow-soft, rgba(192,132,252,0.42)) 55%, transparent 68%);
        background-size: 260% 260%;
        animation: dfxSheenSweep 3.8s ease-in-out infinite;
      }
      .dfx-sheen.sh-cosmic {
        background: linear-gradient(122deg, transparent 33%, rgba(255,255,255,0.62) 48%, rgba(167,139,250,0.42) 54%, rgba(56,189,248,0.34) 59%, transparent 72%);
        background-size: 260% 260%;
        animation: dfxSheenSweep 3.6s ease-in-out infinite;
      }
      .dfx-sheen.sh-prism {
        background: conic-gradient(from 0deg, rgba(255,77,141,0.38), rgba(253,224,71,0.38), rgba(52,211,153,0.38), rgba(56,189,248,0.42), rgba(192,132,252,0.42), rgba(255,77,141,0.38));
        opacity: 0.42;
        animation: dfxSheenPrism 7.5s linear infinite;
      }

      /* Живой Canvas микро-эффектов поверх куба (искры, звёздочки, споры) */
      .dfx-vfx-canvas {
        position: absolute;
        inset: -14%;
        width: 128%;
        height: 128%;
        pointer-events: none;
        z-index: 4;
        display: block;
      }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 2. РЕНДЕР ВИТРИНЫ КУБА (ЦЕЛЬНЫЙ СПРАЙТ + МАСКИРОВАННЫЙ СВЕТ + CANVAS VFX)
  // ================================================================
  let svgUid = 0;
  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64, faceLabel = '20') {
    const s = Object.assign({}, DEFAULT_DICE_SKIN, skinCfg || {});
    const uid = 'dcg_' + (++svgUid);
    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" style="display:inline-block; vertical-align:middle;">
        <defs>
          <linearGradient id="${uid}_bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${s.bg1 || '#3b332b'}"/>
            <stop offset="100%" stop-color="${s.bg2 || '#1b1714'}"/>
          </linearGradient>
        </defs>
        <polygon points="50,5 91,28 91,72 50,95 9,72 9,28" fill="url(#${uid}_bg)" stroke="${s.edge || s.glow || '#d2b278'}" stroke-width="3.2" stroke-linejoin="round"/>
        <text x="50" y="57" text-anchor="middle" fill="${s.text || '#fff'}" font-family="Georgia,serif" font-weight="900" font-size="24">${ESC(faceLabel)}</text>
      </svg>`;
  };

  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 108, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const rar = s.rarity || 'common';
    const glow = s.glow || s.edge || '#d2b278';
    const isStatic = !!opts.static;

    if (!s.img) {
      return window.DICE_RENDER_PREVIEW_SVG(s, size, opts.faceLabel || '20');
    }
    if (isStatic) {
      return `<img src="${ESC(s.img)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }

    const hasPed = !!s.hasPedestal;
    const prof = RESOLVE_DICE_FX_PROFILE(s);
    const isHigh = ['epic', 'legendary', 'mythic'].includes(rar);
    const showAura = ['rare', 'epic', 'legendary', 'mythic'].includes(rar);
    const auraAlpha = rar === 'mythic' ? 0.34 : (rar === 'legendary' ? 0.28 : (rar === 'epic' ? 0.24 : 0.16));

    // Кручение ТОЛЬКО у кубов БЕЗ пьедестала!
    let rotorCls = '';
    if (!hasPed) {
      if (rar === 'mythic') rotorCls = 'spin-mythic';
      else if (rar === 'legendary') rotorCls = 'spin-legendary';
      else if (rar === 'epic') rotorCls = 'spin-epic';
      else rotorCls = 'spin-hover';
    }

    const vfxAttrs = (isHigh && prof.vfx !== 'none' && size >= 64)
      ? `data-dfx-vfx="${prof.vfx}" data-dfx-col="${ESC(glow)}" data-dfx-rar="${rar}" data-dfx-ped="${hasPed ? '1' : '0'}"`
      : '';

    const floorCol = isHigh ? HEX_RGBA(glow, 0.38) : 'rgba(0,0,0,0.68)';

    return `
      <span class="dfx-showcase" ${vfxAttrs} style="width:${size}px; height:${size}px; --dfx-glow:${glow}; --dfx-glow-soft:${HEX_RGBA(glow, auraAlpha)}; --dfx-floor-col:${floorCol};">
        ${showAura ? `<span class="dfx-aura"></span>` : ''}
        ${!hasPed ? `<span class="dfx-floor"></span>` : ''}
        <span class="dfx-bob ${hasPed ? 'is-pedestal' : 'is-floating'}">
          <span class="dfx-rotor ${rotorCls}">
            <img src="${ESC(s.img)}" alt="${ESC(s.name || 'Куб')}" class="dfx-sprite" loading="lazy">
            <span class="dfx-sheen ${prof.sheen}" style="--dfx-mask:url('${ESC(s.img)}');"></span>
          </span>
        </span>
      </span>`;
  };

  // ================================================================
  // 3. 60FPS МИКРО-CANVAS ЧАСТИЦЫ ДЛЯ КАРТОЧЕК ЭПИК / ЛЕГЕНДА / МИФИК
  // ================================================================
  function MOUNT_SHOWCASE_VFX(stageEl) {
    if (!stageEl || stageEl.querySelector(':scope > .dfx-vfx-canvas')) return;
    const vfx = stageEl.getAttribute('data-dfx-vfx');
    const col = stageEl.getAttribute('data-dfx-col') || '#fde047';
    const rar = stageEl.getAttribute('data-dfx-rar') || 'epic';
    if (!vfx || vfx === 'none') return;

    const canvas = document.createElement('canvas');
    canvas.className = 'dfx-vfx-canvas';
    stageEl.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let size = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sync = () => {
      const host = stageEl.clientWidth || 100;
      const tgt = Math.max(76, Math.round(host * 1.28));
      if (tgt !== size) {
        size = tgt;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    sync();

    const cnt = rar === 'mythic' ? 9 : (rar === 'legendary' ? 7 : 5);
    const motes = Array.from({ length: cnt }, (_, i) => ({
      off: (i * 0.193 + Math.random() * 0.12) % 1,
      ang: (Math.PI * 2 * i) / cnt + Math.random() * 0.4,
      spd: 0.18 + (i % 4) * 0.06,
      sz: 1.6 + (i % 3) * 0.85,
      ph: i * 1.7
    }));
    const prismPal = ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'];

    const drawOrb = (x, y, r, hex, alpha) => {
      if (alpha <= 0.02 || r <= 0.3) return;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${Math.min(1, alpha * 1.15)})`);
      g.addColorStop(0.32, HEX_RGBA(hex, alpha * 0.85));
      g.addColorStop(1, HEX_RGBA(hex, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    };

    const drawStarFlare = (x, y, len, hex, alpha) => {
      if (alpha <= 0.03) return;
      drawOrb(x, y, len * 0.65, hex, alpha * 0.6);
      ctx.save();
      ctx.translate(x, y);
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, len, Math.max(0.7, len * 0.11), 0, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.ellipse(0, 0, len * 0.85, Math.max(0.6, len * 0.10), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    let t = Math.random() * 10;
    const tick = () => {
      if (!canvas.isConnected) return;
      if (document.hidden) { requestAnimationFrame(tick); return; }
      sync();
      t += 0.018;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2, cy = size / 2;
      const R = size * 0.34;
      const sc = size / 130;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';

      if (vfx === 'embers' || vfx === 'solar') {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const pr = (m.off + t * m.spd) % 1;
          const x = Math.cos(m.ang) * (R * 0.85) + Math.sin(pr * 5 + m.ph) * 5 * sc;
          const y = R * 0.85 - pr * (R * 1.9);
          const al = Math.sin(pr * Math.PI) * 0.82;
          const c = vfx === 'solar' ? (i % 2 === 0 ? '#fef08a' : col) : (pr < 0.35 ? '#fef08a' : col);
          if (vfx === 'solar' && i % 3 === 0) drawStarFlare(x, y, (4.5 + m.sz) * sc, c, al);
          else drawOrb(x, y, (2.2 + m.sz * 0.55) * sc * (1 - pr * 0.35), c, al);
        }
      } else if (vfx === 'cosmic') {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const a = m.ang + t * (0.28 + (i % 3) * 0.08) * (i % 2 === 0 ? 1 : -1);
          const rx = R * (0.92 + (i % 3) * 0.13);
          const ry = R * (0.62 + (i % 2) * 0.25);
          const x = Math.cos(a) * rx;
          const y = Math.sin(a) * ry - 2 * sc;
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + m.ph), 2.2);
          const c = rar === 'mythic' ? prismPal[i % prismPal.length] : col;
          if (i % 2 === 0) drawStarFlare(x, y, (3.8 + tw * 4.5) * sc, c, 0.22 + tw * 0.72);
          else drawOrb(x, y, (2.2 + tw * 1.4) * sc, c, 0.25 + tw * 0.65);
        }
      } else if (vfx === 'sparks') {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 4.2 + m.ph), 3);
          const x = Math.cos(m.ang + Math.sin(t + i) * 0.2) * (R * 0.92);
          const y = Math.sin(m.ang + Math.sin(t + i) * 0.2) * (R * 0.92);
          drawStarFlare(x, y, (4 + pulse * 5) * sc, col, pulse * 0.85);
        }
      } else {
        // spores / motes
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const pr = (m.off + t * m.spd * 0.75) % 1;
          const a = m.ang + Math.sin(t + m.ph) * 0.25;
          const rr = R * 0.72 + pr * (R * 0.55);
          const x = Math.cos(a) * rr;
          const y = Math.sin(a) * rr - pr * 6 * sc;
          drawOrb(x, y, (2.4 + m.sz * 0.55) * sc, col, Math.sin(pr * Math.PI) * 0.78);
        }
      }

      ctx.restore();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  window.DICE_ACTIVATE_FX_IN = function(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.dfx-showcase[data-dfx-vfx]').forEach(el => MOUNT_SHOWCASE_VFX(el));
  };

  // ================================================================
  // 4. ЗВУК БРОСКА КУБИКОВ (WEB AUDIO API)
  // ================================================================
  function PLAY_DICE_SFX(kind, rarity = 'common') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = window._diceAudioCtx || (window._diceAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;

      if (kind === 'roll') {
        [0, 0.08, 0.17, 0.28, 0.42, 0.58].forEach((off, idx) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = (rarity === 'mythic' || rarity === 'legendary') ? 'sine' : 'triangle';
          const baseF = (rarity === 'mythic') ? 380 : ((rarity === 'epic' || rarity === 'legendary') ? 300 : 220);
          o.frequency.setValueAtTime(baseF + (idx % 3) * 115 + Math.random() * 80, now + off);
          o.frequency.exponentialRampToValueAtTime(105, now + off + 0.048);
          g.gain.setValueAtTime(0.065 * (1 - idx * 0.1), now + off);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.055);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + off); o.stop(now + off + 0.06);
        });
      } else if (kind === 'nat20') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(f, now + i * 0.055);
          g.gain.setValueAtTime(0.09, now + i * 0.055);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.55);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.055); o.stop(now + i * 0.055 + 0.58);
        });
      } else if (kind === 'nat1') {
        [240, 205, 160].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now + i * 0.12);
          g.gain.setValueAtTime(0.06, now + i * 0.12);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.24);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.26);
        });
      } else {
        const notes = rarity === 'mythic' ? [523, 659, 988, 1318]
          : (rarity === 'legendary' ? [440, 554, 880]
          : (rarity === 'epic' ? [440, 659] : [480]));
        notes.forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, now + i * 0.045);
          o.frequency.exponentialRampToValueAtTime(f * 1.12, now + i * 0.045 + 0.14);
          g.gain.setValueAtTime(0.055, now + i * 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.26);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.045); o.stop(now + i * 0.045 + 0.28);
        });
      }
    } catch (e) {}
  }

  function DRAW_FALLBACK_POLY(ctx, x, y, r, sides, valText, angle, scale, skin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.shadowBlur = 14;
    ctx.shadowColor = skin.glow || skin.edge || '#d2b278';
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, skin.bg1 || '#3b332b');
    grad.addColorStop(1, skin.bg2 || '#1b1714');
    const n = sides === 4 ? 3 : (sides === 6 ? 4 : (sides === 12 ? 5 : 6));
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      const px = Math.cos(a) * r, py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.strokeStyle = skin.edge || skin.glow || '#d2b278';
    ctx.lineWidth = Math.max(2, r * 0.065);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = skin.text || '#fff';
    ctx.font = `900 ${Math.round(r * 0.58)}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(valText), 0, 2);
    ctx.restore();
  }

  function DRAW_RESULT_MEDALLION(ctx, x, y, r, valText, sides, skin, settled, isNat20, isNat1) {
    const medR = Math.max(17, r * (settled ? 0.34 : 0.28));
    const accent = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : (skin.glow || '#d2b278'));

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = settled ? 0.96 : 0.78;
    ctx.shadowBlur = settled ? (isNat20 ? 18 : 11) : 4;
    ctx.shadowColor = accent;

    const bgG = ctx.createRadialGradient(0, 0, 1, 0, 0, medR);
    bgG.addColorStop(0, isNat20 ? 'rgba(60,36,6,0.92)' : (isNat1 ? 'rgba(60,10,12,0.92)' : 'rgba(12,10,18,0.88)'));
    bgG.addColorStop(1, 'rgba(8,7,14,0.82)');
    ctx.fillStyle = bgG;
    ctx.strokeStyle = accent;
    ctx.lineWidth = settled ? 2.4 : 1.5;
    ctx.beginPath(); ctx.arc(0, 0, medR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.shadowBlur = 4; ctx.shadowColor = '#000';
    ctx.fillStyle = isNat20 ? '#fef9c3' : (isNat1 ? '#fecaca' : '#ffffff');
    const digits = String(valText).length;
    const fSz = Math.round(medR * (digits >= 3 ? 0.76 : (digits === 2 ? 0.94 : 1.08)));
    ctx.font = `900 ${fSz}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(valText), 0, settled ? -2 : 1);

    if (settled) {
      ctx.font = `700 ${Math.max(8, Math.round(medR * 0.34))}px sans-serif`;
      ctx.fillStyle = accent;
      ctx.fillText(`d${sides}`, 0, medR * 0.56);
    }
    ctx.restore();
  }

  function POST_ROLL_TO_CHAT(rec) {
    const modStr = rec.mod > 0 ? `+${rec.mod}` : (rec.mod < 0 ? `${rec.mod}` : '');
    const modeTag = rec.mode === 'adv' ? ' (Преим.)' : (rec.mode === 'dis' ? ' (Помеха)' : '');
    const critTag = rec.isNat20 ? ' 💥 НАТ 20!' : (rec.isNat1 ? ' 💀 НАТ 1!' : '');
    const rawPart = rec.raw.length > 1 ? ` [${rec.raw.join(', ')}]` : '';
    const msg = `🎲 ${rec.label ? rec.label + ': ' : ''}${rec.count}d${rec.sides}${modStr}${modeTag}${rawPart} = ${rec.total}${critTag} (${rec.skinName})`;

    const inSession = (typeof window.GET_SESSION === 'function') && window.GET_SESSION();
    if (inSession) {
      const inp = document.getElementById('chat-input');
      if (inp) {
        const prev = inp.value;
        inp.value = msg;
        inp.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        if (inp.value === msg) {
          inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        }
        if (inp.value === msg) inp.value = prev;
        return;
      }
    }
    const hubInp = document.getElementById('hub-global-chat-inp');
    if (hubInp && typeof window.HUB_SEND_CHAT_MSG === 'function') {
      hubInp.value = msg;
      window.HUB_SEND_CHAT_MSG();
    }
  }

  // ================================================================
  // 5. ГЛАВНЫЙ 60FPS CANVAS-БРОСОК (ЦЕЛЬНЫЕ СПРАЙТЫ! ПЬЕДЕСТАЛЫ НЕ КРУТЯТСЯ!)
  // ================================================================
  window.DICE_ROLL_VISUAL = function(opts = {}) {
    ENSURE_DICE_FX_CSS();
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const count = mode !== 'normal' ? 2 : Math.max(1, Math.min(6, parseInt(opts.count, 10) || 1));
    const mod = parseInt(opts.mod, 10) || 0;
    const skin = GET_EQUIPPED_SKIN(opts.skinOverride);
    const rar = skin.rarity || 'common';
    const glowCol = skin.glow || skin.edge || '#d2b278';
    const hasPed = !!skin.hasPedestal;
    const label = opts.label || '';

    // ВСЕГДА используем цельный, неразрезанный спрайт!
    const fullSprite = LOAD_IMG(skin.img);

    const raw = Array.from({ length: count }, () => 1 + Math.floor(Math.random() * sides));
    let kept = raw.slice();
    if (mode === 'adv') kept = [Math.max(raw[0], raw[1])];
    else if (mode === 'dis') kept = [Math.min(raw[0], raw[1])];

    const sumKept = kept.reduce((a, b) => a + b, 0);
    const total = sumKept + mod;
    const isNat20 = (sides === 20 && kept.includes(20));
    const isNat1 = (sides === 20 && !isNat20 && kept.includes(1));

    const pad = n => String(n).padStart(2, '0');
    const nowD = new Date();
    const rec = {
      sides, count, mod, mode, raw, kept, total, isNat20, isNat1,
      skinName: skin.name || 'Кость', label,
      time: `${pad(nowD.getHours())}:${pad(nowD.getMinutes())}:${pad(nowD.getSeconds())}`
    };

    if (!opts.isPreview) {
      window._diceState.history.unshift(rec);
      if (window._diceState.history.length > 20) window._diceState.history.length = 20;
      if (opts.postToChat) POST_ROLL_TO_CHAT(rec);
      if (typeof window.PP_ON_DICE_ROLL === 'function') {
        try { window.PP_ON_DICE_ROLL({ sides, raw, kept, total, isNat20, isNat1 }); } catch (e) {}
      }
    }

    document.getElementById('dice-fx-overlay')?.remove();
    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.style.cssText = 'position:fixed; inset:0; z-index:99100; background:rgba(6,5,10,0.80); backdrop-filter:blur(4px); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; cursor:pointer;';
    ov.innerHTML = `
      <canvas id="dice-fx-canvas" style="width:min(660px,96vw); height:270px; display:block;"></canvas>
      <div id="dice-fx-banner" style="opacity:0; transition:opacity 0.25s; margin-top:6px; text-align:center; background:rgba(16,13,20,0.95); border:2px solid ${glowCol}; border-radius:14px; padding:12px 24px; box-shadow:0 12px 34px rgba(0,0,0,0.88), 0 0 26px ${HEX_RGBA(glowCol, 0.45)}; max-width:92vw;"></div>
    `;
    ov.onclick = () => { ov.remove(); RENDER_DICE_TRAY_IF_OPEN(); };
    document.body.appendChild(ov);

    const canvas = document.getElementById('dice-fx-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const W = Math.min(660, Math.round(window.innerWidth * 0.96));
    const H = 270;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const spacing = Math.min(132, (W - 60) / Math.max(1, count));
    const startX = W / 2 - ((count - 1) * spacing) / 2;
    const spriteSize = count >= 5 ? 96 : (count >= 3 ? 118 : (count === 1 ? 188 : 148));

    const diceObjs = raw.map((finalVal, idx) => ({
      finalVal,
      shownVal: 1 + Math.floor(Math.random() * sides),
      sx: hasPed ? (startX + idx * spacing) : (-90 - idx * 65),
      sy: hasPed ? (-75 - idx * 35) : (H * 0.22 + (idx % 2 === 0 ? -16 : 18)),
      tx: startX + idx * spacing,
      ty: H * 0.53,
      rotStart: hasPed ? 0 : ((idx % 2 === 0 ? -1 : 1) * (Math.PI * 5 + Math.random() * 1.6)),
      dimmed: mode !== 'normal' && ((mode === 'adv' && finalVal !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) || (mode === 'dis' && finalVal !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])))
    }));

    const sparks = [];
    const trail = [];
    let settled = false;
    const durMs = hasPed ? 780 : 940;
    const t0 = performance.now();
    PLAY_DICE_SFX('roll', rar);

    const isHighTier = ['epic', 'legendary', 'mythic'].includes(rar);
    const rarRank = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 }[rar] || 1;

    const spawnBurst = () => {
      const cnt = isNat20 ? 85 : (isNat1 ? 45 : (16 + rarRank * 10));
      const pal = isNat20 ? ['#ffffff', '#fde047', glowCol, '#fbbf24']
        : (isNat1 ? ['#ef4444', '#7f1d1d', '#52525b']
        : (rar === 'mythic' ? ['#ffffff', glowCol, '#fde047', '#38bdf8', '#ff4d8d'] : [glowCol, '#ffffff']));
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isNat20 ? 2.6 : 1.0) + Math.random() * (isNat20 ? 9.5 : (3.2 + rarRank * 0.9));
        sparks.push({
          x: W / 2 + (Math.random() - 0.5) * (count > 1 ? spacing * count * 0.45 : 54),
          y: H * 0.53 + (Math.random() - 0.5) * 30,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isNat20 ? 1.8 : 0.6),
          r: (isNat20 ? 2.4 : 1.4) + Math.random() * (2.2 + rarRank * 0.3),
          life: 1,
          col: pal[i % pal.length]
        });
      }
    };

    const tick = (now) => {
      if (!ov.isConnected || !ctx) return;
      const el = now - t0;
      const p = Math.min(1, el / durMs);
      const ease = 1 - Math.pow(1 - p, 3);
      ctx.clearRect(0, 0, W, H);

      // Для кубов на пьедестале: магический столб света при приземлении!
      if (hasPed && p > 0.15 && p < 1.35) {
        const pillarA = p < 0.85 ? Math.sin((p - 0.15) / 0.7 * Math.PI) * 0.34 : Math.max(0, (1.35 - p) * 0.35);
        if (pillarA > 0.01) {
          const pg = ctx.createLinearGradient(0, 0, 0, H);
          pg.addColorStop(0, 'transparent');
          pg.addColorStop(0.55, HEX_RGBA(isNat20 ? '#fde047' : glowCol, pillarA));
          pg.addColorStop(1, 'transparent');
          ctx.fillStyle = pg;
          const pw = spriteSize * (count > 1 ? count * 0.65 : 0.85);
          ctx.fillRect(W / 2 - pw / 2, 0, pw, H);
        }
      }

      if (settled) {
        const afterEl = el - durMs;
        const bp = Math.min(1, afterEl / 800);
        if (bp < 1 && (isNat20 || isNat1 || rarRank >= 3)) {
          ctx.save();
          const ringCol = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : glowCol);
          ctx.strokeStyle = HEX_RGBA(ringCol, (1 - bp) * 0.85);
          ctx.lineWidth = 4 * (1 - bp) + 1;
          ctx.beginPath();
          if (hasPed) ctx.ellipse(W / 2, H * 0.72, 34 + bp * 190, 12 + bp * 48, 0, 0, Math.PI * 2);
          else ctx.arc(W / 2, H * 0.53, 26 + bp * 165, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (rarRank >= 3) {
          const ag = ctx.createRadialGradient(W / 2, H * 0.53, 8, W / 2, H * 0.53, spriteSize * 0.88);
          ag.addColorStop(0, HEX_RGBA(isNat20 ? '#fde047' : glowCol, 0.24 + Math.sin(afterEl * 0.005) * 0.06));
          ag.addColorStop(1, 'transparent');
          ctx.fillStyle = ag;
          ctx.fillRect(0, 0, W, H);
        }
      }

      // Кометный шлейф для парящих кубов без пьедестала
      if (!hasPed && p < 0.98 && rarRank >= 3) {
        diceObjs.forEach(d => {
          const bounce = Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) * 52;
          const cx = d.sx + (d.tx - d.sx) * ease;
          const cy = d.sy + (d.ty - d.sy) * ease - bounce;
          for (let k = 0; k < (rarRank >= 5 ? 3 : 1); k++) {
            trail.push({
              x: cx + (Math.random() - 0.5) * 26,
              y: cy + (Math.random() - 0.5) * 26,
              r: 2 + Math.random() * (rarRank >= 5 ? 5 : 3),
              life: 1,
              col: (rar === 'mythic' && Math.random() < 0.35) ? '#fde047' : glowCol
            });
          }
        });
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        const tp = trail[i];
        tp.life -= 0.045;
        if (tp.life <= 0) { trail.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = tp.life * 0.65;
        ctx.fillStyle = tp.col; ctx.shadowBlur = 10; ctx.shadowColor = tp.col;
        ctx.beginPath(); ctx.arc(tp.x, tp.y, tp.r * tp.life, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Отрисовка кубов
      diceObjs.forEach((d) => {
        const afterEl = Math.max(0, el - durMs);
        let cx = d.tx, cy = d.ty, rot = 0, scX = 1, scY = 1;

        if (hasPed) {
          // С пьедесталом: вертикальная посадка с упругим «приземлением» (squash & stretch), НИКАКОГО вращения!
          const dropEase = 1 - Math.pow(1 - Math.min(1, p / 0.72), 3);
          cy = d.sy + (d.ty - d.sy) * dropEase;
          if (p >= 0.72 && p < 1) {
            const imp = (p - 0.72) / 0.28;
            const squash = Math.sin(imp * Math.PI) * 0.09;
            scX = 1 + squash;
            scY = 1 - squash;
            cy += squash * 16;
          }
          if (settled) {
            const shakeX = (isNat1 && afterEl < 420) ? Math.sin(el * 0.08) * 6 * (1 - afterEl / 420) : 0;
            cx += shakeX;
            const breath = isNat20 ? (1 + Math.sin(afterEl * 0.007) * 0.045) : (1 + Math.sin(afterEl * 0.003) * 0.015);
            scX = breath; scY = breath;
          }
        } else {
          // БЕЗ пьедестала: кувыркается в полёте, затем плавно парит и вращается!
          const bounce = p < 1 ? Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) * 52 : 0;
          const shakeX = (settled && isNat1 && afterEl < 420) ? Math.sin(el * 0.08) * 6 * (1 - afterEl / 420) : 0;
          const idleHoverY = settled ? -Math.sin(afterEl * 0.0032) * (isHighTier ? 6 : 3) : 0;
          cx = d.sx + (d.tx - d.sx) * ease + shakeX;
          cy = d.sy + (d.ty - d.sy) * ease - bounce + idleHoverY;
          rot = p < 1 ? d.rotStart * (1 - ease) : (afterEl * 0.00048 * (rar === 'mythic' ? 1.35 : 1.0));
          const sc = settled && isNat20 ? (1 + Math.sin(afterEl * 0.008) * 0.05) : 1;
          scX = sc; scY = sc;
        }

        if (p < 0.88 && Math.random() < 0.35) d.shownVal = 1 + Math.floor(Math.random() * sides);
        const displayVal = p >= 0.88 ? d.finalVal : d.shownVal;

        ctx.save();
        if (settled && d.dimmed) ctx.globalAlpha = 0.4;

        if (fullSprite && fullSprite._ready && !fullSprite._failed) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rot);
          ctx.scale(scX, scY);
          ctx.drawImage(fullSprite, -spriteSize / 2, -spriteSize / 2, spriteSize, spriteSize);
          ctx.restore();

          const medY = hasPed ? (cy - spriteSize * 0.07) : cy;
          DRAW_RESULT_MEDALLION(ctx, cx, medY, spriteSize * 0.54, displayVal, sides, skin, settled, isNat20, isNat1);
        } else {
          DRAW_FALLBACK_POLY(ctx, cx, cy, spriteSize * 0.36, sides, displayVal, rot, scX, skin);
        }
        ctx.restore();
      });

      // Живые звёздочки / восходящие искры вокруг осевшего куба для Epic / Legendary / Mythic
      if (settled && rarRank >= 4) {
        const afterEl = el - durMs;
        const orbN = rar === 'mythic' ? 7 : 4;
        for (let k = 0; k < orbN; k++) {
          const ang = afterEl * 0.0016 + (Math.PI * 2 * k) / orbN;
          const ox = W / 2 + Math.cos(ang) * (spriteSize * 0.56);
          const oy = H * 0.50 + Math.sin(ang) * (spriteSize * 0.28);
          ctx.save();
          ctx.fillStyle = k % 2 === 0 ? '#ffffff' : glowCol;
          ctx.shadowBlur = 10; ctx.shadowColor = glowCol;
          ctx.globalAlpha = 0.55 + 0.4 * Math.sin(afterEl * 0.005 + k);
          ctx.beginPath(); ctx.arc(ox, oy, 2.3, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }

      if (!settled && p >= 1) {
        settled = true;
        spawnBurst();
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), rar);
        const ban = document.getElementById('dice-fx-banner');
        if (ban) {
          const modTxt = mod > 0 ? ` + ${mod}` : (mod < 0 ? ` − ${Math.abs(mod)}` : '');
          const critBadge = isNat20
            ? `<div style="color:#fde047; font-size:0.95rem; font-weight:900; letter-spacing:1.2px; text-shadow:0 0 12px #fbbf24; margin-bottom:2px;">💥 КРИТИЧЕСКИЙ УСПЕХ • НАТ 20! 💥</div>`
            : (isNat1 ? `<div style="color:#f87171; font-size:0.95rem; font-weight:900; letter-spacing:1px; margin-bottom:2px;">💀 КРИТИЧЕСКИЙ ПРОВАЛ • НАТ 1!</div>` : '');
          ban.innerHTML = `
            ${critBadge}
            <div style="font-size:1.48rem; font-weight:900; color:#fff;">
              Итог: <span style="color:${isNat20 ? '#fde047' : (isNat1 ? '#f87171' : glowCol)};">${total}</span>
            </div>
            <div style="font-size:0.81rem; color:#ccc; margin-top:3px;">
              ${count}d${sides}${modTxt}${mode === 'adv' ? ' (Преимущество)' : (mode === 'dis' ? ' (Помеха)' : '')} • Куб: <b style="color:${glowCol};">${ESC(skin.name)}</b>
            </div>
            <div style="font-size:0.71rem; color:#888; margin-top:6px;">Нажмите в любом месте, чтобы закрыть</div>
          `;
          ban.style.opacity = '1';
        }
        RENDER_DICE_TRAY_IF_OPEN();
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.08; sp.vx *= 0.98; sp.life -= 0.019;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = sp.life; ctx.fillStyle = sp.col;
        ctx.shadowBlur = 10; ctx.shadowColor = sp.col;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  // ================================================================
  // 6. МОДАЛЬНОЕ ОКНО ЛОТКА КУБОВ (DICE TRAY)
  // ================================================================
  window.OPEN_DICE_TRAY = function() {
    ENSURE_DICE_FX_CSS();
    let m = document.getElementById('dice-tray-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'dice-tray-modal';
      m.style.zIndex = '96500';
      m.innerHTML = `<div class="modal-content" id="dice-tray-content" style="max-width:560px; width:95%; padding:16px 18px;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');
    RENDER_DICE_TRAY();
  };

  function RENDER_DICE_TRAY_IF_OPEN() {
    if (document.getElementById('dice-tray-modal')?.classList.contains('active')) RENDER_DICE_TRAY();
  }

  window.DICE_TRAY_ROLL_NOW = function() {
    const st = window._diceState;
    window.DICE_ROLL_VISUAL({
      sides: st.sides,
      count: st.count,
      mod: st.mod,
      mode: st.mode,
      postToChat: st.postToChat
    });
  };

  window.RENDER_DICE_TRAY = RENDER_DICE_TRAY;
  function RENDER_DICE_TRAY() {
    const cont = document.getElementById('dice-tray-content');
    if (!cont) return;
    const st = window._diceState;
    const skin = GET_EQUIPPED_SKIN();
    const glow = skin.glow || skin.edge || '#d2b278';
    const diceTypes = [4, 6, 8, 10, 12, 20, 100];

    const histHtml = st.history.length ? st.history.slice(0, 8).map(h => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 9px; border-radius:7px; background:var(--ui-panel,#221f1c); border:1px solid ${h.isNat20 ? '#fde047' : (h.isNat1 ? '#ef4444' : 'var(--ui-border,#3e372f)')}; font-size:0.79rem;">
        <span>
          <b style="color:${h.isNat20 ? '#fde047' : (h.isNat1 ? '#f87171' : 'var(--ui-accent,#d2b278)')};">${h.total}</b>
          <small style="color:var(--ui-muted,#aaa); margin-left:4px;">(${h.count}d${h.sides}${h.mod > 0 ? '+' + h.mod : (h.mod < 0 ? h.mod : '')}${h.raw.length > 1 ? ` [${h.raw.join(',')}]` : ''})</small>
          ${h.isNat20 ? ' 💥' : (h.isNat1 ? ' 💀' : '')}
        </span>
        <small style="color:var(--ui-muted,#888);">${h.time}</small>
      </div>
    `).join('') : `<div style="font-size:0.8rem; color:var(--ui-muted,#888); text-align:center; padding:10px;">История бросков пуста — сделайте первый бросок!</div>`;

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:12px;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.2rem;">🎲 Лоток кубиков D&D</h2>
        <button class="btn-small" onclick="document.getElementById('dice-tray-modal').classList.remove('active')">✕</button>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:#0f0d14; border:1.5px solid ${glow}; border-radius:11px; padding:8px 12px; margin-bottom:12px; text-align:left;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${window.DICE_RENDER_SHOWCASE_HTML(skin, 66)}
          <div>
            <div style="font-size:0.72rem; color:var(--ui-muted,#aaa);">Активный скин кубов:</div>
            <b style="color:${glow}; font-size:0.95rem;">${ESC(skin.name)}</b>
          </div>
        </div>
        <button class="btn-small" onclick="document.getElementById('dice-tray-modal').classList.remove('active'); if(typeof SET_HUB_MAIN_TAB==='function') SET_HUB_MAIN_TAB('profile'); if(typeof PP_SET_SUBTAB==='function') PP_SET_SUBTAB('customize'); if(typeof PP_SET_CUST_CAT==='function') PP_SET_CUST_CAT('dice');">🎨 Сменить скин →</button>
      </div>

      <div style="display:flex; gap:5px; flex-wrap:wrap; justify-content:center; margin-bottom:11px;">
        ${diceTypes.map(s => `<button class="btn-small ${st.sides === s ? 'btn-save' : ''}" style="min-width:54px; padding:7px 8px; font-weight:800;" onclick="window._diceState.sides=${s}; if(${s}!==20) window._diceState.mode='normal'; RENDER_DICE_TRAY();">d${s}</button>`).join('')}
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:10px; text-align:left;">
        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 10px;">
          <small style="color:var(--ui-muted,#aaa);">Количество кубов:</small>
          <div style="display:flex; align-items:center; gap:6px; margin-top:4px;">
            <button class="btn-small" onclick="window._diceState.count=Math.max(1,window._diceState.count-1); RENDER_DICE_TRAY();">−</button>
            <b style="min-width:26px; text-align:center;">${st.count}</b>
            <button class="btn-small" onclick="window._diceState.count=Math.min(6,window._diceState.count+1); RENDER_DICE_TRAY();">+</button>
          </div>
        </div>
        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 10px;">
          <small style="color:var(--ui-muted,#aaa);">Модификатор:</small>
          <div style="display:flex; align-items:center; gap:6px; margin-top:4px;">
            <button class="btn-small" onclick="window._diceState.mod=Math.max(-10,window._diceState.mod-1); RENDER_DICE_TRAY();">−</button>
            <b style="min-width:34px; text-align:center;">${st.mod >= 0 ? '+' + st.mod : st.mod}</b>
            <button class="btn-small" onclick="window._diceState.mod=Math.min(20,window._diceState.mod+1); RENDER_DICE_TRAY();">+</button>
          </div>
        </div>
      </div>

      ${st.sides === 20 ? `
        <div style="display:flex; gap:5px; justify-content:center; margin-bottom:10px;">
          <button class="btn-small ${st.mode === 'normal' ? 'btn-save' : ''}" onclick="window._diceState.mode='normal'; RENDER_DICE_TRAY();">Обычный d20</button>
          <button class="btn-small ${st.mode === 'adv' ? 'btn-save' : ''}" onclick="window._diceState.mode='adv'; RENDER_DICE_TRAY();">⬆️ Преимущество</button>
          <button class="btn-small ${st.mode === 'dis' ? 'btn-save' : ''}" onclick="window._diceState.mode='dis'; RENDER_DICE_TRAY();">⬇️ Помеха</button>
        </div>` : ''}

      <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.82rem; color:var(--ui-muted,#ccc); margin-bottom:10px; cursor:pointer;">
        <input type="checkbox" ${st.postToChat ? 'checked' : ''} onchange="window._diceState.postToChat=this.checked;" style="width:auto;">
        Отправлять результат броска в активный чат
      </label>

      <button class="btn-save" style="width:100%; padding:11px; font-size:1.02rem; margin-bottom:12px;" onclick="DICE_TRAY_ROLL_NOW()">
        🎲 БРОСИТЬ ${st.mode !== 'normal' ? '2d20 (' + (st.mode === 'adv' ? 'Преимущество' : 'Помеха') + ')' : st.count + 'd' + st.sides}${st.mod > 0 ? ' + ' + st.mod : (st.mod < 0 ? ' − ' + Math.abs(st.mod) : '')}
      </button>

      <div style="text-align:left;">
        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-bottom:5px;">📜 Последние броски:</div>
        <div style="display:flex; flex-direction:column; gap:4px; max-height:165px; overflow-y:auto;">${histHtml}</div>
      </div>
    `;
    window.DICE_ACTIVATE_FX_IN(cont);
  }

  // ================================================================
  // 7. ВСТРАИВАНИЕ КНОПКИ «🎲 КУБЫ» В ШАПКУ ХАБА И В ИГРОВУЮ ПАНЕЛЬ
  // ================================================================
  function INJECT_DICE_BUTTONS() {
    ENSURE_DICE_FX_CSS();
    const nav = document.querySelector('.hub-nav-bar');
    if (nav && !nav.querySelector('#dice-hub-nav-btn')) {
      const anchor = nav.querySelector('#sn-hub-nav-btn') || nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
      if (anchor) {
        const btn = document.createElement('button');
        btn.id = 'dice-hub-nav-btn';
        btn.className = 'btn-small';
        btn.title = 'Бросить кубики D&D со своим скином';
        btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        anchor.after(btn);
      }
    }
    const leftCol = document.getElementById('left-column');
    if (leftCol && !leftCol.querySelector('#dice-game-btn')) {
      const btn = document.createElement('button');
      btn.id = 'dice-game-btn';
      btn.textContent = '🎲 Бросить кубики';
      btn.onclick = () => window.OPEN_DICE_TRAY();
      const invBtn = leftCol.querySelector('button[onclick*="openInventory"]');
      if (invBtn) invBtn.after(btn);
      else leftCol.appendChild(btn);
    }
  }

  const _ORIG_LOBBY_DC = window.RENDER_LOBBY_HTML;
  if (typeof _ORIG_LOBBY_DC === 'function') {
    window.RENDER_LOBBY_HTML = function() {
      _ORIG_LOBBY_DC();
      INJECT_DICE_BUTTONS();
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', INJECT_DICE_BUTTONS);
  } else {
    INJECT_DICE_BUTTONS();
  }
})();
