// ================================================================
// 🎲 3D-КУБИКИ D&D, ЖИВАЯ ВИТРИНА 55 .WEBP РЕЛИКВИЙ И КАСТОМИЗАЦИЯ ДЛЯ ГМ И ИГРОКОВ (dice_fx.js v5.0)
// • Цельные .webp реликвии (без разрезания пьедесталов и без 2D-вертушки!)
// • Витрина-диорама: 3D-наклон к курсору, живой студийный свет, 3D-рунный круг
//   на полу под пьедесталом и стихийные 60fps-частицы по редкости
// • Настоящий 60fps 3D-полиэдр при броске (d4, d6, d8, d10, d12, d20, двойной d100):
//   объёмные грани, блики материала, 3D-цифры прямо на гранях, орбитальные 3D-кольца,
//   молнии/магма/космос/лёд, физика отскоков, слоу-мо на Нат 20 и трещины на Нат 1
// • Полная поддержка комнат ГМ (#gm-left-menu), скрытый бросок ГМ и смена скина прямо в комнате!
// ================================================================
(function INIT_DICE_FX_V5() {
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
    gmSecret: false,
    showSkinPicker: false,
    skinFilter: 'all',
    formulaDraft: '',
    history: []
  };

  const IMG_CACHE = {};
  function LOAD_IMG(src) {
    const url = src || DEFAULT_DICE_SKIN.img;
    if (IMG_CACHE[url]) return IMG_CACHE[url];
    const im = new Image();
    im._ready = false; im._failed = false;
    im.onload = () => { im._ready = true; };
    im.onerror = () => { im._failed = true; };
    im.src = url;
    IMG_CACHE[url] = im;
    return im;
  }

  const IS_IN_SESSION = () => (typeof window.GET_SESSION === 'function') && !!window.GET_SESSION();
  const IS_GM_ROLE = () => {
    const s = (typeof window.GET_SESSION === 'function') ? window.GET_SESSION() : null;
    return !!(s && s.role === 'gm');
  };

  function GET_EQUIPPED_SKIN(overrideSkin) {
    if (overrideSkin && typeof overrideSkin === 'object' && (overrideSkin.img || overrideSkin.id)) {
      return Object.assign({}, DEFAULT_DICE_SKIN, overrideSkin);
    }
    if (typeof window.PP_GET_ACTIVE_DICE_SKIN === 'function') {
      const s = window.PP_GET_ACTIVE_DICE_SKIN();
      if (s && (s.img || s.id)) return Object.assign({}, DEFAULT_DICE_SKIN, s);
    }
    return DEFAULT_DICE_SKIN;
  }

  function HEX_TO_RGB(hex) {
    const h = String(hex || '#d2b278').replace('#', '');
    return [
      parseInt(h.slice(0, 2), 16) || 210,
      parseInt(h.slice(2, 4), 16) || 178,
      parseInt(h.slice(4, 6), 16) || 120
    ];
  }
  function HEX_RGBA(hex, alpha) {
    const [r, g, b] = HEX_TO_RGB(hex);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  function MIX_RGB(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    return [
      Math.round(c1[0] + (c2[0] - c1[0]) * k),
      Math.round(c1[1] + (c2[1] - c1[1]) * k),
      Math.round(c1[2] + (c2[2] - c1[2]) * k)
    ];
  }
  function RGB_STR(c, a = 1) {
    return a >= 0.999 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  }

  // ================================================================
  // 1. МАТЕРИАЛЬНЫЙ И СТИХИЙНЫЙ ПРОФИЛЬ ДЛЯ КАЖДОГО ИЗ 55 СКИНОВ
  // ================================================================
  function RESOLVE_SKIN_STYLE(skin) {
    const id = String((skin && skin.id) || '').toLowerCase();
    const rar = (skin && skin.rarity) || 'common';
    const glow = (skin && skin.glow) || '#d2b278';

    // Огонь / Магма / Кузница / Ад / Феникс
    if (id.includes('magma') || id.includes('hellfire') || id.includes('dwarven') || id.includes('forge') || id.includes('phoenix') || id.includes('demon')) {
      return {
        theme: 'fire', sfxMat: 'fire', shiny: 22, ring3D: rar === 'legendary' || rar === 'mythic',
        faceDark: [28, 13, 12], faceMid: [76, 26, 16], faceLit: [170, 58, 22],
        edge: glow, ink: '#fef08a', core: '#fb923c', prism: false
      };
    }
    // Небесный / Солнечный / Серафим / Звёздное ядро
    if (id.includes('solar') || id.includes('seraph') || id.includes('celestial') || id.includes('starcore')) {
      return {
        theme: 'solar', sfxMat: 'crystal', shiny: 44, ring3D: true,
        faceDark: [72, 52, 22], faceMid: [152, 114, 46], faceLit: [248, 224, 148],
        edge: '#fef08a', ink: '#ffffff', core: '#fde047', prism: false
      };
    }
    // Гроза / Молния / Шторм
    if (id.includes('storm') || id.includes('lightning')) {
      return {
        theme: 'storm', sfxMat: 'storm', shiny: 38, ring3D: false,
        faceDark: [14, 24, 52], faceMid: [30, 62, 118], faceLit: [88, 172, 242],
        edge: '#7dd3fc', ink: '#f0f9ff', core: '#38bdf8', prism: false
      };
    }
    // Радужный Опал / Звёздная Призма (живой перелив спектра!)
    if (id.includes('rainbow') || id.includes('opal') || id.includes('prism')) {
      return {
        theme: 'cosmic', sfxMat: 'crystal', shiny: 52, ring3D: true,
        faceDark: [36, 22, 62], faceMid: [96, 62, 148], faceLit: [216, 178, 255],
        edge: '#f9a8d4', ink: '#ffffff', core: glow, prism: true
      };
    }
    // Бездна / Сингулярность / Древние
    if (id.includes('eldritch') || id.includes('void')) {
      return {
        theme: 'void', sfxMat: 'arcane', shiny: 34, ring3D: rar === 'mythic',
        faceDark: [18, 10, 34], faceMid: [54, 24, 98], faceLit: [134, 68, 214],
        edge: '#d8b4fe', ink: '#f5d0fe', core: '#a855f7', prism: false
      };
    }
    // Космос / Астрал / Туманность / Хроно / Астролябия / Звёздное сияние
    if (id.includes('astral') || id.includes('nebula') || id.includes('chrono') || id.includes('astrolabe') || id.includes('starlight')) {
      return {
        theme: 'cosmic', sfxMat: 'arcane', shiny: 42, ring3D: rar === 'mythic' || rar === 'legendary',
        faceDark: [15, 18, 46], faceMid: [42, 46, 116], faceLit: [112, 128, 225],
        edge: glow, ink: '#fef9c3', core: glow, prism: false
      };
    }
    // Лёд / Сапфир / Аквамарин / Морское стекло
    if (id.includes('ice') || id.includes('frost') || id.includes('sapphire') || id.includes('saph') || id.includes('seaglass') || id.includes('aqua')) {
      return {
        theme: 'ice', sfxMat: 'crystal', shiny: 54, ring3D: false,
        faceDark: [14, 42, 68], faceMid: [34, 104, 152], faceLit: [152, 226, 252],
        edge: '#e0f2fe', ink: '#ffffff', core: glow, prism: false
      };
    }
    // Природа / Нефрит / Изумруд / Терновник / Некротика / Малахит
    if (id.includes('jade') || id.includes('bramble') || id.includes('forest') || id.includes('necrotic') || id.includes('emerald')) {
      return {
        theme: 'nature', sfxMat: 'crystal', shiny: 30, ring3D: rar === 'legendary',
        faceDark: [12, 38, 26], faceMid: [26, 92, 58], faceLit: [92, 206, 134],
        edge: glow, ink: '#ecfccb', core: glow, prism: false
      };
    }
    // Самоцветы: Аметист, Кровавый Рубин
    if (id.includes('amethyst') || id.includes('ruby') || id.includes('blood')) {
      const isRed = id.includes('ruby') || id.includes('blood');
      return {
        theme: 'gem', sfxMat: 'crystal', shiny: 50, ring3D: false,
        faceDark: isRed ? [58, 10, 18] : [44, 16, 68],
        faceMid: isRed ? [138, 22, 38] : [108, 44, 164],
        faceLit: isRed ? [242, 92, 108] : [206, 146, 252],
        edge: glow, ink: '#ffffff', core: glow, prism: false
      };
    }
    // Металл / Стимпанк / Латунь / Медь / Железо / Бронза
    if (id.includes('iron') || id.includes('copper') || id.includes('patina') || id.includes('brass') || id.includes('clockwork') || id.includes('steampunk') || id.includes('bronze') || id.includes('rustrock')) {
      const rgb = HEX_TO_RGB(glow);
      return {
        theme: 'metal', sfxMat: 'metal', shiny: 48, ring3D: false,
        faceDark: MIX_RGB([18, 16, 18], rgb, 0.22),
        faceMid: MIX_RGB([54, 48, 44], rgb, 0.42),
        faceLit: MIX_RGB([235, 226, 210], rgb, 0.45),
        edge: glow, ink: '#fffbeb', core: glow, prism: false
      };
    }
    // Дерево / Кость / Кожа / Слоновая кость
    if (id.includes('wood') || id.includes('bone') || id.includes('ivory') || id.includes('leather')) {
      const isBone = id.includes('bone') || id.includes('ivory');
      return {
        theme: 'wood', sfxMat: 'wood', shiny: 14, ring3D: false,
        faceDark: isBone ? [94, 82, 66] : [46, 28, 16],
        faceMid: isBone ? [168, 152, 128] : [96, 60, 34],
        faceLit: isBone ? [236, 224, 202] : [164, 112, 68],
        edge: isBone ? '#fef3c7' : '#d6a66a',
        ink: isBone ? '#2c1f14' : '#fef3c7',
        core: glow, prism: false
      };
    }
    // Камень / Сланец / Обсидиан / Терракота (по умолчанию)
    const isObs = id.includes('obsidian');
    const isTer = id.includes('terracotta');
    return {
      theme: 'stone', sfxMat: 'stone', shiny: isObs ? 40 : 12, ring3D: false,
      faceDark: isObs ? [14, 16, 22] : (isTer ? [72, 36, 24] : [36, 36, 40]),
      faceMid: isObs ? [38, 44, 58] : (isTer ? [138, 76, 48] : [82, 82, 88]),
      faceLit: isObs ? [126, 142, 168] : (isTer ? [206, 134, 96] : [156, 156, 162]),
      edge: glow, ink: '#f8fafc', core: glow, prism: false
    };
  }

  // ================================================================
  // 2. НАСТОЯЩАЯ 3D-ГЕОМЕТРИЯ ВСЕХ 6 ПОЛИЭДРОВ D&D (d4, d6, d8, d10, d12, d20)
  // ================================================================
  function v3Norm(v) {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function qMul(a, b) {
    return [
      a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
      a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
      a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
      a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]
    ];
  }
  function qNorm(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  function qAxisAngle(axis, ang) {
    const a = v3Norm(axis), s = Math.sin(ang * 0.5);
    return [Math.cos(ang * 0.5), a[0] * s, a[1] * s, a[2] * s];
  }
  function qFromTwoVecs(u, v) {
    const a = v3Norm(u), b = v3Norm(v);
    const d = v3Dot(a, b);
    if (d < -0.99999) {
      let o = v3Cross([1, 0, 0], a);
      if (v3Dot(o, o) < 1e-6) o = v3Cross([0, 1, 0], a);
      return qAxisAngle(o, Math.PI);
    }
    if (d > 0.99999) return [1, 0, 0, 0];
    const c = v3Cross(a, b);
    return qNorm([1 + d, c[0], c[1], c[2]]);
  }
  function qRot(q, v) {
    const w = q[0], x = q[1], y = q[2], z = q[3];
    const vx = v[0], vy = v[1], vz = v[2];
    const tx = 2 * (y * vz - z * vy);
    const ty = 2 * (z * vx - x * vz);
    const tz = 2 * (x * vy - y * vx);
    return [
      vx + w * tx + (y * tz - z * ty),
      vy + w * ty + (z * tx - x * tz),
      vz + w * tz + (x * ty - y * tx)
    ];
  }

  function BUILD_MESH(vertsRaw, facesRaw) {
    const verts = vertsRaw.map(v3Norm);
    const faces = facesRaw.map(f => {
      const c = [0, 0, 0];
      f.forEach(i => { c[0] += verts[i][0]; c[1] += verts[i][1]; c[2] += verts[i][2]; });
      c[0] /= f.length; c[1] /= f.length; c[2] /= f.length;
      let n = v3Cross(v3Sub(verts[f[1]], verts[f[0]]), v3Sub(verts[f[2]], verts[f[0]]));
      const ord = v3Dot(n, c) < 0 ? f.slice().reverse() : f.slice();
      n = v3Norm(v3Cross(v3Sub(verts[ord[1]], verts[ord[0]]), v3Sub(verts[ord[2]], verts[ord[0]])));
      // Локальный базис (u, v) на грани для 3D-перспективной отрисовки цифры!
      let upDir = v3Sub(verts[ord[0]], c);
      if (ord.length === 4) {
        // Для квадрата/ромба берем середину верхнего ребра
        upDir = [
          (verts[ord[0]][0] + verts[ord[1]][0]) * 0.5 - c[0],
          (verts[ord[0]][1] + verts[ord[1]][1]) * 0.5 - c[1],
          (verts[ord[0]][2] + verts[ord[1]][2]) * 0.5 - c[2]
        ];
      }
      const fy = v3Norm(upDir);
      const fx = v3Norm(v3Cross(n, fy));
      const fyOrtho = v3Norm(v3Cross(fx, n));
      return { idx: ord, center: c, normal: n, fx, fy: fyOrtho };
    });

    // Вычисляем точный целевой кватернион, который ставит грань 0 ровно лицом к зрителю (+Z) и вертикально вверх (-Y)!
    const f0 = faces[0];
    const q1 = qFromTwoVecs(f0.normal, [0, 0, 1]);
    const upRot = qRot(q1, f0.fy);
    const ang = Math.atan2(upRot[1], upRot[0]);
    const q2 = qAxisAngle([0, 0, 1], -Math.PI / 2 - ang);
    const qFace0Front = qNorm(qMul(q2, q1));
    return { verts, faces, qFace0Front };
  }

  const MESHES = (function() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const d4 = BUILD_MESH(
      [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
      [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]]
    );
    const d6 = BUILD_MESH(
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]]
    );
    const d8 = BUILD_MESH(
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
      [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]
    );
    const v10 = [[0, 1, 0], [0, -1, 0]];
    for (let k = 0; k < 5; k++) {
      const a = k * 2 * Math.PI / 5;
      v10.push([0.96 * Math.cos(a), 0.105, 0.96 * Math.sin(a)]);
    }
    for (let k = 0; k < 5; k++) {
      const a = (k + 0.5) * 2 * Math.PI / 5;
      v10.push([0.96 * Math.cos(a), -0.105, 0.96 * Math.sin(a)]);
    }
    const f10 = [];
    for (let k = 0; k < 5; k++) {
      const u0 = 2 + k, u1 = 2 + (k + 1) % 5, l0 = 7 + k, lp = 7 + (k + 4) % 5;
      f10.push([0, u0, l0, u1]);
      f10.push([1, l0, u0, lp]);
    }
    const d10 = BUILD_MESH(v10, f10);

    const v20Raw = [
      [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
      [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
      [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ];
    const f20Raw = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];
    const d20 = BUILD_MESH(v20Raw, f20Raw);

    // d12 — точный дуал икосаэдра
    const v12Raw = d20.faces.map(f => v3Norm(f.center));
    const f12Raw = [];
    for (let vi = 0; vi < d20.verts.length; vi++) {
      const inc = [];
      d20.faces.forEach((f, fi) => { if (f.idx.includes(vi)) inc.push(fi); });
      const axis = d20.verts[vi];
      const ref = Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      const u = v3Norm(v3Cross(axis, ref));
      const w = v3Cross(axis, u);
      inc.sort((a, b) => Math.atan2(v3Dot(v12Raw[a], w), v3Dot(v12Raw[a], u)) - Math.atan2(v3Dot(v12Raw[b], w), v3Dot(v12Raw[b], u)));
      f12Raw.push(inc);
    }
    const d12 = BUILD_MESH(v12Raw, f12Raw);

    return { 4: d4, 6: d6, 8: d8, 10: d10, 12: d12, 20: d20 };
  })();

  // ================================================================
  // 3. CSS ДЛЯ ЖИВОЙ ВИТРИНЫ-ДИОРАМЫ И АРЕНЫ БРОСКА
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v5')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v5';
    st.textContent = `
      @keyframes dfx5HoverFloat {
        0%, 100% { transform: translateY(3px); }
        50%      { transform: translateY(-6px); }
      }
      @keyframes dfx5ShadowBreath {
        0%, 100% { transform: translateX(-50%) scaleX(1);    opacity: 0.64; }
        50%      { transform: translateX(-50%) scaleX(0.72); opacity: 0.28; }
      }
      @keyframes dfx5CardPop {
        0%   { opacity: 0; transform: translateY(14px) scale(0.94); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* Витрина-диорама в карточке Профиля */
      .dfx4-card-stage {
        position: relative;
        height: 148px;
        border-radius: 10px;
        background: radial-gradient(ellipse at 50% 18%, rgba(255,255,255,0.055) 0%, #141218 55%, #0c0b0f 100%);
        border: 1px solid var(--ui-border, #3e372f);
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
        left: 8%; right: 8%; bottom: 16px;
        height: 1px;
        background: linear-gradient(90deg, transparent, rgba(255,255,255,0.12), transparent);
        pointer-events: none;
        z-index: 1;
      }
      .dfx4-card-stage::after {
        content: '';
        position: absolute;
        inset: 0;
        background: radial-gradient(circle 110px at var(--dfx-mx, 50%) var(--dfx-my, 28%), rgba(255,255,255,0.09), transparent 72%);
        opacity: 0;
        transition: opacity 0.25s ease;
        pointer-events: none;
        z-index: 5;
      }
      .dfx4-card-stage:hover {
        border-color: var(--ui-accent, #d2b278);
      }
      .dfx4-card-stage:hover::after {
        opacity: 1;
      }

      .dfx4-test-btn {
        position: absolute;
        top: 7px; right: 7px;
        z-index: 7;
        padding: 3px 8px !important;
        font-size: 0.7rem !important;
        background: rgba(18,16,20,0.82) !important;
        border: 1px solid var(--ui-border-strong, #695c4c) !important;
        color: var(--ui-text, #e5e0d7) !important;
        border-radius: 7px !important;
        opacity: 0.84;
        transition: opacity 0.16s, border-color 0.16s;
      }
      .dfx4-card-stage:hover .dfx4-test-btn {
        opacity: 1;
        border-color: var(--ui-accent, #d2b278) !important;
      }

      .dfx5-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        vertical-align: middle;
        perspective: 640px;
        user-select: none;
        overflow: visible;
      }
      .dfx5-diorama-cv {
        position: absolute;
        inset: -16%;
        width: 132%;
        height: 132%;
        pointer-events: none;
        z-index: 2;
        display: block;
      }
      .dfx5-diorama-fg {
        position: absolute;
        inset: -16%;
        width: 132%;
        height: 132%;
        pointer-events: none;
        z-index: 4;
        display: block;
      }
      .dfx5-shadow {
        position: absolute;
        left: 50%;
        bottom: 1%;
        width: 56%;
        height: 13%;
        border-radius: 50%;
        pointer-events: none;
        z-index: 1;
        background: radial-gradient(ellipse at center, rgba(0,0,0,0.82) 0%, transparent 72%);
      }
      .dfx5-shadow.is-float {
        animation: dfx5ShadowBreath 3.6s ease-in-out infinite;
      }
      .dfx5-tilt {
        position: relative;
        width: 100%;
        height: 100%;
        z-index: 3;
        transform-style: preserve-3d;
        transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: transform;
      }
      .dfx5-float-layer {
        width: 100%;
        height: 100%;
      }
      .dfx5-float-layer.is-float {
        animation: dfx5HoverFloat 3.6s ease-in-out infinite;
      }
      .dfx5-img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: contain;
        pointer-events: none;
        -webkit-user-drag: none;
        filter: drop-shadow(0 8px 14px rgba(0,0,0,0.72));
      }

      /* Арена 3D-броска */
      .dfx5-arena {
        position: fixed;
        inset: 0;
        z-index: 99200;
        background: radial-gradient(ellipse at 50% 42%, rgba(24,20,30,0.9) 0%, rgba(7,6,11,0.96) 100%);
        backdrop-filter: blur(6px);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 14px;
      }
      .dfx5-result-card {
        margin-top: 6px;
        background: var(--ui-panel2, #161412);
        border: 1.5px solid var(--dfx-res-col, #d2b278);
        border-radius: 13px;
        padding: 12px 18px;
        min-width: min(390px, 92vw);
        max-width: 94vw;
        box-shadow: 0 18px 46px rgba(0,0,0,0.88);
        animation: dfx5CardPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .dfx5-skin-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
        gap: 7px;
        max-height: 230px;
        overflow-y: auto;
        padding: 6px;
        background: var(--ui-panel2, #161412);
        border: 1px solid var(--ui-border, #3e372f);
        border-radius: 9px;
      }
      .dfx5-skin-tile {
        background: var(--ui-panel, #221f1c);
        border: 1px solid var(--ui-border, #3e372f);
        border-radius: 8px;
        padding: 6px 5px;
        text-align: center;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
        transition: border-color 0.14s ease, transform 0.14s ease;
      }
      .dfx5-skin-tile:hover {
        border-color: var(--ui-accent, #d2b278);
        transform: translateY(-1px);
      }
      .dfx5-skin-tile.is-eq {
        border: 1.5px solid #4d7c58;
        background: rgba(77,124,88,0.16);
      }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 4. ВИТРИНА-ДИОРАМА .WEBP КУБОВ (ЦЕЛЬНЫЕ СПРАЙТЫ + 3D-ПОЛ + СТИХИЙНЫЙ VFX)
  // ================================================================
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 118, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const imgUrl = s.img || DEFAULT_DICE_SKIN.img;
    const rar = s.rarity || 'common';
    const isStatic = !!opts.static;

    if (isStatic) {
      return `<img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }

    const hasPed = !!s.hasPedestal;
    const prof = RESOLVE_SKIN_STYLE(s);
    const shouldFloat = !hasPed && ['rare', 'epic', 'legendary', 'mythic'].includes(rar);
    const enableDiorama = ['rare', 'epic', 'legendary', 'mythic'].includes(rar) && size >= 66;

    const dioramaAttrs = enableDiorama
      ? `data-dfx5-diorama="1" data-dfx5-theme="${prof.theme}" data-dfx5-col="${ESC(s.glow || prof.edge)}" data-dfx5-rar="${rar}" data-dfx5-ped="${hasPed ? '1' : '0'}" data-dfx5-prism="${prof.prism ? '1' : '0'}"`
      : '';

    return `
      <span class="dfx5-wrap" data-dfx5-tilt="1" ${dioramaAttrs} style="width:${size}px; height:${size}px;">
        <span class="dfx5-shadow ${shouldFloat ? 'is-float' : ''}"></span>
        <span class="dfx5-tilt">
          <span class="dfx5-float-layer ${shouldFloat ? 'is-float' : ''}">
            <img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" class="dfx5-img" loading="lazy">
          </span>
        </span>
      </span>`;
  };

  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64) {
    return window.DICE_RENDER_SHOWCASE_HTML(skinCfg, size, { static: true });
  };

  function BIND_VITRINE_PARALLAX(wrapEl) {
    if (!wrapEl || wrapEl._dfx5Tilt) return;
    wrapEl._dfx5Tilt = true;
    const stage = wrapEl.closest('.dfx4-card-stage') || wrapEl.closest('.pp-cos-card') || wrapEl;
    const tiltBox = wrapEl.querySelector('.dfx5-tilt');
    if (!tiltBox) return;

    stage.addEventListener('mousemove', (e) => {
      const r = stage.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      stage.style.setProperty('--dfx-mx', `${Math.round(px * 100)}%`);
      stage.style.setProperty('--dfx-my', `${Math.round(py * 100)}%`);
      const rx = ((0.5 - py) * 14).toFixed(2);
      const ry = ((px - 0.5) * 18).toFixed(2);
      tiltBox.style.transform = `translateY(-3px) rotateX(${rx}deg) rotateY(${ry}deg) scale(1.045)`;
    });
    stage.addEventListener('mouseleave', () => {
      tiltBox.style.transform = '';
    });
  }

  function MOUNT_VITRINE_DIORAMA(wrapEl) {
    if (!wrapEl || wrapEl.querySelector(':scope > .dfx5-diorama-cv')) return;
    const theme = wrapEl.getAttribute('data-dfx5-theme') || 'cosmic';
    const col = wrapEl.getAttribute('data-dfx5-col') || '#fbbf24';
    const rar = wrapEl.getAttribute('data-dfx5-rar') || 'epic';
    const hasPed = wrapEl.getAttribute('data-dfx5-ped') === '1';
    const isPrism = wrapEl.getAttribute('data-dfx5-prism') === '1';

    const bgCv = document.createElement('canvas');
    bgCv.className = 'dfx5-diorama-cv';
    wrapEl.insertAdjacentElement('afterbegin', bgCv);
    const ctx = bgCv.getContext('2d');
    if (!ctx) return;

    let size = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sync = () => {
      const host = wrapEl.clientWidth || 118;
      const tgt = Math.max(88, Math.round(host * 1.32));
      if (tgt !== size) {
        size = tgt;
        bgCv.width = Math.round(size * dpr);
        bgCv.height = Math.round(size * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    sync();

    const showSigil = rar === 'legendary' || rar === 'mythic' || (rar === 'epic' && hasPed);
    const cnt = rar === 'mythic' ? 11 : (rar === 'legendary' ? 8 : (rar === 'epic' ? 5 : 3));
    const prismPal = ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'];
    const parts = Array.from({ length: cnt }, (_, i) => ({
      off: (i / cnt + Math.random() * 0.13) % 1,
      ang: (Math.PI * 2 * i) / cnt + Math.random() * 0.4,
      rad: 0.56 + (i % 4) * 0.11,
      spd: 0.12 + (i % 4) * 0.04,
      sz: 1.1 + (i % 3) * 0.55,
      ph: i * 1.7
    }));

    const drawFlare = (x, y, len, hex, a) => {
      if (a <= 0.03) return;
      ctx.save();
      ctx.translate(x, y);
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, HEX_RGBA(hex, a));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, len, Math.max(0.6, len * 0.12), 0, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.ellipse(0, 0, len * 0.8, Math.max(0.55, len * 0.11), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    let t = Math.random() * 20;
    const tick = () => {
      if (!bgCv.isConnected) return;
      if (document.hidden) { requestAnimationFrame(tick); return; }
      sync();
      t += 0.017;
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const floorY = size * (hasPed ? 0.80 : 0.83);
      const R = size * 0.34;
      const activeCol = isPrism ? prismPal[Math.floor(t * 0.9) % prismPal.length] : col;

      // 1. 3D-перспективный рунный круг НА ПОЛУ прямо под пьедесталом/кубом!
      if (showSigil) {
        ctx.save();
        ctx.translate(cx, floorY);
        ctx.scale(1, 0.27);
        ctx.rotate(t * (rar === 'mythic' ? 0.42 : 0.26));

        const sigR = R * (rar === 'mythic' ? 1.14 : 1.0);
        ctx.strokeStyle = HEX_RGBA(activeCol, rar === 'mythic' ? 0.62 : 0.42);
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(0, 0, sigR, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = HEX_RGBA(activeCol, 0.28);
        ctx.setLineDash([7, 5]);
        ctx.beginPath(); ctx.arc(0, 0, sigR * 0.78, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);

        if (rar === 'mythic' || rar === 'legendary') {
          const sides = theme === 'fire' ? 4 : (theme === 'ice' || theme === 'storm' ? 6 : 3);
          ctx.strokeStyle = HEX_RGBA(activeCol, 0.34);
          ctx.lineWidth = 1.2;
          for (let pass = 0; pass < 2; pass++) {
            ctx.beginPath();
            for (let k = 0; k <= sides; k++) {
              const a = (Math.PI * 2 * k) / sides + pass * (Math.PI / sides);
              const px = Math.cos(a) * sigR * 0.94, py = Math.sin(a) * sigR * 0.94;
              if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 2. Тонкие стихийные частицы (без мыльного пятна!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const pr = (p.off + t * p.spd) % 1;
        const fade = Math.sin(pr * Math.PI);
        const pc = isPrism ? prismPal[i % prismPal.length] : (i % 3 === 0 ? '#ffffff' : col);

        if (theme === 'fire' || theme === 'solar') {
          const x = cx + Math.cos(p.ang) * (R * p.rad * 1.2) + Math.sin(pr * 5 + p.ph) * 4;
          const y = floorY - pr * (size * 0.74);
          if (theme === 'solar' && i % 2 === 0) drawFlare(x, y, 4.5 + p.sz * 1.8, pc, fade * 0.75);
          else {
            ctx.fillStyle = HEX_RGBA(pc, fade * 0.85);
            ctx.beginPath(); ctx.arc(x, y, p.sz * (1 - pr * 0.35), 0, Math.PI * 2); ctx.fill();
          }
        } else if (theme === 'storm') {
          const pulse = Math.pow(Math.max(0, Math.sin(t * 4.5 + p.ph)), 5);
          if (pulse > 0.12) {
            const a1 = p.ang + Math.sin(t * 2) * 0.4;
            const a2 = a1 + 0.55;
            const rr = R * 1.05;
            ctx.strokeStyle = HEX_RGBA('#bae6fd', pulse * 0.9);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a1) * rr, size * 0.48 + Math.sin(a1) * rr * 0.8);
            ctx.lineTo(cx + Math.cos((a1 + a2) * 0.5) * (rr + 7), size * 0.48 + Math.sin((a1 + a2) * 0.5) * rr * 0.8);
            ctx.lineTo(cx + Math.cos(a2) * rr, size * 0.48 + Math.sin(a2) * rr * 0.8);
            ctx.stroke();
          }
        } else if (theme === 'void') {
          const a = p.ang + pr * 1.4;
          const rr = R * (1.35 - pr * 0.52);
          const x = cx + Math.cos(a) * rr;
          const y = size * 0.48 + Math.sin(a) * rr * 0.82;
          ctx.fillStyle = HEX_RGBA(pc, fade * 0.75);
          ctx.beginPath(); ctx.arc(x, y, p.sz, 0, Math.PI * 2); ctx.fill();
        } else {
          // cosmic, ice, nature, gem, metal
          const a = p.ang + t * (0.22 + (i % 3) * 0.06) * (i % 2 === 0 ? 1 : -1);
          const x = cx + Math.cos(a) * (R * (0.95 + (i % 3) * 0.14));
          const y = size * 0.48 + Math.sin(a) * (R * (0.68 + (i % 2) * 0.2));
          const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + p.ph), 2.4);
          if (i % 2 === 0) drawFlare(x, y, 3.8 + tw * 4.2, pc, 0.15 + tw * 0.72);
          else {
            ctx.fillStyle = HEX_RGBA(pc, 0.2 + tw * 0.65);
            ctx.beginPath(); ctx.arc(x, y, p.sz, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.restore();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  window.DICE_ACTIVATE_FX_IN = function(rootEl) {
    if (!rootEl) return;
    rootEl.querySelectorAll('.dfx5-wrap[data-dfx5-tilt]').forEach(el => {
      BIND_VITRINE_PARALLAX(el);
      if (el.hasAttribute('data-dfx5-diorama')) MOUNT_VITRINE_DIORAMA(el);
    });
  };

  // ================================================================
  // 5. СИНТЕЗАТОР ЗВУКА ПО МАТЕРИАЛУ КУБА (WEB AUDIO API)
  // ================================================================
  function PLAY_DICE_SFX(kind, sfxMat = 'stone', rarity = 'common') {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = window._diceAudioCtx || (window._diceAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;

      if (kind === 'bounce') {
        const o = ctx.createOscillator(), g = ctx.createGain();
        if (sfxMat === 'crystal' || sfxMat === 'arcane') {
          o.type = 'sine';
          const f = 540 + Math.random() * 340;
          o.frequency.setValueAtTime(f, now);
          o.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.09);
          g.gain.setValueAtTime(0.06, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        } else if (sfxMat === 'metal') {
          o.type = 'triangle';
          const f = 410 + Math.random() * 240;
          o.frequency.setValueAtTime(f, now);
          o.frequency.exponentialRampToValueAtTime(220, now + 0.08);
          g.gain.setValueAtTime(0.075, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        } else if (sfxMat === 'wood') {
          o.type = 'triangle';
          const f = 220 + Math.random() * 110;
          o.frequency.setValueAtTime(f, now);
          o.frequency.exponentialRampToValueAtTime(95, now + 0.045);
          g.gain.setValueAtTime(0.09, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        } else {
          // stone / fire / storm
          o.type = sfxMat === 'storm' ? 'sawtooth' : 'triangle';
          const f = 155 + Math.random() * 95;
          o.frequency.setValueAtTime(f, now);
          o.frequency.exponentialRampToValueAtTime(58, now + 0.065);
          g.gain.setValueAtTime(0.085, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        }
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.12);
      } else if (kind === 'nat20') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, now + i * 0.055);
          g.gain.setValueAtTime(0.085, now + i * 0.055);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.62);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.055); o.stop(now + i * 0.055 + 0.65);
        });
      } else if (kind === 'nat1') {
        [195, 165, 122].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(f, now + i * 0.11);
          o.frequency.exponentialRampToValueAtTime(f * 0.82, now + i * 0.11 + 0.26);
          g.gain.setValueAtTime(0.055, now + i * 0.11);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.28);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.11); o.stop(now + i * 0.11 + 0.30);
        });
      } else if (kind === 'settle') {
        const notes = rarity === 'mythic' ? [523.25, 659.25, 987.77, 1318.5]
          : (rarity === 'legendary' ? [440, 554.37, 880]
          : (rarity === 'epic' ? [392, 587.33] : [330]));
        notes.forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, now + i * 0.045);
          g.gain.setValueAtTime(0.052, now + i * 0.045);
          g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.32);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + i * 0.045); o.stop(now + i * 0.045 + 0.34);
        });
      }
    } catch (e) {}
  }

  function POST_ROLL_TO_CHAT(rec) {
    const modStr = rec.mod > 0 ? `+${rec.mod}` : (rec.mod < 0 ? `${rec.mod}` : '');
    const modeTag = rec.mode === 'adv' ? ' (Преим.)' : (rec.mode === 'dis' ? ' (Помеха)' : '');
    const critTag = rec.isNat20 ? ' 💥 НАТ 20!' : (rec.isNat1 ? ' 💀 НАТ 1!' : '');
    const rawPart = rec.raw.length > 1 ? ` [${rec.raw.join(', ')}]` : '';
    const gmPrefix = rec.isGm ? '👑 [ГМ] ' : '';
    const msg = `${gmPrefix}🎲 ${rec.label ? rec.label + ': ' : ''}${rec.count}d${rec.sides}${modStr}${modeTag}${rawPart} = ${rec.total}${critTag} (${rec.skinName})`;

    if (IS_IN_SESSION()) {
      const inp = document.getElementById('chat-input');
      if (inp && inp.offsetParent !== null) {
        const prev = inp.value;
        inp.value = msg;
        inp.dispatchEvent(new KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        if (inp.value === msg) {
          inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        }
        if (inp.value === msg) {
          inp.value = prev;
          if (typeof window.LOG_COMBAT_TO_CHAT === 'function') window.LOG_COMBAT_TO_CHAT(msg);
        }
        return;
      }
      if (typeof window.LOG_COMBAT_TO_CHAT === 'function') {
        window.LOG_COMBAT_TO_CHAT(msg);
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
  // 6. ГЛАВНАЯ 60FPS 3D-АРЕНА БРОСКА (РЕАЛЬНЫЕ 3D-ГРАНИ + ЭФФЕКТЫ СКИНА!)
  // ================================================================
  const LIGHT_KEY = v3Norm([-0.44, -0.62, 0.72]);
  const LIGHT_RIM = v3Norm([0.62, 0.45, 0.36]);
  const HALF_KEY = v3Norm([LIGHT_KEY[0], LIGHT_KEY[1], LIGHT_KEY[2] + 1]);

  function DRAW_3D_ORBIT_RING(ctx, cx, cy, rad, qDie, tiltA, spinA, col, halfPass, lineW) {
    // halfPass: 'back' (z < 0) или 'front' (z >= 0) для настоящей 3D-окклюзии кольца вокруг куба!
    const segs = 40;
    const qRing = qMul(qAxisAngle([1, 0.3, 0], tiltA), qAxisAngle([0, 0, 1], spinA));
    const qAll = qMul(qDie, qRing);
    ctx.save();
    ctx.strokeStyle = col;
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    let drawing = false;
    for (let i = 0; i <= segs; i++) {
      const a = (Math.PI * 2 * i) / segs;
      const p3 = qRot(qAll, [Math.cos(a), Math.sin(a), 0]);
      const isBack = p3[2] < 0;
      const want = (halfPass === 'back') ? isBack : !isBack;
      const persp = 4.2 / (4.2 - p3[2] * 0.72);
      const sx = cx + p3[0] * rad * persp;
      const sy = cy + p3[1] * rad * persp;
      if (want) {
        if (!drawing) { ctx.beginPath(); ctx.moveTo(sx, sy); drawing = true; }
        else ctx.lineTo(sx, sy);
      } else if (drawing) {
        ctx.stroke(); drawing = false;
      }
    }
    if (drawing) ctx.stroke();
    ctx.restore();
  }

  function DRAW_3D_DIE(ctx, cx, cy, R, mesh, q, faceLabels, prof, t, settled, isNat20, isNat1, dimmed, rarRank) {
    const fov = 4.3;
    const rotV = mesh.verts.map(v => qRot(q, v));
    const projV = rotV.map(v => {
      const s = fov / (fov - v[2] * 0.72);
      return [cx + v[0] * R * s, cy + v[1] * R * s, v[2], s];
    });

    const accentHex = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : prof.edge);
    const edgeRgb = HEX_TO_RGB(accentHex);

    // Задняя половина 3D орбитального кольца (для Legendary/Mythic)
    if (prof.ring3D && !dimmed) {
      DRAW_3D_ORBIT_RING(ctx, cx, cy, R * 1.38, q, 1.12, t * 1.4, HEX_RGBA(accentHex, 0.52), 'back', 2.2);
      if (rarRank >= 6) {
        DRAW_3D_ORBIT_RING(ctx, cx, cy, R * 1.56, q, -0.78, -t * 1.1, HEX_RGBA('#ffffff', 0.34), 'back', 1.3);
      }
    }

    // Собираем видимые грани и сортируем от дальних к ближним
    const visible = [];
    for (let fi = 0; fi < mesh.faces.length; fi++) {
      const f = mesh.faces[fi];
      const n = qRot(q, f.normal);
      if (n[2] <= -0.06) continue;
      const c3 = qRot(q, f.center);
      visible.push({ fi, f, n, c3, z: c3[2] });
    }
    visible.sort((a, b) => a.z - b.z);

    // Радужный сдвиг оттенка для Rainbow Opal / Star Prism
    const prismShift = prof.prism ? [
      Math.round(145 + 95 * Math.sin(t * 2.1)),
      Math.round(145 + 95 * Math.sin(t * 2.1 + 2.1)),
      Math.round(145 + 95 * Math.sin(t * 2.1 + 4.2))
    ] : null;

    ctx.save();
    if (dimmed) ctx.globalAlpha = 0.38;

    for (const vf of visible) {
      const { fi, f, n, c3 } = vf;
      const pts = f.idx.map(i => projV[i]);
      const diff = Math.max(0, v3Dot(n, LIGHT_KEY));
      const rim = Math.max(0, v3Dot(n, LIGHT_RIM)) * 0.38;
      const spec = Math.pow(Math.max(0, v3Dot(n, HALF_KEY)), prof.shiny || 24);

      let baseCol = diff < 0.45
        ? MIX_RGB(prof.faceDark, prof.faceMid, diff / 0.45)
        : MIX_RGB(prof.faceMid, prof.faceLit, (diff - 0.45) / 0.55);
      if (prismShift) {
        baseCol = MIX_RGB(baseCol, prismShift, 0.34 + 0.16 * Math.sin(fi + t * 2.4));
      }
      if (rim > 0) baseCol = MIX_RGB(baseCol, edgeRgb, rim * 0.42);
      if (spec > 0.02) baseCol = MIX_RGB(baseCol, [255, 255, 255], Math.min(0.85, spec * 0.9));

      // Полигон грани с градиентной объёмной заливкой
      let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      let fcx = 0, fcy = 0;
      pts.forEach(p => {
        if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
        fcx += p[0]; fcy += p[1];
      });
      fcx /= pts.length; fcy /= pts.length;

      const grad = ctx.createLinearGradient(minX, minY, maxX, maxY);
      grad.addColorStop(0, RGB_STR(MIX_RGB(baseCol, [255, 255, 255], 0.16)));
      grad.addColorStop(1, RGB_STR(MIX_RGB(baseCol, [0, 0, 0], 0.24)));

      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Внутренняя фаска (bevel) для ощущения огранённого камня/металла
      ctx.beginPath();
      pts.forEach((p, idx) => {
        const bx = fcx + (p[0] - fcx) * 0.84;
        const by = fcy + (p[1] - fcy) * 0.84;
        if (idx === 0) ctx.moveTo(bx, by); else ctx.lineTo(bx, by);
      });
      ctx.closePath();
      ctx.strokeStyle = HEX_RGBA(accentHex, (fi === 0 && settled) ? 0.55 : 0.16);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Внешнее ребро грани (светящаяся филигрань / магма / металл)
      ctx.beginPath();
      pts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1]));
      ctx.closePath();
      const edgeGlow = (prof.theme === 'fire' || prof.theme === 'storm' || rarRank >= 5) ? (0.58 + 0.28 * Math.sin(t * 4 + fi)) : 0.72;
      ctx.strokeStyle = HEX_RGBA(accentHex, edgeGlow);
      ctx.lineWidth = (fi === 0 && settled) ? 2.4 : 1.5;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // 3D-перспективная цифра прямо НА ПОВЕРХНОСТИ грани!
      if (n[2] > 0.24) {
        const label = faceLabels[fi];
        if (label !== undefined && label !== '') {
          const perspC = fov / (fov - c3[2] * 0.72);
          const fx3 = qRot(q, f.fx);
          const fy3 = qRot(q, f.fy);
          const scaleFactor = R * perspC * (mesh.faces.length >= 20 ? 0.36 : (mesh.faces.length >= 12 ? 0.42 : (mesh.faces.length >= 10 ? 0.40 : 0.52)));
          const isWinFace = (fi === 0 && settled);

          ctx.save();
          // Настоящее аффинное искажение цифры в плоскости 3D-грани!
          ctx.transform(
            fx3[0], fx3[1],
            -fy3[0], -fy3[1],
            cx + c3[0] * R * perspC,
            cy + c3[1] * R * perspC
          );
          const digits = String(label).length;
          const fontPx = Math.max(10, Math.round(scaleFactor * (digits >= 2 ? 0.92 : 1.12)));
          ctx.font = `900 ${fontPx}px Georgia, serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          const alphaText = Math.min(1, (n[2] - 0.22) * 2.2);
          ctx.globalAlpha *= alphaText;
          ctx.shadowBlur = isWinFace ? (isNat20 ? 18 : 10) : 3;
          ctx.shadowColor = isWinFace ? accentHex : 'rgba(0,0,0,0.85)';
          ctx.fillStyle = isWinFace ? (isNat20 ? '#fef9c3' : (isNat1 ? '#fecaca' : '#ffffff')) : prof.ink;
          ctx.fillText(String(label), 0, 1);

          // Подчёркивание для 6 и 9 (как на настоящих D&D-кубах!)
          if (label === 6 || label === 9 || label === '6' || label === '9') {
            ctx.fillRect(-fontPx * 0.24, fontPx * 0.42, fontPx * 0.48, Math.max(1.5, fontPx * 0.08));
          }
          ctx.restore();
        }
      }
    }

    // Живые 3D-молнии по граням для Грозовых скинов!
    if (prof.theme === 'storm' && !dimmed && Math.sin(t * 14) > -0.2) {
      ctx.save();
      ctx.strokeStyle = '#e0f2fe';
      ctx.shadowBlur = 10; ctx.shadowColor = '#38bdf8';
      ctx.lineWidth = 1.6;
      const a1 = Math.floor(t * 11) % projV.length;
      const a2 = (a1 + 3) % projV.length;
      const p1 = projV[a1], p2 = projV[a2];
      const mx = (p1[0] + p2[0]) * 0.5 + (Math.random() - 0.5) * 14;
      const my = (p1[1] + p2[1]) * 0.5 + (Math.random() - 0.5) * 14;
      ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(mx, my); ctx.lineTo(p2[0], p2[1]); ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // Передняя половина 3D орбитального кольца (поверх 3D куба — настоящая глубина!)
    if (prof.ring3D && !dimmed) {
      DRAW_3D_ORBIT_RING(ctx, cx, cy, R * 1.38, q, 1.12, t * 1.4, HEX_RGBA(accentHex, 0.88), 'front', 2.5);
      if (rarRank >= 6) {
        DRAW_3D_ORBIT_RING(ctx, cx, cy, R * 1.56, q, -0.78, -t * 1.1, HEX_RGBA('#ffffff', 0.62), 'front', 1.5);
      }
    }
  }

  window.DICE_ROLL_VISUAL = function(opts = {}) {
    ENSURE_DICE_FX_CSS();
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const count = mode !== 'normal' ? 2 : (sides === 100 ? 1 : Math.max(1, Math.min(6, parseInt(opts.count, 10) || 1)));
    const mod = parseInt(opts.mod, 10) || 0;
    const skin = GET_EQUIPPED_SKIN(opts.skinOverride);
    const rar = skin.rarity || 'common';
    const rarRank = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 }[rar] || 1;
    const prof = RESOLVE_SKIN_STYLE(skin);
    const accent = skin.glow || prof.edge || '#d2b278';
    const label = opts.label || '';
    const isGm = IS_GM_ROLE();
    const isSecret = !!(opts.gmSecret && isGm);

    LOAD_IMG(skin.img);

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
      skinName: skin.name || 'Кость', label, isGm, isSecret,
      time: `${pad(nowD.getHours())}:${pad(nowD.getMinutes())}:${pad(nowD.getSeconds())}`
    };

    if (!opts.isPreview) {
      window._diceState.history.unshift(rec);
      if (window._diceState.history.length > 25) window._diceState.history.length = 25;
      if (opts.postToChat && !isSecret) POST_ROLL_TO_CHAT(rec);
      if (typeof window.PP_ON_DICE_ROLL === 'function') {
        try { window.PP_ON_DICE_ROLL({ sides, raw, kept, total, isNat20, isNat1 }); } catch (e) {}
      }
    }

    window._dfxLastRollOpts = opts;

    document.getElementById('dice-fx-overlay')?.remove();
    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.className = 'dfx5-arena';
    ov.innerHTML = `
      <canvas id="dice-fx-canvas" style="width:min(740px,96vw); height:320px; display:block; cursor:pointer;"></canvas>
      <div id="dice-fx-banner-host" style="min-height:118px; display:flex; align-items:flex-start; justify-content:center;"></div>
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
    const W = Math.min(740, Math.round(window.innerWidth * 0.96));
    const H = 320;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    if (canvas && ctx) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // Создаём список 3D-кубов (для d100 — пара 3D d10: десятки и единицы!)
    const visualDiceSpecs = [];
    if (sides === 100) {
      const v = raw[0];
      const tens = v === 100 ? '00' : String(Math.floor(v / 10) * 10).padStart(2, '0');
      const ones = v === 100 ? '0' : String(v % 10);
      visualDiceSpecs.push({ mesh: MESHES[10], winLabel: tens, pool: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'], dimmed: false });
      visualDiceSpecs.push({ mesh: MESHES[10], winLabel: ones, pool: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], dimmed: false });
    } else {
      const mesh = MESHES[sides] || MESHES[20];
      const basePool = Array.from({ length: sides }, (_, i) => i + 1);
      raw.forEach((fv, idx) => {
        const dimmed = mode !== 'normal' && (
          (mode === 'adv' && fv !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) ||
          (mode === 'dis' && fv !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1]))
        );
        visualDiceSpecs.push({ mesh, winLabel: fv, pool: basePool, dimmed });
      });
    }

    const vCount = visualDiceSpecs.length;
    const spacing = Math.min(168, (W - 96) / Math.max(1, vCount));
    const startX = W / 2 - ((vCount - 1) * spacing) / 2;
    const dieR = vCount === 1 ? 66 : (vCount === 2 ? 56 : (vCount <= 4 ? 46 : 38));
    const floorY = H * 0.56;

    const diceObjs = visualDiceSpecs.map((sp, idx) => {
      const others = sp.pool.filter(x => String(x) !== String(sp.winLabel));
      // Перемешиваем остальные грани
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      const faceLabels = [sp.winLabel].concat(others);
      const spinAxis = v3Norm([0.65 + Math.random() * 0.5, 0.85 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7]);
      const spinTurns = (3.0 + Math.random() * 1.4) * Math.PI * 2;
      return {
        mesh: sp.mesh,
        faceLabels,
        dimmed: sp.dimmed,
        tx: startX + idx * spacing,
        sx: startX + idx * spacing - 210 - idx * 32,
        spinAxis,
        spinTurns,
        delay: idx * 55
      };
    });

    const sparks = [];
    const trail = [];
    const decals = [];
    const isDramatic = isNat20 || (rarRank >= 6);
    const durMs = isDramatic ? 1120 : 920;
    const t0 = performance.now();
    let settled = false;
    let shakeAmp = 0;
    let bounceFlags = [false, false, false];

    const spawnImpact = (x, y, power, burst = false) => {
      const col = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : accent);
      decals.push({ x, y, r: dieR * 0.3, maxR: dieR * (burst ? 2.4 : 1.55) * power, life: 1, col, kind: isNat1 ? 'crack' : prof.theme });
      if (burst || power > 0.75) shakeAmp = Math.max(shakeAmp, (isNat20 ? 9 : (isNat1 ? 7 : 3.5 + rarRank * 0.6)) * power);

      const n = Math.round((burst ? (16 + rarRank * 10) : (6 + rarRank * 3)) * power);
      const pal = isNat20 ? ['#ffffff', '#fde047', '#fbbf24', accent]
        : (isNat1 ? ['#ef4444', '#991b1b', '#52525b']
        : (prof.prism ? ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'] : [accent, '#ffffff', prof.core || accent]));

      for (let i = 0; i < n; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = (burst ? 1.8 : 0.9) + Math.random() * (burst ? (5.5 + rarRank * 0.9) : 3.2);
        sparks.push({
          x: x + (Math.random() - 0.5) * 18,
          y: y + (Math.random() - 0.5) * 8,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd * 0.55 - (burst ? 2.6 : 1.4),
          r: (burst ? 1.8 : 1.2) + Math.random() * 2.2,
          life: 1,
          col: pal[i % pal.length],
          flare: burst && (prof.theme === 'cosmic' || prof.theme === 'solar' || isNat20) && i % 4 === 0
        });
      }
    };

    const getHeight = (p) => {
      if (p < 0.44) {
        const q = p / 0.44;
        return (1 - q * q) * 138;
      } else if (p < 0.74) {
        const q = (p - 0.44) / 0.30;
        return Math.sin(q * Math.PI) * 52;
      } else {
        const q = (p - 0.74) / 0.26;
        return Math.sin(q * Math.PI) * 16;
      }
    };

    const drawArenaTray = (tSec) => {
      const matY = floorY + dieR * 0.58;
      const rx = Math.min(W * 0.46, Math.max(195, vCount * spacing * 0.54 + 85));
      const ry = 64;
      ctx.save();
      const mg = ctx.createRadialGradient(W / 2, matY - 12, 16, W / 2, matY, rx);
      mg.addColorStop(0, HEX_RGBA(isNat20 ? '#fde047' : accent, settled ? 0.14 : 0.08));
      mg.addColorStop(0.65, 'rgba(30,25,36,0.34)');
      mg.addColorStop(1, 'transparent');
      ctx.fillStyle = mg;
      ctx.beginPath(); ctx.ellipse(W / 2, matY, rx, ry, 0, 0, Math.PI * 2); ctx.fill();

      ctx.strokeStyle = HEX_RGBA(accent, 0.28);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.ellipse(W / 2, matY, rx * 0.9, ry * 0.86, 0, 0, Math.PI * 2); ctx.stroke();

      // Вращающийся 3D-рунный круг на сукне для Эпик / Легенда / Мифик
      if (rarRank >= 4) {
        ctx.save();
        ctx.translate(W / 2, matY);
        ctx.scale(1, 0.28);
        ctx.rotate(tSec * 0.32);
        ctx.strokeStyle = HEX_RGBA(isNat20 ? '#fde047' : accent, settled ? 0.36 : 0.16);
        ctx.lineWidth = 1.5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.arc(0, 0, rx * 0.68, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    };

    const tick = (now) => {
      if (!ov.isConnected || !ctx) return;
      const el = now - t0;
      const tSec = el * 0.001;
      const rawP = Math.min(1, el / durMs);
      // Лёгкий эффект замедления («bullet-time») прямо перед финальной фиксацией на Нат 20!
      const p = (isNat20 && rawP > 0.72 && rawP < 1)
        ? 0.72 + Math.pow((rawP - 0.72) / 0.28, 1.35) * 0.28
        : rawP;

      ctx.clearRect(0, 0, W, H);
      ctx.save();
      if (shakeAmp > 0.2) {
        ctx.translate((Math.random() - 0.5) * shakeAmp, (Math.random() - 0.5) * shakeAmp);
        shakeAmp *= 0.86;
      }

      drawArenaTray(tSec);

      // Золотые лучи при Нат 20
      if (settled && isNat20) {
        const aEl = (el - durMs) * 0.001;
        ctx.save();
        ctx.translate(W / 2, floorY);
        ctx.rotate(aEl * 0.35);
        for (let i = 0; i < 10; i++) {
          ctx.rotate(Math.PI / 5);
          const rg = ctx.createLinearGradient(0, 0, 260, 0);
          rg.addColorStop(0, 'rgba(253,224,71,0.22)');
          rg.addColorStop(1, 'transparent');
          ctx.fillStyle = rg;
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(260, -20); ctx.lineTo(260, 20); ctx.closePath(); ctx.fill();
        }
        ctx.restore();
      }

      // Синхронные удары о стол
      if (!bounceFlags[0] && p >= 0.44) {
        bounceFlags[0] = true;
        PLAY_DICE_SFX('bounce', prof.sfxMat, rar);
        diceObjs.forEach(d => spawnImpact(d.sx + (d.tx - d.sx) * 0.74, floorY + dieR * 0.72, 0.85, false));
      }
      if (!bounceFlags[1] && p >= 0.74) {
        bounceFlags[1] = true;
        PLAY_DICE_SFX('bounce', prof.sfxMat, rar);
        diceObjs.forEach(d => spawnImpact(d.sx + (d.tx - d.sx) * 0.93, floorY + dieR * 0.72, 0.52, false));
      }

      // Декали ударов и трещины на столе
      for (let i = decals.length - 1; i >= 0; i--) {
        const dc = decals[i];
        dc.life -= (dc.kind === 'crack' ? 0.008 : 0.024);
        if (dc.life <= 0) { decals.splice(i, 1); continue; }
        const curR = dc.r + (1 - dc.life) * (dc.maxR - dc.r);
        ctx.save();
        ctx.strokeStyle = HEX_RGBA(dc.col, dc.life * 0.72);
        ctx.lineWidth = 2.4 * dc.life + 0.6;
        ctx.beginPath(); ctx.ellipse(dc.x, dc.y, curR, curR * 0.28, 0, 0, Math.PI * 2); ctx.stroke();

        if (dc.kind === 'crack') {
          ctx.strokeStyle = HEX_RGBA('#f87171', dc.life * 0.65);
          ctx.lineWidth = 1.4;
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI * 2 * k) / 6 + 0.3;
            ctx.beginPath();
            ctx.moveTo(dc.x, dc.y);
            ctx.lineTo(dc.x + Math.cos(a) * dieR * 1.15, dc.y + Math.sin(a) * dieR * 0.34);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Стихийный шлейф в полёте
      if (p < 0.95 && rarRank >= 3) {
        diceObjs.forEach(d => {
          const easeX = 1 - Math.pow(1 - p, 2.2);
          const cx = d.sx + (d.tx - d.sx) * easeX;
          const cy = floorY - getHeight(p);
          for (let k = 0; k < (rarRank >= 5 ? 2 : 1); k++) {
            trail.push({
              x: cx + (Math.random() - 0.5) * dieR * 0.5,
              y: cy + (Math.random() - 0.5) * dieR * 0.5,
              r: 1.8 + Math.random() * (rarRank >= 5 ? 4.2 : 2.6),
              life: 1,
              col: (prof.prism && Math.random() < 0.5) ? '#fde047' : accent
            });
          }
        });
      }
      for (let i = trail.length - 1; i >= 0; i--) {
        const tp = trail[i];
        tp.life -= 0.048;
        if (tp.life <= 0) { trail.splice(i, 1); continue; }
        ctx.save(); ctx.globalAlpha = tp.life * 0.62;
        ctx.fillStyle = tp.col; ctx.shadowBlur = 10; ctx.shadowColor = tp.col;
        ctx.beginPath(); ctx.arc(tp.x, tp.y, tp.r * tp.life, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Отрисовка каждого 3D-полиэдра
      const afterSec = Math.max(0, (el - durMs) * 0.001);
      diceObjs.forEach((d) => {
        const lp = Math.max(0, Math.min(1, (el - d.delay) / Math.max(300, durMs - d.delay)));
        const pEff = (isNat20 && lp > 0.72 && lp < 1) ? 0.72 + Math.pow((lp - 0.72) / 0.28, 1.35) * 0.28 : lp;
        const easeX = 1 - Math.pow(1 - pEff, 2.3);
        const easeRot = 1 - Math.pow(1 - pEff, 3.0);

        const hAbove = pEff < 1 ? getHeight(pEff) : 0;
        const shv = (settled && isNat1 && afterSec < 0.42) ? Math.sin(el * 0.09) * 5 * (1 - afterSec / 0.42) : 0;
        const cx = d.sx + (d.tx - d.sx) * easeX + shv;
        const groundY = floorY + dieR * 0.72;

        // Контактная тень на столе
        const shScale = Math.max(0.42, 1 - hAbove / 210);
        ctx.save();
        ctx.fillStyle = `rgba(0,0,0,${0.62 * shScale})`;
        ctx.beginPath();
        ctx.ellipse(cx, groundY, dieR * 0.92 * shScale, dieR * 0.24 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Точный кватернион: кувырок по 3 осям -> плавная фиксация выигрышной грани прямо на камеру!
        let qNow;
        if (pEff < 1) {
          const remAng = d.spinTurns * (1 - easeRot);
          const qSpin = qAxisAngle(d.spinAxis, remAng);
          qNow = qNorm(qMul(qSpin, d.mesh.qFace0Front));
        } else {
          // Мягкое живое «дыхание» грани на столе (лёгкий наклон ±3.5° для игры бликов, цифра всегда ровно читаема!)
          const swayY = Math.sin(afterSec * 1.9) * 0.065;
          const swayX = Math.cos(afterSec * 1.4) * 0.045;
          const qIdle = qMul(qAxisAngle([0, 1, 0], swayY), qAxisAngle([1, 0, 0], swayX));
          qNow = qNorm(qMul(qIdle, d.mesh.qFace0Front));
        }

        const hoverY = (settled && !skin.hasPedestal && rarRank >= 4) ? -Math.sin(afterSec * 2.8) * 5 : 0;
        const cy = floorY - hAbove + hoverY;
        const dynR = dieR * (1 + hAbove / 420) * (settled && isNat20 ? (1 + Math.sin(afterSec * 6) * 0.03) : 1);

        DRAW_3D_DIE(ctx, cx, cy, dynR, d.mesh, qNow, d.faceLabels, prof, tSec, settled, isNat20, isNat1, settled && d.dimmed, rarRank);
      });

      // Искры и звёздные флэры
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.11; sp.vx *= 0.97; sp.life -= 0.022;
        if (sp.life <= 0) { sparks.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.col;
        ctx.shadowBlur = 9; ctx.shadowColor = sp.col;
        if (sp.flare) {
          const len = sp.r * 3.4 * sp.life;
          ctx.translate(sp.x, sp.y);
          ctx.beginPath(); ctx.ellipse(0, 0, len, 1.1, 0, 0, Math.PI * 2); ctx.fill();
          ctx.rotate(Math.PI / 2);
          ctx.beginPath(); ctx.ellipse(0, 0, len * 0.85, 1.0, 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();

      if (!settled && rawP >= 1) {
        settled = true;
        diceObjs.forEach(d => spawnImpact(d.tx, floorY + dieR * 0.72, isNat20 ? 1.55 : 1.0, true));
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar);

        const host = document.getElementById('dice-fx-banner-host');
        if (host) {
          const modTxt = mod > 0 ? ` + ${mod}` : (mod < 0 ? ` − ${Math.abs(mod)}` : '');
          const rawTxt = raw.length > 1 ? ` [${raw.join(', ')}]` : '';
          const critLine = isNat20
            ? `<div style="color:#fde047; font-size:0.84rem; font-weight:900; letter-spacing:1.1px; margin-bottom:2px;">💥 КРИТИЧЕСКИЙ УСПЕХ • НАТ 20!</div>`
            : (isNat1 ? `<div style="color:#f87171; font-size:0.84rem; font-weight:900; letter-spacing:0.8px; margin-bottom:2px;">💀 КРИТИЧЕСКИЙ ПРОВАЛ • НАТ 1</div>` : '');
          const secretTag = isSecret ? `<span style="font-size:0.7rem; background:#2e2438; border:1px solid #7c58a8; color:#e9d5ff; padding:1px 6px; border-radius:6px; margin-left:6px;">🤫 Скрыто (ГМ)</span>` : '';
          const resCol = isNat20 ? '#fde047' : (isNat1 ? '#f87171' : accent);

          host.innerHTML = `
            <div class="dfx5-result-card" style="--dfx-res-col:${resCol};">
              <div style="display:flex; align-items:center; gap:14px; text-align:left;">
                <div style="width:66px; height:66px; flex-shrink:0; border-radius:9px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); display:flex; align-items:center; justify-content:center; padding:4px; box-sizing:border-box;">
                  <img src="${ESC(skin.img || DEFAULT_DICE_SKIN.img)}" alt="${ESC(skin.name)}" style="width:56px; height:56px; object-fit:contain;">
                </div>
                <div style="flex:1; min-width:0;">
                  ${critLine}
                  <div style="font-size:1.45rem; font-weight:900; color:#fff; line-height:1.15;">
                    Итог: <span style="color:${resCol};">${total}</span>${secretTag}
                  </div>
                  <div style="font-size:0.79rem; color:var(--ui-muted,#bbb); margin-top:3px;">
                    ${count}d${sides}${modTxt}${mode === 'adv' ? ' • Преим.' : (mode === 'dis' ? ' • Помеха' : '')}${rawTxt} • <b style="color:${accent};">${ESC(skin.name)}</b>
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:7px; justify-content:center; flex-wrap:wrap; margin-top:11px; padding-top:9px; border-top:1px solid var(--ui-border,#3e372f);">
                <button class="btn-small btn-save" style="padding:5px 13px; font-size:0.78rem;" onclick="event.stopPropagation(); DICE_ROLL_VISUAL(window._dfxLastRollOpts || {});">🎲 Бросить ещё раз</button>
                <button class="btn-small" style="padding:5px 11px; font-size:0.78rem;" onclick="event.stopPropagation(); document.getElementById('dice-fx-overlay')?.remove(); window._diceState.showSkinPicker=true; OPEN_DICE_TRAY();">🎨 Сменить скин</button>
                <button class="btn-small" style="padding:5px 11px; font-size:0.78rem;" onclick="event.stopPropagation(); document.getElementById('dice-fx-overlay')?.remove(); RENDER_DICE_TRAY_IF_OPEN();">Закрыть</button>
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
  // 7. ЛОТОК КУБОВ + ВСТРОЕННЫЙ ВЫБОР СКИНОВ ПРЯМО В КОМНАТЕ (ДЛЯ ГМ И ИГРОКОВ!)
  // ================================================================
  window.OPEN_DICE_TRAY = function() {
    ENSURE_DICE_FX_CSS();
    let m = document.getElementById('dice-tray-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'dice-tray-modal';
      m.style.zIndex = '96500';
      m.innerHTML = `<div class="modal-content" id="dice-tray-content" style="max-width:600px; width:96%; padding:16px 18px;"></div>`;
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
      postToChat: st.postToChat,
      gmSecret: st.gmSecret && IS_GM_ROLE()
    });
  };

  window.DICE_QUICK_PRESET = function(sides, count, mod, mode, label) {
    const st = window._diceState;
    st.sides = sides; st.count = count; st.mod = mod; st.mode = mode || 'normal';
    window.DICE_ROLL_VISUAL({
      sides, count, mod, mode: mode || 'normal', label: label || '',
      postToChat: st.postToChat,
      gmSecret: st.gmSecret && IS_GM_ROLE()
    });
  };

  window.DICE_ROLL_FORMULA_INPUT = function() {
    const inp = document.getElementById('dfx-formula-inp');
    const raw = String((inp && inp.value) || '').trim().toLowerCase().replace(/\s+/g, '');
    if (!raw) return;
    const m = raw.match(/^(\d{0,2})d(\d{1,3})([+-]\d{1,2})?$/);
    if (!m) {
      if (typeof showMessage === 'function') showMessage('🎲 Формат формулы', 'Введите формулу вида <b>2d6+3</b>, <b>1d20+5</b>, <b>4d8-1</b> или <b>d100</b>.');
      return;
    }
    const cnt = Math.max(1, Math.min(6, parseInt(m[1] || '1', 10) || 1));
    const sds = parseInt(m[2], 10);
    const mod = parseInt(m[3] || '0', 10) || 0;
    if (![4, 6, 8, 10, 12, 20, 100].includes(sds)) {
      if (typeof showMessage === 'function') showMessage('🎲 Неизвестный куб', 'Доступны стандартные кубы D&D: <b>d4, d6, d8, d10, d12, d20, d100</b>.');
      return;
    }
    window._diceState.formulaDraft = raw;
    window.DICE_QUICK_PRESET(sds, cnt, mod, 'normal', raw);
  };

  window.DICE_EQUIP_SKIN_IN_TRAY = function(cosId) {
    if (typeof window.PP_EQUIP_COSMETIC === 'function') {
      window.PP_EQUIP_COSMETIC(cosId);
    }
    RENDER_DICE_TRAY();
  };

  function BUILD_INLINE_SKIN_PICKER_HTML() {
    const st = window._diceState;
    if (!st.showSkinPicker) return '';
    const cat = (typeof window.PP_GET_DICE_SKIN_CATALOG === 'function') ? window.PP_GET_DICE_SKIN_CATALOG() : null;
    if (!cat || !cat.skins || !cat.skins.length) {
      return `<div style="padding:10px; font-size:0.8rem; color:var(--ui-muted,#aaa); background:var(--ui-panel2,#161412); border-radius:8px; margin-bottom:10px;">Каталог скинов загружается из профиля...</div>`;
    }
    const rarCols = { common: '#9ca3af', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#fbbf24', mythic: '#ff4d8d' };
    const rarLbls = { all: 'Все', mythic: 'Мифик', legendary: 'Легенда', epic: 'Эпик', rare: 'Редкие', uncommon: 'Необыч.', common: 'Обычн.' };
    const ownedSkins = cat.skins.filter(s => s.owned);
    const filtered = ownedSkins.filter(s => st.skinFilter === 'all' || s.rarity === st.skinFilter);

    return `
      <div style="margin-bottom:12px; text-align:left;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
          <b style="font-size:0.82rem; color:var(--ui-accent,#e6c88c);">🎨 Ваши скины кубов (${ownedSkins.length}/${cat.skins.length}) — смена прямо в комнате:</b>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            ${Object.keys(rarLbls).map(rk => `
              <button class="btn-small ${st.skinFilter === rk ? 'btn-save' : ''}" style="padding:2px 7px; font-size:0.7rem;"
                      onclick="window._diceState.skinFilter='${rk}'; RENDER_DICE_TRAY();">${rarLbls[rk]}</button>
            `).join('')}
          </div>
        </div>
        <div class="dfx5-skin-grid">
          ${filtered.map(s => {
            const isEq = s.id === cat.equippedId;
            const rc = rarCols[s.rarity] || '#9ca3af';
            return `
              <div class="dfx5-skin-tile ${isEq ? 'is-eq' : ''}" onclick="DICE_EQUIP_SKIN_IN_TRAY('${s.id}')" title="Нажмите, чтобы надеть «${ESC(s.name)}»">
                <img src="${ESC(s.img)}" alt="${ESC(s.name)}" style="width:52px; height:52px; object-fit:contain;" loading="lazy">
                <div style="font-size:0.68rem; font-weight:700; color:var(--ui-text,#eee); max-width:96px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ESC(s.name)}</div>
                <div style="display:flex; align-items:center; gap:4px; font-size:0.62rem; color:var(--ui-muted,#aaa);">
                  <span style="width:6px; height:6px; border-radius:50%; background:${rc}; display:inline-block;"></span>
                  <span>${isEq ? '✅ Надет' : 'Выбрать'}</span>
                </div>
              </div>`;
          }).join('') || `<div style="grid-column:1/-1; text-align:center; padding:12px; font-size:0.78rem; color:var(--ui-muted,#888);">Нет открытых скинов этой редкости.</div>`}
        </div>
      </div>`;
  }

  window.RENDER_DICE_TRAY = RENDER_DICE_TRAY;
  function RENDER_DICE_TRAY() {
    const cont = document.getElementById('dice-tray-content');
    if (!cont) return;
    const st = window._diceState;
    const skin = GET_EQUIPPED_SKIN();
    const glow = skin.glow || '#d2b278';
    const isGm = IS_GM_ROLE();
    const inSess = IS_IN_SESSION();
    const diceTypes = [4, 6, 8, 10, 12, 20, 100];

    const histHtml = st.history.length ? st.history.slice(0, 8).map(h => `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:5px 9px; border-radius:7px; background:var(--ui-panel,#221f1c); border:1px solid ${h.isNat20 ? '#fde047' : (h.isNat1 ? '#ef4444' : 'var(--ui-border,#3e372f)')}; font-size:0.79rem;">
        <span>
          ${h.isSecret ? '<span title="Скрытый бросок ГМ">🤫 </span>' : ''}
          <b style="color:${h.isNat20 ? '#fde047' : (h.isNat1 ? '#f87171' : 'var(--ui-accent,#d2b278)')};">${h.total}</b>
          <small style="color:var(--ui-muted,#aaa); margin-left:4px;">(${h.count}d${h.sides}${h.mod > 0 ? '+' + h.mod : (h.mod < 0 ? h.mod : '')}${h.raw.length > 1 ? ` [${h.raw.join(',')}]` : ''})</small>
          ${h.isNat20 ? ' 💥' : (h.isNat1 ? ' 💀' : '')}
        </span>
        <small style="color:var(--ui-muted,#888);">${h.time}</small>
      </div>
    `).join('') : `<div style="font-size:0.8rem; color:var(--ui-muted,#888); text-align:center; padding:10px;">История бросков пуста — сделайте первый 3D-бросок!</div>`;

    cont.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:11px;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.18rem;">🎲 3D-Лоток кубиков D&D ${isGm ? '<small style="font-size:0.74rem; color:var(--ui-accent,#e6c88c);">(Режим ГМ)</small>' : ''}</h2>
        <button class="btn-small" onclick="document.getElementById('dice-tray-modal').classList.remove('active')">✕</button>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:10px; padding:8px 12px; margin-bottom:11px; text-align:left;">
        <div style="display:flex; align-items:center; gap:12px;">
          ${window.DICE_RENDER_SHOWCASE_HTML(skin, 66)}
          <div>
            <div style="font-size:0.72rem; color:var(--ui-muted,#aaa);">Активный 3D-облик кубов:</div>
            <b style="color:${glow}; font-size:0.95rem;">${ESC(skin.name)}</b>
          </div>
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="btn-small ${st.showSkinPicker ? 'btn-save' : ''}" onclick="window._diceState.showSkinPicker=!window._diceState.showSkinPicker; RENDER_DICE_TRAY();">🎨 ${st.showSkinPicker ? 'Скрыть скины' : 'Сменить скин'}</button>
          ${!inSess ? `<button class="btn-small" title="Открыть полную витрину в Профиле" onclick="document.getElementById('dice-tray-modal').classList.remove('active'); if(typeof SET_HUB_MAIN_TAB==='function') SET_HUB_MAIN_TAB('profile'); if(typeof PP_SET_SUBTAB==='function') PP_SET_SUBTAB('customize'); if(typeof PP_SET_CUST_CAT==='function') PP_SET_CUST_CAT('dice');">📚 Все →</button>` : ''}
        </div>
      </div>

      ${BUILD_INLINE_SKIN_PICKER_HTML()}

      <div style="display:flex; gap:5px; flex-wrap:wrap; justify-content:center; margin-bottom:10px;">
        ${diceTypes.map(s => `<button class="btn-small ${st.sides === s ? 'btn-save' : ''}" style="min-width:54px; padding:7px 8px; font-weight:800;" onclick="window._diceState.sides=${s}; if(${s}!==20) window._diceState.mode='normal'; if(${s}===100) window._diceState.count=1; RENDER_DICE_TRAY();">d${s}</button>`).join('')}
      </div>

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:9px; text-align:left;">
        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 10px;">
          <small style="color:var(--ui-muted,#aaa);">Количество кубов:</small>
          <div style="display:flex; align-items:center; gap:6px; margin-top:4px;">
            <button class="btn-small" ${st.sides === 100 ? 'disabled' : ''} onclick="window._diceState.count=Math.max(1,window._diceState.count-1); RENDER_DICE_TRAY();">−</button>
            <b style="min-width:26px; text-align:center;">${st.sides === 100 ? 1 : st.count}</b>
            <button class="btn-small" ${st.sides === 100 ? 'disabled' : ''} onclick="window._diceState.count=Math.min(6,window._diceState.count+1); RENDER_DICE_TRAY();">+</button>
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
        <div style="display:flex; gap:5px; justify-content:center; margin-bottom:9px;">
          <button class="btn-small ${st.mode === 'normal' ? 'btn-save' : ''}" onclick="window._diceState.mode='normal'; RENDER_DICE_TRAY();">Обычный d20</button>
          <button class="btn-small ${st.mode === 'adv' ? 'btn-save' : ''}" onclick="window._diceState.mode='adv'; RENDER_DICE_TRAY();">⬆️ Преимущество</button>
          <button class="btn-small ${st.mode === 'dis' ? 'btn-save' : ''}" onclick="window._diceState.mode='dis'; RENDER_DICE_TRAY();">⬇️ Помеха</button>
        </div>` : ''}

      <div style="display:flex; gap:6px; margin-bottom:9px;">
        <input id="dfx-formula-inp" type="text" value="${ESC(st.formulaDraft || '')}" placeholder="Быстрая формула (напр. 2d6+4 или 1d20+7)..."
               style="flex:1; padding:6px 9px; border-radius:7px; background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); text-align:left;"
               onkeydown="if(event.key==='Enter'){ event.preventDefault(); DICE_ROLL_FORMULA_INPUT(); }">
        <button class="btn-small" onclick="DICE_ROLL_FORMULA_INPUT()">⚡ Бросить</button>
      </div>

      <div style="display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-bottom:10px; font-size:0.81rem; color:var(--ui-muted,#ccc);">
        <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
          <input type="checkbox" ${st.postToChat && !(isGm && st.gmSecret) ? 'checked' : ''} ${isGm && st.gmSecret ? 'disabled' : ''} onchange="window._diceState.postToChat=this.checked;" style="width:auto;">
          Отправлять итог в чат
        </label>
        ${isGm ? `
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; color:var(--ui-accent,#e6c88c);">
            <input type="checkbox" ${st.gmSecret ? 'checked' : ''} onchange="window._diceState.gmSecret=this.checked; RENDER_DICE_TRAY();" style="width:auto;">
            🤫 Скрытый бросок ГМ (за ширмой)
          </label>` : ''}
      </div>

      <button class="btn-save" style="width:100%; padding:11px; font-size:1.02rem; margin-bottom:11px;" onclick="DICE_TRAY_ROLL_NOW()">
        🎲 БРОСИТЬ ${st.mode !== 'normal' ? '2d20 (' + (st.mode === 'adv' ? 'Преимущество' : 'Помеха') + ')' : (st.sides === 100 ? '1d100' : st.count + 'd' + st.sides)}${st.mod > 0 ? ' + ' + st.mod : (st.mod < 0 ? ' − ' + Math.abs(st.mod) : '')}
      </button>

      <div style="text-align:left;">
        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-bottom:5px;">📜 Последние броски:</div>
        <div style="display:flex; flex-direction:column; gap:4px; max-height:145px; overflow-y:auto;">${histHtml}</div>
      </div>
    `;
    window.DICE_ACTIVATE_FX_IN(cont);
  }

  // ================================================================
  // 8. АВТО-ВСТРАИВАНИЕ КНОПКИ КУБОВ В ХАБ, КОМНАТЫ ИГРОКОВ И КОМНАТЫ ГМ!
  // ================================================================
  function INJECT_DICE_BUTTONS() {
    ENSURE_DICE_FX_CSS();

    // 1. Верхняя панель Хаба
    const nav = document.querySelector('.hub-nav-bar');
    if (nav && !nav.querySelector('#dice-hub-nav-btn')) {
      const anchor = nav.querySelector('#sn-hub-nav-btn') || nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
      if (anchor) {
        const btn = document.createElement('button');
        btn.id = 'dice-hub-nav-btn';
        btn.className = 'btn-small';
        btn.title = '3D-Лоток кубиков D&D и скины';
        btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        anchor.after(btn);
      }
    }

    // 2. Левая колонка ИГРОКА в комнате (#left-column)
    const leftCol = document.getElementById('left-column');
    if (leftCol && !leftCol.querySelector('#dice-game-btn')) {
      const btn = document.createElement('button');
      btn.id = 'dice-game-btn';
      btn.textContent = '🎲 Кубики и скины';
      btn.title = 'Открыть 3D-лоток кубиков и сменить скин прямо в комнате';
      btn.onclick = () => window.OPEN_DICE_TRAY();
      const invBtn = leftCol.querySelector('button[onclick*="openInventory"]');
      if (invBtn) invBtn.after(btn);
      else leftCol.appendChild(btn);
    }

    // 3. Левая панель ГЕЙМ-МАСТЕРА в комнате (#gm-left-menu)!
    const gmMenu = document.getElementById('gm-left-menu');
    if (gmMenu && !gmMenu.querySelector('#dice-gm-btn')) {
      const firstPanel = gmMenu.querySelector('.panel');
      const btnWrap = (firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]')) || firstPanel || gmMenu;
      if (btnWrap) {
        const btn = document.createElement('button');
        btn.id = 'dice-gm-btn';
        btn.textContent = '🎲 Кубики и скины (3D)';
        btn.title = '3D-броски кубиков ГМ (в т.ч. скрытые за ширмой) и выбор скина кубов';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        btnWrap.appendChild(btn);
      }
    }
  }

  // Хуки на все точки перерисовки (Лобби + Игровой экран + Меню ГМ)
  ['RENDER_LOBBY_HTML', 'RENDER_GM_LEFT_COLUMN', 'APPLY_ROLE_VIEW'].forEach(fnName => {
    const orig = window[fnName];
    if (typeof orig === 'function') {
      window[fnName] = function() {
        const r = orig.apply(this, arguments);
        INJECT_DICE_BUTTONS();
        return r;
      };
    }
  });

  // Страховочный наблюдатель на случай динамической перерисовки #gm-left-menu из gm.js
  let gmObsScheduled = false;
  const obs = new MutationObserver(() => {
    if (gmObsScheduled) return;
    gmObsScheduled = true;
    requestAnimationFrame(() => {
      gmObsScheduled = false;
      INJECT_DICE_BUTTONS();
    });
  });

  const startWatch = () => {
    INJECT_DICE_BUTTONS();
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startWatch);
  } else {
    startWatch();
  }
})();
