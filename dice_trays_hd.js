// ================================================================
// 🏛️🐉🐙 dice_trays_hd.js v2.1 — HD 3D-Лотки, Интеграция Коллекционных Башен
//    Дракона (dice_tower_dragon.js) и Ктулху (dice_tower_cthulhu.js) +
//    Плавная 5-фазная физика броска через башню (0 дёрганий, 0 исчезновений!)
// ================================================================
(function INIT_DICE_TRAYS_HD_V2() {
  if (window.__DICE_TRAYS_HD_INIT) return;
  window.__DICE_TRAYS_HD_INIT = true;

  // Страховка от ReferenceError (pCursor / mCursor в оригинальном dice_fx_3d.js)
  if (typeof window.pCursor === 'undefined') window.pCursor = 0;
  if (typeof window.mCursor === 'undefined') window.mCursor = 0;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};
  const NOISE_PATTERNS = {};
  let _prewarmTimer = 0;

  // ================================================================
  // 1. БЫСТРЫЕ ГЕНЕРАТОРЫ ШУМА И PBR-ТЕКСТУР ДЛЯ 6 АРЕН
  // ================================================================
  function makeRng(seedStr) {
    let s = 48271;
    const str = String(seedStr || 'hd2');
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
    const rnd = makeRng('tile2_' + kind);
    if (kind === 'pebble') {
      c.clearRect(0, 0, 128, 128);
      for (let i = 0; i < 420; i++) {
        const x = rnd() * 128, y = rnd() * 128, r = 1.1 + rnd() * 2.2;
        c.fillStyle = i % 2 === 0 ? 'rgba(255,210,165,0.065)' : 'rgba(12,4,0,0.14)';
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
      NOISE_PATTERNS[kind] = cv;
      return cv;
    }
    const img = c.createImageData(128, 128);
    const d = img.data;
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
      ? Math.min(16, eng.renderer.capabilities.getMaxAnisotropy() || 8) : 8;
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

  function getStarSprite(THREE) {
    if (TEX_CACHE._starSpr) return TEX_CACHE._starSpr;
    const cv = document.createElement('canvas'); cv.width = 96; cv.height = 96;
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
    const rnd = makeRng('hd2_tray_' + trayId);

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
      const g = fc.createRadialGradient(384, 384, 20, 384, 384, 415);
      g.addColorStop(0, '#784626'); g.addColorStop(0.48, '#5a3118'); g.addColorStop(0.80, '#3a1d0d'); g.addColorStop(1, '#1d0d05');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patPebble; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      for (let i = 0; i < 24; i++) {
        const x1 = 110 + rnd() * 548, y1 = 110 + rnd() * 548, a = rnd() * Math.PI * 2, len = 18 + rnd() * 55;
        fc.strokeStyle = i % 2 === 0 ? 'rgba(185,126,78,0.09)' : 'rgba(18,7,2,0.16)';
        fc.lineWidth = 1.2 + rnd() * 1.4;
        fc.beginPath(); fc.moveTo(x1, y1); fc.lineTo(x1 + Math.cos(a) * len, y1 + Math.sin(a) * len); fc.stroke();
      }
      fc.save(); fc.translate(384, 384);
      fbc.save(); fbc.translate(256, 256); fbc.scale(512 / 768, 512 / 768);
      fc.strokeStyle = 'rgba(218,170,108,0.16)'; fc.lineWidth = 1.1;
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16;
        fc.beginPath(); fc.moveTo(Math.cos(a) * 192, Math.sin(a) * 192); fc.lineTo(Math.cos(a) * 308, Math.sin(a) * 308); fc.stroke();
      }
      [226, 214, 190, 182].forEach((r, idx) => {
        fc.strokeStyle = idx % 2 === 0 ? 'rgba(20,8,2,0.72)' : 'rgba(228,184,118,0.48)';
        fc.lineWidth = idx === 0 ? 4.5 : (idx === 1 ? 2.4 : 1.8);
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fbc.strokeStyle = idx % 2 === 0 ? '#242424' : '#e4e4e4'; fbc.lineWidth = idx === 0 ? 5.5 : 2.8;
        fbc.beginPath(); fbc.arc(0, 0, r, 0, Math.PI * 2); fbc.stroke();
      });
      for (let k = 0; k < 72; k++) {
        const a = (Math.PI * 2 * k) / 72, r0 = k % 6 === 0 ? 190 : 200;
        fc.strokeStyle = k % 6 === 0 ? 'rgba(242,202,134,0.58)' : 'rgba(210,164,104,0.28)';
        fc.lineWidth = k % 6 === 0 ? 2.2 : 1.1;
        fc.beginPath(); fc.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); fc.lineTo(Math.cos(a) * 213, Math.sin(a) * 213); fc.stroke();
      }
      for (let pass = 0; pass < 2; pass++) {
        const offset = pass === 0 ? Math.PI / 8 : 0;
        for (let k = 0; k < 8; k++) {
          const a = offset + (Math.PI * 2 * k) / 8;
          const len = pass === 0 ? 118 : (k % 2 === 0 ? 182 : 142);
          const wAng = pass === 0 ? 0.14 : (k % 2 === 0 ? 0.21 : 0.17);
          const baseR = pass === 0 ? 28 : 42;
          fc.fillStyle = pass === 1 && k % 2 === 0 ? 'rgba(232,188,120,0.44)' : 'rgba(196,144,86,0.28)';
          fc.beginPath(); fc.moveTo(0, 0); fc.lineTo(Math.cos(a - wAng) * baseR, Math.sin(a - wAng) * baseR); fc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fc.closePath(); fc.fill();
          fc.fillStyle = 'rgba(26,11,4,0.58)';
          fc.beginPath(); fc.moveTo(0, 0); fc.lineTo(Math.cos(a + wAng) * baseR, Math.sin(a + wAng) * baseR); fc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fc.closePath(); fc.fill();
          fc.strokeStyle = 'rgba(240,198,132,0.55)'; fc.lineWidth = 1.4;
          fc.beginPath(); fc.moveTo(Math.cos(a - wAng) * baseR, Math.sin(a - wAng) * baseR); fc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fc.lineTo(Math.cos(a + wAng) * baseR, Math.sin(a + wAng) * baseR); fc.stroke();
          fbc.strokeStyle = '#ececec'; fbc.lineWidth = 3.2; fbc.beginPath(); fbc.moveTo(0, 0); fbc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fbc.stroke();
        }
      }
      fc.fillStyle = '#33190b'; fc.beginPath(); fc.arc(0, 0, 24, 0, Math.PI * 2); fc.fill();
      fc.strokeStyle = '#dfb068'; fc.lineWidth = 3.2; fc.stroke();
      fc.fillStyle = '#e5bc78'; fc.beginPath(); fc.arc(0, 0, 9, 0, Math.PI * 2); fc.fill();
      fc.font = 'bold 26px Georgia, serif'; fc.textAlign = 'center'; fc.textBaseline = 'middle';
      [['N', 0, -252], ['S', 0, 252], ['E', 252, 0], ['W', -252, 0]].forEach(([ch, lx, ly]) => {
        fc.fillStyle = 'rgba(18,7,2,0.72)'; fc.fillText(ch, lx + 2, ly + 2);
        fc.fillStyle = 'rgba(242,202,138,0.74)'; fc.fillText(ch, lx, ly);
      });
      fc.restore(); fbc.restore();

      drawOctPath(fc, 384, 384, 344); fc.strokeStyle = 'rgba(14,5,1,0.78)'; fc.lineWidth = 6.5; fc.stroke();
      drawOctPath(fbc, 256, 256, 229); fbc.strokeStyle = '#202020'; fbc.lineWidth = 5.0; fbc.stroke();
      [332, 316].forEach((rr, idx) => {
        fc.save(); fc.setLineDash(idx === 0 ? [11, 7] : [7, 7]); drawOctPath(fc, 384, 384, rr);
        fc.strokeStyle = idx === 0 ? 'rgba(245,214,166,0.88)' : 'rgba(220,178,120,0.42)';
        fc.lineWidth = idx === 0 ? 3.2 : 1.6; fc.stroke(); fc.restore();
        fbc.save(); fbc.setLineDash([8, 5]); drawOctPath(fbc, 256, 256, rr * (512 / 768));
        fbc.strokeStyle = '#ffffff'; fbc.lineWidth = idx === 0 ? 3.2 : 1.8; fbc.stroke(); fbc.restore();
      });

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#5a331a'); wg.addColorStop(0.35, '#422310'); wg.addColorStop(0.75, '#2d1609'); wg.addColorStop(1, '#1a0c04');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('pebble'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      [34, 222].forEach(yy => {
        wc.strokeStyle = 'rgba(12,4,0,0.75)'; wc.lineWidth = 5; wc.beginPath(); wc.moveTo(0, yy); wc.lineTo(512, yy); wc.stroke();
        wc.save(); wc.setLineDash([12, 7]); wc.strokeStyle = 'rgba(245,214,166,0.84)'; wc.lineWidth = 2.6;
        wc.beginPath(); wc.moveTo(0, yy); wc.lineTo(512, yy); wc.stroke(); wc.restore();
        wbc.save(); wbc.setLineDash([12, 7]); wbc.strokeStyle = '#ffffff'; wbc.lineWidth = 3.2;
        wbc.beginPath(); wbc.moveTo(0, yy); wbc.lineTo(512, yy); wbc.stroke(); wbc.restore();
      });

    } else if (trayId === 'marble_temple') {
      const g = fc.createRadialGradient(384, 384, 24, 384, 384, 425);
      g.addColorStop(0, '#faf8f2'); g.addColorStop(0.55, '#e8e2d5'); g.addColorStop(0.88, '#cbc2b2'); g.addColorStop(1, '#a89f8f');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      for (let i = 0; i < 18; i++) {
        const x = rnd() * 768, y = rnd() * 768, r = 60 + rnd() * 140;
        const mg = fc.createRadialGradient(x, y, 4, x, y, r);
        mg.addColorStop(0, i % 3 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(135,126,114,0.10)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
        fc.fillStyle = mg; fc.beginPath(); fc.arc(x, y, r, 0, Math.PI * 2); fc.fill();
      }
      for (let v = 0; v < 34; v++) {
        let px = rnd() * 768, py = rnd() * 768;
        const isGold = v % 5 === 0, angBase = 0.55 + (rnd() - 0.5) * 0.7;
        fc.strokeStyle = isGold ? 'rgba(212,168,68,0.44)' : 'rgba(104,98,90,0.20)';
        fc.lineWidth = isGold ? 1.8 : (0.9 + rnd() * 2.4);
        fc.beginPath(); fc.moveTo(px, py);
        for (let st = 0; st < 8; st++) {
          const a = angBase + (rnd() - 0.5) * 0.95, len = 32 + rnd() * 68;
          px += Math.cos(a) * len; py += Math.sin(a) * len; fc.lineTo(px, py);
        }
        fc.stroke();
      }
      drawOctPath(fc, 384, 384, 342); fc.strokeStyle = '#b9892c'; fc.lineWidth = 10; fc.stroke();
      drawOctPath(fc, 384, 384, 342); fc.strokeStyle = '#fae084'; fc.lineWidth = 4; fc.stroke();
      drawOctPath(fc, 384, 384, 314); fc.strokeStyle = '#c89a3c'; fc.lineWidth = 3.5; fc.stroke();
      drawOctPath(fbc, 256, 256, 228); fbc.strokeStyle = '#262626'; fbc.lineWidth = 7; fbc.stroke();

      fc.save(); fc.translate(384, 384);
      for (let k = 0; k < 48; k++) {
        const a = (Math.PI * 2 * k) / 48;
        fc.strokeStyle = k % 2 === 0 ? '#c89b3c' : 'rgba(164,122,42,0.65)'; fc.lineWidth = 2.6;
        fc.beginPath(); fc.moveTo(Math.cos(a) * 186, Math.sin(a) * 186); fc.lineTo(Math.cos(a) * 216, Math.sin(a) * 216); fc.stroke();
      }
      fc.strokeStyle = 'rgba(26,64,52,0.34)'; fc.lineWidth = 26; fc.beginPath(); fc.arc(0, 0, 201, 0, Math.PI * 2); fc.stroke();
      [216, 186, 146].forEach((r, idx) => {
        fc.strokeStyle = idx < 2 ? '#d4a644' : 'rgba(212,166,68,0.65)'; fc.lineWidth = idx === 0 ? 4.5 : 2.8;
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fbc.strokeStyle = '#383838'; fbc.lineWidth = 3.5; fbc.beginPath(); fbc.arc(256, 256, r * (512 / 768), 0, Math.PI * 2); fbc.stroke();
      });
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16, len = k % 2 === 0 ? 132 : 88;
        fc.fillStyle = k % 2 === 0 ? 'rgba(214,168,66,0.42)' : 'rgba(214,168,66,0.22)';
        fc.beginPath(); fc.moveTo(0, 0); fc.lineTo(Math.cos(a - 0.09) * 32, Math.sin(a - 0.09) * 32); fc.lineTo(Math.cos(a) * len, Math.sin(a) * len); fc.lineTo(Math.cos(a + 0.09) * 32, Math.sin(a + 0.09) * 32); fc.closePath(); fc.fill();
        fc.strokeStyle = '#c89b3c'; fc.lineWidth = 1.5; fc.stroke();
      }
      fc.fillStyle = '#e5bf62'; fc.beginPath(); fc.arc(0, 0, 22, 0, Math.PI * 2); fc.fill();
      fc.strokeStyle = '#8a621c'; fc.lineWidth = 2.5; fc.stroke();
      fc.restore();

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#f7f4ec'); wg.addColorStop(0.5, '#dfd9cb'); wg.addColorStop(1, '#b8b0a0');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      for (let v = 0; v < 18; v++) {
        wc.strokeStyle = v % 4 === 0 ? 'rgba(210,166,68,0.34)' : 'rgba(95,88,80,0.18)'; wc.lineWidth = 1.6;
        wc.beginPath(); wc.moveTo(rnd() * 512, 0); wc.bezierCurveTo(rnd() * 512, 85, rnd() * 512, 170, rnd() * 512, 256); wc.stroke();
      }
      wc.fillStyle = '#c89b3c'; wc.fillRect(0, 18, 512, 6); wc.fillRect(0, 44, 512, 4);
      wc.strokeStyle = '#b48224'; wc.lineWidth = 3;
      for (let x = 8; x < 512; x += 28) wc.strokeRect(x, 26, 16, 16);
      wbc.fillStyle = '#ffffff'; wbc.fillRect(0, 18, 512, 28);

    } else if (trayId === 'frozen_lake') {
      hasFloorEm = true; hasWallEm = true;
      const g = fc.createRadialGradient(384, 384, 18, 384, 384, 420);
      g.addColorStop(0, '#092d4a'); g.addColorStop(0.38, '#10496e'); g.addColorStop(0.72, '#1d6c92'); g.addColorStop(0.92, '#7fd6f0'); g.addColorStop(1, '#d8f6ff');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      const eg = fec.createRadialGradient(256, 256, 10, 256, 256, 238);
      eg.addColorStop(0, 'rgba(18,165,220,0.34)'); eg.addColorStop(0.58, 'rgba(34,211,238,0.22)'); eg.addColorStop(1, 'rgba(186,245,255,0.38)');
      fec.fillStyle = eg; fec.fillRect(0, 0, 512, 512);
      for (let b = 0; b < 95; b++) {
        const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * 310;
        fc.fillStyle = `rgba(210,248,255,${0.12 + rnd() * 0.30})`;
        fc.beginPath(); fc.arc(384 + Math.cos(ang) * rad, 384 + Math.sin(ang) * rad, 1.6 + rnd() * 5.2, 0, Math.PI * 2); fc.fill();
      }
      for (let k = 0; k < 28; k++) {
        let px = 384 + (rnd() - 0.5) * 460, py = 384 + (rnd() - 0.5) * 460;
        const ang = rnd() * Math.PI * 2, pts = [[px, py]];
        for (let st = 0; st < 5; st++) {
          const len = 30 + rnd() * 64, a2 = ang + (rnd() - 0.5) * 0.85;
          px += Math.cos(a2) * len; py += Math.sin(a2) * len; pts.push([px, py]);
        }
        const trace = (ctx2, sc) => { ctx2.beginPath(); pts.forEach((p, idx) => idx === 0 ? ctx2.moveTo(p[0] * sc, p[1] * sc) : ctx2.lineTo(p[0] * sc, p[1] * sc)); ctx2.stroke(); };
        fc.strokeStyle = 'rgba(4,24,44,0.58)'; fc.lineWidth = 4.2; trace(fc, 1);
        fc.strokeStyle = 'rgba(232,252,255,0.88)'; fc.lineWidth = 1.6; trace(fc, 1);
        fbc.strokeStyle = '#141414'; fbc.lineWidth = 3.2; trace(fbc, 512 / 768);
        fec.strokeStyle = 'rgba(130,238,255,0.68)'; fec.lineWidth = 2.0; trace(fec, 512 / 768);
      }
      drawOctPath(fc, 384, 384, 338); fc.strokeStyle = 'rgba(224,250,255,0.82)'; fc.lineWidth = 14; fc.stroke();
      drawOctPath(fc, 384, 384, 326); fc.strokeStyle = 'rgba(125,211,252,0.65)'; fc.lineWidth = 3; fc.stroke();

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#c8f0ff'); wg.addColorStop(0.18, '#5582a0'); wg.addColorStop(0.55, '#1d364d'); wg.addColorStop(1, '#0b1826');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      wc.strokeStyle = 'rgba(186,246,255,0.52)'; wc.lineWidth = 2.2;
      wec.strokeStyle = 'rgba(56,216,255,0.62)'; wec.lineWidth = 2.4;
      for (let x = 24; x < 512; x += 64) {
        wc.beginPath(); wc.moveTo(x, 65); wc.lineTo(x + 14, 128); wc.lineTo(x - 6, 196); wc.stroke();
        wec.beginPath(); wec.moveTo(x, 65); wec.lineTo(x + 14, 128); wec.lineTo(x - 6, 196); wec.stroke();
      }

    } else if (trayId === 'star_chart') {
      hasFloorEm = true; hasWallEm = true;
      const g = fc.createRadialGradient(384, 384, 24, 384, 384, 425);
      g.addColorStop(0, '#18184d'); g.addColorStop(0.50, '#0c0c2e'); g.addColorStop(0.85, '#07061c'); g.addColorStop(1, '#03030d');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      const nebCols = ['rgba(124,58,237,0.24)', 'rgba(37,99,235,0.24)', 'rgba(14,165,233,0.16)', 'rgba(217,70,239,0.14)'];
      for (let n = 0; n < 11; n++) {
        const nx = 140 + rnd() * 488, ny = 140 + rnd() * 488, nr = 85 + rnd() * 145;
        const ng = fc.createRadialGradient(nx, ny, 4, nx, ny, nr);
        ng.addColorStop(0, nebCols[n % nebCols.length]); ng.addColorStop(1, 'rgba(0,0,0,0)');
        fc.fillStyle = ng; fc.beginPath(); fc.arc(nx, ny, nr, 0, Math.PI * 2); fc.fill();
      }
      fc.save(); fc.translate(384, 384);
      fec.save(); fec.translate(256, 256); fec.scale(512 / 768, 512 / 768);
      [334, 322, 286, 232, 168, 94].forEach((r, idx) => {
        const isGold = idx < 3 || idx === 5;
        fc.strokeStyle = isGold ? 'rgba(244,206,118,0.78)' : 'rgba(147,197,253,0.38)'; fc.lineWidth = idx === 0 ? 3.8 : (idx === 2 ? 2.4 : 1.5);
        fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fec.strokeStyle = isGold ? 'rgba(244,200,104,0.58)' : 'rgba(96,165,250,0.35)'; fec.lineWidth = idx === 0 ? 2.8 : 1.4;
        fec.beginPath(); fec.arc(0, 0, r, 0, Math.PI * 2); fec.stroke();
      });
      fc.strokeStyle = 'rgba(250,218,136,0.58)'; fc.lineWidth = 2.0; fc.beginPath(); fc.arc(38, -26, 224, 0, Math.PI * 2); fc.stroke();
      fec.strokeStyle = 'rgba(250,204,104,0.42)'; fec.lineWidth = 1.6; fec.beginPath(); fec.arc(38, -26, 224, 0, Math.PI * 2); fec.stroke();
      for (let k = 0; k < 72; k++) {
        const a = (Math.PI * 2 * k) / 72, isMaj = k % 6 === 0, r0 = isMaj ? 286 : 308;
        fc.strokeStyle = isMaj ? 'rgba(248,214,130,0.75)' : 'rgba(232,196,118,0.34)'; fc.lineWidth = isMaj ? 2.2 : 1.1;
        fc.beginPath(); fc.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); fc.lineTo(Math.cos(a) * 322, Math.sin(a) * 322); fc.stroke();
        if (isMaj) {
          const aMid = a + Math.PI / 12;
          fc.fillStyle = '#fde68a'; fc.beginPath(); fc.arc(Math.cos(aMid) * 304, Math.sin(aMid) * 304, 4.2, 0, Math.PI * 2); fc.fill();
          fec.fillStyle = '#fde047'; fec.beginPath(); fec.arc(Math.cos(aMid) * 304, Math.sin(aMid) * 304, 4.5, 0, Math.PI * 2); fec.fill();
        }
      }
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
      for (let i = 0; i < 160; i++) {
        const ang = rnd() * Math.PI * 2, rad = Math.sqrt(rnd()) * 324;
        const sx = Math.cos(ang) * rad, sy = Math.sin(ang) * rad, sr = 0.8 + rnd() * 2.1;
        const col = i % 5 === 0 ? '#fde68a' : (i % 7 === 0 ? '#93c5fd' : '#ffffff');
        fc.fillStyle = col; fc.beginPath(); fc.arc(sx, sy, sr, 0, Math.PI * 2); fc.fill();
        if (sr > 1.8) { fec.fillStyle = col; fec.beginPath(); fec.arc(sx, sy, sr, 0, Math.PI * 2); fec.fill(); }
      }
      fc.restore(); fec.restore();

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#1c234d'); wg.addColorStop(0.5, '#0e1330'); wg.addColorStop(1, '#060816');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = '#d9b25a'; wc.fillRect(0, 24, 512, 5); wc.fillRect(0, 226, 512, 5);
      wec.fillStyle = 'rgba(245,204,104,0.45)'; wec.fillRect(0, 24, 512, 4); wec.fillRect(0, 226, 512, 4);
      for (let m = 0; m < 4; m++) {
        const mx = 64 + m * 128, my = 128;
        wc.strokeStyle = 'rgba(238,200,112,0.75)'; wc.lineWidth = 2.4; wc.beginPath(); wc.arc(mx, my, 24, 0, Math.PI * 2); wc.stroke();
        wc.fillStyle = '#f5d478'; wc.beginPath(); wc.arc(mx, my, 17, 0, Math.PI * 2); wc.fill();
        if (m !== 2) { wc.fillStyle = '#0e1330'; wc.beginPath(); wc.arc(mx + (m === 0 ? 7 : -7), my, 15, 0, Math.PI * 2); wc.fill(); }
        wec.fillStyle = 'rgba(253,224,71,0.52)'; wec.beginPath(); wec.arc(mx, my, 14, 0, Math.PI * 2); wec.fill();
      }

    } else if (trayId === 'dragon_tower') {
      hasFloorEm = true; hasWallEm = true;
      // Вулканический сланцевый пол с лавовыми прожилками, выходящими из-под ворот цитадели
      const g = fc.createRadialGradient(384, 220, 20, 384, 384, 425);
      g.addColorStop(0, '#361912'); g.addColorStop(0.42, '#1e191f'); g.addColorStop(0.82, '#141319'); g.addColorStop(1, '#09090d');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patStone; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      const mg = fec.createRadialGradient(256, 78, 12, 256, 136, 175);
      mg.addColorStop(0, 'rgba(255,146,28,0.88)'); mg.addColorStop(0.45, 'rgba(234,64,12,0.38)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      fec.fillStyle = mg; fec.fillRect(0, 0, 512, 512);

      for (let k = 0; k < 18; k++) {
        let px = 384 + (rnd() - 0.5) * 320, py = 110 + rnd() * 340;
        const ang = Math.PI * 0.5 + (rnd() - 0.5) * 2.2, pts = [[px, py]];
        for (let st = 0; st < 5; st++) {
          const a2 = ang + (rnd() - 0.5) * 0.92, len = 32 + rnd() * 58;
          px += Math.cos(a2) * len; py += Math.sin(a2) * len; pts.push([px, py]);
        }
        const drawPts = (ctx2, sc) => { ctx2.beginPath(); pts.forEach((p, idx) => idx === 0 ? ctx2.moveTo(p[0] * sc, p[1] * sc) : ctx2.lineTo(p[0] * sc, p[1] * sc)); ctx2.stroke(); };
        fc.lineCap = 'round'; fbc.lineCap = 'round'; fec.lineCap = 'round';
        fc.strokeStyle = '#7c1808'; fc.lineWidth = 8.5; drawPts(fc, 1);
        fc.strokeStyle = '#ea580c'; fc.lineWidth = 4.4; drawPts(fc, 1);
        fc.strokeStyle = '#fef08a'; fc.lineWidth = 1.6; drawPts(fc, 1);
        fbc.strokeStyle = '#101010'; fbc.lineWidth = 6.5; drawPts(fbc, 512 / 768);
        fec.strokeStyle = '#ff4808'; fec.lineWidth = 5.4; drawPts(fec, 512 / 768);
        fec.strokeStyle = '#fff08a'; fec.lineWidth = 2.0; drawPts(fec, 512 / 768);
      }
      drawOctPath(fc, 384, 384, 336); fc.strokeStyle = 'rgba(234,88,12,0.75)'; fc.lineWidth = 5.5; fc.stroke();
      drawOctPath(fec, 256, 256, 224); fec.strokeStyle = 'rgba(255,98,20,0.78)'; fec.lineWidth = 4.2; fec.stroke();

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#30323c'); wg.addColorStop(0.5, '#1f2029'); wg.addColorStop(1, '#101016');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      const rows = 4, rowH = 256 / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        wc.strokeStyle = 'rgba(4,4,8,0.88)'; wc.lineWidth = 4; wc.beginPath(); wc.moveTo(0, y0); wc.lineTo(512, y0); wc.stroke();
        wbc.strokeStyle = '#141414'; wbc.lineWidth = 5; wbc.beginPath(); wbc.moveTo(0, y0); wbc.lineTo(512, y0); wbc.stroke();
        const off = (r % 2) * 44;
        for (let x = off; x < 512; x += 88) {
          wc.beginPath(); wc.moveTo(x, y0); wc.lineTo(x, y0 + rowH); wc.stroke();
          wbc.beginPath(); wbc.moveTo(x, y0); wbc.lineTo(x, y0 + rowH); wbc.stroke();
          wc.fillStyle = 'rgba(170,185,215,0.08)'; wc.fillRect(x + 3, y0 + 3, 82, 5);
        }
      }
      wec.strokeStyle = 'rgba(255,78,12,0.48)'; wec.lineWidth = 2.4;
      for (let k = 0; k < 5; k++) {
        const x0 = 40 + k * 98;
        wec.beginPath(); wec.moveTo(x0, 256); wec.lineTo(x0 + 18, 170); wec.lineTo(x0 - 12, 92); wec.lineTo(x0 + 8, 22); wec.stroke();
      }

    } else if (trayId === 'cthulhu_tower') {
      hasFloorEm = true; hasWallEm = true;
      const g = fc.createRadialGradient(384, 340, 24, 384, 384, 425);
      g.addColorStop(0, '#133b3e'); g.addColorStop(0.50, '#0a212a'); g.addColorStop(0.85, '#06121a'); g.addColorStop(1, '#03080e');
      fc.fillStyle = g; fc.fillRect(0, 0, 768, 768);
      fc.fillStyle = patStone; fc.fillRect(0, 0, 768, 768);
      fbc.fillStyle = patBump; fbc.fillRect(0, 0, 512, 512);

      fc.save(); fc.translate(384, 384);
      fec.save(); fec.translate(256, 256); fec.scale(512 / 768, 512 / 768);
      fbc.save(); fbc.translate(256, 256); fbc.scale(512 / 768, 512 / 768);
      [330, 286, 214, 134].forEach((r, idx) => {
        const col = idx === 1 ? 'rgba(168,85,247,0.72)' : 'rgba(45,212,191,0.78)';
        fc.strokeStyle = 'rgba(2,10,14,0.85)'; fc.lineWidth = idx === 0 ? 11 : 7; fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fc.strokeStyle = col; fc.lineWidth = idx === 0 ? 4.4 : 2.6; fc.beginPath(); fc.arc(0, 0, r, 0, Math.PI * 2); fc.stroke();
        fec.strokeStyle = col; fec.lineWidth = idx === 0 ? 4.2 : 2.6; fec.beginPath(); fec.arc(0, 0, r, 0, Math.PI * 2); fec.stroke();
        fbc.strokeStyle = '#141414'; fbc.lineWidth = 8; fbc.beginPath(); fbc.arc(0, 0, r, 0, Math.PI * 2); fbc.stroke();
      });
      const drawElderStar = (ctx2, col, lw) => {
        ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.beginPath();
        [0, 2, 4, 1, 3, 0].forEach((vi, i) => {
          const a = -Math.PI / 2 + (vi * Math.PI * 2) / 5;
          if (i === 0) ctx2.moveTo(Math.cos(a) * 198, Math.sin(a) * 198); else ctx2.lineTo(Math.cos(a) * 198, Math.sin(a) * 198);
        });
        ctx2.stroke();
      };
      drawElderStar(fc, 'rgba(3,12,18,0.88)', 9); drawElderStar(fc, 'rgba(45,212,191,0.78)', 3.2);
      drawElderStar(fec, 'rgba(45,212,191,0.86)', 3.6); drawElderStar(fbc, '#141414', 8);
      for (let k = 0; k < 16; k++) {
        const a = (Math.PI * 2 * k) / 16, gx = Math.cos(a) * 308, gy = Math.sin(a) * 308;
        const drawGlyph = (ctx2, col, lw) => {
          ctx2.save(); ctx2.translate(gx, gy); ctx2.rotate(a + Math.PI / 2);
          ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.lineCap = 'round';
          ctx2.beginPath(); ctx2.moveTo(0, -12); ctx2.lineTo(0, 12); ctx2.moveTo(-8, -4); ctx2.lineTo(0, -12); ctx2.lineTo(8, -4);
          if (k % 2 === 0) { ctx2.moveTo(-7, 6); ctx2.lineTo(7, 6); } else { ctx2.moveTo(-6, 10); ctx2.lineTo(6, 0); }
          ctx2.stroke(); ctx2.restore();
        };
        drawGlyph(fc, '#5eead4', 2.6); drawGlyph(fec, k % 3 === 0 ? '#c084fc' : '#2dd4bf', 2.8);
      }
      fc.restore(); fec.restore(); fbc.restore();

      const wg = wc.createLinearGradient(0, 0, 0, 256);
      wg.addColorStop(0, '#1e4247'); wg.addColorStop(0.5, '#10262e'); wg.addColorStop(1, '#071217');
      wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);
      wc.fillStyle = wc.createPattern(getNoiseTile('stone'), 'repeat'); wc.fillRect(0, 0, 512, 256);
      wbc.fillStyle = wbc.createPattern(getNoiseTile('bump'), 'repeat'); wbc.fillRect(0, 0, 512, 256);
      for (let r = 0; r < 3; r++) {
        const y0 = r * 86;
        wc.strokeStyle = 'rgba(3,10,14,0.86)'; wc.lineWidth = 5; wc.beginPath(); wc.moveTo(0, y0); wc.lineTo(512, y0 + (r % 2 === 0 ? 8 : -8)); wc.stroke();
        wbc.strokeStyle = '#121212'; wbc.lineWidth = 6; wbc.beginPath(); wbc.moveTo(0, y0); wbc.lineTo(512, y0 + (r % 2 === 0 ? 8 : -8)); wbc.stroke();
      }
      for (let x = 36; x < 512; x += 96) {
        wc.strokeStyle = 'rgba(3,10,14,0.82)'; wc.lineWidth = 4; wc.beginPath(); wc.moveTo(x, 0); wc.lineTo(x + 14, 256); wc.stroke();
        wec.strokeStyle = x % 192 === 36 ? 'rgba(168,85,247,0.68)' : 'rgba(45,212,191,0.72)'; wec.lineWidth = 2.6;
        wec.beginPath(); wec.moveTo(x + 48, 52); wec.lineTo(x + 48, 204); wec.moveTo(x + 34, 88); wec.lineTo(x + 62, 114); wec.moveTo(x + 62, 152); wec.lineTo(x + 34, 178); wec.stroke();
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
  // 2. ГЕОМЕТРИИ И GLSL-ШЕЙДЕРЫ ДЛЯ 4 HD-ЛОТКОВ
  // ================================================================
  function getSharedGeom(THREE, key, builderFn) {
    if (GEOM_CACHE[key]) return GEOM_CACHE[key];
    const g = builderFn();
    GEOM_CACHE[key] = g;
    return g;
  }

  function createFlutedColumnGeo(THREE, rTop, rBot, height, flutes) {
    const g = new THREE.CylinderGeometry(rTop, rBot, height, flutes * 3, 1, false);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), r = Math.hypot(x, z);
      if (r < 0.01) continue;
      const yFade = 1.0 - Math.pow(Math.abs(y) / (height * 0.5), 6.0);
      const nr = r - Math.max(0, Math.cos(Math.atan2(z, x) * flutes)) * 0.016 * yFade;
      pos.setX(i, (x / r) * nr); pos.setZ(i, (z / r) * nr);
    }
    g.computeVertexNormals();
    return g;
  }

  function createIceCrystalGeo(THREE, rad, h) {
    const pts = [
      new THREE.Vector2(0.001, 0), new THREE.Vector2(rad * 1.08, h * 0.04),
      new THREE.Vector2(rad * 0.96, h * 0.66), new THREE.Vector2(rad * 0.72, h * 0.80), new THREE.Vector2(0.001, h)
    ];
    const g = new THREE.LatheGeometry(pts, 6);
    g.computeVertexNormals();
    return g;
  }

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
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float mask = smoothstep(3.26, 2.95, octD);
      if (mask < 0.01) discard;
      float n1 = noise(p * 4.5 + vec2(uTime * 0.14, -uTime * 0.11));
      float n2 = noise(p * 8.2 - vec2(uTime * 0.18, uTime * 0.13));
      float caustic = pow(max(0.0001, 1.0 - abs(n1 - n2) * 3.8), 3.0);
      float glint = pow(max(0.0001, noise(p * 24.0 + vec2(uTime * 0.25, -uTime * 0.15))), 10.0);
      float rimFrost = smoothstep(0.58, 0.96, r) * 0.28;
      vec3 col = vec3(0.28, 0.85, 1.0) * caustic * 0.36 + vec3(0.86, 0.98, 1.0) * (glint * 0.85 + rimFrost);
      gl_FragColor = vec4(col, clamp((caustic * 0.28 + glint * 0.52 + rimFrost) * mask, 0.0, 0.55));
    }
  `;

  const STAR_OVERLAY_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float mask = smoothstep(3.26, 2.95, octD);
      if (mask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0; float r = length(p); float ang = atan(p.y, p.x);
      float sw = ang + r * 1.4 - uTime * 0.14;
      float neb = noise(vec2(cos(sw), sin(sw)) * r * 2.4 + vec2(uTime * 0.06, -uTime * 0.05));
      float tw = pow(max(0.0001, noise(p * 26.0 + vec2(0.0, uTime * 0.12))), 11.0) * (0.55 + 0.45 * sin(uTime * 3.5 + ang * 7.0));
      float dr1 = (r - 0.84) * 28.0;
      float ring = exp(-(dr1 * dr1)) * (0.6 + 0.4 * sin(ang * 6.0 - uTime * 0.9));
      vec3 col = mix(vec3(0.32, 0.16, 0.85), vec3(0.18, 0.56, 0.98), neb) * (neb * 0.24)
               + vec3(1.0, 0.84, 0.42) * (ring * 0.48 + tw * 1.2) + vec3(0.85, 0.95, 1.0) * tw * 1.1;
      gl_FragColor = vec4(col, clamp((neb * 0.18 + ring * 0.36 + tw * 0.85) * mask, 0.0, 0.58));
    }
  `;

  const BRAZIER_FLAME_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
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
  // 3. ПРОФИЛИ ПОСТОЯННОГО СВЕТА (0 ПЕРЕКОМПИЛЯЦИЙ ШЕЙДЕРОВ!)
  // ================================================================
  const LIGHT_PROFILES = {
    classic_oak:    { color: 0xd2b278, intensity: 0.0,  dist: 8.5,  pos: [0, 1.2, -2.0] },
    travel_leather: { color: 0xd99b52, intensity: 0.22, dist: 8.5,  pos: [0, 2.2,  0.0] },
    marble_temple:  { color: 0xffd27d, intensity: 0.62, dist: 10.0, pos: [0, 2.4,  0.0] },
    frozen_lake:    { color: 0x38bdf8, intensity: 0.72, dist: 10.0, pos: [0, 2.1,  0.0] },
    star_chart:     { color: 0x9370ff, intensity: 0.65, dist: 10.0, pos: [0, 2.2,  0.0] },
    dragon_tower:   { color: 0xff6218, intensity: 1.65, dist: 10.5, pos: [0, 1.35, -2.15] },
    cthulhu_tower:  { color: 0x2dd4bf, intensity: 1.60, dist: 10.5, pos: [0, 1.35, -2.15] }
  };

  function applyLightProfile(light, trayId, isInspect) {
    if (!light) return;
    const p = LIGHT_PROFILES[trayId] || LIGHT_PROFILES.classic_oak;
    light.color.setHex(p.color);
    light.intensity = p.intensity;
    light.distance = p.dist;
    if (isInspect) {
      const yOff = (trayId === 'dragon_tower' || trayId === 'cthulhu_tower') ? -0.82 : -0.15;
      const zOff = (trayId === 'dragon_tower' || trayId === 'cthulhu_tower') ? 1.35 : 0;
      light.position.set(p.pos[0], p.pos[1] + yOff, p.pos[2] + zOff);
    } else {
      light.position.set(p.pos[0], p.pos[1], p.pos[2]);
    }
  }

  // ================================================================
  // 4. КОНСТРУКТОР ЛОТКОВ И ДЕЛЕГИРОВАНИЕ БАШЕН В МОДУЛИ v2.0
  // ================================================================
  function buildTrayOrTower(THREE, trayId, trayRadius, eng) {
    const cleanId = String(trayId || 'classic_oak');
    if (cleanId === 'classic_oak') return null;

    const group = new THREE.Group();
    const tex = getTrayTexturesHD(THREE, cleanId, eng);
    const ownedMats = [];
    const trackM = m => { ownedMats.push(m); return m; };

    const cfgMap = {
      travel_leather: { fRough: 0.72, fMetal: 0.06, fEmInt: 0,    fCoat: 0.14, wRough: 0.56, wMetal: 0.08, wCoat: 0.22, trimCol: 0xb87344, trimMet: 0.88, trimR: 0.24 },
      marble_temple:  { fRough: 0.14, fMetal: 0.08, fEmInt: 0,    fCoat: 0.92, wRough: 0.18, wMetal: 0.08, wCoat: 0.88, trimCol: 0xe6c15a, trimMet: 0.95, trimR: 0.16 },
      frozen_lake:    { fRough: 0.07, fMetal: 0.05, fEmInt: 0.58, fCoat: 1.00, wRough: 0.34, wMetal: 0.14, wCoat: 0.52, trimCol: 0xbae6fd, trimMet: 0.38, trimR: 0.14, trimEm: 0x38bdf8, trimEmI: 0.36 },
      star_chart:     { fRough: 0.18, fMetal: 0.14, fEmInt: 0.78, fCoat: 0.86, wRough: 0.22, wMetal: 0.16, wCoat: 0.84, trimCol: 0xecc464, trimMet: 0.95, trimR: 0.16 },
      dragon_tower:   { fRough: 0.64, fMetal: 0.12, fEmInt: 0.92, fCoat: 0.18, wRough: 0.44, wMetal: 0.28, wCoat: 0.26, trimCol: 0x4a3228, trimMet: 0.84, trimR: 0.28, trimEm: 0xff4500, trimEmI: 0.34 },
      cthulhu_tower:  { fRough: 0.36, fMetal: 0.14, fEmInt: 0.92, fCoat: 0.48, wRough: 0.38, wMetal: 0.20, wCoat: 0.42, trimCol: 0x265c5c, trimMet: 0.56, trimR: 0.28, trimEm: 0x14b8a6, trimEmI: 0.42 }
    };
    const cfg = cfgMap[cleanId] || cfgMap.travel_leather;

    // 1) Восьмиугольный пол лотка
    const floorGeom = getSharedGeom(THREE, 'base_floor_' + trayRadius, () => new THREE.CylinderGeometry(trayRadius, trayRadius, 0.18, 8));
    const floorMat = trackM(new THREE.MeshPhysicalMaterial({
      map: tex.floorMap, bumpMap: tex.floorBump, bumpScale: 0.032,
      emissive: new THREE.Color(tex.floorEm ? '#ffffff' : '#000000'),
      emissiveMap: tex.floorEm || null, emissiveIntensity: cfg.fEmInt || 0,
      roughness: cfg.fRough, metalness: cfg.fMetal, clearcoat: cfg.fCoat || 0.1,
      clearcoatRoughness: cleanId === 'frozen_lake' ? 0.06 : 0.14
    }));
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.09; floor.rotation.y = Math.PI / 8; floor.receiveShadow = true;
    group.add(floor);

    const wallMat = trackM(new THREE.MeshPhysicalMaterial({
      map: tex.wallMap, bumpMap: tex.wallBump, bumpScale: 0.030,
      emissive: new THREE.Color(tex.wallEm ? '#ffffff' : '#000000'),
      emissiveMap: tex.wallEm || null, emissiveIntensity: tex.wallEm ? 0.65 : 0,
      roughness: cfg.wRough, metalness: cfg.wMetal, clearcoat: cfg.wCoat || 0.2, clearcoatRoughness: 0.18
    }));
    const trimMat = trackM(new THREE.MeshStandardMaterial({
      color: cfg.trimCol, metalness: cfg.trimMet, roughness: cfg.trimR,
      emissive: new THREE.Color(cfg.trimEm || 0x000000), emissiveIntensity: cfg.trimEmI || 0
    }));

    const isTower = (cleanId === 'dragon_tower' || cleanId === 'cthulhu_tower');
    const sideLen = 2 * trayRadius * Math.sin(Math.PI / 8) + 0.34;
    const apothem = trayRadius * Math.cos(Math.PI / 8) + 0.17;
    const wallH = 0.68, wallT = 0.42;

    const wallGeom = getSharedGeom(THREE, 'base_wall_' + trayRadius, () => new THREE.BoxGeometry(sideLen, wallH, wallT));
    const lipGeom = getSharedGeom(THREE, 'base_lip_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.08, 0.12, wallT + 0.10));
    const plinthGeom = getSharedGeom(THREE, 'base_plinth_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.04, 0.10, wallT + 0.08));
    const trimGeom = getSharedGeom(THREE, 'base_trim_' + trayRadius, () => new THREE.BoxGeometry(sideLen - 0.16, 0.055, 0.055));
    const cornerGeom = getSharedGeom(THREE, 'base_corner', () => new THREE.CylinderGeometry(0.26, 0.29, wallH + 0.10, 8));
    const rivetGeom = getSharedGeom(THREE, 'base_rivet', () => new THREE.SphereGeometry(0.068, 10, 8));

    for (let k = 0; k < 8; k++) {
      if (isTower && k === 4) continue;
      const ang = k * (Math.PI / 4), sx = Math.sin(ang), cz = Math.cos(ang);
      const wall = new THREE.Mesh(wallGeom, wallMat);
      wall.position.set(sx * apothem, wallH * 0.42, cz * apothem); wall.rotation.y = ang;
      wall.castShadow = true; wall.receiveShadow = true;
      group.add(wall);

      const lip = new THREE.Mesh(lipGeom, wallMat);
      lip.position.set(sx * apothem, wallH * 0.92, cz * apothem); lip.rotation.y = ang; lip.receiveShadow = true;
      group.add(lip);

      const plinth = new THREE.Mesh(plinthGeom, trimMat);
      plinth.position.set(sx * apothem, -0.02, cz * apothem); plinth.rotation.y = ang;
      group.add(plinth);

      const trim = new THREE.Mesh(trimGeom, trimMat);
      trim.position.set(sx * (apothem - wallT * 0.49), 0.045, cz * (apothem - wallT * 0.49)); trim.rotation.y = ang;
      group.add(trim);

      const cAng = ang + Math.PI / 8, cDist = trayRadius + 0.18;
      const corner = new THREE.Mesh(cornerGeom, trimMat);
      corner.position.set(Math.sin(cAng) * cDist, wallH * 0.45, Math.cos(cAng) * cDist); corner.receiveShadow = true;
      group.add(corner);

      if (cleanId === 'travel_leather' || isTower) {
        const rivet = new THREE.Mesh(rivetGeom, trimMat);
        rivet.position.set(Math.sin(cAng) * cDist, wallH + 0.04, Math.cos(cAng) * cDist);
        group.add(rivet);
      }
    }

    let hasAnim = false;
    let animUpdate = () => {};
    let extraDispose = null;

    if (cleanId === 'travel_leather') {
      const darkLeatherMat = trackM(new THREE.MeshPhysicalMaterial({ color: 0x3b1e0e, roughness: 0.62, metalness: 0.04, clearcoat: 0.24 }));
      const brassBuckleMat = trackM(new THREE.MeshStandardMaterial({ color: 0xdfb260, metalness: 0.94, roughness: 0.20 }));
      const bolsterG = getSharedGeom(THREE, 'leath_bolster_' + trayRadius, () => { const g = new THREE.CylinderGeometry(0.18, 0.20, sideLen - 0.14, 12); g.rotateZ(Math.PI / 2); return g; });
      const strapG = getSharedGeom(THREE, 'leath_strap', () => new THREE.BoxGeometry(0.24, 0.16, 0.52));
      const buckleG = getSharedGeom(THREE, 'leath_buckle', () => new THREE.TorusGeometry(0.085, 0.022, 6, 12));
      const studG = getSharedGeom(THREE, 'leath_stud', () => new THREE.SphereGeometry(0.042, 8, 6));
      const dRingG = getSharedGeom(THREE, 'leath_dring', () => new THREE.TorusGeometry(0.20, 0.036, 8, 16));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4), sx = Math.sin(ang), cz = Math.cos(ang);
        const bol = new THREE.Mesh(bolsterG, wallMat);
        bol.position.set(sx * apothem, wallH + 0.04, cz * apothem); bol.rotation.y = ang; bol.castShadow = true; bol.receiveShadow = true;
        group.add(bol);

        const cAng = ang + Math.PI / 8, cDist = trayRadius + 0.22;
        const strap = new THREE.Mesh(strapG, darkLeatherMat);
        strap.position.set(Math.sin(cAng) * cDist, wallH + 0.02, Math.cos(cAng) * cDist); strap.rotation.y = cAng;
        const buckle = new THREE.Mesh(buckleG, brassBuckleMat);
        buckle.position.set(Math.sin(cAng) * (cDist + 0.14), wallH + 0.04, Math.cos(cAng) * (cDist + 0.14)); buckle.rotation.y = cAng;
        group.add(strap, buckle);

        for (const sgn of [-1, 1]) {
          const sa = cAng + sgn * 0.095;
          const st = new THREE.Mesh(studG, brassBuckleMat);
          st.position.set(Math.sin(sa) * (cDist + 0.08), wallH * 0.55, Math.cos(sa) * (cDist + 0.08));
          group.add(st);
        }
      }
      for (const side of [-1, 1]) {
        const ring = new THREE.Mesh(dRingG, brassBuckleMat);
        ring.position.set(side * (apothem + 0.28), wallH * 0.48, 0); ring.rotation.set(0.22, Math.PI / 2, 0);
        group.add(ring);
      }

    } else if (cleanId === 'marble_temple') {
      hasAnim = true;
      const marbleColMat = trackM(new THREE.MeshPhysicalMaterial({ map: tex.wallMap, bumpMap: tex.wallBump, bumpScale: 0.02, color: 0xfaf7f0, roughness: 0.16, metalness: 0.04, clearcoat: 0.85 }));
      const bronzeBowlMat = trackM(new THREE.MeshStandardMaterial({ color: 0x3b2c1a, metalness: 0.88, roughness: 0.28 }));
      const emberMat = trackM(new THREE.MeshStandardMaterial({ color: 0xff7b18, emissive: 0xff4500, emissiveIntensity: 1.65, roughness: 0.3 }));
      const flameMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT, fragmentShader: BRAZIER_FLAME_FRAG, customProgramCacheKey: () => 'dfx_hd_brazier_flame',
        uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
      }));
      const colPlinthG = getSharedGeom(THREE, 'mrb_plinth', () => new THREE.BoxGeometry(0.42, 0.10, 0.42));
      const colTorusG = getSharedGeom(THREE, 'mrb_torus', () => new THREE.TorusGeometry(0.18, 0.042, 8, 18));
      const colShaftG = getSharedGeom(THREE, 'mrb_fluted', () => createFlutedColumnGeo(THREE, 0.145, 0.168, 0.86, 16));
      const colEchinusG = getSharedGeom(THREE, 'mrb_echinus', () => new THREE.CylinderGeometry(0.22, 0.145, 0.11, 16));
      const colAbacusG = getSharedGeom(THREE, 'mrb_abacus', () => new THREE.BoxGeometry(0.46, 0.09, 0.46));
      const bowlG = getSharedGeom(THREE, 'mrb_bowl', () => new THREE.LatheGeometry([
        new THREE.Vector2(0.001, 0), new THREE.Vector2(0.09, 0.02), new THREE.Vector2(0.06, 0.10), new THREE.Vector2(0.22, 0.18),
        new THREE.Vector2(0.25, 0.24), new THREE.Vector2(0.20, 0.24), new THREE.Vector2(0.16, 0.17), new THREE.Vector2(0.001, 0.15)
      ], 14));
      const emberG = getSharedGeom(THREE, 'mrb_ember', () => new THREE.SphereGeometry(0.15, 10, 6));
      const flameG = getSharedGeom(THREE, 'mrb_flame_pl', () => { const g = new THREE.PlaneGeometry(0.36, 0.56); g.translate(0, 0.26, 0); return g; });
      const corniceBarG = getSharedGeom(THREE, 'mrb_cornice_' + trayRadius, () => new THREE.BoxGeometry(sideLen + 0.12, 0.06, 0.10));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4);
        const bar = new THREE.Mesh(corniceBarG, trimMat);
        bar.position.set(Math.sin(ang) * (apothem - 0.14), wallH + 0.05, Math.cos(ang) * (apothem - 0.14)); bar.rotation.y = ang;
        group.add(bar);
        const cAng = ang + Math.PI / 8, cDist = trayRadius + 0.19;
        const colGrp = new THREE.Group(); colGrp.position.set(Math.sin(cAng) * cDist, wallH + 0.02, Math.cos(cAng) * cDist); colGrp.rotation.y = cAng;
        const pl = new THREE.Mesh(colPlinthG, marbleColMat); pl.position.y = 0.05;
        const t1 = new THREE.Mesh(colTorusG, trimMat); t1.rotation.x = Math.PI / 2; t1.position.y = 0.12;
        const sh = new THREE.Mesh(colShaftG, marbleColMat); sh.position.y = 0.56; sh.castShadow = true; sh.receiveShadow = true;
        const t2 = new THREE.Mesh(colTorusG, trimMat); t2.rotation.x = Math.PI / 2; t2.scale.setScalar(0.84); t2.position.y = 0.99;
        const ech = new THREE.Mesh(colEchinusG, marbleColMat); ech.position.y = 1.05;
        const ab = new THREE.Mesh(colAbacusG, trimMat); ab.position.y = 1.14;
        colGrp.add(pl, t1, sh, t2, ech, ab);
        if (k % 2 === 0) {
          const bowl = new THREE.Mesh(bowlG, bronzeBowlMat); bowl.position.y = 1.18;
          const emb = new THREE.Mesh(emberG, emberMat); emb.scale.set(1, 0.42, 1); emb.position.y = 1.35;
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

    } else if (cleanId === 'frozen_lake') {
      hasAnim = true;
      const iceOverlayMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT, fragmentShader: ICE_OVERLAY_FRAG, customProgramCacheKey: () => 'dfx_hd_ice_floor',
        uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      const iceOv = new THREE.Mesh(getSharedGeom(THREE, 'ice_ov_plane', () => new THREE.PlaneGeometry(7.0, 7.0)), iceOverlayMat);
      iceOv.rotation.x = -Math.PI / 2; iceOv.position.y = 0.005;
      group.add(iceOv);

      const crysOuterMat = trackM(new THREE.MeshPhysicalMaterial({ color: 0xd8f8ff, emissive: 0x0ea5e9, emissiveIntensity: 0.42, roughness: 0.05, metalness: 0.06, clearcoat: 1.0, clearcoatRoughness: 0.04, transparent: true, opacity: 0.84, flatShading: true }));
      const crysCoreMat = trackM(new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x22d3ee, emissiveIntensity: 1.15, roughness: 0.15, flatShading: true }));
      const snowMat = trackM(new THREE.MeshStandardMaterial({ color: 0xeaf6ff, emissive: 0x1e3a5f, emissiveIntensity: 0.12, roughness: 0.88, metalness: 0.02 }));
      const shardBigG = getSharedGeom(THREE, 'ice_crys_big', () => createIceCrystalGeo(THREE, 0.22, 1.25));
      const shardMidG = getSharedGeom(THREE, 'ice_crys_mid', () => createIceCrystalGeo(THREE, 0.14, 0.78));
      const icicleG = getSharedGeom(THREE, 'ice_icicle', () => new THREE.ConeGeometry(0.055, 0.42, 5));
      const snowBankG = getSharedGeom(THREE, 'ice_snow_bank', () => new THREE.SphereGeometry(0.32, 10, 7));

      for (let k = 0; k < 8; k++) {
        const ang = k * (Math.PI / 4);
        for (let b = -1; b <= 1; b++) {
          const sn = new THREE.Mesh(snowBankG, snowMat), offT = b * 0.78;
          sn.position.set(Math.sin(ang) * apothem + Math.cos(ang) * offT, wallH + 0.01, Math.cos(ang) * apothem - Math.sin(ang) * offT);
          sn.scale.set(1.55 - Math.abs(b) * 0.25, 0.28 + (k % 2) * 0.06, 0.82); sn.rotation.y = ang;
          group.add(sn);
        }
        for (let ic = -1; ic <= 1; ic += 2) {
          const ici = new THREE.Mesh(icicleG, crysOuterMat), offT = ic * 0.55;
          ici.position.set(Math.sin(ang) * (apothem + 0.22) + Math.cos(ang) * offT, wallH * 0.42, Math.cos(ang) * (apothem + 0.22) - Math.sin(ang) * offT);
          ici.rotation.x = Math.PI; group.add(ici);
        }
        const cAng = ang + Math.PI / 8, cDist = trayRadius + 0.16;
        const clGrp = new THREE.Group(); clGrp.position.set(Math.sin(cAng) * cDist, wallH - 0.06, Math.cos(cAng) * cDist); clGrp.rotation.y = cAng;
        const mainC = new THREE.Mesh(shardBigG, crysOuterMat); mainC.rotation.set(0.14, 0.3, (k % 2 === 0 ? 1 : -1) * 0.12); mainC.castShadow = true;
        const coreC = new THREE.Mesh(shardBigG, crysCoreMat); coreC.scale.setScalar(0.56); coreC.position.y = 0.06; coreC.rotation.copy(mainC.rotation);
        clGrp.add(mainC, coreC);
        [{ x: -0.18, z: 0.10, rx: 0.36, rz: 0.42, sc: 0.92 }, { x: 0.18, z: 0.08, rx: 0.28, rz: -0.44, sc: 0.86 }, { x: 0.02, z: -0.18, rx: -0.42, rz: 0.12, sc: 0.78 }].forEach(sb => {
          const m = new THREE.Mesh(shardMidG, crysOuterMat); m.position.set(sb.x, 0, sb.z); m.rotation.set(sb.rx, 0.4, sb.rz); m.scale.setScalar(sb.sc); clGrp.add(m);
        });
        group.add(clGrp);
      }
      const spMat = trackM(new THREE.SpriteMaterial({ map: getStarSprite(THREE), color: 0xbef4ff, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false }));
      const frostMotes = [];
      for (let i = 0; i < 14; i++) {
        const a = (Math.PI * 2 * i) / 14, sp = new THREE.Sprite(spMat), sc = 0.22 + (i % 3) * 0.08, rad = trayRadius + 0.12 + (i % 3) * 0.16, by = wallH + 0.35 + (i % 4) * 0.24;
        sp.scale.set(sc, sc, 1); sp.position.set(Math.cos(a) * rad, by, Math.sin(a) * rad); group.add(sp);
        frostMotes.push({ sp, a, rad, by, sc, ph: i * 0.9 });
      }
      animUpdate = (dt, elapsed, burstK, accentLight) => {
        iceOverlayMat.uniforms.uTime.value = elapsed;
        crysOuterMat.emissiveIntensity = 0.42 + Math.sin(elapsed * 2.0) * 0.14;
        crysCoreMat.emissiveIntensity = 1.05 + Math.sin(elapsed * 2.6) * 0.28;
        if (accentLight) accentLight.intensity = 0.68 + Math.sin(elapsed * 2.0) * 0.14;
        for (let i = 0; i < frostMotes.length; i++) {
          const fm = frostMotes[i], a = fm.a + elapsed * 0.12;
          fm.sp.position.set(Math.cos(a) * fm.rad, fm.by + Math.sin(elapsed * 1.9 + fm.ph) * 0.12, Math.sin(a) * fm.rad);
          const s = fm.sc * (0.72 + 0.35 * Math.sin(elapsed * 3.1 + fm.ph)); fm.sp.scale.set(s, s, 1);
        }
      };

    } else if (cleanId === 'star_chart') {
      hasAnim = true;
      const starOverlayMat = trackM(new THREE.ShaderMaterial({
        vertexShader: COMMON_VERT, fragmentShader: STAR_OVERLAY_FRAG, customProgramCacheKey: () => 'dfx_hd_star_floor',
        uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      }));
      const starOv = new THREE.Mesh(getSharedGeom(THREE, 'star_ov_plane', () => new THREE.PlaneGeometry(7.0, 7.0)), starOverlayMat);
      starOv.rotation.x = -Math.PI / 2; starOv.position.y = 0.005; group.add(starOv);

      const orbCoreMat = trackM(new THREE.MeshStandardMaterial({ color: 0xfff4c2, emissive: 0x60a5fa, emissiveIntensity: 1.35, roughness: 0.08 }));
      const sunMat = trackM(new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.45, roughness: 0.12 }));
      const saturnMat = trackM(new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x7c3aed, emissiveIntensity: 0.85, roughness: 0.22 }));
      const moonMat = trackM(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0x93c5fd, emissiveIntensity: 0.72, roughness: 0.18 }));

      const ringOuter = new THREE.Mesh(getSharedGeom(THREE, 'star_ring_out_' + trayRadius, () => new THREE.TorusGeometry(trayRadius + 0.56, 0.044, 10, 80)), trimMat);
      ringOuter.rotation.x = Math.PI / 2; ringOuter.position.y = wallH * 0.58;
      const ringInner = new THREE.Mesh(getSharedGeom(THREE, 'star_ring_in_' + trayRadius, () => new THREE.TorusGeometry(trayRadius + 0.40, 0.026, 8, 72)), trimMat);
      ringInner.rotation.x = Math.PI / 2; ringInner.position.y = wallH * 0.72;
      group.add(ringOuter, ringInner);

      const armRingG = getSharedGeom(THREE, 'star_arm_ring', () => new THREE.TorusGeometry(0.26, 0.022, 8, 28));
      const armCoreG = getSharedGeom(THREE, 'star_arm_core', () => new THREE.OctahedronGeometry(0.095, 0));
      const spireFinG = getSharedGeom(THREE, 'star_finial', () => new THREE.OctahedronGeometry(0.14, 0));
      const armillaries = [];
      for (let k = 0; k < 8; k++) {
        const cAng = k * (Math.PI / 4) + Math.PI / 8, cDist = trayRadius + 0.18;
        const cx = Math.sin(cAng) * cDist, cz = Math.cos(cAng) * cDist;
        if (k % 2 === 0) {
          const aGrp = new THREE.Group(); aGrp.position.set(cx, wallH + 0.38, cz);
          const r1 = new THREE.Mesh(armRingG, trimMat); r1.rotation.set(0.45, 0.2, 0);
          const r2 = new THREE.Mesh(armRingG, trimMat); r2.scale.setScalar(0.82); r2.rotation.set(-0.55, 0.8, 0);
          const core = new THREE.Mesh(armCoreG, orbCoreMat);
          aGrp.add(r1, r2, core); group.add(aGrp);
          armillaries.push({ r1, r2, core });
        } else {
          const fin = new THREE.Mesh(spireFinG, trimMat); fin.position.set(cx, wallH + 0.22, cz); fin.scale.set(0.75, 1.55, 0.75); group.add(fin);
        }
      }
      const planetG = getSharedGeom(THREE, 'star_planet', () => new THREE.SphereGeometry(0.14, 14, 12));
      const satRingG = getSharedGeom(THREE, 'star_satring', () => { const g = new THREE.RingGeometry(0.19, 0.29, 24); g.rotateX(Math.PI / 2); return g; });
      const planetOrbit = new THREE.Group(); planetOrbit.position.y = wallH + 0.24;
      const pSun = new THREE.Mesh(planetG, sunMat); pSun.scale.setScalar(1.15); pSun.position.set(trayRadius + 0.56, 0.12, 0);
      const pSatWrap = new THREE.Group(); pSatWrap.position.set(Math.cos(2.1) * (trayRadius + 0.56), 0.22, Math.sin(2.1) * (trayRadius + 0.56));
      pSatWrap.add(new THREE.Mesh(planetG, saturnMat));
      const pSatR = new THREE.Mesh(satRingG, trimMat); pSatR.rotation.set(0.45, 0.2, 0.3); pSatWrap.add(pSatR);
      const pMoon = new THREE.Mesh(planetG, moonMat); pMoon.scale.setScalar(0.82); pMoon.position.set(Math.cos(4.2) * (trayRadius + 0.56), 0.08, Math.sin(4.2) * (trayRadius + 0.56));
      planetOrbit.add(pSun, pSatWrap, pMoon); group.add(planetOrbit);

      const starTex = getStarSprite(THREE);
      const spGold = trackM(new THREE.SpriteMaterial({ map: starTex, color: 0xfde68a, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false }));
      const spBlue = trackM(new THREE.SpriteMaterial({ map: starTex, color: 0x93c5fd, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false }));
      const stars = [];
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12, sp = new THREE.Sprite(k % 2 === 0 ? spGold : spBlue), sc = 0.28 + (k % 3) * 0.10, by = wallH + 0.36 + (k % 3) * 0.26;
        sp.scale.set(sc, sc, 1); sp.position.set(Math.cos(a) * (trayRadius + 0.52), by, Math.sin(a) * (trayRadius + 0.52)); group.add(sp);
        stars.push({ sp, by, sc, ph: k * 0.85, ang: a });
      }
      animUpdate = (dt, elapsed, burstK, accentLight) => {
        starOverlayMat.uniforms.uTime.value = elapsed;
        ringOuter.rotation.z += dt * 0.16; ringInner.rotation.z -= dt * 0.24; planetOrbit.rotation.y += dt * 0.22;
        for (let i = 0; i < armillaries.length; i++) { armillaries[i].r1.rotation.y += dt * 0.85; armillaries[i].r2.rotation.x -= dt * 1.15; armillaries[i].core.rotation.y -= dt * 1.4; }
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i], a = st.ang + elapsed * 0.14;
          st.sp.position.set(Math.cos(a) * (trayRadius + 0.52), st.by + Math.sin(elapsed * 2.1 + st.ph) * 0.10, Math.sin(a) * (trayRadius + 0.52));
          const s = st.sc * (0.72 + 0.36 * Math.sin(elapsed * 3.4 + st.ph)); st.sp.scale.set(s, s, 1);
        }
        if (accentLight) accentLight.intensity = 0.62 + Math.sin(elapsed * 2.2) * 0.12;
      };

    } else if (cleanId === 'dragon_tower' && window.__DICE_TOWER_DRAGON_V2 && typeof window.__DICE_TOWER_DRAGON_V2.build === 'function') {
      hasAnim = true;
      const built = window.__DICE_TOWER_DRAGON_V2.build(THREE, group, tex, eng);
      animUpdate = built.update;
      extraDispose = built.dispose;

    } else if (cleanId === 'cthulhu_tower' && window.__DICE_TOWER_CTHULHU_V2 && typeof window.__DICE_TOWER_CTHULHU_V2.build === 'function') {
      hasAnim = true;
      const built = window.__DICE_TOWER_CTHULHU_V2.build(THREE, group, tex, eng);
      animUpdate = built.update;
      extraDispose = built.dispose;
    }

    const dispose = () => {
      if (extraDispose) { try { extraDispose(); } catch (e) {} }
      ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} });
    };

    return {
      id: cleanId, group, isTower,
      towerTheme: cleanId === 'dragon_tower' ? 'dragon' : (cleanId === 'cthulhu_tower' ? 'cthulhu' : null),
      hasAnim, update: animUpdate, dispose
    };
  }

  // ================================================================
  // 5. ПЛАВНАЯ 5-ФАЗНАЯ ФИЗИКА БРОСКА ЧЕРЕЗ БАШНЮ (0 ДЁРГАНИЙ И 0 ТЕЛЕПОРТОВ!)
  // ================================================================
  function simulateTowerPhysics(THREE, diceSpecs, dieScale, matWeight, throwPower) {
    const dt = 1 / 120;
    const pwCfg = throwPower === 'strong'
      ? { maxSteps: 390, minSteps: 240, spinMul: 2.05, rollDrag: 0.985, wallBAdd: 0.30, floorBAdd: 0.12, floorKeep: 0.87, launchMul: 1.32 }
      : (throwPower === 'light'
        ? { maxSteps: 130, minSteps: 75, spinMul: 0.85, rollDrag: 0.930, wallBAdd: -0.08, floorBAdd: -0.04, floorKeep: 0.74, launchMul: 0.78 }
        : { maxSteps: 245, minSteps: 145, spinMul: 1.35, rollDrag: 0.968, wallBAdd: 0.16, floorBAdd: 0.05, floorKeep: 0.82, launchMul: 1.04 });

    const n = diceSpecs.length;
    const towerExtraSteps = 128 + Math.min(5, n - 1) * 18;
    const maxSteps = pwCfg.maxSteps + towerExtraSteps;
    const minStepsEff = pwCfg.minSteps + towerExtraSteps;
    const gravity = matWeight === 'heavy' ? -48.0 : (matWeight === 'light' ? -40.0 : -44.0);
    const floorBounce = Math.max(0.14, (matWeight === 'heavy' ? 0.24 : (matWeight === 'light' ? 0.32 : 0.28)) + pwCfg.floorBAdd);
    const wallBounce = Math.max(0.28, (matWeight === 'heavy' ? 0.46 : 0.50) + pwCfg.wallBAdd);
    const innerApothem = 3.55 * Math.cos(Math.PI / 8) - 0.30;

    const walls = [];
    for (let k = 0; k < 8; k++) {
      const ang = k * (Math.PI / 4);
      walls.push({ nx: -Math.sin(ang), nz: -Math.cos(ang) });
    }

    const sideSign = Math.random() < 0.5 ? -1 : 1;
    const events = [];

    const bodies = diceSpecs.map((sp, i) => {
      const rad = dieScale * 0.90;
      const dropDelay = i * 0.135;
      const durArc = 0.34;
      const durDrop = 0.11;
      const durInside = 0.24;
      const durChute = 0.16;

      const tRim = dropDelay + durArc;
      const tInside = tRim + durDrop;
      const tChuteStart = tInside + durInside;
      const tExit = tChuteStart + durChute;

      const sx = (i - (n - 1) / 2) * 0.28 + (Math.random() - 0.5) * 0.12;
      const startX = sideSign * (1.28 + (i % 2) * 0.26) + sx * 0.45;
      const startY = 3.95 + (i % 2) * 0.14;
      const startZ = -1.78 - (i % 2) * 0.12;
      const funnelX = sx * 0.32;
      const funnelZ = -3.55;

      // C1-непрерывные параметры спуска по наклонному жёлобу: z0=-3.02 -> z1=-2.24, y0=1.02 -> y1=exitY
      const zCh0 = -3.02, zCh1 = -2.20;
      const yCh0 = 0.88, yCh1 = Math.max(sp.restY + 0.16, 0.54);
      const xCh0 = sx * 0.28, xCh1 = sx * 0.66;

      const vzExit = (5.4 + Math.random() * 1.9) * pwCfg.launchMul;
      const vyExit = -(0.65 + Math.random() * 0.65);
      const vxExit = (sx * 2.5 + (Math.random() - 0.5) * 1.9) * pwCfg.launchMul;

      // Вычисляем стартовую скорость и постоянное ускорение вдоль жёлоба так, чтобы в конце (tExit)
      // позиция и скорость ИДЕАЛЬНО совпадали с (xCh1, yCh1, zCh1) и (vxExit, vyExit, vzExit)!
      const vzCh0 = Math.max(1.8, (2 * (zCh1 - zCh0)) / durChute - vzExit);
      const azCh = (vzExit - vzCh0) / durChute;
      const vyCh0 = (2 * (yCh1 - yCh0)) / durChute - vyExit;
      const ayCh = (vyExit - vyCh0) / durChute;
      const vxCh0 = (2 * (xCh1 - xCh0)) / durChute - vxExit;
      const axCh = (vxExit - vxCh0) / durChute;

      // События: вход в воронку, стуки внутри башни, вылет из портала/пасти
      events.push({ t: tRim, type: 'tower_enter', x: funnelX, z: funnelZ, power: 0.72, dieIdx: i });
      if (i < 4) {
        events.push({ t: tInside + 0.05, type: 'tower_clack', x: 0, z: -3.45, power: 0.68, dieIdx: i });
        events.push({ t: tInside + 0.14, type: 'tower_clack', x: 0, z: -3.30, power: 0.85, dieIdx: i });
        events.push({ t: tInside + 0.21, type: 'tower_clack', x: 0, z: -3.10, power: 0.94, dieIdx: i });
      }
      events.push({ t: tChuteStart + 0.03, type: 'tower_exit', x: xCh0, z: -2.42, power: 1.0, dieIdx: i });

      return {
        x: startX, y: startY, z: startZ,
        vx: vxExit, vy: vyExit, vz: vzExit,
        wx: (14 + Math.random() * 9) * pwCfg.spinMul,
        wy: ((Math.random() - 0.5) * 12) * pwCfg.spinMul,
        wz: ((Math.random() - 0.5) * 12) * pwCfg.spinMul,
        q: new THREE.Quaternion(),
        rad, restY: sp.restY,
        dropDelay, durArc, durDrop, durInside, durChute,
        tRim, tInside, tChuteStart, tExit,
        startX, startY, startZ, funnelX, funnelZ,
        xCh0, yCh0, zCh0, xCh1, yCh1, zCh1,
        vxCh0, vyCh0, vzCh0, axCh, ayCh, azCh,
        exited: false, clearedChute: false,
        _hidden: dropDelay > 0.001, _sc: 1.0,
        frames: [], lastFloorTime: -1, lastWallTime: -1
      };
    });

    const tmpAxis = new THREE.Vector3();
    const tmpDq = new THREE.Quaternion();
    let finalStep = maxSteps - 1;

    for (let step = 0; step < maxSteps; step++) {
      const tSec = step * dt;
      let allCalm = step > minStepsEff;

      for (let i = 0; i < n; i++) {
        const b = bodies[i];

        if (tSec < b.tExit) {
          allCalm = false;
          if (tSec < b.dropDelay) {
            b.x = b.startX; b.y = b.startY; b.z = b.startZ;
            b._hidden = true; b._sc = 0.01;
          } else if (tSec < b.tRim) {
            // Фаза 1: Красивая видимая парабола влёта в открытую воронку башни
            const u = (tSec - b.dropDelay) / b.durArc;
            b.x = b.startX + (b.funnelX - b.startX) * u;
            b.z = b.startZ + (b.funnelZ - b.startZ) * u;
            b.y = b.startY * (1 - u) + 3.28 * u + 4.0 * 0.48 * u * (1 - u);
            b._hidden = false;
            b._sc = u < 0.16 ? (0.35 + (u / 0.16) * 0.65) : 1.0;
          } else if (tSec < b.tInside) {
            // Фаза 2: Плавное погружение вглубь пылающего колодца/портала
            const u = (tSec - b.tRim) / b.durDrop;
            b.x = b.funnelX * (1 - u * 0.45);
            b.z = b.funnelZ;
            b.y = 3.30 - (u * 0.35 + u * u * 0.65) * 1.28;
            b._hidden = false;
            b._sc = u > 0.60 ? Math.max(0.76, 1.0 - ((u - 0.60) / 0.40) * 0.24) : 1.0;
          } else if (tSec < b.tChuteStart) {
            // Фаза 3: Внутри непрозрачной башни (слышны удары о перегородки + башня дрожит!)
            b.x = b.xCh0; b.y = 1.65; b.z = -3.25;
            b._hidden = true; b._sc = 0.68;
          } else {
            // Фаза 4: Непрерывный плавный выкат из глубины портала/пасти по наклонному жёлобу!
            const tc = tSec - b.tChuteStart;
            const u = tc / b.durChute;
            b.x = b.xCh0 + b.vxCh0 * tc + 0.5 * b.axCh * tc * tc;
            b.y = b.yCh0 + b.vyCh0 * tc + 0.5 * b.ayCh * tc * tc;
            b.z = b.zCh0 + b.vzCh0 * tc + 0.5 * b.azCh * tc * tc;
            b._hidden = false;
            b._sc = u < 0.35 ? (0.76 + (u / 0.35) * 0.24) : 1.0;
          }

          const wMagT = Math.hypot(b.wx, b.wy, b.wz);
          if (wMagT > 0.02) {
            tmpAxis.set(b.wx / wMagT, b.wy / wMagT, b.wz / wMagT);
            tmpDq.setFromAxisAngle(tmpAxis, wMagT * dt);
            b.q.premultiply(tmpDq).normalize();
          }
          continue;
        }

        // Фаза 5: Плавная передача в свободную физику лотка (позиция и скорость совпадают на 100%!)
        if (!b.exited) {
          b.exited = true;
          b._hidden = false;
          b._sc = 1.0;
          b.x = b.xCh1; b.y = b.yCh1; b.z = b.zCh1;
        }

        b.vy += gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.z > -2.10) b.clearedChute = true;

        if (b.y < b.restY) {
          b.y = b.restY;
          const impactV = -b.vy;
          if (impactV > 1.75) {
            b.vy = impactV * floorBounce;
            b.vx *= pwCfg.floorKeep; b.vz *= pwCfg.floorKeep;
            b.wx = b.vz * 2.4 + (Math.random() - 0.5) * 3.0;
            b.wz = -b.vx * 2.4 + (Math.random() - 0.5) * 3.0;
            b.wy *= 0.62;
            if (tSec - b.lastFloorTime > 0.075) {
              b.lastFloorTime = tSec;
              events.push({ t: tSec, type: 'floor', x: b.x, z: b.z, power: Math.min(1.1, impactV / 10.5), dieIdx: i });
            }
          } else {
            b.vy = 0;
            b.vx *= pwCfg.rollDrag; b.vz *= pwCfg.rollDrag;
            b.wx = b.wx * 0.82 + (b.vz * 1.75) * 0.18;
            b.wz = b.wz * 0.82 + (-b.vx * 1.75) * 0.18;
            b.wy *= 0.91;
          }
        } else {
          b.vx *= 0.996; b.vz *= 0.996;
        }

        // Северный ограничитель башни включается ТОЛЬКО после того, как куб чисто вылетел из ворот!
        if (b.clearedChute && b.z < -2.24) {
          b.z = -2.24;
          if (b.vz < 0) b.vz = -b.vz * wallBounce;
        }

        for (let w = 0; w < 8; w++) {
          const wl = walls[w];
          const distOut = -(b.x * wl.nx + b.z * wl.nz);
          const limit = innerApothem - b.rad;
          if (distOut > limit) {
            const pen = distOut - limit;
            b.x += wl.nx * pen; b.z += wl.nz * pen;
            const vn = b.vx * wl.nx + b.vz * wl.nz;
            if (vn < 0) {
              const impactW = -vn;
              b.vx -= (1 + wallBounce) * vn * wl.nx;
              b.vz -= (1 + wallBounce) * vn * wl.nz;
              b.wy += (Math.random() - 0.5) * impactW * 2.2;
              b.wx *= 0.82; b.wz *= 0.82;
              if (impactW > 0.85 && tSec - b.lastWallTime > 0.09) {
                b.lastWallTime = tSec;
                events.push({ t: tSec, type: 'wall', x: b.x - wl.nx * b.rad * 0.65, z: b.z - wl.nz * b.rad * 0.65, power: Math.min(1, impactW / 7), dieIdx: i });
              }
            }
          }
        }

        const wMag = Math.hypot(b.wx, b.wy, b.wz);
        if (wMag > 0.02) {
          tmpAxis.set(b.wx / wMag, b.wy / wMag, b.wz / wMag);
          tmpDq.setFromAxisAngle(tmpAxis, wMag * dt);
          b.q.premultiply(tmpDq).normalize();
        }
      }

      // Столкновения между вылетевшими кубами
      for (let i = 0; i < n; i++) {
        if (!bodies[i].exited) continue;
        for (let j = i + 1; j < n; j++) {
          if (!bodies[j].exited) continue;
          const a = bodies[i], b = bodies[j];
          const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
          const dist = Math.hypot(dx, dy, dz) || 0.001;
          const minDist = (a.rad + b.rad) * 1.07;
          if (dist < minDist) {
            const nx = dx / dist, ny = dy / dist, nz = dz / dist;
            const overlap = (minDist - dist) * 0.52;
            a.x -= nx * overlap; a.z -= nz * overlap;
            b.x += nx * overlap; b.z += nz * overlap;
            const rvx = b.vx - a.vx, rvy = b.vy - a.vy, rvz = b.vz - a.vz;
            const relN = rvx * nx + rvy * ny + rvz * nz;
            if (relN < 0) {
              const imp = -relN * 0.72;
              a.vx -= imp * nx; a.vy -= imp * ny * 0.3; a.vz -= imp * nz;
              b.vx += imp * nx; b.vy += imp * ny * 0.3; b.vz += imp * nz;
              a.wy += imp * 1.6; b.wy -= imp * 1.6;
              if (-relN > 0.85) {
                events.push({ t: tSec, type: 'clack', x: (a.x + b.x) * 0.5, z: (a.z + b.z) * 0.5, power: Math.min(1, -relN / 6), dieIdx: i });
              }
            }
          }
        }
      }

      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        b.frames.push({ x: b.x, y: b.y, z: b.z, q: b.q.clone(), hidden: !!b._hidden, sc: b._sc });
        if (!b.exited) { allCalm = false; continue; }
        const spd = Math.hypot(b.vx, b.vy, b.vz) + Math.hypot(b.wx, b.wy, b.wz) * 0.14;
        if (spd > 0.22 || b.y > b.restY + 0.02) allCalm = false;
      }
      if (allCalm) { finalStep = step; break; }
    }

    const durSec = Math.max(0.55, finalStep * dt);
    const tracks = bodies.map((b, i) => {
      const qEndInv = b.frames[finalStep].q.clone().invert();
      const qOffset = qEndInv.multiply(diceSpecs[i].qTarget);
      const baked = b.frames.slice(0, finalStep + 1).map(fr => ({
        x: fr.x, y: fr.y, z: fr.z, hidden: fr.hidden, sc: fr.sc,
        q: fr.q.clone().multiply(qOffset).normalize()
      }));
      const last = baked[baked.length - 1];
      last.y = b.restY; last.sc = 1.0; last.hidden = false;
      last.q.copy(diceSpecs[i].qTarget);
      return { frames: baked, endX: last.x, endZ: last.z, restY: b.restY };
    });

    return { tracks, events: events.filter(e => e.t <= durSec), durSec, dt };
  }

  // ================================================================
  // 6. ФОНОВЫЙ ПРОГРЕВ (ZERO-LAG!)
  // ================================================================
  function prewarmTray(eng, trayId, ensureTrayFn) {
    if (!eng || !eng.THREE || !eng.renderer || !ensureTrayFn) return;
    try {
      const prevId = eng.activeTrayObj ? eng.activeTrayObj.id : null;
      const obj = ensureTrayFn(eng, trayId || 'classic_oak');
      if (obj) applyLightProfile(eng.towerAccentLight, obj.id, false);
      if (typeof eng.renderer.compile === 'function') eng.renderer.compile(eng.scene, eng.camera);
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
    version: '2.1',
    buildTrayOrTower,
    simulateTowerPhysics,
    onTrayActivated(eng, obj) { if (eng && obj) applyLightProfile(eng.towerAccentLight, obj.id, false); },
    onInspectActivated(eng, obj) { if (eng && obj) applyLightProfile(eng.trayInspectAccentLight, obj.id, true); },
    prewarmTray,
    schedulePrewarm
  };

  // ================================================================
  // 7. ХИРУРГИЧЕСКИЙ ПАТЧЕР dice_fx_3d.js (ВСЕ 55 СКИНОВ КУБОВ НЕТРОНУТЫ!)
  // ================================================================
  function patchDiceFx3dSource(src) {
    if (!src || src.indexOf('BUILD_CUSTOM_TRAY_OR_TOWER') === -1) return src;
    let out = src;

    // 1) Подключаем HD-конструктор лотков и башен v2.0
    out = out.replace(
      /function BUILD_CUSTOM_TRAY_OR_TOWER\s*\(\s*THREE\s*,\s*trayId\s*,\s*trayRadius\s*=\s*3\.55\s*\)\s*\{/,
      `function BUILD_CUSTOM_TRAY_OR_TOWER(THREE, trayId, trayRadius = 3.55) {
if (window.__DICE_TRAYS_HD && typeof window.__DICE_TRAYS_HD.buildTrayOrTower === 'function') {
  const _hdObj = window.__DICE_TRAYS_HD.buildTrayOrTower(THREE, GET_TRAY_SKIN_BY_ID(trayId).id, trayRadius, typeof ENGINE !== 'undefined' ? ENGINE : null);
  if (_hdObj) return _hdObj;
}`
    );

    // 2) Подключаем нашу плавную 5-фазную физику башен в SIMULATE_DICE_PHYSICS
    out = out.replace(
      /function SIMULATE_DICE_PHYSICS\s*\(\s*THREE\s*,\s*diceSpecs\s*,\s*dieScale\s*,\s*matWeight\s*=\s*'heavy'\s*,\s*throwPower\s*=\s*'normal'\s*,\s*trayMeta\s*=\s*null\s*\)\s*\{/,
      `function SIMULATE_DICE_PHYSICS(THREE, diceSpecs, dieScale, matWeight = 'heavy', throwPower = 'normal', trayMeta = null) {
if (trayMeta && trayMeta.isTower && window.__DICE_TRAYS_HD && typeof window.__DICE_TRAYS_HD.simulateTowerPhysics === 'function') {
  return window.__DICE_TRAYS_HD.simulateTowerPhysics(THREE, diceSpecs, dieScale, matWeight, throwPower, trayMeta);
}`
    );

    // 3) Кэш на все 7 лотков/башен + активация постоянного света (0 перекомпиляций!)
    out = out.replace(/if\s*\(\s*eng\.trayCache\.size\s*>=\s*4\s*\)\s*\{/, 'if (eng.trayCache.size >= 8) {');
    out = out.replace(
      /eng\.activeTrayObj\s*=\s*obj;\s*\r?\n\s*eng\.renderer\.shadowMap\.needsUpdate\s*=\s*true;/,
      `eng.activeTrayObj = obj;
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.onTrayActivated) window.__DICE_TRAYS_HD.onTrayActivated(eng, obj);
eng.renderer.shadowMap.needsUpdate = true;`
    );
    out = out.replace(
      /elemPointLight\.position\.set\(0,\s*2\.3,\s*0\.4\);\s*\r?\n\s*scene\.add\(elemPointLight\);/,
      `elemPointLight.position.set(0, 2.3, 0.4);
scene.add(elemPointLight);
const towerAccentLight = new THREE.PointLight(0xff6218, 0.0, 10.5);
towerAccentLight.position.set(0, 1.35, -2.15);
scene.add(towerAccentLight);`
    );
    out = out.replace(
      /THREE,\s*renderer,\s*scene,\s*envMap,\s*camera,\s*elemPointLight,/,
      'THREE, renderer, scene, envMap, camera, elemPointLight, towerAccentLight,'
    );

    // 4) Фикс pCursor/mCursor + камера башен + физическая отдача (towerTremorK) + событие входа в воронку (tower_enter)
    out = out.replace(
      /const pData = Array\.from\(\{ length: eng\.maxPts \}/,
      'let pCursor = 0, mCursor = 0;\nconst pData = Array.from({ length: eng.maxPts }'
    );
    out = out.replace(
      /const camBase = trayObj\.isTower \? new THREE\.Vector3\(0,\s*10\.9,\s*8\.6\) : new THREE\.Vector3\(0,\s*10\.3,\s*6\.7\);\s*\r?\n\s*const camLook = trayObj\.isTower \? new THREE\.Vector3\(0,\s*0\.35,\s*-0\.20\) : new THREE\.Vector3\(0,\s*-0\.35,\s*0\.78\);\s*\r?\n\s*let towerBurstK = 0;/,
      `const camBase = trayObj.isTower ? new THREE.Vector3(0, 11.6, 10.6) : new THREE.Vector3(0, 10.3, 6.7);
const camLook = trayObj.isTower ? new THREE.Vector3(0, 0.85, -0.58) : new THREE.Vector3(0, -0.35, 0.78);
let towerBurstK = 0, towerTremorK = 0;`
    );
    out = out.replace(
      /\} else if \(ev\.type === 'tower_clack'\) \{\s*\r?\n\s*PLAY_DICE_SFX\('tower_clack', prof, rar, ev\.power\);\s*\r?\n\s*towerBurstK = Math\.max\(towerBurstK, 0\.42\);\s*\r?\n\s*shake = Math\.max\(shake, 0\.032\);/,
      `} else if (ev.type === 'tower_enter') {
PLAY_DICE_SFX('tower_clack', prof, rar, 0.45);
towerBurstK = Math.max(towerBurstK, 0.35);
const enCol = trayObj.towerTheme === 'cthulhu' ? '#2dd4bf' : '#ff8c24';
const [er1, eg1, eb1] = HEX_TO_RGB(enCol);
for (let k = 0; k < 12; k++) {
  const pi = (pCursor++) % eng.maxPts;
  const ang = (Math.PI * 2 * k) / 12 + Math.random() * 0.4;
  pData[pi] = {
    active: true, mode: 'spark', dieIdx: ev.dieIdx || 0,
    x: ev.x + Math.cos(ang) * 0.35, y: 3.22, z: ev.z + Math.sin(ang) * 0.35,
    vx: Math.cos(ang) * 0.032, vy: 0.045 + Math.random() * 0.045, vz: Math.sin(ang) * 0.032,
    r: er1 / 255, g: eg1 / 255, b: eb1 / 255, life: 0.72 + Math.random() * 0.28
  };
}
} else if (ev.type === 'tower_clack') {
PLAY_DICE_SFX('tower_clack', prof, rar, ev.power);
towerBurstK = Math.max(towerBurstK, 0.48);
towerTremorK = Math.max(towerTremorK, 0.85);
shake = Math.max(shake, 0.028);`
    );
    out = out.replace(
      /towerBurstK = 1\.0;\s*\r?\n\s*shake = Math\.max\(shake, 0\.095\);/,
      `towerBurstK = 1.0;
towerTremorK = 1.0;
shake = Math.max(shake, 0.095);`
    );

    // 5) Фикс дёрганой интерполяции через границы hidden/скачка + плавный масштаб в воронке и жёлобе!
    out = out.replace(
      /let curX = a\.x \+ \(b\.x - a\.x\) \* frac \+ shv;\s*\r?\n\s*let curY = a\.y \+ \(b\.y - a\.y\) \* frac \+ recoilY;\s*\r?\n\s*let curZ = a\.z \+ \(b\.z - a\.z\) \* frac;/,
      `const isJump = (a.hidden !== b.hidden) || (Math.abs(b.z - a.z) + Math.abs(b.y - a.y) > 0.75);
const useF = isJump ? (b.hidden ? a : b) : null;
let curX = (useF ? useF.x : (a.x + (b.x - a.x) * frac)) + shv;
let curY = (useF ? useF.y : (a.y + (b.y - a.y) * frac)) + recoilY;
let curZ = useF ? useF.z : (a.z + (b.z - a.z) * frac);`
    );
    out = out.replace(
      /d\.mesh\.visible = !\(a\.hidden && b\.hidden\);\s*\r?\n\s*d\.mesh\.position\.set\(curX, curY, curZ\);\s*\r?\n\s*d\.mesh\.quaternion\.copy\(a\.q\)\.slerp\(b\.q, frac\);/,
      `d.mesh.visible = !(a.hidden || b.hidden);
const scA = a.sc !== undefined ? a.sc : 1, scB = b.sc !== undefined ? b.sc : 1;
const curSc = useF ? (useF.sc !== undefined ? useF.sc : 1) : (scA + (scB - scA) * frac);
d.mesh.scale.setScalar(dieScale * curSc);
d.mesh.position.set(curX, curY, curZ);
if (useF) d.mesh.quaternion.copy(useF.q); else d.mesh.quaternion.copy(a.q).slerp(b.q, frac);`
    );

    // Передаём towerAccentLight и towerTremorK в update башни
    out = out.replace(
      /towerBurstK = Math\.max\(0, towerBurstK - frameDt \* 1\.45\);\s*\r?\n\s*if \(trayObj\.hasAnim\) trayObj\.update\(frameDt, rawSec, towerBurstK\);/,
      `towerBurstK = Math.max(0, towerBurstK - frameDt * 1.45);
towerTremorK = Math.max(0, towerTremorK - frameDt * 4.5);
if (trayObj.hasAnim) trayObj.update(frameDt, rawSec, towerBurstK, eng.towerAccentLight, towerTremorK);`
    );

    // 6) Фоновый прогрев при открытии лотка и смене арены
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

    // 7) 360°-осмотр башен: идеальный свет, дистанция и центрирование скульптуры
    out = out.replace(
      /tScene\.add\(tHemi,\s*tKey,\s*tRim\);/,
      `tHemi.intensity = Math.min(tHemi.intensity || 0.75, 0.58);
tKey.intensity = Math.min(tKey.intensity || 1.45, 1.15);
const tBackRim = new THREE.DirectionalLight(0xa8c8ff, 0.62);
tBackRim.position.set(-4.5, 6.5, -5.5);
const tAccentLight = new THREE.PointLight(0xff6218, 0.0, 11.5);
tAccentLight.position.set(0, 0.6, -1.0);
tScene.add(tHemi, tKey, tRim, tBackRim, tAccentLight);
eng.trayInspectAccentLight = tAccentLight;`
    );
    out = out.replace(
      /const previewTray = BUILD_CUSTOM_TRAY_OR_TOWER\(THREE,\s*trayId,\s*3\.55\);\s*\r?\n\s*previewTray\.group\.position\.set\(0,\s*previewTray\.isTower \? -0\.65 : -0\.15,\s*previewTray\.isTower \? 0\.55 : 0\);/,
      `const previewTray = BUILD_CUSTOM_TRAY_OR_TOWER(THREE, trayId, 3.55);
previewTray.group.position.set(0, previewTray.isTower ? -0.82 : -0.15, previewTray.isTower ? 1.35 : 0);
if (window.__DICE_TRAYS_HD && window.__DICE_TRAYS_HD.onInspectActivated) {
  window.__DICE_TRAYS_HD.onInspectActivated(eng, previewTray);
}`
    );
    out = out.replace(
      /const defZoom = previewTray\.isTower \? 12\.6 : 10\.6;/,
      'const defZoom = previewTray.isTower ? 13.8 : 10.6;'
    );
    out = out.replace(
      /eng\.trayInspectCamera\.lookAt\(0,\s*previewTray\.isTower \? 0\.45 : -0\.1,\s*0\);\s*\r?\n\s*if\s*\(\s*previewTray\.hasAnim\s*\)\s*previewTray\.update\(dt,\s*elapsed,\s*0\);/,
      `eng.trayInspectCamera.lookAt(0, previewTray.isTower ? 0.92 : -0.1, 0);
if (previewTray.hasAnim) previewTray.update(dt, elapsed, 0, eng.trayInspectAccentLight, 0);`
    );

    return out;
  }

  // Перехватываем загрузку dice_fx_3d.js из dice_fx.js — чистая in-memory подмена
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
          node.dataset.dfxHdBypass = '1';
          origAppend(node);
          if (typeof onErr === 'function' && !node.src) onErr.call(node);
        });
      return node;
    }
    return origAppend(node);
  };
})();
