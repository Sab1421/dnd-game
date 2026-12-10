// ================================================================
// 🎲 СИСТЕМА КУБОВ И 55 .WEBP АРТ-СКИНОВ D&D (dice_fx.js v4.0 — С НУЛЯ)
// • Только настоящие .webp ассеты (без процедурных SVG-кубов и без разрезов)
// • Без плоского 2D-кручения и без мыльных пятен поверх арта
// • Интерактивный 3D-наклон карточки к курсору (parallax perspective)
// • Спокойная, сдержанная иерархия анимаций от Common до Mythic
// • Новый 60fps-бросок на игровом столе: физика отскоков, тень на сукне,
//   чистый арт куба без наклеек поверх граней и плашка результата снизу
// ================================================================
(function INIT_DICE_FX_V4() {
  if (window.__DICE_FX_LOADED) return;
  window.__DICE_FX_LOADED = true;

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const DEFAULT_DICE_SKIN = {
    id: 'dc_com_stone',
    name: 'Треснувший Камень',
    rarity: 'common',
    img: 'assets/dice/dc_com_stone.webp',
    hasPedestal: true,
    glow: '#9ca3af'
  };

  window._diceState = {
    sides: 20,
    count: 1,
    mod: 0,
    mode: 'normal', // 'normal' | 'adv' | 'dis'
    postToChat: true,
    history: []
  };

  const IMG_CACHE = {};
  function LOAD_IMG(src) {
    const url = src || DEFAULT_DICE_SKIN.img;
    if (IMG_CACHE[url]) return IMG_CACHE[url];
    const im = new Image();
    im._ready = false;
    im._failed = false;
    im.onload = () => { im._ready = true; };
    im.onerror = () => { im._failed = true; };
    im.src = url;
    IMG_CACHE[url] = im;
    return im;
  }

  function GET_EQUIPPED_SKIN(overrideSkin) {
    if (overrideSkin && typeof overrideSkin === 'object' && overrideSkin.img) {
      return Object.assign({}, DEFAULT_DICE_SKIN, overrideSkin);
    }
    if (typeof window.PP_GET_ACTIVE_DICE_SKIN === 'function') {
      const s = window.PP_GET_ACTIVE_DICE_SKIN();
      if (s && s.img) return Object.assign({}, DEFAULT_DICE_SKIN, s);
    }
    return DEFAULT_DICE_SKIN;
  }

  function HEX_RGBA(hex, alpha) {
    const h = String(hex || '#d2b278').replace('#', '');
    const r = parseInt(h.slice(0, 2), 16) || 210;
    const g = parseInt(h.slice(2, 4), 16) || 178;
    const b = parseInt(h.slice(4, 6), 16) || 120;
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function RESOLVE_PARTICLE_KIND(skin) {
    const id = String(skin.id || '').toLowerCase();
    if (id.includes('magma') || id.includes('hellfire') || id.includes('dwarven') || id.includes('forge') || id.includes('phoenix') || id.includes('demon')) return 'embers';
    if (id.includes('solar') || id.includes('seraph') || id.includes('celestial') || id.includes('starcore')) return 'gold';
    if (id.includes('storm') || id.includes('lightning')) return 'sparks';
    if (id.includes('bramble') || id.includes('forest') || id.includes('necrotic') || id.includes('emerald')) return 'spores';
    return 'stars';
  }

  // ================================================================
  // 1. CSS: ЧИСТАЯ МУЗЕЙНАЯ ВИТРИНА + 3D-ПЕРСПЕКТИВА БЕЗ 2D-ВЕРТУШКИ
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v4')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v4';
    st.textContent = `
      @keyframes dfx4Float {
        0%, 100% { transform: translateY(3px); }
        50%      { transform: translateY(-5px); }
      }
      @keyframes dfx4FloatLeg {
        0%, 100% { transform: translateY(3px) rotateY(-8deg); }
        50%      { transform: translateY(-6px) rotateY(8deg); }
      }
      @keyframes dfx4FloatMyth {
        0%, 100% { transform: translateY(4px) rotateY(-12deg) rotateX(3deg); }
        50%      { transform: translateY(-7px) rotateY(12deg) rotateX(-3deg); }
      }
      @keyframes dfx4ShadowSync {
        0%, 100% { transform: translateX(-50%) scaleX(1);    opacity: 0.62; }
        50%      { transform: translateX(-50%) scaleX(0.74); opacity: 0.30; }
      }
      @keyframes dfx4RingPulse {
        0%, 100% { opacity: 0.32; transform: translateX(-50%) scale(0.95); }
        50%      { opacity: 0.72; transform: translateX(-50%) scale(1.04); }
      }
      @keyframes dfx4PopIn {
        0%   { opacity: 0; transform: translateY(10px) scale(0.92); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }

      .dfx4-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        vertical-align: middle;
        perspective: 680px;
        user-select: none;
        overflow: visible;
      }

      /* Утончённый световой обод на полу под кубом (только Rare+ — без мутного круга за спиной!) */
      .dfx4-floor-ring {
        position: absolute;
        left: 50%;
        bottom: 1%;
        width: 72%;
        height: 18%;
        border-radius: 50%;
        pointer-events: none;
        z-index: 1;
        border: 1px solid var(--dfx-col-mid, rgba(251,191,36,0.45));
        background: radial-gradient(ellipse at center, var(--dfx-col-soft, rgba(251,191,36,0.22)) 0%, transparent 72%);
        animation: dfx4RingPulse 3.4s ease-in-out infinite;
      }

      /* Контактная тень на полу под парящим кубом (без пьедестала) */
      .dfx4-shadow {
        position: absolute;
        left: 50%;
        bottom: 0%;
        width: 54%;
        height: 13%;
        border-radius: 50%;
        pointer-events: none;
        z-index: 1;
        background: radial-gradient(ellipse at center, rgba(0,0,0,0.78) 0%, transparent 72%);
        animation: dfx4ShadowSync 3.8s ease-in-out infinite;
      }
      .dfx4-shadow.is-still {
        animation: none;
        width: 62%;
        opacity: 0.56;
      }

      /* Интерактивный 3D-слой, который плавно наклоняется к курсору */
      .dfx4-tilt {
        position: relative;
        width: 100%;
        height: 100%;
        z-index: 3;
        transform-style: preserve-3d;
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform;
      }

      /* Внутренний слой спокойной idle-анимации (ТОЛЬКО вертикальная левитация и мягкий 3D-поворот, НИКАКОЙ 2D-вертушки!) */
      .dfx4-motion {
        position: relative;
        width: 100%;
        height: 100%;
        transform-style: preserve-3d;
      }
      .dfx4-motion.idle-float-epic { animation: dfx4Float 4.2s ease-in-out infinite; }
      .dfx4-motion.idle-float-leg  { animation: dfx4FloatLeg 4.0s ease-in-out infinite; }
      .dfx4-motion.idle-float-myth { animation: dfx4FloatMyth 3.6s ease-in-out infinite; }

      .dfx4-img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        -webkit-user-drag: none;
        filter: drop-shadow(0 8px 12px rgba(0,0,0,0.62));
        transition: filter 0.22s ease;
      }

      /* Лёгкий естественный акцент при наведении на карточку — без пересветов и мыла */
      .pp-cos-card:hover .dfx4-img,
      .dfx4-wrap:hover .dfx4-img {
        filter: drop-shadow(0 12px 16px rgba(0,0,0,0.75)) drop-shadow(0 0 8px var(--dfx-col-soft, rgba(255,255,255,0.18)));
      }

      /* Микро-частицы за/вокруг силуэта для Эпик / Легенда / Мифик (тонкие 1.5px искорки, не перекрывают арт) */
      .dfx4-motes {
        position: absolute;
        inset: -10%;
        width: 120%;
        height: 120%;
        pointer-events: none;
        z-index: 2;
        display: block;
      }

      /* Карточка-витрина в Профиле */
      .dfx4-card-stage {
        position: relative;
        height: 146px;
        border-radius: 10px;
        background: linear-gradient(180deg, #0d0c12 0%, #13111a 74%, #1a1723 100%);
        border: 1px solid rgba(255,255,255,0.07);
        border-bottom: 2px solid var(--dfx-accent, #555);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        cursor: pointer;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .dfx4-card-stage::before {
        content: '';
        position: absolute;
        left: 10%; right: 10%; bottom: 18px;
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,0.09), transparent);
        pointer-events: none;
      }
      .dfx4-card-stage:hover {
        border-color: var(--dfx-accent, #999);
        box-shadow: inset 0 0 24px rgba(0,0,0,0.65);
      }
      .dfx4-test-btn {
        position: absolute;
        top: 7px; right: 7px;
        z-index: 6;
        padding: 3px 8px !important;
        font-size: 0.7rem !important;
        background: rgba(14,12,20,0.76) !important;
        border: 1px solid rgba(255,255,255,0.16) !important;
        color: #ddd !important;
        border-radius: 7px !important;
        opacity: 0.78;
        transition: opacity 0.16s, border-color 0.16s, color 0.16s;
      }
      .dfx4-card-stage:hover .dfx4-test-btn {
        opacity: 1;
        border-color: var(--dfx-accent, #d2b278) !important;
        color: #fff !important;
      }

      /* Арена броска на игровом столе */
      .dfx4-arena-overlay {
        position: fixed;
        inset: 0;
        z-index: 99100;
        background: radial-gradient(ellipse at 50% 45%, rgba(20,18,28,0.88) 0%, rgba(6,5,10,0.95) 100%);
        backdrop-filter: blur(5px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 16px;
      }
      .dfx4-result-bar {
        margin-top: 8px;
        background: rgba(15, 13, 21, 0.96);
        border: 1.5px solid var(--dfx-res-col, #d2b278);
        border-radius: 14px;
        padding: 13px 22px;
        text-align: center;
        min-width: min(340px, 90vw);
        max-width: 92vw;
        box-shadow: 0 16px 40px rgba(0,0,0,0.85);
        animation: dfx4PopIn 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 2. РЕНДЕР ВИТРИНЫ КУБА (ТОЛЬКО .WEBP АССЕТЫ, БЕЗ ПРОЦЕДУРНЫХ SVG)
  // ================================================================
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 118, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const imgUrl = s.img || DEFAULT_DICE_SKIN.img;
    const rar = s.rarity || 'common';
    const col = s.glow || '#d2b278';
    const isStatic = !!opts.static;

    if (isStatic) {
      return `<img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }

    const hasPed = !!s.hasPedestal;
    const isHigh = ['epic', 'legendary', 'mythic'].includes(rar);
    const showRing = (hasPed && ['legendary', 'mythic'].includes(rar)) || (!hasPed && rar === 'mythic');

    let idleCls = '';
    if (!hasPed) {
      if (rar === 'mythic') idleCls = 'idle-float-myth';
      else if (rar === 'legendary') idleCls = 'idle-float-leg';
      else if (rar === 'epic') idleCls = 'idle-float-epic';
    }

    const pKind = RESOLVE_PARTICLE_KIND(s);
    const motesAttr = (isHigh && size >= 70)
      ? `data-dfx4-motes="${pKind}" data-dfx4-col="${ESC(col)}" data-dfx4-rar="${rar}"`
      : '';

    const floorShadow = !hasPed
      ? `<span class="dfx4-shadow ${idleCls ? '' : 'is-still'}"></span>`
      : '';
    const floorRing = showRing
      ? `<span class="dfx4-floor-ring"></span>`
      : '';

    return `
      <span class="dfx4-wrap" data-dfx4-tilt="1" ${motesAttr}
            style="width:${size}px; height:${size}px; --dfx-col-soft:${HEX_RGBA(col, 0.24)}; --dfx-col-mid:${HEX_RGBA(col, 0.48)};">
        ${floorShadow}
        ${floorRing}
        <span class="dfx4-tilt">
          <span class="dfx4-motion ${idleCls}">
            <img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" class="dfx4-img" loading="lazy">
          </span>
        </span>
      </span>`;
  };

  // Сохраняем имя для обратной совместимости (возвращает чистый .webp, НИКАКОГО рисованного SVG!)
  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64) {
    return window.DICE_RENDER_SHOWCASE_HTML(skinCfg, size, { static: true });
  };

  // ================================================================
  // 3. ИНТЕРАКТИВНЫЙ 3D-НАКЛОН К КУРСОРУ + ТОНКИЕ ФОНОВЫЕ ИСКОРКИ
  // ================================================================
  function BIND_3D_TILT(wrapEl) {
    if (!wrapEl || wrapEl._dfxTiltBound) return;
    wrapEl._dfxTiltBound = true;
    const target = wrapEl.closest('.dfx4-card-stage') || wrapEl.closest('.pp-cos-card') || wrapEl;
    const tiltBox = wrapEl.querySelector('.dfx4-tilt');
    if (!tiltBox) return;

    const onMove = (e) => {
      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;  // -1..1
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;  // -1..1
      const rx = (-ny * 11).toFixed(2);
      const ry = (nx * 14).toFixed(2);
      tiltBox.style.transform = `translateY(-4px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.04)`;
    };
    const onLeave = () => {
      tiltBox.style.transform = '';
    };
    target.addEventListener('mousemove', onMove);
    target.addEventListener('mouseleave', onLeave);
  }

  function MOUNT_DELICATE_MOTES(wrapEl) {
    if (!wrapEl || wrapEl.querySelector(':scope > .dfx4-motes')) return;
    const kind = wrapEl.getAttribute('data-dfx4-motes');
    const col = wrapEl.getAttribute('data-dfx4-col') || '#fde047';
    const rar = wrapEl.getAttribute('data-dfx4-rar') || 'epic';
    if (!kind) return;

    const canvas = document.createElement('canvas');
    canvas.className = 'dfx4-motes';
    wrapEl.insertAdjacentElement('afterbegin', canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let size = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sync = () => {
      const host = wrapEl.clientWidth || 116;
      const tgt = Math.max(84, Math.round(host * 1.2));
      if (tgt !== size) {
        size = tgt;
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    sync();

    const cnt = rar === 'mythic' ? 8 : (rar === 'legendary' ? 6 : 4);
    const pts = Array.from({ length: cnt }, (_, i) => ({
      off: (i / cnt + Math.random() * 0.14) % 1,
      xOff: (Math.random() - 0.5) * 0.78,
      spd: 0.11 + (i % 4) * 0.035,
      r: 1.0 + (i % 3) * 0.45,
      ph: i * 1.9
    }));

    let t = Math.random() * 12;
    const tick = () => {
      if (!canvas.isConnected) return;
      if (document.hidden) { requestAnimationFrame(tick); return; }
      sync();
      t += 0.016;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2, cy = size / 2;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const pr = (p.off + t * p.spd) % 1;
        const fade = Math.sin(pr * Math.PI);
        const x = cx + p.xOff * size * 0.5 + Math.sin(pr * 4 + p.ph) * 4;
        const y = cy + size * 0.38 - pr * size * 0.78;
        const rad = p.r * (0.7 + fade * 0.5);

        ctx.save();
        ctx.globalAlpha = fade * (rar === 'mythic' ? 0.72 : 0.55);
        ctx.fillStyle = (i % 3 === 0) ? '#ffffff' : col;
        ctx.shadowBlur = 5;
        ctx.shadowColor = col;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  window.DICE_ACTIVATE_FX_IN = function(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.dfx4-wrap[data-dfx4-tilt]').forEach(el => {
      BIND_3D_TILT(el);
      if (el.hasAttribute('data-dfx4-motes')) MOUNT_DELICATE_MOTES(el);
    });
  };

  // ================================================================
  // 4. ЗВУК БРОСКА (РЕАЛИСТИЧНЫЕ УДАРЫ О СТОЛ + АККОРД ИТОГА)
  // ================================================================
  function PLAY_DICE_SFX(kind, rarity = 'common') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = window._diceAudioCtx || (window._diceAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;

      if (kind === 'bounce') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = (rarity === 'mythic' || rarity === 'legendary') ? 'sine' : 'triangle';
        const f = 170 + Math.random() * 140;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(75, now + 0.055);
        g.gain.setValueAtTime(0.08, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.065);
      } else if (kind === 'slam') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(145, now);
        o.frequency.exponentialRampToValueAtTime(48, now + 0.14);
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.17);
      } else if (kind === 'nat20') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(f, now + i * 0.055);
          g.gain.setValueAtTime(0.085, now + i * 0.055);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.5);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.055); o.stop(now + i * 0.055 + 0.54);
        });
      } else if (kind === 'nat1') {
        [230, 195, 150].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now + i * 0.11);
          g.gain.setValueAtTime(0.055, now + i * 0.11);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.22);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.11); o.stop(now + i * 0.11 + 0.24);
        });
      } else {
        const notes = rarity === 'mythic' ? [523, 784, 1046]
          : (rarity === 'legendary' ? [440, 659] : [420]);
        notes.forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, now + i * 0.05);
          g.gain.setValueAtTime(0.05, now + i * 0.05);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.24);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.05); o.stop(now + i * 0.05 + 0.26);
        });
      }
    } catch (e) {}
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
  // 5. НОВЫЙ 60FPS-БРОСОК НА ИГРОВОМ СТОЛЕ (С НУЛЯ, БЕЗ НАКЛЕЕК ПОВЕРХ КУБА!)
  // ================================================================
  window.DICE_ROLL_VISUAL = function(opts = {}) {
    ENSURE_DICE_FX_CSS();
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const count = mode !== 'normal' ? 2 : Math.max(1, Math.min(6, parseInt(opts.count, 10) || 1));
    const mod = parseInt(opts.mod, 10) || 0;
    const skin = GET_EQUIPPED_SKIN(opts.skinOverride);
    const rar = skin.rarity || 'common';
    const accent = skin.glow || '#d2b278';
    const hasPed = !!skin.hasPedestal;
    const label = opts.label || '';

    const sprite = LOAD_IMG(skin.img);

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

    window._dfxLastRollOpts = opts;

    document.getElementById('dice-fx-overlay')?.remove();
    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.className = 'dfx4-arena-overlay';
    ov.innerHTML = `
      <canvas id="dice-fx-canvas" style="width:min(680px,96vw); height:290px; display:block; cursor:pointer;"></canvas>
      <div id="dice-fx-banner-host" style="min-height:112px; display:flex; align-items:flex-start; justify-content:center;"></div>
    `;
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.id === 'dice-fx-canvas') {
        ov.remove();
        RENDER_DICE_TRAY_IF_OPEN();
      }
    });
    document.body.appendChild(ov);

    const canvas = document.getElementById('dice-fx-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const W = Math.min(680, Math.round(window.innerWidth * 0.96));
    const H = 290;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const spacing = Math.min(138, (W - 70) / Math.max(1, count));
    const startX = W / 2 - ((count - 1) * spacing) / 2;
    const dieSz = count >= 5 ? 94 : (count >= 3 ? 116 : (count === 1 ? 174 : 142));
    const floorY = H * 0.56;

    const diceObjs = raw.map((finalVal, idx) => ({
      finalVal,
      shownVal: 1 + Math.floor(Math.random() * sides),
      tx: startX + idx * spacing,
      ty: floorY,
      sx: hasPed ? (startX + idx * spacing) : (startX + idx * spacing - 170 - idx * 35),
      dimmed: mode !== 'normal' && (
        (mode === 'adv' && finalVal !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) ||
        (mode === 'dis' && finalVal !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1]))
      )
    }));

    const sparks = [];
    const shockwaves = [];
    const rarRank = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 }[rar] || 1;
    const durMs = hasPed ? 660 : 840;
    const t0 = performance.now();
    let settled = false;
    let bounceFlags = [false, false, false];

    const addImpact = (x, y, power) => {
      const col = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : accent);
      shockwaves.push({ x, y, r: 12, maxR: 65 + power * 60 + rarRank * 10, life: 1, col });
      const n = Math.round((6 + rarRank * 3) * power);
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 1.2 + Math.random() * (3.8 * power + rarRank * 0.4);
        sparks.push({
          x: x + (Math.random() - 0.5) * 26,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.55 - (1.2 + Math.random() * 2.2),
          r: 1.3 + Math.random() * 2.0,
          life: 1,
          col: i % 3 === 0 ? '#ffffff' : col
        });
      }
    };

    // Физическая кривая высоты над столом (3 затухающих отскока для броска или тяжёлый удар для пьедестала)
    const getBounceHeight = (p) => {
      if (hasPed) {
        if (p < 0.62) {
          const q = p / 0.62;
          return (1 - q * q) * 145; // ускоренное падение сверху
        }
        const q = (p - 0.62) / 0.38;
        return Math.sin(q * Math.PI) * 14 * (1 - q * 0.5); // один короткий тяжёлый микро-отскок
      } else {
        if (p < 0.46) {
          const q = p / 0.46;
          return (1 - q * q) * 125;
        } else if (p < 0.76) {
          const q = (p - 0.46) / 0.30;
          return Math.sin(q * Math.PI) * 48;
        } else {
          const q = (p - 0.76) / 0.24;
          return Math.sin(q * Math.PI) * 15;
        }
      }
    };

    const drawTableMat = () => {
      const matY = floorY + dieSz * 0.36;
      const rx = Math.min(W * 0.44, Math.max(150, count * spacing * 0.58 + 70));
      const ry = 46;
      ctx.save();
      // Мягкая виньетка стола
      const mg = ctx.createRadialGradient(W / 2, matY, 10, W / 2, matY, rx);
      mg.addColorStop(0, HEX_RGBA(accent, 0.08));
      mg.addColorStop(0.7, 'rgba(255,255,255,0.02)');
      mg.addColorStop(1, 'transparent');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(W / 2, matY, rx, ry, 0, 0, Math.PI * 2); ctx.fill();

      // Тонкий гравированный круг на сукне
      ctx.strokeStyle = HEX_RGBA(accent, 0.24);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(W / 2, matY, rx * 0.88, ry * 0.84, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.07)';
      ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.ellipse(W / 2, matY, rx * 0.96, ry * 0.93, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    };

    const drawValuePillBelow = (x, y, val, isFinal, isDimmed) => {
      const pillCol = isNat20 ? '#fde047' : (isNat1 ? '#f87171' : accent);
      const pw = String(val).length >= 3 ? 56 : 46;
      const ph = 28;
      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.38 : (isFinal ? 1 : 0.68);
      ctx.fillStyle = 'rgba(13, 11, 19, 0.92)';
      ctx.strokeStyle = isFinal ? pillCol : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = isFinal ? 1.8 : 1;
      const rx = x - pw / 2, ry = y - ph / 2, rad = 9;
      ctx.beginPath();
      ctx.moveTo(rx + rad, ry);
      ctx.lineTo(rx + pw - rad, ry);
      ctx.quadraticCurveTo(rx + pw, ry, rx + pw, ry + rad);
      ctx.lineTo(rx + pw, ry + ph - rad);
      ctx.quadraticCurveTo(rx + pw, ry + ph, rx + pw - rad, ry + ph);
      ctx.lineTo(rx + rad, ry + ph);
      ctx.quadraticCurveTo(rx, ry + ph, rx, ry + ph - rad);
      ctx.lineTo(rx, ry + rad);
      ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
      ctx.closePath();
      ctx.fill(); ctx.stroke();

      ctx.fillStyle = isNat20 ? '#fef08a' : (isNat1 ? '#fecaca' : '#ffffff');
      ctx.font = `800 ${isFinal ? 16 : 14}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(val), x, y + 1);
      ctx.restore();
    };

    const tick = (now) => {
      if (!ov.isConnected || !ctx) return;
      const el = now - t0;
      const p = Math.min(1, el / durMs);
      const easeOut = 1 - Math.pow(1 - p, 2.6);
      ctx.clearRect(0, 0, W, H);

      drawTableMat();

      // Синхронные звуки и ударные волны в моменты касания стола
      if (hasPed) {
        if (!bounceFlags[0] && p >= 0.62) {
          bounceFlags[0] = true;
          PLAY_DICE_SFX('slam', rar);
          diceObjs.forEach(d => addImpact(d.tx, floorY + dieSz * 0.36, 1.15));
        }
      } else {
        if (!bounceFlags[0] && p >= 0.46) {
          bounceFlags[0] = true;
          PLAY_DICE_SFX('bounce', rar);
          diceObjs.forEach(d => addImpact(d.sx + (d.tx - d.sx) * 0.72, floorY + dieSz * 0.36, 0.85));
        }
        if (!bounceFlags[1] && p >= 0.76) {
          bounceFlags[1] = true;
          PLAY_DICE_SFX('bounce', rar);
          diceObjs.forEach(d => addImpact(d.sx + (d.tx - d.sx) * 0.92, floorY + dieSz * 0.36, 0.5));
        }
      }

      // Ударные волны по сукну
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.life -= 0.032;
        if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
        const curR = sw.r + (1 - sw.life) * (sw.maxR - sw.r);
        ctx.save();
        ctx.strokeStyle = HEX_RGBA(sw.col, sw.life * 0.65);
        ctx.lineWidth = 2.2 * sw.life;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, curR, curR * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Отрисовка каждого куба + контактной тени + ЧИСТОЙ плашки цифры СНИЗУ (НЕ поверх куба!)
      diceObjs.forEach((d) => {
        const hAbove = p < 1 ? getBounceHeight(p) : 0;
        const afterEl = Math.max(0, el - durMs);
        const shakeX = (settled && isNat1 && afterEl < 380) ? Math.sin(el * 0.09) * 5 * (1 - afterEl / 380) : 0;
        const cx = (hasPed ? d.tx : (d.sx + (d.tx - d.sx) * easeOut)) + shakeX;
        const groundY = floorY + dieSz * 0.36;

        // Контактная тень на столе (сужается и бледнеет, пока куб высоко в воздухе)
        const shScale = Math.max(0.42, 1 - hAbove / 220);
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${0.55 * shScale})`;
        ctx.beginPath();
        ctx.ellipse(cx, groundY, dieSz * 0.34 * shScale, dieSz * 0.09 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 3D-перспективное падение / перекатывание (без плоской вертушки на 360° после приземления!)
        let scX = 1 + (hAbove / 360);
        let scY = 1 + (hAbove / 360);
        let tilt = 0;

        if (hasPed) {
          // Упругий удар при приземлении пьедестала
          if (p >= 0.60 && p < 0.78) {
            const sq = Math.sin(((p - 0.60) / 0.18) * Math.PI) * 0.10;
            scX = 1 + sq; scY = 1 - sq;
          }
        } else if (p < 1) {
          // Имитация 3D-кувырка граней во время полёта: сжатие по X/Y + небольшой наклон, плавно выравнивается к p=1!
          const rem = 1 - p;
          const phase = p * Math.PI * 4.5;
          scX *= 1 - Math.abs(Math.sin(phase)) * 0.24 * rem;
          scY *= 1 - Math.abs(Math.cos(phase)) * 0.12 * rem;
          tilt = Math.sin(phase) * 0.38 * rem;
        } else if (settled && isNat20) {
          const pulse = 1 + Math.sin(afterEl * 0.007) * 0.03;
          scX = pulse; scY = pulse;
        }

        // Спокойная вертикальная левитация после посадки ТОЛЬКО у парящих Эпиков+ (никогда не вертится!)
        const idleY = (settled && !hasPed && rarRank >= 4) ? -Math.sin(afterEl * 0.003) * 4.5 : 0;
        const cy = floorY - hAbove + idleY;

        if (p < 0.88 && Math.random() < 0.32) d.shownVal = 1 + Math.floor(Math.random() * sides);
        const valToShow = p >= 0.88 ? d.finalVal : d.shownVal;

        ctx.save();
        if (settled && d.dimmed) ctx.globalAlpha = 0.38;
        if (sprite && sprite._ready && !sprite._failed) {
          ctx.translate(cx, cy);
          ctx.rotate(tilt);
          ctx.scale(scX, scY);
          ctx.drawImage(sprite, -dieSz / 2, -dieSz / 2, dieSz, dieSz);
        }
        ctx.restore();

        // Цифра результата — аккуратно ВНИЗУ под кубом (сам арт куба на 100% чистый и открытый!)
        drawValuePillBelow(d.tx, groundY + 26, valToShow, p >= 0.88, settled && d.dimmed);
      });

      // Искры от удара
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.11; sp.vx *= 0.97; sp.life -= 0.025;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.col;
        ctx.shadowBlur = 7; ctx.shadowColor = sp.col;
        ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      if (!settled && p >= 1) {
        settled = true;
        if (isNat20) {
          diceObjs.forEach(d => addImpact(d.tx, floorY + dieSz * 0.36, 1.5));
          PLAY_DICE_SFX('nat20', rar);
        } else if (isNat1) {
          PLAY_DICE_SFX('nat1', rar);
        } else {
          PLAY_DICE_SFX('settle', rar);
        }

        const host = document.getElementById('dice-fx-banner-host');
        if (host) {
          const modTxt = mod > 0 ? ` + ${mod}` : (mod < 0 ? ` − ${Math.abs(mod)}` : '');
          const critLine = isNat20
            ? `<div style="color:#fde047; font-size:0.86rem; font-weight:900; letter-spacing:1.1px; margin-bottom:2px;">💥 КРИТИЧЕСКИЙ УСПЕХ • НАТ 20!</div>`
            : (isNat1 ? `<div style="color:#f87171; font-size:0.86rem; font-weight:900; letter-spacing:0.8px; margin-bottom:2px;">💀 КРИТИЧЕСКИЙ ПРОВАЛ • НАТ 1</div>` : '');
          const resCol = isNat20 ? '#fde047' : (isNat1 ? '#f87171' : accent);
          host.innerHTML = `
            <div class="dfx4-result-bar" style="--dfx-res-col:${resCol};">
              ${critLine}
              <div style="font-size:1.55rem; font-weight:900; color:#fff; line-height:1.15;">
                Итог: <span style="color:${resCol};">${total}</span>
              </div>
              <div style="font-size:0.8rem; color:#bbb; margin-top:4px;">
                ${count}d${sides}${modTxt}${mode === 'adv' ? ' • Преимущество' : (mode === 'dis' ? ' • Помеха' : '')} • <b style="color:${accent};">${ESC(skin.name)}</b>
              </div>
              <div style="display:flex; gap:8px; justify-content:center; margin-top:10px;">
                <button class="btn-small btn-save" style="padding:5px 13px; font-size:0.78rem;" onclick="event.stopPropagation(); DICE_ROLL_VISUAL(window._dfxLastRollOpts || {});">🎲 Бросить ещё раз</button>
                <button class="btn-small" style="padding:5px 12px; font-size:0.78rem;" onclick="event.stopPropagation(); document.getElementById('dice-fx-overlay')?.remove(); RENDER_DICE_TRAY_IF_OPEN && RENDER_DICE_TRAY_IF_OPEN();">Закрыть</button>
              </div>
            </div>`;
        }
        RENDER_DICE_TRAY_IF_OPEN();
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

  window.RENDER_DICE_TRAY_IF_OPEN = RENDER_DICE_TRAY_IF_OPEN;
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
    const glow = skin.glow || '#d2b278';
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

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:#0f0d15; border:1px solid rgba(255,255,255,0.1); border-left:3px solid ${glow}; border-radius:11px; padding:8px 12px; margin-bottom:12px; text-align:left;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${window.DICE_RENDER_SHOWCASE_HTML(skin, 68)}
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
  // 7. КНОПКИ «🎲 КУБЫ» В ХАБЕ И В СЕССИИ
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
