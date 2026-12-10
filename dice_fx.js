// ================================================================
// 🎲 ВИЗУАЛЬНАЯ МЕХАНИКА КУБОВ И СКИНОВ D&D (dice_fx.js v1.0)
// Полигональная 60fps Canvas-анимация (d4, d6, d8, d10, d12, d20, d100),
// поддержка 18 скинов кубов из profile_plus.js, эффекты Нат 20 / Нат 1,
// звук броска (Web Audio), отправка результата в чат и история бросков.
// ================================================================
(function INIT_DICE_FX_V1() {
  if (window.__DICE_FX_LOADED) return;
  window.__DICE_FX_LOADED = true;

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const DEFAULT_DICE_SKIN = {
    id: 'dc_default',
    name: 'Кость Странника',
    rarity: 'common',
    bg1: '#3b332b',
    bg2: '#1b1714',
    edge: '#d2b278',
    text: '#f5efe6',
    glow: '#d2b278',
    fx: 'none'
  };

  window._diceState = {
    sides: 20,
    count: 1,
    mod: 0,
    mode: 'normal', // 'normal' | 'adv' | 'dis' (for d20)
    postToChat: true,
    history: [] // [{ sides, count, mod, mode, raw, kept, total, isNat20, isNat1, skinName, time }]
  };

  function GET_EQUIPPED_SKIN(overrideSkin) {
    if (overrideSkin && typeof overrideSkin === 'object' && overrideSkin.bg1) return overrideSkin;
    if (typeof window.PP_GET_ACTIVE_DICE_SKIN === 'function') {
      const s = window.PP_GET_ACTIVE_DICE_SKIN();
      if (s && s.bg1) return s;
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
  // 1. CRISP INLINE SVG ПРЕВЬЮ ДЛЯ КАРТОЧЕК, ГАЧИ, КЕЙСОВ И КУЗНИЦЫ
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
            <stop offset="0%" stop-color="${s.bg1}"/>
            <stop offset="100%" stop-color="${s.bg2}"/>
          </linearGradient>
          <linearGradient id="${uid}_hi" x1="15%" y1="0%" x2="85%" y2="85%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.42)"/>
            <stop offset="45%" stop-color="rgba(255,255,255,0.06)"/>
            <stop offset="100%" stop-color="rgba(0,0,0,0.22)"/>
          </linearGradient>
        </defs>
        <polygon points="50,5 91,28 91,72 50,95 9,72 9,28" fill="url(#${uid}_bg)" stroke="${s.edge}" stroke-width="3.2" stroke-linejoin="round"/>
        <polygon points="50,5 91,28 50,24 9,28" fill="rgba(255,255,255,0.14)"/>
        <polygon points="50,95 91,72 74,69 26,69 9,72" fill="rgba(0,0,0,0.24)"/>
        <polygon points="50,24 76,68 24,68" fill="url(#${uid}_hi)" stroke="${s.edge}" stroke-width="1.5" stroke-opacity="0.72" stroke-linejoin="round"/>
        <line x1="50" y1="5" x2="50" y2="24" stroke="${s.edge}" stroke-width="1.4" stroke-opacity="0.65"/>
        <line x1="91" y1="28" x2="50" y2="24" stroke="${s.edge}" stroke-width="1.2" stroke-opacity="0.5"/>
        <line x1="9" y1="28" x2="50" y2="24" stroke="${s.edge}" stroke-width="1.2" stroke-opacity="0.5"/>
        <line x1="91" y1="28" x2="76" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.6"/>
        <line x1="9" y1="28" x2="24" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.6"/>
        <line x1="91" y1="72" x2="76" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.6"/>
        <line x1="9" y1="72" x2="24" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.6"/>
        <line x1="50" y1="95" x2="76" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.55"/>
        <line x1="50" y1="95" x2="24" y2="68" stroke="${s.edge}" stroke-width="1.3" stroke-opacity="0.55"/>
        <text x="50" y="57" text-anchor="middle" fill="${s.text}" font-family="Georgia,serif" font-weight="900" font-size="24" style="text-shadow:0 1px 4px rgba(0,0,0,0.8);">${ESC(faceLabel)}</text>
      </svg>`;
  };

  // ================================================================
  // 2. ЗВУК БРОСКА КУБИКОВ (WEB AUDIO API)
  // ================================================================
  function PLAY_DICE_SFX(kind) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = window._diceAudioCtx || (window._diceAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;

      if (kind === 'roll') {
        [0, 0.08, 0.17, 0.28, 0.42, 0.58].forEach((off, idx) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(240 + (idx % 3) * 110 + Math.random() * 80, now + off);
          o.frequency.exponentialRampToValueAtTime(95, now + off + 0.045);
          g.gain.setValueAtTime(0.065 * (1 - idx * 0.1), now + off);
          g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.05);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + off); o.stop(now + off + 0.055);
        });
      } else if (kind === 'nat20') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(f, now + i * 0.06);
          g.gain.setValueAtTime(0.09, now + i * 0.06);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.55);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.06); o.stop(now + i * 0.06 + 0.58);
        });
      } else if (kind === 'nat1') {
        [240, 210, 165].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, now + i * 0.12);
          g.gain.setValueAtTime(0.06, now + i * 0.12);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.12 + 0.24);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.26);
        });
      } else {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(480, now);
        o.frequency.exponentialRampToValueAtTime(660, now + 0.12);
        g.gain.setValueAtTime(0.055, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.2);
      }
    } catch (e) {}
  }

  // ================================================================
  // 3. ПОЛИГОНАЛЬНАЯ ОТРИСОВКА КУБА НА CANVAS (d4 / d6 / d8 / d10 / d12 / d20 / d100)
  // ================================================================
  function DRAW_POLY_DIE(ctx, x, y, r, sides, valText, angle, scale, skin, glowBoost = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    if (glowBoost > 0 || skin.rarity === 'mythic' || skin.rarity === 'legendary' || skin.rarity === 'epic') {
      ctx.shadowBlur = (skin.rarity === 'mythic' ? 22 : (skin.rarity === 'legendary' ? 16 : 10)) + glowBoost * 20;
      ctx.shadowColor = skin.glow || skin.edge;
    } else {
      ctx.shadowBlur = 10;
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
    }

    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, skin.bg1);
    grad.addColorStop(1, skin.bg2);

    const drawPoly = (pts) => {
      ctx.beginPath();
      pts.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.closePath();
    };

    ctx.fillStyle = grad;
    ctx.strokeStyle = skin.edge;
    ctx.lineWidth = Math.max(2, r * 0.065);
    ctx.lineJoin = 'round';

    if (sides === 4) {
      const pts = [[0, -r], [r * 0.92, r * 0.72], [-r * 0.92, r * 0.72]];
      drawPoly(pts); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = HEX_RGBA(skin.edge, 0.45); ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r * 0.25); ctx.lineTo(r * 0.92, r * 0.72); ctx.moveTo(0, r * 0.25); ctx.lineTo(-r * 0.92, r * 0.72); ctx.stroke();
    } else if (sides === 6) {
      const rr = r * 0.84, rad = r * 0.22;
      ctx.beginPath();
      ctx.moveTo(-rr + rad, -rr); ctx.lineTo(rr - rad, -rr); ctx.quadraticCurveTo(rr, -rr, rr, -rr + rad);
      ctx.lineTo(rr, rr - rad); ctx.quadraticCurveTo(rr, rr, rr - rad, rr);
      ctx.lineTo(-rr + rad, rr); ctx.quadraticCurveTo(-rr, rr, -rr, rr - rad);
      ctx.lineTo(-rr, -rr + rad); ctx.quadraticCurveTo(-rr, -rr, -rr + rad, -rr);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = HEX_RGBA(skin.edge, 0.35); ctx.lineWidth = 1.2;
      ctx.strokeRect(-rr * 0.76, -rr * 0.76, rr * 1.52, rr * 1.52);
    } else if (sides === 8 || sides === 10 || sides === 100) {
      const w = sides === 8 ? r * 0.88 : r * 0.96;
      const pts = [[0, -r], [w, 0], [0, r], [-w, 0]];
      drawPoly(pts); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = HEX_RGBA(skin.edge, 0.45); ctx.lineWidth = 1.2;
      drawPoly([[0, -r * 0.62], [w * 0.56, 0], [0, r * 0.62], [-w * 0.56, 0]]); ctx.stroke();
    } else if (sides === 12) {
      const pts = Array.from({ length: 5 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      drawPoly(pts); ctx.fill(); ctx.stroke();
      const inner = pts.map(([px, py]) => [px * 0.64, py * 0.64]);
      ctx.strokeStyle = HEX_RGBA(skin.edge, 0.55); ctx.lineWidth = 1.2;
      drawPoly(inner); ctx.stroke();
      pts.forEach(([px, py], i) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(inner[i][0], inner[i][1]); ctx.stroke(); });
    } else {
      // d20 икосаэдр с гранями
      const outer = Array.from({ length: 6 }, (_, i) => {
        const a = (Math.PI * 2 * i) / 6 - Math.PI / 2;
        return [Math.cos(a) * r, Math.sin(a) * r];
      });
      drawPoly(outer); ctx.fill(); ctx.stroke();
      // Светлая верхняя грань и тёмная нижняя
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      drawPoly([outer[0], outer[1], [0, -r * 0.54], outer[5]]); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      drawPoly([outer[3], outer[2], [r * 0.52, r * 0.42], [-r * 0.52, r * 0.42], outer[4]]); ctx.fill();

      const tri = [[0, -r * 0.54], [r * 0.54, r * 0.42], [-r * 0.54, r * 0.42]];
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.strokeStyle = HEX_RGBA(skin.edge, 0.65); ctx.lineWidth = 1.3;
      drawPoly(tri); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(outer[0][0], outer[0][1]); ctx.lineTo(tri[0][0], tri[0][1]);
      ctx.moveTo(outer[1][0], outer[1][1]); ctx.lineTo(tri[0][0], tri[0][1]);
      ctx.moveTo(outer[5][0], outer[5][1]); ctx.lineTo(tri[0][0], tri[0][1]);
      ctx.moveTo(outer[1][0], outer[1][1]); ctx.lineTo(tri[1][0], tri[1][1]);
      ctx.moveTo(outer[2][0], outer[2][1]); ctx.lineTo(tri[1][0], tri[1][1]);
      ctx.moveTo(outer[3][0], outer[3][1]); ctx.lineTo(tri[1][0], tri[1][1]);
      ctx.moveTo(outer[3][0], outer[3][1]); ctx.lineTo(tri[2][0], tri[2][1]);
      ctx.moveTo(outer[4][0], outer[4][1]); ctx.lineTo(tri[2][0], tri[2][1]);
      ctx.moveTo(outer[5][0], outer[5][1]); ctx.lineTo(tri[2][0], tri[2][1]);
      ctx.stroke();
    }

    // Цифра результата
    ctx.shadowBlur = 4; ctx.shadowColor = 'rgba(0,0,0,0.9)';
    ctx.fillStyle = skin.text || '#ffffff';
    const fontSize = Math.round(r * (String(valText).length >= 3 ? 0.46 : 0.62));
    ctx.font = `900 ${fontSize}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(valText), 0, sides === 4 ? r * 0.22 : (sides === 20 ? r * 0.08 : 1));
    ctx.restore();
  }

  // ================================================================
  // 4. ОТПРАВКА РЕЗУЛЬТАТА БРОСКА В АКТИВНЫЙ ЧАТ (СЕССИЯ ИЛИ ТАВЕРНА)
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
  // 5. ГЛАВНЫЙ ВИЗУАЛЬНЫЙ БРОСОК НА 60FPS CANVAS (С НАТ 20 / НАТ 1 VFX!)
  // ================================================================
  window.DICE_ROLL_VISUAL = function(opts = {}) {
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const count = mode !== 'normal' ? 2 : Math.max(1, Math.min(6, parseInt(opts.count, 10) || 1));
    const mod = parseInt(opts.mod, 10) || 0;
    const skin = GET_EQUIPPED_SKIN(opts.skinOverride);
    const label = opts.label || '';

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

    // Создаём красивый оверлей с Canvas-анимацией броска
    document.getElementById('dice-fx-overlay')?.remove();
    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.style.cssText = 'position:fixed; inset:0; z-index:99100; background:rgba(6,5,10,0.72); backdrop-filter:blur(3px); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:16px; cursor:pointer;';
    ov.innerHTML = `
      <canvas id="dice-fx-canvas" style="width:min(620px,96vw); height:250px; display:block;"></canvas>
      <div id="dice-fx-banner" style="opacity:0; transition:opacity 0.25s; margin-top:6px; text-align:center; background:rgba(16,13,20,0.94); border:2px solid ${skin.edge}; border-radius:14px; padding:12px 22px; box-shadow:0 12px 34px rgba(0,0,0,0.85), 0 0 24px ${HEX_RGBA(skin.glow, 0.45)}; max-width:92vw;"></div>
    `;
    ov.onclick = () => { ov.remove(); RENDER_DICE_TRAY_IF_OPEN(); };
    document.body.appendChild(ov);

    const canvas = document.getElementById('dice-fx-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const W = Math.min(620, Math.round(window.innerWidth * 0.96));
    const H = 250;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const spacing = Math.min(115, (W - 60) / Math.max(1, count));
    const startX = W / 2 - ((count - 1) * spacing) / 2;
    const dieRadius = count >= 5 ? 36 : (count >= 3 ? 42 : 52);

    const diceObjs = raw.map((finalVal, idx) => ({
      finalVal,
      shownVal: 1 + Math.floor(Math.random() * sides),
      sx: -80 - idx * 55,
      sy: H * 0.18 + (idx % 2 === 0 ? -18 : 22),
      tx: startX + idx * spacing,
      ty: H * 0.54,
      rotStart: (idx % 2 === 0 ? -1 : 1) * (Math.PI * 5 + Math.random() * 2),
      dimmed: mode !== 'normal' && ((mode === 'adv' && finalVal !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) || (mode === 'dis' && finalVal !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])))
    }));

    const sparks = [];
    let settled = false;
    const durMs = 920;
    const t0 = performance.now();
    PLAY_DICE_SFX('roll');

    const spawnBurst = () => {
      const cnt = isNat20 ? 75 : (isNat1 ? 42 : 24);
      const pal = isNat20 ? ['#ffffff', '#fde047', skin.glow, skin.edge]
        : (isNat1 ? ['#ef4444', '#7f1d1d', '#52525b'] : [skin.glow, skin.edge, '#ffffff']);
      for (let i = 0; i < cnt; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (isNat20 ? 2.5 : 1.2) + Math.random() * (isNat20 ? 9.5 : 4.8);
        sparks.push({
          x: W / 2 + (Math.random() - 0.5) * 60,
          y: H * 0.54 + (Math.random() - 0.5) * 30,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (isNat20 ? 1.5 : 0.4),
          r: (isNat20 ? 2.2 : 1.6) + Math.random() * 3.4,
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

      // Ударная волна на Нат 20 / Нат 1
      if (settled) {
        const bp = Math.min(1, (el - durMs) / 750);
        if (bp < 1 && (isNat20 || isNat1)) {
          ctx.save();
          ctx.strokeStyle = HEX_RGBA(isNat20 ? '#fde047' : '#ef4444', (1 - bp) * 0.85);
          ctx.lineWidth = 4 * (1 - bp) + 1;
          ctx.beginPath(); ctx.arc(W / 2, H * 0.54, 24 + bp * 150, 0, Math.PI * 2); ctx.stroke();
          ctx.restore();
        }
      }

      // Рисуем кубы
      diceObjs.forEach((d, idx) => {
        const bounce = p < 1 ? Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) * 46 : 0;
        const shakeX = (settled && isNat1 && el - durMs < 420) ? Math.sin(el * 0.08) * 6 * (1 - (el - durMs) / 420) : 0;
        const cx = d.sx + (d.tx - d.sx) * ease + shakeX;
        const cy = d.sy + (d.ty - d.sy) * ease - bounce;
        const rot = d.rotStart * (1 - ease);
        if (p < 0.92 && Math.random() < 0.35) d.shownVal = 1 + Math.floor(Math.random() * sides);
        const displayVal = p >= 0.92 ? d.finalVal : d.shownVal;
        const sc = settled && isNat20 ? (1 + Math.sin((el - durMs) * 0.008) * 0.05) : 1;

        ctx.save();
        if (settled && d.dimmed) ctx.globalAlpha = 0.4;
        DRAW_POLY_DIE(ctx, cx, cy, dieRadius, sides, displayVal, rot, sc, skin, settled && isNat20 ? 1 : 0);
        ctx.restore();
      });

      if (!settled && p >= 1) {
        settled = true;
        spawnBurst();
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'));
        const ban = document.getElementById('dice-fx-banner');
        if (ban) {
          const modTxt = mod > 0 ? ` + ${mod}` : (mod < 0 ? ` − ${Math.abs(mod)}` : '');
          const critBadge = isNat20
            ? `<div style="color:#fde047; font-size:0.95rem; font-weight:900; letter-spacing:1.2px; text-shadow:0 0 12px #fbbf24; margin-bottom:2px;">💥 КРИТИЧЕСКИЙ УСПЕХ • НАТ 20! 💥</div>`
            : (isNat1 ? `<div style="color:#f87171; font-size:0.95rem; font-weight:900; letter-spacing:1px; margin-bottom:2px;">💀 КРИТИЧЕСКИЙ ПРОВАЛ • НАТ 1!</div>` : '');
          ban.innerHTML = `
            ${critBadge}
            <div style="font-size:1.45rem; font-weight:900; color:#fff;">
              Итог: <span style="color:${isNat20 ? '#fde047' : (isNat1 ? '#f87171' : skin.glow)};">${total}</span>
            </div>
            <div style="font-size:0.8rem; color:#ccc; margin-top:3px;">
              ${count}d${sides}${modTxt}${mode === 'adv' ? ' (Преимущество)' : (mode === 'dis' ? ' (Помеха)' : '')} • Куб: <b style="color:${skin.edge};">${ESC(skin.name)}</b>
            </div>
            <div style="font-size:0.71rem; color:#888; margin-top:6px;">Нажмите в любом месте, чтобы закрыть</div>
          `;
          ban.style.opacity = '1';
        }
        RENDER_DICE_TRAY_IF_OPEN();
      }

      // Частицы
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.08; sp.vx *= 0.98; sp.life -= 0.02;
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

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid ${skin.edge}; border-radius:10px; padding:9px 12px; margin-bottom:12px; text-align:left;">
        <div style="display:flex; align-items:center; gap:10px;">
          ${window.DICE_RENDER_PREVIEW_SVG(skin, 46, st.sides)}
          <div>
            <div style="font-size:0.72rem; color:var(--ui-muted,#aaa);">Активный скин кубов:</div>
            <b style="color:${skin.edge}; font-size:0.92rem;">${ESC(skin.name)}</b>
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
  // 7. ВСТРАИВАНИЕ КНОПКИ «🎲 КУБЫ» В ШАПКУ ХАБА И В ИГРОВУЮ ПАНЕЛЬ
  // ================================================================
  function INJECT_DICE_BUTTONS() {
    // 1. В шапке Хаба (рядом с Личкой / Оповещениями)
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
    // 2. В игровой сессии (#left-column)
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
