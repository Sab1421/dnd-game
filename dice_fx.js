// ================================================================
// 🎲 ВИЗУАЛЬНАЯ МЕХАНИКА КУБОВ И 55 .WEBP АРТ-СКИНОВ D&D (dice_fx.js v2.0)
// Поддержка 55 рисованных кубов (assets/dice/*.webp), раздельная анимация
// «неподвижный пьедестал + парящий/крутящийся куб» (assets/dice/split/*),
// 60fps Canvas-броски с редкостными VFX (Common → Mythic), эффекты Нат 20 / Нат 1,
// звук броска (Web Audio), отправка результата в чат и история бросков.
// ================================================================
(function INIT_DICE_FX_V2() {
  if (window.__DICE_FX_LOADED) return;
  window.__DICE_FX_LOADED = true;

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const DEFAULT_DICE_SKIN = {
    id: 'dc_com_stone',
    name: 'Треснувший Камень',
    rarity: 'common',
    img: 'assets/dice/dc_com_stone.webp',
    dieImg: 'assets/dice/split/dc_com_stone_die.webp',
    baseImg: 'assets/dice/split/dc_com_stone_base.webp',
    hasPedestal: true,
    pivot: [50.6, 43.3],
    animMode: 'spin',
    bg1: '#57534e',
    bg2: '#292524',
    edge: '#a8a29e',
    text: '#f5f5f4',
    glow: '#9ca3af'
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

  // ================================================================
  // 1. CSS АНИМАЦИИ: НЕПОДВИЖНЫЙ ПЬЕДЕСТАЛ + КРУТЯЩИЙСЯ / ПАРЯЩИЙ КУБ
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v2')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v2';
    st.textContent = `
      @keyframes dfxFloatSoft {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        50%      { transform: translateY(-2.5px) rotate(2.5deg); }
      }
      @keyframes dfxFloatRare {
        0%, 100% { transform: translateY(0px) rotate(-4deg); }
        50%      { transform: translateY(-4.5px) rotate(4deg); }
      }
      @keyframes dfxSpinEpic {
        0%   { transform: translateY(-2px) rotate(0deg); }
        25%  { transform: translateY(-5.5px) rotate(90deg); }
        50%  { transform: translateY(-2px) rotate(180deg); }
        75%  { transform: translateY(-5.5px) rotate(270deg); }
        100% { transform: translateY(-2px) rotate(360deg); }
      }
      @keyframes dfxSpinLeg {
        0%   { transform: translateY(-2.5px) rotate(0deg) scale(1); }
        25%  { transform: translateY(-7px) rotate(90deg) scale(1.03); }
        50%  { transform: translateY(-2.5px) rotate(180deg) scale(1); }
        75%  { transform: translateY(-7px) rotate(270deg) scale(1.03); }
        100% { transform: translateY(-2.5px) rotate(360deg) scale(1); }
      }
      @keyframes dfxSpinMythic {
        0%   { transform: translateY(-3px) rotate(0deg) scale(1); }
        25%  { transform: translateY(-8px) rotate(90deg) scale(1.045); }
        50%  { transform: translateY(-3px) rotate(180deg) scale(1); }
        75%  { transform: translateY(-8px) rotate(270deg) scale(1.045); }
        100% { transform: translateY(-3px) rotate(360deg) scale(1); }
      }
      @keyframes dfxSwayMagic {
        0%, 100% { transform: translateY(-1.5px) rotate(-5.5deg) scale(1); }
        50%      { transform: translateY(-7.5px) rotate(5.5deg) scale(1.04); }
      }
      @keyframes dfxHoverSpin {
        0%   { transform: translateY(-5px) rotate(0deg) scale(1.05); }
        100% { transform: translateY(-5px) rotate(360deg) scale(1.05); }
      }
      @keyframes dfxPedPulse {
        0%, 100% { opacity: 0.35; transform: translateX(-50%) scale(0.92); }
        50%      { opacity: 0.82; transform: translateX(-50%) scale(1.12); }
      }
      @keyframes dfxMythAura {
        0%, 100% { filter: drop-shadow(0 0 6px var(--dfx-glow, #ff4d8d)) drop-shadow(0 0 12px rgba(255,255,255,0.22)); }
        50%      { filter: drop-shadow(0 0 12px var(--dfx-glow, #ff4d8d)) drop-shadow(0 0 20px var(--dfx-glow, #fde047)); }
      }
      @keyframes dfxLegAura {
        0%, 100% { filter: drop-shadow(0 0 5px var(--dfx-glow, #fbbf24)); }
        50%      { filter: drop-shadow(0 0 13px var(--dfx-glow, #fbbf24)); }
      }

      .dfx-stage {
        position: relative;
        display: inline-block;
        flex-shrink: 0;
        vertical-align: middle;
        user-select: none;
        overflow: visible;
      }
      .dfx-base {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        z-index: 1;
        -webkit-user-drag: none;
      }
      .dfx-pedglow {
        position: absolute;
        left: 50%;
        bottom: 14%;
        width: 66%;
        height: 24%;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, var(--dfx-glow, #c084fc) 0%, transparent 72%);
        filter: blur(5px);
        pointer-events: none;
        z-index: 2;
        animation: dfxPedPulse 2.8s ease-in-out infinite;
      }
      .dfx-die {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        z-index: 3;
        transform-origin: var(--dfx-px, 50%) var(--dfx-py, 44%);
        will-change: transform;
        transition: transform 0.35s ease;
        -webkit-user-drag: none;
      }

      /* Градация анимаций по редкости */
      .dfx-die.is-common    { filter: drop-shadow(0 3px 5px rgba(0,0,0,0.6)); }
      .dfx-die.is-uncommon  { animation: dfxFloatSoft 4.2s ease-in-out infinite; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.65)); }
      .dfx-die.is-rare      { animation: dfxFloatRare 3.6s ease-in-out infinite; filter: drop-shadow(0 0 6px var(--dfx-glow, #38bdf8)); }
      .dfx-die.is-epic.mode-spin      { animation: dfxSpinEpic 11s linear infinite; filter: drop-shadow(0 0 8px var(--dfx-glow, #c084fc)); }
      .dfx-die.is-epic.mode-sway      { animation: dfxSwayMagic 3.2s ease-in-out infinite; filter: drop-shadow(0 0 8px var(--dfx-glow, #c084fc)); }
      .dfx-die.is-legendary.mode-spin { animation: dfxSpinLeg 9s linear infinite, dfxLegAura 2.8s ease-in-out infinite; }
      .dfx-die.is-legendary.mode-sway { animation: dfxSwayMagic 2.8s ease-in-out infinite, dfxLegAura 2.8s ease-in-out infinite; }
      .dfx-die.is-mythic.mode-spin    { animation: dfxSpinMythic 7.5s linear infinite, dfxMythAura 2.4s ease-in-out infinite; }
      .dfx-die.is-mythic.mode-sway    { animation: dfxSwayMagic 2.5s ease-in-out infinite, dfxMythAura 2.4s ease-in-out infinite; }

      /* Интерактивный раскрут при наведении на карточку или сцену куба (пьедестал остаётся на месте!) */
      .pp-cos-card:hover .dfx-die.is-common.mode-spin,
      .pp-cos-card:hover .dfx-die.is-uncommon.mode-spin,
      .pp-cos-card:hover .dfx-die.is-rare.mode-spin,
      .dfx-stage:hover .dfx-die.is-common.mode-spin,
      .dfx-stage:hover .dfx-die.is-uncommon.mode-spin,
      .dfx-stage:hover .dfx-die.is-rare.mode-spin {
        animation: dfxHoverSpin 2.6s linear infinite;
      }
      .pp-cos-card:hover .dfx-die.is-epic.mode-spin,
      .pp-cos-card:hover .dfx-die.is-legendary.mode-spin,
      .pp-cos-card:hover .dfx-die.is-mythic.mode-spin,
      .dfx-stage:hover .dfx-die.is-epic.mode-spin,
      .dfx-stage:hover .dfx-die.is-legendary.mode-spin,
      .dfx-stage:hover .dfx-die.is-mythic.mode-spin {
        animation-duration: 3.4s;
      }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 2. РЕНДЕР КАРТОЧЕК/ПРЕВЬЮ КУБА (С РАЗДЕЛЬНЫМ ПЬЕДЕСТАЛОМ И АНИМАЦИЕЙ)
  // ================================================================
  let svgUid = 0;
  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64, faceLabel = '20') {
    const s = Object.assign({}, DEFAULT_DICE_SKIN, skinCfg || {});
    const uid = 'dcg_' + (++svgUid);
    const glowFilter = (s.rarity === 'mythic' || s.rarity === 'legendary' || s.rarity === 'epic')
      ? `filter:drop-shadow(0 0 ${s.rarity === 'mythic' ? 9 : 6}px ${s.glow});`
      : `filter:drop-shadow(0 3px 6px rgba(0,0,0,0.65));`;
    return `
      <svg viewBox="0 0 100 100" width="${size}" height="${size}" style="display:inline-block; vertical-align:middle; ${glowFilter}">
        <defs>
          <linearGradient id="${uid}_bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${s.bg1 || '#3b332b'}"/>
            <stop offset="100%" stop-color="${s.bg2 || '#1b1714'}"/>
          </linearGradient>
        </defs>
        <polygon points="50,5 91,28 91,72 50,95 9,72 9,28" fill="url(#${uid}_bg)" stroke="${s.edge || s.glow || '#d2b278'}" stroke-width="3.2" stroke-linejoin="round"/>
        <polygon points="50,24 76,68 24,68" fill="rgba(255,255,255,0.10)" stroke="${s.edge || s.glow || '#d2b278'}" stroke-width="1.5" stroke-opacity="0.72"/>
        <text x="50" y="57" text-anchor="middle" fill="${s.text || '#fff'}" font-family="Georgia,serif" font-weight="900" font-size="24">${ESC(faceLabel)}</text>
      </svg>`;
  };

  // Главная функция отображения арт-куба в профиле, гаче, кейсах, кузнице и лотке
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 86, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const rar = s.rarity || 'common';
    const glow = s.glow || s.edge || '#d2b278';
    const isStatic = !!opts.static;

    if (!s.img) {
      return window.DICE_RENDER_PREVIEW_SVG(s, size, opts.faceLabel || '20');
    }

    if (isStatic) {
      const fGlow = (rar === 'mythic' || rar === 'legendary' || rar === 'epic')
        ? `filter:drop-shadow(0 0 ${rar === 'mythic' ? 8 : 5}px ${glow});`
        : 'filter:drop-shadow(0 2px 4px rgba(0,0,0,0.65));';
      return `<img src="${ESC(s.img)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle; ${fGlow}" loading="lazy">`;
    }

    const piv = Array.isArray(s.pivot) && s.pivot.length === 2 ? s.pivot : [50, s.hasPedestal ? 43 : 50];
    const mode = s.animMode === 'sway' ? 'mode-sway' : 'mode-spin';
    const showPedGlow = s.hasPedestal && ['rare', 'epic', 'legendary', 'mythic'].includes(rar);

    if (s.hasPedestal && s.baseImg && s.dieImg) {
      return `
        <span class="dfx-stage" style="width:${size}px; height:${size}px; --dfx-glow:${glow}; --dfx-px:${piv[0]}%; --dfx-py:${piv[1]}%;">
          <img src="${ESC(s.baseImg)}" alt="" class="dfx-base" loading="lazy">
          ${showPedGlow ? `<span class="dfx-pedglow"></span>` : ''}
          <img src="${ESC(s.dieImg)}" alt="${ESC(s.name || 'Куб')}" class="dfx-die is-${rar} ${mode}" loading="lazy">
        </span>`;
    }

    return `
      <span class="dfx-stage" style="width:${size}px; height:${size}px; --dfx-glow:${glow}; --dfx-px:${piv[0]}%; --dfx-py:${piv[1]}%;">
        <img src="${ESC(s.dieImg || s.img)}" alt="${ESC(s.name || 'Куб')}" class="dfx-die is-${rar} ${mode}" loading="lazy">
      </span>`;
  };

  // ================================================================
  // 3. ЗВУК БРОСКА КУБИКОВ (WEB AUDIO API — УСИЛИВАЕТСЯ ПО РЕДКОСТИ!)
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

  // ================================================================
  // 4. РЕЗЕРВНАЯ ПОЛИГОНАЛЬНАЯ ОТРИСОВКА (ЕСЛИ СПРАЙТ ЕЩЁ НЕ ЗАГРУЗИЛСЯ)
  // ================================================================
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

  // Чёткий магический медальон результата поверх арт-куба (чтобы цифра броска всегда читалась мгновенно!)
  function DRAW_RESULT_MEDALLION(ctx, x, y, r, valText, sides, skin, settled, isNat20, isNat1) {
    const medR = Math.max(17, r * (settled ? 0.36 : 0.30));
    const accent = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : (skin.glow || '#d2b278'));

    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = settled ? 0.96 : 0.72;
    ctx.shadowBlur = settled ? (isNat20 ? 18 : 11) : 4;
    ctx.shadowColor = accent;

    const bgG = ctx.createRadialGradient(0, 0, 1, 0, 0, medR);
    bgG.addColorStop(0, isNat20 ? 'rgba(60,36,6,0.92)' : (isNat1 ? 'rgba(60,10,12,0.92)' : 'rgba(12,10,18,0.88)'));
    bgG.addColorStop(1, 'rgba(8,7,14,0.82)');
    ctx.fillStyle = bgG;
    ctx.strokeStyle = accent;
    ctx.lineWidth = settled ? 2.4 : 1.4;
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

  // ================================================================
  // 5. ОТПРАВКА РЕЗУЛЬТАТА БРОСКА В АКТИВНЫЙ ЧАТ (СЕССИЯ ИЛИ ТАВЕРНА)
  // ================================================================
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
  // 6. ГЛАВНЫЙ 60FPS CANVAS-БРОСОК С АРТ-КУБАМИ И НЕПОДВИЖНЫМ ПЬЕДЕСТАЛОМ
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
    const label = opts.label || '';

    const dieSprite = LOAD_IMG(skin.dieImg || skin.img);
    const baseSprite = (skin.hasPedestal && skin.baseImg && count === 1) ? LOAD_IMG(skin.baseImg) : null;
    const piv = Array.isArray(skin.pivot) && skin.pivot.length === 2 ? skin.pivot : [50, skin.hasPedestal ? 43 : 50];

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
    ov.style.cssText = 'position:fixed; inset:0; z-index:99100; background:rgba(6,5,10,0.78); backdrop-filter:blur(4px); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; cursor:pointer;';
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

    const spacing = Math.min(126, (W - 60) / Math.max(1, count));
    const startX = W / 2 - ((count - 1) * spacing) / 2;
    const spriteSize = count >= 5 ? 96 : (count >= 3 ? 116 : (count === 1 ? 186 : 146));

    const diceObjs = raw.map((finalVal, idx) => ({
      finalVal,
      shownVal: 1 + Math.floor(Math.random() * sides),
      sx: -90 - idx * 65,
      sy: H * 0.22 + (idx % 2 === 0 ? -16 : 18),
      tx: startX + idx * spacing,
      ty: H * 0.52,
      rotStart: (idx % 2 === 0 ? -1 : 1) * (Math.PI * 5 + Math.random() * 1.8),
      dimmed: mode !== 'normal' && ((mode === 'adv' && finalVal !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) || (mode === 'dis' && finalVal !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])))
    }));

    const sparks = [];
    const trail = [];
    let settled = false;
    const durMs = 940;
    const t0 = performance.now();
    PLAY_DICE_SFX('roll', rar);

    const isHighTier = ['epic', 'legendary', 'mythic'].includes(rar);
    const rarRank = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 }[rar] || 1;

    const spawnBurst = () => {
      const cnt = isNat20 ? 85 : (isNat1 ? 45 : (14 + rarRank * 10));
      const pal = isNat20 ? ['#ffffff', '#fde047', glowCol, '#fbbf24']
        : (isNat1 ? ['#ef4444', '#7f1d1d', '#52525b']
        : (rar === 'mythic' ? ['#ffffff', glowCol, '#fde047', '#38bdf8', '#ff4d8d'] : [glowCol, '#ffffff']));
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isNat20 ? 2.6 : 1.0) + Math.random() * (isNat20 ? 9.5 : (3.2 + rarRank * 0.9));
        sparks.push({
          x: W / 2 + (Math.random() - 0.5) * (count > 1 ? spacing * count * 0.45 : 44),
          y: H * 0.52 + (Math.random() - 0.5) * 28,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isNat20 ? 1.6 : 0.4),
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

      // Заднее свечение и ударные волны
      if (settled) {
        const afterEl = el - durMs;
        const bp = Math.min(1, afterEl / 800);
        if (bp < 1 && (isNat20 || isNat1 || rarRank >= 4)) {
          ctx.save();
          const ringCol = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : glowCol);
          ctx.strokeStyle = HEX_RGBA(ringCol, (1 - bp) * 0.85);
          ctx.lineWidth = 4 * (1 - bp) + 1;
          ctx.beginPath(); ctx.arc(W / 2, H * 0.52, 26 + bp * 165, 0, Math.PI * 2); ctx.stroke();
          if (rar === 'mythic' || isNat20) {
            ctx.strokeStyle = HEX_RGBA('#ffffff', (1 - bp) * 0.6);
            ctx.lineWidth = 2 * (1 - bp);
            ctx.beginPath(); ctx.arc(W / 2, H * 0.52, 16 + bp * 115, 0, Math.PI * 2); ctx.stroke();
          }
          ctx.restore();
        }
        // Мягкая аура под приземлившимся кубом для Rare+
        if (rarRank >= 3) {
          const ag = ctx.createRadialGradient(W / 2, H * 0.52, 8, W / 2, H * 0.52, spriteSize * 0.85);
          ag.addColorStop(0, HEX_RGBA(isNat20 ? '#fde047' : glowCol, 0.24 + Math.sin(afterEl * 0.005) * 0.06));
          ag.addColorStop(1, 'transparent');
          ctx.fillStyle = ag;
          ctx.fillRect(0, 0, W, H);
        }
      }

      // Кометный шлейф во время полёта для Rare+
      if (p < 0.98 && rarRank >= 3) {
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

      // Неподвижный пьедестал (для одиночного броска куба с пьедесталом) — плавно проявляется под местом посадки!
      if (baseSprite && baseSprite._ready && !baseSprite._failed && count === 1) {
        const baseAlpha = Math.max(0, Math.min(1, (p - 0.55) / 0.35));
        if (baseAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = baseAlpha;
          const bx = diceObjs[0].tx - spriteSize / 2;
          const by = diceObjs[0].ty - spriteSize / 2;
          ctx.drawImage(baseSprite, bx, by, spriteSize, spriteSize);
          ctx.restore();
        }
      }

      // Отрисовка самих кубов
      const pivOffX = ((piv[0] - 50) / 100) * spriteSize;
      const pivOffY = ((piv[1] - 50) / 100) * spriteSize;

      diceObjs.forEach((d) => {
        const bounce = p < 1 ? Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) * 52 : 0;
        const afterEl = Math.max(0, el - durMs);
        const shakeX = (settled && isNat1 && afterEl < 420) ? Math.sin(el * 0.08) * 6 * (1 - afterEl / 420) : 0;
        // После посадки: сам кубик плавно парит и крутится над неподвижным пьедесталом!
        const idleHoverY = settled ? -Math.sin(afterEl * 0.0032) * (isHighTier ? 5.5 : 2.5) - (baseSprite && isHighTier ? 4 : 0) : 0;
        const idleRot = settled
          ? (skin.animMode === 'sway'
              ? Math.sin(afterEl * 0.0026) * 0.09
              : (rarRank >= 4 ? (afterEl * 0.00055 * (rar === 'mythic' ? 1.45 : 1.0)) : Math.sin(afterEl * 0.0022) * 0.06))
          : 0;

        const cx = d.sx + (d.tx - d.sx) * ease + shakeX;
        const cy = d.sy + (d.ty - d.sy) * ease - bounce + idleHoverY;
        const rot = p < 1 ? d.rotStart * (1 - ease) : idleRot;
        if (p < 0.90 && Math.random() < 0.35) d.shownVal = 1 + Math.floor(Math.random() * sides);
        const displayVal = p >= 0.90 ? d.finalVal : d.shownVal;
        const sc = settled && isNat20 ? (1 + Math.sin(afterEl * 0.008) * 0.05) : 1;

        ctx.save();
        if (settled && d.dimmed) ctx.globalAlpha = 0.4;

        if (dieSprite && dieSprite._ready && !dieSprite._failed) {
          ctx.save();
          // Вращаем строго вокруг вычисленного центра самого кубика (pivOffX, pivOffY)!
          ctx.translate(cx + pivOffX, cy + pivOffY);
          ctx.rotate(rot);
          ctx.scale(sc, sc);
          if (isHighTier || isNat20) {
            ctx.shadowBlur = isNat20 ? 24 : (rar === 'mythic' ? 18 : 12);
            ctx.shadowColor = isNat20 ? '#fde047' : glowCol;
          } else {
            ctx.shadowBlur = 10; ctx.shadowColor = 'rgba(0,0,0,0.7)';
          }
          ctx.drawImage(dieSprite, -spriteSize / 2 - pivOffX, -spriteSize / 2 - pivOffY, spriteSize, spriteSize);
          ctx.restore();

          // Чёткий медальон с выпавшей цифрой точно по центру грани куба
          DRAW_RESULT_MEDALLION(ctx, cx + pivOffX, cy + pivOffY, spriteSize * 0.54, displayVal, sides, skin, settled, isNat20, isNat1);
        } else {
          DRAW_FALLBACK_POLY(ctx, cx, cy, spriteSize * 0.36, sides, displayVal, rot, sc, skin);
        }
        ctx.restore();
      });

      // Орбитальные звёздочки вокруг осевшего Мифического куба
      if (settled && rar === 'mythic') {
        const afterEl = el - durMs;
        for (let k = 0; k < 5; k++) {
          const ang = afterEl * 0.0018 + (Math.PI * 2 * k) / 5;
          const ox = W / 2 + Math.cos(ang) * (spriteSize * 0.56);
          const oy = H * 0.50 + Math.sin(ang) * (spriteSize * 0.24);
          ctx.save();
          ctx.fillStyle = k % 2 === 0 ? '#ffffff' : glowCol;
          ctx.shadowBlur = 10; ctx.shadowColor = glowCol;
          ctx.globalAlpha = 0.65 + 0.35 * Math.sin(afterEl * 0.006 + k);
          ctx.beginPath(); ctx.arc(ox, oy, 2.4, 0, Math.PI * 2); ctx.fill();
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
  // 7. МОДАЛЬНОЕ ОКНО ЛОТКА КУБОВ (DICE TRAY)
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

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1.5px solid ${glow}; border-radius:11px; padding:8px 12px; margin-bottom:12px; text-align:left;">
        <div style="display:flex; align-items:center; gap:11px;">
          ${window.DICE_RENDER_SHOWCASE_HTML(skin, 62)}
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
  }

  // ================================================================
  // 8. ВСТРАИВАНИЕ КНОПКИ «🎲 КУБЫ» В ШАПКУ ХАБА И В ИГРОВУЮ ПАНЕЛЬ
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
