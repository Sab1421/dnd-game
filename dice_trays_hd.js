// ================================================================
// 🏛️🐉🐙 dice_trays_hd.js v1.0 — HD 3D-Лотки, Скульптурные Башни Дракона и Ктулху + Zero-Lag Engine
// • Полная переработка графона всех 4 лотков (Кожа, Мрамор, Лёд, Звёздная карта)
//   и обеих 3D-башен (анатомический Дракон с крыльями + Идол Ктулху со щупальцами и присосками)
// • Убирает лаги/фризы перед началом броска:
//   - Постоянный PointLight в сцене (0 мс перекомпиляции WebGL-шейдеров при смене лотка/башни!)
//   - Фоновый прогрев активного лотка/башни и шейдеров при открытии лотка и выборе скина
//   - Сверхбыстрые кэшированные PBR-текстуры (color + bump + roughness + emissive)
//   - Фикс бага pCursor/mCursor при вылете кубов из башни + оптимальные тени 60 FPS
// ================================================================
(function INIT_DICE_TRAYS_HD() {
  if (window.__DICE_TRAYS_HD_INIT) return;
  window.__DICE_TRAYS_HD_INIT = true;

  // Страховка от ReferenceError (pCursor / mCursor в оригинальном dice_fx_3d.js на tower_exit)
  if (typeof window.pCursor === 'undefined') window.pCursor = 0;
  if (typeof window.mCursor === 'undefined') window.mCursor = 0;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};
  const NOISE_PATTERNS = {};
  let _prewarmTimer = 0;

  // ================================================================
  // 1. БЫСТРЫЕ ГЕНЕРАТОРЫ ШУМА И PBR-ТЕКСТУР (в 25-30× быстрее попиксельных циклов!)
  // ================================================================
  function makeRng(seedStr) {
    let s = 48271;
    const str = String(seedStr || 'hd');
    for (let i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) % 2147483647;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function getNoiseTile(kind) {
    if (NOISE_PATTERNS[kind]) return NOISE_PATTERNS[kind];
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const c = cv.getContext('2d');
    const img = c.createImageData(128, 128);
    const d = img.data;
    const rnd = makeRng('tile_' + kind);
    if (kind === 'pebble') {
      // Кожаная шагрень
      c.fillStyle = 'rgba(128,128,128,0)';
      c.clearRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        const x = rnd() * 128, y = rnd() * 128, r = 1.1 + rnd() * 2.2;
        c.fillStyle = i % 2 === 0 ? 'rgba(255,210,165,0.065)' : 'rgba(12,4,0,0.14)';
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
      NOISE_PATTERNS[kind] = cv;
      return cv;
    }
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(rnd() * 255);
      if (kind === 'bump') {
        const b = 96 + (v >> 2);
        d[i] = d[i + 1] = d[i + 2] = b; d[i + 3] = 255;
      } else if (kind === 'stone') {
        const dark = v < 120;
        d[i] = dark ? 8 : 210;
        d[i + 1] = dark ? 6 : 200;
        d[i + 2] = dark ? 6 : 190;
        d[i + 3] = dark ? 24 : 14;
      } else {
        d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 22;
      }
    }
    c.putImageData(img, 0, 0);
    NOISE_PATTERNS[kind] = cv;
    return cv;
  }

  function getAniso(eng) {
    return (eng && eng.renderer && eng.renderer.capabilities)
      ? Math.min(16, eng.renderer.capabilities.getMaxAnisotropy() || 8)
      : 8;
  }

  function makeTex(THREE, cv, isColor, repeat, aniso) {
    const t = new THREE.CanvasTexture(cv);
    if (isColor) t.encoding = THREE.sRGBEncoding;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = aniso || 8;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function drawOctPath(ctx, cx, cy, r) {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = Math.PI / 8 + k * (Math.PI / 4);
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function getSharedEyeTexture(THREE, kind) {
    const key = 'eye_' + kind;
    if (TEX_CACHE[key]) return TEX_CACHE[key];
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 128;
    const c = cv.getContext('2d');
    const rg = c.createRadialGradient(64, 64, 6, 64, 64, 62);
    if (kind === 'dragon') {
      rg.addColorStop(0, '#fffce0');
      rg.addColorStop(0.28, '#ffbe18');
      rg.addColorStop(0.68, '#ea4c08');
      rg.addColorStop(0.92, '#4a0b04');
      rg.addColorStop(1, '#180402');
    } else {
      rg.addColorStop(0, '#f0fff8');
      rg.addColorStop(0.25, '#5efce8');
      rg.addColorStop(0.62, '#0ea58a');
      rg.addColorStop(0.88, '#3b1566');
      rg.addColorStop(1, '#090314');
    }
    c.fillStyle = rg;
    c.fillRect(0, 0, 128, 128);
    // Радиальные волокна радужки
    c.save(); c.translate(64, 64);
    for (let k = 0; k < 28; k++) {
      const a = (Math.PI * 2 * k) / 28;
      c.strokeStyle = kind === 'dragon' ? 'rgba(255,240,140,0.28)' : 'rgba(210,255,248,0.26)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      c.lineTo(Math.cos(a) * 56, Math.sin(a) * 56);
      c.stroke();
    }
    // Вертикальный хищный зрачок
    c.fillStyle = '#070308';
    c.beginPath();
    c.moveTo(0, -44);
    c.quadraticCurveTo(13, 0, 0, 44);
    c.quadraticCurveTo(-13, 0, 0, -44);
    c.closePath();
    c.fill();
    // Блик роговицы
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.ellipse(-14, -18, 8, 5, -0.4, 0, Math.PI * 2); c.fill();
    c.restore();
    const tex = makeTex(THREE, cv, true, false, 4);
    TEX_CACHE[key] = tex;
    return tex;
  }

  function getStarSprite(THREE) {
    if (TEX_CACHE._starSpr) return TEX_CACHE._starSpr;
    const cv = document.createElement('canvas');
    cv.width = 96; cv.height = 96;
    const c = cv.getContext('2d');
    const rg = c.createRadialGradient(48, 48, 0, 48, 48, 44);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.22, 'rgba(255,255,255,0.78)');
    rg.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.fillRect(0, 0, 96, 96);
    c.save(); c.translate(48, 48);
    for (let k = 0; k < 2; k++) {
      c.rotate(k * Math.PI / 2);
      const lg = c.createLinearGradient(-44, 0, 44, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = lg;
      c.beginPath(); c.ellipse(0, 0, 44, 3.2, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    const tex = makeTex(THREE, cv, true, false, 4);
    TEX_CACHE._starSpr = tex;
    return tex;
  }

  function getTrayTexturesHD(THREE, trayId, eng) {
    if (TEX_CACHE[trayId]) return TEX_CACHE[trayId];
    const aniso = getAniso(eng);
    const rnd = makeRng('hd_tray_' + trayId);

    const fCv = document.createElement('canvas'); fCv.width = 768; fCv.height = 768;
    const fc = fCv.getContext('2d');
    const fbCv = document.createElement('canvas'); fbCv.width = 512; fbCv.height = 512;
    const fbc = fbCv.getContext('2d');
    fbc.fillStyle = '#808080'; fbc.fillRect(0, 0, 512, 512);
    const feCv = document.createElement('canvas'); feCv.width = 512; feCv.height = 512;
    const fec = feCv.getContext('2d');
    fec.fillStyle = '#000000'; fec.fillRect(0, 0, 512, 512);
    let hasFloorEm = false;

    const wCv = document.createElement('canvas'); wCv.width = 512; wCv.height = 256;
    const wc = wCv.getContext('2d');
    const wbCv = document.createElement('canvas'); wbCv.width = 512; wbCv.height = 256;
    const wbc = wbCv.getContext('2d');
    wbc.fillStyle = '#808080'; wbc.fillRect(0, 0, 512, 256);
    const weCv = document.createElement('canvas'); weCv.width = 512; weCv.height = 256;
    const wec = weCv.getContext('2d');
    wec.fillStyle = '#000000'; wec.fillRect(0, 0, 512, 256);
    let hasWallEm = false;

    const patBump = fbc.createPattern(getNoiseTile('bump'), 'repeat');
    const patStone = fc.createPattern(getNoiseTile('stone'), 'repeat');
    const patPebble = fc.createPattern(getNoiseTile('pebble'), 'repeat');

    if (trayId === 'travel_leather') {
      // Насыщенная седельная кожа с патиной по краям
      const g = fc.createRadialGradient(384, 384, 20, 384, 384, 415);
      g.addColorStop(0, '#784626');
      g.addColorStop(0.48, '#5a3118');
      g.addColorStop(0.80, '#3a1d0d');
      g.addColorStop(1, '#1d0d05');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patPebble; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      // Лёгкие походные потёртости и тиснение карты
      for (let i = 0; i < 24; i++) {
        const x1 = 110 + rnd() * 548, y1 = 110 + rnd() * 548;
        const a = rnd() * Math.PI * 2, len = 18 + rnd() * 55;
        fc.strokeStyle = i % 2 === 0 ? 'rgba(185,126,78,0.09)' : 'rgba(18,7,2,0.16)';
        fc.lineWidth = 1.2 + rnd() * 1.4;
        fc.beginPath(); fc.moveTo(x1, y1); fc.lineTo(x1 + Math.cos(a) * len, y1 + Math.sin(a) * len); fc.stroke();
      }

      // Глубоко тисненая 16-лучевая Роза Ветров с бронзово-золотым рельефом
      fc.save(); fc.translate(384, 384);
      fbc.save(); fbc.translate(256, 256); fbc.scale(512 / 768, 512 / 768);

      // Румбовые линии картографа
      fc.strokeStyle = 'rgba(218,170,108,0.16)'; fc.lineWidth = 1.1;
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16;
        fc.beginPath(); fc.moveTo(Math.cos(a) * 192, Math.sin(a) * 192); fc.lineTo(Math.cos(a) * 308, Math.sin(a) * 308); fc.stroke();
      }
      // Концентрические тисненые кольца
      [226, 214, 190, 182].forEach((r, idx) => {
        fc.strokeStyle = idx % 2 === 0 ? 'rgba(20,8,2,0.72)' : 'rgba(228,184,118,0.48)';
        fc.lineWidth = idx === 0 ? 4.5 : (idx === 1 ? 2.4 : 1.8);
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fbc.strokeStyle = idx % 2 === 0 ? '#242424' : '#e4e4e4';
        fbc.lineWidth = idx === 0 ? 5.5 : 2.8;
        fbc.beginPath(); fbc.arc(0, 0, r, 0, Math.PI * 2); fbc.stroke();
      });
      // Деления шкалы компаса (72 риски)
      for (let k = 0; k < 72; k++) {
        const a = (Math.PI * 2 * k) / 72;
        const r0 = k % 6 === 0 ? 190 : 200;
        fc.strokeStyle = k % 6 === 0 ? 'rgba(242,202,134,0.58)' : 'rgba(210,164,104,0.28)';
        fc.lineWidth = k % 6 === 0 ? 2.2 : 1.1;
        fc.beginPath(); fc.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); fc.lineTo(Math.cos(a) * 213, Math.sin(a) * 213); fc.stroke();
      }
      // 16 граненых лучей (двухцветное тиснение: светлая и теневая половина каждого луча!)
      for (let pass = 0; pass < 2; pass++) {
        const count = pass === 0 ? 8 : 8;
        const offset = pass === 0 ? Math.PI / 8 : 0;
        for (let k = 0; k < count; k++) {
          const a = offset + (Math.PI * 2 * k) / count;
          const len = pass === 0 ? 118 : (k % 2 === 0 ? 182 : 142);
          const wAng = pass === 0 ? 0.14 : (k % 2 === 0 ? 0.21 : 0.17);
          const baseR = pass === 0 ? 28 : 42;
          // Светлая грань
          fc.fillStyle = pass === 1 && k % 2 === 0 ? 'rgba(232,188,120,0.44)' : 'rgba(196,144,86,0.28)';
          fc.beginPath();
          fc.moveTo(0, 0);
          fc.lineTo(Math.cos(a - wAng) * baseR, Math.sin(a - wAng) * baseR);
          fc.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          fc.closePath(); fc.fill();
          // Тёмная грань
          fc.fillStyle = 'rgba(26,11,4,0.58)';
          fc.beginPath();
          fc.moveTo(0, 0);
          fc.lineTo(Math.cos(a + wAng) * baseR, Math.sin(a + wAng) * baseR);
          fc.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          fc.closePath(); fc.fill();
          // Контур
          fc.strokeStyle = 'rgba(240,198,132,0.55)'; fc.lineWidth = 1.4;
          fc.beginPath();
          fc.moveTo(Math.cos(a - wAng) * baseR, Math.sin(a - wAng) * baseR);
          fc.lineTo(Math.cos(a) * len, Math.sin(a) * len);
          fc.lineTo(Math.cos(a + wAng) * baseR, Math.sin(a + wAng) * baseR);
          fc.stroke();

          fbc.strokeStyle = '#ececec'; fbc.lineWidth = 3.2;
          fbc.beginPath(); fbc.moveTo(0, 0); fbc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fbc.stroke();
        }
      }
      // Центральный бронзовый медальон
      fc.fillStyle = '#33190b'; fc.beginPath(); fc.arc(0, 0, 24, 0, Math.PI * 2); fc.fill();
      fc.strokeStyle = '#dfb068'; fc.lineWidth = 3.2; fc.stroke();
      fc.fillStyle = '#e5bc78'; fc.beginPath(); fc.arc(0, 0, 9, 0, Math.PI * 2); fc.fill();

      // Стороны света N E S W
      fc.font = 'bold 26px Georgia, serif';
      fc.textAlign = 'center'; fc.textBaseline = 'middle';
      [['N', 0, -252], ['S', 0, 252], ['E', 252, 0], ['W', -252, 0]].forEach(([ch, lx, ly]) => {
        fc.fillStyle = 'rgba(18,7,2,0.72)'; fc.fillText(ch, lx + 2, ly + 2);
        fc.fillStyle = 'rgba(242,202,138,0.74)'; fc.fillText(ch, lx, ly);
      });
      fc.restore(); fbc.restore();

      // Двойная декоративная канавка и вощёная строчка по восьмиугольному краю
      drawOctPath(fc, 384, 384, 344);
      fc.strokeStyle = 'rgba(14,5,1,0.78)'; fc.lineWidth = 6.5; fc.stroke();
      drawOctPath(fbc, 256, 256, 229);
      fbc.strokeStyle = '#202020'; fbc.lineWidth = 5.0; fbc.stroke();

      [332, 316].forEach((rr, idx) => {
        fc.save(); fc.setLineDash(idx === 0 ? [11, 7] : [7, 7]);
        drawOctPath(fc, 384, 384, rr);
        fc.strokeStyle = idx === 0 ? 'rgba(245,214,166,0.88)' : 'rgba(220,178,120,0.42)';
        fc.lineWidth = idx === 0 ? 3.2 : 1.6;
        fc.stroke(); fc.restore();
        fbc.save(); fbc.setLineDash([8, 5]);
        drawOctPath(fbc, 256, 256, rr * (512 / 768));
        fbc.strokeStyle = '#ffffff'; fbc.lineWidth = idx === 0 ? 3.2 : 1.8;
        fbc.stroke(); fbc.restore();
      });

      // Текстура кожаных стенок с двумя рядами прошивки и тисненым швом
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#5a331a'); wg.addColorStop(0.35, '#422310'); wg.addColorStop(0.75, '#2d1609'); wg.addColorStop(1, '#1a0c04');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('pebble'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);

      // Канавки и строчка на бортах
      [34, 222].forEach(yy => {
        wc.strokeStyle = 'rgba(12,4,0,0.75)'; wc.lineWidth = 5;
        wc.beginPath(); wc.moveTo(0, yy); wc.lineTo(512, yy); wc.stroke();
        wc.save(); wc.setLineDash([12, 7]); wc.strokeStyle = 'rgba(245,214,166,0.84)'; wc.lineWidth = 2.6;
        wc.beginPath(); wc.moveTo(0, yy); wc.lineTo(512, yy); wc.stroke(); wc.restore();
        wbc.save(); wbc.setLineDash([12, 7]); wbc.strokeStyle = '#ffffff'; wbc.lineWidth = 3.2;
        wbc.beginPath(); wbc.moveTo(0, yy); wbc.lineTo(512, yy); wbc.stroke(); wbc.restore();
      });

    } else if (trayId === 'marble_temple') {
      // Белый каррарский мрамор с натуральными серо-золотыми прожилками и греческим меандром
      const g = fc.createRadialGradient(384, 384, 24, 384, 384, 425);
      g.addColorStop(0, '#faf8f2');
      g.addColorStop(0.55, '#e8e2d5');
      g.addColorStop(0.88, '#cbc2b2');
      g.addColorStop(1, '#a89f8f');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);

      // Облачные полупрозрачные разводы каррарского мрамора
      for (let i = 0; i < 18; i++) {
        const x = rnd() * 768, y = rnd() * 768, r = 60 + rnd() * 140;
        const mg = fc.createRadialGradient(x, y, 4, x, y, r);
        mg.addColorStop(0, i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(135,126,114,0.10)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        fc.fillStyle = mg; fc.beginPath(); fc.arc(x, y, r, 0, Math.PI * 2); fc.fill();
      }
      // Органические ветвящиеся мраморные и золотые жилы
      for (let v = 0; v < 34; v++) {
        let px = rnd() * 768, py = rnd() * 768;
        const isGold = v % 5 === 0;
        const angBase = 0.55 + (rnd() - 0.5) * 0.7;
        fc.strokeStyle = isGold ? 'rgba(212,168,68,0.44)' : 'rgba(104,98,90,0.20)';
        fc.lineWidth = isGold ? 1.8 : (0.9 + rnd() * 2.4);
        fc.beginPath(); fc.moveTo(px, py);
        for (let st = 0; st < 8; st++) {
          const a = angBase + (rnd() - 0.5) * 0.95;
          const len = 32 + rnd() * 68;
          px += Math.cos(a) * len; py += Math.sin(a) * len;
          fc.lineTo(px, py);
        }
        fc.stroke();
      }

      // Инкрустация золотым меандром и солнечной мозаикой
      drawOctPath(fc, 384, 384, 342);
      fc.strokeStyle = '#b9892c'; fc.lineWidth = 10; fc.stroke();
      drawOctPath(fc, 384, 384, 342);
      fc.strokeStyle = '#fae084'; fc.lineWidth = 4; fc.stroke();
      drawOctPath(fc, 384, 384, 314);
      fc.strokeStyle = '#c89a3c'; fc.lineWidth = 3.5; fc.stroke();
      drawOctPath(fbc, 256, 256, 228);
      fbc.strokeStyle = '#262626'; fbc.lineWidth = 7; fbc.stroke();

      // Декоративные золотые зубцы (греческий бордюр) между кольцами
      fc.save(); fc.translate(384, 384);
      for (let k = 0; k < 48; k++) {
        const a = (Math.PI * 2 * k) / 48;
        const rIn = 186, rOut = 216;
        fc.strokeStyle = k % 2 === 0 ? '#c89b3c' : 'rgba(164,122,42,0.65)';
        fc.lineWidth = 2.6;
        fc.beginPath();
        fc.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        fc.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        fc.stroke();
      }
      // Концентрические золотые кольца и тёмно-изумрудное мозаичное кольцо
      fc.strokeStyle = 'rgba(26,64,52,0.34)'; fc.lineWidth = 26;
      fc.beginPath(); fc.arc(0, 0, 201, 0, Math.PI * 2); fc.stroke();
      [216, 186, 146].forEach((r, idx) => {
        fc.strokeStyle = idx < 2 ? '#d4a644' : 'rgba(212,166,68,0.65)';
        fc.lineWidth = idx === 0 ? 4.5 : 2.8;
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fbc.strokeStyle = '#383838'; fbc.lineWidth = 3.5;
        fbc.beginPath(); fbc.arc(256, 256, r * (512 / 768), 0, Math.PI * 2); fbc.stroke();
      });
      // Центральная 16-лучевая классическая розетка
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16;
        const len = k % 2 === 0 ? 132 : 88;
        fc.fillStyle = k % 2 === 0 ? 'rgba(214,168,66,0.42)' : 'rgba(214,168,66,0.22)';
        fc.beginPath();
        fc.moveTo(0, 0);
        fc.lineTo(Math.cos(a - 0.09) * 32, Math.sin(a - 0.09) * 32);
        fc.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        fc.lineTo(Math.cos(a + 0.09) * 32, Math.sin(a + 0.09) * 32);
        fc.closePath(); fc.fill();
        fc.strokeStyle = '#c89b3c'; fc.lineWidth = 1.5; fc.stroke();
      }
      fc.fillStyle = '#e5bf62'; fc.beginPath(); fc.arc(0, 0, 22, 0, Math.PI * 2); fc.fill();
      fc.strokeStyle = '#8a621c'; fc.lineWidth = 2.5; fc.stroke();
      fc.restore();

      // Мраморные стены с рельефными панелями и золотым фризом
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#f7f4ec'); wg.addColorStop(0.5, '#dfd9cb'); wg.addColorStop(1, '#b8b0a0');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      for (let v = 0; v < 18; v++) {
        wc.strokeStyle = v % 4 === 0 ? 'rgba(210,166,68,0.34)' : 'rgba(95,88,80,0.18)';
        wc.lineWidth = 1.6;
        wc.beginPath();
        wc.moveTo(rnd() * 512, 0);
        wc.bezierCurveTo(rnd() * 512, 85, rnd() * 512, 170, rnd() * 512, 256);
        wc.stroke();
      }
      // Золотой греческий меандр по верху стены
      wc.fillStyle = '#c89b3c'; wc.fillRect(0, 18, 512, 6); wc.fillRect(0, 44, 512, 4);
      wc.strokeStyle = '#b48224'; wc.lineWidth = 3;
      for (let x = 8; x < 512; x += 28) {
        wc.strokeRect(x, 26, 16, 16);
      }
      wbc.fillStyle = '#ffffff'; wbc.fillRect(0, 18, 512, 28);

    } else if (trayId === 'frozen_lake') {
      hasFloorEm = true;
      // Глубокий ледниковый градиент (подлёдная бездна -> бирюзовый лёд -> иней к краям)
      const g = fc.createRadialGradient(384, 384, 18, 384, 384, 420);
      g.addColorStop(0, '#092d4a');
      g.addColorStop(0.38, '#10496e');
      g.addColorStop(0.72, '#1d6c92');
      g.addColorStop(0.92, '#7fd6f0');
      g.addColorStop(1, '#d8f6ff');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);

      const eg = fec.createRadialGradient(256, 256, 10, 256, 256, 238);
      eg.addColorStop(0, 'rgba(18,165,220,0.34)');
      eg.addColorStop(0.58, 'rgba(34,211,238,0.22)');
      eg.addColorStop(1, 'rgba(186,245,255,0.38)');
      fec.fillStyle = eg; fec.fillRect(0, 0, 512, 512);

      // Замёрзшие пузырьки воздуха на разной глубине
      for (let b = 0; b < 95; b++) {
        const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * 310;
        const bx = 384 + Math.cos(ang) * rad, by = 384 + Math.sin(ang) * rad;
        const br = 1.6 + rnd() * 5.2;
        fc.fillStyle = `rgba(210,248,255,${0.12 + rnd() * 0.30})`;
        fc.beginPath(); fc.arc(bx, by, br, 0, Math.PI * 2); fc.fill();
      }
      // Глубокие разветвлённые трещины льда (двойной проход: тёмная глубина + яркий скол)
      for (let k = 0; k < 28; k++) {
        let px = 384 + (rnd() - 0.5) * 460, py = 384 + (rnd() - 0.5) * 460;
        const ang = rnd() * Math.PI * 2;
        const pts = [[px, py]];
        for (let st = 0; st < 5; st++) {
          const len = 30 + rnd() * 64;
          const a2 = ang + (rnd() - 0.5) * 0.85;
          px += Math.cos(a2) * len; py += Math.sin(a2) * len;
          pts.push([px, py]);
        }
        const trace = (ctx2, sc) => {
          ctx2.beginPath();
          pts.forEach((p, idx) => idx === 0 ? ctx2.moveTo(p[0] * sc, p[1] * sc) : ctx2.lineTo(p[0] * sc, p[1] * sc));
          ctx2.stroke();
        };
        fc.strokeStyle = 'rgba(4,24,44,0.58)'; fc.lineWidth = 4.2; trace(fc, 1);
        fc.strokeStyle = 'rgba(232,252,255,0.88)'; fc.lineWidth = 1.6; trace(fc, 1);
        fbc.strokeStyle = '#141414'; fbc.lineWidth = 3.2; trace(fbc, 512 / 768);
        fec.strokeStyle = 'rgba(130,238,255,0.68)'; fec.lineWidth = 2.0; trace(fec, 512 / 768);
      }
      // Снежная изморозь по краю восьмиугольника
      drawOctPath(fc, 384, 384, 338);
      fc.strokeStyle = 'rgba(224,250,255,0.82)'; fc.lineWidth = 14; fc.stroke();
      drawOctPath(fc, 384, 384, 326);
      fc.strokeStyle = 'rgba(125,211,252,0.65)'; fc.lineWidth = 3; fc.stroke();

      // Морозный сланец с наледью и инеем для бортов
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#c8f0ff'); wg.addColorStop(0.18, '#5582a0'); wg.addColorStop(0.55, '#1d364d'); wg.addColorStop(1, '#0b1826');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      // Ледяные руны-трещины вдоль борта
      wc.strokeStyle = 'rgba(186,246,255,0.52)'; wc.lineWidth = 2.2;
      wec.strokeStyle = 'rgba(56,216,255,0.62)'; wec.lineWidth = 2.4;
      hasWallEm = true;
      for (let x = 24; x < 512; x += 64) {
        wc.beginPath(); wc.moveTo(x, 65); wc.lineTo(x + 14, 128); wc.lineTo(x - 6, 196); wc.stroke();
        wec.beginPath(); wec.moveTo(x, 65); wec.lineTo(x + 14, 128); wec.lineTo(x - 6, 196); wec.stroke();
      }

    } else if (trayId === 'star_chart') {
      hasFloorEm = true;
      // Глубокий ночной атлас с акварельными туманностями и золотой астролябией
      const g = fc.createRadialGradient(384, 384, 24, 384, 384, 425);
      g.addColorStop(0, '#18184d');
      g.addColorStop(0.50, '#0c0c2e');
      g.addColorStop(0.85, '#07061c');
      g.addColorStop(1, '#03030d');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);

      // Многослойные космические туманности
      const nebCols = ['rgba(124,58,237,0.24)', 'rgba(37,99,235,0.24)', 'rgba(14,165,233,0.16)', 'rgba(217,70,239,0.14)'];
      for (let n = 0; n < 11; n++) {
        const nx = 140 + rnd() * 488, ny = 140 + rnd() * 488, nr = 85 + rnd() * 145;
        const ng = fc.createRadialGradient(nx, ny, 4, nx, ny, nr);
        ng.addColorStop(0, nebCols[n % nebCols.length]);
        ng.addColorStop(1, 'rgba(0,0,0,0)');
        fc.fillStyle = ng; fc.beginPath(); fc.arc(nx, ny, nr, 0, Math.PI * 2); fc.fill();
      }

      // Точная золотая астролябия: градусные кольца, эклиптика, сектора зодиака
      fc.save(); fc.translate(384, 384);
      fec.save(); fec.translate(256, 256); fec.scale(512 / 768, 512 / 768);
      [334, 322, 286, 232, 168, 94].forEach((r, idx) => {
        const isGold = idx < 3 || idx === 5;
        fc.strokeStyle = isGold ? 'rgba(244,206,118,0.78)' : 'rgba(147,197,253,0.38)';
        fc.lineWidth = idx === 0 ? 3.8 : (idx === 2 ? 2.4 : 1.5);
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fec.strokeStyle = isGold ? 'rgba(244,200,104,0.58)' : 'rgba(96,165,250,0.35)';
        fec.lineWidth = idx === 0 ? 2.8 : 1.4;
        fec.beginPath(); fec.arc(0, 0, r, 0, Math.PI * 2); fec.stroke();
      });
      // Смещённый круг эклиптики
      fc.strokeStyle = 'rgba(250,218,136,0.58)'; fc.lineWidth = 2.0;
      fc.beginPath(); fc.arc(38, -26, 224, 0, Math.PI * 2); fc.stroke();
      fec.strokeStyle = 'rgba(250,204,104,0.42)'; fec.lineWidth = 1.6;
      fec.beginPath(); fec.arc(38, -26, 224, 0, Math.PI * 2); fec.stroke();

      // 72 градусных штриха + 12 секторов зодиака + золотые созвездия
      for (let k = 0; k < 72; k++) {
        const a = (Math.PI * 2 * k) / 72;
        const isMaj = k % 6 === 0;
        const r0 = isMaj ? 286 : 308;
        fc.strokeStyle = isMaj ? 'rgba(248,214,130,0.75)' : 'rgba(232,196,118,0.34)';
        fc.lineWidth = isMaj ? 2.2 : 1.1;
        fc.beginPath(); fc.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); fc.lineTo(Math.cos(a) * 322, Math.sin(a) * 322); fc.stroke();
        if (isMaj) {
          // Зодиакальные звёзды в домах
          const aMid = a + Math.PI / 12;
          fc.fillStyle = '#fde68a';
          fc.beginPath(); fc.arc(Math.cos(aMid) * 304, Math.sin(aMid) * 304, 4.2, 0, Math.PI * 2); fc.fill();
          fec.fillStyle = '#fde047';
          fec.beginPath(); fec.arc(Math.cos(aMid) * 304, Math.sin(aMid) * 304, 4.5, 0, Math.PI * 2); fec.fill();
        }
      }
      // 4 аккуратных созвездия из звёзд и золотых нитей
      const constels = [
        [[-145, -95], [-102, -134], [-55, -112], [-28, -158], [18, -138]],
        [[82, -88], [136, -62], [158, -8], [116, 44], [74, 18]],
        [[-158, 42], [-116, 86], [-64, 72], [-42, 128], [-98, 146]],
        [[36, 98], [88, 126], [138, 92], [112, 152]]
      ];
      constels.forEach(pts => {
        fc.strokeStyle = 'rgba(196,181,253,0.58)'; fc.lineWidth = 1.6;
        fec.strokeStyle = 'rgba(167,139,250,0.42)'; fec.lineWidth = 1.4;
        fc.beginPath(); fec.beginPath();
        pts.forEach((p, idx) => idx === 0 ? (fc.moveTo(p[0], p[1]), fec.moveTo(p[0], p[1])) : (fc.lineTo(p[0], p[1]), fec.lineTo(p[0], p[1])));
        fc.stroke(); fec.stroke();
        pts.forEach(([sx, sy]) => {
          fc.fillStyle = '#ffffff'; fc.beginPath(); fc.arc(sx, sy, 3.6, 0, Math.PI * 2); fc.fill();
          fec.fillStyle = '#fde68a'; fec.beginPath(); fec.arc(sx, sy, 4.4, 0, Math.PI * 2); fec.fill();
          fc.strokeStyle = 'rgba(255,250,210,0.85)'; fc.lineWidth = 1.2;
          fc.beginPath(); fc.moveTo(sx - 9, sy); fc.lineTo(sx + 9, sy); fc.moveTo(sx, sy - 9); fc.lineTo(sx, sy + 9); fc.stroke();
        });
      });
      // Звёздная пыль
      for (let i = 0; i < 160; i++) {
        const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * 324;
        const sx = Math.cos(ang) * rad, sy = Math.sin(ang) * rad, sr = 0.8 + rnd() * 2.1;
        const col = i % 5 === 0 ? '#fde68a' : (i % 7 === 0 ? '#93c5fd' : '#ffffff');
        fc.fillStyle = col; fc.beginPath(); fc.arc(sx, sy, sr, 0, Math.PI * 2); fc.fill();
        if (sr > 1.8) { fec.fillStyle = col; fec.beginPath(); fec.arc(sx, sy, sr, 0, Math.PI * 2); fec.fill(); }
      }
      fc.restore(); fec.restore();

      // Обсерваторные тёмно-синие лакированные борта с золотой окантовкой и фазами Луны
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#1c234d'); wg.addColorStop(0.5, '#0e1330'); wg.addColorStop(1, '#060816');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = '#d9b25a'; wc.fillRect(0, 24, 512, 5); wc.fillRect(0, 226, 512, 5);
      hasWallEm = true;
      wec.fillStyle = 'rgba(245,204,104,0.45)'; wec.fillRect(0, 24, 512, 4); wec.fillRect(0, 226, 512, 4);
      // Рисуем фазы луны и звёздочки на стене
      for (let m = 0; m < 4; m++) {
        const mx = 64 + m * 128, my = 128;
        wc.strokeStyle = 'rgba(238,200,112,0.75)'; wc.lineWidth = 2.4;
        wc.beginPath(); wc.arc(mx, my, 24, 0, Math.PI * 2); wc.stroke();
        wc.fillStyle = '#f5d478';
        wc.beginPath(); wc.arc(mx, my, 17, 0, Math.PI * 2); wc.fill();
        if (m !== 2) {
          wc.fillStyle = '#0e1330';
          wc.beginPath(); wc.arc(mx + (m === 0 ? 7 : -7), my, 15, 0, Math.PI * 2); wc.fill();
        }
        wec.fillStyle = 'rgba(253,224,71,0.52)';
        wec.beginPath(); wec.arc(mx, my, 14, 0, Math.PI * 2); wec.fill();
      }

    } else if (trayId === 'dragon_tower') {
      hasFloorEm = true;
      hasWallEm = true;
      // Вулканический базальт + расплавленная лава от пасти дракона
      const g = fc.createRadialGradient(384, 240, 20, 384, 384, 425);
      g.addColorStop(0, '#36160e');
      g.addColorStop(0.45, '#1d1211');
      g.addColorStop(0.82, '#120b0b');
      g.addColorStop(1, '#090606');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patStone; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      // Жар под пастью дракона (верхняя часть текстуры соответствует -Z / северу!)
      const mg = fec.createRadialGradient(256, 86, 10, 256, 140, 170);
      mg.addColorStop(0, 'rgba(255,140,28,0.85)');
      mg.addColorStop(0.45, 'rgba(234,64,12,0.36)');
      mg.addColorStop(1, 'rgba(0,0,0,0)');
      fec.fillStyle = mg; fec.fillRect(0, 0, 512, 512);

      // Разветвлённые трещины магмы по базальтовым плитам
      for (let k = 0; k < 18; k++) {
        let px = 384 + (rnd() - 0.5) * 320, py = 120 + rnd() * 340;
        const ang = Math.PI * 0.5 + (rnd() - 0.5) * 2.2;
        const pts = [[px, py]];
        for (let st = 0; st < 5; st++) {
          const a2 = ang + (rnd() - 0.5) * 0.92, len = 32 + rnd() * 58;
          px += Math.cos(a2) * len; py += Math.sin(a2) * len;
          pts.push([px, py]);
        }
        const drawPts = (ctx2, sc) => {
          ctx2.beginPath();
          pts.forEach((p, idx) => idx === 0 ? ctx2.moveTo(p[0] * sc, p[1] * sc) : ctx2.lineTo(p[0] * sc, p[1] * sc));
          ctx2.stroke();
        };
        fc.lineCap = 'round'; fbc.lineCap = 'round'; fec.lineCap = 'round';
        fc.strokeStyle = '#7c1808'; fc.lineWidth = 9.0; drawPts(fc, 1);
        fc.strokeStyle = '#ea580c'; fc.lineWidth = 4.6; drawPts(fc, 1);
        fc.strokeStyle = '#fef08a'; fc.lineWidth = 1.8; drawPts(fc, 1);
        fbc.strokeStyle = '#101010'; fbc.lineWidth = 6.5; drawPts(fbc, 512 / 768);
        fec.strokeStyle = '#ff4808'; fec.lineWidth = 5.6; drawPts(fec, 512 / 768);
        fec.strokeStyle = '#fff08a'; fec.lineWidth = 2.0; drawPts(fec, 512 / 768);
      }
      drawOctPath(fc, 384, 384, 336);
      fc.strokeStyle = 'rgba(234,88,12,0.75)'; fc.lineWidth = 5.5; fc.stroke();
      drawOctPath(fec, 256, 256, 224);
      fec.strokeStyle = 'rgba(255,98,20,0.78)'; fec.lineWidth = 4.2; fec.stroke();

      // Каменная обсидиановая кладка с раскалёнными швами для башни и стен
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#302221'); wg.addColorStop(0.5, '#1e1515'); wg.addColorStop(1, '#100a0a');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      // Кирпичи/блоки тёмной крепости + редкие светящиеся лавовые жилы
      const rows = 4, rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        wc.strokeStyle = 'rgba(5,2,2,0.88)'; wc.lineWidth = 4;
        wc.beginPath(); wc.moveTo(0, y0); wc.lineTo(512, y0); wc.stroke();
        wbc.strokeStyle = '#141414'; wbc.lineWidth = 5;
        wbc.beginPath(); wbc.moveTo(0, y0); wbc.lineTo(512, y0); wbc.stroke();
        const off = (r % 2) * 44;
        for (let x = off; x < 512; x += 88) {
          wc.beginPath(); wc.moveTo(x, y0); wc.lineTo(x, y0 + rowH); wc.stroke();
          wbc.beginPath(); wbc.moveTo(x, y0); wbc.lineTo(x, y0 + rowH); wbc.stroke();
          // Едва заметный верхний скос камня
          wc.fillStyle = 'rgba(130,96,86,0.08)'; wc.fillRect(x + 3, y0 + 3, 82, 5);
        }
      }
      // Тонкие раскалённые лавовые жилы в кладке
      wec.strokeStyle = 'rgba(255,78,12,0.52)'; wec.lineWidth = 2.4;
      for (let k = 0; k < 5; k++) {
        const x0 = 40 + k * 98;
        wec.beginPath(); wec.moveTo(x0, 256); wec.lineTo(x0 + 18, 170); wec.lineTo(x0 - 12, 92); wec.lineTo(x0 + 8, 22); wec.stroke();
      }

    } else if (trayId === 'cthulhu_tower') {
      hasFloorEm = true;
      hasWallEm = true;
      // Мокрый затопленный базальт Р'льеха с биолюминесцентными рунами и Знаком Древних
      const g = fc.createRadialGradient(384, 340, 24, 384, 384, 425);
      g.addColorStop(0, '#133b3e');
      g.addColorStop(0.50, '#0a212a');
      g.addColorStop(0.85, '#06121a');
      g.addColorStop(1, '#03080e');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patStone; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      // Неевклидовы резные каменные круги, пентаграмма Р'льеха и сияющие глифы
      fc.save(); fc.translate(384, 384);
      fec.save(); fec.translate(256, 256); fec.scale(512 / 768, 512 / 768);
      fbc.save(); fbc.translate(256, 256); fbc.scale(512 / 768, 512 / 768);

      [330, 286, 214, 134].forEach((r, idx) => {
        const col = idx === 1 ? 'rgba(168,85,247,0.72)' : 'rgba(45,212,191,0.78)';
        fc.strokeStyle = 'rgba(2,10,14,0.85)'; fc.lineWidth = idx === 0 ? 11 : 7;
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fc.strokeStyle = col; fc.lineWidth = idx === 0 ? 4.4 : 2.6;
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fec.strokeStyle = col; fec.lineWidth = idx === 0 ? 4.2 : 2.6;
        fec.beginPath(); fec.arc(0, 0, r, 0, Math.PI * 2); fec.stroke();
        fbc.strokeStyle = '#141414'; fbc.lineWidth = 8;
        fbc.beginPath(); fbc.arc(0, 0, r, 0, Math.PI * 2); fbc.stroke();
      });
      // Звезда Древних в центре (5-лучевой символ с глазом)
      const drawElderStar = (ctx2, col, lw) => {
        ctx2.strokeStyle = col; ctx2.lineWidth = lw;
        ctx2.beginPath();
        [0, 2, 4, 1, 3, 0].forEach((vi, i) => {
          const a = -Math.PI / 2 + (vi * Math.PI * 2) / 5;
          const x = Math.cos(a) * 198, y = Math.sin(a) * 198;
          if (i === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
        });
        ctx2.stroke();
      };
      drawElderStar(fc, 'rgba(3,12,18,0.88)', 9);
      drawElderStar(fc, 'rgba(45,212,191,0.78)', 3.2);
      drawElderStar(fec, 'rgba(45,212,191,0.86)', 3.6);
      drawElderStar(fbc, '#141414', 8);

      // 16 древних глифов между внешними кольцами
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16;
        const gx = Math.cos(a) * 308, gy = Math.sin(a) * 308;
        const drawGlyph = (ctx2, col, lw) => {
          ctx2.save(); ctx2.translate(gx, gy); ctx2.rotate(a + Math.PI / 2);
          ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.lineCap = 'round';
          ctx2.beginPath();
          ctx2.moveTo(0, -12); ctx2.lineTo(0, 12);
          ctx2.moveTo(-8, -4); ctx2.lineTo(0, -12); ctx2.lineTo(8, -4);
          if (k % 2 === 0) { ctx2.moveTo(-7, 6); ctx2.lineTo(7, 6); }
          else { ctx2.moveTo(-6, 10); ctx2.lineTo(6, 0); }
          ctx2.stroke(); ctx2.restore();
        };
        drawGlyph(fc, '#5eead4', 2.6);
        drawGlyph(fec, k % 3 === 0 ? '#c084fc' : '#2dd4bf', 2.8);
      }
      fc.restore(); fec.restore(); fbc.restore();

      // Циклопические морские блоки стен с водорослями, ракушками и рунами
      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#1e4247'); wg.addColorStop(0.5, '#10262e'); wg.addColorStop(1, '#071217');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      // Наклонные неевклидовы швы кладки + светящиеся бирюзовые глифы
      for (let r = 0; r < 3; r++) {
        const y0 = r * 86;
        wc.strokeStyle = 'rgba(3,10,14,0.86)'; wc.lineWidth = 5;
        wc.beginPath(); wc.moveTo(0, y0); wc.lineTo(512, y0 + (r % 2 === 0 ? 8 : -8)); wc.stroke();
        wbc.strokeStyle = '#121212'; wbc.lineWidth = 6;
        wbc.beginPath(); wbc.moveTo(0, y0); wbc.lineTo(512, y0 + (r % 2 === 0 ? 8 : -8)); wbc.stroke();
      }
      for (let x = 36; x < 512; x += 96) {
        wc.strokeStyle = 'rgba(3,10,14,0.82)'; wc.lineWidth = 4;
        wc.beginPath(); wc.moveTo(x, 0); wc.lineTo(x + 14, 256); wc.stroke();
        // Светящийся вертикальный иероглиф
        wec.strokeStyle = x % 192 === 36 ? 'rgba(168,85,247,0.68)' : 'rgba(45,212,191,0.72)';
        wec.lineWidth = 2.6;
        wec.beginPath();
        wec.moveTo(x + 48, 52); wec.lineTo(x + 48, 204);
        wec.moveTo(x + 34, 88); wec.lineTo(x + 62, 114);
        wec.moveTo(x + 62, 152); wec.lineTo(x + 34, 178);
        wec.stroke();
      }
    }

    const res = {
      floorMap: makeTex(THREE, fCv, true, false, aniso),
      floorBump: makeTex(THREE, fbCv, false, false, aniso),
      floorEm: hasFloorEm ? makeTex(THREE, feCv, true, false, aniso) : null,
      wallMap: makeTex(THREE, wCv, true, true, aniso),
      wallBump: makeTex(THREE, wbCv, false, true, aniso),
      wallEm: hasWallEm ? makeTex(THREE, weCv, true, true, aniso) : null
    };
    TEX_CACHE[trayId] = res;
    return res;
  }

  // ================================================================
  // 2. СКУЛЬПТУРНЫЕ 3D-ГЕОМЕТРИИ (КЭШИРОВАНЫ НАВСЕГДА!)
  // ================================================================
  function getSharedGeom(THREE, key, builderFn) {
    if (GEOM_CACHE[key]) return GEOM_CACHE[key];
    const g = builderFn();
    GEOM_CACHE[key] = g;
    return g;
  }

  // Профилированная трубка с органическим рельефом (рога с кольцами, щупальца с мышцами, кости крыла)
  function createSculptedTube(THREE, pts, segs, baseRadius, radialSegs, profileFn) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, segs, baseRadius, radialSegs, false);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.min(1, Math.max(0, uv.getX(i)));
      const v = uv.getY(i);
      const cp = curve.getPoint(u);
      const dx = pos.getX(i) - cp.x;
      const dy = pos.getY(i) - cp.y;
      const dz = pos.getZ(i) - cp.z;
      const sc = profileFn(u, v * Math.PI * 2, cp);
      if (typeof sc === 'number') {
        pos.setXYZ(i, cp.x + dx * sc, cp.y + dy * sc, cp.z + dz * sc);
      } else {
        pos.setXYZ(i, cp.x + dx * sc.sx, cp.y + dy * sc.sy, cp.z + dz * sc.sz);
      }
    }
    g.computeVertexNormals();
    return { geom: g, curve };
  }

  // Настоящая изогнутая перепонка крыла между костяными лучами со скаллопированным (вырезным) нижним краем
  function createWingMembraneGeo(THREE, curves, stepsU, stepsV, sag) {
    const positions = [];
    const uvs = [];
    const indices = [];
    let vertOffset = 0;
    for (let b = 0; b < curves.length - 1; b++) {
      const cA = curves[b], cB = curves[b + 1];
      for (let iu = 0; iu <= stepsU; iu++) {
        const u = iu / stepsU;
        const pA = cA.getPoint(u);
        const pB = cB.getPoint(u);
        for (let iv = 0; iv <= stepsV; iv++) {
          const v = iv / stepsV;
          // Дуга выреза перепонки на внешнем крае (при u -> 1 провисает внутрь)
          const scallop = Math.sin(v * Math.PI) * Math.pow(u, 2.2) * sag;
          const archZ = -Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.14;
          const x = pA.x + (pB.x - pA.x) * v;
          const y = pA.y + (pB.y - pA.y) * v - scallop;
          const z = pA.z + (pB.z - pA.z) * v + archZ;
          positions.push(x, y, z);
          uvs.push(u, (b + v) / (curves.length - 1));
        }
      }
      const row = stepsV + 1;
      for (let iu = 0; iu < stepsU; iu++) {
        for (let iv = 0; iv < stepsV; iv++) {
          const a = vertOffset + iu * row + iv;
          const b1 = a + 1;
          const c1 = a + row;
          const d1 = c1 + 1;
          indices.push(a, c1, b1, b1, c1, d1);
        }
      }
      vertOffset += (stepsU + 1) * (stepsV + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // Лофт-скульптинг головы дракона (многосегментный анатомический череп + заострённая морда + скулы!)
  function createLoftedOrganicGeo(THREE, stations, radialSegs) {
    // stations: [{ z, cy, rx, ry, topSharp, botFlat, pinchTop }]
    const positions = [];
    const uvs = [];
    const indices = [];
    const nS = stations.length;
    for (let s = 0; s < nS; s++) {
      const st = stations[s];
      const u = s / (nS - 1);
      for (let r = 0; r <= radialSegs; r++) {
        const v = r / radialSegs;
        const th = v * Math.PI * 2;
        let cx = Math.cos(th);
        let sy = Math.sin(th);
        // Формируем хищный гребень сверху и плоское нёбо/челюсть снизу
        if (sy > 0 && st.topSharp) {
          cx *= (1.0 - Math.pow(sy, 1.5) * st.topSharp);
        }
        if (sy < 0 && st.botFlat) {
          sy *= (1.0 - st.botFlat);
        }
        const px = cx * st.rx;
        const py = st.cy + sy * st.ry;
        positions.push(px, py, st.z);
        uvs.push(u, v);
      }
    }
    const stride = radialSegs + 1;
    for (let s = 0; s < nS - 1; s++) {
      for (let r = 0; r < radialSegs; r++) {
        const a = s * stride + r;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  // Скульптурная каннелюрованная античная колонна (16 вертикальных желобков!)
  function createFlutedColumnGeo(THREE, rTop, rBot, height, flutes) {
    const radSeg = flutes * 3;
    const g = new THREE.CylinderGeometry(rTop, rBot, height, radSeg, 1, false);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.01) continue;
      const ang = Math.atan2(z, x);
      const yFade = 1.0 - Math.pow(Math.abs(y) / (height * 0.5), 6.0);
      const flute = Math.max(0, Math.cos(ang * flutes)) * 0.016 * yFade;
      const nr = r - flute;
      pos.setX(i, (x / r) * nr);
      pos.setZ(i, (z / r) * nr);
    }
    g.computeVertexNormals();
    return g;
  }

  // Шестигранный ледяной кристалл с острой огранённой вершиной
  function createIceCrystalGeo(THREE, rad, h) {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(rad * 1.08, h * 0.04),
      new THREE.Vector2(rad * 0.96, h * 0.66),
      new THREE.Vector2(rad * 0.72, h * 0.80),
      new THREE.Vector2(0.001, h)
    ];
    const g = new THREE.LatheGeometry(pts, 6);
    g.computeVertexNormals();
    return g;
  }

  // Вогнутая биолюминесцентная присоска для щупалец Ктулху
  function createCuppedSuckerGeo(THREE) {
    const pts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.028, 0.012),
      new THREE.Vector2(0.056, 0.036),
      new THREE.Vector2(0.062, 0.054),
      new THREE.Vector2(0.042, 0.058),
      new THREE.Vector2(0.024, 0.038),
      new THREE.Vector2(0.001, 0.034)
    ];
    const g = new THREE.LatheGeometry(pts, 10);
    g.computeVertexNormals();
    return g;
  }

  // Скульптурная голова Ктулху (ребристый купол осьминога + надбровные складки)
  function createCthulhuCraniumGeo(THREE) {
    const g = new THREE.SphereGeometry(0.76, 24, 18);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const yn = y / 0.76;
      const xn = x / 0.76;
      const zn = z / 0.76;
      // Вытягиваем купол вверх и чуть назад
      y *= 1.18;
      if (yn > 0.05) {
        z -= yn * 0.16;
        const rib = Math.cos(Math.atan2(z, x) * 6.0) * 0.055 * Math.sin(yn * Math.PI);
        const r = Math.hypot(x, z) || 0.001;
        x += (x / r) * rib;
        z += (z / r) * rib;
      }
      // Надбровные дуги спереди
      if (zn > 0.35 && yn > -0.15 && yn < 0.32) {
        const brow = Math.exp(-Math.pow((yn - 0.12) * 5.2, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.42) * 2.6, 2));
        z += brow * 0.18;
        y -= brow * 0.05;
      }
      // Впадины глазниц под бровями
      if (zn > 0.42 && yn < 0.05 && yn > -0.35) {
        const sock = Math.exp(-Math.pow((yn + 0.14) * 6.5, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.44) * 3.8, 2));
        z -= sock * 0.11;
      }
      // Сужение нижней части к бороде щупалец
      if (yn < -0.1) {
        const k = 1.0 + yn * 0.25;
        x *= k;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  // ================================================================
  // 3. КАСТОМНЫЕ GLSL-ШЕЙДЕРЫ ДЛЯ ГЛУБИНЫ, ОГНЯ, ПОРТАЛА И КОСМОСА
  // ================================================================
  const COMMON_VERT = `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const ICE_OVERLAY_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float mask = smoothstep(3.26, 2.95, octD);
      if (mask < 0.01) discard;
      float n1 = noise(p * 4.5 + vec2(uTime * 0.14, -uTime * 0.11));
      float n2 = noise(p * 8.2 - vec2(uTime * 0.18, uTime * 0.13));
      float caustic = pow(max(0.0001, 1.0 - abs(n1 - n2) * 3.8), 3.0);
      float glint = pow(max(0.0001, noise(p * 24.0 + vec2(uTime * 0.25, -uTime * 0.15))), 10.0);
      float rimFrost = smoothstep(0.58, 0.96, r) * 0.28;
      vec3 col = vec3(0.28, 0.85, 1.0) * caustic * 0.36 + vec3(0.86, 0.98, 1.0) * (glint * 0.85 + rimFrost);
      float a = clamp((caustic * 0.28 + glint * 0.52 + rimFrost) * mask, 0.0, 0.55);
      gl_FragColor = vec4(col, a);
    }
  `;

  const STAR_OVERLAY_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float mask = smoothstep(3.26, 2.95, octD);
      if (mask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float ang = atan(p.y, p.x);
      float sw = ang + r * 1.4 - uTime * 0.14;
      float neb = noise(vec2(cos(sw), sin(sw)) * r * 2.4 + vec2(uTime * 0.06, -uTime * 0.05));
      float tw = pow(max(0.0001, noise(p * 26.0 + vec2(0.0, uTime * 0.12))), 11.0) * (0.55 + 0.45 * sin(uTime * 3.5 + ang * 7.0));
      float dr1 = (r - 0.84) * 28.0;
      float ring = exp(-(dr1 * dr1)) * (0.6 + 0.4 * sin(ang * 6.0 - uTime * 0.9));
      vec3 col = mix(vec3(0.32, 0.16, 0.85), vec3(0.18, 0.56, 0.98), neb) * (neb * 0.24)
               + vec3(1.0, 0.84, 0.42) * (ring * 0.48 + tw * 1.2)
               + vec3(0.85, 0.95, 1.0) * tw * 1.1;
      float a = clamp((neb * 0.18 + ring * 0.36 + tw * 0.85) * mask, 0.0, 0.58);
      gl_FragColor = vec4(col, a);
    }
  `;

  const DRAGON_FIRE_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float t = uTime * (1.8 + uBurst * 2.6);
      float n1 = noise(vec2(p.x * 3.8, p.y * 3.8 - t));
      float n2 = noise(vec2(cos(ang * 2.0) * r * 5.0 + t * 0.6, sin(ang * 2.0) * r * 5.0 - t * 1.1));
      float heat = clamp((1.0 - r * 0.78) * 0.65 + (n1 * 0.55 + n2 * 0.45) * 0.72 + uBurst * 0.45, 0.0, 1.4);
      vec3 deep = vec3(0.42, 0.04, 0.01);
      vec3 mid  = vec3(1.00, 0.34, 0.03);
      vec3 hot  = vec3(1.00, 0.92, 0.48);
      vec3 col = mix(deep, mid, smoothstep(0.15, 0.62, heat));
      col = mix(col, hot, smoothstep(0.58, 1.05, heat));
      float a = smoothstep(1.0, 0.16, r) * (0.86 + uBurst * 0.14);
      gl_FragColor = vec4(col * (1.0 + uBurst * 0.55), a);
    }
  `;

  const CTHULHU_VORTEX_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float spd = uTime * (1.9 + uBurst * 2.8);
      float sw = ang + 4.4 / (r + 0.22) - spd;
      float arm1 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 3.0)), 2.2);
      float arm2 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 5.0 + 1.4)), 3.2);
      float n = noise(vec2(cos(sw * 0.5), sin(sw * 0.5)) * (r * 3.5 + 0.6) + uTime * 0.5);
      float dr = (r - 0.82) * 11.0;
      float rim = exp(-(dr * dr));
      float voidCore = smoothstep(0.08, 0.34, r);
      vec3 violet = vec3(0.48, 0.10, 0.96);
      vec3 teal   = vec3(0.10, 0.94, 0.84);
      vec3 col = mix(violet, teal, arm1 * 0.72 + rim * 0.55) * (0.55 + arm2 * 0.65 + n * 0.45) * voidCore
               + vec3(0.02, 0.01, 0.06) * (1.0 - voidCore)
               + vec3(0.75, 1.0, 0.96) * (rim * 0.72 + uBurst * arm1 * 0.65);
      float a = smoothstep(1.0, 0.12, r) * (0.78 + 0.22 * arm1 + rim * 0.45);
      gl_FragColor = vec4(col * (1.0 + uBurst * 0.65), clamp(a, 0.0, 0.98));
    }
  `;

  const BRAZIER_FLAME_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float dx = abs(vUv.x - 0.5) * 2.0;
      float sway = sin(uTime * 6.5 + vUv.y * 5.0) * 0.16 * vUv.y;
      float shape = 1.0 - smoothstep(0.0, 1.0 - vUv.y * 0.86, abs(dx + sway));
      float n = noise(vec2(vUv.x * 5.0, vUv.y * 4.5 - uTime * 5.2));
      float mask = shape * smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.25, vUv.y) * (0.65 + 0.55 * n);
      if (mask < 0.04) discard;
      vec3 col = mix(vec3(1.0, 0.38, 0.04), vec3(1.0, 0.92, 0.48), clamp(1.0 - vUv.y * 0.65 + n * 0.25, 0.0, 1.0));
      gl_FragColor = vec4(col, clamp(mask, 0.0, 0.92));
    }
  `;

  // ================================================================
  // 4. ПРОФИЛИ ПОСТОЯННОГО ИСТОЧНИКА СВЕТА (0 ПЕРЕКОМПИЛЯЦИЙ ШЕЙДЕРОВ!)
  // ================================================================
  const LIGHT_PROFILES = {
    classic_oak:    { color: 0xd2b278, intensity: 0.0,  dist: 8.5, pos: [0, 1.2, -2.0] },
    travel_leather: { color: 0xd99b52, intensity: 0.22, dist: 8.5, pos: [0, 2.2,  0.0] },
    marble_temple:  { color: 0xffd27d, intensity: 0.62, dist: 10.0, pos: [0, 2.4,  0.0] },
    frozen_lake:    { color: 0x38bdf8, intensity: 0.72, dist: 10.0, pos: [0, 2.1,  0.0] },
    star_chart:     { color: 0x9370ff, intensity: 0.65, dist: 10.0, pos: [0, 2.2,  0.0] },
    dragon_tower:   { color: 0xff5a12, intensity: 1.55, dist: 9.2,  pos: [0, 1.02, -2.05] },
    cthulhu_tower:  { color: 0x2dd4bf, intensity: 1.50, dist: 9.6,  pos: [0, 1.18, -2.02] }
  };

  function applyLightProfile(light, trayId, isInspect) {
    if (!light) return;
    const p = LIGHT_PROFILES[trayId] || LIGHT_PROFILES.classic_oak;
    light.color.setHex(p.color);
    light.intensity = p.intensity;
    light.distance = p.dist;
    if (isInspect) {
      const yOff = (trayId === 'dragon_tower' || trayId === 'cthulhu_tower') ? -0.65 : -0.15;
      const zOff = (trayId === 'dragon_tower' || trayId === 'cthulhu_tower') ? 1.05 : 0;
      light.position.set(p.pos[0], p.pos[1] + yOff, p.pos[2] + zOff);
    } else {
      light.position.set(p.pos[0], p.pos[1], p.pos[2]);
    }
  }

  // ================================================================
  // 5. ГЛАВНЫЙ СКУЛЬПТУРНЫЙ КОНСТРУКТОР HD-ЛОТКОВ И 3D-БАШЕН
  // ================================================================
  function buildTrayOrTower(THREE, trayId, trayRadius, eng) {
    const cleanId = String(trayId || 'classic_oak');
    if (cleanId === 'classic_oak') {
      // Возвращаем null чтобы оригинальный BUILD_WOOD_VELVET_TRAY отработал без изменений!
      return null;
    }

    const group = new THREE.Group();
    const tex = getTrayTexturesHD(THREE, cleanId, eng);
    const ownedMats = [];
    const trackM = m => { ownedMats.push(m); return m; };

    const cfgMap = {
      travel_leather: { fRough: 0.72, fMetal: 0.06, fEmInt: 0,    fCoat: 0.14, wRough: 0.56, wMetal: 0.08, wCoat: 0.22, trimCol: 0xb87344, trimMet: 0.88, trimR: 0.24 },
      marble_temple:  { fRough: 0.14, fMetal: 0.08, fEmInt: 0,    fCoat: 0.92, wRough: 0.18, wMetal: 0.08, wCoat: 0.88, trimCol: 0xe6c15a, trimMet: 0.95, trimR: 0.16 },
      frozen_lake:    { fRough: 0.07, fMetal: 0.05, fEmInt: 0.58, fCoat: 1.00, wRough: 0.34, wMetal: 0.14, wCoat: 0.52, trimCol: 0xbae6fd, trimMet: 0.38, trimR: 0.14, trimEm: 0x38bdf8, trimEmI: 0.36 },
      star_chart:     { fRough: 0.18, fMetal: 0.14, fEmInt: 0.78, fCoat: 0.86, wRough: 0.22, wMetal: 0.16, wCoat: 0.84, trimCol: 0xecc464, trimMet: 0.95, trimR: 0.16 },
      dragon_tower:   { fRough: 0.64, fMetal: 0.12, fEmInt: 0.92, fCoat: 0.18, wRough: 0.44, wMetal: 0.28, wCoat: 0.26, trimCol: 0x3e2622, trimMet: 0.84, trimR: 0.28, trimEm: 0xff4500, trimEmI: 0.34 },
      cthulhu_tower:  { fRough: 0.36, fMetal: 0.14, fEmInt: 0.92, fCoat: 0.48, wRough: 0.38, wMetal: 0.20, wCoat: 0.42, trimCol: 0x1e4a4e, trimMet: 0.56, trimR: 0.28, trimEm: 0x14b8a6, trimEmI: 0.42 }
    };
    const cfg = cfgMap[cleanId] || cfgMap.travel_leather;

    // 1) БАЗОВЫЙ ПОЛ ВОСЬМИУГОЛЬНОГО ЛОТКА (receiveShadow = true для чётких теней кубов!)
    const floorGeom = getSharedGeom(THREE, 'base_floor_' + trayRadius, () => new THREE.CylinderGeometry(trayRadius, trayRadius, 0.18, 8));
    const floorMat = trackM(new THREE.MeshPhysicalMaterial({
      map: tex.floorMap,
      bumpMap: tex.floorBump,
      bumpScale: 0.032,
      emissive: new THREE.Color(tex.floorEm ? '#ffffff' : '#000000'),
      emissiveMap: tex.floorEm || null,
      emissiveIntensity: cfg.fEmInt || 0,
      roughness: cfg.fRough,
      metalness: cfg.fMetal,
      clearcoat: cfg.fCoat || 0.1,
      clearcoatRoughness: cleanId === 'frozen_lake' ? 0.06 : 0.14
    }));
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.09;
    floor.rotation.y = Math.PI / 8;
    floor.receiveShadow = true;
    group.add(floor);

    const wallMat = trackM(new THREE.MeshPhysicalMaterial({
      map: tex.wallMap,
      bumpMap: tex.wallBump,
      bumpScale: 0.030,
      emissive: new THREE.Color(tex.wallEm ? '#ffffff' : '#000000'),
      emissiveMap: tex.wallEm || null,
      emissiveIntensity: tex.wallEm ? 0.65 : 0,
      roughness: cfg.wRough,
      metalness: cfg.wMetal,
      clearcoat: cfg.wCoat || 0.2,
      clearcoatRoughness: 0.18
    }));
    const trimMat = trackM(new THREE.MeshStandardMaterial({
      color: cfg.trimCol,
      metalness: cfg.trimMet,
      roughness: cfg.trimR,
      emissive: new THREE.Color(cfg.trimEm || 0x000000),
      emissiveIntensity: cfg.trimEmI || 0
    }));

    const isTower = (cleanId === 'dragon_tower' || cleanId === 'cthulhu_tower');
    const sideLen = 2 * trayRadius * Math.sin(Math.PI / 8) + 0.34;
    const apothem = trayRadius * Math.cos(Math.PI / 8) + 0.17;
    const wallH = 0.68;
    const wallT = 0.42;

    const wallGeom = getSharedGeom(THREE, 'base_wall_' + trayRadius, () => new THREE.BoxGeometry(sideLen, wallH, wallT));
    const lipGeom = getSharedGeom(THREE, 'base_lip_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.08, 0.12, wallT + 0.10));
    const plinthGeom = getSharedGeom(THREE, 'base_plinth_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.04, 0.10, wallT + 0.08));
    const trimGeom = getSharedGeom(THREE, 'base_trim_' + trayRadius, () => new THREE.BoxGeometry(sideLen - 0.16, 0.055, 0.055));
    const cornerGeom = getSharedGeom(THREE, 'base_corner', () => new THREE.CylinderGeometry(0.26, 0.29, wallH + 0.10, 8));
    const rivetGeom = getSharedGeom(THREE, 'base_rivet', () => new THREE.SphereGeometry(0.068, 10, 8));

    // 2) ВОСЬМИУГОЛЬНЫЕ БОРТА (для башен северная стенка k===4 открыта под портал/пасть)
    for (let k = 0; k < 8; k++) {
      if (isTower && k === 4) continue;
      const ang = k * (Math.PI / 4);
      const sx = Math.sin(ang), cz = Math.cos(ang);

      const wall = new THREE.Mesh(wallGeom, wallMat);
      wall.position.set(sx * apothem, wallH * 0.42, cz * apothem);
      wall.rotation.y = ang;
      wall.castShadow = true; wall.receiveShadow = true;
      group.add(wall);

      const lip = new THREE.Mesh(lipGeom, cleanId === 'star_chart' ? wallMat : wallMat);
      lip.position.set(sx * apothem, wallH * 0.92, cz * apothem);
      lip.rotation.y = ang;
      lip.receiveShadow = true;
      group.add(lip);

      // Нижний цокольный выступ для объёмного профиля стен
      const plinth = new THREE.Mesh(plinthGeom, trimMat);
      plinth.position.set(sx * apothem, -0.02, cz * apothem);
      plinth.rotation.y = ang;
      group.add(plinth);

      const trim = new THREE.Mesh(trimGeom, trimMat);
      trim.position.set(sx * (apothem - wallT * 0.49), 0.045, cz * (apothem - wallT * 0.49));
      trim.rotation.y = ang;
      group.add(trim);

      // Угловые стыки (кроме двух передних углов башни, где встают контрфорсы)
      const cAng = ang + Math.PI / 8;
      const cDist = trayRadius + 0.18;
      const corner = new THREE.Mesh(cornerGeom, trimMat);
      corner.position.set(Math.sin(cAng) * cDist, wallH * 0.45, Math.cos(cAng) * cDist);
      corner.receiveShadow = true;
      group.add(corner);

      if (cleanId === 'travel_leather' || isTower) {
        const rivet = new THREE.Mesh(rivetGeom, trimMat);
        rivet.position.set(Math.sin(cAng) * cDist, wallH + 0.04, Math.cos(cAng) * cDist);
        group.add(rivet);
      }
    }

    let hasAnim = false;
    let animUpdate = () => {};

    // ================================================================
    // 🥾 1. ПОХОДНАЯ КОЖА (Стеганые кожаные валики + медные уголки + ремешки с пряжками)
    // ================================================================
    if (cleanId === 'travel_leather') {
      const darkLeatherMat = trackM(new THREE.MeshPhysicalMaterial({
        color: 0x3b1e0e, roughness: 0.62, metalness: 0.04, clearcoat: 0.24
      }));
      const brassBuckleMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xdfb260, metalness: 0.94, roughness: 0.20
      }));
      const bolsterG = getSharedGeom(THREE, 'leath_bolster_' + trayRadius, () => {
        const g = new THREE.CylinderGeometry(0.18, 0.20, sideLen - 0.14, 12);
        g.rotateZ(Math.PI / 2);
        return g;
      });
      const strapG = getSharedGeom(THREE, 'leath_strap', () => new THREE.BoxGeometry(0.24, 0.16, 0.52));
      const buckleG = getSharedGeom(THREE, 'leath_buckle', () => new THREE.TorusGeometry(0.085, 0.022, 6, 12));
      const studG = getSharedGeom(THREE, 'leath_stud', () => new THREE.SphereGeometry(0.042, 8, 6));
      const dRingG = getSharedGeom(THREE, 'leath_dring', () => new THREE.TorusGeometry(0.20, 0.036, 8, 16));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4);
        const sx = Math.sin(ang), cz = Math.cos(ang);
        // Округлый мягкий кожаный бортик-валик по верху каждой стенки
        const bol = new THREE.Mesh(bolsterG, wallMat);
        bol.position.set(sx * apothem, wallH + 0.04, cz * apothem);
        bol.rotation.y = ang;
        bol.castShadow = true; bol.receiveShadow = true;
        group.add(bol);

        // Кожаный стяжной ремешок с латунной пряжкой на углах
        const cAng = ang + Math.PI / 8;
        const cDist = trayRadius + 0.22;
        const cx = Math.sin(cAng) * cDist, cz2 = Math.cos(cAng) * cDist;
        const strap = new THREE.Mesh(strapG, darkLeatherMat);
        strap.position.set(cx, wallH + 0.02, cz2);
        strap.rotation.y = cAng;
        group.add(strap);

        const buckle = new THREE.Mesh(buckleG, brassBuckleMat);
        buckle.position.set(Math.sin(cAng) * (cDist + 0.14), wallH + 0.04, Math.cos(cAng) * (cDist + 0.14));
        buckle.rotation.y = cAng;
        group.add(buckle);

        // Клёпки по бокам угловой накладки
        for (const sgn of [-1, 1]) {
          const sa = cAng + sgn * 0.095;
          const st = new THREE.Mesh(studG, brassBuckleMat);
          st.position.set(Math.sin(sa) * (cDist + 0.08), wallH * 0.55, Math.cos(sa) * (cDist + 0.08));
          group.add(st);
        }
      }
      // Два походных латунных D-кольца для переноски по бокам (слева и справа)
      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(dRingG, brassBuckleMat);
        ring.position.set(side * (apothem + 0.28), wallH * 0.48, 0);
        ring.rotation.y = Math.PI / 2;
        ring.rotation.x = 0.22;
        group.add(ring);
      }

    // ================================================================
    // 🏛️ 2. МРАМОРНЫЙ ХРАМ (Каннелюрованные колонны + золотые фризы + 4 жаровни с живым огнём!)
    // ================================================================
    } else if (cleanId === 'marble_temple') {
      hasAnim = true;
      const marbleColMat = trackM(new THREE.MeshPhysicalMaterial({
        map: tex.wallMap, bumpMap: tex.wallBump, bumpScale: 0.02,
        color: 0xfaf7f0, roughness: 0.16, metalness: 0.04, clearcoat: 0.85
      }));
      const bronzeBowlMat = trackM(new THREE.MeshStandardMaterial({
        color: 0x3b2c1a, metalness: 0.88, roughness: 0.28
      }));
      const emberMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xff7b18, emissive: 0xff4500, emissiveIntensity: 1.65, roughness: 0.3
      }));
      const flameMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT,
        fragmentShader: BRAZIER_FLAME_FRAG,
        customProgramCacheKey: () => 'dfx_hd_brazier_flame',
        uniforms: { uTime: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }));

      const colPlinthG = getSharedGeom(THREE, 'mrb_plinth', () => new THREE.BoxGeometry(0.42, 0.10, 0.42));
      const colTorusG = getSharedGeom(THREE, 'mrb_torus', () => new THREE.TorusGeometry(0.18, 0.042, 8, 18));
      const colShaftG = getSharedGeom(THREE, 'mrb_fluted', () => createFlutedColumnGeo(THREE, 0.145, 0.168, 0.86, 16));
      const colEchinusG = getSharedGeom(THREE, 'mrb_echinus', () => new THREE.CylinderGeometry(0.22, 0.145, 0.11, 16));
      const colAbacusG = getSharedGeom(THREE, 'mrb_abacus', () => new THREE.BoxGeometry(0.46, 0.09, 0.46));
      const bowlG = getSharedGeom(THREE, 'mrb_bowl', () => {
        const pts = [
          new THREE.Vector2(0.001, 0), new THREE.Vector2(0.09, 0.02),
          new THREE.Vector2(0.06, 0.10), new THREE.Vector2(0.22, 0.18),
          new THREE.Vector2(0.25, 0.24), new THREE.Vector2(0.20, 0.24),
          new THREE.Vector2(0.16, 0.17), new THREE.Vector2(0.001, 0.15)
        ];
        return new THREE.LatheGeometry(pts, 14);
      });
      const emberG = getSharedGeom(THREE, 'mrb_ember', () => new THREE.SphereGeometry(0.15, 10, 6));
      const flameG = getSharedGeom(THREE, 'mrb_flame_pl', () => {
        const g = new THREE.PlaneGeometry(0.36, 0.56);
        g.translate(0, 0.26, 0);
        return g;
      });
      const corniceBarG = getSharedGeom(THREE, 'mrb_cornice_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.12, 0.06, 0.10));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4);
        // Золотой карнизный бортик поверх мраморных стен
        const bar = new THREE.Mesh(corniceBarG, trimMat);
        bar.position.set(Math.sin(ang) * (apothem - 0.14), wallH + 0.05, Math.cos(ang) * (apothem - 0.14));
        bar.rotation.y = ang;
        group.add(bar);

        // Античные каннелюрованные колонны по всем 8 углам
        const cAng = ang + Math.PI / 8;
        const cDist = trayRadius + 0.19;
        const cx = Math.sin(cAng) * cDist, cz = Math.cos(cAng) * cDist;
        const colGrp = new THREE.Group();
        colGrp.position.set(cx, wallH + 0.02, cz);
        colGrp.rotation.y = cAng;

        const pl = new THREE.Mesh(colPlinthG, marbleColMat); pl.position.y = 0.05;
        const t1 = new THREE.Mesh(colTorusG, trimMat); t1.rotation.x = Math.PI / 2; t1.position.y = 0.12;
        const sh = new THREE.Mesh(colShaftG, marbleColMat); sh.position.y = 0.56; sh.castShadow = true; sh.receiveShadow = true;
        const t2 = new THREE.Mesh(colTorusG, trimMat); t2.rotation.x = Math.PI / 2; t2.scale.setScalar(0.84); t2.position.y = 0.99;
        const ech = new THREE.Mesh(colEchinusG, marbleColMat); ech.position.y = 1.05;
        const ab = new THREE.Mesh(colAbacusG, trimMat); ab.position.y = 1.14;
        colGrp.add(pl, t1, sh, t2, ech, ab);

        // 4 священные бронзовые жаровни с живым пламенем на чётных колоннах
        if (k % 2 === 0) {
          const bowl = new THREE.Mesh(bowlG, bronzeBowlMat);
          bowl.position.y = 1.18;
          const emb = new THREE.Mesh(emberG, emberMat);
          emb.scale.set(1, 0.42, 1); emb.position.y = 1.35;
          const f1 = new THREE.Mesh(flameG, flameMat); f1.position.y = 1.34;
          const f2 = new THREE.Mesh(flameG, flameMat); f2.position.y = 1.34; f2.rotation.y = Math.PI / 2;
          colGrp.add(bowl, emb, f1, f2);
        }
        group.add(colGrp);
      }

      animUpdate = (dt, elapsed, burstK, accentLight) => {
        flameMat.uniforms.uTime.value = elapsed;
        const fl = 0.88 + Math.sin(elapsed * 7.2) * 0.10 + Math.sin(elapsed * 13.4) * 0.05;
        emberMat.emissiveIntensity = 1.55 * fl;
        if (accentLight) accentLight.intensity = 0.62 * fl;
      };

    // ================================================================
    // ❄️ 3. ЗАМЁРЗШЕЕ ОЗЕРО (GLSL-каустика льда + сугробы + огранённые 3D-кристаллы + снежинки)
    // ================================================================
    } else if (cleanId === 'frozen_lake') {
      hasAnim = true;
      const iceOverlayMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT,
        fragmentShader: ICE_OVERLAY_FRAG,
        customProgramCacheKey: () => 'dfx_hd_ice_floor',
        uniforms: { uTime: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      const iceOverlayG = getSharedGeom(THREE, 'ice_ov_plane', () => new THREE.PlaneGeometry(7.0, 7.0));
      const iceOv = new THREE.Mesh(iceOverlayG, iceOverlayMat);
      iceOv.rotation.x = -Math.PI / 2;
      iceOv.position.y = 0.005;
      group.add(iceOv);

      const crysOuterMat = trackM(new THREE.MeshPhysicalMaterial({
        color: 0xd8f8ff, emissive: 0x0ea5e9, emissiveIntensity: 0.42,
        roughness: 0.05, metalness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.04,
        transparent: true, opacity: 0.84, flatShading: true
      }));
      const crysCoreMat = trackM(new THREE.MeshStandardMaterial({
        color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.15, roughness: 0.15, flatShading: true
      }));
      const snowMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xeaf6ff, emissive: 0x1e3a5f, emissiveIntensity: 0.12, roughness: 0.88, metalness: 0.02
      }));

      const shardBigG = getSharedGeom(THREE, 'ice_crys_big', () => createIceCrystalGeo(THREE, 0.22, 1.25));
      const shardMidG = getSharedGeom(THREE, 'ice_crys_mid', () => createIceCrystalGeo(THREE, 0.14, 0.78));
      const icicleG = getSharedGeom(THREE, 'ice_icicle', () => new THREE.ConeGeometry(0.055, 0.42, 5));
      const snowBankG = getSharedGeom(THREE, 'ice_snow_bank', () => new THREE.SphereGeometry(0.32, 10, 7));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4);
        // Скульптурные сугробы вдоль верхнего края стен
        for (let b = -1; b <= 1; b++) {
          const sn = new THREE.Mesh(snowBankG, snowMat);
          const offT = b * 0.78;
          const sx = Math.sin(ang) * apothem + Math.cos(ang) * offT;
          const cz = Math.cos(ang) * apothem - Math.sin(ang) * offT;
          sn.position.set(sx, wallH + 0.01, cz);
          sn.scale.set(1.55 - Math.abs(b) * 0.25, 0.28 + (k % 2) * 0.06, 0.82);
          sn.rotation.y = ang;
          group.add(sn);
        }
        // Сосульки по внешнему краю борта
        for (let ic = -1; ic <= 1; ic += 2) {
          const ici = new THREE.Mesh(icicleG, crysOuterMat);
          const offT = ic * 0.55;
          ici.position.set(
            Math.sin(ang) * (apothem + 0.22) + Math.cos(ang) * offT,
            wallH * 0.42,
            Math.cos(ang) * (apothem + 0.22) - Math.sin(ang) * offT
          );
          ici.rotation.x = Math.PI;
          group.add(ici);
        }

        // Кластер из 4 гранёных 3D-кристаллов льда со светящимся ядром в каждом углу
        const cAng = ang + Math.PI / 8;
        const cDist = trayRadius + 0.16;
        const cx = Math.sin(cAng) * cDist, cz = Math.cos(cAng) * cDist;
        const clGrp = new THREE.Group();
        clGrp.position.set(cx, wallH - 0.06, cz);
        clGrp.rotation.y = cAng;

        const mainC = new THREE.Mesh(shardBigG, crysOuterMat);
        mainC.rotation.set(0.14, 0.3, (k % 2 === 0 ? 1 : -1) * 0.12);
        mainC.castShadow = true;
        const coreC = new THREE.Mesh(shardBigG, crysCoreMat);
        coreC.scale.setScalar(0.56); coreC.position.y = 0.06;
        coreC.rotation.copy(mainC.rotation);
        clGrp.add(mainC, coreC);

        const subs = [
          { x: -0.18, z: 0.10, rx: 0.36, rz: 0.42, sc: 0.92 },
          { x:  0.18, z: 0.08, rx: 0.28, rz: -0.44, sc: 0.86 },
          { x:  0.02, z: -0.18, rx: -0.42, rz: 0.12, sc: 0.78 }
        ];
        subs.forEach(sb => {
          const m = new THREE.Mesh(shardMidG, crysOuterMat);
          m.position.set(sb.x, 0, sb.z);
          m.rotation.set(sb.rx, 0.4, sb.rz);
          m.scale.setScalar(sb.sc);
          clGrp.add(m);
        });
        group.add(clGrp);
      }

      // Нежные ледяные искорки над кромкой озера
      const starTex = getStarSprite(THREE);
      const spMat = trackM(new THREE.SpriteMaterial({
        map: starTex, color: 0xbef4ff, transparent: true, opacity: 0.78,
        blending: THREE.AdditiveBlending, depthWrite: false
      }));
      const frostMotes = [];
      for (let i = 0; i < 14; i++) {
        const a = (Math.PI * 2 * i) / 14;
        const sp = new THREE.Sprite(spMat);
        const sc = 0.22 + (i % 3) * 0.08;
        sp.scale.set(sc, sc, 1);
        const rad = trayRadius + 0.12 + (i % 3) * 0.16;
        const by = wallH + 0.35 + (i % 4) * 0.24;
        sp.position.set(Math.cos(a) * rad, by, Math.sin(a) * rad);
        group.add(sp);
        frostMotes.push({ sp, a, rad, by, sc, ph: i * 0.9 });
      }

      animUpdate = (dt, elapsed, burstK, accentLight) => {
        iceOverlayMat.uniforms.uTime.value = elapsed;
        const pulse = 0.42 + Math.sin(elapsed * 2.0) * 0.14;
        crysOuterMat.emissiveIntensity = pulse;
        crysCoreMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.6) * 0.28;
        if (accentLight) accentLight.intensity = 0.68 + Math.sin(elapsed * 2.0) * 0.14;
        for (let i = 0; i < frostMotes.length; i++) {
          const fm = frostMotes[i];
          const a = fm.a + elapsed * 0.12;
          fm.sp.position.set(Math.cos(a) * fm.rad, fm.by + Math.sin(elapsed * 1.9 + fm.ph) * 0.12, Math.sin(a) * fm.rad);
          const s = fm.sc * (0.72 + 0.35 * Math.sin(elapsed * 3.1 + fm.ph));
          fm.sp.scale.set(s, s, 1);
        }
      };

    // ================================================================
    // 🌌 4. ЗВЁЗДНАЯ КАРТА (GLSL-туманность + вращающиеся 3D-армиллярные сферы + мини-планеты!)
    // ================================================================
    } else if (cleanId === 'star_chart') {
      hasAnim = true;
      const starOverlayMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT,
        fragmentShader: STAR_OVERLAY_FRAG,
        customProgramCacheKey: () => 'dfx_hd_star_floor',
        uniforms: { uTime: { value: 0 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      const starOvG = getSharedGeom(THREE, 'star_ov_plane', () => new THREE.PlaneGeometry(7.0, 7.0));
      const starOv = new THREE.Mesh(starOvG, starOverlayMat);
      starOv.rotation.x = -Math.PI / 2;
      starOv.position.y = 0.005;
      group.add(starOv);

      const orbCoreMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xfff4c2, emissive: 0x60a5fa, emissiveIntensity: 1.35, roughness: 0.08
      }));
      const sunMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.45, roughness: 0.12
      }));
      const saturnMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xc084fc, emissive: 0x7c3aed, emissiveIntensity: 0.85, roughness: 0.22
      }));
      const moonMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xe2e8f0, emissive: 0x93c5fd, emissiveIntensity: 0.72, roughness: 0.18
      }));

      // Двойные внешние кольца астролябии (крутятся навстречу друг другу)
      const outerRingG = getSharedGeom(THREE, 'star_ring_out_' + trayRadius, () => new THREE.TorusGeometry(trayRadius + 0.56, 0.044, 10, 80));
      const innerRingG = getSharedGeom(THREE, 'star_ring_in_' + trayRadius, () => new THREE.TorusGeometry(trayRadius + 0.40, 0.026, 8, 72));
      const ringOuter = new THREE.Mesh(outerRingG, trimMat);
      ringOuter.rotation.x = Math.PI / 2; ringOuter.position.y = wallH * 0.58;
      const ringInner = new THREE.Mesh(innerRingG, trimMat);
      ringInner.rotation.x = Math.PI / 2; ringInner.position.y = wallH * 0.72;
      group.add(ringOuter, ringInner);

      // 4 мини-армиллярные 3D-сферы на чётных углах и золотые пики на нечётных
      const armRingG = getSharedGeom(THREE, 'star_arm_ring', () => new THREE.TorusGeometry(0.26, 0.022, 8, 28));
      const armCoreG = getSharedGeom(THREE, 'star_arm_core', () => new THREE.OctahedronGeometry(0.095, 0));
      const spireFinG = getSharedGeom(THREE, 'star_finial', () => new THREE.OctahedronGeometry(0.14, 0));
      const armillaries = [];

      for (let k = 0; k < 8; k++) {
        const cAng = k * (Math.PI / 4) + Math.PI / 8;
        const cDist = trayRadius + 0.18;
        const cx = Math.sin(cAng) * cDist, cz = Math.cos(cAng) * cDist;
        if (k % 2 === 0) {
          const aGrp = new THREE.Group();
          aGrp.position.set(cx, wallH + 0.38, cz);
          const r1 = new THREE.Mesh(armRingG, trimMat); r1.rotation.set(0.45, 0.2, 0);
          const r2 = new THREE.Mesh(armRingG, trimMat); r2.scale.setScalar(0.82); r2.rotation.set(-0.55, 0.8, 0);
          const core = new THREE.Mesh(armCoreG, orbCoreMat);
          aGrp.add(r1, r2, core);
          group.add(aGrp);
          armillaries.push({ r1, r2, core, ph: k * 1.1 });
        } else {
          const fin = new THREE.Mesh(spireFinG, trimMat);
          fin.position.set(cx, wallH + 0.22, cz);
          fin.scale.set(0.75, 1.55, 0.75);
          group.add(fin);
        }
      }

      // 3 миниатюрные орбитальные планеты на внешнем кольце
      const planetG = getSharedGeom(THREE, 'star_planet', () => new THREE.SphereGeometry(0.14, 14, 12));
      const satRingG = getSharedGeom(THREE, 'star_satring', () => {
        const g = new THREE.RingGeometry(0.19, 0.29, 24);
        g.rotateX(Math.PI / 2);
        return g;
      });
      const planetOrbit = new THREE.Group();
      planetOrbit.position.y = wallH + 0.24;
      const pSun = new THREE.Mesh(planetG, sunMat);
      pSun.scale.setScalar(1.15); pSun.position.set(trayRadius + 0.56, 0.12, 0);
      const pSatWrap = new THREE.Group();
      pSatWrap.position.set(Math.cos(2.1) * (trayRadius + 0.56), 0.22, Math.sin(2.1) * (trayRadius + 0.56));
      const pSat = new THREE.Mesh(planetG, saturnMat);
      const pSatR = new THREE.Mesh(satRingG, trimMat); pSatR.rotation.set(0.45, 0.2, 0.3);
      pSatWrap.add(pSat, pSatR);
      const pMoon = new THREE.Mesh(planetG, moonMat);
      pMoon.scale.setScalar(0.82);
      pMoon.position.set(Math.cos(4.2) * (trayRadius + 0.56), 0.08, Math.sin(4.2) * (trayRadius + 0.56));
      planetOrbit.add(pSun, pSatWrap, pMoon);
      group.add(planetOrbit);

      // Парящие звёздочки
      const starTex = getStarSprite(THREE);
      const spGold = trackM(new THREE.SpriteMaterial({ map: starTex, color: 0xfde68a, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
      const spBlue = trackM(new THREE.SpriteMaterial({ map: starTex, color: 0x93c5fd, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }));
      const stars = [];
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        const sp = new THREE.Sprite(k % 2 === 0 ? spGold : spBlue);
        const sc = 0.28 + (k % 3) * 0.10;
        sp.scale.set(sc, sc, 1);
        const by = wallH + 0.36 + (k % 3) * 0.26;
        sp.position.set(Math.cos(a) * (trayRadius + 0.52), by, Math.sin(a) * (trayRadius + 0.52));
        group.add(sp);
        stars.push({ sp, by, sc, ph: k * 0.85, ang: a });
      }

      animUpdate = (dt, elapsed, burstK, accentLight) => {
        starOverlayMat.uniforms.uTime.value = elapsed;
        ringOuter.rotation.z += dt * 0.16;
        ringInner.rotation.z -= dt * 0.24;
        planetOrbit.rotation.y += dt * 0.22;
        for (let i = 0; i < armillaries.length; i++) {
          const ar = armillaries[i];
          ar.r1.rotation.y += dt * 0.85;
          ar.r2.rotation.x -= dt * 1.15;
          ar.core.rotation.y -= dt * 1.4;
        }
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          const a = st.ang + elapsed * 0.14;
          st.sp.position.set(Math.cos(a) * (trayRadius + 0.52), st.by + Math.sin(elapsed * 2.1 + st.ph) * 0.10, Math.sin(a) * (trayRadius + 0.52));
          const s = st.sc * (0.72 + 0.36 * Math.sin(elapsed * 3.4 + st.ph));
          st.sp.scale.set(s, s, 1);
        }
        if (accentLight) accentLight.intensity = 0.62 + Math.sin(elapsed * 2.2) * 0.12;
      };

    // ================================================================
    // 🐉 5. БАШНЯ ДРАКОНА (СКУЛЬПТУРНЫЙ ЧЕРЕП, КРЫЛЬЯ, РОГА, ПАСТЬ С GLSL-ОГНЁМ!)
    // ================================================================
    } else if (cleanId === 'dragon_tower') {
      hasAnim = true;
      const towerGrp = new THREE.Group();
      towerGrp.position.set(0, 0, -3.22);
      group.add(towerGrp);

      // Материалы: тёмный обсидиан, чешуйчатая броня дракона, костяные рога, перепонки крыльев, GLSL-огонь
      const keepMat = trackM(new THREE.MeshPhysicalMaterial({
        map: tex.wallMap, bumpMap: tex.wallBump, bumpScale: 0.045,
        emissive: new THREE.Color('#ffffff'), emissiveMap: tex.wallEm, emissiveIntensity: 0.55,
        color: 0x261a1a, roughness: 0.44, metalness: 0.28, clearcoat: 0.26
      }));
      const dragonScaleMat = trackM(new THREE.MeshPhysicalMaterial({
        bumpMap: tex.wallBump, bumpScale: 0.032,
        color: 0x2a1414, emissive: 0x4a0c04, emissiveIntensity: 0.24,
        roughness: 0.26, metalness: 0.46, clearcoat: 0.52, flatShading: true
      }));
      const wingMembraneMat = trackM(new THREE.MeshPhysicalMaterial({
        color: 0x45120c, emissive: 0x9a1e08, emissiveIntensity: 0.42,
        roughness: 0.42, metalness: 0.10, clearcoat: 0.25, side: THREE.DoubleSide
      }));
      const hornMat = trackM(new THREE.MeshStandardMaterial({
        color: 0x4e3528, emissive: 0x5c1908, emissiveIntensity: 0.22,
        roughness: 0.30, metalness: 0.36
      }));
      const fangMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xf4ead6, roughness: 0.24, metalness: 0.12
      }));
      const magmaGlowMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xff6e18, emissive: 0xff3b00, emissiveIntensity: 1.65, roughness: 0.16
      }));
      const dragonEyeMat = trackM(new THREE.MeshStandardMaterial({
        map: getSharedEyeTexture(THREE, 'dragon'),
        emissiveMap: getSharedEyeTexture(THREE, 'dragon'),
        emissive: new THREE.Color('#ffaa24'),
        emissiveIntensity: 1.35, roughness: 0.08, metalness: 0.12
      }));
      const fireShaderMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT,
        fragmentShader: DRAGON_FIRE_FRAG,
        customProgramCacheKey: () => 'dfx_hd_dragon_fire',
        uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }));
      const cavernDarkMat = trackM(new THREE.MeshBasicMaterial({ color: 0x160402 }));

      // --- A) ГОТИЧЕСКИЙ ОБСИДИАНОВЫЙ ДОНЖОН + КОНТРФОРСЫ ---
      const keepBodyG = getSharedGeom(THREE, 'drg_keep_body', () => new THREE.CylinderGeometry(0.98, 1.32, 3.06, 8));
      const keepBody = new THREE.Mesh(keepBodyG, keepMat);
      keepBody.position.set(0, 1.53, -0.18);
      keepBody.castShadow = true; keepBody.receiveShadow = true;
      towerGrp.add(keepBody);

      // 4 вертикальных каменных контрфорса по диагоналям (плотно стыкуются со стенами лотка!)
      const ribG = getSharedGeom(THREE, 'drg_rib', () => new THREE.BoxGeometry(0.36, 2.72, 0.56));
      const slitG = getSharedGeom(THREE, 'drg_slit', () => new THREE.BoxGeometry(0.08, 1.45, 0.08));
      [-1, 1].forEach(side => {
        const frontButt = new THREE.Mesh(ribG, keepMat);
        frontButt.position.set(side * 1.24, 1.28, 0.24);
        frontButt.rotation.y = side * 0.36;
        frontButt.castShadow = true; frontButt.receiveShadow = true;
        towerGrp.add(frontButt);

        const sl = new THREE.Mesh(slitG, magmaGlowMat);
        sl.position.set(side * 1.34, 1.26, 0.54);
        sl.rotation.y = side * 0.36;
        towerGrp.add(sl);

        const rearButt = new THREE.Mesh(ribG, keepMat);
        rearButt.position.set(side * 1.10, 1.36, -0.82);
        rearButt.rotation.y = -side * 0.55;
        towerGrp.add(rearButt);
      });

      // Верхняя корона-горнило (ровно над воронкой падения кубов y=3.05, z=-0.16!)
      const crownRimG = getSharedGeom(THREE, 'drg_crown_rim', () => new THREE.TorusGeometry(0.98, 0.14, 8, 8));
      const crownRim = new THREE.Mesh(crownRimG, keepMat);
      crownRim.rotation.x = Math.PI / 2;
      crownRim.position.set(0, 3.04, -0.18);
      towerGrp.add(crownRim);

      const topFireG = getSharedGeom(THREE, 'drg_top_fire', () => new THREE.CircleGeometry(0.88, 20));
      const topFire = new THREE.Mesh(topFireG, fireShaderMat);
      topFire.rotation.x = -Math.PI / 2;
      topFire.position.set(0, 2.94, -0.18);
      towerGrp.add(topFire);

      // 8 готических заострённых зубцов-клыков вокруг верхней воронки
      const spireToothG = getSharedGeom(THREE, 'drg_crown_spike', () => {
        const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.18, 0.04), new THREE.Vector2(0.13, 0.28), new THREE.Vector2(0.001, 0.56)];
        return new THREE.LatheGeometry(pts, 4);
      });
      for (let m = 0; m < 8; m++) {
        const a = (Math.PI * 2 * m) / 8 + Math.PI / 8;
        const sp = new THREE.Mesh(spireToothG, dragonScaleMat);
        sp.position.set(Math.cos(a) * 1.02, 3.06, -0.18 + Math.sin(a) * 1.02);
        sp.rotation.y = -a;
        sp.rotation.z = -0.16;
        towerGrp.add(sp);
      }

      // --- B) СКУЛЬПТУРНЫЕ СЛОЖЕННЫЕ КРЫЛЬЯ ДРАКОНА (СЛЕВА И СПРАВА!) ---
      const wingSparsData = getSharedGeom(THREE, 'drg_wing_bundle', () => {
        const cArm = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.0, 0.0),
          new THREE.Vector3(0.75, 0.65, -0.25),
          new THREE.Vector3(1.55, 1.38, -0.18),
          new THREE.Vector3(2.05, 1.62, 0.14)
        ]);
        const cF1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.55, 1.38, -0.18),
          new THREE.Vector3(2.22, 1.08, -0.05),
          new THREE.Vector3(2.58, 0.35, 0.18)
        ]);
        const cF2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.55, 1.38, -0.18),
          new THREE.Vector3(1.92, 0.68, -0.16),
          new THREE.Vector3(2.02, -0.32, 0.02)
        ]);
        const cF3 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.55, 1.38, -0.18),
          new THREE.Vector3(1.32, 0.42, -0.26),
          new THREE.Vector3(1.18, -0.58, -0.18)
        ]);
        const cRoot = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.0, 0.0),
          new THREE.Vector3(0.28, -0.38, -0.22),
          new THREE.Vector3(0.32, -0.74, -0.24)
        ]);
        const mkBone = (crv, rad) => {
          const g = new THREE.TubeGeometry(crv, 16, rad, 6, false);
          const pos = g.attributes.position, uv = g.attributes.uv;
          for (let i = 0; i < pos.count; i++) {
            const u = Math.min(1, Math.max(0, uv.getX(i)));
            const cp = crv.getPoint(u);
            const tp = Math.max(0.18, 1.0 - u * 0.78);
            pos.setXYZ(i, cp.x + (pos.getX(i) - cp.x) * tp, cp.y + (pos.getY(i) - cp.y) * tp, cp.z + (pos.getZ(i) - cp.z) * tp);
          }
          g.computeVertexNormals();
          return g;
        };
        const memG = createWingMembraneGeo(THREE, [cF1, cF2, cF3, cRoot], 10, 6, 0.32);
        return {
          armG: mkBone(cArm, 0.105),
          f1G: mkBone(cF1, 0.068),
          f2G: mkBone(cF2, 0.060),
          f3G: mkBone(cF3, 0.052),
          memG
        };
      });

      const wingPivots = [];
      [-1, 1].forEach(side => {
        const wPiv = new THREE.Group();
        wPiv.position.set(side * 0.88, 1.72, -0.34);
        const wInner = new THREE.Group();
        wInner.scale.set(side * 0.86, 0.86, 0.86);
        const mArm = new THREE.Mesh(wingSparsData.armG, dragonScaleMat); mArm.castShadow = true;
        const mF1 = new THREE.Mesh(wingSparsData.f1G, hornMat);
        const mF2 = new THREE.Mesh(wingSparsData.f2G, hornMat);
        const mF3 = new THREE.Mesh(wingSparsData.f3G, hornMat);
        const mMem = new THREE.Mesh(wingSparsData.memG, wingMembraneMat); mMem.castShadow = true;
        wInner.add(mArm, mF1, mF2, mF3, mMem);
        wPiv.add(wInner);
        wPiv.rotation.y = -side * 0.28;
        towerGrp.add(wPiv);
        wingPivots.push({ piv: wPiv, side, baseRotY: -side * 0.28 });
      });

      // --- C) СКУЛЬПТУРНАЯ АНАТОМИЧЕСКАЯ ГОЛОВА ДРАКОНА (0 КОРОБОК!) ---
      const headGrp = new THREE.Group();
      headGrp.position.set(0, 1.34, 0.44);
      towerGrp.add(headGrp);

      // Верхний лофт-череп и заострённая хищная морда (8 анатомических сечений!)
      const skullG = getSharedGeom(THREE, 'drg_skull_loft', () => createLoftedOrganicGeo(THREE, [
        { z: -0.52, cy: 0.42, rx: 0.84, ry: 0.56, topSharp: 0.28, botFlat: 0.42 },
        { z: -0.18, cy: 0.48, rx: 0.90, ry: 0.58, topSharp: 0.34, botFlat: 0.46 },
        { z:  0.14, cy: 0.44, rx: 0.82, ry: 0.48, topSharp: 0.38, botFlat: 0.54 },
        { z:  0.46, cy: 0.34, rx: 0.62, ry: 0.36, topSharp: 0.42, botFlat: 0.62 },
        { z:  0.82, cy: 0.26, rx: 0.48, ry: 0.28, topSharp: 0.40, botFlat: 0.68 },
        { z:  1.12, cy: 0.24, rx: 0.40, ry: 0.24, topSharp: 0.30, botFlat: 0.72 },
        { z:  1.34, cy: 0.18, rx: 0.22, ry: 0.15, topSharp: 0.20, botFlat: 0.74 },
        { z:  1.42, cy: 0.14, rx: 0.04, ry: 0.04, topSharp: 0.0,  botFlat: 0.0  }
      ], 14));
      const skullMesh = new THREE.Mesh(skullG, dragonScaleMat);
      skullMesh.castShadow = true; skullMesh.receiveShadow = true;
      headGrp.add(skullMesh);

      // Бронированный носовой гребень (5 перекрывающихся чешуек вдоль переносицы)
      const crestPlateG = getSharedGeom(THREE, 'drg_crest_plate', () => {
        const pts = [new THREE.Vector2(0.001, 0), new THREE.Vector2(0.14, 0.05), new THREE.Vector2(0.09, 0.22), new THREE.Vector2(0.001, 0.38)];
        const g = new THREE.LatheGeometry(pts, 4);
        g.scale(0.55, 1.0, 1.35);
        return g;
      });
      for (let cp = 0; cp < 5; cp++) {
        const pl = new THREE.Mesh(crestPlateG, hornMat);
        pl.position.set(0, 0.66 - cp * 0.075, -0.18 + cp * 0.28);
        pl.rotation.x = -0.68;
        pl.scale.setScalar(1.05 - cp * 0.12);
        headGrp.add(pl);
      }

      // Надбровные щитки + пронзительные золотые глаза дракона с вертикальным зрачком + светящиеся ноздри
      const browG = getSharedGeom(THREE, 'drg_brow_ridge', () => createSculptedTube(THREE, [
        new THREE.Vector3(0.36, 0.50, 0.56),
        new THREE.Vector3(0.66, 0.64, 0.26),
        new THREE.Vector3(0.84, 0.72, -0.14)
      ], 12, 0.12, 6, u => Math.max(0.35, 1.0 - Math.abs(u - 0.45) * 0.85)).geom);
      const eyeG = getSharedGeom(THREE, 'drg_eye_sphere', () => new THREE.SphereGeometry(0.145, 12, 10));
      const nostrilRimG = getSharedGeom(THREE, 'drg_nostril_rim', () => new THREE.TorusGeometry(0.09, 0.036, 6, 10));
      const nostrilGlowG = getSharedGeom(THREE, 'drg_nostril_gl', () => new THREE.SphereGeometry(0.068, 8, 6));

      [-1, 1].forEach(side => {
        const brow = new THREE.Mesh(browG, hornMat);
        brow.scale.set(side, 1, 1);
        headGrp.add(brow);

        const eye = new THREE.Mesh(eyeG, dragonEyeMat);
        eye.position.set(side * 0.64, 0.46, 0.26);
        eye.rotation.y = side * 0.72;
        eye.scale.set(0.85, 0.78, 1.05);
        headGrp.add(eye);

        const nr = new THREE.Mesh(nostrilRimG, dragonScaleMat);
        nr.position.set(side * 0.26, 0.30, 1.12);
        nr.rotation.set(-0.35, side * 0.42, 0);
        const ng = new THREE.Mesh(nostrilGlowG, magmaGlowMat);
        ng.position.set(side * 0.25, 0.29, 1.10);
        headGrp.add(nr, ng);
      });

      // 4 величественных кручёных рога с рельефными кольцами (2 главных + 2 скуловых)
      const mainHornG = getSharedGeom(THREE, 'drg_main_horn_hd', () => createSculptedTube(THREE, [
        new THREE.Vector3(0.56, 0.74, -0.12),
        new THREE.Vector3(0.96, 1.16, -0.44),
        new THREE.Vector3(1.22, 1.66, -0.78),
        new THREE.Vector3(1.06, 2.08, -0.96)
      ], 26, 0.165, 8, u => Math.max(0.06, Math.pow(1.0 - u, 0.88) * (1.0 + 0.13 * Math.sin(u * 48.0)))).geom);

      const cheekHornG = getSharedGeom(THREE, 'drg_cheek_horn_hd', () => createSculptedTube(THREE, [
        new THREE.Vector3(0.76, 0.28, -0.10),
        new THREE.Vector3(1.06, 0.18, -0.34),
        new THREE.Vector3(1.24, 0.26, -0.64)
      ], 14, 0.095, 6, u => Math.max(0.08, (1.0 - u * 0.90) * (1.0 + 0.10 * Math.sin(u * 26.0)))).geom);

      [-1, 1].forEach(side => {
        const mh = new THREE.Mesh(mainHornG, hornMat);
        mh.scale.set(side, 1, 1); mh.castShadow = true;
        headGrp.add(mh);
        const ch = new THREE.Mesh(cheekHornG, hornMat);
        ch.scale.set(side, 1, 1);
        headGrp.add(ch);
      });

      // Изогнутые верхние клыки по краям пасти (не мешают вылету кубов!)
      const fangG = getSharedGeom(THREE, 'drg_curved_fang', () => createSculptedTube(THREE, [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, -0.14, 0.03),
        new THREE.Vector3(0, -0.28, -0.02)
      ], 10, 0.052, 6, u => Math.max(0.06, 1.0 - u * 0.94)).geom);

      [
        { x: -0.42, y: 0.14, z: 0.92, sc: 1.12 },
        { x:  0.42, y: 0.14, z: 0.92, sc: 1.12 },
        { x: -0.54, y: 0.18, z: 0.62, sc: 0.85 },
        { x:  0.54, y: 0.18, z: 0.62, sc: 0.85 },
        { x: -0.24, y: 0.12, z: 1.14, sc: 0.78 },
        { x:  0.24, y: 0.12, z: 1.14, sc: 0.78 }
      ].forEach(f => {
        const fg = new THREE.Mesh(fangG, fangMat);
        fg.position.set(f.x, f.y, f.z);
        fg.scale.setScalar(f.sc);
        headGrp.add(fg);
      });

      // --- D) ГЛУБОКАЯ ОГНЕННАЯ ГЛОТКА (СВОД + GLSL-ПЛАМЯ) И ПОДВИЖНАЯ НИЖНЯЯ ЧЕЛЮСТЬ-РАМПА ---
      const throatCavG = getSharedGeom(THREE, 'drg_throat_cav', () => new THREE.CylinderGeometry(0.68, 0.74, 0.88, 12, 1, true, -Math.PI * 0.5, Math.PI));
      const throatCav = new THREE.Mesh(throatCavG, cavernDarkMat);
      throatCav.rotation.x = Math.PI / 2;
      throatCav.position.set(0, 0.62, 0.36);
      towerGrp.add(throatCav);

      const mawFireG = getSharedGeom(THREE, 'drg_maw_fire', () => new THREE.CircleGeometry(0.76, 20));
      const mawFire = new THREE.Mesh(mawFireG, fireShaderMat);
      mawFire.position.set(0, 0.72, 0.32);
      towerGrp.add(mawFire);

      // Подвижная нижняя челюсть (U-образная дуга с шипами и языком-рампой)
      const jawPivot = new THREE.Group();
      jawPivot.position.set(0, 0.32, 0.38);
      towerGrp.add(jawPivot);

      const jawArchG = getSharedGeom(THREE, 'drg_jaw_arch', () => {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.74, 0.04, 0.0),
          new THREE.Vector3(-0.62, -0.06, 0.58),
          new THREE.Vector3(0.0, -0.14, 0.94),
          new THREE.Vector3(0.62, -0.06, 0.58),
          new THREE.Vector3(0.74, 0.04, 0.0)
        ]);
        return new THREE.TubeGeometry(curve, 20, 0.115, 7, false);
      });
      const jawArch = new THREE.Mesh(jawArchG, dragonScaleMat);
      jawArch.receiveShadow = true;
      jawPivot.add(jawArch);

      // Наклонный вулканический спуск из пасти прямо на дно лотка
      const rampG = getSharedGeom(THREE, 'drg_exit_ramp', () => new THREE.BoxGeometry(1.18, 0.08, 0.98));
      const ramp = new THREE.Mesh(rampG, keepMat);
      ramp.position.set(0, -0.14, 0.44);
      ramp.rotation.x = 0.24;
      ramp.receiveShadow = true;
      jawPivot.add(ramp);

      // Нижние клыки по бокам челюсти
      [-0.50, 0.50, -0.30, 0.30].forEach((fx, idx) => {
        const lf = new THREE.Mesh(fangG, fangMat);
        lf.position.set(fx, -0.04, idx < 2 ? 0.62 : 0.80);
        lf.rotation.x = Math.PI;
        lf.scale.setScalar(idx < 2 ? 0.82 : 0.66);
        jawPivot.add(lf);
      });

      animUpdate = (dt, elapsed, burstK, accentLight) => {
        const b = burstK || 0;
        fireShaderMat.uniforms.uTime.value = elapsed;
        fireShaderMat.uniforms.uBurst.value = b;
        const pulse = 0.88 + Math.sin(elapsed * 4.2) * 0.14 + Math.sin(elapsed * 9.8) * 0.06 + b * 1.15;
        magmaGlowMat.emissiveIntensity = 1.45 * pulse;
        dragonEyeMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 3.2) * 0.25 + b * 0.95;
        wingMembraneMat.emissiveIntensity = 0.36 + Math.sin(elapsed * 2.6) * 0.10 + b * 0.55;
        jawPivot.rotation.x = Math.sin(elapsed * 2.0) * 0.025 + b * 0.18;
        // Дыхание и размах крыльев при вылете кубов!
        for (let i = 0; i < wingPivots.length; i++) {
          const wp = wingPivots[i];
          wp.piv.rotation.y = wp.baseRotY - wp.side * (Math.sin(elapsed * 1.9) * 0.04 + b * 0.22);
        }
        if (accentLight) accentLight.intensity = 1.50 * pulse;
      };

    // ================================================================
    // 🐙 6. БАШНЯ КТУЛХУ (ИДОЛ Р'ЛЬЕХА, 6 ГЛАЗ, КРЫЛЬЯ, 6 ЩУПАЛЕЦ С ПРИСОСКАМИ И GLSL-ПОРТАЛ!)
    // ================================================================
    } else if (cleanId === 'cthulhu_tower') {
      hasAnim = true;
      const towerGrp = new THREE.Group();
      towerGrp.position.set(0, 0, -3.22);
      group.add(towerGrp);

      const monolithMat = trackM(new THREE.MeshPhysicalMaterial({
        map: tex.wallMap, bumpMap: tex.wallBump, bumpScale: 0.045,
        emissive: new THREE.Color('#ffffff'), emissiveMap: tex.wallEm, emissiveIntensity: 0.62,
        color: 0x16383e, roughness: 0.36, metalness: 0.20, clearcoat: 0.44
      }));
      const skinMat = trackM(new THREE.MeshPhysicalMaterial({
        bumpMap: tex.wallBump, bumpScale: 0.022,
        color: 0x134a4b, emissive: 0x093438, emissiveIntensity: 0.36,
        roughness: 0.22, metalness: 0.10, clearcoat: 0.78, clearcoatRoughness: 0.14
      }));
      const elderWingMat = trackM(new THREE.MeshPhysicalMaterial({
        color: 0x0d2f38, emissive: 0x134e4a, emissiveIntensity: 0.32,
        roughness: 0.34, metalness: 0.12, clearcoat: 0.48, side: THREE.DoubleSide
      }));
      const suckerMat = trackM(new THREE.MeshStandardMaterial({
        color: 0x7efce8, emissive: 0x14b8a6, emissiveIntensity: 0.92, roughness: 0.22
      }));
      const eyeMat = trackM(new THREE.MeshStandardMaterial({
        map: getSharedEyeTexture(THREE, 'cthulhu'),
        emissiveMap: getSharedEyeTexture(THREE, 'cthulhu'),
        emissive: new THREE.Color('#38f5dc'),
        emissiveIntensity: 1.48, roughness: 0.06
      }));
      const subEyeMat = trackM(new THREE.MeshStandardMaterial({
        color: 0xe879f9, emissive: 0x2dd4bf, emissiveIntensity: 1.65, roughness: 0.08
      }));
      const vortexMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT,
        fragmentShader: CTHULHU_VORTEX_FRAG,
        customProgramCacheKey: () => 'dfx_hd_cthulhu_vortex',
        uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }));
      const voidDarkMat = trackM(new THREE.MeshBasicMaterial({ color: 0x04020a }));

      // --- A) НЕЕВКЛИДОВ СТУПЕНЧАТЫЙ МОНОЛИТ Р'ЛЬЕХА ---
      const spireG = getSharedGeom(THREE, 'cth_spire', () => new THREE.CylinderGeometry(0.92, 1.38, 3.12, 6));
      const spire = new THREE.Mesh(spireG, monolithMat);
      spire.position.set(0, 1.56, -0.18);
      spire.castShadow = true; spire.receiveShadow = true;
      towerGrp.add(spire);

      // 6 скошенных циклопических рёбер по периметру монолита
      const obRibG = getSharedGeom(THREE, 'cth_ob_rib', () => new THREE.BoxGeometry(0.28, 2.86, 0.42));
      for (let r = 0; r < 6; r++) {
        const a = (Math.PI * 2 * r) / 6 + Math.PI / 6;
        const rb = new THREE.Mesh(obRibG, monolithMat);
        rb.position.set(Math.cos(a) * 1.12, 1.44, -0.18 + Math.sin(a) * 1.12);
        rb.rotation.y = -a;
        rb.rotation.z = 0.08;
        if (r === 1 || r === 2) rb.castShadow = true;
        towerGrp.add(rb);
      }

      // 6 скошенных циклопических блоков короны вокруг верхнего портала (y=3.05, z=-0.18)
      const crownSlabG = getSharedGeom(THREE, 'cth_crown_slab', () => {
        const g = new THREE.BoxGeometry(0.46, 0.62, 0.28);
        return g;
      });
      for (let c = 0; c < 6; c++) {
        const a = (Math.PI * 2 * c) / 6;
        const cb = new THREE.Mesh(crownSlabG, monolithMat);
        cb.position.set(Math.cos(a) * 0.94, 3.18, -0.18 + Math.sin(a) * 0.94);
        cb.rotation.set((c % 2 === 0 ? 0.22 : -0.14), -a, 0.14);
        towerGrp.add(cb);
      }

      const topPortG = getSharedGeom(THREE, 'cth_top_port', () => new THREE.CircleGeometry(0.86, 24));
      const topPortBg = new THREE.Mesh(topPortG, voidDarkMat);
      topPortBg.rotation.x = -Math.PI / 2; topPortBg.position.set(0, 2.96, -0.18);
      const topPort = new THREE.Mesh(topPortG, vortexMat);
      topPort.rotation.x = -Math.PI / 2; topPort.position.set(0, 3.00, -0.18);
      towerGrp.add(topPortBg, topPort);

      // --- B) КОЖИСТЫЕ ДРЕВНИЕ КРЫЛЬЯ КТУЛХУ ЗА МОНОЛИТОМ ---
      const elderWingData = getSharedGeom(THREE, 'cth_wing_bundle', () => {
        const cTop = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.0, 0.0),
          new THREE.Vector3(0.68, 0.56, -0.26),
          new THREE.Vector3(1.42, 1.15, -0.30),
          new THREE.Vector3(1.88, 1.38, -0.08)
        ]);
        const cM1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.42, 1.15, -0.30),
          new THREE.Vector3(1.94, 0.58, -0.18),
          new THREE.Vector3(2.14, -0.18, 0.02)
        ]);
        const cM2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.42, 1.15, -0.30),
          new THREE.Vector3(1.36, 0.28, -0.28),
          new THREE.Vector3(1.24, -0.58, -0.18)
        ]);
        const cBase = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.0, 0.0, 0.0),
          new THREE.Vector3(0.32, -0.45, -0.26),
          new THREE.Vector3(0.42, -0.82, -0.24)
        ]);
        return {
          b1: createSculptedTube(THREE, cTop.getPoints(6), 14, 0.085, 6, u => Math.max(0.2, 1.0 - u * 0.72)).geom,
          b2: createSculptedTube(THREE, cM1.getPoints(5), 12, 0.055, 6, u => Math.max(0.18, 1.0 - u * 0.78)).geom,
          b3: createSculptedTube(THREE, cM2.getPoints(5), 12, 0.050, 6, u => Math.max(0.18, 1.0 - u * 0.78)).geom,
          mem: createWingMembraneGeo(THREE, [cM1, cM2, cBase], 9, 5, 0.28)
        };
      });
      [-1, 1].forEach(side => {
        const wg = new THREE.Group();
        wg.position.set(side * 0.84, 1.66, -0.48);
        wg.scale.set(side * 0.84, 0.84, 0.84);
        wg.rotation.y = -side * 0.34;
        const m1 = new THREE.Mesh(elderWingData.b1, skinMat);
        const m2 = new THREE.Mesh(elderWingData.b2, skinMat);
        const m3 = new THREE.Mesh(elderWingData.b3, skinMat);
        const mm = new THREE.Mesh(elderWingData.mem, elderWingMat); mm.castShadow = true;
        wg.add(m1, m2, m3, mm);
        towerGrp.add(wg);
      });

      // --- C) ПОРТАЛЬНАЯ АРКА ВЫХОДА КУБОВ ---
      const archRingG = getSharedGeom(THREE, 'cth_arch_ring', () => new THREE.TorusGeometry(0.84, 0.16, 8, 18, Math.PI));
      const archMesh = new THREE.Mesh(archRingG, monolithMat);
      archMesh.position.set(0, 0.44, 0.62);
      towerGrp.add(archMesh);

      const mouthPortG = getSharedGeom(THREE, 'cth_mouth_port', () => new THREE.CircleGeometry(0.80, 24));
      const mouthBg = new THREE.Mesh(mouthPortG, voidDarkMat);
      mouthBg.position.set(0, 0.68, 0.48);
      const mouthPort = new THREE.Mesh(mouthPortG, vortexMat);
      mouthPort.position.set(0, 0.68, 0.54);
      towerGrp.add(mouthBg, mouthPort);

      // --- D) СКУЛЬПТУРНЫЙ ЛИК ИДОЛА КТУЛХУ (КУПОЛ ГОЛОВЫ + 6 ГЛАЗ + БОРОДА ИЗ 8 ЩУПАЛЕЦ!) ---
      const idolHead = new THREE.Group();
      idolHead.position.set(0, 2.06, 0.56);
      towerGrp.add(idolHead);

      const craniumG = getSharedGeom(THREE, 'cth_cranium_hd', () => createCthulhuCraniumGeo(THREE));
      const cranium = new THREE.Mesh(craniumG, skinMat);
      cranium.castShadow = true;
      idolHead.add(cranium);

      // 2 главных хищных глаза + 4 малых дополнительных глаза по надбровным дугам
      const mainEyeG = getSharedGeom(THREE, 'cth_main_eye', () => new THREE.SphereGeometry(0.155, 12, 10));
      const subEyeG = getSharedGeom(THREE, 'cth_sub_eye', () => new THREE.SphereGeometry(0.072, 10, 8));
      const mainEyes = [];
      [-1, 1].forEach(side => {
        const me = new THREE.Mesh(mainEyeG, eyeMat);
        me.position.set(side * 0.34, -0.06, 0.58);
        me.rotation.y = side * 0.34;
        me.scale.set(1.05, 0.82, 0.85);
        idolHead.add(me);
        mainEyes.push({ mesh: me, baseRotY: side * 0.34 });

        // 2 малых глаза выше и шире
        const s1 = new THREE.Mesh(subEyeG, subEyeMat);
        s1.position.set(side * 0.48, 0.16, 0.48);
        const s2 = new THREE.Mesh(subEyeG, subEyeMat);
        s2.position.set(side * 0.22, 0.24, 0.62);
        s2.scale.setScalar(0.82);
        idolHead.add(s1, s2);
      });

      // Борода из 8 лицевых щупалец, расходящихся по бокам портала (центр открыт для вылета кубов!)
      const beardTendrils = [];
      const beardBaseG = getSharedGeom(THREE, 'cth_beard_tendril', () => createSculptedTube(THREE, [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.18, -0.34, 0.18),
        new THREE.Vector3(0.36, -0.78, 0.14),
        new THREE.Vector3(0.28, -1.16, 0.28)
      ], 16, 0.088, 6, u => Math.max(0.12, 1.0 - Math.pow(u, 1.1) * 0.86)).geom);

      for (let side of [-1, 1]) {
        for (let b = 0; b < 4; b++) {
          const bp = new THREE.Group();
          bp.position.set(side * (0.24 + b * 0.12), -0.44 + b * 0.04, 0.50 - b * 0.08);
          const bm = new THREE.Mesh(beardBaseG, skinMat);
          const sc = 0.96 - b * 0.12;
          bm.scale.set(side * sc, sc, sc);
          bp.add(bm);
          bp.rotation.z = side * (0.14 + b * 0.10);
          idolHead.add(bp);
          beardTendrils.push({ piv: bp, baseZ: bp.rotation.z, ph: b * 1.15 + (side > 0 ? 2.4 : 0) });
        }
      }

      // --- E) 6 БОЛЬШИХ СКУЛЬПТУРНЫХ ЩУПАЛЕЦ С ДВОЙНЫМ РЯДОМ ВОГНУТЫХ ПРИСОСОК ---
      const tentBundle = getSharedGeom(THREE, 'cth_tentacles_hd', () => {
        const specs = [
          // Нижние — тянутся вперёд вдоль бортов лотка
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.42, 0.28, 0.58),
            new THREE.Vector3(0.88, 0.74, 1.02),
            new THREE.Vector3(0.62, 1.24, 1.48),
            new THREE.Vector3(0.24, 1.16, 1.72)
          ],
          // Средние — взмывают дугой вверх и изгибаются наружу
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.54, 0.42, 0.36),
            new THREE.Vector3(1.12, 1.05, 0.52),
            new THREE.Vector3(0.96, 1.72, 0.78),
            new THREE.Vector3(0.56, 1.96, 0.96)
          ],
          // Верхние — обвивают корону монолита
          [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0.44, 0.48, 0.22),
            new THREE.Vector3(0.82, 1.02, 0.14),
            new THREE.Vector3(0.56, 1.48, 0.36),
            new THREE.Vector3(0.22, 1.62, 0.52)
          ]
        ];
        return specs.map(pts => createSculptedTube(THREE, pts, 28, 0.185, 9, u =>
          Math.max(0.08, Math.pow(1.0 - u, 1.05) * (1.0 + 0.08 * Math.sin(u * 26.0)))
        ));
      });
      const suckerG = getSharedGeom(THREE, 'cth_sucker_cup', () => createCuppedSuckerGeo(THREE));

      const tentaclePivots = [];
      const mountCfg = [
        { idx: 0, x: -1.16, y: 0.32, z: 0.42, rotY:  0.32, sc: 1.02, ph: 0.0 },
        { idx: 0, x:  1.16, y: 0.32, z: 0.42, rotY: -0.32, sc: 1.02, ph: 1.5 },
        { idx: 1, x: -1.26, y: 1.24, z: 0.08, rotY:  0.58, sc: 0.94, ph: 2.7 },
        { idx: 1, x:  1.26, y: 1.24, z: 0.08, rotY: -0.58, sc: 0.94, ph: 4.0 },
        { idx: 2, x: -0.96, y: 2.22, z: -0.18, rotY:  0.48, sc: 0.82, ph: 5.1 },
        { idx: 2, x:  0.96, y: 2.22, z: -0.18, rotY: -0.48, sc: 0.82, ph: 6.2 }
      ];
      mountCfg.forEach((mc, mIdx) => {
        const tb = tentBundle[mc.idx];
        const side = mc.x < 0 ? -1 : 1;
        const piv = new THREE.Group();
        piv.position.set(mc.x, mc.y, mc.z);
        piv.rotation.y = mc.rotY;

        const inner = new THREE.Group();
        inner.scale.set(side * mc.sc, mc.sc, mc.sc);
        const tMesh = new THREE.Mesh(tb.geom, skinMat);
        if (mIdx < 4) tMesh.castShadow = true;
        inner.add(tMesh);

        // Двойной ряд скульптурных вогнутых присосок вдоль внутренней стороны щупальца
        for (let k = 1; k <= 6; k++) {
          const u = 0.14 + k * 0.125;
          const pt = tb.curve.getPoint(u);
          const radAt = 0.185 * Math.pow(1.0 - u, 1.05);
          for (const row of [-1, 1]) {
            const sk = new THREE.Mesh(suckerG, suckerMat);
            sk.position.set(pt.x - radAt * 0.42, pt.y + row * radAt * 0.42, pt.z + radAt * 0.72);
            sk.rotation.x = Math.PI * 0.48;
            sk.rotation.z = row * 0.35;
            sk.scale.setScalar(Math.max(0.36, 1.05 - u * 0.68));
            inner.add(sk);
          }
        }
        piv.add(inner);
        towerGrp.add(piv);
        tentaclePivots.push({ piv, baseRotY: mc.rotY, ph: mc.ph, side });
      });

      animUpdate = (dt, elapsed, burstK, accentLight) => {
        const b = burstK || 0;
        vortexMat.uniforms.uTime.value = elapsed;
        vortexMat.uniforms.uBurst.value = b;
        const spd = 1.0 + b * 1.35;
        for (let i = 0; i < tentaclePivots.length; i++) {
          const tp = tentaclePivots[i];
          tp.piv.rotation.z = Math.sin(elapsed * 1.65 * spd + tp.ph) * (0.095 + b * 0.11);
          tp.piv.rotation.x = Math.cos(elapsed * 1.32 * spd + tp.ph) * (0.080 + b * 0.09);
          tp.piv.rotation.y = tp.baseRotY + Math.sin(elapsed * 1.10 + tp.ph) * 0.06;
        }
        for (let i = 0; i < beardTendrils.length; i++) {
          const bt = beardTendrils[i];
          bt.piv.rotation.z = bt.baseZ + Math.sin(elapsed * 2.2 * spd + bt.ph) * (0.09 + b * 0.10);
          bt.piv.rotation.x = Math.cos(elapsed * 1.7 + bt.ph) * 0.06;
        }
        const eyePulse = 1.38 + Math.sin(elapsed * 2.8) * 0.32 + b * 1.15;
        eyeMat.emissiveIntensity = eyePulse;
        subEyeMat.emissiveIntensity = 1.45 + Math.cos(elapsed * 3.6) * 0.38 + b * 1.0;
        suckerMat.emissiveIntensity = 0.78 + Math.sin(elapsed * 2.4) * 0.22 + b * 0.65;
        for (let i = 0; i < mainEyes.length; i++) {
          mainEyes[i].mesh.rotation.y = mainEyes[i].baseRotY + Math.sin(elapsed * 0.85) * 0.14;
        }
        if (accentLight) accentLight.intensity = 1.42 + Math.sin(elapsed * 2.6) * 0.24 + b * 1.45;
      };
    }

    const dispose = () => {
      // Освобождаем только локальные материалы; общие текстуры и геометрии остаются в кэше для 0 мс повторного открытия!
      ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} });
    };

    return {
      id: cleanId,
      group,
      isTower,
      towerTheme: cleanId === 'dragon_tower' ? 'dragon' : (cleanId === 'cthulhu_tower' ? 'cthulhu' : null),
      hasAnim,
      update: animUpdate,
      dispose
    };
  }

  // ================================================================
  // 6. ФОНОВЫЙ ПРОГРЕВ (ZERO-LAG ДО НАЖАТИЯ «БРОСИТЬ»!)
  // ================================================================
  function prewarmTray(eng, trayId, ensureTrayFn) {
    if (!eng || !eng.THREE || !eng.renderer || !ensureTrayFn) return;
    try {
      const prevId = eng.activeTrayObj ? eng.activeTrayObj.id : null;
      const obj = ensureTrayFn(eng, trayId || 'classic_oak');
      if (obj) applyLightProfile(eng.towerAccentLight, obj.id, false);
      // Компилируем все WebGL-шейдеры заранее (в простое, пока открыто меню!)
      if (typeof eng.renderer.compile === 'function') {
        eng.renderer.compile(eng.scene, eng.camera);
      }
      if (prevId && prevId !== (trayId || 'classic_oak') && document.getElementById('dice-fx-overlay')) {
        ensureTrayFn(eng, prevId);
      }
    } catch (e) {}
  }

  function schedulePrewarm(getEngFn, trayId, ensureTrayFn) {
    if (_prewarmTimer) clearTimeout(_prewarmTimer);
    _prewarmTimer = setTimeout(() => {
      _prewarmTimer = 0;
      const eng = typeof getEngFn === 'function' ? getEngFn() : null;
      if (!eng) return;
      prewarmTray(eng, trayId, ensureTrayFn);
    }, 40);
  }

  window.__DICE_TRAYS_HD = {
    version: '1.0',
    buildTrayOrTower,
    onTrayActivated(eng, obj) {
      if (eng && obj) applyLightProfile(eng.towerAccentLight, obj.id, false);
    },
    onInspectActivated(eng, obj) {
      if (eng && obj) applyLightProfile(eng.trayInspectAccentLight, obj.id, true);
    },
    prewarmTray,
    schedulePrewarm
  };

  // ================================================================
  // 7. ХИРУРГИЧЕСКИЙ ПАТЧЕР dice_fx_3d.js ПРИ ЛЕНИВОЙ ЗАГРУЗКЕ
  //    (Не трогает ни один из 55 скинов кубов и 100% совместим с dice_fx.js!)
  // ================================================================
  function patchDiceFx3dSource(src) {
    if (!src || src.indexOf('BUILD_CUSTOM_TRAY_OR_TOWER') === -1) return src;
    let out = src;

    // 1) Делегируем BUILD_CUSTOM_TRAY_OR_TOWER в наш HD-модуль (classic_oak остаётся оригинальным!)
    out = out.replace(
      /function BUILD_CUSTOM_TRAY_OR_TOWER\s*\(\s*THREE\s*,\s*trayId\s*,\s*trayRadius\s*=\s*3\.55\s*\)\s*\{/,
      `function BUILD_CUSTOM_TRAY_OR_TOWER(THREE, trayId, trayRadius = 3.55) {
if (window.__DICE_TRAYS_HD && typeof window.__DICE_TRAYS_HD.buildTrayOrTower === 'function') {
  const _hdObj = window.__DICE_TRAYS_HD.buildTrayOrTower(THREE, GET_TRAY_SKIN_BY_ID(trayId).id, trayRadius, typeof ENGINE !== 'undefined' ? ENGINE : null);
  if (_hdObj) return _hdObj;
}`
    );

    // 2) Расширяем кэш лотков с 4 до 8 (все 7 лотков/башен живут в памяти без пересборки) + активируем свет
    out = out.replace(
      /if\s*\(\s*eng\.trayCache\.size\s*>=\s*4\s*\)\s*\{/,
      'if (eng.trayCache.size >= 8) {'
    );
    out = out.replace(
      /eng\.activeTrayObj\s*=\s*obj;\s*\r?\n\s*eng\.renderer\.shadowMap\.needsUpdate\s*=\s*true;/,
      `eng.activeTrayObj = obj;
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.onTrayActivated) window.__DICE_TRAYS_HD.onTrayActivated(eng, obj);
eng.renderer.shadowMap.needsUpdate = true;`
    );

    // 3) Добавляем ПОСТОЯННЫЙ towerAccentLight в сцену при старте движка (0 мс перекомпиляции шейдеров!)
    out = out.replace(
      /elemPointLight\.position\.set\(0,\s*2\.3,\s*0\.4\);\s*\r?\n\s*scene\.add\(elemPointLight\);/,
      `elemPointLight.position.set(0, 2.3, 0.4);
scene.add(elemPointLight);
const towerAccentLight = new THREE.PointLight(0xff5a12, 0.0, 9.5);
towerAccentLight.position.set(0, 1.05, -2.05);
scene.add(towerAccentLight);`
    );
    out = out.replace(
      /THREE,\s*renderer,\s*scene,\s*envMap,\s*camera,\s*elemPointLight,/,
      'THREE, renderer, scene, envMap, camera, elemPointLight, towerAccentLight,'
    );

    // 4) Фикс ReferenceError pCursor/mCursor на tower_exit + передача towerAccentLight в update + улучшенная камера башен
    out = out.replace(
      /const pData = Array\.from\(\{ length: eng\.maxPts \}/,
      'let pCursor = 0, mCursor = 0;\nconst pData = Array.from({ length: eng.maxPts }'
    );
    out = out.replace(
      /if\s*\(\s*trayObj\.hasAnim\s*\)\s*trayObj\.update\(frameDt,\s*rawSec,\s*towerBurstK\);/,
      'if (trayObj.hasAnim) trayObj.update(frameDt, rawSec, towerBurstK, eng.towerAccentLight);'
    );
    out = out.replace(
      /const camBase = trayObj\.isTower \? new THREE\.Vector3\(0,\s*10\.9,\s*8\.6\) : new THREE\.Vector3\(0,\s*10\.3,\s*6\.7\);\s*\r?\n\s*const camLook = trayObj\.isTower \? new THREE\.Vector3\(0,\s*0\.35,\s*-0\.20\) : new THREE\.Vector3\(0,\s*-0\.35,\s*0\.78\);/,
      `const camBase = trayObj.isTower ? new THREE.Vector3(0, 11.4, 9.6) : new THREE.Vector3(0, 10.3, 6.7);
const camLook = trayObj.isTower ? new THREE.Vector3(0, 0.65, -0.35) : new THREE.Vector3(0, -0.35, 0.78);`
    );

    // 5) Прогрев активного лотка/башни и компиляция шейдеров при открытии меню и при смене лотка!
    out = out.replace(
      /GET_DIE_ATLAS_MATERIALS\(THREE,\s*skin,\s*sKey,\s*'normal'\);/,
      `GET_DIE_ATLAS_MATERIALS(THREE, skin, sKey, 'normal');
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.prewarmTray) {
  window.__DICE_TRAYS_HD.prewarmTray(eng, (window._diceState && window._diceState.trayId) || 'classic_oak', ENSURE_ENGINE_TRAY);
}`
    );
    out = out.replace(
      /try\s*\{\s*localStorage\.setItem\('dnd_dice_tray_skin_v1',\s*found\.id\);\s*\}\s*catch\s*\(e\)\s*\{\}/,
      `try { localStorage.setItem('dnd_dice_tray_skin_v1', found.id); } catch (e) {}
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.schedulePrewarm) {
  window.__DICE_TRAYS_HD.schedulePrewarm(() => ENGINE, found.id, ENSURE_ENGINE_TRAY);
}`
    );
    out = out.replace(
      /m\.classList\.add\('active'\);\s*\r?\n\s*RENDER_DICE_TRAY\(\);/,
      `m.classList.add('active');
RENDER_DICE_TRAY();
if (typeof WARMUP_ENGINE_IDLE === 'function') WARMUP_ENGINE_IDLE();
if (ENGINE && window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.schedulePrewarm) {
  window.__DICE_TRAYS_HD.schedulePrewarm(() => ENGINE, (window._diceState && window._diceState.trayId) || 'classic_oak', ENSURE_ENGINE_TRAY);
}`
    );

    // 6) Постоянный свет и центрирование 3D-осмотра башен на 360°
    out = out.replace(
      /tScene\.add\(tHemi,\s*tKey,\s*tRim\);/,
      `const tAccentLight = new THREE.PointLight(0xff5a12, 0.0, 10.5);
tAccentLight.position.set(0, 0.6, -1.0);
tScene.add(tHemi, tKey, tRim, tAccentLight);
eng.trayInspectAccentLight = tAccentLight;`
    );
    out = out.replace(
      /const previewTray = BUILD_CUSTOM_TRAY_OR_TOWER\(THREE,\s*trayId,\s*3\.55\);\s*\r?\n\s*previewTray\.group\.position\.set\(0,\s*previewTray\.isTower \? -0\.65 : -0\.15,\s*previewTray\.isTower \? 0\.55 : 0\);/,
      `const previewTray = BUILD_CUSTOM_TRAY_OR_TOWER(THREE, trayId, 3.55);
previewTray.group.position.set(0, previewTray.isTower ? -0.65 : -0.15, previewTray.isTower ? 1.05 : 0);
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.onInspectActivated) {
  window.__DICE_TRAYS_HD.onInspectActivated(eng, previewTray);
}`
    );
    out = out.replace(
      /eng\.trayInspectCamera\.lookAt\(0,\s*previewTray\.isTower \? 0\.45 : -0\.1,\s*0\);\s*\r?\n\s*if\s*\(\s*previewTray\.hasAnim\s*\)\s*previewTray\.update\(dt,\s*elapsed,\s*0\);/,
      `eng.trayInspectCamera.lookAt(0, previewTray.isTower ? 0.62 : -0.1, 0);
if (previewTray.hasAnim) previewTray.update(dt, elapsed, 0, eng.trayInspectAccentLight);`
    );

    return out;
  }

  // Перехватываем загрузку dice_fx_3d.js из dice_fx.js — чистая in-memory подмена без риска сломать 550 КБ файл!
  const origAppend = document.head.appendChild.bind(document.head);
  document.head.appendChild = function(node) {
    if (
      node &&
      node.tagName === 'SCRIPT' &&
      typeof node.src === 'string' &&
      /dice_fx_3d\.js(\?|$)/i.test(node.src) &&
      !node.dataset.dfxHdBypass
    ) {
      const targetUrl = node.src;
      const onOk = node.onload;
      const onErr = node.onerror;
      fetch(targetUrl)
        .then(r => {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(rawSrc => {
          const patched = patchDiceFx3dSource(rawSrc);
          const sc = document.createElement('script');
          sc.dataset.dfxHdBypass = '1';
          sc.textContent = patched;
          origAppend(sc);
          if (typeof onOk === 'function') onOk.call(node);
        })
        .catch(() => {
          // Фоллбэк (например, при открытии локально через file://)
          node.dataset.dfxHdBypass = '1';
          origAppend(node);
          if (typeof onErr === 'function' && !node.src) onErr.call(node);
        });
      return node;
    }
    return origAppend(node);
  };
})();
