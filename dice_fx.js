// ================================================================
// 🎲 AAA 3D-КУБИКИ D&D НА WEBGL (THREE.JS) — ЭТАП 5.5 (dice_fx.js v8.5 — 1-в-1 визуальный аудит 36 скинов по скринам + нет чёрной сетки + 3D-эффекты от ВСЕХ кубов + пресеты света ПК/телефон)
// • Мгновенный запуск без лагов: постоянный WebGL-движок (Singleton + фоновый прогрев)
//   и единый PBR Texture Atlas (2 draw-call вместо 21, кэш атласов на скин+грань)
// • Полноэкранная 3D-сцена без обрезки деревянно-бархатного лотка на любом мониторе/экране
// • Настоящая 3D-физика броска: отскоки от 8 деревянных бортиков (со стуком дерева),
//   упругие столкновения кубов друг с другом (2d20, 4d6, d100) и честное приземление
//   на выпавшую грань с настоящей D&D-нумерацией (противоположные грани: 7 / 9 / 13 / 21)
// • Устойчивая посадка d4 на плоское основание (выпавшая грань прямо к камере!)
// • 5 рельефных типографик гравировки + Окно анимированного осмотра + полная поддержка ГМ
// ================================================================
(function INIT_DICE_FX_V65() {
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

  let savedThrowPower = 'normal';
  let savedLightPreset = 'standard';
  try {
    const sp = localStorage.getItem('dnd_dice_throw_power_v1');
    if (['light', 'normal', 'strong'].includes(sp)) savedThrowPower = sp;
    const lp = localStorage.getItem('dnd_dice_light_preset_v1');
    if (['soft', 'standard', 'bright'].includes(lp)) savedLightPreset = lp;
  } catch (e) {}

  const LIGHT_PRESETS = {
    soft:     { label: '🌙 Мягкий',   exposure: 0.78, keyInt: 0.96, hemiInt: 0.42, rimInt: 0.36, elemMul: 0.72 },
    standard: { label: '☀️ Стандарт', exposure: 1.02, keyInt: 1.28, hemiInt: 0.56, rimInt: 0.52, elemMul: 1.00 },
    bright:   { label: '✨ Яркий',    exposure: 1.24, keyInt: 1.56, hemiInt: 0.72, rimInt: 0.68, elemMul: 1.22 }
  };

  window._diceState = {
    sides: 20,
    count: 1,
    mod: 0,
    mode: 'normal',
    throwPower: savedThrowPower,
    lightPreset: savedLightPreset,
    postToChat: true,
    gmSecret: false,
    showSkinPicker: false,
    skinFilter: 'all',
    formulaDraft: '',
    inspectSides: 20,
    history: []
  };

  window.DICE_SET_THROW_POWER = function(pw) {
    const clean = ['light', 'normal', 'strong'].includes(pw) ? pw : 'normal';
    window._diceState.throwPower = clean;
    try { localStorage.setItem('dnd_dice_throw_power_v1', clean); } catch (e) {}
    RENDER_DICE_TRAY_IF_OPEN();
  };

  function APPLY_LIGHT_PRESET_TO_ENGINE(presetKey) {
    const cfg = LIGHT_PRESETS[presetKey] || LIGHT_PRESETS.standard;
    if (!ENGINE) return;
    ENGINE.renderer.toneMappingExposure = cfg.exposure;
    if (ENGINE.keyLight) ENGINE.keyLight.intensity = cfg.keyInt;
    if (ENGINE.hemi) ENGINE.hemi.intensity = cfg.hemiInt;
    if (ENGINE.rimLight) ENGINE.rimLight.intensity = cfg.rimInt;
    ENGINE.elemMul = cfg.elemMul;
  }

  window.DICE_SET_LIGHT_PRESET = function(presetKey) {
    const clean = LIGHT_PRESETS[presetKey] ? presetKey : 'standard';
    window._diceState.lightPreset = clean;
    try { localStorage.setItem('dnd_dice_light_preset_v1', clean); } catch (e) {}
    APPLY_LIGHT_PRESET_TO_ENGINE(clean);
    // Обновляем активную кнопку прямо на арене, если она открыта
    document.querySelectorAll('.dfx-light-pill button[data-lp]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-lp') === clean);
    });
    RENDER_DICE_TRAY_IF_OPEN();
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
  // 1. МАТЕРИАЛЬНЫЙ, СТИХИЙНЫЙ И ДЕКАЛЬНЫЙ ПРОФИЛЬ ДЛЯ 55 СКИНОВ
  // ================================================================
  function RESOLVE_SKIN_PROFILE(skin) {
    const id = String((skin && skin.id) || '').toLowerCase();
    const glow = (skin && skin.glow) || '#d2b278';

    // ============================================================
    // 9 СКИНОВ COMMON — ВИЗУАЛЬНО СВЕРЕНЫ 1-В-1 ПО СКРИНАМ ОБЛИКОВ
    // ============================================================
    if (id === 'dc_com_stone') {
      // Треснувший Камень: тёплый серый выветренный камень, тёмные трещины, без чёрной рамки!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Треснувший серый камень', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#6c665d', faceAccent: '#969085', edgeHex: '#8d877c', edgeStyle: 'seamless',
        inkHex: '#25211c', inkStroke: 'rgba(218,212,200,0.45)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.90, clearcoat: 0.02,
        pattern: 'cracked_stone', fontStyle: 'serif', particleCol: '#9c968b', secondCol: '#6c665d'
      };
    }
    if (id === 'dc_com_wood') {
      // Старый Дуб: тёплое золотисто-коричневое дерево с прожилками и тёмной резьбой цифр!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪵 Выдержанный старый дуб', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#6b4728', faceAccent: '#a87849', edgeHex: '#8c6138', edgeStyle: 'seamless',
        inkHex: '#241307', inkStroke: 'rgba(222,186,140,0.45)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.72, clearcoat: 0.10,
        pattern: 'old_oak', fontStyle: 'serif', particleCol: '#a87849', secondCol: '#6b4728'
      };
    }
    if (id === 'dc_com_iron') {
      // Ржавое Железо: серо-стальной кованый металл с явными рыжими пятнами ржавчины по стыкам!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '⚒️ Кованое железо со следами ржавчины', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#595c61', faceAccent: '#868b92', edgeHex: '#8a5636', edgeStyle: 'seamless',
        inkHex: '#1f1d1c', inkStroke: 'rgba(200,205,212,0.5)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.46, roughness: 0.56, clearcoat: 0.06,
        pattern: 'rusted_iron', fontStyle: 'gothic', particleCol: '#a85d32', secondCol: '#868b92'
      };
    }
    if (id === 'dc_com_bone') {
      // Резная Кость: состаренная тёплая жёлто-кремовая кость с трещинками и тёмно-коричневыми цифрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Состаренная резная кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#b39a74', faceAccent: '#e2d0b0', edgeHex: '#cbb590', edgeStyle: 'seamless',
        inkHex: '#2c1b0c', inkStroke: 'rgba(248,236,214,0.52)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.52, clearcoat: 0.16,
        pattern: 'carved_bone', fontStyle: 'serif', particleCol: '#e2d0b0', secondCol: '#9c825c'
      };
    }
    if (id === 'dc_com_wood_cube') {
      // Дубовый Куб: светлый медово-золотистый дуб с выжженными точками/узором (светлее Старого Дуба!)
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪵 Светлый медовый дубовый куб', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#8d5f31', faceAccent: '#c9965d', edgeHex: '#a87844', edgeStyle: 'seamless',
        inkHex: '#2b1608', inkStroke: 'rgba(245,214,168,0.48)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.64, clearcoat: 0.14,
        pattern: 'oak_timber', fontStyle: 'serif', particleCol: '#c9965d', secondCol: '#8d5f31'
      };
    }
    if (id === 'dc_com_slate') {
      // Каменный Сланец: холодный серо-графитовый слоистый сланец со светло-серыми цифрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Холодный слоистый сланец', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#4b5058', faceAccent: '#717882', edgeHex: '#636972', edgeStyle: 'seamless',
        inkHex: '#e6ebf2', inkStroke: 'rgba(18,22,28,0.82)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.08, roughness: 0.80, clearcoat: 0.04,
        pattern: 'layered_slate', fontStyle: 'serif', particleCol: '#8c94a0', secondCol: '#565c66'
      };
    }
    if (id === 'dc_com_terracotta') {
      // Глиняный Октаэдр: тёплая рыжевато-терракотовая обожжённая глина!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🏺 Обожжённая терракотовая глина', sfxMat: 'stone', matWeight: 'medium',
        baseHex: '#8f4d30', faceAccent: '#c97e56', edgeHex: '#b36b46', edgeStyle: 'seamless',
        inkHex: '#331509', inkStroke: 'rgba(242,196,162,0.48)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.02, roughness: 0.88, clearcoat: 0.02,
        pattern: 'terracotta_clay', fontStyle: 'serif', particleCol: '#c97e56', secondCol: '#8f4d30'
      };
    }
    if (id === 'dc_com_ivory') {
      // Слоновая Кость: чистая светлая полированная кремово-белая слоновая кость с благородными золотисто-коричневыми цифрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Гладкая полированная слоновая кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#d9ccb2', faceAccent: '#f5eedc', edgeHex: '#e6dcc6', edgeStyle: 'seamless',
        inkHex: '#593e1e', inkStroke: 'rgba(255,252,244,0.75)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.24, clearcoat: 0.52,
        pattern: 'polished_ivory', fontStyle: 'serif', particleCol: '#f5eedc', secondCol: '#c7b28e'
      };
    }
    if (id === 'dc_com_rustrock') {
      // Медный Самородок: тёплая кованая красновато-рыжая медь с прожилками породы!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🥉 Кованый медный самородок', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#7d4628', faceAccent: '#c4794d', edgeHex: '#d48d61', edgeStyle: 'seamless',
        inkHex: '#2e1408', inkStroke: 'rgba(242,188,150,0.52)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.44, roughness: 0.46, clearcoat: 0.14,
        pattern: 'copper_ore', fontStyle: 'rune', particleCol: '#d48d61', secondCol: '#915230'
      };
    }

    // ============================================================
    // 9 СКИНОВ UNCOMMON — ВИЗУАЛЬНО СВЕРЕНЫ 1-В-1 ПО СКРИНАМ ОБЛИКОВ
    // ============================================================
    if (id === 'dc_unc_jade') {
      // Лесной Нефрит: насыщенный шалфейно-лесной нефрит в тёплой бронзовой оправе с золотистыми цифрами!
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '🌿 Лесной нефрит в золотой оправе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#2f573d', faceAccent: '#4f8560', edgeHex: '#bfa068', edgeStyle: 'metallic_trim',
        inkHex: '#f5e7bf', inkStroke: 'rgba(18,38,24,0.85)',
        emissiveHex: '#3f7852', emissiveInt: 0.08, metalness: 0.14, roughness: 0.22, clearcoat: 0.62,
        pattern: 'imperial_jade', fontStyle: 'serif', particleCol: '#6cb882', secondCol: '#d4b87c'
      };
    }
    if (id === 'dc_unc_copper') {
      // Патинированная Медь: СВЕТЛАЯ бирюзово-зелёная патина на гранях + тёплая медная окантовка по рёбрам!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪙 Бирюзовая патина на кованой меди', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#3c7566', faceAccent: '#63a693', edgeHex: '#bd7648', edgeStyle: 'metallic_trim',
        inkHex: '#f7ead0', inkStroke: 'rgba(26,52,44,0.85)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.36, roughness: 0.44, clearcoat: 0.18,
        pattern: 'patina_copper', fontStyle: 'serif', particleCol: '#63a693', secondCol: '#c98050'
      };
    }
    if (id === 'dc_unc_obsidian') {
      // Тёмный Обсидиан: гладкое чёрное вулканическое стекло с графитовыми сколами и серебристыми цифрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🌑 Глянцевый чёрный обсидиан', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#13151c', faceAccent: '#2b303d', edgeHex: '#4f5769', edgeStyle: 'seamless',
        inkHex: '#dce3ee', inkStroke: 'rgba(0,0,0,0.9)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.18, roughness: 0.12, clearcoat: 0.88,
        pattern: 'volcanic_obsidian', fontStyle: 'gothic', particleCol: '#7b8499', secondCol: '#3d4352'
      };
    }
    if (id === 'dc_unc_leather') {
      // Кожа и Рог: коричневая седельная кожа с бежевой прошивкой и светло-кремовыми роговыми рёбрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🥾 Прошитая кожа с роговыми вставками', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#59331d', faceAccent: '#875436', edgeHex: '#d6c1a0', edgeStyle: 'stitched',
        inkHex: '#f5e8ce', inkStroke: 'rgba(36,18,8,0.88)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.74, clearcoat: 0.10,
        pattern: 'stitched_leather', fontStyle: 'serif', particleCol: '#d6c1a0', secondCol: '#875436'
      };
    }
    if (id === 'dc_unc_patina_cube') {
      // Медный Куб Патины: СВЕТЛЫЙ мятно-шалфейный куб с медными угловыми клёпками и ТЁМНЫМИ цифрами!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🌿 Мятная патина с медными клёпками', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#588c72', faceAccent: '#86bd9f', edgeHex: '#a86e44', edgeStyle: 'metallic_trim',
        inkHex: '#1f362a', inkStroke: 'rgba(210,240,222,0.55)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.28, roughness: 0.56, clearcoat: 0.12,
        pattern: 'heavy_patina', fontStyle: 'serif', particleCol: '#86bd9f', secondCol: '#b87a4e'
      };
    }
    if (id === 'dc_unc_slate_bronze') {
      // Бронзовый Сланец: тёмный графитовый сланец в аккуратной античной бронзовой оправе с золотистыми цифрами!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Тёмный сланец в бронзовой оправе', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#2f343c', faceAccent: '#484f59', edgeHex: '#b38b56', edgeStyle: 'metallic_trim',
        inkHex: '#ebd09a', inkStroke: 'rgba(16,18,22,0.88)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.24, roughness: 0.62, clearcoat: 0.12,
        pattern: 'slate_bronze', fontStyle: 'gothic', particleCol: '#b38b56', secondCol: '#697280'
      };
    }
    if (id === 'dc_unc_bone_rune') {
      // Руническая Кость: светлая кость с резной тёмно-коричневой рунической каймой и тёмными цифрами!
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Ритуальная кость с тёмной резьбой', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#c4ab86', faceAccent: '#ebd9ba', edgeHex: '#6e4526', edgeStyle: 'metallic_trim',
        inkHex: '#291509', inkStroke: 'rgba(250,238,214,0.60)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.46, clearcoat: 0.20,
        pattern: 'rune_bone', fontStyle: 'rune', particleCol: '#ebd9ba', secondCol: '#8c5a32'
      };
    }
    if (id === 'dc_unc_brass') {
      // Старинная Латунь: СВЕТЛОЕ античное золотисто-латунное литьё (не чернеет!) с глубокой тёмной гравировкой!
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '⚙️ Шлифованная старинная латунь', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#947438', faceAccent: '#d6b465', edgeHex: '#ebd088', edgeStyle: 'seamless',
        inkHex: '#291c08', inkStroke: 'rgba(250,230,170,0.58)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.52, roughness: 0.28, clearcoat: 0.30,
        pattern: 'aged_brass', fontStyle: 'steampunk', particleCol: '#dec072', secondCol: '#a68342'
      };
    }
    if (id === 'dc_unc_teal_jade') {
      // Изумрудный Малахит: глубокий бирюзово-изумрудный малахит с волнистыми кольцами и светло-мятными цифрами!
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '🌿 Узорчатый изумрудный малахит', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#134d44', faceAccent: '#298272', edgeHex: '#42a390', edgeStyle: 'seamless',
        inkHex: '#e6fff7', inkStroke: 'rgba(8,36,30,0.88)',
        emissiveHex: '#1e6e60', emissiveInt: 0.08, metalness: 0.10, roughness: 0.18, clearcoat: 0.78,
        pattern: 'banded_malachite', fontStyle: 'serif', particleCol: '#42b39b', secondCol: '#9cf0da'
      };
    }

    // ============================================================
    // 9 СКИНОВ RARE — ВИЗУАЛЬНО СВЕРЕНЫ 1-В-1 ПО СКРИНАМ ОБЛИКОВ
    // ============================================================
    if (id === 'dc_rar_sapphire') {
      // Сапфировая Филигрань: глубокий королевский синий сапфир + яркая ажурная серебряная филигрань!
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '💎 Королевский сапфир в серебряной филиграни', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#173878', faceAccent: '#2e63bd', edgeHex: '#b4cce3', edgeStyle: 'filigree',
        inkHex: '#ffffff', inkStroke: 'rgba(10,24,58,0.88)',
        emissiveHex: '#2a62c4', emissiveInt: 0.20, metalness: 0.16, roughness: 0.16, clearcoat: 0.72,
        pattern: 'sapphire_filigree', fontStyle: 'serif', particleCol: '#60a5fa', secondCol: '#d6eaff'
      };
    }
    if (id === 'dc_rar_ice') {
      // Ледниковый Кристалл: прозрачно-голубой ледник с ледяными трещинами и тёмно-синими читаемыми цифрами!
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime',
        elemTitle: '❄️ Ледниковый голубой кристалл', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#3c84ad', faceAccent: '#75bfe0', edgeHex: '#b8e6f7', edgeStyle: 'seamless',
        inkHex: '#0d324d', inkStroke: 'rgba(225,248,255,0.85)',
        emissiveHex: '#4ea8d4', emissiveInt: 0.14, metalness: 0.06, roughness: 0.18, clearcoat: 0.68,
        pattern: 'glacial_ice', fontStyle: 'serif', particleCol: '#7dd3fc', secondCol: '#dff6ff'
      };
    }
    if (id === 'dc_rar_clockwork') {
      // Паровой Механизм: богатое античное золото и бронза с плотными шестерёнками!
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint',
        elemTitle: '⚙️ Латунный паровой механизм с шестернями', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#63411d', faceAccent: '#ab7b3e', edgeHex: '#deb86e', edgeStyle: 'metallic_trim',
        inkHex: '#fff4d4', inkStroke: 'rgba(42,24,8,0.9)',
        emissiveHex: '#b58438', emissiveInt: 0.08, metalness: 0.54, roughness: 0.28, clearcoat: 0.30,
        pattern: 'clockwork_gears', fontStyle: 'steampunk', particleCol: '#deb86e', secondCol: '#ab7b3e'
      };
    }
    if (id === 'dc_rar_seaglass') {
      // Морское Стекло: нежно-бирюзовое матовое аква-стекло с пузырьками, без металлических рамок!
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'crystal_ring',
        elemTitle: '🌊 Матовое бирюзовое морское стекло', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#26787d', faceAccent: '#52b8bd', edgeHex: '#94dede', edgeStyle: 'seamless',
        inkHex: '#08363b', inkStroke: 'rgba(215,252,252,0.82)',
        emissiveHex: '#35a6ab', emissiveInt: 0.14, metalness: 0.04, roughness: 0.38, clearcoat: 0.45,
        pattern: 'frosted_seaglass', fontStyle: 'serif', particleCol: '#5eead4', secondCol: '#b8f5f2'
      };
    }
    if (id === 'dc_rar_frost_rune') {
      // Северные Руны Льда: морозный светло-синий лёд + ЯРКИЕ неоново-голубые вырезанные руны по центру и краям!
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime',
        elemTitle: '❄️ Морозный камень с сияющими рунами льда', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#4f8db0', faceAccent: '#86c4de', edgeHex: '#bde8f7', edgeStyle: 'glow_vein',
        inkHex: '#0a3352', inkStroke: 'rgba(180,242,255,0.92)',
        emissiveHex: '#22c8ff', emissiveInt: 0.24, metalness: 0.08, roughness: 0.22, clearcoat: 0.60,
        pattern: 'frost_runes', fontStyle: 'rune', particleCol: '#38bdf8', secondCol: '#e0f7ff'
      };
    }
    if (id === 'dc_rar_steampunk_cube') {
      // Куб Стимпанка: ИЗУМРУДНО-ЗЕЛЁНЫЕ эфирные пластины + массивная золотисто-бронзовая рама с шестернями!
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint',
        elemTitle: '⚙️ Куб стимпанка с изумрудным эфиром и латунью', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#255240', faceAccent: '#428a68', edgeHex: '#c79c52', edgeStyle: 'metallic_trim',
        inkHex: '#fdf0c4', inkStroke: 'rgba(22,42,30,0.9)',
        emissiveHex: '#42b883', emissiveInt: 0.24, metalness: 0.44, roughness: 0.30, clearcoat: 0.26,
        pattern: 'steampunk_aether', fontStyle: 'steampunk', particleCol: '#52d49a', secondCol: '#d9ae62'
      };
    }
    if (id === 'dc_rar_amethyst_cryst') {
      // Кристалл Аметиста: чистый сиренево-фиолетовый огранённый аметист без тёмных рамок!
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🔮 Чистый огранённый кристалл аметиста', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#592885', faceAccent: '#9957cc', edgeHex: '#cda3eb', edgeStyle: 'seamless',
        inkHex: '#ffffff', inkStroke: 'rgba(42,14,68,0.88)',
        emissiveHex: '#944ad6', emissiveInt: 0.22, metalness: 0.10, roughness: 0.14, clearcoat: 0.78,
        pattern: 'amethyst_facets', fontStyle: 'astral', particleCol: '#c084fc', secondCol: '#f0dbff'
      };
    }
    if (id === 'dc_rar_aqua_filigree') {
      // Аквамариновый Узор: нежный светло-мятный аквамарин в белой кружевной филиграни!
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🌊 Светлый аквамарин в платиновой филиграни', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#4b8a85', faceAccent: '#7cc2ba', edgeHex: '#d4ece8', edgeStyle: 'filigree',
        inkHex: '#103b38', inkStroke: 'rgba(232,252,250,0.88)',
        emissiveHex: '#5cc4b8', emissiveInt: 0.14, metalness: 0.12, roughness: 0.18, clearcoat: 0.68,
        pattern: 'aqua_filigree', fontStyle: 'serif', particleCol: '#7ce0d4', secondCol: '#e6faf8'
      };
    }
    if (id === 'dc_rar_midnight_saph') {
      // Полуночный Сапфир: строгий тёмно-синий/графитовый сапфир с гладкими серебристыми гранями!
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🌌 Строгий полуночный сапфир в серебре', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#252d40', faceAccent: '#424e6b', edgeHex: '#99a6bd', edgeStyle: 'metallic_trim',
        inkHex: '#edf2fa', inkStroke: 'rgba(14,18,28,0.9)',
        emissiveHex: '#3f568a', emissiveInt: 0.14, metalness: 0.22, roughness: 0.16, clearcoat: 0.72,
        pattern: 'midnight_sapphire', fontStyle: 'astral', particleCol: '#8fa5cc', secondCol: '#dce6f5'
      };
    }

    // ============================================================
    // 9 СКИНОВ EPIC — ВИЗУАЛЬНО СВЕРЕНЫ 1-В-1 + 3D-ЭФФЕКТЫ ОТ КАЖДОГО КУБА!
    // ============================================================
    if (id === 'dc_epi_amethyst') {
      // Тайный Аметист: ярко-пурпурный/маджентовый сияющий кристалл с розово-золотыми рёбрами и магическими искрами!
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring', live3dFx: 'arcane_orbit',
        elemTitle: '🔮 Тайный аметист + пурпурная аура на каждом кубе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#6b1d7d', faceAccent: '#b84ad4', edgeHex: '#eba8d8', edgeStyle: 'filigree',
        inkHex: '#ffffff', inkStroke: 'rgba(56,10,66,0.92)',
        emissiveHex: '#e056fd', emissiveInt: 0.34, metalness: 0.18, roughness: 0.14, clearcoat: 0.80,
        pattern: 'epic_amethyst', fontStyle: 'astral', particleCol: '#f078ff', secondCol: '#ffd1f3'
      };
    }
    if (id === 'dc_epi_storm') {
      // Грозовая Молния: тёмный грозовой синий камень с ветвящимися разрядами + 3D-МОЛНИИ ОТ ВСЕХ КУБОВ!
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'lightning_burn', live3dFx: 'lightning_arcs',
        elemTitle: '⚡ Грозовая молния + 3D-разряды между всеми кубами', sfxMat: 'storm', matWeight: 'medium',
        baseHex: '#223b5e', faceAccent: '#3e699c', edgeHex: '#84c5f0', edgeStyle: 'glow_vein',
        inkHex: '#f0f9ff', inkStroke: 'rgba(12,26,48,0.92)',
        emissiveHex: '#4cc3ff', emissiveInt: 0.34, metalness: 0.24, roughness: 0.22, clearcoat: 0.62,
        pattern: 'epic_storm', fontStyle: 'rune', particleCol: '#60c8ff', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_epi_lightning') {
      // Сфера Шторма: ЯРКИЙ бирюзово-голубой плазменный кристалл (светлее и электричнее Грозовой Молнии!)
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'lightning_burn', live3dFx: 'lightning_arcs',
        elemTitle: '⚡ Плазменная сфера шторма + частые 3D-дуги', sfxMat: 'storm', matWeight: 'medium',
        baseHex: '#1f6482', faceAccent: '#45a6cc', edgeHex: '#9cf0ff', edgeStyle: 'glow_vein',
        inkHex: '#ffffff', inkStroke: 'rgba(10,44,64,0.92)',
        emissiveHex: '#38e8ff', emissiveInt: 0.38, metalness: 0.14, roughness: 0.16, clearcoat: 0.76,
        pattern: 'epic_lightning', fontStyle: 'rune', particleCol: '#4df0ff', secondCol: '#e0fcff'
      };
    }
    if (id === 'dc_epi_void') {
      // Некротическая Бездна: тёмно-фиолетовая бездна + светящиеся БИРЮЗОВЫЕ духи и фиолетовый вихрь!
      return {
        element: 'void', inspectFx: 'singularity_rift', impactDecal: 'void_vortex', live3dFx: 'void_vortex',
        elemTitle: '🌀 Некротическая Бездна + 3D-вихрь духов на каждом кубе', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#251c45', faceAccent: '#48387d', edgeHex: '#48d1c8', edgeStyle: 'glow_vein',
        inkHex: '#d6fffc', inkStroke: 'rgba(18,12,42,0.92)',
        emissiveHex: '#48d1c8', emissiveInt: 0.34, metalness: 0.20, roughness: 0.24, clearcoat: 0.56,
        pattern: 'epic_void', fontStyle: 'rune', particleCol: '#48e5d8', secondCol: '#a855f7'
      };
    }
    if (id === 'dc_epi_bramble') {
      // Живой Терновник: яркий изумрудно-зелёный кристалл, оплетённый шипастыми лозами + лаймовое свечение!
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines', live3dFx: 'nature_spores',
        elemTitle: '🌿 Живой терновник + 3D-споры изумрудного леса', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1c5e2b', faceAccent: '#38a84b', edgeHex: '#82ed6b', edgeStyle: 'glow_vein',
        inkHex: '#f2ffe8', inkStroke: 'rgba(10,38,16,0.92)',
        emissiveHex: '#52e65c', emissiveInt: 0.30, metalness: 0.10, roughness: 0.28, clearcoat: 0.48,
        pattern: 'epic_bramble', fontStyle: 'rune', particleCol: '#70ff78', secondCol: '#d9f99d'
      };
    }
    if (id === 'dc_epi_forest_rune') {
      // Лесной Рунный Камень: мшистый тёмно-оливковый камень с ТЁПЛЫМИ ЖЁЛТО-ЗЕЛЁНЫМИ рунами друидов!
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines', live3dFx: 'nature_spores',
        elemTitle: '🌲 Мшистый рунный камень + светлячки друидов', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#334d22', faceAccent: '#567d36', edgeHex: '#c4e058', edgeStyle: 'seamless',
        inkHex: '#f9ffbd', inkStroke: 'rgba(20,34,12,0.92)',
        emissiveHex: '#b8e639', emissiveInt: 0.30, metalness: 0.06, roughness: 0.52, clearcoat: 0.18,
        pattern: 'epic_forest_rune', fontStyle: 'rune', particleCol: '#d9ff66', secondCol: '#86efac'
      };
    }
    if (id === 'dc_epi_necrotic') {
      // Проклятый Изумруд: ТЁМНО-ФИОЛЕТОВЫЙ проклятый кристалл с ЯДОВИТО-НЕОНОВО-ЗЕЛЁНЫМИ трещинами и дымом!
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines', live3dFx: 'necrotic_mist',
        elemTitle: '💀 Проклятый изумруд + токсичный 3D-туман душ', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#2a1b3d', faceAccent: '#432b5e', edgeHex: '#42eb77', edgeStyle: 'glow_vein',
        inkHex: '#ccffda', inkStroke: 'rgba(18,10,28,0.94)',
        emissiveHex: '#39e66d', emissiveInt: 0.36, metalness: 0.18, roughness: 0.22, clearcoat: 0.62,
        pattern: 'epic_necrotic', fontStyle: 'gothic', particleCol: '#42ff7a', secondCol: '#a855f7'
      };
    }
    if (id === 'dc_epi_blood_ruby') {
      // Кровавый Рубин: насыщенный светящийся алый рубин в острой золотисто-бронзовой оправе + сердцебиение!
      return {
        element: 'blood', inspectFx: 'blood_pulse', impactDecal: 'blood_rune', live3dFx: 'blood_pulse',
        elemTitle: '🩸 Кровавый рубин + пульс сердца на каждом кубе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#630e15', faceAccent: '#b81d28', edgeHex: '#d49a6a', edgeStyle: 'filigree',
        inkHex: '#fff2e8', inkStroke: 'rgba(48,4,8,0.92)',
        emissiveHex: '#e6222e', emissiveInt: 0.34, metalness: 0.22, roughness: 0.14, clearcoat: 0.80,
        pattern: 'epic_blood_ruby', fontStyle: 'gothic', particleCol: '#ff3848', secondCol: '#e0a672'
      };
    }
    if (id === 'dc_epi_starlight') {
      // Звёздное Сияние: глубокий сине-кобальтовый космос с белыми созвездиями и орбитой звёзд вокруг каждого куба!
      return {
        element: 'cosmic', inspectFx: 'star_constellation', impactDecal: 'star_constellation', live3dFx: 'arcane_orbit',
        elemTitle: '✨ Звёздное сияние + 3D-орбита звёзд вокруг каждого куба', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#293e75', faceAccent: '#4a6db5', edgeHex: '#b4d6f5', edgeStyle: 'filigree',
        inkHex: '#ffffff', inkStroke: 'rgba(16,28,62,0.92)',
        emissiveHex: '#73b0ff', emissiveInt: 0.30, metalness: 0.22, roughness: 0.18, clearcoat: 0.72,
        pattern: 'epic_starlight', fontStyle: 'astral', particleCol: '#bae6fd', secondCol: '#fef08a'
      };
    }

    // === 9 СКИНОВ LEGENDARY (БУДЕМ ДЕТАЛЬНО ПРОКАЧИВАТЬ НА ЭТАПАХ 6–7) ===
    if (id === 'dc_leg_hellfire' || id === 'dc_leg_demon_cube') {
      const isDemon = id === 'dc_leg_demon_cube';
      return {
        element: 'hellfire', inspectFx: 'pentagram_fire', impactDecal: 'pentagram_fire', live3dFx: 'blood_pulse',
        elemTitle: '🔥 Адское пламя и огненная пентаграмма', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: isDemon ? '#331410' : '#301212', faceAccent: isDemon ? '#5c261c' : '#57221d',
        edgeHex: '#f07c2e', edgeStyle: 'glow_vein', inkHex: '#fde047',
        emissiveHex: '#f97316', emissiveInt: 0.44, metalness: 0.36, roughness: 0.34, clearcoat: 0.22,
        pattern: 'cracks_fire', fontStyle: 'gothic', particleCol: '#fb923c', secondCol: '#ef4444'
      };
    }
    if (id === 'dc_leg_dragon_magma' || id === 'dc_leg_dwarven' || id === 'dc_leg_forge_rune') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch', live3dFx: 'blood_pulse',
        elemTitle: '🌋 Раскалённая магма и жар кузницы', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: '#4f220d', faceAccent: '#8c3f1c', edgeHex: '#f0b85c', edgeStyle: 'glow_vein', inkHex: '#fef08a',
        emissiveHex: '#f97316', emissiveInt: 0.42, metalness: 0.44, roughness: 0.32, clearcoat: 0.22,
        pattern: 'cracks_fire', fontStyle: 'rune', particleCol: '#f97316', secondCol: '#fde047'
      };
    }
    if (id === 'dc_leg_seraph') {
      return {
        element: 'seraph', inspectFx: 'seraph_wings', impactDecal: 'wings_gold', live3dFx: 'arcane_orbit',
        elemTitle: '🕊️ Золотые крылья Серафима и небесный свет', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#9c6e2b', faceAccent: '#e0b354', edgeHex: '#fae89b', edgeStyle: 'filigree', inkHex: '#ffffff',
        emissiveHex: '#f5c84c', emissiveInt: 0.28, metalness: 0.56, roughness: 0.20, clearcoat: 0.72,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#fde047', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_leg_phoenix') {
      return {
        element: 'phoenix', inspectFx: 'phoenix_wings', impactDecal: 'wings_fire', live3dFx: 'blood_pulse',
        elemTitle: '🔥 Крылья Феникса и перья огня', sfxMat: 'fire', matWeight: 'medium',
        baseHex: '#731d12', faceAccent: '#ba3a26', edgeHex: '#f5c25b', edgeStyle: 'filigree', inkHex: '#fffbeb',
        emissiveHex: '#f97316', emissiveInt: 0.40, metalness: 0.42, roughness: 0.24, clearcoat: 0.54,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#fb923c', secondCol: '#fde047'
      };
    }
    if (id === 'dc_leg_solar') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare', live3dFx: 'arcane_orbit',
        elemTitle: '☀️ Ангельский солнечный свет', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#b3661e', faceAccent: '#eba844', edgeHex: '#fce48d', edgeStyle: 'filigree', inkHex: '#ffffff',
        emissiveHex: '#f59e0b', emissiveInt: 0.34, metalness: 0.52, roughness: 0.20, clearcoat: 0.72,
        pattern: 'epic_starlight', fontStyle: 'serif', particleCol: '#fde047', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_leg_emerald_dragon') {
      return {
        element: 'jade_dragon', inspectFx: 'jade_dragon', impactDecal: 'jade_vortex', live3dFx: 'nature_spores',
        elemTitle: '🐉 Изумрудный вихрь Нефритового Дракона', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#1d4d52', faceAccent: '#388585', edgeHex: '#cbd6a8', edgeStyle: 'filigree', inkHex: '#f7fce3',
        emissiveHex: '#3ba696', emissiveInt: 0.28, metalness: 0.22, roughness: 0.20, clearcoat: 0.74,
        pattern: 'scales', fontStyle: 'rune', particleCol: '#5eead4', secondCol: '#d9f99d'
      };
    }

    // === 10 СКИНОВ MYTHIC (БУДЕМ ДЕТАЛЬНО ПРОКАЧИВАТЬ НА ЭТАПАХ 8–9) ===
    if (id === 'dc_myt_celestial_halo' || id === 'dc_myt_starcore') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare', live3dFx: 'arcane_orbit',
        elemTitle: '☀️ Божественное сияние и солнечный нимб', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#967b4c', faceAccent: '#d9be80', edgeHex: '#faf0bd', edgeStyle: 'filigree', inkHex: '#ffffff',
        emissiveHex: '#f0ca6e', emissiveInt: 0.34, metalness: 0.52, roughness: 0.18, clearcoat: 0.76,
        pattern: 'epic_starlight', fontStyle: 'serif', particleCol: '#fef08a', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_star_prism') {
      return {
        element: 'starprism', inspectFx: 'star_constellation', impactDecal: 'star_prism', live3dFx: 'arcane_orbit',
        elemTitle: '✦ Звёздная призма и небесные созвездия', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#303463', faceAccent: '#565c9c', edgeHex: '#b4bbf0', edgeStyle: 'filigree', inkHex: '#ffffff',
        emissiveHex: '#7390f0', emissiveInt: 0.36, metalness: 0.24, roughness: 0.14, clearcoat: 0.84, iridescence: 0.75,
        pattern: 'epic_starlight', fontStyle: 'astral', particleCol: '#93c5fd', secondCol: '#fef08a'
      };
    }
    if (id === 'dc_myt_astral_orbit' || id === 'dc_myt_nebula') {
      const isNeb = id === 'dc_myt_nebula';
      return {
        element: 'cosmic', inspectFx: 'astral_nebula', impactDecal: 'star_constellation', live3dFx: 'arcane_orbit',
        elemTitle: '🌌 Астральная туманность и падающие звёзды', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: isNeb ? '#242c5c' : '#3a3461', faceAccent: isNeb ? '#4b5094' : '#6c6294',
        edgeHex: isNeb ? '#9aa0db' : '#c9bac9', edgeStyle: 'filigree', inkHex: '#fef9c3',
        emissiveHex: isNeb ? '#7078e0' : '#a88ec7', emissiveInt: 0.36, metalness: 0.28, roughness: 0.16, clearcoat: 0.80, iridescence: 0.45,
        pattern: 'epic_starlight', fontStyle: 'astral', particleCol: glow, secondCol: '#e0f2fe'
      };
    }
    if (id === 'dc_myt_chrono' || id === 'dc_myt_astrolabe') {
      const isAst = id === 'dc_myt_astrolabe';
      return {
        element: 'chrono', inspectFx: 'chrono_clock', impactDecal: 'chrono_dial', live3dFx: 'arcane_orbit',
        elemTitle: '⏳ Потоки времени и рунический циферблат', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: isAst ? '#4d4433' : '#3a546b', faceAccent: isAst ? '#827358' : '#698fa6',
        edgeHex: isAst ? '#d9c08c' : '#b4d6d6', edgeStyle: 'metallic_trim', inkHex: '#fef9e7',
        emissiveHex: isAst ? '#c9a968' : '#63c5e0', emissiveInt: 0.28, metalness: 0.52, roughness: 0.24, clearcoat: 0.52,
        pattern: 'clockwork_gears', fontStyle: 'steampunk', particleCol: isAst ? '#e6d1a5' : '#7dd3fc', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_void_cube' || id === 'dc_myt_eldritch') {
      const isEld = id === 'dc_myt_eldritch';
      return {
        element: 'singularity', inspectFx: 'singularity_rift', impactDecal: 'void_vortex', live3dFx: 'void_vortex',
        elemTitle: '🌀 Гравитационная воронка и разлом Бездны', sfxMat: 'arcane', matWeight: 'heavy',
        baseHex: isEld ? '#463075' : '#1f1d40', faceAccent: isEld ? '#7365bf' : '#3d3b75',
        edgeHex: isEld ? '#b8b2f0' : '#807ac9', edgeStyle: 'glow_vein', inkHex: '#f5f3ff',
        emissiveHex: isEld ? '#9c86f5' : '#7c6cf0', emissiveInt: 0.40, metalness: 0.26, roughness: 0.18, clearcoat: 0.78,
        pattern: 'epic_void', fontStyle: 'rune', particleCol: '#c084fc', secondCol: '#d8def6'
      };
    }
    if (id === 'dc_myt_rainbow_opal') {
      return {
        element: 'opal', inspectFx: 'rainbow_prism', impactDecal: 'opal_burst', live3dFx: 'arcane_orbit',
        elemTitle: '🌈 Переливы радужного опала и призмы', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#59618a', faceAccent: '#9aa2cf', edgeHex: '#d4e6eb', edgeStyle: 'seamless', inkHex: '#ffffff',
        emissiveHex: '#a594e0', emissiveInt: 0.26, metalness: 0.18, roughness: 0.12, clearcoat: 0.88, iridescence: 0.96,
        pattern: 'opal', fontStyle: 'astral', particleCol: '#f472b6', secondCol: '#83c3bf', prism: true
      };
    }

    return {
      element: 'none', inspectFx: 'none', impactDecal: 'dust',
      elemTitle: '🪨 Резной камень', sfxMat: 'stone', matWeight: 'heavy',
      baseHex: '#6c665d', faceAccent: '#969085', edgeHex: '#8d877c', edgeStyle: 'seamless',
      inkHex: '#25211c', inkStroke: 'rgba(218,212,200,0.45)',
      emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.90, clearcoat: 0.02,
      pattern: 'cracked_stone', fontStyle: 'serif', particleCol: glow, secondCol: '#cbd5e1'
    };
  }

  // ================================================================
  // 2. ЗАМКНУТЫЕ ФАСОЧНЫЕ 3D-ПОЛИЭДРЫ + ЕДИНЫЙ ATLAS UV + D&D НУМЕРАЦИЯ
  // ================================================================
  function v3Norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function v3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function v3Cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function v3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function DEFINE_POLY_DATA(name, vertsRaw, facesRaw, inset, atlasGrid) {
    const verts = vertsRaw.map(v3Norm);
    const { cols, rows, w: atlasW, h: atlasH } = atlasGrid;
    const cellW = atlasW / cols;
    const cellH = atlasH / rows;
    const radPx = Math.min(cellW, cellH) * 0.445;

    const faces = facesRaw.map((fRaw, fi) => {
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

      // Нормализованные 2D-координаты полигона грани (для атласа без искажения пропорций!)
      const pts2 = idx.map(vi => [v3Dot(v3Sub(verts[vi], c), fx), v3Dot(v3Sub(verts[vi], c), fy)]);
      const maxR = Math.max(...pts2.map(p => Math.hypot(p[0], p[1]))) || 1;
      const col = fi % cols;
      const row = Math.floor(fi / cols);
      const cxPx = (col + 0.5) * cellW;
      const cyPx = (row + 0.5) * cellH;

      const polyPx = pts2.map(p => [cxPx + (p[0] / maxR) * radPx, cyPx - (p[1] / maxR) * radPx]);
      const atlasUvs = polyPx.map(p => [p[0] / atlasW, 1 - (p[1] / atlasH)]);

      return { idx, center: c, normal: n, fx, fy, polyPx, atlasUvs, cxPx, cyPx, radPx };
    });

    // Настоящая D&D нумерация (противоположные грани дают N+1 для d6/d8/d12/d20!)
    const N = faces.length;
    const faceValues = new Array(N).fill(0);
    if (name === 'd4') {
      for (let i = 0; i < 4; i++) faceValues[i] = i + 1;
    } else if (name === 'd10') {
      // Верхние 5 граней: нечётные (1,3,5,7,9), нижние 5 граней: чётные (2,4,6,8,10)
      for (let k = 0; k < 5; k++) {
        faceValues[k * 2] = k * 2 + 1;
        faceValues[k * 2 + 1] = k * 2 + 2;
      }
    } else {
      let nextV = 1;
      for (let i = 0; i < N; i++) {
        if (faceValues[i]) continue;
        let opp = i, minD = 2;
        for (let j = 0; j < N; j++) {
          if (j === i || faceValues[j]) continue;
          const d = v3Dot(faces[i].normal, faces[j].normal);
          if (d < minD) { minD = d; opp = j; }
        }
        faceValues[i] = nextV;
        if (opp !== i) faceValues[opp] = (N + 1) - nextV;
        nextV++;
      }
    }

    // Точная матрица целевой ориентации и высота покоя restYUnit для КАЖДОЙ грани 0..(N-1)!
    faces.forEach((f, fi) => {
      let m;
      if (name === 'd4') {
        // Для d4 кладём тетраэдр ПЛОСКОЙ ГРАНЬЮ на стол (база = грань, не содержащая f.idx[0]),
        // а выигрышную грань fi поворачиваем прямо к камере (+Z, +Y) вершиной вверх!
        const apexVi = f.idx[0];
        let baseFi = faces.findIndex((bf, bi) => bi !== fi && !bf.idx.includes(apexVi));
        if (baseFi === -1) baseFi = (fi + 1) % 4;
        const nBase = faces[baseFi].normal;
        const row1 = [-nBase[0], -nBase[1], -nBase[2]]; // +Y вверх
        const proj = [f.normal[0] - v3Dot(f.normal, row1) * row1[0], f.normal[1] - v3Dot(f.normal, row1) * row1[1], f.normal[2] - v3Dot(f.normal, row1) * row1[2]];
        const row2 = v3Norm(proj);                      // +Z к камере
        const row0 = v3Norm(v3Cross(row1, row2));       // +X вправо
        m = [...row0, ...row1, ...row2];
      } else {
        m = [f.fx[0], f.fx[1], f.fx[2], f.normal[0], f.normal[1], f.normal[2], -f.fy[0], -f.fy[1], -f.fy[2]];
      }
      let minY = 1e9;
      verts.forEach(v => {
        const vy = m[3] * v[0] + m[4] * v[1] + m[5] * v[2];
        if (vy < minY) minY = vy;
      });
      f.rotMat3 = m;
      f.restYUnit = Math.max(0.32, -minY);
      f.value = faceValues[fi];
    });

    return { name, verts, faces, inset, atlasGrid, faceValues };
  }

  const POLY_DEFS = (function() {
    const phi = (1 + Math.sqrt(5)) / 2;
    const d4 = DEFINE_POLY_DATA('d4',
      [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
      [[0, 1, 2], [0, 2, 3], [0, 3, 1], [1, 3, 2]],
      0.915, { cols: 2, rows: 2, w: 384, h: 384 }
    );
    const d6 = DEFINE_POLY_DATA('d6',
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]],
      0.895, { cols: 3, rows: 2, w: 576, h: 384 }
    );
    const d8 = DEFINE_POLY_DATA('d8',
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
      [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]],
      0.922, { cols: 4, rows: 2, w: 768, h: 384 }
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
    const d10 = DEFINE_POLY_DATA('d10', v10, f10, 0.922, { cols: 4, rows: 3, w: 768, h: 576 });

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
    const d20 = DEFINE_POLY_DATA('d20', v20Raw, f20Raw, 0.928, { cols: 5, rows: 4, w: 768, h: 640 });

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
    const d12 = DEFINE_POLY_DATA('d12', v12Raw, f12Raw, 0.926, { cols: 4, rows: 3, w: 768, h: 576 });

    return { 4: d4, 6: d6, 8: d8, 10: d10, 12: d12, 20: d20 };
  })();

  const GEOM_CACHE = {};
  function GET_BEVELED_GEOMETRY(THREE, sidesKey) {
    if (GEOM_CACHE[sidesKey]) return GEOM_CACHE[sidesKey];
    const def = POLY_DEFS[sidesKey] || POLY_DEFS[20];
    const { verts, faces, inset } = def;

    const positions = [], normals = [], uvs = [];
    const geom = new THREE.BufferGeometry();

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

    // Группа 0: ВСЕ грани куба в одном едином UV-атласе! (1 draw call!)
    let cursor = 0;
    faces.forEach((f, fi) => {
      const m = f.idx.length;
      const p0 = insetPos[`${fi}_${f.idx[0]}`];
      const uv0 = f.atlasUvs[0];
      for (let j = 1; j < m - 1; j++) {
        const p1 = insetPos[`${fi}_${f.idx[j]}`];
        const p2 = insetPos[`${fi}_${f.idx[j + 1]}`];
        pushTri(p0, p1, p2, f.normal, f.normal, f.normal, uv0, f.atlasUvs[j], f.atlasUvs[j + 1]);
        cursor += 3;
      }
    });
    geom.addGroup(0, cursor, 0);

    // Группа 1: ВСЕ скошенные фаски (рёбра + углы) — 2-й draw call!
    const bevelStart = cursor;
    const edgeToFace = {};
    faces.forEach((f, fi) => {
      const m = f.idx.length;
      for (let j = 0; j < m; j++) edgeToFace[`${f.idx[j]}_${f.idx[(j + 1) % m]}`] = fi;
    });

    Object.keys(edgeToFace).forEach(ek => {
      const [uS, vS] = ek.split('_');
      const u = parseInt(uS, 10), v = parseInt(vS, 10);
      if (u >= v) return;
      const fi1 = edgeToFace[ek], fi2 = edgeToFace[`${v}_${u}`];
      if (fi2 === undefined) return;
      const p1u = insetPos[`${fi1}_${u}`], p1v = insetPos[`${fi1}_${v}`];
      const p2u = insetPos[`${fi2}_${u}`], p2v = insetPos[`${fi2}_${v}`];
      const nB = v3Norm(v3Cross(v3Sub(p1u, p1v), v3Sub(p2u, p1v)));
      pushTri(p1v, p1u, p2u, nB, nB, nB, [0, 0], [1, 0], [1, 1]);
      pushTri(p1v, p2u, p2v, nB, nB, nB, [0, 0], [1, 1], [0, 1]);
      cursor += 6;
    });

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

    geom.addGroup(bevelStart, cursor - bevelStart, 1);
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.computeBoundingSphere();
    GEOM_CACHE[sidesKey] = geom;
    return geom;
  }

  // ================================================================
  // 3. ЕДИНЫЙ КЭШИРУЕМЫЙ PBR TEXTURE ATLAS (3 ТЕКСТУРЫ ВМЕСТО 60!)
  // ================================================================
  const ATLAS_CACHE = new Map();
  const ATLAS_CACHE_MAX = 18;

  function GET_DIE_ATLAS_MATERIALS(THREE, skin, sidesKey, labelMode = 'normal') {
    const cacheKey = `${skin.id || 'def'}_${sidesKey}_${labelMode}`;
    if (ATLAS_CACHE.has(cacheKey)) {
      const hit = ATLAS_CACHE.get(cacheKey);
      ATLAS_CACHE.delete(cacheKey);
      ATLAS_CACHE.set(cacheKey, hit);
      return hit;
    }

    const def = POLY_DEFS[sidesKey] || POLY_DEFS[20];
    const prof = RESOLVE_SKIN_PROFILE(skin);
    const { w: W, h: H } = def.atlasGrid;
    // Вспомогательные карты (bump / rough / emissive) в 0.35× без генерации mipmaps — 0 мс фриз на GPU!
    const auxScale = 0.35;
    const AW = Math.max(192, Math.round(W * auxScale));
    const AH = Math.max(192, Math.round(H * auxScale));

    const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
    const cm = cMap.getContext('2d');
    const cBump = document.createElement('canvas'); cBump.width = AW; cBump.height = AH;
    const cb = cBump.getContext('2d'); cb.scale(auxScale, auxScale);
    const cRough = document.createElement('canvas'); cRough.width = AW; cRough.height = AH;
    const cr = cRough.getContext('2d'); cr.scale(auxScale, auxScale);
    const cEm = document.createElement('canvas'); cEm.width = AW; cEm.height = AH;
    const ce = cEm.getContext('2d'); ce.scale(auxScale, auxScale);

    const baseRoughByte = Math.round(Math.max(0.08, Math.min(0.98, prof.roughness ?? 0.5)) * 255);
    const roughFill = (val01) => {
      const b = Math.round(Math.max(0, Math.min(1, val01)) * 255);
      return `rgb(${b},${b},${b})`;
    };

    cm.fillStyle = prof.baseHex; cm.fillRect(0, 0, W, H);
    cb.fillStyle = '#a8a8a8'; cb.fillRect(0, 0, W, H);
    cr.fillStyle = `rgb(${baseRoughByte},${baseRoughByte},${baseRoughByte})`; cr.fillRect(0, 0, W, H);
    ce.fillStyle = '#000000'; ce.fillRect(0, 0, W, H);

    const fontMap = {
      serif:     'Georgia, "Times New Roman", serif',
      gothic:    '"Palatino Linotype", "Book Antiqua", Georgia, serif',
      rune:      '"Trebuchet MS", "Arial Black", sans-serif',
      astral:    '"Segoe UI", "Trebuchet MS", sans-serif',
      steampunk: '"Courier New", Georgia, serif'
    };
    const fontFam = fontMap[prof.fontStyle] || fontMap.serif;

    let seed = 1337;
    const skinIdStr = String((skin && skin.id) || 'def');
    for (let k = 0; k < skinIdStr.length; k++) seed = (seed * 31 + skinIdStr.charCodeAt(k)) % 2147483647;
    const srnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

    const drawGear = (gx, gy, rOut, teeth, colHex, bumpVal, emCol) => {
      const rIn = rOut * 0.78, rHole = rOut * 0.32;
      const traceG = (ctx2) => {
        ctx2.beginPath();
        for (let t = 0; t < teeth * 2; t++) {
          const a0 = (t * Math.PI) / teeth;
          const r = (t % 2 === 0) ? rOut : rIn;
          const px = gx + Math.cos(a0) * r, py = gy + Math.sin(a0) * r;
          if (t === 0) ctx2.moveTo(px, py); else ctx2.lineTo(px, py);
        }
        ctx2.closePath();
      };
      traceG(cm); cm.strokeStyle = colHex; cm.lineWidth = 1.8; cm.stroke();
      cm.beginPath(); cm.arc(gx, gy, rHole, 0, Math.PI * 2); cm.stroke();
      for (let s = 0; s < 4; s++) {
        const sa = (Math.PI * s) / 2;
        cm.beginPath();
        cm.moveTo(gx + Math.cos(sa) * rHole, gy + Math.sin(sa) * rHole);
        cm.lineTo(gx + Math.cos(sa) * rIn, gy + Math.sin(sa) * rIn);
        cm.stroke();
      }
      traceG(cb); cb.strokeStyle = bumpVal; cb.lineWidth = 2.4; cb.stroke();
      if (emCol) { traceG(ce); ce.strokeStyle = emCol; ce.lineWidth = 1.6; ce.stroke(); }
    };

    const drawCrystalFacets = (cx, cy, rad, cLight, cDark, emHex) => {
      const nSub = 6;
      const ox = cx + (srnd() - 0.5) * rad * 0.24, oy = cy + (srnd() - 0.5) * rad * 0.24;
      for (let k = 0; k < nSub; k++) {
        const a0 = (Math.PI * 2 * k) / nSub + srnd() * 0.22;
        const a1 = (Math.PI * 2 * (k + 1)) / nSub + srnd() * 0.22;
        cm.fillStyle = (k % 2 === 0) ? cLight : cDark;
        cm.beginPath();
        cm.moveTo(ox, oy);
        cm.lineTo(cx + Math.cos(a0) * rad * 1.08, cy + Math.sin(a0) * rad * 1.08);
        cm.lineTo(cx + Math.cos(a1) * rad * 1.08, cy + Math.sin(a1) * rad * 1.08);
        cm.closePath(); cm.fill();
        cm.strokeStyle = 'rgba(255,255,255,0.11)'; cm.lineWidth = 0.9; cm.stroke();
        cb.strokeStyle = 'rgba(200,200,200,0.24)'; cb.lineWidth = 1.2;
        cb.beginPath(); cb.moveTo(ox, oy); cb.lineTo(cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad); cb.stroke();
      }
      if (emHex) {
        const eg = ce.createRadialGradient(ox, oy, 2, cx, cy, rad * 0.72);
        eg.addColorStop(0, HEX_RGBA(emHex, 0.52));
        eg.addColorStop(0.55, HEX_RGBA(emHex, 0.16));
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = eg; ce.beginPath(); ce.arc(cx, cy, rad * 0.76, 0, Math.PI * 2); ce.fill();
      }
    };

    const drawCornerFiligree = (cx, cy, poly, colHex) => {
      poly.forEach((p, idx) => {
        const pPrev = poly[(idx + poly.length - 1) % poly.length];
        const pNext = poly[(idx + 1) % poly.length];
        const vx = cx + (p[0] - cx) * 0.83, vy = cy + (p[1] - cy) * 0.83;
        const m1x = cx + ((p[0] + pPrev[0]) * 0.5 - cx) * 0.81;
        const m1y = cy + ((p[1] + pPrev[1]) * 0.5 - cy) * 0.81;
        const m2x = cx + ((p[0] + pNext[0]) * 0.5 - cx) * 0.81;
        const m2y = cy + ((p[1] + pNext[1]) * 0.5 - cy) * 0.81;
        const ix = cx + (p[0] - cx) * 0.62, iy = cy + (p[1] - cy) * 0.62;
        cm.strokeStyle = HEX_RGBA(colHex, 0.72); cm.lineWidth = 1.5;
        cm.beginPath(); cm.moveTo(m1x, m1y); cm.quadraticCurveTo(vx, vy, ix, iy); cm.quadraticCurveTo(vx, vy, m2x, m2y); cm.stroke();
        cb.strokeStyle = '#e4e4e4'; cb.lineWidth = 2.0;
        cb.beginPath(); cb.moveTo(m1x, m1y); cb.quadraticCurveTo(vx, vy, ix, iy); cb.quadraticCurveTo(vx, vy, m2x, m2y); cb.stroke();
      });
    };

    def.faces.forEach((f, fi) => {
      const { cxPx, cyPx, radPx, polyPx } = f;
      const cellR = radPx * 1.12;

      cm.save(); cb.save(); cr.save(); ce.save();
      const gBg = cm.createRadialGradient(cxPx - radPx * 0.14, cyPx - radPx * 0.18, radPx * 0.06, cxPx, cyPx, cellR);
      gBg.addColorStop(0, prof.faceAccent);
      gBg.addColorStop(1, prof.baseHex);
      cm.fillStyle = gBg;
      cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);

      const traceShrink = (ctx2, shrink) => {
        ctx2.beginPath();
        polyPx.forEach((p, idx) => {
          const x = cxPx + (p[0] - cxPx) * shrink;
          const y = cyPx + (p[1] - cyPx) * shrink;
          if (idx === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
        });
        ctx2.closePath();
      };

      const pat = prof.pattern || 'cracked_stone';

      // --- 18 COMMON + UNCOMMON ---
      if (pat === 'cracked_stone') {
        for (let i = 0; i < 80; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          const sz = 1.2 + srnd() * 3.0;
          cm.fillStyle = i % 3 === 0 ? 'rgba(220,214,204,0.08)' : 'rgba(14,10,7,0.20)';
          cm.fillRect(x, y, sz, sz);
          cb.fillStyle = i % 2 === 0 ? 'rgba(218,218,218,0.34)' : 'rgba(42,42,42,0.34)';
          cb.fillRect(x, y, sz, sz);
        }
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.3, py = cyPx + (srnd() - 0.5) * radPx * 1.3;
          cm.strokeStyle = 'rgba(14,10,7,0.74)'; cm.lineWidth = 1.8;
          cb.strokeStyle = '#141414'; cb.lineWidth = 3.2;
          cm.beginPath(); cb.beginPath(); cm.moveTo(px, py); cb.moveTo(px, py);
          for (let s = 0; s < 4; s++) { px += (srnd() - 0.5) * radPx * 0.55; py += (srnd() - 0.5) * radPx * 0.55; cm.lineTo(px, py); cb.lineTo(px, py); }
          cm.stroke(); cb.stroke();
        }
      } else if (pat === 'old_oak' || pat === 'oak_timber') {
        const isTimber = pat === 'oak_timber';
        for (let k = -13; k <= 13; k++) {
          const y0 = cyPx + k * (cellR * 0.078), dark = (k % 3 === 0);
          cm.strokeStyle = dark ? 'rgba(18,9,3,0.36)' : 'rgba(166,130,90,0.16)';
          cm.lineWidth = dark ? 2.0 : 1.1;
          cb.strokeStyle = dark ? 'rgba(48,48,48,0.40)' : 'rgba(195,195,195,0.20)'; cb.lineWidth = 1.4;
          const bend = isTimber ? (srnd() - 0.5) * 3 : Math.sin(k * 0.45) * 8;
          cm.beginPath(); cb.beginPath(); cm.moveTo(cxPx - cellR, y0); cb.moveTo(cxPx - cellR, y0);
          cm.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cb.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cm.stroke(); cb.stroke();
        }
      } else if (pat === 'rusted_iron') {
        cr.fillStyle = roughFill(0.32); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let i = 0; i < 32; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.7, y = cyPx + (srnd() - 0.5) * cellR * 1.7, r = 3 + srnd() * 6;
          cm.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        for (let i = 0; i < 12; i++) {
          const ang = srnd() * Math.PI * 2, dist = radPx * (0.35 + srnd() * 0.52);
          const rx = cxPx + Math.cos(ang) * dist, ry = cyPx + Math.sin(ang) * dist, rr = 5 + srnd() * 12;
          const rg = cm.createRadialGradient(rx, ry, 1, rx, ry, rr);
          rg.addColorStop(0, i % 2 === 0 ? 'rgba(128,68,38,0.75)' : 'rgba(90,42,22,0.68)');
          rg.addColorStop(1, 'rgba(120,50,20,0)');
          cm.fillStyle = rg; cm.beginPath(); cm.arc(rx, ry, rr, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.95); cr.beginPath(); cr.arc(rx, ry, rr * 0.85, 0, Math.PI * 2); cr.fill();
        }
      } else if (pat === 'carved_bone' || pat === 'rune_bone' || pat === 'polished_ivory') {
        const isIvory = pat === 'polished_ivory', isRune = pat === 'rune_bone';
        if (isIvory) {
          cm.strokeStyle = 'rgba(110,85,55,0.14)'; cm.lineWidth = 0.9;
          for (let k = -9; k <= 9; k++) {
            const off = k * (cellR * 0.13);
            cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + off); cm.lineTo(cxPx + cellR, cyPx + off - cellR * 0.32); cm.stroke();
          }
        } else {
          for (let i = 0; i < 65; i++) {
            const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
            cm.fillStyle = i % 3 === 0 ? 'rgba(62,40,18,0.20)' : 'rgba(255,248,235,0.08)';
            cm.fillRect(x, y, 1.5 + srnd() * 2.2, 1.0);
          }
        }
        if (isRune) {
          const m = polyPx.length;
          cm.strokeStyle = 'rgba(68,36,18,0.78)'; cm.lineWidth = 1.5;
          for (let j = 0; j < m; j++) {
            const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
            for (const t of [0.36, 0.5, 0.64]) {
              const ex = cxPx + ((p0[0] + (p1[0] - p0[0]) * t) - cxPx) * 0.82;
              const ey = cyPx + ((p0[1] + (p1[1] - p0[1]) * t) - cyPx) * 0.82;
              cm.beginPath(); cm.moveTo(ex, ey); cm.lineTo(cxPx + (ex - cxPx) * 0.86, cyPx + (ey - cyPx) * 0.86); cm.stroke();
            }
          }
        }
      } else if (pat === 'layered_slate' || pat === 'slate_bronze') {
        for (let k = -10; k <= 10; k++) {
          const d = k * (cellR * 0.10);
          cm.strokeStyle = k % 2 === 0 ? 'rgba(195,190,185,0.08)' : 'rgba(10,8,7,0.30)'; cm.lineWidth = 2.0;
          cb.strokeStyle = k % 2 === 0 ? 'rgba(205,205,205,0.30)' : 'rgba(55,55,55,0.36)'; cb.lineWidth = 2.2;
          cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + d - 14); cm.lineTo(cxPx + cellR, cyPx + d + 14); cm.stroke();
          cb.beginPath(); cb.moveTo(cxPx - cellR, cyPx + d - 14); cb.lineTo(cxPx + cellR, cyPx + d + 14); cb.stroke();
        }
      } else if (pat === 'terracotta_clay') {
        for (let i = 0; i < 100; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          cm.fillStyle = i % 2 === 0 ? 'rgba(235,194,155,0.08)' : 'rgba(54,20,8,0.18)'; cm.fillRect(x, y, 1.6, 1.6);
        }
        traceShrink(cm, 0.78); cm.strokeStyle = 'rgba(225,176,135,0.35)'; cm.lineWidth = 1.2; cm.stroke();
      } else if (pat === 'copper_ore') {
        cr.fillStyle = roughFill(0.88); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let v = 0; v < 4; v++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.2, py = cyPx + (srnd() - 0.5) * radPx * 1.2;
          cm.strokeStyle = '#b87a56'; cm.lineWidth = 2.6;
          cr.strokeStyle = roughFill(0.22); cr.lineWidth = 3.8;
          cm.beginPath(); cr.beginPath(); cm.moveTo(px, py); cr.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.62; py += (srnd() - 0.5) * radPx * 0.62; cm.lineTo(px, py); cr.lineTo(px, py); }
          cm.stroke(); cr.stroke();
        }
      } else if (pat === 'imperial_jade') {
        for (let i = 0; i < 8; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.1, y = cyPx + (srnd() - 0.5) * radPx * 1.1, r = radPx * (0.28 + srnd() * 0.34);
          const jg = cm.createRadialGradient(x, y, 2, x, y, r);
          jg.addColorStop(0, i % 2 === 0 ? 'rgba(115,126,90,0.28)' : 'rgba(18,24,14,0.44)');
          jg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = jg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        drawCornerFiligree(cxPx, cyPx, polyPx, prof.edgeHex);
      } else if (pat === 'patina_copper' || pat === 'heavy_patina') {
        const heavy = pat === 'heavy_patina';
        cr.fillStyle = roughFill(heavy ? 0.74 : 0.30); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        traceShrink(cm, 0.90);
        cm.strokeStyle = heavy ? 'rgba(168,158,125,0.62)' : 'rgba(116,128,100,0.68)'; cm.lineWidth = heavy ? 4.5 : 6.5; cm.stroke();
        for (let i = 0; i < 10; i++) {
          const ang = srnd() * Math.PI * 2, d = radPx * (heavy ? 0.28 : 0.44) + srnd() * radPx * 0.42;
          const x = cxPx + Math.cos(ang) * d, y = cyPx + Math.sin(ang) * d, r = 4 + srnd() * 10;
          const pg = cm.createRadialGradient(x, y, 1, x, y, r);
          pg.addColorStop(0, heavy ? 'rgba(108,142,114,0.48)' : 'rgba(120,132,102,0.48)');
          pg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = pg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.92); cr.beginPath(); cr.arc(x, y, r * 0.75, 0, Math.PI * 2); cr.fill();
        }
      } else if (pat === 'volcanic_obsidian') {
        cr.fillStyle = roughFill(0.12); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let k = 0; k < 5; k++) {
          const r = radPx * (0.28 + k * 0.17);
          cm.strokeStyle = 'rgba(120,112,110,0.16)'; cm.lineWidth = 1.4;
          cb.strokeStyle = 'rgba(185,185,185,0.20)'; cb.lineWidth = 1.6;
          cm.beginPath(); cm.arc(cxPx - radPx * 0.42, cyPx - radPx * 0.42, r, 0.12, 1.32); cm.stroke();
          cb.beginPath(); cb.arc(cxPx - radPx * 0.42, cyPx - radPx * 0.42, r, 0.12, 1.32); cb.stroke();
        }
      } else if (pat === 'stitched_leather') {
        for (let i = 0; i < 100; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.85, y = cyPx + (srnd() - 0.5) * cellR * 1.85, r = 1.3 + srnd() * 2.0;
          cm.fillStyle = i % 2 === 0 ? 'rgba(195,155,120,0.06)' : 'rgba(14,6,2,0.20)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        cm.save(); cb.save(); cm.setLineDash([5, 4]); cb.setLineDash([5, 4]);
        traceShrink(cm, 0.82); cm.strokeStyle = '#b89674'; cm.lineWidth = 1.7; cm.stroke();
        traceShrink(cb, 0.82); cb.strokeStyle = '#ffffff'; cb.lineWidth = 2.4; cb.stroke();
        cm.restore(); cb.restore();
      } else if (pat === 'aged_brass') {
        cr.fillStyle = roughFill(0.28); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let r = 8; r < cellR; r += 5) {
          cm.strokeStyle = r % 10 === 0 ? 'rgba(225,200,145,0.11)' : 'rgba(35,24,6,0.14)'; cm.lineWidth = 1.0;
          cm.beginPath(); cm.arc(cxPx, cyPx, r, 0, Math.PI * 2); cm.stroke();
        }
      } else if (pat === 'banded_malachite') {
        const ox = cxPx + (srnd() - 0.5) * radPx * 0.62, oy = cyPx + (srnd() - 0.5) * radPx * 0.62;
        const bands = ['#0c2723', '#1e3c3a', '#355c55', '#15312e', '#496f67', '#102926', '#2a4d47'];
        for (let b = 11; b >= 1; b--) {
          const r = (b / 11) * cellR * 1.42;
          cm.fillStyle = bands[b % bands.length];
          cm.beginPath(); cm.ellipse(ox, oy, r, r * (0.72 + (b % 3) * 0.08), 0.35 + fi * 0.2, 0, Math.PI * 2); cm.fill();
        }

      // --- 9 СКИНОВ RARE (ГЛУБОКИЕ РЕАЛЬНЫЕ КРИСТАЛЛЫ БЕЗ ПЕРЕСВЕТА!) ---
      } else if (pat === 'sapphire_filigree' || pat === 'aqua_filigree') {
        const isAq = pat === 'aqua_filigree';
        drawCrystalFacets(
          cxPx, cyPx, radPx,
          isAq ? 'rgba(116,166,172,0.34)' : 'rgba(72,118,176,0.36)',
          isAq ? 'rgba(26,52,58,0.48)' : 'rgba(14,26,58,0.54)',
          prof.emissiveHex
        );
        drawCornerFiligree(cxPx, cyPx, polyPx, prof.edgeHex);
      } else if (pat === 'glacial_ice' || pat === 'frost_runes') {
        const isRune = pat === 'frost_runes';
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(138,196,220,0.38)', 'rgba(28,74,104,0.44)', '#5aa6cc');
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.15, py = cyPx + (srnd() - 0.5) * radPx * 1.15;
          cm.strokeStyle = 'rgba(205,240,252,0.62)'; cm.lineWidth = 1.2;
          cb.strokeStyle = '#242424'; cb.lineWidth = 2.0;
          ce.strokeStyle = '#7dd3fc'; ce.lineWidth = 1.4;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.55; py += (srnd() - 0.5) * radPx * 0.55; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        if (isRune) {
          const m = polyPx.length;
          cm.strokeStyle = '#dff6ff'; cm.lineWidth = 1.6;
          ce.strokeStyle = '#7dd3fc'; ce.lineWidth = 2.0;
          for (let j = 0; j < m; j++) {
            const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
            const mx = cxPx + ((p0[0] + p1[0]) * 0.5 - cxPx) * 0.78;
            const my = cyPx + ((p0[1] + p1[1]) * 0.5 - cyPx) * 0.78;
            const dx = (p1[0] - p0[0]) * 0.075, dy = (p1[1] - p0[1]) * 0.075;
            const nx = (cxPx - mx) * 0.13, ny = (cyPx - my) * 0.13;
            for (const ctx2 of [cm, ce]) {
              ctx2.beginPath();
              ctx2.moveTo(mx - dx, my - dy); ctx2.lineTo(mx + nx, my + ny); ctx2.lineTo(mx + dx, my + dy);
              ctx2.moveTo(mx, my); ctx2.lineTo(mx + nx * 1.1, my + ny * 1.1);
              ctx2.stroke();
            }
          }
        }
      } else if (pat === 'frosted_seaglass') {
        for (let i = 0; i < 55; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
          cm.fillStyle = i % 2 === 0 ? 'rgba(185,235,235,0.08)' : 'rgba(16,60,70,0.14)'; cm.fillRect(x, y, 2.0, 2.0);
        }
        for (let b = 0; b < 8; b++) {
          const bx = cxPx + (srnd() - 0.5) * radPx * 1.05, by = cyPx + (srnd() - 0.5) * radPx * 1.05, br = 1.8 + srnd() * 3.8;
          cm.strokeStyle = 'rgba(190,238,240,0.46)'; cm.lineWidth = 1.1;
          cm.beginPath(); cm.arc(bx, by, br, 0, Math.PI * 2); cm.stroke();
        }
      } else if (pat === 'amethyst_facets' || pat === 'midnight_sapphire') {
        const isMid = pat === 'midnight_sapphire';
        drawCrystalFacets(
          cxPx, cyPx, radPx,
          isMid ? 'rgba(92,106,136,0.34)' : 'rgba(162,120,198,0.34)',
          isMid ? 'rgba(14,18,28,0.58)' : 'rgba(34,16,54,0.54)',
          prof.emissiveHex
        );
        if (isMid) {
          for (let s = 0; s < 10; s++) {
            const sx = cxPx + (srnd() - 0.5) * radPx * 1.2, sy = cyPx + (srnd() - 0.5) * radPx * 1.2;
            cm.fillStyle = 'rgba(220,232,248,0.75)'; cm.beginPath(); cm.arc(sx, sy, 0.9 + srnd() * 1.0, 0, Math.PI * 2); cm.fill();
            ce.fillStyle = '#93c5fd'; ce.beginPath(); ce.arc(sx, sy, 1.2, 0, Math.PI * 2); ce.fill();
          }
        }
      } else if (pat === 'clockwork_gears' || pat === 'steampunk_aether') {
        const isAether = pat === 'steampunk_aether';
        if (isAether) {
          const ag = cm.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.68);
          ag.addColorStop(0, 'rgba(84,168,116,0.75)'); ag.addColorStop(0.55, 'rgba(60,112,78,0.38)'); ag.addColorStop(1, 'rgba(49,46,17,0)');
          cm.fillStyle = ag; cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.72, 0, Math.PI * 2); cm.fill();
          const eg = ce.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.62);
          eg.addColorStop(0, '#5cd69a'); eg.addColorStop(0.55, '#3b7a52'); eg.addColorStop(1, 'rgba(0,0,0,0)');
          ce.fillStyle = eg; ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.66, 0, Math.PI * 2); ce.fill();
        }
        drawGear(cxPx, cyPx, radPx * 0.60, 12, HEX_RGBA(prof.edgeHex, 0.48), '#e0e0e0', isAether ? '#4e8a62' : null);
        drawGear(cxPx - radPx * 0.40, cyPx - radPx * 0.32, radPx * 0.22, 8, HEX_RGBA(prof.edgeHex, 0.38), '#d0d0d0', null);
        drawGear(cxPx + radPx * 0.40, cyPx + radPx * 0.32, radPx * 0.20, 8, HEX_RGBA(prof.edgeHex, 0.38), '#d0d0d0', null);

      // --- 9 СКИНОВ EPIC (ЭТАП 5: КАСТОМНЫЕ ДЕТАЛЬНЫЕ ПОВЕРХНОСТИ!) ---
      } else if (pat === 'epic_amethyst') {
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(186,104,200,0.40)', 'rgba(54,18,64,0.56)', '#b855cc');
        drawCornerFiligree(cxPx, cyPx, polyPx, '#d49ab8');
      } else if (pat === 'epic_blood_ruby') {
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(168,36,38,0.44)', 'rgba(38,7,6,0.62)', '#dc2626');
        drawCornerFiligree(cxPx, cyPx, polyPx, '#c29268');
      } else if (pat === 'epic_storm' || pat === 'epic_lightning') {
        const isOrb = pat === 'epic_lightning';
        // Грозовая облачность + яркие ветвящиеся молнии-трещины
        const cg = cm.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.85);
        cg.addColorStop(0, isOrb ? 'rgba(92,180,210,0.34)' : 'rgba(104,148,188,0.28)');
        cg.addColorStop(1, 'rgba(16,24,36,0.25)');
        cm.fillStyle = cg; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let k = 0; k < 4; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.15, py = cyPx + (srnd() - 0.5) * radPx * 1.15;
          cm.strokeStyle = isOrb ? 'rgba(175,242,255,0.85)' : 'rgba(168,218,248,0.78)'; cm.lineWidth = 1.7;
          cb.strokeStyle = '#141414'; cb.lineWidth = 2.8;
          ce.strokeStyle = isOrb ? '#67e8f9' : '#7dd3fc'; ce.lineWidth = 2.2;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 4; s++) {
            px += (srnd() - 0.5) * radPx * 0.58; py += (srnd() - 0.5) * radPx * 0.58;
            cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py);
          }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
      } else if (pat === 'epic_bramble' || pat === 'epic_forest_rune') {
        const isRune = pat === 'epic_forest_rune';
        // Лесная каменная крошка + живые шипастые лозы / светящиеся руны
        for (let i = 0; i < 60; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
          cm.fillStyle = i % 2 === 0 ? 'rgba(148,196,112,0.08)' : 'rgba(10,24,10,0.20)'; cm.fillRect(x, y, 2.0, 2.0);
        }
        if (!isRune) {
          // Переплетённые терновые лозы по краям грани + шипы!
          const m = polyPx.length;
          cm.strokeStyle = '#7bbf65'; cm.lineWidth = 2.0;
          cb.strokeStyle = '#e6e6e6'; cb.lineWidth = 2.6;
          ce.strokeStyle = '#4ade80'; ce.lineWidth = 1.4;
          for (let j = 0; j < m; j++) {
            const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
            const x0 = cxPx + (p0[0] - cxPx) * 0.84, y0 = cyPx + (p0[1] - cyPx) * 0.84;
            const x1 = cxPx + (p1[0] - cxPx) * 0.84, y1 = cyPx + (p1[1] - cyPx) * 0.84;
            const mx = (x0 + x1) * 0.5 + (cxPx - (x0 + x1) * 0.5) * 0.14;
            const my = (y0 + y1) * 0.5 + (cyPx - (y0 + y1) * 0.5) * 0.14;
            for (const ctx2 of [cm, cb, ce]) {
              ctx2.beginPath(); ctx2.moveTo(x0, y0); ctx2.quadraticCurveTo(mx, my, x1, y1); ctx2.stroke();
            }
            // Маленький шип внутрь
            cm.beginPath(); cm.moveTo(mx, my); cm.lineTo(mx + (cxPx - mx) * 0.22, my + (cyPx - my) * 0.22); cm.stroke();
          }
        } else {
          // Светящееся рунное кольцо друида + вырезанные символы по краям
          cm.strokeStyle = 'rgba(180,220,104,0.68)'; cm.lineWidth = 1.6;
          ce.strokeStyle = '#a3e635'; ce.lineWidth = 2.0;
          cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); cm.stroke();
          ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); ce.stroke();
          for (let k = 0; k < 6; k++) {
            const a = (Math.PI * 2 * k) / 6;
            const rx = cxPx + Math.cos(a) * radPx * 0.66, ry = cyPx + Math.sin(a) * radPx * 0.66;
            cm.fillStyle = '#d9f99d'; cm.beginPath(); cm.arc(rx, ry, 2.0, 0, Math.PI * 2); cm.fill();
            ce.fillStyle = '#bef264'; ce.beginPath(); ce.arc(rx, ry, 2.4, 0, Math.PI * 2); ce.fill();
          }
        }
      } else if (pat === 'epic_necrotic' || pat === 'epic_void') {
        const isNec = pat === 'epic_necrotic';
        const cMain = isNec ? '#52c48c' : '#8b7ad6';
        const cSec  = isNec ? '#866da8' : '#58a3a3';
        // Тёмный кристально-каменный фон + светящиеся трещины и вихревое ядро
        const ng = ce.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.65);
        ng.addColorStop(0, HEX_RGBA(cSec, 0.55)); ng.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = ng; ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.68, 0, Math.PI * 2); ce.fill();
        for (let k = 0; k < 4; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.1, py = cyPx + (srnd() - 0.5) * radPx * 1.1;
          cm.strokeStyle = HEX_RGBA(cMain, 0.78); cm.lineWidth = 1.8;
          cb.strokeStyle = '#141414'; cb.lineWidth = 3.0;
          ce.strokeStyle = cMain; ce.lineWidth = 2.2;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.62; py += (srnd() - 0.5) * radPx * 0.62; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
      } else if (pat === 'epic_starlight' || pat === 'opal') {
        const isOpal = pat === 'opal';
        const pts = [];
        for (let i = 0; i < 14; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.32, y = cyPx + (srnd() - 0.5) * radPx * 1.32, r = 0.8 + srnd() * 1.7;
          pts.push([x, y]);
          const sc = isOpal ? ['#f9a8d4', '#fde047', '#83c3bf', '#7dd3fc', '#b59bc8'][i % 5] : (i % 3 === 0 ? '#fef08a' : '#dbeafe');
          cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.25, 0, Math.PI * 2); ce.fill();
        }
        if (!isOpal) {
          // Тонкие линии созвездий между ближайшими звёздочками
          cm.strokeStyle = 'rgba(186,230,253,0.28)'; cm.lineWidth = 0.9;
          for (let i = 0; i < 5; i++) {
            cm.beginPath(); cm.moveTo(pts[i][0], pts[i][1]); cm.lineTo(pts[i + 1][0], pts[i + 1][1]); cm.stroke();
          }
        }
      } else if (pat === 'cracks_fire') {
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.1, py = cyPx + (srnd() - 0.5) * radPx * 1.1;
          cm.strokeStyle = 'rgba(249,115,22,0.78)'; cm.lineWidth = 1.9;
          cb.strokeStyle = '#181818'; cb.lineWidth = 3.2;
          ce.strokeStyle = '#fb923c'; ce.lineWidth = 2.4;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.68; py += (srnd() - 0.5) * radPx * 0.68; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
      } else if (pat === 'scales') {
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.28); cm.lineWidth = 1.3;
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI * 2 * a) / 6;
          cm.beginPath(); cm.arc(cxPx + Math.cos(ang) * radPx * 0.45, cyPx + Math.sin(ang) * radPx * 0.45, radPx * 0.26, 0, Math.PI); cm.stroke();
        }
      }

      // 2.5. Индивидуальный край грани по типу скина (УБРАНА одинаковая чёрно-белая сетка!)
      const eStyle = prof.edgeStyle || 'seamless';
      if (eStyle === 'seamless') {
        // Естественный цельный материал (камень, дуб, кость, глина, лёд, малахит, обсидиан) — лишь едва заметная мягкая фаска
        traceShrink(cm, 0.97);
        cm.strokeStyle = 'rgba(0,0,0,0.13)'; cm.lineWidth = 2.4; cm.stroke();
      } else if (eStyle === 'metallic_trim') {
        // Благородная металлическая оправа (нефрит, патинированная медь, бронзовый сланец, стимпанк)
        traceShrink(cm, 0.95);
        cm.strokeStyle = 'rgba(0,0,0,0.28)'; cm.lineWidth = 3.2; cm.stroke();
        traceShrink(cm, 0.91);
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.82); cm.lineWidth = 2.6; cm.stroke();
        traceShrink(cb, 0.91);
        cb.strokeStyle = '#ececec'; cb.lineWidth = 3.0; cb.stroke();
        traceShrink(cr, 0.91);
        cr.strokeStyle = roughFill(0.26); cr.lineWidth = 3.4; cr.stroke();
      } else if (eStyle === 'filigree') {
        // Тонкая ювелирная окантовка (сапфир, аквамарин, аметист, рубин, звёздное сияние)
        traceShrink(cm, 0.94);
        cm.strokeStyle = 'rgba(0,0,0,0.22)'; cm.lineWidth = 2.4; cm.stroke();
        traceShrink(cm, 0.90);
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.72); cm.lineWidth = 1.6; cm.stroke();
        traceShrink(cb, 0.90);
        cb.strokeStyle = '#f0f0f0'; cb.lineWidth = 2.2; cb.stroke();
      } else if (eStyle === 'glow_vein') {
        // Светящаяся энергетическая кайма стихии (молнии, бездна, проклятый изумруд, руны льда)
        traceShrink(cm, 0.93);
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.68); cm.lineWidth = 2.0; cm.stroke();
        traceShrink(ce, 0.93);
        ce.strokeStyle = prof.emissiveHex; ce.lineWidth = 2.2; ce.stroke();
      } else if (eStyle === 'stitched') {
        // Мягкий кожаный шов (Кожа и Рог)
        traceShrink(cm, 0.96);
        cm.strokeStyle = 'rgba(20,10,4,0.24)'; cm.lineWidth = 2.6; cm.stroke();
      }

      if (pat === 'clockwork_gears' || pat === 'steampunk_aether' || pat === 'heavy_patina' || pat === 'slate_bronze') {
        polyPx.forEach(p => {
          const dx = cxPx + (p[0] - cxPx) * 0.80, dy = cyPx + (p[1] - cyPx) * 0.80;
          cm.fillStyle = HEX_RGBA(prof.edgeHex, 0.90);
          cm.beginPath(); cm.arc(dx, dy, 2.5, 0, Math.PI * 2); cm.fill();
          cb.fillStyle = '#ffffff';
          cb.beginPath(); cb.arc(dx, dy, 2.7, 0, Math.PI * 2); cb.fill();
        });
      }

      // 4. Гравированная ЦИФРА (высокий контраст даже на светлом льду и при повышенной яркости!)
      let labelVal = f.value;
      if (labelMode === 'tens') labelVal = String(((f.value - 1) % 10) * 10).padStart(2, '0');
      else if (labelMode === 'ones') labelVal = String((f.value - 1) % 10);
      const txt = String(labelVal);

      const sizeMul = sidesKey >= 20 ? 0.68 : (sidesKey >= 12 ? 0.72 : (sidesKey === 10 ? 0.66 : 0.84));
      const fontPx = Math.round(radPx * sizeMul * (txt.length >= 2 ? 0.82 : 1.0));
      const weight = prof.fontStyle === 'rune' ? '900' : '800';
      const yOff = cyPx + (sidesKey === 4 ? radPx * 0.08 : radPx * 0.03);
      const isDarkInk = ['#25211c', '#241307', '#1f1d1c', '#2c1b0c', '#2b1608', '#331509', '#593e1e', '#2e1408', '#1f362a', '#291509', '#291c08', '#0d324d', '#08363b', '#0a3352', '#103b38'].includes(prof.inkHex);

      cb.font = `${weight} ${fontPx}px ${fontFam}`;
      cb.textAlign = 'center'; cb.textBaseline = 'middle';
      cb.strokeStyle = '#efefef'; cb.lineWidth = Math.max(3.5, fontPx * 0.085); cb.strokeText(txt, cxPx, yOff);
      cb.fillStyle = '#0c0c0c'; cb.fillText(txt, cxPx, yOff);

      cm.font = `${weight} ${fontPx}px ${fontFam}`;
      cm.textAlign = 'center'; cm.textBaseline = 'middle';
      cm.strokeStyle = prof.inkStroke || (isDarkInk ? 'rgba(255,248,230,0.52)' : 'rgba(0,0,0,0.78)');
      cm.lineWidth = Math.max(3.2, fontPx * 0.095); cm.strokeText(txt, cxPx, yOff);
      cm.fillStyle = prof.inkHex; cm.fillText(txt, cxPx, yOff);

      cr.font = `${weight} ${fontPx}px ${fontFam}`;
      cr.textAlign = 'center'; cr.textBaseline = 'middle';
      cr.fillStyle = roughFill(0.68); cr.fillText(txt, cxPx, yOff);

      if (prof.emissiveInt > 0.24 && !isDarkInk) {
        ce.font = `${weight} ${fontPx}px ${fontFam}`;
        ce.textAlign = 'center'; ce.textBaseline = 'middle';
        ce.fillStyle = prof.inkHex; ce.fillText(txt, cxPx, yOff);
      }

      if (txt === '6' || txt === '9') {
        const bw = fontPx * 0.44, bh = Math.max(3.0, fontPx * 0.08), by = yOff + fontPx * 0.47;
        cm.fillStyle = prof.inkHex; cm.fillRect(cxPx - bw / 2, by, bw, bh);
        cb.fillStyle = '#0c0c0c'; cb.fillRect(cxPx - bw / 2, by, bw, bh);
        if (prof.emissiveInt > 0.24 && !isDarkInk) { ce.fillStyle = prof.inkHex; ce.fillRect(cxPx - bw / 2, by, bw, bh); }
      }

      cm.restore(); cb.restore(); cr.restore(); ce.restore();
    });

    const mapTex = new THREE.CanvasTexture(cMap);
    mapTex.encoding = THREE.sRGBEncoding;
    mapTex.generateMipmaps = false;
    mapTex.minFilter = THREE.LinearFilter;
    mapTex.magFilter = THREE.LinearFilter;

    const bumpTex = new THREE.CanvasTexture(cBump);
    bumpTex.generateMipmaps = false; bumpTex.minFilter = THREE.LinearFilter;

    const roughTex = new THREE.CanvasTexture(cRough);
    roughTex.generateMipmaps = false; roughTex.minFilter = THREE.LinearFilter;

    const emTex = new THREE.CanvasTexture(cEm);
    emTex.encoding = THREE.sRGBEncoding;
    emTex.generateMipmaps = false; emTex.minFilter = THREE.LinearFilter;

    // ЕДИНАЯ сигнатура шейдера для ВСЕХ 55 скинов (0 мс перекомпиляции WebGL!)
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: 0.045,
      roughnessMap: roughTex,
      roughness: 1.0,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emTex,
      emissiveIntensity: prof.emissiveInt || 0,
      metalness: prof.metalness,
      clearcoat: Math.max(0.01, prof.clearcoat || 0),
      clearcoatRoughness: 0.18,
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48
    });

    // Фаска строго повторяет характер скина: для цельных материалов (камень/дуб/кость/лёд) — матовая в тон, для оправ — благородный металл!
    const isSeamlessEdge = (prof.edgeStyle || 'seamless') === 'seamless' || prof.edgeStyle === 'stitched';
    const bevelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(prof.edgeHex),
      emissive: new THREE.Color(prof.edgeStyle === 'glow_vein' ? prof.emissiveHex : '#000000'),
      emissiveIntensity: prof.edgeStyle === 'glow_vein' ? Math.min(0.32, prof.emissiveInt * 0.65) : 0,
      metalness: isSeamlessEdge ? prof.metalness : Math.min(0.56, Math.max(0.28, prof.metalness + 0.16)),
      roughness: isSeamlessEdge ? prof.roughness : Math.min(0.42, Math.max(0.20, prof.roughness * 0.78)),
      clearcoat: Math.max(0.02, prof.clearcoat || 0),
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48
    });

    const dimmedFaceMat = faceMat.clone();
    dimmedFaceMat.color.setHex(0x4b4c54);
    dimmedFaceMat.emissiveIntensity = 0;
    dimmedFaceMat.clearcoat = 0.04;

    const dimmedBevelMat = bevelMat.clone();
    dimmedBevelMat.color.multiplyScalar(0.38);
    dimmedBevelMat.emissiveIntensity = 0;
    dimmedBevelMat.clearcoat = 0.04;

    const entry = { faceMat, bevelMat, dimmedFaceMat, dimmedBevelMat, textures: [mapTex, bumpTex, roughTex, emTex] };
    if (ATLAS_CACHE.size >= ATLAS_CACHE_MAX) {
      const oldestKey = ATLAS_CACHE.keys().next().value;
      const old = ATLAS_CACHE.get(oldestKey);
      if (old) {
        old.textures.forEach(t => t.dispose());
        old.faceMat.dispose(); old.bevelMat.dispose();
        old.dimmedFaceMat.dispose(); old.dimmedBevelMat.dispose();
      }
      ATLAS_CACHE.delete(oldestKey);
    }
    ATLAS_CACHE.set(cacheKey, entry);
    return entry;
  }

  // ================================================================
  // 4. ПОСТОЯННЫЙ WEBGL-ДВИЖОК (SINGLETON — 0 МС ЗАПУСК + БЕЗ ОБРЕЗКИ ЛОТКА!)
  // ================================================================
  let ENGINE = null;

  function CREATE_STUDIO_ENVMAP(THREE, renderer) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    const c = cv.getContext('2d');
    const bg = c.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#2c253b'); bg.addColorStop(0.5, '#19151d'); bg.addColorStop(1, '#08070a');
    c.fillStyle = bg; c.fillRect(0, 0, 512, 256);
    const soft = (x, y, rx, ry, col, a) => {
      const g = c.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
      g.addColorStop(0, HEX_RGBA(col, a)); g.addColorStop(0.45, HEX_RGBA(col, a * 0.42)); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(x, y); c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2); c.fill();
      c.restore();
    };
    soft(140, 54, 125, 56, '#ffebd0', 0.76);
    soft(385, 68, 105, 50, '#bcd9f7', 0.66);
    soft(256, 26, 175, 28, '#f0ece4', 0.48);
    soft(90, 140, 85, 38, '#e59a38', 0.34);
    soft(420, 145, 85, 38, '#7c82f2', 0.30);

    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(tex);
    tex.dispose(); pmrem.dispose();
    return rt.texture;
  }

  let TRAY_TEX_CACHE = null;
  function GET_TRAY_TEXTURES(THREE) {
    if (TRAY_TEX_CACHE) return TRAY_TEX_CACHE;
    const vCv = document.createElement('canvas'); vCv.width = 512; vCv.height = 512;
    const vc = vCv.getContext('2d');
    const vg = vc.createRadialGradient(256, 256, 20, 256, 256, 320);
    vg.addColorStop(0, '#1e362b'); vg.addColorStop(0.55, '#13241d'); vg.addColorStop(1, '#09120f');
    vc.fillStyle = vg; vc.fillRect(0, 0, 512, 512);

    const vbCv = document.createElement('canvas'); vbCv.width = 512; vbCv.height = 512;
    const vbc = vbCv.getContext('2d');
    vbc.fillStyle = '#808080'; vbc.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 14000; i++) {
      const x = Math.random() * 512, y = Math.random() * 512;
      const b = i & 1;
      vc.fillStyle = b ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.058)';
      vc.fillRect(x, y, 2, 1.5);
      vbc.fillStyle = b ? 'rgba(210,210,210,0.22)' : 'rgba(50,50,50,0.22)';
      vbc.fillRect(x, y, 2, 2);
    }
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
    drawOct(vc, 224, 'rgba(210,178,120,0.36)', 3);
    drawOct(vc, 212, 'rgba(210,178,120,0.16)', 1.5);
    drawOct(vbc, 224, '#303030', 4);

    const velvetMap = new THREE.CanvasTexture(vCv); velvetMap.encoding = THREE.sRGBEncoding;
    const velvetBump = new THREE.CanvasTexture(vbCv);

    const wCv = document.createElement('canvas'); wCv.width = 512; wCv.height = 256;
    const wc = wCv.getContext('2d');
    const wg = wc.createLinearGradient(0, 0, 0, 256);
    wg.addColorStop(0, '#3e2415'); wg.addColorStop(0.5, '#2b170c'); wg.addColorStop(1, '#1c0e06');
    wc.fillStyle = wg; wc.fillRect(0, 0, 512, 256);

    const wbCv = document.createElement('canvas'); wbCv.width = 512; wbCv.height = 256;
    const wbc = wbCv.getContext('2d');
    wbc.fillStyle = '#808080'; wbc.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 2) {
      const wave = Math.sin(y * 0.14) * 0.5 + Math.sin(y * 0.043) * 0.5;
      wc.strokeStyle = wave > 0 ? `rgba(116,68,38,${0.12 + wave * 0.12})` : `rgba(14,7,3,${0.18 - wave * 0.14})`;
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
    const woodMap = new THREE.CanvasTexture(wCv); woodMap.encoding = THREE.sRGBEncoding;
    woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
    const woodBump = new THREE.CanvasTexture(wbCv); woodBump.wrapS = woodBump.wrapT = THREE.RepeatWrapping;

    TRAY_TEX_CACHE = { velvetMap, velvetBump, woodMap, woodBump };
    return TRAY_TEX_CACHE;
  }

  function BUILD_WOOD_VELVET_TRAY(THREE, trayRadius = 3.55) {
    const group = new THREE.Group();
    const { velvetMap, velvetBump, woodMap, woodBump } = GET_TRAY_TEXTURES(THREE);

    const floorGeom = new THREE.CylinderGeometry(trayRadius, trayRadius, 0.18, 8);
    const floorMat = new THREE.MeshStandardMaterial({
      map: velvetMap, bumpMap: velvetBump, bumpScale: 0.035, roughness: 0.92, metalness: 0.04
    });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.position.y = -0.09;
    floor.rotation.y = Math.PI / 8;
    floor.receiveShadow = true;
    group.add(floor);

    const woodMat = new THREE.MeshPhysicalMaterial({
      map: woodMap, bumpMap: woodBump, bumpScale: 0.025,
      roughness: 0.32, metalness: 0.08, clearcoat: 0.62, clearcoatRoughness: 0.22
    });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdab46c, metalness: 0.92, roughness: 0.22 });

    const sideLen = 2 * trayRadius * Math.sin(Math.PI / 8) + 0.34;
    const apothem = trayRadius * Math.cos(Math.PI / 8) + 0.17;
    const wallH = 0.66;
    const wallT = 0.40;

    const wallGeom = new THREE.BoxGeometry(sideLen, wallH, wallT);
    const lipGeom = new THREE.BoxGeometry(sideLen + 0.06, 0.10, wallT + 0.08);
    const trimGeom = new THREE.BoxGeometry(sideLen - 0.18, 0.045, 0.045);
    const cornerGeom = new THREE.CylinderGeometry(0.25, 0.28, wallH + 0.08, 6);
    const rivetGeom = new THREE.SphereGeometry(0.068, 10, 8);

    for (let k = 0; k < 8; k++) {
      const ang = k * (Math.PI / 4);
      const wall = new THREE.Mesh(wallGeom, woodMat);
      wall.position.set(Math.sin(ang) * apothem, wallH * 0.42, Math.cos(ang) * apothem);
      wall.rotation.y = ang;
      wall.castShadow = true; wall.receiveShadow = true;
      group.add(wall);

      const lip = new THREE.Mesh(lipGeom, woodMat);
      lip.position.set(Math.sin(ang) * apothem, wallH * 0.92, Math.cos(ang) * apothem);
      lip.rotation.y = ang;
      lip.castShadow = true; lip.receiveShadow = true;
      group.add(lip);

      // Тонкая латунная инкрустация вдоль внутреннего края бортика
      const trim = new THREE.Mesh(trimGeom, brassMat);
      trim.position.set(Math.sin(ang) * (apothem - wallT * 0.48), 0.04, Math.cos(ang) * (apothem - wallT * 0.48));
      trim.rotation.y = ang;
      group.add(trim);

      const cAng = ang + Math.PI / 8;
      const cDist = trayRadius + 0.18;
      const corner = new THREE.Mesh(cornerGeom, brassMat);
      corner.position.set(Math.sin(cAng) * cDist, wallH * 0.44, Math.cos(cAng) * cDist);
      corner.castShadow = true; corner.receiveShadow = true;
      group.add(corner);

      const rivet = new THREE.Mesh(rivetGeom, brassMat);
      rivet.position.set(Math.sin(cAng) * cDist, wallH * 0.98, Math.cos(cAng) * cDist);
      group.add(rivet);
    }
    return group;
  }

  function GET_OR_CREATE_ENGINE(THREE) {
    if (ENGINE) return ENGINE;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      return null;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.outputEncoding = THREE.sRGBEncoding;

    const scene = new THREE.Scene();
    const envMap = CREATE_STUDIO_ENVMAP(THREE, renderer);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 60);

    const hemi = new THREE.HemisphereLight(0xfff2dc, 0x14101a, 0.46);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffecc8, 1.18);
    keyLight.position.set(-4.6, 8.8, 4.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 24;
    const scDim = 5.2;
    keyLight.shadow.camera.left = -scDim; keyLight.shadow.camera.right = scDim;
    keyLight.shadow.camera.top = scDim; keyLight.shadow.camera.bottom = -scDim;
    keyLight.shadow.bias = -0.0012;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.48);
    rimLight.position.set(5.4, 4.6, -4.8);
    scene.add(rimLight);

    const elemPointLight = new THREE.PointLight(0xd2b278, 0.35, 9);
    elemPointLight.position.set(0, 2.3, 0.4);
    scene.add(elemPointLight);

    const trayGroup = BUILD_WOOD_VELVET_TRAY(THREE, 3.55);
    scene.add(trayGroup);

    const diceGroup = new THREE.Group();
    scene.add(diceGroup);

    const decalGroup = new THREE.Group();
    scene.add(decalGroup);

    const liveFxGroup = new THREE.Group();
    scene.add(liveFxGroup);

    const maxPts = 240;
    const pPos = new Float32Array(maxPts * 3);
    const pCol = new Float32Array(maxPts * 3);
    for (let i = 0; i < maxPts; i++) pPos[i * 3 + 1] = -50;
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pointsMesh = new THREE.Points(pGeom, pMat);
    scene.add(pointsMesh);

    const decalGeom = new THREE.PlaneGeometry(2.65, 2.65);

    ENGINE = {
      THREE, renderer, scene, envMap, camera, hemi, keyLight, rimLight, elemPointLight, elemMul: 1.0,
      trayGroup, diceGroup, decalGroup, liveFxGroup, decalGeom,
      pointsMesh, pGeom, pPos, pCol, maxPts,
      rafId: 0
    };
    APPLY_LIGHT_PRESET_TO_ENGINE(window._diceState.lightPreset || 'standard');
    return ENGINE;
  }

  function WARMUP_ENGINE_IDLE() {
    ENSURE_THREE_LOADED().then((THREE) => {
      if (!THREE || ENGINE) return;
      const eng = GET_OR_CREATE_ENGINE(THREE);
      if (!eng) return;
      // Прогреваем шейдеры и кэшируем атлас активного скина d20 в фоне!
      const skin = GET_EQUIPPED_SKIN();
      const g20 = GET_BEVELED_GEOMETRY(THREE, 20);
      const a20 = GET_DIE_ATLAS_MATERIALS(THREE, skin, 20, 'normal');
      // Однократная предкомпиляция единого PBR-шейдера на скрытом меше (0 мс при смене скина и Помехе!)
      const dummy = new THREE.Mesh(g20, [a20.faceMat, a20.bevelMat]);
      dummy.position.set(0, -10, 0);
      eng.diceGroup.add(dummy);
      eng.renderer.setSize(64, 64, false);
      eng.renderer.compile(eng.scene, eng.camera);
      eng.renderer.render(eng.scene, eng.camera);
      eng.diceGroup.remove(dummy);
    }).catch(() => {});
  }

  // Генератор уникальной 256×256 текстуры стихийного следа на бархате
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
      glowBg('#ef4444', 118, 0.55); glowBg('#fb923c', 72, 0.5);
      c.strokeStyle = '#fde047'; c.shadowBlur = 14; c.shadowColor = '#f97316'; c.lineWidth = 3.5;
      c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 2; c.strokeStyle = '#fb923c';
      c.beginPath(); c.arc(cx, cy, 84, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#fef08a'; c.lineWidth = 3.4;
      c.beginPath();
      [0, 2, 4, 1, 3, 0].forEach((idx, i) => {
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
      for (const side of [-1, 1]) {
        for (let f = 0; f < 4; f++) {
          const len = 98 - f * 14, ang = -0.35 + f * 0.24;
          c.beginPath(); c.moveTo(side * 16, 12);
          c.quadraticCurveTo(side * len * 0.55, -28 + f * 18, side * len * Math.cos(ang), len * Math.sin(ang));
          c.stroke();
        }
      }
      c.beginPath(); c.arc(0, 0, 28, 0, Math.PI * 2); c.stroke();
      c.restore();
    } else if (kind === 'star_prism' || kind === 'star_constellation') {
      glowBg(colHex, 114, 0.48);
      c.strokeStyle = '#ffffff'; c.shadowBlur = 12; c.shadowColor = colHex; c.lineWidth = 2.6;
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * k) / 4, r = k % 2 === 0 ? 96 : 58;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
      }
      c.strokeStyle = HEX_RGBA(colHex, 0.78); c.lineWidth = 1.8;
      c.beginPath(); c.arc(cx, cy, 74, 0, Math.PI * 2); c.stroke();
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
        c.beginPath(); c.moveTo(cx + Math.cos(a) * 76, cy + Math.sin(a) * 76); c.lineTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94); c.stroke();
      }
      c.strokeStyle = '#e0f2fe'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx, cy - 64); c.stroke();
      c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + 42, cy + 20); c.stroke();
    } else if (kind === 'void_vortex') {
      glowBg('#9333ea', 116, 0.56);
      c.strokeStyle = '#e879f9'; c.shadowBlur = 14; c.shadowColor = '#a855f7'; c.lineWidth = 2.6;
      for (let arm = 0; arm < 3; arm++) {
        c.beginPath();
        for (let s = 0; s <= 40; s++) {
          const t = s / 40, a = arm * (Math.PI * 2 / 3) + t * Math.PI * 2.4, r = 10 + t * 92;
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
        for (let s = 1; s <= 4; s++) {
          const jitter = (s % 2 === 0 ? 1 : -1) * 0.22;
          c.lineTo(cx + Math.cos(a + jitter) * (s * 24), cy + Math.sin(a + jitter) * (s * 24));
        }
        c.stroke();
      }
    } else if (kind === 'frost_rime') {
      glowBg('#38bdf8', 110, 0.42);
      c.strokeStyle = '#e0f2fe'; c.shadowBlur = 10; c.shadowColor = '#7dd3fc'; c.lineWidth = 2.6;
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * k) / 3;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * 94, cy + Math.sin(a) * 94); c.stroke();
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
      glowBg('#d6cfc2', 78, 0.22);
      c.strokeStyle = 'rgba(214,207,194,0.20)'; c.lineWidth = 2;
      c.beginPath(); c.arc(cx, cy, 56, 0, Math.PI * 2); c.stroke();
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    DECAL_TEX_CACHE[key] = tex;
    return tex;
  }

  // ================================================================
  // 5. РЕАЛЬНАЯ 3D-ФИЗИКА БРОСКА (8 БОРТИКОВ + СТОЛКНОВЕНИЯ КУБОВ + ТОЧНАЯ ПОСАДКА!)
  // ================================================================
  function SIMULATE_DICE_PHYSICS(THREE, diceSpecs, dieScale, matWeight = 'heavy', throwPower = 'normal') {
    const dt = 1 / 120;
    const pwCfg = throwPower === 'strong'
      ? { maxSteps: 390, minSteps: 250, vMul: 2.65, spinMul: 2.25, rollDrag: 0.986, wallBAdd: 0.34, floorBAdd: 0.14, floorKeep: 0.88, hAdd: 1.15, throwDist: 1.95 }
      : (throwPower === 'light'
      ? { maxSteps: 110, minSteps: 65,  vMul: 0.55, spinMul: 0.75, rollDrag: 0.925, wallBAdd: -0.10, floorBAdd: -0.04, floorKeep: 0.72, hAdd: -0.45, throwDist: 0.92 }
      : { maxSteps: 230, minSteps: 140, vMul: 1.55, spinMul: 1.35, rollDrag: 0.968, wallBAdd: 0.18, floorBAdd: 0.05, floorKeep: 0.82, hAdd: 0.35, throwDist: 1.78 });

    const maxSteps = pwCfg.maxSteps;
    const gravity = matWeight === 'heavy' ? -49.0 : (matWeight === 'light' ? -40.5 : -45.0);
    const floorBounce = Math.max(0.14, (matWeight === 'heavy' ? 0.24 : (matWeight === 'light' ? 0.32 : 0.28)) + pwCfg.floorBAdd);
    const wallBounce = Math.max(0.28, (matWeight === 'heavy' ? 0.46 : 0.50) + pwCfg.wallBAdd);
    const innerApothem = 3.55 * Math.cos(Math.PI / 8) - 0.30;

    const walls = [];
    for (let k = 0; k < 8; k++) {
      const ang = k * (Math.PI / 4);
      walls.push({ nx: -Math.sin(ang), nz: -Math.cos(ang) });
    }

    const n = diceSpecs.length;
    const throwSide = Math.random() < 0.5 ? -1 : 1;

    const bodies = diceSpecs.map((sp, i) => {
      const rad = dieScale * 0.90;
      const spread = (i - (n - 1) / 2) * (dieScale * 1.58);
      let x = throwSide * (pwCfg.throwDist + Math.random() * 0.22) + spread * 0.42;
      let z = pwCfg.throwDist * 0.75 + Math.random() * 0.24 + spread * 0.22;
      const lenXZ = Math.hypot(x, z);
      if (lenXZ > innerApothem - rad - 0.08) {
        const sc = (innerApothem - rad - 0.10) / lenXZ;
        x *= sc; z *= sc;
      }
      const y = sp.restY + Math.max(0.70, 1.48 + pwCfg.hAdd) + (i % 3) * 0.16 + Math.random() * 0.18;

      const vx = (-throwSide * (4.4 + Math.random() * 1.4) + (Math.random() - 0.5) * 1.0) * pwCfg.vMul;
      const vz = (-(3.4 + Math.random() * 1.5) + (Math.random() - 0.5) * 1.0) * pwCfg.vMul;
      const vy = -(1.2 + Math.random() * 1.0) * (throwPower === 'strong' ? 1.32 : 1.0);

      return {
        x, y, z, vx, vy, vz,
        wx: ((Math.random() - 0.5) * 18 + 8) * pwCfg.spinMul,
        wy: ((Math.random() - 0.5) * 14) * pwCfg.spinMul,
        wz: ((Math.random() - 0.5) * 18 - 7) * pwCfg.spinMul,
        q: new THREE.Quaternion(),
        rad, restY: sp.restY,
        frames: [],
        lastFloorTime: -1, lastWallTime: -1
      };
    });

    const events = [];
    const tmpAxis = new THREE.Vector3();
    const tmpDq = new THREE.Quaternion();
    let finalStep = maxSteps - 1;

    for (let step = 0; step < maxSteps; step++) {
      const tSec = step * dt;
      let allCalm = step > pwCfg.minSteps;

      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        b.vy += gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;

        // Тяжёлый удар о бархат с плотным прижатием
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
            // Плавное весомое качение по бархату (зависит от силы броска!)
            b.vx *= pwCfg.rollDrag; b.vz *= pwCfg.rollDrag;
            // Привязываем вращение к линейному качению по бархату, чтобы куб честно катился до конца!
            b.wx = b.wx * 0.82 + (b.vz * 1.75) * 0.18;
            b.wz = b.wz * 0.82 + (-b.vx * 1.75) * 0.18;
            b.wy *= 0.91;
          }
        } else {
          b.vx *= 0.996; b.vz *= 0.996;
        }

        // Отскоки от 8 деревянных бортиков
        for (let w = 0; w < 8; w++) {
          const wl = walls[w];
          const distOut = -(b.x * wl.nx + b.z * wl.nz);
          const limit = innerApothem - b.rad;
          if (distOut > limit) {
            const pen = distOut - limit;
            b.x += wl.nx * pen;
            b.z += wl.nz * pen;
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

      // Упругие столкновения кубов друг с другом
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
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
        b.frames.push({ x: b.x, y: b.y, z: b.z, q: b.q.clone() });
        const spd = Math.hypot(b.vx, b.vy, b.vz) + Math.hypot(b.wx, b.wy, b.wz) * 0.14;
        if (spd > 0.22 || b.y > b.restY + 0.02) allCalm = false;
      }
      if (allCalm) { finalStep = step; break; }
    }

    const durSec = Math.max(0.48, finalStep * dt);
    const tracks = bodies.map((b, i) => {
      const qEndInv = b.frames[finalStep].q.clone().invert();
      const qOffset = qEndInv.multiply(diceSpecs[i].qTarget);
      const baked = b.frames.slice(0, finalStep + 1).map(fr => ({
        x: fr.x, y: fr.y, z: fr.z,
        q: fr.q.clone().multiply(qOffset).normalize()
      }));
      const last = baked[baked.length - 1];
      last.y = b.restY;
      last.q.copy(diceSpecs[i].qTarget);
      return { frames: baked, endX: last.x, endZ: last.z, restY: b.restY };
    });

    return { tracks, events: events.filter(e => e.t <= durSec), durSec, dt };
  }

  // ================================================================
  // 6. CSS: ВИТРИНА + ОКНО ОСМОТРА + ПОЛНОЭКРАННАЯ АРЕНА БЕЗ ОБРЕЗКИ ЛОТКА
  // ================================================================
  function ENSURE_DICE_FX_CSS() {
    if (document.getElementById('dice-fx-css-v65')) return;
    document.getElementById('dice-fx-css-v6')?.remove();
    const st = document.createElement('style');
    st.id = 'dice-fx-css-v65';
    st.textContent = `
      @keyframes dfx6Float {
        0%, 100% { transform: translateY(3px); }
        50%      { transform: translateY(-6px); }
      }
      @keyframes dfx6CardPop {
        0%   { opacity: 0; transform: translate(-50%, 16px) scale(0.94); }
        100% { opacity: 1; transform: translate(-50%, 0) scale(1); }
      }

      .dfx4-card-stage {
        position: relative; height: 146px; border-radius: 10px;
        background: radial-gradient(ellipse at 50% 24%, rgba(255,255,255,0.05) 0%, #141218 58%, #0c0b0f 100%);
        border: 1px solid var(--ui-border, #3e372f);
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; cursor: pointer; transition: border-color 0.2s ease;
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

      .dfx6-thumb-wrap { position: relative; display: inline-flex; align-items: center; justify-content: center; user-select: none; }
      .dfx6-thumb-img { display: block; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 8px 14px rgba(0,0,0,0.72)); transition: transform 0.22s ease; }
      .dfx4-card-stage:hover .dfx6-thumb-img { transform: translateY(-3px) scale(1.05); }

      .dfx6-inspect-stage {
        position: relative; height: 268px; border-radius: 12px;
        background: radial-gradient(ellipse at 50% 44%, #1d1924 0%, #0d0b11 72%, #08070b 100%);
        border: 1px solid var(--ui-border-strong, #695c4c);
        display: flex; align-items: center; justify-content: center;
        overflow: hidden; margin-bottom: 12px; perspective: 760px;
      }
      .dfx6-inspect-canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2; display: block; }
      .dfx6-inspect-fg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; display: block; }
      .dfx6-inspect-art-wrap {
        position: relative; z-index: 4; width: 196px; height: 196px;
        display: flex; align-items: center; justify-content: center;
        transform-style: preserve-3d; transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .dfx6-inspect-art { width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 14px 24px rgba(0,0,0,0.82)); pointer-events: none; -webkit-user-drag: none; }
      .dfx6-inspect-art.is-float { animation: dfx6Float 3.6s ease-in-out infinite; }

      /* Полноэкранная WebGL-арена — НИКАКОЙ обрезки лотка! */
      .dfx6-arena {
        position: fixed; inset: 0; z-index: 99200;
        background: radial-gradient(ellipse at 50% 44%, rgba(20,17,24,0.82) 0%, rgba(6,5,9,0.94) 100%);
        backdrop-filter: blur(5px);
        overflow: hidden;
      }
      .dfx6-webgl-full {
        position: fixed; inset: 0; width: 100vw; height: 100vh;
        z-index: 2; cursor: pointer;
      }
      .dfx6-webgl-full canvas { display: block; width: 100% !important; height: 100% !important; }
      .dfx-light-pill {
        position: fixed; top: 14px; right: 16px; z-index: 8;
        display: inline-flex; align-items: center; gap: 4px;
        background: rgba(18, 16, 20, 0.86);
        border: 1px solid var(--ui-border-strong, #695c4c);
        border-radius: 999px; padding: 4px 6px;
        box-shadow: 0 8px 22px rgba(0,0,0,0.65);
      }
      .dfx-light-pill button {
        background: transparent !important; border: 1px solid transparent !important;
        color: var(--ui-muted, #bbb) !important; font-size: 0.72rem !important;
        padding: 3px 8px !important; border-radius: 999px !important; cursor: pointer;
        width: auto !important; margin: 0 !important;
      }
      .dfx-light-pill button.is-active {
        background: var(--ui-accent, #d2b278) !important;
        color: #161310 !important; font-weight: 800 !important;
      }
      .dfx6-result-card {
        position: fixed; bottom: 18px; left: 50%; transform: translateX(-50%);
        z-index: 6;
        background: rgba(22, 20, 18, 0.95);
        border: 1.5px solid var(--dfx-res-col, #d2b278);
        border-radius: 13px;
        padding: 11px 16px;
        min-width: min(410px, 92vw);
        max-width: 94vw;
        box-shadow: 0 18px 48px rgba(0,0,0,0.9);
        animation: dfx6CardPop 0.26s cubic-bezier(0.22, 1, 0.36, 1) forwards;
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
  // 7. ПРЕВЬЮ В СЕТКЕ + ОКНО АНИМИРОВАННОГО ОСМОТРА РЕЛИКВИИ
  // ================================================================
  window.DICE_RENDER_SHOWCASE_HTML = function(itemOrSkin, size = 118, opts = {}) {
    ENSURE_DICE_FX_CSS();
    const s = Object.assign({}, DEFAULT_DICE_SKIN, itemOrSkin || {});
    const imgUrl = s.img || DEFAULT_DICE_SKIN.img;
    if (opts.static) {
      return `<img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" width="${size}" height="${size}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block; vertical-align:middle;" loading="lazy">`;
    }
    return `<span class="dfx6-thumb-wrap" style="width:${size}px; height:${size}px;"><img src="${ESC(imgUrl)}" alt="${ESC(s.name || 'Куб')}" class="dfx6-thumb-img" loading="lazy"></span>`;
  };

  window.DICE_RENDER_PREVIEW_SVG = function(skinCfg, size = 64) {
    return window.DICE_RENDER_SHOWCASE_HTML(skinCfg, size, { static: true });
  };
  window.DICE_ACTIVATE_FX_IN = function() {};

  function MOUNT_INSPECT_ELEMENT_FX(bgCanvas, fgCanvas, prof, skin) {
    if (!bgCanvas || !fgCanvas) return;
    const bgCtx = bgCanvas.getContext('2d'), fgCtx = fgCanvas.getContext('2d');
    if (!bgCtx || !fgCtx) return;

    const fx = prof.inspectFx || 'none';
    const col1 = prof.particleCol || skin.glow || '#d2b278';
    const col2 = prof.secondCol || '#ffffff';
    const prismPal = ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'];

    let W = 0, H = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const sync = () => {
      const nw = bgCanvas.clientWidth || 520, nh = bgCanvas.clientHeight || 268;
      if (nw !== W || nh !== H) {
        W = nw; H = nh;
        [bgCanvas, fgCanvas].forEach((cv, idx) => {
          cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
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
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, HEX_RGBA(hex, a)); g.addColorStop(1, 'rgba(255,255,255,0)');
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
      sync(); t += 0.017;
      bgCtx.clearRect(0, 0, W, H); fgCtx.clearRect(0, 0, W, H);

      const cx = W * 0.5, cy = H * 0.52, floorY = H * 0.83;
      const aura = bgCtx.createRadialGradient(cx, cy, 12, cx, cy, 155);
      aura.addColorStop(0, HEX_RGBA(col1, fx === 'none' ? 0.12 : 0.26));
      aura.addColorStop(0.6, HEX_RGBA(col2, fx === 'none' ? 0.04 : 0.09));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      bgCtx.fillStyle = aura; bgCtx.fillRect(0, 0, W, H);

      if (fx === 'pentagram_fire') {
        bgCtx.save(); bgCtx.translate(cx, floorY); bgCtx.scale(1, 0.30); bgCtx.rotate(t * 0.28);
        bgCtx.strokeStyle = HEX_RGBA('#f97316', 0.72); bgCtx.shadowBlur = 16; bgCtx.shadowColor = '#ef4444'; bgCtx.lineWidth = 2.4;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 126, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.strokeStyle = HEX_RGBA('#fde047', 0.84); bgCtx.lineWidth = 2.2;
        bgCtx.beginPath();
        [0, 2, 4, 1, 3, 0].forEach((idx, i) => {
          const a = -Math.PI / 2 + (idx * Math.PI * 2) / 5;
          const px = Math.cos(a) * 116, py = Math.sin(a) * 116;
          if (i === 0) bgCtx.moveTo(px, py); else bgCtx.lineTo(px, py);
        });
        bgCtx.stroke(); bgCtx.restore();
        for (let f = 0; f < 14; f++) {
          const pr = (f / 14 + t * 0.42) % 1;
          const fxX = cx + Math.sin(f * 2.1 + t * 2) * (76 * (1 - pr * 0.4));
          const fxY = floorY - pr * 190, rad = (24 * (1 - pr) + 4);
          const fg = bgCtx.createRadialGradient(fxX, fxY, 1, fxX, fxY, rad);
          fg.addColorStop(0, HEX_RGBA('#fef08a', (1 - pr) * 0.55));
          fg.addColorStop(0.5, HEX_RGBA('#f97316', (1 - pr) * 0.35));
          fg.addColorStop(1, 'rgba(0,0,0,0)');
          bgCtx.fillStyle = fg; bgCtx.beginPath(); bgCtx.arc(fxX, fxY, rad, 0, Math.PI * 2); bgCtx.fill();
        }
      } else if (fx === 'seraph_wings' || fx === 'phoenix_wings') {
        const wCol = fx === 'phoenix_wings' ? '#fb923c' : '#fde047';
        const wGlow = fx === 'phoenix_wings' ? '#ef4444' : '#fef08a';
        const beat = Math.sin(t * 2.1) * 0.08;
        bgCtx.save(); bgCtx.translate(cx, cy); bgCtx.globalCompositeOperation = 'lighter';
        for (const side of [-1, 1]) {
          bgCtx.save(); bgCtx.rotate(side * beat);
          for (let i = 0; i < 6; i++) {
            const len = 178 - i * 18, spread = -0.58 + i * 0.22;
            const g = bgCtx.createLinearGradient(0, 0, side * len, len * Math.sin(spread));
            g.addColorStop(0, HEX_RGBA(wGlow, 0.52)); g.addColorStop(0.6, HEX_RGBA(wCol, 0.22)); g.addColorStop(1, 'rgba(0,0,0,0)');
            bgCtx.fillStyle = g;
            bgCtx.beginPath();
            bgCtx.moveTo(side * 24, 6 + i * 4);
            bgCtx.quadraticCurveTo(side * len * 0.52, -46 + i * 16, side * len, len * Math.sin(spread));
            bgCtx.quadraticCurveTo(side * len * 0.55, 8 + i * 16, side * 24, 18 + i * 4);
            bgCtx.closePath(); bgCtx.fill();
          }
          bgCtx.restore();
        }
        bgCtx.restore();
      } else if (fx === 'star_constellation' || fx === 'astral_nebula') {
        const stars = [];
        for (let k = 0; k < 10; k++) {
          const a = (Math.PI * 2 * k) / 10 + t * (k % 2 === 0 ? 0.14 : -0.1);
          const rr = 88 + (k % 3) * 38;
          stars.push([cx + Math.cos(a) * rr * 1.25, cy + Math.sin(a) * rr * 0.68]);
        }
        bgCtx.save(); bgCtx.strokeStyle = HEX_RGBA(col1, 0.34); bgCtx.lineWidth = 1.2;
        for (let i = 0; i < stars.length; i++) {
          const a = stars[i], b = stars[(i + 1) % stars.length];
          bgCtx.beginPath(); bgCtx.moveTo(a[0], a[1]); bgCtx.lineTo(b[0], b[1]); bgCtx.stroke();
          if (i % 2 === 0) { const c2 = stars[(i + 3) % stars.length]; bgCtx.beginPath(); bgCtx.moveTo(a[0], a[1]); bgCtx.lineTo(c2[0], c2[1]); bgCtx.stroke(); }
        }
        stars.forEach((s, idx) => {
          const tw = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + idx), 2);
          drawStarFlare(bgCtx, s[0], s[1], 7 + tw * 9, idx % 2 === 0 ? col1 : col2, tw * 0.9);
        });
        bgCtx.restore();
      } else if (fx === 'chrono_clock') {
        bgCtx.save(); bgCtx.translate(cx, cy);
        bgCtx.strokeStyle = HEX_RGBA('#fbbf24', 0.44); bgCtx.lineWidth = 1.8;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 108, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([8, 6]); bgCtx.rotate(t * 0.25);
        bgCtx.strokeStyle = HEX_RGBA('#38bdf8', 0.46);
        bgCtx.beginPath(); bgCtx.arc(0, 0, 92, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([]);
        for (let k = 0; k < 12; k++) {
          const a = (Math.PI * 2 * k) / 12;
          bgCtx.beginPath(); bgCtx.moveTo(Math.cos(a) * 96, Math.sin(a) * 96); bgCtx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108); bgCtx.stroke();
        }
        bgCtx.rotate(-t * 0.25);
        bgCtx.strokeStyle = HEX_RGBA('#fef08a', 0.7); bgCtx.lineWidth = 2.4;
        bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(Math.sin(t * 0.9) * 78, -Math.cos(t * 0.9) * 78); bgCtx.stroke();
        bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(Math.sin(t * 0.18) * 54, -Math.cos(t * 0.18) * 54); bgCtx.stroke();
        bgCtx.restore();
      } else if (fx === 'singularity_rift') {
        bgCtx.save(); bgCtx.translate(cx, cy);
        bgCtx.strokeStyle = HEX_RGBA('#c084fc', 0.48); bgCtx.lineWidth = 2;
        for (let arm = 0; arm < 4; arm++) {
          bgCtx.beginPath();
          for (let s = 0; s <= 36; s++) {
            const p = s / 36, a = arm * (Math.PI / 2) + p * Math.PI * 2.2 - t * 1.1, r = 24 + p * 105;
            const px = Math.cos(a) * r * 1.18, py = Math.sin(a) * r * 0.72;
            if (s === 0) bgCtx.moveTo(px, py); else bgCtx.lineTo(px, py);
          }
          bgCtx.stroke();
        }
        bgCtx.restore();
      } else if (fx === 'solar_halo' || fx === 'rainbow_prism') {
        bgCtx.save(); bgCtx.translate(cx, cy); bgCtx.rotate(t * 0.22); bgCtx.globalCompositeOperation = 'lighter';
        for (let k = 0; k < 10; k++) {
          bgCtx.rotate(Math.PI / 5);
          const rc = fx === 'rainbow_prism' ? prismPal[k % prismPal.length] : '#fef08a';
          const rg = bgCtx.createLinearGradient(0, 0, 180, 0);
          rg.addColorStop(0, HEX_RGBA(rc, 0.28)); rg.addColorStop(1, 'rgba(0,0,0,0)');
          bgCtx.fillStyle = rg;
          bgCtx.beginPath(); bgCtx.moveTo(0, 0); bgCtx.lineTo(180, -18); bgCtx.lineTo(180, 18); bgCtx.closePath(); bgCtx.fill();
        }
        bgCtx.restore();
      } else if (fx === 'storm_bolts') {
        for (let b = 0; b < 3; b++) {
          const pulse = Math.pow(Math.max(0, Math.sin(t * 5.2 + b * 2.1)), 4);
          if (pulse > 0.1) {
            const ctx = b === 0 ? fgCtx : bgCtx, ang = t * 1.2 + b * 2.1;
            ctx.save(); ctx.strokeStyle = HEX_RGBA('#bae6fd', pulse * 0.95);
            ctx.shadowBlur = 14; ctx.shadowColor = '#38bdf8'; ctx.lineWidth = 2;
            ctx.beginPath();
            let px = cx + Math.cos(ang) * 48, py = cy + Math.sin(ang) * 40;
            ctx.moveTo(px, py);
            for (let s = 0; s < 4; s++) {
              px += Math.cos(ang) * 26 + (Math.random() - 0.5) * 24;
              py += Math.sin(ang) * 20 + (Math.random() - 0.5) * 24;
              ctx.lineTo(px, py);
            }
            ctx.stroke(); ctx.restore();
          }
        }
      } else if (fx !== 'none') {
        bgCtx.save(); bgCtx.translate(cx, floorY); bgCtx.scale(1, 0.28); bgCtx.rotate(t * 0.35);
        bgCtx.strokeStyle = HEX_RGBA(col1, 0.55); bgCtx.lineWidth = 2.2;
        bgCtx.beginPath(); bgCtx.arc(0, 0, 112, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.setLineDash([10, 7]);
        bgCtx.beginPath(); bgCtx.arc(0, 0, 84, 0, Math.PI * 2); bgCtx.stroke();
        bgCtx.restore();
      }

      if (fx !== 'none') {
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i], pr = (m.off + t * m.spd) % 1, fade = Math.sin(pr * Math.PI);
          const ctx = m.front ? fgCtx : bgCtx;
          const pc = prof.prism ? prismPal[i % prismPal.length] : (i % 3 === 0 ? col2 : col1);
          let x, y;
          if (fx === 'pentagram_fire' || fx === 'magma_forge' || fx === 'phoenix_wings' || fx === 'solar_halo' || fx === 'seraph_wings') {
            x = cx + Math.cos(m.ang) * (120 * m.rad) + Math.sin(pr * 6 + m.ph) * 14;
            y = floorY - pr * (H * 0.85);
          } else if (fx === 'singularity_rift') {
            const a = m.ang + pr * 2.6, r = 155 * (1 - pr * 0.78);
            x = cx + Math.cos(a) * r * 1.15; y = cy + Math.sin(a) * r * 0.72;
          } else if (fx === 'frost_crystals') {
            x = cx + Math.cos(m.ang) * 150 + Math.sin(pr * 5 + m.ph) * 14;
            y = 12 + pr * (H - 24);
          } else {
            const a = m.ang + t * 0.35 * (i % 2 === 0 ? 1 : -1);
            x = cx + Math.cos(a) * (76 + m.rad * 74); y = cy + Math.sin(a) * (46 + m.rad * 48);
          }
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          if (i % 4 === 0 && (fx === 'star_constellation' || fx === 'astral_nebula' || fx === 'rainbow_prism' || fx === 'solar_halo' || fx === 'seraph_wings')) {
            drawStarFlare(ctx, x, y, 5 + m.sz * 2.2, pc, fade * 0.85);
          } else {
            ctx.fillStyle = HEX_RGBA(pc, fade * 0.85); ctx.shadowBlur = 8; ctx.shadowColor = pc;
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

    // Тихий фоновый прогрев атласа этого скина, чтобы нажатие «Тест 3D-броска» сработало за 0 мс!
    if (window.THREE && ENGINE) {
      try { GET_DIE_ATLAS_MATERIALS(window.THREE, skin, window._diceState.inspectSides || 20, 'normal'); } catch (e) {}
    }

    let m = document.getElementById('dice-inspect-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal'; m.id = 'dice-inspect-modal'; m.style.zIndex = '96600';
      m.innerHTML = `<div class="modal-content" id="dice-inspect-content" style="max-width:560px; width:96%; padding:16px 18px;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');

    const cont = document.getElementById('dice-inspect-content');
    if (!cont) return;
    const curSides = window._diceState.inspectSides || 20;
    const diceTypes = [4, 6, 8, 10, 12, 20, 100];
    const shouldFloat = !skin.hasPedestal && ['rare', 'epic', 'legendary', 'mythic'].includes(skin.rarity);

    let equipBtnHtml = '';
    if (meta.equipped) equipBtnHtml = `<button class="btn-small" disabled style="opacity:0.78;">✅ Надето</button>`;
    else if (meta.owned) equipBtnHtml = `<button class="btn-small btn-save" onclick="if(typeof PP_EQUIP_COSMETIC==='function'){ PP_EQUIP_COSMETIC('${skin.id}'); } window._dfxInspectMeta.equipped=true; OPEN_DICE_INSPECT_MODAL(window._dfxInspectSkin, window._dfxInspectMeta);">✨ Надеть облик</button>`;
    else if (meta.craftCost) equipBtnHtml = `<button class="btn-small" onclick="document.getElementById('dice-inspect-modal').classList.remove('active'); if(typeof PP_CRAFT_COSMETIC==='function') PP_CRAFT_COSMETIC('${skin.id}');">✨ Создать (${meta.craftCost} пыли)</button>`;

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
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        tilt.style.transform = `rotateX(${((0.5 - py) * 18).toFixed(1)}deg) rotateY(${((px - 0.5) * 22).toFixed(1)}deg) scale(1.04)`;
      });
      stage.addEventListener('mouseleave', () => { tilt.style.transform = ''; });
    }

    MOUNT_INSPECT_ELEMENT_FX(document.getElementById('dfx6-inspect-bg'), document.getElementById('dfx6-inspect-fg'), prof, skin);
  };

  // ================================================================
  // 8. ЗВУК ПО МАТЕРИАЛУ, СТУК О ДЕРЕВО И СТОЛКНОВЕНИЯ КУБОВ
  // ================================================================
  function PLAY_DICE_SFX(kind, sfxMat = 'stone', rarity = 'common', power = 1) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = window._diceAudioCtx || (window._diceAudioCtx = new AC());
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const now = ctx.currentTime;
      const gainK = Math.max(0.35, Math.min(1.1, power));

      if (kind === 'wall') {
        // Глухой благородный стук о деревянный бортик из ореха!
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle';
        const f = 145 + Math.random() * 55;
        o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(64, now + 0.055);
        g.gain.setValueAtTime(0.095 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.07);
      } else if (kind === 'clack') {
        // Звонкий щелчок столкновения двух костей!
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = (sfxMat === 'crystal' || sfxMat === 'metal') ? 'sine' : 'triangle';
        const f = (sfxMat === 'crystal' ? 980 : (sfxMat === 'metal' ? 760 : 520)) + Math.random() * 240;
        o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 0.62, now + 0.05);
        g.gain.setValueAtTime(0.075 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.065);
      } else if (kind === 'bounce') {
        // Низкочастотный глухой удар тяжёлого куба о бархат на дереве
        const subO = ctx.createOscillator(), subG = ctx.createGain();
        subO.type = 'sine';
        subO.frequency.setValueAtTime(108, now); subO.frequency.exponentialRampToValueAtTime(42, now + 0.075);
        subG.gain.setValueAtTime(0.11 * gainK, now); subG.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        subO.connect(subG); subG.connect(ctx.destination); subO.start(now); subO.stop(now + 0.09);

        const o = ctx.createOscillator(), g = ctx.createGain();
        if (sfxMat === 'crystal' || sfxMat === 'arcane') {
          o.type = 'sine';
          const f = 540 + Math.random() * 320;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 0.72, now + 0.09);
          g.gain.setValueAtTime(0.055 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        } else if (sfxMat === 'metal') {
          o.type = 'triangle';
          const f = 410 + Math.random() * 240;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(210, now + 0.08);
          g.gain.setValueAtTime(0.07 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        } else if (sfxMat === 'wood') {
          o.type = 'triangle';
          const f = 220 + Math.random() * 110;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(95, now + 0.045);
          g.gain.setValueAtTime(0.08 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        } else {
          o.type = sfxMat === 'storm' ? 'sawtooth' : 'triangle';
          const f = 155 + Math.random() * 95;
          o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(58, now + 0.065);
          g.gain.setValueAtTime(0.075 * gainK, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        }
        o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.12);
      } else if (kind === 'nat20') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, now + i * 0.055);
          g.gain.setValueAtTime(0.085, now + i * 0.055); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.62);
          o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.055); o.stop(now + i * 0.055 + 0.65);
        });
      } else if (kind === 'nat1') {
        [195, 165, 122].forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sawtooth';
          o.frequency.setValueAtTime(f, now + i * 0.11); o.frequency.exponentialRampToValueAtTime(f * 0.82, now + i * 0.11 + 0.26);
          g.gain.setValueAtTime(0.055, now + i * 0.11); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.28);
          o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.11); o.stop(now + i * 0.11 + 0.30);
        });
      } else if (kind === 'settle') {
        const notes = rarity === 'mythic' ? [523.25, 659.25, 987.77, 1318.5]
          : (rarity === 'legendary' ? [440, 554.37, 880]
          : (rarity === 'epic' ? [392, 587.33] : [330]));
        notes.forEach((f, i) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(f, now + i * 0.045);
          g.gain.setValueAtTime(0.052, now + i * 0.045); g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.045 + 0.32);
          o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.045); o.stop(now + i * 0.045 + 0.34);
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
  // 9. ЗАПУСК 3D-БРОСКА (ПОЛНЫЙ ЭКРАН + НУЛЕВОЙ ЛАГ + РЕАЛЬНАЯ ФИЗИКА)
  // ================================================================
  let activeRollCleanup = null;

  window.DICE_ROLL_VISUAL = async function(opts = {}) {
    ENSURE_DICE_FX_CSS();
    const sides = [4, 6, 8, 10, 12, 20, 100].includes(Number(opts.sides)) ? Number(opts.sides) : 20;
    const mode = (sides === 20 && (opts.mode === 'adv' || opts.mode === 'dis')) ? opts.mode : 'normal';
    const reqCount = parseInt(opts.count, 10) || 1;
    const count = sides === 100 ? 1 : (mode !== 'normal' ? Math.max(2, Math.min(6, reqCount)) : Math.max(1, Math.min(6, reqCount)));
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
    let winIdx = -1;
    if (mode === 'adv') {
      const best = Math.max(...raw);
      winIdx = raw.indexOf(best);
      kept = [best];
    } else if (mode === 'dis') {
      const worst = Math.min(...raw);
      winIdx = raw.indexOf(worst);
      kept = [worst];
    }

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
    if (activeRollCleanup) { try { activeRollCleanup(); } catch (e) {} activeRollCleanup = null; }
    document.getElementById('dice-fx-overlay')?.remove();

    const ov = document.createElement('div');
    ov.id = 'dice-fx-overlay';
    ov.className = 'dfx6-arena';
    const curLp = window._diceState.lightPreset || 'standard';
    ov.innerHTML = `
      <div class="dfx6-webgl-full" id="dice-fx-webgl-box"></div>
      <div class="dfx-light-pill" title="Освещение стола (сохраняется отдельно для ПК и телефона)" onclick="event.stopPropagation();">
        <button data-lp="soft" class="${curLp === 'soft' ? 'is-active' : ''}" onclick="DICE_SET_LIGHT_PRESET('soft')">🌙 Мягкий</button>
        <button data-lp="standard" class="${curLp === 'standard' ? 'is-active' : ''}" onclick="DICE_SET_LIGHT_PRESET('standard')">☀️ Стандарт</button>
        <button data-lp="bright" class="${curLp === 'bright' ? 'is-active' : ''}" onclick="DICE_SET_LIGHT_PRESET('bright')">✨ Яркий</button>
      </div>
      <div id="dice-fx-banner-host"></div>
    `;
    const closeArena = () => {
      if (activeRollCleanup) { try { activeRollCleanup(); } catch (e) {} activeRollCleanup = null; }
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
        <div class="dfx6-result-card" style="--dfx-res-col:${resCol};" onclick="event.stopPropagation();">
          <div style="display:flex; align-items:center; gap:14px; text-align:left;">
            <div style="width:62px; height:62px; flex-shrink:0; border-radius:9px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); display:flex; align-items:center; justify-content:center; padding:4px; box-sizing:border-box;">
              <img src="${ESC(skin.img || DEFAULT_DICE_SKIN.img)}" alt="${ESC(skin.name)}" style="width:52px; height:52px; object-fit:contain;">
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

    const eng = THREE ? GET_OR_CREATE_ENGINE(THREE) : null;
    if (!eng) {
      box.innerHTML = `<div style="display:flex; height:100%; align-items:center; justify-content:center; color:#ccc; font-size:1.15rem;">🎲 Итог: <b style="color:${accent}; margin-left:8px; font-size:2rem;">${total}</b></div>`;
      PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar);
      showResultBanner();
      return;
    }

    // Присоединяем постоянный WebGL-канвас на весь экран без пересоздания контекста!
    cancelAnimationFrame(eng.rafId);
    box.appendChild(eng.renderer.domElement);

    const updateViewport = () => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      eng.renderer.setSize(vw, vh, false);
      const asp = vw / Math.max(1, vh);
      eng.camera.aspect = asp;
      // Динамический FOV гарантирует, что весь 8-угольный лоток ВСЕГДА полностью в кадре (без обрезки!)
      eng.camera.fov = asp < 1.15 ? Math.min(58, 38 / Math.max(0.65, asp)) : 37;
      eng.camera.updateProjectionMatrix();
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);

    // Очищаем группы предыдущего броска (без удаления кэшированных атласов и геометрий!)
    while (eng.diceGroup.children.length) eng.diceGroup.remove(eng.diceGroup.children[0]);
    const activeDecals = [];
    while (eng.decalGroup.children.length) {
      const ch = eng.decalGroup.children[0];
      eng.decalGroup.remove(ch);
      if (ch.material) ch.material.dispose();
    }
    while (eng.liveFxGroup.children.length) {
      const ch = eng.liveFxGroup.children[0];
      eng.liveFxGroup.remove(ch);
      if (ch.geometry) ch.geometry.dispose();
      if (ch.material) ch.material.dispose();
    }

    eng.elemPointLight.color.set(isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : prof.particleCol));

    // Собираем спецификации кубов (с поиском точной грани winVal в стандартной D&D нумерации!)
    const visualSpecs = [];
    if (sides === 100) {
      const v = raw[0];
      const tensIdxVal = v === 100 ? 1 : (Math.floor(v / 10) + 1); // 00 -> val 1, 10 -> val 2 ... 90 -> val 10
      const onesIdxVal = v === 100 ? 1 : ((v % 10) + 1);           // 0 -> val 1, 1 -> val 2 ... 9 -> val 10
      visualSpecs.push({ sidesKey: 10, targetVal: tensIdxVal, labelMode: 'tens', dimmed: false });
      visualSpecs.push({ sidesKey: 10, targetVal: onesIdxVal, labelMode: 'ones', dimmed: false });
    } else {
      raw.forEach((fv, idx) => {
        const dimmed = (mode !== 'normal' && idx !== winIdx);
        visualSpecs.push({ sidesKey: sides, targetVal: fv, labelMode: 'normal', dimmed });
      });
    }

    const vCount = visualSpecs.length;
    const dieScale = vCount === 1 ? 0.90 : (vCount === 2 ? 0.80 : (vCount <= 4 ? 0.68 : 0.56));
    const diceRuntime = visualSpecs.map((sp) => {
      const def = POLY_DEFS[sp.sidesKey] || POLY_DEFS[20];
      const geom = GET_BEVELED_GEOMETRY(THREE, sp.sidesKey);
      const atlas = GET_DIE_ATLAS_MATERIALS(THREE, skin, sp.sidesKey, sp.labelMode);

      // Кэшированные материалы без перекомпиляции WebGL-шейдера (0 мс при Помехе/Преимуществе!)
      const fMat = sp.dimmed ? atlas.dimmedFaceMat : atlas.faceMat;
      const bMat = sp.dimmed ? atlas.dimmedBevelMat : atlas.bevelMat;

      const mesh = new THREE.Mesh(geom, [fMat, bMat]);
      mesh.scale.setScalar(dieScale);
      mesh.castShadow = true;
      mesh.receiveShadow = true;


      eng.diceGroup.add(mesh);

      // Находим индекс грани с нужным числом sp.targetVal
      let targetFace = def.faces.find(f => f.value === sp.targetVal) || def.faces[0];
      const rm = targetFace.rotMat3;
      const m4 = new THREE.Matrix4().set(
        rm[0], rm[1], rm[2], 0,
        rm[3], rm[4], rm[5], 0,
        rm[6], rm[7], rm[8], 0,
        0, 0, 0, 1
      );
      const qTarget = new THREE.Quaternion().setFromRotationMatrix(m4);
      // Для не-d4 добавляем лёгкий живой поворот ±10° вокруг Y; d4 держим строго лицом к камере!
      if (sp.sidesKey !== 4) {
        const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.18);
        qTarget.premultiply(qYaw);
      }

      return { mesh, qTarget, restY: targetFace.restYUnit * dieScale, dimmed: sp.dimmed };
    });

    // Предварительная 3D-симуляция физики (стенки + отскоки + столкновения кубов) за < 0.3 мс!
    const throwPower = opts.throwPower || window._diceState.throwPower || 'normal';
    const sim = SIMULATE_DICE_PHYSICS(THREE, diceRuntime, dieScale, prof.matWeight || (prof.sfxMat === 'wood' ? 'light' : (prof.sfxMat === 'crystal' ? 'medium' : 'heavy')), throwPower);
    const evFired = new Array(sim.events.length).fill(false);

    // 3D-декали стихий на бархате
    const spawnVelvetDecal = (x, z, scaleMul, isFinal) => {
      const decalKind = (isFinal && isNat1) ? 'nat1_crack' : prof.impactDecal;
      const dCol = isNat20 ? '#fde047' : (isNat1 ? '#ef4444' : prof.particleCol);
      const tex = GET_IMPACT_DECAL_TEXTURE(THREE, decalKind, dCol);
      const mat = new THREE.MeshBasicMaterial({
        map: tex, transparent: true, opacity: isFinal ? 0.90 : 0.48, depthWrite: false,
        blending: (decalKind === 'dust' || decalKind === 'nat1_crack') ? THREE.NormalBlending : THREE.AdditiveBlending
      });
      const dm = new THREE.Mesh(eng.decalGeom, mat);
      dm.rotation.x = -Math.PI / 2;
      dm.rotation.z = Math.random() * Math.PI * 2;
      dm.position.set(x, 0.014 + activeDecals.length * 0.002, z);
      const baseS = dieScale * scaleMul;
      dm.scale.set(baseS * 0.35, baseS * 0.35, 1);
      eng.decalGroup.add(dm);
      activeDecals.push({
        mesh: dm, mat, targetS: baseS, life: 1,
        decay: isFinal ? 0.0042 : 0.022,
        spin: (decalKind === 'void_vortex' || decalKind === 'chrono_dial' || decalKind === 'star_prism') ? 0.45 : 0
      });
    };

    // Сброс пула 3D-частиц
    const pData = Array.from({ length: eng.maxPts }, () => ({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0 }));
    for (let i = 0; i < eng.maxPts; i++) eng.pPos[i * 3 + 1] = -50;
    eng.pGeom.attributes.position.needsUpdate = true;

    const spawn3DSparks = (x, z, burst = false, wallMode = false) => {
      const cnt = burst ? (14 + rarRank * 9) : (wallMode ? 6 : (5 + rarRank * 2));
      const pal = wallMode ? ['#e7d5b8', prof.particleCol]
        : (isNat20 ? ['#ffffff', '#fde047', '#fbbf24']
        : (isNat1 ? ['#ef4444', '#991b1b']
        : (prof.prism ? ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'] : [prof.particleCol, prof.secondCol])));
      let spawned = 0;
      for (let i = 0; i < eng.maxPts && spawned < cnt; i++) {
        if (pData[i].active) continue;
        const ang = Math.random() * Math.PI * 2;
        const spd = (burst ? 0.048 : 0.024) + Math.random() * (burst ? 0.088 : 0.045);
        pData[i] = {
          active: true,
          x: x + (Math.random() - 0.5) * 0.22,
          y: (wallMode ? 0.35 : 0.14) + Math.random() * 0.16,
          z: z + (Math.random() - 0.5) * 0.22,
          vx: Math.cos(ang) * spd,
          vy: (burst ? 0.09 : 0.05) + Math.random() * (burst ? 0.095 : 0.05),
          vz: Math.sin(ang) * spd,
          life: 1
        };
        const tc = new THREE.Color(pal[spawned % pal.length]);
        eng.pCol[i * 3] = tc.r; eng.pCol[i * 3 + 1] = tc.g; eng.pCol[i * 3 + 2] = tc.b;
        spawned++;
      }
      eng.pGeom.attributes.color.needsUpdate = true;
    };

    // === ЖИВЫЕ 3D-ЭФФЕКТЫ НА КАЖДОМ АКТИВНОМ КУБЕ (МОЛНИИ МЕЖДУ КУБАМИ, ВИХРИ, СПОРЫ, ОРБИТЫ, ПУЛЬС) ===
    const liveFx = prof.live3dFx || 'none';
    const activeDiceList = diceRuntime.filter(d => !d.dimmed);
    const fxTargets = activeDiceList.length ? activeDiceList : [diceRuntime[0]];

    const boltLines = [];
    if (liveFx === 'lightning_arcs') {
      // По 2 разряда на каждый куб + до 2 дуг-мостиков МЕЖДУ кубами при мульти-броске!
      const perDieBolts = fxTargets.length <= 2 ? 3 : 2;
      fxTargets.forEach((_, di) => {
        for (let b = 0; b < perDieBolts; b++) {
          const bPos = new Float32Array(7 * 3);
          const bGeom = new THREE.BufferGeometry();
          bGeom.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
          const bMat = new THREE.LineBasicMaterial({
            color: b === 0 ? 0xffffff : new THREE.Color(prof.particleCol),
            transparent: true, opacity: 0, blending: THREE.AdditiveBlending
          });
          const line = new THREE.Line(bGeom, bMat);
          eng.liveFxGroup.add(line);
          boltLines.push({ kind: 'self', dieIdx: di, line, geom: bGeom, mat: bMat, pos: bPos, nextT: 0.06 + (di * 0.09 + b * 0.13), life: 0 });
        }
      });
      if (fxTargets.length >= 2) {
        const bridgeCnt = Math.min(3, fxTargets.length - 1);
        for (let br = 0; br < bridgeCnt; br++) {
          const bPos = new Float32Array(8 * 3);
          const bGeom = new THREE.BufferGeometry();
          bGeom.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
          const bMat = new THREE.LineBasicMaterial({
            color: new THREE.Color(prof.particleCol),
            transparent: true, opacity: 0, blending: THREE.AdditiveBlending
          });
          const line = new THREE.Line(bGeom, bMat);
          eng.liveFxGroup.add(line);
          boltLines.push({ kind: 'bridge', fromIdx: br, toIdx: (br + 1) % fxTargets.length, line, geom: bGeom, mat: bMat, pos: bPos, nextT: 0.18 + br * 0.16, life: 0 });
        }
      }
    }

    const spawnAmbientEpicMote = (dieObj, dieIdx) => {
      const x = dieObj.mesh.position.x, y = dieObj.mesh.position.y, z = dieObj.mesh.position.z;
      for (let i = 0; i < eng.maxPts; i++) {
        if (pData[i].active) continue;
        const ang = Math.random() * Math.PI * 2;
        if (liveFx === 'void_vortex' || liveFx === 'necrotic_mist') {
          const r = dieScale * (0.45 + Math.random() * 0.62);
          pData[i] = {
            active: true, mode: 'vortex', dieIdx, cx: x, cz: z, ang, rad: r,
            x: x + Math.cos(ang) * r, y: 0.06 + Math.random() * 0.12, z: z + Math.sin(ang) * r,
            vx: 0, vy: 0.016 + Math.random() * 0.015, vz: 0, life: 1.0
          };
        } else if (liveFx === 'nature_spores' || liveFx === 'blood_pulse') {
          pData[i] = {
            active: true, mode: 'float', dieIdx, cx: x, cz: z, ang, rad: 0,
            x: x + (Math.random() - 0.5) * dieScale * 1.4, y: 0.08 + Math.random() * 0.24, z: z + (Math.random() - 0.5) * dieScale * 1.4,
            vx: (Math.random() - 0.5) * 0.012, vy: 0.012 + Math.random() * 0.015, vz: (Math.random() - 0.5) * 0.012, life: 1.0
          };
        } else if (liveFx === 'arcane_orbit') {
          const r = dieScale * (0.86 + Math.random() * 0.42);
          pData[i] = {
            active: true, mode: 'orbit', dieIdx, cx: x, cz: z, ang, rad: r,
            x: x + Math.cos(ang) * r, y: y + (Math.random() - 0.5) * 0.34, z: z + Math.sin(ang) * r,
            vx: 0, vy: 0.004, vz: 0, life: 1.0
          };
        } else {
          return;
        }
        const tc = new THREE.Color(Math.random() < 0.62 ? prof.particleCol : prof.secondCol);
        eng.pCol[i * 3] = tc.r; eng.pCol[i * 3 + 1] = tc.g; eng.pCol[i * 3 + 2] = tc.b;
        eng.pGeom.attributes.color.needsUpdate = true;
        return;
      }
    };

    // Точка обзора, при которой весь восьмиугольный лоток целиком выше карточки результата и НЕ обрезается!
    const camBase = new THREE.Vector3(0, 10.3, 6.7);
    const camLook = new THREE.Vector3(0, -0.35, 0.78);

    // Ставим кубы в стартовую позу и делаем 1 прогревочный render, чтобы загрузка текстур в GPU
    // НЕ съедала ни единого кадра анимации броска!
    diceRuntime.forEach((d, idx) => {
      const f0 = sim.tracks[idx].frames[0];
      d.mesh.position.set(f0.x, f0.y, f0.z);
      d.mesh.quaternion.copy(f0.q);
    });
    eng.camera.position.copy(camBase);
    eng.camera.lookAt(camLook);
    eng.renderer.render(eng.scene, eng.camera);

    let rawSec = 0;
    let lastNow = 0;
    let nextEpicSpawn = 0.05;
    let settled = false;
    let shake = 0;
    let alive = true;

    activeRollCleanup = () => {
      alive = false;
      cancelAnimationFrame(eng.rafId);
      window.removeEventListener('resize', updateViewport);
      activeDecals.forEach(d => { eng.decalGroup.remove(d.mesh); d.mat.dispose(); });
      while (eng.liveFxGroup.children.length) {
        const ch = eng.liveFxGroup.children[0];
        eng.liveFxGroup.remove(ch);
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      }
      while (eng.diceGroup.children.length) eng.diceGroup.remove(eng.diceGroup.children[0]);
      if (eng.renderer.domElement.parentElement === box) box.removeChild(eng.renderer.domElement);
    };

    const animate = (now) => {
      if (!alive || !ov.isConnected) return;
      eng.rafId = requestAnimationFrame(animate);
      if (!lastNow) { lastNow = now; return; }
      // Ограничиваем шаг времени 33 мс: даже при первом кадре нового скина анимация идёт 100% плавно!
      const frameDt = Math.min(0.033, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;
      rawSec += frameDt;

      // Bullet-time замедление прямо перед остановкой на Нат 20!
      const effDur = isNat20 ? sim.durSec * 1.18 : sim.durSec;
      const uRaw = Math.min(1, rawSec / Math.max(0.3, effDur));
      const uSim = (isNat20 && uRaw > 0.72 && uRaw < 1)
        ? 0.72 + Math.pow((uRaw - 0.72) / 0.28, 1.42) * 0.28
        : uRaw;
      const simT = uSim * sim.durSec;

      // Отрабатываем записанные физические события (удары о бархат, бортики и столкновения кубов!)
      for (let ei = 0; ei < sim.events.length; ei++) {
        if (evFired[ei]) continue;
        const ev = sim.events[ei];
        if (simT >= ev.t) {
          evFired[ei] = true;
          if (ev.type === 'floor') {
            PLAY_DICE_SFX('bounce', prof.sfxMat, rar, ev.power);
            shake = Math.max(shake, (0.05 + rarRank * 0.012) * ev.power);
            spawnVelvetDecal(ev.x, ev.z, 0.72 + ev.power * 0.3, false);
            spawn3DSparks(ev.x, ev.z, false, false);
          } else if (ev.type === 'wall') {
            PLAY_DICE_SFX('wall', prof.sfxMat, rar, ev.power);
            shake = Math.max(shake, 0.075 * ev.power);
            spawn3DSparks(ev.x, ev.z, false, true);
          } else if (ev.type === 'clack') {
            PLAY_DICE_SFX('clack', prof.sfxMat, rar, ev.power);
            spawn3DSparks(ev.x, ev.z, false, false);
          }
        }
      }

      // Интерполяция кадров физической траектории
      const fFloat = Math.min(sim.tracks[0].frames.length - 1, simT / sim.dt);
      const f0 = Math.floor(fFloat);
      const f1 = Math.min(sim.tracks[0].frames.length - 1, f0 + 1);
      const frac = fFloat - f0;
      const afterSec = Math.max(0, rawSec - effDur);

      diceRuntime.forEach((d, idx) => {
        const tr = sim.tracks[idx];
        const a = tr.frames[Math.min(f0, tr.frames.length - 1)];
        const b = tr.frames[Math.min(f1, tr.frames.length - 1)];
        const shv = (settled && isNat1 && afterSec < 0.4) ? Math.sin(rawSec * 85) * 0.09 * (1 - afterSec / 0.4) : 0;

        d.mesh.position.set(
          a.x + (b.x - a.x) * frac + shv,
          a.y + (b.y - a.y) * frac,
          a.z + (b.z - a.z) * frac
        );
        d.mesh.quaternion.copy(a.q).slerp(b.q, frac);
      });

      // Анимация стихийных декалей на бархате
      for (let i = activeDecals.length - 1; i >= 0; i--) {
        const dc = activeDecals[i];
        dc.life -= dc.decay;
        if (dc.life <= 0) { eng.decalGroup.remove(dc.mesh); dc.mat.dispose(); activeDecals.splice(i, 1); continue; }
        const curS = dc.mesh.scale.x + (dc.targetS - dc.mesh.scale.x) * 0.16;
        dc.mesh.scale.set(curS, curS, 1);
        dc.mat.opacity = Math.min(1, dc.life * 1.15);
        if (dc.spin) dc.mesh.rotation.z += dc.spin * 0.016;
      }

      // Живые 3D-эффекты от КАЖДОГО активного куба (дуги молний, мостики между кубами, вихри, споры, орбиты)
      let avgX = 0, avgY = 0, avgZ = 0;
      fxTargets.forEach(d => { avgX += d.mesh.position.x; avgY += d.mesh.position.y; avgZ += d.mesh.position.z; });
      avgX /= fxTargets.length; avgY /= fxTargets.length; avgZ /= fxTargets.length;

      if (liveFx === 'lightning_arcs' && boltLines.length) {
        boltLines.forEach((bl) => {
          if (rawSec >= bl.nextT) {
            bl.life = 1.0;
            bl.nextT = rawSec + (settled ? 0.28 + Math.random() * 0.48 : 0.12 + Math.random() * 0.22);
            if (bl.kind === 'bridge') {
              const dA = fxTargets[bl.fromIdx], dB = fxTargets[bl.toIdx];
              const sx = dA.mesh.position.x, sy = dA.mesh.position.y + 0.12, sz = dA.mesh.position.z;
              const ex = dB.mesh.position.x, ey = dB.mesh.position.y + 0.12, ez = dB.mesh.position.z;
              for (let s = 0; s < 8; s++) {
                const t = s / 7, j = (s === 0 || s === 7) ? 0 : dieScale * 0.32;
                bl.pos[s * 3]     = sx + (ex - sx) * t + (Math.random() - 0.5) * j;
                bl.pos[s * 3 + 1] = Math.max(0.06, sy + (ey - sy) * t + Math.sin(t * Math.PI) * 0.35 + (Math.random() - 0.5) * j);
                bl.pos[s * 3 + 2] = sz + (ez - sz) * t + (Math.random() - 0.5) * j;
              }
            } else {
              const td = fxTargets[bl.dieIdx] || fxTargets[0];
              const dx = td.mesh.position.x, dy = td.mesh.position.y, dz = td.mesh.position.z;
              const ang1 = Math.random() * Math.PI * 2;
              const ang2 = ang1 + (Math.random() - 0.5) * 2.4;
              const r1 = dieScale * 0.72, r2 = dieScale * (1.2 + Math.random() * 0.72);
              const sx = dx + Math.cos(ang1) * r1, sy = dy + (Math.random() - 0.3) * dieScale * 0.55, sz = dz + Math.sin(ang1) * r1;
              const ex = dx + Math.cos(ang2) * r2, ey = Math.random() < 0.55 ? 0.04 : dy + 0.42, ez = dz + Math.sin(ang2) * r2;
              for (let s = 0; s < 7; s++) {
                const t = s / 6, j = (s === 0 || s === 6) ? 0 : dieScale * 0.24;
                bl.pos[s * 3]     = sx + (ex - sx) * t + (Math.random() - 0.5) * j;
                bl.pos[s * 3 + 1] = Math.max(0.03, sy + (ey - sy) * t + (Math.random() - 0.5) * j);
                bl.pos[s * 3 + 2] = sz + (ez - sz) * t + (Math.random() - 0.5) * j;
              }
            }
            bl.geom.attributes.position.needsUpdate = true;
          }
          bl.life = Math.max(0, bl.life - frameDt * 6.2);
          bl.mat.opacity = bl.life;
        });
      }

      if (liveFx !== 'none' && liveFx !== 'lightning_arcs' && rawSec >= nextEpicSpawn) {
        nextEpicSpawn = rawSec + (settled ? 0.085 : 0.055);
        fxTargets.forEach((d, di) => spawnAmbientEpicMote(d, di));
      }

      // Анимация 3D-частиц (искры удара + живые 3D-режимы вокруг КАЖДОГО куба!)
      let anyP = false;
      for (let i = 0; i < eng.maxPts; i++) {
        const pt = pData[i];
        if (!pt.active) { eng.pPos[i * 3 + 1] = -50; continue; }
        anyP = true;
        if (pt.mode === 'vortex') {
          const td = fxTargets[pt.dieIdx] || fxTargets[0];
          pt.ang += 0.085; pt.rad *= 0.992; pt.y += pt.vy;
          pt.x = td.mesh.position.x + Math.cos(pt.ang) * pt.rad;
          pt.z = td.mesh.position.z + Math.sin(pt.ang) * pt.rad;
          pt.life -= 0.015;
        } else if (pt.mode === 'orbit') {
          const td = fxTargets[pt.dieIdx] || fxTargets[0];
          pt.ang += 0.055;
          pt.x = td.mesh.position.x + Math.cos(pt.ang) * pt.rad;
          pt.z = td.mesh.position.z + Math.sin(pt.ang) * pt.rad;
          pt.y += Math.sin(pt.ang * 2) * 0.006;
          pt.life -= 0.012;
        } else if (pt.mode === 'float') {
          pt.x += pt.vx + Math.sin(rawSec * 3 + i) * 0.004;
          pt.y += pt.vy;
          pt.z += pt.vz + Math.cos(rawSec * 2.5 + i) * 0.004;
          pt.life -= 0.014;
        } else {
          pt.x += pt.vx; pt.y += pt.vy; pt.z += pt.vz;
          pt.vy -= 0.0038; pt.vx *= 0.985; pt.vz *= 0.985; pt.life -= 0.018;
          if (pt.y < 0.03) { pt.y = 0.03; pt.vy *= -0.35; }
        }
        if (pt.life <= 0) { pt.active = false; eng.pPos[i * 3 + 1] = -50; }
        else { eng.pPos[i * 3] = pt.x; eng.pPos[i * 3 + 1] = pt.y; eng.pPos[i * 3 + 2] = pt.z; }
      }
      if (anyP) eng.pGeom.attributes.position.needsUpdate = true;

      // Камера: лёгкий мягкий зум на остановившийся куб (без обрезки лотка!) + тряска удара
      const zoomK = settled ? Math.min(1, afterSec * 2.0) : 0;
      const sxCam = shake > 0.004 ? (Math.random() - 0.5) * shake : 0;
      const syCam = shake > 0.004 ? (Math.random() - 0.5) * shake : 0;
      shake *= 0.85;
      eng.camera.position.set(
        camBase.x + sxCam,
        camBase.y - zoomK * 0.65 + syCam,
        camBase.z - zoomK * 0.42
      );
      eng.camera.lookAt(camLook);

      // Сбалансированный стихийный свет с учётом пресета освещения (Мягкий / Стандарт / Яркий)!
      eng.elemPointLight.position.set(avgX, avgY + 2.0, avgZ + 0.5);
      let elemInt = prof.element === 'none' ? 0.14 : 0.62;
      if (liveFx === 'blood_pulse') {
        const beat = Math.pow(Math.max(0, Math.sin(rawSec * 4.4)), 6) + 0.55 * Math.pow(Math.max(0, Math.sin(rawSec * 4.4 - 0.85)), 8);
        elemInt = 0.32 + beat * 1.10;
      } else if (liveFx === 'lightning_arcs' && boltLines.some(b => b.life > 0.4)) {
        elemInt = 1.18;
      } else if (settled && isNat20) {
        elemInt = 1.30 + Math.sin(afterSec * 6) * 0.25;
      }
      eng.elemPointLight.intensity = elemInt * (eng.elemMul || 1.0);

      if (!settled && uRaw >= 1) {
        settled = true;
        shake = isNat20 ? 0.22 : (isNat1 ? 0.16 : 0.07 + rarRank * 0.014);
        sim.tracks.forEach(tr => {
          spawnVelvetDecal(tr.endX, tr.endZ, isNat20 ? 1.52 : 1.24, true);
          spawn3DSparks(tr.endX, tr.endZ, true, false);
        });
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar, 1);
        showResultBanner();
        RENDER_DICE_TRAY_IF_OPEN();
      }

      eng.renderer.render(eng.scene, eng.camera);
    };
    eng.rafId = requestAnimationFrame(animate);
  };

  // ================================================================
  // 10. ЛОТОК КУБОВ + СМЕНА СКИНОВ В КОМНАТЕ + АВТО-КНОПКИ ДЛЯ ГМ И ИГРОКОВ
  // ================================================================
  window.OPEN_DICE_TRAY = function() {
    ENSURE_DICE_FX_CSS();
    let m = document.getElementById('dice-tray-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal'; m.id = 'dice-tray-modal'; m.style.zIndex = '96500';
      m.innerHTML = `<div class="modal-content" id="dice-tray-content" style="max-width:600px; width:96%; padding:16px 18px;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    m.classList.add('active');
    RENDER_DICE_TRAY();
    WARMUP_ENGINE_IDLE();
  };

  window.RENDER_DICE_TRAY_IF_OPEN = RENDER_DICE_TRAY_IF_OPEN;
  function RENDER_DICE_TRAY_IF_OPEN() {
    if (document.getElementById('dice-tray-modal')?.classList.contains('active')) RENDER_DICE_TRAY();
  }

  window.DICE_TRAY_ROLL_NOW = function() {
    const st = window._diceState;
    window.DICE_ROLL_VISUAL({
      sides: st.sides, count: st.count, mod: st.mod, mode: st.mode,
      postToChat: st.postToChat, gmSecret: st.gmSecret && IS_GM_ROLE()
    });
  };

  window.DICE_QUICK_PRESET = function(sides, count, mod, mode, label) {
    const st = window._diceState;
    st.sides = sides; st.count = count; st.mod = mod; st.mode = mode || 'normal';
    window.DICE_ROLL_VISUAL({
      sides, count, mod, mode: mode || 'normal', label: label || '',
      postToChat: st.postToChat, gmSecret: st.gmSecret && IS_GM_ROLE()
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
    // Фоновый предпрогрев атласа выбранного скина, чтобы следующий бросок (даже 6 кубов) был за 0 мс!
    setTimeout(() => {
      if (window.THREE && ENGINE) {
        try {
          const sk = GET_EQUIPPED_SKIN();
          const s = window._diceState.sides === 100 ? 10 : (window._diceState.sides || 20);
          GET_DIE_ATLAS_MATERIALS(window.THREE, sk, s, 'normal');
        } catch (e) {}
      }
    }, 20);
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
            <button class="btn-small" ${st.sides === 100 ? 'disabled' : ''} onclick="window._diceState.count=Math.max(window._diceState.mode!=='normal'?2:1,window._diceState.count-1); RENDER_DICE_TRAY();">−</button>
            <b style="min-width:26px; text-align:center;">${st.sides === 100 ? 1 : (st.mode !== 'normal' ? Math.max(2, st.count) : st.count)}</b>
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
          <button class="btn-small ${st.mode === 'adv' ? 'btn-save' : ''}" onclick="window._diceState.mode='adv'; if(window._diceState.count<2) window._diceState.count=2; RENDER_DICE_TRAY();">⬆️ Преимущество</button>
          <button class="btn-small ${st.mode === 'dis' ? 'btn-save' : ''}" onclick="window._diceState.mode='dis'; if(window._diceState.count<2) window._diceState.count=2; RENDER_DICE_TRAY();">⬇️ Помеха</button>
        </div>` : ''}

      <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:9px;">
        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:7px 9px; text-align:left;">
          <small style="color:var(--ui-muted,#aaa); display:block; margin-bottom:4px;">Сила броска:</small>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            <button class="btn-small ${(st.throwPower || 'normal') === 'light' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_THROW_POWER('light')">🪶 Лёгкий</button>
            <button class="btn-small ${(st.throwPower || 'normal') === 'normal' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_THROW_POWER('normal')">🎲 Обычн.</button>
            <button class="btn-small ${(st.throwPower || 'normal') === 'strong' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_THROW_POWER('strong')">💥 Сильн.</button>
          </div>
        </div>
        <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:7px 9px; text-align:left;">
          <small style="color:var(--ui-muted,#aaa); display:block; margin-bottom:4px;">Освещение стола:</small>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            <button class="btn-small ${(st.lightPreset || 'standard') === 'soft' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_LIGHT_PRESET('soft')">🌙 Мягкий</button>
            <button class="btn-small ${(st.lightPreset || 'standard') === 'standard' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_LIGHT_PRESET('standard')">☀️ Станд.</button>
            <button class="btn-small ${(st.lightPreset || 'standard') === 'bright' ? 'btn-save' : ''}" style="padding:3px 7px; font-size:0.72rem;" onclick="DICE_SET_LIGHT_PRESET('bright')">✨ Яркий</button>
          </div>
        </div>
      </div>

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
        🎲 БРОСИТЬ ${st.mode !== 'normal' ? Math.max(2, st.count) + 'd20 (' + (st.mode === 'adv' ? 'Преимущество' : 'Помеха') + ')' : (st.sides === 100 ? '1d100' : st.count + 'd' + st.sides)}${st.mod > 0 ? ' + ' + st.mod : (st.mod < 0 ? ' − ' + Math.abs(st.mod) : '')}
      </button>

      <div style="text-align:left;">
        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-bottom:5px;">📜 Последние броски:</div>
        <div style="display:flex; flex-direction:column; gap:4px; max-height:145px; overflow-y:auto;">${histHtml}</div>
      </div>
    `;
  }

  function INJECT_DICE_BUTTONS() {
    ENSURE_DICE_FX_CSS();

    const nav = document.querySelector('.hub-nav-bar');
    if (nav && !nav.querySelector('#dice-hub-nav-btn')) {
      const anchor = nav.querySelector('#sn-hub-nav-btn') || nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
      if (anchor) {
        const btn = document.createElement('button');
        btn.id = 'dice-hub-nav-btn'; btn.className = 'btn-small';
        btn.title = '3D-Лоток кубиков D&D и скины'; btn.textContent = '🎲 Кубы';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        anchor.after(btn);
      }
    }

    const leftCol = document.getElementById('left-column');
    if (leftCol && !leftCol.querySelector('#dice-game-btn')) {
      const btn = document.createElement('button');
      btn.id = 'dice-game-btn'; btn.textContent = '🎲 Кубики и скины';
      btn.title = 'Открыть 3D-лоток кубиков и сменить скин прямо в комнате';
      btn.onclick = () => window.OPEN_DICE_TRAY();
      const invBtn = leftCol.querySelector('button[onclick*="openInventory"]');
      if (invBtn) invBtn.after(btn); else leftCol.appendChild(btn);
    }

    const gmMenu = document.getElementById('gm-left-menu');
    if (gmMenu && !gmMenu.querySelector('#dice-gm-btn')) {
      const firstPanel = gmMenu.querySelector('.panel');
      const btnWrap = (firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]')) || firstPanel || gmMenu;
      if (btnWrap) {
        const btn = document.createElement('button');
        btn.id = 'dice-gm-btn'; btn.textContent = '🎲 Кубики и скины (3D)';
        btn.title = '3D-броски кубиков ГМ (в т.ч. скрытые за ширмой) и выбор скина кубов';
        btn.onclick = () => window.OPEN_DICE_TRAY();
        btnWrap.appendChild(btn);
      }
    }
  }

  const _origEquipCos = window.PP_EQUIP_COSMETIC;
  if (typeof _origEquipCos === 'function') {
    window.PP_EQUIP_COSMETIC = function() {
      const r = _origEquipCos.apply(this, arguments);
      setTimeout(() => {
        if (window.THREE && ENGINE) {
          try {
            const sk = GET_EQUIPPED_SKIN();
            const s = window._diceState.sides === 100 ? 10 : (window._diceState.sides || 20);
            GET_DIE_ATLAS_MATERIALS(window.THREE, sk, s, 'normal');
          } catch (e) {}
        }
      }, 30);
      return r;
    };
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
    requestAnimationFrame(() => { gmObsScheduled = false; INJECT_DICE_BUTTONS(); });
  });

  const startWatch = () => {
    INJECT_DICE_BUTTONS();
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
    // Фоновый прогрев WebGL через 1 сек после загрузки сайта — первый бросок будет мгновенным!
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(() => WARMUP_ENGINE_IDLE(), { timeout: 1500 });
    } else {
      setTimeout(WARMUP_ENGINE_IDLE, 1100);
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch);
  else startWatch();
})();
