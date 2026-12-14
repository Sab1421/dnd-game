// ================================================================
// 🐙 dice_tower_cthulhu.js v3.0 — Полый Циклопический 3D-Идол «Башня Ктулху Р'льеха»
// • 100% физически логичная ПОЛАЯ башня:
//   - Сверху — реальный глубокий полый шестигранный колодец Бездны (LatheGeometry
//     с толстыми резными стенами, 2 наклонными каменными отбойниками внутри и
//     вращающимся GLSL-вихрем Бездны в глубине шахты!). Голова Ктулху вынесена на
//     передний фасад и НЕ перекрывает отверстие!
//   - Спереди — полностью ОТКРЫТАЯ сквозная неевклидова портальная арка (U-образное
//     основание 274° с открытым фасадом, мокрый наклонный каменный жёлоб прямо в лоток,
//     вихрь Бездны в глубине камеры и 2 светящихся рунических обелиска на столбах ворот!).
// • Улучшенная графика dark-lovecraftian:
//   - Полностью убраны «белые точки / гирлянды» с кожи и щупалец! Вместо них — тёмная
//     влажная глубоководная кожа с тонкими органическими жилами и мясистыми неяркими присосками.
//   - Зловещий лавкрафтовский облик: 6 узких прищуренных глаз глубоко под нависающими бровями,
//     14 массивных щупалец бороды, расходящихся по краям открытого портала, и состаренный
//     затопленный камень Р'льеха с патинированной бронзой.
// ================================================================
(function INIT_DICE_TOWER_CTHULHU_V3() {
  if (window.__DICE_TOWER_CTHULHU_V2 && window.__DICE_TOWER_CTHULHU_V2.version === '3.0') return;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};

  function makeRng(seedStr) {
    let s = 19349663;
    const str = String(seedStr || 'cth3');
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
  // 1. PBR-ТЕКСТУРЫ БЕЗ «БЕЛЫХ ТОЧЕК» (ВЛАЖНАЯ КОЖА, КРЫЛЬЯ, КАМЕНЬ Р'ЛЬЕХА, ГЛАЗ)
  // ================================================================
  function getCthulhuTextures(THREE, aniso) {
    if (TEX_CACHE._v3) return TEX_CACHE._v3;
    const rnd = makeRng('cthulhu_pbr_v3');

    // --- A) ТЁМНАЯ ВЛАЖНАЯ КОЖА ГЛУБИН (0 белых точек! Глубокий морской нефрит + складки + тонкие жилки) ---
    const skCol = document.createElement('canvas'); skCol.width = 512; skCol.height = 512;
    const sc = skCol.getContext('2d');
    const skBmp = document.createElement('canvas'); skBmp.width = 512; skBmp.height = 512;
    const sb = skBmp.getContext('2d');
    const skRgh = document.createElement('canvas'); skRgh.width = 512; skRgh.height = 512;
    const sr = skRgh.getContext('2d');
    const skEm = document.createElement('canvas'); skEm.width = 512; skEm.height = 512;
    const se = skEm.getContext('2d');

    const bg = sc.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#0a292a');
    bg.addColorStop(0.5, '#113c38');
    bg.addColorStop(1, '#071c26');
    sc.fillStyle = bg; sc.fillRect(0, 0, 512, 512);
    sb.fillStyle = '#808080'; sb.fillRect(0, 0, 512, 512);
    sr.fillStyle = '#5a5a5a'; sr.fillRect(0, 0, 512, 512);
    se.fillStyle = '#000000'; se.fillRect(0, 0, 512, 512);

    // Мягкая пятнистая глубоководная окраска осьминога (тёмный нефрит, индиго, тени)
    for (let i = 0; i < 68; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 58;
      const mg = sc.createRadialGradient(x, y, 2, x, y, r);
      if (i % 3 === 0) {
        mg.addColorStop(0, 'rgba(34,116,104,0.26)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (i % 3 === 1) {
        mg.addColorStop(0, 'rgba(14,18,46,0.38)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        mg.addColorStop(0, 'rgba(4,14,18,0.36)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
      }
      sc.fillStyle = mg; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill();
    }
    // Мышечные продольные складки и кожные борозды
    for (let k = 0; k < 52; k++) {
      const y0 = k * 10 + rnd() * 4;
      sc.strokeStyle = k % 2 === 0 ? 'rgba(66,162,148,0.10)' : 'rgba(2,10,14,0.28)';
      sc.lineWidth = 1.8 + rnd() * 2.0;
      sb.strokeStyle = k % 2 === 0 ? 'rgba(218,218,218,0.34)' : 'rgba(42,42,42,0.34)';
      sb.lineWidth = 2.2;
      sc.beginPath(); sb.beginPath();
      sc.moveTo(0, y0); sb.moveTo(0, y0);
      sc.bezierCurveTo(170, y0 + Math.sin(k) * 14, 340, y0 - Math.cos(k) * 14, 512, y0);
      sb.bezierCurveTo(170, y0 + Math.sin(k) * 14, 340, y0 - Math.cos(k) * 14, 512, y0);
      sc.stroke(); sb.stroke();
    }
    // Мелкие рельефные бугорки кожи (ТОЛЬКО рельеф и мягкие тени — никаких светящихся белых пятен!)
    for (let p = 0; p < 420; p++) {
      const px = rnd() * 512, py = rnd() * 512, pr = 1.2 + rnd() * 3.0;
      sc.fillStyle = p % 3 === 0 ? 'rgba(48,136,124,0.10)' : 'rgba(3,10,14,0.22)';
      sc.beginPath(); sc.arc(px, py, pr, 0, Math.PI * 2); sc.fill();
      sb.fillStyle = p % 2 === 0 ? 'rgba(225,225,225,0.26)' : 'rgba(35,35,35,0.26)';
      sb.beginPath(); sb.arc(px, py, pr * 1.1, 0, Math.PI * 2); sb.fill();
    }
    // Очень тонкие подкожные биолюминесцентные сосуды (глубокий бирюзово-фиолетовый пульс)
    for (let v = 0; v < 8; v++) {
      let vx = rnd() * 512, vy = rnd() * 512;
      se.strokeStyle = v % 3 === 0 ? 'rgba(138,68,214,0.34)' : 'rgba(20,168,154,0.36)';
      se.lineWidth = 1.8;
      se.beginPath(); se.moveTo(vx, vy);
      for (let s = 0; s < 5; s++) { vx += (rnd() - 0.5) * 90; vy += (rnd() - 0.5) * 90; se.lineTo(vx, vy); }
      se.stroke();
    }

    // --- B) ТЁМНЫЕ РВАНЫЕ КРЫЛЬЯ КТУЛХУ (С мягкими жилами и рваным краем) ---
    const wCol = document.createElement('canvas'); wCol.width = 512; wCol.height = 512;
    const wc = wCol.getContext('2d');
    const wEm = document.createElement('canvas'); wEm.width = 512; wEm.height = 512;
    const we = wEm.getContext('2d');
    wc.clearRect(0, 0, 512, 512);
    we.fillStyle = '#000000'; we.fillRect(0, 0, 512, 512);

    wc.save();
    wc.beginPath(); wc.moveTo(0, 0); wc.lineTo(486, 0);
    for (let y = 0; y <= 512; y += 16) {
      const notch = (y % 64 === 32) ? 44 : ((y % 32 === 16) ? 18 : 4);
      wc.lineTo(498 - notch + Math.sin(y * 0.08) * 12, y);
    }
    wc.lineTo(0, 512); wc.closePath(); wc.clip();

    const wg = wc.createLinearGradient(0, 0, 512, 0);
    wg.addColorStop(0, '#071c22');
    wg.addColorStop(0.45, '#0e343a');
    wg.addColorStop(0.78, '#1a153a');
    wg.addColorStop(1, '#08121c');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 512);

    for (let f = 0; f < 40; f++) {
      const y0 = f * 13 + rnd() * 5;
      wc.strokeStyle = f % 2 === 0 ? 'rgba(64,168,158,0.08)' : 'rgba(2,8,12,0.38)';
      wc.lineWidth = 1.8;
      wc.beginPath(); wc.moveTo(0, y0); wc.bezierCurveTo(170, y0 + Math.sin(f) * 12, 340, y0 - Math.cos(f) * 12, 512, y0); wc.stroke();
    }
    for (let v = 0; v < 11; v++) {
      let vx = 18 + rnd() * 48, vy = 26 + v * 42;
      const isV = v % 3 === 0;
      wc.strokeStyle = isV ? 'rgba(154,96,220,0.34)' : 'rgba(38,178,162,0.36)'; wc.lineWidth = 2.2;
      we.strokeStyle = isV ? 'rgba(138,68,214,0.48)' : 'rgba(24,182,164,0.52)'; we.lineWidth = 2.6;
      wc.beginPath(); we.beginPath(); wc.moveTo(vx, vy); we.moveTo(vx, vy);
      for (let st = 0; st < 6; st++) { vx += 56 + rnd() * 34; vy += (rnd() - 0.5) * 32; wc.lineTo(vx, vy); we.lineTo(vx, vy); }
      wc.stroke(); we.stroke();
    }
    wc.restore();

    // --- C) ЗАТОПЛЕННЫЙ ЦИКЛОПИЧЕСКИЙ МОНОЛИТ Р'ЛЬЕХА (Естественный мокрый камень, БЕЗ шумной неоновой сетки!) ---
    const stCol = document.createElement('canvas'); stCol.width = 512; stCol.height = 512;
    const stc = stCol.getContext('2d');
    const stBmp = document.createElement('canvas'); stBmp.width = 512; stBmp.height = 512;
    const stb = stBmp.getContext('2d');
    const stRgh = document.createElement('canvas'); stRgh.width = 512; stRgh.height = 512;
    const str = stRgh.getContext('2d');
    const stEm = document.createElement('canvas'); stEm.width = 512; stEm.height = 512;
    const ste = stEm.getContext('2d');

    stc.fillStyle = '#09151c'; stc.fillRect(0, 0, 512, 512);
    stb.fillStyle = '#181818'; stb.fillRect(0, 0, 512, 512);
    str.fillStyle = '#a4a4a4'; str.fillRect(0, 0, 512, 512);
    ste.fillStyle = '#000000'; ste.fillRect(0, 0, 512, 512);

    const rHeights = [88, 78, 92, 82, 86, 86];
    let curY = 0;
    for (let r = 0; r < rHeights.length; r++) {
      const rH = rHeights[r];
      const tilt = (r % 2 === 0 ? 5 : -5);
      let curX = -(r % 2) * 64;
      let colIdx = 0;
      while (curX < 512) {
        const cW = 112 + Math.floor(rnd() * 64);
        const lum = 18 + Math.floor(rnd() * 13);
        const bgS = stc.createLinearGradient(curX, curY, curX, curY + rH);
        bgS.addColorStop(0, `rgb(${lum + 6},${lum + 22},${lum + 26})`);
        bgS.addColorStop(1, `rgb(${Math.max(8, lum - 6)},${lum + 8},${lum + 13})`);
        stc.fillStyle = bgS;
        stc.beginPath();
        stc.moveTo(curX + 3, curY + 3);
        stc.lineTo(curX + cW - 3, curY + 3 + tilt);
        stc.lineTo(curX + cW - 5, curY + rH - 3 + tilt);
        stc.lineTo(curX + 5, curY + rH - 3);
        stc.closePath(); stc.fill();

        stb.fillStyle = `rgb(${150 + Math.floor(rnd() * 40)},${150 + Math.floor(rnd() * 40)},${150 + Math.floor(rnd() * 40)})`;
        stb.fillRect(curX + 4, curY + 4, cW - 8, rH - 8);
        str.fillStyle = `rgb(${92 + Math.floor(rnd() * 48)},${92 + Math.floor(rnd() * 48)},${92 + Math.floor(rnd() * 48)})`;
        str.fillRect(curX + 4, curY + 4, cW - 8, rH - 8);

        // Редкие деликатные резные глифы (только каждый 5-й блок, не превращая камень в обои!)
        if ((r + colIdx) % 5 === 2) {
          const gx = curX + cW * 0.5, gy = curY + rH * 0.5;
          const colG = (r + colIdx) % 2 === 0 ? 'rgba(34,196,178,0.52)' : 'rgba(156,96,228,0.48)';
          const drawG = (ctx2, col, lw) => {
            ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.lineCap = 'round';
            ctx2.beginPath();
            ctx2.moveTo(gx, gy - 18); ctx2.lineTo(gx, gy + 18);
            ctx2.moveTo(gx - 10, gy - 6); ctx2.lineTo(gx, gy - 18); ctx2.lineTo(gx + 10, gy - 6);
            ctx2.moveTo(gx - 8, gy + 5); ctx2.lineTo(gx + 8, gy + 5);
            ctx2.stroke();
          };
          drawG(stc, colG, 1.8); drawG(ste, colG, 2.4); drawG(stb, '#101010', 4.0);
        }
        curX += cW; colIdx++;
      }
      curY += rH;
    }
    // Пятна морского ила, водорослей и эрозии
    for (let s = 0; s < 22; s++) {
      const sx = rnd() * 512, sy = rnd() * 512, sr2 = 34 + rnd() * 80;
      const sg = stc.createRadialGradient(sx, sy, 4, sx, sy, sr2);
      sg.addColorStop(0, s % 2 === 0 ? 'rgba(20,76,68,0.22)' : 'rgba(2,8,12,0.34)');
      sg.addColorStop(1, 'rgba(0,0,0,0)');
      stc.fillStyle = sg; stc.beginPath(); stc.arc(sx, sy, sr2, 0, Math.PI * 2); stc.fill();
    }
    for (let i = 0; i < 2000; i++) {
      const px = rnd() * 512, py = rnd() * 512, sz = 1 + rnd() * 2.5;
      stc.fillStyle = i % 3 === 0 ? 'rgba(72,154,142,0.06)' : 'rgba(2,8,12,0.24)';
      stc.fillRect(px, py, sz, sz);
      stb.fillStyle = i % 2 === 0 ? 'rgba(225,225,225,0.14)' : 'rgba(30,30,30,0.22)';
      stb.fillRect(px, py, sz, sz);
    }
    const aoG = stc.createLinearGradient(0, 0, 0, 512);
    aoG.addColorStop(0, 'rgba(0,0,0,0.28)'); aoG.addColorStop(0.20, 'rgba(0,0,0,0)');
    aoG.addColorStop(0.78, 'rgba(0,0,0,0)'); aoG.addColorStop(1, 'rgba(0,0,0,0.44)');
    stc.fillStyle = aoG; stc.fillRect(0, 0, 512, 512);

    // --- D) ХИЩНЫЙ ЗЛОВЕЩИЙ ГЛАЗ КТУЛХУ ---
    const eyeCv = document.createElement('canvas'); eyeCv.width = 128; eyeCv.height = 128;
    const ec = eyeCv.getContext('2d');
    const eg = ec.createRadialGradient(64, 64, 4, 64, 64, 60);
    eg.addColorStop(0, '#e6fff9');
    eg.addColorStop(0.22, '#3efce2');
    eg.addColorStop(0.56, '#0d9488');
    eg.addColorStop(0.84, '#4c1d95');
    eg.addColorStop(1, '#070210');
    ec.fillStyle = eg; ec.fillRect(0, 0, 128, 128);
    ec.save(); ec.translate(64, 64);
    for (let k = 0; k < 28; k++) {
      const a = (Math.PI * 2 * k) / 28;
      ec.strokeStyle = k % 3 === 0 ? 'rgba(192,132,252,0.30)' : 'rgba(180,255,244,0.28)'; ec.lineWidth = 1.5;
      ec.beginPath(); ec.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ec.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); ec.stroke();
    }
    ec.fillStyle = '#05010a';
    ec.beginPath(); ec.moveTo(0, -50); ec.quadraticCurveTo(11, 0, 0, 50); ec.quadraticCurveTo(-11, 0, 0, -50); ec.closePath(); ec.fill();
    ec.fillStyle = 'rgba(255,255,255,0.88)';
    ec.beginPath(); ec.ellipse(-14, -18, 7.5, 4, -0.4, 0, Math.PI * 2); ec.fill();
    ec.restore();

    const skinMap = makeTex(THREE, skCol, true, true, aniso); skinMap.repeat.set(2, 2);
    const skinBump = makeTex(THREE, skBmp, false, true, aniso); skinBump.repeat.set(2, 2);
    const skinRough = makeTex(THREE, skRgh, false, true, aniso); skinRough.repeat.set(2, 2);
    const skinEm = makeTex(THREE, skEm, true, true, aniso); skinEm.repeat.set(2, 2);

    const stoneMap = makeTex(THREE, stCol, true, true, aniso); stoneMap.repeat.set(2, 1.5);
    const stoneBump = makeTex(THREE, stBmp, false, true, aniso); stoneBump.repeat.set(2, 1.5);
    const stoneRough = makeTex(THREE, stRgh, false, true, aniso); stoneRough.repeat.set(2, 1.5);
    const stoneEm = makeTex(THREE, stEm, true, true, aniso); stoneEm.repeat.set(2, 1.5);

    const res = {
      skinMap, skinBump, skinRough, skinEm,
      wingMap: makeTex(THREE, wCol, true, false, aniso),
      wingEm: makeTex(THREE, wEm, true, false, aniso),
      stoneMap, stoneBump, stoneRough, stoneEm,
      eyeMap: makeTex(THREE, eyeCv, true, false, 4)
    };
    TEX_CACHE._v3 = res;
    return res;
  }

  // ================================================================
  // 2. СКУЛЬПТУРНЫЕ И ПОЛЫЕ АРХИТЕКТУРНЫЕ ГЕОМЕТРИИ
  // ================================================================
  function createSculptedTube(THREE, pts, segs, baseRadius, radialSegs, profileFn) {
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, segs, baseRadius, radialSegs, false);
    const pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const u = Math.min(1, Math.max(0, uv.getX(i))), v = uv.getY(i), cp = curve.getPoint(u);
      const sc = profileFn(u, v * Math.PI * 2, cp);
      pos.setXYZ(i, cp.x + (pos.getX(i) - cp.x) * sc, cp.y + (pos.getY(i) - cp.y) * sc, cp.z + (pos.getZ(i) - cp.z) * sc);
    }
    g.computeVertexNormals();
    return { geom: g, curve };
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
          const billowZ = -Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.14;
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

  // ПОЛАЯ ШЕСТИГРАННАЯ ВЕРХНЯЯ ШАХТА Р'ЛЬЕХА (толстые стены, ОТКРЫТА сверху и вниз в камеру!)
  function createHollowUpperSpireGeo(THREE) {
    const pts = [
      new THREE.Vector2(1.40, 1.66),
      new THREE.Vector2(1.16, 3.04),
      new THREE.Vector2(1.26, 3.14),
      new THREE.Vector2(1.24, 3.26),
      new THREE.Vector2(0.92, 3.26),
      new THREE.Vector2(0.88, 3.16),
      new THREE.Vector2(0.96, 1.66),
      new THREE.Vector2(1.40, 1.66)
    ];
    const g = new THREE.LatheGeometry(pts, 6);
    g.computeVertexNormals();
    return g;
  }

  // ПОЛОЕ U-ОБРАЗНОЕ ОСНОВАНИЕ (передние 86° полностью ОТКРЫТЫ под портальную арку и жёлоб!)
  function createHollowLowerZigguratGeo(THREE) {
    const pts = [
      new THREE.Vector2(1.66, 0.00),
      new THREE.Vector2(1.64, 0.30),
      new THREE.Vector2(1.52, 0.38),
      new THREE.Vector2(1.40, 1.72),
      new THREE.Vector2(0.96, 1.72),
      new THREE.Vector2(1.04, 0.04),
      new THREE.Vector2(1.66, 0.00)
    ];
    const g = new THREE.LatheGeometry(pts, 18, Math.PI * 0.24, Math.PI * 1.52);
    g.computeVertexNormals();
    return g;
  }

  // Зловещий многодольчатый череп Ктулху (с нависающими хмурыми бровями и глубокими глазницами!)
  function createCthulhuHeadGeo(THREE) {
    const g = new THREE.SphereGeometry(0.68, 40, 28);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const xn = x / 0.68, yn = y / 0.68, zn = z / 0.68;
      const ang = Math.atan2(z, x);

      y *= 1.24;
      if (yn > 0.0) {
        z -= Math.pow(yn, 1.35) * 0.20;
        x *= (1.0 + Math.sin(yn * Math.PI) * 0.14);
        const lobe = Math.cos(ang * 8.0) * 0.048 * Math.sin(yn * Math.PI) * (0.55 + 0.45 * (1.0 - Math.max(0, zn)));
        const r = Math.hypot(x, z) || 0.001;
        x += (x / r) * lobe; z += (z / r) * lobe;
      }
      // Глубокие нависшие суровые брови (V-образный зловещий прищур!)
      if (zn > 0.22 && yn > -0.14 && yn < 0.44) {
        const browY = 0.05 + Math.abs(xn) * 0.22;
        const browMask = Math.exp(-Math.pow((yn - browY) * 6.8, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.34) * 2.0, 2));
        z += browMask * 0.26;
        y -= browMask * 0.06;
      }
      if (zn > 0.34 && yn < 0.08 && yn > -0.34) {
        const sock = Math.exp(-Math.pow((yn + 0.10) * 7.2, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.40) * 3.2, 2));
        z -= sock * 0.16;
      }
      // Боковые височные гребни
      if (Math.abs(xn) > 0.64 && yn > -0.22 && yn < 0.44) {
        const flare = Math.exp(-Math.pow((yn - 0.12) * 4.2, 2)) * (Math.abs(xn) - 0.64);
        x += Math.sign(x) * flare * 0.30; z -= flare * 0.16;
      }
      if (yn < -0.15) {
        x *= (1.0 + (yn + 0.15) * 0.20);
        z += Math.max(0, zn) * (-yn - 0.15) * 0.16;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  function createCuppedSuckerGeo(THREE) {
    const pts = [
      new THREE.Vector2(0.001, 0.0), new THREE.Vector2(0.032, 0.010), new THREE.Vector2(0.060, 0.030),
      new THREE.Vector2(0.062, 0.048), new THREE.Vector2(0.040, 0.052), new THREE.Vector2(0.022, 0.030), new THREE.Vector2(0.001, 0.026)
    ];
    const g = new THREE.LatheGeometry(pts, 10);
    g.computeVertexNormals();
    return g;
  }

  function createEldritchArchBlockGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.145, 0); sh.lineTo(0.145, 0); sh.lineTo(0.21, 0.34); sh.lineTo(-0.21, 0.34); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.026, bevelSegments: 2 });
    g.translate(0, 0, -0.21); g.computeVertexNormals();
    return g;
  }

  // ================================================================
  // 3. GLSL-ШЕЙДЕРЫ: ВИХРЬ БЕЗДНЫ И ВРАЩАЮЩЕЕСЯ КОЛЬЦО РУН
  // ================================================================
  const COMMON_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const ABYSS_VORTEX_FRAG = `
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
      float spd = uTime * (1.8 + uBurst * 2.8);
      float sw = ang + 4.8 / (r + 0.20) - spd;
      float arm1 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 3.0)), 2.2);
      float arm2 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 5.0 + 1.5)), 3.0);
      float n = noise(vec2(cos(sw * 0.5), sin(sw * 0.5)) * (r * 3.8 + 0.5) + uTime * 0.45);
      float dr = (r - 0.84) * 12.0;
      float rim = exp(-(dr * dr));
      float voidCore = smoothstep(0.06, 0.34, r);
      vec3 violet = vec3(0.48, 0.12, 0.96);
      vec3 teal   = vec3(0.10, 0.94, 0.84);
      vec3 col = mix(violet, teal, arm1 * 0.72 + rim * 0.55) * (0.58 + arm2 * 0.65 + n * 0.45) * voidCore
               + vec3(0.02, 0.01, 0.07) * (1.0 - voidCore)
               + vec3(0.74, 1.0, 0.96) * (rim * 0.75 + uBurst * arm1 * 0.70);
      float a = smoothstep(1.0, 0.10, r) * (0.80 + 0.20 * arm1 + rim * 0.46);
      gl_FragColor = vec4(col * (1.02 + uBurst * 0.70), clamp(a, 0.0, 0.98));
    }
  `;

  const RUNE_HALO_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    void main() {
      vec2 p = vUv * 2.0 - 1.0; float r = length(p);
      float ang = atan(p.y, p.x) + uTime * 0.45;
      float band = smoothstep(0.70, 0.78, r) * smoothstep(0.98, 0.90, r);
      if (band < 0.01) discard;
      float seg = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 16.0)), 6.0);
      float rEdge = exp(-pow((r - 0.76) * 28.0, 2.0)) + exp(-pow((r - 0.92) * 28.0, 2.0));
      vec3 col = mix(vec3(0.12, 0.90, 0.80), vec3(0.72, 0.38, 0.98), 0.5 + 0.5 * sin(ang * 3.0 - uTime));
      float a = (rEdge * 0.52 + seg * band * 0.74) * (0.64 + uBurst * 0.55);
      gl_FragColor = vec4(col * (1.0 + uBurst * 0.65), clamp(a, 0.0, 0.88));
    }
  `;

  // ================================================================
  // 4. СБОРКА ПОЛОЙ БАШНИ КТУЛХУ v3.0
  // ================================================================
  function build(THREE, parentGroup, sharedTex, eng) {
    const aniso = (eng && eng.renderer && eng.renderer.capabilities)
      ? Math.min(16, eng.renderer.capabilities.getMaxAnisotropy() || 8) : 8;
    const ct = getCthulhuTextures(THREE, aniso);
    const ownedMats = [];
    const trackM = m => { ownedMats.push(m); return m; };

    const towerGrp = new THREE.Group();
    towerGrp.position.set(0, 0, -3.55);
    parentGroup.add(towerGrp);

    // --- МАТЕРИАЛЫ (Тёмный влажный Р'льех, 0 неоновых белых точек!) ---
    const stoneMat = trackM(new THREE.MeshStandardMaterial({
      map: ct.stoneMap, bumpMap: ct.stoneBump, bumpScale: 0.062,
      roughnessMap: ct.stoneRough,
      emissive: new THREE.Color('#ffffff'), emissiveMap: ct.stoneEm, emissiveIntensity: 0.55,
      color: 0xaec6cc, roughness: 0.72, metalness: 0.14
    }));
    const innerStoneMat = trackM(new THREE.MeshStandardMaterial({
      map: ct.stoneMap, bumpMap: ct.stoneBump, bumpScale: 0.05,
      color: 0x3b686c, emissive: 0x0a2e34, emissiveIntensity: 0.42, roughness: 0.78, metalness: 0.12
    }));
    const verdigrisBronzeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x346a62, emissive: 0x082a28, emissiveIntensity: 0.24, roughness: 0.34, metalness: 0.82
    }));
    const skinMat = trackM(new THREE.MeshPhysicalMaterial({
      map: ct.skinMap, bumpMap: ct.skinBump, bumpScale: 0.048,
      roughnessMap: ct.skinRough,
      emissive: new THREE.Color('#ffffff'), emissiveMap: ct.skinEm, emissiveIntensity: 0.34,
      color: 0xdceee8, roughness: 0.34, metalness: 0.08, clearcoat: 0.72, clearcoatRoughness: 0.22
    }));
    // Деликатные мясистые присоски цвета морской бледной кожи (НЕ яркие белые лампочки!)
    const suckerMat = trackM(new THREE.MeshPhysicalMaterial({
      color: 0x4b877d, emissive: 0x0c4c48, emissiveIntensity: 0.22,
      roughness: 0.28, metalness: 0.04, clearcoat: 0.62
    }));
    const clawMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x161224, emissive: 0x2c0e4a, emissiveIntensity: 0.18, roughness: 0.28, metalness: 0.38
    }));
    const wingMemMat = trackM(new THREE.MeshPhysicalMaterial({
      map: ct.wingMap, emissiveMap: ct.wingEm, emissive: new THREE.Color('#20b8a6'),
      emissiveIntensity: 0.44, alphaTest: 0.32,
      roughness: 0.46, metalness: 0.08, clearcoat: 0.30, side: THREE.DoubleSide
    }));
    const eyeMat = trackM(new THREE.MeshStandardMaterial({
      map: ct.eyeMap, emissiveMap: ct.eyeMap,
      emissive: new THREE.Color('#30f5dc'), emissiveIntensity: 1.55, roughness: 0.06
    }));
    const subEyeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xd8b4fe, emissive: 0x22d3be, emissiveIntensity: 1.50, roughness: 0.08
    }));
    const runeCrystalMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 1.35, roughness: 0.14, metalness: 0.15
    }));
    const vortexMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT, fragmentShader: ABYSS_VORTEX_FRAG, customProgramCacheKey: () => 'dfx_cth_v3_vortex',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const runeHaloMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT, fragmentShader: RUNE_HALO_FRAG, customProgramCacheKey: () => 'dfx_cth_v3_halo',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const voidDarkMat = trackM(new THREE.MeshBasicMaterial({ color: 0x030109 }));

    // ================================================================
    // A) 100% ПОЛЫЙ ЗИККУРАТ Р'ЛЬЕХА (ОТКРЫТЫЙ КОЛОДЕЦ СВЕРХУ + ОТКРЫТЫЙ ПОРТАЛ СПЕРЕДИ!)
    // ================================================================
    // 1) Нижний полый U-образный цоколь (передние 86° открыты под портальную арку и жёлоб!)
    const lowerBase = new THREE.Mesh(getSharedGeom('c3_lower_u', () => createHollowLowerZigguratGeo(THREE)), stoneMat);
    lowerBase.castShadow = true; lowerBase.receiveShadow = true;
    towerGrp.add(lowerBase);

    // 2) Верхняя ПОЛАЯ шестигранная шахта (y=1.66..3.26, полностью открыта сверху и вниз!)
    const upperSpire = new THREE.Mesh(getSharedGeom('c3_upper_hollow', () => createHollowUpperSpireGeo(THREE)), stoneMat);
    upperSpire.castShadow = true; upperSpire.receiveShadow = true;
    towerGrp.add(upperSpire);

    // 3) Внутренние неевклидовы отбойники-рассекатели внутри полой шахты (видны при взгляде сверху!)
    const baffleG = getSharedGeom('c3_baffle', () => new THREE.BoxGeometry(1.54, 0.10, 0.70));
    const baf1 = new THREE.Mesh(baffleG, innerStoneMat);
    baf1.position.set(0, 2.48, -0.32); baf1.rotation.set(0.42, 0.06, 0.04);
    const baf2 = new THREE.Mesh(baffleG, innerStoneMat);
    baf2.position.set(0, 1.94, 0.34); baf2.rotation.set(-0.44, -0.05, -0.04);
    towerGrp.add(baf1, baf2);

    // Вихрь Бездны глубоко на дне полой шахты (виден И сверху в колодец, И спереди в арку!)
    const deepWellVortex = new THREE.Mesh(getSharedGeom('c3_well_vx', () => new THREE.CircleGeometry(0.92, 28)), vortexMat);
    deepWellVortex.rotation.x = -Math.PI / 2;
    deepWellVortex.position.set(0, 0.94, -0.08);
    towerGrp.add(deepWellVortex);

    // Парящее кольцо древних рун вокруг открытого верхнего устья (НЕ закрывает отверстие!)
    const topHalo = new THREE.Mesh(getSharedGeom('c3_top_hl', () => new THREE.PlaneGeometry(2.58, 2.58)), runeHaloMat);
    topHalo.rotation.x = -Math.PI / 2; topHalo.position.set(0, 3.32, 0);
    towerGrp.add(topHalo);

    // Бронзовые скошенные обручи на верхнем ярусе
    const bronzeBandG = getSharedGeom('c3_bband', () => new THREE.TorusGeometry(1.28, 0.05, 8, 6));
    [1.82, 2.94].forEach((by, bi) => {
      const bm = new THREE.Mesh(bronzeBandG, verdigrisBronzeMat);
      bm.rotation.set(Math.PI / 2 + (bi === 0 ? 0.03 : -0.03), 0, bi * 0.15);
      bm.scale.setScalar(1.04 - bi * 0.08); bm.position.set(0, by, 0);
      towerGrp.add(bm);
    });

    // 6 неевклидовых скошенных обелисков по краю открытого верхнего колодца
    const crownObG = getSharedGeom('c3_crown_ob', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.20, 0); sh.lineTo(0.20, 0); sh.lineTo(0.14, 0.54); sh.lineTo(-0.04, 0.70); sh.lineTo(-0.18, 0.46); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
      g.translate(0, 0, -0.12); return g;
    });
    for (let c = 0; c < 6; c++) {
      const a = (Math.PI * 2 * c) / 6 + Math.PI / 6;
      const ob = new THREE.Mesh(crownObG, stoneMat);
      ob.position.set(Math.cos(a) * 1.12, 3.16, Math.sin(a) * 1.12);
      ob.rotation.set((c % 2 === 0 ? 0.16 : -0.12), -a + Math.PI / 2, 0.10);
      towerGrp.add(ob);
    }

    // --- ШИРОКИЕ ОТКРЫТЫЕ ПОРТАЛЬНЫЕ ВРАТА (x ∈ [-0.76, +0.76], y ∈ [0.08, 1.54] — 100% ПРОСВЕТ ВНУТРЬ!) ---
    const pilG = getSharedGeom('c3_pil', () => new THREE.BoxGeometry(0.46, 1.58, 0.78));
    const capG = getSharedGeom('c3_cap', () => new THREE.BoxGeometry(0.56, 0.16, 0.88));
    const crysG = getSharedGeom('c3_crys', () => new THREE.OctahedronGeometry(0.14, 0));
    const crysCages = [];

    [-1, 1].forEach((side, si) => {
      const p = new THREE.Mesh(pilG, stoneMat); p.position.set(side * 1.00, 0.79, 1.00);
      p.castShadow = true; p.receiveShadow = true;
      const cap = new THREE.Mesh(capG, verdigrisBronzeMat); cap.position.set(side * 1.00, 1.60, 1.00);
      const baseP = new THREE.Mesh(capG, stoneMat); baseP.position.set(side * 1.00, 0.08, 1.00);
      towerGrp.add(p, cap, baseP);

      // Парящие кристаллы Бездны в бронзовых когтях на столбах портала
      const cr = new THREE.Mesh(crysG, runeCrystalMat);
      cr.position.set(side * 1.04, 1.92, 1.24);
      cr.scale.set(0.75, 1.45, 0.75);
      towerGrp.add(cr);
      crysCages.push({ mesh: cr, baseY: 1.92, ph: si * 2.2 });
    });

    // Сводчатый каменный туннель портала
    const vaultInner = new THREE.Mesh(
      getSharedGeom('c3_vault', () => new THREE.CylinderGeometry(0.84, 0.84, 0.80, 16, 1, true, -Math.PI * 0.5, Math.PI)),
      innerStoneMat.clone()
    );
    vaultInner.material.side = THREE.BackSide; ownedMats.push(vaultInner.material);
    vaultInner.rotation.x = Math.PI / 2; vaultInner.position.set(0, 0.82, 0.98);
    towerGrp.add(vaultInner);

    // 11 неевклидовых резных клиновидных блоков лицевой арки (z=1.30)
    const archBlkG = getSharedGeom('c3_arch_blk', () => createEldritchArchBlockGeo(THREE));
    for (let v = 0; v <= 10; v++) {
      const a = Math.PI - (v / 10) * Math.PI;
      const ab = new THREE.Mesh(archBlkG, v === 5 ? verdigrisBronzeMat : stoneMat);
      ab.position.set(Math.cos(a) * 0.86, 0.82 + Math.sin(a) * 0.78, 1.30);
      ab.rotation.z = a - Math.PI / 2 + (v % 2 === 0 ? 0.04 : -0.04);
      if (v === 5) ab.scale.set(1.18, 1.24, 1.14);
      ab.castShadow = true;
      towerGrp.add(ab);
    }

    // Глубокий GLSL-вихрь Бездны в задней части открытого туннеля + мокрый наклонный каменный жёлоб!
    const backVoid = new THREE.Mesh(getSharedGeom('c3_bvoid', () => new THREE.CircleGeometry(0.92, 24)), voidDarkMat);
    backVoid.position.set(0, 0.86, -0.02);
    const backVortex = new THREE.Mesh(getSharedGeom('c3_bvx', () => new THREE.CircleGeometry(0.86, 28)), vortexMat);
    backVortex.position.set(0, 0.86, 0.08);
    towerGrp.add(backVoid, backVortex);

    // Открытый мокрый резной жёлоб-рампа (от z=-0.30, y=0.88 до z=+1.46, y=0.04 — точно совпадает с траекторией!)
    const ramp = new THREE.Mesh(getSharedGeom('c3_ramp', () => new THREE.BoxGeometry(1.52, 0.14, 1.95)), stoneMat);
    ramp.position.set(0, 0.39, 0.58); ramp.rotation.x = 0.445; ramp.receiveShadow = true;
    towerGrp.add(ramp);

    // Светящиеся бирюзовые рунические канавки по бокам мокрого жёлоба
    const runeRailG = getSharedGeom('c3_rrail', () => new THREE.BoxGeometry(0.06, 0.06, 1.88));
    [-0.71, 0.71].forEach(lx => {
      const rr = new THREE.Mesh(runeRailG, runeCrystalMat);
      rr.position.set(lx, 0.46, 0.60); rr.rotation.x = 0.445;
      towerGrp.add(rr);
    });

    // ================================================================
    // B) СКУЛЬПТУРА ВЕЛИКОГО КТУЛХУ НА ПЕРЕДНЕМ ФАСАДЕ (КОЛОДЕЦ СВЕРХУ СВОБОДЕН!)
    // ================================================================
    const idolGrp = new THREE.Group();
    towerGrp.add(idolGrp);

    // Мускулистые плечи и грудь идола на каменном выступе над сводом портала (z=1.10)
    const torsoG = getSharedGeom('c3_torso', () => {
      const g = new THREE.SphereGeometry(0.76, 22, 16);
      g.scale(1.24, 0.62, 0.66);
      return g;
    });
    const torso = new THREE.Mesh(torsoG, skinMat);
    torso.position.set(0, 2.02, 1.06); torso.castShadow = true;
    idolGrp.add(torso);

    // Две мощные перепончатые когтистые руки, сжимающие столбы открытого портала!
    const armG = getSharedGeom('c3_arm', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.68, 2.04, 0.96),
      new THREE.Vector3(1.14, 1.90, 1.06),
      new THREE.Vector3(1.20, 1.70, 1.18),
      new THREE.Vector3(1.00, 1.56, 1.26)
    ], 18, 0.175, 10, u => 0.98 - u * 0.34).geom);
    const fClawG = getSharedGeom('c3_fclaw', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.09, 0.16), new THREE.Vector3(0, -0.24, 0.21)
    ], 10, 0.038, 6, u => Math.max(0.08, 1.0 - u * 0.90)).geom);

    [-1, 1].forEach(side => {
      const aw = new THREE.Group(); aw.scale.set(side, 1, 1);
      const arm = new THREE.Mesh(armG, skinMat); arm.castShadow = true;
      aw.add(arm);
      [-0.14, -0.04, 0.06, 0.16].forEach((fx, fi) => {
        const fc = new THREE.Mesh(fClawG, clawMat);
        fc.position.set(0.98 + fx, 1.56, 1.26 + (fi === 1 || fi === 2 ? 0.05 : 0));
        fc.rotation.y = fx * 1.4;
        aw.add(fc);
      });
      idolGrp.add(aw);
    });

    // Голова Великого Ктулху вынесена на передний фасад (z=1.34, y=2.56 — ЗАДНЯЯ СТЕНКА ГОЛОВЫ В z≈0.90, НЕ лезет в колодец!)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.56, 1.34);
    headPivot.rotation.x = 0.22;
    idolGrp.add(headPivot);

    const headMesh = new THREE.Mesh(getSharedGeom('c3_head_hd', () => createCthulhuHeadGeo(THREE)), skinMat);
    headMesh.castShadow = true; headMesh.receiveShadow = true;
    headPivot.add(headMesh);

    // 6 зловещих прищуренных глаз глубоко под нависающими бровями (никаких «милых круглых овалов»!)
    const mainEyeG = getSharedGeom('c3_meye', () => new THREE.SphereGeometry(0.135, 16, 12));
    const eyelidG = getSharedGeom('c3_elid', () => new THREE.TorusGeometry(0.142, 0.046, 8, 16, Math.PI));
    const subEyeG = getSharedGeom('c3_seye', () => new THREE.SphereGeometry(0.058, 12, 10));
    const mainEyes = [];

    [-1, 1].forEach(side => {
      const me = new THREE.Mesh(mainEyeG, eyeMat);
      me.position.set(side * 0.30, -0.08, 0.56);
      me.rotation.set(0.08, side * 0.34, -side * 0.24); // суровый прищур внутрь!
      me.scale.set(1.18, 0.44, 0.72);
      headPivot.add(me);
      mainEyes.push({ mesh: me, baseRotY: side * 0.34 });

      // Тяжёлое нависающее верхнее веко
      const upLid = new THREE.Mesh(eyelidG, skinMat);
      upLid.position.set(side * 0.30, -0.03, 0.59);
      upLid.rotation.set(0.24, side * 0.34, -side * 0.28);
      upLid.scale.set(1.18, 0.64, 1.0);
      headPivot.add(upLid);

      // 2 узких дополнительных глаза на надбровных дугах
      const s1 = new THREE.Mesh(subEyeG, subEyeMat);
      s1.position.set(side * 0.44, 0.14, 0.48); s1.scale.set(1.1, 0.52, 0.8); s1.rotation.z = -side * 0.32;
      const s2 = new THREE.Mesh(subEyeG, subEyeMat);
      s2.position.set(side * 0.20, 0.19, 0.60); s2.scale.set(0.95, 0.48, 0.75); s2.rotation.z = -side * 0.22;
      headPivot.add(s1, s2);
    });

    // 14 массивных асимметричных щупалец бороды (красиво расступаются по краям открытого портала!)
    const beardGeoms = getSharedGeom('c3_beard_pack', () => {
      const shapes = [
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.18, -0.20, 0.22), new THREE.Vector3(0.38, -0.44, 0.14), new THREE.Vector3(0.30, -0.64, 0.26)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.28, -0.30, 0.20), new THREE.Vector3(0.58, -0.70, 0.10), new THREE.Vector3(0.52, -1.14, 0.22), new THREE.Vector3(0.68, -1.36, 0.08)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.34, -0.26, 0.12), new THREE.Vector3(0.66, -0.66, 0.20), new THREE.Vector3(0.58, -1.08, 0.04)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.26, -0.34, -0.04), new THREE.Vector3(0.46, -0.76, 0.06), new THREE.Vector3(0.34, -1.04, 0.18)]
      ];
      return shapes.map((pts, idx) => createSculptedTube(THREE, pts, 18, idx === 1 ? 0.092 : 0.076, 8, u =>
        Math.max(0.10, Math.pow(1.0 - u, 1.05) * (1.0 + 0.08 * Math.sin(u * 22.0)))
      ).geom);
    });

    const beardPivots = [];
    const beardDefs = [
      { g: 0, x: 0.12, y: -0.42, z: 0.56, sc: 0.86, rz: 0.12 },
      { g: 1, x: 0.22, y: -0.40, z: 0.50, sc: 1.00, rz: 0.18 },
      { g: 2, x: 0.32, y: -0.36, z: 0.42, sc: 0.94, rz: 0.22 },
      { g: 1, x: 0.38, y: -0.32, z: 0.32, sc: 0.84, rz: 0.26 },
      { g: 3, x: 0.44, y: -0.28, z: 0.20, sc: 0.82, rz: 0.28 },
      { g: 0, x: 0.18, y: -0.48, z: 0.38, sc: 0.78, rz: 0.20 },
      { g: 3, x: 0.34, y: -0.44, z: 0.18, sc: 0.76, rz: 0.24 }
    ];
    [-1, 1].forEach(side => {
      beardDefs.forEach((bd, bi) => {
        const bp = new THREE.Group();
        bp.position.set(side * bd.x, bd.y, bd.z); bp.rotation.z = side * bd.rz;
        const bm = new THREE.Mesh(beardGeoms[bd.g], skinMat); bm.scale.set(side * bd.sc, bd.sc, bd.sc);
        bp.add(bm); headPivot.add(bp);
        beardPivots.push({ piv: bp, baseZ: side * bd.rz, ph: bi * 0.95 + (side > 0 ? 2.1 : 0) });
      });
    });

    // ================================================================
    // C) ДРЕВНИЕ РВАНЫЕ КРЫЛЬЯ КТУЛХУ (ОТКИНУТЫ НАЗАД, КОЛОДЕЦ ОТКРЫТ!)
    // ================================================================
    const wingData = getSharedGeom('c3_wings', () => {
      const cArm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00,  0.00), new THREE.Vector3(0.70, 0.64, -0.34),
        new THREE.Vector3(1.54, 1.36, -0.32), new THREE.Vector3(2.18, 1.58, -0.04)
      ]);
      const cF1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.18, 1.58, -0.04), new THREE.Vector3(2.60, 1.02, 0.06), new THREE.Vector3(2.76, 0.22, 0.20)
      ]);
      const cF2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.18, 1.58, -0.04), new THREE.Vector3(2.18, 0.64, -0.16), new THREE.Vector3(2.04, -0.36, 0.00)
      ]);
      const cF3 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.54, 1.36, -0.32), new THREE.Vector3(1.38, 0.32, -0.34), new THREE.Vector3(1.18, -0.74, -0.24)
      ]);
      const cRoot = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00, 0.00), new THREE.Vector3(0.28, -0.44, -0.28), new THREE.Vector3(0.36, -0.94, -0.28)
      ]);
      const mkB = (crv, rad) => createSculptedTube(THREE, crv.getPoints(7), 16, rad, 8, u => Math.max(0.18, 1.0 - u * 0.78)).geom;
      return {
        armG: mkB(cArm, 0.115), f1G: mkB(cF1, 0.064), f2G: mkB(cF2, 0.056), f3G: mkB(cF3, 0.050),
        memG: createWingMembraneGeo(THREE, [cF1, cF2, cF3, cRoot], 11, 6, 0.32)
      };
    });

    const wingPivots = [];
    [-1, 1].forEach(side => {
      const wp = new THREE.Group();
      wp.position.set(side * 0.74, 2.14, 0.28);
      const inner = new THREE.Group(); inner.scale.set(side * 0.88, 0.88, 0.88);
      const mArm = new THREE.Mesh(wingData.armG, skinMat); mArm.castShadow = true;
      const mMem = new THREE.Mesh(wingData.memG, wingMemMat); mMem.castShadow = true;
      inner.add(mArm, new THREE.Mesh(wingData.f1G, skinMat), new THREE.Mesh(wingData.f2G, skinMat), new THREE.Mesh(wingData.f3G, skinMat), mMem);
      wp.add(inner); wp.rotation.y = -side * 0.44;
      idolGrp.add(wp);
      wingPivots.push({ piv: wp, side, baseRotY: -side * 0.44 });
    });

    // ================================================================
    // D) 8 МАССИВНЫХ ЩУПАЛЕЦ КРАКЕНА (ПЛОТНЫЕ ПРИСОСКИ БЕЗ «ТОЧЕК-ГИРЛЯНД»!)
    // ================================================================
    const tentacleBundle = getSharedGeom('c3_tents', () => {
      const specs = [
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.46, 0.24, 0.62), new THREE.Vector3(1.04, 0.68, 1.24), new THREE.Vector3(0.84, 1.24, 1.72), new THREE.Vector3(0.42, 1.12, 1.98), new THREE.Vector3(0.56, 0.88, 1.82)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.58, 0.42, 0.38), new THREE.Vector3(1.22, 1.12, 0.56), new THREE.Vector3(1.06, 1.86, 0.82), new THREE.Vector3(0.62, 2.08, 1.04), new THREE.Vector3(0.44, 1.82, 0.94)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.52, 0.48, 0.18), new THREE.Vector3(0.98, 1.08, 0.10), new THREE.Vector3(0.76, 1.56, 0.28), new THREE.Vector3(0.46, 1.66, 0.42)],
        [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.52, 0.14, 0.44), new THREE.Vector3(1.18, 0.48, 0.62), new THREE.Vector3(1.48, 0.92, 0.34), new THREE.Vector3(1.26, 1.18, 0.06)]
      ];
      return specs.map(pts => {
        const built = createSculptedTube(THREE, pts, 34, 0.215, 12, u =>
          Math.max(0.07, Math.pow(1.0 - u, 1.08) * (1.0 + 0.07 * Math.sin(u * 28.0)))
        );
        built.frames = built.curve.computeFrenetFrames(34, false);
        return built;
      });
    });
    const suckerG = getSharedGeom('c3_sucker', () => createCuppedSuckerGeo(THREE));

    const tentPivots = [];
    const mounts = [
      { idx: 0, x: -1.26, y: 0.26, z:  0.54, rotY:  0.22, sc: 1.02, ph: 0.0 },
      { idx: 0, x:  1.26, y: 0.26, z:  0.54, rotY: -0.22, sc: 1.02, ph: 1.4 },
      { idx: 1, x: -1.34, y: 1.16, z:  0.14, rotY:  0.48, sc: 0.96, ph: 2.5 },
      { idx: 1, x:  1.34, y: 1.16, z:  0.14, rotY: -0.48, sc: 0.96, ph: 3.8 },
      { idx: 2, x: -1.08, y: 2.16, z: -0.14, rotY:  0.48, sc: 0.80, ph: 4.9 },
      { idx: 2, x:  1.08, y: 2.16, z: -0.14, rotY: -0.48, sc: 0.80, ph: 6.0 },
      { idx: 3, x: -1.44, y: 0.34, z: -0.24, rotY:  0.15, sc: 0.92, ph: 0.8 },
      { idx: 3, x:  1.44, y: 0.34, z: -0.24, rotY: -0.15, sc: 0.92, ph: 2.2 }
    ];

    const upY = new THREE.Vector3(0, 1, 0), tmpDir = new THREE.Vector3();
    mounts.forEach((mc, mIdx) => {
      const tb = tentacleBundle[mc.idx];
      const side = mc.x < 0 ? -1 : 1;
      const piv = new THREE.Group(); piv.position.set(mc.x, mc.y, mc.z); piv.rotation.y = mc.rotY;
      const inner = new THREE.Group(); inner.scale.set(side * mc.sc, mc.sc, mc.sc);
      const tMesh = new THREE.Mesh(tb.geom, skinMat);
      if (mIdx < 4) tMesh.castShadow = true;
      inner.add(tMesh);

      const nSuckers = mc.idx === 2 ? 6 : 8;
      for (let k = 0; k < nSuckers; k++) {
        const u = 0.14 + (k / (nSuckers - 1)) * 0.70;
        const pt = tb.curve.getPoint(u);
        const fIdx = Math.min(34, Math.max(0, Math.round(u * 34)));
        const tang = tb.frames.tangents[fIdx];
        const pref = new THREE.Vector3(-0.35, -0.15, 0.92).normalize();
        const inward = pref.clone().addScaledVector(tang, -pref.dot(tang)).normalize();
        const sideB = new THREE.Vector3().crossVectors(tang, inward).normalize();
        const radAt = 0.215 * Math.pow(1.0 - u, 1.08);
        for (const row of [-1, 1]) {
          tmpDir.copy(inward).multiplyScalar(0.84).addScaledVector(sideB, row * 0.54).normalize();
          const sk = new THREE.Mesh(suckerG, suckerMat);
          sk.position.copy(pt).addScaledVector(tmpDir, radAt * 0.84);
          sk.quaternion.setFromUnitVectors(upY, tmpDir);
          sk.scale.setScalar(Math.max(0.32, 1.05 - u * 0.70));
          inner.add(sk);
        }
      }
      piv.add(inner); idolGrp.add(piv);
      tentPivots.push({ piv, baseRotY: mc.rotY, ph: mc.ph, side });
    });

    // --- АНИМАЦИЯ ---
    const update = (dtSec, elapsed, burstK, accentLight, tremorK) => {
      const b = burstK || 0;
      const tr = tremorK || 0;
      vortexMat.uniforms.uTime.value = elapsed;
      vortexMat.uniforms.uBurst.value = b;
      runeHaloMat.uniforms.uTime.value = elapsed;
      runeHaloMat.uniforms.uBurst.value = b;
      topHalo.position.y = 3.32 + Math.sin(elapsed * 2.0) * 0.05 + b * 0.12;

      const spd = 1.0 + b * 1.4;
      for (let i = 0; i < tentPivots.length; i++) {
        const tp = tentPivots[i];
        tp.piv.rotation.z = Math.sin(elapsed * 1.6 * spd + tp.ph) * (0.085 + b * 0.11);
        tp.piv.rotation.x = Math.cos(elapsed * 1.25 * spd + tp.ph) * (0.070 + b * 0.085);
        tp.piv.rotation.y = tp.baseRotY + Math.sin(elapsed * 1.05 + tp.ph) * 0.05;
      }
      for (let i = 0; i < beardPivots.length; i++) {
        const bp = beardPivots[i];
        bp.piv.rotation.z = bp.baseZ + Math.sin(elapsed * 2.1 * spd + bp.ph) * (0.08 + b * 0.10);
        bp.piv.rotation.x = Math.cos(elapsed * 1.65 + bp.ph) * 0.05;
      }
      for (let i = 0; i < wingPivots.length; i++) {
        const wp = wingPivots[i];
        wp.piv.rotation.y = wp.baseRotY - wp.side * (Math.sin(elapsed * 1.5) * 0.038 + b * 0.18);
      }
      for (let i = 0; i < crysCages.length; i++) {
        const cr = crysCages[i];
        cr.mesh.position.y = cr.baseY + Math.sin(elapsed * 2.4 + cr.ph) * 0.07;
        cr.mesh.rotation.y = elapsed * (1.2 + b * 2.0) + cr.ph;
      }

      headPivot.rotation.x = 0.22 + Math.sin(elapsed * 1.4) * 0.025 - b * 0.10;
      headPivot.rotation.y = Math.sin(elapsed * 0.75) * 0.05;
      eyeMat.emissiveIntensity = 1.42 + Math.sin(elapsed * 2.8) * 0.28 + b * 1.15;
      subEyeMat.emissiveIntensity = 1.40 + Math.cos(elapsed * 3.6) * 0.30 + b * 1.0;
      runeCrystalMat.emissiveIntensity = 1.25 + Math.sin(elapsed * 2.8) * 0.32 + b * 1.15;
      for (let i = 0; i < mainEyes.length; i++) {
        mainEyes[i].mesh.rotation.y = mainEyes[i].baseRotY + Math.sin(elapsed * 0.9) * 0.12;
      }

      if (tr > 0.005) {
        towerGrp.position.x = Math.sin(elapsed * 64.0) * 0.042 * tr;
        towerGrp.position.y = Math.abs(Math.cos(elapsed * 50.0)) * 0.026 * tr;
      } else {
        towerGrp.position.x = 0;
        towerGrp.position.y = 0;
      }
      if (accentLight) accentLight.intensity = 1.52 + Math.sin(elapsed * 2.6) * 0.24 + b * 1.50;
    };

    const dispose = () => { ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} }); };
    return { update, dispose };
  }

  window.__DICE_TOWER_CTHULHU_V2 = { version: '3.0', build };
})();
