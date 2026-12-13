// ================================================================
// 🎲 AAA 3D-КУБИКИ D&D НА WEBGL (THREE.JS) + ДЕРЕВЯННО-БАРХАТНЫЙ ЛОТОК
//    + СТИХИЙНЫЕ СЛЕДЫ ОТ УДАРА + ОКНО АНИМИРОВАННОГО ОСМОТРА (dice_fx.js v6.0 — Этап 1)
// • Настоящий WebGL PBR-рендер (Three.js): студийный HDRI-свет, мягкие 3D-тени,
//   рельефная гравировка цифр (bumpMap + emissiveMap), фасочные 3D-полиэдры d4–d20 + 2×d10 (d100)
// • Восьмиугольный 3D-лоток стола: лакированный тёмный орех, латунные уголки и глубокий бархат
// • Уникальные 3D-следы стихий на бархате при ударе (пентаграмма, крылья, звёзды, лёд, молнии, воронка, циферблат)
// • Окно анимированного осмотра реликвии в Профиле с уникальной стихией для Легендарных и Мифических кубов
// • Полная поддержка комнат ГМ и Игроков + скрытый бросок ГМ + смена скина прямо в комнате
// ================================================================
(function INIT_DICE_FX_V6() {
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
    mode: 'normal',
    postToChat: true,
    gmSecret: false,
    showSkinPicker: false,
    skinFilter: 'all',
    formulaDraft: '',
    inspectSides: 20,
    history: []
  };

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

  // Резервная автоподгрузка Three.js, если CDN из index.html не успел
  let threeLoadPromise = null;
  function ENSURE_THREE_LOADED() {
    if (window.THREE && window.THREE.WebGLRenderer) return Promise.resolve(window.THREE);
    if (threeLoadPromise) return threeLoadPromise;
    threeLoadPromise = new Promise((resolve) => {
      const urls = [
        'https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js',
        'https://unpkg.com/three@0.147.0/build/three.min.js'
      ];
      const tryNext = (idx) => {
        if (window.THREE && window.THREE.WebGLRenderer) { resolve(window.THREE); return; }
        if (idx >= urls.length) { resolve(null); return; }
        const sc = document.createElement('script');
        sc.src = urls[idx];
        sc.onload = () => resolve(window.THREE || null);
        sc.onerror = () => tryNext(idx + 1);
        document.head.appendChild(sc);
      };
      tryNext(0);
    });
    return threeLoadPromise;
  }

  // ================================================================
  // 1. МАТЕРИАЛЬНЫЙ, СТИХИЙНЫЙ И ДЕКАЛЬНЫЙ ПРОФИЛЬ ДЛЯ КАЖДОГО ИЗ 55 СКИНОВ
  // ================================================================
  function RESOLVE_SKIN_PROFILE(skin) {
    const id = String((skin && skin.id) || '').toLowerCase();
    const rar = (skin && skin.rarity) || 'common';
    const glow = (skin && skin.glow) || '#d2b278';

    // --- ИНДИВИДУАЛЬНЫЕ МИФИКИ И ЛЕГЕНДАРКИ (УНИКАЛЬНАЯ СТИХИЯ + СЛЕД) ---
    if (id === 'dc_leg_hellfire' || id === 'dc_leg_demon_cube') {
      return {
        element: 'hellfire', inspectFx: 'pentagram_fire', impactDecal: 'pentagram_fire',
        elemTitle: '🔥 Адское пламя и огненная пентаграмма', sfxMat: 'fire',
        baseHex: '#230a0a', faceAccent: '#52110e', edgeHex: '#f97316', inkHex: '#fde047',
        emissiveHex: '#ea580c', emissiveInt: 0.72, metalness: 0.45, roughness: 0.36, clearcoat: 0.25,
        pattern: 'cracks_fire', fontStyle: 'gothic', particleCol: '#fb923c', secondCol: '#ef4444'
      };
    }
    if (id === 'dc_leg_dragon_magma' || id === 'dc_leg_dwarven' || id === 'dc_leg_forge_rune') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch',
        elemTitle: '🌋 Раскалённая магма и жар кузницы', sfxMat: 'fire',
        baseHex: '#241410', faceAccent: '#4a1c10', edgeHex: '#fb923c', inkHex: '#fef08a',
        emissiveHex: '#f97316', emissiveInt: 0.62, metalness: 0.55, roughness: 0.34, clearcoat: 0.2,
        pattern: 'cracks_fire', fontStyle: 'rune', particleCol: '#f97316', secondCol: '#fde047'
      };
    }
    if (id === 'dc_leg_seraph') {
      return {
        element: 'seraph', inspectFx: 'seraph_wings', impactDecal: 'wings_gold',
        elemTitle: '🕊️ Золотые крылья Серафима и небесный свет', sfxMat: 'crystal',
        baseHex: '#c89b3c', faceAccent: '#f5dc93', edgeHex: '#fef08a', inkHex: '#ffffff',
        emissiveHex: '#facc15', emissiveInt: 0.42, metalness: 0.85, roughness: 0.18, clearcoat: 0.85,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#fef08a', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_leg_phoenix') {
      return {
        element: 'phoenix', inspectFx: 'phoenix_wings', impactDecal: 'wings_fire',
        elemTitle: '🔥 Крылья Феникса и перья огня', sfxMat: 'fire',
        baseHex: '#7c1d10', faceAccent: '#c2410c', edgeHex: '#fde047', inkHex: '#fffbeb',
        emissiveHex: '#f97316', emissiveInt: 0.6, metalness: 0.62, roughness: 0.24, clearcoat: 0.65,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#fb923c', secondCol: '#fde047'
      };
    }
    if (id === 'dc_leg_solar' || id === 'dc_myt_celestial_halo' || id === 'dc_myt_starcore') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare',
        elemTitle: '☀️ Божественное сияние и солнечный нимб', sfxMat: 'crystal',
        baseHex: '#a37524', faceAccent: '#e6be60', edgeHex: '#fef9c3', inkHex: '#ffffff',
        emissiveHex: '#fde047', emissiveInt: 0.52, metalness: 0.78, roughness: 0.16, clearcoat: 0.9,
        pattern: 'stars', fontStyle: 'serif', particleCol: '#fef08a', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_leg_emerald_dragon') {
      return {
        element: 'jade_dragon', inspectFx: 'jade_dragon', impactDecal: 'jade_vortex',
        elemTitle: '🐉 Изумрудный вихрь Нефритового Дракона', sfxMat: 'crystal',
        baseHex: '#0d3b2a', faceAccent: '#146b48', edgeHex: '#34d399', inkHex: '#ecfccb',
        emissiveHex: '#10b981', emissiveInt: 0.45, metalness: 0.32, roughness: 0.2, clearcoat: 0.9,
        pattern: 'scales', fontStyle: 'rune', particleCol: '#34d399', secondCol: '#a7f3d0'
      };
    }
    if (id === 'dc_myt_star_prism') {
      return {
        element: 'starprism', inspectFx: 'star_constellation', impactDecal: 'star_prism',
        elemTitle: '✦ Звёздная призма и небесные созвездия', sfxMat: 'crystal',
        baseHex: '#142952', faceAccent: '#255c99', edgeHex: '#7dd3fc', inkHex: '#ffffff',
        emissiveHex: '#38bdf8', emissiveInt: 0.56, metalness: 0.35, roughness: 0.1, clearcoat: 1.0, iridescence: 0.85,
        pattern: 'stars', fontStyle: 'astral', particleCol: '#7dd3fc', secondCol: '#fef08a'
      };
    }
    if (id === 'dc_myt_astral_orbit' || id === 'dc_myt_nebula') {
      return {
        element: 'cosmic', inspectFx: 'astral_nebula', impactDecal: 'star_constellation',
        elemTitle: '🌌 Астральная туманность и падающие звёзды', sfxMat: 'arcane',
        baseHex: '#151238', faceAccent: '#38226b', edgeHex: glow, inkHex: '#fef9c3',
        emissiveHex: glow, emissiveInt: 0.55, metalness: 0.42, roughness: 0.14, clearcoat: 0.95, iridescence: 0.5,
        pattern: 'stars', fontStyle: 'astral', particleCol: glow, secondCol: '#e0f2fe'
      };
    }
    if (id === 'dc_myt_chrono' || id === 'dc_myt_astrolabe') {
      return {
        element: 'chrono', inspectFx: 'chrono_clock', impactDecal: 'chrono_dial',
        elemTitle: '⏳ Потоки времени и рунический циферблат', sfxMat: 'metal',
        baseHex: '#1b2842', faceAccent: '#2b4770', edgeHex: '#fbbf24', inkHex: '#fef08a',
        emissiveHex: '#38bdf8', emissiveInt: 0.45, metalness: 0.78, roughness: 0.2, clearcoat: 0.7,
        pattern: 'clockwork', fontStyle: 'astral', particleCol: '#38bdf8', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_void_cube' || id === 'dc_myt_eldritch') {
      return {
        element: 'singularity', inspectFx: 'singularity_rift', impactDecal: 'void_vortex',
        elemTitle: '🌀 Гравитационная воронка и разлом Бездны', sfxMat: 'arcane',
        baseHex: '#100720', faceAccent: '#2d1254', edgeHex: '#c084fc', inkHex: '#f5d0fe',
        emissiveHex: '#9333ea', emissiveInt: 0.65, metalness: 0.4, roughness: 0.16, clearcoat: 0.9,
        pattern: 'cracks_void', fontStyle: 'rune', particleCol: '#c084fc', secondCol: '#f0abfc'
      };
    }
    if (id === 'dc_myt_rainbow_opal') {
      return {
        element: 'opal', inspectFx: 'rainbow_prism', impactDecal: 'opal_burst',
        elemTitle: '🌈 Переливы радужного опала и призмы', sfxMat: 'crystal',
        baseHex: '#2d234a', faceAccent: '#5a438a', edgeHex: '#f9a8d4', inkHex: '#ffffff',
        emissiveHex: '#ec4899', emissiveInt: 0.4, metalness: 0.28, roughness: 0.08, clearcoat: 1.0, iridescence: 1.0,
        pattern: 'opal', fontStyle: 'astral', particleCol: '#f472b6', secondCol: '#38bdf8', prism: true
      };
    }

    // --- ЭПИЧЕСКИЕ И РЕДКИЕ СТИХИЙНЫЕ СКИНЫ ---
    if (id.includes('storm') || id.includes('lightning')) {
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'lightning_burn',
        elemTitle: '⚡ Электрические разряды и грозовой шторм', sfxMat: 'storm',
        baseHex: '#102040', faceAccent: '#1d447a', edgeHex: '#7dd3fc', inkHex: '#f0f9ff',
        emissiveHex: '#38bdf8', emissiveInt: 0.55, metalness: 0.45, roughness: 0.22, clearcoat: 0.7,
        pattern: 'cracks_bolt', fontStyle: 'rune', particleCol: '#7dd3fc', secondCol: '#ffffff'
      };
    }
    if (id.includes('void')) {
      return {
        element: 'void', inspectFx: 'singularity_rift', impactDecal: 'void_vortex',
        elemTitle: '🌀 Тёмная магия Бездны', sfxMat: 'arcane',
        baseHex: '#180d2e', faceAccent: '#391c63', edgeHex: '#a855f7', inkHex: '#f3e8ff',
        emissiveHex: '#7e22ce', emissiveInt: 0.48, metalness: 0.3, roughness: 0.26, clearcoat: 0.6,
        pattern: 'cracks_void', fontStyle: 'rune', particleCol: '#a855f7', secondCol: '#e879f9'
      };
    }
    if (id.includes('blood') || id.includes('ruby')) {
      return {
        element: 'blood', inspectFx: 'blood_pulse', impactDecal: 'blood_rune',
        elemTitle: '🩸 Пульсация кровавого рубина', sfxMat: 'crystal',
        baseHex: '#3d0811', faceAccent: '#7f1222', edgeHex: '#fb7185', inkHex: '#fff1f2',
        emissiveHex: '#dc2626', emissiveInt: 0.44, metalness: 0.22, roughness: 0.14, clearcoat: 0.95,
        pattern: 'gem', fontStyle: 'gothic', particleCol: '#ef4444', secondCol: '#fda4af'
      };
    }
    if (id.includes('starlight')) {
      return {
        element: 'cosmic', inspectFx: 'star_constellation', impactDecal: 'star_constellation',
        elemTitle: '✨ Мерцание звёздного света', sfxMat: 'arcane',
        baseHex: '#161b42', faceAccent: '#2c397a', edgeHex: '#a5b4fc', inkHex: '#ffffff',
        emissiveHex: '#818cf8', emissiveInt: 0.45, metalness: 0.35, roughness: 0.18, clearcoat: 0.85,
        pattern: 'stars', fontStyle: 'astral', particleCol: '#a5b4fc', secondCol: '#fef08a'
      };
    }
    if (id.includes('ice') || id.includes('frost') || id.includes('sapphire') || id.includes('saph') || id.includes('seaglass') || id.includes('aqua')) {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime',
        elemTitle: '❄️ Морозный кристалл и иней', sfxMat: 'crystal',
        baseHex: '#113454', faceAccent: '#1e6394', edgeHex: '#bae6fd', inkHex: '#ffffff',
        emissiveHex: '#0284c7', emissiveInt: 0.28, metalness: 0.15, roughness: 0.12, clearcoat: 0.95,
        pattern: 'gem', fontStyle: 'serif', particleCol: '#7dd3fc', secondCol: '#ffffff'
      };
    }
    if (id.includes('amethyst')) {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🔮 Тайный кристалл аметиста', sfxMat: 'crystal',
        baseHex: '#2c124a', faceAccent: '#5c2694', edgeHex: '#d8b4fe', inkHex: '#ffffff',
        emissiveHex: '#9333ea', emissiveInt: 0.32, metalness: 0.18, roughness: 0.14, clearcoat: 0.95,
        pattern: 'gem', fontStyle: 'astral', particleCol: '#c084fc', secondCol: '#f5d0fe'
      };
    }
    if (id.includes('bramble') || id.includes('forest') || id.includes('necrotic') || id.includes('jade')) {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '🌿 Магия леса и изумрудные споры', sfxMat: 'crystal',
        baseHex: '#113022', faceAccent: '#1e5c3d', edgeHex: glow, inkHex: '#ecfccb',
        emissiveHex: '#16a34a', emissiveInt: rar === 'epic' ? 0.36 : 0.14, metalness: 0.18, roughness: 0.28, clearcoat: 0.55,
        pattern: 'rune_ring', fontStyle: 'rune', particleCol: glow, secondCol: '#bbf7d0'
      };
    }
    if (id.includes('clockwork') || id.includes('steampunk') || id.includes('brass') || id.includes('copper') || id.includes('patina') || id.includes('iron') || id.includes('bronze') || id.includes('rustrock')) {
      return {
        element: 'metal', inspectFx: (rar === 'rare' ? 'chrono_clock' : 'none'), impactDecal: (rar === 'rare' ? 'gear_imprint' : 'dust'),
        elemTitle: rar === 'rare' ? '⚙️ Латунные шестерни и пар' : '⚒️ Кованый металл', sfxMat: 'metal',
        baseHex: '#332b24', faceAccent: '#574736', edgeHex: glow, inkHex: '#fffbeb',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.84, roughness: 0.32, clearcoat: 0.25,
        pattern: (id.includes('clockwork') || id.includes('steampunk')) ? 'clockwork' : 'metal',
        fontStyle: 'serif', particleCol: glow, secondCol: '#fef3c7'
      };
    }
    if (id.includes('wood') || id.includes('bone') || id.includes('ivory') || id.includes('leather')) {
      const isBone = id.includes('bone') || id.includes('ivory');
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: isBone ? '🦴 Резная кость' : '🪵 Натуральное дерево / кожа', sfxMat: 'wood',
        baseHex: isBone ? '#8a7a63' : '#3d2415', faceAccent: isBone ? '#cfc0a5' : '#6b4024',
        edgeHex: isBone ? '#f5ead6' : '#b88652', inkHex: isBone ? '#24180f' : '#fef3c7',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.06, roughness: 0.72, clearcoat: isBone ? 0.22 : 0.1,
        pattern: isBone ? 'bone' : 'wood', fontStyle: 'serif', particleCol: '#d6c3a5', secondCol: '#a68b67'
      };
    }
    const isObs = id.includes('obsidian');
    const isTer = id.includes('terracotta');
    return {
      element: 'none', inspectFx: 'none', impactDecal: 'dust',
      elemTitle: isObs ? '🌑 Вулканический обсидиан' : '🪨 Резной камень', sfxMat: 'stone',
      baseHex: isObs ? '#12151f' : (isTer ? '#5c2e1f' : '#33343a'),
      faceAccent: isObs ? '#272f42' : (isTer ? '#944f34' : '#575963'),
      edgeHex: glow, inkHex: '#f1f5f9',
      emissiveHex: '#000000', emissiveInt: 0, metalness: isObs ? 0.28 : 0.1, roughness: isObs ? 0.16 : 0.78, clearcoat: isObs ? 0.9 : 0.05,
      pattern: 'stone', fontStyle: 'serif', particleCol: glow, secondCol: '#cbd5e1'
    };
  }

  // ================================================================
  // 2. МАТЕМАТИКА ЗАМКНУТЫХ 3D-ПОЛИЭДРОВ СО СКОШЕННЫМИ ФАСКАМИ (d4–d20)
  // ================================================================
  function v3Norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function DEFINE_POLY_DATA(name, vertsRaw, facesRaw, inset = 0.875) {
    const verts = vertsRaw.map(v3Norm);
    const faces = facesRaw.map(fRaw => {
      const c = [0, 0, 0];
      fRaw.forEach(i => { c[0] += verts[i][0]; c[1] += verts[i][1]; c[2] += verts[i][2]; });
      c[0] /= fRaw.length; c[1] /= fRaw.length; c[2] /= fRaw.length;
      let n = v3Cross(v3Sub(verts[fRaw[1]], verts[fRaw[0]]), v3Sub(verts[fRaw[2]], verts[fRaw[0]]));
      const idx = v3Dot(n, c) < 0 ? fRaw.slice().reverse() : fRaw.slice();
      n = v3Norm(v3Cross(v3Sub(verts[idx[1]], verts[idx[0]]), v3Sub(verts[idx[2]], verts[idx[0]])));

      let upDir = v3Sub(verts[idx[0]], c);
      if (idx.length === 4 && name !== 'd10') {
        upDir = [
          (verts[idx[0]][0] + verts[idx[1]][0]) * 0.5 - c[0],
          (verts[idx[0]][1] + verts[idx[1]][1]) * 0.5 - c[1],
          (verts[idx[0]][2] + verts[idx[1]][2]) * 0.5 - c[2]
        ];
      }
      const fy0 = v3Norm(upDir);
      const fx = v3Norm(v3Cross(fy0, n));
      const fy = v3Norm(v3Cross(n, fx));

      // Полигон грани в 2D для идеального UV и для рисования окантовки в текстуре!
      const pts2 = idx.map(vi => [v3Dot(v3Sub(verts[vi], c), fx), v3Dot(v3Sub(verts[vi], c), fy)]);
      const maxR = Math.max(...pts2.map(p => Math.hypot(p[0], p[1]))) || 1;
      const uvs = pts2.map(p => [0.5 + (p[0] / maxR) * 0.44, 0.5 + (p[1] / maxR) * 0.44]);

      return { idx, center: c, normal: n, fx, fy, uvs };
    });

    // Считаем матрицу поворота, которая ставит грань 0 ровно вверх (+Y), правый край -> +X, верх цифры -> -Z
    const f0 = faces[0];
    // R = M_target * M_local^T, где столбцы M_target = [(1,0,0), (0,0,-1), (0,1,0)], столбцы M_local = [f0.fx, f0.fy, f0.normal]
    // Проверим: R * f0.fx = (1,0,0), R * f0.fy = (0,0,-1), R * f0.normal = (0,1,0)
    const r00 = f0.fx[0], r01 = f0.fx[1], r02 = f0.fx[2];
    const r10 = f0.normal[0], r11 = f0.normal[1], r12 = f0.normal[2];
    const r20 = -f0.fy[0], r21 = -f0.fy[1], r22 = -f0.fy[2];

    // Точный нижний уровень Y после поворота, чтобы куб стоял ровно на бархате (y = 0)
    let minY = 1e9;
    verts.forEach(v => {
      const vy = r10 * v[0] + r11 * v[1] + r12 * v[2];
      if (vy < minY) minY = vy;
    });

    return {
      name, verts, faces, inset,
      rotMat3: [r00, r01, r02, r10, r11, r12, r20, r21, r22],
      restYUnit: Math.max(0.55, -minY)
    };
  }

  const POLY_DEFS = (function() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const d4 = DEFINE_POLY_DATA('d4',
      [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
      [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]], 0.88
    );
    const d6 = DEFINE_POLY_DATA('d6',
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]], 0.86
    );
    const d8 = DEFINE_POLY_DATA('d8',
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
      [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]], 0.88
    );
    const v10 = [[0, 1, 0], [0, -1, 0]];
    for (let k = 0; k < 5; k++) { const a = k * 2 * Math.PI / 5; v10.push([0.96 * Math.cos(a), 0.105, 0.96 * Math.sin(a)]); }
    for (let k = 0; k < 5; k++) { const a = (k + 0.5) * 2 * Math.PI / 5; v10.push([0.96 * Math.cos(a), -0.105, 0.96 * Math.sin(a)]); }
    const f10 = [];
    for (let k = 0; k < 5; k++) {
      const u0 = 2 + k, u1 = 2 + (k + 1) % 5, l0 = 7 + k, lp = 7 + (k + 4) % 5;
      f10.push([0, u0, l0, u1]);
      f10.push([1, l0, u0, lp]);
    }
    const d10 = DEFINE_POLY_DATA('d10', v10, f10, 0.88);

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
    const d20 = DEFINE_POLY_DATA('d20', v20Raw, f20Raw, 0.885);

    const v20n = v20Raw.map(v3Norm);
    const v12Raw = f20Raw.map(f => v3Norm([
      (v20n[f[0]][0] + v20n[f[1]][0] + v20n[f[2]][0]) / 3,
      (v20n[f[0]][1] + v20n[f[1]][1] + v20n[f[2]][1]) / 3,
      (v20n[f[0]][2] + v20n[f[1]][2] + v20n[f[2]][2]) / 3
    ]));
    const f12Raw = [];
    for (let vi = 0; vi < v20n.length; vi++) {
      const inc = [];
      f20Raw.forEach((f, fi) => { if (f.includes(vi)) inc.push(fi); });
      const axis = v20n[vi];
      const ref = Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      const u = v3Norm(v3Cross(axis, ref));
      const w = v3Cross(axis, u);
      inc.sort((a, b) => Math.atan2(v3Dot(v12Raw[a], w), v3Dot(v12Raw[a], u)) - Math.atan2(v3Dot(v12Raw[b], w), v3Dot(v12Raw[b], u)));
      f12Raw.push(inc);
    }
    const d12 = DEFINE_POLY_DATA('d12', v12Raw, f12Raw, 0.885);

    return { 4: d4, 6: d6, 8: d8, 10: d10, 12: d12, 20: d20 };
  })();

  const GEOM_CACHE = {};
  function GET_BEVELED_GEOMETRY(THREE, sidesKey) {
    if (GEOM_CACHE[sidesKey]) return GEOM_CACHE[sidesKey];
    const def = POLY_DEFS[sidesKey] || POLY_DEFS[20];
    const { verts, faces, inset } = def;

    const positions = [];
    const normals = [];
    const uvs = [];
    const geom = new THREE.BufferGeometry();

    // Inset-вершины для каждой грани
    const insetPos = {};
    faces.forEach((f, fi) => {
      f.idx.forEach(vi => {
        insetPos[`${fi}_${vi}`] = [
          verts[vi][0] * inset + f.center[0] * (1 - inset),
          verts[vi][1] * inset + f.center[1] * (1 - inset),
          verts[vi][2] * inset + f.center[2] * (1 - inset)
        ];
      });
    });

    const pushTri = (p0, p1, p2, n0, n1, n2, uv0, uv1, uv2) => {
      positions.push(...p0, ...p1, ...p2);
      normals.push(...n0, ...n1, ...n2);
      uvs.push(...uv0, ...uv1, ...uv2);
    };

    // Группы материалов 0..(N-1) — сами грани с цифрами!
    let cursor = 0;
    faces.forEach((f, fi) => {
      const start = cursor;
      const m = f.idx.length;
      const p0 = insetPos[`${fi}_${f.idx[0]}`];
      const uv0 = f.uvs[0];
      for (let j = 1; j < m - 1; j++) {
        const p1 = insetPos[`${fi}_${f.idx[j]}`];
        const p2 = insetPos[`${fi}_${f.idx[j + 1]}`];
        pushTri(p0, p1, p2, f.normal, f.normal, f.normal, uv0, f.uvs[j], f.uvs[j + 1]);
        cursor += 3;
      }
      geom.addGroup(start, cursor - start, fi);
    });

    // Группа материала N — ВСЕ скошенные рёбра-фаски и углы (ловят студийный блик металла/магмы/хрусталя!)
    const bevelStart = cursor;
    const edgeToFace = {};
    faces.forEach((f, fi) => {
      const m = f.idx.length;
      for (let j = 0; j < m; j++) {
        edgeToFace[`${f.idx[j]}_${f.idx[(j + 1) % m]}`] = fi;
      }
    });

    // Фаски по рёбрам
    Object.keys(edgeToFace).forEach(ek => {
      const [uS, vS] = ek.split('_');
      const u = parseInt(uS, 10), v = parseInt(vS, 10);
      if (u >= v) return;
      const fi1 = edgeToFace[ek];
      const fi2 = edgeToFace[`${v}_${u}`];
      if (fi2 === undefined) return;
      const p1u = insetPos[`${fi1}_${u}`];
      const p1v = insetPos[`${fi1}_${v}`];
      const p2u = insetPos[`${fi2}_${u}`];
      const p2v = insetPos[`${fi2}_${v}`];
      const nB = v3Norm(v3Cross(v3Sub(p1u, p1v), v3Sub(p2u, p1v)));
      pushTri(p1v, p1u, p2u, nB, nB, nB, [0, 0], [1, 0], [1, 1]);
      pushTri(p1v, p2u, p2v, nB, nB, nB, [0, 0], [1, 1], [0, 1]);
      cursor += 6;
    });

    // Фаски на углах (вершинах)
    verts.forEach((axis, vi) => {
      const inc = [];
      faces.forEach((f, fi) => { if (f.idx.includes(vi)) inc.push(fi); });
      const ref = Math.abs(axis[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0];
      const ux = v3Norm(v3Cross(axis, ref));
      const uy = v3Cross(axis, ux);
      const pts = inc.map(fi => insetPos[`${fi}_${vi}`]);
      pts.sort((a, b) => Math.atan2(v3Dot(v3Sub(a, axis), uy), v3Dot(v3Sub(a, axis), ux)) - Math.atan2(v3Dot(v3Sub(b, axis), uy), v3Dot(v3Sub(b, axis), ux)));
      let nC = v3Norm(v3Cross(v3Sub(pts[1], pts[0]), v3Sub(pts[2], pts[0])));
      if (v3Dot(nC, axis) < 0) {
        pts.reverse();
        nC = v3Norm(v3Cross(v3Sub(pts[1], pts[0]), v3Sub(pts[2], pts[0])));
      }
      for (let j = 1; j < pts.length - 1; j++) {
        pushTri(pts[0], pts[j], pts[j + 1], nC, nC, nC, [0.5, 0.5], [0.5, 0.5], [0.5, 0.5]);
        cursor += 3;
      }
    });

    geom.addGroup(bevelStart, cursor - bevelStart, faces.length);
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.computeBoundingSphere();
    GEOM_CACHE[sidesKey] = geom;
    return geom;
  }

  // ================================================================
  // 3. ПРОЦЕДУРНЫЕ PBR-ТЕКСТУРЫ: HDRI СТУДИЯ, ОРЕХОВО-БАРХАТНЫЙ ЛОТОК,
  //    РЕЛЬЕФНЫЕ ГРАНИ КУБА И СТИХИЙНЫЕ ДЕКАЛИ НА БАРХАТЕ
  // ================================================================
  function CREATE_STUDIO_ENVMAP(THREE, renderer) {
    const cv = document.createElement('canvas');
    cv.width = 512; cv.height = 256;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#2a2438');
    bg.addColorStop(0.45, '#19151d');
    bg.addColorStop(0.65, '#141115');
    bg.addColorStop(1, '#09070a');
    c.fillStyle = bg;
    c.fillRect(0, 0, 512, 256);

    const addSoftbox = (x, y, rx, ry, col, a) => {
      const g = c.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
      g.addColorStop(0, HEX_RGBA(col, a));
      g.addColorStop(0.45, HEX_RGBA(col, a * 0.42));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(x, y); c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2); c.fill();
      c.restore();
    };
    // Тёплый главный софтбокс таверны + холодный контровой блик + яркие студийные полосы для отражений металла
    addSoftbox(140, 54, 110, 48, '#fff4dc', 0.98);
    addSoftbox(385, 68, 92, 42, '#c7e3ff', 0.85);
    addSoftbox(256, 26, 150, 22, '#ffffff', 0.65);
    addSoftbox(90, 140, 70, 30, '#f59e0b', 0.35);
    addSoftbox(420, 145, 70, 30, '#818cf8', 0.3);

    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const envRT = pmrem.fromEquirectangular(tex);
    tex.dispose();
    pmrem.dispose();
    return envRT.texture;
  }

  let TRAY_TEX_CACHE = null;
  function GET_TRAY_TEXTURES(THREE) {
    if (TRAY_TEX_CACHE) return TRAY_TEX_CACHE;

    // 1. Глубокий бархат таверны (цвет + ворсистый bump)
    const vCv = document.createElement('canvas'); vCv.width = 512; vCv.height = 512;
    const vc = vCv.getContext('2d');
    const vg = vc.createRadialGradient(256, 256, 20, 256, 256, 320);
    vg.addColorStop(0, '#1e352b');   // благородный глубокий изумрудно-таверновый бархат
    vg.addColorStop(0.55, '#13241d');
    vg.addColorStop(1, '#09120f');
    vc.fillStyle = vg; vc.fillRect(0, 0, 512, 512);

    const vbCv = document.createElement('canvas'); vbCv.width = 512; vbCv.height = 512;
    const vbc = vbCv.getContext('2d');
    vbc.fillStyle = '#808080'; vbc.fillRect(0, 0, 512, 512);

    // Микро-ворс бархата
    for (let i = 0; i < 16000; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const b = Math.random() > 0.5 ? 1 : 0;
      vc.fillStyle = b ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
      vc.fillRect(x, y, 2, 1.5);
      vbc.fillStyle = b ? 'rgba(215,215,215,0.22)' : 'rgba(45,45,45,0.22)';
      vbc.fillRect(x, y, 2, 2);
    }
    // Золотая тисненая восьмиугольная кайма на сукне
    const drawOct = (ctx2, r, col, lw) => {
      ctx2.strokeStyle = col; ctx2.lineWidth = lw;
      ctx2.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 8) + k * (Math.PI / 4);
        const px = 256 + Math.cos(a) * r, py = 256 + Math.sin(a) * r;
        if (k === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
      }
      ctx2.closePath(); ctx2.stroke();
    };
    drawOct(vc, 224, 'rgba(210,178,120,0.34)', 3);
    drawOct(vc, 212, 'rgba(210,178,120,0.16)', 1.5);
    drawOct(vbc, 224, '#303030', 4);

    const velvetMap = new THREE.CanvasTexture(vCv);
    velvetMap.encoding = THREE.sRGBEncoding;
    const velvetBump = new THREE.CanvasTexture(vbCv);

    // 2. Лакированное тёмное дерево (орех) для бортиков лотка
    const wCv = document.createElement('canvas'); wCv.width = 512; wCv.height = 256;
    const wc = wCv.getContext('2d');
    const wg = wc.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#3a2214'); wg.addColorStop(0.5, '#2b170c'); wg.addColorStop(1, '#1e0f07');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);

    const wbCv = document.createElement('canvas'); wbCv.width = 512; wbCv.height = 256;
    const wbc = wbCv.getContext('2d');
    wbc.fillStyle = '#808080'; wbc.fillRect(0, 0, 512, 256);

    for (let y = 0; y < 256; y += 2) {
      const wave = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.043) * 0.5;
      wc.strokeStyle = wave > 0 ? `rgba(110,66,36,${0.12 + wave * 0.12})` : `rgba(14,7,3,${0.18 - wave * 0.14})`;
      wc.lineWidth = 1.6;
      wc.beginPath();
      for (let x = 0; x <= 512; x += 24) {
        const dy = Math.sin(x * 0.02 + y * 0.05) * 4;
        if (x === 0) wc.moveTo(x, y + dy); else wc.lineTo(x, y + dy);
      }
      wc.stroke();
      wbc.strokeStyle = wave > 0 ? 'rgba(175,175,175,0.22)' : 'rgba(70,70,70,0.22)';
      wbc.lineWidth = 1.5;
      wbc.beginPath(); wbc.moveTo(0, y); wbc.lineTo(512, y); wbc.stroke();
    }
    const woodMap = new THREE.CanvasTexture(wCv);
    woodMap.encoding = THREE.sRGBEncoding;
    woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
    const woodBump = new THREE.CanvasTexture(wbCv);
    woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

    TRAY_TEX_CACHE = { velvetMap, velvetBump, woodMap, woodBump };
    return TRAY_TEX_CACHE;
  }

  function BUILD_WOOD_VELVET_TRAY(THREE, trayRadius = 3.55) {
    const group = new THREE.Group();
    const { velvetMap, velvetBump, woodMap, woodBump } = GET_TRAY_TEXTURES(THREE);

    // Восьмиугольное бархатное дно (повернуто на Math.PI/8 чтобы грани были ровными сверху/снизу/слева/справа)
    const floorGeom = new THREE.CylinderGeometry(trayRadius, trayRadius, 0.16, 8);
    const floorMat = new THREE.MeshStandardMaterial({
      map: velvetMap, bumpMap: velvetBump, bumpScale: 0.035,
      roughness: 0.92, metalness: 0.04
    });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.08;
    floor.rotation.y = Math.PI / 8;
    floor.receiveShadow = true;
    group.add(floor);

    // 8 массивных деревянных бортиков + 8 латунных угловых накладок с клёпками
    const woodMat = new THREE.MeshPhysicalMaterial({
      map: woodMap, bumpMap: woodBump, bumpScale: 0.025,
      roughness: 0.34, metalness: 0.08, clearcoat: 0.58, clearcoatRoughness: 0.24
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd8b26a, metalness: 0.9, roughness: 0.24
    });

    const sideLen = 2 * trayRadius * Math.sin(Math.PI / 8) + 0.32;
    const apothem = trayRadius * Math.cos(Math.PI / 8) + 0.16;
    const wallH = 0.62;
    const wallT = 0.38;

    const wallGeom = new THREE.BoxGeometry(sideLen, wallH, wallT);
    const lipGeom = new THREE.BoxGeometry(sideLen + 0.06, 0.09, wallT + 0.08);
    const cornerGeom = new THREE.CylinderGeometry(0.24, 0.27, wallH + 0.06, 6);
    const rivetGeom = new THREE.SphereGeometry(0.065, 10, 8);

    for (let k = 0; k < 8; k++) {
      const ang = k * (Math.PI / 4);
      const wall = new THREE.Mesh(wallGeom, woodMat);
      wall.position.set(Math.sin(ang) * apothem, wallH * 0.42, Math.cos(ang) * apothem);
      wall.rotation.y = ang;
      wall.castShadow = true; wall.receiveShadow = true;
      group.add(wall);

      // Верхняя лакированная фаска-поручень
      const lip = new THREE.Mesh(lipGeom, woodMat);
      lip.position.set(Math.sin(ang) * apothem, wallH * 0.92, Math.cos(ang) * apothem);
      lip.rotation.y = ang;
      lip.castShadow = true; lip.receiveShadow = true;
      group.add(lip);

      // Латунный уголок на стыке бортиков
      const cAng = ang + Math.PI / 8;
      const cDist = trayRadius + 0.17;
      const corner = new THREE.Mesh(cornerGeom, brassMat);
      corner.position.set(Math.sin(cAng) * cDist, wallH * 0.44, Math.cos(cAng) * cDist);
      corner.castShadow = true; corner.receiveShadow = true;
      group.add(corner);

      const rivet = new THREE.Mesh(rivetGeom, brassMat);
      rivet.position.set(Math.sin(cAng) * cDist, wallH * 0.97, Math.cos(cAng) * cDist);
      group.add(rivet);
    }

    return group;
  }

  // Генератор рельефных текстур для КАЖДОЙ ГРАНИ куба (albedo + bumpMap + emissiveMap)
  function CREATE_FACE_MATERIAL(THREE, label, faceUvs, prof, sides, isWinCrit20, isWinCrit1) {
    const sz = 256;
    const cMap = document.createElement('canvas'); cMap.width = sz; cMap.height = sz;
    const cm = cMap.getContext('2d');

    const cBump = document.createElement('canvas'); cBump.width = sz; cBump.height = sz;
    const cb = cBump.getContext('2d');

    const cEm = document.createElement('canvas'); cEm.width = sz; cEm.height = sz;
    const ce = cEm.getContext('2d');

    // 1. Базовая заливка материала грани
    const gBg = cm.createRadialGradient(sz * 0.42, sz * 0.36, 12, sz * 0.5, sz * 0.5, sz * 0.65);
    gBg.addColorStop(0, prof.faceAccent);
    gBg.addColorStop(1, prof.baseHex);
    cm.fillStyle = gBg; cm.fillRect(0, 0, sz, sz);

    cb.fillStyle = '#a8a8a8'; cb.fillRect(0, 0, sz, sz);
    ce.fillStyle = '#000000'; ce.fillRect(0, 0, sz, sz);

    // 2. Фактура материала (трещины, волокна, звёзды, шестерёнки, чешуя, камень)
    const pat = prof.pattern || 'stone';
    if (pat === 'wood' || pat === 'bone') {
      for (let i = 0; i < 42; i++) {
        const y = (i / 42) * sz;
        cm.strokeStyle = pat === 'bone' ? 'rgba(60,45,30,0.08)' : 'rgba(20,10,4,0.22)';
        cm.lineWidth = 1.5 + (i % 3);
        cm.beginPath(); cm.moveTo(0, y); cm.bezierCurveTo(sz * 0.33, y + 8, sz * 0.66, y - 8, sz, y); cm.stroke();
        cb.strokeStyle = 'rgba(70,70,70,0.28)';
        cb.beginPath(); cb.moveTo(0, y); cb.lineTo(sz, y); cb.stroke();
      }
    } else if (pat === 'stone' || pat === 'metal') {
      for (let i = 0; i < 420; i++) {
        const x = Math.random() * sz, y = Math.random() * sz, r = 1 + Math.random() * 2.5;
        cm.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.12)';
        cm.fillRect(x, y, r, r);
        cb.fillStyle = i % 2 === 0 ? 'rgba(205,205,205,0.25)' : 'rgba(65,65,65,0.25)';
        cb.fillRect(x, y, r, r);
      }
    } else if (pat === 'cracks_fire' || pat === 'cracks_void' || pat === 'cracks_bolt') {
      const crCol = pat === 'cracks_fire' ? '#fb923c' : (pat === 'cracks_void' ? '#c084fc' : '#7dd3fc');
      for (let k = 0; k < 5; k++) {
        let px = 30 + Math.random() * (sz - 60), py = 30 + Math.random() * (sz - 60);
        cm.strokeStyle = HEX_RGBA(crCol, 0.72); cm.lineWidth = 2.2;
        cb.strokeStyle = '#181818'; cb.lineWidth = 4;
        ce.strokeStyle = crCol; ce.lineWidth = 2.6;
        cm.beginPath(); cb.beginPath(); ce.beginPath();
        cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
        for (let s = 0; s < 4; s++) {
          px += (Math.random() - 0.5) * 65; py += (Math.random() - 0.5) * 65;
          cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py);
        }
        cm.stroke(); cb.stroke(); ce.stroke();
      }
    } else if (pat === 'stars' || pat === 'opal') {
      for (let i = 0; i < 42; i++) {
        const x = 18 + Math.random() * (sz - 36), y = 18 + Math.random() * (sz - 36);
        const r = 0.8 + Math.random() * 2.2;
        const sc = pat === 'opal' ? ['#f9a8d4', '#fde047', '#34d399', '#7dd3fc', '#c084fc'][i % 5] : (i % 3 === 0 ? '#fef08a' : '#e0f2fe');
        cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.15, 0, Math.PI * 2); ce.fill();
      }
    } else if (pat === 'clockwork') {
      cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.32); cm.lineWidth = 2;
      cb.strokeStyle = '#555555'; cb.lineWidth = 3;
      cm.beginPath(); cm.arc(sz * 0.5, sz * 0.5, sz * 0.31, 0, Math.PI * 2); cm.stroke();
      cb.beginPath(); cb.arc(sz * 0.5, sz * 0.5, sz * 0.31, 0, Math.PI * 2); cb.stroke();
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        cm.beginPath();
        cm.moveTo(sz * 0.5 + Math.cos(a) * sz * 0.27, sz * 0.5 + Math.sin(a) * sz * 0.27);
        cm.lineTo(sz * 0.5 + Math.cos(a) * sz * 0.34, sz * 0.5 + Math.sin(a) * sz * 0.34);
        cm.stroke();
      }
    } else if (pat === 'scales') {
      cm.strokeStyle = 'rgba(134,239,172,0.18)'; cm.lineWidth = 1.5;
      for (let r = 0; r < 8; r++) {
        for (let c2 = 0; c2 < 8; c2++) {
          const sx = c2 * 36 + (r % 2) * 18, sy = r * 30;
          cm.beginPath(); cm.arc(sx, sy, 18, 0, Math.PI); cm.stroke();
        }
      }
    }

    // 3. Декоративная внутренняя гравированная окантовка по точному контуру грани (UV-полигон!)
    const tracePoly = (ctx2, shrink) => {
      ctx2.beginPath();
      faceUvs.forEach((uv, i) => {
        const px = (0.5 + (uv[0] - 0.5) * shrink) * sz;
        const py = (1 - (0.5 + (uv[1] - 0.5) * shrink)) * sz;
        if (i === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
      });
      ctx2.closePath();
    };
    tracePoly(cm, 0.87);
    cm.strokeStyle = HEX_RGBA(isWinCrit20 ? '#fde047' : (isWinCrit1 ? '#ef4444' : prof.edgeHex), 0.72);
    cm.lineWidth = 3.2; cm.stroke();

    tracePoly(cb, 0.87);
    cb.strokeStyle = '#363636'; cb.lineWidth = 4.5; cb.stroke();

    if (prof.emissiveInt > 0.1 || isWinCrit20 || isWinCrit1) {
      tracePoly(ce, 0.87);
      ce.strokeStyle = isWinCrit20 ? '#fde047' : (isWinCrit1 ? '#ef4444' : prof.emissiveHex);
      ce.lineWidth = 3; ce.stroke();
    }

    // 4. Глубоко выгравированная ЦИФРА строго в центре грани!
    const txt = String(label);
    const fontFamily = prof.fontStyle === 'gothic' ? '"Palatino Linotype", Georgia, serif'
      : (prof.fontStyle === 'astral' ? '"Trebuchet MS", Georgia, serif' : 'Georgia, serif');
    const baseFont = sides >= 20 ? 84 : (sides >= 12 ? 96 : (sides === 10 ? 88 : 112));
    const fontPx = txt.length >= 2 ? Math.round(baseFont * 0.84) : baseFont;
    const inkCol = isWinCrit20 ? '#fef9c3' : (isWinCrit1 ? '#fecaca' : prof.inkHex);

    // Рельефное углубление цифры на bumpMap (чёрное = вдавлено в материал, светлый ободок = край фаски)
    cb.font = `900 ${fontPx}px ${fontFamily}`;
    cb.textAlign = 'center'; cb.textBaseline = 'middle';
    cb.strokeStyle = '#e8e8e8'; cb.lineWidth = 6; cb.strokeText(txt, sz * 0.5, sz * 0.52);
    cb.fillStyle = '#0e0e0e'; cb.fillText(txt, sz * 0.5, sz * 0.52);

    // Цветная цифра с контуром глубины на albedo
    cm.font = `900 ${fontPx}px ${fontFamily}`;
    cm.textAlign = 'center'; cm.textBaseline = 'middle';
    cm.strokeStyle = 'rgba(0,0,0,0.65)'; cm.lineWidth = 6; cm.strokeText(txt, sz * 0.5, sz * 0.52);
    cm.fillStyle = inkCol; cm.fillText(txt, sz * 0.5, sz * 0.52);

    // Подсветка цифры на emissiveMap для магических / стихийных / критовых кубов
    if (prof.emissiveInt > 0.15 || isWinCrit20 || isWinCrit1) {
      ce.font = `900 ${fontPx}px ${fontFamily}`;
      ce.textAlign = 'center'; ce.textBaseline = 'middle';
      ce.fillStyle = isWinCrit20 ? '#fde047' : (isWinCrit1 ? '#ef4444' : prof.inkHex);
      ce.fillText(txt, sz * 0.5, sz * 0.52);
    }

    // Подчёркивание для 6 и 9
    if (txt === '6' || txt === '9') {
      const barW = fontPx * 0.44, barH = Math.max(5, fontPx * 0.08), barY = sz * 0.52 + fontPx * 0.46;
      cm.fillStyle = inkCol; cm.fillRect(sz * 0.5 - barW / 2, barY, barW, barH);
      cb.fillStyle = '#101010'; cb.fillRect(sz * 0.5 - barW / 2, barY, barW, barH);
      if (prof.emissiveInt > 0.15 || isWinCrit20 || isWinCrit1) {
        ce.fillStyle = isWinCrit20 ? '#fde047' : (isWinCrit1 ? '#ef4444' : prof.inkHex);
        ce.fillRect(sz * 0.5 - barW / 2, barY, barW, barH);
      }
    }

    const mapTex = new THREE.CanvasTexture(cMap); mapTex.encoding = THREE.sRGBEncoding; mapTex.anisotropy = 4;
    const bumpTex = new THREE.CanvasTexture(cBump); bumpTex.anisotropy = 4;
    const emTex = new THREE.CanvasTexture(cEm); emTex.encoding = THREE.sRGBEncoding;

    const matOpts = {
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: 0.042,
      emissive: new THREE.Color(isWinCrit20 ? '#fde047' : (isWinCrit1 ? '#ef4444' : (prof.emissiveInt > 0 ? '#ffffff' : '#000000'))),
      emissiveMap: emTex,
      emissiveIntensity: isWinCrit20 ? 1.15 : (isWinCrit1 ? 0.95 : (prof.emissiveInt || 0)),
      metalness: prof.metalness,
      roughness: prof.roughness,
      clearcoat: prof.clearcoat || 0,
      clearcoatRoughness: 0.16
    };
    if (prof.iridescence) {
      matOpts.iridescence = prof.iridescence;
      matOpts.iridescenceIOR = 1.45;
    }
    return new THREE.MeshPhysicalMaterial(matOpts);
  }

  // Генератор уникальной 256×256 текстуры стихийного следа на бархате от удара куба!
  const DECAL_TEX_CACHE = {};
  function GET_IMPACT_DECAL_TEXTURE(THREE, kind, colHex) {
    const key = `${kind}_${colHex}`;
    if (DECAL_TEX_CACHE[key]) return DECAL_TEX_CACHE[key];

    const sz = 256, cx = 128, cy = 128;
    const cv = document.createElement('canvas'); cv.width = sz; cv.height = sz;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, sz, sz);

    const glowBg = (col, r, a) => {
      const g = c.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(0, HEX_RGBA(col, a));
      g.addColorStop(0.55, HEX_RGBA(col, a * 0.35));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    };

    if (kind === 'pentagram_fire') {
      // 🔥 Огненная пентаграмма в руническом круге (Адское Пламя!)
      glowBg('#ef4444', 118, 0.55);
      glowBg('#fb923c', 72, 0.5);
      c.strokeStyle = '#fde047'; c.shadowBlur = 14; c.shadowColor = '#f97316';
      c.lineWidth = 3.5;
      c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2; c.strokeStyle = '#fb923c';
      c.beginPath(); c.arc(cx, cy, 84, 0, Math.PI * 2); c.stroke();
      // Пентаграмма (5-конечная звезда)
      c.strokeStyle = '#fef08a'; c.lineWidth = 3.4;
      c.beginPath();
      const order = [0, 2, 4, 1, 3, 0];
      order.forEach((idx, i) => {
        const a = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
        const px = cx + Math.cos(a) * 82, py = cy + Math.sin(a) * 82;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      });
      c.stroke();
    } else if (kind === 'lava_scorch') {
      glowBg('#f97316', 114, 0.52);
      c.strokeStyle = '#fde047'; c.shadowBlur = 12; c.shadowColor = '#ea580c'; c.lineWidth = 3;
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * 2 * k) / 7 + 0.2;
        c.beginPath(); c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(a + 0.15) * 48, cy + Math.sin(a + 0.15) * 48);
        c.lineTo(cx + Math.cos(a - 0.1) * 98, cy + Math.sin(a - 0.1) * 98);
        c.stroke();
      }
    } else if (kind === 'wings_gold' || kind === 'wings_fire') {
      const wCol = kind === 'wings_fire' ? '#fb923c' : '#fde047';
      const wGlow = kind === 'wings_fire' ? '#ef4444' : '#fbbf24';
      glowBg(wGlow, 118, 0.45);
      c.save(); c.translate(cx, cy);
      c.strokeStyle = wCol; c.shadowBlur = 14; c.shadowColor = wGlow; c.lineWidth = 2.8;
      // Левое и правое стилизованные крылья + центральный нимб
      for (const side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const len = 98 - f * 14;
          const ang = -0.35 + f * 0.24;
          c.beginPath();
          c.moveTo(side * 16, 12);
          c.quadraticCurveTo(side * len * 0.55, -28 + f * 18, side * len * Math.cos(ang), len * Math.sin(ang));
          c.stroke();
        }
      }
      c.beginPath(); c.arc(0, 0, 28, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (kind === 'star_prism' || kind === 'star_constellation') {
      glowBg(colHex, 114, 0.48);
      c.strokeStyle = '#ffffff'; c.shadowBlur = 12; c.shadowColor = colHex; c.lineWidth = 2.6;
      // 8-лучевая звезда
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * k) / 4;
        const r = k % 2 === 0 ? 96 : 58;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
      }
      c.strokeStyle = HEX_RGBA(colHex, 0.78); c.lineWidth = 1.8;
      c.beginPath(); c.arc(cx, cy, 74, 0, Math.PI * 2); c.stroke();
      // Точки-звёзды созвездия
      c.fillStyle = '#fef9c3';
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3 + 0.3;
        c.beginPath(); c.arc(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74, 4.5, 0, Math.PI * 2); c.fill();
      }
    } else if (kind === 'chrono_dial' || kind === 'gear_imprint') {
      glowBg(colHex, 108, 0.4);
      c.strokeStyle = '#fbbf24'; c.shadowBlur = 10; c.shadowColor = colHex; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, 94, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 1.6; c.beginPath(); c.arc(cx, cy, 76, 0, Math.PI * 2); c.stroke();
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76);
        c.lineTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94);
        c.stroke();
      }
      // Стрелки часов
      c.strokeStyle = '#e0f2fe'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - 64); c.stroke();
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 42, cy + 20); c.stroke();
    } else if (kind === 'void_vortex') {
      glowBg('#9333ea', 116, 0.56);
      c.strokeStyle = '#e879f9'; c.shadowBlur = 14; c.shadowColor = '#a855f7'; c.lineWidth = 2.6;
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let s = 0; s <= 40; s++) {
          const t = s / 40;
          const a = arm * (Math.PI * 2 / 3) + t * Math.PI * 2.4;
          const r = 10 + t * 92;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.stroke();
      }
    } else if (kind === 'lightning_burn') {
      glowBg('#38bdf8', 112, 0.45);
      c.strokeStyle = '#e0f2fe'; c.shadowBlur = 14; c.shadowColor = '#38bdf8'; c.lineWidth = 3;
      for (let b = 0; b < 6; b++) {
        const a = (Math.PI * 2 * b) / 6;
        c.beginPath(); c.moveTo(cx, cy);
        let px = cx, py = cy;
        for (let s = 1; s <= 4; s++) {
          const jitter = (s % 2 === 0 ? 1 : -1) * 0.22;
          px = cx + Math.cos(a + jitter) * (s * 24);
          py = cy + Math.sin(a + jitter) * (s * 24);
          c.lineTo(px, py);
        }
        c.stroke();
      }
    } else if (kind === 'frost_rime') {
      glowBg('#38bdf8', 110, 0.42);
      c.strokeStyle = '#e0f2fe'; c.shadowBlur = 10; c.shadowColor = '#7dd3fc'; c.lineWidth = 2.6;
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * k) / 3;
        const ex = cx + Math.cos(a) * 94, ey = cy + Math.sin(a) * 94;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(ex, ey); c.stroke();
        for (const r of [42, 68]) {
          const bx = cx + Math.cos(a) * r, by = cy + Math.sin(a) * r;
          c.beginPath();
          c.moveTo(bx + Math.cos(a + 0.65) * 18, by + Math.sin(a + 0.65) * 18);
          c.lineTo(bx, by);
          c.lineTo(bx + Math.cos(a - 0.65) * 18, by + Math.sin(a - 0.65) * 18);
          c.stroke();
        }
      }
    } else if (kind === 'opal_burst' || kind === 'solar_flare') {
      const cols = kind === 'opal_burst' ? ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'] : ['#fef08a', '#fbbf24', '#ffffff'];
      glowBg(cols[0], 116, 0.45);
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        c.strokeStyle = cols[k % cols.length]; c.lineWidth = 3;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20); c.lineTo(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96); c.stroke();
      }
    } else if (kind === 'jade_vortex' || kind === 'nature_vines' || kind === 'blood_rune' || kind === 'crystal_ring') {
      glowBg(colHex, 110, 0.44);
      c.strokeStyle = colHex; c.shadowBlur = 12; c.shadowColor = colHex; c.lineWidth = 3;
      c.beginPath(); c.arc(cx, cy, 84, 0, Math.PI * 2); c.stroke();
      c.setLineDash([12, 8]);
      c.beginPath(); c.arc(cx, cy, 62, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    } else if (kind === 'nat1_crack') {
      glowBg('#991b1b', 105, 0.46);
      c.strokeStyle = '#f87171'; c.lineWidth = 3;
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8 + 0.15;
        c.beginPath(); c.moveTo(cx, cy);
        c.lineTo(cx + Math.cos(a + 0.14) * 44, cy + Math.sin(a + 0.14) * 44);
        c.lineTo(cx + Math.cos(a - 0.1) * 96, cy + Math.sin(a - 0.1) * 96);
        c.stroke();
      }
    } else {
      // 'dust' — аккуратная мягкая пыль удара без магии для обычных костей
      glowBg('#d6cfc2', 78, 0.24);
      c.strokeStyle = 'rgba(214,207,194,0.22)'; c.lineWidth = 2;
      c.beginPath(); c.arc(cx, cy, 58, 0, Math.PI * 2); c.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    DECAL_TEX_CACHE[key] = tex;
    return tex;
  }

  // ================================================================
  // 4. CSS: ВИТРИНА + ОКНО АНИМИРОВАННОГО ОСМОТРА + WEBGL АРЕНА
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v6')) return;
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v6';
    st.textContent = `
      @keyframes dfx6Float {
        0%, 100% { transform: translateY(3px); }
        50%      { transform: translateY(-6px); }
      }
      @keyframes dfx6CardPop {
        0%   { opacity: 0; transform: translateY(14px) scale(0.94); }
        100% { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* Витрина в карточке Профиля */
      .dfx4-card-stage {
        position: relative;
        height: 146px;
        border-radius: 10px;
        background: radial-gradient(ellipse at 50% 24%, rgba(255,255,255,0.05) 0%, #141218 58%, #0c0b0f 100%);
        border: 1px solid var(--ui-border, #3e372f);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        cursor: pointer;
        transition: border-color 0.2s ease;
      }
      .dfx4-card-stage:hover { border-color: var(--ui-accent, #d2b278); }
      .dfx4-test-btn {
        position: absolute; top: 7px; right: 7px; z-index: 7;
        padding: 3px 8px !important; font-size: 0.7rem !important;
        background: rgba(18,16,20,0.85) !important;
        border: 1px solid var(--ui-border-strong, #695c4c) !important;
        color: var(--ui-text, #e5e0d7) !important;
        border-radius: 7px !important; opacity: 0.88;
      }
      .dfx4-card-stage:hover .dfx4-test-btn { opacity: 1; border-color: var(--ui-accent, #d2b278) !important; }

      .dfx6-thumb-wrap {
        position: relative; display: inline-flex; align-items: center; justify-content: center;
        perspective: 640px; user-select: none;
      }
      .dfx6-thumb-img {
        display: block; width: 100%; height: 100%; object-fit: contain;
        filter: drop-shadow(0 8px 14px rgba(0,0,0,0.72));
        transition: transform 0.22s ease;
      }
      .dfx4-card-stage:hover .dfx6-thumb-img { transform: translateY(-3px) scale(1.05); }

      /* Окно анимированного осмотра реликвии */
      .dfx6-inspect-stage {
        position: relative;
        height: 268px;
        border-radius: 12px;
        background: radial-gradient(ellipse at 50% 44%, #1d1924 0%, #0d0b11 72%, #08070b 100%);
        border: 1px solid var(--ui-border-strong, #695c4c);
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        margin-bottom: 12px;
        perspective: 760px;
      }
      .dfx6-inspect-canvas {
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 2; display: block;
      }
      .dfx6-inspect-fg {
        position: absolute; inset: 0; width: 100%; height: 100%;
        pointer-events: none; z-index: 5; display: block;
      }
      .dfx6-inspect-art-wrap {
        position: relative; z-index: 4;
        width: 196px; height: 196px;
        display: flex; align-items: center; justify-content: center;
        transform-style: preserve-3d;
        transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .dfx6-inspect-art {
        width: 100%; height: 100%; object-fit: contain;
        filter: drop-shadow(0 14px 24px rgba(0,0,0,0.82));
        pointer-events: none; -webkit-user-drag: none;
      }
      .dfx6-inspect-art.is-float { animation: dfx6Float 3.6s ease-in-out infinite; }

      /* WebGL Арена броска */
      .dfx6-arena {
        position: fixed; inset: 0; z-index: 99200;
        background: radial-gradient(ellipse at 50% 42%, rgba(20,17,24,0.88) 0%, rgba(6,5,9,0.96) 100%);
        backdrop-filter: blur(6px);
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        padding: 12px;
      }
      .dfx6-webgl-box {
        position: relative;
        width: min(820px, 96vw);
        height: min(440px, 58vh);
        border-radius: 14px;
        overflow: hidden;
        cursor: pointer;
      }
      .dfx6-result-card {
        margin-top: 8px;
        background: var(--ui-panel2, #161412);
        border: 1.5px solid var(--dfx-res-col, #d2b278);
        border-radius: 13px;
        padding: 11px 16px;
        min-width: min(400px, 92vw);
        max-width: 94vw;
        box-shadow: 0 18px 46px rgba(0,0,0,0.88);
        animation: dfx6CardPop 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .dfx5-skin-grid {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(108px, 1fr));
        gap: 7px; max-height: 230px; overflow-y: auto; padding: 6px;
        background: var(--ui-panel2, #161412); border: 1px solid var(--ui-border, #3e372f); border-radius: 9px;
      }
      .dfx5-skin-tile {
        background: var(--ui-panel, #221f1c); border: 1px solid var(--ui-border, #3e372f);
        border-radius: 8px; padding: 6px 5px; text-align: center; cursor: pointer;
        display: flex; flex-direction: column; align-items: center; gap: 3px;
        transition: border-color 0.14s ease, transform 0.14s ease;
      }
      .dfx5-skin-tile:hover { border-color: var(--ui-accent, #d2b278); transform: translateY(-1px); }
      .dfx5-skin-tile.is-eq { border: 1.5px solid #4d7c58; background: rgba(77,124,88,0.16); }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 5. ПРЕВЬЮ В СЕТКЕ + ОКНО АНИМИРОВАННОГО ОСМОТРА РЕЛИКВИИ
  // ================================================================
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 118, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const imgUrl = s.img || DEFAULT_DICE_SKIN.img;
    if (opts.static) {
      return `<img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }
    return `
      <span class="dfx6-thumb-wrap" style="width:${size}px; height:${size}px;">
        <img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" class="dfx6-thumb-img" loading="lazy">
      </span>`;
  };

  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64) {
    return window.DICE_RENDER_SHOWCASE_HTML(skinCfg, size, { static: true });
  };

  window.DICE_ACTIVATE_FX_IN = function() {
    // Лёгкая сетка Профиля теперь не грузит 55 canvas одновременно — вся магия в 60fps включается в окне осмотра и при броске!
  };

  // Уникальный 60fps Canvas-рендерер стихий для Окна осмотра реликвии!
  function MOUNT_INSPECT_ELEMENT_FX(bgCanvas, fgCanvas, prof, skin) {
    if (!bgCanvas || !fgCanvas) return;
    const bgCtx = bgCanvas.getContext('2d');
    const fgCtx = fgCanvas.getContext('2d');
    if (!bgCtx || !fgCtx) return;

    const fx = prof.inspectFx || 'none';
    const col1 = prof.particleCol || skin.glow || '#d2b278';
    const col2 = prof.secondCol || '#ffffff';
    const prismPal = ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'];

    let W = 0, H = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sync = () => {
      const nw = bgCanvas.clientWidth || 520;
      const nh = bgCanvas.clientHeight || 268;
      if (nw !== W || nh !== H) {
        W = nw; H = nh;
        [bgCanvas, fgCanvas].forEach((cv, idx) => {
          cv.width = Math.round(W * dpr);
          cv.height = Math.round(H * dpr);
          (idx === 0 ? bgCtx : fgCtx).setTransform(dpr, 0, 0, dpr, 0, 0);
        });
      }
    };
    sync();

    const motes = Array.from({ length: 34 }, (_, i) => ({
      off: (i / 34 + Math.random() * 0.08) % 1,
      ang: (Math.PI * 2 * i) / 34 + Math.random() * 0.3,
      rad: 0.4 + Math.random() * 0.85,
      spd: 0.16 + Math.random() * 0.28,
      sz: 1.5 + Math.random() * 2.8,
      ph: Math.random() * Math.PI * 2,
      front: i % 3 === 0
    }));

    const drawStarFlare = (ctx, x, y, len, hex, a) => {
      if (a <= 0.03) return;
      ctx.save(); ctx.translate(x, y);
      const g = ctx.createLinearGradient(-len, 0, len, 0);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, HEX_RGBA(hex, a));
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, len, Math.max(0.8, len * 0.11), 0, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.PI / 2);
      ctx.beginPath(); ctx.ellipse(0, 0, len * 0.82, Math.max(0.7, len * 0.1), 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    let t = 0;
    const tick = () => {
      if (!bgCanvas.isConnected) return;
      if (document.hidden) { requestAnimationFrame(tick); return; }
      sync();
      t += 0.017;
      bgCtx.clearRect(0, 0, W, H);
      fgCtx.clearRect(0, 0, W, H);

      const cx = W * 0.5, cy = H * 0.52;
      const floorY = H * 0.83;

      // Мягкая подложка света под артефактом
      const aura = bgCtx.createRadialGradient(cx, cy, 12, cx, cy, 155);
      aura.addColorStop(0, HEX_RGBA(col1, fx === 'none' ? 0.12 : 0.26));
      aura.addColorStop(0.6, HEX_RGBA(col2, fx === 'none' ? 0.04 : 0.09));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = aura;
      bgCtx.fillRect(0, 0, W, H);

      // === УНИКАЛЬНЫЕ ФОНОВЫЕ СТИХИЙНЫЕ СЦЕНЫ ===
      if (fx === 'pentagram_fire') {
        // 🔥 Адское Пламя: пылающая 3D-пентаграмма на полу + задний огненный портал!
        bgCtx.save();
        bgCtx.translate(cx, floorY);
        bgCtx.scale(1, 0.30);
        bgCtx.rotate(t * 0.28);
        bgCtx.strokeStyle = HEX_RGBA('#f97316', 0.72);
        bgCtx.shadowBlur = 16; bgCtx.shadowColor = '#ef4444';
        bgCtx.lineWidth = 2.4;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 126, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.strokeStyle = HEX_RGBA('#fde047', 0.84);
        bgCtx.lineWidth = 2.2;
        bgCtx.beginPath();
        [0, 2, 4, 1, 3, 0].forEach((idx, i) => {
          const a = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
          const px = Math.cos(a) * 116, py = Math.sin(a) * 116;
          if (i === 0) bgCtx.moveTo(px, py); else bgCtx.lineTo(px, py);
        });
        bgCtx.stroke();
        bgCtx.restore();

        // Поднимающиеся языки огня
        for (let f = 0; f < 14; f++) {
          const pr = (f / 14 + t * 0.42) % 1;
          const fxX = cx + Math.sin(f * 2.1 + t * 2) * (76 * (1 - pr * 0.4));
          const fxY = floorY - pr * 190;
          const rad = (24 * (1 - pr) + 4);
          const fg = bgCtx.createRadialGradient(fxX, fxY, 1, fxX, fxY, rad);
          fg.addColorStop(0, HEX_RGBA('#fef08a', (1 - pr) * 0.55));
          fg.addColorStop(0.5, HEX_RGBA('#f97316', (1 - pr) * 0.35));
          fg.addColorStop(1, 'rgba(0,0,0,0)');
          bgCtx.fillStyle = fg;
          bgCtx.beginPath(); bgCtx.arc(fxX, fxY, rad, 0, Math.PI * 2); bgCtx.fill();
        }
      } else if (fx === 'seraph_wings' || fx === 'phoenix_wings') {
        // 🕊️🔥 Крылья Серафима / Крылья Феникса: мерцающие стилизованные крылья за обликом!
        const wCol = fx === 'phoenix_wings' ? '#fb923c' : '#fde047';
        const wGlow = fx === 'phoenix_wings' ? '#ef4444' : '#fef08a';
        const beat = Math.sin(t * 2.1) * 0.08;
        bgCtx.save();
        bgCtx.translate(cx, cy);
        bgCtx.globalCompositeOperation = 'lighter';
        for (const side of [-1, 1]) {
          bgCtx.save();
          bgCtx.rotate(side * beat);
          for (let i = 0; i < 6; i++) {
            const len = 178 - i * 18;
            const spread = -0.58 + i * 0.22;
            const g = bgCtx.createLinearGradient(0, 0, side * len, len * Math.sin(spread));
            g.addColorStop(0, HEX_RGBA(wGlow, 0.52));
            g.addColorStop(0.6, HEX_RGBA(wCol, 0.22));
            g.addColorStop(1, 'rgba(0,0,0,0)');
            bgCtx.fillStyle = g;
            bgCtx.beginPath();
            bgCtx.moveTo(side * 24, 6 + i * 4);
            bgCtx.quadraticCurveTo(side * len * 0.52, -46 + i * 16, side * len, len * Math.sin(spread));
            bgCtx.quadraticCurveTo(side * len * 0.55, 8 + i * 16, side * 24, 18 + i * 4);
            bgCtx.closePath();
            bgCtx.fill();
          }
          bgCtx.restore();
        }
        bgCtx.restore();
      } else if (fx === 'star_constellation' || fx === 'astral_nebula') {
        // ✦ Звёздная Призма / Астрал: живая сетка созвездий, лучи и звёздные флэры!
        const stars = [];
        for (let k = 0; k < 10; k++) {
          const a = (Math.PI * 2 * k) / 10 + t * (k % 2 === 0 ? 0.14 : -0.1);
          const rr = 88 + (k % 3) * 38;
          stars.push([cx + Math.cos(a) * rr * 1.25, cy + Math.sin(a) * rr * 0.68]);
        }
        bgCtx.save();
        bgCtx.strokeStyle = HEX_RGBA(col1, 0.34);
        bgCtx.lineWidth = 1.2;
        for (let i = 0; i < stars.length; i++) {
          const a = stars[i], b = stars[(i + 1) % stars.length];
          bgCtx.beginPath(); bgCtx.moveTo(a[0], a[1]); bgCtx.lineTo(b[0], b[1]); bgCtx.stroke();
          if (i % 2 === 0) {
            const c2 = stars[(i + 3) % stars.length];
            bgCtx.beginPath(); bgCtx.moveTo(a[0], a[1]); bgCtx.lineTo(c2[0], c2[1]); bgCtx.stroke();
          }
        }
        stars.forEach((s, idx) => {
          const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + idx), 2);
          drawStarFlare(bgCtx, s[0], s[1], 7 + tw * 9, idx % 2 === 0 ? col1 : col2, tw * 0.9);
        });
        bgCtx.restore();
      } else if (fx === 'chrono_clock') {
        // ⏳ Хроно-Сфера / Астролябия: вращающийся циферблат времени за кубом!
        bgCtx.save();
        bgCtx.translate(cx, cy);
        bgCtx.strokeStyle = HEX_RGBA('#fbbf24', 0.44);
        bgCtx.lineWidth = 1.8;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 108, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([8, 6]);
        bgCtx.rotate(t * 0.25);
        bgCtx.strokeStyle = HEX_RGBA('#38bdf8', 0.46);
        bgCtx.beginPath(); bgCtx.arc(0, 0, 92, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([]);
        for (let k = 0; k < 12; k++) {
          const a = (Math.PI * 2 * k) / 12;
          bgCtx.beginPath();
          bgCtx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96);
          bgCtx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
          bgCtx.stroke();
        }
        // Стрелки
        bgCtx.rotate(-t * 0.25);
        bgCtx.strokeStyle = HEX_RGBA('#fef08a', 0.7); bgCtx.lineWidth = 2.4;
        bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(Math.sin(t * 0.9) * 78, -Math.cos(t * 0.9) * 78); bgCtx.stroke();
        bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(Math.sin(t * 0.18) * 54, -Math.cos(t * 0.18) * 54); bgCtx.stroke();
        bgCtx.restore();
      } else if (fx === 'singularity_rift') {
        // 🌀 Куб Сингулярности / Бездна: затягивающие спирали гравитационной воронки!
        bgCtx.save();
        bgCtx.translate(cx, cy);
        bgCtx.strokeStyle = HEX_RGBA('#c084fc', 0.48);
        bgCtx.lineWidth = 2;
        for (let arm = 0; arm < 4; arm++) {
          bgCtx.beginPath();
          for (let s = 0; s <= 36; s++) {
            const p = s / 36;
            const a = arm * (Math.PI / 2) + p * Math.PI * 2.2 - t * 1.1;
            const r = 24 + p * 105;
            const px = Math.cos(a) * r * 1.18, py = Math.sin(a) * r * 0.72;
            if (s === 0) bgCtx.moveTo(px, py); else bgCtx.lineTo(px, py);
          }
          bgCtx.stroke();
        }
        bgCtx.restore();
      } else if (fx === 'solar_halo' || fx === 'rainbow_prism') {
        // ☀️🌈 Лучи божественного света / призмы
        bgCtx.save();
        bgCtx.translate(cx, cy);
        bgCtx.rotate(t * 0.22);
        bgCtx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 10; k++) {
          bgCtx.rotate(Math.PI / 5);
          const rc = fx === 'rainbow_prism' ? prismPal[k % prismPal.length] : '#fef08a';
          const rg = bgCtx.createLinearGradient(0, 0, 180, 0);
          rg.addColorStop(0, HEX_RGBA(rc, 0.28));
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          bgCtx.fillStyle = rg;
          bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(180, -18); bgCtx.lineTo(180, 18); bgCtx.closePath(); bgCtx.fill();
        }
        bgCtx.restore();
      } else if (fx === 'storm_bolts') {
        // ⚡ Живые разряды молний вокруг куба
        for (let b = 0; b < 3; b++) {
          const pulse = Math.pow(Math.max(0, Math.sin(t * 5.2 + b * 2.1)), 4);
          if (pulse > 0.1) {
            const ctx = b === 0 ? fgCtx : bgCtx;
            const ang = t * 1.2 + b * 2.1;
            ctx.save();
            ctx.strokeStyle = HEX_RGBA('#bae6fd', pulse * 0.95);
            ctx.shadowBlur = 14; ctx.shadowColor = '#38bdf8'; ctx.lineWidth = 2;
            ctx.beginPath();
            let px = cx + Math.cos(ang) * 48, py = cy + Math.sin(ang) * 40;
            ctx.moveTo(px, py);
            for (let s = 0; s < 4; s++) {
              px += Math.cos(ang) * 26 + (Math.random() - 0.5) * 24;
              py += Math.sin(ang) * 20 + (Math.random() - 0.5) * 24;
              ctx.lineTo(px, py);
            }
            ctx.stroke();
            ctx.restore();
          }
        }
      } else if (fx === 'magma_forge' || fx === 'jade_dragon' || fx === 'frost_crystals' || fx === 'blood_pulse' || fx === 'nature_spores' || fx === 'gem_shimmer') {
        bgCtx.save();
        bgCtx.translate(cx, floorY);
        bgCtx.scale(1, 0.28);
        bgCtx.rotate(t * 0.35);
        bgCtx.strokeStyle = HEX_RGBA(col1, 0.55);
        bgCtx.lineWidth = 2.2;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 112, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([10, 7]);
        bgCtx.beginPath(); bgCtx.arc(0, 0, 84, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.restore();
      }

      // === ОБЩИЕ ЖИВЫЕ ЧАСТИЦЫ СТИХИИ (ЗА И ПЕРЕД ОБЛИКОМ) ===
      if (fx !== 'none') {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          const pr = (m.off + t * m.spd) % 1;
          const fade = Math.sin(pr * Math.PI);
          const ctx = m.front ? fgCtx : bgCtx;
          const pc = prof.prism ? prismPal[i % prismPal.length] : (i % 3 === 0 ? col2 : col1);

          let x, y;
          if (fx === 'pentagram_fire' || fx === 'magma_forge' || fx === 'phoenix_wings' || fx === 'solar_halo' || fx === 'seraph_wings') {
            x = cx + Math.cos(m.ang) * (120 * m.rad) + Math.sin(pr * 6 + m.ph) * 14;
            y = floorY - pr * (H * 0.85);
          } else if (fx === 'singularity_rift') {
            const a = m.ang + pr * 2.6;
            const r = 155 * (1 - pr * 0.78);
            x = cx + Math.cos(a) * r * 1.15;
            y = cy + Math.sin(a) * r * 0.72;
          } else if (fx === 'frost_crystals') {
            x = cx + Math.cos(m.ang) * 150 + Math.sin(pr * 5 + m.ph) * 14;
            y = 12 + pr * (H - 24);
          } else {
            const a = m.ang + t * 0.35 * (i % 2 === 0 ? 1 : -1);
            x = cx + Math.cos(a) * (76 + m.rad * 74);
            y = cy + Math.sin(a) * (46 + m.rad * 48);
          }

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          if (i % 4 === 0 && (fx === 'star_constellation' || fx === 'astral_nebula' || fx === 'rainbow_prism' || fx === 'solar_halo' || fx === 'seraph_wings')) {
            drawStarFlare(ctx, x, y, 5 + m.sz * 2.2, pc, fade * 0.85);
          } else {
            ctx.fillStyle = HEX_RGBA(pc, fade * 0.85);
            ctx.shadowBlur = 8; ctx.shadowColor = pc;
            ctx.beginPath(); ctx.arc(x, y, m.sz * (0.65 + 0.4 * fade), 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        }
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  window.OPEN_DICE_INSPECT_MODAL = function(skinPayload, meta = {}) {
    ENSURE_DICE_FX_CSS();
    const skin = Object.assign({}, DEFAULT_DICE_SKIN, skinPayload || {});
    const prof = RESOLVE_SKIN_PROFILE(skin);
    const rarLabels = { common: 'Обычная', uncommon: 'Необычная', rare: 'Редкая', epic: 'Эпическая', legendary: 'Легендарная', mythic: 'Мифическая' };
    const rarCols = { common: '#9ca3af', uncommon: '#4ade80', rare: '#38bdf8', epic: '#c084fc', legendary: '#fbbf24', mythic: '#ff4d8d' };
    const rCol = rarCols[skin.rarity] || '#d2b278';

    window._dfxInspectSkin = skin;
    window._dfxInspectMeta = meta;

    let m = document.getElementById('dice-inspect-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'dice-inspect-modal';
      m.style.zIndex = '96600';
      m.innerHTML = `<div class="modal-content" id="dice-inspect-content" style="max-width:560px; width:96%; padding:16px 18px;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');

    const renderInspect = () => {
      const cont = document.getElementById('dice-inspect-content');
      if (!cont) return;
      const curSides = window._diceState.inspectSides || 20;
      const diceTypes = [4, 6, 8, 10, 12, 20, 100];
      const shouldFloat = !skin.hasPedestal && ['rare', 'epic', 'legendary', 'mythic'].includes(skin.rarity);

      let equipBtnHtml = '';
      if (meta.equipped) {
        equipBtnHtml = `<button class="btn-small" disabled style="opacity:0.78;">✅ Надето</button>`;
      } else if (meta.owned) {
        equipBtnHtml = `<button class="btn-small btn-save" onclick="if(typeof PP_EQUIP_COSMETIC==='function'){ PP_EQUIP_COSMETIC('${skin.id}'); } window._dfxInspectMeta.equipped=true; OPEN_DICE_INSPECT_MODAL(window._dfxInspectSkin, window._dfxInspectMeta);">✨ Надеть облик</button>`;
      } else if (meta.craftCost) {
        equipBtnHtml = `<button class="btn-small" onclick="document.getElementById('dice-inspect-modal').classList.remove('active'); if(typeof PP_CRAFT_COSMETIC==='function') PP_CRAFT_COSMETIC('${skin.id}');">✨ Создать (${meta.craftCost} пыли)</button>`;
      }

      cont.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:11px;">
          <div style="text-align:left;">
            <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
              <b style="font-size:1.12rem; color:var(--ui-accent,#e6c88c);">${ESC(skin.name)}</b>
              <span style="display:inline-flex; align-items:center; gap:4px; font-size:0.72rem; font-weight:700; padding:2px 8px; border-radius:7px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); color:var(--ui-text,#ddd);">
                <span style="width:7px; height:7px; border-radius:50%; background:${rCol}; display:inline-block;"></span>${rarLabels[skin.rarity] || 'Обычная'}
              </span>
            </div>
            <div style="font-size:0.77rem; color:var(--ui-muted,#aaa); margin-top:2px;">${ESC(prof.elemTitle)}</div>
          </div>
          <button class="btn-small" onclick="document.getElementById('dice-inspect-modal').classList.remove('active')">✕</button>
        </div>

        <div class="dfx6-inspect-stage" id="dfx6-inspect-stage">
          <canvas class="dfx6-inspect-canvas" id="dfx6-inspect-bg"></canvas>
          <div class="dfx6-inspect-art-wrap" id="dfx6-inspect-tilt">
            <img src="${ESC(skin.img)}" alt="${ESC(skin.name)}" class="dfx6-inspect-art ${shouldFloat ? 'is-float' : ''}">
          </div>
          <canvas class="dfx6-inspect-fg" id="dfx6-inspect-fg"></canvas>
        </div>

        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 12px; margin-bottom:11px;">
          <div style="font-size:0.76rem; color:var(--ui-muted,#aaa); margin-bottom:6px; text-align:left;">Выберите грань для 3D-теста в деревянно-бархатном лотке:</div>
          <div style="display:flex; gap:5px; flex-wrap:wrap; justify-content:center;">
            ${diceTypes.map(s => `<button class="btn-small ${curSides === s ? 'btn-save' : ''}" style="min-width:48px; padding:5px 7px; font-weight:800;" onclick="window._diceState.inspectSides=${s}; OPEN_DICE_INSPECT_MODAL(window._dfxInspectSkin, window._dfxInspectMeta);">d${s}</button>`).join('')}
          </div>
        </div>

        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
          <button class="btn-save" style="flex:1; min-width:190px; padding:10px 16px; font-size:0.95rem;" onclick="DICE_ROLL_VISUAL({ sides: window._diceState.inspectSides || 20, count: 1, mod: 0, skinOverride: window._dfxInspectSkin, isPreview: true, postToChat: false })">
            🎲 Тест 3D-броска (d${curSides})
          </button>
          ${equipBtnHtml}
        </div>
      `;

      const stage = document.getElementById('dfx6-inspect-stage');
      const tilt = document.getElementById('dfx6-inspect-tilt');
      if (stage && tilt) {
        stage.addEventListener('mousemove', (e) => {
          const r = stage.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width;
          const py = (e.clientY - r.top) / r.height;
          tilt.style.transform = `rotateX(${((0.5 - py) * 18).toFixed(1)}deg) rotateY(${((px - 0.5) * 22).toFixed(1)}deg) scale(1.04)`;
        });
        stage.addEventListener('mouseleave', () => { tilt.style.transform = ''; });
      }

      MOUNT_INSPECT_ELEMENT_FX(
        document.getElementById('dfx6-inspect-bg'),
        document.getElementById('dfx6-inspect-fg'),
        prof,
        skin
      );
    };
    renderInspect();
  };

  // ================================================================
  // 6. ЗВУК ПО МАТЕРИАЛУ КУБА И ОТПРАВКА В ЧАТ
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
          const f = 540 + Math.random() * 320;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.09);
          g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        } else if (sfxMat === 'metal') {
          o.type = 'triangle';
          const f = 410 + Math.random() * 240;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(210, now + 0.08);
          g.gain.setValueAtTime(0.075, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        } else if (sfxMat === 'wood') {
          o.type = 'triangle';
          const f = 220 + Math.random() * 110;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(95, now + 0.045);
          g.gain.setValueAtTime(0.09, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        } else {
          o.type = sfxMat === 'storm' ? 'sawtooth' : 'triangle';
          const f = 155 + Math.random() * 95;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(58, now + 0.065);
          g.gain.setValueAtTime(0.085, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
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
        if (inp.value === msg) inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
        if (inp.value === msg) {
          inp.value = prev;
          if (typeof window.LOG_COMBAT_TO_CHAT === 'function') window.LOG_COMBAT_TO_CHAT(msg);
        }
        return;
      }
      if (typeof window.LOG_COMBAT_TO_CHAT === 'function') { window.LOG_COMBAT_TO_CHAT(msg); return; }
    }
    const hubInp = document.getElementById('hub-global-chat-inp');
    if (hubInp && typeof window.HUB_SEND_CHAT_MSG === 'function') {
      hubInp.value = msg;
      window.HUB_SEND_CHAT_MSG();
    }
  }

  // ================================================================
  // 7. ГЛАВНЫЙ WEBGL (THREE.JS) ДВИЖОК БРОСКА В ДЕРЕВЯННО-БАРХАТНОМ ЛОТКЕ
  // ================================================================
  let activeCleanup = null;

  window.DICE_ROLL_VISUAL = async function(opts = {}) {
    ENSURE_DICE_FX_CSS();
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const count = mode !== 'normal' ? 2 : (sides === 100 ? 1 : Math.max(1, Math.min(6, parseInt(opts.count, 10) || 1)));
    const mod = parseInt(opts.mod, 10) || 0;
    const skin = GET_EQUIPPED_SKIN(opts.skinOverride);
    const rar = skin.rarity || 'common';
    const rarRank = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 }[rar] || 1;
    const prof = RESOLVE_SKIN_PROFILE(skin);
    const accent = skin.glow || prof.edgeHex || '#d2b278';
    const label = opts.label || '';
    const isGm = IS_GM_ROLE();
    const isSecret = !!(opts.gmSecret && isGm);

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
    if (activeCleanup) { try { activeCleanup(); } catch (e) {} activeCleanup = null; }
    document.getElementById('dice-fx-overlay')?.remove();

    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.className = 'dfx6-arena';
    ov.innerHTML = `
      <div class="dfx6-webgl-box" id="dice-fx-webgl-box"></div>
      <div id="dice-fx-banner-host" style="min-height:112px; display:flex; align-items:flex-start; justify-content:center;"></div>
    `;
    const closeArena = () => {
      if (activeCleanup) { try { activeCleanup(); } catch (e) {} activeCleanup = null; }
      ov.remove();
      RENDER_DICE_TRAY_IF_OPEN();
    };
    ov.addEventListener('click', (e) => {
      if (e.target === ov || e.target.id === 'dice-fx-webgl-box' || e.target.tagName === 'CANVAS') closeArena();
    });
    document.body.appendChild(ov);

    const THREE = await ENSURE_THREE_LOADED();
    const box = document.getElementById('dice-fx-webgl-box');
    if (!box || !ov.isConnected) return;

    const showResultBanner = () => {
      const host = document.getElementById('dice-fx-banner-host');
      if (!host) return;
      const modTxt = mod > 0 ? ` + ${mod}` : (mod < 0 ? ` − ${Math.abs(mod)}` : '');
      const rawTxt = raw.length > 1 ? ` [${raw.join(', ')}]` : '';
      const critLine = isNat20
        ? `<div style="color:#fde047; font-size:0.84rem; font-weight:900; letter-spacing:1.1px; margin-bottom:2px;">💥 КРИТИЧЕСКИЙ УСПЕХ • НАТ 20!</div>`
        : (isNat1 ? `<div style="color:#f87171; font-size:0.84rem; font-weight:900; letter-spacing:0.8px; margin-bottom:2px;">💀 КРИТИЧЕСКИЙ ПРОВАЛ • НАТ 1</div>` : '');
      const secretTag = isSecret ? `<span style="font-size:0.7rem; background:#2e2438; border:1px solid #7c58a8; color:#e9d5ff; padding:1px 6px; border-radius:6px; margin-left:6px;">🤫 Скрыто (ГМ)</span>` : '';
      const resCol = isNat20 ? '#fde047' : (isNat1 ? '#f87171' : accent);

      host.innerHTML = `
        <div class="dfx6-result-card" style="--dfx-res-col:${resCol};">
          <div style="display:flex; align-items:center; gap:14px; text-align:left;">
            <div style="width:64px; height:64px; flex-shrink:0; border-radius:9px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); display:flex; align-items:center; justify-content:center; padding:4px; box-sizing:border-box;">
              <img src="${ESC(skin.img || DEFAULT_DICE_SKIN.img)}" alt="${ESC(skin.name)}" style="width:54px; height:54px; object-fit:contain;">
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
          <div style="display:flex; gap:7px; justify-content:center; flex-wrap:wrap; margin-top:10px; padding-top:9px; border-top:1px solid var(--ui-border,#3e372f);">
            <button class="btn-small btn-save" style="padding:5px 13px; font-size:0.78rem;" onclick="event.stopPropagation(); DICE_ROLL_VISUAL(window._dfxLastRollOpts || {});">🎲 Бросить ещё раз</button>
            <button class="btn-small" style="padding:5px 11px; font-size:0.78rem;" onclick="event.stopPropagation(); document.getElementById('dice-fx-overlay')?.remove(); window._diceState.showSkinPicker=true; OPEN_DICE_TRAY();">🎨 Сменить скин</button>
            <button class="btn-small" style="padding:5px 11px; font-size:0.78rem;" onclick="event.stopPropagation(); document.getElementById('dice-fx-overlay')?.remove(); RENDER_DICE_TRAY_IF_OPEN();">Закрыть</button>
          </div>
        </div>`;
    };

    if (!THREE) {
      box.innerHTML = `<div style="display:flex; height:100%; align-items:center; justify-content:center; color:#ccc; font-size:1.1rem;">🎲 Выпало: <b style="color:${accent}; margin-left:8px; font-size:2rem;">${total}</b></div>`;
      PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar);
      showResultBanner();
      return;
    }

    // === ИНИЦИАЛИЗАЦИЯ WEBGL СЦЕНЫ ===
    const W = box.clientWidth || 780;
    const H = box.clientHeight || 420;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      box.innerHTML = `<div style="display:flex; height:100%; align-items:center; justify-content:center; color:#ccc;">WebGL недоступен • Итог: <b style="color:${accent}; margin-left:8px; font-size:2rem;">${total}</b></div>`;
      showResultBanner();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.outputEncoding = THREE.sRGBEncoding;
    box.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envMap = CREATE_STUDIO_ENVMAP(THREE, renderer);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(34, W / H, 0.1, 60);
    const camBasePos = new THREE.Vector3(0, 7.6, 4.9);
    camera.position.copy(camBasePos);
    camera.lookAt(0, 0.15, 0.1);

    // Студийное 3-точечное освещение + динамический свет от стихии куба!
    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x16121c, 0.58);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 1.55);
    keyLight.position.set(-4.2, 8.8, 4.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 22;
    const scDim = 5.2;
    keyLight.shadow.camera.left = -scDim; keyLight.shadow.camera.right = scDim;
    keyLight.shadow.camera.top = scDim; keyLight.shadow.camera.bottom = -scDim;
    keyLight.shadow.bias = -0.0012;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rimLight.position.set(5.2, 4.5, -4.6);
    scene.add(rimLight);

    const elemPointLight = new THREE.PointLight(
      new THREE.Color(isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : prof.particleCol)),
      prof.element === 'none' ? 0.25 : 1.4,
      9
    );
    elemPointLight.position.set(0, 1.6, 0);
    scene.add(elemPointLight);

    // 3D Деревянно-бархатный лоток!
    const trayRadius = 3.55;
    const trayGroup = BUILD_WOOD_VELVET_TRAY(THREE, trayRadius);
    scene.add(trayGroup);

    // Подготовка списка 3D-кубов (для d100 — пара 3D d10!)
    const visualSpecs = [];
    if (sides === 100) {
      const v = raw[0];
      const tens = v === 100 ? '00' : String(Math.floor(v / 10) * 10).padStart(2, '0');
      const ones = v === 100 ? '0' : String(v % 10);
      visualSpecs.push({ sidesKey: 10, winLabel: tens, pool: ['00', '10', '20', '30', '40', '50', '60', '70', '80', '90'], dimmed: false });
      visualSpecs.push({ sidesKey: 10, winLabel: ones, pool: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], dimmed: false });
    } else {
      const basePool = Array.from({ length: sides }, (_, i) => i + 1);
      raw.forEach((fv, idx) => {
        const dimmed = mode !== 'normal' && (
          (mode === 'adv' && fv !== Math.max(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1])) ||
          (mode === 'dis' && fv !== Math.min(raw[0], raw[1]) && (idx === 1 || raw[0] !== raw[1]))
        );
        visualSpecs.push({ sidesKey: sides, winLabel: fv, pool: basePool, dimmed });
      });
    }

    const vCount = visualSpecs.length;
    const dieScale = vCount === 1 ? 0.96 : (vCount === 2 ? 0.84 : (vCount <= 4 ? 0.68 : 0.56));
    const spreadX = Math.min(1.85, 4.1 / Math.max(1, vCount));

    // Материал скошенных фасок (рёбер и углов куба)
    const bevelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isNat20 ? '#fde047' : prof.edgeHex),
      emissive: new THREE.Color(isNat20 ? '#facc15' : (prof.emissiveInt > 0.25 ? prof.emissiveHex : '#000000')),
      emissiveIntensity: isNat20 ? 0.65 : (prof.emissiveInt * 0.55),
      metalness: Math.max(0.55, prof.metalness),
      roughness: Math.min(0.28, prof.roughness),
      clearcoat: 0.75
    });

    const disposableMats = [bevelMat];
    const diceObjs = visualSpecs.map((sp, idx) => {
      const def = POLY_DEFS[sp.sidesKey] || POLY_DEFS[20];
      const geom = GET_BEVELED_GEOMETRY(THREE, sp.sidesKey);
      const others = sp.pool.filter(x => String(x) !== String(sp.winLabel));
      for (let i = others.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [others[i], others[j]] = [others[j], others[i]];
      }
      const labels = [sp.winLabel].concat(others);

      const mats = def.faces.map((f, fi) => {
        const m = CREATE_FACE_MATERIAL(
          THREE, labels[fi], f.uvs, prof, sp.sidesKey,
          fi === 0 && isNat20 && !sp.dimmed,
          fi === 0 && isNat1 && !sp.dimmed
        );
        if (sp.dimmed) { m.transparent = true; m.opacity = 0.48; }
        disposableMats.push(m);
        return m;
      });
      mats.push(bevelMat);

      const mesh = new THREE.Mesh(geom, mats);
      mesh.scale.setScalar(dieScale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      scene.add(mesh);

      // Точный целевой кватернион из матрицы rotMat3
      const rm = def.rotMat3;
      const m4 = new THREE.Matrix4().set(
        rm[0], rm[1], rm[2], 0,
        rm[3], rm[4], rm[5], 0,
        rm[6], rm[7], rm[8], 0,
        0, 0, 0, 1
      );
      const qTarget = new THREE.Quaternion().setFromRotationMatrix(m4);
      // Лёгкий естественный поворот вокруг вертикальной оси Y (±12°), чтобы куб лежал живо, но цифра оставалась прямой
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.22);
      qTarget.premultiply(qYaw);

      const tx = (idx - (vCount - 1) / 2) * spreadX;
      const tz = vCount > 3 ? (idx % 2 === 0 ? -0.58 : 0.62) : (Math.random() - 0.5) * 0.42;
      const sx = tx - 2.35 - idx * 0.25;
      const sz = tz + 1.55;
      const restY = def.restYUnit * dieScale;

      const spinAxis = new THREE.Vector3(0.55 + Math.random() * 0.5, 0.75 + Math.random() * 0.5, -0.5 - Math.random() * 0.4).normalize();
      const spinTurns = (2.6 + Math.random() * 1.1) * Math.PI * 2;

      return { mesh, qTarget, tx, tz, sx, sz, restY, spinAxis, spinTurns, delay: idx * 65, dimmed: sp.dimmed };
    });

    // 3D-декали стихийного следа на бархате
    const activeDecals = [];
    const decalGeom = new THREE.PlaneGeometry(2.65, 2.65);
    const spawnVelvetDecal = (x, z, scaleMul, isFinal) => {
      const decalKind = (isFinal && isNat1) ? 'nat1_crack' : prof.impactDecal;
      const dCol = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : prof.particleCol);
      const tex = GET_IMPACT_DECAL_TEXTURE(THREE, decalKind, dCol);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: isFinal ? 0.92 : 0.55,
        depthWrite: false,
        blending: (decalKind === 'dust' || decalKind === 'nat1_crack') ? THREE.NormalBlending : THREE.AdditiveBlending
      });
      const dm = new THREE.Mesh(decalGeom, mat);
      dm.rotation.x = -Math.PI / 2;
      dm.rotation.z = Math.random() * Math.PI * 2;
      dm.position.set(x, 0.012 + activeDecals.length * 0.002, z);
      const baseS = dieScale * scaleMul;
      dm.scale.set(baseS * 0.35, baseS * 0.35, 1);
      scene.add(dm);
      activeDecals.push({ mesh: dm, mat, targetS: baseS, life: 1, decay: isFinal ? 0.0045 : 0.022, spin: (decalKind === 'void_vortex' || decalKind === 'chrono_dial' || decalKind === 'star_prism') ? 0.45 : 0 });
    };

    // 3D-частицы в WebGL (Points)
    const maxPts = 140;
    const pPos = new Float32Array(maxPts * 3);
    const pCol = new Float32Array(maxPts * 3);
    const pData = Array.from({ length: maxPts }, () => ({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pointsMesh = new THREE.Points(pGeom, pMat);
    scene.add(pointsMesh);

    const spawn3DSparks = (x, z, burst = false) => {
      const cnt = burst ? (14 + rarRank * 9) : (5 + rarRank * 2);
      const pal = isNat20 ? ['#ffffff', '#fde047', '#fbbf24']
        : (isNat1 ? ['#ef4444', '#991b1b']
        : (prof.prism ? ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'] : [prof.particleCol, prof.secondCol]));
      let spawned = 0;
      for (let i = 0; i < maxPts && spawned < cnt; i++) {
        if (pData[i].active) continue;
        const ang = Math.random() * Math.PI * 2;
        const spd = (burst ? 0.045 : 0.024) + Math.random() * (burst ? 0.085 : 0.045);
        pData[i] = {
          active: true,
          x: x + (Math.random() - 0.5) * 0.25,
          y: 0.15 + Math.random() * 0.18,
          z: z + (Math.random() - 0.5) * 0.25,
          vx: Math.cos(ang) * spd,
          vy: (burst ? 0.085 : 0.05) + Math.random() * (burst ? 0.095 : 0.055),
          vz: Math.sin(ang) * spd,
          life: 1
        };
        const tc = new THREE.Color(pal[spawned % pal.length]);
        pCol[i * 3] = tc.r; pCol[i * 3 + 1] = tc.g; pCol[i * 3 + 2] = tc.b;
        spawned++;
      }
      pGeom.attributes.color.needsUpdate = true;
    };

    const getBounceHeight = (p) => {
      if (p < 0.44) { const q = p / 0.44; return (1 - q * q) * 2.95; }
      if (p < 0.74) { const q = (p - 0.44) / 0.30; return Math.sin(q * Math.PI) * 1.05; }
      const q = (p - 0.74) / 0.26;
      return Math.sin(q * Math.PI) * 0.32;
    };

    const durMs = (isNat20 || rarRank >= 6) ? 1180 : 960;
    const t0 = performance.now();
    let settled = false;
    let bounce1 = false, bounce2 = false;
    let shake = 0;
    let alive = true;
    let rafId = 0;

    activeCleanup = () => {
      alive = false;
      cancelAnimationFrame(rafId);
      disposableMats.forEach(m => {
        if (m.map) m.map.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        if (m.emissiveMap) m.emissiveMap.dispose();
        m.dispose();
      });
      activeDecals.forEach(d => d.mat.dispose());
      decalGeom.dispose();
      pGeom.dispose(); pMat.dispose();
      envMap.dispose();
      renderer.dispose();
    };

    const tmpQ = new THREE.Quaternion();

    const animate = (now) => {
      if (!alive || !ov.isConnected) return;
      rafId = requestAnimationFrame(animate);
      const el = now - t0;
      const rawP = Math.min(1, el / durMs);
      const p = (isNat20 && rawP > 0.72 && rawP < 1)
        ? 0.72 + Math.pow((rawP - 0.72) / 0.28, 1.38) * 0.28
        : rawP;

      // Удары об бархатный лоток
      if (!bounce1 && p >= 0.44) {
        bounce1 = true;
        PLAY_DICE_SFX('bounce', prof.sfxMat, rar);
        shake = 0.08 + rarRank * 0.015;
        diceObjs.forEach(d => {
          const bx = d.sx + (d.tx - d.sx) * 0.74;
          const bz = d.sz + (d.tz - d.sz) * 0.74;
          spawnVelvetDecal(bx, bz, 0.85, false);
          spawn3DSparks(bx, bz, false);
        });
      }
      if (!bounce2 && p >= 0.74) {
        bounce2 = true;
        PLAY_DICE_SFX('bounce', prof.sfxMat, rar);
        shake = Math.max(shake, 0.045);
        diceObjs.forEach(d => {
          const bx = d.sx + (d.tx - d.sx) * 0.93;
          const bz = d.sz + (d.tz - d.sz) * 0.93;
          spawn3DSparks(bx, bz, false);
        });
      }

      // Движение 3D-кубов
      const afterSec = Math.max(0, (el - durMs) * 0.001);
      diceObjs.forEach(d => {
        const lp = Math.max(0, Math.min(1, (el - d.delay) / Math.max(320, durMs - d.delay)));
        const lpEff = (isNat20 && lp > 0.72 && lp < 1) ? 0.72 + Math.pow((lp - 0.72) / 0.28, 1.38) * 0.28 : lp;
        const easePos = 1 - Math.pow(1 - lpEff, 2.3);
        const easeRot = 1 - Math.pow(1 - lpEff, 3.0);

        const h = lpEff < 1 ? getBounceHeight(lpEff) : 0;
        const shv = (settled && isNat1 && afterSec < 0.4) ? Math.sin(el * 0.09) * 0.1 * (1 - afterSec / 0.4) : 0;

        d.mesh.position.set(
          d.sx + (d.tx - d.sx) * easePos + shv,
          d.restY + h,
          d.sz + (d.tz - d.sz) * easePos
        );

        if (lpEff < 1) {
          tmpQ.setFromAxisAngle(d.spinAxis, d.spinTurns * (1 - easeRot));
          d.mesh.quaternion.copy(d.qTarget).premultiply(tmpQ);
        } else {
          d.mesh.quaternion.copy(d.qTarget);
        }
      });

      // Анимация стихийных декалей на бархате
      for (let i = activeDecals.length - 1; i >= 0; i--) {
        const dc = activeDecals[i];
        dc.life -= dc.decay;
        if (dc.life <= 0) {
          scene.remove(dc.mesh); dc.mat.dispose(); activeDecals.splice(i, 1); continue;
        }
        const curS = dc.mesh.scale.x + (dc.targetS - dc.mesh.scale.x) * 0.16;
        dc.mesh.scale.set(curS, curS, 1);
        dc.mat.opacity = Math.min(1, dc.life * 1.15);
        if (dc.spin) dc.mesh.rotation.z += dc.spin * 0.016;
      }

      // Анимация 3D-частиц
      let anyP = false;
      for (let i = 0; i < maxPts; i++) {
        const pt = pData[i];
        if (!pt.active) { pPos[i * 3 + 1] = -50; continue; }
        anyP = true;
        pt.x += pt.vx; pt.y += pt.vy; pt.z += pt.vz;
        pt.vy -= 0.0038; pt.vx *= 0.985; pt.vz *= 0.985;
        pt.life -= 0.018;
        if (pt.y < 0.03) { pt.y = 0.03; pt.vy *= -0.35; }
        if (pt.life <= 0) { pt.active = false; pPos[i * 3 + 1] = -50; }
        else { pPos[i * 3] = pt.x; pPos[i * 3 + 1] = pt.y; pPos[i * 3 + 2] = pt.z; }
      }
      if (anyP) pGeom.attributes.position.needsUpdate = true;

      // Камера: лёгкий зум после остановки + затухающая тряска при ударе
      const zoomK = settled ? Math.min(1, afterSec * 2.2) : 0;
      const sxCam = shake > 0.004 ? (Math.random() - 0.5) * shake : 0;
      const syCam = shake > 0.004 ? (Math.random() - 0.5) * shake : 0;
      shake *= 0.86;
      camera.position.set(
        camBasePos.x + sxCam,
        camBasePos.y - zoomK * 0.72 + syCam,
        camBasePos.z - zoomK * 0.48
      );
      camera.lookAt(0, 0.15, 0.05);

      elemPointLight.intensity = settled
        ? (isNat20 ? 2.4 + Math.sin(afterSec * 6) * 0.5 : (prof.element === 'none' ? 0.22 : 1.3 + Math.sin(afterSec * 3) * 0.25))
        : (prof.element === 'none' ? 0.25 : 1.5);

      if (!settled && rawP >= 1) {
        settled = true;
        shake = isNat20 ? 0.24 : (isNat1 ? 0.18 : 0.09 + rarRank * 0.015);
        diceObjs.forEach(d => {
          spawnVelvetDecal(d.tx, d.tz, isNat20 ? 1.5 : 1.22, true);
          spawn3DSparks(d.tx, d.tz, true);
        });
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar);
        showResultBanner();
        RENDER_DICE_TRAY_IF_OPEN();
      }

      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);
  };

  // ================================================================
  // 8. ЛОТОК КУБОВ + ВСТРОЕННЫЙ ВЫБОР СКИНОВ ПРЯМО В КОМНАТЕ (ДЛЯ ГМ И ИГРОКОВ)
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
      sides: st.sides, count: st.count, mod: st.mod, mode: st.mode,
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
    if (typeof window.PP_EQUIP_COSMETIC === 'function') window.PP_EQUIP_COSMETIC(cosId);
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
    const prof = RESOLVE_SKIN_PROFILE(skin);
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
        <div style="display:flex; align-items:center; gap:11px; cursor:pointer;" title="Открыть анимированный осмотр облика" onclick="OPEN_DICE_INSPECT_MODAL(PP_GET_ACTIVE_DICE_SKIN(), { owned: true, equipped: true })">
          ${window.DICE_RENDER_SHOWCASE_HTML(skin, 62, { static: true })}
          <div>
            <div style="font-size:0.72rem; color:var(--ui-muted,#aaa);">Активный 3D-облик кубов:</div>
            <b style="color:${glow}; font-size:0.95rem;">${ESC(skin.name)}</b>
            <div style="font-size:0.71rem; color:var(--ui-muted,#999);">${ESC(prof.elemTitle)}</div>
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
  }

  // ================================================================
  // 9. АВТО-ВСТРАИВАНИЕ КНОПОК В ХАБ, КОМНАТЫ ИГРОКОВ И КОМНАТЫ ГМ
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
        btn.title = '3D-Лоток кубиков D&D и скины';
        btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        anchor.after(btn);
      }
    }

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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch);
  else startWatch();
})();
