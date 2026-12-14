// ================================================================
// 🎲 AAA 3D-КУБИКИ D&D НА WEBGL (THREE.JS) — ЭТАП 10.5 ОПТИМИЗАЦИЯ БЕЗ ПОТЕРИ КАЧЕСТВА (dice_fx.js v17.1 — 0 мс на загрузке F5 + 51 микро-шейдер вместо 7 убер-шейдеров + кэш материалов салютов + ImageData-бархат + умные тени + DPR<=1.5, 0% пикселизации)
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

  function APPLY_ENGINE_LIGHT_PRESET(preset) {
    if (!ENGINE || !ENGINE.renderer) return;
    const map = {
      soft:     { exp: 0.80, key: 0.96, hemi: 0.42, rim: 0.36 },
      standard: { exp: 1.04, key: 1.24, hemi: 0.56, rim: 0.48 },
      bright:   { exp: 1.28, key: 1.48, hemi: 0.72, rim: 0.58 }
    };
    const c = map[preset] || map.standard;
    ENGINE.renderer.toneMappingExposure = c.exp;
    if (ENGINE.keyLight) ENGINE.keyLight.intensity = c.key;
    if (ENGINE.hemiLight) ENGINE.hemiLight.intensity = c.hemi;
    if (ENGINE.rimLight) ENGINE.rimLight.intensity = c.rim;
  }

  window.DICE_SET_LIGHT_PRESET = function(preset) {
    const clean = ['soft', 'standard', 'bright'].includes(preset) ? preset : 'standard';
    window._diceState.lightPreset = clean;
    try { localStorage.setItem('dnd_dice_light_preset_v1', clean); } catch (e) {}
    APPLY_ENGINE_LIGHT_PRESET(clean);
    // Мгновенно обновляем подсветку кнопок прямо на открытой 3D-арене!
    document.querySelectorAll('.dfx-light-btn').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.lp === clean);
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

    // ================================================================
    // 9 СКИНОВ COMMON — ВИЗУАЛЬНО СВЕРЕНЫ ПО СКРИНУ ОБЫЧНЫХ (1-в-1)
    // ================================================================
    if (id === 'dc_com_stone') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🪨 Треснувший камень (тёплый серый гранит)', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#635e56', faceAccent: '#8e887d', edgeHex: '#9c968b', inkHex: '#25211d',
        inkStroke: 'rgba(215,208,196,0.42)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.92, clearcoat: 0.02,
        pattern: 'cracked_stone', fontStyle: 'serif', particleCol: '#9c968b', secondCol: '#635e56'
      };
    }
    if (id === 'dc_com_wood') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🪵 Старый выдержанный дуб', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#694d32', faceAccent: '#9c7850', edgeHex: '#ab875e', inkHex: '#261409',
        inkStroke: 'rgba(220,188,145,0.38)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.72, clearcoat: 0.08,
        pattern: 'old_oak', fontStyle: 'serif', particleCol: '#ab875e', secondCol: '#694d32'
      };
    }
    if (id === 'dc_com_iron') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '⚒️ Кованое ржавое железо', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#505459', faceAccent: '#7e838a', edgeHex: '#8c6954', inkHex: '#1c1816',
        inkStroke: 'rgba(205,210,218,0.36)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.52, roughness: 0.56, clearcoat: 0.06,
        pattern: 'rusted_iron', fontStyle: 'gothic', particleCol: '#a35128', secondCol: '#858b94'
      };
    }
    if (id === 'dc_com_bone') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🦴 Состаренная резная кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#b8a17d', faceAccent: '#e2d1b2', edgeHex: '#eadbc0', inkHex: '#382311',
        inkStroke: 'rgba(248,236,214,0.45)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.56, clearcoat: 0.16,
        pattern: 'carved_bone', fontStyle: 'serif', particleCol: '#e2d1b2', secondCol: '#b8a17d'
      };
    }
    if (id === 'dc_com_wood_cube') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'carved_wood',
        elemTitle: '🪵 Медовый дубовый куб с выжженным узором', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#784e28', faceAccent: '#b07c48', edgeHex: '#5e391b', inkHex: '#261206',
        inkStroke: 'rgba(235,190,132,0.42)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.62, clearcoat: 0.16,
        pattern: 'oak_timber', fontStyle: 'serif', particleCol: '#b07c48', secondCol: '#5e391b'
      };
    }
    if (id === 'dc_com_slate') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🪨 Слоистый холодный сланец', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#484e57', faceAccent: '#767e8a', edgeHex: '#949ca8', inkHex: '#181c22',
        inkStroke: 'rgba(210,220,232,0.38)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.08, roughness: 0.78, clearcoat: 0.06,
        pattern: 'layered_slate', fontStyle: 'serif', particleCol: '#949ca8', secondCol: '#484e57'
      };
    }
    if (id === 'dc_com_terracotta') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🏺 Обожжённая рыжая терракотовая глина', sfxMat: 'stone', matWeight: 'medium',
        baseHex: '#914927', faceAccent: '#cc7b4e', edgeHex: '#db8f63', inkHex: '#331508',
        inkStroke: 'rgba(245,198,162,0.42)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.02, roughness: 0.88, clearcoat: 0.03,
        pattern: 'terracotta_clay', fontStyle: 'serif', particleCol: '#cc7b4e', secondCol: '#914927'
      };
    }
    if (id === 'dc_com_ivory') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🦴 Гладкая полированная слоновая кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#d4c5ab', faceAccent: '#f4ede0', edgeHex: '#e6d8be', inkHex: '#593e1e',
        inkStroke: 'rgba(255,252,245,0.65)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.24, clearcoat: 0.56,
        pattern: 'polished_ivory', fontStyle: 'serif', particleCol: '#f4ede0', secondCol: '#c9b18a'
      };
    }
    if (id === 'dc_com_rustrock') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🥉 Кованый медный самородок', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#7a4024', faceAccent: '#bd724a', edgeHex: '#de9a70', inkHex: '#261006',
        inkStroke: 'rgba(248,196,158,0.46)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.46, roughness: 0.44, clearcoat: 0.16,
        pattern: 'copper_ore', fontStyle: 'rune', particleCol: '#de9a70', secondCol: '#7a4024'
      };
    }

    // ================================================================
    // 9 СКИНОВ UNCOMMON — ВИЗУАЛЬНО СВЕРЕНЫ ПО СКРИНУ НЕОБЫЧНЫХ (1-в-1)
    // ================================================================
    if (id === 'dc_unc_jade') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines', edgeStyle: 'metal_rim',
        elemTitle: '🌿 Лесной нефрит в античной бронзе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#2b4027', faceAccent: '#4f7048', edgeHex: '#b8945e', inkHex: '#efe0b4',
        inkStroke: 'rgba(18,32,16,0.75)',
        emissiveHex: '#5a824e', emissiveInt: 0.08, metalness: 0.12, roughness: 0.22, clearcoat: 0.70,
        pattern: 'imperial_jade', fontStyle: 'serif', particleCol: '#6e9c62', secondCol: '#b8945e'
      };
    }
    if (id === 'dc_unc_copper') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'metal_rim',
        elemTitle: '🪙 Патинированная медь (мятный окисел + медный край)', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#4b705c', faceAccent: '#7ca68c', edgeHex: '#a87248', inkHex: '#2b1b10',
        inkStroke: 'rgba(195,232,208,0.48)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.26, roughness: 0.46, clearcoat: 0.14,
        bevelMetal: 0.68, bevelRough: 0.34,
        pattern: 'patina_copper', fontStyle: 'serif', particleCol: '#7ca68c', secondCol: '#b87c4e'
      };
    }
    if (id === 'dc_unc_obsidian') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '🌑 Глянцевый чёрный вулканический обсидиан', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#121418', faceAccent: '#282c36', edgeHex: '#454b59', inkHex: '#cfd8e6',
        inkStroke: 'rgba(0,0,0,0.85)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.16, roughness: 0.10, clearcoat: 0.92,
        pattern: 'volcanic_obsidian', fontStyle: 'gothic', particleCol: '#788496', secondCol: '#383e4a'
      };
    }
    if (id === 'dc_unc_leather') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'metal_rim',
        elemTitle: '🥾 Прошитая седельная кожа и резной рог', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#4a2918', faceAccent: '#7d4d32', edgeHex: '#c9b08e', inkHex: '#f5e6cc',
        inkStroke: 'rgba(32,14,6,0.80)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.72, clearcoat: 0.12,
        pattern: 'stitched_leather', fontStyle: 'serif', particleCol: '#c9b08e', secondCol: '#7d4d32'
      };
    }
    if (id === 'dc_unc_patina_cube') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'metal_rim',
        elemTitle: '🌿 Изумрудный куб патины в медной оправе с клёпками', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#35664e', faceAccent: '#5fa17f', edgeHex: '#c4834b', inkHex: '#f0b878',
        inkStroke: 'rgba(20,42,30,0.82)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.28, roughness: 0.44, clearcoat: 0.16,
        bevelMetal: 0.74, bevelRough: 0.30,
        pattern: 'heavy_patina', fontStyle: 'serif', particleCol: '#5fa17f', secondCol: '#c4834b'
      };
    }
    if (id === 'dc_unc_slate_bronze') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'metal_rim',
        elemTitle: '🪨 Угольный сланец в античной бронзовой оправе', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#24272e', faceAccent: '#424752', edgeHex: '#a38054', inkHex: '#d9b98c',
        inkStroke: 'rgba(12,14,18,0.82)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.16, roughness: 0.62, clearcoat: 0.14,
        bevelMetal: 0.68, bevelRough: 0.34,
        pattern: 'slate_bronze', fontStyle: 'gothic', particleCol: '#a38054', secondCol: '#424752'
      };
    }
    if (id === 'dc_unc_bone_rune') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'carved_wood',
        elemTitle: '🦴 Светлая руническая кость с тёмной резной каймой', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#c4af90', faceAccent: '#f0e4d0', edgeHex: '#6e4c30', inkHex: '#2b160a',
        inkStroke: 'rgba(255,248,235,0.55)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.44, clearcoat: 0.22,
        pattern: 'rune_bone', fontStyle: 'rune', particleCol: '#f0e4d0', secondCol: '#6e4c30'
      };
    }
    if (id === 'dc_unc_brass') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
        elemTitle: '⚙️ Полированная золотистая старинная латунь', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#8a6828', faceAccent: '#d1a854', edgeHex: '#ebd088', inkHex: '#2b1b06',
        inkStroke: 'rgba(248,225,165,0.48)',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.56, roughness: 0.30, clearcoat: 0.30,
        pattern: 'aged_brass', fontStyle: 'steampunk', particleCol: '#ebd088', secondCol: '#b38939'
      };
    }
    if (id === 'dc_unc_teal_jade') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines', edgeStyle: 'monolithic',
        elemTitle: '🌿 Узорчатый бирюзово-изумрудный малахит', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#123d3a', faceAccent: '#2b7068', edgeHex: '#5ca89c', inkHex: '#daf7ef',
        inkStroke: 'rgba(8,32,28,0.82)',
        emissiveHex: '#2b7a6e', emissiveInt: 0.10, metalness: 0.10, roughness: 0.18, clearcoat: 0.78,
        pattern: 'banded_malachite', fontStyle: 'serif', particleCol: '#5ca89c', secondCol: '#2b7068'
      };
    }

    // ================================================================
    // 9 СКИНОВ RARE — ПОЛНАЯ РУЧНАЯ ПРОРАБОТКА 1-в-1 ПО ОБЛОЖКАМ + ЛОГИЧНАЯ ФИЗИКА МАТЕРИАЛОВ
    // • Прозрачность ТОЛЬКО там, где она логична (лёд, стекло, кристаллы) — через толстую 3D-оболочку!
    // • Металл и тёмный камень (Механизм, Стимпанк, Полуночный Сапфир) — 100% ПЛОТНЫЕ НЕПРОЗРАЧНЫЕ!
    // ================================================================
    if (id === 'dc_rar_sapphire') {
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring', edgeStyle: 'filigree',
        tierFx: 'rare', rollTrail: 'glint', mistType: 'none',
        glassDepth: 0.91, innerCoreCol: '#081742', innerCoreEm: '#1d4ed8', innerCoreEmInt: 0.46,
        elemTitle: '💎 Сапфировая филигрань: глубокий королевский сапфир с градиентом в рельефном серебре', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#091945', faceAccent: '#255cc4', edgeHex: '#d8e6f5', inkHex: '#f5f9ff',
        inkStroke: 'rgba(6,16,48,0.95)',
        emissiveHex: '#3b82f6', emissiveInt: 0.28, metalness: 0.05, roughness: 0.10, clearcoat: 1.0,
        bevelMetal: 0.90, bevelRough: 0.16,
        pattern: 'sapphire_filigree', fontStyle: 'serif', particleCol: '#60a5fa', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_rar_ice') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime', edgeStyle: 'monolithic',
        tierFx: 'rare', rollTrail: 'frost', mistType: 'frost', mistCol: '#dff6ff',
        glassDepth: 0.80, innerCoreCol: '#1f5e85', innerCoreEm: '#38bdf8', innerCoreEmInt: 0.36,
        elemTitle: '❄️ Ледниковый кристалл: глянцевый прозрачный лёд с бело-голубым градиентом и трещинами', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1f5e85', faceAccent: '#90daf7', edgeHex: '#def7ff', inkHex: '#ffffff',
        inkStroke: 'rgba(12,62,96,0.92)',
        emissiveHex: '#52c8f5', emissiveInt: 0.20, metalness: 0.04, roughness: 0.08, clearcoat: 1.0,
        bevelMetal: 0.05, bevelRough: 0.10,
        pattern: 'glacial_ice', fontStyle: 'serif', particleCol: '#a6e6ff', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_rar_clockwork') {
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint', edgeStyle: 'metal_rim',
        tierFx: 'rare', rollTrail: 'steam', mistType: 'steam', mistCol: '#f2e8d5',
        // 100% плотный металл, никакой прозрачности!
        elemTitle: '⚙️ Паровой механизм: кованая латунь, шестерни, винты и облачка пара', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#291709', faceAccent: '#54381e', edgeHex: '#cfa563', inkHex: '#fff0c7',
        inkStroke: 'rgba(28,14,4,0.94)',
        emissiveHex: '#a37126', emissiveInt: 0.06, metalness: 0.72, roughness: 0.32, clearcoat: 0.24,
        bevelMetal: 0.88, bevelRough: 0.24,
        pattern: 'clockwork_gears', fontStyle: 'steampunk', particleCol: '#f0c97a', secondCol: '#fff3d6'
      };
    }
    if (id === 'dc_rar_seaglass') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'water_ripple', edgeStyle: 'monolithic',
        tierFx: 'rare', rollTrail: 'aqua', mistType: 'aqua', mistCol: '#a8f5e8',
        glassDepth: 0.86, innerCoreCol: '#0d5452', innerCoreEm: '#14b8a6', innerCoreEmInt: 0.32,
        elemTitle: '🌊 Морское стекло: матово-бархатистый градиент морской пены и лазурно-изумрудной волны', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#0d5452', faceAccent: '#42ccbc', edgeHex: '#9af0e4', inkHex: '#ebfffb',
        inkStroke: 'rgba(6,52,50,0.92)',
        emissiveHex: '#2dd4bf', emissiveInt: 0.16, metalness: 0.02, roughness: 0.48, clearcoat: 0.28,
        bevelMetal: 0.02, bevelRough: 0.46,
        pattern: 'frosted_seaglass', fontStyle: 'serif', particleCol: '#5eead4', secondCol: '#ccfbf1'
      };
    }
    if (id === 'dc_rar_frost_rune') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'nordic_rune_ring', edgeStyle: 'glow_rim',
        tierFx: 'rare', rollTrail: 'frost', mistType: 'frost', mistCol: '#b8f0ff',
        glassDepth: 0.94, innerCoreCol: '#244b66', innerCoreEm: '#00d8ff', innerCoreEmInt: 0.44,
        elemTitle: '❄️ Северные руны льда: матовый заиндевелый камень-лёд с яркими скандинавскими рунами', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#284d69', faceAccent: '#9bcce0', edgeHex: '#5fa4c7', inkHex: '#08253b',
        inkStroke: 'rgba(120,238,255,0.95)',
        emissiveHex: '#00e5ff', emissiveInt: 0.44, metalness: 0.06, roughness: 0.44, clearcoat: 0.24,
        bevelMetal: 0.08, bevelRough: 0.38,
        pattern: 'frost_runes', fontStyle: 'rune', particleCol: '#00e5ff', secondCol: '#e0f8ff'
      };
    }
    if (id === 'dc_rar_steampunk_cube') {
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint', edgeStyle: 'metal_rim',
        tierFx: 'rare', rollTrail: 'steam', mistType: 'steam', mistCol: '#cde8d8',
        // 100% плотная бронза + окисленная зелёная патина, никакой прозрачности!
        elemTitle: '⚙️ Куб стимпанка: античная бронзовая броня, клёпки и патинированные изумрудные панели', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#234232', faceAccent: '#467a5c', edgeHex: '#cca054', inkHex: '#fae4a8',
        inkStroke: 'rgba(18,34,24,0.94)',
        emissiveHex: '#3fa370', emissiveInt: 0.14, metalness: 0.18, roughness: 0.46, clearcoat: 0.22,
        bevelMetal: 0.88, bevelRough: 0.24,
        pattern: 'steampunk_aether', fontStyle: 'steampunk', particleCol: '#6ee7b7', secondCol: '#e8c170'
      };
    }
    if (id === 'dc_rar_amethyst_cryst') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring', edgeStyle: 'monolithic',
        tierFx: 'rare', rollTrail: 'glint', mistType: 'none',
        glassDepth: 0.84, innerCoreCol: '#240845', innerCoreEm: '#a855f7', innerCoreEmInt: 0.48,
        elemTitle: '🔮 Кристалл аметиста: сиренево-фиолетовый градиент натурального самоцвета с пурпурным огнём', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#280a4a', faceAccent: '#b064eb', edgeHex: '#e6cffc', inkHex: '#fdf7ff',
        inkStroke: 'rgba(28,6,54,0.95)',
        emissiveHex: '#c084fc', emissiveInt: 0.28, metalness: 0.05, roughness: 0.08, clearcoat: 1.0,
        bevelMetal: 0.08, bevelRough: 0.12,
        pattern: 'amethyst_facets', fontStyle: 'astral', particleCol: '#d8b4fe', secondCol: '#f5d0fe'
      };
    }
    if (id === 'dc_rar_aqua_filigree') {
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring', edgeStyle: 'filigree',
        tierFx: 'rare', rollTrail: 'glint', mistType: 'none',
        glassDepth: 0.89, innerCoreCol: '#295b63', innerCoreEm: '#22d3ee', innerCoreEmInt: 0.30,
        elemTitle: '🌊 Аквамариновый узор: светлый аквамарин с ажурной платиново-белой филигранью', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#366870', faceAccent: '#6fb3b8', edgeHex: '#d8eff0', inkHex: '#f2ffff',
        inkStroke: 'rgba(14,54,60,0.90)',
        emissiveHex: '#38d9e8', emissiveInt: 0.18, metalness: 0.06, roughness: 0.14, clearcoat: 0.95,
        bevelMetal: 0.82, bevelRough: 0.20,
        pattern: 'aqua_filigree', fontStyle: 'serif', particleCol: '#8cebf0', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_rar_midnight_saph') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'silver_oct_seal', edgeStyle: 'metal_rim',
        tierFx: 'rare', rollTrail: 'glint', mistType: 'none',
        // 100% плотный полированный тёмный сапфир в серебре, никакой прозрачности!
        elemTitle: '🌌 Полуночный сапфир: глубокий тёмно-синий камень в шлифованном серебре', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#151c29', faceAccent: '#303c54', edgeHex: '#bfc8d6', inkHex: '#f0f5fc',
        inkStroke: 'rgba(8,12,20,0.94)',
        emissiveHex: '#3b5998', emissiveInt: 0.12, metalness: 0.14, roughness: 0.16, clearcoat: 0.88,
        bevelMetal: 0.88, bevelRough: 0.22,
        pattern: 'midnight_sapphire', fontStyle: 'serif', particleCol: '#a5bfe0', secondCol: '#eef4fc'
      };
    }

    // ================================================================
    // 9 СКИНОВ EPIC — ЭТАП 5.5: AAA 3D-РЕЛИКВИИ + GLSL-ПОЛЯ + СКУЛЬПТУРНЫЙ 3D-ОБВЕС 1-в-1 ПО СКРИНУ
    // • Прозрачность ТОЛЬКО у кристаллов/плазмы/самоцветов (5 из 9);
    //   Бездна, Терновник, Проклятый Изумруд и Лесной Рунный Камень — 100% ПЛОТНЫЕ!
    // • У каждого Эпика: уникальное анимированное GLSL-поле на бархате + объёмные 3D-эффекты вокруг куба!
    // ================================================================
    if (id === 'dc_epi_amethyst') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'arcane_amethyst_seal', edgeStyle: 'filigree',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#c95de0',
        epicFieldStyle: 0, epicColA: '#f094eb', epicColB: '#7a19a6', epicColC: '#f5c78e',
        epic3dRig: 'amethyst_shards', live3dFx: 'arcane_orbit',
        glassDepth: 0.88, innerCoreCol: '#240538', innerCoreEm: '#9b24ba', innerCoreEmInt: 0.50,
        elemTitle: '🔮 Тайный аметист: глубокий пурпурно-фиолетовый кристалл с затемнением и филигранью', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1b042b', faceAccent: '#a834bd', edgeHex: '#e8b384', inkHex: '#fff6eb',
        inkStroke: 'rgba(26,4,40,0.96)',
        emissiveHex: '#c03ae0', emissiveInt: 0.34, metalness: 0.05, roughness: 0.06, clearcoat: 1.0,
        bevelMetal: 0.92, bevelRough: 0.15,
        pattern: 'epic_amethyst', fontStyle: 'astral', particleCol: '#e882f5', secondCol: '#f5c78e'
      };
    }
    if (id === 'dc_epi_storm') {
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'storm_tempest_seal', edgeStyle: 'metal_rim',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'frost', mistCol: '#8ec2e6',
        epicFieldStyle: 1, epicColA: '#bae6fd', epicColB: '#3b82f6', epicColC: '#172554',
        epic3dRig: 'storm_armor', live3dFx: 'lightning_arcs',
        glassDepth: 0.90, innerCoreCol: '#1b314f', innerCoreEm: '#52b8ff', innerCoreEmInt: 0.48,
        elemTitle: '⚡ Грозовая молния: штормовой кристалл в кованой стали + объёмные цепные 3D-молнии', sfxMat: 'storm', matWeight: 'heavy',
        baseHex: '#1c2f4a', faceAccent: '#638db8', edgeHex: '#b8cde0', inkHex: '#f2faff',
        inkStroke: 'rgba(10,20,40,0.96)',
        emissiveHex: '#60c2ff', emissiveInt: 0.42, metalness: 0.16, roughness: 0.16, clearcoat: 0.86,
        bevelMetal: 0.92, bevelRough: 0.22,
        pattern: 'epic_storm', fontStyle: 'rune', particleCol: '#93d8ff', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_epi_lightning') {
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'plasma_nova_seal', edgeStyle: 'glow_rim',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'frost', mistCol: '#9ef8ff',
        epicFieldStyle: 4, epicColA: '#ffffff', epicColB: '#38f2ff', epicColC: '#0e7490',
        epic3dRig: 'plasma_sphere', live3dFx: 'plasma_arcs',
        glassDepth: 0.82, innerCoreCol: '#165873', innerCoreEm: '#2eeeff', innerCoreEmInt: 0.65,
        elemTitle: '⚡ Сфера шторма: плазменная 3D-оболочка + ледяные шипы и шквал разрядов', sfxMat: 'storm', matWeight: 'medium',
        baseHex: '#19546e', faceAccent: '#72e6fa', edgeHex: '#c7fcff', inkHex: '#ffffff',
        inkStroke: 'rgba(8,52,74,0.95)',
        emissiveHex: '#38f2ff', emissiveInt: 0.50, metalness: 0.04, roughness: 0.08, clearcoat: 1.0,
        bevelMetal: 0.08, bevelRough: 0.12,
        pattern: 'epic_lightning', fontStyle: 'rune', particleCol: '#67f5ff', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_epi_void') {
      return {
        element: 'void', inspectFx: 'singularity_rift', impactDecal: 'abyss_vortex_seal', edgeStyle: 'glow_rim',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#38c7b2',
        epicFieldStyle: 2, epicColA: '#3ee8c8', epicColB: '#8b2ee0', epicColC: '#091f1c',
        epic3dRig: 'void_ribbons', live3dFx: 'void_vortex',
        // 100% ПЛОТНЫЙ глянцевый кристалл-обсидиан Бездны (фиолетово-тёмно-зелёный градиент!)
        elemTitle: '🌀 Некротическая Бездна: глянцевый фиолетово-изумрудный градиент + ленты Бездны', sfxMat: 'arcane', matWeight: 'heavy',
        baseHex: '#081c1a', faceAccent: '#4c227a', edgeHex: '#46d9c4', inkHex: '#ebd4ff',
        inkStroke: 'rgba(10,6,24,0.96)',
        emissiveHex: '#9d4edd', emissiveInt: 0.42, metalness: 0.14, roughness: 0.09, clearcoat: 0.96,
        bevelMetal: 0.68, bevelRough: 0.14,
        pattern: 'epic_void', fontStyle: 'rune', particleCol: '#3ee8c8', secondCol: '#c084fc'
      };
    }
    if (id === 'dc_epi_bramble') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'bramble_bloom_seal', edgeStyle: 'monolithic',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#48c760',
        epicFieldStyle: 3, epicColA: '#72eb60', epicColB: '#168a32', epicColC: '#07240d',
        epic3dRig: 'bramble_vines', live3dFx: 'nature_spores',
        // 100% ПЛОТНЫЙ глянцевый изумруд в лакированных коричневых шипастых ветвях!
        elemTitle: '🌿 Живой терновник: глянцевый глубокий изумруд в коричневых шипастых ветвях', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#07210d', faceAccent: '#257d32', edgeHex: '#5c381c', inkHex: '#e6ffd6',
        inkStroke: 'rgba(6,24,10,0.96)',
        emissiveHex: '#38c74a', emissiveInt: 0.32, metalness: 0.06, roughness: 0.11, clearcoat: 0.95,
        bevelMetal: 0.10, bevelRough: 0.26,
        pattern: 'epic_bramble', fontStyle: 'rune', particleCol: '#5ee872', secondCol: '#b8f596'
      };
    }
    if (id === 'dc_epi_forest_rune') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'druid_rune_seal', edgeStyle: 'monolithic',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'none',
        epicFieldStyle: 6, epicColA: '#ffe566', epicColB: '#2d7a24', epicColC: '#0c1f0a',
        epic3dRig: 'druid_sanctum', live3dFx: 'druid_fireflies',
        // 100% ПЛОТНЫЙ полированный тёмно-лесной камень с коричневыми корнями и золотыми рунами друидов!
        elemTitle: '🌲 Лесной рунный камень: полированный лесной камень с корнями и золотыми рунами', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#0c1f0b', faceAccent: '#366b24', edgeHex: '#52341a', inkHex: '#ffec80',
        inkStroke: 'rgba(14,26,6,0.96)',
        emissiveHex: '#ffcf38', emissiveInt: 0.44, metalness: 0.08, roughness: 0.16, clearcoat: 0.88,
        bevelMetal: 0.12, bevelRough: 0.24,
        pattern: 'epic_forest_rune', fontStyle: 'rune', particleCol: '#ffe566', secondCol: '#6ee062'
      };
    }
    if (id === 'dc_epi_necrotic') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'necrotic_curse_seal', edgeStyle: 'metal_rim',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#38e878',
        epicFieldStyle: 5, epicColA: '#42ff82', epicColB: '#7c1fd9', epicColC: '#091f12',
        epic3dRig: 'necrotic_claws', live3dFx: 'necrotic_vortex',
        // 100% ПЛОТНЫЙ глянцевый тёмно-изумрудно-фиолетовый кристалл в проклятых когтях некромантии!
        elemTitle: '💀 Проклятый изумруд: глянцевый изумрудно-фиолетовый градиент в проклятых когтях', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#190729', faceAccent: '#1e7a44', edgeHex: '#6c34a6', inkHex: '#7cff96',
        inkStroke: 'rgba(6,18,10,0.96)',
        emissiveHex: '#2ef574', emissiveInt: 0.46, metalness: 0.10, roughness: 0.08, clearcoat: 0.98,
        bevelMetal: 0.84, bevelRough: 0.16,
        pattern: 'epic_necrotic', fontStyle: 'gothic', particleCol: '#42ff82', secondCol: '#a855f7'
      };
    }
    if (id === 'dc_epi_blood_ruby') {
      return {
        element: 'blood', inspectFx: 'blood_pulse', impactDecal: 'blood_ruby_seal', edgeStyle: 'filigree',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#b80a1c',
        epicFieldStyle: 7, epicColA: '#e01226', epicColB: '#6e030f', epicColC: '#d99338',
        epic3dRig: 'blood_ribbon', live3dFx: 'blood_pulse',
        glassDepth: 0.86, innerCoreCol: '#240105', innerCoreEm: '#9e0616', innerCoreEmInt: 0.58,
        elemTitle: '🩸 Кровавый рубин: глубокий бордово-кровавый градиент с тёмной кровью и пульсом', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1c0104', faceAccent: '#9e0a18', edgeHex: '#c98e3e', inkHex: '#ffede0',
        inkStroke: 'rgba(32,1,4,0.98)',
        emissiveHex: '#cc0c1c', emissiveInt: 0.38, metalness: 0.05, roughness: 0.05, clearcoat: 1.0,
        bevelMetal: 0.94, bevelRough: 0.14,
        pattern: 'epic_blood_ruby', fontStyle: 'gothic', particleCol: '#e01428', secondCol: '#e6a856'
      };
    }
    if (id === 'dc_epi_starlight') {
      return {
        element: 'cosmic', inspectFx: 'star_constellation', impactDecal: 'starlight_map_seal', edgeStyle: 'filigree',
        tierFx: 'epic', rollTrail: 'glint', mistType: 'mist', mistCol: '#7eb2fa',
        epicFieldStyle: 8, epicColA: '#e0f2fe', epicColB: '#3b82f6', epicColC: '#fef08a',
        epic3dRig: 'starlight_ring', live3dFx: 'starlight_orbit',
        glassDepth: 0.85, innerCoreCol: '#1b2b6b', innerCoreEm: '#60a5fa', innerCoreEmInt: 0.54,
        elemTitle: '✨ Звёздное сияние: галактический кристалл + 3D-орбита сияния и парящие звёзды', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#1b2861', faceAccent: '#5e84d6', edgeHex: '#dce8f7', inkHex: '#ffffff',
        inkStroke: 'rgba(12,18,54,0.96)',
        emissiveHex: '#7cc0ff', emissiveInt: 0.38, metalness: 0.05, roughness: 0.08, clearcoat: 1.0,
        bevelMetal: 0.92, bevelRough: 0.15,
        pattern: 'epic_starlight', fontStyle: 'astral', particleCol: '#cceeff', secondCol: '#fef08a'
      };
    }

    // ================================================================
    // 9 СКИНОВ LEGENDARY — ЭТАПЫ 7–8 ФИНАЛ (v14.0):
    // • 0% повторения эффектов: у КАЖДОГО из 9 Легендарных — уникальная 3D-скульптура, текстура, GLSL и частицы!
    // • 3 КРЫЛАТЫХ Легендарных (Серафим, Ангельский Свет, Феникс) РЕАЛЬНО ВЗЛЕТАЮТ в воздух при показе результата
    //   и парят над столом с раскрытыми бьющимися 3D-крыльями! (Огненная Руна слегка левитирует в астролябии!)
    // • 0% матовости: зеркальный лак (clearcoat 1.0, clearcoatRough 0.02–0.04) + ювелирный HDRI (envMapInt 2.0–2.45)!
    // ================================================================
    if (id === 'dc_leg_dragon_magma') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch', edgeStyle: 'metal_rim',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#ff7018',
        legendFieldStyle: 0, legendScorch: true, legendBurstKind: 'lava_bombs',
        epicColA: '#fff099', epicColB: '#ff5e0a', epicColC: '#5e1404',
        legend3dRig: 'dragon_magma', live3dFx: 'legend_fire', dieEmPulse: 'lava',
        envMapInt: 2.15, clearcoatRough: 0.03, bevelClearcoat: 1.0, bevelEmInt: 0.36,
        elemTitle: '🌋 Драконья Магма: вулканический кратер, 3D-скалы кальдеры + 3 фонтана кипящей лавы', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: '#330c05', faceAccent: '#a84414', edgeHex: '#e6943a', inkHex: '#fff8d4',
        inkStroke: 'rgba(40,6,2,0.98)',
        emissiveHex: '#ff6a10', emissiveInt: 0.72, metalness: 0.14, roughness: 0.05, clearcoat: 1.0,
        bevelMetal: 0.90, bevelRough: 0.10,
        pattern: 'leg_dragon_magma', fontStyle: 'rune', particleCol: '#ff841c', secondCol: '#ffef96'
      };
    }
    if (id === 'dc_leg_hellfire') {
      return {
        element: 'hellfire', inspectFx: 'pentagram_fire', impactDecal: 'pentagram_fire', edgeStyle: 'glow_rim',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#ef3814',
        legendFieldStyle: 2, legendScorch: true, legendBurstKind: 'hell_embers',
        epicColA: '#ffe570', epicColB: '#ff260a', epicColC: '#420504',
        legend3dRig: 'hellfire_horns', live3dFx: 'legend_fire', dieEmPulse: 'lava',
        envMapInt: 2.05, clearcoatRough: 0.03, bevelClearcoat: 1.0, bevelEmInt: 0.48,
        elemTitle: '🔥 Адское Пламя: 5 раскалённых 3D-цепей Ада, 4 рога и Пентаграмма с 5 кострами в вершинах', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: '#180808', faceAccent: '#54241e', edgeHex: '#ff4214', inkHex: '#ffeb85',
        inkStroke: 'rgba(18,3,3,0.98)',
        emissiveHex: '#ff340e', emissiveInt: 0.78, metalness: 0.18, roughness: 0.06, clearcoat: 1.0,
        bevelMetal: 0.78, bevelRough: 0.10,
        pattern: 'leg_hellfire', fontStyle: 'gothic', particleCol: '#ff4818', secondCol: '#ffe870'
      };
    }
    if (id === 'dc_leg_dwarven') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch', edgeStyle: 'metal_rim',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'steam', mistCol: '#ffb85c',
        legendFieldStyle: 3, legendScorch: true, legendBurstKind: 'anvil_sparks',
        epicColA: '#fff099', epicColB: '#e86814', epicColC: '#4f1e06',
        legend3dRig: 'dwarven_forge', live3dFx: 'legend_fire', dieEmPulse: 'forge',
        envMapInt: 2.40, clearcoatRough: 0.04, bevelClearcoat: 1.0, bevelEmInt: 0.28,
        elemTitle: '⚒️ Кузница Дварфов: 4 бьющих 3D-молота кузни, бронзовые 3D-шестерни и веер искр наковальни', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#4a200c', faceAccent: '#c46422', edgeHex: '#f0bd62', inkHex: '#fff7cc',
        inkStroke: 'rgba(38,14,4,0.98)',
        emissiveHex: '#ff841e', emissiveInt: 0.56, metalness: 0.72, roughness: 0.10, clearcoat: 0.96,
        bevelMetal: 0.96, bevelRough: 0.10,
        pattern: 'leg_dwarven', fontStyle: 'rune', particleCol: '#ffc252', secondCol: '#ff6e14'
      };
    }
    if (id === 'dc_leg_forge_rune') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch', edgeStyle: 'filigree',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'none',
        legendFieldStyle: 6, legendScorch: true, legendBurstKind: 'rune_glyphs',
        takeoffLift: 0.56, takeoffMode: 'rune_hover',
        epicColA: '#fff4b8', epicColB: '#e87818', epicColC: '#421a06',
        legend3dRig: 'forge_astrolabe', live3dFx: 'legend_orbit', dieEmPulse: 'forge',
        envMapInt: 2.30, clearcoatRough: 0.03, bevelClearcoat: 1.0, bevelEmInt: 0.34,
        elemTitle: '🔥 Огненная Руна: левитация в 3-осевой золотой 3D-астролябии + 6 рунических скрижалей Футарка', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#331708', faceAccent: '#8a522a', edgeHex: '#fae096', inkHex: '#fff8d4',
        inkStroke: 'rgba(32,12,3,0.98)',
        emissiveHex: '#ffb238', emissiveInt: 0.68, metalness: 0.28, roughness: 0.05, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08,
        pattern: 'leg_forge_rune', fontStyle: 'rune', particleCol: '#ffd878', secondCol: '#ff7e1c'
      };
    }
    if (id === 'dc_leg_demon_cube') {
      return {
        element: 'hellfire', inspectFx: 'pentagram_fire', impactDecal: 'pentagram_fire', edgeStyle: 'metal_rim',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#a61414',
        legendFieldStyle: 5, legendScorch: true, legendBurstKind: 'abyss_cubes',
        epicColA: '#ff7038', epicColB: '#b81414', epicColC: '#1a0406',
        legend3dRig: 'demon_overlord', live3dFx: 'legend_fire', dieEmPulse: 'lava',
        envMapInt: 2.25, clearcoatRough: 0.04, bevelClearcoat: 1.0, bevelEmInt: 0.42,
        elemTitle: '😈 Куб Повелителя Бездны: раскрывающийся железный Саркофаг-Реликварий, двойной квадратный замок и бездонная шахта Бездны', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#240f0c', faceAccent: '#6b3328', edgeHex: '#a36e60', inkHex: '#ffbe54',
        inkStroke: 'rgba(18,5,4,0.98)',
        emissiveHex: '#ff4812', emissiveInt: 0.72, metalness: 0.66, roughness: 0.09, clearcoat: 0.98,
        bevelMetal: 0.94, bevelRough: 0.12,
        pattern: 'leg_demon_cube', fontStyle: 'gothic', particleCol: '#ff4a24', secondCol: '#a8121c'
      };
    }
    if (id === 'dc_leg_seraph') {
      return {
        element: 'seraph', inspectFx: 'seraph_wings', impactDecal: 'wings_gold', edgeStyle: 'filigree',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#fff4ba',
        legendFieldStyle: 4, legendScorch: false, legendBurstKind: 'seraph_feathers',
        takeoffLift: 1.18, takeoffMode: 'seraph_ascend',
        epicColA: '#ffffff', epicColB: '#fae078', epicColC: '#c48426',
        legend3dRig: 'seraph_six_wings', live3dFx: 'legend_light', dieEmPulse: 'holy',
        envMapInt: 2.45, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.36,
        elemTitle: '🕊️ Крылья Серафима: взлетает в воздух! 6 резных золотых 3D-крыльев + кольца Офанимов с очами', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#9c621c', faceAccent: '#f2ca66', edgeHex: '#fff7c4', inkHex: '#ffffff',
        inkStroke: 'rgba(92,50,10,0.94)',
        emissiveHex: '#ffe278', emissiveInt: 0.52, metalness: 0.56, roughness: 0.05, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08,
        pattern: 'leg_seraph', fontStyle: 'serif', particleCol: '#fff6b8', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_leg_solar') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare', edgeStyle: 'filigree',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#ffe285',
        legendFieldStyle: 1, legendScorch: false, legendBurstKind: 'solar_feathers',
        takeoffLift: 1.05, takeoffMode: 'solar_flare',
        epicColA: '#fffce0', epicColB: '#ffbe38', epicColC: '#e8681c',
        legend3dRig: 'angel_solar', live3dFx: 'legend_light', dieEmPulse: 'holy',
        glassDepth: 0.86, innerCoreCol: '#d96214', innerCoreEm: '#ffc947', innerCoreEmInt: 0.85,
        envMapInt: 2.25, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.38,
        elemTitle: '☀️ Ангельский Свет: взлетает с солнечной короной! 2 крыла + 12-лучевой нимб + 6 Копий Рассвета', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#ba4c12', faceAccent: '#f8be56', edgeHex: '#fff09e', inkHex: '#ffffff',
        inkStroke: 'rgba(115,44,8,0.92)',
        emissiveHex: '#ffc842', emissiveInt: 0.58, metalness: 0.08, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08,
        pattern: 'leg_solar', fontStyle: 'serif', particleCol: '#ffe885', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_leg_phoenix') {
      return {
        element: 'phoenix', inspectFx: 'phoenix_wings', impactDecal: 'wings_fire', edgeStyle: 'filigree',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#ff5c14',
        legendFieldStyle: 7, legendScorch: true, legendBurstKind: 'phoenix_ash_feathers',
        takeoffLift: 1.15, takeoffMode: 'phoenix_rebirth',
        epicColA: '#fff080', epicColB: '#ff2e10', epicColC: '#5e080c',
        legend3dRig: 'phoenix_fire_wings', live3dFx: 'legend_fire', dieEmPulse: 'lava',
        glassDepth: 0.85, innerCoreCol: '#59080c', innerCoreEm: '#ff4810', innerCoreEmInt: 0.84,
        envMapInt: 2.30, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.38,
        elemTitle: '🔥 Крылья Феникса: взрыв возрождения из пепла и взлёт! Серповидные крылья огня + огненный хвост', sfxMat: 'fire', matWeight: 'medium',
        baseHex: '#570a0e', faceAccent: '#d62e1c', edgeHex: '#fae084', inkHex: '#fff9d6',
        inkStroke: 'rgba(52,5,8,0.96)',
        emissiveHex: '#ff5210', emissiveInt: 0.64, metalness: 0.06, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08,
        pattern: 'leg_phoenix', fontStyle: 'serif', particleCol: '#ff7a1c', secondCol: '#fff080'
      };
    }
    if (id === 'dc_leg_emerald_dragon') {
      return {
        element: 'jade_dragon', inspectFx: 'jade_dragon', impactDecal: 'jade_vortex', edgeStyle: 'filigree',
        tierFx: 'legendary', rollTrail: 'glint', mistType: 'mist', mistCol: '#5ef2d6',
        legendFieldStyle: 8, legendScorch: false, legendBurstKind: 'jade_scales',
        epicColA: '#a6ffe8', epicColB: '#1c8c7e', epicColC: '#e8dc9e',
        legend3dRig: 'jade_dragon_coil', live3dFx: 'legend_vortex', dieEmPulse: 'holy',
        glassDepth: 0.86, innerCoreCol: '#103b42', innerCoreEm: '#26d4b4', innerCoreEmInt: 0.68,
        envMapInt: 2.25, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.30,
        elemTitle: '🐉 Нефритовый Дракон: скульптурный Восточный Дракон с рогами и гривой, преследующий Жемчужину Ци', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#13303a', faceAccent: '#48998c', edgeHex: '#e6dbb0', inkHex: '#faffed',
        inkStroke: 'rgba(10,32,36,0.96)',
        emissiveHex: '#38e6c4', emissiveInt: 0.50, metalness: 0.06, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.94, bevelRough: 0.09,
        pattern: 'leg_emerald_dragon', fontStyle: 'rune', particleCol: '#64f5dc', secondCol: '#f2e8b2'
      };
    }

    // ================================================================
    // 10 СКИНОВ MYTHIC — ЭТАП 9: ЧАСТЬ 1 (КОСМОС И ВРЕМЯ — 5 УНИКАЛЬНЫХ МИФИКОВ v16.0!)
    // • GPU-параллакс космоса/времени/звёздного ядра ПРЯМО ВНУТРИ граней (MYTHIC_CORE_FRAG)
    // • Тёмная космическая подложка под ареной (0% пастельности, сверхсочный HDR-контраст!)
    // • Плавный S-вылет в центр лотка + 1:1 синхронная арена + уникальные 3D-скульптуры без повторов!
    // ================================================================
    if (id === 'dc_myt_astral_orbit') {
      return {
        element: 'cosmic', inspectFx: 'star_constellation', impactDecal: 'star_constellation', edgeStyle: 'filigree',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#7c5cff',
        mythicFieldStyle: 0, mythicDarkBase: true, mythicCoreStyle: 0, mythicBurstKind: 'astral_comets',
        takeoffLift: 1.06, takeoffMode: 'astral_ascend',
        epicColA: '#fff4c4', epicColB: '#7c4dff', epicColC: '#2563eb',
        mythic3dRig: 'mythic_astral_orbit', live3dFx: 'legend_orbit', dieEmPulse: 'holy',
        glassDepth: 0.79, envMapInt: 2.55, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.42,
        elemTitle: '🌌 Астральная Орбита: параллакс-космос внутри граней, 2 орбитальных кольца и 3 3D-планеты с кометой', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#0d0924', faceAccent: '#3c2b7a', edgeHex: '#e6d2a2', inkHex: '#fffcf0',
        inkStroke: 'rgba(10,6,34,0.98)',
        emissiveHex: '#9c78ff', emissiveInt: 0.56, metalness: 0.08, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08, iridescence: 0.45,
        pattern: 'myt_astral_orbit', fontStyle: 'astral', particleCol: '#ffd866', secondCol: '#8b5cf6'
      };
    }
    if (id === 'dc_myt_nebula') {
      return {
        element: 'cosmic', inspectFx: 'astral_nebula', impactDecal: 'star_constellation', edgeStyle: 'glow_rim',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#e838b5',
        mythicFieldStyle: 1, mythicDarkBase: true, mythicCoreStyle: 1, mythicBurstKind: 'nebula_supernova',
        takeoffLift: 1.00, takeoffMode: 'nebula_drift',
        epicColA: '#ff36b8', epicColB: '#2563eb', epicColC: '#7c3aed',
        mythic3dRig: 'mythic_nebula', live3dFx: 'legend_vortex', dieEmPulse: 'holy',
        glassDepth: 0.77, envMapInt: 2.50, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.46,
        elemTitle: '🌌 Космическая Туманность: живая 3D-спираль галактики, параллакс-туманность внутри граней и взрыв сверхновой', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#081038', faceAccent: '#35268a', edgeHex: '#b8d4ff', inkHex: '#ffffff',
        inkStroke: 'rgba(8,10,42,0.98)',
        emissiveHex: '#d946ef', emissiveInt: 0.58, metalness: 0.06, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.92, bevelRough: 0.09, iridescence: 0.55,
        pattern: 'myt_nebula', fontStyle: 'astral', particleCol: '#ff42c2', secondCol: '#38bdf8'
      };
    }
    if (id === 'dc_myt_chrono') {
      return {
        element: 'chrono', inspectFx: 'chrono_clock', impactDecal: 'chrono_dial', edgeStyle: 'filigree',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'frost', mistCol: '#00e5ff',
        mythicFieldStyle: 2, mythicDarkBase: true, mythicCoreStyle: 2, mythicBurstKind: 'chrono_shards',
        takeoffLift: 1.04, takeoffMode: 'chrono_suspend',
        epicColA: '#00f2ff', epicColB: '#0284c7', epicColC: '#fbbf24',
        mythic3dRig: 'mythic_chrono_sphere', live3dFx: 'legend_orbit', dieEmPulse: 'holy',
        glassDepth: 0.78, envMapInt: 2.55, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.44,
        elemTitle: '⏳ Хроно-Сфера Времени: 3D-сфера времени, пески песочных часов, живой GPU-циферблат со стрелками и стоп-тайм кристаллов', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#071d3d', faceAccent: '#1488b8', edgeHex: '#f0d484', inkHex: '#f0fdff',
        inkStroke: 'rgba(4,24,52,0.98)',
        emissiveHex: '#00e5ff', emissiveInt: 0.62, metalness: 0.08, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.08,
        pattern: 'myt_chrono', fontStyle: 'steampunk', particleCol: '#00eeff', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_astrolabe') {
      return {
        element: 'chrono', inspectFx: 'chrono_clock', impactDecal: 'chrono_dial', edgeStyle: 'metal_rim',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'none',
        mythicFieldStyle: 3, mythicDarkBase: true, mythicBurstKind: 'astrolabe_sparks',
        takeoffLift: 0.68, takeoffMode: 'astrolabe_hover',
        epicColA: '#ffd866', epicColB: '#0ea5a0', epicColC: '#9a6820',
        mythic3dRig: 'mythic_astrolabe', live3dFx: 'legend_orbit', dieEmPulse: 'forge',
        envMapInt: 2.55, clearcoatRough: 0.03, bevelClearcoat: 1.0, bevelEmInt: 0.34,
        elemTitle: '🧭 Астролябия Хрономанта: кованая бронзовая обсерватория, планисфера со стрелками компаса, 4 бирюзовые линзы и шестерни', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#122e2d', faceAccent: '#255c54', edgeHex: '#e6be6a', inkHex: '#fff4cc',
        inkStroke: 'rgba(18,12,4,0.98)',
        emissiveHex: '#2dd4bf', emissiveInt: 0.44, metalness: 0.42, roughness: 0.14, clearcoat: 0.96,
        bevelMetal: 0.96, bevelRough: 0.10,
        pattern: 'myt_astrolabe', fontStyle: 'steampunk', particleCol: '#ffd55e', secondCol: '#14e6d2'
      };
    }
    if (id === 'dc_myt_starcore') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare', edgeStyle: 'filigree',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#ffae24',
        mythicFieldStyle: 4, mythicDarkBase: true, mythicCoreStyle: 4, mythicBurstKind: 'starcore_flares',
        takeoffLift: 1.12, takeoffMode: 'starcore_ascend',
        epicColA: '#fffce0', epicColB: '#ff9500', epicColC: '#b42309',
        mythic3dRig: 'mythic_starcore', live3dFx: 'legend_fire', dieEmPulse: 'lava',
        glassDepth: 0.78, envMapInt: 2.60, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.52,
        elemTitle: '🌟 Ядро Божественной Звезды: кипящая фотосфера внутри граней, 6 плазменных протуберанцев и 3 орбитальных мини-солнца', sfxMat: 'fire', matWeight: 'medium',
        baseHex: '#7a2c06', faceAccent: '#f5a623', edgeHex: '#ffe888', inkHex: '#ffffff',
        inkStroke: 'rgba(72,22,4,0.98)',
        emissiveHex: '#ffbe2e', emissiveInt: 0.74, metalness: 0.10, roughness: 0.03, clearcoat: 1.0,
        bevelMetal: 0.98, bevelRough: 0.07,
        pattern: 'myt_starcore', fontStyle: 'serif', particleCol: '#ffde59', secondCol: '#ff6b00'
      };
    }

    // ================================================================
    // 5 СКИНОВ MYTHIC — ЭТАП 10: ЧАСТЬ 2 (ПРИЗМА, ОПАЛ, НИМБ, ВЕЧНАЯ БЕЗДНА, СИНГУЛЯРНОСТЬ — v17.0!)
    // • Реальная иридесценция Fire-Opal + хроматическая дисперсия Призмы + Горизонт Событий Чёрной Дыры!
    // • 5 абсолютно неповторяющихся 3D-сцен, GPU-арен, параллакс-ядер и 3D-салютов (0% пастельности!)
    // ================================================================
    if (id === 'dc_myt_eldritch') {
      return {
        element: 'singularity', inspectFx: 'singularity_rift', impactDecal: 'void_vortex', edgeStyle: 'glow_rim',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#a855f7',
        mythicFieldStyle: 5, mythicDarkBase: true, mythicDarkTint: '#060214', mythicCoreStyle: 5, mythicBurstKind: 'eldritch_shards',
        takeoffLift: 1.02, takeoffMode: 'eldritch_rise',
        epicColA: '#e8b4ff', epicColB: '#8b2cf5', epicColC: '#00e5ff',
        mythic3dRig: 'mythic_eldritch_crystal', live3dFx: 'legend_vortex', dieEmPulse: 'holy',
        glassDepth: 0.78, envMapInt: 2.55, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.52,
        elemTitle: '🐙 Кристалл Вечной Бездны: 6 3D-шпилей кристаллов Бездны, 3 живых эфирных щупальца и разлом аметистовой пустоты', sfxMat: 'arcane', matWeight: 'heavy',
        baseHex: '#12062e', faceAccent: '#5822a8', edgeHex: '#d8b4fe', inkHex: '#faf5ff',
        inkStroke: 'rgba(14,4,36,0.98)',
        emissiveHex: '#b85cff', emissiveInt: 0.64, metalness: 0.12, roughness: 0.04, clearcoat: 1.0,
        bevelMetal: 0.88, bevelRough: 0.08, iridescence: 0.50,
        pattern: 'myt_eldritch', fontStyle: 'rune', particleCol: '#c084fc', secondCol: '#22d3ee'
      };
    }
    if (id === 'dc_myt_celestial_halo') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare', edgeStyle: 'filigree',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#fde68a',
        mythicFieldStyle: 6, mythicDarkBase: true, mythicDarkTint: '#140c02', mythicCoreStyle: 6, mythicBurstKind: 'celestial_rays',
        takeoffLift: 1.10, takeoffMode: 'halo_ascend',
        epicColA: '#ffffff', epicColB: '#f5cc58', epicColC: '#b87a14',
        mythic3dRig: 'mythic_celestial_halo', live3dFx: 'legend_light', dieEmPulse: 'holy',
        glassDepth: 0.80, envMapInt: 2.65, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.44,
        elemTitle: '☀️ Солнечный Нимб: двойная парящая золотая корона-нимб над кубом, соборный витраж-роза и 12 лучей небесного света', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#593c0e', faceAccent: '#e6c268', edgeHex: '#fff5c4', inkHex: '#ffffff',
        inkStroke: 'rgba(54,32,4,0.96)',
        emissiveHex: '#ffe27a', emissiveInt: 0.58, metalness: 0.28, roughness: 0.03, clearcoat: 1.0,
        bevelMetal: 0.98, bevelRough: 0.06, iridescence: 0.32,
        pattern: 'myt_celestial_halo', fontStyle: 'serif', particleCol: '#fef08a', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_myt_star_prism') {
      return {
        element: 'starprism', inspectFx: 'star_constellation', impactDecal: 'star_prism', edgeStyle: 'glow_rim',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'frost', mistCol: '#38bdf8',
        mythicFieldStyle: 7, mythicDarkBase: true, mythicDarkTint: '#030616', mythicCoreStyle: 7, mythicBurstKind: 'prism_refraction',
        takeoffLift: 1.05, takeoffMode: 'prism_ascend',
        epicColA: '#70f8ff', epicColB: '#4f46e5', epicColC: '#f43f8e',
        mythic3dRig: 'mythic_star_prism', live3dFx: 'legend_orbit', dieEmPulse: 'holy',
        glassDepth: 0.76, envMapInt: 2.65, clearcoatRough: 0.015, bevelClearcoat: 1.0, bevelEmInt: 0.48,
        elemTitle: '💎 Звёздная Призма: бриллиантовая дисперсия внутри граней, 6 спектральных 3D-кристаллов и 6 оптических лучей преломления', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#0a1036', faceAccent: '#3646a8', edgeHex: '#d8eeff', inkHex: '#ffffff',
        inkStroke: 'rgba(6,10,38,0.98)',
        emissiveHex: '#60b8ff', emissiveInt: 0.56, metalness: 0.10, roughness: 0.025, clearcoat: 1.0,
        bevelMetal: 0.96, bevelRough: 0.06, iridescence: 0.92,
        pattern: 'myt_star_prism', fontStyle: 'astral', particleCol: '#38bdf8', secondCol: '#f472b6'
      };
    }
    if (id === 'dc_myt_rainbow_opal') {
      return {
        element: 'opal', inspectFx: 'rainbow_prism', impactDecal: 'opal_burst', edgeStyle: 'filigree',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#ff4d94',
        mythicFieldStyle: 8, mythicDarkBase: true, mythicDarkTint: '#090516', mythicCoreStyle: 8, mythicBurstKind: 'opal_petals',
        takeoffLift: 1.08, takeoffMode: 'opal_float',
        epicColA: '#ff3898', epicColB: '#00f0d8', epicColC: '#ffd628',
        mythic3dRig: 'mythic_rainbow_opal', live3dFx: 'legend_orbit', dieEmPulse: 'holy',
        glassDepth: 0.77, envMapInt: 2.68, clearcoatRough: 0.015, bevelClearcoat: 1.0, bevelEmInt: 0.46,
        elemTitle: '🌈 Радужный Опал: живая огненная иридесценция под углом, 3 радужные 3D-ленты авроры и 7 парящих жемчужин-опалов', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1c1438', faceAccent: '#7a48c4', edgeHex: '#e8f4ff', inkHex: '#ffffff',
        inkStroke: 'rgba(18,8,40,0.98)',
        emissiveHex: '#e855c4', emissiveInt: 0.54, metalness: 0.08, roughness: 0.025, clearcoat: 1.0,
        bevelMetal: 0.94, bevelRough: 0.07, iridescence: 1.0, prism: true,
        pattern: 'myt_rainbow_opal', fontStyle: 'astral', particleCol: '#ff4d94', secondCol: '#00f0d8'
      };
    }
    if (id === 'dc_myt_void_cube') {
      return {
        element: 'singularity', inspectFx: 'singularity_rift', impactDecal: 'void_vortex', edgeStyle: 'glow_rim',
        tierFx: 'mythic', rollTrail: 'glint', mistType: 'mist', mistCol: '#8b2cf5',
        mythicFieldStyle: 9, mythicDarkBase: true, mythicDarkTint: '#020108', mythicCoreStyle: 9, mythicBurstKind: 'singularity_implosion',
        takeoffLift: 1.08, takeoffMode: 'singularity_warp',
        epicColA: '#ffffff', epicColB: '#9333ea', epicColC: '#d946ef',
        mythic3dRig: 'mythic_singularity', live3dFx: 'legend_vortex', dieEmPulse: 'holy',
        glassDepth: 0.80, envMapInt: 2.55, clearcoatRough: 0.02, bevelClearcoat: 1.0, bevelEmInt: 0.58,
        elemTitle: '🌀 Куб Сингулярности: Горизонт Событий внутри граней, релятивистский 3D-диск аккреции, гравитационная воронка и обратная имплозия', sfxMat: 'arcane', matWeight: 'heavy',
        baseHex: '#04020d', faceAccent: '#180c3d', edgeHex: '#b478ff', inkHex: '#f5eeff',
        inkStroke: 'rgba(2,1,10,0.99)',
        emissiveHex: '#9333ea', emissiveInt: 0.68, metalness: 0.16, roughness: 0.03, clearcoat: 1.0,
        bevelMetal: 0.90, bevelRough: 0.07, iridescence: 0.42,
        pattern: 'myt_void_cube', fontStyle: 'rune', particleCol: '#a855f7', secondCol: '#f0abfc'
      };
    }

    return {
      element: 'none', inspectFx: 'none', impactDecal: 'dust', edgeStyle: 'monolithic',
      elemTitle: '🪨 Резной камень', sfxMat: 'stone', matWeight: 'heavy',
      baseHex: '#635e56', faceAccent: '#8e887d', edgeHex: '#9c968b', inkHex: '#25211d',
      emissiveHex: '#000000', emissiveInt: 0, metalness: 0.05, roughness: 0.86, clearcoat: 0.04,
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
      0.918, { cols: 2, rows: 2, w: 1024, h: 1024 }
    );
    const d6 = DEFINE_POLY_DATA('d6',
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]],
      0.898, { cols: 3, rows: 2, w: 1536, h: 1024 }
    );
    const d8 = DEFINE_POLY_DATA('d8',
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
      [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]],
      0.924, { cols: 4, rows: 2, w: 1536, h: 768 }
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
    const d10 = DEFINE_POLY_DATA('d10', v10, f10, 0.924, { cols: 4, rows: 3, w: 1536, h: 1152 });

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
    const d20 = DEFINE_POLY_DATA('d20', v20Raw, f20Raw, 0.928, { cols: 5, rows: 4, w: 1600, h: 1280 });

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
    const d12 = DEFINE_POLY_DATA('d12', v12Raw, f12Raw, 0.926, { cols: 4, rows: 3, w: 1536, h: 1152 });

    return { 4: d4, 6: d6, 8: d8, 10: d10, 12: d12, 20: d20 };
  })();

  const GEOM_CACHE = {};

  // Аккуратное внутреннее преломляющее ядро ТОЧНО ПО ФОРМЕ КУБА (scale 0.87) —
  // используется ТОЛЬКО для физически прозрачных скинов (Лёд, Морское стекло, Кристалл Аметиста, Сапфир, Аквамарин).
  // Полностью исключает «призрачность» и убирает любые грубые каркасы/примитивы!
  function ATTACH_TIER_3D_DETAILS(THREE, mesh, geom, sidesKey, prof, dimmed) {
    const animParts = { core: null, coreShaderMat: null, tempMats: [] };
    if (dimmed) return animParts;
    if (typeof prof.mythicCoreStyle === 'number') {
      // МИФИЧЕСКОЕ ПАРАЛЛАКС-ЯДРО НА GPU: внутри граней реально видна глубина звёздного космоса / времени / фотосферы!
      const coreMat = CREATE_MYTHIC_CORE_MAT(THREE, prof.mythicCoreStyle);
      const coreMesh = new THREE.Mesh(geom, coreMat);
      coreMesh.scale.setScalar(0.885);
      coreMesh.renderOrder = 1;
      mesh.add(coreMesh);
      animParts.core = coreMesh;
      animParts.coreShaderMat = coreMat;
      animParts.tempMats.push(coreMat);
    } else if (typeof prof.glassDepth === 'number' && prof.glassDepth < 0.99) {
      const coreMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(prof.innerCoreCol || prof.baseHex),
        emissive: new THREE.Color(prof.innerCoreEm || prof.emissiveHex || '#000000'),
        emissiveIntensity: prof.innerCoreEmInt ?? 0.35,
        roughness: 0.26,
        metalness: 0.08,
        flatShading: true
      });
      const coreMesh = new THREE.Mesh(geom, coreMat);
      coreMesh.scale.setScalar(0.875);
      coreMesh.renderOrder = 1;
      mesh.add(coreMesh);
      animParts.core = coreMesh;
      animParts.tempMats.push(coreMat);
    }
    return animParts;
  }

  // ================================================================
  // 2.5. AAA GLSL-ДВИЖОК ЭПИЧЕСКИХ ЭФФЕКТОВ (ВОЛЮМЕТРИЧЕСКИЕ ПОЛЯ + 3D-ЛЕНТЫ + СКУЛЬПТУРНЫЙ ОБВЕС)
  // • 0 «набросочных» линий: все поля на бархате и ленты вокруг кубов считаются в реальном времени на GPU!
  // • Единая пара GLSL-шейдеров с uniform uStyle — 0 мс компиляция при смене любого из 9 Эпиков!
  // ================================================================
  const MICRO_SHADER_CACHE = {};
  function GET_MICRO_FRAG(cachePrefix, head, cases, tail, idx) {
    const k = Math.round(Number(idx) || 0);
    const ck = cachePrefix + '_' + k;
    if (MICRO_SHADER_CACHE[ck]) return MICRO_SHADER_CACHE[ck];
    const body = cases[k] !== undefined ? cases[k] : cases[0];
    const glsl = head + body + tail;
    MICRO_SHADER_CACHE[ck] = glsl;
    return glsl;
  }
  const BURST_MAT_CACHE = {};
  const COMPILED_SKIN_FX_SET = new Set();
  let BLACK_DUMMY_TEX = null;
  function GET_BLACK_TEX(THREE) {
    if (BLACK_DUMMY_TEX) return BLACK_DUMMY_TEX;
    const cv = document.createElement('canvas'); cv.width = 4; cv.height = 4;
    const c = cv.getContext('2d'); c.fillStyle = '#000000'; c.fillRect(0, 0, 4, 4);
    BLACK_DUMMY_TEX = new THREE.CanvasTexture(cv);
    return BLACK_DUMMY_TEX;
  }
  const EPIC_GEOM_CACHE = {};
  const EPIC_SPRITE_CACHE = {};

  function GET_EPIC_STAR_SPRITE(THREE) {
    if (EPIC_SPRITE_CACHE.star) return EPIC_SPRITE_CACHE.star;
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const c = cv.getContext('2d');
    const rg = c.createRadialGradient(64, 64, 0, 64, 64, 60);
    rg.addColorStop(0, 'rgba(255,255,255,1)');
    rg.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    rg.addColorStop(0.48, 'rgba(255,255,255,0.22)');
    rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.fillRect(0, 0, 128, 128);
    c.save(); c.translate(64, 64);
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 4);
      const len = k % 2 === 0 ? 58 : 30;
      const w = k % 2 === 0 ? 4.2 : 2.2;
      const lg = c.createLinearGradient(-len, 0, len, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.96)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = lg;
      c.beginPath(); c.ellipse(0, 0, len, w, 0, 0, Math.PI * 2); c.fill();
    }
    c.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    EPIC_SPRITE_CACHE.star = tex;
    return tex;
  }

  function GET_EPIC_GEOM(THREE, key) {
    if (EPIC_GEOM_CACHE[key]) return EPIC_GEOM_CACHE[key];
    let g;
    if (key === 'field_plane') {
      g = new THREE.PlaneGeometry(3.85, 3.85);
    } else if (key === 'shock_plane') {
      g = new THREE.PlaneGeometry(4.4, 4.4);
    } else if (key === 'crystal_prism') {
      // Изящная 6-гранная двоякоострая кристаллическая призма (для Тайного Аметиста и Сферы Шторма!)
      const pts = [
        new THREE.Vector2(0.001, -0.26),
        new THREE.Vector2(0.088, -0.10),
        new THREE.Vector2(0.095,  0.08),
        new THREE.Vector2(0.001,  0.28)
      ];
      g = new THREE.LatheGeometry(pts, 6);
      g.computeVertexNormals();
    } else if (key === 'blood_drop') {
      // Гладкая глянцевая капля крови (для Кровавого Рубина!)
      const pts = [
        new THREE.Vector2(0.001, -0.12),
        new THREE.Vector2(0.068, -0.09),
        new THREE.Vector2(0.092, -0.02),
        new THREE.Vector2(0.065,  0.07),
        new THREE.Vector2(0.025,  0.15),
        new THREE.Vector2(0.001,  0.22)
      ];
      g = new THREE.LatheGeometry(pts, 14);
      g.computeVertexNormals();
    } else if (key === 'helix_ribbon_a' || key === 'helix_ribbon_b') {
      // Плавная спиральная 3D-лента энергии/дыма вокруг куба (Бездна, Кровавый Рубин, Проклятый Изумруд, Аметист!)
      const rev = key === 'helix_ribbon_b' ? -1 : 1;
      const pts = [];
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = rev * t * Math.PI * 2.55 + (rev < 0 ? Math.PI : 0);
        const rad = 1.24 - t * 0.24 + Math.sin(t * Math.PI) * 0.14;
        const y = -0.52 + t * 1.48;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 52, 0.068, 8, false);
    } else if (key === 'curved_talon') {
      // Изогнутый скульптурный коготь/щупальце некромантии (для Проклятого Изумруда!)
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.18, -0.54, 0.0),
        new THREE.Vector3(1.24, -0.10, 0.20),
        new THREE.Vector3(1.06,  0.34, 0.34),
        new THREE.Vector3(0.74,  0.64, 0.24)
      ]);
      g = new THREE.TubeGeometry(curve, 22, 0.072, 8, false);
      // Сужаем коготь к кончику
      const pos = g.attributes.position;
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.08, 1.0 - Math.pow(u, 1.35) * 0.92);
        pos.setXYZ(
          i,
          cPt.x + (pos.getX(i) - cPt.x) * taper,
          cPt.y + (pos.getY(i) - cPt.y) * taper,
          cPt.z + (pos.getZ(i) - cPt.z) * taper
        );
      }
      g.computeVertexNormals();
    } else if (key === 'vine_tendril') {
      // Органическая обвивающая лоза с изгибом (для Живого Терновника!)
      const pts = [];
      for (let i = 0; i <= 36; i++) {
        const t = i / 36;
        const a = t * Math.PI * 2.15;
        const rad = 1.18 + Math.sin(t * Math.PI * 3.0) * 0.12;
        const y = -0.42 + Math.sin(t * Math.PI) * 0.62 + Math.cos(t * Math.PI * 4.0) * 0.08;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 44, 0.055, 7, false);
    } else if (key === 'leaf_blade') {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(0.09, 0.11, 0, 0.24);
      sh.quadraticCurveTo(-0.09, 0.11, 0, 0);
      g = new THREE.ShapeGeometry(sh, 6);
    } else if (key === 'plasma_shell') {
      g = new THREE.IcosahedronGeometry(1.26, 3);
    } else if (key === 'star_orbit_ring') {
      g = new THREE.RingGeometry(1.16, 1.48, 64, 1);
    } else if (key === 'druid_veil') {
      g = new THREE.CylinderGeometry(1.18, 1.32, 1.55, 36, 1, true);
    } else {
      g = new THREE.PlaneGeometry(1, 1);
    }
    EPIC_GEOM_CACHE[key] = g;
    return g;
  }

  // 1) GLSL-шейдер волюметрического магического поля на бархате (9 уникальных режимов!)
  const EPIC_FIELD_VERT = `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;
  const EPIC_FIELD_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform float uStyle;
    uniform float uAlpha;
    uniform float uPulse;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform vec3 uColC;

    float sq(float x) { return x * x; }
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = p * 2.03 + vec2(13.1, 7.7);
        amp *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float edgeFade = smoothstep(1.0, 0.22, r);
      float coreGlow = exp(-r * r * 4.2);

      vec3 col = vec3(0.0);
      float alpha = 0.0;

`;
  const EPIC_FIELD_FRAG_TAIL = `

      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.92, octD);
      if (trayMask < 0.01) discard;
      gl_FragColor = vec4(col, clamp(alpha * trayMask, 0.0, 0.94));
    }
  `;
  const EPIC_FIELD_FRAG_CASES = {
    0: `
        // 0: Тайный Аметист — вихревая розово-фиолетовая туманность + лепестковое сияние + звёздная пыль
        float sw = ang + r * 2.8 - uTime * 0.65;
        vec2 q = vec2(cos(sw), sin(sw)) * r * 2.4;
        float n = fbm(q + vec2(uTime * 0.22, -uTime * 0.18));
        float petals = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 6.0 - uTime * 0.9 + n * 2.2)), 2.5) * smoothstep(0.92, 0.18, r);
        float ring = exp(-sq((r - 0.58 + n * 0.08) * 11.0));
        float sp = pow(max(0.0001, noise(p * 14.0 + uTime * 0.7)), 6.0) * edgeFade;
        col = mix(uColB, uColA, n * 0.7 + petals * 0.5) + uColC * (ring * 0.55 + sp * 1.4);
        alpha = (n * 0.62 * edgeFade + petals * 0.32 + ring * 0.48 + coreGlow * 0.55) * uAlpha;
      `,
    1: `
        // 1: Грозовая Молния — клубящиеся тёмные штормовые тучи + яркие разряды-жилки
        float n = fbm(p * 3.2 + vec2(uTime * 0.35, -uTime * 0.25));
        float n2 = fbm(p * 6.0 - vec2(uTime * 0.6, uTime * 0.45));
        float bolt = exp(-abs(n2 - 0.5) * 28.0) * (0.45 + 0.55 * sin(uTime * 9.0 + ang * 3.0));
        float ring = exp(-sq((r - 0.64 + (n - 0.5) * 0.14) * 10.0));
        col = mix(uColC, uColB, n) + uColA * (bolt * 1.35 + ring * 0.55 + coreGlow * 0.45);
        alpha = (n * 0.55 * edgeFade + bolt * 0.85 * edgeFade + ring * 0.45 + coreGlow * 0.45) * uAlpha;
      `,
    2: `
        // 2: Некротическая Бездна — закрученная воронка Бездны (бирюза + глубокий фиолет)
        float sw = ang + 3.6 / (r + 0.32) - uTime * 1.15;
        float arms = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 3.0)), 2.2);
        float n = fbm(vec2(cos(sw * 0.5), sin(sw * 0.5)) * r * 3.0 + uTime * 0.3);
        float rim = exp(-sq((r - 0.68 + n * 0.08) * 9.5));
        float abyssCore = smoothstep(0.05, 0.38, r);
        col = mix(uColB, uColA, arms * 0.68 + rim * 0.55) * abyssCore + uColB * (1.0 - abyssCore) * 0.4;
        alpha = ((arms * 0.58 + n * 0.38) * edgeFade + rim * 0.55) * uAlpha;
      `,
    3: `
        // 3: Живой Терновник — живое изумрудное сияние и расходящиеся органические корни/листва
        float n = fbm(p * 3.4 + vec2(0.0, uTime * 0.20));
        float roots = pow(max(0.0001, 0.5 + 0.5 * sin(ang * 7.0 + n * 4.5)), 3.0) * smoothstep(0.96, 0.15, r);
        float pulse = 0.82 + 0.18 * sin(uTime * 2.6 - r * 5.0);
        col = mix(uColC, uColB, n * 0.75 + 0.25) + uColA * (roots * 0.72 + coreGlow * 0.62) * pulse;
        alpha = (n * 0.50 * edgeFade + roots * 0.52 + coreGlow * 0.62) * uAlpha;
      `,
    4: `
        // 4: Сфера Шторма — высокоэнергетическая плазменная корона и пульсирующие электрические кольца
        float n = fbm(p * 4.5 - vec2(uTime * 0.75, uTime * 0.55));
        float wave = pow(max(0.0001, 0.5 + 0.5 * sin(r * 18.0 - uTime * 5.5 + n * 4.0)), 4.0) * edgeFade;
        float rays = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 10.0 + n * 5.0 - uTime * 1.4)), 4.0) * edgeFade;
        col = mix(uColC, uColB, n * 0.8 + 0.2) + uColA * (wave * 0.85 + rays * 0.75 + coreGlow * 0.8);
        alpha = (n * 0.45 * edgeFade + wave * 0.55 + rays * 0.45 + coreGlow * 0.70) * uAlpha;
      `,
    5: `
        // 5: Проклятый Изумруд — клубящийся двухцветный ядовито-фиолетовый туман некромантии
        float sw = ang - r * 2.4 + uTime * 0.72;
        vec2 q = vec2(cos(sw), sin(sw)) * r * 2.6;
        float n1 = fbm(q + uTime * 0.25);
        float n2 = fbm(p * 4.2 - uTime * 0.32);
        float vein = exp(-abs(n1 - 0.52) * 20.0);
        col = mix(uColB, uColA, smoothstep(0.32, 0.72, n2)) + uColA * vein * 0.9;
        alpha = ((n1 * 0.55 + n2 * 0.35 + vein * 0.55) * edgeFade + coreGlow * 0.48) * uAlpha;
      `,
    6: `
        // 6: Лесной Рунный Камень — тёплое мшисто-золотистое друидское кольцо и мягкий свет листвы
        float n = fbm(p * 3.0 + uTime * 0.14);
        float r1 = exp(-sq((r - 0.64) * 14.0));
        float r2 = exp(-sq((r - 0.44) * 16.0)) * (0.55 + 0.45 * sin(ang * 12.0 + uTime * 0.8));
        float dust = pow(max(0.0001, noise(p * 12.0 - uTime * 0.45)), 5.0) * edgeFade;
        col = mix(uColC, uColB, n) + uColA * (r1 * 0.78 + r2 * 0.65 + dust * 1.3 + coreGlow * 0.45);
        alpha = (n * 0.42 * edgeFade + r1 * 0.65 + r2 * 0.48 + coreGlow * 0.48) * uAlpha;
      `,
    7: `
        // 7: Кровавый Рубин — жидкая алая волна крови с ритмичным двойным сердцебиением и золотыми прожилками
        float n = fbm(p * 3.2 + vec2(uTime * 0.18, -uTime * 0.22));
        float ripple = exp(-sq((r - fract(uTime * 0.42) * 0.88) * 12.0)) * edgeFade;
        float veins = exp(-abs(n - 0.50) * 18.0) * edgeFade;
        float hb = 0.75 + 0.45 * uPulse;
        col = mix(uColB, uColA, n * 0.65 + ripple * 0.55) * hb + uColC * (veins * 0.45);
        alpha = ((n * 0.58 + ripple * 0.52 + veins * 0.36) * edgeFade + coreGlow * 0.68 * hb) * uAlpha;
      `,
    8: `
        // 8: Звёздное Сияние — вращающаяся космическая туманность + мерцающее звёздное небо + лучи света
        float sw = ang + r * 1.9 - uTime * 0.42;
        float n = fbm(vec2(cos(sw), sin(sw)) * r * 2.5 + uTime * 0.15);
        float stars = pow(max(0.0001, noise(p * 18.0 + vec2(uTime * 0.12, -uTime * 0.08))), 8.0) * edgeFade;
        float rays = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 8.0 - uTime * 0.5)), 5.0) * smoothstep(0.94, 0.12, r);
        float orbit = exp(-sq((r - 0.68) * 15.0));
        col = mix(uColB, uColA, n * 0.7 + orbit * 0.6) + uColC * (stars * 2.4 + rays * 0.45) + uColA * coreGlow * 0.55;
        alpha = (n * 0.56 * edgeFade + orbit * 0.52 + rays * 0.35 + stars * 0.9 + coreGlow * 0.52) * uAlpha;
      `
  };

  // 2) GLSL-шейдер ударной энергетической волны при приземлении Эпика
  const EPIC_SHOCK_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uProg;
    uniform vec3 uCol;
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.94, octD);
      if (trayMask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      float ringR = 0.12 + uProg * 0.82;
      float width = mix(0.14, 0.04, uProg);
      float dr = (r - ringR) / width;
      float ring = exp(-(dr * dr));
      float fade = (1.0 - uProg) * (1.0 - uProg);
      float a = ring * fade * 0.82 * trayMask;
      if (a < 0.01) discard;
      gl_FragColor = vec4(uCol * (1.0 + ring * 0.35), a);
    }
  `;

  // 3) GLSL-шейдер текучих объёмных 3D-лент дыма/крови/энергии и световых завес вокруг Эпиков
  const EPIC_RIBBON_VERT = `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vNormal = normalize(normalMatrix * normal);
      vViewDir = normalize(-mvPos.xyz);
      gl_Position = projectionMatrix * mvPos;
    }
  `;
  const EPIC_RIBBON_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    uniform float uTime;
    uniform float uMode; // 0=helix_smoke, 1=plasma_shell, 2=star_ring, 3=druid_veil
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform float uOpacity;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      float fres = pow(max(0.0001, 1.0 - abs(dot(normalize(vNormal), normalize(vViewDir)))), 2.2);
`;
  const EPIC_RIBBON_FRAG_TAIL = `
    }
  `;
  const EPIC_RIBBON_FRAG_CASES = {
    0: `
        // Плавная текучая 3D-лента (мягкое затухание на обоих концах + бегущие струи энергии!)
        float endFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float flow = noise(vec2(vUv.x * 7.5 - uTime * 2.4, vUv.y * 3.2 + uTime * 0.7));
        float streak = 0.45 + 0.55 * sin(vUv.x * 16.0 - uTime * 4.5 + flow * 4.0);
        vec3 col = mix(uColB, uColA, flow * 0.65 + streak * 0.35);
        float a = endFade * (0.35 + 0.65 * flow) * (0.55 + 0.45 * streak) * uOpacity;
        gl_FragColor = vec4(col, a);
      `,
    1: `
        // Полупрозрачная плазменная 3D-оболочка Сферы Шторма (только по краю Fresnel + бегущая плазма!)
        float n1 = noise(vUv * 10.0 + vec2(uTime * 1.8, -uTime * 1.4));
        float n2 = noise(vUv * 18.0 - vec2(uTime * 2.6, uTime * 2.1));
        float crack = exp(-abs(n1 - n2) * 14.0);
        vec3 col = mix(uColB, uColA, fres * 0.6 + crack * 0.7);
        float a = (fres * 0.72 + crack * 0.45 * fres) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.88));
      `,
    2: `
        // Небесная звёздная 3D-орбита (для Звёздного Сияния!)
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        float ang = atan(c.y, c.x);
        float band = smoothstep(0.76, 0.88, r) * smoothstep(1.0, 0.89, r);
        float shimmer = 0.55 + 0.45 * sin(ang * 6.0 - uTime * 2.2);
        float sparks = pow(max(0.0001, noise(vec2(ang * 8.0 + uTime * 0.8, r * 14.0))), 4.0);
        vec3 col = mix(uColB, uColA, shimmer * 0.65 + sparks * 0.8);
        float a = band * (0.45 + 0.55 * shimmer + sparks * 0.7) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.92));
      `,
    3: `
        // Мягкий восходящий световой цилиндр-завеса друида (для Лесного Рунного Камня!)
        float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float rays = 0.45 + 0.55 * sin(vUv.x * 31.4159 - uTime * 1.4);
        float n = noise(vec2(vUv.x * 8.0, vUv.y * 4.0 - uTime * 0.85));
        vec3 col = mix(uColB, uColA, n * 0.65 + rays * 0.35);
        float a = vFade * (0.28 + 0.72 * fres) * (0.5 + 0.5 * rays) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.75));
      `
  };

  function CREATE_EPIC_FIELD_MAT(THREE, prof) {
    const stIdx = Math.round(prof.epicFieldStyle ?? 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: GET_MICRO_FRAG('ef', EPIC_FIELD_FRAG_HEAD, EPIC_FIELD_FRAG_CASES, EPIC_FIELD_FRAG_TAIL, stIdx),
      customProgramCacheKey: () => 'dfx_ef_' + stIdx,
      uniforms: {
        uTime:  { value: 0 },
        uStyle: { value: stIdx },
        uAlpha: { value: 0.92 },
        uPulse: { value: 0.5 },
        uColA:  { value: new THREE.Color(prof.epicColA || prof.particleCol || '#ffffff') },
        uColB:  { value: new THREE.Color(prof.epicColB || prof.emissiveHex || '#a855f7') },
        uColC:  { value: new THREE.Color(prof.epicColC || prof.secondCol || '#fbbf24') }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
  }

  function CREATE_EPIC_RIBBON_MAT(THREE, mode, colA, colB, opacity = 0.82, doubleSide = true) {
    const mIdx = Math.round(mode || 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_RIBBON_VERT,
      fragmentShader: GET_MICRO_FRAG('er', EPIC_RIBBON_FRAG_HEAD, EPIC_RIBBON_FRAG_CASES, EPIC_RIBBON_FRAG_TAIL, mIdx),
      customProgramCacheKey: () => 'dfx_er_' + mIdx,
      uniforms: {
        uTime:    { value: 0 },
        uMode:    { value: mIdx },
        uColA:    { value: new THREE.Color(colA) },
        uColB:    { value: new THREE.Color(colB) },
        uOpacity: { value: opacity }
      },
      transparent: true,
      depthWrite: false,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      blending: THREE.AdditiveBlending
    });
  }

  // Объёмная 3D-лента молнии (треугольная полоса с ярким белым ядром и мягким голубым свечением — НЕ 1px линия!)
  const BOLT_RIBBON_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform vec3 uCol;
    uniform float uOpacity;
    void main() {
      float d = abs(vUv.y - 0.5) * 2.0;
      float core = exp(-d * d * 14.0);
      float halo = exp(-d * d * 2.8);
      float endTaper = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
      vec3 col = mix(uCol, vec3(1.0), core * 0.92);
      float a = (halo * 0.72 + core * 0.95) * endTaper * uOpacity;
      if (a < 0.01) discard;
      gl_FragColor = vec4(col, a);
    }
  `;

  function CREATE_VOLUMETRIC_BOLT(THREE, segCount, colHex) {
    const verts = new Float32Array((segCount + 1) * 2 * 3);
    const uvs = new Float32Array((segCount + 1) * 2 * 2);
    const indices = [];
    for (let i = 0; i <= segCount; i++) {
      const u = i / segCount;
      uvs[i * 4] = u; uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u; uvs[i * 4 + 3] = 1;
      if (i < segCount) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    const mat = new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: BOLT_RIBBON_FRAG,
      customProgramCacheKey: () => 'dfx_bolt',
      uniforms: { uCol: { value: new THREE.Color(colHex) }, uOpacity: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    return { mesh, geom, mat, verts, segCount };
  }

  let _boltDir = null, _boltToCam = null, _boltSide = null;
  function UPDATE_VOLUMETRIC_BOLT_PTS(THREE, bolt, pts, halfWidth, camPos) {
    const segCount = bolt.segCount;
    const v = bolt.verts;
    if (!_boltDir) { _boltDir = new THREE.Vector3(); _boltToCam = new THREE.Vector3(); _boltSide = new THREE.Vector3(); }
    const dir = _boltDir, toCam = _boltToCam, side = _boltSide;
    for (let i = 0; i <= segCount; i++) {
      const cur = pts[i];
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(segCount, i + 1)];
      dir.subVectors(next, prev).normalize();
      toCam.subVectors(camPos, cur).normalize();
      side.crossVectors(dir, toCam);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      else side.normalize();
      const taper = Math.sin((i / segCount) * Math.PI);
      const w = halfWidth * (0.42 + 0.58 * taper);
      const idx = i * 6;
      v[idx]     = cur.x - side.x * w; v[idx + 1] = cur.y - side.y * w; v[idx + 2] = cur.z - side.z * w;
      v[idx + 3] = cur.x + side.x * w; v[idx + 4] = cur.y + side.y * w; v[idx + 5] = cur.z + side.z * w;
    }
    bolt.geom.attributes.position.needsUpdate = true;
  }

  // Сборка уникального скульптурного + GLSL 3D-обвеса вокруг КАЖДОГО брошенного Эпического куба!
  function BUILD_EPIC_3D_RIG(THREE, prof, dieScale, dieIdx, orderIdx) {
    const rigKind = prof.epic3dRig || 'none';
    if (rigKind === 'none') return null;

    const grp = new THREE.Group();
    grp.scale.setScalar(dieScale);
    const mats = [];
    const shaderMats = [];
    const subItems = [];
    const spinObjs = [];
    const starTex = GET_EPIC_STAR_SPRITE(THREE);

    if (rigKind === 'amethyst_shards') {
      // 🔮 Тайный Аметист: 5 изящных 6-гранных сияющих кристаллов аметиста + текучая розово-фиолетовая лента!
      const cMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#b844d9'),
        emissive: new THREE.Color('#6e1099'),
        emissiveIntensity: 0.72,
        roughness: 0.06, metalness: 0.10, clearcoat: 1.0,
        transparent: true, opacity: 0.90, flatShading: true
      });
      const rMat = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#f29cf0', '#6b1499', 0.68);
      mats.push(cMat, rMat); shaderMats.push(rMat);

      const prismG = GET_EPIC_GEOM(THREE, 'crystal_prism');
      for (let k = 0; k < 5; k++) {
        const a = (Math.PI * 2 * k) / 5;
        const m = new THREE.Mesh(prismG, cMat);
        const rad = 1.24 + (k % 2) * 0.12;
        m.position.set(Math.cos(a) * rad, 0.12 + (k % 3) * 0.16, Math.sin(a) * rad);
        m.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.24;
        m.scale.setScalar(0.88 + (k % 3) * 0.18);
        grp.add(m);
        subItems.push({ obj: m, baseY: m.position.y, ph: k * 1.26 });
      }
      const rib = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_a'), rMat);
      rib.scale.set(0.96, 0.72, 0.96);
      grp.add(rib);
      spinObjs.push({ obj: rib, spd: -0.9 });

    } else if (rigKind === 'void_ribbons') {
      // 🌀 Некротическая Бездна: 2 встречные текучие 3D-ленты (тёмно-зелёная бирюза + глубокий фиолет), как на карточке!
      const mTeal = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#3ee8c8', '#08594c', 0.86);
      const mPurp = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#d082ff', '#581c87', 0.84);
      mats.push(mTeal, mPurp); shaderMats.push(mTeal, mPurp);
      const rA = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_a'), mTeal);
      const rB = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_b'), mPurp);
      rB.scale.set(1.08, 0.96, 1.08);
      grp.add(rA, rB);
      spinObjs.push({ obj: rA, spd: 1.45 }, { obj: rB, spd: -1.15 });

    } else if (rigKind === 'plasma_sphere') {
      // ⚡ Сфера Шторма: полупрозрачная плазменная GLSL-оболочка + 6 парящих ледяных электрических шипов!
      const pMat = CREATE_EPIC_RIBBON_MAT(THREE, 1, '#ffffff', '#22e6ff', 0.86, false);
      const sMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c7fbff'), emissive: new THREE.Color('#38e8ff'),
        emissiveIntensity: 0.95, roughness: 0.08, clearcoat: 1.0,
        transparent: true, opacity: 0.78, flatShading: true
      });
      mats.push(pMat, sMat); shaderMats.push(pMat);
      const shell = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'plasma_shell'), pMat);
      shell.renderOrder = 5;
      grp.add(shell);
      spinObjs.push({ obj: shell, spd: 0.75 });
      const prismG = GET_EPIC_GEOM(THREE, 'crystal_prism');
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const sp = new THREE.Mesh(prismG, sMat);
        sp.position.set(Math.cos(a) * 1.28, (k % 2 === 0 ? 0.24 : -0.05), Math.sin(a) * 1.28);
        sp.rotation.z = Math.cos(a) * 0.55; sp.rotation.x = Math.sin(a) * 0.55;
        sp.scale.set(0.55, 1.15, 0.55);
        grp.add(sp);
        subItems.push({ obj: sp, baseY: sp.position.y, ph: k * 1.05 });
      }

    } else if (rigKind === 'storm_armor') {
      // ⚡ Грозовая Молния: кованая штормовая дымка-лента вокруг куба (+ объёмные цепные молнии!)
      const rMat = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#e0f4ff', '#3b82f6', 0.74);
      mats.push(rMat); shaderMats.push(rMat);
      const rA = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_a'), rMat);
      rA.scale.set(1.04, 0.78, 1.04);
      grp.add(rA);
      spinObjs.push({ obj: rA, spd: 1.65 });

    } else if (rigKind === 'bramble_vines') {
      // 🌿 Живой Терновник: 2 глянцевые КОРИЧНЕВЫЕ древесные 3D-ветви с изумрудными листьями!
      const vMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#4a2912'), emissive: new THREE.Color('#241206'),
        emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.08, clearcoat: 0.62
      });
      const lMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#2eb844'), emissive: new THREE.Color('#187a28'),
        emissiveIntensity: 0.55, roughness: 0.16, clearcoat: 0.85, side: THREE.DoubleSide
      });
      mats.push(vMat, lMat);
      const vG = GET_EPIC_GEOM(THREE, 'vine_tendril');
      const lG = GET_EPIC_GEOM(THREE, 'leaf_blade');
      for (let v = 0; v < 2; v++) {
        const vm = new THREE.Mesh(vG, vMat);
        vm.rotation.y = v * Math.PI;
        vm.scale.setScalar(1.0 + v * 0.06);
        grp.add(vm);
        spinObjs.push({ obj: vm, spd: v === 0 ? 0.42 : -0.34 });
      }
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        const lf = new THREE.Mesh(lG, lMat);
        lf.position.set(Math.cos(a) * 1.24, -0.14 + (k % 3) * 0.22, Math.sin(a) * 1.24);
        lf.rotation.set(0.35, -a + Math.PI / 2, 0.45);
        grp.add(lf);
        subItems.push({ obj: lf, baseY: lf.position.y, ph: k * 0.9 });
      }

    } else if (rigKind === 'druid_sanctum') {
      // 🌲 Лесной Рунный Камень: тонкая коричневая корневая ветвь у основания + золотой столб друида + 7 светлячков!
      const veilMat = CREATE_EPIC_RIBBON_MAT(THREE, 3, '#ffe566', '#2e8a2e', 0.54);
      const rootMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#452710'), emissive: new THREE.Color('#1e1005'),
        emissiveIntensity: 0.20, roughness: 0.26, clearcoat: 0.58
      });
      const flyMat = new THREE.SpriteMaterial({
        map: starTex, color: 0xffe866, transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(veilMat, rootMat, flyMat); shaderMats.push(veilMat);
      const rootRing = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'vine_tendril'), rootMat);
      rootRing.scale.set(0.98, 0.52, 0.98);
      rootRing.position.y = -0.18;
      grp.add(rootRing);
      const veil = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'druid_veil'), veilMat);
      veil.position.y = 0.25;
      grp.add(veil);
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * 2 * k) / 7;
        const sp = new THREE.Sprite(flyMat);
        const sc = 0.24 + (k % 3) * 0.08;
        sp.scale.set(sc, sc, 1);
        sp.position.set(Math.cos(a) * 1.18, 0.05 + (k % 3) * 0.28, Math.sin(a) * 1.18);
        grp.add(sp);
        subItems.push({ obj: sp, baseY: sp.position.y, ph: k * 1.1, orbitR: 1.12 + (k % 3) * 0.14, baseA: a });
      }

    } else if (rigKind === 'necrotic_claws') {
      // 💀 Проклятый Изумруд: 3 изогнутых тёмно-фиолетовых когтя-щупальца + 2 проклятые дымовые ленты (зелёная + фиолетовая)!
      const clawMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#2a1842'), emissive: new THREE.Color('#7c3aed'),
        emissiveIntensity: 0.55, roughness: 0.24, metalness: 0.65, clearcoat: 0.72
      });
      const mGreen = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#6eff9e', '#16a34a', 0.80);
      const mPurp  = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#d88aff', '#6d28d9', 0.78);
      mats.push(clawMat, mGreen, mPurp); shaderMats.push(mGreen, mPurp);
      const talonG = GET_EPIC_GEOM(THREE, 'curved_talon');
      for (let k = 0; k < 3; k++) {
        const tl = new THREE.Mesh(talonG, clawMat);
        tl.rotation.y = (Math.PI * 2 * k) / 3;
        grp.add(tl);
      }
      const rA = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_a'), mGreen);
      const rB = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_b'), mPurp);
      rB.scale.set(1.08, 0.92, 1.08);
      grp.add(rA, rB);
      spinObjs.push({ obj: rA, spd: 1.35 }, { obj: rB, spd: -1.10 });

    } else if (rigKind === 'blood_ribbon') {
      // 🩸 Кровавый Рубин: текучая лента тёмно-бордовой крови + 5 глянцевых рубиново-кровавых капель!
      const dropMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#990412'), emissive: new THREE.Color('#6b020c'),
        emissiveIntensity: 0.62, roughness: 0.04, metalness: 0.06, clearcoat: 1.0
      });
      const rMat = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#e61024', '#5c020a', 0.90);
      mats.push(dropMat, rMat); shaderMats.push(rMat);
      const rA = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'helix_ribbon_a'), rMat);
      rA.scale.set(1.02, 0.85, 1.02);
      grp.add(rA);
      spinObjs.push({ obj: rA, spd: 1.25 });
      const dropG = GET_EPIC_GEOM(THREE, 'blood_drop');
      for (let k = 0; k < 5; k++) {
        const a = (Math.PI * 2 * k) / 5;
        const dm = new THREE.Mesh(dropG, dropMat);
        dm.position.set(Math.cos(a) * 1.24, 0.14 + (k % 2) * 0.24, Math.sin(a) * 1.24);
        dm.scale.setScalar(0.88 + (k % 3) * 0.16);
        grp.add(dm);
        subItems.push({ obj: dm, baseY: dm.position.y, ph: k * 1.25 });
      }

    } else if (rigKind === 'starlight_ring') {
      // ✨ Звёздное Сияние: наклонная сияющая 3D-орбита + 6 ярких 4-лучевых звёздных вспышек!
      const ringMat = CREATE_EPIC_RIBBON_MAT(THREE, 2, '#ffffff', '#60a5fa', 0.88);
      const spMatBlue = new THREE.SpriteMaterial({
        map: starTex, color: 0xcceeff, transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const spMatGold = new THREE.SpriteMaterial({
        map: starTex, color: 0xfef08a, transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(ringMat, spMatBlue, spMatGold); shaderMats.push(ringMat);
      const ring = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'star_orbit_ring'), ringMat);
      ring.rotation.x = Math.PI * 0.38;
      grp.add(ring);
      spinObjs.push({ obj: ring, spd: 0.95, axis: 'z' });
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const sp = new THREE.Sprite(k % 2 === 0 ? spMatBlue : spMatGold);
        const sc = 0.34 + (k % 3) * 0.10;
        sp.scale.set(sc, sc, 1);
        sp.position.set(Math.cos(a) * 1.32, Math.sin(a) * 0.42 + 0.12, Math.sin(a) * 1.32);
        grp.add(sp);
        subItems.push({ obj: sp, baseY: sp.position.y, ph: k * 1.05, twinkle: true, baseScale: sc });
      }
    }

    return { dieIdx, grp, rigKind, mats, shaderMats, subItems, spinObjs, phase: orderIdx * 1.1 };
  }

  // ================================================================
  // 2.6. AAA ЛЕГЕНДАРНЫЙ 3D-ДВИЖОК v14.0 (ЭТАПЫ 7–8 ФИНАЛ)
  // • 9 ПОЛНОСТЬЮ НЕПОВТОРЯЮЩИХСЯ 3D-КОМПОЗИЦИЙ (никаких одинаковых цилиндров и лент!)
  // • Высокодетализированные процедурные текстуры прямо на 3D-эффектах:
  //   текстурированные перья с прожилками, чешуя Нефритового Дракона, скрижали с рунами Футарка,
  //   солнечная корона, кованые молоты и шестерни дварфов, цепи Ада, фонтаны лавы и X-разломы!
  // • Настоящий ВЗЛЁТ и парение крылатых кубов (Серафим, Ангельский Свет, Феникс) при показе результата!
  // • 100% ANGLE/D3D11-безопасный GLSL (0 вызовов pow от отрицательных чисел)
  // ================================================================
  function GET_LEGEND_SCORCH_TEX(THREE) {
    if (EPIC_SPRITE_CACHE.scorch) return EPIC_SPRITE_CACHE.scorch;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d');
    const rg = c.createRadialGradient(128, 128, 10, 128, 128, 122);
    rg.addColorStop(0, 'rgba(6,2,1,0.90)');
    rg.addColorStop(0.55, 'rgba(12,4,2,0.72)');
    rg.addColorStop(0.82, 'rgba(10,3,2,0.30)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(cv);
    EPIC_SPRITE_CACHE.scorch = tex;
    return tex;
  }

  // Процедурные HD-текстуры для 3D-обвесов и частиц Легендарных кубов (кэшируются 1 раз!)
  function GET_LEGEND_PROP_TEX(THREE, key) {
    const cKey = 'prop_' + key;
    if (EPIC_SPRITE_CACHE[cKey]) return EPIC_SPRITE_CACHE[cKey];

    const cv = document.createElement('canvas');
    let tex;
    if (key === 'feather_seraph' || key === 'feather_solar') {
      // Реалистичное детализированное перо с центральным стержнем и бородками!
      cv.width = 256; cv.height = 128;
      const c = cv.getContext('2d');
      const isSolar = key === 'feather_solar';
      const g = c.createLinearGradient(0, 64, 256, 64);
      if (isSolar) {
        g.addColorStop(0, '#c2410c'); g.addColorStop(0.32, '#f59e0b');
        g.addColorStop(0.74, '#fde047'); g.addColorStop(1, '#ffffff');
      } else {
        g.addColorStop(0, '#b87a1c'); g.addColorStop(0.30, '#f5d26b');
        g.addColorStop(0.68, '#fff7cc'); g.addColorStop(1, '#ffffff');
      }
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(4, 64);
      c.bezierCurveTo(60, 10, 170, 6, 252, 64);
      c.bezierCurveTo(170, 122, 60, 118, 4, 64);
      c.closePath();
      c.fill();
      // Тонкие бородки пера под углом к стержню
      c.strokeStyle = isSolar ? 'rgba(255,245,200,0.52)' : 'rgba(255,255,255,0.62)';
      c.lineWidth = 1.6;
      for (let x = 18; x < 238; x += 6) {
        c.beginPath(); c.moveTo(x, 64); c.lineTo(x + 18, 18); c.stroke();
        c.beginPath(); c.moveTo(x, 64); c.lineTo(x + 18, 110); c.stroke();
      }
      // Тонкие вырезы-прорези по краю пера
      c.globalCompositeOperation = 'destination-out';
      for (let x = 55; x < 215; x += 38) {
        c.beginPath(); c.moveTo(x, 8); c.lineTo(x - 10, 34); c.lineTo(x + 6, 8); c.fill();
        c.beginPath(); c.moveTo(x + 16, 120); c.lineTo(x + 6, 94); c.lineTo(x + 22, 120); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
      // Сияющий золотой стержень пера (rachis)
      const qg = c.createLinearGradient(0, 64, 248, 64);
      qg.addColorStop(0, '#ffd866'); qg.addColorStop(1, '#ffffff');
      c.strokeStyle = qg; c.lineWidth = 4.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(6, 64); c.lineTo(246, 64); c.stroke();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;

    } else if (key === 'dragon_scales') {
      // Глянцевая рельефная чешуя Нефритового Дракона с золотистой кромкой!
      cv.width = 256; cv.height = 256;
      const c = cv.getContext('2d');
      c.fillStyle = '#061c1e'; c.fillRect(0, 0, 256, 256);
      const stepX = 28, stepY = 20;
      for (let row = -1; row < 15; row++) {
        for (let col = -1; col < 11; col++) {
          const sx = col * stepX + (row & 1 ? stepX * 0.5 : 0);
          const sy = row * stepY;
          const sg = c.createRadialGradient(sx, sy - 3, 1, sx, sy, 17);
          sg.addColorStop(0, '#44b89e');
          sg.addColorStop(0.48, '#135c54');
          sg.addColorStop(0.84, '#082c2d');
          sg.addColorStop(1, '#041417');
          c.fillStyle = sg;
          c.beginPath(); c.arc(sx, sy, 15.5, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(222,196,120,0.72)'; c.lineWidth = 1.6;
          c.beginPath(); c.arc(sx, sy, 14.5, 0.28, Math.PI - 0.28); c.stroke();
        }
      }
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(8, 2);

    } else if (key === 'solar_corona') {
      // Сияющий солнечный диск + 16 острых лучей затмения (для Ангельского Света!)
      cv.width = 256; cv.height = 256;
      const c = cv.getContext('2d');
      const rg = c.createRadialGradient(128, 128, 6, 128, 128, 122);
      rg.addColorStop(0, 'rgba(255,255,245,1)');
      rg.addColorStop(0.24, 'rgba(255,232,128,0.88)');
      rg.addColorStop(0.54, 'rgba(245,146,32,0.34)');
      rg.addColorStop(1, 'rgba(245,100,10,0)');
      c.fillStyle = rg; c.fillRect(0, 0, 256, 256);
      c.save(); c.translate(128, 128);
      for (let k = 0; k < 16; k++) {
        c.rotate(Math.PI / 8);
        const len = k % 2 === 0 ? 122 : 84;
        const lg = c.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, 'rgba(255,252,220,0.95)');
        lg.addColorStop(0.45, 'rgba(255,204,72,0.52)');
        lg.addColorStop(1, 'rgba(255,140,20,0)');
        c.fillStyle = lg;
        c.beginPath(); c.moveTo(0, -6); c.lineTo(len, 0); c.lineTo(0, 6); c.closePath(); c.fill();
      }
      c.restore();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;

    } else if (key === 'light_spear') {
      // Острый луч-копьё рассвета / соборный луч света!
      cv.width = 64; cv.height = 256;
      const c = cv.getContext('2d');
      const lg = c.createLinearGradient(0, 0, 64, 0);
      lg.addColorStop(0, 'rgba(255,240,160,0)');
      lg.addColorStop(0.35, 'rgba(255,220,110,0.52)');
      lg.addColorStop(0.5, 'rgba(255,255,240,1)');
      lg.addColorStop(0.65, 'rgba(255,220,110,0.52)');
      lg.addColorStop(1, 'rgba(255,240,160,0)');
      c.fillStyle = lg; c.fillRect(0, 0, 64, 256);
      const vg = c.createLinearGradient(0, 0, 0, 256);
      vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.18, 'rgba(0,0,0,0)');
      vg.addColorStop(0.84, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
      c.globalCompositeOperation = 'destination-out';
      c.fillStyle = vg; c.fillRect(0, 0, 64, 256);
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;

    } else if (key === 'slash_blade') {
      // Острый режущий багровый X-разлом пространства (для Повелителя Бездны!)
      cv.width = 256; cv.height = 64;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(128, 32, 2, 128, 32, 124);
      g.addColorStop(0, 'rgba(255,235,170,1)');
      g.addColorStop(0.25, 'rgba(255,82,24,0.92)');
      g.addColorStop(0.62, 'rgba(185,18,12,0.45)');
      g.addColorStop(1, 'rgba(80,0,0,0)');
      c.save(); c.translate(128, 32); c.scale(1, 0.24);
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, 124, 0, Math.PI * 2); c.fill();
      c.restore();
      c.fillStyle = '#fff5cc';
      c.beginPath(); c.moveTo(8, 32); c.quadraticCurveTo(128, 22, 248, 32); c.quadraticCurveTo(128, 42, 8, 32); c.fill();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;

    } else if (key.startsWith('rune_tab_') || key.startsWith('rune_spr_')) {
      // Рунические скрижали и парящие золотые глифы Старшего Футарка (для Огненной Руны!)
      const isTab = key.startsWith('rune_tab_');
      const rIdx = parseInt(key.slice(-1), 10) || 0;
      cv.width = 128; cv.height = 128;
      const c = cv.getContext('2d');
      if (isTab) {
        const bg = c.createLinearGradient(0, 0, 128, 128);
        bg.addColorStop(0, '#5c3114'); bg.addColorStop(1, '#210e04');
        c.fillStyle = bg; c.fillRect(4, 4, 120, 120);
        c.strokeStyle = '#f5d478'; c.lineWidth = 7; c.strokeRect(8, 8, 112, 112);
        c.strokeStyle = '#ff9824'; c.lineWidth = 2; c.strokeRect(16, 16, 96, 96);
      } else {
        const rg = c.createRadialGradient(64, 64, 4, 64, 64, 58);
        rg.addColorStop(0, 'rgba(255,215,100,0.48)'); rg.addColorStop(1, 'rgba(255,120,20,0)');
        c.fillStyle = rg; c.fillRect(0, 0, 128, 128);
      }
      c.save(); c.translate(64, 64);
      c.strokeStyle = '#fff6cc'; c.shadowBlur = 16; c.shadowColor = '#ff981c';
      c.lineWidth = 7.5; c.lineCap = 'round'; c.lineJoin = 'round';
      const sz = 36;
      c.beginPath();
      const k = rIdx % 6;
      if (k === 0) {
        c.moveTo(0, -sz); c.lineTo(sz * 0.56, -sz * 0.14); c.lineTo(0, sz * 0.44); c.lineTo(-sz * 0.56, -sz * 0.14); c.closePath();
        c.moveTo(0, sz * 0.44); c.lineTo(-sz * 0.52, sz); c.moveTo(0, sz * 0.44); c.lineTo(sz * 0.52, sz);
      } else if (k === 1) {
        c.moveTo(0, -sz); c.lineTo(0, sz); c.moveTo(0, -sz * 0.1); c.lineTo(-sz * 0.6, -sz * 0.78); c.moveTo(0, -sz * 0.1); c.lineTo(sz * 0.6, -sz * 0.78);
      } else if (k === 2) {
        c.moveTo(-sz * 0.35, -sz); c.lineTo(-sz * 0.35, sz); c.moveTo(-sz * 0.35, -sz); c.lineTo(sz * 0.45, -sz * 0.32); c.lineTo(-sz * 0.35, sz * 0.1); c.lineTo(sz * 0.5, sz);
      } else if (k === 3) {
        c.moveTo(-sz * 0.32, -sz); c.lineTo(-sz * 0.32, sz); c.moveTo(-sz * 0.32, -sz * 0.85); c.lineTo(sz * 0.48, -sz * 0.32); c.moveTo(-sz * 0.32, -sz * 0.18); c.lineTo(sz * 0.48, sz * 0.32);
      } else if (k === 4) {
        c.moveTo(-sz * 0.32, -sz); c.lineTo(-sz * 0.32, sz); c.moveTo(-sz * 0.32, -sz * 0.46); c.lineTo(sz * 0.52, 0); c.lineTo(-sz * 0.32, sz * 0.46);
      } else {
        c.moveTo(sz * 0.44, -sz); c.lineTo(-sz * 0.44, -sz * 0.12); c.lineTo(sz * 0.44, sz * 0.12); c.lineTo(-sz * 0.44, sz);
      }
      c.stroke(); c.restore();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
    } else if (key === 'overlord_vault_plate' || key === 'overlord_vault_em') {
      // HD-текстура кованой железной створки Саркофага Повелителя Бездны (стиль Hellraiser / Diablo Vault!)
      const isEm = (key === 'overlord_vault_em');
      cv.width = 256; cv.height = 256;
      const c = cv.getContext('2d');
      if (isEm) {
        c.fillStyle = '#000000'; c.fillRect(0, 0, 256, 256);
      } else {
        const bg = c.createLinearGradient(0, 0, 256, 256);
        bg.addColorStop(0, '#3a2224'); bg.addColorStop(0.5, '#1d1012'); bg.addColorStop(1, '#0e0708');
        c.fillStyle = bg; c.fillRect(0, 0, 256, 256);
        // Внешняя кованая стальная рама со скосами и 4 угловыми заклёпками
        c.strokeStyle = '#6e4e4a'; c.lineWidth = 14; c.strokeRect(10, 10, 236, 236);
        c.strokeStyle = '#9e7c76'; c.lineWidth = 2.5; c.strokeRect(17, 17, 222, 222);
        c.strokeStyle = '#120809'; c.lineWidth = 4; c.strokeRect(30, 30, 196, 196);
        [[22,22],[234,22],[22,234],[234,234]].forEach(([rx,ry]) => {
          c.fillStyle = '#8f6c66'; c.beginPath(); c.arc(rx, ry, 6, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#d4b4ad'; c.beginPath(); c.arc(rx - 1.5, ry - 1.5, 2, 0, Math.PI * 2); c.fill();
        });
      }
      // Глубокие светящиеся багровые геометрические каналы-замки Реликвария (квадрат + ромб + ядро + проводники!)
      c.save();
      c.lineCap = 'round'; c.lineJoin = 'round';
      const drawSigil = (col, lw, blur) => {
        c.strokeStyle = col; c.lineWidth = lw;
        c.shadowBlur = blur; c.shadowColor = '#ff2a08';
        // Внешний контур канала
        c.strokeRect(42, 42, 172, 172);
        // Вписанный ромб
        c.beginPath();
        c.moveTo(128, 36); c.lineTo(220, 128); c.lineTo(128, 220); c.lineTo(36, 128); c.closePath();
        c.stroke();
        // Внутренний замочный квадрат
        c.strokeRect(86, 86, 84, 84);
        // 4 радиальных силовых канала от углов
        c.beginPath();
        c.moveTo(42, 42); c.lineTo(86, 86);
        c.moveTo(214, 42); c.lineTo(170, 86);
        c.moveTo(42, 214); c.lineTo(86, 170);
        c.moveTo(214, 214); c.lineTo(170, 170);
        c.stroke();
        // Центральный символ-око замка
        c.beginPath(); c.moveTo(128, 98); c.lineTo(148, 128); c.lineTo(128, 158); c.lineTo(108, 128); c.closePath(); c.stroke();
      };
      drawSigil('#d91c08', isEm ? 9.5 : 8.0, 16);
      drawSigil('#ff6e24', isEm ? 4.2 : 3.4, 8);
      drawSigil('#ffe088', isEm ? 1.8 : 1.4, 2);
      c.restore();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;

    } else {
      tex = GET_EPIC_STAR_SPRITE(THREE);
    }

    EPIC_SPRITE_CACHE[cKey] = tex;
    return tex;
  }

  function GET_LEGEND_GEOM(THREE, key) {
    if (EPIC_GEOM_CACHE[key]) return EPIC_GEOM_CACHE[key];
    let g;
    if (key === 'leg_field_plane') {
      g = new THREE.PlaneGeometry(3.95, 3.95);
    } else if (key === 'leg_scorch_plane') {
      g = new THREE.PlaneGeometry(4.10, 4.10);
    } else if (key === 'wing_feather_blade') {
      // 3D-изогнутое перо крыла (для Серафима и Ангельского Света — с текстурой бородок пера!)
      g = new THREE.PlaneGeometry(1.75, 0.54, 14, 2);
      g.translate(0.875, 0, 0); // Корень пера ровно в x = 0!
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        const u = px / 1.75;
        const archY = Math.sin(u * Math.PI) * 0.12;
        const bendZ = -Math.pow(u, 1.55) * 0.30;
        pos.setXYZ(i, px, py + archY, bendZ);
      }
      g.computeVertexNormals();
    } else if (key === 'phoenix_scythe_plume') {
      // Серповидный изогнутый огненный язык-перо крыла Феникса (НЕ похоже на перо Ангела!)
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.bezierCurveTo(0.42, 0.34, 1.15, 0.48, 1.92, 0.24);
      sh.quadraticCurveTo(2.05, 0.14, 1.78, -0.02);
      sh.bezierCurveTo(1.22, 0.08, 0.55, -0.14, 0, -0.04);
      sh.closePath();
      g = new THREE.ShapeGeometry(sh, 14);
      const pos = g.attributes.position;
      const uv = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        const u = Math.max(0, Math.min(1, px / 2.05));
        pos.setZ(i, -Math.pow(u, 1.45) * 0.34);
        uv[i * 2]     = u;
        uv[i * 2 + 1] = Math.max(0, Math.min(1, (py + 0.18) / 0.68));
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      g.computeVertexNormals();
    } else if (key === 'phoenix_tail_ribbon') {
      // Длинный волнистый огненный шлейф-хвост, спускающийся ОТ ВЗЛЕТЕВШЕГО Феникса к пепелищу!
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        pts.push(new THREE.Vector3(Math.sin(t * Math.PI * 2.4) * (0.28 + t * 0.24), -t * 1.42, -0.18 - t * 0.45 + Math.cos(t * Math.PI * 2.0) * 0.18));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 36, 0.085, 7, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.10, 1.0 - Math.pow(u, 1.2) * 0.88);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * taper, cPt.y + (pos.getY(i) - cPt.y) * taper, cPt.z + (pos.getZ(i) - cPt.z) * taper);
      }
      g.computeVertexNormals();
    } else if (key === 'mini_feather') {
      g = new THREE.PlaneGeometry(0.46, 0.20, 4, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        pos.setZ(i, -x * x * 0.55);
      }
      g.computeVertexNormals();
    } else if (key === 'lava_shard') {
      g = new THREE.OctahedronGeometry(0.12, 0);
      g.scale(0.68, 1.65, 0.68);
    } else if (key === 'spark_streak') {
      // Длинная вытянутая бело-золотая искра наковальни Дварфов!
      g = new THREE.OctahedronGeometry(0.06, 0);
      g.scale(0.45, 3.6, 0.45);
    } else if (key === 'volcano_rock') {
      // Угловатая расколотая базальтовая плита кратера вулкана (для Драконьей Магмы!)
      const pts = [
        new THREE.Vector2(0.001, -0.06),
        new THREE.Vector2(0.32,  -0.02),
        new THREE.Vector2(0.24,   0.38),
        new THREE.Vector2(0.11,   0.78),
        new THREE.Vector2(0.001,  0.96)
      ];
      g = new THREE.LatheGeometry(pts, 5);
      g.scale(1.1, 1.0, 0.65);
      g.computeVertexNormals();
    } else if (key === 'lava_fountain_arc') {
      // Дугообразный 3D-фонтан жидкой лавы, бьющий из-под куба и падающий в кратер!
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const rad = 0.52 + t * 1.48;
        const y = Math.sin(t * Math.PI) * 1.18 + 0.04;
        pts.push(new THREE.Vector3(rad, y, Math.sin(t * Math.PI * 1.5) * 0.14));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 32, 0.088, 8, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const bulge = 0.55 + Math.sin(u * Math.PI) * 0.65;
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * bulge, cPt.y + (pos.getY(i) - cPt.y) * bulge, cPt.z + (pos.getZ(i) - cPt.z) * bulge);
      }
      g.computeVertexNormals();
    } else if (key === 'demon_horn') {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(1.18, -0.10, 0.0),
        new THREE.Vector3(1.46,  0.34, 0.18),
        new THREE.Vector3(1.24,  0.88, 0.28),
        new THREE.Vector3(0.84,  1.28, 0.14)
      ]);
      g = new THREE.TubeGeometry(curve, 24, 0.135, 8, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.05, 1.0 - Math.pow(u, 1.15) * 0.95);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * taper, cPt.y + (pos.getY(i) - cPt.y) * taper, cPt.z + (pos.getZ(i) - cPt.z) * taper);
      }
      g.computeVertexNormals();
    } else if (key === 'chain_link') {
      // Настоящее звено раскалённой цепи Ада!
      g = new THREE.TorusGeometry(0.11, 0.032, 6, 12);
      g.scale(1.45, 0.78, 1.0);
    } else if (key === 'pentagram_flame') {
      // Одиночный высокий факел пламени в вершине Пентаграммы!
      g = new THREE.ConeGeometry(0.24, 1.15, 7, 4, true);
      g.translate(0, 0.55, 0);
    } else if (key === 'dwarven_cog') {
      // Настоящая объёмная зубчатая 3D-шестерня Дварфов!
      const sh = new THREE.Shape();
      const teeth = 12, rOut = 0.58, rIn = 0.45;
      for (let i = 0; i < teeth * 2; i++) {
        const a0 = (i * Math.PI) / teeth;
        const a1 = ((i + 0.62) * Math.PI) / teeth;
        const r = i % 2 === 0 ? rOut : rIn;
        const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r;
        const x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
        if (i === 0) sh.moveTo(x0, y0); else sh.lineTo(x0, y0);
        sh.lineTo(x1, y1);
      }
      sh.closePath();
      const hole = new THREE.Path();
      hole.absarc(0, 0, 0.22, 0, Math.PI * 2, true);
      sh.holes.push(hole);
      g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2 });
      g.center();
    } else if (key === 'dwarven_oct_frame') {
      g = new THREE.TorusGeometry(1.58, 0.11, 6, 8);
    } else if (key === 'hammer_head') {
      g = new THREE.BoxGeometry(0.36, 0.22, 0.22);
    } else if (key === 'hammer_handle') {
      g = new THREE.CylinderGeometry(0.036, 0.044, 0.72, 8);
    } else if (key === 'astro_torus') {
      g = new THREE.TorusGeometry(1.42, 0.045, 10, 56);
    } else if (key === 'rune_tablet_box') {
      g = new THREE.BoxGeometry(0.42, 0.56, 0.06);
    } else if (key === 'crown_spike_blade') {
      const pts = [
        new THREE.Vector2(0.001, -0.14),
        new THREE.Vector2(0.11,  -0.06),
        new THREE.Vector2(0.075,  0.34),
        new THREE.Vector2(0.001,  0.88)
      ];
      g = new THREE.LatheGeometry(pts, 4);
      g.computeVertexNormals();
    } else if (key === 'x_slash_plane') {
      g = new THREE.PlaneGeometry(2.6, 0.52);
    } else if (key === 'spear_plane') {
      g = new THREE.PlaneGeometry(0.36, 3.6);
      g.translate(0, 1.8, 0);
    } else if (key === 'sunburst_plane') {
      g = new THREE.PlaneGeometry(0.68, 3.4);
      g.translate(0, 1.5, 0);
    } else if (key === 'dragon_body') {
      // Изящное извивающееся тело Восточного Нефритового Дракона (1.18 витка, граненый хребет, плавный тонкий хвост!)
      const pts = [];
      const steps = 56;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const a = t * Math.PI * 2.28;
        const rad = 1.56 + Math.sin(t * Math.PI * 4.0) * 0.11 - t * 0.06;
        const y = 0.12 + t * 0.78 + Math.sin(t * Math.PI * 5.0) * 0.11;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 76, 0.135, 8, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        // Плавный заострённый хвост, мощное мускулистое туловище, благородная тонкая шея перед головой
        const tailT = Math.pow(Math.min(1, u / 0.32), 0.75);
        const torsoT = 0.85 + 0.22 * Math.sin(u * Math.PI);
        const neckT = 1.0 - Math.max(0, (u - 0.80) / 0.20) * 0.30;
        const scale = Math.max(0.06, tailT * torsoT * neckT);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * scale, cPt.y + (pos.getY(i) - cPt.y) * scale * 0.88, cPt.z + (pos.getZ(i) - cPt.z) * scale);
      }
      g.computeVertexNormals();
    } else if (key === 'dragon_antler') {
      // Ветвистый рог Восточного Дракона (изгибается элегантно назад вдоль шеи!)
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.06, 0.14, -0.14),
        new THREE.Vector3(0.11, 0.22, -0.34),
        new THREE.Vector3(0.15, 0.34, -0.52)
      ]);
      g = new THREE.TubeGeometry(curve, 14, 0.028, 6, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.14, 1.0 - u * 0.85);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * taper, cPt.y + (pos.getY(i) - cPt.y) * taper, cPt.z + (pos.getZ(i) - cPt.z) * taper);
      }
      g.computeVertexNormals();
    } else if (key === 'dragon_whisker') {
      // Длинный изогнутый золотой ус Восточного Дракона
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.12, -0.02, 0.08),
        new THREE.Vector3(0.24, 0.04, -0.06),
        new THREE.Vector3(0.32, -0.05, -0.26)
      ]);
      g = new THREE.TubeGeometry(curve, 14, 0.013, 5, false);
      g.computeVertexNormals();
    } else if (key === 'dragon_fin_blade') {
      // Острый серповидный спинной шип-плавник, направленный назад!
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(-0.08, 0.12, -0.22, 0.18);
      sh.quadraticCurveTo(-0.10, 0.04, -0.14, 0);
      sh.closePath();
      g = new THREE.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: false });
      g.translate(0, 0, -0.011);
      g.computeVertexNormals();
    } else if (key === 'vault_gate_plate') {
      // Тяжёлая скошенная железная створка Саркофага Повелителя Бездны (шарнир ровно в y = 0!)
      g = new THREE.BoxGeometry(0.92, 0.96, 0.09);
      g.translate(0, 0.48, 0);
    } else if (key === 'overlord_sq_frame') {
      // Чёткий гранёный квадратный замок-рама Реликвария (4 стороны, кованая фаска!)
      g = new THREE.TorusGeometry(1.52, 0.058, 6, 4);
      g.rotateX(Math.PI / 2);
    } else if (key === 'abyss_mini_cube') {
      // Миниатюрный 3D-кубик Бездны для парящих частиц!
      g = new THREE.BoxGeometry(0.15, 0.15, 0.15);
    } else if (key === 'abyss_plume_strip') {
      // Вертикальная слегка изогнутая лента тёмно-багрового дыма Бездны
      g = new THREE.CylinderGeometry(0.26, 0.08, 1.55, 10, 4, true);
      g.translate(0, 0.78, 0);
    } else if (key === 'dragon_skull') {
      g = new THREE.BoxGeometry(0.24, 0.18, 0.28);
    } else if (key === 'dragon_snout') {
      g = new THREE.BoxGeometry(0.18, 0.11, 0.28);
    } else if (key === 'dragon_bridge') {
      g = new THREE.BoxGeometry(0.06, 0.05, 0.24);
    } else if (key === 'dragon_jaw') {
      g = new THREE.BoxGeometry(0.15, 0.06, 0.25);
    } else if (key === 'dragon_mouth') {
      g = new THREE.BoxGeometry(0.12, 0.06, 0.20);
    } else if (key === 'dragon_fang') {
      g = new THREE.ConeGeometry(0.018, 0.07, 4);
    } else if (key === 'dragon_brow') {
      g = new THREE.BoxGeometry(0.07, 0.045, 0.14);
    } else if (key === 'dragon_eye') {
      g = new THREE.SphereGeometry(0.030, 8, 8);
    } else if (key === 'dragon_pearl') {
      g = new THREE.IcosahedronGeometry(0.20, 2);
    } else if (key === 'halo_torus') {
      g = new THREE.TorusGeometry(0.98, 0.056, 14, 56);
    } else if (key === 'astro_ring') {
      g = new THREE.RingGeometry(1.28, 1.62, 64, 1);
    } else if (key === 'dragon_scale_gem') {
      const pts = [
        new THREE.Vector2(0.001, -0.22),
        new THREE.Vector2(0.12,  -0.04),
        new THREE.Vector2(0.09,   0.14),
        new THREE.Vector2(0.001,  0.28)
      ];
      g = new THREE.LatheGeometry(pts, 5);
      g.computeVertexNormals();
    } else {
      g = GET_EPIC_GEOM(THREE, key);
    }
    EPIC_GEOM_CACHE[key] = g;
    return g;
  }

  // GLSL-шейдер Легендарных Арен на бархате (9 высококонтрастных многослойных режимов!)
  const LEGEND_FIELD_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform float uStyle;
    uniform float uAlpha;
    uniform float uPulse;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform vec3 uColC;

    float sq(float x) { return x * x; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0; float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = p * 2.04 + vec2(11.3, 6.9);
        amp *= 0.5;
      }
      return v;
    }
    float sdSeg(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
      return length(pa - ba * h);
    }
    mat2 rot2(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, -s, s, c);
    }

    void main() {
      // Строгая маска 8-угольного лотка в мировых координатах — аура НИКОГДА не вылезает за деревянные бортики!
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.90, octD);
      if (trayMask < 0.01) discard;

      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float edgeFade = smoothstep(1.0, 0.18, r);
      float coreGlow = exp(-r * r * 4.6);

      vec3 col = vec3(0.0);
      float alpha = 0.0;

`;
  const LEGEND_FIELD_FRAG_TAIL = `

      gl_FragColor = vec4(col, clamp(alpha * trayMask, 0.0, 0.94));
    }
  `;
  const LEGEND_FIELD_FRAG_CASES = {
    0: `
        // 0: Драконья Магма — острые вулканические трещины и кипящая кальдера
        float n = fbm(p * 4.2 + vec2(uTime * 0.24, -uTime * 0.18));
        float n2 = fbm(p * 8.2 - vec2(uTime * 0.44, uTime * 0.32));
        float crack = exp(-abs(n - 0.50) * 32.0) + 0.85 * exp(-abs(n2 - 0.50) * 34.0);
        float lavaRing = exp(-sq((r - 0.72 + (n - 0.5) * 0.10) * 14.0));
        float heatWave = exp(-sq((r - fract(uTime * 0.42) * 0.92) * 15.0)) * edgeFade;
        col = mix(uColC, uColB, n * 0.75 + lavaRing * 0.7) + uColA * (crack * 1.15 + heatWave * 0.65 + coreGlow * 0.55);
        alpha = ((n * 0.44 + crack * 0.88 + heatWave * 0.42) * edgeFade + lavaRing * 0.68 + coreGlow * 0.52) * uAlpha;
      `,
    1: `
        // 1: Ангельский Свет — благородная золотая 12-лучевая корона без слепящего белого засвета!
        float n = fbm(p * 3.0 - uTime * 0.24);
        float rays1 = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 - uTime * 0.85)), 5.0) * smoothstep(0.96, 0.18, r);
        float halo1 = exp(-sq((r - 0.76) * 26.0));
        float halo2 = exp(-sq((r - 0.52) * 24.0));
        float spark = pow(max(0.0001, noise(p * 16.0 + uTime * 0.65)), 7.0) * edgeFade;
        col = mix(uColC, uColB, n * 0.55 + rays1 * 0.65) + uColA * (rays1 * 0.62 + halo1 * 0.82 + halo2 * 0.58 + spark * 1.3 + coreGlow * 0.52);
        alpha = ((n * 0.26 + rays1 * 0.52) * edgeFade + halo1 * 0.72 + halo2 * 0.50 + coreGlow * 0.48) * uAlpha * 0.86;
      `,
    2: `
        // 2: Адское Пламя — РЕЗКАЯ ГОРЯЩАЯ ПЕНТАГРАММА на GPU + тонкое двойное огненное кольцо!
        vec2 rp = rot2(uTime * 0.28) * p;
        float R = 0.74;
        vec2 v0 = vec2(0.0, R);
        vec2 v1 = vec2(R * 0.9511,  R * 0.3090);
        vec2 v2 = vec2(R * 0.5878, -R * 0.8090);
        vec2 v3 = vec2(-R * 0.5878, -R * 0.8090);
        vec2 v4 = vec2(-R * 0.9511,  R * 0.3090);
        float dStar = min(sdSeg(rp, v0, v2), min(sdSeg(rp, v2, v4), min(sdSeg(rp, v4, v1), min(sdSeg(rp, v1, v3), sdSeg(rp, v3, v0)))));
        float n = fbm(p * 4.5 + vec2(0.0, -uTime * 1.05));
        float starGlow = exp(-dStar * 36.0) * (0.88 + 0.32 * sin(uTime * 7.0 + n * 5.0));
        float ringOut = exp(-sq((r - 0.76 + (n - 0.5) * 0.03) * 24.0));
        float ringIn  = exp(-sq((r - 0.67) * 26.0));
        float flame = n * smoothstep(0.95, 0.30, r) * (0.55 + 0.45 * sin(ang * 8.0 - uTime * 3.8));
        col = mix(uColC, uColB, flame + ringOut * 0.82) + uColA * (starGlow * 1.35 + ringOut * 0.85 + ringIn * 0.62 + coreGlow * 0.36);
        alpha = clamp((starGlow * 1.15 + ringOut * 0.84 + ringIn * 0.58 + flame * 0.44 * edgeFade + coreGlow * 0.38) * uAlpha, 0.0, 0.94);
      `,
    3: `
        // 3: Кузница Дварфов — пылающий 8-угольный горн наковальни + рунические сектора кузницы!
        vec2 rp = rot2(-uTime * 0.24) * p;
        float oct = max(max(abs(rp.x), abs(rp.y)), (abs(rp.x) + abs(rp.y)) * 0.7071);
        float frame1 = exp(-sq((oct - 0.74) * 26.0));
        float frame2 = exp(-sq((oct - 0.56) * 26.0));
        float spokes = pow(max(0.0001, 0.5 + 0.5 * cos(atan(rp.y, rp.x) * 8.0)), 12.0) * smoothstep(0.77, 0.54, oct) * smoothstep(0.42, 0.58, oct);
        float n = fbm(p * 4.2 + uTime * 0.38);
        float forgeGlow = (0.76 + 0.24 * sin(uTime * 3.8)) * exp(-r * r * 3.2);
        col = mix(uColC, uColB, n * 0.72 + forgeGlow * 0.65) + uColA * (frame1 * 1.05 + frame2 * 0.82 + spokes * 1.15 + forgeGlow * 0.52);
        alpha = ((n * 0.38 + forgeGlow * 0.48) * edgeFade + frame1 * 0.84 + frame2 * 0.66 + spokes * 0.74) * uAlpha;
      `,
    4: `
        // 4: Крылья Серафима — тонкий царственный золотой 6-лучевой узор и двойное кольцо без белого засвета!
        float n = fbm(p * 3.2 + uTime * 0.22);
        float wing6 = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 6.0 - uTime * 0.48)), 4.2) * smoothstep(0.96, 0.16, r);
        float cross4 = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 4.0 + uTime * 0.32)), 10.0) * smoothstep(0.92, 0.10, r);
        float ring = exp(-sq((r - 0.68) * 26.0));
        float ring2 = exp(-sq((r - 0.82) * 28.0));
        col = mix(uColC, uColB, n * 0.45 + wing6 * 0.72) + uColA * (cross4 * 0.92 + ring * 0.84 + ring2 * 0.62 + coreGlow * 0.55);
        alpha = ((wing6 * 0.56 + cross4 * 0.50 + n * 0.24) * edgeFade + ring * 0.76 + ring2 * 0.56 + coreGlow * 0.48) * uAlpha * 0.86;
      `,
    5: `
        // 5: Куб Повелителя Бездны — БЕЗДОННАЯ ГЕОМЕТРИЧЕСКАЯ ШАХТА-РЕЛИКВАРИЙ (4 уходящих в глубину яруса-квадрата с багровыми замками!)
        float n = fbm(p * 4.6 - vec2(uTime * 0.32, uTime * 0.24));
        float n2 = fbm(p * 9.0 + vec2(uTime * 0.52, -uTime * 0.40));
        // 4 концентрических вращающихся квадратных яруса, бесконечно уходящих в бездну!
        float tiers = 0.0;
        float hotSeam = 0.0;
        for (int k = 0; k < 4; k++) {
          float kf = float(k);
          float ph = fract(kf * 0.25 - uTime * 0.26);
          float radSq = 0.18 + ph * 0.66;
          float twist = ph * 0.7854 * (mod(kf, 2.0) < 0.5 ? 1.0 : -1.0) + uTime * 0.16;
          vec2 qp = rot2(twist) * p;
          float sqD = max(abs(qp.x), abs(qp.y));
          float fadeT = smoothstep(0.0, 0.16, ph) * (1.0 - smoothstep(0.72, 1.0, ph));
          tiers += exp(-sq((sqD - radSq) * 34.0)) * fadeT;
          // 4 угловых замка-кристалла на каждом ярусе
          float diag = abs(abs(qp.x) - abs(qp.y));
          hotSeam += exp(-sq((sqD - radSq) * 42.0)) * exp(-diag * 22.0) * fadeT;
        }
        // Тонкие раскалённые трещины разлома по внешнему краю шахты
        float rimMask = smoothstep(0.45, 0.76, r) * (1.0 - smoothstep(0.78, 0.98, r));
        float fissure = exp(-abs(n2 - 0.50) * 34.0) * rimMask;
        float rimRing = exp(-sq((r - 0.80 + (n - 0.5) * 0.04) * 28.0));
        vec3 abyssDark   = vec3(0.24, 0.02, 0.04);
        vec3 crimsonGlow = vec3(0.86, 0.10, 0.08);
        vec3 moltenGold  = vec3(1.00, 0.52, 0.16);
        col = abyssDark * (n * 0.55) + crimsonGlow * (tiers * 0.95 + rimRing * 0.85 + fissure * 1.15) + moltenGold * (hotSeam * 1.40 + fissure * 0.65);
        alpha = clamp((tiers * 0.88 + hotSeam * 0.85 + rimRing * 0.78 + fissure * 0.82 + n * 0.28 * edgeFade) * uAlpha, 0.0, 0.92);
      `,
    6: `
        // 6: Огненная Руна — чёткая тройная золотая руническая астролябия с 12 делениями
        float n = fbm(p * 3.6 + uTime * 0.28);
        float r1 = exp(-sq((r - 0.78) * 28.0));
        float r2 = exp(-sq((r - 0.58) * 28.0));
        float r3 = exp(-sq((r - 0.38) * 26.0));
        float ticks = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 + uTime * 0.95)), 10.0) * smoothstep(0.80, 0.70, r) * smoothstep(0.54, 0.64, r);
        float wave = exp(-sq((r - fract(uTime * 0.40) * 0.92) * 18.0)) * edgeFade;
        col = mix(uColC, uColB, n * 0.60 + wave * 0.55) + uColA * (r1 * 0.95 + r2 * 0.85 + r3 * 0.72 + ticks * 1.20 + wave * 0.55 + coreGlow * 0.45);
        alpha = (r1 * 0.82 + r2 * 0.74 + r3 * 0.62 + ticks * 0.82 + (n * 0.30 + wave * 0.40) * edgeFade + coreGlow * 0.42) * uAlpha;
      `,
    7: `
        // 7: Крылья Феникса — вихревое Гнездо Возрождения из огня и пепла
        float sw = ang + r * 2.3 - uTime * 1.20;
        float n = fbm(vec2(cos(sw), sin(sw)) * r * 3.0 + uTime * 0.52);
        float plumes = pow(max(0.0001, 0.5 + 0.5 * sin(ang * 8.0 - r * 5.0 - uTime * 2.6 + n * 3.6)), 3.2) * edgeFade;
        float fireRing = exp(-sq((r - 0.72 + (n - 0.5) * 0.08) * 18.0));
        col = mix(uColC, uColB, n * 0.75 + plumes * 0.65) + uColA * (plumes * 0.88 + fireRing * 0.95 + coreGlow * 0.62);
        alpha = ((plumes * 0.72 + n * 0.42) * edgeFade + fireRing * 0.78 + coreGlow * 0.54) * uAlpha;
      `,
    8: `
        // 8: Нефритовый Дракон — глубокий восточный нефритовый вихрь Ци + тонкое чёткое золотое кольцо (0 белого засвета!)
        float sw = ang + 3.4 / (r + 0.36) + uTime * 0.95;
        float arms = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 2.0)), 2.6);
        float n = fbm(vec2(cos(sw * 0.5), sin(sw * 0.5)) * r * 3.4 + uTime * 0.28);
        float goldRim = exp(-sq((r - 0.78) * 30.0));
        float goldIn  = exp(-sq((r - 0.54) * 30.0)) * (0.55 + 0.45 * sin(ang * 8.0 - uTime * 1.1));
        vec3 deepJade = vec3(0.05, 0.36, 0.34);
        vec3 brightJade = vec3(0.24, 0.82, 0.72);
        col = mix(deepJade, brightJade, arms * 0.68 + n * 0.38) + uColC * (goldRim * 0.95 + goldIn * 0.70);
        alpha = ((arms * 0.52 + n * 0.32) * edgeFade + goldRim * 0.78 + goldIn * 0.52 + coreGlow * 0.34) * uAlpha * 0.88;
      `
  };

  // GLSL-шейдер обрезанного по лотку тёмного ожога + лёгкой вторичной печати для неосновных Легендарных кубов!
  const LEGEND_SCORCH_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uOpacity;
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.94, octD);
      if (trayMask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float a = smoothstep(1.0, 0.18, r) * uOpacity * trayMask;
      gl_FragColor = vec4(0.03, 0.01, 0.008, a);
    }
  `;

  const LEGEND_MINOR_RING_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform float uAlpha;
    float sq(float x) { return x * x; }
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.94, octD);
      if (trayMask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float ring = exp(-sq((r - 0.66) * 24.0));
      float dash = 0.55 + 0.45 * sin(ang * 8.0 - uTime * 2.2);
      float glow = exp(-r * r * 5.0) * 0.42;
      vec3 col = mix(uColB, uColA, ring * 0.7 + dash * 0.3);
      float a = (ring * (0.55 + 0.45 * dash) + glow) * uAlpha * trayMask;
      gl_FragColor = vec4(col, clamp(a, 0.0, 0.85));
    }
  `;

  // GLSL-шейдер пылающих серповидных крыльев Феникса и фонтанов кипящей лавы!
  const LEGEND_FLAME_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    uniform float uTime;
    uniform vec3 uColRoot;
    uniform vec3 uColMid;
    uniform vec3 uColTip;
    uniform float uOpacity;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      float n1 = noise(vec2(vUv.x * 7.5 - uTime * 4.8, vUv.y * 5.2 + uTime * 1.4));
      float n2 = noise(vec2(vUv.x * 14.0 - uTime * 6.5, vUv.y * 9.0 - uTime * 1.8));
      float turb = n1 * 0.65 + n2 * 0.35;
      float rib = exp(-abs(vUv.y - 0.5) * 11.0);
      vec3 c1 = mix(uColRoot, uColMid, smoothstep(0.04, 0.50, vUv.x + turb * 0.22));
      vec3 col = mix(c1, uColTip, smoothstep(0.42, 0.92, vUv.x + turb * 0.24)) + uColTip * rib * 0.65;
      float edgeSoft = smoothstep(0.0, 0.10, vUv.x) * (0.72 + 0.28 * turb);
      gl_FragColor = vec4(col, clamp(edgeSoft * uOpacity, 0.0, 0.98));
    }
  `;

  // GLSL-шейдер индивидуальных факелов пламени (для 5 вершин Пентаграммы Ада!)
  const LEGEND_PILLAR_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    uniform float uTime;
    uniform float uMode; // 0=pentagram_torch, 1=lava_jet, 2=jade_mist
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform float uOpacity;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      float fres = pow(max(0.0001, 1.0 - abs(dot(normalize(vNormal), normalize(vViewDir)))), 1.4);
`;
  const LEGEND_PILLAR_FRAG_TAIL = `
    }
  `;
  const LEGEND_PILLAR_FRAG_CASES = {
    0: `
        // Острый вихревой костёр в вершине Пентаграммы
        float n1 = noise(vec2(vUv.x * 7.0, vUv.y * 5.0 - uTime * 5.5));
        float n2 = noise(vec2(vUv.x * 13.0 + uTime * 1.2, vUv.y * 9.0 - uTime * 7.2));
        float flame = smoothstep(0.20 + vUv.y * 0.65, 0.84, n1 * 0.6 + n2 * 0.45);
        vec3 col = mix(uColB, uColA, flame * 0.72 + (1.0 - vUv.y) * 0.48);
        float a = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.12, vUv.y) * flame * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
      `,
    1: `
        // Жидкий поток кипящей лавы вдоль параболической дуги фонтана!
        float flow = noise(vec2(vUv.x * 8.5 - uTime * 3.6, vUv.y * 4.0 + uTime * 0.8));
        float hot = pow(max(0.0001, flow), 1.6);
        vec3 col = mix(uColB, uColA, hot * 0.85 + fres * 0.35);
        float endFade = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
        gl_FragColor = vec4(col, clamp((0.68 + 0.32 * hot) * endFade * uOpacity, 0.0, 0.96));
      `,
    2: `
        // Нефритовый восточный туман-облако Ци
        float n = noise(vec2(vUv.x * 8.0 - uTime * 1.4, vUv.y * 4.0 - uTime * 1.6));
        float band = pow(max(0.0001, 0.5 + 0.5 * sin(vUv.x * 12.566 + vUv.y * 5.0 - uTime * 2.4)), 2.8);
        vec3 col = mix(uColB, uColA, band * 0.65 + n * 0.35);
        float a = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.18, vUv.y) * (0.28 + 0.72 * band) * (0.35 + 0.65 * fres) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.76));
      `,
    3: `
        // 3: Тёмно-багровая дымная энергия Бездны из швов Саркофага Повелителя!
        float n1 = noise(vec2(vUv.x * 6.0 + uTime * 0.5, vUv.y * 4.5 - uTime * 2.6));
        float n2 = noise(vec2(vUv.x * 12.0 - uTime * 0.7, vUv.y * 7.5 - uTime * 3.8));
        float wisp = smoothstep(0.28 + vUv.y * 0.45, 0.85, n1 * 0.6 + n2 * 0.45);
        float vFade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.16, vUv.y);
        vec3 col = mix(uColB, uColA, pow(max(0.0001, wisp), 1.6) * 0.85 + fres * 0.35);
        float a = vFade * wisp * (0.45 + 0.55 * fres) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.84));
      `
  };

  function CREATE_LEGEND_FIELD_MAT(THREE, prof) {
    const stIdx = Math.round(prof.legendFieldStyle ?? 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: GET_MICRO_FRAG('lf', LEGEND_FIELD_FRAG_HEAD, LEGEND_FIELD_FRAG_CASES, LEGEND_FIELD_FRAG_TAIL, stIdx),
      customProgramCacheKey: () => 'dfx_lf_' + stIdx,
      uniforms: {
        uTime:  { value: 0 },
        uStyle: { value: stIdx },
        uAlpha: { value: 0.98 },
        uPulse: { value: 0.5 },
        uColA:  { value: new THREE.Color(prof.epicColA || '#ffffff') },
        uColB:  { value: new THREE.Color(prof.epicColB || '#f97316') },
        uColC:  { value: new THREE.Color(prof.epicColC || '#450a0a') }
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }

  function CREATE_LEGEND_FLAME_WING_MAT(THREE, colRoot, colMid, colTip, opacity = 0.95) {
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: LEGEND_FLAME_FRAG,
      customProgramCacheKey: () => 'dfx_lfw',
      uniforms: {
        uTime:    { value: 0 },
        uColRoot: { value: new THREE.Color(colRoot) },
        uColMid:  { value: new THREE.Color(colMid) },
        uColTip:  { value: new THREE.Color(colTip) },
        uOpacity: { value: opacity }
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
  }

  function CREATE_LEGEND_PILLAR_MAT(THREE, mode, colA, colB, opacity = 0.80) {
    const mIdx = Math.round(mode || 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_RIBBON_VERT,
      fragmentShader: GET_MICRO_FRAG('lp', LEGEND_PILLAR_FRAG_HEAD, LEGEND_PILLAR_FRAG_CASES, LEGEND_PILLAR_FRAG_TAIL, mIdx),
      customProgramCacheKey: () => 'dfx_lp_' + mIdx,
      uniforms: {
        uTime:    { value: 0 },
        uMode:    { value: mIdx },
        uColA:    { value: new THREE.Color(colA) },
        uColB:    { value: new THREE.Color(colB) },
        uOpacity: { value: opacity }
      },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending
    });
  }

  function CREATE_LEGEND_SCORCH_MAT(THREE, opacity = 0.78) {
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: LEGEND_SCORCH_FRAG,
      customProgramCacheKey: () => 'dfx_lsc',
      uniforms: { uOpacity: { value: opacity } },
      transparent: true, depthWrite: false
    });
  }

  function CREATE_LEGEND_MINOR_RING_MAT(THREE, prof) {
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: LEGEND_MINOR_RING_FRAG,
      customProgramCacheKey: () => 'dfx_lmr',
      uniforms: {
        uTime:  { value: 0 },
        uColA:  { value: new THREE.Color(prof.epicColA || prof.particleCol || '#fde047') },
        uColB:  { value: new THREE.Color(prof.epicColB || prof.emissiveHex || '#f97316') },
        uAlpha: { value: 0.72 }
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }

  // ================================================================
  // СБОРКА 9 УНИКАЛЬНЫХ НЕПОВТОРЯЮЩИХСЯ ЛЕГЕНДАРНЫХ 3D-КОМПОЗИЦИЙ
  // • grp       — привязана к самому кубу (ВЗЛЕТАЕТ вместе с крылатым кубом!)
  // • groundGrp — привязана к точке посадки на бархате (копья, скалы, наковальня, цепи Пентаграммы!)
  // ================================================================
  function BUILD_LEGEND_3D_RIG(THREE, prof, dieScale, dieIdx, orderIdx) {
    const rigKind = prof.legend3dRig || 'none';
    if (rigKind === 'none') return null;

    const grp = new THREE.Group();
    const groundGrp = new THREE.Group();
    grp.scale.setScalar(0.001);
    groundGrp.scale.setScalar(0.001);
    const mats = [];
    const shaderMats = [];
    const subItems = [];
    const spinObjs = [];
    const wingPivots = [];
    const hammerPivots = [];
    let rigExtraVaultGates = null;
    const starTex = GET_EPIC_STAR_SPRITE(THREE);

    const buildWingSide = (sideSign, featherMat, geomKey, tierCfg) => {
      const pivot = new THREE.Group();
      pivot.position.set(sideSign * (tierCfg.xOff || 0.64), tierCfg.yOff || 0.10, tierCfg.zOff || -0.18);
      const nFeathers = tierCfg.count || 6;
      const bladeG = GET_LEGEND_GEOM(THREE, geomKey);
      for (let f = 0; f < nFeathers; f++) {
        const u = nFeathers === 1 ? 0.5 : f / (nFeathers - 1);
        const m = new THREE.Mesh(bladeG, featherMat);
        const len = (tierCfg.lenMax || 1.38) - u * (tierCfg.lenDrop || 0.46);
        const angZ = (tierCfg.angStart || 0.72) - u * (tierCfg.angSpread || 1.02);
        m.scale.set(sideSign * len, tierCfg.width || 1.0, 1);
        m.rotation.z = sideSign * angZ;
        m.rotation.y = -sideSign * (0.14 + u * 0.16);
        m.position.set(0, -u * 0.14, -f * 0.024);
        pivot.add(m);
      }
      grp.add(pivot);
      wingPivots.push({
        pivot, side: sideSign,
        baseYRot: -sideSign * (tierCfg.sweepY || 0.22),
        baseZRot: sideSign * (tierCfg.tiltZ || 0.06),
        amp: tierCfg.flapAmp || 0.26,
        spd: tierCfg.flapSpd || 2.3,
        ph: (tierCfg.ph || 0) + orderIdx * 0.7
      });
    };

    if (rigKind === 'seraph_six_wings') {
      // 🕊️ 1. КРЫЛЬЯ СЕРАФИМА (ВЗЛЕТАЕТ!): 6 текстурированных бело-золотых 3D-крыльев + Двойные Кольца Офанимов с 12 золотыми «очами» + соборные веерные лучи!
      const fTex = GET_LEGEND_PROP_TEX(THREE, 'feather_seraph');
      const wingMat = new THREE.MeshPhysicalMaterial({
        map: fTex, alphaTest: 0.15, transparent: true,
        color: new THREE.Color('#fff9dc'), emissive: new THREE.Color('#f5c842'), emissiveIntensity: 0.52,
        roughness: 0.14, metalness: 0.65, clearcoat: 1.0, side: THREE.DoubleSide
      });
      const ophanMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fae284'), emissive: new THREE.Color('#e0a024'),
        emissiveIntensity: 0.75, roughness: 0.06, metalness: 0.96, clearcoat: 1.0
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const rayMat = new THREE.MeshBasicMaterial({
        map: GET_LEGEND_PROP_TEX(THREE, 'light_spear'), color: 0xfff8cc,
        transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      mats.push(wingMat, ophanMat, eyeMat, rayMat);

      // 3 яруса величественных крыльев Серафима (верхняя пара взмывает вверх, средняя — широко в стороны, нижняя — вниз!)
      buildWingSide(-1, wingMat, 'wing_feather_blade', { count: 5, lenMax: 1.48, lenDrop: 0.34, angStart: 1.02, angSpread: 0.48, yOff: 0.36, zOff: -0.24, width: 1.04, flapAmp: 0.24, flapSpd: 2.2, ph: 0.0 });
      buildWingSide( 1, wingMat, 'wing_feather_blade', { count: 5, lenMax: 1.48, lenDrop: 0.34, angStart: 1.02, angSpread: 0.48, yOff: 0.36, zOff: -0.24, width: 1.04, flapAmp: 0.24, flapSpd: 2.2, ph: 0.0 });
      buildWingSide(-1, wingMat, 'wing_feather_blade', { count: 5, lenMax: 1.62, lenDrop: 0.36, angStart: 0.32, angSpread: 0.50, yOff: 0.10, zOff: -0.14, width: 1.12, flapAmp: 0.28, flapSpd: 2.2, ph: 0.42 });
      buildWingSide( 1, wingMat, 'wing_feather_blade', { count: 5, lenMax: 1.62, lenDrop: 0.36, angStart: 0.32, angSpread: 0.50, yOff: 0.10, zOff: -0.14, width: 1.12, flapAmp: 0.28, flapSpd: 2.2, ph: 0.42 });
      buildWingSide(-1, wingMat, 'wing_feather_blade', { count: 4, lenMax: 1.18, lenDrop: 0.28, angStart: -0.32, angSpread: 0.42, yOff: -0.14, zOff: -0.06, width: 0.92, flapAmp: 0.22, flapSpd: 2.2, ph: 0.84 });
      buildWingSide( 1, wingMat, 'wing_feather_blade', { count: 4, lenMax: 1.18, lenDrop: 0.28, angStart: -0.32, angSpread: 0.42, yOff: -0.14, zOff: -0.06, width: 0.92, flapAmp: 0.22, flapSpd: 2.2, ph: 0.84 });

      // Двойные пересекающиеся золотые Кольца Офанимов с 12 сияющими глазами-кристаллами позади парящего куба!
      const torG = GET_LEGEND_GEOM(THREE, 'halo_torus');
      const eyeG = GET_LEGEND_GEOM(THREE, 'lava_shard');
      for (let ri = 0; ri < 2; ri++) {
        const ringG = new THREE.Group();
        const tm = new THREE.Mesh(torG, ophanMat);
        tm.scale.setScalar(1.32 + ri * 0.22);
        ringG.add(tm);
        for (let e = 0; e < 6; e++) {
          const a = (Math.PI * 2 * e) / 6;
          const rE = (1.32 + ri * 0.22) * 0.98;
          const em = new THREE.Mesh(eyeG, eyeMat);
          em.position.set(Math.cos(a) * rE, Math.sin(a) * rE, 0);
          em.scale.setScalar(0.72);
          ringG.add(em);
        }
        ringG.position.z = -0.32;
        ringG.rotation.set(ri === 0 ? 0.32 : -0.32, ri === 0 ? 0.24 : -0.24, 0);
        grp.add(ringG);
        spinObjs.push({ obj: ringG, spd: ri === 0 ? 0.92 : -0.78, axis: 'z' });
      }

      // Веер из 8 небесных лучей света, расходящихся из-за спины Серафима!
      const sbG = GET_LEGEND_GEOM(THREE, 'sunburst_plane');
      for (let k = 0; k < 8; k++) {
        const rm = new THREE.Mesh(sbG, rayMat);
        rm.position.z = -0.40;
        rm.rotation.z = (Math.PI * 2 * k) / 8;
        grp.add(rm);
      }

    } else if (rigKind === 'angel_solar') {
      // ☀️ 2. АНГЕЛЬСКИЙ СВЕТ (ВЗЛЕТАЕТ!): 2 соборных янтарных крыла + 12-лучевая Солнечная Корона + Солнечный Диск + 6 Копий Рассвета на полу!
      const fTex = GET_LEGEND_PROP_TEX(THREE, 'feather_solar');
      const wingMat = new THREE.MeshPhysicalMaterial({
        map: fTex, alphaTest: 0.15, transparent: true,
        color: new THREE.Color('#ffe89c'), emissive: new THREE.Color('#f59e0b'), emissiveIntensity: 0.65,
        roughness: 0.12, metalness: 0.58, clearcoat: 1.0, side: THREE.DoubleSide
      });
      const crownMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fff2a6'), emissive: new THREE.Color('#ffbe28'),
        emissiveIntensity: 1.05, roughness: 0.06, metalness: 0.96, clearcoat: 1.0
      });
      const coronaMat = new THREE.SpriteMaterial({
        map: GET_LEGEND_PROP_TEX(THREE, 'solar_corona'), color: 0xffe88a,
        transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false
      });
      const spearMat = new THREE.MeshBasicMaterial({
        map: GET_LEGEND_PROP_TEX(THREE, 'light_spear'), color: 0xffdf78,
        transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      mats.push(wingMat, crownMat, coronaMat, spearMat);

      // 2 пышных янтарно-солнечных крыла Ангела
      buildWingSide(-1, wingMat, 'wing_feather_blade', { count: 7, lenMax: 1.56, lenDrop: 0.54, angStart: 0.82, angSpread: 1.18, yOff: 0.16, width: 1.12, flapAmp: 0.24, flapSpd: 2.0 });
      buildWingSide( 1, wingMat, 'wing_feather_blade', { count: 7, lenMax: 1.56, lenDrop: 0.54, angStart: 0.82, angSpread: 1.18, yOff: 0.16, width: 1.12, flapAmp: 0.24, flapSpd: 2.0 });

      // 12-лучевая Солнечная Корона-Нимб, парящая прямо над взлетевшим кубом!
      const sunCrown = new THREE.Group();
      const tor = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'halo_torus'), crownMat);
      tor.rotation.x = Math.PI / 2;
      sunCrown.add(tor);
      const spG = GET_LEGEND_GEOM(THREE, 'lava_shard');
      for (let k = 0; k < 12; k++) {
        const a = (Math.PI * 2 * k) / 12;
        const ray = new THREE.Mesh(spG, crownMat);
        ray.position.set(Math.cos(a) * 1.12, 0.06, Math.sin(a) * 1.12);
        ray.rotation.z = -Math.cos(a) * 1.25; ray.rotation.x = Math.sin(a) * 1.25;
        ray.scale.set(0.55, k % 2 === 0 ? 1.55 : 0.95, 0.55);
        sunCrown.add(ray);
      }
      sunCrown.position.y = 1.26;
      grp.add(sunCrown);
      spinObjs.push({ obj: sunCrown, spd: 0.65 });
      subItems.push({ obj: sunCrown, baseY: 1.26, ph: 0.4, noSpinY: true });

      // Сияющий Солнечный Диск-Корона позади куба!
      const sunSp = new THREE.Sprite(coronaMat);
      sunSp.scale.set(3.4, 3.4, 1);
      sunSp.position.set(0, 0.14, -0.38);
      grp.add(sunSp);
      subItems.push({ obj: sunSp, baseY: 0.14, ph: 0.8, twinkle: true, baseScale: 3.4 });

      // 6 вертикальных Золотых Копий Рассвета на ПОЛУ (groundGrp), окружающих точку взлёта!
      const spearG = GET_LEGEND_GEOM(THREE, 'spear_plane');
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const spGrp = new THREE.Group();
        spGrp.position.set(Math.cos(a) * 1.72, 0.02, Math.sin(a) * 1.72);
        const p1 = new THREE.Mesh(spearG, spearMat);
        const p2 = new THREE.Mesh(spearG, spearMat); p2.rotation.y = Math.PI / 2;
        spGrp.add(p1, p2);
        groundGrp.add(spGrp);
      }

    } else if (rigKind === 'phoenix_fire_wings') {
      // 🔥 3. КРЫЛЬЯ ФЕНИКСА (ВЗРЫВ ВОЗРОЖДЕНИЯ + ВЗЛЁТ!): Серповидные двухъярусные GLSL-крылья огня + огненный хвост вниз к пепелищу!
      const flameOuter = CREATE_LEGEND_FLAME_WING_MAT(THREE, '#7a040a', '#ff340a', '#fff478', 0.96);
      const flameInner = CREATE_LEGEND_FLAME_WING_MAT(THREE, '#c4120c', '#ff8c14', '#ffffff', 0.90);
      const tailMat    = CREATE_EPIC_RIBBON_MAT(THREE, 0, '#fff078', '#e6240c', 0.94);
      mats.push(flameOuter, flameInner, tailMat); shaderMats.push(flameOuter, flameInner, tailMat);

      buildWingSide(-1, flameOuter, 'phoenix_scythe_plume', { count: 7, lenMax: 1.54, lenDrop: 0.50, angStart: 0.86, angSpread: 1.24, yOff: 0.20, zOff: -0.22, width: 1.15, flapAmp: 0.30, flapSpd: 2.8 });
      buildWingSide( 1, flameOuter, 'phoenix_scythe_plume', { count: 7, lenMax: 1.54, lenDrop: 0.50, angStart: 0.86, angSpread: 1.24, yOff: 0.20, zOff: -0.22, width: 1.15, flapAmp: 0.30, flapSpd: 2.8 });
      buildWingSide(-1, flameInner, 'phoenix_scythe_plume', { count: 5, lenMax: 1.18, lenDrop: 0.38, angStart: 0.72, angSpread: 0.96, yOff: 0.14, zOff: -0.08, width: 0.90, flapAmp: 0.30, flapSpd: 2.8, ph: 0.24 });
      buildWingSide( 1, flameInner, 'phoenix_scythe_plume', { count: 5, lenMax: 1.18, lenDrop: 0.38, angStart: 0.72, angSpread: 0.96, yOff: 0.14, zOff: -0.08, width: 0.90, flapAmp: 0.30, flapSpd: 2.8, ph: 0.24 });

      // 3 волнистых огненных хвоста-шлейфа Феникса, спускающихся от взлетевшего куба к пепелищу!
      const tailG = GET_LEGEND_GEOM(THREE, 'phoenix_tail_ribbon');
      for (let t = -1; t <= 1; t++) {
        const tm = new THREE.Mesh(tailG, tailMat);
        tm.position.set(t * 0.20, -0.10, -0.12);
        tm.rotation.y = t * 0.32;
        tm.scale.setScalar(t === 0 ? 1.12 : 0.86);
        grp.add(tm);
      }

    } else if (rigKind === 'dragon_magma') {
      // 🌋 4. ДРАКОНЬЯ МАГМА (ТОЛЬКО ВУЛКАН!): 6 расколотых вулканических базальтовых скал кальдеры + 3 дугообразных 3D-фонтана кипящей лавы!
      const rockMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#240a06'), emissive: new THREE.Color('#ff4808'),
        emissiveIntensity: 0.45, roughness: 0.38, metalness: 0.22, clearcoat: 0.65, flatShading: true
      });
      const lavaJetMat = CREATE_LEGEND_PILLAR_MAT(THREE, 1, '#fff496', '#ff4406', 0.96);
      mats.push(rockMat, lavaJetMat); shaderMats.push(lavaJetMat);

      // 6 угловатых базальтовых скал кратера вокруг куба на полу (наклонены наружу как разлом!)
      const rockG = GET_LEGEND_GEOM(THREE, 'volcano_rock');
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6 + 0.25;
        const rDist = 1.56 + (k % 2) * 0.18;
        const rk = new THREE.Mesh(rockG, rockMat);
        rk.position.set(Math.cos(a) * rDist, -0.02, Math.sin(a) * rDist);
        rk.rotation.y = -a + Math.PI / 2;
        rk.rotation.x = -0.34 - (k % 2) * 0.12;
        rk.scale.set(0.95 + (k % 3) * 0.16, 0.82 + (k % 2) * 0.32, 0.95);
        groundGrp.add(rk);
      }
      // 3 дугообразных фонтана жидкой лавы, вырывающихся из-под куба и бьющих обратно в кальдеру!
      const jetG = GET_LEGEND_GEOM(THREE, 'lava_fountain_arc');
      const jetRing = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const jm = new THREE.Mesh(jetG, lavaJetMat);
        jm.rotation.y = (Math.PI * 2 * j) / 3;
        jm.scale.setScalar(0.95 + (j % 2) * 0.12);
        jetRing.add(jm);
      }
      groundGrp.add(jetRing);
      spinObjs.push({ obj: jetRing, spd: 0.48 });

    } else if (rigKind === 'hellfire_horns') {
      // 🔥 5. АДСКОЕ ПЛАМЯ (ТОЛЬКО ПЕНТАГРАММА + ЦЕПИ + РОГА!): 4 витых рога + 5 раскалённых 3D-цепей к вершинам Пентаграммы + 5 отдельных костров!
      const hornMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#1a0707'), emissive: new THREE.Color('#e62008'),
        emissiveIntensity: 0.72, roughness: 0.08, metalness: 0.48, clearcoat: 1.0
      });
      const chainMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#3b120e'), emissive: new THREE.Color('#ff4810'),
        emissiveIntensity: 1.05, roughness: 0.14, metalness: 0.92, clearcoat: 0.9
      });
      const torchMat = CREATE_LEGEND_PILLAR_MAT(THREE, 0, '#ffee70', '#ff2208', 0.92);
      mats.push(hornMat, chainMat, torchMat); shaderMats.push(torchMat);

      const hornG = GET_LEGEND_GEOM(THREE, 'demon_horn');
      for (let k = 0; k < 4; k++) {
        const h = new THREE.Mesh(hornG, hornMat);
        h.rotation.y = (Math.PI * 2 * k) / 4 + Math.PI / 4;
        groundGrp.add(h);
      }

      // 5 настоящих 3D-цепей из звеньев + 5 отдельных языков пламени ровно в 5 вершинах Пентаграммы!
      const pentGrp = new THREE.Group();
      const linkG = GET_LEGEND_GEOM(THREE, 'chain_link');
      const torchG = GET_LEGEND_GEOM(THREE, 'pentagram_flame');
      for (let v = 0; v < 5; v++) {
        const a = -Math.PI / 2 + (Math.PI * 2 * v) / 5;
        const vx = Math.cos(a) * 2.02, vz = Math.sin(a) * 2.02;
        // Костёр в вершине Пентаграммы
        const torch = new THREE.Mesh(torchG, torchMat);
        torch.position.set(vx, 0.02, vz);
        pentGrp.add(torch);
        // 7 раскалённых звеньев цепи, тянущихся от вершины к кубу!
        for (let l = 0; l < 7; l++) {
          const t = (l + 0.5) / 7;
          const lm = new THREE.Mesh(linkG, chainMat);
          const lx = vx * (1 - t * 0.56), lz = vz * (1 - t * 0.56);
          const ly = 0.08 + t * 0.52 - Math.sin(t * Math.PI) * 0.14;
          lm.position.set(lx, ly, lz);
          lm.rotation.y = -a;
          lm.rotation.x = l % 2 === 0 ? 0.25 : Math.PI / 2 + 0.25;
          pentGrp.add(lm);
        }
      }
      groundGrp.add(pentGrp);
      spinObjs.push({ obj: pentGrp, spd: -0.28 });

    } else if (rigKind === 'dwarven_forge') {
      // ⚒️ 6. КУЗНИЦА ДВАРФОВ (ТОЛЬКО МОЛОТЫ + ШЕСТЕРНИ + НАКОВАЛЬНЯ!): 8-угольная рама + 4 бьющих 3D-молота + 3 сцеплённых 3D-шестерни!
      const bronzeMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e6ae4e'), emissive: new THREE.Color('#993608'),
        emissiveIntensity: 0.42, roughness: 0.10, metalness: 0.96, clearcoat: 0.94
      });
      const ironMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#5c4a3e'), emissive: new THREE.Color('#ff6a14'),
        emissiveIntensity: 0.55, roughness: 0.16, metalness: 0.94, clearcoat: 0.90
      });
      mats.push(bronzeMat, ironMat);

      // Массивная 8-угольная кованая бронзовая рама Наковальни на полу
      const octFrame = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'dwarven_oct_frame'), bronzeMat);
      octFrame.rotation.x = Math.PI / 2;
      octFrame.position.y = 0.09;
      groundGrp.add(octFrame);

      // 3 объёмных зубчатых 3D-шестерни Дварфов, вращающихся навстречу друг другу!
      const cogG = GET_LEGEND_GEOM(THREE, 'dwarven_cog');
      for (let c = 0; c < 3; c++) {
        const a = (Math.PI * 2 * c) / 3;
        const cg = new THREE.Mesh(cogG, c === 1 ? ironMat : bronzeMat);
        cg.rotation.x = Math.PI / 2;
        cg.position.set(Math.cos(a) * 1.48, 0.20 + c * 0.14, Math.sin(a) * 1.48);
        cg.scale.setScalar(1.10);
        groundGrp.add(cg);
        spinObjs.push({ obj: cg, spd: c % 2 === 0 ? 1.85 : -2.15, axis: 'z' });
      }

      // 4 кованых 3D-молота кузницы, которые ритмично ЗАМАХИВАЮТСЯ И БЬЮТ по наковальне!
      const hHeadG = GET_LEGEND_GEOM(THREE, 'hammer_head');
      const hHandG = GET_LEGEND_GEOM(THREE, 'hammer_handle');
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI * 2 * k) / 4 + Math.PI / 4;
        const pivot = new THREE.Group();
        pivot.position.set(Math.cos(a) * 1.62, 0.42, Math.sin(a) * 1.62);
        pivot.rotation.y = -a + Math.PI / 2;
        const arm = new THREE.Group();
        const handle = new THREE.Mesh(hHandG, bronzeMat);
        handle.position.y = 0.36;
        const head = new THREE.Mesh(hHeadG, ironMat);
        head.position.y = 0.74;
        arm.add(handle, head);
        pivot.add(arm);
        groundGrp.add(pivot);
        hammerPivots.push({ arm, ph: k * (Math.PI / 2) });
      }

    } else if (rigKind === 'forge_astrolabe') {
      // 🔥 7. ОГНЕННАЯ РУНА (ТОЛЬКО ЧИСТАЯ ЗОЛОТАЯ 3-ОСЕВАЯ АСТРОЛЯБИЯ + 6 СКРИЖАЛЕЙ С РУНАМИ ФУТАРКА!):
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fce284'), emissive: new THREE.Color('#ff981c'),
        emissiveIntensity: 0.72, roughness: 0.06, metalness: 0.96, clearcoat: 1.0
      });
      const ringG = GET_LEGEND_GEOM(THREE, 'astro_torus');
      mats.push(goldMat);

      // 3 настоящих 3D-кольца золотой астролябии, вращающихся по всем 3 осям!
      const r1 = new THREE.Mesh(ringG, goldMat); r1.scale.setScalar(1.06); r1.rotation.set(Math.PI * 0.38, 0.2, 0);
      const r2 = new THREE.Mesh(ringG, goldMat); r2.scale.setScalar(0.94); r2.rotation.set(-Math.PI * 0.34, 0.5, 0);
      const r3 = new THREE.Mesh(ringG, goldMat); r3.scale.setScalar(1.18); r3.rotation.set(Math.PI * 0.50, 0, 0);
      grp.add(r1, r2, r3);
      spinObjs.push({ obj: r1, spd: 1.35, axis: 'x' }, { obj: r2, spd: -1.65, axis: 'y' }, { obj: r3, spd: 0.95, axis: 'z' });

      // 6 парящих резных золотых скрижалей с горящими рунами Старшего Футарка на обеих сторонах!
      const slabG = GET_LEGEND_GEOM(THREE, 'rune_tablet_box');
      const tabOrbit = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const tTex = GET_LEGEND_PROP_TEX(THREE, 'rune_tab_' + k);
        const tMat = new THREE.MeshPhysicalMaterial({
          map: tTex, emissiveMap: tTex, emissive: new THREE.Color('#ffae38'), emissiveIntensity: 0.72,
          roughness: 0.12, metalness: 0.78, clearcoat: 1.0
        });
        mats.push(tMat);
        const slab = new THREE.Mesh(slabG, tMat);
        slab.position.set(Math.cos(a) * 1.66, 0.24 + (k % 2) * 0.22, Math.sin(a) * 1.66);
        slab.rotation.y = -a + Math.PI / 2;
        tabOrbit.add(slab);
        subItems.push({ obj: slab, baseY: slab.position.y, ph: k * 1.05, noSpinY: true });
      }
      grp.add(tabOrbit);
      spinObjs.push({ obj: tabOrbit, spd: 0.55 });

    } else if (rigKind === 'demon_overlord') {
      // 😈 8. КУБ ПОВЕЛИТЕЛЯ БЕЗДНЫ — ПОЛНАЯ AAA-ПЕРЕДЕЛКА (0% ПОВТОРЕНИЯ С ДРУГИМИ ЛЕГЕНДАРНЫМИ!):
      // • 4 кованые железные СТВОРКИ-ЛЕПЕСТКИ Саркофага с HD-текстурой демонических каналов (плавно ОТКРЫВАЮТСЯ наружу!)
      // • 2 встречно вращающиеся гранёные КВАДРАТНЫЕ РАМЫ-ЗАМКИ Реликвария на уровне пояса куба (НЕ перекрывают цифру!)
      // • 8 раскалённых багровых кристаллов-замков на углах рам + 4 тёмно-багровые дымовые ленты Бездны из швов!
      const plateTex = GET_LEGEND_PROP_TEX(THREE, 'overlord_vault_plate');
      const plateEm  = GET_LEGEND_PROP_TEX(THREE, 'overlord_vault_em');
      const gateMat = new THREE.MeshPhysicalMaterial({
        map: plateTex, emissiveMap: plateEm,
        emissive: new THREE.Color('#ff3e14'), emissiveIntensity: 1.05,
        roughness: 0.18, metalness: 0.86, clearcoat: 0.90
      });
      const frameIronMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#1d1113'), emissive: new THREE.Color('#6b0f0a'),
        emissiveIntensity: 0.42, roughness: 0.14, metalness: 0.95, clearcoat: 0.92, flatShading: true
      });
      const lockGemMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ff5a1c'), emissive: new THREE.Color('#ff2208'),
        emissiveIntensity: 1.55, roughness: 0.08, clearcoat: 1.0, flatShading: true
      });
      const plumeMat = CREATE_LEGEND_PILLAR_MAT(THREE, 3, '#ff541c', '#4a060c', 0.72);
      mats.push(gateMat, frameIronMat, lockGemMat, plumeMat); shaderMats.push(plumeMat);

      // 1) 4 шарнирные кованые железные створки Саркофага (открываются наружу как адская шкатулка-головоломка!)
      const gateG = GET_LEGEND_GEOM(THREE, 'vault_gate_plate');
      const vaultGatePivots = [];
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI * 2 * k) / 4 + Math.PI / 4;
        const wrap = new THREE.Group();
        wrap.position.set(Math.cos(a) * 1.18, 0.02, Math.sin(a) * 1.18);
        wrap.rotation.y = -a + Math.PI / 2;
        const hinge = new THREE.Group();
        const plate = new THREE.Mesh(gateG, gateMat);
        hinge.add(plate);
        wrap.add(hinge);
        groundGrp.add(wrap);
        vaultGatePivots.push({ hinge, ph: k * 0.35 });
      }

      // 2) Двойной встречно вращающийся квадратный замок Реликвария (горизонтальные гранёные квадраты вокруг основания!)
      const sqG = GET_LEGEND_GEOM(THREE, 'overlord_sq_frame');
      const gemG = GET_LEGEND_GEOM(THREE, 'lava_shard');
      for (let ri = 0; ri < 2; ri++) {
        const sqGrp = new THREE.Group();
        const scR = ri === 0 ? 1.02 : 1.16;
        const sqMesh = new THREE.Mesh(sqG, frameIronMat);
        sqMesh.scale.setScalar(scR);
        sqGrp.add(sqMesh);
        // 4 светящихся багровых кристалла-замка ровно в углах квадратной рамы!
        for (let c = 0; c < 4; c++) {
          const ca = (Math.PI * 2 * c) / 4;
          const dist = 1.52 * scR;
          const gm = new THREE.Mesh(gemG, lockGemMat);
          gm.position.set(Math.cos(ca) * dist, 0.04, Math.sin(ca) * dist);
          gm.scale.setScalar(ri === 0 ? 0.92 : 0.78);
          sqGrp.add(gm);
        }
        sqGrp.position.y = ri === 0 ? 0.24 : 0.56;
        sqGrp.rotation.y = ri === 0 ? 0 : Math.PI / 4;
        groundGrp.add(sqGrp);
        spinObjs.push({ obj: sqGrp, spd: ri === 0 ? 0.42 : -0.34 });
      }

      // 3) 4 тёмно-багровые дымные ленты Бездны, поднимающиеся из 4 открытых угловых швов!
      const plG = GET_LEGEND_GEOM(THREE, 'abyss_plume_strip');
      for (let p = 0; p < 4; p++) {
        const a = (Math.PI * 2 * p) / 4;
        const pm = new THREE.Mesh(plG, plumeMat);
        pm.position.set(Math.cos(a) * 1.42, 0.04, Math.sin(a) * 1.42);
        pm.rotation.z = -Math.cos(a) * 0.24;
        pm.rotation.x =  Math.sin(a) * 0.24;
        groundGrp.add(pm);
      }

      // Сохраняем шарниры створок для плавного раскрытия в animate()!
      rigExtraVaultGates = vaultGatePivots;

    } else if (rigKind === 'jade_dragon_coil') {
      // 🐉 9. НЕФРИТОВЫЙ ДРАКОН: Скульптурный Восточный Дракон с рогатой головой, пастью, гривой и плавниками,
      //       который плывёт ГОЛОВОЙ ВПЕРЁД (spd = -0.82) и реально ДОГОНЯЕТ Золотую Жемчужину Ци!
      const scaleTex = GET_LEGEND_PROP_TEX(THREE, 'dragon_scales');
      const dragonBodyMat = new THREE.MeshPhysicalMaterial({
        map: scaleTex, color: new THREE.Color('#2ba68e'), emissive: new THREE.Color('#09423b'),
        emissiveIntensity: 0.42, roughness: 0.12, metalness: 0.26, clearcoat: 1.0
      });
      const dragonBellyMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#c9b26e'), emissive: new THREE.Color('#6b551c'),
        emissiveIntensity: 0.32, roughness: 0.18, metalness: 0.82, clearcoat: 0.85
      });
      const dragonGoldMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#f5de8a'), emissive: new THREE.Color('#a88424'),
        emissiveIntensity: 0.58, roughness: 0.08, metalness: 0.96, clearcoat: 1.0
      });
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd23f });
      const mouthMat = new THREE.MeshBasicMaterial({ color: 0x26080a });
      const pearlMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fff5b8'), emissive: new THREE.Color('#ffbe2e'),
        emissiveIntensity: 1.55, roughness: 0.04, clearcoat: 1.0
      });
      const pearlAuraMat = new THREE.SpriteMaterial({
        map: starTex, color: 0xffe478, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(dragonBodyMat, dragonBellyMat, dragonGoldMat, eyeMat, mouthMat, pearlMat, pearlAuraMat);

      const dragonGrp = new THREE.Group();
      const bodyMesh = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'dragon_body'), dragonBodyMat);
      dragonGrp.add(bodyMesh);

      // Функция точной точки на теле дракона (идентична геометрии dragon_body!)
      const dragonPosAt = (t) => {
        const a = t * Math.PI * 2.28;
        const rad = 1.56 + Math.sin(t * Math.PI * 4.0) * 0.11 - t * 0.06;
        const y = 0.12 + t * 0.78 + Math.sin(t * Math.PI * 5.0) * 0.11;
        return new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad);
      };

      // --- 1. СКУЛЬПТУРНАЯ ГОЛОВА ВОСТОЧНОГО ДРАКОНА (череп + морда + открытая пасть с клыками + брови + рога + грива + усы!) ---
      const pHead = dragonPosAt(1.0);
      const pNeck = dragonPosAt(0.965);
      const fwd = new THREE.Vector3().subVectors(pHead, pNeck).normalize();
      const pLook = pHead.clone().add(fwd);

      const headGrp = new THREE.Group();
      headGrp.position.copy(pHead);
      headGrp.lookAt(pLook); // +Z головы теперь направлен СТРОГО ВПЕРЁД по движению дракона!

      // Череп (мощная гранёная коробка-клиновидная форма — кэшированная геометрия!)
      const skullG  = GET_LEGEND_GEOM(THREE, 'dragon_skull');
      const skull   = new THREE.Mesh(skullG, dragonBodyMat);
      skull.position.set(0, 0.03, 0.06);
      headGrp.add(skull);
      const snoutG  = GET_LEGEND_GEOM(THREE, 'dragon_snout');
      const snout   = new THREE.Mesh(snoutG, dragonBodyMat);
      snout.position.set(0, 0.015, 0.28);
      headGrp.add(snout);
      const bridgeG = GET_LEGEND_GEOM(THREE, 'dragon_bridge');
      const bridge  = new THREE.Mesh(bridgeG, dragonGoldMat);
      bridge.position.set(0, 0.08, 0.24);
      headGrp.add(bridge);
      const jawG    = GET_LEGEND_GEOM(THREE, 'dragon_jaw');
      const jaw     = new THREE.Mesh(jawG, dragonBellyMat);
      jaw.position.set(0, -0.075, 0.24); jaw.rotation.x = 0.24;
      headGrp.add(jaw);
      const mouthG  = GET_LEGEND_GEOM(THREE, 'dragon_mouth');
      const mouth   = new THREE.Mesh(mouthG, mouthMat);
      mouth.position.set(0, -0.04, 0.24);
      headGrp.add(mouth);

      // Клыки, брови, горящие золотые глаза, ветвистые оленьи рога, грива и усы!
      const fangG = GET_LEGEND_GEOM(THREE, 'dragon_fang');
      const browG = GET_LEGEND_GEOM(THREE, 'dragon_brow');
      const eyeG  = GET_LEGEND_GEOM(THREE, 'dragon_eye');
      const antG  = GET_LEGEND_GEOM(THREE, 'dragon_antler');
      const whG   = GET_LEGEND_GEOM(THREE, 'dragon_whisker');
      const finG  = GET_LEGEND_GEOM(THREE, 'dragon_fin_blade');

      for (const s of [-1, 1]) {
        // Острые верхние клыки
        const fang = new THREE.Mesh(fangG, dragonGoldMat);
        fang.position.set(s * 0.06, -0.055, 0.36); fang.rotation.x = Math.PI;
        headGrp.add(fang);
        // Выраженные надбровные гребни
        const brow = new THREE.Mesh(browG, dragonGoldMat);
        brow.position.set(s * 0.105, 0.085, 0.13); brow.rotation.z = -s * 0.28; brow.rotation.y = s * 0.18;
        headGrp.add(brow);
        // Яркие янтарные глаза дракона под бровями
        const eye = new THREE.Mesh(eyeG, eyeMat);
        eye.position.set(s * 0.115, 0.045, 0.14);
        headGrp.add(eye);
        // Ветвистые золотые рога (идут плавно НАЗАД вдоль шеи!)
        const antler = new THREE.Mesh(antG, dragonGoldMat);
        antler.position.set(s * 0.075, 0.09, -0.02);
        antler.scale.set(s, 1, 1);
        headGrp.add(antler);
        // Длинные изящные усы Восточного Дракона
        const whisk = new THREE.Mesh(whG, dragonGoldMat);
        whisk.position.set(s * 0.085, -0.01, 0.36);
        whisk.scale.set(s, 1, 1);
        headGrp.add(whisk);
        // Пышная золотая грива/щёчные плавники позади челюсти
        for (let mf = 0; mf < 3; mf++) {
          const mane = new THREE.Mesh(finG, dragonGoldMat);
          mane.position.set(s * (0.11 + mf * 0.01), 0.05 - mf * 0.055, -0.04 - mf * 0.03);
          mane.rotation.set(0, s * (Math.PI * 0.5 + 0.35), 0.15);
          mane.scale.setScalar(0.95);
          headGrp.add(mane);
        }
      }
      // Освобождаем временные простые геометрии через mats-cleanup (добавим их в tempGeoms ниже)
      dragonGrp.add(headGrp);

      // --- 2. НАПРАВЛЕННЫЙ СПИННОЙ ГРЕБЕНЬ (серповидные плавники наклонены НАЗАД вдоль хребта!) ---
      for (let k = 0; k < 18; k++) {
        const t = 0.08 + (k / 18) * 0.85;
        const p0 = dragonPosAt(t);
        const p1 = dragonPosAt(Math.min(1, t + 0.02));
        const fin = new THREE.Mesh(finG, dragonGoldMat);
        fin.position.set(p0.x, p0.y + 0.095, p0.z);
        // Ориентируем плавник строго вдоль касательной тела (остриё смотрит НАЗАД!)
        const tan = new THREE.Vector3().subVectors(p1, p0).normalize();
        fin.rotation.y = Math.atan2(-tan.z, tan.x);
        fin.scale.setScalar(0.75 + Math.sin(t * Math.PI) * 0.50);
        dragonGrp.add(fin);
      }

      // Пышный золотой хвостовой плюмаж на самом кончике хвоста (t = 0)!
      const pTail = dragonPosAt(0.0);
      const pTailFwd = dragonPosAt(0.03);
      const tailGrp = new THREE.Group();
      tailGrp.position.copy(pTail);
      tailGrp.lookAt(pTailFwd);
      for (let tf = -1; tf <= 1; tf++) {
        const pl = new THREE.Mesh(finG, dragonGoldMat);
        pl.rotation.set(tf * 0.35, Math.PI / 2, tf * 0.4);
        pl.scale.set(1.45, 1.35, 1.2);
        tailGrp.add(pl);
      }
      dragonGrp.add(tailGrp);

      // --- 3. ЗОЛОТАЯ ЖЕМЧУЖИНА ЦИ В ФИЛИГРАННЫХ КОЛЬЦАХ (на ВНЕШНЕЙ орбите прямо ПЕРЕД пастью, НЕ на цифре куба!) ---
      const pAng = Math.PI * 2.28 + 0.44;
      const pearlGrp = new THREE.Group();
      pearlGrp.position.set(Math.cos(pAng) * 1.52, 0.94, Math.sin(pAng) * 1.52);
      const pearlCore = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'dragon_pearl'), pearlMat);
      pearlCore.scale.setScalar(0.88);
      pearlGrp.add(pearlCore);
      const miniRingG = GET_LEGEND_GEOM(THREE, 'halo_torus');
      const pr1 = new THREE.Mesh(miniRingG, dragonGoldMat); pr1.scale.setScalar(0.28); pr1.rotation.set(0.6, 0.2, 0);
      const pr2 = new THREE.Mesh(miniRingG, dragonGoldMat); pr2.scale.setScalar(0.28); pr2.rotation.set(-0.6, 0.8, 0);
      pearlGrp.add(pr1, pr2);
      const pGlow = new THREE.Sprite(pearlAuraMat); pGlow.scale.set(0.95, 0.95, 1);
      pearlGrp.add(pGlow);
      dragonGrp.add(pearlGrp);
      spinObjs.push({ obj: pr1, spd: 2.8, axis: 'z' }, { obj: pr2, spd: -2.4, axis: 'x' });
      subItems.push({ obj: pearlGrp, baseY: 0.94, ph: 0.6, noSpinY: true });

      groundGrp.add(dragonGrp);
      // ОТРИЦАТЕЛЬНАЯ скорость (-0.82) в Three.js увеличивает полярный угол (cos a, sin a),
      // поэтому Дракон плывёт СТРОГО ГОЛОВОЙ ВПЕРЁД и вечно ДОГОНЯЕТ Жемчужину Ци!
      spinObjs.push({ obj: dragonGrp, spd: -0.82 });
    }

    const isWinged = wingPivots.length > 0;
    return {
      dieIdx, grp, groundGrp, rigKind, mats, shaderMats, subItems, spinObjs, wingPivots, hammerPivots, vaultGatePivots: rigExtraVaultGates,
      isWinged, isLegendary: true, targetScale: dieScale, unfurl: 0, phase: orderIdx * 1.1
    };
  }

  // Настоящие 3D-частицы Легендарных кубов (у каждого из 9 — свой визуальный тип и физика!)
  function SPAWN_LEGEND_3D_BURST(THREE, parentGroup, kind, x, y, z, dieScale) {
    if (!kind) return [];
    const items = [];
    const isFeather = (kind === 'seraph_feathers' || kind === 'solar_feathers' || kind === 'phoenix_ash_feathers');
    const isRunes   = (kind === 'rune_glyphs');
    const isScale   = (kind === 'jade_scales');
    const isSparks  = (kind === 'anvil_sparks');

    if (isRunes) {
      // 22 парящих светящихся золотых рунических глифа Старшего Футарка (только Огненная Руна!)
      for (let i = 0; i < 22; i++) {
        const sMat = new THREE.SpriteMaterial({
          map: GET_LEGEND_PROP_TEX(THREE, 'rune_spr_' + (i % 6)),
          color: i % 2 === 0 ? 0xfff0a0 : 0xffaa30,
          transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false
        });
        const sp = new THREE.Sprite(sMat);
        const ang = (Math.PI * 2 * i) / 22 + Math.random() * 0.3;
        const rad = dieScale * (0.65 + Math.random() * 1.15);
        const sc = dieScale * (0.34 + Math.random() * 0.22);
        sp.scale.set(sc, sc, 1);
        sp.position.set(x + Math.cos(ang) * rad, y + 0.15 + Math.random() * 0.6, z + Math.sin(ang) * rad);
        parentGroup.add(sp);
        items.push({
          mesh: sp, kind, isRuneSprite: true, baseX: x, baseZ: z, ang, rad,
          vy: 0.014 + Math.random() * 0.016, ph: Math.random() * Math.PI * 2, life: 1.0,
          ownedMats: [sMat]
        });
      }
      return items;
    }

    const isAbyssCubes = (kind === 'abyss_cubes');
    const geom = GET_LEGEND_GEOM(THREE, isAbyssCubes ? 'abyss_mini_cube' : (isFeather ? 'mini_feather' : (isScale ? 'dragon_scale_gem' : (isSparks ? 'spark_streak' : 'lava_shard'))));
    const cnt = isSparks ? 30 : (isFeather ? 28 : (isAbyssCubes ? 26 : 24));

    const bKey = 'leg_' + kind;
    if (!BURST_MAT_CACHE[bKey]) {
      let mA, mB;
      if (kind === 'seraph_feathers') {
        const ft = GET_LEGEND_PROP_TEX(THREE, 'feather_seraph');
        mA = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xffffff, emissive: 0xffe885, emissiveIntensity: 0.72, roughness: 0.12, metalness: 0.35, side: THREE.DoubleSide });
        mB = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xfff5c0, emissive: 0xffc838, emissiveIntensity: 0.65, roughness: 0.12, metalness: 0.35, side: THREE.DoubleSide });
      } else if (kind === 'solar_feathers') {
        const ft = GET_LEGEND_PROP_TEX(THREE, 'feather_solar');
        mA = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xffe890, emissive: 0xffae24, emissiveIntensity: 0.95, roughness: 0.10, metalness: 0.35, side: THREE.DoubleSide });
        mB = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xffffff, emissive: 0xffd24c, emissiveIntensity: 1.15, roughness: 0.08, metalness: 0.35, side: THREE.DoubleSide });
      } else if (kind === 'phoenix_ash_feathers') {
        const ft = GET_LEGEND_PROP_TEX(THREE, 'feather_solar');
        mA = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xff380c, emissive: 0xff2206, emissiveIntensity: 1.25, roughness: 0.10, side: THREE.DoubleSide });
        mB = new THREE.MeshStandardMaterial({ map: ft, alphaTest: 0.15, color: 0xffea66, emissive: 0xff8814, emissiveIntensity: 1.35, roughness: 0.08, side: THREE.DoubleSide });
      } else if (kind === 'jade_scales') {
        mA = new THREE.MeshStandardMaterial({ color: 0x48f5d4, emissive: 0x149682, emissiveIntensity: 0.92, roughness: 0.08, metalness: 0.35 });
        mB = new THREE.MeshStandardMaterial({ color: 0xf7ea9e, emissive: 0xb89438, emissiveIntensity: 0.68, roughness: 0.10, metalness: 0.92 });
      } else if (kind === 'anvil_sparks') {
        mA = new THREE.MeshBasicMaterial({ color: 0xfffce0 });
        mB = new THREE.MeshBasicMaterial({ color: 0xff921c });
      } else if (kind === 'abyss_cubes') {
        const vt = GET_LEGEND_PROP_TEX(THREE, 'overlord_vault_plate');
        const ve = GET_LEGEND_PROP_TEX(THREE, 'overlord_vault_em');
        mA = new THREE.MeshStandardMaterial({ map: vt, emissiveMap: ve, emissive: 0xff340c, emissiveIntensity: 1.35, roughness: 0.14, metalness: 0.88 });
        mB = new THREE.MeshStandardMaterial({ color: 0x1a080a, emissive: 0xd91810, emissiveIntensity: 1.45, roughness: 0.10, metalness: 0.92 });
      } else {
        mA = new THREE.MeshStandardMaterial({ color: 0xff540e, emissive: 0xff3408, emissiveIntensity: 1.35, roughness: 0.10, flatShading: true });
        mB = new THREE.MeshStandardMaterial({ color: 0xffea78, emissive: 0xff9c1c, emissiveIntensity: 1.25, roughness: 0.08, flatShading: true });
      }
      BURST_MAT_CACHE[bKey] = [mA, mB];
    }
    const [matA, matB] = BURST_MAT_CACHE[bKey];

    const isRisingPhoenix = (kind === 'phoenix_ash_feathers');
    for (let i = 0; i < cnt; i++) {
      const m = new THREE.Mesh(geom, i % 2 === 0 ? matA : matB);
      const ang = (Math.PI * 2 * i) / cnt + (Math.random() - 0.5) * 0.4;
      const rad = dieScale * (0.45 + Math.random() * 1.25);
      const sc = dieScale * (isFeather ? (0.85 + Math.random() * 0.65) : (0.58 + Math.random() * 0.65));
      m.scale.setScalar(sc);
      if (isRisingPhoenix) {
        m.position.set(x + Math.cos(ang) * rad * 0.85, 0.14 + Math.random() * 0.45, z + Math.sin(ang) * rad * 0.85);
      } else if (isFeather) {
        m.position.set(x + Math.cos(ang) * rad, y + 1.05 + Math.random() * 1.95, z + Math.sin(ang) * rad);
      } else {
        m.position.set(x + Math.cos(ang) * rad * 0.5, y + 0.15 + Math.random() * 0.35, z + Math.sin(ang) * rad * 0.5);
      }
      m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      parentGroup.add(m);
      items.push({
        mesh: m, kind, isFeather, isRisingPhoenix, isScale, isSparks, isAbyssCubes,
        baseX: x, baseZ: z, ang, rad: rad * 0.95,
        vx: Math.cos(ang) * (isAbyssCubes ? 0.014 : (isFeather ? 0.015 : (isSparks ? 0.072 : 0.048))) * (0.5 + Math.random()),
        vy: isAbyssCubes ? (0.016 + Math.random() * 0.020) : (isRisingPhoenix ? (0.022 + Math.random() * 0.024) : (isFeather ? -(0.008 + Math.random() * 0.011) : (0.068 + Math.random() * 0.105))),
        vz: Math.sin(ang) * (isAbyssCubes ? 0.014 : (isFeather ? 0.015 : (isSparks ? 0.072 : 0.048))) * (0.5 + Math.random()),
        rx: (Math.random() - 0.5) * 3.8, ry: (Math.random() - 0.5) * 3.8, rz: (Math.random() - 0.5) * 3.8,
        ph: Math.random() * Math.PI * 2, life: 1.0,
        ownedMats: null
      });
    }
    return items;
  }

  // ================================================================
  // 2.7. AAA МИФИЧЕСКИЙ 3D-ДВИЖОК v16.0 (ЭТАП 9: КОСМОС И ВРЕМЯ — 5 УНИКАЛЬНЫХ МИФИКОВ!)
  // • Насыщенные ювелирные HDR-цвета (0% пастельности, глубокая тёмно-космическая подложка!)
  // • Реальный GPU-параллакс космоса/времени/звезды ВНУТРИ граней (MYTHIC_CORE_FRAG, 100% WebGL1/ANGLE-safe)
  // • 5 абсолютно неповторяющихся 3D-сцен, HD-текстур и 3D-салютов
  // ================================================================
  const MYTHIC_CORE_VERT = `
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    void main() {
      vLocalPos = position;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNorm = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const MYTHIC_CORE_FRAG_HEAD = `
    precision mediump float;
    varying vec3 vLocalPos;
    varying vec3 vWorldPos;
    varying vec3 vWorldNorm;
    uniform float uTime;
    uniform float uStyle;

    float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise2(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash2(i), hash2(i + vec2(1.0, 0.0)), f.x), mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm2(vec2 p) {
      float v = 0.0; float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise2(p);
        p = p * 2.05 + vec2(13.7, 7.3);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 V = normalize(cameraPosition - vWorldPos);
      vec3 N = normalize(vWorldNorm);
      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float rim = pow(max(0.0001, 1.0 - ndv), 2.2);

      // Преломлённый луч глубины внутри кристалла (создаёт настоящий 3D-параллакс бездонного космоса!)
      vec3 R = normalize(vLocalPos - V * 0.42);
      vec2 p1 = R.xy / (abs(R.z) + 0.55);
      vec2 p2 = R.xz / (abs(R.y) + 0.55);
      vec2 sp = p1 * 0.65 + p2 * 0.55;

      vec3 col = vec3(0.0);

`;
  const MYTHIC_CORE_FRAG_TAIL = `

      gl_FragColor = vec4(col, 1.0);
    }
  `;
  const MYTHIC_CORE_FRAG_CASES = {
    0: `
        // 0: Астральная Орбита — глубокий индиго-космос, 2 слоя параллакс-звёзд и золотые орбитальные полосы!
        float neb = fbm2(sp * 2.4 + vec2(uTime * 0.12, -uTime * 0.09));
        float st1 = pow(max(0.0001, noise2(sp * 16.0 + vec2(uTime * 0.05, 0.0))), 11.0);
        float st2 = pow(max(0.0001, noise2(p2 * 26.0 - vec2(0.0, uTime * 0.07))), 13.0);
        float orbitBand = exp(-abs(sin(sp.x * 5.0 + sp.y * 3.0 - uTime * 0.6)) * 10.0);
        col = vec3(0.03, 0.02, 0.14) + vec3(0.28, 0.14, 0.68) * neb * 0.85
            + vec3(0.22, 0.52, 1.00) * rim * 0.55
            + vec3(1.00, 0.84, 0.42) * (orbitBand * 0.42 + st2 * 2.4)
            + vec3(0.95, 0.97, 1.00) * st1 * 2.6;
      `,
    1: `
        // 1: Космическая Туманность — насыщенная сапфирово-пурпурная спиральная туманность + яркие звёзды!
        float ang = atan(sp.y, sp.x);
        float rad = length(sp);
        float sw = ang + rad * 2.6 - uTime * 0.45;
        float nA = fbm2(vec2(cos(sw), sin(sw)) * (rad * 2.2 + 0.8) + uTime * 0.16);
        float nB = fbm2(sp * 3.8 - vec2(uTime * 0.18, uTime * 0.12));
        float st = pow(max(0.0001, noise2(sp * 22.0 + uTime * 0.04)), 12.0);
        vec3 deepSpace = vec3(0.02, 0.04, 0.18);
        vec3 royalBlue = vec3(0.10, 0.36, 0.96);
        vec3 hotMag    = vec3(0.96, 0.14, 0.68);
        col = mix(deepSpace, royalBlue, smoothstep(0.22, 0.72, nA))
            + hotMag * smoothstep(0.36, 0.78, nB) * 0.92
            + vec3(0.45, 0.88, 1.00) * rim * 0.48
            + vec3(1.0, 0.96, 1.0) * st * 2.8;
      `,
    2: `
        // 2: Хроно-Сфера Времени — электрически-голубая параллакс-воронка времени + золотые часовые деления!
        float rad = length(sp);
        float ang = atan(sp.y, sp.x);
        float ring1 = exp(-abs(fract(rad * 2.6 - uTime * 0.42) - 0.5) * 14.0);
        float ticks = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 + uTime * 0.55)), 12.0);
        float n = fbm2(sp * 3.2 - uTime * 0.32);
        col = vec3(0.02, 0.12, 0.28) + vec3(0.0, 0.72, 0.98) * (n * 0.70 + ring1 * 0.95)
            + vec3(1.0, 0.82, 0.28) * (ticks * 0.62 + rim * 0.38)
            + vec3(0.75, 0.98, 1.0) * rim * 0.55;
      `,
    4: `
        // 4: Ядро Божественной Звезды — кипящая раскалённая фотосфера живой звезды!
        float n1 = fbm2(sp * 3.6 + vec2(uTime * 0.38, -uTime * 0.28));
        float n2 = fbm2(sp * 7.2 - vec2(uTime * 0.52, uTime * 0.42));
        float gran = n1 * 0.62 + n2 * 0.38;
        float flare = exp(-abs(n1 - n2) * 14.0);
        vec3 deepSolar = vec3(0.72, 0.22, 0.02);
        vec3 goldSolar = vec3(1.00, 0.68, 0.08);
        vec3 hotCore   = vec3(1.00, 0.97, 0.76);
        col = mix(deepSolar, goldSolar, smoothstep(0.22, 0.65, gran))
            + hotCore * (smoothstep(0.56, 0.86, gran) * 0.92 + flare * 0.58 + rim * 0.45);
      `,
    5: `
        // 5: Кристалл Вечной Бездны — тёмно-аметистовая бездна с пульсирующими кристаллическими разломами и циановой вспышкой!
        float n1 = fbm2(sp * 3.4 - vec2(uTime * 0.26, uTime * 0.20));
        float n2 = fbm2(sp * 6.8 + vec2(uTime * 0.34, -uTime * 0.28));
        float rift = exp(-abs(n1 - n2) * 18.0);
        float eldGlow = pow(max(0.0001, sin(sp.x * 6.0 - sp.y * 5.0 + uTime * 1.4) * 0.5 + 0.5), 6.0);
        col = vec3(0.05, 0.01, 0.14) + vec3(0.48, 0.10, 0.96) * (n1 * 0.92 + rim * 0.72)
            + vec3(0.10, 0.88, 1.00) * (rift * 0.95 + eldGlow * 0.38)
            + vec3(0.95, 0.82, 1.00) * rift * rim * 1.2;
      `,
    6: `
        // 6: Солнечный Нимб — сияющие соборные лучи божественного жемчужно-золотого света!
        float ang = atan(sp.y, sp.x);
        float rad = length(sp);
        float rays = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 - uTime * 0.65)), 6.0);
        float n = fbm2(sp * 2.8 + vec2(uTime * 0.15, -uTime * 0.12));
        float shimmer = exp(-abs(rad - 0.55 - sin(uTime * 1.5) * 0.12) * 9.0);
        col = vec3(0.32, 0.20, 0.04) + vec3(0.98, 0.78, 0.22) * (n * 0.78 + rays * 0.85)
            + vec3(1.00, 0.98, 0.86) * (shimmer * 0.75 + rim * 0.85 + rays * 0.45);
      `,
    7: `
        // 7: Звёздная Призма — хроматическая бриллиантовая дисперсия (резкие спектральные каустики под углом + звёзды!)
        float facetA = sin(sp.x * 9.0 + sp.y * 5.0 + ndv * 4.5 + uTime * 0.8);
        float facetB = sin(sp.x * 6.0 - sp.y * 10.0 - ndv * 5.0 - uTime * 0.6);
        float disp = clamp(facetA * 0.5 + facetB * 0.5 + 0.5, 0.0, 1.0);
        float ph = disp * 6.28318 + rim * 4.2 + uTime * 0.9;
        vec3 spec = 0.52 + 0.48 * cos(ph + vec3(0.0, 2.094, 4.188));
        float st = pow(max(0.0001, noise2(sp * 24.0 + uTime * 0.05)), 11.0);
        float edge = exp(-abs(facetA) * 10.0);
        col = vec3(0.03, 0.05, 0.22) + spec * (0.48 + rim * 0.88 + edge * 0.62)
            + vec3(0.85, 0.96, 1.00) * (st * 2.8 + edge * rim * 0.9);
      `,
    8: `
        // 8: Радужный Опал — настоящая живая игра цвета Огненного Опала (перелив всей радуги от угла взгляда!)
        float cell1 = fbm2(sp * 4.2 + vec2(uTime * 0.22, -uTime * 0.16));
        float cell2 = fbm2(p2 * 6.5 - vec2(uTime * 0.18, uTime * 0.24));
        float fireIdx = cell1 * 5.5 + cell2 * 3.8 + (1.0 - ndv) * 6.5 + uTime * 0.75;
        vec3 opalFire = 0.52 + 0.48 * cos(fireIdx + vec3(0.0, 2.094, 4.188));
        // Повышаем насыщенность (0% бледной пастели!)
        opalFire = pow(max(vec3(0.0001), opalFire), vec3(1.25)) * 1.25;
        float flash = pow(max(0.0001, noise2(sp * 16.0 + vec2(ndv * 4.0, uTime * 0.25))), 7.0);
        col = vec3(0.08, 0.05, 0.18) + opalFire * (0.76 + rim * 0.62) + vec3(1.0) * flash * 1.85;
      `,
    9: `
        // 9: Куб Сингулярности — угольно-чёрный Горизонт Событий в центре + ослепительное фиолетово-белое фотонное кольцо Эйнштейна!
        float holeMask = smoothstep(0.32, 0.72, 1.0 - ndv);
        float photonRing = exp(-pow(max(0.0001, abs((1.0 - ndv) - 0.58)), 1.6) * 24.0);
        float ang = atan(sp.y, sp.x);
        float warp = fbm2(vec2(ang * 2.4 - uTime * 1.8, length(sp) * 4.0 - uTime * 1.2));
        vec3 deepVoid   = vec3(0.01, 0.00, 0.03);
        vec3 elecViolet = vec3(0.58, 0.12, 1.00);
        vec3 hotMag     = vec3(0.96, 0.28, 1.00);
        col = deepVoid
            + elecViolet * (holeMask * warp * 1.15 + rim * 0.85)
            + hotMag * photonRing * 1.45
            + vec3(1.0, 0.96, 1.0) * (photonRing * 0.95 + pow(max(0.0001, rim), 3.0) * 0.85);
      `
  };

  // Тёмная космическая подложка под Мифическими аренами (строго внутри 8-угольника — УБИРАЕТ пастельность!)
  const MYTHIC_DARK_BASE_FRAG = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uOpacity;
    uniform vec3 uTint;
    void main() {
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.90, octD);
      if (trayMask < 0.01) discard;
      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float a = smoothstep(1.0, 0.16, r) * uOpacity * trayMask;
      gl_FragColor = vec4(uTint, a);
    }
  `;

  // GLSL-шейдер Мифических Арен на бархате (5 сверхконтрастных не-пастельных режимов Этапа 9!)
  const MYTHIC_FIELD_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    uniform float uTime;
    uniform float uStyle;
    uniform float uAlpha;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform vec3 uColC;

    float sq(float x) { return x * x; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    float fbm(vec2 p) {
      float v = 0.0; float amp = 0.5;
      for (int i = 0; i < 4; i++) {
        v += amp * noise(p);
        p = p * 2.05 + vec2(11.7, 6.3);
        amp *= 0.5;
      }
      return v;
    }
    float sdSeg(vec2 p, vec2 a, vec2 b) {
      vec2 pa = p - a, ba = b - a;
      float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
      return length(pa - ba * h);
    }
    mat2 rot2(float a) {
      float c = cos(a), s = sin(a);
      return mat2(c, -s, s, c);
    }

    void main() {
      // Строгая маска 8-угольного лотка в мировых координатах!
      float octD = max(max(abs(vWorldPos.x), abs(vWorldPos.z)), (abs(vWorldPos.x) + abs(vWorldPos.z)) * 0.70710678);
      float trayMask = smoothstep(3.22, 2.88, octD);
      if (trayMask < 0.01) discard;

      vec2 p = vUv * 2.0 - 1.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      float edgeFade = smoothstep(1.0, 0.15, r);
      float coreGlow = exp(-r * r * 5.2);

      vec3 col = vec3(0.0);
      float alpha = 0.0;

`;
  const MYTHIC_FIELD_FRAG_TAIL = `

      gl_FragColor = vec4(col, clamp(alpha * trayMask, 0.0, 0.96));
    }
  `;
  const MYTHIC_FIELD_FRAG_CASES = {
    0: `
        // 0: АСТРАЛЬНАЯ ОРБИТА — глубокая сапфирово-золотая Звёздная Карта Зодиака + мерцающие созвездия!
        float n = fbm(p * 3.8 - vec2(uTime * 0.18, -uTime * 0.14));
        float rOut = exp(-sq((r - 0.84) * 34.0));
        float rMid = exp(-sq((r - 0.62) * 32.0));
        float rIn  = exp(-sq((r - 0.36) * 30.0));
        // 12 зодиакальных делений между внешним и средним кольцом
        float zodBand = smoothstep(0.60, 0.65, r) * (1.0 - smoothstep(0.81, 0.86, r));
        float zodSpokes = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0 - uTime * 0.32)), 18.0) * zodBand;
        // 6-лучевая небесная звезда-навигатор
        vec2 rp = rot2(uTime * 0.14) * p;
        float navStar = pow(max(0.0001, 0.5 + 0.5 * cos(atan(rp.y, rp.x) * 6.0)), 14.0) * smoothstep(0.84, 0.14, r);
        // Точечные бриллиантовые звёзды (2 слоя мерцания)
        float st1 = pow(max(0.0001, noise(p * 22.0 + vec2(uTime * 0.08, 0.0))), 11.0) * edgeFade;
        float st2 = pow(max(0.0001, noise(p * 34.0 - vec2(0.0, uTime * 0.10))), 13.0) * edgeFade;
        vec3 deepIndigo = vec3(0.14, 0.08, 0.48);
        vec3 vividViol  = vec3(0.54, 0.24, 1.00);
        vec3 royalGold  = vec3(1.00, 0.82, 0.34);
        col = mix(deepIndigo, vividViol, n * 0.72 + navStar * 0.4) * (0.65 * edgeFade)
            + royalGold * (rOut * 1.15 + rMid * 0.92 + rIn * 0.72 + zodSpokes * 1.35 + navStar * 0.65)
            + vec3(0.85, 0.94, 1.00) * (st1 * 3.2 + st2 * 2.8 + coreGlow * 0.58);
        alpha = clamp((n * 0.42 * edgeFade + rOut * 0.92 + rMid * 0.82 + rIn * 0.68 + zodSpokes * 0.88 + navStar * 0.46 + (st1 + st2) * 1.4 + coreGlow * 0.50) * uAlpha, 0.0, 0.96);

      `,
    1: `
        // 1: КОСМИЧЕСКАЯ ТУМАННОСТЬ — 3-рукавная логарифмическая Спиральная Галактика (насыщенный сапфир + ультрафиолет + горячая маджента!)
        float sw = ang + 3.8 * log(r + 0.14) - uTime * 0.72;
        float arm1 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 3.0)), 2.8);
        float arm2 = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 3.0 + 1.85)), 3.4);
        vec2 rotP = rot2(-uTime * 0.22) * p;
        float n1 = fbm(rotP * 3.6 + vec2(uTime * 0.14, -uTime * 0.12));
        float n2 = fbm(rotP * 7.4 - vec2(uTime * 0.22, uTime * 0.16));
        float dustLane = exp(-abs(n2 - 0.52) * 16.0) * edgeFade;
        float stars = pow(max(0.0001, noise(rotP * 28.0 + uTime * 0.06)), 11.0) * edgeFade;
        float outerRing = exp(-sq((r - 0.82 + (n1 - 0.5) * 0.06) * 22.0));
        vec3 deepBlue   = vec3(0.06, 0.26, 0.96);
        vec3 hotMagenta = vec3(1.00, 0.14, 0.70);
        vec3 cyanCore   = vec3(0.32, 0.92, 1.00);
        col = deepBlue * (arm1 * 1.25 + n1 * 0.55)
            + hotMagenta * (arm2 * 1.18 + dustLane * 0.72 + outerRing * 0.82)
            + cyanCore * (coreGlow * 0.95 + outerRing * 0.45)
            + vec3(1.0, 0.96, 1.0) * stars * 3.6;
        alpha = clamp(((arm1 * 0.82 + arm2 * 0.74 + n1 * 0.34 + dustLane * 0.42) * edgeFade + outerRing * 0.72 + stars * 1.6 + coreGlow * 0.65) * uAlpha, 0.0, 0.96);

      `,
    2: `
        // 2: ХРОНО-СФЕРА ВРЕМЕНИ — БРИТВЕННО-ЧЁТКИЙ ЦИФЕРБЛАТ ВРЕМЕНИ С 12 ЧАСАМИ, 60 ДЕЛЕНИЯМИ И 2 ДВИЖУЩИМИСЯ СТРЕЛКАМИ НА GPU!
        float n = fbm(p * 4.0 + uTime * 0.22);
        float rimOut = exp(-sq((r - 0.86) * 38.0));
        float rimMid = exp(-sq((r - 0.72) * 36.0));
        float rimIn  = exp(-sq((r - 0.46) * 34.0));
        // 12 жирных золотых часовых меток и 60 тонких электрически-голубых минутных делений!
        float bandHr  = smoothstep(0.70, 0.74, r) * (1.0 - smoothstep(0.83, 0.87, r));
        float bandMin = smoothstep(0.78, 0.81, r) * (1.0 - smoothstep(0.84, 0.87, r));
        float hrTicks  = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 12.0)), 22.0) * bandHr;
        float minTicks = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 60.0)), 18.0) * bandMin;
        // Внутренние зубья вращающегося хроно-механизма
        float gearBand = smoothstep(0.42, 0.47, r) * (1.0 - smoothstep(0.56, 0.61, r));
        float gearTeeth = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 24.0 + uTime * 1.6)), 12.0) * gearBand;
        // ДВЕ РЕАЛЬНО ДВИЖУЩИЕСЯ СТРЕЛКИ ЧАСОВ НА GPU!
        float aFast = -uTime * 1.45;
        float aSlow = -uTime * 0.28 + 1.2;
        float dFast = sdSeg(p, vec2(0.0), vec2(cos(aFast), sin(aFast)) * 0.72);
        float dSlow = sdSeg(p, vec2(0.0), vec2(cos(aSlow), sin(aSlow)) * 0.48);
        float handFast = exp(-dFast * 56.0);
        float handSlow = exp(-dSlow * 44.0);
        float pulseWave = exp(-sq((r - fract(uTime * 0.36) * 0.88) * 20.0)) * edgeFade;

        vec3 elecCyan = vec3(0.00, 0.90, 1.00);
        vec3 deepBlue = vec3(0.04, 0.24, 0.78);
        vec3 chronoGold = vec3(1.00, 0.80, 0.22);
        col = deepBlue * (n * 0.52 * edgeFade)
            + elecCyan * (rimMid * 1.05 + minTicks * 0.95 + gearTeeth * 1.05 + handFast * 1.55 + pulseWave * 0.72 + coreGlow * 0.55)
            + chronoGold * (rimOut * 1.15 + rimIn * 0.88 + hrTicks * 1.45 + handSlow * 1.45);
        alpha = clamp((rimOut * 0.92 + rimMid * 0.88 + rimIn * 0.76 + hrTicks * 0.95 + minTicks * 0.68 + gearTeeth * 0.74 + handFast * 0.96 + handSlow * 0.94 + pulseWave * 0.48 + n * 0.28 * edgeFade) * uAlpha, 0.0, 0.96);

      `,
    3: `
        // 3: АСТРОЛЯБИЯ ХРОНОМАНТА — СТЕРЕОГРАФИЧЕСКАЯ ПЛАНИСФЕРА ОБСЕРВАТОРИИ (эксцентричные круги высот + 24 азимута + изумрудная бирюза и золото!)
        vec2 rp = rot2(uTime * 0.16) * p;
        float rOut = exp(-sq((r - 0.86) * 38.0));
        float rBezel = exp(-sq((r - 0.74) * 34.0));
        // Эксцентричные стереографические окружности настоящей астролябии!
        float ecc1 = exp(-sq((length(rp - vec2(0.16, 0.08)) - 0.54) * 34.0));
        float ecc2 = exp(-sq((length(rp - vec2(-0.18, -0.10)) - 0.42) * 34.0));
        float ecc3 = exp(-sq((length(rp - vec2(0.0, 0.22)) - 0.34) * 32.0));
        // 24 тонких азимутальных деления компаса + 4 главные стороны света (N/S/E/W)
        float degBand = smoothstep(0.73, 0.76, r) * (1.0 - smoothstep(0.84, 0.87, r));
        float degTicks = pow(max(0.0001, 0.5 + 0.5 * cos(ang * 24.0 - uTime * 0.16)), 18.0) * degBand;
        float cardinal = pow(max(0.0001, 0.5 + 0.5 * cos(atan(rp.y, rp.x) * 4.0)), 24.0) * smoothstep(0.86, 0.22, r);
        float n = fbm(p * 3.8 + uTime * 0.18);
        vec3 brassGold = vec3(1.00, 0.78, 0.26);
        vec3 verdTeal  = vec3(0.04, 0.88, 0.76);
        vec3 darkBronz = vec3(0.28, 0.16, 0.04);
        col = darkBronz * (n * 0.55 * edgeFade)
            + brassGold * (rOut * 1.18 + rBezel * 0.92 + degTicks * 1.35 + cardinal * 1.15)
            + verdTeal * (ecc1 * 1.12 + ecc2 * 0.98 + ecc3 * 0.85 + coreGlow * 0.62);
        alpha = clamp((rOut * 0.92 + rBezel * 0.84 + ecc1 * 0.88 + ecc2 * 0.82 + ecc3 * 0.74 + degTicks * 0.88 + cardinal * 0.82 + n * 0.28 * edgeFade + coreGlow * 0.45) * uAlpha, 0.0, 0.96);

      `,
    4: `
        // 4: ЯДРО БОЖЕСТВЕННОЙ ЗВЕЗДЫ — КИПЯЩАЯ ФОТОСФЕРА, 6 ВИХРЕВЫХ ПРОТУБЕРАНЦЕВ И КОРОНА СВЕРХНОВОЙ (насыщенное солнце, 0 бледности!)
        float sw = ang + r * 2.2 - uTime * 0.88;
        float n1 = fbm(vec2(cos(sw), sin(sw)) * r * 3.2 + uTime * 0.42);
        float n2 = fbm(p * 6.8 - vec2(uTime * 0.55, -uTime * 0.45));
        float prom = pow(max(0.0001, 0.5 + 0.5 * sin(ang * 6.0 - r * 5.2 - uTime * 2.2 + n1 * 3.8)), 3.2) * edgeFade;
        float coronaRing = exp(-sq((r - 0.76 + (n1 - 0.5) * 0.09) * 20.0));
        float cmeWave = exp(-sq((r - fract(uTime * 0.44) * 0.94) * 18.0)) * edgeFade;
        float flares = exp(-abs(n1 - n2) * 20.0) * edgeFade;
        vec3 deepSolar = vec3(0.86, 0.22, 0.02);
        vec3 moltenGld = vec3(1.00, 0.66, 0.06);
        vec3 incandWht = vec3(1.00, 0.96, 0.72);
        col = deepSolar * (n1 * 0.85 + prom * 0.70)
            + moltenGld * (prom * 1.15 + coronaRing * 1.15 + cmeWave * 0.85)
            + incandWht * (flares * 0.95 + coreGlow * 1.05 + coronaRing * 0.45);
        alpha = clamp(((prom * 0.84 + n1 * 0.45 + flares * 0.65 + cmeWave * 0.55) * edgeFade + coronaRing * 0.88 + coreGlow * 0.78) * uAlpha, 0.0, 0.96);

      `,
    5: `
        // 5: КРИСТАЛЛ ВЕЧНОЙ БЕЗДНЫ — ОСТРЫЕ КРИСТАЛЛИЧЕСКИЕ РАЗЛОМЫ БЕЗДНЫ + 6 ИЗВИВАЮЩИХСЯ ЩУПАЛЕЦ ПУСТОТЫ + ЦИАНОВО-АМЕТИСТОВАЯ ПЕЧАТЬ!
        float n1 = fbm(p * 4.4 - vec2(uTime * 0.28, uTime * 0.22));
        float n2 = fbm(p * 8.5 + vec2(uTime * 0.42, -uTime * 0.34));
        float cracks = exp(-abs(n1 - n2) * 28.0) * edgeFade;
        float sw = ang + sin(r * 6.5 - uTime * 2.1) * 0.55 - uTime * 0.36;
        float tendrils = pow(max(0.0001, 0.5 + 0.5 * sin(sw * 6.0)), 4.5) * smoothstep(0.95, 0.16, r);
        // 6-гранная кристаллическая руническая рама
        vec2 rp = rot2(uTime * 0.20) * p;
        float hex = max(abs(rp.x) * 0.866025 + abs(rp.y) * 0.5, abs(rp.y));
        float hexRing = exp(-sq((hex - 0.72) * 32.0));
        float hexIn   = exp(-sq((hex - 0.46) * 30.0));
        vec3 abyssPurp = vec3(0.46, 0.10, 0.98);
        vec3 neonLav   = vec3(0.86, 0.45, 1.00);
        vec3 eldCyan   = vec3(0.06, 0.92, 1.00);
        col = abyssPurp * (n1 * 0.62 * edgeFade + tendrils * 1.15)
            + neonLav * (hexRing * 1.25 + cracks * 1.25 + coreGlow * 0.68)
            + eldCyan * (hexIn * 1.15 + cracks * 0.85);
        alpha = clamp(((n1 * 0.38 + tendrils * 0.78 + cracks * 0.88) * edgeFade + hexRing * 0.90 + hexIn * 0.78 + coreGlow * 0.58) * uAlpha, 0.0, 0.96);

      `,
    6: `
        // 6: СОЛНЕЧНЫЙ НИМБ — СОБОРНОЕ ОКНО-РОЗА ИЗ 24К ЗОЛОТА, 12 СВЯЩЕННЫХ ЛЕПЕСТКОВ И 24 ЛУЧА НЕБЕСНОГО НИМБА!
        vec2 rp = rot2(uTime * 0.14) * p;
        float rAng = atan(rp.y, rp.x);
        // 12-лепестковая готическая роза витража
        float roseR = 0.62 + 0.12 * cos(rAng * 12.0);
        float roseEdge = exp(-sq((r - roseR) * 34.0));
        float outerHalo = exp(-sq((r - 0.84) * 38.0));
        float innerHalo = exp(-sq((r - 0.38) * 32.0));
        float rays24 = pow(max(0.0001, 0.5 + 0.5 * cos(rAng * 24.0)), 14.0) * smoothstep(0.84, 0.36, r);
        float spokes12 = pow(max(0.0001, 0.5 + 0.5 * cos(rAng * 12.0)), 20.0) * smoothstep(0.76, 0.12, r);
        float sparkles = pow(max(0.0001, noise(p * 24.0 + uTime * 0.12)), 11.0) * edgeFade;
        vec3 royalAmber = vec3(0.84, 0.50, 0.06);
        vec3 pureGold   = vec3(1.00, 0.82, 0.26);
        vec3 pearlWhite = vec3(1.00, 0.98, 0.88);
        col = royalAmber * (rays24 * 0.85 + coreGlow * 0.55)
            + pureGold * (outerHalo * 1.25 + roseEdge * 1.20 + innerHalo * 0.98 + spokes12 * 1.15)
            + pearlWhite * (outerHalo * 0.45 + sparkles * 3.2 + coreGlow * 0.72);
        alpha = clamp((outerHalo * 0.94 + roseEdge * 0.90 + innerHalo * 0.82 + rays24 * 0.64 + spokes12 * 0.78 + sparkles * 1.4 + coreGlow * 0.58) * uAlpha, 0.0, 0.96);

      `,
    7: `
        // 7: ЗВЁЗДНАЯ ПРИЗМА — ОПТИЧЕСКАЯ 6-ЛУЧЕВАЯ ДИСПЕРСИЯ СВЕТА СКВОЗЬ БРИЛЛИАНТОВЫЙ ГЕКСАГОН (РЕЗКИЕ СПЕКТРАЛЬНЫЕ ЛАЗЕРЫ!)
        vec2 rp = rot2(uTime * 0.18) * p;
        float rAng = atan(rp.y, rp.x);
        float hex = max(abs(rp.x) * 0.866025 + abs(rp.y) * 0.5, abs(rp.y));
        float hex1 = exp(-sq((hex - 0.76) * 38.0));
        float hex2 = exp(-sq((hex - 0.44) * 36.0));
        // 6 бритвенно-резких оптических лучей с хроматическим расщеплением RGB по углу!
        float beamR = pow(max(0.0001, 0.5 + 0.5 * cos((rAng + 0.045) * 6.0)), 22.0) * smoothstep(0.96, 0.14, r);
        float beamG = pow(max(0.0001, 0.5 + 0.5 * cos(rAng * 6.0)), 22.0) * smoothstep(0.96, 0.14, r);
        float beamB = pow(max(0.0001, 0.5 + 0.5 * cos((rAng - 0.045) * 6.0)), 22.0) * smoothstep(0.96, 0.14, r);
        // Дополнительный спектральный градиент по окружности
        vec3 specCol = 0.52 + 0.48 * cos(rAng * 2.0 - uTime * 1.1 + vec3(0.0, 2.094, 4.188));
        float stars = pow(max(0.0001, noise(rp * 26.0 + uTime * 0.08)), 11.0) * edgeFade;
        vec3 dispBeams = vec3(beamR * 1.15, beamG * 0.95, beamB * 1.25) + vec3(0.25, 0.85, 1.0) * beamG * 0.65;
        col = dispBeams * 1.35 + specCol * (hex1 * 1.15 + hex2 * 0.95)
            + vec3(0.92, 0.98, 1.00) * (hex1 * 0.55 + stars * 3.4 + coreGlow * 0.85);
        alpha = clamp((max(beamR, max(beamG, beamB)) * 0.92 + hex1 * 0.92 + hex2 * 0.82 + stars * 1.5 + coreGlow * 0.65) * uAlpha, 0.0, 0.96);

      `,
    8: `
        // 8: РАДУЖНЫЙ ОПАЛ — ЖИВАЯ ИРИДЕСЦЕНТНАЯ ВОЛНА ОГНЕННОГО ОПАЛА (НАСЫЩЕННЫЕ САМОЦВЕТНЫЕ ПЕРЕЛИВЫ ВСЕЙ РАДУГИ, 0 ПАСТЕЛИ!)
        float n1 = fbm(p * 3.4 + vec2(uTime * 0.24, -uTime * 0.18));
        float n2 = fbm(p * 6.2 - vec2(uTime * 0.30, uTime * 0.22));
        float ripple = 0.5 + 0.5 * sin(r * 16.0 - uTime * 2.8 + n1 * 5.2);
        float huePhase = r * 5.2 + ang * 2.0 + n1 * 4.2 - uTime * 1.35;
        vec3 rainbow = 0.52 + 0.48 * cos(huePhase + vec3(0.0, 2.094, 4.188));
        // Глубокий ювелирный контраст без белёсой пастельности
        rainbow = pow(max(vec3(0.0001), rainbow), vec3(1.30)) * 1.38;
        float rimRing = exp(-sq((r - 0.80 + (n2 - 0.5) * 0.05) * 26.0));
        float glints = pow(max(0.0001, noise(p * 24.0 + vec2(uTime * 0.20, -uTime * 0.14))), 10.0) * edgeFade;
        col = rainbow * (ripple * 0.78 * edgeFade + rimRing * 1.18 + n2 * 0.38 * edgeFade)
            + vec3(1.0, 0.98, 1.0) * (glints * 3.4 + coreGlow * 0.62);
        alpha = clamp(((ripple * 0.76 + n2 * 0.32) * edgeFade + rimRing * 0.90 + glints * 1.5 + coreGlow * 0.54) * uAlpha, 0.0, 0.96);

      `,
    9: `
        // 9: КУБ СИНГУЛЯРНОСТИ — ГРАВИТАЦИОННАЯ ВОРОНКА ЧЁРНОЙ ДЫРЫ, ИСКРИВЛЁННАЯ СЕТКА ПРОСТРАНСТВА-ВРЕМЕНИ И ФИОЛЕТОВЫЕ РАЗЛОМЫ!
        // Искривление угла к центру (гравитационное закручивание!)
        float warpAng = ang + 1.85 / (r + 0.22) - uTime * 1.35;
        // Деформированная пространственно-временная полярная решётка, затягиваемая внутрь!
        float gridRad = exp(-abs(sin(log(r + 0.06) * 9.5 + uTime * 2.2)) * 18.0);
        float gridSpk = exp(-abs(sin(warpAng * 6.0)) * 18.0);
        float grid = max(gridRad, gridSpk) * smoothstep(0.96, 0.30, r) * smoothstep(0.18, 0.36, r);
        // Ослепительное Фотонное Кольцо (граница Горизонта Событий, r ~ 0.36) + внешнее кольцо аккреции (r ~ 0.78)
        float photonRing = exp(-sq((r - 0.36) * 28.0));
        float accrRing   = exp(-sq((r - 0.76) * 22.0));
        // 3 жестоких фиолетовых разлома пространства-времени
        float n = fbm(vec2(cos(warpAng), sin(warpAng)) * r * 3.2 + uTime * 0.45);
        float rifts = pow(max(0.0001, 0.5 + 0.5 * sin(warpAng * 3.0 + n * 2.4)), 7.0) * smoothstep(0.96, 0.34, r);
        // Чёрный центр Горизонта Событий (поглощает свет внутри r < 0.28!)
        float horizonCut = smoothstep(0.24, 0.35, r);
        vec3 deepViol  = vec3(0.42, 0.06, 0.96);
        vec3 neonMag   = vec3(0.96, 0.22, 1.00);
        vec3 hotWhite  = vec3(1.00, 0.96, 1.00);
        col = (deepViol * (grid * 1.15 + accrRing * 1.05 + rifts * 1.15)
            + neonMag * (photonRing * 1.45 + rifts * 0.95 + accrRing * 0.55)
            + hotWhite * photonRing * 1.10) * horizonCut;
        alpha = clamp(((grid * 0.74 + rifts * 0.84) * edgeFade + photonRing * 0.96 + accrRing * 0.80) * horizonCut * uAlpha, 0.0, 0.96);
      `
  };

  // Объёмный GLSL-шейдер для 3D-эффектов Мификов (0=туманность, 1=Хроно-Сфера с сеткой меридианов, 2=солнечный протуберанец!)
  const MYTHIC_VOL_FRAG_HEAD = `
    precision mediump float;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    uniform float uTime;
    uniform float uMode;
    uniform vec3 uColA;
    uniform vec3 uColB;
    uniform float uOpacity;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
      float fres = pow(max(0.0001, 1.0 - ndv), 2.0);
`;
  const MYTHIC_VOL_FRAG_TAIL = `
    }
  `;
  const MYTHIC_VOL_FRAG_CASES = {
    0: `
        // 0: Насыщенная 3D-лента Космической Туманности (глубокий поток + звёздная пыль)
        float endFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float n1 = noise(vec2(vUv.x * 8.0 - uTime * 1.9, vUv.y * 4.2 + uTime * 0.6));
        float n2 = noise(vec2(vUv.x * 16.0 - uTime * 3.1, vUv.y * 7.0 - uTime * 0.8));
        float sp = pow(max(0.0001, n2), 5.0);
        vec3 col = mix(uColB, uColA, n1 * 0.72 + fres * 0.35) + vec3(1.0) * sp * 1.6;
        float a = endFade * (0.42 + 0.58 * n1) * (0.45 + 0.55 * fres) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
      `,
    1: `
        // 1: Прозрачная Хроно-Сфера Времени (чистейший центр для читаемости цифры + яркий Fresnel-край + сетка меридианов!)
        float lat = exp(-abs(sin(vUv.y * 18.8495 - uTime * 0.7)) * 22.0);
        float lon = exp(-abs(sin(vUv.x * 37.6991 + uTime * 0.45)) * 26.0);
        float grid = max(lat, lon) * (0.35 + 0.65 * fres);
        float pulse = 0.78 + 0.22 * sin(uTime * 3.2 - vUv.y * 6.0);
        vec3 col = mix(uColB, uColA, fres * 0.65 + grid * 0.75) * pulse;
        float a = (fres * 0.78 + grid * 0.52) * uOpacity;
        if (a < 0.02) discard;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.88));
      `,
    2: `
        // 2: Кипящий солнечный протуберанец Ядра Божественной Звезды!
        float endFade = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
        float flow = noise(vec2(vUv.x * 9.0 - uTime * 4.2, vUv.y * 5.0 + uTime * 1.1));
        float hot = pow(max(0.0001, flow), 1.4);
        vec3 col = mix(uColB, uColA, hot * 0.82 + fres * 0.45) + vec3(1.0, 0.98, 0.85) * hot * 0.55;
        float a = endFade * (0.62 + 0.38 * hot) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
      `,
    3: `
        // 3: Живая полноспектральная 3D-лента авроры Радужного Опала (сочные переливы всей радуги!)
        float endFade = smoothstep(0.0, 0.15, vUv.x) * (1.0 - smoothstep(0.85, 1.0, vUv.x));
        float flow = noise(vec2(vUv.x * 8.0 - uTime * 2.2, vUv.y * 4.0 + uTime * 0.7));
        float ph = vUv.x * 8.0 - uTime * 2.6 + flow * 2.2 + fres * 2.5;
        vec3 rb = 0.52 + 0.48 * cos(ph + vec3(0.0, 2.094, 4.188));
        rb = pow(max(vec3(0.0001), rb), vec3(1.25)) * 1.35;
        float glint = pow(max(0.0001, flow), 4.0);
        vec3 col = rb + vec3(1.0) * glint * 0.95;
        float a = endFade * (0.48 + 0.52 * flow) * (0.50 + 0.50 * fres) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.94));
      `,
    4: `
        // 4: Релятивистский 3D-диск аккреции Чёрной Дыры (Куб Сингулярности!)
        vec2 c = vUv * 2.0 - 1.0;
        float r = length(c);
        if (r < 0.46 || r > 1.0) discard;
        float ang = atan(c.y, c.x);
        float band = smoothstep(0.46, 0.56, r) * (1.0 - smoothstep(0.84, 1.0, r));
        float sw1 = noise(vec2(ang * 3.5 - uTime * 3.8 + r * 6.0, r * 10.0));
        float sw2 = noise(vec2(ang * 7.0 - uTime * 5.2 - r * 5.0, r * 14.0));
        float innerHot = exp(-abs(r - 0.53) * 26.0);
        vec3 col = mix(uColB, uColA, sw1 * 0.65 + sw2 * 0.35) + vec3(1.0, 0.94, 1.0) * innerHot * 1.35;
        float a = (band * (0.55 + 0.45 * sw1) + innerHot * 0.92) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.96));
      `,
    5: `
        // 5: Живое эфирное щупальце Кристалла Вечной Бездны (аметистовый ток + циановые прожилки!)
        float endFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
        float pulse = noise(vec2(vUv.x * 10.0 - uTime * 3.4, vUv.y * 5.0));
        float vein = exp(-abs(pulse - 0.52) * 14.0);
        vec3 col = mix(uColB, uColA, pulse * 0.72 + fres * 0.45) + vec3(0.08, 0.92, 1.00) * vein * 0.85;
        float a = endFade * (0.58 + 0.42 * pulse) * uOpacity;
        gl_FragColor = vec4(col, clamp(a, 0.0, 0.95));
      `
  };

  function CREATE_MYTHIC_CORE_MAT(THREE, styleIdx = 0) {
    const stIdx = Math.round(styleIdx || 0);
    return new THREE.ShaderMaterial({
      vertexShader: MYTHIC_CORE_VERT,
      fragmentShader: GET_MICRO_FRAG('mc', MYTHIC_CORE_FRAG_HEAD, MYTHIC_CORE_FRAG_CASES, MYTHIC_CORE_FRAG_TAIL, stIdx),
      customProgramCacheKey: () => 'dfx_mc_' + stIdx,
      uniforms: { uTime: { value: 0 }, uStyle: { value: stIdx } }
    });
  }

  function CREATE_MYTHIC_DARK_BASE_MAT(THREE, tintHex = '#040410', opacity = 0.86) {
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: MYTHIC_DARK_BASE_FRAG,
      customProgramCacheKey: () => 'dfx_mdb',
      uniforms: { uOpacity: { value: opacity }, uTint: { value: new THREE.Color(tintHex) } },
      transparent: true, depthWrite: false
    });
  }

  function CREATE_MYTHIC_FIELD_MAT(THREE, prof) {
    const stIdx = Math.round(prof.mythicFieldStyle ?? 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_FIELD_VERT,
      fragmentShader: GET_MICRO_FRAG('mf', MYTHIC_FIELD_FRAG_HEAD, MYTHIC_FIELD_FRAG_CASES, MYTHIC_FIELD_FRAG_TAIL, stIdx),
      customProgramCacheKey: () => 'dfx_mf_' + stIdx,
      uniforms: {
        uTime:  { value: 0 },
        uStyle: { value: stIdx },
        uAlpha: { value: 0.98 },
        uColA:  { value: new THREE.Color(prof.epicColA || '#ffffff') },
        uColB:  { value: new THREE.Color(prof.epicColB || '#7c3aed') },
        uColC:  { value: new THREE.Color(prof.epicColC || '#fbbf24') }
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
  }

  function CREATE_MYTHIC_VOL_MAT(THREE, mode, colA, colB, opacity = 0.88, doubleSide = true) {
    const mIdx = Math.round(mode || 0);
    return new THREE.ShaderMaterial({
      vertexShader: EPIC_RIBBON_VERT,
      fragmentShader: GET_MICRO_FRAG('mv', MYTHIC_VOL_FRAG_HEAD, MYTHIC_VOL_FRAG_CASES, MYTHIC_VOL_FRAG_TAIL, mIdx),
      customProgramCacheKey: () => 'dfx_mv_' + mIdx,
      uniforms: {
        uTime:    { value: 0 },
        uMode:    { value: mIdx },
        uColA:    { value: new THREE.Color(colA) },
        uColB:    { value: new THREE.Color(colB) },
        uOpacity: { value: opacity }
      },
      transparent: true, depthWrite: false,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      blending: THREE.AdditiveBlending
    });
  }

  // HD-текстуры для 3D-деталей Мификов (Космос и Время)
  function GET_MYTHIC_PROP_TEX(THREE, key) {
    const cKey = 'mprop_' + key;
    if (EPIC_SPRITE_CACHE[cKey]) return EPIC_SPRITE_CACHE[cKey];
    const cv = document.createElement('canvas');
    let tex;
    if (key === 'astral_ring_band') {
      // Тонкая звёздная полоса орбиты с золотыми делениями и созвездиями!
      cv.width = 512; cv.height = 64;
      const c = cv.getContext('2d');
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(130,90,255,0)');
      g.addColorStop(0.28, 'rgba(150,120,255,0.45)');
      g.addColorStop(0.5, 'rgba(255,245,200,0.96)');
      g.addColorStop(0.72, 'rgba(120,170,255,0.45)');
      g.addColorStop(1, 'rgba(80,60,220,0)');
      c.fillStyle = g; c.fillRect(0, 0, 512, 64);
      c.fillStyle = '#fff9d6';
      for (let x = 0; x < 512; x += 16) {
        const h = (x % 64 === 0) ? 26 : 12;
        c.fillRect(x, 32 - h / 2, 2.2, h);
      }
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(3, 1);
    } else if (key === 'astrolabe_bezel') {
      // Античная гравированная латунная шкала градусов и рун для Астролябии Хрономанта!
      cv.width = 512; cv.height = 64;
      const c = cv.getContext('2d');
      const bg = c.createLinearGradient(0, 0, 0, 64);
      bg.addColorStop(0, '#5e3c14'); bg.addColorStop(0.3, '#c89b44');
      bg.addColorStop(0.5, '#fae08c'); bg.addColorStop(0.7, '#b58434'); bg.addColorStop(1, '#472c0c');
      c.fillStyle = bg; c.fillRect(0, 0, 512, 64);
      c.fillStyle = '#241406';
      for (let x = 0; x < 512; x += 8) {
        const h = (x % 32 === 0) ? 28 : 14;
        c.fillRect(x, 6, 2.2, h);
        c.fillRect(x, 58 - h, 2.2, h);
      }
      c.strokeStyle = '#14e6d2'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(0, 32); c.lineTo(512, 32); c.stroke();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(4, 1);
    } else if (key === 'starcore_flare_disc') {
      // 8-лучевая бритвенно-резкая солнечная вспышка Ядра Божественной Звезды!
      cv.width = 256; cv.height = 256;
      const c = cv.getContext('2d');
      const rg = c.createRadialGradient(128, 128, 4, 128, 128, 124);
      rg.addColorStop(0, 'rgba(255,255,240,1)');
      rg.addColorStop(0.22, 'rgba(255,220,90,0.88)');
      rg.addColorStop(0.55, 'rgba(255,120,10,0.28)');
      rg.addColorStop(1, 'rgba(255,80,0,0)');
      c.fillStyle = rg; c.fillRect(0, 0, 256, 256);
      c.save(); c.translate(128, 128);
      for (let k = 0; k < 8; k++) {
        c.rotate(Math.PI / 4);
        const len = k % 2 === 0 ? 124 : 90;
        const w = k % 2 === 0 ? 7 : 4.5;
        const lg = c.createLinearGradient(0, 0, len, 0);
        lg.addColorStop(0, 'rgba(255,255,240,0.98)');
        lg.addColorStop(0.42, 'rgba(255,195,48,0.68)');
        lg.addColorStop(1, 'rgba(255,95,0,0)');
        c.fillStyle = lg;
        c.beginPath(); c.moveTo(0, -w); c.lineTo(len, 0); c.lineTo(0, w); c.closePath(); c.fill();
      }
      c.restore();
      tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
    } else {
      tex = GET_EPIC_STAR_SPRITE(THREE);
    }
    EPIC_SPRITE_CACHE[cKey] = tex;
    return tex;
  }

  function GET_MYTHIC_GEOM(THREE, key) {
    if (EPIC_GEOM_CACHE[key]) return EPIC_GEOM_CACHE[key];
    let g;
    if (key === 'mythic_field_plane') {
      g = new THREE.PlaneGeometry(4.15, 4.15);
    } else if (key === 'mythic_dark_plane') {
      g = new THREE.PlaneGeometry(4.35, 4.35);
    } else if (key === 'astral_orrery_ring') {
      g = new THREE.TorusGeometry(1.72, 0.036, 10, 72);
    } else if (key === 'astral_ribbon_band') {
      g = new THREE.CylinderGeometry(1.74, 1.74, 0.16, 64, 1, true);
    } else if (key === 'planet_sphere') {
      g = new THREE.SphereGeometry(0.16, 16, 14);
    } else if (key === 'saturn_ring') {
      g = new THREE.RingGeometry(0.22, 0.34, 32);
      g.rotateX(Math.PI / 2);
    } else if (key === 'comet_tail') {
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const a = -t * 0.92;
        pts.push(new THREE.Vector3(Math.cos(a) * 1.62, Math.sin(t * Math.PI) * 0.12, Math.sin(a) * 1.62));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 24, 0.055, 6, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.05, 1.0 - u * 0.92);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * taper, cPt.y + (pos.getY(i) - cPt.y) * taper, cPt.z + (pos.getZ(i) - cPt.z) * taper);
      }
      g.computeVertexNormals();
    } else if (key === 'nebula_arm_ribbon') {
      // Широкий грациозный 3D-рукав туманности (на расстоянии 1.52..1.92 от центра — не мешает цифре!)
      const pts = [];
      for (let i = 0; i <= 42; i++) {
        const t = i / 42;
        const a = t * Math.PI * 2.15;
        const rad = 1.52 + Math.sin(t * Math.PI) * 0.34;
        const y = -0.35 + t * 0.95 + Math.sin(t * Math.PI * 3.0) * 0.14;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 52, 0.135, 8, false);
    } else if (key === 'chrono_bubble') {
      g = new THREE.SphereGeometry(1.58, 32, 24);
    } else if (key === 'chrono_hand_long') {
      const sh = new THREE.Shape();
      sh.moveTo(-0.04, 0); sh.lineTo(0.04, 0); sh.lineTo(0.015, 1.28); sh.lineTo(0, 1.44); sh.lineTo(-0.015, 1.28); sh.closePath();
      g = new THREE.ExtrudeGeometry(sh, { depth: 0.03, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.02, 0);
    } else if (key === 'chrono_hand_short') {
      const sh = new THREE.Shape();
      sh.moveTo(-0.055, 0); sh.lineTo(0.055, 0); sh.lineTo(0.025, 0.86); sh.lineTo(0, 1.02); sh.lineTo(-0.025, 0.86); sh.closePath();
      g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false });
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.04, 0);
    } else if (key === 'astrolabe_meridian_arch') {
      // Кованая бронзовая полуарка обсерватории (идёт от пола вверх и загибается к кубу!)
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const ang = t * Math.PI * 0.48;
        pts.push(new THREE.Vector3(Math.cos(ang) * 1.78, Math.sin(ang) * 1.18 + 0.04, 0));
      }
      g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.068, 7, false);
    } else if (key === 'astrolabe_band') {
      g = new THREE.CylinderGeometry(1.56, 1.56, 0.18, 56, 1, true);
    } else if (key === 'compass_needle') {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.11, 0.16); sh.lineTo(0, 0.62); sh.lineTo(-0.11, 0.16); sh.closePath();
      g = new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1 });
      g.rotateX(-Math.PI / 2);
      g.computeVertexNormals();
    } else if (key === 'solar_prominence_arc') {
      // Дуга магнитного солнечного протуберанца (выходит из звезды и петлёй возвращается обратно!)
      const pts = [];
      for (let i = 0; i <= 26; i++) {
        const t = i / 26;
        const a = (t - 0.5) * 1.35;
        const bulge = Math.sin(t * Math.PI);
        const rad = 1.06 + bulge * 0.88;
        const y = (t - 0.5) * 0.55 + Math.sin(t * Math.PI * 2.0) * 0.18;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 32, 0.082, 8, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const sc = 0.42 + Math.sin(u * Math.PI) * 0.72;
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * sc, cPt.y + (pos.getY(i) - cPt.y) * sc, cPt.z + (pos.getZ(i) - cPt.z) * sc);
      }
      g.computeVertexNormals();
    } else if (key === 'star_diamond_4') {
      const pts = [
        new THREE.Vector2(0.001, -0.22),
        new THREE.Vector2(0.10,   0.0),
        new THREE.Vector2(0.001,  0.22)
      ];
      g = new THREE.LatheGeometry(pts, 4);
      g.computeVertexNormals();
    } else if (key === 'starcore_disc') {
      g = new THREE.PlaneGeometry(3.8, 3.8);
    } else if (key === 'eldritch_spire') {
      // Острый 5-гранный кристаллический шпиль Вечной Бездны!
      const pts = [
        new THREE.Vector2(0.001, -0.04),
        new THREE.Vector2(0.24,   0.04),
        new THREE.Vector2(0.19,   0.52),
        new THREE.Vector2(0.09,   0.98),
        new THREE.Vector2(0.001,  1.26)
      ];
      g = new THREE.LatheGeometry(pts, 5);
      g.computeVertexNormals();
    } else if (key === 'eldritch_tendril') {
      // Извивающееся сужающееся 3D-щупальце энергии Вечной Бездны
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = i / 28;
        const a = t * Math.PI * 1.45;
        const rad = 1.62 - t * 0.14 + Math.sin(t * Math.PI * 3.0) * 0.18;
        const y = -0.35 + t * 1.38 + Math.cos(t * Math.PI * 2.5) * 0.15;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      g = new THREE.TubeGeometry(curve, 36, 0.088, 7, false);
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        const cPt = curve.getPoint(Math.min(1, Math.max(0, u)));
        const taper = Math.max(0.08, 1.0 - Math.pow(u, 1.25) * 0.90);
        pos.setXYZ(i, cPt.x + (pos.getX(i) - cPt.x) * taper, cPt.y + (pos.getY(i) - cPt.y) * taper, cPt.z + (pos.getZ(i) - cPt.z) * taper);
      }
      g.computeVertexNormals();
    } else if (key === 'halo_crown_outer') {
      g = new THREE.TorusGeometry(1.18, 0.048, 12, 64);
      g.rotateX(Math.PI / 2);
    } else if (key === 'halo_crown_inner') {
      g = new THREE.TorusGeometry(0.86, 0.036, 10, 56);
      g.rotateX(Math.PI / 2);
    } else if (key === 'halo_ray_fan') {
      g = new THREE.PlaneGeometry(0.46, 3.2);
      g.translate(0, 1.42, 0);
    } else if (key === 'prism_crystal_cut') {
      // Идеально гранёная бриллиантовая 6-гранная бипирамида Звёздной Призмы!
      const pts = [
        new THREE.Vector2(0.001, -0.34),
        new THREE.Vector2(0.15,  -0.06),
        new THREE.Vector2(0.15,   0.08),
        new THREE.Vector2(0.001,  0.38)
      ];
      g = new THREE.LatheGeometry(pts, 6);
      g.computeVertexNormals();
    } else if (key === 'prism_laser_beam') {
      // Тонкий оптический луч преломления между кристаллами Призмы!
      g = new THREE.CylinderGeometry(0.022, 0.022, 1.72, 6, 1, true);
      g.rotateZ(Math.PI / 2);
    } else if (key === 'prism_hex_frame') {
      g = new THREE.TorusGeometry(1.78, 0.038, 6, 6);
      g.rotateX(Math.PI / 2);
    } else if (key === 'opal_aurora_ribbon') {
      // Грациозная текучая 3D-лента огненного опала вокруг куба (далеко от верхней грани!)
      const pts = [];
      for (let i = 0; i <= 42; i++) {
        const t = i / 42;
        const a = t * Math.PI * 2.2;
        const rad = 1.56 + Math.sin(t * Math.PI * 2.0) * 0.24;
        const y = -0.30 + Math.sin(t * Math.PI) * 0.85 + Math.cos(t * Math.PI * 3.0) * 0.16;
        pts.push(new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad));
      }
      g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 52, 0.115, 8, false);
    } else if (key === 'opal_pearl') {
      g = new THREE.IcosahedronGeometry(0.145, 2);
    } else if (key === 'opal_petal_gem') {
      const sh = new THREE.Shape();
      sh.moveTo(0, -0.20); sh.quadraticCurveTo(0.12, 0, 0, 0.24); sh.quadraticCurveTo(-0.12, 0, 0, -0.20);
      g = new THREE.ShapeGeometry(sh, 6);
    } else if (key === 'singularity_disk') {
      // Широкий релятивистский 3D-диск аккреции (PlaneGeometry с UV 0..1, отверстие вырезается идеально гладко в шейдере!)
      g = new THREE.PlaneGeometry(4.45, 4.45);
      g.rotateX(-Math.PI / 2);
    } else if (key === 'singularity_lensing_arc') {
      // Вертикальная гравитационная линза Эйнштейна (классический силуэт Чёрной Дыры Gargantua!)
      g = new THREE.TorusGeometry(1.72, 0.044, 12, 72);
    } else if (key === 'singularity_jet') {
      // Тонкий вертикальный релятивистский джет (выходит из полюсов под кубом!)
      g = new THREE.CylinderGeometry(0.14, 0.03, 1.35, 10, 1, true);
    } else {
      g = GET_LEGEND_GEOM(THREE, key);
    }
    EPIC_GEOM_CACHE[key] = g;
    return g;
  }

  // ================================================================
  // СБОРКА 5 УНИКАЛЬНЫХ МИФИЧЕСКИХ 3D-КОМПОЗИЦИЙ (ЭТАП 9: КОСМОС И ВРЕМЯ)
  // ================================================================
  function BUILD_MYTHIC_3D_RIG(THREE, prof, dieScale, dieIdx, orderIdx) {
    const rigKind = prof.mythic3dRig || 'none';
    if (rigKind === 'none') return null;

    const grp = new THREE.Group();
    const groundGrp = new THREE.Group();
    grp.scale.setScalar(0.001);
    groundGrp.scale.setScalar(0.001);
    const mats = [];
    const shaderMats = [];
    const subItems = [];
    const spinObjs = [];
    const hourglassMotes = [];
    const starTex = GET_EPIC_STAR_SPRITE(THREE);

    if (rigKind === 'mythic_astral_orbit') {
      // 🌌 1. АСТРАЛЬНАЯ ОРБИТА: 2 широких наклонных кольца-орбиты (не режут куб!), 3 3D-планеты (Сатурн + Луна + Комета со шлейфом) + 6 звёзд-узлов!
      const bandTex = GET_MYTHIC_PROP_TEX(THREE, 'astral_ring_band');
      const bandMat = new THREE.MeshBasicMaterial({
        map: bandTex, color: 0xe8d8ff, transparent: true, opacity: 0.92,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const goldRingMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fae084'), emissive: new THREE.Color('#c99528'),
        emissiveIntensity: 0.72, roughness: 0.08, metalness: 0.96, clearcoat: 1.0
      });
      const saturnMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffd86b'), emissive: new THREE.Color('#d97706'),
        emissiveIntensity: 0.65, roughness: 0.16, metalness: 0.55, clearcoat: 0.95
      });
      const moonMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#80c8ff'), emissive: new THREE.Color('#2563eb'),
        emissiveIntensity: 0.85, roughness: 0.12, metalness: 0.35, clearcoat: 1.0
      });
      const cometMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const tailMat = CREATE_MYTHIC_VOL_MAT(THREE, 0, '#ffffff', '#8b5cf6', 0.92);
      const starSprMat = new THREE.SpriteMaterial({
        map: starTex, color: 0xffe885, transparent: true, opacity: 0.96,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(bandMat, goldRingMat, saturnMat, moonMat, cometMat, tailMat, starSprMat);
      shaderMats.push(tailMat);

      // Орбита 1: наклонный золотой обод + светящаяся звёздная лента + Золотой Сатурн!
      const orb1 = new THREE.Group();
      orb1.rotation.set(0.46, 0.25, -0.22);
      const r1Mesh = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'astral_orrery_ring'), goldRingMat);
      const b1Mesh = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'astral_ribbon_band'), bandMat);
      b1Mesh.rotation.x = Math.PI / 2;
      orb1.add(r1Mesh, b1Mesh);
      const satGrp = new THREE.Group();
      satGrp.position.set(1.72, 0, 0);
      const satBody = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'planet_sphere'), saturnMat);
      const satRing = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'saturn_ring'), goldRingMat);
      satRing.rotation.set(0.42, 0.2, 0.35);
      satGrp.add(satBody, satRing);
      orb1.add(satGrp);
      // Сапфировая луна на противоположной стороне орбиты
      const moon = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'planet_sphere'), moonMat);
      moon.scale.setScalar(0.76);
      moon.position.set(-1.72, 0, 0);
      orb1.add(moon);
      grp.add(orb1);
      spinObjs.push({ obj: orb1, spd: 0.72, axis: 'z' });

      // Орбита 2: встречная орбита с яркой Кометой и светящимся фиолетово-белым хвостом!
      const orb2 = new THREE.Group();
      orb2.rotation.set(-0.52, -0.35, 0.18);
      const r2Mesh = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'astral_orrery_ring'), goldRingMat);
      r2Mesh.scale.setScalar(0.94);
      orb2.add(r2Mesh);
      const cometHead = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'planet_sphere'), cometMat);
      cometHead.scale.setScalar(0.62);
      cometHead.position.set(1.62, 0, 0);
      const cometGlow = new THREE.Sprite(starSprMat);
      cometGlow.scale.set(0.88, 0.88, 1);
      cometGlow.position.set(1.62, 0, 0);
      const cometTail = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'comet_tail'), tailMat);
      orb2.add(cometHead, cometGlow, cometTail);
      grp.add(orb2);
      spinObjs.push({ obj: orb2, spd: -1.18, axis: 'y' });

      // 6 парящих звёздных бриллиантов по внешнему периметру (groundGrp)
      const diamG = GET_MYTHIC_GEOM(THREE, 'star_diamond_4');
      const starRing = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const dm = new THREE.Mesh(diamG, k % 2 === 0 ? goldRingMat : moonMat);
        dm.position.set(Math.cos(a) * 1.92, 0.42 + (k % 2) * 0.28, Math.sin(a) * 1.92);
        starRing.add(dm);
        subItems.push({ obj: dm, baseY: dm.position.y, ph: k * 1.05 });
      }
      groundGrp.add(starRing);
      spinObjs.push({ obj: starRing, spd: 0.36 });

    } else if (rigKind === 'mythic_nebula') {
      // 🌌 2. КОСМИЧЕСКАЯ ТУМАННОСТЬ: 3 насыщенных 3D-рукава туманности (маджента + кобальт + бирюза) + 8 звёздных скоплений + 6 аврора-лучей!
      const nebMag  = CREATE_MYTHIC_VOL_MAT(THREE, 0, '#ff38c2', '#6d0e99', 0.90);
      const nebBlue = CREATE_MYTHIC_VOL_MAT(THREE, 0, '#38e8ff', '#1d4ed8', 0.88);
      const nebViol = CREATE_MYTHIC_VOL_MAT(THREE, 0, '#e879f9', '#312e81', 0.84);
      const spMag   = new THREE.SpriteMaterial({ map: starTex, color: 0xff4ad2, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
      const spCyan  = new THREE.SpriteMaterial({ map: starTex, color: 0x38f2ff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
      const spWht   = new THREE.SpriteMaterial({ map: starTex, color: 0xffffff, transparent: true, opacity: 0.96, blending: THREE.AdditiveBlending, depthWrite: false });
      const beamMat = new THREE.MeshBasicMaterial({
        map: GET_LEGEND_PROP_TEX(THREE, 'light_spear'), color: 0x9b5cff,
        transparent: true, opacity: 0.46, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      mats.push(nebMag, nebBlue, nebViol, spMag, spCyan, spWht, beamMat);
      shaderMats.push(nebMag, nebBlue, nebViol);

      const armG = GET_MYTHIC_GEOM(THREE, 'nebula_arm_ribbon');
      const armMats = [nebMag, nebBlue, nebViol];
      for (let k = 0; k < 3; k++) {
        const am = new THREE.Mesh(armG, armMats[k]);
        am.rotation.y = (Math.PI * 2 * k) / 3;
        am.rotation.x = (k - 1) * 0.24;
        am.scale.setScalar(0.96 + k * 0.08);
        grp.add(am);
        spinObjs.push({ obj: am, spd: (k % 2 === 0 ? 0.88 : -0.72) });
      }

      // 8 ярких звёздных кластеров в 3D-спирали вокруг туманности
      const clMats = [spMag, spCyan, spWht];
      const clGrp = new THREE.Group();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        const rad = 1.48 + (k % 3) * 0.20;
        const sp = new THREE.Sprite(clMats[k % 3]);
        const sc = 0.44 + (k % 3) * 0.14;
        sp.scale.set(sc, sc, 1);
        sp.position.set(Math.cos(a) * rad, -0.22 + (k % 4) * 0.24, Math.sin(a) * rad);
        clGrp.add(sp);
        subItems.push({ obj: sp, baseY: sp.position.y, ph: k * 0.85, twinkle: true, baseScale: sc });
      }
      grp.add(clGrp);
      spinObjs.push({ obj: clGrp, spd: 0.54 });

      // 6 космических столпов авроры по краям спиральной галактики на полу (groundGrp)
      const spearG = GET_LEGEND_GEOM(THREE, 'spear_plane');
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6 + 0.3;
        const bm = new THREE.Mesh(spearG, beamMat);
        bm.position.set(Math.cos(a) * 1.96, 0.02, Math.sin(a) * 1.96);
        bm.scale.set(1.2, 0.68, 1.2);
        bm.rotation.y = -a;
        groundGrp.add(bm);
      }

    } else if (rigKind === 'mythic_chrono_sphere') {
      // ⏳ 3. ХРОНО-СФЕРА ВРЕМЕНИ: Чистая Fresnel 3D-сфера времени + 3D-кольцо с 12 кристаллами часов + 2 3D-стрелки + 24 песка песочных часов!
      const bubMat = CREATE_MYTHIC_VOL_MAT(THREE, 1, '#7cf8ff', '#0284c7', 0.86, false);
      const goldMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffd866'), emissive: new THREE.Color('#c2780a'),
        emissiveIntensity: 0.62, roughness: 0.08, metalness: 0.96, clearcoat: 1.0
      });
      const cyanGemMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#38f2ff'), emissive: new THREE.Color('#00d4ff'),
        emissiveIntensity: 1.35, roughness: 0.06, clearcoat: 1.0, flatShading: true
      });
      const sandMat = new THREE.SpriteMaterial({
        map: starTex, color: 0x7ef8ff, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      const sandGoldMat = new THREE.SpriteMaterial({
        map: starTex, color: 0xffe066, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(bubMat, goldMat, cyanGemMat, sandMat, sandGoldMat);
      shaderMats.push(bubMat);

      // Прозрачная в центре Fresnel-оболочка Хроно-Сферы с бегущей сеткой меридианов!
      const bubble = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'chrono_bubble'), bubMat);
      bubble.renderOrder = 6;
      grp.add(bubble);
      spinObjs.push({ obj: bubble, spd: 0.42 });

      // 3D-кольцо часов с 12 сияющими бирюзовыми часовыми кристаллами на уровне пояса под кубом
      const dialRing = new THREE.Group();
      const rimTorus = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'astral_orrery_ring'), goldMat);
      rimTorus.rotation.x = Math.PI / 2;
      rimTorus.scale.setScalar(0.92);
      dialRing.add(rimTorus);
      const tickG = GET_MYTHIC_GEOM(THREE, 'star_diamond_4');
      for (let h = 0; h < 12; h++) {
        const a = (Math.PI * 2 * h) / 12;
        const tm = new THREE.Mesh(tickG, h % 3 === 0 ? goldMat : cyanGemMat);
        tm.position.set(Math.cos(a) * 1.58, 0.04, Math.sin(a) * 1.58);
        tm.scale.setScalar(h % 3 === 0 ? 0.95 : 0.62);
        dialRing.add(tm);
      }
      dialRing.position.y = -0.34;
      grp.add(dialRing);

      // 2 физические 3D-стрелки часов прямо над напольным циферблатом (groundGrp)!
      const handLong = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'chrono_hand_long'), cyanGemMat);
      const handShort = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'chrono_hand_short'), goldMat);
      handLong.position.y = 0.08;
      handShort.position.y = 0.12;
      groundGrp.add(handLong, handShort);
      spinObjs.push({ obj: handLong, spd: -1.45 }, { obj: handShort, spd: -0.28 });

      // 24 частицы Песков Времени, струящихся по 3D-воронке песочных часов вокруг сферы!
      for (let s = 0; s < 24; s++) {
        const sp = new THREE.Sprite(s % 3 === 0 ? sandGoldMat : sandMat);
        const sc = 0.22 + (s % 3) * 0.07;
        sp.scale.set(sc, sc, 1);
        grp.add(sp);
        hourglassMotes.push({ obj: sp, phase: s / 24, ang0: (Math.PI * 2 * s) / 24, spd: 0.42 + (s % 4) * 0.05 });
      }

    } else if (rigKind === 'mythic_astrolabe') {
      // 🧭 4. АСТРОЛЯБИЯ ХРОНОМАНТА: Кованая бронзовая 3D-Обсерватория на полу (4 меридианные арки + шкала градусов + 4 стрелки компаса + 4 шестерни) + 2 парящих алидадных обода с 4 бирюзовыми линзами!
      const bezelTex = GET_MYTHIC_PROP_TEX(THREE, 'astrolabe_bezel');
      const brassMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e0b458'), emissive: new THREE.Color('#784c0e'),
        emissiveIntensity: 0.34, roughness: 0.14, metalness: 0.96, clearcoat: 0.94
      });
      const darkBronzeMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#4a3518'), emissive: new THREE.Color('#145952'),
        emissiveIntensity: 0.35, roughness: 0.22, metalness: 0.92, clearcoat: 0.85
      });
      const bandMat = new THREE.MeshPhysicalMaterial({
        map: bezelTex, emissiveMap: bezelTex, emissive: new THREE.Color('#14e6d2'), emissiveIntensity: 0.32,
        roughness: 0.18, metalness: 0.88, side: THREE.DoubleSide
      });
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#28ffe8'), emissive: new THREE.Color('#00d4c4'),
        emissiveIntensity: 1.45, roughness: 0.04, clearcoat: 1.0
      });
      mats.push(brassMat, darkBronzeMat, bandMat, lensMat);

      // 1) 4 тяжёлые кованые бронзовые меридианные арки Обсерватории (groundGrp)
      const archG = GET_MYTHIC_GEOM(THREE, 'astrolabe_meridian_arch');
      const needG = GET_MYTHIC_GEOM(THREE, 'compass_needle');
      for (let k = 0; k < 4; k++) {
        const a = (Math.PI * 2 * k) / 4;
        const arch = new THREE.Mesh(archG, brassMat);
        arch.rotation.y = a + Math.PI / 4;
        groundGrp.add(arch);
        // 4 золотые стрелки Компаса (N/S/E/W) по внешнему кругу планисферы!
        const nd = new THREE.Mesh(needG, brassMat);
        nd.position.set(Math.cos(a) * 1.48, 0.08, Math.sin(a) * 1.48);
        nd.rotation.y = -a + Math.PI / 2;
        groundGrp.add(nd);
      }
      // 4 скелетных античных 3D-шестерни на основании обсерватории
      const cogG = GET_LEGEND_GEOM(THREE, 'dwarven_cog');
      for (let c = 0; c < 4; c++) {
        const a = (Math.PI * 2 * c) / 4 + Math.PI / 4;
        const cg = new THREE.Mesh(cogG, c % 2 === 0 ? brassMat : darkBronzeMat);
        cg.rotation.x = Math.PI / 2;
        cg.position.set(Math.cos(a) * 1.62, 0.14, Math.sin(a) * 1.62);
        cg.scale.setScalar(0.84);
        groundGrp.add(cg);
        spinObjs.push({ obj: cg, spd: c % 2 === 0 ? 1.25 : -1.45, axis: 'z' });
      }

      // 2) 2 широких гравированных латунных обода-алидады с 4 сияющими бирюзовыми призмами-линзами (grp)!
      const bandG = GET_MYTHIC_GEOM(THREE, 'astrolabe_band');
      const b1 = new THREE.Mesh(bandG, bandMat);
      b1.rotation.set(0.36, 0, 0.22);
      const b2 = new THREE.Mesh(bandG, bandMat);
      b2.scale.setScalar(1.08);
      b2.rotation.set(-0.42, 0.4, -0.18);
      const lensOrbit = new THREE.Group();
      const lensG = GET_MYTHIC_GEOM(THREE, 'planet_sphere');
      for (let l = 0; l < 4; l++) {
        const a = (Math.PI * 2 * l) / 4;
        const lm = new THREE.Mesh(lensG, lensMat);
        lm.position.set(Math.cos(a) * 1.62, 0.12, Math.sin(a) * 1.62);
        lm.scale.setScalar(0.82);
        lensOrbit.add(lm);
        subItems.push({ obj: lm, baseY: 0.12, ph: l * 1.57, noSpinY: true });
      }
      grp.add(b1, b2, lensOrbit);
      spinObjs.push({ obj: b1, spd: 0.65, axis: 'y' }, { obj: b2, spd: -0.52, axis: 'z' }, { obj: lensOrbit, spd: 0.78 });

    } else if (rigKind === 'mythic_starcore') {
      // 🌟 5. ЯДРО БОЖЕСТВЕННОЙ ЗВЕЗДЫ: 6 кипящих 3D-протуберанцев плазмы + 3 орбитальных мини-солнца + двойной 8-лучевой диск сверхновой!
      const promMat = CREATE_MYTHIC_VOL_MAT(THREE, 2, '#fff5a0', '#ff5e00', 0.96);
      const miniSunMat = new THREE.MeshBasicMaterial({ color: 0xfff8c4 });
      const sunFlareMat = new THREE.SpriteMaterial({
        map: GET_MYTHIC_PROP_TEX(THREE, 'starcore_flare_disc'), color: 0xffe270,
        transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false
      });
      const flarePlaneMat = new THREE.MeshBasicMaterial({
        map: GET_MYTHIC_PROP_TEX(THREE, 'starcore_flare_disc'), color: 0xffd24c,
        transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      mats.push(promMat, miniSunMat, sunFlareMat, flarePlaneMat);
      shaderMats.push(promMat);

      // 6 изогнутых магнитных 3D-протуберанцев, вырывающихся из экватора звёздного куба!
      const promG = GET_MYTHIC_GEOM(THREE, 'solar_prominence_arc');
      const promGrp = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const pm = new THREE.Mesh(promG, promMat);
        pm.rotation.y = (Math.PI * 2 * k) / 6;
        pm.rotation.x = (k % 2 === 0 ? 1 : -1) * 0.34;
        pm.scale.setScalar(0.92 + (k % 3) * 0.10);
        promGrp.add(pm);
      }
      grp.add(promGrp);
      spinObjs.push({ obj: promGrp, spd: 0.68 });

      // 3 орбитальных мини-солнца (звёздных спутника) с ярчайшими ореолами
      const satOrbit = new THREE.Group();
      const sG = GET_MYTHIC_GEOM(THREE, 'planet_sphere');
      for (let s = 0; s < 3; s++) {
        const a = (Math.PI * 2 * s) / 3;
        const wrap = new THREE.Group();
        wrap.position.set(Math.cos(a) * 1.78, (s - 1) * 0.28, Math.sin(a) * 1.78);
        const core = new THREE.Mesh(sG, miniSunMat);
        core.scale.setScalar(0.68);
        const halo = new THREE.Sprite(sunFlareMat);
        halo.scale.set(1.25, 1.25, 1);
        wrap.add(core, halo);
        satOrbit.add(wrap);
        subItems.push({ obj: wrap, baseY: wrap.position.y, ph: s * 2.09, noSpinY: true });
      }
      grp.add(satOrbit);
      spinObjs.push({ obj: satOrbit, spd: -1.12 });

      // Двойной встречно вращающийся 8-лучевой диск сияния позади звезды!
      const discG = GET_MYTHIC_GEOM(THREE, 'starcore_disc');
      const d1 = new THREE.Mesh(discG, flarePlaneMat); d1.position.z = -0.42;
      const d2 = new THREE.Mesh(discG, flarePlaneMat); d2.position.z = -0.48; d2.scale.setScalar(0.84);
      grp.add(d1, d2);
      spinObjs.push({ obj: d1, spd: 0.48, axis: 'z' }, { obj: d2, spd: -0.64, axis: 'z' });

    } else if (rigKind === 'mythic_eldritch_crystal') {
      // 🐙 6. КРИСТАЛЛ ВЕЧНОЙ БЕЗДНЫ: 6 острых 3D-шпилей кристаллов Бездны на полу + 3 живых эфирных щупальца + 6 парящих осколков!
      const spireMatA = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#6d28d9'), emissive: new THREE.Color('#7c3aed'),
        emissiveIntensity: 0.92, roughness: 0.06, metalness: 0.18, clearcoat: 1.0, flatShading: true
      });
      const spireMatB = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#3b0764'), emissive: new THREE.Color('#00d4ff'),
        emissiveIntensity: 0.78, roughness: 0.08, metalness: 0.25, clearcoat: 1.0, flatShading: true
      });
      const tendrilMat = CREATE_MYTHIC_VOL_MAT(THREE, 5, '#e879f9', '#4c1d95', 0.92);
      const shardMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#d8b4fe'), emissive: new THREE.Color('#a855f7'),
        emissiveIntensity: 1.35, roughness: 0.04, clearcoat: 1.0, flatShading: true
      });
      mats.push(spireMatA, spireMatB, tendrilMat, shardMat);
      shaderMats.push(tendrilMat);

      // 6 угловатых кристаллических шпилей Вечной Бездны вокруг основания (как друза на карточке!)
      const spireG = GET_MYTHIC_GEOM(THREE, 'eldritch_spire');
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const dist = 1.62 + (k % 2) * 0.20;
        const sp = new THREE.Mesh(spireG, k % 2 === 0 ? spireMatA : spireMatB);
        sp.position.set(Math.cos(a) * dist, -0.02, Math.sin(a) * dist);
        sp.rotation.y = -a + Math.PI / 2;
        sp.rotation.x = -0.32 - (k % 2) * 0.14;
        sp.scale.set(0.88 + (k % 3) * 0.14, 0.85 + (k % 2) * 0.36, 0.88);
        groundGrp.add(sp);
      }

      // 3 живых извивающихся эфирных 3D-щупальца энергии вокруг парящего куба!
      const tendG = GET_MYTHIC_GEOM(THREE, 'eldritch_tendril');
      for (let t = 0; t < 3; t++) {
        const tm = new THREE.Mesh(tendG, tendrilMat);
        tm.rotation.y = (Math.PI * 2 * t) / 3;
        tm.rotation.z = (t - 1) * 0.14;
        grp.add(tm);
        spinObjs.push({ obj: tm, spd: t % 2 === 0 ? 0.68 : -0.54 });
      }

      // 6 парящих кристаллических кристаллов-спутников
      const diamG = GET_MYTHIC_GEOM(THREE, 'prism_crystal_cut');
      const shOrbit = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6 + 0.3;
        const sm = new THREE.Mesh(diamG, shardMat);
        sm.position.set(Math.cos(a) * 1.68, -0.15 + (k % 3) * 0.32, Math.sin(a) * 1.68);
        sm.scale.setScalar(0.58 + (k % 2) * 0.18);
        sm.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.30;
        shOrbit.add(sm);
        subItems.push({ obj: sm, baseY: sm.position.y, ph: k * 1.05 });
      }
      grp.add(shOrbit);
      spinObjs.push({ obj: shOrbit, spd: -0.78 });

    } else if (rigKind === 'mythic_celestial_halo') {
      // ☀️ 7. СОЛНЕЧНЫЙ НИМБ: Величественная двойная золотая Корона-Нимб НАД кубом + 12 лучей небесного сияния + 6 соборных столпов!
      const gold24Mat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#ffe888'), emissive: new THREE.Color('#d99b18'),
        emissiveIntensity: 0.78, roughness: 0.05, metalness: 0.98, clearcoat: 1.0
      });
      const pearlMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#fffef5'), emissive: new THREE.Color('#fde68a'),
        emissiveIntensity: 1.05, roughness: 0.04, metalness: 0.25, clearcoat: 1.0
      });
      const rayMat = new THREE.MeshBasicMaterial({
        map: GET_LEGEND_PROP_TEX(THREE, 'light_spear'), color: 0xfff2b0,
        transparent: true, opacity: 0.48, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      const starSprMat = new THREE.SpriteMaterial({
        map: starTex, color: 0xfff8cc, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(gold24Mat, pearlMat, rayMat, starSprMat);

      // Двойная парящая Корона-Нимб прямо над кубом (как на карточке Солнечного Нимба!)
      const haloWrap = new THREE.Group();
      haloWrap.position.y = 1.32;
      const hOuter = new THREE.Group();
      hOuter.add(new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'halo_crown_outer'), gold24Mat));
      const diamG = GET_MYTHIC_GEOM(THREE, 'star_diamond_4');
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        const sp = new THREE.Mesh(diamG, k % 2 === 0 ? pearlMat : gold24Mat);
        sp.position.set(Math.cos(a) * 1.32, 0.04, Math.sin(a) * 1.32);
        sp.rotation.z = -Math.cos(a) * 1.25; sp.rotation.x = Math.sin(a) * 1.25;
        sp.scale.set(0.72, k % 2 === 0 ? 1.55 : 0.95, 0.72);
        hOuter.add(sp);
      }
      const hInner = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'halo_crown_inner'), pearlMat);
      hInner.position.y = -0.06;
      haloWrap.add(hOuter, hInner);
      grp.add(haloWrap);
      spinObjs.push({ obj: hOuter, spd: 0.62 }, { obj: hInner, spd: -0.95 });
      subItems.push({ obj: haloWrap, baseY: 1.32, ph: 0.5, noSpinY: true });

      // 12 тонких золотых лучей соборного нимба позади куба
      const fanG = GET_MYTHIC_GEOM(THREE, 'halo_ray_fan');
      const fanGrp = new THREE.Group();
      fanGrp.position.z = -0.44;
      for (let k = 0; k < 12; k++) {
        const rm = new THREE.Mesh(fanG, rayMat);
        rm.rotation.z = (Math.PI * 2 * k) / 12;
        rm.scale.set(k % 2 === 0 ? 1.0 : 0.65, k % 2 === 0 ? 1.0 : 0.76, 1);
        fanGrp.add(rm);
      }
      grp.add(fanGrp);
      spinObjs.push({ obj: fanGrp, spd: 0.24, axis: 'z' });

      // 6 парящих священных звёзд-кристаллов с вертикальными нитями света на полу (groundGrp)
      const spearG = GET_LEGEND_GEOM(THREE, 'spear_plane');
      const gRing = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const bm = new THREE.Mesh(spearG, rayMat);
        bm.position.set(Math.cos(a) * 1.88, 0.02, Math.sin(a) * 1.88);
        bm.scale.set(0.62, 0.72, 0.62);
        bm.rotation.y = -a;
        const st = new THREE.Sprite(starSprMat);
        st.scale.set(0.55, 0.55, 1);
        st.position.set(Math.cos(a) * 1.88, 0.62 + (k % 2) * 0.25, Math.sin(a) * 1.88);
        gRing.add(bm, st);
        subItems.push({ obj: st, baseY: st.position.y, ph: k * 1.05, twinkle: true, baseScale: 0.55 });
      }
      groundGrp.add(gRing);
      spinObjs.push({ obj: gRing, spd: -0.26 });

    } else if (rigKind === 'mythic_star_prism') {
      // 💎 8. ЗВЁЗДНАЯ ПРИЗМА: 6 гранёных спектральных 3D-призм в гексаграмме + 6 оптических лазерных лучей преломления + платиновый гексагон на полу!
      const prismPalette = ['#00f5ff', '#3b82f6', '#8b5cf6', '#f43f8e', '#34d399', '#e0f2fe'];
      const platMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#e8f4ff'), emissive: new THREE.Color('#60a5fa'),
        emissiveIntensity: 0.68, roughness: 0.05, metalness: 0.96, clearcoat: 1.0
      });
      mats.push(platMat);

      const prismG = GET_MYTHIC_GEOM(THREE, 'prism_crystal_cut');
      const beamG  = GET_MYTHIC_GEOM(THREE, 'prism_laser_beam');
      const hexRig = new THREE.Group();
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * 2 * k) / 6;
        const pCol = prismPalette[k];
        const cMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(pCol), emissive: new THREE.Color(pCol),
          emissiveIntensity: 0.98, roughness: 0.03, metalness: 0.14, clearcoat: 1.0, iridescence: 0.95, flatShading: true
        });
        const bMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(pCol), transparent: true, opacity: 0.66,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
        });
        mats.push(cMat, bMat);

        const px = Math.cos(a) * 1.72, pz = Math.sin(a) * 1.72;
        const pm = new THREE.Mesh(prismG, cMat);
        pm.position.set(px, (k % 2 === 0 ? 0.24 : -0.14), pz);
        pm.rotation.z = (k % 2 === 0 ? 1 : -1) * 0.22;
        hexRig.add(pm);
        subItems.push({ obj: pm, baseY: pm.position.y, ph: k * 1.05 });

        // Оптический луч преломления между соседними призмами (образует сияющую гексаграмму света!)
        const aNext = (Math.PI * 2 * ((k + 1) % 6)) / 6;
        const mx = (px + Math.cos(aNext) * 1.72) * 0.5;
        const mz = (pz + Math.sin(aNext) * 1.72) * 0.5;
        const bm = new THREE.Mesh(beamG, bMat);
        bm.position.set(mx, 0.04, mz);
        bm.rotation.y = -Math.atan2(Math.sin(aNext) * 1.72 - pz, Math.cos(aNext) * 1.72 - px);
        hexRig.add(bm);
      }
      grp.add(hexRig);
      spinObjs.push({ obj: hexRig, spd: 0.62 });

      // Встречно вращающийся платиновый 6-угольник на полу (groundGrp)
      const h1 = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'prism_hex_frame'), platMat);
      h1.position.y = 0.08;
      const h2 = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'prism_hex_frame'), platMat);
      h2.position.y = 0.14; h2.rotation.y = Math.PI / 6; h2.scale.setScalar(0.86);
      groundGrp.add(h1, h2);
      spinObjs.push({ obj: h1, spd: 0.42 }, { obj: h2, spd: -0.56 });

    } else if (rigKind === 'mythic_rainbow_opal') {
      // 🌈 9. РАДУЖНЫЙ ОПАЛ: 3 живых полноспектральных 3D-ленты авроры Огненного Опала + 7 радужных жемчужин-опалов + переливающееся кольцо!
      const aur1 = CREATE_MYTHIC_VOL_MAT(THREE, 3, '#ff3898', '#00f0d8', 0.92);
      const aur2 = CREATE_MYTHIC_VOL_MAT(THREE, 3, '#ffd628', '#8b5cf6', 0.88);
      const aur3 = CREATE_MYTHIC_VOL_MAT(THREE, 3, '#00f5a0', '#3b82f6', 0.85);
      mats.push(aur1, aur2, aur3);
      shaderMats.push(aur1, aur2, aur3);

      const ribG = GET_MYTHIC_GEOM(THREE, 'opal_aurora_ribbon');
      const aMats = [aur1, aur2, aur3];
      for (let k = 0; k < 3; k++) {
        const rm = new THREE.Mesh(ribG, aMats[k]);
        rm.rotation.y = (Math.PI * 2 * k) / 3;
        rm.rotation.x = (k - 1) * 0.28;
        rm.scale.setScalar(0.95 + k * 0.07);
        grp.add(rm);
        spinObjs.push({ obj: rm, spd: k % 2 === 0 ? 0.78 : -0.64 });
      }

      // 7 ярких ювелирных жемчужин-опалов в 7 насыщенных цветах радуги!
      const opalCols = ['#ff2e88', '#ff7b1c', '#ffd628', '#18e688', '#00e5ff', '#3b82f6', '#b048ff'];
      const pearlG = GET_MYTHIC_GEOM(THREE, 'opal_pearl');
      const pOrbit = new THREE.Group();
      for (let k = 0; k < 7; k++) {
        const a = (Math.PI * 2 * k) / 7;
        const pmMat = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(opalCols[k]), emissive: new THREE.Color(opalCols[k]),
          emissiveIntensity: 0.92, roughness: 0.03, metalness: 0.12, clearcoat: 1.0, iridescence: 1.0
        });
        mats.push(pmMat);
        const pm = new THREE.Mesh(pearlG, pmMat);
        pm.position.set(Math.cos(a) * 1.76, Math.sin(a * 2.0) * 0.34, Math.sin(a) * 1.76);
        pOrbit.add(pm);
        subItems.push({ obj: pm, baseY: pm.position.y, ph: k * 0.90 });
      }
      grp.add(pOrbit);
      spinObjs.push({ obj: pOrbit, spd: -0.84 });

      // Иридесцентное радужное кольцо у основания на бархате (groundGrp)
      const gHalo = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'astral_ribbon_band'), aur1);
      gHalo.position.y = 0.18; gHalo.scale.set(1.06, 1.35, 1.06);
      groundGrp.add(gHalo);
      spinObjs.push({ obj: gHalo, spd: 0.55 });

    } else if (rigKind === 'mythic_singularity') {
      // 🌀 10. КУБ СИНГУЛЯРНОСТИ: Релятивистский 3D-диск аккреции + вертикальная гравитационная линза Эйнштейна + 2 джета + 12 обломков, засасываемых в Чёрную Дыру!
      const diskMat = CREATE_MYTHIC_VOL_MAT(THREE, 4, '#f0abfc', '#581c87', 0.96, true);
      const lensMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#d8b4fe'), emissive: new THREE.Color('#a855f7'),
        emissiveIntensity: 1.35, roughness: 0.04, metalness: 0.45, clearcoat: 1.0,
        transparent: true, opacity: 0.86
      });
      const jetMat = CREATE_MYTHIC_VOL_MAT(THREE, 5, '#e879f9', '#4c1d95', 0.72, true);
      const debMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color('#1a0b2e'), emissive: new THREE.Color('#a855f7'),
        emissiveIntensity: 1.25, roughness: 0.08, metalness: 0.65, flatShading: true
      });
      mats.push(diskMat, lensMat, jetMat, debMat);
      shaderMats.push(diskMat, jetMat);

      // 1) Наклонный релятивистский диск аккреции вокруг экватора куба (центр вырезан в шейдере — цифра 100% чистая!)
      const accDisk = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'singularity_disk'), diskMat);
      accDisk.rotation.set(0.28, 0.0, -0.18);
      accDisk.renderOrder = 5;
      grp.add(accDisk);
      spinObjs.push({ obj: accDisk, spd: 0.92 });

      // 2) Вертикальное кольцо гравитационного линзирования (силуэт Gargantua позади Чёрной Дыры!)
      const lensRing = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'singularity_lensing_arc'), lensMat);
      lensRing.position.z = -0.18;
      grp.add(lensRing);
      spinObjs.push({ obj: lensRing, spd: -0.65, axis: 'z' });

      // 3) Нижний релятивистский джет, соединяющий Чёрную Дыру с воронкой на бархате!
      const jetDown = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'singularity_jet'), jetMat);
      jetDown.position.y = -1.05;
      grp.add(jetDown);

      // 4) 12 обломков Горизонта Событий, непрерывно засасываемых по спирали внутрь Чёрной Дыры!
      const debG = GET_MYTHIC_GEOM(THREE, 'star_diamond_4');
      for (let d = 0; d < 12; d++) {
        const dm = new THREE.Mesh(debG, debMat);
        const sc = 0.52 + (d % 3) * 0.22;
        dm.scale.setScalar(sc);
        grp.add(dm);
        hourglassMotes.push({
          obj: dm, isSingularityPull: true, phase: d / 12, ang0: (Math.PI * 2 * d) / 12,
          spd: 0.48 + (d % 4) * 0.07, tiltY: ((d % 3) - 1) * 0.22, baseSc: sc
        });
      }
    }

    return {
      dieIdx, grp, groundGrp, rigKind, mats, shaderMats, subItems, spinObjs,
      wingPivots: [], hammerPivots: [], vaultGatePivots: null, hourglassMotes,
      isWinged: false, isLegendary: true, isMythic: true,
      targetScale: dieScale, unfurl: 0, phase: orderIdx * 1.1
    };
  }

  // Настоящие Мифические 3D-салюты (все 10 уникальных эффектов, включая Стоп-Тайм и Обратную Имплозию Сингулярности!)
  function SPAWN_MYTHIC_3D_BURST(THREE, parentGroup, kind, x, y, z, dieScale) {
    if (!kind) return [];
    const items = [];
    const isChrono   = (kind === 'chrono_shards');
    const isAstro    = (kind === 'astrolabe_sparks');
    const isStar     = (kind === 'starcore_flares');
    const isPrism    = (kind === 'prism_refraction');
    const isOpal     = (kind === 'opal_petals');
    const isEldritch = (kind === 'eldritch_shards');
    const isSingul   = (kind === 'singularity_implosion');
    const cnt = (isStar || isPrism || isOpal || isSingul) ? 30 : 28;

    const geomKey = isStar ? 'spark_streak'
      : (isAstro ? 'compass_needle'
      : (isOpal ? 'opal_petal_gem'
      : ((isPrism || isEldritch) ? 'prism_crystal_cut' : 'star_diamond_4')));
    const geom = GET_MYTHIC_GEOM(THREE, geomKey);

    const bKey = 'myt_' + kind;
    if (!BURST_MAT_CACHE[bKey]) {
      let pool;
      if (kind === 'astral_comets') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0xffe478, emissive: 0xffb824, emissiveIntensity: 1.35, roughness: 0.08, metalness: 0.90 }),
          new THREE.MeshStandardMaterial({ color: 0xa878ff, emissive: 0x6d28d9, emissiveIntensity: 1.45, roughness: 0.08, metalness: 0.25 })
        ];
      } else if (kind === 'nebula_supernova') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0xff36b8, emissive: 0xe6189c, emissiveIntensity: 1.45, roughness: 0.08, metalness: 0.25 }),
          new THREE.MeshStandardMaterial({ color: 0x38e8ff, emissive: 0x1d4ed8, emissiveIntensity: 1.45, roughness: 0.08, metalness: 0.25 })
        ];
      } else if (kind === 'chrono_shards') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0x38f8ff, emissive: 0x00d8ff, emissiveIntensity: 1.55, roughness: 0.06, metalness: 0.28 }),
          new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xd99014, emissiveIntensity: 1.25, roughness: 0.08, metalness: 0.94 })
        ];
      } else if (kind === 'astrolabe_sparks') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0xfad870, emissive: 0xc98a18, emissiveIntensity: 1.15, roughness: 0.10, metalness: 0.96 }),
          new THREE.MeshStandardMaterial({ color: 0x20f5e0, emissive: 0x0ea5a0, emissiveIntensity: 1.45, roughness: 0.08, metalness: 0.25 })
        ];
      } else if (kind === 'eldritch_shards') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0x8b2cf5, emissiveIntensity: 1.48, roughness: 0.06, metalness: 0.25, flatShading: true }),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 1.42, roughness: 0.06, metalness: 0.25, flatShading: true })
        ];
      } else if (kind === 'celestial_rays') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0xfffef0, emissive: 0xfef08a, emissiveIntensity: 1.40, roughness: 0.06, metalness: 0.35 }),
          new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xeab308, emissiveIntensity: 1.35, roughness: 0.06, metalness: 0.96 })
        ];
      } else if (kind === 'prism_refraction') {
        pool = [0x00f5ff, 0x3b82f6, 0x8b5cf6, 0xf43f8e, 0x34d399, 0xffffff].map(hex =>
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.38, roughness: 0.05, metalness: 0.25, flatShading: true })
        );
      } else if (kind === 'opal_petals') {
        pool = [0xff2e88, 0xff881c, 0xffde28, 0x18e688, 0x00e5ff, 0xb048ff].map(hex =>
          new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: 1.35, roughness: 0.05, metalness: 0.22, side: THREE.DoubleSide })
        );
      } else if (kind === 'singularity_implosion') {
        pool = [
          new THREE.MeshStandardMaterial({ color: 0x160728, emissive: 0x9333ea, emissiveIntensity: 1.55, roughness: 0.06, metalness: 0.72, flatShading: true }),
          new THREE.MeshStandardMaterial({ color: 0xf0abfc, emissive: 0xc026d3, emissiveIntensity: 1.50, roughness: 0.06, metalness: 0.25, flatShading: true })
        ];
      } else {
        pool = [
          new THREE.MeshBasicMaterial({ color: 0xfffce0 }),
          new THREE.MeshBasicMaterial({ color: 0xff8c00 })
        ];
      }
      BURST_MAT_CACHE[bKey] = pool;
    }
    const matsPool = BURST_MAT_CACHE[bKey];

    for (let i = 0; i < cnt; i++) {
      const mat = matsPool[i % matsPool.length];
      const m = new THREE.Mesh(geom, mat);
      // Для Звёздной Призмы стреляем строго вдоль 6 оптических лучей преломления!
      const ang = isPrism
        ? ((Math.PI * 2 * (i % 6)) / 6 + (Math.random() - 0.5) * 0.09)
        : ((Math.PI * 2 * i) / cnt + (Math.random() - 0.5) * 0.25);
      const rad = dieScale * (isSingul ? (0.85 + Math.random() * 0.95) : (0.55 + Math.random() * 0.95));
      const sc = dieScale * (isAstro ? (0.45 + Math.random() * 0.35) : ((isPrism || isEldritch) ? (0.42 + Math.random() * 0.34) : (0.62 + Math.random() * 0.52)));
      m.scale.setScalar(sc);
      m.position.set(x + Math.cos(ang) * rad * 0.55, Math.max(0.25, y + (Math.random() - 0.2) * 0.65), z + Math.sin(ang) * rad * 0.55);
      m.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      parentGroup.add(m);
      const spdMul = isPrism ? (0.042 + (i % 5) * 0.011) : (isStar ? 0.072 : (isSingul ? 0.056 : 0.044));
      items.push({
        mesh: m, kind, isMythicBurst: true, isChronoStop: isChrono, isSingulImplode: isSingul, age: 0,
        baseX: x, baseY: Math.max(0.55, y + 0.35), baseZ: z, ang, rad: rad * 0.72,
        vx: Math.cos(ang) * spdMul * (0.65 + Math.random() * 0.65),
        vy: isStar ? (0.035 + Math.random() * 0.055) : (isSingul ? (Math.random() - 0.45) * 0.038 : (0.018 + Math.random() * 0.032)),
        vz: Math.sin(ang) * spdMul * (0.65 + Math.random() * 0.65),
        rx: (Math.random() - 0.5) * 4.5, ry: (Math.random() - 0.5) * 4.5, rz: (Math.random() - 0.5) * 4.5,
        ph: Math.random() * Math.PI * 2, life: 1.0,
        ownedMats: null
      });
    }
    return items;
  }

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
    const auxScale = 0.50;
    const AW = Math.max(512, Math.round(W * auxScale));
    const AH = Math.max(512, Math.round(H * auxScale));
    const needEmMap = (prof.emissiveInt || 0) > 0.001;

    const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
    const cm = cMap.getContext('2d');
    const cBump = document.createElement('canvas'); cBump.width = AW; cBump.height = AH;
    const cb = cBump.getContext('2d'); cb.scale(auxScale, auxScale);
    const cRough = document.createElement('canvas'); cRough.width = AW; cRough.height = AH;
    const cr = cRough.getContext('2d'); cr.scale(auxScale, auxScale);
    const cMetal = document.createElement('canvas'); cMetal.width = AW; cMetal.height = AH;
    const cmt = cMetal.getContext('2d'); cmt.scale(auxScale, auxScale);
    const cEm = document.createElement('canvas');
    cEm.width = needEmMap ? AW : 8; cEm.height = needEmMap ? AH : 8;
    const ce = cEm.getContext('2d'); if (needEmMap) ce.scale(auxScale, auxScale);

    const byteFill = (val01) => {
      const b = Math.round(Math.max(0, Math.min(1, val01)) * 255);
      return `rgb(${b},${b},${b})`;
    };
    const roughFill = byteFill;
    const metalFill = byteFill;

    cm.fillStyle = prof.baseHex; cm.fillRect(0, 0, W, H);
    cb.fillStyle = '#a8a8a8'; cb.fillRect(0, 0, W, H);
    cr.fillStyle = roughFill(prof.roughness ?? 0.5); cr.fillRect(0, 0, W, H);
    cmt.fillStyle = metalFill(prof.metalness ?? 0.05); cmt.fillRect(0, 0, W, H);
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

    // === МАСТЕР-ХЕЛПЕРЫ ДЛЯ ВЫСОКОДЕТАЛИЗИРОВАННЫХ PBR-ГРАНЕЙ ===
    const drawPrecisionGear = (gx, gy, rOut, teeth, bodyHex, hiHex, shadowAlpha = 0.55) => {
      const rIn = rOut * 0.78, rRim = rOut * 0.62, rHub = rOut * 0.28;
      const traceTeeth = (ctx2) => {
        ctx2.beginPath();
        for (let t = 0; t < teeth * 2; t++) {
          const a0 = (t * Math.PI) / teeth;
          const a1 = ((t + 0.65) * Math.PI) / teeth;
          const r = (t % 2 === 0) ? rOut : rIn;
          const x0 = gx + Math.cos(a0) * r, y0 = gy + Math.sin(a0) * r;
          const x1 = gx + Math.cos(a1) * r, y1 = gy + Math.sin(a1) * r;
          if (t === 0) ctx2.moveTo(x0, y0); else ctx2.lineTo(x0, y0);
          ctx2.lineTo(x1, y1);
        }
        ctx2.closePath();
      };
      // Тень под шестерёнкой для объёма
      cm.save(); cm.translate(2.5, 3);
      traceTeeth(cm); cm.fillStyle = `rgba(10,5,2,${shadowAlpha})`; cm.fill();
      cm.restore();

      // Основное тело шестерни (латунь)
      const gg = cm.createRadialGradient(gx - rOut * 0.25, gy - rOut * 0.25, rHub * 0.3, gx, gy, rOut);
      gg.addColorStop(0, hiHex); gg.addColorStop(0.65, bodyHex); gg.addColorStop(1, '#5c3c16');
      traceTeeth(cm); cm.fillStyle = gg; cm.fill();
      cm.strokeStyle = 'rgba(255,235,180,0.55)'; cm.lineWidth = 1.4; cm.stroke();

      // Вырезы между спицами (тёмный колодец механизма)
      for (let s = 0; s < 5; s++) {
        const a0 = (Math.PI * 2 * s) / 5 + 0.16;
        const a1 = (Math.PI * 2 * (s + 1)) / 5 - 0.16;
        cm.beginPath();
        cm.arc(gx, gy, rRim, a0, a1);
        cm.arc(gx, gy, rHub * 1.15, a1, a0, true);
        cm.closePath();
        cm.fillStyle = 'rgba(18,10,4,0.72)'; cm.fill();
      }
      // Центральная втулка и ось
      cm.beginPath(); cm.arc(gx, gy, rHub, 0, Math.PI * 2); cm.fillStyle = hiHex; cm.fill();
      cm.beginPath(); cm.arc(gx, gy, rHub * 0.42, 0, Math.PI * 2); cm.fillStyle = '#241407'; cm.fill();

      // PBR-карты: шестерня выпуклая, металлическая (0.92), полированная (rough 0.24)
      traceTeeth(cb); cb.fillStyle = '#e0e0e0'; cb.fill(); cb.strokeStyle = '#ffffff'; cb.lineWidth = 1.8; cb.stroke();
      traceTeeth(cmt); cmt.fillStyle = metalFill(0.92); cmt.fill();
      traceTeeth(cr); cr.fillStyle = roughFill(0.24); cr.fill();
    };

    const drawScrewRivet = (rx, ry, rad, colHex) => {
      cm.fillStyle = 'rgba(0,0,0,0.45)'; cm.beginPath(); cm.arc(rx + 1.2, ry + 1.4, rad + 0.8, 0, Math.PI * 2); cm.fill();
      const rg = cm.createRadialGradient(rx - rad * 0.3, ry - rad * 0.3, 0.5, rx, ry, rad);
      rg.addColorStop(0, '#fff2cc'); rg.addColorStop(0.55, colHex); rg.addColorStop(1, '#523815');
      cm.fillStyle = rg; cm.beginPath(); cm.arc(rx, ry, rad, 0, Math.PI * 2); cm.fill();
      cm.strokeStyle = 'rgba(25,14,4,0.75)'; cm.lineWidth = 1.1;
      cm.beginPath(); cm.moveTo(rx - rad * 0.65, ry - rad * 0.35); cm.lineTo(rx + rad * 0.65, ry + rad * 0.35); cm.stroke();
      cb.fillStyle = '#ffffff'; cb.beginPath(); cb.arc(rx, ry, rad + 0.5, 0, Math.PI * 2); cb.fill();
      cmt.fillStyle = metalFill(0.94); cmt.beginPath(); cmt.arc(rx, ry, rad + 0.5, 0, Math.PI * 2); cmt.fill();
      cr.fillStyle = roughFill(0.20); cr.beginPath(); cr.arc(rx, ry, rad + 0.5, 0, Math.PI * 2); cr.fill();
    };

    // Многослойный направленный градиент кристалла/льда с переходом оттенков (1-в-1 с артами!)
    const paintRichCrystalGradient = (cx, cy, rad, cellR, fi, stops, fireCol, fireAlpha = 0.34, facetAlpha = 0.22, emHex = null, emAlpha = 0.48) => {
      // Угол градиента слегка варьируется от грани к грани — при вращении куб переливается как живой кристалл!
      const ang = -Math.PI * 0.72 + (fi % 5) * 0.16;
      const dx = Math.cos(ang) * cellR * 0.96, dy = Math.sin(ang) * cellR * 0.96;
      const lg = cm.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
      stops.forEach(([pos, col]) => lg.addColorStop(pos, col));
      cm.fillStyle = lg;
      cm.fillRect(cx - cellR, cy - cellR, cellR * 2, cellR * 2);

      // Внутренний каустический свет / перелив второго оттенка (создаёт глубину самоцвета!)
      if (fireCol && fireAlpha > 0) {
        const fx = cx - dx * 0.28, fy = cy - dy * 0.28;
        const rg = cm.createRadialGradient(fx, fy, rad * 0.04, cx, cy, rad * 0.92);
        rg.addColorStop(0, HEX_RGBA(fireCol, fireAlpha));
        rg.addColorStop(0.55, HEX_RGBA(fireCol, fireAlpha * 0.32));
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        cm.fillStyle = rg;
        cm.fillRect(cx - cellR, cy - cellR, cellR * 2, cellR * 2);
      }

      // Тонкие полупрозрачные плоскости внутренней огранки (НЕ перекрывают градиент!)
      if (facetAlpha > 0) {
        const ox = cx + (srnd() - 0.5) * rad * 0.22, oy = cy + (srnd() - 0.5) * rad * 0.22;
        const nSub = 6;
        for (let k = 0; k < nSub; k++) {
          const a0 = (Math.PI * 2 * k) / nSub + srnd() * 0.18;
          const a1 = (Math.PI * 2 * (k + 1)) / nSub + srnd() * 0.18;
          const x1 = cx + Math.cos(a0) * rad * 1.12, y1 = cy + Math.sin(a0) * rad * 1.12;
          const x2 = cx + Math.cos(a1) * rad * 1.12, y2 = cy + Math.sin(a1) * rad * 1.12;
          cm.fillStyle = k % 2 === 0 ? `rgba(255,255,255,${facetAlpha * 0.58})` : `rgba(5,12,28,${facetAlpha * 0.72})`;
          cm.beginPath(); cm.moveTo(ox, oy); cm.lineTo(x1, y1); cm.lineTo(x2, y2); cm.closePath(); cm.fill();
          cm.strokeStyle = `rgba(255,255,255,${facetAlpha * 0.85})`; cm.lineWidth = 1.0; cm.stroke();
          cb.strokeStyle = 'rgba(215,215,215,0.22)'; cb.lineWidth = 1.2;
          cb.beginPath(); cb.moveTo(ox, oy); cb.lineTo(x1, y1); cb.stroke();
        }
      }

      // Мягкая глубина в карте свечения
      if (emHex && emAlpha > 0) {
        const eg = ce.createRadialGradient(cx - dx * 0.2, cy - dy * 0.2, 2, cx, cy, rad * 0.84);
        eg.addColorStop(0, HEX_RGBA(emHex, emAlpha));
        eg.addColorStop(0.55, HEX_RGBA(emHex, emAlpha * 0.35));
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = eg; ce.beginPath(); ce.arc(cx, cy, rad * 0.88, 0, Math.PI * 2); ce.fill();
      }
    };

    const drawCrystalFacets = (cx, cy, rad, cLight, cMid, cDark, emHex) => {
      const nSub = 7;
      const ox = cx + (srnd() - 0.5) * rad * 0.22, oy = cy + (srnd() - 0.5) * rad * 0.22;
      for (let k = 0; k < nSub; k++) {
        const a0 = (Math.PI * 2 * k) / nSub + srnd() * 0.16;
        const a1 = (Math.PI * 2 * (k + 1)) / nSub + srnd() * 0.16;
        const x1 = cx + Math.cos(a0) * rad * 1.12, y1 = cy + Math.sin(a0) * rad * 1.12;
        const x2 = cx + Math.cos(a1) * rad * 1.12, y2 = cy + Math.sin(a1) * rad * 1.12;
        const g = cm.createLinearGradient(ox, oy, (x1 + x2) * 0.5, (y1 + y2) * 0.5);
        g.addColorStop(0, k % 3 === 0 ? cLight : cMid);
        g.addColorStop(1, k % 2 === 0 ? cDark : cMid);
        cm.fillStyle = g;
        cm.beginPath(); cm.moveTo(ox, oy); cm.lineTo(x1, y1); cm.lineTo(x2, y2); cm.closePath(); cm.fill();
        cm.strokeStyle = 'rgba(255,255,255,0.16)'; cm.lineWidth = 1.2; cm.stroke();
        cb.strokeStyle = 'rgba(215,215,215,0.28)'; cb.lineWidth = 1.5;
        cb.beginPath(); cb.moveTo(ox, oy); cb.lineTo(x1, y1); cb.stroke();
      }
      // Внутренний каустический блик глубины самоцвета
      const cg = cm.createRadialGradient(ox, oy, 2, ox, oy, rad * 0.65);
      cg.addColorStop(0, 'rgba(255,255,255,0.28)');
      cg.addColorStop(0.45, 'rgba(255,255,255,0.06)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      cm.fillStyle = cg; cm.beginPath(); cm.arc(ox, oy, rad * 0.65, 0, Math.PI * 2); cm.fill();
      if (emHex) {
        const eg = ce.createRadialGradient(ox, oy, 2, cx, cy, rad * 0.72);
        eg.addColorStop(0, HEX_RGBA(emHex, 0.62));
        eg.addColorStop(0.55, HEX_RGBA(emHex, 0.22));
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = eg; ce.beginPath(); ce.arc(cx, cy, rad * 0.76, 0, Math.PI * 2); ce.fill();
      }
    };

    // Глубокая виньетка + глянцевый блик самоцвета (убирает плоскую матовость и даёт 3D-глубину грани как на карточках!)
    const applyJewelVignetteAndGloss = (cx, cy, rad, cellR, darkHex, darkAlpha = 0.56, glossRough = 0.08) => {
      // Затемнение к внешним углам грани — создаёт сочный объёмный градиент!
      const vg = cm.createRadialGradient(cx - rad * 0.14, cy - rad * 0.16, rad * 0.18, cx, cy, cellR * 1.04);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.58, HEX_RGBA(darkHex, darkAlpha * 0.35));
      vg.addColorStop(1, HEX_RGBA(darkHex, darkAlpha));
      cm.fillStyle = vg;
      cm.fillRect(cx - cellR, cy - cellR, cellR * 2, cellR * 2);

      // Глянцевая полировка поверхности на roughnessMap (уходим от матовости!)
      cr.fillStyle = roughFill(glossRough);
      cr.fillRect(cx - cellR, cy - cellR, cellR * 2, cellR * 2);

      // Диагональный влажно-глянцевый блик кристалла
      const sg = cm.createLinearGradient(cx - rad * 0.85, cy - rad * 0.85, cx + rad * 0.25, cy + rad * 0.25);
      sg.addColorStop(0, 'rgba(255,255,255,0.24)');
      sg.addColorStop(0.32, 'rgba(255,255,255,0.06)');
      sg.addColorStop(0.55, 'rgba(255,255,255,0)');
      cm.fillStyle = sg;
      cm.fillRect(cx - cellR, cy - cellR, cellR * 2, cellR * 2);
    };

    // Рельефные КОРИЧНЕВЫЕ древесные веточки и побеги с шипами/листочками (для Живого Терновника и Лесного Рунного Камня!)
    const drawBrownWoodyTwigs = (cx, cy, poly, style = 'thorny') => {
      const m = poly.length;
      const isThorny = style === 'thorny';
      const barkDark = isThorny ? '#241206' : '#29170a';
      const barkMid  = isThorny ? '#593318' : '#633c1d';
      const barkHi   = isThorny ? '#8f5b30' : '#966438';
      const lwBase   = isThorny ? 8.8 : 5.2;

      for (let j = 0; j < m; j++) {
        const p0 = poly[j], p1 = poly[(j + 1) % m];
        const shrink = isThorny ? 0.89 : 0.91;
        const x0 = cx + (p0[0] - cx) * shrink, y0 = cy + (p0[1] - cy) * shrink;
        const x1 = cx + (p1[0] - cx) * shrink, y1 = cy + (p1[1] - cy) * shrink;
        const bend = isThorny ? 0.16 : 0.10;
        const mx = (x0 + x1) * 0.5 + (cx - (x0 + x1) * 0.5) * bend;
        const my = (y0 + y1) * 0.5 + (cy - (y0 + y1) * 0.5) * bend;

        // 1) Основная коричневая веточка вдоль ребра (с тенью, корой и полированным бликом!)
        cm.lineCap = 'round';
        cm.strokeStyle = 'rgba(10,5,2,0.78)'; cm.lineWidth = lwBase + 3.2;
        cm.beginPath(); cm.moveTo(x0, y0); cm.quadraticCurveTo(mx, my, x1, y1); cm.stroke();
        cm.strokeStyle = barkMid; cm.lineWidth = lwBase;
        cm.beginPath(); cm.moveTo(x0, y0); cm.quadraticCurveTo(mx, my, x1, y1); cm.stroke();
        cm.strokeStyle = barkHi; cm.lineWidth = lwBase * 0.34;
        cm.beginPath(); cm.moveTo(x0, y0); cm.quadraticCurveTo(mx, my, x1, y1); cm.stroke();

        // Рельеф и полуглянцевая древесная поверхность (НЕ плоский мат!)
        cb.strokeStyle = '#ffffff'; cb.lineWidth = lwBase + 1.5; cb.lineCap = 'round';
        cb.beginPath(); cb.moveTo(x0, y0); cb.quadraticCurveTo(mx, my, x1, y1); cb.stroke();
        cr.strokeStyle = roughFill(0.32); cr.lineWidth = lwBase + 2.0; cr.lineCap = 'round';
        cr.beginPath(); cr.moveTo(x0, y0); cr.quadraticCurveTo(mx, my, x1, y1); cr.stroke();

        // 2) Коричневые отростки-веточки, заходящие на саму грань куба!
        if (isThorny) {
          // У Живого Терновника — резкие изогнутые коричневые веточки с шипами и изумрудными листьями!
          const bx = mx + (cx - mx) * 0.34, by = my + (cy - my) * 0.34;
          const bMidX = (mx + bx) * 0.5 + (y1 - y0) * 0.08;
          const bMidY = (my + by) * 0.5 - (x1 - x0) * 0.08;
          cm.strokeStyle = barkDark; cm.lineWidth = 5.4;
          cm.beginPath(); cm.moveTo(mx, my); cm.quadraticCurveTo(bMidX, bMidY, bx, by); cm.stroke();
          cm.strokeStyle = barkMid; cm.lineWidth = 3.4;
          cm.beginPath(); cm.moveTo(mx, my); cm.quadraticCurveTo(bMidX, bMidY, bx, by); cm.stroke();
          cm.strokeStyle = barkHi; cm.lineWidth = 1.2;
          cm.beginPath(); cm.moveTo(mx, my); cm.quadraticCurveTo(bMidX, bMidY, bx, by); cm.stroke();
          cb.strokeStyle = '#ececec'; cb.lineWidth = 4.2;
          cb.beginPath(); cb.moveTo(mx, my); cb.quadraticCurveTo(bMidX, bMidY, bx, by); cb.stroke();
          // Глянцевый тёмно-изумрудный листик на кончике коричневой веточки!
          const lAng = Math.atan2(by - my, bx - mx);
          cm.fillStyle = '#186b24'; cm.beginPath(); cm.ellipse(bx, by, 7.2, 3.6, lAng + 0.38, 0, Math.PI * 2); cm.fill();
          cm.fillStyle = '#4ad958'; cm.beginPath(); cm.ellipse(bx, by, 4.6, 2.0, lAng + 0.38, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = '#2ecc4a'; ce.beginPath(); ce.ellipse(bx, by, 3.8, 1.6, lAng + 0.38, 0, Math.PI * 2); ce.fill();
        } else {
          // У Лесного Рунного Камня — тонкие изящные разветвлённые коричневые корешки из углов (БЕЗ шипов и листьев!)
          const vx = cx + (p0[0] - cx) * 0.88, vy = cy + (p0[1] - cy) * 0.88;
          const rx1 = cx + (p0[0] - cx) * 0.58, ry1 = cy + (p0[1] - cy) * 0.58;
          const forkX = rx1 + (x1 - x0) * 0.14, forkY = ry1 + (y1 - y0) * 0.14;
          cm.strokeStyle = barkDark; cm.lineWidth = 4.2;
          cm.beginPath(); cm.moveTo(vx, vy); cm.lineTo(rx1, ry1); cm.lineTo(forkX, forkY); cm.stroke();
          cm.strokeStyle = barkMid; cm.lineWidth = 2.6;
          cm.beginPath(); cm.moveTo(vx, vy); cm.lineTo(rx1, ry1); cm.lineTo(forkX, forkY); cm.stroke();
          cm.strokeStyle = barkHi; cm.lineWidth = 1.0;
          cm.beginPath(); cm.moveTo(vx, vy); cm.lineTo(rx1, ry1); cm.stroke();
          cb.strokeStyle = '#e4e4e4'; cb.lineWidth = 3.4;
          cb.beginPath(); cb.moveTo(vx, vy); cb.lineTo(rx1, ry1); cb.lineTo(forkX, forkY); cb.stroke();
        }
      }
    };

    // Барочная металлическая филигрань с завитками, арками и жемчужинами (для Сапфира и Аквамарина!)
    const drawOrnateFiligree = (cx, cy, poly, colHex, hiHex, widthK = 1.0) => {
      const m = poly.length;
      const strokeMetal = (drawFn, lw) => {
        // Тень
        cm.save(); cm.translate(1.5, 1.8); cm.strokeStyle = 'rgba(4,10,24,0.58)'; cm.lineWidth = lw + 1.4; drawFn(cm); cm.stroke(); cm.restore();
        // Металл
        cm.strokeStyle = colHex; cm.lineWidth = lw; drawFn(cm); cm.stroke();
        cm.strokeStyle = hiHex; cm.lineWidth = lw * 0.42; drawFn(cm); cm.stroke();
        // PBR: высокий рельеф + чистое полированное серебро!
        cb.strokeStyle = '#f4f4f4'; cb.lineWidth = lw + 1.2; drawFn(cb); cb.stroke();
        cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = lw + 1.5; drawFn(cmt); cmt.stroke();
        cr.strokeStyle = roughFill(0.18); cr.lineWidth = lw + 1.5; drawFn(cr); cr.stroke();
      };

      // Внешняя кайма
      strokeMetal((ctx2) => {
        ctx2.beginPath();
        poly.forEach((p, idx) => {
          const x = cx + (p[0] - cx) * 0.90, y = cy + (p[1] - cy) * 0.90;
          if (idx === 0) ctx2.moveTo(x, y); else ctx2.lineTo(x, y);
        });
        ctx2.closePath();
      }, 3.6 * widthK);

      // Внутренняя арочная филигрань и уголковые трилистники
      for (let idx = 0; idx < m; idx++) {
        const p = poly[idx];
        const pPrev = poly[(idx + m - 1) % m];
        const pNext = poly[(idx + 1) % m];
        const vx = cx + (p[0] - cx) * 0.85, vy = cy + (p[1] - cy) * 0.85;
        const ix = cx + (p[0] - cx) * 0.56, iy = cy + (p[1] - cy) * 0.56;
        const m1x = cx + ((p[0] + pPrev[0]) * 0.5 - cx) * 0.84;
        const m1y = cy + ((p[1] + pPrev[1]) * 0.5 - cy) * 0.84;
        const m2x = cx + ((p[0] + pNext[0]) * 0.5 - cx) * 0.84;
        const m2y = cy + ((p[1] + pNext[1]) * 0.5 - cy) * 0.84;
        const c1x = cx + (m1x - cx) * 0.78 + (vx - m1x) * 0.45;
        const c1y = cy + (m1y - cy) * 0.78 + (vy - m1y) * 0.45;
        const c2x = cx + (m2x - cx) * 0.78 + (vx - m2x) * 0.45;
        const c2y = cy + (m2y - cy) * 0.78 + (vy - m2y) * 0.45;

        strokeMetal((ctx2) => {
          ctx2.beginPath();
          ctx2.moveTo(m1x, m1y);
          ctx2.bezierCurveTo(vx, vy, c1x, c1y, ix, iy);
          ctx2.bezierCurveTo(c2x, c2y, vx, vy, m2x, m2y);
        }, 2.4 * widthK);

        // Центральный декоративный завиток и жемчужина в углу
        const bx = cx + (p[0] - cx) * 0.72, by = cy + (p[1] - cy) * 0.72;
        cm.fillStyle = hiHex; cm.beginPath(); cm.arc(bx, by, 3.0 * widthK, 0, Math.PI * 2); cm.fill();
        cb.fillStyle = '#ffffff'; cb.beginPath(); cb.arc(bx, by, 3.2 * widthK, 0, Math.PI * 2); cb.fill();
        cmt.fillStyle = metalFill(0.94); cmt.beginPath(); cmt.arc(bx, by, 3.4 * widthK, 0, Math.PI * 2); cmt.fill();

        // Арка-фестон вдоль середины ребра
        const eMidX = cx + ((p[0] + pNext[0]) * 0.5 - cx) * 0.74;
        const eMidY = cy + ((p[1] + pNext[1]) * 0.5 - cy) * 0.74;
        cm.fillStyle = colHex; cm.beginPath(); cm.arc(eMidX, eMidY, 2.2 * widthK, 0, Math.PI * 2); cm.fill();
        cmt.fillStyle = metalFill(0.90); cmt.beginPath(); cmt.arc(eMidX, eMidY, 2.5 * widthK, 0, Math.PI * 2); cmt.fill();
      }
    };

    // Настоящие скандинавские руны Старшего Футарка (векторные штрихи для Северных Рун Льда!)
    const drawNordicRuneGlyph = (rx, ry, sz, rot, runeIdx, strokeCol, glowCol) => {
      const renderPath = (ctx2) => {
        ctx2.save(); ctx2.translate(rx, ry); ctx2.rotate(rot);
        ctx2.beginPath();
        const k = runeIdx % 6;
        if (k === 0) { // Othala ᛟ
          ctx2.moveTo(0, -sz); ctx2.lineTo(sz * 0.55, -sz * 0.15); ctx2.lineTo(0, sz * 0.45);
          ctx2.lineTo(-sz * 0.55, -sz * 0.15); ctx2.closePath();
          ctx2.moveTo(0, sz * 0.45); ctx2.lineTo(-sz * 0.52, sz);
          ctx2.moveTo(0, sz * 0.45); ctx2.lineTo(sz * 0.52, sz);
        } else if (k === 1) { // Algiz ᛉ
          ctx2.moveTo(0, -sz); ctx2.lineTo(0, sz);
          ctx2.moveTo(0, -sz * 0.1); ctx2.lineTo(-sz * 0.58, -sz * 0.75);
          ctx2.moveTo(0, -sz * 0.1); ctx2.lineTo(sz * 0.58, -sz * 0.75);
        } else if (k === 2) { // Raido ᚱ
          ctx2.moveTo(-sz * 0.35, -sz); ctx2.lineTo(-sz * 0.35, sz);
          ctx2.moveTo(-sz * 0.35, -sz); ctx2.lineTo(sz * 0.42, -sz * 0.35);
          ctx2.lineTo(-sz * 0.35, sz * 0.1); ctx2.lineTo(sz * 0.48, sz);
        } else if (k === 3) { // Ansuz ᚨ
          ctx2.moveTo(-sz * 0.32, -sz); ctx2.lineTo(-sz * 0.32, sz);
          ctx2.moveTo(-sz * 0.32, -sz * 0.85); ctx2.lineTo(sz * 0.45, -sz * 0.35);
          ctx2.moveTo(-sz * 0.32, -sz * 0.2); ctx2.lineTo(sz * 0.45, sz * 0.3);
        } else if (k === 4) { // Thurisaz ᚦ
          ctx2.moveTo(-sz * 0.32, -sz); ctx2.lineTo(-sz * 0.32, sz);
          ctx2.moveTo(-sz * 0.32, -sz * 0.45); ctx2.lineTo(sz * 0.48, 0); ctx2.lineTo(-sz * 0.32, sz * 0.45);
        } else { // Sowilo ᛊ
          ctx2.moveTo(sz * 0.42, -sz); ctx2.lineTo(-sz * 0.42, -sz * 0.12);
          ctx2.lineTo(sz * 0.42, sz * 0.12); ctx2.lineTo(-sz * 0.42, sz);
        }
        ctx2.stroke(); ctx2.restore();
      };
      cm.strokeStyle = strokeCol; cm.lineWidth = 2.6; cm.lineCap = 'round'; cm.lineJoin = 'round'; renderPath(cm);
      cb.strokeStyle = '#181818'; cb.lineWidth = 4.0; cb.lineCap = 'round'; renderPath(cb);
      ce.strokeStyle = glowCol; ce.lineWidth = 3.6; ce.lineCap = 'round'; renderPath(ce);
    };

    def.faces.forEach((f, fi) => {
      const { cxPx, cyPx, radPx, polyPx } = f;
      const cellR = radPx * 1.12;

      cm.save(); cb.save(); cr.save(); cmt.save(); ce.save();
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
          const sz = 1.5 + srnd() * 3.8;
          cm.fillStyle = i % 3 === 0 ? 'rgba(220,214,204,0.08)' : 'rgba(14,10,7,0.20)';
          cm.fillRect(x, y, sz, sz);
          cb.fillStyle = i % 2 === 0 ? 'rgba(218,218,218,0.34)' : 'rgba(42,42,42,0.34)';
          cb.fillRect(x, y, sz, sz);
        }
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.3, py = cyPx + (srnd() - 0.5) * radPx * 1.3;
          cm.strokeStyle = 'rgba(14,10,7,0.74)'; cm.lineWidth = 2.2;
          cb.strokeStyle = '#141414'; cb.lineWidth = 3.8;
          cm.beginPath(); cb.beginPath(); cm.moveTo(px, py); cb.moveTo(px, py);
          for (let s = 0; s < 4; s++) { px += (srnd() - 0.5) * radPx * 0.55; py += (srnd() - 0.5) * radPx * 0.55; cm.lineTo(px, py); cb.lineTo(px, py); }
          cm.stroke(); cb.stroke();
        }
      } else if (pat === 'old_oak' || pat === 'oak_timber') {
        const isTimber = pat === 'oak_timber';
        for (let k = -15; k <= 15; k++) {
          const y0 = cyPx + k * (cellR * 0.068), dark = (k % 3 === 0);
          cm.strokeStyle = dark ? 'rgba(18,9,3,0.36)' : 'rgba(166,130,90,0.16)';
          cm.lineWidth = dark ? 2.4 : 1.3;
          cb.strokeStyle = dark ? 'rgba(48,48,48,0.40)' : 'rgba(195,195,195,0.20)'; cb.lineWidth = 1.6;
          const bend = isTimber ? (srnd() - 0.5) * 4 : Math.sin(k * 0.45) * 10;
          cm.beginPath(); cb.beginPath(); cm.moveTo(cxPx - cellR, y0); cb.moveTo(cxPx - cellR, y0);
          cm.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cb.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cm.stroke(); cb.stroke();
        }
      } else if (pat === 'rusted_iron') {
        cr.fillStyle = roughFill(0.32); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let i = 0; i < 36; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.7, y = cyPx + (srnd() - 0.5) * cellR * 1.7, r = 4 + srnd() * 9;
          cm.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.18)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        for (let i = 0; i < 14; i++) {
          const ang = srnd() * Math.PI * 2, dist = radPx * (0.32 + srnd() * 0.54);
          const rx = cxPx + Math.cos(ang) * dist, ry = cyPx + Math.sin(ang) * dist, rr = 8 + srnd() * 18;
          const rg = cm.createRadialGradient(rx, ry, 2, rx, ry, rr);
          rg.addColorStop(0, i % 2 === 0 ? 'rgba(138,68,32,0.78)' : 'rgba(98,42,18,0.72)');
          rg.addColorStop(1, 'rgba(120,50,20,0)');
          cm.fillStyle = rg; cm.beginPath(); cm.arc(rx, ry, rr, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.96); cr.beginPath(); cr.arc(rx, ry, rr * 0.85, 0, Math.PI * 2); cr.fill();
          cmt.fillStyle = metalFill(0.06); cmt.beginPath(); cmt.arc(rx, ry, rr * 0.85, 0, Math.PI * 2); cmt.fill();
        }
      } else if (pat === 'carved_bone' || pat === 'rune_bone' || pat === 'polished_ivory') {
        const isIvory = pat === 'polished_ivory', isRune = pat === 'rune_bone';
        if (isIvory) {
          cm.strokeStyle = 'rgba(110,85,55,0.12)'; cm.lineWidth = 1.2;
          for (let k = -9; k <= 9; k++) {
            const off = k * (cellR * 0.13);
            cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + off); cm.lineTo(cxPx + cellR, cyPx + off - cellR * 0.32); cm.stroke();
          }
        } else {
          for (let i = 0; i < 70; i++) {
            const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
            cm.fillStyle = i % 3 === 0 ? 'rgba(62,40,18,0.20)' : 'rgba(255,248,235,0.08)';
            cm.fillRect(x, y, 2.0 + srnd() * 3.0, 1.3);
          }
        }
        if (isRune) {
          const m = polyPx.length;
          cm.strokeStyle = 'rgba(68,36,18,0.78)'; cm.lineWidth = 2.0;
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
          cm.strokeStyle = k % 2 === 0 ? 'rgba(195,190,185,0.08)' : 'rgba(10,8,7,0.30)'; cm.lineWidth = 2.6;
          cb.strokeStyle = k % 2 === 0 ? 'rgba(205,205,205,0.30)' : 'rgba(55,55,55,0.36)'; cb.lineWidth = 2.8;
          cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + d - 18); cm.lineTo(cxPx + cellR, cyPx + d + 18); cm.stroke();
          cb.beginPath(); cb.moveTo(cxPx - cellR, cyPx + d - 18); cb.lineTo(cxPx + cellR, cyPx + d + 18); cb.stroke();
        }
      } else if (pat === 'terracotta_clay') {
        for (let i = 0; i < 120; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          cm.fillStyle = i % 2 === 0 ? 'rgba(235,194,155,0.08)' : 'rgba(54,20,8,0.18)'; cm.fillRect(x, y, 2.2, 2.2);
        }
        traceShrink(cm, 0.78); cm.strokeStyle = 'rgba(225,176,135,0.35)'; cm.lineWidth = 1.6; cm.stroke();
      } else if (pat === 'copper_ore') {
        cr.fillStyle = roughFill(0.55); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let v = 0; v < 4; v++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.2, py = cyPx + (srnd() - 0.5) * radPx * 1.2;
          cm.strokeStyle = '#d99366'; cm.lineWidth = 3.2;
          cr.strokeStyle = roughFill(0.22); cr.lineWidth = 4.4;
          cmt.strokeStyle = metalFill(0.86); cmt.lineWidth = 4.4;
          cm.beginPath(); cr.beginPath(); cmt.beginPath(); cm.moveTo(px, py); cr.moveTo(px, py); cmt.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.62; py += (srnd() - 0.5) * radPx * 0.62; cm.lineTo(px, py); cr.lineTo(px, py); cmt.lineTo(px, py); }
          cm.stroke(); cr.stroke(); cmt.stroke();
        }
      } else if (pat === 'imperial_jade') {
        for (let i = 0; i < 8; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.1, y = cyPx + (srnd() - 0.5) * radPx * 1.1, r = radPx * (0.28 + srnd() * 0.34);
          const jg = cm.createRadialGradient(x, y, 2, x, y, r);
          jg.addColorStop(0, i % 2 === 0 ? 'rgba(115,156,95,0.28)' : 'rgba(18,32,14,0.44)');
          jg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = jg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
      } else if (pat === 'patina_copper' || pat === 'heavy_patina') {
        const heavy = pat === 'heavy_patina';
        for (let i = 0; i < 12; i++) {
          const ang = srnd() * Math.PI * 2, d = radPx * (heavy ? 0.28 : 0.44) + srnd() * radPx * 0.42;
          const x = cxPx + Math.cos(ang) * d, y = cyPx + Math.sin(ang) * d, r = 8 + srnd() * 16;
          const pg = cm.createRadialGradient(x, y, 2, x, y, r);
          pg.addColorStop(0, heavy ? 'rgba(108,162,124,0.48)' : 'rgba(130,170,142,0.48)');
          pg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = pg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.88); cr.beginPath(); cr.arc(x, y, r * 0.75, 0, Math.PI * 2); cr.fill();
        }
      } else if (pat === 'volcanic_obsidian') {
        cr.fillStyle = roughFill(0.10); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let k = 0; k < 5; k++) {
          const r = radPx * (0.28 + k * 0.17);
          cm.strokeStyle = 'rgba(120,132,150,0.16)'; cm.lineWidth = 1.8;
          cb.strokeStyle = 'rgba(185,185,185,0.22)'; cb.lineWidth = 2.0;
          cm.beginPath(); cm.arc(cxPx - radPx * 0.42, cyPx - radPx * 0.42, r, 0.12, 1.32); cm.stroke();
          cb.beginPath(); cb.arc(cxPx - radPx * 0.42, cyPx - radPx * 0.42, r, 0.12, 1.32); cb.stroke();
        }
      } else if (pat === 'stitched_leather') {
        for (let i = 0; i < 110; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.85, y = cyPx + (srnd() - 0.5) * cellR * 1.85, r = 1.8 + srnd() * 2.6;
          cm.fillStyle = i % 2 === 0 ? 'rgba(195,155,120,0.06)' : 'rgba(14,6,2,0.20)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        cm.save(); cb.save(); cm.setLineDash([8, 6]); cb.setLineDash([8, 6]);
        traceShrink(cm, 0.82); cm.strokeStyle = '#c9b08e'; cm.lineWidth = 2.4; cm.stroke();
        traceShrink(cb, 0.82); cb.strokeStyle = '#ffffff'; cb.lineWidth = 3.2; cb.stroke();
        cm.restore(); cb.restore();
      } else if (pat === 'aged_brass') {
        cr.fillStyle = roughFill(0.28); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let r = 10; r < cellR; r += 6) {
          cm.strokeStyle = r % 12 === 0 ? 'rgba(245,220,155,0.14)' : 'rgba(35,24,6,0.14)'; cm.lineWidth = 1.4;
          cm.beginPath(); cm.arc(cxPx, cyPx, r, 0, Math.PI * 2); cm.stroke();
        }
      } else if (pat === 'banded_malachite') {
        const ox = cxPx + (srnd() - 0.5) * radPx * 0.62, oy = cyPx + (srnd() - 0.5) * radPx * 0.62;
        const bands = ['#0c2b27', '#1c4d48', '#347a70', '#143834', '#529c8e', '#0f302c', '#28635b'];
        for (let b = 12; b >= 1; b--) {
          const r = (b / 12) * cellR * 1.44;
          cm.fillStyle = bands[b % bands.length];
          cm.beginPath(); cm.ellipse(ox, oy, r, r * (0.72 + (b % 3) * 0.08), 0.35 + fi * 0.2, 0, Math.PI * 2); cm.fill();
        }

      // ================================================================
      // 9 СКИНОВ RARE — МАСТЕРСКИЕ PBR-ПОВЕРХНОСТИ 1-в-1 С КАРТИНКАМИ!
      // ================================================================
      } else if (pat === 'sapphire_filigree') {
        // 💎 Сапфировая Филигрань: глубокий градиент полночно-синего → кобальта → яркого сапфира + барочная СЕРЕБРЯНАЯ филигрань!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#6db6ff'], [0.28, '#2864d4'], [0.64, '#133280'], [1, '#071236']],
          '#60a5fa', 0.40, 0.20, '#2563eb', 0.56
        );
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#d4e2f2', '#ffffff', 1.08);

      } else if (pat === 'aqua_filigree') {
        // 🌊 Аквамариновый Узор: светлый прозрачный аквамарин + утончённая БЕЛАЯ платиновая филигрань!
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(186,245,248,0.48)', 'rgba(104,186,192,0.34)', 'rgba(32,88,96,0.58)', '#38d9e8');
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#dceff0', '#ffffff', 0.95);

      } else if (pat === 'glacial_ice') {
        // ❄️ Ледниковый Кристалл: зеркально-глянцевый прозрачный лёд с выразительным бело-небесно-глубоководным градиентом!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#f4fdff'], [0.28, '#a6e5fc'], [0.64, '#45a2cf'], [1, '#18547a']],
          '#e0f7ff', 0.44, 0.26, '#52c8f5', 0.38
        );
        // Чёткий глянцевый снежно-белый край скола льдины (высокий контраст!)
        traceShrink(cm, 0.93); cm.strokeStyle = 'rgba(242,253,255,0.72)'; cm.lineWidth = 6.2; cm.stroke();
        // Острые кристаллические полосы преломления и трещины во льду
        for (let k = 0; k < 4; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.18, py = cyPx + (srnd() - 0.5) * radPx * 1.18;
          cm.strokeStyle = 'rgba(255,255,255,0.82)'; cm.lineWidth = 1.9;
          cb.strokeStyle = '#202020'; cb.lineWidth = 2.6;
          ce.strokeStyle = '#d8f5ff'; ce.lineWidth = 1.6;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.54; py += (srnd() - 0.5) * radPx * 0.54; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        // Нежные застывшие пузырьки воздуха внутри прозрачного льда
        for (let b = 0; b < 7; b++) {
          const bx = cxPx + (srnd() - 0.5) * radPx * 1.0, by = cyPx + (srnd() - 0.5) * radPx * 1.0, br = 1.6 + srnd() * 2.6;
          cm.fillStyle = 'rgba(255,255,255,0.60)'; cm.beginPath(); cm.arc(bx, by, br, 0, Math.PI * 2); cm.fill();
        }

      } else if (pat === 'frost_runes') {
        // ❄️ Северные Руны Льда: МАТОВЫЙ заиндевелый камень-лёд (контраст к глянцу Ледникового!) + ЯРКИЕ вырезанные руны Футарка!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#e8f6fb'], [0.34, '#a2cee0'], [0.70, '#5a8ea8'], [1, '#294e69']],
          '#d8f3fc', 0.25, 0.06, '#00c8ff', 0.22
        );
        // Матовая инеистая зернистость на поверхности (roughness 0.42–0.60 — реально морозный иней!)
        for (let i = 0; i < 110; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.85, y = cyPx + (srnd() - 0.5) * cellR * 1.85;
          cm.fillStyle = i % 2 === 0 ? 'rgba(245,252,255,0.12)' : 'rgba(20,52,78,0.10)';
          cm.fillRect(x, y, 2.4, 2.4);
          cr.fillStyle = roughFill(0.42 + srnd() * 0.20); cr.fillRect(x, y, 3.5, 3.5);
        }
        // Врезанная светящаяся рунная рамка-кольцо по периметру каждой грани (сразу отличает скин!)
        traceShrink(cm, 0.87); cm.strokeStyle = 'rgba(10,56,88,0.62)'; cm.lineWidth = 4.6; cm.stroke();
        traceShrink(cm, 0.87); cm.strokeStyle = '#7ef0ff'; cm.lineWidth = 2.0; cm.stroke();
        traceShrink(cb, 0.87); cb.strokeStyle = '#181818'; cb.lineWidth = 5.2; cb.stroke();
        traceShrink(ce, 0.87); ce.strokeStyle = '#00e5ff'; ce.lineWidth = 3.2; ce.stroke();
        // Крупные чёткие светящиеся скандинавские руны Старшего Футарка на каждой стороне грани!
        const m = polyPx.length;
        for (let j = 0; j < m; j++) {
          const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
          const ex = cxPx + ((p0[0] + p1[0]) * 0.5 - cxPx) * 0.72;
          const ey = cyPx + ((p0[1] + p1[1]) * 0.5 - cyPx) * 0.72;
          const ang = Math.atan2(ey - cyPx, ex - cxPx) + Math.PI / 2;
          drawNordicRuneGlyph(ex, ey, radPx * 0.165, ang, fi + j, '#0a3a5c', '#00eeff');
          drawNordicRuneGlyph(ex, ey, radPx * 0.165, ang, fi + j, '#b8f8ff', '#00eeff');
        }

      } else if (pat === 'frosted_seaglass') {
        // 🌊 Морское Стекло: НЕ СИНЕЕ, а настоящий зелёно-бирюзовый градиент морской пены и лагуны + сатиновая матовость!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#bdfce9'], [0.28, '#54d9c6'], [0.64, '#1b8f85'], [1, '#094a4d']],
          '#7ef7df', 0.34, 0.0, '#2dd4bf', 0.38
        );
        // Мягкое матово-бархатистое «обтачивание морским песком» (БЕЗ острых граней!)
        for (let i = 0; i < 160; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          cm.fillStyle = i % 2 === 0 ? 'rgba(225,255,248,0.10)' : 'rgba(6,52,50,0.11)';
          cm.fillRect(x, y, 2.5, 2.5);
          cr.fillStyle = roughFill(0.44 + srnd() * 0.22); cr.fillRect(x, y, 3.6, 3.6);
        }
        // Мягкий обкатанный водой светло-мятный ореол по краям грани
        traceShrink(cm, 0.90); cm.strokeStyle = 'rgba(205,255,244,0.44)'; cm.lineWidth = 7.5; cm.stroke();
        // Объёмные пузырьки воздуха внутри зелёно-бирюзового стекла (с полумесяцем-бликом!)
        for (let b = 0; b < 12; b++) {
          const bx = cxPx + (srnd() - 0.5) * radPx * 1.15, by = cyPx + (srnd() - 0.5) * radPx * 1.15;
          const br = 2.6 + srnd() * 5.4;
          cm.fillStyle = 'rgba(8,64,62,0.24)'; cm.beginPath(); cm.arc(bx, by, br, 0, Math.PI * 2); cm.fill();
          cm.strokeStyle = 'rgba(218,255,248,0.64)'; cm.lineWidth = 1.5; cm.stroke();
          cm.fillStyle = 'rgba(255,255,255,0.78)'; cm.beginPath(); cm.arc(bx - br * 0.32, by - br * 0.32, br * 0.28, 0, Math.PI * 2); cm.fill();
        }

      } else if (pat === 'clockwork_gears') {
        // ⚙️ Паровой Механизм: 100% плотный античный латунно-бронзовый механизм с шестернями и винтами!
        // Тёмный глубокий колодец механизма (матовый, неметаллический)
        cm.fillStyle = '#201106'; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cr.fillStyle = roughFill(0.84); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cmt.fillStyle = metalFill(0.18); cmt.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);

        // Пересекающиеся детализированные латунные шестерни разного размера!
        drawPrecisionGear(cxPx - radPx * 0.36, cyPx - radPx * 0.28, radPx * 0.34, 10, '#b5843c', '#f0cf84', 0.65);
        drawPrecisionGear(cxPx + radPx * 0.38, cyPx + radPx * 0.26, radPx * 0.31, 9, '#9e6e2c', '#e6be6c', 0.65);
        drawPrecisionGear(cxPx + radPx * 0.30, cyPx - radPx * 0.34, radPx * 0.22, 8, '#c29248', '#f7dc96', 0.55);
        drawPrecisionGear(cxPx, cyPx, radPx * 0.54, 14, '#c4964c', '#fae19c', 0.50);

        // Внутренняя массивная латунная рама и винтики в углах
        traceShrink(cm, 0.89); cm.strokeStyle = '#c99b52'; cm.lineWidth = 7.2; cm.stroke();
        traceShrink(cm, 0.89); cm.strokeStyle = '#fae2a0'; cm.lineWidth = 2.0; cm.stroke();
        traceShrink(cb, 0.89); cb.strokeStyle = '#ffffff'; cb.lineWidth = 8.0; cb.stroke();
        traceShrink(cmt, 0.89); cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = 8.5; cmt.stroke();
        traceShrink(cr, 0.89); cr.strokeStyle = roughFill(0.24); cr.lineWidth = 8.5; cr.stroke();
        polyPx.forEach(p => {
          drawScrewRivet(cxPx + (p[0] - cxPx) * 0.77, cyPx + (p[1] - cyPx) * 0.77, 4.2, '#d4a85c');
        });
        // Центральная тёмная бронзовая плашка под цифру (чтобы цифра читалась идеально поверх шестерён!)
        cm.fillStyle = 'rgba(28,15,6,0.72)'; cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.34, 0, Math.PI * 2); cm.fill();
        cm.strokeStyle = '#e0b868'; cm.lineWidth = 2.2; cm.stroke();

      } else if (pat === 'steampunk_aether') {
        // ⚙️ Куб Стимпанка: 100% ПЛОТНЫЙ — античная зелёная патина + массивная бронзовая броня, шестерни и клёпки!
        const pg = cm.createRadialGradient(cxPx, cyPx, radPx * 0.08, cxPx, cyPx, cellR);
        pg.addColorStop(0, '#4f8c69'); pg.addColorStop(0.55, '#2f5c43'); pg.addColorStop(1, '#1a3627');
        cm.fillStyle = pg; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cr.fillStyle = roughFill(0.68); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cmt.fillStyle = metalFill(0.12); cmt.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);

        // Текстура окисленной изумрудной патины внутри панели
        for (let i = 0; i < 65; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.4, y = cyPx + (srnd() - 0.5) * radPx * 1.4, r = 4 + srnd() * 11;
          cm.fillStyle = i % 2 === 0 ? 'rgba(116,196,148,0.14)' : 'rgba(16,42,28,0.22)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        // Встроенные латунные шестерни стимпанка прямо поверх патины!
        drawPrecisionGear(cxPx - radPx * 0.34, cyPx - radPx * 0.28, radPx * 0.28, 9, '#bd8e44', '#f0cf80', 0.48);
        drawPrecisionGear(cxPx + radPx * 0.34, cyPx + radPx * 0.28, radPx * 0.26, 9, '#b5863c', '#ebd082', 0.48);

        // Тяжёлая античная золотисто-бронзовая рама с винтами по углам (1-в-1 с обложкой Куба Стимпанка!)
        traceShrink(cm, 0.88); cm.strokeStyle = '#c49648'; cm.lineWidth = 8.5; cm.stroke();
        traceShrink(cm, 0.88); cm.strokeStyle = '#f5da90'; cm.lineWidth = 2.2; cm.stroke();
        traceShrink(cb, 0.88); cb.strokeStyle = '#ffffff'; cb.lineWidth = 9.0; cb.stroke();
        traceShrink(cmt, 0.88); cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = 9.5; cmt.stroke();
        traceShrink(cr, 0.88); cr.strokeStyle = roughFill(0.24); cr.lineWidth = 9.5; cr.stroke();
        polyPx.forEach(p => {
          drawScrewRivet(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 4.6, '#d9ab58');
        });
        // Деликатное изумрудное свечение из-под шестерёнок
        const eg = ce.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.56);
        eg.addColorStop(0, 'rgba(92,224,154,0.45)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = eg; ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.62, 0, Math.PI * 2); ce.fill();

      } else if (pat === 'amethyst_facets') {
        // 🔮 Кристалл Аметиста: богатый самоцветный градиент от жемчужно-сиреневого до глубокого виноградного индиго с пурпурным огнём!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#f0dcff'], [0.26, '#be74f5'], [0.60, '#782dc2'], [1, '#240745']],
          '#e879f9', 0.36, 0.24, '#a855f7', 0.56
        );
        // Жемчужно-сиреневый светящийся кант природной кристаллической кромки (как на обложке Кристалла Аметиста!)
        traceShrink(cm, 0.92); cm.strokeStyle = 'rgba(242,222,255,0.56)'; cm.lineWidth = 5.4; cm.stroke();
        // Диагональные линии скола натурального кристалла
        for (let k = 0; k < 3; k++) {
          const a = srnd() * Math.PI;
          const dx = Math.cos(a) * radPx * 0.92, dy = Math.sin(a) * radPx * 0.92;
          cm.strokeStyle = 'rgba(248,236,255,0.48)'; cm.lineWidth = 1.8;
          cm.beginPath(); cm.moveTo(cxPx - dx, cyPx - dy); cm.lineTo(cxPx + dx, cyPx + dy); cm.stroke();
          cb.strokeStyle = 'rgba(235,235,235,0.38)'; cb.lineWidth = 2.2;
          cb.beginPath(); cb.moveTo(cxPx - dx, cyPx - dy); cb.lineTo(cxPx + dx, cyPx + dy); cb.stroke();
        }

      } else if (pat === 'midnight_sapphire') {
        // 🌌 Полуночный Сапфир: 100% ПЛОТНЫЙ тёмный гранёный сапфир + строгая двойная серебряная рама!
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(84,104,142,0.34)', 'rgba(34,44,68,0.48)', 'rgba(12,16,26,0.76)', '#2c4678');
        // Строгая архитектурная двойная серебряная инкрустация (1-в-1 с обложкой Полуночного Сапфира!)
        traceShrink(cm, 0.90); cm.strokeStyle = '#c4cedc'; cm.lineWidth = 4.2; cm.stroke();
        traceShrink(cm, 0.83); cm.strokeStyle = 'rgba(184,198,218,0.68)'; cm.lineWidth = 1.8; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#f2f2f2'; cb.lineWidth = 4.6; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = 5.5; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.20); cr.lineWidth = 5.5; cr.stroke();
        // Уголковые серебряные шевроны
        polyPx.forEach(p => {
          const bx = cxPx + (p[0] - cxPx) * 0.78, by = cyPx + (p[1] - cyPx) * 0.78;
          cm.fillStyle = '#dce4f0'; cm.beginPath(); cm.arc(bx, by, 2.8, 0, Math.PI * 2); cm.fill();
          cmt.fillStyle = metalFill(0.94); cmt.beginPath(); cmt.arc(bx, by, 3.0, 0, Math.PI * 2); cmt.fill();
        });

      // ================================================================
      // 9 СКИНОВ EPIC — ЭТАП 5.5: ТОЧНОЕ 1-в-1 СООТВЕТСТВИЕ КАРТОЧКАМ (image_7822ea.jpg)
      // ================================================================
      } else if (pat === 'epic_amethyst') {
        // 🔮 Тайный Аметист: глубокий глянцевый градиент от тёмно-сливового индиго к сияющему пурпурно-розовому сердцу (1-в-1 с карточкой!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#f2a8ee'], [0.22, '#ab36bd'], [0.54, '#591178'], [0.82, '#2a0542'], [1, '#12021f']],
          '#f590e8', 0.44, 0.26, '#c93de8', 0.62
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#160224', 0.58, 0.06);
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#e6b282', '#fff0d6', 1.12);
        polyPx.forEach(p => {
          const bx = cxPx + (p[0] - cxPx) * 0.72, by = cyPx + (p[1] - cyPx) * 0.72;
          cm.fillStyle = '#f5a3f5'; cm.beginPath(); cm.arc(bx, by, 3.4, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = '#e879f9'; ce.beginPath(); ce.arc(bx, by, 4.2, 0, Math.PI * 2); ce.fill();
        });

      } else if (pat === 'epic_blood_ruby') {
        // 🩸 Кровавый Рубин: НАСТОЯЩИЙ бордово-кроваво-красный градиент с тёмно-вишнёвым стеклом (ноль рыжины!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#db1426'], [0.24, '#9e0816'], [0.56, '#57030d'], [0.84, '#290106'], [1, '#120002']],
          '#d40d20', 0.46, 0.28, '#c40a1a', 0.66
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#160002', 0.62, 0.05);
        // Тёмные внутренние прожилки густой крови внутри рубина
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 0.9, py = cyPx + (srnd() - 0.5) * radPx * 0.9;
          cm.strokeStyle = 'rgba(22,0,3,0.68)'; cm.lineWidth = 2.4;
          cm.beginPath(); cm.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.55; py += (srnd() - 0.5) * radPx * 0.55; cm.lineTo(px, py); }
          cm.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#c98c3a', '#f7cf86', 1.06);
        polyPx.forEach(p => {
          const vx = cxPx + (p[0] - cxPx) * 0.88, vy = cyPx + (p[1] - cyPx) * 0.88;
          const tx = cxPx + (p[0] - cxPx) * 0.48, ty = cyPx + (p[1] - cyPx) * 0.48;
          cm.strokeStyle = '#d99a44'; cm.lineWidth = 3.4; cm.lineCap = 'round';
          cm.beginPath(); cm.moveTo(vx, vy); cm.lineTo(tx, ty); cm.stroke();
          cb.strokeStyle = '#ffffff'; cb.lineWidth = 4.0;
          cb.beginPath(); cb.moveTo(vx, vy); cb.lineTo(tx, ty); cb.stroke();
          cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 4.2;
          cmt.beginPath(); cmt.moveTo(vx, vy); cmt.lineTo(tx, ty); cmt.stroke();
        });

      } else if (pat === 'epic_storm') {
        // ⚡ Грозовая Молния: стально-голубой штормовой кристалл + МАССИВНАЯ ТЁМНАЯ КОВАНАЯ СТАЛЬНАЯ РАМА + яркие молнии!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#d2ecff'], [0.30, '#6a97c2'], [0.66, '#2e4c73'], [1, '#122038']],
          '#93d8ff', 0.36, 0.18, '#4cb8ff', 0.48
        );
        for (let i = 0; i < 6; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.0, y = cyPx + (srnd() - 0.5) * radPx * 1.0, r = radPx * (0.28 + srnd() * 0.32);
          const cg = cm.createRadialGradient(x, y, 2, x, y, r);
          cg.addColorStop(0, i % 2 === 0 ? 'rgba(210,242,255,0.28)' : 'rgba(12,22,42,0.42)');
          cg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = cg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        // Чёткие ветвящиеся бело-голубые молнии
        for (let k = 0; k < 4; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.05, py = cyPx + (srnd() - 0.5) * radPx * 1.05;
          cm.strokeStyle = 'rgba(235,252,255,0.95)'; cm.lineWidth = 2.6;
          cb.strokeStyle = '#141414'; cb.lineWidth = 3.6;
          ce.strokeStyle = '#8ce0ff'; ce.lineWidth = 3.8;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 4; s++) {
            px += (srnd() - 0.5) * radPx * 0.54; py += (srnd() - 0.5) * radPx * 0.54;
            cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py);
          }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        // Массивная кованая серебристо-железная готическая рама с заклёпками (как на карточке Грозовой Молнии!)
        traceShrink(cm, 0.89); cm.strokeStyle = '#334254'; cm.lineWidth = 10.5; cm.stroke();
        traceShrink(cm, 0.89); cm.strokeStyle = '#b8cde0'; cm.lineWidth = 5.4; cm.stroke();
        traceShrink(cm, 0.89); cm.strokeStyle = '#edf6ff'; cm.lineWidth = 1.6; cm.stroke();
        traceShrink(cb, 0.89); cb.strokeStyle = '#ffffff'; cb.lineWidth = 9.5; cb.stroke();
        traceShrink(cmt, 0.89); cmt.strokeStyle = metalFill(0.94); cmt.lineWidth = 10.5; cmt.stroke();
        traceShrink(cr, 0.89); cr.strokeStyle = roughFill(0.22); cr.lineWidth = 10.5; cr.stroke();
        polyPx.forEach(p => {
          drawScrewRivet(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 4.2, '#b8cde0');
        });

      } else if (pat === 'epic_lightning') {
        // ⚡ Сфера Шторма: ярчайший ледяно-лазурный электрический кристалл БЕЗ стальной рамы + паутина белой плазмы!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#f5ffff'], [0.28, '#82f2ff'], [0.62, '#2da2bf'], [1, '#12465e']],
          '#c2fbff', 0.54, 0.26, '#38f2ff', 0.76
        );
        for (let k = 0; k < 6; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 0.30, py = cyPx + (srnd() - 0.5) * radPx * 0.30;
          const baseA = (Math.PI * 2 * k) / 6 + srnd() * 0.35;
          cm.strokeStyle = 'rgba(255,255,255,0.96)'; cm.lineWidth = 2.8;
          ce.strokeStyle = '#80f8ff'; ce.lineWidth = 4.4;
          cm.beginPath(); ce.beginPath(); cm.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 1; s <= 4; s++) {
            const dist = (s / 4) * radPx * 0.94;
            px = cxPx + Math.cos(baseA + (srnd() - 0.5) * 0.42) * dist;
            py = cyPx + Math.sin(baseA + (srnd() - 0.5) * 0.42) * dist;
            cm.lineTo(px, py); ce.lineTo(px, py);
          }
          cm.stroke(); ce.stroke();
        }
        traceShrink(cm, 0.92); cm.strokeStyle = 'rgba(235,254,255,0.82)'; cm.lineWidth = 5.2; cm.stroke();
        traceShrink(ce, 0.92); ce.strokeStyle = '#4df5ff'; ce.lineWidth = 4.0; ce.stroke();

      } else if (pat === 'epic_void') {
        // 🌀 Некротическая Бездна: ГЛЯНЦЕВЫЙ фиолетово-тёмно-зелёный градиент (астральный фиолет → глубокая тёмно-зелёная бирюза!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#8538cc'], [0.30, '#441d73'], [0.60, '#10453e'], [0.85, '#092b27'], [1, '#051414']],
          '#38d9be', 0.32, 0.18, '#8b2ee0', 0.46
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#080c14', 0.54, 0.09);
        // Закрученная спираль портала Бездны (изумрудно-бирюзовая + фиолетовая)
        for (let arm = 0; arm < 2; arm++) {
          const colA = arm === 0 ? '#42f0d6' : '#c084fc';
          cm.strokeStyle = HEX_RGBA(colA, 0.62); cm.lineWidth = 3.0;
          ce.strokeStyle = colA; ce.lineWidth = 3.2;
          cm.beginPath(); ce.beginPath();
          for (let s = 0; s <= 24; s++) {
            const t = s / 24, a = arm * Math.PI + t * Math.PI * 2.2, r = radPx * 0.16 + t * radPx * 0.66;
            const sx = cxPx + Math.cos(a) * r, sy = cyPx + Math.sin(a) * r;
            if (s === 0) { cm.moveTo(sx, sy); ce.moveTo(sx, sy); } else { cm.lineTo(sx, sy); ce.lineTo(sx, sy); }
          }
          cm.stroke(); ce.stroke();
        }
        // Тонкая сияющая бирюзово-зелёная грань Бездны (отличает от массивной фиолетовой брони Проклятого Изумруда!)
        traceShrink(cm, 0.90); cm.strokeStyle = 'rgba(66,240,214,0.82)'; cm.lineWidth = 3.2; cm.stroke();
        traceShrink(ce, 0.90); ce.strokeStyle = '#38e8cc'; ce.lineWidth = 3.2; ce.stroke();

      } else if (pat === 'epic_bramble') {
        // 🌿 Живой Терновник: глубокий глянцевый изумрудно-зелёный градиент (убрана лишняя яркость!) + КОРИЧНЕВЫЕ шипастые веточки!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#58c952'], [0.28, '#227a2d'], [0.64, '#0d4017'], [1, '#061f0b']],
          '#3be056', 0.32, 0.22, '#2ec746', 0.48
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#051a09', 0.56, 0.10);
        // Коричневые древесные веточки с шипами и изумрудными листьями прямо на гранях куба!
        drawBrownWoodyTwigs(cxPx, cyPx, polyPx, 'thorny');

      } else if (pat === 'epic_forest_rune') {
        // 🌲 Лесной Рунный Камень: глубокий полированный лесной зелёный (НЕ светлый, НЕ матовый!) + тонкие коричневые корни + ЗОЛОТЫЕ руны!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#548c32'], [0.30, '#2a571c'], [0.66, '#13300d'], [1, '#091a06']],
          '#78b83e', 0.24, 0.08, '#ffcf38', 0.22
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#081405', 0.52, 0.16);
        // Тонкие благородные прожилки тёмного нефритового камня
        for (let i = 0; i < 45; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.75, y = cyPx + (srnd() - 0.5) * cellR * 1.75;
          cm.fillStyle = i % 2 === 0 ? 'rgba(145,196,76,0.12)' : 'rgba(8,18,5,0.18)';
          cm.fillRect(x, y, 2.2 + srnd() * 2.6, 2.2 + srnd() * 2.6);
        }
        // Тонкие коричневые корни-веточки по краям (без листьев и шипов — чёткий контраст с Живым Терновником!)
        drawBrownWoodyTwigs(cxPx, cyPx, polyPx, 'roots');
        // Тёплое ЗОЛОТОЕ резное рунное кольцо друидов + золотые скандинавские руны!
        cm.strokeStyle = 'rgba(18,28,6,0.82)'; cm.lineWidth = 5.4;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); cm.stroke();
        cm.strokeStyle = '#ffd94a'; cm.lineWidth = 2.6;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); cm.stroke();
        cb.strokeStyle = '#141414'; cb.lineWidth = 5.6;
        cb.beginPath(); cb.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); cb.stroke();
        ce.strokeStyle = '#ffc82e'; ce.lineWidth = 3.8;
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); ce.stroke();
        const m = polyPx.length;
        for (let j = 0; j < m; j++) {
          const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
          const ex = cxPx + ((p0[0] + p1[0]) * 0.5 - cxPx) * 0.74;
          const ey = cyPx + ((p0[1] + p1[1]) * 0.5 - cyPx) * 0.74;
          drawNordicRuneGlyph(ex, ey, radPx * 0.155, Math.atan2(ey - cyPx, ex - cxPx) + Math.PI / 2, fi + j + 2, '#ffea75', '#ffbe2e');
        }

      } else if (pat === 'epic_necrotic') {
        // 💀 Проклятый Изумруд: ГЛЯНЦЕВЫЙ тёмно-зелёный изумруд в центре, перетекающий в проклятый тёмно-фиолетовый край + когтистая броня!
        const ng = cm.createRadialGradient(cxPx - radPx * 0.10, cyPx - radPx * 0.12, radPx * 0.06, cxPx, cyPx, cellR * 1.04);
        ng.addColorStop(0, '#36c96c');
        ng.addColorStop(0.36, '#135c32');
        ng.addColorStop(0.68, '#38155c');
        ng.addColorStop(1, '#160626');
        cm.fillStyle = ng; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#110420', 0.48, 0.08);

        // Внутренние грани самоцвета + ядовито-изумрудные проклятые трещины
        for (let k = 0; k < 4; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.0, py = cyPx + (srnd() - 0.5) * radPx * 1.0;
          const colT = k % 3 === 0 ? '#c084fc' : '#5cff9e';
          cm.strokeStyle = colT; cm.lineWidth = 2.6;
          cb.strokeStyle = '#121212'; cb.lineWidth = 4.2;
          ce.strokeStyle = colT; ce.lineWidth = 3.6;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.56; py += (srnd() - 0.5) * radPx * 0.56; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        // Глянцевая тёмно-фиолетовая когтистая оправа с острыми уголками-шипами (1-в-1 с карточкой Проклятого Изумруда!)
        traceShrink(cm, 0.90); cm.strokeStyle = '#4e2078'; cm.lineWidth = 8.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#9b5de5'; cm.lineWidth = 2.2; cm.stroke();
        traceShrink(cm, 0.83); cm.strokeStyle = 'rgba(82,255,148,0.85)'; cm.lineWidth = 2.2; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#f2f2f2'; cb.lineWidth = 8.4; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.88); cmt.lineWidth = 8.8; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.16); cr.lineWidth = 8.8; cr.stroke();
        traceShrink(ce, 0.83); ce.strokeStyle = '#38ff86'; ce.lineWidth = 3.0; ce.stroke();
        polyPx.forEach(p => {
          const vx = cxPx + (p[0] - cxPx) * 0.88, vy = cyPx + (p[1] - cyPx) * 0.88;
          const tx = cxPx + (p[0] - cxPx) * 0.56, ty = cyPx + (p[1] - cyPx) * 0.56;
          cm.strokeStyle = '#7c3aed'; cm.lineWidth = 4.2; cm.lineCap = 'round';
          cm.beginPath(); cm.moveTo(vx, vy); cm.lineTo(tx, ty); cm.stroke();
          cb.strokeStyle = '#ffffff'; cb.lineWidth = 4.4;
          cb.beginPath(); cb.moveTo(vx, vy); cb.lineTo(tx, ty); cb.stroke();
          cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = 4.6;
          cmt.beginPath(); cmt.moveTo(vx, vy); cmt.lineTo(tx, ty); cmt.stroke();
        });

      } else if (pat === 'epic_starlight') {
        // ✨ Звёздное Сияние: королевский небесно-космический кристалл + яркие созвездия + сияющая платиновая филигрань!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#d2e9ff'], [0.28, '#6a92e0'], [0.64, '#2d4491'], [1, '#111a47']],
          '#a6d4ff', 0.44, 0.18, '#70b8ff', 0.58
        );
        const pts = [];
        for (let i = 0; i < 14; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.24, y = cyPx + (srnd() - 0.5) * radPx * 1.24;
          pts.push([x, y]);
          const isGold = i % 3 === 0;
          const sc = isGold ? '#fef08a' : '#ffffff';
          const r = 1.6 + srnd() * 2.4;
          cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.4, 0, Math.PI * 2); ce.fill();
          if (i < 6) {
            cm.strokeStyle = HEX_RGBA(sc, 0.90); cm.lineWidth = 1.4;
            cm.beginPath(); cm.moveTo(x - r * 3.6, y); cm.lineTo(x + r * 3.6, y); cm.moveTo(x, y - r * 3.6); cm.lineTo(x, y + r * 3.6); cm.stroke();
          }
        }
        cm.strokeStyle = 'rgba(218,242,255,0.56)'; cm.lineWidth = 1.4;
        ce.strokeStyle = '#a6d8ff'; ce.lineWidth = 1.6;
        for (let i = 0; i < 6; i++) {
          cm.beginPath(); cm.moveTo(pts[i][0], pts[i][1]); cm.lineTo(pts[i + 1][0], pts[i + 1][1]); cm.stroke();
          ce.beginPath(); ce.moveTo(pts[i][0], pts[i][1]); ce.lineTo(pts[i + 1][0], pts[i + 1][1]); ce.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#d4e4f7', '#ffffff', 0.94);

      // ================================================================
      // 9 СКИНОВ LEGENDARY — ЭТАПЫ 7–8 (v13.0): ЗЕРКАЛЬНЫЙ ГЛЯНЕЦ + 85%+ ПОПАДАНИЕ В КАРТОЧКИ!
      // ================================================================
      } else if (pat === 'leg_dragon_magma') {
        // 🌋 Драконья Магма: тёмно-бордовый вулканический обсидиан + ТОЛСТЫЕ кипящие реки оранжево-золотой магмы + кованая бронза!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#f29e44'], [0.22, '#a84414'], [0.52, '#5e1a0a'], [0.82, '#2e0a04'], [1, '#170402']],
          '#ff7a14', 0.50, 0.20, '#ff620c', 0.64
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#1c0502', 0.48, 0.05);
        // Кипящие светящиеся реки магмы (толстые, контрастные, с ослепительно-золотым центром!)
        for (let k = 0; k < 5; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 0.90, py = cyPx + (srnd() - 0.5) * radPx * 0.90;
          cm.strokeStyle = '#ff4806'; cm.lineWidth = 6.4; cm.lineCap = 'round';
          cb.strokeStyle = '#0c0c0c'; cb.lineWidth = 7.0;
          ce.strokeStyle = '#ff5e0c'; ce.lineWidth = 7.2;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          const pts = [[px, py]];
          for (let s = 0; s < 3; s++) {
            px += (srnd() - 0.5) * radPx * 0.58; py += (srnd() - 0.5) * radPx * 0.58;
            pts.push([px, py]); cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py);
          }
          cm.stroke(); cb.stroke(); ce.stroke();
          cm.strokeStyle = '#fff29c'; cm.lineWidth = 2.6;
          ce.strokeStyle = '#fff085'; ce.lineWidth = 3.0;
          cm.beginPath(); ce.beginPath();
          pts.forEach((pt, idx) => idx === 0 ? (cm.moveTo(pt[0], pt[1]), ce.moveTo(pt[0], pt[1])) : (cm.lineTo(pt[0], pt[1]), ce.lineTo(pt[0], pt[1])));
          cm.stroke(); ce.stroke();
        }
        // Полированная бронзово-золотая драконья оправа с пылающей подложкой
        traceShrink(cm, 0.90); cm.strokeStyle = '#471a08'; cm.lineWidth = 9.8; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#e6943c'; cm.lineWidth = 5.0; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#fff0a8'; cm.lineWidth = 1.6; cm.stroke();
        traceShrink(cm, 0.83); cm.strokeStyle = '#ff8c24'; cm.lineWidth = 2.4; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#ffffff'; cb.lineWidth = 9.4; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.95); cmt.lineWidth = 9.8; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.10); cr.lineWidth = 9.8; cr.stroke();
        traceShrink(ce, 0.83); ce.strokeStyle = '#ff7818'; ce.lineWidth = 3.6; ce.stroke();

      } else if (pat === 'leg_solar') {
        // ☀️ Ангельский Свет: ослепительный глянцевый янтарно-солнечный кристалл (1-в-1 с карточкой #fbefa0 -> #f6d671 -> #da7828!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#fffce0'], [0.28, '#ffe278'], [0.58, '#f5a038'], [0.88, '#d9621c'], [1, '#9e380c']],
          '#fff6b8', 0.62, 0.22, '#ffc942', 0.78
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#8c2c08', 0.34, 0.04);
        cm.save(); ce.save();
        for (let k = 0; k < 12; k++) {
          const a = (Math.PI * 2 * k) / 12;
          const rIn = radPx * 0.32, rOut = radPx * (k % 2 === 0 ? 0.84 : 0.64);
          cm.strokeStyle = 'rgba(255,252,224,0.76)'; cm.lineWidth = k % 2 === 0 ? 3.0 : 1.6;
          ce.strokeStyle = '#ffeb8a'; ce.lineWidth = 2.8;
          cm.beginPath(); cm.moveTo(cxPx + Math.cos(a) * rIn, cyPx + Math.sin(a) * rIn); cm.lineTo(cxPx + Math.cos(a) * rOut, cyPx + Math.sin(a) * rOut); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx + Math.cos(a) * rIn, cyPx + Math.sin(a) * rIn); ce.lineTo(cxPx + Math.cos(a) * rOut, cyPx + Math.sin(a) * rOut); ce.stroke();
        }
        cm.restore(); ce.restore();
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#ffe078', '#ffffff', 1.08);

      } else if (pat === 'leg_seraph') {
        // 🕊️ Крылья Серафима: ЗЕРКАЛЬНОЕ 24-КАРАТНОЕ ШАМПАНСКОЕ ЗОЛОТО (светлое, царственное — 1-в-1 с карточкой #f9eba4 -> #e7c06a -> #b87b28!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#fffce0'], [0.28, '#fae48c'], [0.58, '#dfb04e'], [0.86, '#ad7024'], [1, '#784610']],
          '#fff9cc', 0.56, 0.24, '#ffe275', 0.68
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#6e3d0c', 0.36, 0.06);
        cm.strokeStyle = 'rgba(255,253,234,0.88)'; cm.lineWidth = 2.8;
        cb.strokeStyle = '#ffffff'; cb.lineWidth = 3.6;
        cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 4.0;
        ce.strokeStyle = '#fff0a6'; ce.lineWidth = 2.6;
        cm.beginPath(); cb.beginPath(); cmt.beginPath(); ce.beginPath();
        for (let k = 0; k <= 8; k++) {
          const a = (Math.PI * 2 * k) / 8, rr = k % 2 === 0 ? radPx * 0.74 : radPx * 0.44;
          const x = cxPx + Math.cos(a) * rr, y = cyPx + Math.sin(a) * rr;
          if (k === 0) { cm.moveTo(x, y); cb.moveTo(x, y); cmt.moveTo(x, y); ce.moveTo(x, y); }
          else { cm.lineTo(x, y); cb.lineTo(x, y); cmt.lineTo(x, y); ce.lineTo(x, y); }
        }
        cm.stroke(); cb.stroke(); cmt.stroke(); ce.stroke();
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#fae084', '#ffffff', 1.16);

      } else if (pat === 'leg_hellfire') {
        // 🔥 Адское Пламя: глянцевый обугленный обсидиан-антрацит + ЯРЧАЙШИЕ кроваво-огненные разломы + пылающий край!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#733e36'], [0.26, '#471e1a'], [0.60, '#240d0c'], [1, '#0d0404']],
          '#ff340c', 0.42, 0.16, '#ff2a08', 0.58
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#0a0202', 0.54, 0.06);
        for (let k = 0; k < 5; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 0.92, py = cyPx + (srnd() - 0.5) * radPx * 0.92;
          cm.strokeStyle = '#ff2608'; cm.lineWidth = 5.6; cm.lineCap = 'round';
          cb.strokeStyle = '#0c0c0c'; cb.lineWidth = 6.2;
          ce.strokeStyle = '#ff340c'; ce.lineWidth = 6.4;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          const pts = [[px, py]];
          for (let s = 0; s < 3; s++) {
            px += (srnd() - 0.5) * radPx * 0.58; py += (srnd() - 0.5) * radPx * 0.58;
            pts.push([px, py]); cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py);
          }
          cm.stroke(); cb.stroke(); ce.stroke();
          cm.strokeStyle = '#ffeb78'; cm.lineWidth = 2.0;
          ce.strokeStyle = '#ffe566'; ce.lineWidth = 2.6;
          cm.beginPath(); ce.beginPath();
          pts.forEach((pt, idx) => idx === 0 ? (cm.moveTo(pt[0], pt[1]), ce.moveTo(pt[0], pt[1])) : (cm.lineTo(pt[0], pt[1]), ce.lineTo(pt[0], pt[1])));
          cm.stroke(); ce.stroke();
        }
        traceShrink(cm, 0.90); cm.strokeStyle = '#290d0c'; cm.lineWidth = 8.8; cm.stroke();
        traceShrink(cm, 0.85); cm.strokeStyle = '#ff4414'; cm.lineWidth = 3.4; cm.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.08); cr.lineWidth = 9.0; cr.stroke();
        traceShrink(ce, 0.85); ce.strokeStyle = '#ff340c'; ce.lineWidth = 4.4; ce.stroke();

      } else if (pat === 'leg_demon_cube') {
        // 😈 Куб Повелителя Бездны: зеркальная тёмно-багровая стальная броня + острый пылающий X-РАЗЛОМ + стальные заклёпки!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#8f4f42'], [0.28, '#542620'], [0.64, '#2e1210'], [1, '#140706']],
          '#ff5214', 0.44, 0.14, '#ff3e10', 0.54
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#120504', 0.48, 0.09);
        const m = polyPx.length;
        for (let j = 0; j < m; j++) {
          const p = polyPx[j];
          const vx = cxPx + (p[0] - cxPx) * 0.80, vy = cyPx + (p[1] - cyPx) * 0.80;
          cm.strokeStyle = '#e62a0a'; cm.lineWidth = 6.2;
          ce.strokeStyle = '#ff4410'; ce.lineWidth = 6.8;
          cb.strokeStyle = '#0e0e0e'; cb.lineWidth = 6.8;
          cm.beginPath(); cm.moveTo(cxPx, cyPx); cm.lineTo(vx, vy); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx, cyPx); ce.lineTo(vx, vy); ce.stroke();
          cb.beginPath(); cb.moveTo(cxPx, cyPx); cb.lineTo(vx, vy); cb.stroke();
          cm.strokeStyle = '#ffd25c'; cm.lineWidth = 2.4;
          ce.strokeStyle = '#ffc848'; ce.lineWidth = 2.8;
          cm.beginPath(); cm.moveTo(cxPx, cyPx); cm.lineTo(vx, vy); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx, cyPx); ce.lineTo(vx, vy); ce.stroke();
        }
        traceShrink(cm, 0.90); cm.strokeStyle = '#331916'; cm.lineWidth = 11.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#9c6e64'; cm.lineWidth = 5.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#e0beb6'; cm.lineWidth = 1.6; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#ffffff'; cb.lineWidth = 10.8; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 11.6; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.11); cr.lineWidth = 11.6; cr.stroke();
        polyPx.forEach(p => {
          drawScrewRivet(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 4.6, '#b38478');
        });

      } else if (pat === 'leg_dwarven') {
        // ⚒️ Кузница Дварфов: ПОЛИРОВАННАЯ кованая медно-золотая броня (1-в-1 с карточкой #e9b962 -> #c37d3b -> #72391c!) + жар горна!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#ffe082'], [0.24, '#de7a24'], [0.56, '#8c3d16'], [1, '#471c0a']],
          '#ff9224', 0.42, 0.12, '#ff7818', 0.56
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#361506', 0.40, 0.10);
        traceShrink(cm, 0.90); cm.strokeStyle = '#663412'; cm.lineWidth = 12.0; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#e6b258'; cm.lineWidth = 6.8; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#fff4bf'; cm.lineWidth = 2.0; cm.stroke();
        traceShrink(cm, 0.73); cm.strokeStyle = '#cf9642'; cm.lineWidth = 3.4; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#ffffff'; cb.lineWidth = 11.4; cb.stroke();
        traceShrink(cb, 0.73); cb.strokeStyle = '#efefef'; cb.lineWidth = 3.8; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 12.2; cmt.stroke();
        traceShrink(cmt, 0.73); cmt.strokeStyle = metalFill(0.94); cmt.lineWidth = 4.0; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.09); cr.lineWidth = 12.2; cr.stroke();
        const m = polyPx.length;
        for (let j = 0; j < m; j++) {
          const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
          drawScrewRivet(cxPx + (p0[0] - cxPx) * 0.80, cyPx + (p0[1] - cyPx) * 0.80, 4.6, '#f0bf62');
          for (const t of [0.35, 0.5, 0.65]) {
            const bx = p0[0] + (p1[0] - p0[0]) * t, by = p0[1] + (p1[1] - p0[1]) * t;
            const ox = cxPx + (bx - cxPx) * 0.85, oy = cyPx + (by - cyPx) * 0.85;
            const ix = cxPx + (bx - cxPx) * 0.73, iy = cyPx + (by - cyPx) * 0.73;
            cm.strokeStyle = '#ffe078'; cm.lineWidth = 2.6;
            ce.strokeStyle = '#ff9824'; ce.lineWidth = 3.0;
            cm.beginPath(); cm.moveTo(ox, oy); cm.lineTo(ix, iy); cm.stroke();
            ce.beginPath(); ce.moveTo(ox, oy); ce.lineTo(ix, iy); ce.stroke();
          }
        }

      } else if (pat === 'leg_forge_rune') {
        // 🔥 Огненная Руна: ЗЕРКАЛЬНЫЙ бронзово-шоколадный камень + БРИТВО-ЧЁТКИЕ ЗОЛОТЫЕ ГРАНИ + пылающие золотые руны (1-в-1 с карточкой!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#bf7d3e'], [0.28, '#75411c'], [0.64, '#42200c'], [1, '#210e04']],
          '#ffc652', 0.42, 0.18, '#ffaa28', 0.56
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#1a0a03', 0.48, 0.05);
        traceShrink(cm, 0.91); cm.strokeStyle = '#ebd082'; cm.lineWidth = 6.2; cm.stroke();
        traceShrink(cm, 0.91); cm.strokeStyle = '#fff9d6'; cm.lineWidth = 2.2; cm.stroke();
        traceShrink(cm, 0.83); cm.strokeStyle = '#ffb838'; cm.lineWidth = 2.2; cm.stroke();
        traceShrink(cb, 0.91); cb.strokeStyle = '#ffffff'; cb.lineWidth = 6.4; cb.stroke();
        traceShrink(cmt, 0.91); cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 6.8; cmt.stroke();
        traceShrink(cr, 0.91); cr.strokeStyle = roughFill(0.07); cr.lineWidth = 6.8; cr.stroke();
        traceShrink(ce, 0.83); ce.strokeStyle = '#ffb228'; ce.lineWidth = 3.2; ce.stroke();
        cm.strokeStyle = '#ffe588'; cm.lineWidth = 2.4;
        ce.strokeStyle = '#ffb228'; ce.lineWidth = 3.4;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); ce.stroke();
        const m = polyPx.length;
        for (let j = 0; j < m; j++) {
          const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
          const ex = cxPx + ((p0[0] + p1[0]) * 0.5 - cxPx) * 0.74;
          const ey = cyPx + ((p0[1] + p1[1]) * 0.5 - cyPx) * 0.74;
          drawNordicRuneGlyph(ex, ey, radPx * 0.165, Math.atan2(ey - cyPx, ex - cxPx) + Math.PI / 2, fi + j + 1, '#fff0a6', '#ffa624');
        }

      } else if (pat === 'leg_phoenix') {
        // 🔥 Крылья Феникса: зеркальный алый рубин с расплавленным золотым огнём изнутри + яркая золотая филигрань (1-в-1 с карточкой!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#ffe278'], [0.22, '#f03818'], [0.54, '#9e1414'], [0.85, '#59080c'], [1, '#2b0306']],
          '#ff9224', 0.56, 0.28, '#ff5014', 0.76
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#260305', 0.48, 0.03);
        for (let k = 0; k < 4; k++) {
          const a = (Math.PI * k) / 2 + 0.4;
          cm.strokeStyle = 'rgba(255,226,118,0.68)'; cm.lineWidth = 2.4;
          ce.strokeStyle = '#ffa424'; ce.lineWidth = 3.0;
          cm.beginPath(); cm.arc(cxPx + Math.cos(a) * radPx * 0.25, cyPx + Math.sin(a) * radPx * 0.25, radPx * 0.44, a - 0.7, a + 0.7); cm.stroke();
          ce.beginPath(); ce.arc(cxPx + Math.cos(a) * radPx * 0.25, cyPx + Math.sin(a) * radPx * 0.25, radPx * 0.44, a - 0.7, a + 0.7); ce.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#fad06c', '#ffffff', 1.14);

      } else if (pat === 'leg_emerald_dragon') {
        // 🐉 Нефритовый Дракон: зеркальный морской нефрит-изумруд с рельефной чешуёй + античная светло-золотая филигрань (1-в-1 с карточкой!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#b2fce8'], [0.26, '#52baa6'], [0.58, '#236e6b'], [0.86, '#15424a'], [1, '#0b242b']],
          '#66f7de', 0.46, 0.20, '#30e0c0', 0.62
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#0a2026', 0.44, 0.04);
        const rowsS = 4;
        for (let r = -rowsS; r <= rowsS; r++) {
          for (let c = -rowsS; c <= rowsS; c++) {
            const sx = cxPx + c * radPx * 0.32 + (r & 1 ? radPx * 0.16 : 0);
            const sy = cyPx + r * radPx * 0.24;
            if (Math.hypot(sx - cxPx, sy - cyPx) > radPx * 0.76) continue;
            cm.strokeStyle = 'rgba(228,250,224,0.42)'; cm.lineWidth = 1.8;
            cb.strokeStyle = 'rgba(235,235,235,0.48)'; cb.lineWidth = 2.2;
            cm.beginPath(); cm.arc(sx, sy, radPx * 0.16, 0.15, Math.PI - 0.15); cm.stroke();
            cb.beginPath(); cb.arc(sx, sy, radPx * 0.16, 0.15, Math.PI - 0.15); cb.stroke();
          }
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#e0d49e', '#ffffed', 1.16);

      // ================================================================
      // 5 СКИНОВ MYTHIC — ЭТАП 9 (КОСМОС И ВРЕМЯ): 90%+ СООТВЕТСТВИЕ КАРТОЧКАМ!
      // ================================================================
      } else if (pat === 'myt_astral_orbit') {
        // 🌌 Астральная Орбита: тёмный королевский индиго-космос, тонкие золотые орбиты созвездий + богатое серебряно-золотое обрамление!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#6e52cc'], [0.24, '#36227a'], [0.58, '#171042'], [1, '#09061f']],
          '#a78bfa', 0.42, 0.20, '#8b5cf6', 0.62
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#08051a', 0.54, 0.04);
        // Тонкая небесная окружность-орбита и 6-точечное созвездие внутри грани
        cm.strokeStyle = 'rgba(255,230,150,0.68)'; cm.lineWidth = 1.9;
        ce.strokeStyle = '#ffd866'; ce.lineWidth = 2.4;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.58, 0, Math.PI * 2); ce.stroke();
        for (let i = 0; i < 12; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.24, y = cyPx + (srnd() - 0.5) * radPx * 1.24;
          const r = 1.5 + srnd() * 2.2;
          const sc = i % 3 === 0 ? '#ffe484' : '#ffffff';
          cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.4, 0, Math.PI * 2); ce.fill();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#e6d2a2', '#ffffff', 1.14);

      } else if (pat === 'myt_nebula') {
        // 🌌 Космическая Туманность: насыщенная сине-фиолетово-маджентовая спираль туманности + сияющие звёзды + платиновая грань!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#ff48c4'], [0.24, '#7c2ae8'], [0.54, '#2244b8'], [0.84, '#0c1854'], [1, '#050924']],
          '#38bdf8', 0.46, 0.16, '#e838b5', 0.68
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#050824', 0.48, 0.04);
        // Вихрь спиральной туманности (голубой + горячая маджента)
        for (let arm = 0; arm < 2; arm++) {
          const colN = arm === 0 ? '#38e8ff' : '#ff4ad2';
          cm.strokeStyle = HEX_RGBA(colN, 0.62); cm.lineWidth = 3.2;
          ce.strokeStyle = colN; ce.lineWidth = 3.4;
          cm.beginPath(); ce.beginPath();
          for (let s = 0; s <= 22; s++) {
            const t = s / 22, a = arm * Math.PI + t * Math.PI * 2.1, r = radPx * 0.18 + t * radPx * 0.64;
            const sx = cxPx + Math.cos(a) * r, sy = cyPx + Math.sin(a) * r;
            if (s === 0) { cm.moveTo(sx, sy); ce.moveTo(sx, sy); } else { cm.lineTo(sx, sy); ce.lineTo(sx, sy); }
          }
          cm.stroke(); ce.stroke();
        }
        for (let i = 0; i < 16; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.28, y = cyPx + (srnd() - 0.5) * radPx * 1.28, r = 1.4 + srnd() * 2.4;
          cm.fillStyle = '#ffffff'; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = i % 2 === 0 ? '#ffffff' : '#ff66d4'; ce.beginPath(); ce.arc(x, y, r * 1.4, 0, Math.PI * 2); ce.fill();
        }
        traceShrink(cm, 0.91); cm.strokeStyle = '#c0dcff'; cm.lineWidth = 4.8; cm.stroke();
        traceShrink(cm, 0.91); cm.strokeStyle = '#ffffff'; cm.lineWidth = 1.6; cm.stroke();
        traceShrink(cmt, 0.91); cmt.strokeStyle = metalFill(0.94); cmt.lineWidth = 5.4; cmt.stroke();
        traceShrink(ce, 0.87); ce.strokeStyle = '#60a5fa'; ce.lineWidth = 2.6; ce.stroke();

      } else if (pat === 'myt_chrono') {
        // ⏳ Хроно-Сфера Времени: электрический кристально-голубой циферблат внутри + изящная золотая филигрань и 12 часовых меток!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#b8fcff'], [0.26, '#26d4f5'], [0.58, '#0c689e'], [0.88, '#072b54'], [1, '#041430']],
          '#00f2ff', 0.50, 0.22, '#00e5ff', 0.72
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#041634', 0.44, 0.03);
        // Светящийся циферблат с 12 делениями прямо на каждой грани!
        cm.strokeStyle = '#7ef8ff'; cm.lineWidth = 2.2;
        ce.strokeStyle = '#00f2ff'; ce.lineWidth = 3.0;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.62, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.62, 0, Math.PI * 2); ce.stroke();
        for (let k = 0; k < 12; k++) {
          const a = (Math.PI * 2 * k) / 12;
          const r0 = radPx * (k % 3 === 0 ? 0.48 : 0.54), r1 = radPx * 0.64;
          cm.strokeStyle = k % 3 === 0 ? '#ffe078' : '#b8fcff'; cm.lineWidth = k % 3 === 0 ? 2.6 : 1.5;
          cm.beginPath(); cm.moveTo(cxPx + Math.cos(a) * r0, cyPx + Math.sin(a) * r0); cm.lineTo(cxPx + Math.cos(a) * r1, cyPx + Math.sin(a) * r1); cm.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#edd07c', '#fffbe6', 1.12);

      } else if (pat === 'myt_astrolabe') {
        // 🧭 Астролябия Хрономанта: античная кованая бронза/золото + глубокий изумрудно-бирюзовый циферблат + латунные шестерни и клёпки!
        const ag = cm.createRadialGradient(cxPx, cyPx, radPx * 0.06, cxPx, cyPx, cellR);
        ag.addColorStop(0, '#2a756c'); ag.addColorStop(0.45, '#123e3c'); ag.addColorStop(0.82, '#1f1a10'); ag.addColorStop(1, '#120d06');
        cm.fillStyle = ag; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cr.fillStyle = roughFill(0.32); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        cmt.fillStyle = metalFill(0.28); cmt.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);

        // Встроенные миниатюрные золотые шестерни астролябии по углам!
        drawPrecisionGear(cxPx - radPx * 0.36, cyPx - radPx * 0.30, radPx * 0.25, 9, '#c49642', '#fae090', 0.55);
        drawPrecisionGear(cxPx + radPx * 0.36, cyPx + radPx * 0.30, radPx * 0.25, 9, '#b88836', '#f5d47c', 0.55);

        // Астрономические стереографические дуги + светящееся бирюзовое кольцо планисферы
        cm.strokeStyle = '#fae084'; cm.lineWidth = 2.4;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.62, 0, Math.PI * 2); cm.stroke();
        cm.strokeStyle = '#24f0dc'; cm.lineWidth = 2.0;
        ce.strokeStyle = '#14e6d2'; ce.lineWidth = 2.8;
        cm.beginPath(); cm.arc(cxPx + radPx * 0.12, cyPx - radPx * 0.08, radPx * 0.46, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); cm.arc(cxPx + radPx * 0.12, cyPx - radPx * 0.08, radPx * 0.46, 0, Math.PI * 2); ce.stroke();

        // Тяжёлая античная золочёная рама Астролябии с винтами по углам
        traceShrink(cm, 0.90); cm.strokeStyle = '#5e4016'; cm.lineWidth = 11.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#e0b458'; cm.lineWidth = 6.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#fff3be'; cm.lineWidth = 1.8; cm.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#ffffff'; cb.lineWidth = 10.6; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 11.6; cmt.stroke();
        traceShrink(cr, 0.90); cr.strokeStyle = roughFill(0.12); cr.lineWidth = 11.6; cr.stroke();
        polyPx.forEach(p => {
          drawScrewRivet(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 4.6, '#ebc266');
        });

      } else if (pat === 'myt_starcore') {
        // 🌟 Ядро Божественной Звезды: ослепительно-золотая живая фотосфера + 16 солнечных волокон + скульптурная решётка 24К золота!
        const sg = cm.createRadialGradient(cxPx, cyPx, radPx * 0.04, cxPx, cyPx, cellR * 1.02);
        sg.addColorStop(0, '#ffffff');
        sg.addColorStop(0.24, '#fff296');
        sg.addColorStop(0.54, '#f59e0b');
        sg.addColorStop(0.84, '#b83c08');
        sg.addColorStop(1, '#5e1604');
        cm.fillStyle = sg; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#5c1404', 0.36, 0.03);
        for (let k = 0; k < 16; k++) {
          const a = (Math.PI * 2 * k) / 16;
          const r0 = radPx * 0.24, r1 = radPx * (k % 2 === 0 ? 0.86 : 0.62);
          cm.strokeStyle = 'rgba(255,252,224,0.82)'; cm.lineWidth = k % 2 === 0 ? 3.2 : 1.6;
          ce.strokeStyle = '#ffe570'; ce.lineWidth = 3.2;
          cm.beginPath(); cm.moveTo(cxPx + Math.cos(a) * r0, cyPx + Math.sin(a) * r0); cm.lineTo(cxPx + Math.cos(a) * r1, cyPx + Math.sin(a) * r1); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx + Math.cos(a) * r0, cyPx + Math.sin(a) * r0); ce.lineTo(cxPx + Math.cos(a) * r1, cyPx + Math.sin(a) * r1); ce.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#ffe078', '#ffffff', 1.18);

      // ================================================================
      // 5 СКИНОВ MYTHIC — ЭТАП 10 (ПРИЗМА, ОПАЛ, НИМБ, ВЕЧНАЯ БЕЗДНА, СИНГУЛЯРНОСТЬ): 90%+ К КАРТОЧКАМ!
      // ================================================================
      } else if (pat === 'myt_eldritch') {
        // 🐙 Кристалл Вечной Бездны: тёмный аметист-обсидиан с резкими светящимися лавандовыми и циановыми разломами + рунический кант!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#c084fc'], [0.24, '#6d28d9'], [0.58, '#2e1065'], [0.88, '#140533'], [1, '#08021a']],
          '#22d3ee', 0.38, 0.26, '#a855f7', 0.72
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#09021c', 0.54, 0.04);
        // Острые кристаллические трещины Бездны (лавандовые + электрически-голубые!)
        for (let k = 0; k < 5; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 0.96, py = cyPx + (srnd() - 0.5) * radPx * 0.96;
          const cCol = k % 2 === 0 ? '#e8b4ff' : '#38f2ff';
          cm.strokeStyle = cCol; cm.lineWidth = 2.4;
          cb.strokeStyle = '#121212'; cb.lineWidth = 3.8;
          ce.strokeStyle = cCol; ce.lineWidth = 3.4;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.58; py += (srnd() - 0.5) * radPx * 0.58; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        traceShrink(cm, 0.90); cm.strokeStyle = '#6d28d9'; cm.lineWidth = 7.4; cm.stroke();
        traceShrink(cm, 0.90); cm.strokeStyle = '#e8c4ff'; cm.lineWidth = 2.4; cm.stroke();
        traceShrink(ce, 0.86); ce.strokeStyle = '#a855f7'; ce.lineWidth = 3.6; ce.stroke();
        traceShrink(cb, 0.90); cb.strokeStyle = '#ffffff'; cb.lineWidth = 7.0; cb.stroke();
        traceShrink(cmt, 0.90); cmt.strokeStyle = metalFill(0.86); cmt.lineWidth = 7.6; cmt.stroke();

      } else if (pat === 'myt_celestial_halo') {
        // ☀️ Солнечный Нимб: благородное жемчужно-шампанское 24К золото + соборная 12-лучевая роза-витраж + богатая королевская филигрань!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#ffffff'], [0.22, '#fff5bf'], [0.54, '#e6bd58'], [0.85, '#9e6b18'], [1, '#543508']],
          '#fff9d6', 0.58, 0.22, '#ffe066', 0.68
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#4d3006', 0.36, 0.03);
        // Двойное кольцо Нимба и 12 соборных солнечных лучей на грани
        cm.strokeStyle = 'rgba(255,253,234,0.88)'; cm.lineWidth = 2.6;
        ce.strokeStyle = '#fff099'; ce.lineWidth = 3.0;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.60, 0, Math.PI * 2); ce.stroke();
        for (let k = 0; k < 12; k++) {
          const a = (Math.PI * 2 * k) / 12;
          const r0 = radPx * 0.34, r1 = radPx * (k % 2 === 0 ? 0.84 : 0.64);
          cm.strokeStyle = 'rgba(255,255,240,0.85)'; cm.lineWidth = k % 2 === 0 ? 2.8 : 1.5;
          cm.beginPath(); cm.moveTo(cxPx + Math.cos(a) * r0, cyPx + Math.sin(a) * r0); cm.lineTo(cxPx + Math.cos(a) * r1, cyPx + Math.sin(a) * r1); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx + Math.cos(a) * r0, cyPx + Math.sin(a) * r0); ce.lineTo(cxPx + Math.cos(a) * r1, cyPx + Math.sin(a) * r1); ce.stroke();
        }
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#f5d778', '#ffffff', 1.18);

      } else if (pat === 'myt_star_prism') {
        // 💎 Звёздная Призма: бриллиантово-сапфировые треугольные грани + резкие спектральные цианово-маджентовые блики дисперсии + платиновая оправа!
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#78f0ff'], [0.24, '#3b5be8'], [0.56, '#261e78'], [0.86, '#120d45'], [1, '#070924']],
          '#f43f8e', 0.42, 0.32, '#38bdf8', 0.66
        );
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#060820', 0.44, 0.025);
        // Геометрические лучи бриллиантовой огранки с хроматическими гранями!
        const specEdge = ['#00f5ff', '#818cf8', '#f472b6', '#38bdf8', '#c084fc', '#ffffff'];
        polyPx.forEach((p, j) => {
          const colE = specEdge[(j + fi) % specEdge.length];
          cm.strokeStyle = HEX_RGBA(colE, 0.72); cm.lineWidth = 2.0;
          ce.strokeStyle = colE; ce.lineWidth = 2.4;
          cm.beginPath(); cm.moveTo(cxPx, cyPx); cm.lineTo(p[0], p[1]); cm.stroke();
          ce.beginPath(); ce.moveTo(cxPx, cyPx); ce.lineTo(p[0], p[1]); ce.stroke();
        });
        for (let i = 0; i < 12; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.24, y = cyPx + (srnd() - 0.5) * radPx * 1.24, r = 1.4 + srnd() * 2.0;
          cm.fillStyle = '#ffffff'; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = i % 2 === 0 ? '#70f8ff' : '#ffffff'; ce.beginPath(); ce.arc(x, y, r * 1.4, 0, Math.PI * 2); ce.fill();
        }
        traceShrink(cm, 0.91); cm.strokeStyle = '#d4ecff'; cm.lineWidth = 5.2; cm.stroke();
        traceShrink(cm, 0.91); cm.strokeStyle = '#ffffff'; cm.lineWidth = 1.8; cm.stroke();
        traceShrink(cb, 0.91); cb.strokeStyle = '#ffffff'; cb.lineWidth = 5.4; cb.stroke();
        traceShrink(cmt, 0.91); cmt.strokeStyle = metalFill(0.96); cmt.lineWidth = 5.8; cmt.stroke();
        traceShrink(ce, 0.86); ce.strokeStyle = '#38e8ff'; ce.lineWidth = 2.6; ce.stroke();

      } else if (pat === 'myt_rainbow_opal') {
        // 🌈 Радужный Опал: сочная ювелирная мозаика Огненного Опала (маджента, бирюза, изумруд, золото, фиолет — 0% бледной пастели!)
        paintRichCrystalGradient(
          cxPx, cyPx, radPx, cellR, fi,
          [[0, '#ff3898'], [0.26, '#00e8d8'], [0.54, '#7c3aed'], [0.80, '#ffae1c'], [1, '#1a0e3d']],
          '#00f5e0', 0.48, 0.24, '#ff48b0', 0.62
        );
        // Яркие кристаллические пятна «игры цвета» натурального Огненного Опала!
        const fireCols = ['#ff2e88', '#00f5e0', '#ffe038', '#22ff88', '#38bdf8', '#c048ff'];
        for (let k = 0; k < 14; k++) {
          const fx = cxPx + (srnd() - 0.5) * radPx * 1.25, fy = cyPx + (srnd() - 0.5) * radPx * 1.25;
          const fr = radPx * (0.16 + srnd() * 0.24);
          const fc = fireCols[(k + fi) % fireCols.length];
          const fg = cm.createRadialGradient(fx, fy, 1, fx, fy, fr);
          fg.addColorStop(0, HEX_RGBA(fc, 0.78));
          fg.addColorStop(0.6, HEX_RGBA(fc, 0.26));
          fg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = fg; cm.beginPath(); cm.arc(fx, fy, fr, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = HEX_RGBA(fc, 0.42); ce.beginPath(); ce.arc(fx, fy, fr * 0.72, 0, Math.PI * 2); ce.fill();
        }
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#12082e', 0.34, 0.025);
        drawOrnateFiligree(cxPx, cyPx, polyPx, '#e0f2ff', '#ffffff', 0.96);

      } else if (pat === 'myt_void_cube') {
        // 🌀 Куб Сингулярности: угольно-чёрный зеркальный Горизонт Событий + пылающие фиолетово-белые дуги гравитационного линзирования!
        const vg = cm.createRadialGradient(cxPx, cyPx, radPx * 0.08, cxPx, cyPx, cellR * 1.02);
        vg.addColorStop(0, '#020108');
        vg.addColorStop(0.44, '#09041c');
        vg.addColorStop(0.72, '#3b0f7a');
        vg.addColorStop(0.90, '#9333ea');
        vg.addColorStop(1, '#1e063d');
        cm.fillStyle = vg; cm.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        applyJewelVignetteAndGloss(cxPx, cyPx, radPx, cellR, '#020108', 0.32, 0.03);
        // Концентрические фотонные кольца гравитационной воронки
        cm.strokeStyle = '#e879f9'; cm.lineWidth = 2.6;
        ce.strokeStyle = '#d946ef'; ce.lineWidth = 3.4;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.56, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.56, 0, Math.PI * 2); ce.stroke();
        cm.strokeStyle = 'rgba(168,85,247,0.72)'; cm.lineWidth = 1.8;
        ce.strokeStyle = '#9333ea'; ce.lineWidth = 2.2;
        cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.72, 0, Math.PI * 2); cm.stroke();
        ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.72, 0, Math.PI * 2); ce.stroke();
        // Резкая фиолетово-платиновая кромка сингулярности
        traceShrink(cm, 0.91); cm.strokeStyle = '#4c1d95'; cm.lineWidth = 7.4; cm.stroke();
        traceShrink(cm, 0.91); cm.strokeStyle = '#e9d5ff'; cm.lineWidth = 2.4; cm.stroke();
        traceShrink(ce, 0.87); ce.strokeStyle = '#a855f7'; ce.lineWidth = 3.8; ce.stroke();
        traceShrink(cmt, 0.91); cmt.strokeStyle = metalFill(0.92); cmt.lineWidth = 7.4; cmt.stroke();
        traceShrink(cr, 0.91); cr.strokeStyle = roughFill(0.06); cr.lineWidth = 7.4; cr.stroke();

      } else if (pat === 'opal') {
        const pal = ['#f9a8d4', '#fde047', '#83c3bf', '#7dd3fc', '#b59bc8'];
        for (let i = 0; i < 16; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.32, y = cyPx + (srnd() - 0.5) * radPx * 1.32, r = 1.4 + srnd() * 2.2;
          const sc = pal[i % pal.length];
          cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.3, 0, Math.PI * 2); ce.fill();
        }
      } else if (pat === 'cracks_fire') {
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.1, py = cyPx + (srnd() - 0.5) * radPx * 1.1;
          cm.strokeStyle = 'rgba(249,115,22,0.80)'; cm.lineWidth = 2.4;
          cb.strokeStyle = '#181818'; cb.lineWidth = 3.8;
          ce.strokeStyle = '#fb923c'; ce.lineWidth = 2.8;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.68; py += (srnd() - 0.5) * radPx * 0.68; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
      } else if (pat === 'scales') {
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.30); cm.lineWidth = 1.8;
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI * 2 * a) / 6;
          cm.beginPath(); cm.arc(cxPx + Math.cos(ang) * radPx * 0.45, cyPx + Math.sin(ang) * radPx * 0.45, radPx * 0.26, 0, Math.PI); cm.stroke();
        }
      }

      // 2.5. ИНДИВИДУАЛЬНАЯ ОБРАБОТКА КРАЯ (только для скинов без своей собственной рамы выше!)
      const hasCustomFrame = ['sapphire_filigree', 'aqua_filigree', 'clockwork_gears', 'steampunk_aether', 'midnight_sapphire', 'epic_amethyst', 'epic_blood_ruby', 'epic_storm', 'epic_lightning', 'epic_void', 'epic_bramble', 'epic_forest_rune', 'epic_necrotic', 'epic_starlight', 'leg_dragon_magma', 'leg_solar', 'leg_seraph', 'leg_hellfire', 'leg_demon_cube', 'leg_dwarven', 'leg_forge_rune', 'leg_phoenix', 'leg_emerald_dragon', 'myt_astral_orbit', 'myt_nebula', 'myt_chrono', 'myt_astrolabe', 'myt_starcore', 'myt_eldritch', 'myt_celestial_halo', 'myt_star_prism', 'myt_rainbow_opal', 'myt_void_cube'].includes(pat);
      const eStyle = prof.edgeStyle || 'monolithic';
      if (!hasCustomFrame) {
        if (eStyle === 'monolithic') {
          traceShrink(cm, 0.96); cm.strokeStyle = 'rgba(0,0,0,0.16)'; cm.lineWidth = 3.6; cm.stroke();
          traceShrink(cb, 0.93); cb.strokeStyle = '#787878'; cb.lineWidth = 1.8; cb.stroke();
        } else if (eStyle === 'carved_wood') {
          traceShrink(cm, 0.91); cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.78); cm.lineWidth = 3.2; cm.stroke();
          traceShrink(cb, 0.91); cb.strokeStyle = '#282828'; cb.lineWidth = 4.0; cb.stroke();
          polyPx.forEach(p => {
            cm.fillStyle = HEX_RGBA(prof.edgeHex, 0.85);
            cm.beginPath(); cm.arc(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 3.0, 0, Math.PI * 2); cm.fill();
          });
        } else if (eStyle === 'metal_rim') {
          traceShrink(cm, 0.94); cm.strokeStyle = 'rgba(0,0,0,0.34)'; cm.lineWidth = 4.4; cm.stroke();
          traceShrink(cm, 0.89); cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.88); cm.lineWidth = 3.4; cm.stroke();
          traceShrink(cb, 0.89); cb.strokeStyle = '#ececec'; cb.lineWidth = 3.8; cb.stroke();
          traceShrink(cmt, 0.89); cmt.strokeStyle = metalFill(0.86); cmt.lineWidth = 4.2; cmt.stroke();
          traceShrink(cr, 0.89); cr.strokeStyle = roughFill(0.24); cr.lineWidth = 4.2; cr.stroke();
          if (['heavy_patina', 'slate_bronze'].includes(pat)) {
            polyPx.forEach(p => { drawScrewRivet(cxPx + (p[0] - cxPx) * 0.78, cyPx + (p[1] - cyPx) * 0.78, 3.4, prof.edgeHex); });
          }
        } else if (eStyle === 'glow_rim') {
          traceShrink(cm, 0.93); cm.strokeStyle = 'rgba(0,0,0,0.28)'; cm.lineWidth = 3.6; cm.stroke();
          traceShrink(cm, 0.89); cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.68); cm.lineWidth = 2.2; cm.stroke();
          if (prof.emissiveInt > 0.18) { traceShrink(ce, 0.89); ce.strokeStyle = prof.emissiveHex; ce.lineWidth = 2.4; ce.stroke(); }
        }
      }

      // 4. ГРАВИРОВАННАЯ ЦИФРА (HD-чёткость и 100% читаемость на каждом скине!)
      let labelVal = f.value;
      if (labelMode === 'tens') labelVal = String(((f.value - 1) % 10) * 10).padStart(2, '0');
      else if (labelMode === 'ones') labelVal = String((f.value - 1) % 10);
      const txt = String(labelVal);

      const sizeMul = sidesKey >= 20 ? 0.64 : (sidesKey >= 12 ? 0.70 : (sidesKey === 10 ? 0.64 : 0.82));
      const fontPx = Math.round(radPx * sizeMul * (txt.length >= 2 ? 0.82 : 1.0));
      const weight = prof.fontStyle === 'rune' ? '900' : '800';
      const yOff = cyPx + (sidesKey === 4 ? radPx * 0.08 : radPx * 0.03);
      const [ir, ig, ib] = HEX_TO_RGB(prof.inkHex);
      const isDarkInk = (0.299 * ir + 0.587 * ig + 0.114 * ib) < 115;

      cb.font = `${weight} ${fontPx}px ${fontFam}`;
      cb.textAlign = 'center'; cb.textBaseline = 'middle';
      cb.strokeStyle = '#efefef'; cb.lineWidth = Math.max(4, fontPx * 0.085); cb.strokeText(txt, cxPx, yOff);
      cb.fillStyle = '#0c0c0c'; cb.fillText(txt, cxPx, yOff);

      cm.font = `${weight} ${fontPx}px ${fontFam}`;
      cm.textAlign = 'center'; cm.textBaseline = 'middle';
      cm.strokeStyle = prof.inkStroke || (isDarkInk ? 'rgba(255,248,230,0.52)' : 'rgba(0,0,0,0.82)');
      cm.lineWidth = Math.max(3.8, fontPx * 0.095); cm.strokeText(txt, cxPx, yOff);
      cm.fillStyle = prof.inkHex; cm.fillText(txt, cxPx, yOff);

      cr.font = `${weight} ${fontPx}px ${fontFam}`;
      cr.textAlign = 'center'; cr.textBaseline = 'middle';
      cr.fillStyle = roughFill(0.45); cr.fillText(txt, cxPx, yOff);

      if (['sapphire_filigree', 'aqua_filigree', 'midnight_sapphire', 'clockwork_gears', 'steampunk_aether', 'epic_amethyst', 'epic_blood_ruby', 'epic_starlight', 'epic_storm', 'leg_solar', 'leg_seraph', 'leg_dwarven', 'leg_forge_rune', 'leg_phoenix', 'leg_emerald_dragon', 'myt_astral_orbit', 'myt_nebula', 'myt_chrono', 'myt_astrolabe', 'myt_starcore', 'myt_eldritch', 'myt_celestial_halo', 'myt_star_prism', 'myt_rainbow_opal', 'myt_void_cube'].includes(pat)) {
        cmt.font = `${weight} ${fontPx}px ${fontFam}`;
        cmt.textAlign = 'center'; cmt.textBaseline = 'middle';
        cmt.fillStyle = metalFill(0.88); cmt.fillText(txt, cxPx, yOff);
      }

      if (pat === 'frost_runes') {
        ce.font = `${weight} ${fontPx}px ${fontFam}`;
        ce.textAlign = 'center'; ce.textBaseline = 'middle';
        ce.strokeStyle = '#00e5ff'; ce.lineWidth = Math.max(4, fontPx * 0.09); ce.strokeText(txt, cxPx, yOff);
      } else if (prof.emissiveInt > 0.22 && !isDarkInk) {
        ce.font = `${weight} ${fontPx}px ${fontFam}`;
        ce.textAlign = 'center'; ce.textBaseline = 'middle';
        ce.fillStyle = prof.inkHex; ce.fillText(txt, cxPx, yOff);
      }

      if (txt === '6' || txt === '9') {
        const bw = fontPx * 0.44, bh = Math.max(4.0, fontPx * 0.08), by = yOff + fontPx * 0.47;
        cm.fillStyle = prof.inkHex; cm.fillRect(cxPx - bw / 2, by, bw, bh);
        cb.fillStyle = '#0c0c0c'; cb.fillRect(cxPx - bw / 2, by, bw, bh);
        if (prof.emissiveInt > 0.22 && !isDarkInk) { ce.fillStyle = prof.inkHex; ce.fillRect(cxPx - bw / 2, by, bw, bh); }
      }

      cm.restore(); cb.restore(); cr.restore(); cmt.restore(); ce.restore();
    });

    const maxAniso = (ENGINE && ENGINE.renderer && ENGINE.renderer.capabilities)
      ? Math.min(8, ENGINE.renderer.capabilities.getMaxAnisotropy() || 4)
      : 4;

    const mapTex = new THREE.CanvasTexture(cMap);
    mapTex.encoding = THREE.sRGBEncoding;
    mapTex.generateMipmaps = true; mapTex.minFilter = THREE.LinearMipmapLinearFilter; mapTex.magFilter = THREE.LinearFilter;
    mapTex.anisotropy = maxAniso;

    const bumpTex = new THREE.CanvasTexture(cBump);
    bumpTex.generateMipmaps = true; bumpTex.minFilter = THREE.LinearMipmapLinearFilter; bumpTex.anisotropy = Math.min(4, maxAniso);

    const roughTex = new THREE.CanvasTexture(cRough);
    roughTex.generateMipmaps = true; roughTex.minFilter = THREE.LinearMipmapLinearFilter; roughTex.anisotropy = Math.min(4, maxAniso);

    const metalTex = new THREE.CanvasTexture(cMetal);
    metalTex.generateMipmaps = true; metalTex.minFilter = THREE.LinearMipmapLinearFilter; metalTex.anisotropy = Math.min(4, maxAniso);

    const emTex = needEmMap ? new THREE.CanvasTexture(cEm) : GET_BLACK_TEX(THREE);
    if (needEmMap) {
      emTex.encoding = THREE.sRGBEncoding;
      emTex.generateMipmaps = true; emTex.minFilter = THREE.LinearMipmapLinearFilter;
    }

    // Прозрачность ТОЛЬКО для скинов с glassDepth < 0.99 (лёд, стекло, кристаллы — и только FrontSide поверх плотного ядра!)
    const isGlass = typeof prof.glassDepth === 'number' && prof.glassDepth < 0.99;

    const faceMat = new THREE.MeshPhysicalMaterial({
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: 0.046,
      roughnessMap: roughTex,
      roughness: 1.0,
      metalnessMap: metalTex,
      metalness: 1.0, // управляется картой metalnessMap (0..1): кристалл = 0.04, серебро/латунь = 0.92!
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emTex,
      emissiveIntensity: prof.emissiveInt || 0,
      clearcoat: Math.max(0.01, prof.clearcoat || 0),
      clearcoatRoughness: prof.clearcoatRough ?? (isGlass ? 0.04 : 0.14),
      envMapIntensity: prof.envMapInt || 1.05,
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48,
      transparent: isGlass,
      opacity: isGlass ? prof.glassDepth : 1.0,
      side: THREE.FrontSide,
      depthWrite: true
    });

    const isMono = (prof.edgeStyle || 'monolithic') === 'monolithic';
    const bevelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(prof.edgeHex),
      emissive: new THREE.Color(prof.emissiveInt > 0.30 ? prof.emissiveHex : '#000000'),
      emissiveIntensity: prof.bevelEmInt ?? (prof.emissiveInt * 0.28),
      metalness: prof.bevelMetal ?? (isMono ? prof.metalness : Math.min(0.86, Math.max(0.45, prof.metalness))),
      roughness: prof.bevelRough ?? (isMono ? Math.min(0.92, prof.roughness) : Math.min(0.45, Math.max(0.18, prof.roughness * 0.85))),
      clearcoat: prof.bevelClearcoat ?? (isMono ? Math.max(0.01, prof.clearcoat || 0) : Math.min(0.85, Math.max(0.22, prof.clearcoat || 0))),
      clearcoatRoughness: prof.clearcoatRough ?? 0.08,
      envMapIntensity: prof.envMapInt || 1.12,
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48
    });

    const dimmedFaceMat = faceMat.clone();
    dimmedFaceMat.transparent = false;
    dimmedFaceMat.opacity = 1.0;
    dimmedFaceMat.color.setHex(0x4b4c54);
    dimmedFaceMat.emissiveIntensity = 0;
    dimmedFaceMat.clearcoat = 0.04;

    const dimmedBevelMat = bevelMat.clone();
    dimmedBevelMat.color.multiplyScalar(0.38);
    dimmedBevelMat.emissiveIntensity = 0;
    dimmedBevelMat.clearcoat = 0.04;

    const ownedTex = needEmMap ? [mapTex, bumpTex, roughTex, metalTex, emTex] : [mapTex, bumpTex, roughTex, metalTex];
    const entry = { faceMat, bevelMat, dimmedFaceMat, dimmedBevelMat, textures: ownedTex };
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
    // Контрастная ювелирная HDR-сфера: тёмная основа + чёткие яркие студийные софтбоксы,
    // благодаря которым золото, бронза, обсидиан и рубины блестят зеркальным глянцем без матовости!
    const bg = c.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#5a5550'); bg.addColorStop(0.38, '#2d2a28'); bg.addColorStop(0.70, '#181617'); bg.addColorStop(1, '#0b090b');
    c.fillStyle = bg; c.fillRect(0, 0, 512, 256);
    const soft = (x, y, rx, ry, col, a) => {
      const g = c.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
      g.addColorStop(0, HEX_RGBA(col, a)); g.addColorStop(0.45, HEX_RGBA(col, a * 0.55)); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.translate(x, y); c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2); c.fill();
      c.restore();
    };
    soft(126, 54, 135, 58, '#fff4dc', 0.88);
    soft(386, 62, 120, 52, '#d8ecff', 0.72);
    soft(256, 26, 175, 28, '#ffffff', 0.65);
    soft(82, 138, 105, 40, '#f2b86b', 0.52);
    soft(430, 140, 100, 38, '#9ec2f0', 0.44);
    // Чёткие бликовые полосы софтбоксов — дают «живой» зеркальный блик на фасках и глянце Легендарок!
    c.fillStyle = 'rgba(255,252,240,0.92)';
    c.fillRect(88, 36, 92, 18);
    c.fillStyle = 'rgba(232,244,255,0.82)';
    c.fillRect(340, 44, 78, 15);
    c.fillStyle = 'rgba(255,232,185,0.72)';
    c.fillRect(216, 18, 86, 12);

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
    // Быстрая попиксельная генерация фактуры бархата и карты рельефа через ImageData (в 25x быстрее 28000 fillRect!)
    const vImg = vc.getImageData(0, 0, 512, 512);
    const bImg = vbc.createImageData(512, 512);
    const vd = vImg.data, bd = bImg.data;
    let vs = 987654321;
    for (let p = 0; p < vd.length; p += 4) {
      vs = (vs * 1664525 + 1013904223) | 0;
      const r8 = (vs >>> 24) & 255;
      const delta = (r8 < 96) ? -7 : ((r8 > 176) ? 5 : 0);
      vd[p]     = Math.max(0, Math.min(255, vd[p] + delta));
      vd[p + 1] = Math.max(0, Math.min(255, vd[p + 1] + delta));
      vd[p + 2] = Math.max(0, Math.min(255, vd[p + 2] + delta));
      const bv = 112 + (r8 >> 3);
      bd[p] = bv; bd[p + 1] = bv; bd[p + 2] = bv; bd[p + 3] = 255;
    }
    vc.putImageData(vImg, 0, 0);
    vbc.putImageData(bImg, 0, 0);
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
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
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

    // 1. Текстура мягких 4-лучевых кристальных искр (вместо квадратных пикселей!)
    const gCv = document.createElement('canvas'); gCv.width = 64; gCv.height = 64;
    const gc = gCv.getContext('2d');
    const gg = gc.createRadialGradient(32, 32, 0, 32, 32, 30);
    gg.addColorStop(0, 'rgba(255,255,255,1)');
    gg.addColorStop(0.22, 'rgba(255,255,255,0.75)');
    gg.addColorStop(0.55, 'rgba(255,255,255,0.16)');
    gg.addColorStop(1, 'rgba(255,255,255,0)');
    gc.fillStyle = gg; gc.fillRect(0, 0, 64, 64);
    // Деликатные 4 луча бриллиантового блика
    gc.save(); gc.translate(32, 32);
    for (let a = 0; a < 2; a++) {
      gc.rotate(a * Math.PI / 2);
      const lg = gc.createLinearGradient(-28, 0, 28, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.92)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      gc.fillStyle = lg;
      gc.beginPath(); gc.ellipse(0, 0, 28, 2.4, 0, 0, Math.PI * 2); gc.fill();
    }
    gc.restore();
    const glintSprite = new THREE.CanvasTexture(gCv);

    // 2. Текстура нежного объёмного пара / морозного тумана / морской дымки
    const mCv = document.createElement('canvas'); mCv.width = 64; mCv.height = 64;
    const mc = mCv.getContext('2d');
    const mg = mc.createRadialGradient(32, 32, 2, 32, 32, 30);
    mg.addColorStop(0, 'rgba(255,255,255,0.42)');
    mg.addColorStop(0.45, 'rgba(255,255,255,0.18)');
    mg.addColorStop(1, 'rgba(255,255,255,0)');
    mc.fillStyle = mg; mc.fillRect(0, 0, 64, 64);
    const mistSprite = new THREE.CanvasTexture(mCv);

    const maxPts = 220;
    const pPos = new Float32Array(maxPts * 3);
    const pCol = new Float32Array(maxPts * 3);
    for (let i = 0; i < maxPts; i++) pPos[i * 3 + 1] = -50;
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    const pMat = new THREE.PointsMaterial({
      size: 0.34, map: glintSprite, vertexColors: true, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const pointsMesh = new THREE.Points(pGeom, pMat);
    pointsMesh.renderOrder = 5;
    scene.add(pointsMesh);

    const maxMist = 90;
    const mPos = new Float32Array(maxMist * 3);
    const mCol = new Float32Array(maxMist * 3);
    for (let i = 0; i < maxMist; i++) mPos[i * 3 + 1] = -50;
    const mGeom = new THREE.BufferGeometry();
    mGeom.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    mGeom.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
    const mMat = new THREE.PointsMaterial({
      size: 0.88, map: mistSprite, vertexColors: true, transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const mistMesh = new THREE.Points(mGeom, mMat);
    mistMesh.renderOrder = 4;
    scene.add(mistMesh);

    const decalGeom = new THREE.PlaneGeometry(2.65, 2.65);

    ENGINE = {
      THREE, renderer, scene, envMap, camera, elemPointLight,
      keyLight, hemiLight: hemi, rimLight,
      trayGroup, diceGroup, decalGroup, liveFxGroup, decalGeom,
      pointsMesh, pGeom, pPos, pCol, maxPts,
      mistMesh, mGeom, mPos, mCol, maxMist,
      rafId: 0
    };
    APPLY_ENGINE_LIGHT_PRESET(window._diceState.lightPreset || 'standard');
    return ENGINE;
  }

  let _warmupScheduled = false;
  function WARMUP_ENGINE_IDLE() {
    if (ENGINE || _warmupScheduled) return;
    _warmupScheduled = true;
    // Пошаговый неблокирующий прогрев (ТОЛЬКО при открытии лотка/осмотра, 0 мс на загрузке сайта!):
    ENSURE_THREE_LOADED().then((THREE) => {
      if (!THREE || ENGINE) { _warmupScheduled = false; return; }
      setTimeout(() => {
        if (ENGINE) { _warmupScheduled = false; return; }
        const eng = GET_OR_CREATE_ENGINE(THREE);
        if (!eng) { _warmupScheduled = false; return; }
        // Через следующий кадр мягко собираем ТОЛЬКО атлас надетого скина (без массовой компиляции 13 шейдеров!)
        setTimeout(() => {
          _warmupScheduled = false;
          try {
            const skin = GET_EQUIPPED_SKIN();
            const sKey = window._diceState.sides === 100 ? 10 : (window._diceState.sides || 20);
            GET_BEVELED_GEOMETRY(THREE, sKey);
            GET_DIE_ATLAS_MATERIALS(THREE, skin, sKey, 'normal');
          } catch (e) {}
        }, 65);
      }, 45);
    }).catch(() => { _warmupScheduled = false; });
  }

  // Генератор уникальной 256×256 текстуры стихийного следа на бархате
  const DECAL_TEX_CACHE = {};
  function GET_IMPACT_DECAL_TEXTURE(THREE, kind, colHex) {
    const key = `${kind}_${colHex}`;
    if (DECAL_TEX_CACHE[key]) return DECAL_TEX_CACHE[key];

    const sz = 384, cx = 128, cy = 128;
    const cv = document.createElement('canvas'); cv.width = sz; cv.height = sz;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, sz, sz);
    c.scale(1.5, 1.5);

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
    } else if (kind === 'water_ripple') {
      glowBg('#2dd4bf', 112, 0.36);
      [96, 74, 52].forEach((r, ri) => {
        c.strokeStyle = HEX_RGBA(ri === 0 ? '#99f6e4' : '#5eead4', 0.58 - ri * 0.14);
        c.lineWidth = 2.4 - ri * 0.4;
        c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
      });
    } else if (kind === 'nordic_rune_ring') {
      glowBg('#38bdf8', 114, 0.40);
      c.strokeStyle = '#bae6fd'; c.shadowBlur = 12; c.shadowColor = '#00d8ff'; c.lineWidth = 2.4;
      c.beginPath(); c.arc(cx, cy, 94, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 1.5; c.strokeStyle = '#7dd3fc';
      c.beginPath(); c.arc(cx, cy, 72, 0, Math.PI * 2); c.stroke();
      // 8 скандинавских рунных меток между кольцами
      c.strokeStyle = '#e0f7ff'; c.lineWidth = 2.2;
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        c.save(); c.translate(cx + Math.cos(a) * 83, cy + Math.sin(a) * 83); c.rotate(a + Math.PI / 2);
        c.beginPath(); c.moveTo(0, -7); c.lineTo(0, 7); c.moveTo(0, -2); c.lineTo(5, -6); c.moveTo(0, 2); c.lineTo(-5, 6); c.stroke();
        c.restore();
      }
    } else if (kind === 'silver_oct_seal') {
      glowBg('#60a5fa', 106, 0.32);
      const drawOct = (r, col, lw) => {
        c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (Math.PI / 8) + (Math.PI * 2 * k) / 8;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath(); c.stroke();
      };
      c.shadowBlur = 10; c.shadowColor = '#93c5fd';
      drawOct(92, '#dce6f5', 2.6);
      drawOct(78, 'rgba(180,205,238,0.58)', 1.5);
    } else if (kind === 'crystal_ring') {
      glowBg(colHex, 114, 0.38);
      c.strokeStyle = HEX_RGBA(colHex, 0.78); c.shadowBlur = 12; c.shadowColor = colHex; c.lineWidth = 2.2;
      c.beginPath(); c.arc(cx, cy, 88, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.72)'; c.lineWidth = 1.6;
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * k) / 3;
        c.beginPath(); c.moveTo(cx + Math.cos(a) * 64, cy + Math.sin(a) * 64); c.lineTo(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98); c.stroke();
      }
    } else if (kind === 'arcane_amethyst_seal') {
      glowBg('#c026d3', 118, 0.50); glowBg('#fbbf24', 66, 0.34);
      c.strokeStyle = '#f0abfc'; c.shadowBlur = 14; c.shadowColor = '#c026d3'; c.lineWidth = 2.6;
      c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#fcd34d'; c.lineWidth = 1.8;
      // Две вписанные 6-конечные звезды из розового золота!
      for (const off of [0, Math.PI / 6]) {
        c.beginPath();
        for (let k = 0; k <= 6; k++) {
          const a = off + (Math.PI * 2 * k) / 6;
          const px = cx + Math.cos(a) * 84, py = cy + Math.sin(a) * 84;
          if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.stroke();
      }
      c.beginPath(); c.arc(cx, cy, 56, 0, Math.PI * 2); c.stroke();
    } else if (kind === 'storm_tempest_seal' || kind === 'plasma_nova_seal') {
      const isP = kind === 'plasma_nova_seal';
      glowBg(isP ? '#22e6ff' : '#38bdf8', 118, 0.52);
      c.strokeStyle = isP ? '#ffffff' : '#bae6fd'; c.shadowBlur = 14; c.shadowColor = isP ? '#22e6ff' : '#38bdf8'; c.lineWidth = 2.8;
      c.beginPath(); c.arc(cx, cy, 92, 0, Math.PI * 2); c.stroke();
      for (let b = 0; b < (isP ? 10 : 7); b++) {
        const a = (Math.PI * 2 * b) / (isP ? 10 : 7);
        c.beginPath(); c.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
        for (let s = 1; s <= 4; s++) {
          const j = (s % 2 === 0 ? 1 : -1) * 0.20;
          c.lineTo(cx + Math.cos(a + j) * (18 + s * 20), cy + Math.sin(a + j) * (18 + s * 20));
        }
        c.stroke();
      }
    } else if (kind === 'abyss_vortex_seal') {
      glowBg('#7c3aed', 118, 0.56); glowBg('#2dd4bf', 72, 0.36);
      c.strokeStyle = '#3ce8d6'; c.shadowBlur = 14; c.shadowColor = '#7c3aed'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
      for (let arm = 0; arm < 4; arm++) {
        c.strokeStyle = arm % 2 === 0 ? '#3ce8d6' : '#c084fc';
        c.beginPath();
        for (let s = 0; s <= 38; s++) {
          const t = s / 38, a = arm * (Math.PI / 2) + t * Math.PI * 2.5, r = 12 + t * 84;
          const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
          if (s === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.stroke();
      }
    } else if (kind === 'bramble_bloom_seal' || kind === 'druid_rune_seal') {
      const isDr = kind === 'druid_rune_seal';
      glowBg(isDr ? '#bef264' : '#4ade80', 114, 0.46);
      c.strokeStyle = isDr ? '#f0ff8a' : '#86efac'; c.shadowBlur = 12; c.shadowColor = isDr ? '#a3e635' : '#22c55e'; c.lineWidth = 2.6;
      c.beginPath(); c.arc(cx, cy, 92, 0, Math.PI * 2); c.stroke();
      c.lineWidth = 1.6; c.beginPath(); c.arc(cx, cy, 68, 0, Math.PI * 2); c.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * 2 * k) / 8;
        c.save(); c.translate(cx + Math.cos(a) * 80, cy + Math.sin(a) * 80); c.rotate(a + Math.PI / 2);
        if (isDr) {
          c.beginPath(); c.moveTo(0, -8); c.lineTo(0, 8); c.moveTo(0, -3); c.lineTo(6, -7); c.moveTo(0, 2); c.lineTo(-6, 7); c.stroke();
        } else {
          c.beginPath(); c.ellipse(0, 0, 9, 4, 0.3, 0, Math.PI * 2); c.stroke();
        }
        c.restore();
      }
    } else if (kind === 'necrotic_curse_seal') {
      glowBg('#22c55e', 112, 0.48); glowBg('#7c3aed', 88, 0.42);
      c.strokeStyle = '#4ade80'; c.shadowBlur = 14; c.shadowColor = '#22c55e'; c.lineWidth = 2.6;
      c.beginPath(); c.arc(cx, cy, 94, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#a855f7'; c.lineWidth = 2.2;
      c.beginPath();
      for (let k = 0; k <= 8; k++) {
        const a = (Math.PI * 2 * k) / 8, r = k % 2 === 0 ? 90 : 48;
        const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    } else if (kind === 'blood_ruby_seal') {
      glowBg('#dc2626', 116, 0.54); glowBg('#f59e0b', 62, 0.30);
      c.strokeStyle = '#f87171'; c.shadowBlur = 14; c.shadowColor = '#dc2626'; c.lineWidth = 2.8;
      c.beginPath(); c.arc(cx, cy, 94, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#fbbf24'; c.lineWidth = 1.8;
      c.beginPath();
      for (let k = 0; k <= 4; k++) {
        const a = (Math.PI * k) / 2;
        const px = cx + Math.cos(a) * 90, py = cy + Math.sin(a) * 90;
        if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
      c.beginPath(); c.arc(cx, cy, 58, 0, Math.PI * 2); c.stroke();
    } else if (kind === 'starlight_map_seal') {
      glowBg('#3b82f6', 116, 0.46);
      c.strokeStyle = '#bae6fd'; c.shadowBlur = 12; c.shadowColor = '#60a5fa'; c.lineWidth = 2.2;
      c.beginPath(); c.arc(cx, cy, 96, 0, Math.PI * 2); c.stroke();
      c.setLineDash([6, 6]); c.beginPath(); c.arc(cx, cy, 74, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
      c.strokeStyle = '#fef08a'; c.lineWidth = 1.8;
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI * k) / 4, r = k % 2 === 0 ? 94 : 58;
        c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
      }
      c.fillStyle = '#fef9c3';
      for (let k = 0; k < 6; k++) {
        const a = (Math.PI * k) / 3 + 0.25;
        c.beginPath(); c.arc(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74, 4.2, 0, Math.PI * 2); c.fill();
      }
    } else if (kind === 'jade_vortex' || kind === 'nature_vines' || kind === 'blood_rune') {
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
      .dfx-light-bar {
        position: fixed; top: 14px; right: 16px; z-index: 9;
        display: flex; align-items: center; gap: 4px;
        background: rgba(18, 16, 15, 0.86);
        border: 1px solid rgba(210, 178, 120, 0.35);
        border-radius: 10px; padding: 4px 6px;
        box-shadow: 0 8px 24px rgba(0,0,0,0.65);
        backdrop-filter: blur(4px);
      }
      .dfx-light-btn {
        border: 1px solid transparent; background: transparent;
        color: #c8c2b8; font-size: 0.72rem; font-weight: 700;
        padding: 3px 8px; border-radius: 7px; cursor: pointer;
        transition: all 0.14s ease;
      }
      .dfx-light-btn:hover { color: #fff; background: rgba(255,255,255,0.08); }
      .dfx-light-btn.is-active {
        background: rgba(210, 178, 120, 0.24);
        border-color: #d2b278; color: #fff3d6;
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

    // Мягкий отложенный прогрев атласа этого скина в фоне (не блокирует открытие модального окна!)
    if (window.THREE && ENGINE) {
      setTimeout(() => {
        try { GET_DIE_ATLAS_MATERIALS(window.THREE, skin, window._diceState.inspectSides || 20, 'normal'); } catch (e) {}
      }, 90);
    } else {
      WARMUP_ENGINE_IDLE();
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
      <div class="dfx-light-bar" onclick="event.stopPropagation();" title="Свет 3D-сцены (сохраняется отдельно для ПК и телефона)">
        <span style="font-size:0.68rem; color:#9e9689; padding:0 3px;">Свет:</span>
        <button class="dfx-light-btn ${curLp === 'soft' ? 'is-active' : ''}" data-lp="soft" onclick="DICE_SET_LIGHT_PRESET('soft')">🌙 Мягкий</button>
        <button class="dfx-light-btn ${curLp === 'standard' ? 'is-active' : ''}" data-lp="standard" onclick="DICE_SET_LIGHT_PRESET('standard')">☀️ Стандарт</button>
        <button class="dfx-light-btn ${curLp === 'bright' ? 'is-active' : ''}" data-lp="bright" onclick="DICE_SET_LIGHT_PRESET('bright')">✨ Яркий</button>
      </div>
      <div class="dfx6-webgl-full" id="dice-fx-webgl-box"></div>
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
      if (typeof prof.glassDepth === 'number' && prof.glassDepth < 0.99) mesh.renderOrder = 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Прикрепляем 3D-ядро и 3D-оправу/когти/лозы для Редких и Эпических скинов!
      const tier3d = ATTACH_TIER_3D_DETAILS(THREE, mesh, geom, sp.sidesKey, prof, sp.dimmed);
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

      return { mesh, qTarget, restY: targetFace.restYUnit * dieScale, dimmed: sp.dimmed, tier3d };
    });

    // Предварительная 3D-симуляция физики (стенки + отскоки + столкновения кубов) за < 0.3 мс!
    const throwPower = opts.throwPower || window._diceState.throwPower || 'normal';
    const sim = SIMULATE_DICE_PHYSICS(THREE, diceRuntime, dieScale, prof.matWeight || (prof.sfxMat === 'wood' ? 'light' : (prof.sfxMat === 'crystal' ? 'medium' : 'heavy')), throwPower);
    const evFired = new Array(sim.events.length).fill(false);

    // 3D-эффекты на бархате: для Обычных/Редких — аккуратные следы; для ЭПИКОВ+ — живые волюметрические GLSL-поля и ударные волны!
    const activeShockwaves = [];
    const spawnEpicShockwave = (x, z, colHex, scaleMul = 1.0) => {
      const sMat = new THREE.ShaderMaterial({
        vertexShader: EPIC_FIELD_VERT,
        fragmentShader: EPIC_SHOCK_FRAG,
        customProgramCacheKey: () => 'dfx_shock',
        uniforms: { uProg: { value: 0 }, uCol: { value: new THREE.Color(colHex) } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
      });
      const sm = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'shock_plane'), sMat);
      sm.rotation.x = -Math.PI / 2;
      sm.position.set(x, 0.024 + activeShockwaves.length * 0.002, z);
      sm.scale.setScalar(dieScale * scaleMul);
      eng.decalGroup.add(sm);
      activeShockwaves.push({ mesh: sm, mat: sMat, prog: 0 });
    };

    const pendingSecondWaves = [];
    const legend3dBursts = [];
    const spawnVelvetDecal = (x, z, scaleMul, isFinal, isMinorLegend = false, flySynced = false) => {
      // Для ЛЕГЕНДАРНЫХ: полная GLSL-арена только на лучшем кубе (и обрезана строго внутри 8-угольного лотка!),
      // а у остальных кубов при множественном броске — аккуратное лёгкое руническое кольцо на бархате!
      // Для МИФИКОВ: тёмная космическая подложка (0% пастельности!) + сверхконтрастная Мифическая GLSL-арена!
      if (typeof prof.mythicFieldStyle === 'number' && !(isFinal && isNat1)) {
        const swCol1 = isNat20 ? '#fde047' : (prof.epicColA || prof.particleCol);
        const swCol2 = prof.epicColB || prof.secondCol || swCol1;
        if (isFinal && isMinorLegend) {
          const mMat = CREATE_LEGEND_MINOR_RING_MAT(THREE, prof);
          const mm = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'mythic_field_plane'), mMat);
          mm.rotation.x = -Math.PI / 2;
          mm.position.set(x, 0.015 + activeDecals.length * 0.001, z);
          const mS = dieScale * 0.64;
          mm.scale.set(mS * 0.25, mS * 0.25, 1);
          eng.decalGroup.add(mm);
          activeDecals.push({ mesh: mm, mat: mMat, isMinorGlsl: true, targetS: mS, life: 1, persistMin: 0.78, decay: 0.002, spin: 0 });
          return;
        }
        if (!flySynced) spawnEpicShockwave(x, z, swCol1, isFinal ? 1.56 : 0.88);
        if (!isFinal) return;
        if (!flySynced) {
          pendingSecondWaves.push({ x, z, col: swCol2, scale: 2.02, fireAt: rawSec + 0.14 });
        }
        const baseS = dieScale * scaleMul * 1.08;
        if (prof.mythicDarkBase) {
          const tint = prof.mythicDarkTint || (prof.mythicFieldStyle === 4 ? '#140502' : (prof.mythicFieldStyle === 3 ? '#061210' : '#030312'));
          const dkMat = CREATE_MYTHIC_DARK_BASE_MAT(THREE, tint, flySynced ? 0.0 : 0.88);
          const dkm = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'mythic_dark_plane'), dkMat);
          dkm.rotation.x = -Math.PI / 2;
          dkm.position.set(x, 0.012 + activeDecals.length * 0.001, z);
          const initDk = flySynced ? 0.01 : baseS * 0.24;
          dkm.scale.set(initDk, initDk, 1);
          eng.decalGroup.add(dkm);
          activeDecals.push({ mesh: dkm, mat: dkMat, isScorchGlsl: true, isFlySynced: flySynced, targetS: baseS * 1.04, life: 0.88, persistMin: 0.84, decay: 0.0015, spin: 0 });
        }
        const fMat = CREATE_MYTHIC_FIELD_MAT(THREE, prof);
        if (isNat20) fMat.uniforms.uColA.value.set('#fff9c4');
        if (flySynced) fMat.uniforms.uAlpha.value = 0.0;
        const fm = new THREE.Mesh(GET_MYTHIC_GEOM(THREE, 'mythic_field_plane'), fMat);
        fm.rotation.x = -Math.PI / 2;
        fm.position.set(x, 0.019 + activeDecals.length * 0.002, z);
        const initFs = flySynced ? 0.01 : baseS * 0.20;
        fm.scale.set(initFs, initFs, 1);
        eng.decalGroup.add(fm);
        activeDecals.push({
          mesh: fm, mat: fMat, isGlslField: true, isMythicField: true, isFlySynced: flySynced,
          targetS: baseS, life: 1, persistMin: 0.96, decay: 0.001, spin: 0
        });
        return;
      }

      if (typeof prof.legendFieldStyle === 'number' && !(isFinal && isNat1)) {
        const swCol1 = isNat20 ? '#fde047' : (prof.epicColA || prof.particleCol);
        const swCol2 = prof.epicColB || prof.secondCol || swCol1;
        if (isFinal && isMinorLegend) {
          const mMat = CREATE_LEGEND_MINOR_RING_MAT(THREE, prof);
          const mm = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'leg_field_plane'), mMat);
          mm.rotation.x = -Math.PI / 2;
          mm.position.set(x, 0.015 + activeDecals.length * 0.001, z);
          const mS = dieScale * 0.62;
          mm.scale.set(mS * 0.25, mS * 0.25, 1);
          eng.decalGroup.add(mm);
          activeDecals.push({ mesh: mm, mat: mMat, isMinorGlsl: true, targetS: mS, life: 1, persistMin: 0.72, decay: 0.002, spin: 0 });
          return;
        }
        if (!flySynced) spawnEpicShockwave(x, z, swCol1, isFinal ? 1.48 : 0.85);
        if (!isFinal) {
          if (prof.legendScorch) {
            const bMat = CREATE_LEGEND_SCORCH_MAT(THREE, 0.42);
            const bm = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'leg_scorch_plane'), bMat);
            bm.rotation.x = -Math.PI / 2;
            bm.position.set(x, 0.011 + activeDecals.length * 0.001, z);
            const bS = dieScale * scaleMul * 0.50;
            bm.scale.set(bS, bS, 1);
            eng.decalGroup.add(bm);
            activeDecals.push({ mesh: bm, mat: bMat, isScorchGlsl: true, targetS: bS * 1.12, life: 0.46, persistMin: 0, decay: 0.012, spin: 0 });
          }
          return;
        }
        if (!flySynced) {
          pendingSecondWaves.push({ x, z, col: swCol2, scale: 1.92, fireAt: rawSec + 0.15 });
        }
        const baseS = dieScale * scaleMul * 1.06;
        if (prof.legendScorch) {
          const scMat = CREATE_LEGEND_SCORCH_MAT(THREE, flySynced ? 0.0 : 0.82);
          const scm = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'leg_scorch_plane'), scMat);
          scm.rotation.x = -Math.PI / 2;
          scm.position.set(x, 0.012 + activeDecals.length * 0.001, z);
          const initSc = flySynced ? 0.01 : baseS * 0.25;
          scm.scale.set(initSc, initSc, 1);
          eng.decalGroup.add(scm);
          activeDecals.push({ mesh: scm, mat: scMat, isScorchGlsl: true, isFlySynced: flySynced, targetS: baseS * 1.02, life: 0.82, persistMin: 0.76, decay: 0.002, spin: 0 });
        }
        const fMat = CREATE_LEGEND_FIELD_MAT(THREE, prof);
        if (isNat20) fMat.uniforms.uColA.value.set('#fff7b0');
        if (flySynced) fMat.uniforms.uAlpha.value = 0.0;
        const fm = new THREE.Mesh(GET_LEGEND_GEOM(THREE, 'leg_field_plane'), fMat);
        fm.rotation.x = -Math.PI / 2;
        fm.position.set(x, 0.018 + activeDecals.length * 0.002, z);
        const initFs = flySynced ? 0.01 : baseS * 0.20;
        fm.scale.set(initFs, initFs, 1);
        eng.decalGroup.add(fm);
        activeDecals.push({
          mesh: fm, mat: fMat, isGlslField: true, isFlySynced: flySynced,
          targetS: baseS, life: 1, persistMin: 0.94, decay: 0.0012, spin: 0
        });
        return;
      }

      // Для Эпиков со своим GLSL-полем: при ударах — ударная волна + лёгкое пятно; при посадке — ПОЛНОЕ ЖИВОЕ GLSL-ПОЛЕ!
      if (typeof prof.epicFieldStyle === 'number' && !(isFinal && isNat1)) {
        const swCol = isNat20 ? '#fde047' : (prof.epicColA || prof.particleCol);
        spawnEpicShockwave(x, z, swCol, isFinal ? 1.25 : 0.72);
        if (!isFinal) return;
        const fMat = CREATE_EPIC_FIELD_MAT(THREE, prof);
        if (isNat20) fMat.uniforms.uColC.value.set('#fde047');
        const fm = new THREE.Mesh(GET_EPIC_GEOM(THREE, 'field_plane'), fMat);
        fm.rotation.x = -Math.PI / 2;
        fm.position.set(x, 0.015 + activeDecals.length * 0.002, z);
        const baseS = dieScale * scaleMul * 0.96;
        fm.scale.set(baseS * 0.25, baseS * 0.25, 1);
        eng.decalGroup.add(fm);
        activeDecals.push({
          mesh: fm, mat: fMat, isGlslField: true,
          targetS: baseS, life: 1, persistMin: 0.90, decay: 0.002, spin: 0
        });
        return;
      }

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
      const persistMin = (isFinal && (rarRank >= 4)) ? 0.62 : ((isFinal && rarRank === 3) ? 0.34 : 0);
      activeDecals.push({
        mesh: dm, mat, targetS: baseS * (isFinal && rarRank >= 4 ? 1.22 : 1.0), life: 1,
        persistMin,
        decay: isFinal ? (rarRank >= 4 ? 0.003 : 0.0048) : 0.024,
        spin: (decalKind === 'void_vortex' || decalKind === 'chrono_dial' || decalKind === 'star_prism' || (isFinal && rarRank >= 4)) ? 0.44 : 0
      });
    };

    // Сброс пулов мягких 3D-частиц (кристальные блики + облачка пара/инея)
    const pData = Array.from({ length: eng.maxPts }, () => ({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, life: 0 }));
    for (let i = 0; i < eng.maxPts; i++) eng.pPos[i * 3 + 1] = -50;
    eng.pGeom.attributes.position.needsUpdate = true;

    const mData = Array.from({ length: eng.maxMist }, () => ({ active: false, x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, r: 1, g: 1, b: 1, life: 0 }));
    for (let i = 0; i < eng.maxMist; i++) eng.mPos[i * 3 + 1] = -50;
    eng.mGeom.attributes.position.needsUpdate = true;

    const spawnMistPuff = (x, y, z, cnt = 3) => {
      if (!prof.mistType || prof.mistType === 'none') return;
      const mc = new THREE.Color(prof.mistCol || prof.particleCol || '#e8f4ff');
      let sp = 0;
      for (let i = 0; i < eng.maxMist && sp < cnt; i++) {
        if (mData[i].active) continue;
        const a = Math.random() * Math.PI * 2;
        const spd = 0.008 + Math.random() * 0.016;
        mData[i] = {
          active: true,
          x: x + (Math.random() - 0.5) * dieScale * 0.55,
          y: Math.max(0.10, y + Math.random() * 0.16),
          z: z + (Math.random() - 0.5) * dieScale * 0.55,
          vx: Math.cos(a) * spd,
          vy: (prof.mistType === 'steam' ? 0.018 : 0.009) + Math.random() * 0.012,
          vz: Math.sin(a) * spd,
          r: mc.r, g: mc.g, b: mc.b,
          life: 1.0
        };
        sp++;
      }
    };

    const spawn3DSparks = (x, z, burst = false, wallMode = false) => {
      const cnt = burst ? (12 + rarRank * 6) : (wallMode ? 5 : (4 + rarRank * 2));
      const pal = wallMode ? ['#e7d5b8', prof.particleCol]
        : (isNat20 ? ['#ffffff', '#fde047', '#fbbf24']
        : (isNat1 ? ['#ef4444', '#991b1b']
        : (prof.prism ? ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'] : [prof.particleCol, prof.secondCol])));
      let spawned = 0;
      for (let i = 0; i < eng.maxPts && spawned < cnt; i++) {
        if (pData[i].active) continue;
        const ang = Math.random() * Math.PI * 2;
        const spd = (burst ? 0.036 : 0.020) + Math.random() * (burst ? 0.064 : 0.034);
        const tc = new THREE.Color(pal[spawned % pal.length]);
        pData[i] = {
          active: true, mode: 'spark',
          x: x + (Math.random() - 0.5) * 0.22,
          y: (wallMode ? 0.35 : 0.14) + Math.random() * 0.16,
          z: z + (Math.random() - 0.5) * 0.22,
          vx: Math.cos(ang) * spd,
          vy: (burst ? 0.075 : 0.042) + Math.random() * (burst ? 0.075 : 0.04),
          vz: Math.sin(ang) * spd,
          r: tc.r, g: tc.g, b: tc.b,
          life: 1.0
        };
        spawned++;
      }
      if (prof.mistType && prof.mistType !== 'none') {
        spawnMistPuff(x, wallMode ? 0.32 : 0.16, z, burst ? 7 : 3);
      }
    };

    const liveFx = prof.live3dFx || 'none';
    const activeDiceIdxList = diceRuntime.map((d, i) => d.dimmed ? -1 : i).filter(i => i >= 0);
    const fxTargets = activeDiceIdxList.length ? activeDiceIdxList : [0];

    // Для множественного броска Легендарных кубов (2d20, 4d6, d100 и т.д.) выбираем ОДИН главный куб
    // с ЛУЧШИМ результатом (или выигрышный куб при Преимуществе/Помехе): именно он взлетает в центр и
    // раскрывает полную 3D-сцену, а остальные кубы спокойно лежат в лотке с аккуратным лёгким свечением!
    let heroLegIdx = fxTargets[0];
    if (mode !== 'normal' && winIdx >= 0 && winIdx < diceRuntime.length) {
      heroLegIdx = winIdx;
    } else if (sides !== 100 && fxTargets.length > 1) {
      let bestVal = -1e9;
      fxTargets.forEach((di) => {
        const v = raw[di] ?? 0;
        if (v > bestVal) { bestVal = v; heroLegIdx = di; }
      });
    }

    // Монтируем скульптурные + GLSL 3D-обвесы (для Мификов и Легендарок — 1 полный шедевр на лучшем кубе!)
    const epicRigs = [];
    if (prof.mythic3dRig) {
      const rig = BUILD_MYTHIC_3D_RIG(THREE, prof, dieScale, heroLegIdx, 0);
      if (rig) {
        eng.liveFxGroup.add(rig.grp);
        if (rig.groundGrp) eng.liveFxGroup.add(rig.groundGrp);
        epicRigs.push(rig);
      }
    } else if (prof.legend3dRig) {
      const rig = BUILD_LEGEND_3D_RIG(THREE, prof, dieScale, heroLegIdx, 0);
      if (rig) {
        eng.liveFxGroup.add(rig.grp);
        if (rig.groundGrp) eng.liveFxGroup.add(rig.groundGrp);
        epicRigs.push(rig);
      }
    } else if (prof.epic3dRig) {
      fxTargets.forEach((dieIdx, oIdx) => {
        const rig = BUILD_EPIC_3D_RIG(THREE, prof, dieScale, dieIdx, oIdx);
        if (rig) {
          eng.liveFxGroup.add(rig.grp);
          epicRigs.push(rig);
        }
      });
    }

    // Объёмные светящиеся 3D-ленты молний (БЕЗ 1px линий!) на каждом кубе + цепные дуги между кубами!
    const boltLines = [];
    if (liveFx === 'lightning_arcs' || liveFx === 'plasma_arcs') {
      const isPlasma = liveFx === 'plasma_arcs';
      const boltsPerDie = isPlasma ? 3 : 2;
      fxTargets.forEach((dieIdx, order) => {
        for (let b = 0; b < boltsPerDie; b++) {
          const vBolt = CREATE_VOLUMETRIC_BOLT(THREE, 7, b === 0 ? '#7ef5ff' : prof.particleCol);
          eng.liveFxGroup.add(vBolt.mesh);
          boltLines.push({
            vBolt, dieIdx, pairIdx: -1, isPlasma,
            pts: Array.from({ length: 8 }, () => new THREE.Vector3()),
            nextT: 0.05 + (order * boltsPerDie + b) * 0.06, life: 0
          });
        }
      });
      if (fxTargets.length >= 2) {
        const pairCount = Math.min(4, fxTargets.length);
        for (let p = 0; p < pairCount; p++) {
          const aIdx = fxTargets[p], bIdx = fxTargets[(p + 1) % fxTargets.length];
          if (aIdx === bIdx) continue;
          const vBolt = CREATE_VOLUMETRIC_BOLT(THREE, 9, isPlasma ? '#67f5ff' : prof.particleCol);
          eng.liveFxGroup.add(vBolt.mesh);
          boltLines.push({
            vBolt, dieIdx: aIdx, pairIdx: bIdx, isPlasma,
            pts: Array.from({ length: 10 }, () => new THREE.Vector3()),
            nextT: 0.12 + p * 0.10, life: 0
          });
        }
      }
    }

    // Точка обзора, при которой весь восьмиугольный лоток целиком выше карточки результата и НЕ обрезается!
    const camBase = new THREE.Vector3(0, 10.3, 6.7);
    const camLook = new THREE.Vector3(0, -0.35, 0.78);

    // Ставим кубы в стартовую позу и на 1 прогревочном кадре тихо компилируем ТОЛЬКО микро-шейдеры этого скина
    // (арена + ударная волна + ожог/подложка) — поэтому при посадке и взлёте будет 0 мс фризов!
    diceRuntime.forEach((d, idx) => {
      const f0 = sim.tracks[idx].frames[0];
      d.mesh.position.set(f0.x, f0.y, f0.z);
      d.mesh.quaternion.copy(f0.q);
    });
    const warmNodes = [];
    const warmMats = [];
    const fxKey = skin.id || prof.pattern || 'def';
    if (!COMPILED_SKIN_FX_SET.has(fxKey)) {
      COMPILED_SKIN_FX_SET.add(fxKey);
      const addWarm = (g, m) => {
        const wm = new THREE.Mesh(g, m);
        wm.position.set(0, -14, 0);
        wm.scale.setScalar(0.01);
        eng.decalGroup.add(wm);
        warmNodes.push(wm);
        warmMats.push(m);
      };
      if (typeof prof.mythicFieldStyle === 'number') {
        addWarm(GET_MYTHIC_GEOM(THREE, 'mythic_field_plane'), CREATE_MYTHIC_FIELD_MAT(THREE, prof));
        if (prof.mythicDarkBase) addWarm(GET_MYTHIC_GEOM(THREE, 'mythic_dark_plane'), CREATE_MYTHIC_DARK_BASE_MAT(THREE, prof.mythicDarkTint || '#030312', 0.5));
        addWarm(GET_EPIC_GEOM(THREE, 'shock_plane'), new THREE.ShaderMaterial({ vertexShader: EPIC_FIELD_VERT, fragmentShader: EPIC_SHOCK_FRAG, customProgramCacheKey: () => 'dfx_shock', uniforms: { uProg: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') } }, transparent: true, depthWrite: false }));
      } else if (typeof prof.legendFieldStyle === 'number') {
        addWarm(GET_LEGEND_GEOM(THREE, 'leg_field_plane'), CREATE_LEGEND_FIELD_MAT(THREE, prof));
        if (prof.legendScorch) addWarm(GET_LEGEND_GEOM(THREE, 'leg_scorch_plane'), CREATE_LEGEND_SCORCH_MAT(THREE, 0.5));
        addWarm(GET_EPIC_GEOM(THREE, 'shock_plane'), new THREE.ShaderMaterial({ vertexShader: EPIC_FIELD_VERT, fragmentShader: EPIC_SHOCK_FRAG, customProgramCacheKey: () => 'dfx_shock', uniforms: { uProg: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') } }, transparent: true, depthWrite: false }));
      } else if (typeof prof.epicFieldStyle === 'number') {
        addWarm(GET_EPIC_GEOM(THREE, 'field_plane'), CREATE_EPIC_FIELD_MAT(THREE, prof));
        addWarm(GET_EPIC_GEOM(THREE, 'shock_plane'), new THREE.ShaderMaterial({ vertexShader: EPIC_FIELD_VERT, fragmentShader: EPIC_SHOCK_FRAG, customProgramCacheKey: () => 'dfx_shock', uniforms: { uProg: { value: 0 }, uCol: { value: new THREE.Color('#ffffff') } }, transparent: true, depthWrite: false }));
      }
    }
    eng.camera.position.copy(camBase);
    eng.camera.lookAt(camLook);
    eng.renderer.shadowMap.needsUpdate = true;
    eng.renderer.render(eng.scene, eng.camera);
    for (let wi = 0; wi < warmNodes.length; wi++) {
      eng.decalGroup.remove(warmNodes[wi]);
      warmMats[wi].dispose();
    }

    let rawSec = 0;
    let lastNow = 0;
    let nextEpicSpawn = 0.05;
    let settled = false;
    let flyArenaSpawned = false;
    let flyBurstFired = false;
    let heroGlideK = 0;
    let heroLiftK = 0;
    let shake = 0;
    let legendFlash = 0;
    let alive = true;
    let frameCounter = 0;
    let finalShadowBaked = false;
    const _liftAxisX = new THREE.Vector3(1, 0, 0);
    const _liftAxisZ = new THREE.Vector3(0, 0, 1);
    const _liftQ = new THREE.Quaternion();
    const _swayQ = new THREE.Quaternion();
    const _tmpCol = new THREE.Color();

    activeRollCleanup = () => {
      alive = false;
      cancelAnimationFrame(eng.rafId);
      window.removeEventListener('resize', updateViewport);
      activeDecals.forEach(d => { eng.decalGroup.remove(d.mesh); d.mat.dispose(); });
      activeShockwaves.forEach(s => { eng.decalGroup.remove(s.mesh); s.mat.dispose(); });
      diceRuntime.forEach(d => {
        if (d.tier3d && d.tier3d.tempMats) d.tier3d.tempMats.forEach(m => m.dispose());
      });
      epicRigs.forEach(r => {
        eng.liveFxGroup.remove(r.grp);
        if (r.groundGrp) eng.liveFxGroup.remove(r.groundGrp);
        (r.mats || []).forEach(m => m.dispose());
      });
      legend3dBursts.forEach(b => {
        eng.liveFxGroup.remove(b.mesh);
        if (b.ownedMats) b.ownedMats.forEach(m => m.dispose());
      });
      // Восстанавливаем исходную интенсивность свечения кэшированного атласа куба!
      diceRuntime.forEach(d => {
        if (d.mesh && Array.isArray(d.mesh.material) && d.mesh.material[0] && !d.dimmed) {
          d.mesh.material[0].emissiveIntensity = prof.emissiveInt || 0;
        }
      });
      boltLines.forEach(bl => {
        eng.liveFxGroup.remove(bl.vBolt.mesh);
        bl.vBolt.geom.dispose(); bl.vBolt.mat.dispose();
      });
      while (eng.liveFxGroup.children.length) eng.liveFxGroup.remove(eng.liveFxGroup.children[0]);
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

        let curX = a.x + (b.x - a.x) * frac + shv;
        let curY = a.y + (b.y - a.y) * frac;
        let curZ = a.z + (b.z - a.z) * frac;
        let liftK = 0;

        // Квинтическая S-кривая (скорость И ускорение в начале и в конце = 0 -> абсолютно бархатный вылет без рывка!)
        const smoothS = (x) => {
          const t = Math.max(0, Math.min(1, x));
          return t * t * t * (t * (t * 6 - 15) + 10);
        };

        // Летающие/левитирующие Легендарные кубы: единая синхронизированная S-кривая взлёта, перелёта в центр и расцвета арены!
        // При броске нескольких кубов взлетает ТОЛЬКО лучший куб (heroLegIdx), остальные спокойно лежат в лотке!
        if (settled && !d.dimmed && idx === heroLegIdx && prof.takeoffLift > 0) {
          const modeT = prof.takeoffMode || 'seraph_ascend';
          const delayFly = modeT === 'phoenix_rebirth' ? 0.18 : 0.12;
          const durFly = modeT === 'rune_hover' ? 1.24 : 1.38;

          const uFly = (afterSec - delayFly) / durFly;
          const glideK = smoothS(uFly);
          liftK = glideK;
          heroGlideK = glideK;
          heroLiftK = liftK;

          // Лёгкая плавная дуга вверх во время перелёта + мягкое парение после прилёта в центр!
          const arcY = Math.sin(glideK * Math.PI) * 0.16 * dieScale;
          const bobStart = delayFly + durFly * 0.65;
          const bobBlend = smoothS((afterSec - bobStart) / 0.72);
          const bobAmp = modeT === 'rune_hover' ? 0.055 : 0.092;
          const bob = Math.sin(Math.max(0, afterSec - bobStart) * 2.05) * bobAmp * bobBlend;

          curX = curX + (0.0 - curX) * glideK;
          curZ = curZ + (0.14 - curZ) * glideK;
          curY = curY + prof.takeoffLift * dieScale * liftK + arcY + bob;
        }

        d.mesh.position.set(curX, curY, curZ);
        d.mesh.quaternion.copy(a.q).slerp(b.q, frac);
        // При взлёте плавно (по S-кривой) наклоняем грань куба к камере (+X) + мягкое покачивание крыльев!
        if (liftK > 0.002) {
          const swayBlend = smoothS((afterSec - 0.75) / 0.85);
          _liftQ.setFromAxisAngle(_liftAxisX, 0.15 * liftK);
          _swayQ.setFromAxisAngle(_liftAxisZ, Math.sin(Math.max(0, afterSec - 0.75) * 1.65) * 0.045 * swayBlend);
          d.mesh.quaternion.premultiply(_liftQ).premultiply(_swayQ);
        }
      });

      // Вычисляем пульс сердцебиения (для Кровавого Рубина и его GLSL-поля!)
      const bloodBeat = Math.pow(Math.max(0, Math.sin(rawSec * 4.4)), 6) + 0.55 * Math.pow(Math.max(0, Math.sin(rawSec * 4.4 - 0.85)), 8);

      // Синхронизированный запуск напольной арены и салюта для летающих Легендарных кубов:
      // 1) Арена на бархате появляется ТОЛЬКО когда куб начал взлёт (heroGlideK > 0.002) и плывёт ПОД НИМ прямо в центр!
      // 2) Ударная волна и салют 3D-перьев/рун раскрываются, когда куб подлетает к центру (heroGlideK >= 0.62)!
      if (settled && rarRank >= 5 && prof.takeoffLift > 0) {
        const flyOwn = diceRuntime[heroLegIdx];
        if (flyOwn && !flyOwn.dimmed) {
          if (!flyArenaSpawned && heroGlideK > 0.002) {
            flyArenaSpawned = true;
            spawnVelvetDecal(flyOwn.mesh.position.x, flyOwn.mesh.position.z, isNat20 ? 1.44 : 1.26, true, false, true);
          }
          if (!flyBurstFired && heroGlideK >= 0.62) {
            flyBurstFired = true;
            legendFlash = 0.95;
            const swCol1 = isNat20 ? '#fde047' : (prof.epicColA || prof.particleCol);
            const swCol2 = prof.epicColB || prof.secondCol || swCol1;
            spawnEpicShockwave(0.0, 0.14, swCol1, 1.46);
            pendingSecondWaves.push({ x: 0.0, z: 0.14, col: swCol2, scale: 1.90, fireAt: rawSec + 0.16 });
            spawn3DSparks(0.0, 0.14, true, false);
            if (prof.mythicBurstKind) {
              const burst = SPAWN_MYTHIC_3D_BURST(THREE, eng.liveFxGroup, prof.mythicBurstKind, 0.0, flyOwn.mesh.position.y * 0.55, 0.14, dieScale);
              burst.forEach(b => legend3dBursts.push(b));
            } else if (prof.legendBurstKind) {
              const burst = SPAWN_LEGEND_3D_BURST(THREE, eng.liveFxGroup, prof.legendBurstKind, 0.0, flyOwn.mesh.position.y * 0.55, 0.14, dieScale);
              burst.forEach(b => legend3dBursts.push(b));
            }
          }
        }
      }

      // Анимация стихийных полей и следов на бархате (у летающих Легендарных — 1:1 синхрон с полётом куба!)
      const flyAnchorDie = (rarRank >= 5 && prof.takeoffLift > 0 && diceRuntime[heroLegIdx]) ? diceRuntime[heroLegIdx] : null;
      for (let i = activeDecals.length - 1; i >= 0; i--) {
        const dc = activeDecals[i];
        if (dc.isFlySynced && flyAnchorDie) {
          // Напольная аура и ожог летят прямо под парящим кубом и раскрываются ровно в такт его полёту в центр!
          dc.mesh.position.x = flyAnchorDie.mesh.position.x;
          dc.mesh.position.z = flyAnchorDie.mesh.position.z;
          const flyS = Math.max(0.01, dc.targetS * (0.14 + 0.86 * heroGlideK));
          dc.mesh.scale.set(flyS, flyS, 1);
          if (dc.isGlslField) {
            dc.mat.uniforms.uTime.value = rawSec;
            if (dc.mat.uniforms.uPulse) dc.mat.uniforms.uPulse.value = bloodBeat;
            dc.mat.uniforms.uAlpha.value = Math.min(0.96, ((dc.isMythicField ? 0.90 : 0.82) + Math.sin(rawSec * 2.4 + i) * 0.06) * heroGlideK);
          } else if (dc.isScorchGlsl) {
            dc.mat.uniforms.uOpacity.value = (prof.mythicDarkBase ? 0.88 : 0.78) * heroGlideK;
          }
          continue;
        }
        if (dc.isGlslField) {
          dc.mat.uniforms.uTime.value = rawSec;
          if (dc.mat.uniforms.uPulse) dc.mat.uniforms.uPulse.value = bloodBeat;
          dc.mat.uniforms.uAlpha.value = Math.min(0.96, (dc.isMythicField ? 0.90 : 0.82) + Math.sin(rawSec * 2.4 + i) * 0.06);
        } else if (dc.isMinorGlsl) {
          dc.mat.uniforms.uTime.value = rawSec;
          dc.mat.uniforms.uAlpha.value = 0.65 + Math.sin(rawSec * 3.0 + i) * 0.12;
        } else if (dc.isScorchGlsl) {
          if (dc.persistMin > 0) {
            dc.life = Math.max(dc.persistMin, dc.life - dc.decay);
            dc.mat.uniforms.uOpacity.value = dc.life;
          } else {
            dc.life -= dc.decay;
            if (dc.life <= 0) { eng.decalGroup.remove(dc.mesh); dc.mat.dispose(); activeDecals.splice(i, 1); continue; }
            dc.mat.uniforms.uOpacity.value = dc.life;
          }
        } else if (dc.persistMin > 0) {
          dc.life = Math.max(dc.persistMin, dc.life - dc.decay);
          dc.mat.opacity = Math.min(0.95, dc.life + Math.sin(rawSec * 3.2 + i) * 0.08);
        } else {
          dc.life -= dc.decay;
          if (dc.life <= 0) { eng.decalGroup.remove(dc.mesh); dc.mat.dispose(); activeDecals.splice(i, 1); continue; }
          dc.mat.opacity = Math.min(1, dc.life * 1.15);
        }
        const curS = dc.mesh.scale.x + (dc.targetS - dc.mesh.scale.x) * 0.12;
        dc.mesh.scale.set(curS, curS, 1);
        if (dc.spin) dc.mesh.rotation.z += dc.spin * 0.016;
      }

      // Отложенные вторые ударные волны Легендарных кубов!
      for (let i = pendingSecondWaves.length - 1; i >= 0; i--) {
        const pw = pendingSecondWaves[i];
        if (rawSec >= pw.fireAt) {
          spawnEpicShockwave(pw.x, pw.z, pw.col, pw.scale);
          pendingSecondWaves.splice(i, 1);
        }
      }

      // Анимация расширяющихся GLSL ударных волн Эпиков и Легендарных на бархате!
      for (let i = activeShockwaves.length - 1; i >= 0; i--) {
        const sw = activeShockwaves[i];
        sw.prog += frameDt * 1.55;
        if (sw.prog >= 1.0) {
          eng.decalGroup.remove(sw.mesh); sw.mat.dispose(); activeShockwaves.splice(i, 1); continue;
        }
        sw.mat.uniforms.uProg.value = sw.prog;
      }

      // Аккуратные 3D-эффекты для Редких (шлейф кристальных бликов, облачка пара/инея, мягкое мерцание)
      const heroDie = (rarRank >= 5 && diceRuntime[heroLegIdx]) ? diceRuntime[heroLegIdx] : (diceRuntime.find(d => !d.dimmed) || diceRuntime[0]);
      const hx = heroDie.mesh.position.x, hy = heroDie.mesh.position.y, hz = heroDie.mesh.position.z;

      // Живые 3D-эффекты Редких и Эпических кубов (от КАЖДОГО куба на столе — мягкие спрайты без грубых примитивов!)
      if (prof.rollTrail && rawSec >= nextEpicSpawn) {
        const isEpicPlus = rarRank >= 4;
        nextEpicSpawn = rawSec + (settled ? (isEpicPlus ? 0.11 : 0.22) : (isEpicPlus ? 0.042 : 0.055));
        const isVortex = (liveFx === 'void_vortex' || liveFx === 'necrotic_vortex' || liveFx === 'legend_vortex');
        const isOrbit  = (liveFx === 'arcane_orbit' || liveFx === 'starlight_orbit' || liveFx === 'legend_orbit' || liveFx === 'legend_light');
        fxTargets.forEach((di) => {
          const td = diceRuntime[di];
          if (!td) return;
          const dx = td.mesh.position.x, dy = td.mesh.position.y, dz = td.mesh.position.z;
          if (prof.mistType && prof.mistType !== 'none' && (!settled || Math.random() < (isEpicPlus ? 0.62 : 0.40))) {
            spawnMistPuff(dx, dy, dz, 1);
          }
          if (!settled || Math.random() < (isEpicPlus ? 0.85 : 0.52)) {
            for (let i = 0; i < eng.maxPts; i++) {
              if (pData[i].active) continue;
              const tc = _tmpCol.set(Math.random() < 0.62 ? prof.particleCol : prof.secondCol);
              const ang = Math.random() * Math.PI * 2;
              if (isVortex) {
                const rad = dieScale * (0.55 + Math.random() * 0.62);
                pData[i] = {
                  active: true, mode: 'vortex', dieIdx: di, ang, rad,
                  x: dx + Math.cos(ang) * rad, y: 0.08 + Math.random() * 0.14, z: dz + Math.sin(ang) * rad,
                  vx: 0, vy: 0.015 + Math.random() * 0.014, vz: 0,
                  r: tc.r, g: tc.g, b: tc.b, life: 1.0
                };
              } else if (isOrbit) {
                const rad = dieScale * (0.92 + Math.random() * 0.42);
                pData[i] = {
                  active: true, mode: 'orbit', dieIdx: di, ang, rad,
                  x: dx + Math.cos(ang) * rad, y: Math.max(0.18, dy + (Math.random() - 0.3) * 0.45), z: dz + Math.sin(ang) * rad,
                  vx: 0, vy: 0.003, vz: 0,
                  r: tc.r, g: tc.g, b: tc.b, life: 1.0
                };
              } else {
                const spdUp = liveFx === 'blood_pulse' ? 0.014 : (liveFx === 'druid_fireflies' ? 0.007 : 0.010);
                pData[i] = {
                  active: true, mode: 'float', dieIdx: di,
                  x: dx + (Math.random() - 0.5) * dieScale * 1.25,
                  y: Math.max(0.10, dy + (Math.random() - 0.35) * dieScale * 0.7),
                  z: dz + (Math.random() - 0.5) * dieScale * 1.25,
                  vx: (Math.random() - 0.5) * 0.010,
                  vy: spdUp + Math.random() * 0.011,
                  vz: (Math.random() - 0.5) * 0.010,
                  r: tc.r, g: tc.g, b: tc.b, life: 1.0
                };
              }
              break;
            }
          }
        });
      }

      // Живое обновление GPU-параллакса космоса / времени / фотосферы внутри граней Мифических кубов!
      diceRuntime.forEach(d => {
        if (d.tier3d && d.tier3d.coreShaderMat) {
          d.tier3d.coreShaderMat.uniforms.uTime.value = rawSec;
        }
      });

      // Живое «дыхание» раскалённых трещин / солнечного сердца прямо НА ГРАНЯХ Легендарного и Мифического куба!
      if (prof.dieEmPulse) {
        const baseEm = prof.emissiveInt || 0.55;
        const emWave = prof.dieEmPulse === 'lava'
          ? (0.78 + 0.34 * Math.sin(rawSec * 5.2) + 0.14 * Math.sin(rawSec * 11.4))
          : (0.86 + 0.24 * Math.sin(rawSec * 3.4));
        const flashBoost = legendFlash * 0.72;
        diceRuntime.forEach(d => {
          if (!d.dimmed && Array.isArray(d.mesh.material) && d.mesh.material[0]) {
            d.mesh.material[0].emissiveIntensity = baseEm * emWave + flashBoost;
          }
        });
      }

      // Анимация 3D-обвесов Эпиков и ЛЕГЕНДАРНЫХ (grp летит с кубом; groundGrp закреплён на бархате!)
      epicRigs.forEach((rig) => {
        const own = diceRuntime[rig.dieIdx] || heroDie;
        const trOwn = sim.tracks[rig.dieIdx] || sim.tracks[0];
        rig.grp.position.set(own.mesh.position.x, own.mesh.position.y, own.mesh.position.z);
        if (rig.groundGrp) {
          // У летающих кубов groundGrp (например, 6 Копий Рассвета) сопровождает куб в центр и вырастает в такт полёту!
          const gx = (prof.takeoffLift > 0) ? own.mesh.position.x : (trOwn ? trOwn.endX : own.mesh.position.x);
          const gz = (prof.takeoffLift > 0) ? own.mesh.position.z : (trOwn ? trOwn.endZ : own.mesh.position.z);
          rig.groundGrp.position.set(gx, 0, gz);
        }
        if (rig.isLegendary) {
          if (settled) {
            const smoothU = (v) => {
              const t = Math.max(0, Math.min(1, v));
              return t * t * t * (t * (t * 6 - 15) + 10);
            };
            const isFly = prof.takeoffLift > 0;
            if (isFly) {
              // Крылья, солнечная корона, астролябия и напольные лучи раскрываются 1-в-1 с кривой полёта heroGlideK!
              rig.unfurl = heroGlideK;
            } else {
              rig.unfurl = Math.min(1, rig.unfurl + frameDt * 1.35);
            }
            const eased = isFly ? heroGlideK : smoothU(rig.unfurl);
            const scNow = Math.max(0.001, rig.targetScale * eased);
            rig.grp.scale.setScalar(scNow);
            if (rig.groundGrp) {
              const gEased = isFly ? smoothU((heroGlideK - 0.25) / 0.75) : eased;
              rig.groundGrp.scale.setScalar(Math.max(0.001, rig.targetScale * gEased));
            }
            // Плавное кинематографическое открывание 4 железных створок Саркофага Повелителя Бездны!
            if (rig.vaultGatePivots && rig.vaultGatePivots.length) {
              rig.vaultGatePivots.forEach((gp) => {
                const openAng = smoothU((afterSec - 0.08) / 0.92) * 1.04 + Math.sin(rawSec * 1.9 + gp.ph) * 0.035 * eased;
                gp.hinge.rotation.x = openAng; // Положительный угол +X откидывает створку СТРОГО НАРУЖУ от куба!
              });
            }
          } else {
            rig.grp.scale.setScalar(0.001);
            if (rig.groundGrp) rig.groundGrp.scale.setScalar(0.001);
          }
        }
        // Живые Пески Времени в 3D-воронке песочных часов (Хроно-Сфера Времени)!
        if (rig.hourglassMotes && rig.hourglassMotes.length) {
          rig.hourglassMotes.forEach((hm) => {
            const p = (hm.phase + rawSec * hm.spd) % 1.0;
            if (hm.isSingularityPull) {
              // Обломки Горизонта Событий стремительно засасываются по спирали внутрь Чёрной Дыры!
              const rad = 2.15 * (1.0 - p * 0.62);
              const a = hm.ang0 + p * 5.2 + rawSec * 1.1;
              const y = hm.tiltY * (1.0 - p) + Math.sin(a) * 0.26 * (1.0 - p * 0.5);
              hm.obj.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
              const scFade = hm.baseSc * Math.sin(p * Math.PI);
              hm.obj.scale.setScalar(Math.max(0.01, scFade));
              hm.obj.rotation.x += frameDt * 3.2;
              hm.obj.rotation.y += frameDt * 4.0;
            } else {
              const y = 1.38 - p * 2.76; // Текут сверху вниз через талию Хроно-Сферы!
              const waist = 0.24 + Math.abs(y) * 0.92;
              const a = hm.ang0 + rawSec * 1.45 + p * 3.14;
              hm.obj.position.set(Math.cos(a) * waist, y, Math.sin(a) * waist);
            }
          });
        }
        // Ритмичные удары 4 кованых молотов Кузницы Дварфов!
        if (rig.hammerPivots && rig.hammerPivots.length) {
          rig.hammerPivots.forEach((hp) => {
            const cyc = ((rawSec * 2.6 + hp.ph) % (Math.PI * 2)) / (Math.PI * 2);
            // Медленный замах назад -> быстрый удар вперёд к наковальне!
            const swing = cyc < 0.72 ? (-0.75 * (cyc / 0.72)) : (-0.75 + ((cyc - 0.72) / 0.28) * 1.18);
            hp.arm.rotation.x = swing;
          });
        }
        if (rig.isWinged) {
          // Крылатые Легендарки (Ангел, Серафим, Феникс) торжественно раскрывают крылья лицом к камере!
          const openK = rig.isLegendary ? rig.unfurl : 1.0;
          const foldOffset = (1.0 - openK) * 1.15;
          rig.grp.rotation.y = Math.sin(rawSec * 0.85 + rig.phase) * 0.14;
          rig.wingPivots.forEach((wp) => {
            const flap = Math.sin(rawSec * wp.spd + wp.ph) * wp.amp * openK;
            wp.pivot.rotation.y = wp.baseYRot + wp.side * (flap - foldOffset);
            wp.pivot.rotation.z = wp.baseZRot + wp.side * (flap * 0.35 - foldOffset * 0.45);
          });
        } else {
          const rotSpd = settled ? 0.58 : 1.45;
          if (rig.rigKind === 'necrotic_claws' || rig.rigKind === 'hellfire_horns' || rig.rigKind === 'demon_overlord') {
            rig.grp.rotation.y += frameDt * (settled ? 0.28 : 0.85);
          } else {
            rig.grp.rotation.y += frameDt * rotSpd;
          }
        }
        rig.shaderMats.forEach(sm => { sm.uniforms.uTime.value = rawSec + rig.phase; });
        rig.spinObjs.forEach(sp => {
          const ax = sp.axis || 'y';
          sp.obj.rotation[ax] += frameDt * sp.spd;
        });
        rig.subItems.forEach((it) => {
          it.obj.position.y = it.baseY + Math.sin(rawSec * 2.8 + it.ph) * 0.12;
          if (it.orbitR) {
            const aa = it.baseA + rawSec * 0.95 + Math.sin(rawSec * 1.7 + it.ph) * 0.35;
            it.obj.position.x = Math.cos(aa) * it.orbitR;
            it.obj.position.z = Math.sin(aa) * it.orbitR;
          }
          if (it.twinkle) {
            const sc = it.baseScale * (0.72 + 0.45 * Math.pow(0.5 + 0.5 * Math.sin(rawSec * 4.5 + it.ph), 2));
            it.obj.scale.set(sc, sc, 1);
          } else if (it.obj.isMesh && !it.noSpinY) {
            it.obj.rotation.y += frameDt * 1.6;
          }
        });
      });

      // Анимация 3D-перьев (Серафим/Ангел/Феникс), золотых рун, осколков лавы, искр наковальни и нефритовых чешуек!
      for (let i = legend3dBursts.length - 1; i >= 0; i--) {
        const b = legend3dBursts[i];
        if (b.isMythicBurst) {
          b.age += frameDt;
          // У Хроно-Сферы кристаллы Времени эффектно ЗАМИРАЮТ В ВОЗДУХЕ (Стоп-Тайм!) на 0.45с, затем ускоряются!
          const timeFactor = (b.isChronoStop && b.age > 0.22 && b.age < 0.72) ? 0.04 : 1.0;
          if (b.isSingulImplode) {
            // Куб Сингулярности: первые 0.34с разлёт осколков наружу, затем гравитация Чёрной Дыры ЖЁСТКО ЗАСАСЫВАЕТ их обратно к центру!
            if (b.age < 0.34) {
              b.mesh.position.x += b.vx;
              b.mesh.position.y += b.vy;
              b.mesh.position.z += b.vz;
              b.vx *= 0.94; b.vy *= 0.94; b.vz *= 0.94;
            } else {
              const dx = b.baseX - b.mesh.position.x;
              const dy = b.baseY - b.mesh.position.y;
              const dz = b.baseZ - b.mesh.position.z;
              const pull = Math.min(0.18, (b.age - 0.34) * 0.14);
              // Спиральный закрученный захват в Горизонт Событий!
              b.mesh.position.x += dx * pull - dz * pull * 0.42;
              b.mesh.position.y += dy * pull;
              b.mesh.position.z += dz * pull + dx * pull * 0.42;
            }
          } else if (b.kind === 'astral_comets' || b.kind === 'astrolabe_sparks' || b.kind === 'opal_petals' || b.kind === 'eldritch_shards') {
            const spinDir = (b.kind === 'astrolabe_sparks' || b.kind === 'eldritch_shards') ? -1.35 : 1.55;
            b.ang += frameDt * spinDir * timeFactor;
            b.rad += frameDt * (b.kind === 'opal_petals' ? 0.48 : 0.58) * timeFactor;
            b.mesh.position.x = b.baseX + Math.cos(b.ang) * b.rad;
            b.mesh.position.z = b.baseZ + Math.sin(b.ang) * b.rad;
            b.mesh.position.y += b.vy * timeFactor;
          } else {
            b.mesh.position.x += b.vx * timeFactor;
            b.mesh.position.y += b.vy * timeFactor;
            b.mesh.position.z += b.vz * timeFactor;
            if (b.kind === 'starcore_flares') b.vy -= 0.0018 * timeFactor;
            else b.vy *= 0.992;
          }
          b.mesh.rotation.x += b.rx * frameDt * timeFactor;
          b.mesh.rotation.y += b.ry * frameDt * timeFactor;
          b.mesh.rotation.z += b.rz * frameDt * timeFactor;
          b.life -= frameDt * (b.isChronoStop ? 0.24 : 0.30);
        } else if (b.isRuneSprite) {
          b.ang += frameDt * 1.35;
          b.mesh.position.x = b.baseX + Math.cos(b.ang) * b.rad;
          b.mesh.position.z = b.baseZ + Math.sin(b.ang) * b.rad;
          b.mesh.position.y += b.vy;
          b.life -= frameDt * 0.28;
          if (b.mesh.material) b.mesh.material.opacity = Math.min(1, b.life * 1.6);
        } else if (b.isFeather) {
          b.mesh.position.x += b.vx + Math.sin(rawSec * 2.8 + b.ph) * 0.012;
          b.mesh.position.y += b.vy;
          b.mesh.position.z += b.vz + Math.cos(rawSec * 2.4 + b.ph) * 0.012;
          b.vx *= 0.992; b.vz *= 0.992;
          if (!b.isRisingPhoenix && b.mesh.position.y < 0.06) { b.mesh.position.y = 0.06; b.vy = 0; b.vx *= 0.85; b.vz *= 0.85; }
          b.mesh.rotation.x += b.rx * frameDt * 0.65;
          b.mesh.rotation.y += b.ry * frameDt * 0.65;
          b.mesh.rotation.z += b.rz * frameDt * 0.65;
          b.life -= frameDt * (b.isRisingPhoenix ? 0.30 : 0.22);
        } else if (b.isAbyssCubes) {
          b.ang -= frameDt * 0.95;
          b.rad += frameDt * 0.24;
          b.mesh.position.x = b.baseX + Math.cos(b.ang) * b.rad;
          b.mesh.position.z = b.baseZ + Math.sin(b.ang) * b.rad;
          b.mesh.position.y += b.vy;
          b.vy *= 0.988;
          b.mesh.rotation.x += b.rx * frameDt * 0.95;
          b.mesh.rotation.y += b.ry * frameDt * 0.95;
          b.mesh.rotation.z += b.rz * frameDt * 0.95;
          b.life -= frameDt * 0.28;
        } else if (b.isScale) {
          b.mesh.position.x += b.vx;
          b.mesh.position.y += b.vy * 0.45;
          b.mesh.position.z += b.vz;
          b.vy -= 0.0014; b.vx *= 0.985; b.vz *= 0.985;
          b.mesh.rotation.x += b.rx * frameDt; b.mesh.rotation.y += b.ry * frameDt;
          b.life -= frameDt * 0.34;
        } else {
          b.mesh.position.x += b.vx; b.mesh.position.y += b.vy; b.mesh.position.z += b.vz;
          b.vy -= 0.0042; b.vx *= 0.985; b.vz *= 0.985;
          if (b.mesh.position.y < 0.05) { b.mesh.position.y = 0.05; b.vy *= -0.38; b.vx *= 0.72; b.vz *= 0.72; }
          b.mesh.rotation.x += b.rx * frameDt * 1.4; b.mesh.rotation.y += b.ry * frameDt * 1.4;
          b.life -= frameDt * 0.42;
        }
        if (b.life <= 0) {
          eng.liveFxGroup.remove(b.mesh);
          if (b.ownedMats) b.ownedMats.forEach(m => m.dispose());
          legend3dBursts.splice(i, 1);
        } else if (b.life < 0.35) {
          b.mesh.scale.multiplyScalar(0.96);
        }
      }

      // Объёмные светящиеся 3D-ленты молний (на каждом кубе + цепные разряды между кубами!)
      if ((liveFx === 'lightning_arcs' || liveFx === 'plasma_arcs') && boltLines.length) {
        boltLines.forEach((bl) => {
          if (rawSec >= bl.nextT) {
            bl.life = 1.0;
            const dA = diceRuntime[bl.dieIdx] || heroDie;
            const ax = dA.mesh.position.x, ay = dA.mesh.position.y, az = dA.mesh.position.z;
            const nPts = bl.pts.length;
            if (bl.pairIdx >= 0 && diceRuntime[bl.pairIdx]) {
              bl.nextT = rawSec + (settled ? (bl.isPlasma ? 0.28 : 0.42) + Math.random() * 0.48 : 0.14 + Math.random() * 0.22);
              const dB = diceRuntime[bl.pairIdx];
              const bx = dB.mesh.position.x, by = dB.mesh.position.y, bz = dB.mesh.position.z;
              for (let s = 0; s < nPts; s++) {
                const t = s / (nPts - 1), j = (s === 0 || s === nPts - 1) ? 0 : dieScale * 0.30;
                bl.pts[s].set(
                  ax + (bx - ax) * t + (Math.random() - 0.5) * j,
                  Math.max(0.08, ay + (by - ay) * t + Math.sin(t * Math.PI) * 0.32 + (Math.random() - 0.5) * j),
                  az + (bz - az) * t + (Math.random() - 0.5) * j
                );
              }
            } else {
              bl.nextT = rawSec + (settled ? (bl.isPlasma ? 0.22 : 0.34) + Math.random() * 0.38 : 0.11 + Math.random() * 0.18);
              const ang1 = Math.random() * Math.PI * 2, ang2 = ang1 + (Math.random() - 0.5) * 2.3;
              const r1 = dieScale * 0.72, r2 = dieScale * (1.28 + Math.random() * 0.72);
              const sx = ax + Math.cos(ang1) * r1, sy = ay + (Math.random() - 0.25) * dieScale * 0.6, sz = az + Math.sin(ang1) * r1;
              const ex = ax + Math.cos(ang2) * r2, ey = Math.random() < 0.55 ? 0.05 : ay + 0.52, ez = az + Math.sin(ang2) * r2;
              for (let s = 0; s < nPts; s++) {
                const t = s / (nPts - 1), j = (s === 0 || s === nPts - 1) ? 0 : dieScale * 0.26;
                bl.pts[s].set(
                  sx + (ex - sx) * t + (Math.random() - 0.5) * j,
                  Math.max(0.04, sy + (ey - sy) * t + (Math.random() - 0.5) * j),
                  sz + (ez - sz) * t + (Math.random() - 0.5) * j
                );
              }
            }
            UPDATE_VOLUMETRIC_BOLT_PTS(THREE, bl.vBolt, bl.pts, dieScale * (bl.isPlasma ? 0.11 : 0.088), eng.camera.position);
          }
          bl.life = Math.max(0, bl.life - frameDt * (bl.isPlasma ? 5.2 : 5.8));
          bl.vBolt.mat.uniforms.uOpacity.value = bl.life;
        });
      }

      // Плавная анимация 4-лучевых кристальных бликов с затуханием sin(life * PI)
      let anyP = false;
      for (let i = 0; i < eng.maxPts; i++) {
        const pt = pData[i];
        if (!pt.active) { eng.pPos[i * 3 + 1] = -50; continue; }
        anyP = true;
        if (pt.mode === 'vortex') {
          const own = diceRuntime[pt.dieIdx] || heroDie;
          pt.ang += 0.088; pt.rad *= 0.992; pt.y += pt.vy;
          pt.x = own.mesh.position.x + Math.cos(pt.ang) * pt.rad;
          pt.z = own.mesh.position.z + Math.sin(pt.ang) * pt.rad;
          pt.life -= 0.014;
        } else if (pt.mode === 'orbit') {
          const own = diceRuntime[pt.dieIdx] || heroDie;
          pt.ang += 0.052;
          pt.x = own.mesh.position.x + Math.cos(pt.ang) * pt.rad;
          pt.z = own.mesh.position.z + Math.sin(pt.ang) * pt.rad;
          pt.y += Math.sin(pt.ang * 2.0 + i) * 0.005;
          pt.life -= 0.011;
        } else if (pt.mode === 'float') {
          pt.x += pt.vx + Math.sin(rawSec * 2.6 + i) * 0.003;
          pt.y += pt.vy;
          pt.z += pt.vz + Math.cos(rawSec * 2.2 + i) * 0.003;
          pt.life -= 0.014;
        } else {
          pt.x += pt.vx; pt.y += pt.vy; pt.z += pt.vz;
          pt.vy -= 0.0032; pt.vx *= 0.982; pt.vz *= 0.982; pt.life -= 0.020;
          if (pt.y < 0.04) { pt.y = 0.04; pt.vy *= -0.30; }
        }
        if (pt.life <= 0) {
          pt.active = false; eng.pPos[i * 3 + 1] = -50;
        } else {
          const fade = Math.sin(Math.min(1, Math.max(0, pt.life)) * Math.PI);
          eng.pPos[i * 3] = pt.x; eng.pPos[i * 3 + 1] = pt.y; eng.pPos[i * 3 + 2] = pt.z;
          eng.pCol[i * 3] = pt.r * fade; eng.pCol[i * 3 + 1] = pt.g * fade; eng.pCol[i * 3 + 2] = pt.b * fade;
        }
      }
      if (anyP) {
        eng.pGeom.attributes.position.needsUpdate = true;
        eng.pGeom.attributes.color.needsUpdate = true;
      }

      // Плавная анимация облачков пара / морозного тумана / морской дымки
      let anyM = false;
      for (let i = 0; i < eng.maxMist; i++) {
        const mp = mData[i];
        if (!mp.active) { eng.mPos[i * 3 + 1] = -50; continue; }
        anyM = true;
        mp.x += mp.vx; mp.y += mp.vy; mp.z += mp.vz;
        mp.vx *= 0.985; mp.vz *= 0.985; mp.vy *= 0.992;
        mp.life -= 0.013;
        if (mp.life <= 0) {
          mp.active = false; eng.mPos[i * 3 + 1] = -50;
        } else {
          const fade = Math.sin(Math.min(1, Math.max(0, mp.life)) * Math.PI) * 0.72;
          eng.mPos[i * 3] = mp.x; eng.mPos[i * 3 + 1] = mp.y; eng.mPos[i * 3 + 2] = mp.z;
          eng.mCol[i * 3] = mp.r * fade; eng.mCol[i * 3 + 1] = mp.g * fade; eng.mCol[i * 3 + 2] = mp.b * fade;
        }
      }
      if (anyM) {
        eng.mGeom.attributes.position.needsUpdate = true;
        eng.mGeom.attributes.color.needsUpdate = true;
      }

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

      // Сбалансированный стихийный свет + вспышка Легендарного приземления + пульс огня/крови!
      legendFlash = Math.max(0, legendFlash - frameDt * 2.2);
      eng.elemPointLight.position.set(hx, hy + 1.85, hz + 0.55);
      let elemInt = prof.element === 'none' ? 0.16 : (rarRank >= 5 ? 0.92 : 0.68);
      if (liveFx === 'blood_pulse' || liveFx === 'blood_droplets') {
        elemInt = 0.40 + bloodBeat * 1.35;
      } else if (liveFx === 'legend_fire') {
        elemInt = 0.82 + 0.34 * Math.sin(rawSec * 8.5) + 0.18 * Math.sin(rawSec * 14.3) + legendFlash * 1.25;
      } else if (liveFx === 'legend_light' || liveFx === 'legend_orbit' || liveFx === 'legend_vortex') {
        elemInt = 0.88 + 0.24 * Math.sin(rawSec * 3.6) + legendFlash * 1.25;
      } else if ((liveFx === 'lightning_arcs' || liveFx === 'plasma_arcs') && boltLines.some(b => b.life > 0.4)) {
        elemInt = 1.25;
      } else if (settled && isNat20) {
        elemInt = 1.35 + Math.sin(afterSec * 6) * 0.25;
      }
      eng.elemPointLight.intensity = elemInt;

      if (!settled && uRaw >= 1) {
        settled = true;
        if (rarRank >= 5) legendFlash = 1.0;
        shake = isNat20 ? 0.24 : (isNat1 ? 0.16 : 0.07 + rarRank * 0.018);
        sim.tracks.forEach((tr, ti) => {
          if (rarRank >= 5) {
            if (ti === heroLegIdx) {
              if (prof.takeoffLift > 0) {
                // Для летающих Легендарок при посадке даём только мягкую искру в точке остановки;
                // сама арена на поле, ударная волна и 3D-перья/руны запустятся строго синхронно с началом полёта в центр!
                spawn3DSparks(tr.endX, tr.endZ, false, false);
              } else {
                spawnVelvetDecal(tr.endX, tr.endZ, isNat20 ? 1.44 : 1.26, true, false, false);
                spawn3DSparks(tr.endX, tr.endZ, true, false);
                spawn3DSparks(tr.endX, tr.endZ, true, false);
                if (prof.mythicBurstKind) {
                  const burst = SPAWN_MYTHIC_3D_BURST(THREE, eng.liveFxGroup, prof.mythicBurstKind, tr.endX, tr.restY, tr.endZ, dieScale);
                  burst.forEach(b => legend3dBursts.push(b));
                } else if (prof.legendBurstKind) {
                  const burst = SPAWN_LEGEND_3D_BURST(THREE, eng.liveFxGroup, prof.legendBurstKind, tr.endX, tr.restY, tr.endZ, dieScale);
                  burst.forEach(b => legend3dBursts.push(b));
                }
              }
            } else if (!diceRuntime[ti] || !diceRuntime[ti].dimmed) {
              // Остальные Легендарные кубы при множественном броске: лёгкое аккуратное свечение на бархате!
              spawnVelvetDecal(tr.endX, tr.endZ, 0.72, true, true);
              spawn3DSparks(tr.endX, tr.endZ, false, false);
            }
          } else {
            spawnVelvetDecal(tr.endX, tr.endZ, isNat20 ? 1.56 : 1.24, true, false);
            spawn3DSparks(tr.endX, tr.endZ, true, false);
          }
        });
        PLAY_DICE_SFX(isNat20 ? 'nat20' : (isNat1 ? 'nat1' : 'settle'), prof.sfxMat, rar, 1);
        showResultBanner();
        // Откладываем пересборку HTML-лотка, чтобы DOM-обновление не давало микрофриз ровно в кадре посадки!
        setTimeout(RENDER_DICE_TRAY_IF_OPEN, 350);
      }

      // Умное обновление карты теней: каждый кадр в движении, затем 1 финальный кадр (или каждый 3-й при плавном парении)!
      frameCounter++;
      if (!settled || (prof.takeoffLift > 0 && heroGlideK < 0.995)) {
        eng.renderer.shadowMap.needsUpdate = true;
        finalShadowBaked = false;
      } else if (prof.takeoffLift > 0) {
        if ((frameCounter % 3) === 0) eng.renderer.shadowMap.needsUpdate = true;
      } else if (!finalShadowBaked) {
        eng.renderer.shadowMap.needsUpdate = true;
        finalShadowBaked = true;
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

      <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:7px 10px; margin-bottom:9px; display:flex; flex-direction:column; gap:6px;">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
          <small style="color:var(--ui-muted,#aaa);">Сила броска:</small>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button class="btn-small ${(st.throwPower || 'normal') === 'light' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('light')">🪶 Лёгкий</button>
            <button class="btn-small ${(st.throwPower || 'normal') === 'normal' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('normal')">🎲 Обычный</button>
            <button class="btn-small ${(st.throwPower || 'normal') === 'strong' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('strong')">💥 Сильный</button>
          </div>
        </div>
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; padding-top:5px; border-top:1px solid rgba(255,255,255,0.06);">
          <small style="color:var(--ui-muted,#aaa);" title="Сохраняется отдельно для этого устройства (ПК / телефон)">Свет 3D-стола:</small>
          <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button class="btn-small ${(st.lightPreset || 'standard') === 'soft' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_LIGHT_PRESET('soft')">🌙 Мягкий</button>
            <button class="btn-small ${(st.lightPreset || 'standard') === 'standard' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_LIGHT_PRESET('standard')">☀️ Стандарт</button>
            <button class="btn-small ${(st.lightPreset || 'standard') === 'bright' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_LIGHT_PRESET('bright')">✨ Яркий</button>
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
      }, 120);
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

  let gmObsTimer = 0;
  const obs = new MutationObserver(() => {
    if (gmObsTimer) return;
    gmObsTimer = setTimeout(() => { gmObsTimer = 0; INJECT_DICE_BUTTONS(); }, 220);
  });

  const startWatch = () => {
    INJECT_DICE_BUTTONS();
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
    // 0 мс фриз на F5: WebGL и текстуры НЕ создаются при загрузке сайта — только по запросу при открытии лотка или броске!
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startWatch);
  else startWatch();
})();
