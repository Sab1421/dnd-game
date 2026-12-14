// ================================================================
// 🐉 dice_tower_dragon.js v3.0 — Полая Готическая 3D-Башня «Цитадель Дракона»
// • 100% физически логичная ПОЛАЯ башня:
//   - Сверху — реальный глубокий полый каменный колодец (LatheGeometry с толщиной стен,
//     внутренней каменной кладкой, 2 наклонными каменными рассекателями-отбойниками внутри
//     и пылающим горнилом в глубине шахты!). Никакой «закрытой крышки из кирпичей»!
//   - Спереди — полностью ОТКРЫТАЯ сквозная готическая арка ворот (U-образное основание
//     274° с открытым фасадом, глубокий сводчатый туннель, наклонный обсидиановый жёлоб
//     с лавовыми ручьями прямо в лоток и 2 пылающие жаровни на столбах ворот!).
// • Коллекционная скульптура и материалы уровня dark-fantasy:
//   - Потёртый тёмно-базальтовый резной камень (без «майнкрафтовых» белых кирпичей)
//   - Глубокая багрово-обсидиановая чешуя с бронзовым отблеском (без светло-розовой морды!)
//   - Сбалансированная поза дракона: мускулистые плечи, обе когтистые лапы на столбах ворот,
//     обвивающий хвост, гладкий хищный череп с рычащей пастью и тёмные кожистые крылья.
// ================================================================
(function INIT_DICE_TOWER_DRAGON_V3() {
  if (window.__DICE_TOWER_DRAGON_V2 && window.__DICE_TOWER_DRAGON_V2.version === '3.0') return;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};

  function makeRng(seedStr) {
    let s = 73856093;
    const str = String(seedStr || 'drg3');
    for (let i = 0; i < str.length; i++) s = (s * 31 + str.charCodeAt(i)) % 2147483647;
    return () => {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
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

  function getSharedGeom(key, fn) {
    if (GEOM_CACHE[key]) return GEOM_CACHE[key];
    const g = fn();
    GEOM_CACHE[key] = g;
    return g;
  }

  // ================================================================
  // 1. PBR-ТЕКСТУРЫ DARK-FANTASY (ЧЕШУЯ, КРЫЛЬЯ, РОГА, ГОТИЧЕСКИЙ КАМЕНЬ, ГЛАЗ)
  // ================================================================
  function getDragonTextures(THREE, aniso) {
    if (TEX_CACHE._v3) return TEX_CACHE._v3;
    const rnd = makeRng('dragon_pbr_v3');

    // --- A) ТЁМНАЯ БАГРОВО-ОБСИДИАНОВАЯ ЧЕШУЯ ДРАКОНА (цвет + рельеф + шероховатость + тлеющие щели) ---
    const scCol = document.createElement('canvas'); scCol.width = 512; scCol.height = 512;
    const sc = scCol.getContext('2d');
    const scBmp = document.createElement('canvas'); scBmp.width = 512; scBmp.height = 512;
    const sb = scBmp.getContext('2d');
    const scRgh = document.createElement('canvas'); scRgh.width = 512; scRgh.height = 512;
    const sr = scRgh.getContext('2d');
    const scEm = document.createElement('canvas'); scEm.width = 512; scEm.height = 512;
    const se = scEm.getContext('2d');

    sc.fillStyle = '#0d0404'; sc.fillRect(0, 0, 512, 512);
    sb.fillStyle = '#141414'; sb.fillRect(0, 0, 512, 512);
    sr.fillStyle = '#d8d8d8'; sr.fillRect(0, 0, 512, 512);
    se.fillStyle = '#0c0200'; se.fillRect(0, 0, 512, 512);

    const cols = 12, rows = 16;
    const dx = 512 / cols, dy = 512 / rows;
    for (let r = -1; r <= rows + 1; r++) {
      for (let c = -1; c <= cols + 1; c++) {
        const cx = (c + (r % 2 === 0 ? 0 : 0.5)) * dx;
        const cy = r * dy;
        const w = dx * 0.56, h = dy * 0.90;

        const traceScale = (ctx2) => {
          ctx2.beginPath();
          ctx2.moveTo(cx, cy - h * 0.55);
          ctx2.quadraticCurveTo(cx + w * 1.06, cy - h * 0.14, cx + w * 0.80, cy + h * 0.44);
          ctx2.quadraticCurveTo(cx + w * 0.26, cy + h * 0.94, cx, cy + h * 1.08);
          ctx2.quadraticCurveTo(cx - w * 0.26, cy + h * 0.94, cx - w * 0.80, cy + h * 0.44);
          ctx2.quadraticCurveTo(cx - w * 1.06, cy - h * 0.14, cx, cy - h * 0.55);
          ctx2.closePath();
        };

        // Едва заметное тление жара глубоко между чешуйками
        if ((r * 3 + c) % 4 === 0) {
          se.strokeStyle = 'rgba(235,62,10,0.34)'; se.lineWidth = 2.2;
          traceScale(se); se.stroke();
        }
        se.fillStyle = '#030000'; traceScale(se); se.fill();

        // Глубокий вулканически-багровый оттенок (НЕ светло-красный и НЕ розовый!)
        const sh = (rnd() - 0.5) * 14;
        const g = sc.createRadialGradient(cx - w * 0.12, cy - h * 0.10, 2, cx, cy + h * 0.16, h * 1.15);
        g.addColorStop(0, `rgb(${Math.round(98 + sh)},${Math.round(21 + sh * 0.3)},${Math.round(16 + sh * 0.2)})`);
        g.addColorStop(0.45, `rgb(${Math.round(58 + sh * 0.5)},12,11)`);
        g.addColorStop(0.84, '#240908');
        g.addColorStop(1, '#0c0303');
        sc.fillStyle = g; traceScale(sc); sc.fill();

        // Тонкий патинированный бронзово-медный край и центральный киль
        sc.strokeStyle = 'rgba(168,104,54,0.28)'; sc.lineWidth = 1.2; sc.stroke();
        sc.strokeStyle = 'rgba(186,118,68,0.20)'; sc.lineWidth = 1.4;
        sc.beginPath(); sc.moveTo(cx, cy - h * 0.28); sc.lineTo(cx, cy + h * 0.82); sc.stroke();

        // Рельеф + зеркальный блик на гребне чешуи (roughness темнее = блестяще)
        const bg = sb.createRadialGradient(cx, cy + h * 0.05, 1, cx, cy + h * 0.15, h * 1.05);
        bg.addColorStop(0, '#f4f4f4'); bg.addColorStop(0.55, '#9c9c9c'); bg.addColorStop(0.92, '#343434'); bg.addColorStop(1, '#0e0e0e');
        sb.fillStyle = bg; traceScale(sb); sb.fill();
        sb.strokeStyle = '#ffffff'; sb.lineWidth = 1.8;
        sb.beginPath(); sb.moveTo(cx, cy - h * 0.24); sb.lineTo(cx, cy + h * 0.80); sb.stroke();

        sr.fillStyle = '#686868'; traceScale(sr); sr.fill();
        sr.strokeStyle = '#c8c8c8'; sr.lineWidth = 2.0; sr.stroke();
      }
    }

    // --- B) ТЁМНАЯ КОЖИСТАЯ ПЕРЕПОНКА КРЫЛА (Обсидианово-багровая с тонкими тлеющими жилами + рваный край) ---
    const wCol = document.createElement('canvas'); wCol.width = 512; wCol.height = 512;
    const wc = wCol.getContext('2d');
    const wEm = document.createElement('canvas'); wEm.width = 512; wEm.height = 512;
    const we = wEm.getContext('2d');
    wc.clearRect(0, 0, 512, 512);
    we.fillStyle = '#000000'; we.fillRect(0, 0, 512, 512);

    wc.save();
    wc.beginPath();
    wc.moveTo(0, 0); wc.lineTo(486, 0);
    for (let y = 0; y <= 512; y += 16) {
      const notch = (y % 64 === 32) ? 38 : ((y % 32 === 16) ? 16 : 4);
      wc.lineTo(498 - notch + Math.sin(y * 0.09) * 11, y);
    }
    wc.lineTo(0, 512); wc.closePath(); wc.clip();

    const wg = wc.createLinearGradient(0, 0, 512, 0);
    wg.addColorStop(0, '#180707');
    wg.addColorStop(0.38, '#3d100c');
    wg.addColorStop(0.76, '#5c1a0e');
    wg.addColorStop(1, '#260a08');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 512);

    // Кожаная морщинистая фактура
    for (let f = 0; f < 46; f++) {
      const y0 = f * 11 + rnd() * 5;
      wc.strokeStyle = f % 2 === 0 ? 'rgba(180,96,52,0.10)' : 'rgba(8,2,2,0.42)';
      wc.lineWidth = 1.8;
      wc.beginPath(); wc.moveTo(0, y0);
      wc.bezierCurveTo(170, y0 + Math.sin(f) * 14, 340, y0 - Math.cos(f) * 14, 512, y0 + 6);
      wc.stroke();
    }
    // Деликатные тлеющие огненные жилки в глубине перепонки
    for (let v = 0; v < 12; v++) {
      let vx = 18 + rnd() * 55, vy = 32 + v * 38;
      wc.strokeStyle = 'rgba(218,92,28,0.42)'; wc.lineWidth = 2.4;
      we.strokeStyle = 'rgba(235,72,12,0.58)'; we.lineWidth = 2.8;
      wc.beginPath(); we.beginPath();
      wc.moveTo(vx, vy); we.moveTo(vx, vy);
      for (let st = 0; st < 6; st++) {
        vx += 56 + rnd() * 34; vy += (rnd() - 0.5) * 34;
        wc.lineTo(vx, vy); we.lineTo(vx, vy);
      }
      wc.stroke(); we.stroke();
    }
    const wGlow = we.createRadialGradient(220, 256, 20, 220, 256, 250);
    wGlow.addColorStop(0, 'rgba(180,38,8,0.34)');
    wGlow.addColorStop(1, 'rgba(0,0,0,0)');
    we.fillStyle = wGlow; we.fillRect(0, 0, 512, 512);
    wc.restore();

    // --- C) СТАРАЯ ОБУГЛЕННАЯ КОСТЬ РОГОВ (тёмная бронза -> слоновая кость -> угольно-чёрный кончик) ---
    const hCol = document.createElement('canvas'); hCol.width = 256; hCol.height = 128;
    const hc = hCol.getContext('2d');
    const hBmp = document.createElement('canvas'); hBmp.width = 256; hBmp.height = 128;
    const hb = hBmp.getContext('2d');
    const hg = hc.createLinearGradient(0, 0, 256, 0);
    hg.addColorStop(0, '#3a261c');
    hg.addColorStop(0.28, '#8a6c4e');
    hg.addColorStop(0.62, '#a88c6a');
    hg.addColorStop(0.86, '#2e1e18');
    hg.addColorStop(1, '#120b09');
    hc.fillStyle = hg; hc.fillRect(0, 0, 256, 128);
    hb.fillStyle = '#808080'; hb.fillRect(0, 0, 256, 128);
    for (let x = 6; x < 256; x += 10) {
      hc.strokeStyle = 'rgba(14,7,4,0.62)'; hc.lineWidth = 3.2;
      hc.beginPath(); hc.moveTo(x, 0); hc.lineTo(x + 3, 128); hc.stroke();
      hc.strokeStyle = 'rgba(235,212,175,0.22)'; hc.lineWidth = 1.4;
      hc.beginPath(); hc.moveTo(x + 3, 0); hc.lineTo(x + 6, 128); hc.stroke();
      hb.strokeStyle = '#181818'; hb.lineWidth = 3.6;
      hb.beginPath(); hb.moveTo(x, 0); hb.lineTo(x + 3, 128); hb.stroke();
      hb.strokeStyle = '#ececec'; hb.lineWidth = 2.4;
      hb.beginPath(); hb.moveTo(x + 3, 0); hb.lineTo(x + 6, 128); hb.stroke();
    }

    // --- D) СОСТАРЕННЫЙ ВУЛКАНИЧЕСКИЙ БАЗАЛЬТ КРЕПОСТИ (Естественная резная кладка, БЕЗ яркой сетки!) ---
    const stCol = document.createElement('canvas'); stCol.width = 512; stCol.height = 512;
    const stc = stCol.getContext('2d');
    const stBmp = document.createElement('canvas'); stBmp.width = 512; stBmp.height = 512;
    const stb = stBmp.getContext('2d');
    const stRgh = document.createElement('canvas'); stRgh.width = 512; stRgh.height = 512;
    const str = stRgh.getContext('2d');

    stc.fillStyle = '#141418'; stc.fillRect(0, 0, 512, 512);
    stb.fillStyle = '#202020'; stb.fillRect(0, 0, 512, 512);
    str.fillStyle = '#d4d4d4'; str.fillRect(0, 0, 512, 512);

    // Крупные неровные тёсаные блоки готического замка (низкий контраст швов = кинематографичный камень!)
    const rowHeights = [72, 62, 68, 56, 70, 60, 64, 60];
    let curY = 0;
    for (let r = 0; r < rowHeights.length; r++) {
      const bH = rowHeights[r];
      let curX = -(r % 2) * 58;
      while (curX < 512) {
        const bW = 86 + Math.floor(rnd() * 58);
        const lum = 28 + Math.floor(rnd() * 14);
        const warm = Math.floor(rnd() * 4);
        const bg = stc.createLinearGradient(curX, curY, curX, curY + bH);
        bg.addColorStop(0, `rgb(${lum + 9 + warm},${lum + 8},${lum + 12})`);
        bg.addColorStop(0.55, `rgb(${lum + warm},${lum},${lum + 4})`);
        bg.addColorStop(1, `rgb(${Math.max(12, lum - 8)},${Math.max(12, lum - 8)},${Math.max(14, lum - 5)})`);
        stc.fillStyle = bg;
        stc.fillRect(curX + 2, curY + 2, bW - 4, bH - 4);
        // Едва заметная фаска и сколы
        stc.fillStyle = 'rgba(145,154,172,0.06)';
        stc.fillRect(curX + 3, curY + 2, bW - 6, 3);

        stb.fillStyle = `rgb(${155 + Math.floor(rnd() * 35)},${155 + Math.floor(rnd() * 35)},${155 + Math.floor(rnd() * 35)})`;
        stb.fillRect(curX + 3, curY + 3, bW - 6, bH - 6);
        str.fillStyle = `rgb(${145 + Math.floor(rnd() * 45)},${145 + Math.floor(rnd() * 45)},${145 + Math.floor(rnd() * 45)})`;
        str.fillRect(curX + 3, curY + 3, bW - 6, bH - 6);
        curX += bW;
      }
      curY += bH;
    }
    // Органические пятна копоти, выветривания и мелкое зерно базальта
    for (let s = 0; s < 24; s++) {
      const sx = rnd() * 512, sy = rnd() * 512, sr2 = 34 + rnd() * 82;
      const sg = stc.createRadialGradient(sx, sy, 4, sx, sy, sr2);
      sg.addColorStop(0, s % 3 === 0 ? 'rgba(65,36,24,0.16)' : 'rgba(4,4,7,0.30)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      stc.fillStyle = sg; stc.beginPath(); stc.arc(sx, sy, sr2, 0, Math.PI * 2); stc.fill();
    }
    for (let i = 0; i < 2400; i++) {
      const px = rnd() * 512, py = rnd() * 512, sz = 1 + rnd() * 2.5;
      stc.fillStyle = i % 2 === 0 ? 'rgba(180,185,200,0.045)' : 'rgba(2,2,4,0.22)';
      stc.fillRect(px, py, sz, sz);
      stb.fillStyle = i % 2 === 0 ? 'rgba(235,235,235,0.16)' : 'rgba(30,30,30,0.24)';
      stb.fillRect(px, py, sz, sz);
    }
    // Вертикальное затемнение копотью снизу и сверху (AO)
    const aoG = stc.createLinearGradient(0, 0, 0, 512);
    aoG.addColorStop(0, 'rgba(0,0,0,0.28)');
    aoG.addColorStop(0.18, 'rgba(0,0,0,0)');
    aoG.addColorStop(0.80, 'rgba(0,0,0,0)');
    aoG.addColorStop(1, 'rgba(0,0,0,0.42)');
    stc.fillStyle = aoG; stc.fillRect(0, 0, 512, 512);

    // --- E) ОГНЕННЫЙ ГЛАЗ ДРАКОНА ---
    const eyeCv = document.createElement('canvas'); eyeCv.width = 128; eyeCv.height = 128;
    const ec = eyeCv.getContext('2d');
    const eg = ec.createRadialGradient(64, 64, 5, 64, 64, 60);
    eg.addColorStop(0, '#fffce0');
    eg.addColorStop(0.24, '#ffbf18');
    eg.addColorStop(0.62, '#ea4206');
    eg.addColorStop(0.90, '#4a0602');
    eg.addColorStop(1, '#120200');
    ec.fillStyle = eg; ec.fillRect(0, 0, 128, 128);
    ec.save(); ec.translate(64, 64);
    for (let k = 0; k < 32; k++) {
      const a = (Math.PI * 2 * k) / 32;
      ec.strokeStyle = 'rgba(255,240,145,0.34)'; ec.lineWidth = 1.6;
      ec.beginPath(); ec.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ec.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); ec.stroke();
    }
    ec.fillStyle = '#060102';
    ec.beginPath(); ec.moveTo(0, -50); ec.quadraticCurveTo(12, 0, 0, 50); ec.quadraticCurveTo(-12, 0, 0, -50); ec.closePath(); ec.fill();
    ec.fillStyle = 'rgba(255,255,255,0.92)';
    ec.beginPath(); ec.ellipse(-14, -18, 8, 4.5, -0.45, 0, Math.PI * 2); ec.fill();
    ec.restore();

    const scaleMap = makeTex(THREE, scCol, true, true, aniso); scaleMap.repeat.set(3, 2);
    const scaleBump = makeTex(THREE, scBmp, false, true, aniso); scaleBump.repeat.set(3, 2);
    const scaleRough = makeTex(THREE, scRgh, false, true, aniso); scaleRough.repeat.set(3, 2);
    const scaleEm = makeTex(THREE, scEm, true, true, aniso); scaleEm.repeat.set(3, 2);

    const headScaleMap = makeTex(THREE, scCol, true, true, aniso); headScaleMap.repeat.set(2, 2);
    const headScaleBump = makeTex(THREE, scBmp, false, true, aniso); headScaleBump.repeat.set(2, 2);

    const stoneMap = makeTex(THREE, stCol, true, true, aniso); stoneMap.repeat.set(2, 1.5);
    const stoneBump = makeTex(THREE, stBmp, false, true, aniso); stoneBump.repeat.set(2, 1.5);
    const stoneRough = makeTex(THREE, stRgh, false, true, aniso); stoneRough.repeat.set(2, 1.5);

    const res = {
      scaleMap, scaleBump, scaleRough, scaleEm,
      headScaleMap, headScaleBump,
      wingMap: makeTex(THREE, wCol, true, false, aniso),
      wingEm: makeTex(THREE, wEm, true, false, aniso),
      hornMap: makeTex(THREE, hCol, true, true, aniso),
      hornBump: makeTex(THREE, hBmp, false, true, aniso),
      stoneMap, stoneBump, stoneRough,
      eyeMap: makeTex(THREE, eyeCv, true, false, 4)
    };
    TEX_CACHE._v3 = res;
    return res;
  }

  // ================================================================
  // 2. СКУЛЬПТУРНЫЕ И АРХИТЕКТУРНЫЕ ГЕОМЕТРИИ (ПОЛЫЕ СТЕНЫ, ЛОФТ, КРЫЛЬЯ)
  // ================================================================
  function createSculptedTube(THREE, pts, segs, baseRadius, radialSegs, profileFn) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, segs, baseRadius, radialSegs, false);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.min(1, Math.max(0, uv.getX(i)));
      const v = uv.getY(i);
      const cp = curve.getPoint(u);
      const sc = profileFn(u, v * Math.PI * 2, cp);
      pos.setXYZ(i, cp.x + (pos.getX(i) - cp.x) * sc, cp.y + (pos.getY(i) - cp.y) * sc, cp.z + (pos.getZ(i) - cp.z) * sc);
    }
    g.computeVertexNormals();
    return { geom: g, curve };
  }

  function createSmoothAnatomicLoft(THREE, stations, radialSegs) {
    const positions = [], uvs = [], indices = [];
    const nS = stations.length;
    for (let s = 0; s < nS; s++) {
      const st = stations[s], u = s / (nS - 1);
      for (let r = 0; r <= radialSegs; r++) {
        const v = r / radialSegs, th = v * Math.PI * 2;
        let cx = Math.cos(th), sy = Math.sin(th);
        if (sy > 0 && st.crest) {
          cx *= (1.0 - Math.pow(sy, 1.4) * st.crest);
          sy += Math.pow(sy, 3.0) * (st.crestLift || 0);
        }
        if (st.cheekFlare && Math.abs(sy) < 0.45) {
          cx *= (1.0 + (1.0 - Math.abs(sy) / 0.45) * st.cheekFlare);
        }
        if (sy < 0 && st.botFlat) sy *= (1.0 - st.botFlat);
        positions.push(cx * st.rx, st.cy + sy * st.ry, st.z);
        uvs.push(u, v);
      }
    }
    const stride = radialSegs + 1;
    for (let s = 0; s < nS - 1; s++) {
      for (let r = 0; r < radialSegs; r++) {
        const a = s * stride + r;
        indices.push(a, a + 1, a + stride, a + 1, a + stride + 1, a + stride);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }

  function createWingMembraneGeo(THREE, curves, stepsU, stepsV, sag) {
    const positions = [], uvs = [], indices = [];
    let vertOffset = 0;
    for (let b = 0; b < curves.length - 1; b++) {
      const cA = curves[b], cB = curves[b + 1];
      for (let iu = 0; iu <= stepsU; iu++) {
        const u = iu / stepsU, pA = cA.getPoint(u), pB = cB.getPoint(u);
        for (let iv = 0; iv <= stepsV; iv++) {
          const v = iv / stepsV;
          const scallop = Math.sin(v * Math.PI) * Math.pow(u, 2.0) * sag;
          const billowZ = -Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.16;
          positions.push(pA.x + (pB.x - pA.x) * v, pA.y + (pB.y - pA.y) * v - scallop, pA.z + (pB.z - pA.z) * v + billowZ);
          uvs.push(u, (b + v) / (curves.length - 1));
        }
      }
      const row = stepsV + 1;
      for (let iu = 0; iu < stepsU; iu++) {
        for (let iv = 0; iv < stepsV; iv++) {
          const a = vertOffset + iu * row + iv;
          indices.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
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

  function createArchVoussoirGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.145, 0); sh.lineTo(0.145, 0); sh.lineTo(0.205, 0.32); sh.lineTo(-0.205, 0.32); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.028, bevelSegments: 2 });
    g.translate(0, 0, -0.21); g.computeVertexNormals();
    return g;
  }

  function createDorsalFinGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.04); sh.quadraticCurveTo(0.06, 0.14, -0.08, 0.34); sh.quadraticCurveTo(-0.14, 0.16, -0.18, -0.02); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.052, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.012, bevelSegments: 2 });
    g.translate(0, 0, -0.026); g.computeVertexNormals();
    return g;
  }

  // РЕАЛЬНАЯ ПОЛАЯ ВЕРХНЯЯ ШАХТА С ТОЛЩИНОЙ СТЕН, КАРНИЗОМ И ОТКРЫТЫМ КОЛОДЦЕМ СВЕРХУ И СНИЗУ!
  function createHollowUpperShaftGeo(THREE, sides) {
    const pts = [
      new THREE.Vector2(1.38, 1.66), // низ наружной стены
      new THREE.Vector2(1.18, 3.06), // сужение башни вверх
      new THREE.Vector2(1.28, 3.14), // выступ карниза
      new THREE.Vector2(1.28, 3.26), // верхний край карниза
      new THREE.Vector2(0.92, 3.26), // верхний край парапета (толщина стены 0.36!)
      new THREE.Vector2(0.88, 3.18), // скос внутрь колодца
      new THREE.Vector2(0.96, 1.66), // внутренняя стена полой шахты вниз!
      new THREE.Vector2(1.38, 1.66)  // нижний стык с цоколем
    ];
    const g = new THREE.LatheGeometry(pts, sides);
    g.computeVertexNormals();
    return g;
  }

  // РЕАЛЬНОЕ ПОЛОЕ U-ОБРАЗНОЕ ОСНОВАНИЕ (ОТКРЫТЫЕ 86° СПЕРЕДИ ПОД СКВОЗНЫЕ ВОРОТА!)
  function createHollowLowerBaseGeo(THREE, segs) {
    const pts = [
      new THREE.Vector2(1.62, 0.00), // широкий цоколь внизу
      new THREE.Vector2(1.62, 0.28),
      new THREE.Vector2(1.50, 0.36), // скос цоколя
      new THREE.Vector2(1.38, 1.72), // наружная стена до стыка с верхней шахтой
      new THREE.Vector2(0.96, 1.72), // верхний стык
      new THREE.Vector2(1.04, 0.04), // внутренняя стена тёмной камеры!
      new THREE.Vector2(1.62, 0.00)
    ];
    // phi=0 это строго +Z (перед). Начинаем с +43° и идём 274° вокруг правого бока, тыла и левого бока!
    const g = new THREE.LatheGeometry(pts, segs, Math.PI * 0.24, Math.PI * 1.52);
    g.computeVertexNormals();
    return g;
  }

  // ================================================================
  // 3. GLSL-ШЕЙДЕРЫ: ПЛАМЯ ГОРНИЛА И ЖИВОЙ ОГОНЬ ЖАРОВЕН
  // ================================================================
  const COMMON_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const FORGE_FIRE_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float t = uTime * (2.0 + uBurst * 2.8);
      float n1 = noise(vec2(p.x * 4.2, p.y * 4.2 - t));
      float n2 = noise(vec2(cos(ang * 3.0) * r * 5.0 + t * 0.6, sin(ang * 3.0) * r * 5.0 - t * 1.2));
      float heat = clamp((1.0 - r * 0.72) * 0.72 + (n1 * 0.56 + n2 * 0.44) * 0.72 + uBurst * 0.46, 0.0, 1.5);
      vec3 deep = vec3(0.42, 0.04, 0.01);
      vec3 mid  = vec3(0.98, 0.34, 0.03);
      vec3 hot  = vec3(1.00, 0.92, 0.46);
      vec3 col = mix(deep, mid, smoothstep(0.14, 0.58, heat));
      col = mix(col, hot, smoothstep(0.56, 1.04, heat));
      float a = smoothstep(1.0, 0.14, r) * (0.86 + uBurst * 0.14);
      gl_FragColor = vec4(col * (1.0 + uBurst * 0.65), a);
    }
  `;

  const BRAZIER_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      float dx = abs(vUv.x - 0.5) * 2.0;
      float sway = sin(uTime * 7.0 + vUv.y * 5.0) * 0.16 * vUv.y;
      float shape = 1.0 - smoothstep(0.0, 1.0 - vUv.y * 0.86, abs(dx + sway));
      float n = noise(vec2(vUv.x * 5.0, vUv.y * 4.5 - uTime * 5.5));
      float mask = shape * smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.22, vUv.y) * (0.65 + 0.55 * n);
      if (mask < 0.04) discard;
      vec3 col = mix(vec3(1.0, 0.34, 0.03), vec3(1.0, 0.94, 0.50), clamp(1.0 - vUv.y * 0.65 + n * 0.25 + uBurst * 0.2, 0.0, 1.0));
      gl_FragColor = vec4(col * (1.0 + uBurst * 0.5), clamp(mask, 0.0, 0.92));
    }
  `;

  // ================================================================
  // 4. СБОРКА ПОЛОЙ ЦИТАДЕЛИ ДРАКОНА v3.0
  // ================================================================
  function build(THREE, parentGroup, sharedTex, eng) {
    const aniso = (eng && eng.renderer && eng.renderer.capabilities)
      ? Math.min(16, eng.renderer.capabilities.getMaxAnisotropy() || 8) : 8;
    const dt = getDragonTextures(THREE, aniso);
    const ownedMats = [];
    const trackM = m => { ownedMats.push(m); return m; };

    const towerGrp = new THREE.Group();
    towerGrp.position.set(0, 0, -3.55);
    parentGroup.add(towerGrp);

    // --- МАТЕРИАЛЫ ---
    const stoneMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.stoneMap, bumpMap: dt.stoneBump, bumpScale: 0.065,
      roughnessMap: dt.stoneRough, roughness: 0.84, metalness: 0.14
    }));
    const innerStoneMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.stoneMap, bumpMap: dt.stoneBump, bumpScale: 0.05,
      color: 0x62504c, emissive: 0x3b0e04, emissiveIntensity: 0.35, roughness: 0.90, metalness: 0.10
    }));
    const darkIronMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x262830, roughness: 0.34, metalness: 0.88
    }));
    const agedBronzeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x9b6e38, emissive: 0x3d1604, emissiveIntensity: 0.16, roughness: 0.30, metalness: 0.86
    }));
    const dragonBodyMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.scaleMap, bumpMap: dt.scaleBump, bumpScale: 0.062,
      roughnessMap: dt.scaleRough,
      emissive: new THREE.Color('#e84a0c'), emissiveMap: dt.scaleEm, emissiveIntensity: 0.45,
      color: 0xffffff, roughness: 0.42, metalness: 0.32, clearcoat: 0.34, clearcoatRoughness: 0.30
    }));
    const dragonHeadMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.headScaleMap, bumpMap: dt.headScaleBump, bumpScale: 0.054,
      color: 0xc8a49c, emissive: 0x320804, emissiveIntensity: 0.22,
      roughness: 0.38, metalness: 0.34, clearcoat: 0.36, clearcoatRoughness: 0.26
    }));
    const jawPlateMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x4e3528, emissive: 0x2a0c04, emissiveIntensity: 0.16, roughness: 0.46, metalness: 0.36
    }));
    const hornMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.hornMap, bumpMap: dt.hornBump, bumpScale: 0.052,
      color: 0xd8c8b6, roughness: 0.40, metalness: 0.20
    }));
    const wingMemMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.wingMap, emissiveMap: dt.wingEm, emissive: new THREE.Color('#ea4a0c'),
      emissiveIntensity: 0.56, alphaTest: 0.32,
      roughness: 0.56, metalness: 0.08, clearcoat: 0.18, side: THREE.DoubleSide
    }));
    const fangMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xe6dac4, roughness: 0.24, metalness: 0.08
    }));
    const eyeMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.eyeMap, emissiveMap: dt.eyeMap,
      emissive: new THREE.Color('#ffaa1e'), emissiveIntensity: 1.55, roughness: 0.06
    }));
    const lavaMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xff6a14, emissive: 0xff3b00, emissiveIntensity: 1.75, roughness: 0.16
    }));
    const fireMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT, fragmentShader: FORGE_FIRE_FRAG, customProgramCacheKey: () => 'dfx_drg_v3_fire',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const brazierFlameMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT, fragmentShader: BRAZIER_FRAG, customProgramCacheKey: () => 'dfx_drg_v3_braz',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const cavernMat = trackM(new THREE.MeshBasicMaterial({ color: 0x0b0202 }));

    // ================================================================
    // A) 100% ПОЛАЯ ГОТИЧЕСКАЯ БАШНЯ (ОТКРЫТЫЙ КОЛОДЕЦ СВЕРХУ + ОТКРЫТЫЕ ВОРОТА СПЕРЕДИ!)
    // ================================================================
    // 1) Нижний U-образный полый ярус (передние 86° полностью ОТКРЫТЫ под арку и жёлоб!)
    const lowerBase = new THREE.Mesh(getSharedGeom('d3_lower_u', () => createHollowLowerBaseGeo(THREE, 18)), stoneMat);
    lowerBase.castShadow = true; lowerBase.receiveShadow = true;
    towerGrp.add(lowerBase);

    // 2) Верхняя ПОЛАЯ восьмигранная шахта (y=1.66..3.26, полностью открыта сверху и вниз в камеру!)
    const upperShaft = new THREE.Mesh(getSharedGeom('d3_upper_hollow', () => createHollowUpperShaftGeo(THREE, 8)), stoneMat);
    upperShaft.rotation.y = Math.PI / 8;
    upperShaft.castShadow = true; upperShaft.receiveShadow = true;
    towerGrp.add(upperShaft);

    // 3) ВНУТРЕННИЕ КАМЕННЫЕ ОТБОЙНИКИ-РАССЕКАТЕЛИ (видны, когда смотришь сверху в полый колодец!)
    const baffleG = getSharedGeom('d3_baffle', () => new THREE.BoxGeometry(1.56, 0.10, 0.72));
    const baf1 = new THREE.Mesh(baffleG, innerStoneMat);
    baf1.position.set(0, 2.48, -0.32); baf1.rotation.x = 0.42; // верхний задний отбойник
    const baf2 = new THREE.Mesh(baffleG, innerStoneMat);
    baf2.position.set(0, 1.94, 0.34); baf2.rotation.x = -0.44; // нижний передний отбойник
    towerGrp.add(baf1, baf2);

    // Жар пылающего горнила глубоко на дне полой шахты (виден И сверху в колодец, И спереди в открытую арку!)
    const coreHearth = new THREE.Mesh(getSharedGeom('d3_hearth', () => new THREE.CircleGeometry(0.92, 24)), fireMat);
    coreHearth.rotation.x = -Math.PI / 2;
    coreHearth.position.set(0, 0.92, -0.08);
    towerGrp.add(coreHearth);

    // Кованые обручи крепости (только на верхнем ярусе, чтобы не перекрывать открытые ворота!)
    const upperBandG = getSharedGeom('d3_uband', () => new THREE.TorusGeometry(1.26, 0.05, 8, 8));
    [1.82, 2.94].forEach((by, bi) => {
      const bm = new THREE.Mesh(upperBandG, bi === 1 ? agedBronzeMat : darkIronMat);
      bm.rotation.x = Math.PI / 2; bm.rotation.z = Math.PI / 8;
      bm.scale.setScalar(1.04 - bi * 0.07); bm.position.set(0, by, 0);
      towerGrp.add(bm);
    });

    // 8 резных готических зубцов + кованые шипы вокруг открытого верхнего колодца
    const merlonG = getSharedGeom('d3_merlon', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.19, 0); sh.lineTo(0.19, 0); sh.lineTo(0.15, 0.34); sh.lineTo(0, 0.46); sh.lineTo(-0.15, 0.34); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
      g.translate(0, 0, -0.12); return g;
    });
    for (let m = 0; m < 8; m++) {
      const a = (Math.PI * 2 * m) / 8 + Math.PI / 8;
      const ml = new THREE.Mesh(merlonG, stoneMat);
      ml.position.set(Math.cos(a) * 1.14, 3.24, Math.sin(a) * 1.14);
      ml.rotation.y = -a + Math.PI / 2;
      towerGrp.add(ml);
    }

    // Две боковые сторожевые мини-башенки с острыми шпилями и тлеющими бойницами
    const turretG = getSharedGeom('d3_turret', () => new THREE.CylinderGeometry(0.32, 0.40, 2.38, 8));
    const roofG = getSharedGeom('d3_roof', () => new THREE.ConeGeometry(0.42, 0.86, 8));
    const slitG = getSharedGeom('d3_slit', () => new THREE.BoxGeometry(0.07, 0.56, 0.07));
    [-1, 1].forEach(side => {
      const tx = side * 1.44, tz = -0.16;
      const tur = new THREE.Mesh(turretG, stoneMat); tur.position.set(tx, 1.19, tz); tur.castShadow = true; tur.receiveShadow = true;
      const rf = new THREE.Mesh(roofG, darkIronMat); rf.position.set(tx, 2.80, tz);
      const sl = new THREE.Mesh(slitG, lavaMat); sl.position.set(tx + side * 0.04, 1.48, tz + 0.36);
      towerGrp.add(tur, rf, sl);
    });

    // --- ШИРОКИЕ СКВОЗНЫЕ ГОТИЧЕСКИЕ ВОРОТА (x ∈ [-0.76, +0.76], y ∈ [0.08, 1.54] — 100% ПРОСВЕТ ВНУТРЬ!) ---
    const pillarG = getSharedGeom('d3_pillar', () => new THREE.BoxGeometry(0.46, 1.58, 0.78));
    const capG = getSharedGeom('d3_pcap', () => new THREE.BoxGeometry(0.56, 0.16, 0.88));
    const brazBowlG = getSharedGeom('d3_braz_bowl', () => new THREE.LatheGeometry([
      new THREE.Vector2(0.001, 0), new THREE.Vector2(0.09, 0.02), new THREE.Vector2(0.06, 0.08),
      new THREE.Vector2(0.20, 0.16), new THREE.Vector2(0.22, 0.21), new THREE.Vector2(0.17, 0.21),
      new THREE.Vector2(0.13, 0.14), new THREE.Vector2(0.001, 0.12)
    ], 12));
    const brazFlameG = getSharedGeom('d3_braz_fl', () => { const g = new THREE.PlaneGeometry(0.32, 0.50); g.translate(0, 0.24, 0); return g; });

    [-1, 1].forEach(side => {
      // Массивные столбы, аккуратно закрывающие вертикальные торцы U-образной стены!
      const pil = new THREE.Mesh(pillarG, stoneMat);
      pil.position.set(side * 1.00, 0.79, 1.00);
      pil.castShadow = true; pil.receiveShadow = true;
      const cap = new THREE.Mesh(capG, stoneMat); cap.position.set(side * 1.00, 1.60, 1.00);
      const baseP = new THREE.Mesh(capG, darkIronMat); baseP.position.set(side * 1.00, 0.08, 1.00);
      towerGrp.add(pil, cap, baseP);

      // Пылающие бронзовые жаровни по краям ворот (добавляют живой свет и масштаб!)
      const bPos = [side * 1.04, 1.68, 1.24];
      const bowl = new THREE.Mesh(brazBowlG, darkIronMat); bowl.position.set(bPos[0], bPos[1], bPos[2]);
      const emb = new THREE.Mesh(getSharedGeom('d3_emb', () => new THREE.SphereGeometry(0.13, 8, 6)), lavaMat);
      emb.scale.set(1, 0.45, 1); emb.position.set(bPos[0], bPos[1] + 0.16, bPos[2]);
      const f1 = new THREE.Mesh(brazFlameG, brazierFlameMat); f1.position.set(bPos[0], bPos[1] + 0.15, bPos[2]);
      const f2 = new THREE.Mesh(brazFlameG, brazierFlameMat); f2.position.set(bPos[0], bPos[1] + 0.15, bPos[2]); f2.rotation.y = Math.PI / 2;
      towerGrp.add(bowl, emb, f1, f2);
    });

    // Сводчатый каменный потолок-туннель над входом (от z=0.62 до z=1.38 — просвет полностью чистый!)
    const vaultG = getSharedGeom('d3_vault', () => new THREE.CylinderGeometry(0.84, 0.84, 0.80, 16, 1, true, -Math.PI * 0.5, Math.PI));
    const vaultInner = new THREE.Mesh(vaultG, innerStoneMat);
    vaultInner.material = innerStoneMat.clone(); vaultInner.material.side = THREE.BackSide; ownedMats.push(vaultInner.material);
    vaultInner.rotation.x = Math.PI / 2; vaultInner.position.set(0, 0.82, 0.98);
    towerGrp.add(vaultInner);

    // 11 отдельных резных камней-вуссуаров на лицевой арке ворот (z=1.32) + кованые зубцы решётки сверху!
    const voussoirG = getSharedGeom('d3_voussoir', () => createArchVoussoirGeo(THREE));
    for (let v = 0; v <= 10; v++) {
      const a = Math.PI - (v / 10) * Math.PI;
      const vs = new THREE.Mesh(voussoirG, v === 5 ? agedBronzeMat : stoneMat);
      vs.position.set(Math.cos(a) * 0.86, 0.82 + Math.sin(a) * 0.78, 1.30);
      vs.rotation.z = a - Math.PI / 2;
      if (v === 5) vs.scale.set(1.16, 1.22, 1.14);
      vs.castShadow = true;
      towerGrp.add(vs);
    }
    // Кованые зубцы поднятой решётки (порткуллис) в самом верху проёма (y=1.42 — кубам не мешают!)
    const pikeG = getSharedGeom('d3_pike', () => new THREE.ConeGeometry(0.036, 0.24, 4));
    [-0.48, -0.24, 0, 0.24, 0.48].forEach(px => {
      const pk = new THREE.Mesh(pikeG, darkIronMat);
      pk.position.set(px, 1.44 - Math.abs(px) * 0.22, 1.28);
      pk.rotation.x = Math.PI;
      towerGrp.add(pk);
    });

    // Глубокая завеса огня в задней части открытого туннеля (z=-0.05) + НАКЛОННЫЙ КАМЕННЫЙ ЖЁЛОБ наружу!
    const backGlow = new THREE.Mesh(getSharedGeom('d3_bglow', () => new THREE.CircleGeometry(0.86, 24)), fireMat);
    backGlow.position.set(0, 0.86, 0.08);
    const backDark = new THREE.Mesh(getSharedGeom('d3_bdk', () => new THREE.CircleGeometry(0.92, 20)), cavernMat);
    backDark.position.set(0, 0.86, -0.02);
    towerGrp.add(backDark, backGlow);

    // Реальный открытый каменный жёлоб-рампа (длина 1.95, угол 25.5°: от z=-0.30, y=0.88 до z=+1.46, y=0.04!)
    const ramp = new THREE.Mesh(getSharedGeom('d3_ramp', () => new THREE.BoxGeometry(1.52, 0.14, 1.95)), stoneMat);
    ramp.position.set(0, 0.39, 0.58);
    ramp.rotation.x = 0.445;
    ramp.receiveShadow = true;
    towerGrp.add(ramp);

    // Две светящиеся лавовые канавки вдоль бортиков открытого жёлоба
    const lavaRailG = getSharedGeom('d3_lrail', () => new THREE.BoxGeometry(0.065, 0.065, 1.88));
    [-0.71, 0.71].forEach(lx => {
      const lr = new THREE.Mesh(lavaRailG, lavaMat);
      lr.position.set(lx, 0.46, 0.60);
      lr.rotation.x = 0.445;
      towerGrp.add(lr);
    });

    // ================================================================
    // B) СБАЛАНСИРОВАННАЯ СКУЛЬПТУРА ДРАКОНА НА ФАСАДЕ И ФЛАНГАХ ЦИТАДЕЛИ
    // ================================================================
    const dragonGrp = new THREE.Group();
    towerGrp.add(dragonGrp);

    // 1) Обвивающий мощный хвост вокруг заднего и правого цоколя (сбалансировано, без выпирающей «колбасы»!)
    const tailData = getSharedGeom('d3_tail', () => {
      const pts = [
        new THREE.Vector3( 1.38, 0.18,  0.96),
        new THREE.Vector3( 1.66, 0.44,  0.14),
        new THREE.Vector3( 1.54, 0.82, -0.92),
        new THREE.Vector3( 0.35, 1.24, -1.46),
        new THREE.Vector3(-1.12, 1.62, -1.04),
        new THREE.Vector3(-1.26, 1.88,  0.04),
        new THREE.Vector3(-0.62, 2.02,  0.94),
        new THREE.Vector3( 0.00, 2.08,  1.12)
      ];
      return createSculptedTube(THREE, pts, 56, 0.30, 14, u => {
        if (u < 0.35) return 0.16 + Math.pow(u / 0.35, 0.85) * 0.68;
        return 0.84 + Math.sin(((u - 0.35) / 0.65) * Math.PI) * 0.20;
      });
    });
    const tailMesh = new THREE.Mesh(tailData.geom, dragonBodyMat);
    tailMesh.castShadow = true; tailMesh.receiveShadow = true;
    dragonGrp.add(tailMesh);

    const dorsalG = getSharedGeom('d3_dorsal', () => createDorsalFinGeo(THREE));
    for (let k = 0; k < 20; k++) {
      const u = 0.06 + (k / 19) * 0.86;
      const pt = tailData.curve.getPoint(u);
      const tan = tailData.curve.getTangent(u).normalize();
      const out = new THREE.Vector3(pt.x, 0.55, pt.z).normalize();
      const rad = 0.30 * (u < 0.35 ? (0.16 + Math.pow(u / 0.35, 0.85) * 0.68) : 0.92);
      const fin = new THREE.Mesh(dorsalG, k % 2 === 0 ? hornMat : agedBronzeMat);
      fin.position.copy(pt).addScaledVector(out, rad * 0.88);
      fin.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(fin.position, fin.position.clone().add(tan), out));
      fin.rotateY(Math.PI / 2);
      const sc = 0.42 + Math.sin(u * Math.PI) * 0.58;
      fin.scale.set(sc, sc * 1.15, sc);
      dragonGrp.add(fin);
    }

    // Костяная пика на кончике хвоста
    const tailTipG = getSharedGeom('d3_tail_tip', () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(0.16, 0.14, 0, 0.44); sh.quadraticCurveTo(-0.16, 0.14, 0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 1 });
      g.translate(0, 0, -0.02); return g;
    });
    const tailTip = new THREE.Mesh(tailTipG, hornMat);
    tailTip.position.set(1.36, 0.16, 0.98); tailTip.rotation.set(Math.PI * 0.42, 0.35, -0.2);
    dragonGrp.add(tailTip);

    // 2) Симметричный бронированный грудной пояс, S-образная шея и обе когтистые лапы на столбах ворот!
    const chestG = getSharedGeom('d3_chest', () => {
      const g = new THREE.SphereGeometry(0.62, 20, 14);
      g.scale(1.32, 0.74, 0.72);
      return g;
    });
    const chestMesh = new THREE.Mesh(chestG, dragonBodyMat);
    chestMesh.position.set(0, 2.02, 1.08); chestMesh.castShadow = true;
    dragonGrp.add(chestMesh);

    // Изогнутая мускулистая шея (вынесена вперёд z=1.12 -> 1.44, НЕ перекрывает полый колодец!)
    const neckData = getSharedGeom('d3_neck', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 2.02, 1.08),
      new THREE.Vector3(0, 2.34, 1.24),
      new THREE.Vector3(0, 2.48, 1.46)
    ], 16, 0.28, 12, u => 1.02 - u * 0.24));
    const neckMesh = new THREE.Mesh(neckData.geom, dragonBodyMat);
    neckMesh.castShadow = true;
    dragonGrp.add(neckMesh);

    // Бронированные бронзовые пластины по горлу и груди
    const chestRibG = getSharedGeom('d3_crib', () => new THREE.TorusGeometry(0.24, 0.058, 6, 12, Math.PI));
    for (let r = 0; r < 4; r++) {
      const pt = neckData.curve.getPoint(0.15 + r * 0.25);
      const rib = new THREE.Mesh(chestRibG, jawPlateMat);
      rib.position.set(0, pt.y - 0.10, pt.z + 0.12);
      rib.rotation.set(0.72, 0, Math.PI); rib.scale.setScalar(1.06 - r * 0.10);
      dragonGrp.add(rib);
    }

    // Две мощные лапы, сжимающие каменные столбы арки (слева и справа!)
    const armG = getSharedGeom('d3_arm', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.56, 2.06, 0.96),
      new THREE.Vector3(1.08, 1.94, 1.06),
      new THREE.Vector3(1.20, 1.72, 1.18),
      new THREE.Vector3(1.00, 1.56, 1.26)
    ], 18, 0.17, 10, u => 0.98 - u * 0.36).geom);
    const clawG = getSharedGeom('d3_claw', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.08, 0.15), new THREE.Vector3(0, -0.22, 0.20)
    ], 10, 0.038, 6, u => Math.max(0.08, 1.0 - u * 0.90)).geom);

    [-1, 1].forEach(side => {
      const aw = new THREE.Group(); aw.scale.set(side, 1, 1);
      const arm = new THREE.Mesh(armG, dragonBodyMat); arm.castShadow = true;
      aw.add(arm);
      [-0.14, -0.04, 0.06, 0.16].forEach((cx, ci) => {
        const cl = new THREE.Mesh(clawG, hornMat);
        cl.position.set(0.98 + cx, 1.56, 1.26 + (ci === 1 || ci === 2 ? 0.05 : 0));
        cl.rotation.y = cx * 1.4;
        aw.add(cl);
      });
      dragonGrp.add(aw);
    });

    // ================================================================
    // C) СКУЛЬПТУРНАЯ ТЁМНО-БАГРОВАЯ ГОЛОВА ДРАКОНА (НАД ОТКРЫТОЙ АРКОЙ!)
    // ================================================================
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.46, 1.44);
    headPivot.rotation.x = 0.26;
    dragonGrp.add(headPivot);

    const upperSkullG = getSharedGeom('d3_skull', () => createSmoothAnatomicLoft(THREE, [
      { z: -0.38, cy: 0.16, rx: 0.42, ry: 0.34, crest: 0.24, crestLift: 0.08, botFlat: 0.36 },
      { z: -0.14, cy: 0.22, rx: 0.54, ry: 0.40, crest: 0.30, crestLift: 0.14, cheekFlare: 0.18, botFlat: 0.44 },
      { z:  0.10, cy: 0.19, rx: 0.52, ry: 0.36, crest: 0.34, crestLift: 0.12, cheekFlare: 0.16, botFlat: 0.52 },
      { z:  0.34, cy: 0.14, rx: 0.38, ry: 0.26, crest: 0.36, crestLift: 0.08, botFlat: 0.62 },
      { z:  0.60, cy: 0.10, rx: 0.29, ry: 0.20, crest: 0.34, crestLift: 0.06, botFlat: 0.68 },
      { z:  0.84, cy: 0.09, rx: 0.25, ry: 0.18, crest: 0.26, crestLift: 0.08, botFlat: 0.72 },
      { z:  1.04, cy: 0.07, rx: 0.20, ry: 0.14, crest: 0.18, crestLift: 0.04, botFlat: 0.76 },
      { z:  1.18, cy: 0.04, rx: 0.09, ry: 0.07, crest: 0.08, botFlat: 0.70 },
      { z:  1.24, cy: 0.02, rx: 0.02, ry: 0.02 }
    ], 20));
    const upperSkull = new THREE.Mesh(upperSkullG, dragonHeadMat);
    upperSkull.castShadow = true; upperSkull.receiveShadow = true;
    headPivot.add(upperSkull);

    // Носовой костяной гребень (5 пластин)
    for (let np = 0; np < 5; np++) {
      const pl = new THREE.Mesh(dorsalG, hornMat);
      pl.position.set(0, 0.42 - np * 0.050, -0.12 + np * 0.22);
      pl.rotation.set(0.32, Math.PI / 2, 0); pl.scale.setScalar(0.62 - np * 0.07);
      headPivot.add(pl);
    }

    const browG = getSharedGeom('d3_brow', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.22, 0.27, 0.40), new THREE.Vector3(0.41, 0.37, 0.16), new THREE.Vector3(0.54, 0.42, -0.14)
    ], 14, 0.082, 8, u => 0.64 + Math.sin(u * Math.PI) * 0.50).geom);
    const eyeG = getSharedGeom('d3_eye', () => new THREE.SphereGeometry(0.096, 14, 12));
    const nostrilG = getSharedGeom('d3_nos', () => new THREE.TorusGeometry(0.054, 0.022, 6, 12));
    const nostrilEmbG = getSharedGeom('d3_nemb', () => new THREE.SphereGeometry(0.040, 8, 6));

    // Рога уходят В СТОРОНЫ И НАЗАД вдоль внешнего края короны — НИКОГДА не перекрывают верхнее отверстие!
    const mainHornG = getSharedGeom('d3_hmain', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.34, 0.38, -0.10),
      new THREE.Vector3(0.74, 0.64, -0.38),
      new THREE.Vector3(1.06, 0.96, -0.68),
      new THREE.Vector3(1.14, 1.32, -0.92)
    ], 28, 0.112, 10, u => Math.max(0.05, Math.pow(1.0 - u, 0.92) * (1.0 + 0.11 * Math.sin(u * 44.0)))).geom);

    const subHornG = getSharedGeom('d3_hsub', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.46, 0.22, -0.14),
      new THREE.Vector3(0.80, 0.32, -0.36),
      new THREE.Vector3(1.04, 0.50, -0.60)
    ], 16, 0.064, 8, u => Math.max(0.07, (1.0 - u * 0.90) * (1.0 + 0.08 * Math.sin(u * 26.0)))).geom);

    const cheekSpG = getSharedGeom('d3_csp', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.46, 0.06, -0.08),
      new THREE.Vector3(0.70, -0.02, -0.26),
      new THREE.Vector3(0.82, -0.06, -0.44)
    ], 12, 0.052, 7, u => Math.max(0.08, 1.0 - u * 0.90)).geom);

    [-1, 1].forEach(side => {
      const sw = new THREE.Group(); sw.scale.set(side, 1, 1);
      sw.add(new THREE.Mesh(browG, hornMat));
      const mh = new THREE.Mesh(mainHornG, hornMat); mh.castShadow = true;
      sw.add(mh, new THREE.Mesh(subHornG, hornMat), new THREE.Mesh(cheekSpG, hornMat));

      const eye = new THREE.Mesh(eyeG, eyeMat);
      eye.position.set(0.39, 0.23, 0.16); eye.rotation.y = 0.85; eye.scale.set(0.82, 0.64, 1.08);
      sw.add(eye);

      const nos = new THREE.Mesh(nostrilG, dragonHeadMat); nos.position.set(0.16, 0.15, 0.94); nos.rotation.set(-0.35, 0.45, 0);
      const ne = new THREE.Mesh(nostrilEmbG, lavaMat); ne.position.set(0.15, 0.14, 0.92);
      sw.add(nos, ne);
      headPivot.add(sw);
    });

    const fangG = getSharedGeom('d3_fang', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.085, 0.014), new THREE.Vector3(0, -0.17, -0.016)
    ], 8, 0.030, 6, u => Math.max(0.06, 1.0 - u * 0.94)).geom);

    [{ x: 0.20, z: 0.88, sc: 1.15 }, { x: 0.26, z: 0.62, sc: 0.88 }, { x: 0.30, z: 0.36, sc: 0.72 }, { x: 0.10, z: 1.04, sc: 0.74 }].forEach(f => {
      [-1, 1].forEach(side => {
        const fg = new THREE.Mesh(fangG, fangMat); fg.position.set(side * f.x, 0.02, f.z); fg.scale.setScalar(f.sc);
        headPivot.add(fg);
      });
    });

    // Подвижная тёмно-бронзовая рычащая нижняя челюсть (без светлого «пластикового» контраста!)
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.02, 0.04); jawPivot.rotation.x = 0.38;
    headPivot.add(jawPivot);

    const lowerJawG = getSharedGeom('d3_jaw', () => createSmoothAnatomicLoft(THREE, [
      { z: -0.10, cy: -0.08, rx: 0.40, ry: 0.17, botFlat: 0.18 },
      { z:  0.22, cy: -0.10, rx: 0.34, ry: 0.14, botFlat: 0.22 },
      { z:  0.54, cy: -0.09, rx: 0.26, ry: 0.12, botFlat: 0.24 },
      { z:  0.84, cy: -0.07, rx: 0.19, ry: 0.10, botFlat: 0.20 },
      { z:  1.04, cy: -0.05, rx: 0.10, ry: 0.07, botFlat: 0.12 },
      { z:  1.10, cy: -0.04, rx: 0.02, ry: 0.02 }
    ], 16));
    jawPivot.add(new THREE.Mesh(lowerJawG, jawPlateMat));

    const mouthGlow = new THREE.Mesh(getSharedGeom('d3_mglow', () => new THREE.SphereGeometry(0.22, 12, 10)), lavaMat);
    mouthGlow.scale.set(1.10, 0.50, 1.55); mouthGlow.position.set(0, 0.02, 0.40);
    jawPivot.add(mouthGlow);

    [{ x: 0.17, z: 0.80, sc: 0.90 }, { x: 0.24, z: 0.54, sc: 0.72 }, { x: 0.28, z: 0.28, sc: 0.60 }].forEach(f => {
      [-1, 1].forEach(side => {
        const lf = new THREE.Mesh(fangG, fangMat); lf.position.set(side * f.x, -0.02, f.z); lf.rotation.x = Math.PI; lf.scale.setScalar(f.sc);
        jawPivot.add(lf);
      });
    });

    // ================================================================
    // D) МОЩНЫЕ ТЁМНЫЕ КРЫЛЬЯ ДРАКОНА (КОРЕНЬ В ПЛЕЧАХ, ОТКИНУТЫ НАЗАД, КОЛОДЕЦ ОТКРЫТ!)
    // ================================================================
    const wingData = getSharedGeom('d3_wings', () => {
      const cShoulder = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00,  0.00),
        new THREE.Vector3(0.72, 0.66, -0.34),
        new THREE.Vector3(1.58, 1.44, -0.30),
        new THREE.Vector3(2.30, 1.66,  0.02)
      ]);
      const cF1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.30, 1.66,  0.02),
        new THREE.Vector3(2.82, 1.28,  0.14),
        new THREE.Vector3(3.04, 0.48,  0.30)
      ]);
      const cF2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.30, 1.66,  0.02),
        new THREE.Vector3(2.44, 0.82, -0.08),
        new THREE.Vector3(2.44, -0.26, 0.08)
      ]);
      const cF3 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.30, 1.66,  0.02),
        new THREE.Vector3(1.88, 0.54, -0.22),
        new THREE.Vector3(1.66, -0.64, -0.10)
      ]);
      const cF4 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.58, 1.44, -0.30),
        new THREE.Vector3(1.18, 0.34, -0.34),
        new THREE.Vector3(0.96, -0.84, -0.26)
      ]);
      const cRoot = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00,  0.00),
        new THREE.Vector3(0.24, -0.44, -0.28),
        new THREE.Vector3(0.30, -0.94, -0.30)
      ]);
      const mkS = (crv, rad) => createSculptedTube(THREE, crv.getPoints(8), 18, rad, 8, u => Math.max(0.18, 1.0 - u * 0.78)).geom;
      const thumbG = createSculptedTube(THREE, [
        new THREE.Vector3(2.26, 1.64, 0.02), new THREE.Vector3(2.42, 1.92, 0.18), new THREE.Vector3(2.34, 2.16, 0.30)
      ], 10, 0.066, 7, u => Math.max(0.08, 1.0 - u * 0.90)).geom;
      return {
        armG: mkS(cShoulder, 0.125), f1G: mkS(cF1, 0.070), f2G: mkS(cF2, 0.062),
        f3G: mkS(cF3, 0.056), f4G: mkS(cF4, 0.050), thumbG,
        memG: createWingMembraneGeo(THREE, [cF1, cF2, cF3, cF4, cRoot], 12, 6, 0.30)
      };
    });

    const wingPivots = [];
    [-1, 1].forEach(side => {
      const piv = new THREE.Group();
      piv.position.set(side * 0.72, 2.12, 0.36);
      const inner = new THREE.Group(); inner.scale.set(side * 0.88, 0.88, 0.88);
      const mArm = new THREE.Mesh(wingData.armG, dragonBodyMat); mArm.castShadow = true;
      const mMem = new THREE.Mesh(wingData.memG, wingMemMat); mMem.castShadow = true;
      inner.add(mArm, new THREE.Mesh(wingData.f1G, hornMat), new THREE.Mesh(wingData.f2G, hornMat),
        new THREE.Mesh(wingData.f3G, hornMat), new THREE.Mesh(wingData.f4G, hornMat), new THREE.Mesh(wingData.thumbG, hornMat), mMem);
      piv.add(inner);
      piv.rotation.y = -side * 0.42;
      dragonGrp.add(piv);
      wingPivots.push({ piv, side, baseRotY: -side * 0.42 });
    });

    // --- АНИМАЦИЯ ---
    const update = (dtSec, elapsed, burstK, accentLight, tremorK) => {
      const b = burstK || 0;
      const tr = tremorK || 0;
      fireMat.uniforms.uTime.value = elapsed;
      fireMat.uniforms.uBurst.value = b;
      brazierFlameMat.uniforms.uTime.value = elapsed;
      brazierFlameMat.uniforms.uBurst.value = b;

      const pulse = 0.88 + Math.sin(elapsed * 4.4) * 0.14 + Math.sin(elapsed * 10.2) * 0.06 + b * 1.15;
      lavaMat.emissiveIntensity = 1.55 * pulse;
      eyeMat.emissiveIntensity = 1.40 + Math.sin(elapsed * 3.1) * 0.24 + b * 1.05;
      wingMemMat.emissiveIntensity = 0.50 + Math.sin(elapsed * 2.4) * 0.12 + b * 0.68;
      dragonBodyMat.emissiveIntensity = 0.38 + Math.sin(elapsed * 2.8) * 0.10 + b * 0.45;

      headPivot.rotation.x = 0.26 - Math.sin(elapsed * 1.8) * 0.03 - b * 0.16;
      headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.045;
      jawPivot.rotation.x = 0.38 + Math.sin(elapsed * 2.2) * 0.035 + b * 0.26;

      for (let i = 0; i < wingPivots.length; i++) {
        const wp = wingPivots[i];
        wp.piv.rotation.y = wp.baseRotY - wp.side * (Math.sin(elapsed * 1.8) * 0.042 + b * 0.22);
        wp.piv.rotation.z = wp.side * (Math.sin(elapsed * 1.8) * 0.018 + b * 0.07);
      }

      if (tr > 0.005) {
        towerGrp.position.x = Math.sin(elapsed * 68.0) * 0.045 * tr;
        towerGrp.position.y = Math.abs(Math.cos(elapsed * 54.0)) * 0.030 * tr;
      } else {
        towerGrp.position.x = 0;
        towerGrp.position.y = 0;
      }
      if (accentLight) accentLight.intensity = 1.65 * pulse;
    };

    const dispose = () => { ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} }); };
    return { update, dispose };
  }

  window.__DICE_TOWER_DRAGON_V2 = { version: '3.0', build };
})();
