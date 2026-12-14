// ================================================================
// 🐙 dice_tower_cthulhu.js v2.0 — Коллекционная 3D-Башня «Идол Ктулху Р'льеха»
// • Полная переработка с нуля: неевклидов ступенчатый зиккурат Р'льеха с
//   резными руническими воротами, кованой патинированной бронзой, GLSL-вихрем
//   Бездны и полноценной скульптурой Великого Ктулху!
// • Анатомия Ктулху: гладкий многодольчатый осьминожий череп (40×28),
//   6 светящихся глаз в мясистых веках, 14 асимметричных щупалец бороды,
//   мускулистые плечи с перепончатыми когтистыми руками на столбах портала,
//   рваные древние крылья с биолюминесцентными венами и 8 массивных щупалец
//   Кракена с двойным рядом вогнутых присосок, посаженных строго по Френе-нормали!
// • Широкий открытый портальный жёлоб (1.68×1.55) без клиппинга кубов!
// ================================================================
(function INIT_DICE_TOWER_CTHULHU_V2() {
  if (window.__DICE_TOWER_CTHULHU_V2) return;

  const TEX_CACHE = {};
  const GEOM_CACHE = {};

  function makeRng(seedStr) {
    let s = 19349663;
    const str = String(seedStr || 'cth2');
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
  // 1. ВЫСОКОДЕТАЛИЗИРОВАННЫЕ PBR-ТЕКСТУРЫ (МОКРАЯ КОЖА, КРЫЛЬЯ, БАЗАЛЬТ Р'ЛЬЕХА, ГЛАЗ)
  // ================================================================
  function getCthulhuTextures(THREE, aniso) {
    if (TEX_CACHE._all) return TEX_CACHE._all;
    const rnd = makeRng('cthulhu_pbr_v2');

    // --- A) ОРГАНИЧЕСКАЯ МОКРАЯ КОЖА ГЛУБИН (Никаких кирпичей! Пятнистый морской нефрит + вены + поры) ---
    const skCol = document.createElement('canvas'); skCol.width = 512; skCol.height = 512;
    const sc = skCol.getContext('2d');
    const skBmp = document.createElement('canvas'); skBmp.width = 512; skBmp.height = 512;
    const sb = skBmp.getContext('2d');
    const skEm = document.createElement('canvas'); skEm.width = 512; skEm.height = 512;
    const se = skEm.getContext('2d');

    const bg = sc.createLinearGradient(0, 0, 512, 512);
    bg.addColorStop(0, '#0f4442');
    bg.addColorStop(0.5, '#165a52');
    bg.addColorStop(1, '#0b2d3b');
    sc.fillStyle = bg; sc.fillRect(0, 0, 512, 512);
    sb.fillStyle = '#808080'; sb.fillRect(0, 0, 512, 512);
    se.fillStyle = '#000000'; se.fillRect(0, 0, 512, 512);

    // Пятнистая глубоководная окраска (морской нефрит, тёмный индиго, бледная морская пена)
    for (let i = 0; i < 64; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = 18 + rnd() * 54;
      const mg = sc.createRadialGradient(x, y, 2, x, y, r);
      if (i % 3 === 0) {
        mg.addColorStop(0, 'rgba(52,188,164,0.28)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (i % 3 === 1) {
        mg.addColorStop(0, 'rgba(18,24,62,0.36)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        mg.addColorStop(0, 'rgba(6,22,28,0.34)');
        mg.addColorStop(1, 'rgba(0,0,0,0)');
      }
      sc.fillStyle = mg; sc.beginPath(); sc.arc(x, y, r, 0, Math.PI * 2); sc.fill();
    }
    // Мягкие продольные мышечные складки и бугорки головоногого
    for (let k = 0; k < 44; k++) {
      const y0 = k * 12 + rnd() * 4;
      sc.strokeStyle = k % 2 === 0 ? 'rgba(110,242,216,0.11)' : 'rgba(4,16,20,0.22)';
      sc.lineWidth = 2.0 + rnd() * 2.2;
      sb.strokeStyle = k % 2 === 0 ? 'rgba(218,218,218,0.34)' : 'rgba(48,48,48,0.34)';
      sb.lineWidth = 2.4;
      sc.beginPath(); sb.beginPath();
      sc.moveTo(0, y0); sb.moveTo(0, y0);
      sc.bezierCurveTo(170, y0 + Math.sin(k) * 14, 340, y0 - Math.cos(k) * 14, 512, y0);
      sb.bezierCurveTo(170, y0 + Math.sin(k) * 14, 340, y0 - Math.cos(k) * 14, 512, y0);
      sc.stroke(); sb.stroke();
    }
    // Органические поры и рельефные кожные узелки
    for (let p = 0; p < 340; p++) {
      const px = rnd() * 512, py = rnd() * 512, pr = 1.4 + rnd() * 3.6;
      sc.fillStyle = p % 4 === 0 ? 'rgba(126,252,232,0.18)' : 'rgba(4,14,18,0.20)';
      sc.beginPath(); sc.arc(px, py, pr, 0, Math.PI * 2); sc.fill();
      sb.fillStyle = p % 2 === 0 ? 'rgba(235,235,235,0.28)' : 'rgba(32,32,32,0.28)';
      sb.beginPath(); sb.arc(px, py, pr * 1.1, 0, Math.PI * 2); sb.fill();
    }
    // Биолюминесцентные глубоководные пятнышки и вены (циан + аметист)
    for (let b = 0; b < 42; b++) {
      const bx = rnd() * 512, by = rnd() * 512, br = 2.5 + rnd() * 6.5;
      const isViol = b % 4 === 0;
      const eg = se.createRadialGradient(bx, by, 0.5, bx, by, br * 2.2);
      eg.addColorStop(0, isViol ? 'rgba(192,132,252,0.75)' : 'rgba(45,244,218,0.72)');
      eg.addColorStop(0.5, isViol ? 'rgba(126,34,206,0.25)' : 'rgba(14,148,136,0.24)');
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      se.fillStyle = eg; se.beginPath(); se.arc(bx, by, br * 2.2, 0, Math.PI * 2); se.fill();
    }

    // --- B) ДРЕВНИЕ РВАНЫЕ КРЫЛЬЯ КТУЛХУ (С биолюминесцентными прожилками и рваным альфа-краем!) ---
    const wCol = document.createElement('canvas'); wCol.width = 512; wCol.height = 512;
    const wc = wCol.getContext('2d');
    const wEm = document.createElement('canvas'); wEm.width = 512; wEm.height = 512;
    const we = wEm.getContext('2d');
    wc.clearRect(0, 0, 512, 512);
    we.fillStyle = '#000000'; we.fillRect(0, 0, 512, 512);

    wc.save();
    wc.beginPath();
    wc.moveTo(0, 0);
    wc.lineTo(488, 0);
    for (let y = 0; y <= 512; y += 16) {
      const notch = (y % 64 === 32) ? 42 : ((y % 32 === 16) ? 16 : 4);
      wc.lineTo(498 - notch + Math.sin(y * 0.08) * 12, y);
    }
    wc.lineTo(0, 512);
    wc.closePath();
    wc.clip();

    const wg = wc.createLinearGradient(0, 0, 512, 0);
    wg.addColorStop(0, '#09242b');
    wg.addColorStop(0.45, '#12464c');
    wg.addColorStop(0.78, '#261b4f');
    wg.addColorStop(1, '#0c1824');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 512);

    // Кожистые морщины и светящиеся бирюзово-фиолетовые жилы
    for (let v = 0; v < 14; v++) {
      let vx = 16 + rnd() * 48, vy = 22 + v * 35;
      const isV = v % 3 === 0;
      wc.strokeStyle = isV ? 'rgba(192,132,252,0.44)' : 'rgba(62,235,212,0.46)';
      wc.lineWidth = 2.6;
      we.strokeStyle = isV ? 'rgba(168,85,247,0.68)' : 'rgba(45,212,191,0.72)';
      we.lineWidth = 3.4;
      wc.beginPath(); we.beginPath();
      wc.moveTo(vx, vy); we.moveTo(vx, vy);
      for (let st = 0; st < 6; st++) {
        vx += 56 + rnd() * 34; vy += (rnd() - 0.5) * 34;
        wc.lineTo(vx, vy); we.lineTo(vx, vy);
      }
      wc.stroke(); we.stroke();
    }
    wc.restore();

    // --- C) ЗАТОПЛЕННЫЙ НЕЕВКЛИДОВ КАМЕНЬ Р'ЛЬЕХА (Тёмный сланец + морская патина + светящиеся глифы) ---
    const stCol = document.createElement('canvas'); stCol.width = 512; stCol.height = 512;
    const stc = stCol.getContext('2d');
    const stBmp = document.createElement('canvas'); stBmp.width = 512; stBmp.height = 512;
    const stb = stBmp.getContext('2d');
    const stEm = document.createElement('canvas'); stEm.width = 512; stEm.height = 512;
    const ste = stEm.getContext('2d');

    stc.fillStyle = '#0c1a22'; stc.fillRect(0, 0, 512, 512);
    stb.fillStyle = '#141414'; stb.fillRect(0, 0, 512, 512);
    ste.fillStyle = '#000000'; ste.fillRect(0, 0, 512, 512);

    const rows = 6, rH = 512 / rows;
    for (let r = 0; r < rows; r++) {
      const y0 = r * rH;
      const tilt = (r % 2 === 0 ? 7 : -7);
      const cols = 4, cW = 512 / cols;
      const off = (r % 2) * (cW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x0 = c * cW + off;
        const lum = 22 + Math.floor(rnd() * 18);
        stc.fillStyle = `rgb(${lum},${lum + 22},${lum + 28})`;
        stc.beginPath();
        stc.moveTo(x0 + 4, y0 + 4);
        stc.lineTo(x0 + cW - 4, y0 + 4 + tilt);
        stc.lineTo(x0 + cW - 6, y0 + rH - 4 + tilt);
        stc.lineTo(x0 + 6, y0 + rH - 4);
        stc.closePath();
        stc.fill();
        stc.strokeStyle = 'rgba(94,234,212,0.12)'; stc.lineWidth = 1.6; stc.stroke();

        stb.fillStyle = '#c4c4c4';
        stb.fillRect(x0 + 5, y0 + 5, cW - 10, rH - 10);

        // Резной светящийся глиф в центре каждого второго циклопического блока
        if ((r + c) % 2 === 0) {
          const gx = x0 + cW * 0.5, gy = y0 + rH * 0.5;
          const colG = (r + c) % 4 === 0 ? 'rgba(192,132,252,0.74)' : 'rgba(45,212,191,0.78)';
          const drawG = (ctx2, col, lw) => {
            ctx2.strokeStyle = col; ctx2.lineWidth = lw; ctx2.lineCap = 'round';
            ctx2.beginPath();
            ctx2.moveTo(gx, gy - 20); ctx2.lineTo(gx, gy + 20);
            ctx2.moveTo(gx - 12, gy - 8); ctx2.lineTo(gx, gy - 20); ctx2.lineTo(gx + 12, gy - 8);
            ctx2.moveTo(gx - 10, gy + 6); ctx2.lineTo(gx + 10, gy + 6);
            ctx2.stroke();
          };
          drawG(stc, colG, 2.2);
          drawG(ste, colG, 3.0);
          drawG(stb, '#101010', 4.5);
        }
      }
    }
    // Эрозия камня и водоросли
    for (let i = 0; i < 950; i++) {
      const px = rnd() * 512, py = rnd() * 512, sz = 1.5 + rnd() * 3.5;
      stc.fillStyle = i % 3 === 0 ? 'rgba(40,140,126,0.10)' : 'rgba(2,8,12,0.24)';
      stc.fillRect(px, py, sz, sz);
    }

    // --- D) ГИПНОТИЧЕСКИЙ ГЛАЗ КТУЛХУ ---
    const eyeCv = document.createElement('canvas'); eyeCv.width = 128; eyeCv.height = 128;
    const ec = eyeCv.getContext('2d');
    const eg = ec.createRadialGradient(64, 64, 5, 64, 64, 60);
    eg.addColorStop(0, '#f4fffc');
    eg.addColorStop(0.24, '#64ffea');
    eg.addColorStop(0.58, '#10b981');
    eg.addColorStop(0.84, '#6d28d9');
    eg.addColorStop(1, '#090314');
    ec.fillStyle = eg; ec.fillRect(0, 0, 128, 128);
    ec.save(); ec.translate(64, 64);
    for (let k = 0; k < 30; k++) {
      const a = (Math.PI * 2 * k) / 30;
      ec.strokeStyle = k % 3 === 0 ? 'rgba(232,121,249,0.34)' : 'rgba(200,255,248,0.32)';
      ec.lineWidth = 1.6;
      ec.beginPath(); ec.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); ec.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); ec.stroke();
    }
    ec.fillStyle = '#070210';
    ec.beginPath();
    ec.moveTo(0, -48); ec.quadraticCurveTo(14, 0, 0, 48); ec.quadraticCurveTo(-14, 0, 0, -48);
    ec.closePath(); ec.fill();
    ec.fillStyle = 'rgba(255,255,255,0.92)';
    ec.beginPath(); ec.ellipse(-15, -18, 9, 5, -0.4, 0, Math.PI * 2); ec.fill();
    ec.restore();

    const skinMap = makeTex(THREE, skCol, true, true, aniso); skinMap.repeat.set(2, 2);
    const skinBump = makeTex(THREE, skBmp, false, true, aniso); skinBump.repeat.set(2, 2);
    const skinEm = makeTex(THREE, skEm, true, true, aniso); skinEm.repeat.set(2, 2);

    const stoneMap = makeTex(THREE, stCol, true, true, aniso); stoneMap.repeat.set(2, 2);
    const stoneBump = makeTex(THREE, stBmp, false, true, aniso); stoneBump.repeat.set(2, 2);
    const stoneEm = makeTex(THREE, stEm, true, true, aniso); stoneEm.repeat.set(2, 2);

    const res = {
      skinMap, skinBump, skinEm,
      wingMap: makeTex(THREE, wCol, true, false, aniso),
      wingEm: makeTex(THREE, wEm, true, false, aniso),
      stoneMap, stoneBump, stoneEm,
      eyeMap: makeTex(THREE, eyeCv, true, false, 4)
    };
    TEX_CACHE._all = res;
    return res;
  }

  // ================================================================
  // 2. СКУЛЬПТУРНЫЕ УТИЛИТЫ (КУПОЛ ЧЕРЕПА, ФРЕНЕ-ЩУПАЛЬЦА С ПРИСОСКАМИ, ПЕРЕПОНКИ)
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
      pos.setXYZ(
        i,
        cp.x + (pos.getX(i) - cp.x) * sc,
        cp.y + (pos.getY(i) - cp.y) * sc,
        cp.z + (pos.getZ(i) - cp.z) * sc
      );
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
        const u = iu / stepsU;
        const pA = cA.getPoint(u), pB = cB.getPoint(u);
        for (let iv = 0; iv <= stepsV; iv++) {
          const v = iv / stepsV;
          const scallop = Math.sin(v * Math.PI) * Math.pow(u, 2.0) * sag;
          const billowZ = -Math.sin(v * Math.PI) * Math.sin(u * Math.PI) * 0.14;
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

  // Высокодетализированная гладкая голова Великого Ктулху (40×28, глубокие доли, надбровья, височные гребни)
  function createCthulhuHeadGeo(THREE) {
    const g = new THREE.SphereGeometry(0.76, 40, 28);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const xn = x / 0.76, yn = y / 0.76, zn = z / 0.76;
      const ang = Math.atan2(z, x);

      // Луковично-вытянутый купол осьминога, слегка откинутый назад
      y *= 1.24;
      if (yn > 0.0) {
        z -= Math.pow(yn, 1.35) * 0.24;
        const domeWiden = 1.0 + Math.sin(yn * Math.PI) * 0.16;
        x *= domeWiden;
        // 8 выраженных черепных долей/складок головоногого
        const lobe = Math.cos(ang * 8.0) * 0.052 * Math.sin(yn * Math.PI) * (0.55 + 0.45 * (1.0 - Math.max(0, zn)));
        const r = Math.hypot(x, z) || 0.001;
        x += (x / r) * lobe;
        z += (z / r) * lobe;
      }
      // Нависающие суровые надбровные складки (V-образный хмурый взгляд!)
      if (zn > 0.25 && yn > -0.18 && yn < 0.42) {
        const browY = 0.08 + Math.abs(xn) * 0.18;
        const browMask = Math.exp(-Math.pow((yn - browY) * 6.5, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.36) * 2.2, 2));
        z += browMask * 0.24;
        y -= browMask * 0.04;
      }
      // Глубокие глазницы под надбровьями
      if (zn > 0.38 && yn < 0.12 && yn > -0.34) {
        const sock = Math.exp(-Math.pow((yn + 0.08) * 6.8, 2)) * Math.exp(-Math.pow((Math.abs(xn) - 0.42) * 3.4, 2));
        z -= sock * 0.14;
      }
      // Боковые височные плавники-гребни
      if (Math.abs(xn) > 0.65 && yn > -0.25 && yn < 0.45) {
        const flare = Math.exp(-Math.pow((yn - 0.10) * 4.2, 2)) * (Math.abs(xn) - 0.65);
        x += Math.sign(x) * flare * 0.32;
        z -= flare * 0.18;
      }
      // Мясистый воротничок-основание для бороды из 14 щупалец
      if (yn < -0.15) {
        const pinch = 1.0 + (yn + 0.15) * 0.22;
        x *= pinch;
        z += Math.max(0, zn) * (-yn - 0.15) * 0.18;
      }
      pos.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  }

  // Вогнутая мясистая чашечка-присоска
  function createCuppedSuckerGeo(THREE) {
    const pts = [
      new THREE.Vector2(0.001, 0.0),
      new THREE.Vector2(0.036, 0.010),
      new THREE.Vector2(0.068, 0.034),
      new THREE.Vector2(0.072, 0.056),
      new THREE.Vector2(0.048, 0.062),
      new THREE.Vector2(0.026, 0.036),
      new THREE.Vector2(0.001, 0.030)
    ];
    const g = new THREE.LatheGeometry(pts, 12);
    g.computeVertexNormals();
    return g;
  }

  // Неевклидов резной каменный клин для портальной арки
  function createEldritchArchBlockGeo(THREE) {
    const sh = new THREE.Shape();
    sh.moveTo(-0.15, 0); sh.lineTo(0.15, 0); sh.lineTo(0.22, 0.36); sh.lineTo(-0.22, 0.36); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.44, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.028, bevelSegments: 2
    });
    g.translate(0, 0, -0.22);
    g.computeVertexNormals();
    return g;
  }

  // ================================================================
  // 3. GLSL-ШЕЙДЕРЫ: ВИХРЬ ПОРТАЛА БЕЗДНЫ И ВРАЩАЮЩЕЕСЯ КОЛЬЦО РУН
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
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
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
      vec3 violet = vec3(0.52, 0.12, 0.98);
      vec3 teal   = vec3(0.10, 0.96, 0.86);
      vec3 col = mix(violet, teal, arm1 * 0.72 + rim * 0.55) * (0.58 + arm2 * 0.65 + n * 0.45) * voidCore
               + vec3(0.02, 0.01, 0.07) * (1.0 - voidCore)
               + vec3(0.78, 1.0, 0.96) * (rim * 0.78 + uBurst * arm1 * 0.72);
      float a = smoothstep(1.0, 0.10, r) * (0.80 + 0.20 * arm1 + rim * 0.48);
      gl_FragColor = vec4(col * (1.05 + uBurst * 0.70), clamp(a, 0.0, 0.98));
    }
  `;

  const RUNE_HALO_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform float uBurst;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float ang = atan(p.y, p.x) + uTime * 0.45;
      float band = smoothstep(0.68, 0.76, r) * smoothstep(0.98, 0.90, r);
      if (band < 0.01) discard;
      float seg = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 16.0)), 6.0);
      float rEdge = exp(-pow((r - 0.74) * 28.0, 2.0)) + exp(-pow((r - 0.92) * 28.0, 2.0));
      vec3 col = mix(vec3(0.14, 0.94, 0.84), vec3(0.75, 0.42, 1.0), 0.5 + 0.5 * sin(ang * 3.0 - uTime));
      float a = (rEdge * 0.65 + seg * band * 0.85) * (0.72 + uBurst * 0.55);
      gl_FragColor = vec4(col * (1.1 + uBurst * 0.7), clamp(a, 0.0, 0.92));
    }
  `;

  // ================================================================
  // 4. ГЛАВНЫЙ СКУЛЬПТУРНЫЙ КОНСТРУКТОР БАШНИ КТУЛХУ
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

    // --- МАТЕРИАЛЫ (Контраст: тёмный затопленный камень Р'льеха + патинированная бронза vs влажный изумрудный Ктулху!) ---
    const stoneMat = trackM(new THREE.MeshPhysicalMaterial({
      map: ct.stoneMap, bumpMap: ct.stoneBump, bumpScale: 0.055,
      emissive: new THREE.Color('#ffffff'), emissiveMap: ct.stoneEm, emissiveIntensity: 0.78,
      color: 0xb8cfd6, roughness: 0.56, metalness: 0.16, clearcoat: 0.28, clearcoatRoughness: 0.25
    }));
    const verdigrisBronzeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x3f7e74, emissive: 0x0b3a36, emissiveIntensity: 0.28, roughness: 0.30, metalness: 0.84
    }));
    const skinMat = trackM(new THREE.MeshPhysicalMaterial({
      map: ct.skinMap, bumpMap: ct.skinBump, bumpScale: 0.042,
      emissive: new THREE.Color('#ffffff'), emissiveMap: ct.skinEm, emissiveIntensity: 0.62,
      color: 0xffffff, roughness: 0.24, metalness: 0.08, clearcoat: 0.84, clearcoatRoughness: 0.14
    }));
    const suckerMat = trackM(new THREE.MeshPhysicalMaterial({
      color: 0x9efce8, emissive: 0x14b8a6, emissiveIntensity: 0.85,
      roughness: 0.18, metalness: 0.04, clearcoat: 0.75
    }));
    const clawMat = trackM(new THREE.MeshStandardMaterial({
      color: 0x1a1428, emissive: 0x3b1260, emissiveIntensity: 0.22, roughness: 0.26, metalness: 0.42
    }));
    const wingMemMat = trackM(new THREE.MeshPhysicalMaterial({
      map: ct.wingMap, emissiveMap: ct.wingEm, emissive: new THREE.Color('#2dd4bf'),
      emissiveIntensity: 0.65, alphaTest: 0.32,
      roughness: 0.36, metalness: 0.10, clearcoat: 0.42, side: THREE.DoubleSide
    }));
    const eyeMat = trackM(new THREE.MeshStandardMaterial({
      map: ct.eyeMap, emissiveMap: ct.eyeMap,
      emissive: new THREE.Color('#42ffea'), emissiveIntensity: 1.55, roughness: 0.05
    }));
    const subEyeMat = trackM(new THREE.MeshStandardMaterial({
      color: 0xf0abfc, emissive: 0x2dd4bf, emissiveIntensity: 1.75, roughness: 0.06
    }));
    const vortexMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT,
      fragmentShader: ABYSS_VORTEX_FRAG,
      customProgramCacheKey: () => 'dfx_cth_v2_vortex',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const runeHaloMat = trackM(new THREE.ShaderMaterial({
      vertexShader: COMMON_VERT,
      fragmentShader: RUNE_HALO_FRAG,
      customProgramCacheKey: () => 'dfx_cth_v2_runehalo',
      uniforms: { uTime: { value: 0 }, uBurst: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    }));
    const voidDarkMat = trackM(new THREE.MeshBasicMaterial({ color: 0x030109 }));

    // ================================================================
    // A) НЕЕВКЛИДОВ СТУПЕНЧАТЫЙ ЗИККУРАТ Р'ЛЬЕХА И ПОРТАЛЬНЫЕ ВРАТА
    // ================================================================
    const tier1 = new THREE.Mesh(getSharedGeom('c2_t1', () => new THREE.CylinderGeometry(1.56, 1.74, 0.44, 6)), stoneMat);
    tier1.position.set(0, 0.22, 0); tier1.receiveShadow = true;
    towerGrp.add(tier1);

    const spire = new THREE.Mesh(getSharedGeom('c2_spire', () => new THREE.CylinderGeometry(1.06, 1.46, 2.86, 6)), stoneMat);
    spire.position.set(0, 1.78, 0);
    spire.castShadow = true; spire.receiveShadow = true;
    towerGrp.add(spire);

    // Окисленные бронзовые обручи Р'льеха со скошенными гранями
    const bronzeBandG = getSharedGeom('c2_bband', () => new THREE.TorusGeometry(1.32, 0.055, 8, 6));
    [0.88, 2.08, 2.98].forEach((by, bi) => {
      const bm = new THREE.Mesh(bronzeBandG, verdigrisBronzeMat);
      bm.rotation.set(Math.PI / 2 + (bi === 1 ? 0.05 : -0.04), 0, bi * 0.2);
      bm.scale.setScalar(1.04 - bi * 0.10);
      bm.position.set(0, by, 0);
      towerGrp.add(bm);
    });

    // 6 неевклидовых скошенных обелисков вокруг верхнего портального колодца (y=3.22, z=0)
    const crownObG = getSharedGeom('c2_crown_ob', () => {
      const sh = new THREE.Shape();
      sh.moveTo(-0.20, 0); sh.lineTo(0.20, 0); sh.lineTo(0.14, 0.56); sh.lineTo(-0.04, 0.72); sh.lineTo(-0.18, 0.48); sh.closePath();
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 1 });
      g.translate(0, 0, -0.12);
      return g;
    });
    for (let c = 0; c < 6; c++) {
      const a = (Math.PI * 2 * c) / 6 + Math.PI / 6;
      const ob = new THREE.Mesh(crownObG, stoneMat);
      ob.position.set(Math.cos(a) * 1.08, 3.04, Math.sin(a) * 1.08);
      ob.rotation.set((c % 2 === 0 ? 0.16 : -0.12), -a + Math.PI / 2, 0.10);
      towerGrp.add(ob);
    }

    // Верхний колодец Бездны (куда падают кубы — y=3.20, z=0) + парящее руническое кольцо!
    const topDark = new THREE.Mesh(getSharedGeom('c2_top_dk', () => new THREE.CircleGeometry(0.96, 24)), voidDarkMat);
    topDark.rotation.x = -Math.PI / 2; topDark.position.set(0, 3.06, 0);
    const topVortex = new THREE.Mesh(getSharedGeom('c2_top_vx', () => new THREE.CircleGeometry(0.95, 28)), vortexMat);
    topVortex.rotation.x = -Math.PI / 2; topVortex.position.set(0, 3.12, 0);
    const topHalo = new THREE.Mesh(getSharedGeom('c2_top_hl', () => new THREE.PlaneGeometry(2.65, 2.65)), runeHaloMat);
    topHalo.rotation.x = -Math.PI / 2; topHalo.position.set(0, 3.30, 0);
    towerGrp.add(topDark, topVortex, topHalo);

    // --- ШИРОКИЕ ПОРТАЛЬНЫЕ ВРАТА ВЫЛЕТА КУБОВ (x ∈ [-0.84, +0.84], y ∈ [0.10, 1.56] ПОЛНОСТЬЮ СВОБОДНЫ!) ---
    const pilG = getSharedGeom('c2_pil', () => new THREE.BoxGeometry(0.44, 1.54, 0.98));
    const capG = getSharedGeom('c2_cap', () => new THREE.BoxGeometry(0.54, 0.18, 1.08));
    [-1, 1].forEach(side => {
      const p = new THREE.Mesh(pilG, stoneMat);
      p.position.set(side * 1.04, 0.77, 0.92);
      p.castShadow = true; p.receiveShadow = true;
      const cap = new THREE.Mesh(capG, verdigrisBronzeMat);
      cap.position.set(side * 1.04, 1.56, 0.92);
      towerGrp.add(p, cap);
    });

    // 11 неевклидовых резных клиновидных блоков арки портала
    const archBlkG = getSharedGeom('c2_arch_blk', () => createEldritchArchBlockGeo(THREE));
    for (let v = 0; v <= 10; v++) {
      const a = Math.PI - (v / 10) * Math.PI;
      const ab = new THREE.Mesh(archBlkG, v === 5 ? verdigrisBronzeMat : stoneMat);
      ab.position.set(Math.cos(a) * 0.92, 0.86 + Math.sin(a) * 0.78, 1.18);
      ab.rotation.z = a - Math.PI / 2 + (v % 2 === 0 ? 0.04 : -0.04);
      if (v === 5) ab.scale.set(1.20, 1.26, 1.15);
      ab.castShadow = true;
      towerGrp.add(ab);
    }

    // Глубокая камера Бездны + GLSL-вихрь в глубине (z=+0.64 -> world -2.91!) + мокрый наклонный спуск
    const cavVault = new THREE.Mesh(
      getSharedGeom('c2_vault', () => new THREE.CylinderGeometry(0.88, 0.88, 0.96, 16, 1, true, -Math.PI * 0.5, Math.PI)),
      voidDarkMat
    );
    cavVault.rotation.x = Math.PI / 2; cavVault.position.set(0, 0.82, 0.76);
    const exitVortex = new THREE.Mesh(getSharedGeom('c2_exit_vx', () => new THREE.CircleGeometry(0.86, 28)), vortexMat);
    exitVortex.position.set(0, 0.86, 0.64);
    towerGrp.add(cavVault, exitVortex);

    const ramp = new THREE.Mesh(getSharedGeom('c2_ramp', () => new THREE.BoxGeometry(1.64, 0.14, 1.06)), stoneMat);
    ramp.position.set(0, 0.28, 0.92); ramp.rotation.x = 0.44; ramp.receiveShadow = true;
    towerGrp.add(ramp);

    // ================================================================
    // B) СКУЛЬПТУРНЫЙ ИДОЛ ВЕЛИКОГО КТУЛХУ (ПЛЕЧИ, КОГТИСТЫЕ ЛАПЫ, ГОЛОВА, 6 ГЛАЗ, 14 ЩУПАЛЕЦ БОРОДЫ!)
    // ================================================================
    const idolGrp = new THREE.Group();
    towerGrp.add(idolGrp);

    // Мощный плечевой торс идола над порталом
    const torsoG = getSharedGeom('c2_torso', () => {
      const g = new THREE.SphereGeometry(0.92, 22, 16);
      g.scale(1.22, 0.68, 0.82);
      return g;
    });
    const torso = new THREE.Mesh(torsoG, skinMat);
    torso.position.set(0, 2.08, 0.58);
    torso.castShadow = true;
    idolGrp.add(torso);

    // Две мускулистые руки с 4 перепончатыми когтями, сжимающие столбы портала!
    const armG = getSharedGeom('c2_arm', () => createSculptedTube(THREE, [
      new THREE.Vector3(0.76, 2.12, 0.54),
      new THREE.Vector3(1.18, 1.94, 0.76),
      new THREE.Vector3(1.24, 1.70, 1.04),
      new THREE.Vector3(1.06, 1.58, 1.18)
    ], 18, 0.185, 10, u => 0.98 - u * 0.34).geom);
    const fingerClawG = getSharedGeom('c2_fclaw', () => createSculptedTube(THREE, [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -0.09, 0.17),
      new THREE.Vector3(0, -0.26, 0.22)
    ], 10, 0.040, 6, u => Math.max(0.08, 1.0 - u * 0.90)).geom);

    [-1, 1].forEach(side => {
      const aw = new THREE.Group();
      aw.scale.set(side, 1, 1);
      const arm = new THREE.Mesh(armG, skinMat); arm.castShadow = true;
      aw.add(arm);
      [-0.14, -0.04, 0.06, 0.16].forEach((fx, fi) => {
        const fc = new THREE.Mesh(fingerClawG, clawMat);
        fc.position.set(1.04 + fx, 1.58, 1.18 + (fi === 1 || fi === 2 ? 0.06 : 0));
        fc.rotation.y = fx * 1.4;
        aw.add(fc);
      });
      idolGrp.add(aw);
    });

    // Голова Великого Ктулху (гладкая 40×28 скульптура, нависшая прямо над портальной аркой!)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 2.74, 0.88);
    headPivot.rotation.x = 0.18;
    idolGrp.add(headPivot);

    const headMesh = new THREE.Mesh(getSharedGeom('c2_head_hd', () => createCthulhuHeadGeo(THREE)), skinMat);
    headMesh.castShadow = true; headMesh.receiveShadow = true;
    headPivot.add(headMesh);

    // 6 глаз: 2 главных сканирующих глаза в веках + 4 малых древних глаза по надбровьям
    const mainEyeG = getSharedGeom('c2_meye', () => new THREE.SphereGeometry(0.145, 16, 12));
    const eyelidG = getSharedGeom('c2_elid', () => new THREE.TorusGeometry(0.148, 0.042, 8, 16, Math.PI));
    const subEyeG = getSharedGeom('c2_seye', () => new THREE.SphereGeometry(0.068, 12, 10));
    const mainEyes = [];

    [-1, 1].forEach(side => {
      const me = new THREE.Mesh(mainEyeG, eyeMat);
      me.position.set(side * 0.34, -0.08, 0.62);
      me.rotation.y = side * 0.36;
      me.scale.set(1.12, 0.78, 0.82);
      headPivot.add(me);
      mainEyes.push({ mesh: me, baseRotY: side * 0.36 });

      // Верхнее и нижнее мясистое веко
      const upLid = new THREE.Mesh(eyelidG, skinMat);
      upLid.position.set(side * 0.34, -0.05, 0.65);
      upLid.rotation.set(0.18, side * 0.36, -side * 0.24);
      upLid.scale.set(1.14, 0.84, 1.0);
      headPivot.add(upLid);

      // 2 дополнительных глаза выше и шире
      const s1 = new THREE.Mesh(subEyeG, subEyeMat);
      s1.position.set(side * 0.48, 0.16, 0.54);
      const s2 = new THREE.Mesh(subEyeG, subEyeMat);
      s2.position.set(side * 0.22, 0.22, 0.68);
      s2.scale.setScalar(0.84);
      headPivot.add(s1, s2);
    });

    // 14 УНИКАЛЬНО ИЗОГНУТЫХ ЩУПАЛЕЦ БОРОДЫ КТУЛХУ (расходятся по бокам портала — центр 100% свободен!)
    const beardGeoms = getSharedGeom('c2_beard_pack', () => {
      const shapes = [
        // Внутренняя пара — короткие завитки над верхним сводом
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.16, -0.22, 0.24),
          new THREE.Vector3(0.36, -0.46, 0.18),
          new THREE.Vector3(0.28, -0.68, 0.30)
        ],
        // Средняя пара — длинные S-образные волны вдоль боков арки
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.24, -0.34, 0.22),
          new THREE.Vector3(0.52, -0.78, 0.14),
          new THREE.Vector3(0.42, -1.24, 0.26),
          new THREE.Vector3(0.58, -1.48, 0.12)
        ],
        // Наружная пара — мощные обрамляющие щупальца до плеч
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.32, -0.28, 0.14),
          new THREE.Vector3(0.62, -0.72, 0.24),
          new THREE.Vector3(0.54, -1.18, 0.06)
        ],
        // Задние нижние скуловые щупальца
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.28, -0.38, -0.06),
          new THREE.Vector3(0.44, -0.84, 0.08),
          new THREE.Vector3(0.30, -1.12, 0.20)
        ]
      ];
      return shapes.map((pts, idx) => createSculptedTube(THREE, pts, 18, idx === 1 ? 0.095 : 0.078, 8, u =>
        Math.max(0.10, Math.pow(1.0 - u, 1.05) * (1.0 + 0.09 * Math.sin(u * 22.0)))
      ).geom);
    });

    const beardPivots = [];
    const beardDefs = [
      { g: 0, x: 0.14, y: -0.46, z: 0.62, sc: 0.88, rz: 0.08 },
      { g: 1, x: 0.24, y: -0.44, z: 0.56, sc: 1.02, rz: 0.14 },
      { g: 2, x: 0.34, y: -0.40, z: 0.48, sc: 0.96, rz: 0.18 },
      { g: 1, x: 0.42, y: -0.36, z: 0.38, sc: 0.86, rz: 0.22 },
      { g: 3, x: 0.48, y: -0.32, z: 0.26, sc: 0.84, rz: 0.24 },
      { g: 0, x: 0.20, y: -0.52, z: 0.44, sc: 0.80, rz: 0.16 },
      { g: 3, x: 0.36, y: -0.48, z: 0.22, sc: 0.78, rz: 0.20 }
    ];
    [-1, 1].forEach(side => {
      beardDefs.forEach((bd, bi) => {
        const bp = new THREE.Group();
        bp.position.set(side * bd.x, bd.y, bd.z);
        bp.rotation.z = side * bd.rz;
        const bm = new THREE.Mesh(beardGeoms[bd.g], skinMat);
        bm.scale.set(side * bd.sc, bd.sc, bd.sc);
        bp.add(bm);
        headPivot.add(bp);
        beardPivots.push({ piv: bp, baseZ: side * bd.rz, ph: bi * 0.95 + (side > 0 ? 2.1 : 0) });
      });
    });

    // ================================================================
    // C) ДРЕВНИЕ РВАНЫЕ КРЫЛЬЯ КТУЛХУ ЗА СПИНОЙ МОНОЛИТА
    // ================================================================
    const wingData = getSharedGeom('c2_wings_v2', () => {
      const cArm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00,  0.00),
        new THREE.Vector3(0.68, 0.66, -0.32),
        new THREE.Vector3(1.52, 1.38, -0.30),
        new THREE.Vector3(2.14, 1.62, -0.02)
      ]);
      const cF1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.14, 1.62, -0.02),
        new THREE.Vector3(2.58, 1.06,  0.08),
        new THREE.Vector3(2.74, 0.26,  0.22)
      ]);
      const cF2 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(2.14, 1.62, -0.02),
        new THREE.Vector3(2.16, 0.68, -0.14),
        new THREE.Vector3(2.04, -0.34, 0.02)
      ]);
      const cF3 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.52, 1.38, -0.30),
        new THREE.Vector3(1.38, 0.34, -0.32),
        new THREE.Vector3(1.20, -0.72, -0.22)
      ]);
      const cRoot = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.00, 0.00,  0.00),
        new THREE.Vector3(0.28, -0.44, -0.28),
        new THREE.Vector3(0.38, -0.94, -0.26)
      ]);
      const mkB = (crv, rad) => createSculptedTube(THREE, crv.getPoints(7), 16, rad, 8, u => Math.max(0.18, 1.0 - u * 0.78)).geom;
      return {
        armG: mkB(cArm, 0.115),
        f1G: mkB(cF1, 0.064),
        f2G: mkB(cF2, 0.056),
        f3G: mkB(cF3, 0.050),
        memG: createWingMembraneGeo(THREE, [cF1, cF2, cF3, cRoot], 11, 6, 0.30)
      };
    });

    const wingPivots = [];
    [-1, 1].forEach(side => {
      const wp = new THREE.Group();
      wp.position.set(side * 0.64, 2.16, -0.32);
      const inner = new THREE.Group();
      inner.scale.set(side * 0.88, 0.88, 0.88);
      const mArm = new THREE.Mesh(wingData.armG, skinMat); mArm.castShadow = true;
      const mF1 = new THREE.Mesh(wingData.f1G, skinMat);
      const mF2 = new THREE.Mesh(wingData.f2G, skinMat);
      const mF3 = new THREE.Mesh(wingData.f3G, skinMat);
      const mMem = new THREE.Mesh(wingData.memG, wingMemMat); mMem.castShadow = true;
      inner.add(mArm, mF1, mF2, mF3, mMem);
      wp.add(inner);
      wp.rotation.y = -side * 0.32;
      idolGrp.add(wp);
      wingPivots.push({ piv: wp, side, baseRotY: -side * 0.32 });
    });

    // ================================================================
    // D) 8 МАССИВНЫХ ЩУПАЛЕЦ КРАКЕНА С ПРИСОСКАМИ СТРОГО ПО ФРЕНЕ-НОРМАЛИ!
    // ================================================================
    const tentacleBundle = getSharedGeom('c2_tents_v2', () => {
      const specs = [
        // 0: Передние нижние — ползут вперёд вдоль бортов лотка с закрученным кончиком
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.46, 0.24, 0.62),
          new THREE.Vector3(1.04, 0.68, 1.24),
          new THREE.Vector3(0.84, 1.24, 1.72),
          new THREE.Vector3(0.42, 1.12, 1.98),
          new THREE.Vector3(0.56, 0.88, 1.82)
        ],
        // 1: Средние — мощно взмывают вверх и закручиваются спиралью
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.58, 0.42, 0.38),
          new THREE.Vector3(1.22, 1.12, 0.56),
          new THREE.Vector3(1.06, 1.86, 0.82),
          new THREE.Vector3(0.62, 2.08, 1.04),
          new THREE.Vector3(0.44, 1.82, 0.94)
        ],
        // 2: Верхние — обвивают корону портала Бездны
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.48, 0.48, 0.22),
          new THREE.Vector3(0.92, 1.08, 0.16),
          new THREE.Vector3(0.62, 1.58, 0.38),
          new THREE.Vector3(0.24, 1.66, 0.54)
        ],
        // 3: Боковые низкие — цепляются за внешний борт лотка
        [
          new THREE.Vector3(0.00, 0.00, 0.00),
          new THREE.Vector3(0.52, 0.14, 0.44),
          new THREE.Vector3(1.18, 0.48, 0.62),
          new THREE.Vector3(1.48, 0.92, 0.34),
          new THREE.Vector3(1.26, 1.18, 0.06)
        ]
      ];
      return specs.map(pts => {
        const built = createSculptedTube(THREE, pts, 34, 0.205, 12, u =>
          Math.max(0.07, Math.pow(1.0 - u, 1.08) * (1.0 + 0.07 * Math.sin(u * 28.0)))
        );
        built.frames = built.curve.computeFrenetFrames(34, false);
        return built;
      });
    });
    const suckerG = getSharedGeom('c2_sucker_hd', () => createCuppedSuckerGeo(THREE));

    const tentPivots = [];
    const mounts = [
      { idx: 0, x: -1.24, y: 0.28, z:  0.54, rotY:  0.22, sc: 1.04, ph: 0.0 },
      { idx: 0, x:  1.24, y: 0.28, z:  0.54, rotY: -0.22, sc: 1.04, ph: 1.4 },
      { idx: 1, x: -1.32, y: 1.18, z:  0.14, rotY:  0.48, sc: 0.96, ph: 2.5 },
      { idx: 1, x:  1.32, y: 1.18, z:  0.14, rotY: -0.48, sc: 0.96, ph: 3.8 },
      { idx: 2, x: -0.98, y: 2.18, z: -0.14, rotY:  0.42, sc: 0.84, ph: 4.9 },
      { idx: 2, x:  0.98, y: 2.18, z: -0.14, rotY: -0.42, sc: 0.84, ph: 6.0 },
      { idx: 3, x: -1.42, y: 0.36, z: -0.24, rotY:  0.15, sc: 0.92, ph: 0.8 },
      { idx: 3, x:  1.42, y: 0.36, z: -0.24, rotY: -0.15, sc: 0.92, ph: 2.2 }
    ];

    const upY = new THREE.Vector3(0, 1, 0);
    const tmpDir = new THREE.Vector3();
    mounts.forEach((mc, mIdx) => {
      const tb = tentacleBundle[mc.idx];
      const side = mc.x < 0 ? -1 : 1;
      const piv = new THREE.Group();
      piv.position.set(mc.x, mc.y, mc.z);
      piv.rotation.y = mc.rotY;

      const inner = new THREE.Group();
      inner.scale.set(side * mc.sc, mc.sc, mc.sc);
      const tMesh = new THREE.Mesh(tb.geom, skinMat);
      if (mIdx < 4) tMesh.castShadow = true;
      inner.add(tMesh);

      // Двойной ряд вогнутых присосок, ПОСАЖЕННЫХ ВПЛОТНУЮ по точной нормали кривой (никаких висящих шариков!)
      const nSuckers = mc.idx === 2 ? 6 : 8;
      for (let k = 0; k < nSuckers; k++) {
        const u = 0.14 + (k / (nSuckers - 1)) * 0.70;
        const pt = tb.curve.getPoint(u);
        const fIdx = Math.min(34, Math.max(0, Math.round(u * 34)));
        const tang = tb.frames.tangents[fIdx];
        // Вычисляем направление внутрь/вперёд к зрителю перпендикулярно касательной щупальца
        const pref = new THREE.Vector3(-0.35, -0.15, 0.92).normalize();
        const inward = pref.clone().addScaledVector(tang, -pref.dot(tang)).normalize();
        const sideB = new THREE.Vector3().crossVectors(tang, inward).normalize();
        const radAt = 0.205 * Math.pow(1.0 - u, 1.08);

        for (const row of [-1, 1]) {
          tmpDir.copy(inward).multiplyScalar(0.84).addScaledVector(sideB, row * 0.54).normalize();
          const sk = new THREE.Mesh(suckerG, suckerMat);
          sk.position.copy(pt).addScaledVector(tmpDir, radAt * 0.88);
          sk.quaternion.setFromUnitVectors(upY, tmpDir);
          const scS = Math.max(0.32, (1.08 - u * 0.72));
          sk.scale.setScalar(scS);
          inner.add(sk);
        }
      }

      piv.add(inner);
      idolGrp.add(piv);
      tentPivots.push({ piv, baseRotY: mc.rotY, ph: mc.ph, side });
    });

    // --- АНИМАЦИЯ (Живые щупальца, сканирующие 6 глаз, портальный вихрь + дрожь при броске!) ---
    const update = (dtSec, elapsed, burstK, accentLight, tremorK) => {
      const b = burstK || 0;
      const tr = tremorK || 0;
      vortexMat.uniforms.uTime.value = elapsed;
      vortexMat.uniforms.uBurst.value = b;
      runeHaloMat.uniforms.uTime.value = elapsed;
      runeHaloMat.uniforms.uBurst.value = b;
      topHalo.position.y = 3.30 + Math.sin(elapsed * 2.0) * 0.06 + b * 0.14;

      const spd = 1.0 + b * 1.4;
      for (let i = 0; i < tentPivots.length; i++) {
        const tp = tentPivots[i];
        tp.piv.rotation.z = Math.sin(elapsed * 1.6 * spd + tp.ph) * (0.09 + b * 0.12);
        tp.piv.rotation.x = Math.cos(elapsed * 1.25 * spd + tp.ph) * (0.075 + b * 0.09);
        tp.piv.rotation.y = tp.baseRotY + Math.sin(elapsed * 1.05 + tp.ph) * 0.055;
      }
      for (let i = 0; i < beardPivots.length; i++) {
        const bp = beardPivots[i];
        bp.piv.rotation.z = bp.baseZ + Math.sin(elapsed * 2.1 * spd + bp.ph) * (0.085 + b * 0.11);
        bp.piv.rotation.x = Math.cos(elapsed * 1.65 + bp.ph) * 0.055;
      }
      for (let i = 0; i < wingPivots.length; i++) {
        const wp = wingPivots[i];
        wp.piv.rotation.y = wp.baseRotY - wp.side * (Math.sin(elapsed * 1.5) * 0.04 + b * 0.18);
      }

      headPivot.rotation.x = 0.18 + Math.sin(elapsed * 1.4) * 0.025 - b * 0.10;
      headPivot.rotation.y = Math.sin(elapsed * 0.75) * 0.05;

      const eyePulse = 1.42 + Math.sin(elapsed * 2.8) * 0.30 + b * 1.20;
      eyeMat.emissiveIntensity = eyePulse;
      subEyeMat.emissiveIntensity = 1.55 + Math.cos(elapsed * 3.6) * 0.35 + b * 1.10;
      suckerMat.emissiveIntensity = 0.76 + Math.sin(elapsed * 2.4) * 0.22 + b * 0.70;
      skinMat.emissiveIntensity = 0.56 + Math.sin(elapsed * 2.0) * 0.14 + b * 0.55;

      for (let i = 0; i < mainEyes.length; i++) {
        mainEyes[i].mesh.rotation.y = mainEyes[i].baseRotY + Math.sin(elapsed * 0.9) * 0.14;
      }

      // Физическая отдача монолита при стуке кубов внутри
      if (tr > 0.005) {
        towerGrp.position.x = Math.sin(elapsed * 64.0) * 0.044 * tr;
        towerGrp.position.y = Math.abs(Math.cos(elapsed * 50.0)) * 0.028 * tr;
      } else {
        towerGrp.position.x = 0;
        towerGrp.position.y = 0;
      }

      if (accentLight) accentLight.intensity = 1.50 + Math.sin(elapsed * 2.6) * 0.24 + b * 1.55;
    };

    const dispose = () => {
      ownedMats.forEach(m => { try { m.dispose(); } catch (e) {} });
    };

    return { update, dispose };
  }

  window.__DICE_TOWER_CTHULHU_V2 = { version: '2.0', build };
})();
