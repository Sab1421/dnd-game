// ================================================================
// 🎲 AAA 3D-КУБИКИ D&D НА WEBGL (THREE.JS) — ЭТАП 4 (dice_fx.js v7.5 — 1-в-1 палитры .webp + 9 Rare хрусталь/лёд/стимпанк + сила броска + 0 мс смена скинов)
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
  try {
    const sp = localStorage.getItem('dnd_dice_throw_power_v1');
    if (['light', 'normal', 'strong'].includes(sp)) savedThrowPower = sp;
  } catch (e) {}

  window._diceState = {
    sides: 20,
    count: 1,
    mod: 0,
    mode: 'normal',
    throwPower: savedThrowPower,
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

    // === 9 СКИНОВ COMMON (ТОЧНЫЕ ПАЛИТРЫ ИЗ .WEBP АРТОВ) ===
    if (id === 'dc_com_stone') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Треснувший гранит (матовый камень)', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#372d23', faceAccent: '#706659', edgeHex: '#b1a99b', inkHex: '#f5efe6',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.06, roughness: 0.90, clearcoat: 0.04,
        pattern: 'cracked_stone', fontStyle: 'serif', particleCol: '#b1a99b', secondCol: '#706659'
      };
    }
    if (id === 'dc_com_wood') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪵 Выдержанный старый дуб', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#2b1c10', faceAccent: '#6f553f', edgeHex: '#b09274', inkHex: '#fdf3dc',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.05, roughness: 0.66, clearcoat: 0.16,
        pattern: 'old_oak', fontStyle: 'serif', particleCol: '#b09274', secondCol: '#6f553f'
      };
    }
    if (id === 'dc_com_iron') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '⚒️ Кованое ржавое железо', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#31251e', faceAccent: '#716055', edgeHex: '#bfb7b1', inkHex: '#f1ede8',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.78, roughness: 0.54, clearcoat: 0.08,
        pattern: 'rusted_iron', fontStyle: 'gothic', particleCol: '#80563f', secondCol: '#8e847c'
      };
    }
    if (id === 'dc_com_bone') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Состаренная резная кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#836c50', faceAccent: '#ceb997', edgeHex: '#e5d4b7', inkHex: '#3d2814',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.04, roughness: 0.48, clearcoat: 0.26,
        pattern: 'carved_bone', fontStyle: 'serif', particleCol: '#e5d4b7', secondCol: '#aa9373'
      };
    }
    if (id === 'dc_com_wood_cube') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪵 Дубовый куб с окантовкой', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#362212', faceAccent: '#825e3e', edgeHex: '#bd976c', inkHex: '#fff6e0',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.08, roughness: 0.60, clearcoat: 0.20,
        pattern: 'oak_timber', fontStyle: 'serif', particleCol: '#bd976c', secondCol: '#825e3e'
      };
    }
    if (id === 'dc_com_slate') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Слоистый тёмный сланец', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#302b26', faceAccent: '#756e67', edgeHex: '#d4d1cb', inkHex: '#f5f3ef',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.12, roughness: 0.76, clearcoat: 0.10,
        pattern: 'layered_slate', fontStyle: 'serif', particleCol: '#908b86', secondCol: '#756e67'
      };
    }
    if (id === 'dc_com_terracotta') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🏺 Обожжённая терракотовая глина', sfxMat: 'stone', matWeight: 'medium',
        baseHex: '#4a291a', faceAccent: '#8b6048', edgeHex: '#ce9b77', inkHex: '#fff3e2',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.03, roughness: 0.86, clearcoat: 0.05,
        pattern: 'terracotta_clay', fontStyle: 'serif', particleCol: '#ce9b77', secondCol: '#b98461'
      };
    }
    if (id === 'dc_com_ivory') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Полированная слоновая кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#82694b', faceAccent: '#d7c3a0', edgeHex: '#eadbbc', inkHex: '#3c2712',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.06, roughness: 0.24, clearcoat: 0.68,
        pattern: 'polished_ivory', fontStyle: 'serif', particleCol: '#eadbbc', secondCol: '#a6906e'
      };
    }
    if (id === 'dc_com_rustrock') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🥉 Медный самородок в породе', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#3a241a', faceAccent: '#815944', edgeHex: '#dfaf90', inkHex: '#fff1e0',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.56, roughness: 0.60, clearcoat: 0.14,
        pattern: 'copper_ore', fontStyle: 'rune', particleCol: '#dfaf90', secondCol: '#aa7a5f'
      };
    }

    // === 9 СКИНОВ UNCOMMON (ТОЧНЫЕ ПАЛИТРЫ ИЗ .WEBP АРТОВ) ===
    if (id === 'dc_unc_jade') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '🌿 Лесной нефрит в античной бронзе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#21271d', faceAccent: '#55604b', edgeHex: '#cbac8c', inkHex: '#f4e6d0',
        emissiveHex: '#8b8166', emissiveInt: 0.10, metalness: 0.16, roughness: 0.18, clearcoat: 0.92,
        pattern: 'imperial_jade', fontStyle: 'serif', particleCol: '#8b8166', secondCol: '#cbac8c'
      };
    }
    if (id === 'dc_unc_copper') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪙 Античная патинированная медь', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#342e1c', faceAccent: '#696952', edgeHex: '#b9af8f', inkHex: '#f5f0dc',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.80, roughness: 0.40, clearcoat: 0.22,
        pattern: 'patina_copper', fontStyle: 'serif', particleCol: '#898f72', secondCol: '#b9af8f'
      };
    }
    if (id === 'dc_unc_obsidian') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🌑 Чёрный обсидиан с бронзовой гранью', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#131213', faceAccent: '#3a383a', edgeHex: '#a9958c', inkHex: '#f5ebe4',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.24, roughness: 0.08, clearcoat: 1.0,
        pattern: 'volcanic_obsidian', fontStyle: 'gothic', particleCol: '#a9958c', secondCol: '#5f5959'
      };
    }
    if (id === 'dc_unc_leather') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🥾 Прошитая седельная кожа и рог', sfxMat: 'wood', matWeight: 'light',
        baseHex: '#352116', faceAccent: '#6f4f3c', edgeHex: '#c6a686', inkHex: '#f5ebd8',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.05, roughness: 0.72, clearcoat: 0.16,
        pattern: 'stitched_leather', fontStyle: 'serif', particleCol: '#c6a686', secondCol: '#8e6b55'
      };
    }
    if (id === 'dc_unc_patina_cube') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🌿 Куб зелёной патины на меди', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#393e2c', faceAccent: '#547258', edgeHex: '#c1b997', inkHex: '#fef7dc',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.64, roughness: 0.50, clearcoat: 0.16,
        pattern: 'heavy_patina', fontStyle: 'serif', particleCol: '#799e7f', secondCol: '#c1b997'
      };
    }
    if (id === 'dc_unc_slate_bronze') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🪨 Тёмный сланец в бронзовой оправе', sfxMat: 'stone', matWeight: 'heavy',
        baseHex: '#1d1b19', faceAccent: '#4c4948', edgeHex: '#bfad9c', inkHex: '#f7ead6',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.36, roughness: 0.58, clearcoat: 0.18,
        pattern: 'slate_bronze', fontStyle: 'gothic', particleCol: '#bfad9c', secondCol: '#87715f'
      };
    }
    if (id === 'dc_unc_bone_rune') {
      return {
        element: 'none', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '🦴 Руническая резная кость', sfxMat: 'wood', matWeight: 'medium',
        baseHex: '#7e634b', faceAccent: '#d3b697', edgeHex: '#e7d6b8', inkHex: '#382012',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.05, roughness: 0.46, clearcoat: 0.28,
        pattern: 'rune_bone', fontStyle: 'rune', particleCol: '#e7d6b8', secondCol: '#ac8d71'
      };
    }
    if (id === 'dc_unc_brass') {
      return {
        element: 'metal', inspectFx: 'none', impactDecal: 'dust',
        elemTitle: '⚙️ Шлифованная старинная латунь', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#36250d', faceAccent: '#977a4f', edgeHex: '#e1c996', inkHex: '#241707',
        emissiveHex: '#000000', emissiveInt: 0, metalness: 0.90, roughness: 0.26, clearcoat: 0.36,
        pattern: 'aged_brass', fontStyle: 'steampunk', particleCol: '#e1c996', secondCol: '#c3a36a'
      };
    }
    if (id === 'dc_unc_teal_jade') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '🌿 Узорчатый изумрудный малахит', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#0f2926', faceAccent: '#456962', edgeHex: '#98beaf', inkHex: '#f0fdf4',
        emissiveHex: '#355f54', emissiveInt: 0.14, metalness: 0.14, roughness: 0.14, clearcoat: 0.96,
        pattern: 'banded_malachite', fontStyle: 'serif', particleCol: '#648c82', secondCol: '#98beaf'
      };
    }

    // === 9 СКИНОВ RARE — ЭТАП 4: ХРУСТАЛЬ, ЛЁД, ФИЛИГРАНЬ И СТИМПАНК (ТОЧНО ПО .WEBP!) ===
    if (id === 'dc_rar_sapphire') {
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '💎 Сапфировый кристалл в серебряной филиграни', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#1f3259', faceAccent: '#5b7a9f', edgeHex: '#c0dfec', inkHex: '#ffffff',
        emissiveHex: '#4373a9', emissiveInt: 0.34, metalness: 0.16, roughness: 0.10, clearcoat: 1.0,
        crystalCore: '#38bdf8', pattern: 'sapphire_filigree', fontStyle: 'serif', particleCol: '#8aa9c0', secondCol: '#c0dfec'
      };
    }
    if (id === 'dc_rar_ice') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime',
        elemTitle: '❄️ Прозрачный ледниковый кристалл', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#457b99', faceAccent: '#84b6cd', edgeHex: '#c6eaf5', inkHex: '#ffffff',
        emissiveHex: '#689db7', emissiveInt: 0.38, metalness: 0.10, roughness: 0.12, clearcoat: 1.0,
        crystalCore: '#bae6fd', pattern: 'glacial_ice', fontStyle: 'serif', particleCol: '#a8d2e3', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_rar_clockwork') {
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint',
        elemTitle: '⚙️ Паровой механизм из полированной латуни', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#34200e', faceAccent: '#7a5f42', edgeHex: '#d8ba8e', inkHex: '#fff7e0',
        emissiveHex: '#a88964', emissiveInt: 0.12, metalness: 0.88, roughness: 0.24, clearcoat: 0.38,
        pattern: 'clockwork_gears', fontStyle: 'steampunk', particleCol: '#d8ba8e', secondCol: '#a88964'
      };
    }
    if (id === 'dc_rar_seaglass') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'crystal_ring',
        elemTitle: '🌊 Матовое аквамариновое морское стекло', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#306a76', faceAccent: '#66abae', edgeHex: '#c5e8e9', inkHex: '#ffffff',
        emissiveHex: '#498a92', emissiveInt: 0.30, metalness: 0.08, roughness: 0.34, clearcoat: 0.72,
        crystalCore: '#5eead4', pattern: 'frosted_seaglass', fontStyle: 'serif', particleCol: '#8ac9ca', secondCol: '#c5e8e9'
      };
    }
    if (id === 'dc_rar_frost_rune') {
      return {
        element: 'ice', inspectFx: 'frost_crystals', impactDecal: 'frost_rime',
        elemTitle: '❄️ Светлый лёд со светящимися северными рунами', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#437791', faceAccent: '#86bcd2', edgeHex: '#cfeff6', inkHex: '#ffffff',
        emissiveHex: '#7dd3fc', emissiveInt: 0.44, metalness: 0.12, roughness: 0.14, clearcoat: 0.98,
        crystalCore: '#e0f2fe', pattern: 'frost_runes', fontStyle: 'rune', particleCol: '#aad9e8', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_rar_steampunk_cube') {
      return {
        element: 'metal', inspectFx: 'chrono_clock', impactDecal: 'gear_imprint',
        elemTitle: '⚙️ Латунный куб стимпанка с эфирным ядром', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: '#353419', faceAccent: '#5e5736', edgeHex: '#d2bc8a', inkHex: '#fef9d8',
        emissiveHex: '#4e8a62', emissiveInt: 0.42, metalness: 0.84, roughness: 0.28, clearcoat: 0.34,
        crystalCore: '#4e8a62', pattern: 'steampunk_aether', fontStyle: 'steampunk', particleCol: '#4e8a62', secondCol: '#d2bc8a'
      };
    }
    if (id === 'dc_rar_amethyst_cryst') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🔮 Огранённый кристалл аметиста', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#3d2758', faceAccent: '#8965a4', edgeHex: '#dfd1e8', inkHex: '#ffffff',
        emissiveHex: '#8965a4', emissiveInt: 0.36, metalness: 0.14, roughness: 0.10, clearcoat: 1.0,
        crystalCore: '#c084fc', pattern: 'amethyst_facets', fontStyle: 'astral', particleCol: '#b19ac3', secondCol: '#dfd1e8'
      };
    }
    if (id === 'dc_rar_aqua_filigree') {
      return {
        element: 'ice', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🌊 Аквамариновый кристалл с белой филигранью', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#3a5a61', faceAccent: '#7ba5aa', edgeHex: '#d8e7e8', inkHex: '#ffffff',
        emissiveHex: '#577e85', emissiveInt: 0.32, metalness: 0.16, roughness: 0.12, clearcoat: 0.96,
        crystalCore: '#67e8f9', pattern: 'aqua_filigree', fontStyle: 'serif', particleCol: '#a5c9cc', secondCol: '#d8e7e8'
      };
    }
    if (id === 'dc_rar_midnight_saph') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🌌 Полуночный сапфир в серебряной оправе', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#272d3b', faceAccent: '#697283', edgeHex: '#cacfdb', inkHex: '#f8fafc',
        emissiveHex: '#474f5d', emissiveInt: 0.26, metalness: 0.26, roughness: 0.10, clearcoat: 1.0,
        crystalCore: '#60a5fa', pattern: 'midnight_sapphire', fontStyle: 'astral', particleCol: '#969ca9', secondCol: '#cacfdb'
      };
    }

    // === 9 СКИНОВ EPIC (ВЫРОВНЕНЫ ПО .WEBP — ГЛУБОКАЯ ПРОКАЧКА НА ЭТАПЕ 5) ===
    if (id === 'dc_epi_amethyst') {
      return {
        element: 'cosmic', inspectFx: 'gem_shimmer', impactDecal: 'crystal_ring',
        elemTitle: '🔮 Тайный аметист в розовом золоте', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#5b314f', faceAccent: '#b063cc', edgeHex: '#eeb3d9', inkHex: '#ffffff',
        emissiveHex: '#b063cc', emissiveInt: 0.48, metalness: 0.24, roughness: 0.12, clearcoat: 0.98,
        crystalCore: '#d946ef', pattern: 'amethyst_facets', fontStyle: 'astral', particleCol: '#eeb3d9', secondCol: '#b063cc'
      };
    }
    if (id === 'dc_epi_storm') {
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'lightning_burn',
        elemTitle: '⚡ Грозовая молния и стальные тучи', sfxMat: 'storm', matWeight: 'medium',
        baseHex: '#2c3d54', faceAccent: '#5c7d9b', edgeHex: '#c0dfef', inkHex: '#f0f9ff',
        emissiveHex: '#86a8c3', emissiveInt: 0.52, metalness: 0.42, roughness: 0.20, clearcoat: 0.72,
        pattern: 'cracks_bolt', fontStyle: 'rune', particleCol: '#c0dfef', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_epi_lightning') {
      return {
        element: 'storm', inspectFx: 'storm_bolts', impactDecal: 'lightning_burn',
        elemTitle: '⚡ Сфера шторма и лазурные разряды', sfxMat: 'storm', matWeight: 'medium',
        baseHex: '#335363', faceAccent: '#5d90a7', edgeHex: '#c0eff6', inkHex: '#ffffff',
        emissiveHex: '#87c1d0', emissiveInt: 0.56, metalness: 0.35, roughness: 0.16, clearcoat: 0.85,
        pattern: 'cracks_bolt', fontStyle: 'rune', particleCol: '#c0eff6', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_epi_void') {
      return {
        element: 'void', inspectFx: 'singularity_rift', impactDecal: 'void_vortex',
        elemTitle: '🌀 Некротическая Бездна', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#202234', faceAccent: '#58507a', edgeHex: '#97aeba', inkHex: '#e2f1f8',
        emissiveHex: '#65898a', emissiveInt: 0.50, metalness: 0.30, roughness: 0.22, clearcoat: 0.65,
        pattern: 'cracks_void', fontStyle: 'rune', particleCol: '#97aeba', secondCol: '#a855f7'
      };
    }
    if (id === 'dc_epi_bramble' || id === 'dc_epi_forest_rune') {
      const isRune = id === 'dc_epi_forest_rune';
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: isRune ? '🌲 Лесной рунный камень' : '🌿 Живой терновник', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: isRune ? '#2a4121' : '#294a26', faceAccent: isRune ? '#628e4f' : '#5b9759',
        edgeHex: isRune ? '#dde287' : '#c1e5a4', inkHex: '#f7fee7',
        emissiveHex: isRune ? '#8db669' : '#8dbe73', emissiveInt: 0.42, metalness: 0.16, roughness: 0.28, clearcoat: 0.55,
        pattern: 'rune_ring', fontStyle: 'rune', particleCol: isRune ? '#dde287' : '#c1e5a4', secondCol: '#86efac'
      };
    }
    if (id === 'dc_epi_necrotic') {
      return {
        element: 'nature', inspectFx: 'nature_spores', impactDecal: 'nature_vines',
        elemTitle: '💀 Проклятый некротический изумруд', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#191e27', faceAccent: '#526067', edgeHex: '#7aba8f', inkHex: '#ecfdf5',
        emissiveHex: '#7aba8f', emissiveInt: 0.52, metalness: 0.24, roughness: 0.22, clearcoat: 0.72,
        pattern: 'cracks_void', fontStyle: 'gothic', particleCol: '#7aba8f', secondCol: '#866da8'
      };
    }
    if (id === 'dc_epi_blood_ruby') {
      return {
        element: 'blood', inspectFx: 'blood_pulse', impactDecal: 'blood_rune',
        elemTitle: '🩸 Кровавый рубин в античном золоте', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#481a12', faceAccent: '#882026', edgeHex: '#dcb18f', inkHex: '#fff5eb',
        emissiveHex: '#b53a32', emissiveInt: 0.46, metalness: 0.26, roughness: 0.12, clearcoat: 0.96,
        crystalCore: '#ef4444', pattern: 'amethyst_facets', fontStyle: 'gothic', particleCol: '#ef4444', secondCol: '#dcb18f'
      };
    }
    if (id === 'dc_epi_starlight') {
      return {
        element: 'cosmic', inspectFx: 'star_constellation', impactDecal: 'star_constellation',
        elemTitle: '✨ Звёздное сияние', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: '#3f4c7a', faceAccent: '#718db6', edgeHex: '#cae7f7', inkHex: '#ffffff',
        emissiveHex: '#99b7d8', emissiveInt: 0.48, metalness: 0.34, roughness: 0.16, clearcoat: 0.88,
        pattern: 'stars', fontStyle: 'astral', particleCol: '#cae7f7', secondCol: '#fef08a'
      };
    }

    // === 9 СКИНОВ LEGENDARY (ТОЧНЫЕ ПАЛИТРЫ ИЗ .WEBP — 3D-ЭФФЕКТЫ НА ЭТАПАХ 6–7) ===
    if (id === 'dc_leg_hellfire' || id === 'dc_leg_demon_cube') {
      const isDemon = id === 'dc_leg_demon_cube';
      return {
        element: 'hellfire', inspectFx: 'pentagram_fire', impactDecal: 'pentagram_fire',
        elemTitle: '🔥 Адское пламя и огненная пентаграмма', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: isDemon ? '#3d1f1a' : '#321918', faceAccent: isDemon ? '#69362e' : '#56251e',
        edgeHex: isDemon ? '#ee9e4e' : '#e19c71', inkHex: '#fef08a',
        emissiveHex: isDemon ? '#b7492a' : '#ea580c', emissiveInt: 0.72, metalness: 0.46, roughness: 0.34, clearcoat: 0.26,
        pattern: 'cracks_fire', fontStyle: 'gothic', particleCol: '#ee9e4e', secondCol: '#ef4444'
      };
    }
    if (id === 'dc_leg_dragon_magma' || id === 'dc_leg_dwarven' || id === 'dc_leg_forge_rune') {
      return {
        element: 'fire', inspectFx: 'magma_forge', impactDecal: 'lava_scorch',
        elemTitle: '🌋 Раскалённая магма и жар кузницы', sfxMat: 'fire', matWeight: 'heavy',
        baseHex: '#4e2810', faceAccent: '#9a5a36', edgeHex: '#f1cf8a', inkHex: '#fff9db',
        emissiveHex: '#c98449', emissiveInt: 0.62, metalness: 0.56, roughness: 0.32, clearcoat: 0.24,
        pattern: 'cracks_fire', fontStyle: 'rune', particleCol: '#efc279', secondCol: '#f97316'
      };
    }
    if (id === 'dc_leg_seraph') {
      return {
        element: 'seraph', inspectFx: 'seraph_wings', impactDecal: 'wings_gold',
        elemTitle: '🕊️ Золотые крылья Серафима и небесный свет', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#81582f', faceAccent: '#d8aa57', edgeHex: '#fcf1b2', inkHex: '#ffffff',
        emissiveHex: '#eecc7a', emissiveInt: 0.46, metalness: 0.84, roughness: 0.16, clearcoat: 0.88,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#fcf1b2', secondCol: '#ffffff'
      };
    }
    if (id === 'dc_leg_phoenix') {
      return {
        element: 'phoenix', inspectFx: 'phoenix_wings', impactDecal: 'wings_fire',
        elemTitle: '🔥 Крылья Феникса и перья огня', sfxMat: 'fire', matWeight: 'medium',
        baseHex: '#62291b', faceAccent: '#bd593c', edgeHex: '#f6d383', inkHex: '#fffbeb',
        emissiveHex: '#de995c', emissiveInt: 0.62, metalness: 0.58, roughness: 0.22, clearcoat: 0.68,
        pattern: 'ornate_gold', fontStyle: 'serif', particleCol: '#f6d383', secondCol: '#fb923c'
      };
    }
    if (id === 'dc_leg_solar') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare',
        elemTitle: '☀️ Ангельский солнечный свет', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#93642e', faceAccent: '#e7a951', edgeHex: '#fceda3', inkHex: '#ffffff',
        emissiveHex: '#f5d272', emissiveInt: 0.54, metalness: 0.78, roughness: 0.16, clearcoat: 0.90,
        pattern: 'stars', fontStyle: 'serif', particleCol: '#fceda3', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_leg_emerald_dragon') {
      return {
        element: 'jade_dragon', inspectFx: 'jade_dragon', impactDecal: 'jade_vortex',
        elemTitle: '🐉 Изумрудный вихрь Нефритового Дракона', sfxMat: 'crystal', matWeight: 'heavy',
        baseHex: '#29494e', faceAccent: '#41898d', edgeHex: '#e0e2bd', inkHex: '#fefce8',
        emissiveHex: '#41898d', emissiveInt: 0.44, metalness: 0.30, roughness: 0.18, clearcoat: 0.92,
        pattern: 'scales', fontStyle: 'rune', particleCol: '#9fb29b', secondCol: '#e0e2bd'
      };
    }

    // === 10 СКИНОВ MYTHIC (ТОЧНЫЕ ПАЛИТРЫ ИЗ .WEBP — ШЕЙДЕРЫ НА ЭТАПАХ 8–9) ===
    if (id === 'dc_myt_celestial_halo' || id === 'dc_myt_starcore') {
      return {
        element: 'solar', inspectFx: 'solar_halo', impactDecal: 'solar_flare',
        elemTitle: '☀️ Божественное сияние и солнечный нимб', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#776748', faceAccent: '#d7bc83', edgeHex: '#fcf5ce', inkHex: '#ffffff',
        emissiveHex: '#eedba4', emissiveInt: 0.56, metalness: 0.80, roughness: 0.14, clearcoat: 0.94,
        pattern: 'stars', fontStyle: 'serif', particleCol: '#fcf5ce', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_star_prism') {
      return {
        element: 'starprism', inspectFx: 'star_constellation', impactDecal: 'star_prism',
        elemTitle: '✦ Звёздная призма и небесные созвездия', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#34395c', faceAccent: '#7077ad', edgeHex: '#d7d9f1', inkHex: '#ffffff',
        emissiveHex: '#a6a8d2', emissiveInt: 0.56, metalness: 0.36, roughness: 0.10, clearcoat: 1.0, iridescence: 0.85,
        crystalCore: '#7dd3fc', pattern: 'stars', fontStyle: 'astral', particleCol: '#d7d9f1', secondCol: '#fef08a'
      };
    }
    if (id === 'dc_myt_astral_orbit' || id === 'dc_myt_nebula') {
      const isNeb = id === 'dc_myt_nebula';
      return {
        element: 'cosmic', inspectFx: 'astral_nebula', impactDecal: 'star_constellation',
        elemTitle: '🌌 Астральная туманность и падающие звёзды', sfxMat: 'arcane', matWeight: 'medium',
        baseHex: isNeb ? '#292c57' : '#3a3859', faceAccent: isNeb ? '#6068a2' : '#897c8c',
        edgeHex: isNeb ? '#ccc8e9' : '#e6d9ce', inkHex: '#fef9c3',
        emissiveHex: isNeb ? '#8c91c2' : '#b7a7ac', emissiveInt: 0.54, metalness: 0.42, roughness: 0.14, clearcoat: 0.96, iridescence: 0.55,
        pattern: 'stars', fontStyle: 'astral', particleCol: glow, secondCol: '#e0f2fe'
      };
    }
    if (id === 'dc_myt_chrono' || id === 'dc_myt_astrolabe') {
      const isAst = id === 'dc_myt_astrolabe';
      return {
        element: 'chrono', inspectFx: 'chrono_clock', impactDecal: 'chrono_dial',
        elemTitle: '⏳ Потоки времени и рунический циферблат', sfxMat: 'metal', matWeight: 'heavy',
        baseHex: isAst ? '#3d3629' : '#374252', faceAccent: isAst ? '#7a6a52' : '#758e9e',
        edgeHex: isAst ? '#e6d1a5' : '#d4e3e0', inkHex: '#fef9e7',
        emissiveHex: isAst ? '#af9b79' : '#a6b7b8', emissiveInt: 0.46, metalness: 0.80, roughness: 0.18, clearcoat: 0.72,
        pattern: 'clockwork_gears', fontStyle: 'steampunk', particleCol: isAst ? '#e6d1a5' : '#7dd3fc', secondCol: '#fbbf24'
      };
    }
    if (id === 'dc_myt_void_cube' || id === 'dc_myt_eldritch') {
      const isEld = id === 'dc_myt_eldritch';
      return {
        element: 'singularity', inspectFx: 'singularity_rift', impactDecal: 'void_vortex',
        elemTitle: '🌀 Гравитационная воронка и разлом Бездны', sfxMat: 'arcane', matWeight: 'heavy',
        baseHex: isEld ? '#3c2e62' : '#21213e', faceAccent: isEld ? '#8378c1' : '#554f8b',
        edgeHex: isEld ? '#d8def6' : '#c0bbe7', inkHex: '#f5f3ff',
        emissiveHex: isEld ? '#a6acdd' : '#7e79b6', emissiveInt: 0.64, metalness: 0.40, roughness: 0.15, clearcoat: 0.92,
        pattern: 'cracks_void', fontStyle: 'rune', particleCol: '#c084fc', secondCol: '#d8def6'
      };
    }
    if (id === 'dc_myt_rainbow_opal') {
      return {
        element: 'opal', inspectFx: 'rainbow_prism', impactDecal: 'opal_burst',
        elemTitle: '🌈 Переливы радужного опала и призмы', sfxMat: 'crystal', matWeight: 'medium',
        baseHex: '#4b525f', faceAccent: '#b59bc8', edgeHex: '#ded7df', inkHex: '#ffffff',
        emissiveHex: '#83c3bf', emissiveInt: 0.42, metalness: 0.28, roughness: 0.08, clearcoat: 1.0, iridescence: 1.0,
        crystalCore: '#f472b6', pattern: 'opal', fontStyle: 'astral', particleCol: '#b59bc8', secondCol: '#83c3bf', prism: true
      };
    }

    return {
      element: 'none', inspectFx: 'none', impactDecal: 'dust',
      elemTitle: '🪨 Резной камень', sfxMat: 'stone', matWeight: 'heavy',
      baseHex: '#372d23', faceAccent: '#706659', edgeHex: glow, inkHex: '#f1f5f9',
      emissiveHex: '#000000', emissiveInt: 0, metalness: 0.1, roughness: 0.82, clearcoat: 0.05,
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
      0.88, { cols: 2, rows: 2, w: 512, h: 512 }
    );
    const d6 = DEFINE_POLY_DATA('d6',
      [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[4, 5, 6, 7], [0, 3, 2, 1], [0, 1, 5, 4], [2, 3, 7, 6], [0, 4, 7, 3], [1, 2, 6, 5]],
      0.855, { cols: 3, rows: 2, w: 768, h: 512 }
    );
    const d8 = DEFINE_POLY_DATA('d8',
      [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]],
      [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]],
      0.88, { cols: 4, rows: 2, w: 1024, h: 512 }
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
    const d10 = DEFINE_POLY_DATA('d10', v10, f10, 0.88, { cols: 4, rows: 3, w: 1024, h: 768 });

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
    const d20 = DEFINE_POLY_DATA('d20', v20Raw, f20Raw, 0.885, { cols: 5, rows: 4, w: 1024, h: 1024 });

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
    const d12 = DEFINE_POLY_DATA('d12', v12Raw, f12Raw, 0.885, { cols: 4, rows: 3, w: 1024, h: 768 });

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
    // Вспомогательные карты (bump / rough / emissive) в 0.5× масштабе: в 4× быстрее генерация и загрузка в GPU!
    const auxScale = 0.5;
    const AW = Math.max(256, Math.round(W * auxScale));
    const AH = Math.max(256, Math.round(H * auxScale));

    const cMap = document.createElement('canvas'); cMap.width = W; cMap.height = H;
    const cm = cMap.getContext('2d');
    const cBump = document.createElement('canvas'); cBump.width = AW; cBump.height = AH;
    const cb = cBump.getContext('2d'); cb.scale(auxScale, auxScale);
    const cRough = document.createElement('canvas'); cRough.width = AW; cRough.height = AH;
    const cr = cRough.getContext('2d'); cr.scale(auxScale, auxScale);
    const cEm = document.createElement('canvas'); cEm.width = AW; cEm.height = AH;
    const ce = cEm.getContext('2d'); ce.scale(auxScale, auxScale);

    const baseRoughByte = Math.round(Math.max(0.06, Math.min(0.98, prof.roughness ?? 0.5)) * 255);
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

    // Хелпер: рисует зубчатую латунную шестерёнку (для стимпанка и часовых кубов)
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
      traceG(cm); cm.strokeStyle = colHex; cm.lineWidth = 2.0; cm.stroke();
      cm.beginPath(); cm.arc(gx, gy, rHole, 0, Math.PI * 2); cm.stroke();
      for (let s = 0; s < 4; s++) {
        const sa = (Math.PI * s) / 2;
        cm.beginPath();
        cm.moveTo(gx + Math.cos(sa) * rHole, gy + Math.sin(sa) * rHole);
        cm.lineTo(gx + Math.cos(sa) * rIn, gy + Math.sin(sa) * rIn);
        cm.stroke();
      }
      traceG(cb); cb.strokeStyle = bumpVal; cb.lineWidth = 2.6; cb.stroke();
      if (emCol) { traceG(ce); ce.strokeStyle = emCol; ce.lineWidth = 1.6; ce.stroke(); }
    };

    // Хелпер: внутренние кристальные грани (эффект огранки самоцвета / льда!)
    const drawCrystalFacets = (cx, cy, rad, cLight, cDark, emHex) => {
      const nSub = 6;
      const ox = cx + (srnd() - 0.5) * rad * 0.25, oy = cy + (srnd() - 0.5) * rad * 0.25;
      for (let k = 0; k < nSub; k++) {
        const a0 = (Math.PI * 2 * k) / nSub + srnd() * 0.22;
        const a1 = (Math.PI * 2 * (k + 1)) / nSub + srnd() * 0.22;
        cm.fillStyle = (k % 2 === 0) ? cLight : cDark;
        cm.beginPath();
        cm.moveTo(ox, oy);
        cm.lineTo(cx + Math.cos(a0) * rad * 1.05, cy + Math.sin(a0) * rad * 1.05);
        cm.lineTo(cx + Math.cos(a1) * rad * 1.05, cy + Math.sin(a1) * rad * 1.05);
        cm.closePath(); cm.fill();
        cm.strokeStyle = 'rgba(255,255,255,0.16)'; cm.lineWidth = 1.1; cm.stroke();
        cb.strokeStyle = 'rgba(215,215,215,0.28)'; cb.lineWidth = 1.4;
        cb.beginPath(); cb.moveTo(ox, oy); cb.lineTo(cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad); cb.stroke();
      }
      if (emHex) {
        const eg = ce.createRadialGradient(ox, oy, 2, cx, cy, rad * 0.78);
        eg.addColorStop(0, HEX_RGBA(emHex, 0.72));
        eg.addColorStop(0.55, HEX_RGBA(emHex, 0.25));
        eg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = eg; ce.beginPath(); ce.arc(cx, cy, rad * 0.82, 0, Math.PI * 2); ce.fill();
      }
    };

    // Хелпер: ажурная ювелирная филигрань по углам (для сапфира и аквамарина)
    const drawCornerFiligree = (cx, cy, poly, colHex) => {
      poly.forEach((p, idx) => {
        const pPrev = poly[(idx + poly.length - 1) % poly.length];
        const pNext = poly[(idx + 1) % poly.length];
        const vx = cx + (p[0] - cx) * 0.80, vy = cy + (p[1] - cy) * 0.80;
        const m1x = cx + ((p[0] + pPrev[0]) * 0.5 - cx) * 0.78;
        const m1y = cy + ((p[1] + pPrev[1]) * 0.5 - cy) * 0.78;
        const m2x = cx + ((p[0] + pNext[0]) * 0.5 - cx) * 0.78;
        const m2y = cy + ((p[1] + pNext[1]) * 0.5 - cy) * 0.78;
        const ix = cx + (p[0] - cx) * 0.58, iy = cy + (p[1] - cy) * 0.58;
        cm.strokeStyle = HEX_RGBA(colHex, 0.86); cm.lineWidth = 1.8;
        cm.beginPath(); cm.moveTo(m1x, m1y); cm.quadraticCurveTo(vx, vy, ix, iy); cm.quadraticCurveTo(vx, vy, m2x, m2y); cm.stroke();
        cb.strokeStyle = '#ececec'; cb.lineWidth = 2.2;
        cb.beginPath(); cb.moveTo(m1x, m1y); cb.quadraticCurveTo(vx, vy, ix, iy); cb.quadraticCurveTo(vx, vy, m2x, m2y); cb.stroke();
        cr.strokeStyle = roughFill(0.18); cr.lineWidth = 2.4;
        cr.beginPath(); cr.moveTo(m1x, m1y); cr.quadraticCurveTo(vx, vy, ix, iy); cr.quadraticCurveTo(vx, vy, m2x, m2y); cr.stroke();
      });
    };

    def.faces.forEach((f, fi) => {
      const { cxPx, cyPx, radPx, polyPx } = f;
      const cellR = radPx * 1.12;

      cm.save(); cb.save(); cr.save(); ce.save();
      const gBg = cm.createRadialGradient(cxPx - radPx * 0.14, cyPx - radPx * 0.18, radPx * 0.08, cxPx, cyPx, cellR);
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
        for (let i = 0; i < 110; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          const sz = 1.2 + srnd() * 3.4;
          cm.fillStyle = i % 3 === 0 ? 'rgba(220,214,204,0.09)' : 'rgba(18,14,10,0.18)';
          cm.fillRect(x, y, sz, sz);
          cb.fillStyle = i % 2 === 0 ? 'rgba(218,218,218,0.34)' : 'rgba(42,42,42,0.34)';
          cb.fillRect(x, y, sz, sz);
          cr.fillStyle = roughFill(0.84 + srnd() * 0.14); cr.fillRect(x, y, sz + 2, sz + 2);
        }
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.35, py = cyPx + (srnd() - 0.5) * radPx * 1.35;
          cm.strokeStyle = 'rgba(18,14,10,0.72)'; cm.lineWidth = 1.9;
          cb.strokeStyle = '#141414'; cb.lineWidth = 3.4;
          cr.strokeStyle = roughFill(0.98); cr.lineWidth = 4;
          cm.beginPath(); cb.beginPath(); cr.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); cr.moveTo(px, py);
          for (let s = 0; s < 4; s++) { px += (srnd() - 0.5) * radPx * 0.58; py += (srnd() - 0.5) * radPx * 0.58; cm.lineTo(px, py); cb.lineTo(px, py); cr.lineTo(px, py); }
          cm.stroke(); cb.stroke(); cr.stroke();
        }
      } else if (pat === 'old_oak' || pat === 'oak_timber') {
        const isTimber = pat === 'oak_timber';
        for (let k = -15; k <= 15; k++) {
          const y0 = cyPx + k * (cellR * 0.068), dark = (k % 3 === 0);
          cm.strokeStyle = dark ? 'rgba(22,11,4,0.34)' : 'rgba(176,140,100,0.17)';
          cm.lineWidth = dark ? 2.1 : 1.2;
          cb.strokeStyle = dark ? 'rgba(48,48,48,0.42)' : 'rgba(195,195,195,0.22)'; cb.lineWidth = 1.5;
          cr.strokeStyle = roughFill(dark ? 0.84 : 0.54); cr.lineWidth = 2;
          const bend = isTimber ? (srnd() - 0.5) * 4 : Math.sin(k * 0.45) * 9;
          cm.beginPath(); cb.beginPath(); cr.beginPath();
          cm.moveTo(cxPx - cellR, y0); cb.moveTo(cxPx - cellR, y0); cr.moveTo(cxPx - cellR, y0);
          cm.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cb.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cr.bezierCurveTo(cxPx - cellR * 0.35, y0 + bend, cxPx + cellR * 0.35, y0 - bend * 0.7, cxPx + cellR, y0);
          cm.stroke(); cb.stroke(); cr.stroke();
        }
      } else if (pat === 'rusted_iron') {
        cr.fillStyle = roughFill(0.30); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let i = 0; i < 38; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.7, y = cyPx + (srnd() - 0.5) * cellR * 1.7, r = 3 + srnd() * 7;
          cm.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.16)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          cb.fillStyle = i % 2 === 0 ? 'rgba(195,195,195,0.22)' : 'rgba(85,85,85,0.25)';
          cb.beginPath(); cb.arc(x, y, r, 0, Math.PI * 2); cb.fill();
        }
        for (let i = 0; i < 15; i++) {
          const ang = srnd() * Math.PI * 2, dist = radPx * (0.35 + srnd() * 0.55);
          const rx = cxPx + Math.cos(ang) * dist, ry = cyPx + Math.sin(ang) * dist, rr = 6 + srnd() * 14;
          const rg = cm.createRadialGradient(rx, ry, 1, rx, ry, rr);
          rg.addColorStop(0, i % 2 === 0 ? 'rgba(138,76,44,0.75)' : 'rgba(98,48,26,0.68)');
          rg.addColorStop(1, 'rgba(120,50,20,0)');
          cm.fillStyle = rg; cm.beginPath(); cm.arc(rx, ry, rr, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.95); cr.beginPath(); cr.arc(rx, ry, rr * 0.85, 0, Math.PI * 2); cr.fill();
        }
      } else if (pat === 'carved_bone' || pat === 'rune_bone' || pat === 'polished_ivory') {
        const isIvory = pat === 'polished_ivory', isRune = pat === 'rune_bone';
        if (isIvory) {
          cm.strokeStyle = 'rgba(130,105,75,0.14)'; cm.lineWidth = 1;
          for (let k = -10; k <= 10; k++) {
            const off = k * (cellR * 0.12);
            cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + off); cm.lineTo(cxPx + cellR, cyPx + off - cellR * 0.35); cm.stroke();
            cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + off); cm.lineTo(cxPx + cellR, cyPx + off + cellR * 0.35); cm.stroke();
          }
        } else {
          for (let i = 0; i < 80; i++) {
            const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
            cm.fillStyle = i % 3 === 0 ? 'rgba(72,48,24,0.18)' : 'rgba(255,248,235,0.10)';
            cm.fillRect(x, y, 1.5 + srnd() * 2.5, 1.1);
            cb.fillStyle = 'rgba(70,70,70,0.30)'; cb.fillRect(x, y, 1.8, 1.2);
          }
        }
        if (isRune) {
          const m = polyPx.length;
          cm.strokeStyle = 'rgba(78,44,24,0.75)'; cm.lineWidth = 1.6;
          cb.strokeStyle = '#242424'; cb.lineWidth = 2.4;
          for (let j = 0; j < m; j++) {
            const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
            for (const t of [0.35, 0.5, 0.65]) {
              const ex = cxPx + ((p0[0] + (p1[0] - p0[0]) * t) - cxPx) * 0.80;
              const ey = cyPx + ((p0[1] + (p1[1] - p0[1]) * t) - cyPx) * 0.80;
              const ix = cxPx + (ex - cxPx) * 0.86, iy = cyPx + (ey - cyPx) * 0.86;
              cm.beginPath(); cm.moveTo(ex, ey); cm.lineTo(ix, iy); cm.stroke();
              cb.beginPath(); cb.moveTo(ex, ey); cb.lineTo(ix, iy); cb.stroke();
            }
          }
        }
      } else if (pat === 'layered_slate' || pat === 'slate_bronze') {
        for (let k = -12; k <= 12; k++) {
          const d = k * (cellR * 0.09);
          cm.strokeStyle = k % 2 === 0 ? 'rgba(210,206,200,0.09)' : 'rgba(14,12,10,0.28)'; cm.lineWidth = 2.2;
          cb.strokeStyle = k % 2 === 0 ? 'rgba(210,210,210,0.32)' : 'rgba(55,55,55,0.38)'; cb.lineWidth = 2.4;
          cm.beginPath(); cm.moveTo(cxPx - cellR, cyPx + d - 16); cm.lineTo(cxPx + cellR, cyPx + d + 16); cm.stroke();
          cb.beginPath(); cb.moveTo(cxPx - cellR, cyPx + d - 16); cb.lineTo(cxPx + cellR, cyPx + d + 16); cb.stroke();
        }
      } else if (pat === 'terracotta_clay') {
        for (let i = 0; i < 140; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.9, y = cyPx + (srnd() - 0.5) * cellR * 1.9;
          cm.fillStyle = i % 2 === 0 ? 'rgba(245,204,165,0.09)' : 'rgba(54,20,8,0.16)'; cm.fillRect(x, y, 1.8, 1.8);
          cb.fillStyle = i % 2 === 0 ? 'rgba(205,205,205,0.28)' : 'rgba(70,70,70,0.28)'; cb.fillRect(x, y, 2, 2);
        }
        traceShrink(cm, 0.76); cm.strokeStyle = 'rgba(235,186,145,0.40)'; cm.lineWidth = 1.4; cm.stroke();
      } else if (pat === 'copper_ore') {
        cr.fillStyle = roughFill(0.88); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let v = 0; v < 4; v++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.2, py = cyPx + (srnd() - 0.5) * radPx * 1.2;
          cm.strokeStyle = '#dfaf90'; cm.lineWidth = 3.0;
          cb.strokeStyle = '#e5e5e5'; cb.lineWidth = 3.4;
          cr.strokeStyle = roughFill(0.20); cr.lineWidth = 4.2;
          cm.beginPath(); cb.beginPath(); cr.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); cr.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.65; py += (srnd() - 0.5) * radPx * 0.65; cm.lineTo(px, py); cb.lineTo(px, py); cr.lineTo(px, py); }
          cm.stroke(); cb.stroke(); cr.stroke();
        }
      } else if (pat === 'imperial_jade') {
        for (let i = 0; i < 9; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.1, y = cyPx + (srnd() - 0.5) * radPx * 1.1, r = radPx * (0.28 + srnd() * 0.35);
          const jg = cm.createRadialGradient(x, y, 2, x, y, r);
          jg.addColorStop(0, i % 2 === 0 ? 'rgba(139,145,108,0.28)' : 'rgba(22,28,18,0.42)');
          jg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = jg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
        }
        drawCornerFiligree(cxPx, cyPx, polyPx, prof.edgeHex);
      } else if (pat === 'patina_copper' || pat === 'heavy_patina') {
        const heavy = pat === 'heavy_patina';
        cr.fillStyle = roughFill(heavy ? 0.74 : 0.28); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        traceShrink(cm, 0.88);
        cm.strokeStyle = heavy ? 'rgba(193,185,151,0.72)' : 'rgba(137,143,114,0.78)'; cm.lineWidth = heavy ? 5.5 : 8.0; cm.stroke();
        traceShrink(cr, 0.88); cr.strokeStyle = roughFill(heavy ? 0.26 : 0.92); cr.lineWidth = 8.5; cr.stroke();
        for (let i = 0; i < 12; i++) {
          const ang = srnd() * Math.PI * 2, d = radPx * (heavy ? 0.28 : 0.44) + srnd() * radPx * 0.45;
          const x = cxPx + Math.cos(ang) * d, y = cyPx + Math.sin(ang) * d, r = 5 + srnd() * 12;
          const pg = cm.createRadialGradient(x, y, 1, x, y, r);
          pg.addColorStop(0, heavy ? 'rgba(121,158,127,0.52)' : 'rgba(137,143,114,0.55)');
          pg.addColorStop(1, 'rgba(0,0,0,0)');
          cm.fillStyle = pg; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          cr.fillStyle = roughFill(0.92); cr.beginPath(); cr.arc(x, y, r * 0.75, 0, Math.PI * 2); cr.fill();
        }
      } else if (pat === 'volcanic_obsidian') {
        cr.fillStyle = roughFill(0.07); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let k = 0; k < 5; k++) {
          const r = radPx * (0.3 + k * 0.18);
          cm.strokeStyle = 'rgba(169,149,140,0.16)'; cm.lineWidth = 1.6;
          cb.strokeStyle = 'rgba(195,195,195,0.22)'; cb.lineWidth = 1.8;
          cm.beginPath(); cm.arc(cxPx - radPx * 0.45, cyPx - radPx * 0.45, r, 0.1, 1.35); cm.stroke();
          cb.beginPath(); cb.arc(cxPx - radPx * 0.45, cyPx - radPx * 0.45, r, 0.1, 1.35); cb.stroke();
        }
      } else if (pat === 'stitched_leather') {
        for (let i = 0; i < 150; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.85, y = cyPx + (srnd() - 0.5) * cellR * 1.85, r = 1.4 + srnd() * 2.2;
          cm.fillStyle = i % 2 === 0 ? 'rgba(215,175,140,0.07)' : 'rgba(16,7,3,0.18)';
          cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          cb.fillStyle = i % 2 === 0 ? 'rgba(210,210,210,0.34)' : 'rgba(65,65,65,0.32)';
          cb.beginPath(); cb.arc(x, y, r, 0, Math.PI * 2); cb.fill();
        }
        cm.save(); cb.save(); cm.setLineDash([6, 5]); cb.setLineDash([6, 5]);
        traceShrink(cm, 0.80); cm.strokeStyle = '#c6a686'; cm.lineWidth = 2.0; cm.stroke();
        traceShrink(cb, 0.80); cb.strokeStyle = '#ffffff'; cb.lineWidth = 2.8; cb.stroke();
        cm.restore(); cb.restore();
      } else if (pat === 'aged_brass') {
        cr.fillStyle = roughFill(0.24); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let r = 8; r < cellR; r += 4) {
          cm.strokeStyle = r % 8 === 0 ? 'rgba(240,216,160,0.13)' : 'rgba(40,28,8,0.12)'; cm.lineWidth = 1.1;
          cb.strokeStyle = r % 8 === 0 ? 'rgba(185,185,185,0.22)' : 'rgba(120,120,120,0.22)'; cb.lineWidth = 1;
          cm.beginPath(); cm.arc(cxPx, cyPx, r, 0, Math.PI * 2); cm.stroke();
          cb.beginPath(); cb.arc(cxPx, cyPx, r, 0, Math.PI * 2); cb.stroke();
        }
      } else if (pat === 'banded_malachite') {
        const ox = cxPx + (srnd() - 0.5) * radPx * 0.65, oy = cyPx + (srnd() - 0.5) * radPx * 0.65;
        const bands = ['#0f2926', '#294846', '#456962', '#1b3b37', '#648c82', '#13312e', '#355f54'];
        for (let b = 12; b >= 1; b--) {
          const r = (b / 12) * cellR * 1.45;
          cm.fillStyle = bands[b % bands.length];
          cm.beginPath(); cm.ellipse(ox, oy, r, r * (0.72 + (b % 3) * 0.08), 0.35 + fi * 0.2, 0, Math.PI * 2); cm.fill();
        }
        cr.fillStyle = roughFill(0.12); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);

      // --- 9 СКИНОВ RARE (ЭТАП 4: КРИСТАЛЛЫ, ЛЁД, ФИЛИГРАНЬ И СТИМПАНК!) ---
      } else if (pat === 'sapphire_filigree' || pat === 'aqua_filigree') {
        const isAq = pat === 'aqua_filigree';
        cr.fillStyle = roughFill(0.09); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        drawCrystalFacets(
          cxPx, cyPx, radPx,
          isAq ? 'rgba(165,201,204,0.34)' : 'rgba(138,169,192,0.32)',
          isAq ? 'rgba(35,62,68,0.42)' : 'rgba(20,36,72,0.46)',
          prof.emissiveHex
        );
        drawCornerFiligree(cxPx, cyPx, polyPx, prof.edgeHex);
      } else if (pat === 'glacial_ice' || pat === 'frost_runes') {
        const isRune = pat === 'frost_runes';
        cr.fillStyle = roughFill(0.11); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        drawCrystalFacets(cxPx, cyPx, radPx, 'rgba(215,244,252,0.42)', 'rgba(55,112,142,0.35)', '#9be3fa');
        // Ледяные внутренние трещины и морозный иней по краям
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.2, py = cyPx + (srnd() - 0.5) * radPx * 1.2;
          cm.strokeStyle = 'rgba(235,250,255,0.75)'; cm.lineWidth = 1.4;
          cb.strokeStyle = '#242424'; cb.lineWidth = 2.2;
          ce.strokeStyle = '#bae6fd'; ce.lineWidth = 1.6;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.6; py += (srnd() - 0.5) * radPx * 0.6; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
        if (isRune) {
          // Светящиеся северные руны по периметру каждой грани!
          const m = polyPx.length;
          cm.strokeStyle = '#e0f7ff'; cm.lineWidth = 1.8;
          ce.strokeStyle = '#7dd3fc'; ce.lineWidth = 2.4;
          cb.strokeStyle = '#181818'; cb.lineWidth = 2.6;
          for (let j = 0; j < m; j++) {
            const p0 = polyPx[j], p1 = polyPx[(j + 1) % m];
            const mx = cxPx + ((p0[0] + p1[0]) * 0.5 - cxPx) * 0.76;
            const my = cyPx + ((p0[1] + p1[1]) * 0.5 - cyPx) * 0.76;
            const dx = (p1[0] - p0[0]) * 0.08, dy = (p1[1] - p0[1]) * 0.08;
            const nx = (cxPx - mx) * 0.14, ny = (cyPx - my) * 0.14;
            for (const ctx2 of [cm, ce, cb]) {
              ctx2.beginPath();
              ctx2.moveTo(mx - dx, my - dy); ctx2.lineTo(mx + nx, my + ny); ctx2.lineTo(mx + dx, my + dy);
              ctx2.moveTo(mx, my); ctx2.lineTo(mx + nx * 1.15, my + ny * 1.15);
              ctx2.stroke();
            }
          }
        }
      } else if (pat === 'frosted_seaglass') {
        // Матовое обточенное волнами морское стекло + пузырьки воздуха внутри!
        cr.fillStyle = roughFill(0.38); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        for (let i = 0; i < 65; i++) {
          const x = cxPx + (srnd() - 0.5) * cellR * 1.8, y = cyPx + (srnd() - 0.5) * cellR * 1.8;
          cm.fillStyle = i % 2 === 0 ? 'rgba(215,248,248,0.08)' : 'rgba(20,75,85,0.10)';
          cm.fillRect(x, y, 2.2, 2.2);
          cr.fillStyle = roughFill(0.30 + srnd() * 0.24); cr.fillRect(x, y, 3, 3);
        }
        // Нежные пузырьки внутри стекла
        for (let b = 0; b < 9; b++) {
          const bx = cxPx + (srnd() - 0.5) * radPx * 1.1, by = cyPx + (srnd() - 0.5) * radPx * 1.1, br = 2 + srnd() * 4.5;
          cm.strokeStyle = 'rgba(210,248,248,0.52)'; cm.lineWidth = 1.2;
          cm.beginPath(); cm.arc(bx, by, br, 0, Math.PI * 2); cm.stroke();
          cm.fillStyle = 'rgba(255,255,255,0.38)'; cm.beginPath(); cm.arc(bx - br * 0.3, by - br * 0.3, br * 0.28, 0, Math.PI * 2); cm.fill();
        }
        const sg = ce.createRadialGradient(cxPx, cyPx, 4, cxPx, cyPx, radPx * 0.8);
        sg.addColorStop(0, 'rgba(94,234,212,0.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ce.fillStyle = sg; ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.85, 0, Math.PI * 2); ce.fill();
      } else if (pat === 'amethyst_facets' || pat === 'midnight_sapphire') {
        const isMid = pat === 'midnight_sapphire';
        cr.fillStyle = roughFill(0.08); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        drawCrystalFacets(
          cxPx, cyPx, radPx,
          isMid ? 'rgba(165,178,205,0.28)' : 'rgba(218,184,238,0.36)',
          isMid ? 'rgba(22,26,38,0.54)' : 'rgba(46,24,72,0.48)',
          prof.emissiveHex
        );
        if (isMid) {
          for (let s = 0; s < 14; s++) {
            const sx = cxPx + (srnd() - 0.5) * radPx * 1.3, sy = cyPx + (srnd() - 0.5) * radPx * 1.3;
            cm.fillStyle = '#e2e8f0'; cm.beginPath(); cm.arc(sx, sy, 1.1 + srnd() * 1.1, 0, Math.PI * 2); cm.fill();
            ce.fillStyle = '#bae6fd'; ce.beginPath(); ce.arc(sx, sy, 1.4, 0, Math.PI * 2); ce.fill();
          }
        }
      } else if (pat === 'clockwork_gears' || pat === 'steampunk_aether') {
        const isAether = pat === 'steampunk_aether';
        cr.fillStyle = roughFill(0.24); cr.fillRect(cxPx - cellR, cyPx - cellR, cellR * 2, cellR * 2);
        if (isAether) {
          // Изумрудно-эфирное ядро #4e8a62 за шестерёнками — прямо как на .webp арте Куба Стимпанка!
          const ag = cm.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.72);
          ag.addColorStop(0, 'rgba(92,186,128,0.82)');
          ag.addColorStop(0.52, 'rgba(78,138,98,0.45)');
          ag.addColorStop(1, 'rgba(53,52,25,0)');
          cm.fillStyle = ag; cm.beginPath(); cm.arc(cxPx, cyPx, radPx * 0.78, 0, Math.PI * 2); cm.fill();
          const eg = ce.createRadialGradient(cxPx, cyPx, 2, cxPx, cyPx, radPx * 0.68);
          eg.addColorStop(0, '#6ee7b7'); eg.addColorStop(0.55, '#4e8a62'); eg.addColorStop(1, 'rgba(0,0,0,0)');
          ce.fillStyle = eg; ce.beginPath(); ce.arc(cxPx, cyPx, radPx * 0.72, 0, Math.PI * 2); ce.fill();
        }
        // Главная шестерёнка + 2 боковые мини-шестерни!
        drawGear(cxPx, cyPx, radPx * 0.62, 12, HEX_RGBA(prof.edgeHex, 0.52), '#e5e5e5', isAether ? '#4e8a62' : null);
        drawGear(cxPx - radPx * 0.42, cyPx - radPx * 0.34, radPx * 0.24, 8, HEX_RGBA(prof.edgeHex, 0.42), '#d8d8d8', null);
        drawGear(cxPx + radPx * 0.42, cyPx + radPx * 0.34, radPx * 0.22, 8, HEX_RGBA(prof.edgeHex, 0.42), '#d8d8d8', null);

      // --- EPIC / LEGENDARY / MYTHIC (БАЗОВЫЕ ПАТТЕРНЫ — ДАЛЬШЕ УСИЛИМ НА ЭТАПАХ 5-9) ---
      } else if (pat === 'cracks_fire' || pat === 'cracks_void' || pat === 'cracks_bolt') {
        const crCol = pat === 'cracks_fire' ? '#fb923c' : (pat === 'cracks_void' ? prof.edgeHex : '#c0eff6');
        for (let k = 0; k < 3; k++) {
          let px = cxPx + (srnd() - 0.5) * radPx * 1.1, py = cyPx + (srnd() - 0.5) * radPx * 1.1;
          cm.strokeStyle = HEX_RGBA(crCol, 0.76); cm.lineWidth = 2;
          cb.strokeStyle = '#181818'; cb.lineWidth = 3.5;
          ce.strokeStyle = crCol; ce.lineWidth = 2.4;
          cm.beginPath(); cb.beginPath(); ce.beginPath();
          cm.moveTo(px, py); cb.moveTo(px, py); ce.moveTo(px, py);
          for (let s = 0; s < 3; s++) { px += (srnd() - 0.5) * radPx * 0.72; py += (srnd() - 0.5) * radPx * 0.72; cm.lineTo(px, py); cb.lineTo(px, py); ce.lineTo(px, py); }
          cm.stroke(); cb.stroke(); ce.stroke();
        }
      } else if (pat === 'stars' || pat === 'opal') {
        for (let i = 0; i < 18; i++) {
          const x = cxPx + (srnd() - 0.5) * radPx * 1.4, y = cyPx + (srnd() - 0.5) * radPx * 1.4, r = 0.8 + srnd() * 1.9;
          const sc = pat === 'opal' ? ['#f9a8d4', '#fde047', '#83c3bf', '#7dd3fc', '#b59bc8'][i % 5] : (i % 3 === 0 ? '#fef08a' : '#e0f2fe');
          cm.fillStyle = sc; cm.beginPath(); cm.arc(x, y, r, 0, Math.PI * 2); cm.fill();
          ce.fillStyle = sc; ce.beginPath(); ce.arc(x, y, r * 1.2, 0, Math.PI * 2); ce.fill();
        }
      } else if (pat === 'scales') {
        cm.strokeStyle = HEX_RGBA(prof.edgeHex, 0.26); cm.lineWidth = 1.4;
        for (let a = 0; a < 6; a++) {
          const ang = (Math.PI * 2 * a) / 6;
          cm.beginPath(); cm.arc(cxPx + Math.cos(ang) * radPx * 0.45, cyPx + Math.sin(ang) * radPx * 0.45, radPx * 0.28, 0, Math.PI); cm.stroke();
        }
      }

      // 2.5. Объёмная внутренняя тень по краю грани (делает куб скульптурным, как на .webp артах!)
      traceShrink(cm, 0.94);
      cm.strokeStyle = 'rgba(0,0,0,0.34)'; cm.lineWidth = 6.5; cm.stroke();

      // 3. Рельефная окантовка грани + уголковые заклёпки
      const borderWidth = (pat === 'slate_bronze' || pat === 'clockwork_gears' || pat === 'steampunk_aether') ? 4.2 : 2.8;
      traceShrink(cm, 0.87);
      cm.strokeStyle = HEX_RGBA(prof.edgeHex, pat === 'stitched_leather' ? 0.38 : 0.84);
      cm.lineWidth = borderWidth; cm.stroke();
      traceShrink(cb, 0.87);
      cb.strokeStyle = (pat === 'slate_bronze' || pat === 'clockwork_gears' || pat === 'steampunk_aether') ? '#e8e8e8' : '#2a2a2a';
      cb.lineWidth = borderWidth + 1.2; cb.stroke();
      if (pat === 'slate_bronze' || pat === 'clockwork_gears' || pat === 'steampunk_aether') {
        traceShrink(cr, 0.87); cr.strokeStyle = roughFill(0.24); cr.lineWidth = 5; cr.stroke();
      }
      if (prof.emissiveInt > 0.14) {
        traceShrink(ce, 0.87); ce.strokeStyle = prof.emissiveHex; ce.lineWidth = 2.4; ce.stroke();
      }

      if (prof.fontStyle === 'steampunk' || prof.fontStyle === 'gothic' || prof.pattern === 'ornate_gold' || pat === 'oak_timber' || pat === 'slate_bronze') {
        polyPx.forEach(p => {
          const dx = cxPx + (p[0] - cxPx) * 0.77, dy = cyPx + (p[1] - cyPx) * 0.77;
          cm.fillStyle = HEX_RGBA(prof.edgeHex, 0.90);
          cm.beginPath(); cm.arc(dx, dy, 2.6, 0, Math.PI * 2); cm.fill();
          cb.fillStyle = '#ffffff';
          cb.beginPath(); cb.arc(dx, dy, 2.8, 0, Math.PI * 2); cb.fill();
          cr.fillStyle = roughFill(0.22);
          cr.beginPath(); cr.arc(dx, dy, 2.8, 0, Math.PI * 2); cr.fill();
        });
      }

      // 4. Гравированная ЦИФРА (вдавленная на bumpMap + контраст под материал!)
      let labelVal = f.value;
      if (labelMode === 'tens') labelVal = String(((f.value - 1) % 10) * 10).padStart(2, '0');
      else if (labelMode === 'ones') labelVal = String((f.value - 1) % 10);
      const txt = String(labelVal);

      const sizeMul = sidesKey >= 20 ? 0.68 : (sidesKey >= 12 ? 0.72 : (sidesKey === 10 ? 0.66 : 0.84));
      const fontPx = Math.round(radPx * sizeMul * (txt.length >= 2 ? 0.82 : 1.0));
      const weight = prof.fontStyle === 'rune' ? '900' : '800';
      const yOff = cyPx + (sidesKey === 4 ? radPx * 0.08 : radPx * 0.03);
      const isDarkInk = ['#3d2814', '#3c2712', '#382012', '#241707'].includes(prof.inkHex);

      cb.font = `${weight} ${fontPx}px ${fontFam}`;
      cb.textAlign = 'center'; cb.textBaseline = 'middle';
      cb.strokeStyle = '#efefef'; cb.lineWidth = Math.max(4, fontPx * 0.09); cb.strokeText(txt, cxPx, yOff);
      cb.fillStyle = '#0c0c0c'; cb.fillText(txt, cxPx, yOff);

      cm.font = `${weight} ${fontPx}px ${fontFam}`;
      cm.textAlign = 'center'; cm.textBaseline = 'middle';
      cm.strokeStyle = isDarkInk ? 'rgba(255,248,230,0.48)' : 'rgba(0,0,0,0.70)';
      cm.lineWidth = Math.max(3.5, fontPx * 0.09); cm.strokeText(txt, cxPx, yOff);
      cm.fillStyle = prof.inkHex; cm.fillText(txt, cxPx, yOff);

      cr.font = `${weight} ${fontPx}px ${fontFam}`;
      cr.textAlign = 'center'; cr.textBaseline = 'middle';
      cr.fillStyle = roughFill(0.66); cr.fillText(txt, cxPx, yOff);

      if (prof.emissiveInt > 0.16) {
        ce.font = `${weight} ${fontPx}px ${fontFam}`;
        ce.textAlign = 'center'; ce.textBaseline = 'middle';
        ce.fillStyle = prof.inkHex; ce.fillText(txt, cxPx, yOff);
      }

      if (txt === '6' || txt === '9') {
        const bw = fontPx * 0.44, bh = Math.max(3.5, fontPx * 0.08), by = yOff + fontPx * 0.47;
        cm.fillStyle = prof.inkHex; cm.fillRect(cxPx - bw / 2, by, bw, bh);
        cb.fillStyle = '#0c0c0c'; cb.fillRect(cxPx - bw / 2, by, bw, bh);
        if (prof.emissiveInt > 0.16) { ce.fillStyle = prof.inkHex; ce.fillRect(cxPx - bw / 2, by, bw, bh); }
      }

      cm.restore(); cb.restore(); cr.restore(); ce.restore();
    });

    const mapTex = new THREE.CanvasTexture(cMap); mapTex.encoding = THREE.sRGBEncoding; mapTex.anisotropy = 4;
    const bumpTex = new THREE.CanvasTexture(cBump); bumpTex.anisotropy = 2;
    const roughTex = new THREE.CanvasTexture(cRough); roughTex.anisotropy = 2;
    const emTex = new THREE.CanvasTexture(cEm); emTex.encoding = THREE.sRGBEncoding;

    // ЕДИНАЯ сигнатура шейдера для ВСЕХ 55 скинов (0 мс перекомпиляции WebGL при смене скина!)
    const faceMat = new THREE.MeshPhysicalMaterial({
      map: mapTex,
      bumpMap: bumpTex,
      bumpScale: 0.052,
      roughnessMap: roughTex,
      roughness: 1.0,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: emTex,
      emissiveIntensity: prof.emissiveInt || 0,
      metalness: prof.metalness,
      clearcoat: Math.max(0.01, prof.clearcoat || 0),
      clearcoatRoughness: 0.14,
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48
    });

    const bevelMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(prof.edgeHex),
      emissive: new THREE.Color(prof.emissiveInt > 0.25 ? prof.emissiveHex : '#000000'),
      emissiveIntensity: prof.emissiveInt * 0.55,
      metalness: Math.max(0.22, prof.metalness),
      roughness: Math.min(0.65, Math.max(0.14, prof.roughness * 0.80)),
      clearcoat: Math.max(0.12, prof.clearcoat || 0),
      iridescence: prof.iridescence || 0.001,
      iridescenceIOR: 1.48
    });

    // Кэшированный затемнённый вариант для Помехи/Преимущества — тот же шейдер, без transparent=true (0 мс фриз!)
    const dimmedFaceMat = faceMat.clone();
    dimmedFaceMat.color.setHex(0x4b4c54);
    dimmedFaceMat.emissiveIntensity = 0;
    dimmedFaceMat.clearcoat = 0.05;

    const dimmedBevelMat = bevelMat.clone();
    dimmedBevelMat.color.multiplyScalar(0.36);
    dimmedBevelMat.emissiveIntensity = 0;
    dimmedBevelMat.clearcoat = 0.05;

    const coreMat = prof.crystalCore ? new THREE.MeshBasicMaterial({
      color: new THREE.Color(prof.crystalCore),
      transparent: true, opacity: 0.26, depthWrite: false, blending: THREE.AdditiveBlending
    }) : null;

    const entry = { faceMat, bevelMat, dimmedFaceMat, dimmedBevelMat, coreMat, textures: [mapTex, bumpTex, roughTex, emTex] };
    if (ATLAS_CACHE.size >= ATLAS_CACHE_MAX) {
      const oldestKey = ATLAS_CACHE.keys().next().value;
      const old = ATLAS_CACHE.get(oldestKey);
      if (old) {
        old.textures.forEach(t => t.dispose());
        old.faceMat.dispose(); old.bevelMat.dispose();
        old.dimmedFaceMat.dispose(); old.dimmedBevelMat.dispose();
        if (old.coreMat) old.coreMat.dispose();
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
    soft(140, 54, 115, 50, '#fff4dc', 0.98);
    soft(385, 68, 95, 44, '#c7e3ff', 0.88);
    soft(256, 24, 155, 22, '#ffffff', 0.70);
    soft(90, 140, 75, 32, '#f59e0b', 0.35);
    soft(420, 145, 75, 32, '#818cf8', 0.32);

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
    renderer.toneMappingExposure = 1.18;
    renderer.outputEncoding = THREE.sRGBEncoding;

    const scene = new THREE.Scene();
    const envMap = CREATE_STUDIO_ENVMAP(THREE, renderer);
    scene.environment = envMap;

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 60);

    const hemi = new THREE.HemisphereLight(0xfff5e4, 0x16121c, 0.62);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff0d6, 1.58);
    keyLight.position.set(-4.4, 9.2, 4.6);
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

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.74);
    rimLight.position.set(5.4, 4.6, -4.8);
    scene.add(rimLight);

    const elemPointLight = new THREE.PointLight(0xd2b278, 0.5, 10);
    elemPointLight.position.set(0, 1.8, 0);
    scene.add(elemPointLight);

    const trayGroup = BUILD_WOOD_VELVET_TRAY(THREE, 3.55);
    scene.add(trayGroup);

    const diceGroup = new THREE.Group();
    scene.add(diceGroup);

    const decalGroup = new THREE.Group();
    scene.add(decalGroup);

    const maxPts = 160;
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
      THREE, renderer, scene, envMap, camera, elemPointLight,
      trayGroup, diceGroup, decalGroup, decalGeom,
      pointsMesh, pGeom, pPos, pCol, maxPts,
      rafId: 0
    };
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
      ? { maxSteps: 276, minSteps: 170, vMul: 1.72, spinMul: 1.55, rollDrag: 0.962, wallBAdd: 0.18, floorBAdd: 0.07, hAdd: 0.55 }
      : (throwPower === 'light'
      ? { maxSteps: 132, minSteps: 72,  vMul: 0.95, spinMul: 0.95, rollDrag: 0.905, wallBAdd: 0.00, floorBAdd: 0.00, hAdd: 0.00 }
      : { maxSteps: 204, minSteps: 118, vMul: 1.32, spinMul: 1.24, rollDrag: 0.946, wallBAdd: 0.10, floorBAdd: 0.03, hAdd: 0.25 });

    const maxSteps = pwCfg.maxSteps;
    // Тяжёлая гравитация сохраняется на всех режимах — меняется именно сила толчка и длина качения!
    const gravity = matWeight === 'heavy' ? -49.0 : (matWeight === 'light' ? -40.5 : -45.0);
    const floorBounce = (matWeight === 'heavy' ? 0.24 : (matWeight === 'light' ? 0.34 : 0.28)) + pwCfg.floorBAdd;
    const wallBounce = (matWeight === 'heavy' ? 0.44 : 0.50) + pwCfg.wallBAdd;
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
      let x = throwSide * (1.76 + Math.random() * 0.26) + spread * 0.42;
      let z = 1.40 + Math.random() * 0.30 + spread * 0.22;
      const lenXZ = Math.hypot(x, z);
      if (lenXZ > innerApothem - rad - 0.08) {
        const sc = (innerApothem - rad - 0.10) / lenXZ;
        x *= sc; z *= sc;
      }
      const y = sp.restY + 1.48 + pwCfg.hAdd + (i % 3) * 0.16 + Math.random() * 0.22;

      const vx = (-throwSide * (4.5 + Math.random() * 1.8) + (Math.random() - 0.5) * 1.25) * pwCfg.vMul;
      const vz = (-(3.2 + Math.random() * 1.9) + (Math.random() - 0.5) * 1.1) * pwCfg.vMul;
      const vy = -(1.1 + Math.random() * 1.2) * (throwPower === 'strong' ? 1.25 : 1.0);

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
            b.vx *= 0.76; b.vz *= 0.76;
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

    const durSec = Math.max(0.74, finalStep * dt);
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
    ov.innerHTML = `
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

      // Для хрустальных/самоцветных кубов — деликатный внутренний 3D-отблеск глубины
      if (atlas.coreMat && !sp.dimmed) {
        const core = new THREE.Mesh(geom, atlas.coreMat);
        core.scale.setScalar(1.012);
        mesh.add(core);
      }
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

    // Точка обзора, при которой весь восьмиугольный лоток целиком выше карточки результата и НЕ обрезается!
    const camBase = new THREE.Vector3(0, 10.3, 6.7);
    const camLook = new THREE.Vector3(0, -0.35, 0.78);
    const t0 = performance.now();
    let settled = false;
    let shake = 0;
    let alive = true;

    activeRollCleanup = () => {
      alive = false;
      cancelAnimationFrame(eng.rafId);
      window.removeEventListener('resize', updateViewport);
      activeDecals.forEach(d => { eng.decalGroup.remove(d.mesh); d.mat.dispose(); });
      while (eng.diceGroup.children.length) eng.diceGroup.remove(eng.diceGroup.children[0]);
      if (eng.renderer.domElement.parentElement === box) box.removeChild(eng.renderer.domElement);
    };

    const animate = (now) => {
      if (!alive || !ov.isConnected) return;
      eng.rafId = requestAnimationFrame(animate);
      const rawSec = (now - t0) * 0.001;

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

      // Анимация 3D-частиц
      let anyP = false;
      for (let i = 0; i < eng.maxPts; i++) {
        const pt = pData[i];
        if (!pt.active) { eng.pPos[i * 3 + 1] = -50; continue; }
        anyP = true;
        pt.x += pt.vx; pt.y += pt.vy; pt.z += pt.vz;
        pt.vy -= 0.0038; pt.vx *= 0.985; pt.vz *= 0.985; pt.life -= 0.018;
        if (pt.y < 0.03) { pt.y = 0.03; pt.vy *= -0.35; }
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

      eng.elemPointLight.intensity = settled
        ? (isNat20 ? 2.5 + Math.sin(afterSec * 6) * 0.5 : (prof.element === 'none' ? 0.25 : 1.35 + Math.sin(afterSec * 3) * 0.25))
        : (prof.element === 'none' ? 0.28 : 1.55);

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

      <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:7px 10px; margin-bottom:9px; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <small style="color:var(--ui-muted,#aaa);">Сила броска:</small>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
          <button class="btn-small ${(st.throwPower || 'normal') === 'light' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('light')">🪶 Лёгкий</button>
          <button class="btn-small ${(st.throwPower || 'normal') === 'normal' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('normal')">🎲 Обычный</button>
          <button class="btn-small ${(st.throwPower || 'normal') === 'strong' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="DICE_SET_THROW_POWER('strong')">💥 Сильный</button>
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
