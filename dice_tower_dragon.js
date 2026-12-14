// ================================================================
// 🐉 dice_tower_dragon.js v2.0 — Коллекционная 3D-Башня «Цитадель Дракона»
// • Полная переработка с нуля: не «цилиндр с коробками», а готическая крепость
//   с каменным сводом из резных клиньев, башенками, лавовыми стоками и
//   полноценным скульптурным 3D-Драконом, обвивающим башню!
// • Анатомия дракона: гладкий лофт-череп (smooth normals + PBR-чешуя),
//   подвижная рычащая челюсть с клыками и языком, 4 кручёных рельефных рога,
//   лапы с когтями на столбах арки, обвивающее тело с 28 спинными шипами и
//   величественные крылья с рваными краями и раскалёнными венами.
// • Широкий открытый каменный жёлоб (1.68×1.55) под плавный вылет кубов без клиппинга!
// ================================================================
(function INIT_DICE_TOWER_DRAGON_V2() {
  if (window.__DICE_TOWER_DRAGON_V2) return;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};

  function makeRng(seedStr) {
    let s = 73856093;
    const str = String(seedStr || 'drg2');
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
  // 1. ВЫСОКОДЕТАЛИЗИРОВАННЫЕ PBR-ТЕКСТУРЫ (ЧЕШУЯ, КРЫЛЬЯ, РОГА, КАМЕНЬ, ГЛАЗ)
  // ================================================================
  function getDragonTextures(THREE, aniso) {
    if (TEX_CACHE._all) return TEX_CACHE._all;
    const rnd = makeRng('dragon_pbr_v2');

    // --- A) ЧЕШУЯ ДРАКОНА (Багрово-обсидиановая с бронзовыми кантами + рельеф + угли в щелях) ---
    const scCol = document.createElement('canvas'); scCol.width = 512; scCol.height = 512;
    const sc = scCol.getContext('2d');
    const scBmp = document.createElement('canvas'); scBmp.width = 512; scBmp.height = 512;
    const sb = scBmp.getContext('2d');
    const scEm = document.createElement('canvas'); scEm.width = 512; scEm.height = 512;
    const se = scEm.getContext('2d');

    sc.fillStyle = '#140807'; sc.fillRect(0, 0, 512, 512);
    sb.fillStyle = '#181818'; sb.fillRect(0, 0, 512, 512);
    se.fillStyle = '#240500'; se.fillRect(0, 0, 512, 512);

    const cols = 10, rows = 14;
    const dx = 512 / cols, dy = 512 / rows;
    for (let r = -1; r <= rows + 1; r++) {
      for (let c = -1; c <= cols + 1; c++) {
        const cx = (c + (r % 2 === 0 ? 0 : 0.5)) * dx;
        const cy = r * dy;
        const w = dx * 0.56, h = dy * 0.88;

        const traceScale = (ctx2) => {
          ctx2.beginPath();
          ctx2.moveTo(cx, cy - h * 0.55);
          ctx2.quadraticCurveTo(cx + w * 1.05, cy - h * 0.15, cx + w * 0.82, cy + h * 0.42);
          ctx2.quadraticCurveTo(cx + w * 0.28, cy + h * 0.92, cx, cy + h * 1.06);
          ctx2.quadraticCurveTo(cx - w * 0.28, cy + h * 0.92, cx - w * 0.82, cy + h * 0.42);
          ctx2.quadraticCurveTo(cx - w * 1.05, cy - h * 0.15, cx, cy - h * 0.55);
          ctx2.closePath();
        };

        // Светящаяся прослойка лавы под чешуйками
        if ((r + c) % 3 === 0) {
          se.strokeStyle = 'rgba(255,82,12,0.42)';
          se.lineWidth = 3.2;
          traceScale(se); se.stroke();
        }
        se.fillStyle = '#040100';
        traceScale(se); se.fill();

        // Богатый багрово-бронзовый градиент каждой чешуйки
        const shade = (rnd() - 0.5) * 14;
        const g = sc.createRadialGradient(cx - w * 0.12, cy - h * 0.08, 2, cx, cy + h * 0.18, h * 1.15);
        g.addColorStop(0, `rgb(${Math.round(138 + shade)},${Math.round(36 + shade * 0.4)},${Math.round(24 + shade * 0.3)})`);
        g.addColorStop(0.45, `rgb(${Math.round(88 + shade * 0.6)},20,16)`);
        g.addColorStop(0.84, '#36100e');
        g.addColorStop(1, '#140606');
        sc.fillStyle = g;
        traceScale(sc); sc.fill();

        // Бронзово-медный рельефный кант и центральный киль чешуи
        sc.strokeStyle = 'rgba(218,142,74,0.34)';
        sc.lineWidth = 1.6;
        sc.stroke();
        sc.strokeStyle = 'rgba(255,186,120,0.22)';
        sc.lineWidth = 1.8;
        sc.beginPath(); sc.moveTo(cx, cy - h * 0.30); sc.lineTo(cx, cy + h * 0.78); sc.stroke();

        // Рельефная карта высот (выпуклая чешуйка с килем)
        const bg = sb.createRadialGradient(cx, cy + h * 0.05, 2, cx, cy + h * 0.15, h * 1.05);
        bg.addColorStop(0, '#f2f2f2');
        bg.addColorStop(0.55, '#a8a8a8');
        bg.addColorStop(0.92, '#404040');
        bg.addColorStop(1, '#121212');
        sb.fillStyle = bg;
        traceScale(sb); sb.fill();
        sb.strokeStyle = '#ffffff'; sb.lineWidth = 2.0;
        sb.beginPath(); sb.moveTo(cx, cy - h * 0.25); sb.lineTo(cx, cy + h * 0.78); sb.stroke();
      }
    }

    // --- B) ПЕРЕПОНКА КРЫЛА (Кожистый градиент + огненные вены + рваный альфа-край!) ---
    const wCol = document.createElement('canvas'); wCol.width = 512; wCol.height = 512;
    const wc = wCol.getContext('2d');
    const wEm = document.createElement('canvas'); wEm.width = 512; wEm.height = 512;
    const we = wEm.getContext('2d');

    wc.clearRect(0, 0, 512, 512);
    we.fillStyle = '#000000'; we.fillRect(0, 0, 512, 512);

    // Маска перепонки с аккуратными зубчатыми/драными вырезами по внешнему краю (u близко к 1 = X -> 512)
    wc.save();
    wc.beginPath();
    wc.moveTo(0, 0);
    wc.lineTo(486, 0);
    for (let y = 0; y <= 512; y += 16) {
      const notch = (y % 64 === 32) ? 34 : ((y % 32 === 16) ? 14 : 4);
      const jitter = Math.sin(y * 0.09) * 10;
      wc.lineTo(498 - notch + jitter, y);
    }
    wc.lineTo(0, 512);
    wc.closePath();
    wc.clip();

    const wg = wc.createLinearGradient(0, 0, 512, 0);
    wg.addColorStop(0, '#2a0b09');
    wg.addColorStop(0.35, '#681c10');
    wg.addColorStop(0.72, '#a83412');
    wg.addColorStop(1, '#52150a');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 512);

    // Кожаные складки вдоль размаха крыла
    for (let f = 0; f < 32; f++) {
      const y0 = f * 16 + rnd() * 6;
      wc.strokeStyle = f % 2 === 0 ? 'rgba(255,150,72,0.14)' : 'rgba(18,4,2,0.34)';
      wc.lineWidth = 2.2;
      wc.beginPath();
      wc.moveTo(0, y0);
      wc.bezierCurveTo(180, y0 + Math.sin(f) * 14, 340, y0 - Math.cos(f) * 16, 512, y0 + 8);
      wc.stroke();
    }
    // Ветвящиеся раскалённые вены (сияют в темноте как у огненного дракона!)
    for (let v = 0; v < 14; v++) {
      let vx = 18 + rnd() * 60, vy = 28 + v * 34;
      wc.strokeStyle = 'rgba(255,148,42,0.52)'; wc.lineWidth = 3.0;
      we.strokeStyle = 'rgba(255,96,18,0.72)'; we.lineWidth = 3.8;
      wc.beginPath(); we.beginPath();
      wc.moveTo(vx, vy); we.moveTo(vx, vy);
      for (let st = 0; st < 6; st++) {
        vx += 56 + rnd() * 34;
        vy += (rnd() - 0.5) * 38;
        wc.lineTo(vx, vy); we.lineTo(vx, vy);
      }
      wc.stroke(); we.stroke();
      // Внутренний горячий центр вены
      we.strokeStyle = 'rgba(255,216,102,0.52)'; we.lineWidth = 1.4;
      we.stroke();
    }
    // Подсветка тлеющего внутреннего центра крыла
    const wGlow = we.createRadialGradient(240, 256, 20, 240, 256, 260);
    wGlow.addColorStop(0, 'rgba(220,56,10,0.48)');
    wGlow.addColorStop(0.65, 'rgba(120,24,4,0.22)');
    wGlow.addColorStop(1, 'rgba(0,0,0,0)');
    we.fillStyle = wGlow; we.fillRect(0, 0, 512, 512);
    wc.restore();

    // --- C) КОСТЯНОЙ РОГ (Слоновая кость у основания -> тёмный обсидиан на острие + кольца роста) ---
    const hCol = document.createElement('canvas'); hCol.width = 256; hCol.height = 128;
    const hc = hCol.getContext('2d');
    const hBmp = document.createElement('canvas'); hBmp.width = 256; hBmp.height = 128;
    const hb = hBmp.getContext('2d');
    const hg = hc.createLinearGradient(0, 0, 256, 0);
    hg.addColorStop(0, '#5a3826');
    hg.addColorStop(0.32, '#b69268');
    hg.addColorStop(0.72, '#d8be98');
    hg.addColorStop(1, '#322019');
    hc.fillStyle = hg; hc.fillRect(0, 0, 256, 128);
    hb.fillStyle = '#808080'; hb.fillRect(0, 0, 256, 128);
    for (let x = 6; x < 256; x += 10) {
      hc.strokeStyle = 'rgba(28,14,8,0.52)'; hc.lineWidth = 3.2;
      hc.beginPath(); hc.moveTo(x, 0); hc.lineTo(x + 3, 128); hc.stroke();
      hc.strokeStyle = 'rgba(255,236,204,0.28)'; hc.lineWidth = 1.6;
      hc.beginPath(); hc.moveTo(x + 3, 0); hc.lineTo(x + 6, 128); hc.stroke();
      hb.strokeStyle = '#222222'; hb.lineWidth = 3.5;
      hb.beginPath(); hb.moveTo(x, 0); hb.lineTo(x + 3, 128); hb.stroke();
      hb.strokeStyle = '#ececec'; hb.lineWidth = 2.5;
      hb.beginPath(); hb.moveTo(x + 3, 0); hb.lineTo(x + 6, 128); hb.stroke();
    }
    // Продольные борозды кости
    for (let y = 4; y < 128; y += 7) {
      hc.strokeStyle = 'rgba(20,10,4,0.16)'; hc.lineWidth = 1.2;
      hc.beginPath(); hc.moveTo(0, y); hc.lineTo(256, y); hc.stroke();
    }

    // --- D) КАМЕННАЯ КЛАДКА КРЕПОСТИ (Холодный тёмно-сланцевый базальт, чтобы красный дракон ярко читался!) ---
    const stCol = document.createElement('canvas'); stCol.width = 512; stCol.height = 512;
    const stc = stCol.getContext('2d');
    const stBmp = document.createElement('canvas'); stBmp.width = 512; stBmp.height = 512;
    const stb = stBmp.getContext('2d');
    const stEm = document.createElement('canvas'); stEm.width = 512; stEm.height = 512;
    const ste = stEm.getContext('2d');
    stc.fillStyle = '#181a22'; stc.fillRect(0, 0, 512, 512);
    stb.fillStyle = '#181818'; stb.fillRect(0, 0, 512, 512);
    ste.fillStyle = '#000000'; ste.fillRect(0, 0, 512, 512);

    const bRows = 8, bH = 512 / bRows;
    for (let r = 0; r < bRows; r++) {
      const y0 = r * bH;
      const bCols = 5, bW = 512 / bCols;
      const off = (r % 2) * (bW * 0.5);
      for (let c = -1; c <= bCols; c++) {
        const x0 = c * bW + off;
        const lum = 34 + Math.floor(rnd() * 22);
        const bg = stc.createLinearGradient(x0, y0, x0, y0 + bH);
        bg.addColorStop(0, `rgb(${lum + 14},${lum + 15},${lum + 22})`);
        bg.addColorStop(0.65, `rgb(${lum},${lum + 2},${lum + 8})`);
        bg.addColorStop(1, `rgb(${Math.max(12, lum - 12)},${Math.max(12, lum - 11)},${Math.max(16, lum - 6)})`);
        stc.fillStyle = bg;
        stc.fillRect(x0 + 3, y0 + 3, bW - 6, bH - 6);
        // Светлая верхняя фаска камня
        stc.fillStyle = 'rgba(180,196,220,0.12)';
        stc.fillRect(x0 + 3, y0 + 3, bW - 6, 4);
        // Рельеф блока
        stb.fillStyle = '#c8c8c8';
        stb.fillRect(x0 + 4, y0 + 4, bW - 8, bH - 8);
        stb.strokeStyle = '#ffffff'; stb.lineWidth = 2;
        stb.strokeRect(x0 + 5, y0 + 5, bW - 10, bH - 10);
      }
    }
    // Зерно камня и сколы
    for (let i = 0; i < 1200; i++) {
      const px = rnd() * 512, py = rnd() * 512, sz = 1 + rnd() * 3;
      stc.fillStyle = i % 2 === 0 ? 'rgba(200,210,230,0.06)' : 'rgba(4,5,8,0.22)';
      stc.fillRect(px, py, sz, sz);
      stb.fillStyle = i % 2 === 0 ? 'rgba(240,240,240,0.16)' : 'rgba(40,40,40,0.24)';
      stb.fillRect(px, py, sz, sz);
    }
    // Тонкие огненные трещины лавы в нижней трети кладки
    ste.strokeStyle = 'rgba(255,78,10,0.68)'; ste.lineWidth = 3.2;
    for (let k = 0; k < 5; k++) {
      let x = 52 + k * 102, y = 512;
      ste.beginPath(); ste.moveTo(x, y);
      for (let s = 0; s < 5; s++) {
        x += (rnd() - 0.5) * 42; y -= 45 + rnd() * 48;
        ste.lineTo(x, y);
      }
      ste.stroke();
    }

    // --- E) ОГНЕННЫЙ ГЛАЗ ДРАКОНА ---
    const eyeCv = document.createElement('canvas'); eyeCv.width = 128; eyeCv.height = 128;
    const ec = eyeCv.getContext('2d');
    const eg = ec.createRadialGradient(64, 64, 5, 64, 64, 60);
    eg.addColorStop(0, '#ffffea');
    eg.addColorStop(0.24, '#ffd426');
    eg.addColorStop(0.62, '#f95808');
    eg.addColorStop(0.90, '#6a0c04');
    eg.addColorStop(1, '#180200');
    ec.fillStyle = eg; ec.fillRect(0, 0, 128, 128);
    ec.save(); ec.translate(64, 64);
    for (let k = 0; k < 32; k++) {
      const a = (Math.PI * 2 * k) / 32;
      ec.strokeStyle = 'rgba(255,244,160,0.34)'; ec.lineWidth = 1.6;
      ec.beginPath(); ec.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ec.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); ec.stroke();
    }
    ec.fillStyle = '#070204';
    ec.beginPath();
    ec.moveTo(0, -48); ec.quadraticCurveTo(13, 0, 0, 48); ec.quadraticCurveTo(-13, 0, 0, -48);
    ec.closePath(); ec.fill();
    ec.fillStyle = 'rgba(255,255,255,0.92)';
    ec.beginPath(); ec.ellipse(-15, -18, 9, 5, -0.45, 0, Math.PI * 2); ec.fill();
    ec.restore();

    const scaleMap = makeTex(THREE, scCol, true, true, aniso); scaleMap.repeat.set(3, 2);
    const scaleBump = makeTex(THREE, scBmp, false, true, aniso); scaleBump.repeat.set(3, 2);
    const scaleEm = makeTex(THREE, scEm, true, true, aniso); scaleEm.repeat.set(3, 2);

    const headScaleMap = makeTex(THREE, scCol, true, true, aniso); headScaleMap.repeat.set(2, 2);
    const headScaleBump = makeTex(THREE, scBmp, false, true, aniso); headScaleBump.repeat.set(2, 2);

    const stoneMap = makeTex(THREE, stCol, true, true, aniso); stoneMap.repeat.set(2, 2);
    const stoneBump = makeTex(THREE, stBmp, false, true, aniso); stoneBump.repeat.set(2, 2);
    const stoneEm = makeTex(THREE, stEm, true, true, aniso); stoneEm.repeat.set(2, 2);

    const res = {
      scaleMap, scaleBump, scaleEm,
      headScaleMap, headScaleBump,
      wingMap: makeTex(THREE, wCol, true, false, aniso),
      wingEm: makeTex(THREE, wEm, true, false, aniso),
      hornMap: makeTex(THREE, hCol, true, true, aniso),
      hornBump: makeTex(THREE, hBmp, false, true, aniso),
      stoneMap, stoneBump, stoneEm,
      eyeMap: makeTex(THREE, eyeCv, true, false, 4)
    };
    TEX_CACHE._all = res;
    return res;
  }

  // ================================================================
  // 2. СКУЛЬПТУРНЫЕ УТИЛИТЫ (ГЛАДКИЙ ЛОФТ, ПРОФИЛИРОВАННЫЕ ТРУБЫ, КРЫЛЬЯ, КЛИНЬЯ АРКИ)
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

  // Высокодетализированный гладкий анатомический лофт (для черепа, морды и челюсти дракона!)
  function createSmoothAnatomicLoft(THREE, stations, radialSegs) {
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
        // Хищный сужающийся верхний гребень
        if (sy > 0 && st.crest) {
          cx *= (1.0 - Math.pow(sy, 1.4) * st.crest);
          sy += Math.pow(sy, 3.0) * (st.crestLift || 0);
        }
        // Выраженные скулы и плоское нёбо
        if (st.cheekFlare && Math.abs(sy) < 0.45) {
          cx *= (1.0 + (1.0 - Math.abs(sy) / 0.45) * st.cheekFlare);
        }
        if (sy < 0 && st.botFlat) {
          sy *= (1.0 - st.botFlat);
        }
        positions.push(cx * st.rx, st.cy + sy * st.ry, st.z);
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

  // Плавная многопанельная перепонка крыла с прогибом от ветра и вырезным нижним краем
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
          const scallop = Math.sin(v * Math.PI) * Math.pow(u, 2.0) * sag;
          const billowZ = -Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.16;
          positions.push(
            pA.x + (pB.x - pA.x) * v,
            pA.y + (pB.y - pA.y) * v - scallop,
            pA.z + (pB.z - pA.z) * v + billowZ
          );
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

  // Бевелированный трапециевидный камень арки (вуссуар)
  function createArchVoussoirGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.15, 0);
    sh.lineTo(0.15, 0);
    sh.lineTo(0.21, 0.34);
    sh.lineTo(-0.21, 0.34);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.42, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 2
    });
    g.translate(0, 0, -0.21);
    g.computeVertexNormals();
    return g;
  }

  // Скульптурный спинной гребень-шип дракона (плоский клиновидный с загибом назад)
  function createDorsalFinGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.04);
    sh.quadraticCurveTo(0.06, 0.14, -0.08, 0.34);
    sh.quadraticCurveTo(-0.14, 0.16, -0.18, -0.02);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.055, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.014, bevelSegments: 2
    });
    g.translate(0, 0, -0.0275);
    g.computeVertexNormals();
    return g;
  }

  // ================================================================
  // 3. GLSL-ШЕЙДЕР ЖИВОГО ПЛАМЕНИ ГОРНИЛА И ОГНЕННОГО ПОРТАЛА
  // ================================================================
  const FIRE_VERT = `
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
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float t = uTime * (2.1 + uBurst * 2.8);
      float n1 = noise(vec2(p.x * 4.2, p.y * 4.2 - t));
      float n2 = noise(vec2(cos(ang * 3.0) * r * 5.2 + t * 0.7, sin(ang * 3.0) * r * 5.2 - t * 1.3));
      float heat = clamp((1.0 - r * 0.74) * 0.70 + (n1 * 0.56 + n2 * 0.44) * 0.74 + uBurst * 0.48, 0.0, 1.5);
      vec3 deep = vec3(0.45, 0.04, 0.01);
      vec3 mid  = vec3(1.00, 0.36, 0.03);
      vec3 hot  = vec3(1.00, 0.94, 0.52);
      vec3 col = mix(deep, mid, smoothstep(0.14, 0.58, heat));
      col = mix(col, hot, smoothstep(0.55, 1.04, heat));
      float a = smoothstep(1.0, 0.14, r) * (0.88 + uBurst * 0.12);
      gl_FragColor = vec4(col * (1.05 + uBurst * 0.65), a);
    }
  `;

  // ================================================================
  // 4. ГЛАВНЫЙ СКУЛЬПТУРНЫЙ КОНСТРУКТОР БАШНИ ДРАКОНА
  // ================================================================
  function build(THREE, parentGroup, sharedTex, eng) {
    const aniso = (eng && eng.renderer && eng.renderer.capabilities)
      ? Math.min(16, eng.renderer.capabilities.getMaxAnisotropy() || 8) : 8;
    const dt = getDragonTextures(THREE, aniso);
    const ownedMats = [];
    const trackM = m => { ownedMats.push(m); return m; };

    // Вся крепость-башня сидит чуть глубже (-3.55), чтобы арка выходила ровно на северный край лотка (-2.25)
    const towerGrp = new THREE.Group();
    towerGrp.position.set(0, 0, -3.55);
    parentGroup.add(towerGrp);

    // --- МАТЕРИАЛЫ (Высокий контраст: холодный тёмный сланец крепости vs багрово-бронзовый дракон!) ---
    const stoneMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.stoneMap, bumpMap: dt.stoneBump, bumpScale: 0.055,
      emissive: new THREE.Color('#ffffff'), emissiveMap: dt.stoneEm, emissiveIntensity: 0.65,
      color: 0xcbd4e0, roughness: 0.68, metalness: 0.16, clearcoat: 0.14
    }));
    const darkIronMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x383a44, roughness: 0.32, metalness: 0.86
    }));
    const goldBronzeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xc99446, emissive: 0x5c2408, emissiveIntensity: 0.18, roughness: 0.24, metalness: 0.90
    }));
    const dragonBodyMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.scaleMap, bumpMap: dt.scaleBump, bumpScale: 0.058,
      emissive: new THREE.Color('#ff5e14'), emissiveMap: dt.scaleEm, emissiveIntensity: 0.52,
      color: 0xffffff, roughness: 0.34, metalness: 0.28, clearcoat: 0.42, clearcoatRoughness: 0.24
    }));
    const dragonHeadMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.headScaleMap, bumpMap: dt.headScaleBump, bumpScale: 0.048,
      color: 0xffe4d8, emissive: 0x450d06, emissiveIntensity: 0.26,
      roughness: 0.30, metalness: 0.30, clearcoat: 0.46, clearcoatRoughness: 0.22
    }));
    const bellyPlateMat = trackM(new THREE.MeshPhysicalMaterial({
      color: 0xb6864c, emissive: 0x521d08, emissiveIntensity: 0.24,
      roughness: 0.40, metalness: 0.42, clearcoat: 0.25
    }));
    const hornMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.hornMap, bumpMap: dt.hornBump, bumpScale: 0.048,
      color: 0xffffff, roughness: 0.36, metalness: 0.22
    }));
    const wingMemMat = trackM(new THREE.MeshPhysicalMaterial({
      map: dt.wingMap, emissiveMap: dt.wingEm, emissive: new THREE.Color('#ff6a18'),
      emissiveIntensity: 0.72, alphaTest: 0.32,
      roughness: 0.46, metalness: 0.08, clearcoat: 0.22, side: THREE.DoubleSide
    }));
    const fangMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xf7efe0, roughness: 0.20, metalness: 0.08
    }));
    const eyeMat = trackM(new THREE.MeshStandardMaterial({
      map: dt.eyeMap, emissiveMap: dt.eyeMap,
      emissive: new THREE.Color('#ffbe2e'), emissiveIntensity: 1.55, roughness: 0.06
    }));
    const lavaMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xff7818, emissive: 0xff4200, emissiveIntensity: 1.75, roughness: 0.14
    }));
    const fireMat = trackM(new THREE.ShaderMaterial({
      vertexShader: FIRE_VERT,
      fragmentShader: FORGE_FIRE_FRAG,
      customProgramCacheKey: () => 'dfx_drg_v2_fire',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const cavernMat = trackM(new THREE.MeshBasicMaterial({ color: 0x0e0302 }));

    // ================================================================
    // A) ГОТИЧЕСКИЙ КАМЕННЫЙ ДОНЖОН, БОКОВЫЕ БАШЕНКИ И ШИРОКИЙ КАМЕННЫЙ СВОД-ВОРОТА
    // ================================================================
    // Ступенчатый цоколь башни
    const plinth1 = new THREE.Mesh(getSharedGeom('d2_pl1', () => new THREE.CylinderGeometry(1.52, 1.66, 0.42, 8)), stoneMat);
    plinth1.position.set(0, 0.21, 0); plinth1.receiveShadow = true;
    towerGrp.add(plinth1);

    // Основной сужающийся восьмигранный донжон (верх ровно на y=3.20 — воронка для кубов!)
    const keepShaft = new THREE.Mesh(getSharedGeom('d2_shaft', () => new THREE.CylinderGeometry(1.12, 1.44, 2.86, 8)), stoneMat);
    keepShaft.position.set(0, 1.78, 0);
    keepShaft.castShadow = true; keepShaft.receiveShadow = true;
    towerGrp.add(keepShaft);

    // Кованые бронзово-железные обручи крепости
    const bandG = getSharedGeom('d2_band', () => new THREE.TorusGeometry(1.28, 0.055, 8, 8));
    [0.95, 2.15, 2.98].forEach((by, bi) => {
      const bm = new THREE.Mesh(bandG, bi === 2 ? goldBronzeMat : darkIronMat);
      bm.rotation.x = Math.PI / 2; bm.rotation.z = Math.PI / 8;
      bm.scale.setScalar(1.04 - bi * 0.08);
      bm.position.set(0, by, 0);
      towerGrp.add(bm);
    });

    // Верхняя открытая корона-горнило (диаметр ~1.90 — кубы падают ровно в этот пылающий колодец!)
    const rimRing = new THREE.Mesh(getSharedGeom('d2_rim', () => new THREE.TorusGeometry(1.06, 0.14, 10, 16)), stoneMat);
    rimRing.rotation.x = Math.PI / 2; rimRing.position.set(0, 3.22, 0);
    towerGrp.add(rimRing);

    const topDark = new THREE.Mesh(getSharedGeom('d2_top_dk', () => new THREE.CircleGeometry(0.96, 20)), cavernMat);
    topDark.rotation.x = -Math.PI / 2; topDark.position.set(0, 3.06, 0);
    const topFire = new THREE.Mesh(getSharedGeom('d2_top_fr', () => new THREE.CircleGeometry(0.94, 24)), fireMat);
    topFire.rotation.x = -Math.PI / 2; topFire.position.set(0, 3.12, 0);
    towerGrp.add(topDark, topFire);

    // 8 резных готических зубцов вокруг верхней воронки
    const merlonG = getSharedGeom('d2_merlon', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.18, 0); sh.lineTo(0.18, 0); sh.lineTo(0.15, 0.34); sh.lineTo(0, 0.48); sh.lineTo(-0.15, 0.34); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
      g.translate(0, 0, -0.11);
      return g;
    });
    for (let m = 0; m < 8; m++) {
      const a = (Math.PI * 2 * m) / 8 + Math.PI / 8;
      const ml = new THREE.Mesh(merlonG, stoneMat);
      ml.position.set(Math.cos(a) * 1.12, 3.20, Math.sin(a) * 1.12);
      ml.rotation.y = -a + Math.PI / 2;
      towerGrp.add(ml);
    }

    // Две боковые сторожевые мини-башенки с острыми готическими шпилями и светящимися бойницами
    const turretG = getSharedGeom('d2_turret', () => new THREE.CylinderGeometry(0.36, 0.44, 2.35, 8));
    const roofG = getSharedGeom('d2_roof', () => new THREE.ConeGeometry(0.46, 0.88, 8));
    const slitG = getSharedGeom('d2_slit', () => new THREE.BoxGeometry(0.08, 0.62, 0.08));
    [-1, 1].forEach(side => {
      const tPos = [side * 1.38, 1.18, -0.18];
      const tur = new THREE.Mesh(turretG, stoneMat);
      tur.position.set(tPos[0], tPos[1], tPos[2]);
      tur.castShadow = true; tur.receiveShadow = true;
      const rf = new THREE.Mesh(roofG, darkIronMat);
      rf.position.set(tPos[0], 2.78, tPos[2]);
      const sl = new THREE.Mesh(slitG, lavaMat);
      sl.position.set(tPos[0] + side * 0.04, 1.48, tPos[2] + 0.39);
      towerGrp.add(tur, rf, sl);
    });

    // --- ШИРОКИЙ КАМЕННЫЙ ПОРТАЛ-ВОРОТА ВЫЛЕТА КУБОВ (100% ЧИСТЫЙ ПРОЁМ x ∈ [-0.84, +0.84], y ∈ [0.10, 1.56]!) ---
    const pillarG = getSharedGeom('d2_pillar', () => new THREE.BoxGeometry(0.42, 1.52, 0.96));
    const capG = getSharedGeom('d2_pcap', () => new THREE.BoxGeometry(0.52, 0.16, 1.06));
    [-1, 1].forEach(side => {
      const pil = new THREE.Mesh(pillarG, stoneMat);
      pil.position.set(side * 1.04, 0.76, 0.92);
      pil.castShadow = true; pil.receiveShadow = true;
      const cap = new THREE.Mesh(capG, stoneMat);
      cap.position.set(side * 1.04, 1.54, 0.92);
      const baseP = new THREE.Mesh(capG, darkIronMat);
      baseP.position.set(side * 1.04, 0.08, 0.92);
      towerGrp.add(pil, cap, baseP);
    });

    // 11 отдельных бевелированных клиновидных камней (вуссуаров) образуют настоящий готический свод!
    const voussoirG = getSharedGeom('d2_voussoir', () => createArchVoussoirGeo(THREE));
    const archR = 0.92;
    for (let v = 0; v <= 10; v++) {
      const a = Math.PI - (v / 10) * Math.PI; // от PI (лево) до 0 (право)
      const vs = new THREE.Mesh(voussoirG, v === 5 ? goldBronzeMat : stoneMat);
      vs.position.set(Math.cos(a) * archR, 0.86 + Math.sin(a) * 0.78, 1.18);
      vs.rotation.z = a - Math.PI / 2;
      if (v === 5) vs.scale.set(1.18, 1.24, 1.14); // Замковый камень по центру свода!
      vs.castShadow = true;
      towerGrp.add(vs);
    }

    // Глубокий тёмный каменный туннель + наклонный спуск-жёлоб + GLSL-завеса огня в глубине (z = +0.58 -> world -2.97!)
    const tunnelVaultG = getSharedGeom('d2_vault', () => new THREE.CylinderGeometry(0.88, 0.88, 0.96, 16, 1, true, -Math.PI * 0.5, Math.PI));
    const tunnelVault = new THREE.Mesh(tunnelVaultG, cavernMat);
    tunnelVault.rotation.x = Math.PI / 2;
    tunnelVault.position.set(0, 0.82, 0.76);
    towerGrp.add(tunnelVault);

    const exitFire = new THREE.Mesh(getSharedGeom('d2_exit_fr', () => new THREE.CircleGeometry(0.84, 24)), fireMat);
    exitFire.position.set(0, 0.86, 0.64);
    towerGrp.add(exitFire);

    // Наклонный обсидиановый жёлоб с раскалёнными бортиками (y=0.66 у входа -> y=0.06 на выходе z=+1.35)
    const rampG = getSharedGeom('d2_ramp', () => new THREE.BoxGeometry(1.64, 0.14, 1.06));
    const ramp = new THREE.Mesh(rampG, stoneMat);
    ramp.position.set(0, 0.28, 0.92);
    ramp.rotation.x = 0.44;
    ramp.receiveShadow = true;
    towerGrp.add(ramp);

    // Светящиеся канавки лавы по бокам жёлоба
    const lavaRailG = getSharedGeom('d2_lrail', () => new THREE.BoxGeometry(0.08, 0.08, 0.98));
    [-0.78, 0.78].forEach(lx => {
      const lr = new THREE.Mesh(lavaRailG, lavaMat);
      lr.position.set(lx, 0.36, 0.94);
      lr.rotation.x = 0.44;
      towerGrp.add(lr);
    });

    // ================================================================
    // B) ПОЛНОЦЕННЫЙ СКУЛЬПТУРНЫЙ ДРАКОН, ОБВИВАЮЩИЙ БАШНЮ!
    // ================================================================
    const dragonGrp = new THREE.Group();
    towerGrp.add(dragonGrp);

    // 1) Обвивающее мощное тело, шея и хвост дракона (плавная спираль 290° вокруг башни!)
    const bodyData = getSharedGeom('d2_drg_body_v2', () => {
      const pts = [
        new THREE.Vector3( 1.28, 0.16,  0.96), // кончик хвоста на земле справа спереди
        new THREE.Vector3( 1.62, 0.36,  0.18), // огибает правый бок
        new THREE.Vector3( 1.48, 0.68, -0.96), // заходит за спину башни
        new THREE.Vector3( 0.28, 1.06, -1.46), // обвивает тыл
        new THREE.Vector3(-1.32, 1.42, -0.92), // поднимается по левой стене
        new THREE.Vector3(-1.46, 1.76,  0.12), // мощное туловище слева
        new THREE.Vector3(-0.92, 2.08,  0.76), // грудная клетка над сводом
        new THREE.Vector3( 0.00, 2.26,  0.66), // плечевой пояс по центру башни
        new THREE.Vector3( 0.00, 2.66,  0.84), // изгиб шеи вверх
        new THREE.Vector3( 0.00, 2.58,  1.24)  // основание черепа, нависшего над воротами!
      ];
      return createSculptedTube(THREE, pts, 64, 0.38, 14, (u) => {
        // Хвост тонкий -> мощное туловище (u=0.55..0.78) -> изящная мускулистая шея (u=0.8..1.0)
        if (u < 0.35) return 0.14 + Math.pow(u / 0.35, 0.85) * 0.68;
        if (u < 0.78) return 0.82 + Math.sin(((u - 0.35) / 0.43) * Math.PI) * 0.28;
        return 0.84 - ((u - 0.78) / 0.22) * 0.28;
      });
    });
    const bodyMesh = new THREE.Mesh(bodyData.geom, dragonBodyMat);
    bodyMesh.castShadow = true; bodyMesh.receiveShadow = true;
    dragonGrp.add(bodyMesh);

    // 26 скульптурных спинных пластин-шипов строго по внешней нормали вдоль всего тела, шеи и хвоста!
    const dorsalG = getSharedGeom('d2_dorsal_fin', () => createDorsalFinGeo(THREE));
    for (let k = 0; k < 26; k++) {
      const u = 0.06 + (k / 25) * 0.89;
      const pt = bodyData.curve.getPoint(u);
      const tan = bodyData.curve.getTangent(u).normalize();
      // Наружный вектор от оси башни + вверх
      const out = new THREE.Vector3(pt.x, 0.55, pt.z).normalize();
      const rad = 0.38 * (u < 0.35 ? (0.14 + Math.pow(u / 0.35, 0.85) * 0.68) : (u < 0.78 ? 0.96 : 0.70));
      const fin = new THREE.Mesh(dorsalG, k % 2 === 0 ? hornMat : goldBronzeMat);
      fin.position.copy(pt).addScaledVector(out, rad * 0.86);
      const mLook = new THREE.Matrix4().lookAt(fin.position, fin.position.clone().add(tan), out);
      fin.quaternion.setFromRotationMatrix(mLook);
      fin.rotateY(Math.PI / 2);
      const sc = 0.48 + Math.sin(u * Math.PI) * 0.72;
      fin.scale.set(sc, sc * 1.15, sc);
      dragonGrp.add(fin);
    }

    // Бронированные нагрудные пластины под шеей дракона (золотисто-бронзовые рёбра)
    const chestPlateG = getSharedGeom('d2_chest_pl', () => new THREE.TorusGeometry(0.28, 0.072, 6, 12, Math.PI));
    for (let c = 0; c < 5; c++) {
      const u = 0.74 + c * 0.055;
      const pt = bodyData.curve.getPoint(u);
      const pl = new THREE.Mesh(chestPlateG, bellyPlateMat);
      pl.position.set(pt.x, pt.y - 0.14, pt.z + 0.10);
      pl.rotation.set(0.75, 0, Math.PI);
      pl.scale.setScalar(1.05 - c * 0.09);
      dragonGrp.add(pl);
    }

    // Костяной наконечник-пика на кончике хвоста
    const tailTipG = getSharedGeom('d2_tail_tip', () => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.quadraticCurveTo(0.18, 0.14, 0, 0.48); sh.quadraticCurveTo(-0.18, 0.14, 0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 1 });
      g.translate(0, 0, -0.02);
      return g;
    });
    const tailTip = new THREE.Mesh(tailTipG, hornMat);
    tailTip.position.set(1.26, 0.14, 0.98);
    tailTip.rotation.set(Math.PI * 0.42, 0.35, -0.2);
    dragonGrp.add(tailTip);

    // 2) ДВЕ МУСКУЛИСТЫЕ ЛАПЫ С 4-КОГТИСТЫМИ КИСТЯМИ, ХВАТАЮЩИМИ СТОЛБЫ ВОРОТ!
    const armGeom = getSharedGeom('d2_arm_tube', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.42, 2.18, 0.56),
      new THREE.Vector3(0.96, 1.98, 0.78),
      new THREE.Vector3(1.16, 1.72, 1.02),
      new THREE.Vector3(1.04, 1.56, 1.18)
    ], 18, 0.18, 10, u => 0.96 - u * 0.34).geom);
    const clawG = getSharedGeom('d2_claw', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.08, 0.16),
      new THREE.Vector3(0, -0.24, 0.22)
    ], 10, 0.042, 6, u => Math.max(0.08, 1.0 - u * 0.92)).geom);

    [-1, 1].forEach(side => {
      const aWrap = new THREE.Group();
      aWrap.scale.set(side, 1, 1);
      const arm = new THREE.Mesh(armGeom, dragonBodyMat);
      arm.castShadow = true;
      aWrap.add(arm);
      // 4 изогнутых когтя, впивающихся в каменный карниз арки
      [-0.14, -0.04, 0.07, 0.17].forEach((cx, ci) => {
        const cl = new THREE.Mesh(clawG, hornMat);
        cl.position.set(1.02 + cx, 1.56, 1.18 + (ci === 1 || ci === 2 ? 0.06 : 0.0));
        cl.rotation.y = cx * 1.4;
        aWrap.add(cl);
      });
      dragonGrp.add(aWrap);
    });

    // ================================================================
    // C) СКУЛЬПТУРНАЯ АНАТОМИЧЕСКАЯ ГОЛОВА ДРАКОНА (ГЛАДКАЯ, РЫЧАЩАЯ, ВЫРАЗИТЕЛЬНАЯ!)
    // ================================================================
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.54, 1.24);
    headPivot.rotation.x = 0.24; // хищный наклон взгляда вниз на лоток!
    dragonGrp.add(headPivot);

    // Верхний череп и вытянутая резная морда (12 плавных анатомических сечений, 20 радиальных сегментов!)
    const upperSkullG = getSharedGeom('d2_head_upper', () => createSmoothAnatomicLoft(THREE, [
      { z: -0.42, cy: 0.16, rx: 0.44, ry: 0.36, crest: 0.22, crestLift: 0.08, botFlat: 0.36 },
      { z: -0.18, cy: 0.22, rx: 0.56, ry: 0.42, crest: 0.28, crestLift: 0.14, cheekFlare: 0.18, botFlat: 0.44 },
      { z:  0.08, cy: 0.20, rx: 0.54, ry: 0.38, crest: 0.32, crestLift: 0.12, cheekFlare: 0.16, botFlat: 0.52 },
      { z:  0.34, cy: 0.15, rx: 0.40, ry: 0.28, crest: 0.34, crestLift: 0.08, botFlat: 0.62 },
      { z:  0.62, cy: 0.11, rx: 0.31, ry: 0.22, crest: 0.32, crestLift: 0.06, botFlat: 0.68 },
      { z:  0.88, cy: 0.10, rx: 0.27, ry: 0.19, crest: 0.24, crestLift: 0.08, botFlat: 0.72 },
      { z:  1.08, cy: 0.08, rx: 0.22, ry: 0.15, crest: 0.16, crestLift: 0.04, botFlat: 0.76 },
      { z:  1.22, cy: 0.04, rx: 0.10, ry: 0.08, crest: 0.08, botFlat: 0.70 },
      { z:  1.28, cy: 0.02, rx: 0.02, ry: 0.02, crest: 0.0,  botFlat: 0.0  }
    ], 20));
    const upperSkull = new THREE.Mesh(upperSkullG, dragonHeadMat);
    upperSkull.castShadow = true; upperSkull.receiveShadow = true;
    headPivot.add(upperSkull);

    // Носовой костяной гребень (6 острых пластин по переносице)
    for (let np = 0; np < 6; np++) {
      const pl = new THREE.Mesh(dorsalG, hornMat);
      pl.position.set(0, 0.44 - np * 0.048, -0.16 + np * 0.21);
      pl.rotation.set(0.32, Math.PI / 2, 0);
      pl.scale.setScalar(0.66 - np * 0.07);
      headPivot.add(pl);
    }

    // Выразительные надбровные дуги, веки, пылающие золотые глаза и ноздри с жаром
    const browG = getSharedGeom('d2_brow', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.24, 0.28, 0.42),
      new THREE.Vector3(0.42, 0.39, 0.18),
      new THREE.Vector3(0.56, 0.44, -0.14)
    ], 14, 0.078, 8, u => 0.62 + Math.sin(u * Math.PI) * 0.48).geom);
    const eyeG = getSharedGeom('d2_eye', () => new THREE.SphereGeometry(0.105, 16, 12));
    const nostrilG = getSharedGeom('d2_nostril', () => new THREE.TorusGeometry(0.058, 0.024, 6, 12));
    const nostrilEmberG = getSharedGeom('d2_nember', () => new THREE.SphereGeometry(0.044, 8, 6));

    // 4 больших рога + 4 скуловых шипа (идеальный силуэт королевского дракона!)
    const mainHornG = getSharedGeom('d2_horn_main', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.32, 0.42, -0.12),
      new THREE.Vector3(0.64, 0.72, -0.48),
      new THREE.Vector3(0.88, 1.08, -0.92),
      new THREE.Vector3(0.74, 1.44, -1.24)
    ], 28, 0.115, 10, u => Math.max(0.05, Math.pow(1.0 - u, 0.92) * (1.0 + 0.11 * Math.sin(u * 44.0)))).geom);

    const subHornG = getSharedGeom('d2_horn_sub', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.46, 0.24, -0.16),
      new THREE.Vector3(0.76, 0.34, -0.46),
      new THREE.Vector3(0.96, 0.52, -0.78)
    ], 16, 0.068, 8, u => Math.max(0.07, (1.0 - u * 0.90) * (1.0 + 0.08 * Math.sin(u * 26.0)))).geom);

    const cheekSpikeG = getSharedGeom('d2_cheek_sp', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.48, 0.06, -0.10),
      new THREE.Vector3(0.72, -0.02, -0.30),
      new THREE.Vector3(0.84, -0.06, -0.52)
    ], 12, 0.056, 7, u => Math.max(0.08, 1.0 - u * 0.90)).geom);

    [-1, 1].forEach(side => {
      const sWrap = new THREE.Group();
      sWrap.scale.set(side, 1, 1);
      sWrap.add(new THREE.Mesh(browG, hornMat));
      const mh = new THREE.Mesh(mainHornG, hornMat); mh.castShadow = true;
      sWrap.add(mh, new THREE.Mesh(subHornG, hornMat), new THREE.Mesh(cheekSpikeG, hornMat));

      const eye = new THREE.Mesh(eyeG, eyeMat);
      eye.position.set(0.42, 0.25, 0.16);
      eye.rotation.y = 0.85;
      eye.scale.set(0.82, 0.78, 1.08);
      sWrap.add(eye);

      const nos = new THREE.Mesh(nostrilG, dragonHeadMat);
      nos.position.set(0.17, 0.16, 0.98);
      nos.rotation.set(-0.35, 0.45, 0);
      const nEmb = new THREE.Mesh(nostrilEmberG, lavaMat);
      nEmb.position.set(0.16, 0.15, 0.96);
      sWrap.add(nos, nEmb);

      headPivot.add(sWrap);
    });

    // Верхние острые изогнутые клыки (2 длинных главных + 6 боковых)
    const fangG = getSharedGeom('d2_fang', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.09, 0.015),
      new THREE.Vector3(0, -0.18, -0.018)
    ], 8, 0.032, 6, u => Math.max(0.06, 1.0 - u * 0.94)).geom);

    [
      { x: 0.21, z: 0.92, sc: 1.15 }, { x: 0.27, z: 0.66, sc: 0.88 },
      { x: 0.32, z: 0.40, sc: 0.74 }, { x: 0.11, z: 1.08, sc: 0.76 }
    ].forEach(f => {
      [-1, 1].forEach(side => {
        const fg = new THREE.Mesh(fangG, fangMat);
        fg.position.set(side * f.x, 0.02, f.z);
        fg.scale.setScalar(f.sc);
        headPivot.add(fg);
      });
    });

    // Подвижная нижняя челюсть (рычит и шире раскрывается при вылете кубов!)
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, -0.02, 0.04);
    jawPivot.rotation.x = 0.36; // постоянно рычит с открытой огненной пастью!
    headPivot.add(jawPivot);

    const lowerJawG = getSharedGeom('d2_jaw_low', () => createSmoothAnatomicLoft(THREE, [
      { z: -0.12, cy: -0.08, rx: 0.42, ry: 0.18, botFlat: 0.18 },
      { z:  0.22, cy: -0.10, rx: 0.36, ry: 0.15, botFlat: 0.22 },
      { z:  0.56, cy: -0.09, rx: 0.28, ry: 0.13, botFlat: 0.24 },
      { z:  0.88, cy: -0.07, rx: 0.20, ry: 0.11, botFlat: 0.20 },
      { z:  1.08, cy: -0.05, rx: 0.11, ry: 0.08, botFlat: 0.12 },
      { z:  1.15, cy: -0.04, rx: 0.02, ry: 0.02 }
    ], 16));
    const lowerJaw = new THREE.Mesh(lowerJawG, bellyPlateMat);
    jawPivot.add(lowerJaw);

    // Пылающая глотка и раздвоенный язык внутри пасти
    const mouthGlow = new THREE.Mesh(getSharedGeom('d2_mglow', () => new THREE.SphereGeometry(0.24, 12, 10)), lavaMat);
    mouthGlow.scale.set(1.15, 0.55, 1.65);
    mouthGlow.position.set(0, 0.02, 0.42);
    jawPivot.add(mouthGlow);

    const chinSpike = new THREE.Mesh(fangG, hornMat);
    chinSpike.position.set(0, -0.16, 0.88);
    chinSpike.rotation.x = 0.65;
    chinSpike.scale.set(1.4, 1.35, 1.4);
    jawPivot.add(chinSpike);

    // Нижние клыки
    [{ x: 0.18, z: 0.84, sc: 0.92 }, { x: 0.25, z: 0.56, sc: 0.74 }, { x: 0.30, z: 0.30, sc: 0.62 }].forEach(f => {
      [-1, 1].forEach(side => {
        const lf = new THREE.Mesh(fangG, fangMat);
        lf.position.set(side * f.x, -0.02, f.z);
        lf.rotation.x = Math.PI;
        lf.scale.setScalar(f.sc);
        jawPivot.add(lf);
      });
    });

    // ================================================================
    // D) ВЕЛИЧЕСТВЕННЫЕ РАСКРЫТЫЕ 3D-КРЫЛЬЯ ДРАКОНА (С РВАНЫМИ КРАЯМИ И ОГНЕННЫМИ ВЕНАМИ!)
    // ================================================================
    const wingData = getSharedGeom('d2_wings_v2', () => {
      const cShoulder = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0,  0.00,  0.00),
        new THREE.Vector3(0.65, 0.68, -0.28),
        new THREE.Vector3(1.52, 1.46, -0.22),
        new THREE.Vector3(2.26, 1.72,  0.08) // запястный сустав
      ]);
      const cF1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.26, 1.72,  0.08),
        new THREE.Vector3(2.78, 1.36,  0.18),
        new THREE.Vector3(3.04, 0.56,  0.34)
      ]);
      const cF2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.26, 1.72,  0.08),
        new THREE.Vector3(2.42, 0.88, -0.04),
        new THREE.Vector3(2.46, -0.22, 0.12)
      ]);
      const cF3 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.26, 1.72,  0.08),
        new THREE.Vector3(1.88, 0.58, -0.18),
        new THREE.Vector3(1.68, -0.62, -0.08)
      ]);
      const cF4 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.52, 1.46, -0.22),
        new THREE.Vector3(1.18, 0.36, -0.30),
        new THREE.Vector3(0.98, -0.84, -0.24)
      ]);
      const cRoot = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0,  0.00,  0.00),
        new THREE.Vector3(0.24, -0.44, -0.26),
        new THREE.Vector3(0.30, -0.96, -0.28)
      ]);
      const mkSpar = (crv, rad) => createSculptedTube(THREE, crv.getPoints(8), 18, rad, 8, u => Math.max(0.18, 1.0 - u * 0.78)).geom;
      const thumbClawG = createSculptedTube(THREE, [
        new THREE.Vector3(2.22, 1.70, 0.08),
        new THREE.Vector3(2.38, 1.98, 0.24),
        new THREE.Vector3(2.30, 2.20, 0.36)
      ], 10, 0.068, 7, u => Math.max(0.08, 1.0 - u * 0.90)).geom;

      return {
        armG: mkSpar(cShoulder, 0.125),
        f1G: mkSpar(cF1, 0.072),
        f2G: mkSpar(cF2, 0.064),
        f3G: mkSpar(cF3, 0.058),
        f4G: mkSpar(cF4, 0.052),
        thumbG: thumbClawG,
        memG: createWingMembraneGeo(THREE, [cF1, cF2, cF3, cF4, cRoot], 12, 6, 0.28)
      };
    });

    const wingPivots = [];
    [-1, 1].forEach(side => {
      const piv = new THREE.Group();
      piv.position.set(side * 0.62, 2.12, -0.22);
      const inner = new THREE.Group();
      inner.scale.set(side * 0.88, 0.88, 0.88);

      const mArm = new THREE.Mesh(wingData.armG, dragonBodyMat); mArm.castShadow = true;
      const mF1 = new THREE.Mesh(wingData.f1G, hornMat);
      const mF2 = new THREE.Mesh(wingData.f2G, hornMat);
      const mF3 = new THREE.Mesh(wingData.f3G, hornMat);
      const mF4 = new THREE.Mesh(wingData.f4G, hornMat);
      const mTh = new THREE.Mesh(wingData.thumbG, hornMat);
      const mMem = new THREE.Mesh(wingData.memG, wingMemMat); mMem.castShadow = true;
      inner.add(mArm, mF1, mF2, mF3, mF4, mTh, mMem);
      piv.add(inner);
      piv.rotation.y = -side * 0.30;
      dragonGrp.add(piv);
      wingPivots.push({ piv, side, baseRotY: -side * 0.30 });
    });

    // --- АНИМАЦИЯ (Живое дыхание, рык при вылете кубов, дрожь башни при ударах внутри!) ---
    const update = (dtSec, elapsed, burstK, accentLight, tremorK) => {
      const b = burstK || 0;
      const tr = tremorK || 0;
      fireMat.uniforms.uTime.value = elapsed;
      fireMat.uniforms.uBurst.value = b;

      const pulse = 0.88 + Math.sin(elapsed * 4.4) * 0.14 + Math.sin(elapsed * 10.2) * 0.06 + b * 1.15;
      lavaMat.emissiveIntensity = 1.55 * pulse;
      eyeMat.emissiveIntensity = 1.40 + Math.sin(elapsed * 3.1) * 0.24 + b * 1.05;
      wingMemMat.emissiveIntensity = 0.62 + Math.sin(elapsed * 2.4) * 0.14 + b * 0.72;
      dragonBodyMat.emissiveIntensity = 0.44 + Math.sin(elapsed * 2.8) * 0.10 + b * 0.48;

      // Дыхание и грозный рык головы при вылете куба!
      headPivot.rotation.x = 0.24 - Math.sin(elapsed * 1.8) * 0.03 - b * 0.16;
      headPivot.rotation.y = Math.sin(elapsed * 0.9) * 0.045;
      jawPivot.rotation.x = 0.36 + Math.sin(elapsed * 2.2) * 0.035 + b * 0.26;

      // Размах крыльев при вылете
      for (let i = 0; i < wingPivots.length; i++) {
        const wp = wingPivots[i];
        wp.piv.rotation.y = wp.baseRotY - wp.side * (Math.sin(elapsed * 1.8) * 0.045 + b * 0.24);
        wp.piv.rotation.z = wp.side * (Math.sin(elapsed * 1.8) * 0.02 + b * 0.08);
      }

      // Физическая отдача башни, когда кубы громыхают внутри!
      if (tr > 0.005) {
        towerGrp.position.x = Math.sin(elapsed * 68.0) * 0.048 * tr;
        towerGrp.position.y = Math.abs(Math.cos(elapsed * 54.0)) * 0.032 * tr;
      } else {
        towerGrp.position.x = 0;
        towerGrp.position.y = 0;
      }

      if (accentLight) accentLight.intensity = 1.60 * pulse;
    };

    const dispose = () => {
      ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} });
    };

    return { update, dispose };
  }

  window.__DICE_TOWER_DRAGON_V2 = { version: '2.0', build };
})();
