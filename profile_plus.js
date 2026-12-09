// ================================================================
// 🏆 ПРОФИЛЬ 4.0: АСТРАЛЬНАЯ ГАЧА (ПРИЗЫВ ×1/×10), КЕЙСЫ ЗА ПЫЛЬ (РУЛЕТКА),
// ПРЕМИУМ-ГРАФОН (SVG-БАННЕРЫ, ВЕНЦЫ-РАМКИ, ДИЗАЙНЕРСКИЕ ТИТУЛЫ И ЧАТ),
// ПРОЗРАЧНАЯ ПРОКАЧКА, ВИЗИТКА И МИНИ-ТЕСТЫ D&D (profile_plus.js)
// Хранится в ветке Firebase campaign_v2/user_profile_plus/{login}
// Полностью обратно совместим со всеми старыми ID косметики и данными игроков
// ================================================================
(function INIT_PROFILE_PLUS_V4() {
    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_CACHE_KEY = 'dnd_profile_plus_cache_v1';
    const LS_SPEED_KEY = 'dnd_pp_anim_speed_v1';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

    const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
    const IS_BYPASS_ADMIN = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    // ================================================================
    // 1. КАТАЛОГ ПРЕМИУМ-КОСМЕТИКИ (С ДЕТАЛЬНЫМИ SVG-АРТАМИ И ОРНАМЕНТАМИ)
    // ================================================================
    const RARITY_META = {
        common:    { label: 'Обычная',     stars: '★★★',   color: '#b0b8c4', bg: 'rgba(148,163,184,0.14)', glow: 'rgba(148,163,184,0.4)',  beam: '#cbd5e1', dust: 20,  xpDup: 15, craftCost: 60 },
        rare:      { label: 'Редкая',      stars: '★★★★',  color: '#38bdf8', bg: 'rgba(56,189,248,0.18)',  glow: 'rgba(56,189,248,0.6)',   beam: '#38bdf8', dust: 45,  xpDup: 25, craftCost: 140 },
        epic:      { label: 'Эпическая',   stars: '★★★★☆', color: '#c084fc', bg: 'rgba(192,132,252,0.2)',  glow: 'rgba(192,132,252,0.75)', beam: '#c084fc', dust: 90,  xpDup: 40, craftCost: 280 },
        legendary: { label: 'Легендарная', stars: '★★★★★', color: '#fbbf24', bg: 'rgba(245,158,11,0.24)',  glow: 'rgba(251,191,36,0.92)',  beam: '#fde047', dust: 180, xpDup: 65, craftCost: 520 }
    };

    // SVG-оверлеи поверх баннеров (витражи, астролябии, силуэты гор, драконья филигрань, сакура, руны)
    const BANNER_SVG_ARTS = {
        bn_frost: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><defs><linearGradient id="gfr" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bae6fd" stop-opacity="0.32"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0"/></linearGradient></defs><polygon points="0,160 95,55 180,160" fill="url(#gfr)"/><polygon points="120,160 245,28 360,160" fill="url(#gfr)" opacity="0.8"/><polygon points="410,160 520,38 600,160" fill="url(#gfr)"/><g stroke="#e0f2fe" stroke-opacity="0.32" stroke-width="1.4" fill="none"><path d="M510 34 L510 74 M490 54 L530 54 M496 40 L524 68 M524 40 L496 68"/><path d="M445 20 L445 42 M434 31 L456 31 M438 24 L452 38 M452 24 L438 38"/></g></svg>`,
        bn_crimson: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M0 160 L0 110 L40 110 L40 80 L60 80 L60 110 L110 110 L125 45 L140 110 L470 110 L490 30 L515 70 L535 20 L555 85 L600 85 L600 160 Z" fill="rgba(0,0,0,0.42)"/><circle cx="515" cy="46" r="34" fill="rgba(239,68,68,0.28)" stroke="rgba(252,165,165,0.45)" stroke-width="1.5"/><path d="M0 18 H600 M0 142 H600" stroke="rgba(248,113,113,0.25)" stroke-dasharray="10 6"/></svg>`,
        bn_velvet: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><pattern id="pv" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M22 2 L42 22 L22 42 L2 22 Z" fill="none" stroke="rgba(250,204,21,0.16)" stroke-width="1"/></pattern><rect width="600" height="160" fill="url(#pv)"/><path d="M460 120 L478 46 L505 88 L525 32 L545 88 L572 46 L590 120 Z" fill="rgba(250,204,21,0.18)" stroke="rgba(253,224,71,0.45)" stroke-width="1.5"/></svg>`,
        bn_sakura: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><circle cx="515" cy="52" r="38" fill="rgba(254,240,138,0.22)" stroke="rgba(253,164,175,0.45)" stroke-width="1.5"/><path d="M350 0 Q430 48 595 22" fill="none" stroke="rgba(90,45,65,0.75)" stroke-width="5"/><g fill="rgba(249,168,212,0.58)"><ellipse cx="420" cy="36" rx="9" ry="5" transform="rotate(-25 420 36)"/><ellipse cx="470" cy="48" rx="8" ry="4" transform="rotate(20 470 48)"/><ellipse cx="545" cy="32" rx="10" ry="5" transform="rotate(-15 545 32)"/><ellipse cx="380" cy="82" rx="7" ry="4" transform="rotate(35 380 82)"/><ellipse cx="452" cy="108" rx="6" ry="3.5" transform="rotate(-30 452 108)"/><ellipse cx="560" cy="96" rx="8" ry="4" transform="rotate(15 560 96)"/></g></svg>`,
        bn_astral: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g stroke="rgba(192,132,252,0.38)" fill="none"><circle cx="485" cy="80" r="62" stroke-width="1.4" stroke-dasharray="6 4"/><circle cx="485" cy="80" r="44" stroke-width="1.2"/><circle cx="485" cy="80" r="22" stroke-width="1.2" stroke="rgba(56,189,248,0.55)"/><line x1="410" y1="80" x2="560" y2="80" stroke-width="1"/><line x1="485" y1="6" x2="485" y2="154" stroke-width="1"/><polyline points="110,45 185,78 265,36 330,92 415,52" stroke="rgba(125,211,252,0.35)" stroke-width="1.2"/></g><g fill="#e0f2fe"><circle cx="110" cy="45" r="2.6"/><circle cx="185" cy="78" r="2"/><circle cx="265" cy="36" r="3"/><circle cx="330" cy="92" r="2.2"/><circle cx="485" cy="80" r="4" fill="#fde047"/></g></svg>`,
        bn_emerald: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g fill="none" stroke="rgba(52,211,153,0.36)" stroke-width="1.5"><path d="M440 160 V58 A55 55 0 0 1 550 58 V160"/><path d="M456 160 V64 A39 39 0 0 1 534 64 V160" stroke="rgba(250,204,21,0.35)"/><polygon points="495,46 514,76 495,106 476,76" fill="rgba(16,185,129,0.28)" stroke="#6ee7b7"/></g><path d="M0 144 H600 M0 14 H600" stroke="rgba(110,231,183,0.2)" stroke-width="1.5"/></svg>`,
        bn_shadow: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M510 22 A46 46 0 1 0 546 112 A36 36 0 1 1 510 22 Z" fill="rgba(196,181,253,0.32)" stroke="rgba(167,139,250,0.55)" stroke-width="1.5"/><path d="M0 155 Q160 110 310 145 T600 120 L600 160 L0 160 Z" fill="rgba(15,10,28,0.65)"/><g fill="#ddd6fe" opacity="0.65"><circle cx="390" cy="34" r="2"/><circle cx="430" cy="65" r="1.5"/><circle cx="280" cy="28" r="2.2"/><circle cx="565" cy="40" r="2"/></g></svg>`,
        bn_aurora: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><defs><linearGradient id="gau" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.38"/><stop offset="50%" stop-color="#818cf8" stop-opacity="0.42"/><stop offset="100%" stop-color="#34d399" stop-opacity="0.35"/></linearGradient></defs><path d="M0 78 Q120 12 240 62 T480 42 T600 72 L600 115 Q480 85 360 105 T120 92 T0 118 Z" fill="url(#gau)"/><polygon points="0,160 85,108 175,160 280,98 380,160 510,90 600,160" fill="rgba(6,12,18,0.55)"/></svg>`,
        bn_dragon: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><defs><pattern id="pdr" width="36" height="24" patternUnits="userSpaceOnUse"><path d="M0 24 Q18 0 36 24" fill="none" stroke="rgba(251,191,36,0.22)" stroke-width="1.4"/></pattern></defs><rect width="600" height="160" fill="url(#pdr)"/><path d="M12 12 H588 V148 H12 Z" fill="none" stroke="rgba(251,191,36,0.45)" stroke-width="1.8"/><path d="M435 130 C465 80 455 32 518 22 C495 54 510 74 548 56 C526 92 544 114 578 134 C534 128 510 144 480 148 Z" fill="rgba(251,191,36,0.22)" stroke="#fbbf24" stroke-width="1.6"/><g fill="#fde047"><circle cx="420" cy="40" r="2.5"/><circle cx="565" cy="28" r="2"/><circle cx="370" cy="112" r="2"/></g></svg>`,
        bn_celestial: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g stroke="rgba(254,240,138,0.42)" fill="none"><circle cx="495" cy="80" r="32" fill="rgba(254,240,138,0.16)" stroke-width="2"/><circle cx="495" cy="80" r="56" stroke-dasharray="8 5" stroke-width="1.4"/><line x1="495" y1="4" x2="495" y2="156" stroke-width="1.5"/><line x1="415" y1="80" x2="575" y2="80" stroke-width="1.5"/><line x1="440" y1="25" x2="550" y2="135" stroke-width="1.1"/><line x1="550" y1="25" x2="440" y2="135" stroke-width="1.1"/></g><path d="M10 10 L38 10 L10 38 Z M590 10 L562 10 L590 38 Z M10 150 L38 150 L10 122 Z M590 150 L562 150 L590 122 Z" fill="rgba(254,240,138,0.38)"/></svg>`,
        bn_abyss: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M490 0 L472 52 L505 74 L462 126 L496 160" fill="none" stroke="#f0abfc" stroke-width="3.2" style="filter:drop-shadow(0 0 10px #d946ef);"/><path d="M490 0 L472 52 L505 74 L462 126 L496 160" fill="none" stroke="#fff" stroke-width="1.2"/><circle cx="485" cy="78" r="54" fill="none" stroke="rgba(232,121,249,0.35)" stroke-width="1.8" stroke-dasharray="14 6"/><circle cx="485" cy="78" r="36" fill="none" stroke="rgba(244,63,94,0.45)" stroke-width="1.4"/></svg>`,
        bn_averno: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M0 160 L50 96 L95 130 L165 65 L230 140 L340 80 L430 135 L520 50 L600 120 L600 160 Z" fill="rgba(0,0,0,0.52)"/><path d="M465 160 C465 88 492 26 525 26 C558 26 585 88 585 160" fill="none" stroke="#f97316" stroke-width="2.5" stroke-opacity="0.65"/><circle cx="525" cy="74" r="18" fill="rgba(251,146,60,0.45)" stroke="#fde047" stroke-width="1.5"/></svg>`,
        bn_starlib: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g fill="none" stroke="rgba(210,178,120,0.35)" stroke-width="1.3"><rect x="14" y="12" width="572" height="136" rx="6"/><path d="M430 148 V48 A65 65 0 0 1 560 48 V148"/><line x1="455" y1="30" x2="455" y2="148"/><line x1="535" y1="30" x2="535" y2="148"/></g><polygon points="495,38 504,64 530,72 504,80 495,106 486,80 460,72 486,64" fill="rgba(253,224,71,0.34)" stroke="#fde047" stroke-width="1.4"/></svg>`
    };

    // SVG-венцы поверх аватара для Редких / Эпических / Легендарных рамок!
    const FRAME_SVG_ORNAMENTS = {
        fr_emerald: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="46" fill="none" stroke="#22c55e" stroke-width="2.2" stroke-dasharray="8 4"/><g fill="#4ade80" stroke="#14532d" stroke-width="0.9"><path d="M50 2 C43 10 43 17 50 18 C57 17 57 10 50 2 Z"/><path d="M50 98 C43 90 43 83 50 82 C57 83 57 90 50 98 Z"/><path d="M2 50 C10 43 17 43 18 50 C17 57 10 57 2 50 Z"/><path d="M98 50 C90 43 83 43 82 50 C83 57 90 57 98 50 Z"/></g></svg>`,
        fr_frost: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#7dd3fc" stroke-width="2.2"/><g fill="#e0f2fe" stroke="#0284c7" stroke-width="1"><polygon points="50,0 55,13 50,18 45,13"/><polygon points="50,100 55,87 50,82 45,87"/><polygon points="0,50 13,45 18,50 13,55"/><polygon points="100,50 87,45 82,50 87,55"/></g></svg>`,
        fr_ruby: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#dc2626" stroke-width="2.8"/><circle cx="50" cy="50" r="41" fill="none" stroke="#fca5a5" stroke-width="0.9" stroke-dasharray="4 4"/><polygon points="50,1 57,10 50,19 43,10" fill="#ef4444" stroke="#fecaca" stroke-width="1.2"/><polygon points="50,99 57,90 50,81 43,90" fill="#ef4444" stroke="#fecaca" stroke-width="1.2"/></svg>`,
        fr_goldrune: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><circle cx="50" cy="50" r="46" fill="none" stroke="#facc15" stroke-width="2.4" stroke-dasharray="12 5 3 5"/><polygon points="50,2 54,10 46,10" fill="#fde047"/><polygon points="50,98 54,90 46,90" fill="#fde047"/><polygon points="2,50 10,46 10,54" fill="#fde047"/><polygon points="98,50 90,46 90,54" fill="#fde047"/></svg>`,
        fr_void: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><path d="M50 4 A46 46 0 0 1 96 50" fill="none" stroke="#c084fc" stroke-width="3.5" stroke-linecap="round"/><path d="M50 96 A46 46 0 0 1 4 50" fill="none" stroke="#7e22ce" stroke-width="3.5" stroke-linecap="round"/><circle cx="50" cy="4" r="3.5" fill="#f0abfc"/><circle cx="50" cy="96" r="3.5" fill="#f0abfc"/></svg>`,
        fr_astral: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><circle cx="50" cy="50" r="46" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="10 6"/><circle cx="50" cy="50" r="42" fill="none" stroke="#c084fc" stroke-width="1.4" stroke-dasharray="4 8"/><polygon points="50,0 53,9 62,12 53,15 50,24 47,15 38,12 47,9" fill="#fde047"/></svg>`,
        fr_prism: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><polygon points="50,2 84,16 98,50 84,84 50,98 16,84 2,50 16,16" fill="none" stroke="#f472b6" stroke-width="2.4"/><polygon points="50,7 80,20 93,50 80,80 50,93 20,80 7,50 20,20" fill="none" stroke="#38bdf8" stroke-width="1.4"/></svg>`,
        fr_dragonfire: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#f97316" stroke-width="3"/><path d="M10 38 C2 20 12 8 24 16 C18 24 20 32 24 38 Z" fill="#f97316" stroke="#fde047" stroke-width="1"/><path d="M90 38 C98 20 88 8 76 16 C82 24 80 32 76 38 Z" fill="#f97316" stroke="#fde047" stroke-width="1"/><polygon points="50,0 56,14 50,18 44,14" fill="#fde047" stroke="#ea580c" stroke-width="1"/></svg>`,
        fr_archmage: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="52" r="43" fill="none" stroke="#fde047" stroke-width="2.5"/><path d="M27 18 L34 3 L45 12 L50 0 L55 12 L66 3 L73 18 Z" fill="#facc15" stroke="#713f12" stroke-width="1.2"/><circle cx="50" cy="11" r="3" fill="#c084fc"/></svg>`,
        fr_celestial: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#fde047" stroke-width="2.6"/><path d="M3 50 Q12 24 26 24 Q14 40 16 50 Q14 60 26 76 Q12 76 3 50 Z" fill="#fef08a" stroke="#ca8a04" stroke-width="1"/><path d="M97 50 Q88 24 74 24 Q86 40 84 50 Q86 60 74 76 Q88 76 97 50 Z" fill="#fef08a" stroke="#ca8a04" stroke-width="1"/></svg>`
    };

    const COSMETICS = [
        // --- БАННЕРЫ ПРОФИЛЯ ---
        { id: 'bn_default',   type: 'banner', rarity: 'common',    name: 'Каменный очаг',      free: true,  cls: 'pp-bn-default',   icon: '🏰' },
        { id: 'bn_tavern',    type: 'banner', rarity: 'common',    name: 'Тёплая таверна',     unlockLv: 3, cls: 'pp-bn-tavern',    icon: '🍺' },
        { id: 'bn_forest',    type: 'banner', rarity: 'common',    name: 'Сумеречный лес',     cls: 'pp-bn-forest',    icon: '🌲' },
        { id: 'bn_frost',     type: 'banner', rarity: 'rare',      name: 'Ледяной пик',        cls: 'pp-bn-frost',     icon: '❄️' },
        { id: 'bn_crimson',   type: 'banner', rarity: 'rare',      name: 'Багровая цитадель',  cls: 'pp-bn-crimson',   icon: '🩸' },
        { id: 'bn_velvet',    type: 'banner', rarity: 'rare',      name: 'Королевский бархат', cls: 'pp-bn-velvet',    icon: '👑' },
        { id: 'bn_sakura',    type: 'banner', rarity: 'rare',      name: 'Лунная сакура',      cls: 'pp-bn-sakura',    icon: '🌸' },
        { id: 'bn_astral',    type: 'banner', rarity: 'epic',      name: 'Звёздный Астрал',    unlockLv: 6, cls: 'pp-bn-astral',    icon: '🌌' },
        { id: 'bn_emerald',   type: 'banner', rarity: 'epic',      name: 'Изумрудные врата',   cls: 'pp-bn-emerald',   icon: '💎' },
        { id: 'bn_shadow',    type: 'banner', rarity: 'epic',      name: 'Теневой орден',      cls: 'pp-bn-shadow',    icon: '🌙' },
        { id: 'bn_aurora',    type: 'banner', rarity: 'epic',      name: 'Северное сияние',    cls: 'pp-bn-aurora',    icon: '✨' },
        { id: 'bn_dragon',    type: 'banner', rarity: 'legendary', name: 'Драконье золото',    cls: 'pp-bn-dragon',    icon: '🐉' },
        { id: 'bn_celestial', type: 'banner', rarity: 'legendary', name: 'Небесный престол',   cls: 'pp-bn-celestial', icon: '☀️' },
        { id: 'bn_abyss',     type: 'banner', rarity: 'legendary', name: 'Разлом Бездны',      cls: 'pp-bn-abyss',     icon: '🔮' },
        { id: 'bn_averno',    type: 'banner', rarity: 'legendary', name: 'Врата Аверно',       cls: 'pp-bn-averno',    icon: '🔥' },
        { id: 'bn_starlib',   type: 'banner', rarity: 'legendary', name: 'Звёздный Архив',     cls: 'pp-bn-starlib',   icon: '📚' },

        // --- РАМКИ АВАТАРА ---
        { id: 'fr_default',    type: 'frame', rarity: 'common',    name: 'Базовая',            free: true,  cls: 'pp-fr-default',    icon: '⭕' },
        { id: 'fr_bronze',     type: 'frame', rarity: 'common',    name: 'Бронзовый щит',      unlockLv: 2, cls: 'pp-fr-bronze',     icon: '🛡️' },
        { id: 'fr_silver',     type: 'frame', rarity: 'common',    name: 'Серебро стража',     cls: 'pp-fr-silver',     icon: '⚔️' },
        { id: 'fr_emerald',    type: 'frame', rarity: 'rare',      name: 'Венок друида',       cls: 'pp-fr-emerald',    icon: '🌿' },
        { id: 'fr_frost',      type: 'frame', rarity: 'rare',      name: 'Морозный кристалл',  cls: 'pp-fr-frost',      icon: '❄️' },
        { id: 'fr_ruby',       type: 'frame', rarity: 'rare',      name: 'Рубиновый жар',      cls: 'pp-fr-ruby',       icon: '♦️' },
        { id: 'fr_goldrune',   type: 'frame', rarity: 'epic',      name: 'Золотой рунник',     unlockLv: 5, cls: 'pp-fr-goldrune',   icon: '✨' },
        { id: 'fr_void',       type: 'frame', rarity: 'epic',      name: 'Теневой вихрь',      cls: 'pp-fr-void',       icon: '🌀' },
        { id: 'fr_astral',     type: 'frame', rarity: 'epic',      name: 'Астральное сияние',  cls: 'pp-fr-astral',     icon: '🌌' },
        { id: 'fr_prism',      type: 'frame', rarity: 'legendary', name: 'Радужная призма',    cls: 'pp-fr-prism',      icon: '🌈' },
        { id: 'fr_dragonfire', type: 'frame', rarity: 'legendary', name: 'Пламя дракона',      cls: 'pp-fr-dragonfire', icon: '🔥' },
        { id: 'fr_archmage',   type: 'frame', rarity: 'legendary', name: 'Корона Архимага',    unlockLv: 10, cls: 'pp-fr-archmage',  icon: '👑' },
        { id: 'fr_celestial',  type: 'frame', rarity: 'legendary', name: 'Крылья Серафима',    cls: 'pp-fr-celestial',  icon: '🪽' },

        // --- ДИЗАЙНЕРСКИЕ СТИЛИ СООБЩЕНИЙ В ЧАТЕ ---
        { id: 'ch_default', type: 'chat', rarity: 'common',    name: 'Обычный стиль',    free: true,  cls: 'pp-ch-default', badge: '' },
        { id: 'ch_amber',   type: 'chat', rarity: 'common',    name: 'Тёплый свиток',    unlockLv: 3, cls: 'pp-ch-amber',   badge: '🕯️' },
        { id: 'ch_forest',  type: 'chat', rarity: 'common',    name: 'Лесной шёпот',     cls: 'pp-ch-forest',  badge: '🌿' },
        { id: 'ch_frost',   type: 'chat', rarity: 'rare',      name: 'Морозное стекло',  cls: 'pp-ch-frost',   badge: '❄️' },
        { id: 'ch_crimson', type: 'chat', rarity: 'rare',      name: 'Клятва паладина',  cls: 'pp-ch-crimson', badge: '⚔️' },
        { id: 'ch_arcane',  type: 'chat', rarity: 'epic',      name: 'Эфирный манускрипт',cls: 'pp-ch-arcane', badge: '🔮' },
        { id: 'ch_shadow',  type: 'chat', rarity: 'epic',      name: 'Чернила полуночи', cls: 'pp-ch-shadow',  badge: '🌙' },
        { id: 'ch_dragon',  type: 'chat', rarity: 'legendary', name: 'Драконье пламя',   unlockLv: 8, cls: 'pp-ch-dragon',  badge: '🐉' },
        { id: 'ch_royal',   type: 'chat', rarity: 'legendary', name: 'Королевский указ', cls: 'pp-ch-royal',   badge: '👑' },
        { id: 'ch_oracle',  type: 'chat', rarity: 'legendary', name: 'Звёздный оракул',  cls: 'pp-ch-oracle',  badge: '🌠' },

        // --- ДИЗАЙНЕРСКИЕ ПЛАШКИ-ТИТУЛЫ ---
        { id: 'tt_wanderer',    type: 'title', rarity: 'common',    name: 'Путник',                free: true,  icon: '🥾', cls: 'pp-tt-common' },
        { id: 'tt_regular',     type: 'title', rarity: 'common',    name: 'Завсегдатай таверны',   icon: '🍺', cls: 'pp-tt-common' },
        { id: 'tt_seeker',      type: 'title', rarity: 'common',    name: 'Искатель приключений',  unlockLv: 4, icon: '🧭', cls: 'pp-tt-common' },
        { id: 'tt_slayer',      type: 'title', rarity: 'rare',      name: 'Охотник на чудовищ',    icon: '⚔️', cls: 'pp-tt-rare-red' },
        { id: 'tt_loremaster',  type: 'title', rarity: 'rare',      name: 'Хранитель лора',        icon: '📜', cls: 'pp-tt-rare-blue' },
        { id: 'tt_storyteller', type: 'title', rarity: 'rare',      name: 'Сказитель хроник',      icon: '🪕', cls: 'pp-tt-rare-teal' },
        { id: 'tt_dicemaster',  type: 'title', rarity: 'epic',      name: 'Повелитель кубиков',    icon: '🎲', cls: 'pp-tt-epic-gold' },
        { id: 'tt_archmage',    type: 'title', rarity: 'epic',      name: 'Верховный чародей',     icon: '🔮', cls: 'pp-tt-epic-arcane' },
        { id: 'tt_dragonborn',  type: 'title', rarity: 'legendary', name: 'Драконоборец',          icon: '🐉', cls: 'pp-tt-leg-fire' },
        { id: 'tt_architect',   type: 'title', rarity: 'legendary', name: 'Архитектор Миров',      icon: '🌌', cls: 'pp-tt-leg-astral' },
        { id: 'tt_legend',      type: 'title', rarity: 'legendary', name: 'Легенда Притишья',      unlockLv: 10, icon: '👑', cls: 'pp-tt-leg-royal' },
        { id: 'tt_starlord',    type: 'title', rarity: 'legendary', name: 'Владыка Созвездий',     icon: '🌠', cls: 'pp-tt-leg-astral' }
    ];

    const COSMETIC_MAP = {};
    COSMETICS.forEach(c => { COSMETIC_MAP[c.id] = c; });

    // 4 отдельных тематических Кейса за Эфирную пыль (рулетка CS-стиля)
    const DUST_CASES = [
        {
            id: 'case_wanderer', icon: '📦', name: 'Кейс Странника', cost: 50, accent: '#94a3b8',
            desc: 'Бюджетный кейс с шансом поймать редкую или эпическую косметику.',
            weights: { common: 52, rare: 34, epic: 11, legendary: 3 }, filterType: null
        },
        {
            id: 'case_visual', icon: '🖼️', name: 'Кейс Облика (Баннеры и Рамки)', cost: 110, accent: '#38bdf8',
            desc: 'Выпадают только баннеры профиля и венцы-рамки для аватара (Редкая+ в 68%).',
            weights: { common: 32, rare: 42, epic: 20, legendary: 6 }, filterType: ['banner', 'frame']
        },
        {
            id: 'case_archmage', icon: '💎', name: 'Ларец Архимага', cost: 160, accent: '#c084fc',
            desc: 'Гарантированно Редкая косметика и выше! Высокий шанс Эпика и Легендарки.',
            weights: { common: 0, rare: 50, epic: 36, legendary: 14 }, filterType: null
        },
        {
            id: 'case_dragon', icon: '🐉', name: 'Сокровищница Дракона', cost: 340, accent: '#fbbf24',
            desc: 'Элитный сундук: только Эпическая и Легендарная косметика (45% Легендарка!).',
            weights: { common: 0, rare: 0, epic: 55, legendary: 45 }, filterType: null
        }
    ];

    const ALL_DND_CLASSES = [
        { id: 'Варвар', icon: '🪓' }, { id: 'Бард', icon: '🪕' }, { id: 'Воин', icon: '⚔️' },
        { id: 'Волшебник', icon: '📖' }, { id: 'Друид', icon: '🌿' }, { id: 'Жрец', icon: '✝️' },
        { id: 'Колдун', icon: '👁️' }, { id: 'Монах', icon: '🥋' }, { id: 'Паладин', icon: '🛡️' },
        { id: 'Плут', icon: '🗡️' }, { id: 'Следопыт', icon: '🏹' }, { id: 'Чародей', icon: '🔥' }
    ];
    const FAV_ROLES = ['🛡️ Танк', '⚔️ Урон (ДД)', '💚 Поддержка / Хил', '🎭 Социал и Отыгрыш', '👑 Гейм-Мастер', '🎲 Универсал'];
    const FAV_STYLES = ['📜 Сюжет и лор', '⚔️ Тактика и бои', '🕵️ Детектив и тайны', '😂 Весёлый хаос', '🩸 Тёмное фэнтези', '🧭 Песочница'];
    const EXP_LEVELS = ['🌱 Новичок', '🥾 Играл пару раз', '⚔️ Опытный игрок', '👑 Ветеран / Мастер'];

    // ================================================================
    // 2. УРОВНИ, ПРОЗРАЧНЫЕ ИСТОЧНИКИ XP И БАЛАНСНЫЕ ЛИМИТЫ
    // ================================================================
    function XP_FOR_LEVEL(lv) {
        if (lv <= 1) return 0;
        let total = 0;
        for (let i = 1; i < lv; i++) total += 80 + i * 45;
        return total;
    }

    function CALC_PROFILE_LEVEL(xp) {
        const val = Math.max(0, parseInt(xp, 10) || 0);
        let lv = 1;
        while (lv < 30 && val >= XP_FOR_LEVEL(lv + 1)) lv++;
        const curFloor = XP_FOR_LEVEL(lv);
        const nextCeil = XP_FOR_LEVEL(lv + 1);
        const pct = lv >= 30 ? 100 : Math.max(0, Math.min(100, Math.round(((val - curFloor) / Math.max(1, nextCeil - curFloor)) * 100)));
        return { level: lv, xp: val, curFloor, nextCeil, pct };
    }

    function GET_ACCOUNT_LIMITS(level, isAdmin = false) {
        if (isAdmin) return { heroes: 999, rooms: 999, templates: 999, customBanner: true, isUnlimited: true };
        const lv = Math.max(1, parseInt(level, 10) || 1);
        let heroes = 4, rooms = 2, templates = 3;
        if (lv >= 2) heroes += 1;
        if (lv >= 3) rooms += 1;
        if (lv >= 4) heroes += 1;
        if (lv >= 5) { rooms += 1; templates += 2; }
        if (lv >= 6) heroes += 2;
        if (lv >= 8) { rooms += 2; templates += 3; }
        if (lv >= 10) { heroes = 20; rooms = 12; templates = 15; }
        return { heroes, rooms, templates, customBanner: lv >= 5, isUnlimited: false };
    }

    const LEVEL_MILESTONES = [
        { lv: 2,  reward: '🛡️ Рамка «Бронзовый щит» • 5 слотов героев' },
        { lv: 3,  reward: '🍺 Баннер «Тёплая таверна» • 🕯️ Стиль чата • 3 комнаты ГМ' },
        { lv: 4,  reward: '🏷️ Титул «Искатель» • +100 ✨ пыли • 6 слотов героев' },
        { lv: 5,  reward: '📷 Свой баннер картинкой • ✨ Рамка «Золотой рунник» • 4 комнаты' },
        { lv: 6,  reward: '🌌 Баннер «Звёздный Астрал» • 8 слотов героев' },
        { lv: 8,  reward: '🐉 Легендарный стиль чата «Драконье пламя» • 6 комнат ГМ' },
        { lv: 10, reward: '👑 Корона Архимага • Титул «Легенда Притишья» • 20 героев / 12 комнат' }
    ];

    const XP_SOURCES_GUIDE = [
        { icon: '☀️', label: 'Ежедневный визит в Таверну (МСК)', xp: '+35 XP', cap: '1 раз/день' },
        { icon: '🏰', label: 'Завершение игровой сессии',        xp: '+60 XP', cap: 'без лимита' },
        { icon: '🧭', label: 'Прохождение мини-тестов D&D',      xp: '+35–50 XP', cap: 'за каждый тест' },
        { icon: '🌐', label: 'Публикация шаблона (герой / Мастерская)', xp: '+40–45 XP', cap: 'за публикацию' },
        { icon: '⬆️', label: 'Повышение уровня героя / новая кампания', xp: '+30 XP', cap: 'за событие' },
        { icon: '🏛️', label: 'Новая тема на Форуме или пост в Ленте', xp: '+25 XP', cap: 'до 2 раз/день' },
        { icon: '🌠', label: 'Призывы Гачи и открытие Кейсов',   xp: '+15–75 XP', cap: '+бонус за дубли' },
        { icon: '💬', label: 'Общение в Таверне, ответы на форуме, лайки', xp: '+5–8 XP', cap: 'до 5 раз/день' }
    ];

    // ================================================================
    // 3. МОСКОВСКОЕ ВРЕМЯ (МСК, UTC+3) ПО СЕРВЕРУ FIREBASE
    // ================================================================
    window._ppServerOffsetMs = 0;
    window._ppServerTimeSynced = false;
    let mskCountdownTimer = null;

    function SYNC_SERVER_TIME() {
        const bindOffset = () => {
            if (window.firebase && firebase.apps && firebase.apps.length) {
                firebase.database().ref('.info/serverTimeOffset').on('value', snap => {
                    const off = snap.val();
                    if (typeof off === 'number' && !isNaN(off)) {
                        window._ppServerOffsetMs = off;
                        window._ppServerTimeSynced = true;
                        UPDATE_MSK_TIMERS_IN_DOM();
                    }
                });
                return true;
            }
            return false;
        };
        if (!bindOffset()) {
            const t = setInterval(() => { if (bindOffset()) clearInterval(t); }, 600);
            setTimeout(() => clearInterval(t), 20000);
        }
        fetch(`${FB_ROOT}/_time_ping.json`, { method: 'GET' })
            .then(r => {
                const dateHdr = r.headers && r.headers.get('Date');
                if (dateHdr && !window._ppServerTimeSynced) {
                    const srv = Date.parse(dateHdr);
                    if (!isNaN(srv)) {
                        window._ppServerOffsetMs = srv - Date.now();
                        window._ppServerTimeSynced = true;
                    }
                }
            }).catch(() => {});
    }

    function NOW_SERVER_MS() { return Date.now() + (window._ppServerOffsetMs || 0); }

    function GET_MSK_PARTS(serverMs) {
        const ms = (serverMs !== undefined ? serverMs : NOW_SERVER_MS()) + 3 * 3600 * 1000;
        const d = new Date(ms);
        const Y = d.getUTCFullYear(), M = d.getUTCMonth() + 1, D = d.getUTCDate();
        const H = d.getUTCHours(), Min = d.getUTCMinutes(), Sec = d.getUTCSeconds();
        const pad = n => String(n).padStart(2, '0');

        const dayKey = `${Y}-${pad(M)}-${pad(D)}`;
        const monthKey = `${Y}-${pad(M)}`;
        const dow = d.getUTCDay();
        const daysSinceMon = (dow + 6) % 7;
        const monStartMs = Date.UTC(Y, M - 1, D - daysSinceMon, 0, 0, 0);
        const monD = new Date(monStartMs);
        const weekKey = `W_${monD.getUTCFullYear()}-${pad(monD.getUTCMonth() + 1)}-${pad(monD.getUTCDate())}`;

        const nextDayMs = Date.UTC(Y, M - 1, D + 1, 0, 0, 0);
        const nextWeekMs = monStartMs + 7 * 86400 * 1000;
        const nextMonthMs = Date.UTC(Y, M, 1, 0, 0, 0);

        return {
            ms, dayKey, weekKey, monthKey,
            clockStr: `${pad(H)}:${pad(Min)}:${pad(Sec)} МСК`,
            dateStr: `${pad(D)}.${pad(M)}.${Y}`,
            remDay: Math.max(0, nextDayMs - ms),
            remWeek: Math.max(0, nextWeekMs - ms),
            remMonth: Math.max(0, nextMonthMs - ms)
        };
    }

    function FORMAT_REMAINING(ms) {
        const totSec = Math.max(0, Math.floor(ms / 1000));
        const days = Math.floor(totSec / 86400);
        const hrs = Math.floor((totSec % 86400) / 3600);
        const mins = Math.floor((totSec % 3600) / 60);
        const secs = totSec % 60;
        const pad = n => String(n).padStart(2, '0');
        if (days > 0) return `${days}д ${pad(hrs)}ч ${pad(mins)}м`;
        return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }

    // ================================================================
    // 4. КЭШ И СОСТОЯНИЕ UI (С СОХРАНЕНИЕМ СКОРОСТИ: ОБЫЧНОЕ / БЫСТРОЕ)
    // ================================================================
    let savedSpeed = 'normal';
    try {
        const sp = localStorage.getItem(LS_SPEED_KEY);
        if (sp === 'fast' || sp === 'normal') savedSpeed = sp;
    } catch (e) {}

    window._ppCache = {};
    window._ppUi = {
        subTab: 'overview',      // 'overview' | 'customize' | 'gacha' | 'cases' | 'tests' | 'progress'
        custCat: 'banner',       // 'banner' | 'frame' | 'chat' | 'title'
        animSpeed: savedSpeed,   // 'normal' | 'fast'
        editingFavs: false,
        caseSpinning: false,
        caseLastDrop: null,
        inspectCaseId: null,
        gachaLastDrops: null,    // [{ item, isDup, dustGain, xpGain }]
        activeTest: null,
        testStep: 0,
        testScores: null
    };
    let ppCloudBound = false;
    let xpToastTimer = null;

    window.PP_SET_ANIM_SPEED = function(speed) {
        window._ppUi.animSpeed = (speed === 'fast') ? 'fast' : 'normal';
        try { localStorage.setItem(LS_SPEED_KEY, window._ppUi.animSpeed); } catch (e) {}
        RENDER_LOBBY_HTML();
    };

    function DEFAULT_PP_DATA() {
        return {
            xp: 0,
            dust: 0,
            unlocked: ['bn_default', 'fr_default', 'ch_default', 'tt_wanderer'],
            equipped: { banner: 'bn_default', frame: 'fr_default', chat: 'ch_default', title: 'tt_wanderer', customBannerImg: '' },
            gacha: { lastDaily: '', lastWeekly: '', lastMonthly: '', totalRolls: 0, pityEpic: 0, pityLeg: 0 },
            dailyCaps: { day: '', chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false },
            tests: { dndClass: null, alignment: null, dndRace: null, showBadges: true },
            favs: { classes: [], role: '', style: '', exp: '', motto: '' }
        };
    }

    function IS_LOGIN_ADMIN(loginKey) {
        const k = SAFE_KEY(loginKey);
        if (!k) return false;
        if (k === CUR_LOGIN() && IS_BYPASS_ADMIN()) return true;
        try {
            const admins = (typeof window.GET_SITE_ADMINS === 'function') ? window.GET_SITE_ADMINS() : ['lwolf'];
            return Array.isArray(admins) && admins.map(SAFE_KEY).includes(k);
        } catch (e) { return false; }
    }

    function GET_PP(login) {
        const key = SAFE_KEY(login);
        const raw = (key && window._ppCache[key]) ? window._ppCache[key] : {};
        const def = DEFAULT_PP_DATA();
        const isAdmOwner = IS_LOGIN_ADMIN(key);

        const res = {
            xp: Number(raw.xp) || 0,
            dust: Number(raw.dust) || 0,
            unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.slice() : def.unlocked.slice(),
            equipped: Object.assign({}, def.equipped, raw.equipped || {}),
            gacha: Object.assign({}, def.gacha, raw.gacha || {}),
            dailyCaps: Object.assign({}, def.dailyCaps, raw.dailyCaps || {}),
            tests: Object.assign({}, def.tests, raw.tests || {}),
            favs: Object.assign({}, def.favs, raw.favs || {})
        };
        if (!Array.isArray(res.favs.classes)) res.favs.classes = [];

        const lv = CALC_PROFILE_LEVEL(res.xp).level;
        COSMETICS.forEach(c => {
            if ((isAdmOwner || c.free || (c.unlockLv && lv >= c.unlockLv)) && !res.unlocked.includes(c.id)) {
                res.unlocked.push(c.id);
            }
        });
        return res;
    }

    function SAVE_MY_PP(nextData) {
        const key = CUR_LOGIN();
        if (!key) return;
        window._ppCache[key] = nextData;
        try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(window._ppCache)); } catch (e) {}
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/user_profile_plus/${key}`).set(nextData).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_profile_plus/${encodeURIComponent(key)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nextData)
            }).catch(() => {});
        }
    }

    function SHOW_XP_TOAST(title, subtitle, accent = '#d2b278') {
        let box = document.getElementById('pp-xp-toast');
        if (!box) {
            box = document.createElement('div');
            box.id = 'pp-xp-toast';
            box.style.cssText = 'position:fixed; bottom:20px; left:20px; max-width:340px; background:var(--ui-panel,#221f1c); border:2px solid #d2b278; border-radius:11px; padding:10px 14px; color:var(--ui-text,#e5e0d7); box-shadow:0 12px 30px rgba(0,0,0,0.88); z-index:96200; text-align:left; pointer-events:auto; cursor:pointer;';
            box.onclick = () => { box.style.display = 'none'; };
            document.body.appendChild(box);
        }
        box.style.borderColor = accent;
        box.innerHTML = `<div style="font-weight:700; color:${accent}; font-size:0.9rem;">${title}</div>${subtitle ? `<div style="font-size:0.8rem; color:var(--ui-muted,#aaa); margin-top:2px;">${subtitle}</div>` : ''}`;
        box.style.display = 'block';
        if (xpToastTimer) clearTimeout(xpToastTimer);
        xpToastTimer = setTimeout(() => { if (box) box.style.display = 'none'; }, 5200);
    }

    window.PP_ADD_XP = function(amount, reason, capField, capMax) {
        const key = CUR_LOGIN();
        if (!key || !amount || amount <= 0) return false;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();

        if (data.dailyCaps.day !== msk.dayKey) {
            data.dailyCaps = { day: msk.dayKey, chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false };
        }
        if (capField) {
            if (capMax === 1 && data.dailyCaps[capField]) return false;
            if (typeof capMax === 'number' && capMax > 1) {
                if ((data.dailyCaps[capField] || 0) >= capMax) return false;
                data.dailyCaps[capField] = (data.dailyCaps[capField] || 0) + 1;
            } else if (capMax === 1) {
                data.dailyCaps[capField] = true;
            }
        }

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.xp += Math.round(amount);
        const newLv = CALC_PROFILE_LEVEL(data.xp).level;

        const newlyUnlocked = [];
        if (newLv > oldLv) {
            COSMETICS.forEach(c => {
                if (c.unlockLv && c.unlockLv <= newLv && !data.unlocked.includes(c.id)) {
                    data.unlocked.push(c.id);
                    newlyUnlocked.push(c.name);
                }
            });
            if (newLv >= 4 && oldLv < 4) data.dust += 100;
        }
        SAVE_MY_PP(data);

        if (newLv > oldLv) {
            const rewardStr = newlyUnlocked.length ? `Открыто: ${newlyUnlocked.join(', ')}` : 'Новые слоты и награды уже ждут в Профиле!';
            SHOW_XP_TOAST(`🎉 Уровень профиля ${newLv}! (+${amount} XP)`, rewardStr, '#6cb878');
        } else if (reason && amount >= 20) {
            SHOW_XP_TOAST(`✨ +${amount} XP профиля`, reason, '#d2b278');
        }
        return true;
    };

    function CHECK_DAILY_VISIT_BONUS() {
        const key = CUR_LOGIN();
        if (!key || !window._ppServerTimeSynced) return;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();
        if (data.dailyCaps.day !== msk.dayKey || !data.dailyCaps.visitDone) {
            window.PP_ADD_XP(35, `Ежедневный визит в Таверну (${msk.dateStr} МСК)`, 'visitDone', 1);
        }
    }

    function COUNT_FREE_GACHA_READY(login) {
        const data = GET_PP(login || CUR_LOGIN());
        const msk = GET_MSK_PARTS();
        let n = 0;
        if (data.gacha.lastDaily !== msk.dayKey) n++;
        if (data.gacha.lastWeekly !== msk.weekKey) n++;
        if (data.gacha.lastMonthly !== msk.monthKey) n++;
        return n;
    }

    function SYNC_PP_CLOUD() {
        try {
            const raw = localStorage.getItem(LS_CACHE_KEY);
            if (raw) window._ppCache = JSON.parse(raw) || {};
        } catch (e) {}

        fetch(`${FB_ROOT}/user_profile_plus.json`)
            .then(r => r.ok ? r.json() : null)
            .then(val => {
                if (val && typeof val === 'object') {
                    window._ppCache = Object.assign({}, window._ppCache, val);
                    try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(window._ppCache)); } catch (e) {}
                    CHECK_DAILY_VISIT_BONUS();
                    APPLY_DYNAMIC_DECORATIONS();
                }
            }).catch(() => {});

        const attach = () => {
            if (ppCloudBound) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                ppCloudBound = true;
                firebase.database().ref('campaign_v2/user_profile_plus').on('value', snap => {
                    const val = snap.val();
                    if (val && typeof val === 'object') {
                        window._ppCache = val;
                        try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(val)); } catch (e) {}
                        CHECK_DAILY_VISIT_BONUS();
                        APPLY_DYNAMIC_DECORATIONS();
                    }
                });
                return true;
            }
            return false;
        };
        if (!attach()) {
            const t = setInterval(() => { if (attach()) clearInterval(t); }, 650);
            setTimeout(() => clearInterval(t), 20000);
        }
    }

    // ================================================================
    // 5. CSS: ПРЕМИУМ-ГРАФОН (SVG-БАННЕРЫ, ВЕНЦЫ, ТИТУЛЫ, ЧАТ, ГАЧА, КЕЙСЫ)
    // ================================================================
    function ENSURE_PP_CSS() {
        if (document.getElementById('profile-plus-css')) return;
        const st = document.createElement('style');
        st.id = 'profile-plus-css';
        st.textContent = `
            @keyframes ppBgFlow {
                0%   { background-position: 0% 50%; }
                50%  { background-position: 100% 50%; }
                100% { background-position: 0% 50%; }
            }
            @keyframes ppShimmerSweep {
                0%   { transform: translateX(-140%) skewX(-22deg); }
                100% { transform: translateX(260%) skewX(-22deg); }
            }
            @keyframes ppSpinSlow {
                0%   { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            @keyframes ppGlowPulse {
                0%, 100% { filter: drop-shadow(0 0 5px rgba(245,158,11,0.65)); }
                50%      { filter: drop-shadow(0 0 15px rgba(251,191,36,1)); }
            }
            @keyframes ppVoidPulse {
                0%, 100% { box-shadow: 0 0 0 2px #9333ea, 0 0 12px rgba(147,51,234,0.65); }
                50%      { box-shadow: 0 0 0 3px #d8b4fe, 0 0 22px rgba(192,132,252,0.95); }
            }
            @keyframes ppPrismHue {
                0%   { border-color: #f43f5e; box-shadow: 0 0 18px rgba(244,63,94,0.85); }
                33%  { border-color: #38bdf8; box-shadow: 0 0 18px rgba(56,189,248,0.85); }
                66%  { border-color: #c084fc; box-shadow: 0 0 18px rgba(192,132,252,0.85); }
                100% { border-color: #f43f5e; box-shadow: 0 0 18px rgba(244,63,94,0.85); }
            }
            @keyframes ppRevealPop {
                0%   { opacity: 0; transform: scale(0.82) translateY(14px); }
                65%  { opacity: 1; transform: scale(1.03) translateY(-2px); }
                100% { opacity: 1; transform: scale(1) translateY(0); }
            }
            @keyframes ppConfettiFall {
                0%   { opacity: 1; transform: translate(0, 0) rotate(0deg) scale(1); }
                100% { opacity: 0; transform: translate(var(--cx), var(--cy)) rotate(340deg) scale(0.35); }
            }
            @keyframes ppMeteorFall {
                0%   { transform: translate(-48vw, -46vh) scale(0.45); opacity: 0; }
                15%  { opacity: 1; }
                88%  { transform: translate(0, 0) scale(1.15); opacity: 1; }
                100% { transform: translate(2vw, 2vh) scale(2.4); opacity: 0; }
            }
            @keyframes ppFlashBurst {
                0%   { opacity: 0; transform: scale(0.2); }
                35%  { opacity: 0.95; transform: scale(1.5); }
                100% { opacity: 0; transform: scale(3.2); }
            }

            /* === ПРЕМИУМ-БАННЕРЫ С SVG-АРТАМИ === */
            .pp-bn-base { position: relative; overflow: hidden; }
            .pp-bn-base > *:not(.pp-bn-svg) { position: relative; z-index: 2; }
            .pp-bn-svg {
                position: absolute; inset: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: 1;
            }
            .pp-bn-base::after {
                content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 1;
                background: linear-gradient(120deg, transparent 36%, rgba(255,255,255,0.07) 50%, transparent 64%);
                animation: ppShimmerSweep 8s ease-in-out infinite;
            }
            .pp-bn-default   { background: linear-gradient(135deg, #27221c 0%, #151311 100%) !important; }
            .pp-bn-tavern    { background: radial-gradient(circle at 82% 22%, rgba(245,158,11,0.42), transparent 52%), linear-gradient(135deg, #3c2210 0%, #17100b 100%) !important; }
            .pp-bn-forest    { background: radial-gradient(circle at 78% 18%, rgba(74,222,128,0.28), transparent 48%), linear-gradient(135deg, #132c1e 0%, #0b1410 100%) !important; }
            .pp-bn-frost     { background: radial-gradient(circle at 78% 16%, rgba(125,211,252,0.48), transparent 54%), linear-gradient(135deg, #0e2c44 0%, #0a1420 100%) !important; }
            .pp-bn-crimson   { background: radial-gradient(circle at 85% 24%, rgba(239,68,68,0.48), transparent 52%), linear-gradient(135deg, #421118 0%, #140a0c 100%) !important; }
            .pp-bn-velvet    { background: radial-gradient(circle at 20% 18%, rgba(250,204,21,0.28), transparent 50%), linear-gradient(135deg, #36174d 0%, #130b1c 100%) !important; }
            .pp-bn-sakura    { background: radial-gradient(circle at 82% 22%, rgba(244,114,182,0.45), transparent 52%), linear-gradient(135deg, #3c1833 0%, #150e1c 100%) !important; }
            .pp-bn-astral    { background: radial-gradient(circle at 20% 22%, rgba(168,85,247,0.48), transparent 45%), radial-gradient(circle at 82% 72%, rgba(56,189,248,0.42), transparent 48%), linear-gradient(120deg, #141030, #1f1342, #0b182c) !important; background-size: 160% 160% !important; animation: ppBgFlow 12s ease infinite; }
            .pp-bn-emerald   { background: radial-gradient(circle at 82% 25%, rgba(16,185,129,0.52), transparent 50%), linear-gradient(135deg, #0a362a 0%, #081713 100%) !important; }
            .pp-bn-shadow    { background: radial-gradient(circle at 80% 25%, rgba(139,92,246,0.45), transparent 48%), linear-gradient(135deg, #1d1230 0%, #08070e 100%) !important; }
            .pp-bn-aurora    { background: linear-gradient(125deg, #0d2b36, #144d40, #282458, #0f2332) !important; background-size: 240% 240% !important; animation: ppBgFlow 9s ease infinite; }
            .pp-bn-dragon    { background: radial-gradient(circle at 82% 20%, rgba(251,191,36,0.55), transparent 48%), radial-gradient(circle at 18% 82%, rgba(220,38,38,0.48), transparent 52%), linear-gradient(125deg, #4b2009, #2f1008, #190a06) !important; background-size: 170% 170% !important; animation: ppBgFlow 10s ease infinite; }
            .pp-bn-celestial { background: radial-gradient(circle at 50% 0%, rgba(254,240,138,0.52), transparent 56%), radial-gradient(circle at 85% 85%, rgba(56,189,248,0.45), transparent 50%), linear-gradient(130deg, #2d2448, #1b243c, #111220) !important; background-size: 180% 180% !important; animation: ppBgFlow 11s ease infinite; }
            .pp-bn-abyss     { background: radial-gradient(circle at 75% 30%, rgba(217,70,239,0.52), transparent 46%), radial-gradient(circle at 25% 70%, rgba(225,29,72,0.45), transparent 48%), linear-gradient(125deg, #2b0c34, #12081e, #2d0b1d) !important; background-size: 200% 200% !important; animation: ppBgFlow 8s ease infinite; }
            .pp-bn-averno    { background: radial-gradient(circle at 85% 30%, rgba(249,115,22,0.58), transparent 48%), radial-gradient(circle at 20% 80%, rgba(185,28,28,0.52), transparent 52%), linear-gradient(130deg, #3c1008, #1e0907, #441608) !important; background-size: 180% 180% !important; animation: ppBgFlow 9s ease infinite; }
            .pp-bn-starlib   { background: radial-gradient(circle at 82% 38%, rgba(250,204,21,0.4), transparent 45%), radial-gradient(circle at 20% 20%, rgba(99,102,241,0.42), transparent 52%), linear-gradient(135deg, #1b1736 0%, #241914 55%, #120f1e 100%) !important; }

            /* === РАМКИ + SVG-ВЕНЦЫ АВАТАРА === */
            .pp-av-stage {
                position: relative; display: inline-flex; align-items: center; justify-content: center;
                flex-shrink: 0; vertical-align: middle;
            }
            .pp-fr-svg {
                position: absolute; inset: -16%; width: 132%; height: 132%;
                pointer-events: none; z-index: 4;
            }
            .pp-fr-spin { animation: ppSpinSlow 14s linear infinite; }
            .pp-fr-default    { border: 2px solid var(--ui-accent, #d2b278) !important; }
            .pp-fr-bronze     { border: 3px solid #cd7f32 !important; box-shadow: 0 0 0 2px rgba(205,127,50,0.4), 0 4px 12px rgba(0,0,0,0.65) !important; }
            .pp-fr-silver     { border: 3px solid #e2e8f0 !important; box-shadow: 0 0 0 2px rgba(203,213,225,0.45), 0 0 12px rgba(226,232,240,0.5) !important; }
            .pp-fr-emerald    { border: 2.5px solid #22c55e !important; box-shadow: 0 0 14px rgba(16,185,129,0.65) !important; }
            .pp-fr-frost      { border: 2.5px solid #38bdf8 !important; box-shadow: 0 0 16px rgba(56,189,248,0.75) !important; }
            .pp-fr-ruby       { border: 2.5px solid #ef4444 !important; box-shadow: 0 0 16px rgba(220,38,38,0.75) !important; }
            .pp-fr-goldrune   { border: 2.5px solid #facc15 !important; box-shadow: 0 0 18px rgba(234,179,8,0.85) !important; }
            .pp-fr-void       { border: 2.5px solid #a855f7 !important; animation: ppVoidPulse 2.4s ease-in-out infinite; }
            .pp-fr-astral     { border: 2.5px solid #60a5fa !important; box-shadow: 0 0 18px rgba(96,165,250,0.85) !important; }
            .pp-fr-prism      { border: 3px solid #f43f5e !important; animation: ppPrismHue 4s linear infinite; }
            .pp-fr-dragonfire { border: 3px solid #f97316 !important; box-shadow: 0 0 20px rgba(249,115,22,0.92) !important; animation: ppGlowPulse 2.1s ease-in-out infinite; }
            .pp-fr-archmage   { border: 3px solid #fde047 !important; box-shadow: 0 0 22px rgba(250,204,21,0.95) !important; animation: ppGlowPulse 1.9s ease-in-out infinite; }
            .pp-fr-celestial  { border: 3px solid #fef08a !important; box-shadow: 0 0 22px rgba(254,240,138,0.95) !important; animation: ppGlowPulse 2.2s ease-in-out infinite; }

            /* === ДИЗАЙНЕРСКИЕ ПЛАШКИ-ТИТУЛЫ (НЕ НАБРОСОК!) === */
            .pp-title-pill {
                position: relative; display: inline-flex; align-items: center; gap: 5px;
                padding: 3px 11px; border-radius: 999px; font-size: 0.77rem; font-weight: 800;
                letter-spacing: 0.25px; overflow: hidden; white-space: nowrap;
                vertical-align: middle;
            }
            .pp-tt-common {
                background: linear-gradient(180deg, #2b2620 0%, #191613 100%);
                border: 1px solid #7c6f5d; color: #e2d8c8;
                box-shadow: inset 0 1px 0 rgba(255,255,255,0.12), 0 2px 6px rgba(0,0,0,0.45);
            }
            .pp-tt-rare-red {
                background: linear-gradient(135deg, #4b151a 0%, #240c10 100%);
                border: 1px solid #f87171; color: #fecaca;
                box-shadow: inset 0 1px 0 rgba(254,202,202,0.28), 0 0 10px rgba(239,68,68,0.35);
            }
            .pp-tt-rare-blue {
                background: linear-gradient(135deg, #0f2f4a 0%, #0b1929 100%);
                border: 1px solid #38bdf8; color: #bae6fd;
                box-shadow: inset 0 1px 0 rgba(186,230,253,0.3), 0 0 10px rgba(56,189,248,0.35);
            }
            .pp-tt-rare-teal {
                background: linear-gradient(135deg, #113a35 0%, #0a1f1d 100%);
                border: 1px solid #2dd4bf; color: #ccfbf1;
                box-shadow: inset 0 1px 0 rgba(153,246,228,0.28), 0 0 10px rgba(45,212,191,0.32);
            }
            .pp-tt-epic-gold {
                background: linear-gradient(125deg, #3c2a0c, #5c3c0e, #241908);
                border: 1.5px solid #facc15; color: #fef08a;
                box-shadow: inset 0 0 10px rgba(250,204,21,0.25), 0 0 14px rgba(234,179,8,0.45);
            }
            .pp-tt-epic-arcane {
                background: linear-gradient(125deg, #2e1065, #581c87, #1e1038);
                border: 1.5px solid #c084fc; color: #f3e8ff;
                box-shadow: inset 0 0 10px rgba(192,132,252,0.3), 0 0 14px rgba(168,85,247,0.52);
            }
            .pp-tt-epic-gold::after, .pp-tt-epic-arcane::after,
            .pp-tt-leg-fire::after, .pp-tt-leg-astral::after, .pp-tt-leg-royal::after {
                content: ''; position: absolute; inset: 0; pointer-events: none;
                background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.28) 50%, transparent 70%);
                animation: ppShimmerSweep 3.8s ease-in-out infinite;
            }
            .pp-tt-leg-fire {
                background: linear-gradient(120deg, #5c1609, #9a3412, #450a0a);
                background-size: 200% 200%; animation: ppBgFlow 5s ease infinite;
                border: 1.5px solid #fbbf24; color: #fef08a;
                text-shadow: 0 0 8px rgba(251,191,36,0.75);
                box-shadow: inset 0 0 12px rgba(249,115,22,0.42), 0 0 16px rgba(245,158,11,0.65);
            }
            .pp-tt-leg-astral {
                background: linear-gradient(120deg, #1e1b4b, #4c1d95, #0c4a6e);
                background-size: 220% 220%; animation: ppBgFlow 6s ease infinite;
                border: 1.5px solid #7dd3fc; color: #f0f9ff;
                text-shadow: 0 0 9px rgba(125,211,252,0.85);
                box-shadow: inset 0 0 12px rgba(168,85,247,0.45), 0 0 16px rgba(56,189,248,0.62);
            }
            .pp-tt-leg-royal {
                background: linear-gradient(120deg, #422006, #854d0e, #3b0764);
                background-size: 220% 220%; animation: ppBgFlow 5.5s ease infinite;
                border: 1.5px solid #fde047; color: #fef9c3;
                text-shadow: 0 0 10px rgba(253,224,71,0.9);
                box-shadow: inset 0 0 12px rgba(250,204,21,0.38), 0 0 18px rgba(250,204,21,0.72);
            }

            /* === ДИЗАЙНЕРСКИЕ СТИЛИ ЧАТА (ЦЕЛЬНЫЕ КАРТОЧКИ-СВИТКИ С ПЕЧАТЯМИ) === */
            .pp-ch-styled { position: relative; overflow: hidden; border-radius: 10px !important; }
            .pp-ch-styled::after {
                content: attr(data-ch-mark);
                position: absolute; right: 10px; bottom: -4px; font-size: 2.15rem;
                opacity: 0.13; pointer-events: none; filter: saturate(1.2);
            }
            .pp-ch-amber {
                border: 1px solid rgba(217,119,6,0.65) !important;
                border-left: 4px solid #f59e0b !important;
                background: radial-gradient(circle at 96% 10%, rgba(245,158,11,0.22), transparent 45%), linear-gradient(90deg, rgba(180,83,9,0.22), #211c16 60%) !important;
                box-shadow: inset 0 1px 0 rgba(253,230,138,0.14);
            }
            .pp-ch-forest {
                border: 1px solid rgba(34,197,94,0.55) !important;
                border-left: 4px solid #22c55e !important;
                background: radial-gradient(circle at 95% 20%, rgba(74,222,128,0.2), transparent 45%), linear-gradient(90deg, rgba(21,128,61,0.22), #151e18 62%) !important;
            }
            .pp-ch-frost {
                border: 1px solid rgba(125,211,252,0.7) !important;
                border-left: 4px solid #38bdf8 !important;
                background: radial-gradient(circle at 94% 12%, rgba(186,230,253,0.28), transparent 44%), linear-gradient(100deg, rgba(14,116,144,0.28), #121c26 65%) !important;
                box-shadow: inset 0 0 14px rgba(56,189,248,0.14), 0 3px 10px rgba(2,132,199,0.16);
            }
            .pp-ch-crimson {
                border: 1px solid rgba(248,113,113,0.7) !important;
                border-left: 4px solid #ef4444 !important;
                background: radial-gradient(circle at 94% 15%, rgba(239,68,68,0.28), transparent 46%), linear-gradient(100deg, rgba(153,27,27,0.34), #221315 65%) !important;
                box-shadow: inset 0 1px 0 rgba(254,202,202,0.16), 0 3px 10px rgba(220,38,38,0.18);
            }
            .pp-ch-arcane {
                border: 1px solid rgba(192,132,252,0.78) !important;
                border-left: 4px solid #c084fc !important;
                background: radial-gradient(circle at 92% 18%, rgba(192,132,252,0.34), transparent 46%), linear-gradient(105deg, rgba(107,33,168,0.36), #1a1326 65%) !important;
                box-shadow: inset 0 0 18px rgba(168,85,247,0.22), 0 4px 14px rgba(147,51,234,0.22);
            }
            .pp-ch-shadow {
                border: 1px solid rgba(129,140,248,0.7) !important;
                border-left: 4px solid #818cf8 !important;
                background: radial-gradient(circle at 90% 15%, rgba(99,102,241,0.3), transparent 44%), linear-gradient(110deg, rgba(30,27,75,0.65), #0f0e16 70%) !important;
                box-shadow: inset 0 0 16px rgba(79,70,229,0.2);
            }
            .pp-ch-dragon {
                border: 1.5px solid rgba(251,191,36,0.88) !important;
                border-left: 5px solid #fbbf24 !important;
                background: radial-gradient(circle at 92% 15%, rgba(251,191,36,0.35), transparent 45%), linear-gradient(110deg, rgba(180,83,9,0.42), rgba(127,29,29,0.34) 45%, #1d120e 82%) !important;
                box-shadow: inset 0 0 18px rgba(245,158,11,0.25), 0 4px 16px rgba(249,115,22,0.28);
            }
            .pp-ch-royal {
                border: 1.5px solid rgba(253,224,71,0.9) !important;
                border-left: 5px solid #fde047 !important;
                background: radial-gradient(circle at 92% 15%, rgba(253,224,71,0.3), transparent 45%), linear-gradient(110deg, rgba(133,77,14,0.44), rgba(88,28,135,0.34) 50%, #191220 88%) !important;
                box-shadow: inset 0 0 18px rgba(250,204,21,0.24), 0 4px 16px rgba(234,179,8,0.26);
            }
            .pp-ch-oracle {
                border: 1.5px solid rgba(125,211,252,0.9) !important;
                border-left: 5px solid #38bdf8 !important;
                background: radial-gradient(circle at 92% 18%, rgba(56,189,248,0.34), transparent 45%), linear-gradient(110deg, rgba(12,74,110,0.48), rgba(76,29,149,0.38) 52%, #101524 88%) !important;
                box-shadow: inset 0 0 18px rgba(56,189,248,0.25), 0 4px 16px rgba(56,189,248,0.26);
            }

            /* === ВКЛАДКИ И КАРТОЧКИ === */
            .pp-subtabs {
                display: flex; gap: 5px; flex-wrap: wrap;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 5px; margin-bottom: 14px;
            }
            .pp-subtab-btn {
                flex: 1; min-width: 106px; padding: 8px 9px !important;
                border-radius: 8px !important; font-size: 0.83rem !important; font-weight: 600 !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important; cursor: pointer; box-shadow: none !important;
            }
            .pp-subtab-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .pp-card-grid {
                display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
                gap: 10px; text-align: left;
            }
            .pp-cos-card {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 11px; padding: 10px;
                display: flex; flex-direction: column; gap: 8px;
                position: relative; transition: transform 0.14s, border-color 0.14s;
            }
            .pp-cos-card:hover { transform: translateY(-2px); }
            .pp-cos-card.is-equipped { border: 2px solid #4ade80; box-shadow: 0 0 14px rgba(74,222,128,0.18); }
            .pp-cos-card.is-locked { opacity: 0.88; }

            /* === КИНЕМАТОГРАФИЧНАЯ АСТРАЛЬНАЯ ГАЧА (GENSHIN / HSR СТИЛЬ) === */
            .pp-wish-banner {
                position: relative; overflow: hidden; border-radius: 14px;
                border: 2px solid var(--ui-accent, #d2b278);
                background: radial-gradient(circle at 75% 22%, rgba(251,191,36,0.28), transparent 45%),
                            radial-gradient(circle at 18% 80%, rgba(168,85,247,0.34), transparent 48%),
                            linear-gradient(125deg, #14102a 0%, #1c1338 45%, #161019 100%);
                padding: 18px 20px; margin-bottom: 14px;
                box-shadow: 0 12px 34px rgba(0,0,0,0.65);
                text-align: left;
            }
            .pp-wish-overlay {
                position: fixed; inset: 0; z-index: 98500;
                background: radial-gradient(circle at 50% 45%, #181336 0%, #07060d 72%, #020205 100%);
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                padding: 20px; overflow: hidden;
            }
            .pp-wish-meteor {
                position: relative; width: 120px; height: 120px;
                display: flex; align-items: center; justify-content: center;
            }
            .pp-wish-meteor-tail {
                position: absolute; width: 320px; height: 10px;
                right: 52px; top: 55px; transform-origin: right center; transform: rotate(38deg);
                border-radius: 999px; filter: blur(3px);
            }
            .pp-wish-flash {
                position: fixed; inset: 0; pointer-events: none;
                border-radius: 50%; animation: ppFlashBurst 0.85s ease-out forwards;
            }
            .pp-wish-card-grid {
                display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
                gap: 10px; width: min(920px, 95vw); max-height: 70vh; overflow-y: auto; padding: 6px;
            }
            .pp-wish-drop-card {
                border-radius: 12px; padding: 12px 10px; text-align: center;
                display: flex; flex-direction: column; align-items: center; gap: 6px;
                position: relative; overflow: hidden;
                animation: ppRevealPop 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
            }

            /* === КЕЙСЫ (ГОРИЗОНТАЛЬНАЯ РУЛЕТКА CS-СТИЛЯ) === */
            .pp-cases-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(215px, 1fr)); gap: 11px; margin-bottom: 14px; }
            .pp-gacha-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 11px; margin-bottom: 14px; }
            .pp-gacha-card {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border-strong, #695c4c);
                border-radius: 12px; padding: 13px;
                display: flex; flex-direction: column; justify-content: space-between; gap: 9px;
                text-align: center; transition: transform 0.15s;
            }
            .pp-gacha-card.is-ready { border-color: #4ade80; box-shadow: 0 0 18px rgba(74,222,128,0.18); }
            .pp-gacha-card.is-ready:hover { transform: translateY(-2px); }

            .pp-reel-viewport {
                position: relative; overflow: hidden; height: 120px;
                background: radial-gradient(circle at 50% 50%, #1d1915, #0c0a09);
                border: 2px solid var(--ui-accent, #d2b278);
                border-radius: 12px; margin-bottom: 14px;
                box-shadow: inset 0 0 36px rgba(0,0,0,0.9), 0 8px 26px rgba(0,0,0,0.55);
            }
            .pp-reel-pointer {
                position: absolute; top: 0; bottom: 0; left: 50%; width: 3px;
                transform: translateX(-50%);
                background: linear-gradient(180deg, #fde047, #f59e0b, #fde047);
                box-shadow: 0 0 12px #fde047; z-index: 6; pointer-events: none;
            }
            .pp-reel-pointer::before, .pp-reel-pointer::after {
                content: ''; position: absolute; left: 50%; transform: translateX(-50%);
                border-left: 7px solid transparent; border-right: 7px solid transparent;
            }
            .pp-reel-pointer::before { top: 0; border-top: 9px solid #fde047; }
            .pp-reel-pointer::after  { bottom: 0; border-bottom: 9px solid #fde047; }
            .pp-reel-strip { display: flex; align-items: center; gap: 8px; height: 100%; will-change: transform; }
            .pp-reel-slot {
                width: 128px; height: 94px; flex-shrink: 0; border-radius: 10px;
                display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
                padding: 6px; box-sizing: border-box; text-align: center;
                background: #171412; border: 2px solid #444;
            }
            .pp-drop-reveal { position: relative; overflow: hidden; animation: ppRevealPop 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
            .pp-confetti { position: absolute; width: 8px; height: 8px; border-radius: 2px; pointer-events: none; animation: ppConfettiFall 0.95s ease-out forwards; }

            @media (max-width: 820px) {
                .pp-gacha-grid { grid-template-columns: 1fr !important; }
            }
        `;
        document.head.appendChild(st);
    }

    function APPLY_BANNER_DECOR(el, pp) {
        if (!el || !pp) return;
        Array.from(el.classList).forEach(cl => { if (cl.startsWith('pp-bn-')) el.classList.remove(cl); });
        el.querySelectorAll(':scope > .pp-bn-svg').forEach(s => s.remove());
        el.classList.add('pp-bn-base');

        if (pp.equipped.banner === 'bn_custom' && pp.equipped.customBannerImg) {
            el.style.background = `linear-gradient(180deg, rgba(16,14,12,0.48) 0%, rgba(14,12,11,0.88) 100%), url("${pp.equipped.customBannerImg}") center/cover no-repeat`;
            return;
        }
        el.style.background = '';
        const b = COSMETIC_MAP[pp.equipped.banner] || COSMETIC_MAP.bn_default;
        el.classList.add(b.cls || 'pp-bn-default');
        const svgArt = BANNER_SVG_ARTS[b.id];
        if (svgArt) el.insertAdjacentHTML('afterbegin', svgArt);
    }

    function APPLY_AVATAR_FRAME(avEl, pp, withSvgOrnament = true) {
        if (!avEl || !pp) return;
        const frObj = COSMETIC_MAP[pp.equipped.frame] || COSMETIC_MAP.fr_default;
        Array.from(avEl.classList).forEach(cl => { if (cl.startsWith('pp-fr-')) avEl.classList.remove(cl); });
        avEl.classList.add(frObj.cls);

        if (!withSvgOrnament) return;
        const svg = FRAME_SVG_ORNAMENTS[frObj.id] || '';
        const parent = avEl.parentElement;
        if (!parent) return;

        let stage = parent.classList.contains('pp-av-stage') ? parent : null;
        if (!stage && svg) {
            stage = document.createElement('span');
            stage.className = 'pp-av-stage';
            parent.insertBefore(stage, avEl);
            stage.appendChild(avEl);
        }
        if (stage) {
            stage.querySelectorAll(':scope > .pp-fr-svg').forEach(s => s.remove());
            if (svg) stage.insertAdjacentHTML('beforeend', svg);
        }
    }

    function GET_FRAME_CLASS(pp) { return (COSMETIC_MAP[pp.equipped.frame] || COSMETIC_MAP.fr_default).cls; }
    function GET_CHAT_STYLE(pp)  { return COSMETIC_MAP[pp.equipped.chat] || COSMETIC_MAP.ch_default; }
    function GET_TITLE_OBJ(pp)   { return COSMETIC_MAP[pp.equipped.title] || COSMETIC_MAP.tt_wanderer; }

    function BUILD_DESIGNER_TITLE_HTML(ttObj, lvNum) {
        const t = ttObj || COSMETIC_MAP.tt_wanderer;
        const cls = t.cls || 'pp-tt-common';
        const lvPart = lvNum ? `<span style="opacity:0.86; font-weight:700; margin-right:3px;">Ур.${lvNum}</span>• ` : '';
        return `<span class="pp-title-pill ${cls}">${t.icon || '🏷️'} ${lvPart}${ESC(t.name)}</span>`;
    }

    // ================================================================
    // 6. ЗВУКИ, ОБЩАЯ ЛОГИКА ВЫПАДЕНИЯ, АСТРАЛЬНАЯ ГАЧА (×1/×10) И КЕЙСЫ
    // ================================================================
    const FREE_WISH_POOLS = {
        daily:   { label: 'Ежедневный призыв',   icon: '🌠', resetTxt: '00:00 МСК',        weights: { common: 55, rare: 33, epic: 10, legendary: 2 }, field: 'lastDaily',   keyProp: 'dayKey',   remProp: 'remDay',   xp: 15 },
        weekly:  { label: 'Еженедельный призыв', icon: '💫', resetTxt: 'Пн 00:00 МСК',     weights: { common: 0,  rare: 55, epic: 35, legendary: 10 }, field: 'lastWeekly',  keyProp: 'weekKey',  remProp: 'remWeek',  xp: 35 },
        monthly: { label: 'Лунный призыв',       icon: '👑', resetTxt: '1-е число МСК',    weights: { common: 0,  rare: 0,  epic: 60, legendary: 40 }, field: 'lastMonthly', keyProp: 'monthKey', remProp: 'remMonth', xp: 75 }
    };

    const PAID_WISH_WEIGHTS = { common: 45, rare: 36, epic: 14, legendary: 5 };
    const PAID_WISH_COST_1 = 80;
    const PAID_WISH_COST_10 = 720;

    function PLAY_SFX(kind) {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            const ctx = window._ppAudioCtx || (window._ppAudioCtx = new AC());
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const now = ctx.currentTime;
            if (kind === 'tick') {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.type = 'triangle'; o.frequency.setValueAtTime(520, now);
                g.gain.setValueAtTime(0.04, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
                o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.035);
            } else if (kind === 'whoosh') {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.type = 'sine';
                o.frequency.setValueAtTime(180, now);
                o.frequency.exponentialRampToValueAtTime(920, now + 0.65);
                g.gain.setValueAtTime(0.01, now);
                g.gain.linearRampToValueAtTime(0.09, now + 0.45);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
                o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.75);
            } else {
                const notes = kind === 'legendary' ? [523, 659, 784, 1046, 1318, 1568] : (kind === 'epic' ? [440, 554, 659, 880] : [392, 523, 659]);
                notes.forEach((f, i) => {
                    const o = ctx.createOscillator(), g = ctx.createGain();
                    o.type = 'triangle'; o.frequency.setValueAtTime(f, now + i * 0.06);
                    g.gain.setValueAtTime(0.08, now + i * 0.06);
                    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.45);
                    o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.06); o.stop(now + i * 0.06 + 0.48);
                });
            }
        } catch (e) {}
    }

    function ROLL_ONE_ITEM(data, weights, filterTypes, baseXp) {
        let rarity = 'common';
        if ((data.gacha.pityLeg || 0) >= 14) {
            rarity = 'legendary';
        } else if ((data.gacha.pityEpic || 0) >= 5 && ((weights.epic || 0) > 0 || (weights.legendary || 0) > 0)) {
            rarity = (Math.random() * 100 < Math.max(15, weights.legendary || 0)) ? 'legendary' : 'epic';
        } else {
            const r = Math.random() * 100;
            let acc = 0;
            for (const k of ['legendary', 'epic', 'rare', 'common']) {
                acc += (weights[k] || 0);
                if (r < acc) { rarity = k; break; }
            }
        }

        const typeOk = c => !c.free && (!filterTypes || filterTypes.includes(c.type));
        let pool = COSMETICS.filter(c => typeOk(c) && c.rarity === rarity);
        if (!pool.length) pool = COSMETICS.filter(typeOk);
        const unowned = pool.filter(c => !data.unlocked.includes(c.id));
        const pickFrom = (unowned.length && Math.random() < 0.72) ? unowned : pool;
        const drop = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        const isDup = data.unlocked.includes(drop.id);
        const rm = RARITY_META[drop.rarity];

        data.gacha.totalRolls = (data.gacha.totalRolls || 0) + 1;
        if (drop.rarity === 'legendary') { data.gacha.pityLeg = 0; data.gacha.pityEpic = 0; }
        else if (drop.rarity === 'epic') { data.gacha.pityEpic = 0; data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1; }
        else { data.gacha.pityEpic = (data.gacha.pityEpic || 0) + 1; data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1; }

        let dustGain = 0, xpGain = baseXp || 15;
        if (isDup) { dustGain = rm.dust; xpGain += rm.xpDup; data.dust += dustGain; }
        else { data.unlocked.push(drop.id); }

        data.xp += xpGain;
        return { item: drop, isDup, dustGain, xpGain };
    }

    function FINALIZE_LEVEL_UNLOCKS(data, oldLv) {
        const newLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (newLv > oldLv) {
            COSMETICS.forEach(c => { if (c.unlockLv && c.unlockLv <= newLv && !data.unlocked.includes(c.id)) data.unlocked.push(c.id); });
        }
    }

    // === АСТРАЛЬНАЯ ГАЧА (КИНЕМАТОГРАФИЧНЫЙ ПОЛНОЭКРАННЫЙ ПРИЗЫВ С КОМЕТОЙ!) ===
    function SHOW_WISH_CINEMATIC(drops, sourceTitle) {
        document.getElementById('pp-wish-overlay')?.remove();
        const rankOrder = { common: 1, rare: 2, epic: 3, legendary: 4 };
        const bestRarity = drops.reduce((best, d) => (rankOrder[d.item.rarity] > rankOrder[best] ? d.item.rarity : best), 'common');
        const bestMeta = RARITY_META[bestRarity];
        const isFast = window._ppUi.animSpeed === 'fast';
        const meteorMs = isFast ? 720 : 2100;

        const ov = document.createElement('div');
        ov.id = 'pp-wish-overlay';
        ov.className = 'pp-wish-overlay';

        // Звёздный фон из 40 точек
        const starsHtml = Array.from({ length: 38 }, () => {
            const x = Math.round(Math.random() * 100);
            const y = Math.round(Math.random() * 100);
            const sz = 1 + Math.round(Math.random() * 2);
            return `<span style="position:absolute; left:${x}%; top:${y}%; width:${sz}px; height:${sz}px; border-radius:50%; background:#fff; opacity:${(0.25 + Math.random()*0.65).toFixed(2)}; pointer-events:none;"></span>`;
        }).join('');

        ov.innerHTML = `
            ${starsHtml}
            <div id="pp-wish-phase-meteor" style="display:flex; flex-direction:column; align-items:center; justify-content:center; gap:18px; position:relative; z-index:2;">
                <div style="font-size:0.88rem; letter-spacing:2px; text-transform:uppercase; color:var(--ui-accent,#e6c88c); opacity:0.85;">✨ ${ESC(sourceTitle)}</div>
                <div class="pp-wish-meteor" style="animation: ppMeteorFall ${meteorMs}ms cubic-bezier(0.2, 0.7, 0.25, 1) forwards;">
                    <div class="pp-wish-meteor-tail" style="background:linear-gradient(90deg, transparent, ${bestMeta.beam}, #fff);"></div>
                    <div style="width:44px; height:44px; border-radius:50%; background:radial-gradient(circle, #fff 18%, ${bestMeta.beam} 62%, transparent 100%); box-shadow:0 0 42px 16px ${bestMeta.glow};"></div>
                </div>
                <button class="btn-small" style="position:fixed; top:18px; right:20px; z-index:9;" onclick="PP_SKIP_WISH_ANIM()">⏭️ Пропустить</button>
            </div>`;
        document.body.appendChild(ov);
        PLAY_SFX('whoosh');

        let revealed = false;
        const showResults = () => {
            if (revealed) return;
            revealed = true;
            PLAY_SFX(bestRarity);

            const cardsHtml = drops.map((d, idx) => {
                const rm = RARITY_META[d.item.rarity];
                const tLbl = { banner: 'Баннер', frame: 'Рамка', chat: 'Стиль чата', title: 'Титул' }[d.item.type] || 'Награда';
                const ico = d.item.icon || d.item.badge || '✨';
                const delay = isFast ? idx * 35 : idx * 95;
                let miniPrev = `<div style="font-size:2.1rem; line-height:1;">${ico}</div>`;
                if (d.item.type === 'title') miniPrev = BUILD_DESIGNER_TITLE_HTML(d.item, null);
                else if (d.item.type === 'banner') miniPrev = `<div class="pp-bn-base ${d.item.cls}" style="width:100%; height:44px; border-radius:7px; border:1px solid ${rm.color};">${BANNER_SVG_ARTS[d.item.id] || ''}</div>`;

                return `
                    <div class="pp-wish-drop-card" style="animation-delay:${delay}ms; background:linear-gradient(180deg, ${rm.bg}, #141118); border:2px solid ${rm.color}; box-shadow:0 0 22px ${rm.glow};">
                        <div style="font-size:0.72rem; color:${rm.color}; font-weight:800; letter-spacing:0.6px;">${rm.stars} • ${rm.label}</div>
                        ${miniPrev}
                        <div style="font-weight:800; font-size:0.9rem; color:#fff;">${ESC(d.item.name)}</div>
                        <div style="font-size:0.74rem; color:#ccc;">${tLbl} • ${d.isDup ? `<b style="color:#c084fc;">+${d.dustGain} ✨</b>` : '<b style="color:#86efac;">НОВОЕ!</b>'}</div>
                        <button class="btn-small btn-save" style="width:100%; padding:4px 6px; font-size:0.74rem; margin-top:auto;" onclick="PP_EQUIP_COSMETIC('${d.item.id}'); document.getElementById('pp-wish-overlay')?.remove();">✨ Надеть</button>
                    </div>`;
            }).join('');

            const totDust = drops.reduce((s, d) => s + (d.dustGain || 0), 0);
            const totXp = drops.reduce((s, d) => s + (d.xpGain || 0), 0);

            ov.innerHTML = `
                ${starsHtml}
                <div class="pp-wish-flash" style="background:radial-gradient(circle, #fff, ${bestMeta.beam}, transparent 70%);"></div>
                <div style="position:relative; z-index:4; display:flex; flex-direction:column; align-items:center; gap:12px; width:100%;">
                    <div style="text-align:center;">
                        <div style="font-size:0.82rem; color:${bestMeta.color}; font-weight:800; letter-spacing:1.4px; text-transform:uppercase;">${bestMeta.stars} • ${ESC(sourceTitle)}</div>
                        <h2 style="margin:3px 0 0 0; border:none; padding:0; color:#fff; font-size:1.35rem;">✨ Получено наград: ${drops.length} <small style="color:#86efac; font-size:0.85rem;">(+${totXp} XP${totDust ? `, +${totDust} ✨ пыли` : ''})</small></h2>
                    </div>
                    <div class="pp-wish-card-grid">${cardsHtml}</div>
                    <button class="btn-save" style="padding:9px 26px; font-size:0.95rem;" onclick="document.getElementById('pp-wish-overlay')?.remove(); RENDER_LOBBY_HTML();">✅ Забрать в коллекцию</button>
                </div>`;
        };

        window.PP_SKIP_WISH_ANIM = showResults;
        setTimeout(showResults, meteorMs + 60);
    }

    window.PP_WISH_FREE = function(tierKey) {
        const key = CUR_LOGIN();
        const cfg = FREE_WISH_POOLS[tierKey];
        if (!key || !cfg) return;
        const msk = GET_MSK_PARTS();
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        if (!isAdm && data.gacha[cfg.field] === msk[cfg.keyProp]) {
            showMessage('⏳ Уже призвано', 'Этот бесплатный призыв уже использован в текущем периоде (МСК).');
            return;
        }
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.gacha[cfg.field] = msk[cfg.keyProp];
        const drop = ROLL_ONE_ITEM(data, cfg.weights, null, cfg.xp);
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);
        SAVE_MY_PP(data);

        window._ppUi.gachaLastDrops = [drop];
        SHOW_WISH_CINEMATIC([drop], cfg.label);
    };

    window.PP_WISH_DUST = function(count) {
        const key = CUR_LOGIN();
        if (!key) return;
        const n = count === 10 ? 10 : 1;
        const cost = n === 10 ? PAID_WISH_COST_10 : PAID_WISH_COST_1;
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();

        if (!isAdm && (data.dust || 0) < cost) {
            showMessage('✨ Недостаточно Эфирной пыли', `Для ×${n} призыва нужно <b>${cost} ✨ пыли</b> (у вас ${data.dust || 0}). Пыль копится за дубликаты в Гаче/Кейсах и уровни профиля.`);
            return;
        }
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.dust -= cost;
        const drops = [];
        for (let i = 0; i < n; i++) {
            // При ×10 призыве 10-й слот гарантированно Редкая+!
            const w = (n === 10 && i === 9 && !drops.some(d => d.item.rarity !== 'common'))
                ? { common: 0, rare: 62, epic: 28, legendary: 10 }
                : PAID_WISH_WEIGHTS;
            drops.push(ROLL_ONE_ITEM(data, w, null, 12));
        }
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);
        SAVE_MY_PP(data);

        window._ppUi.gachaLastDrops = drops;
        SHOW_WISH_CINEMATIC(drops, `Астральный призыв ×${n}`);
    };

    // === КЕЙСЫ ЗА ПЫЛЬ (ГОРИЗОНТАЛЬНАЯ РУЛЕТКА CS-СТИЛЯ С 2 СКОРОСТЯМИ!) ===
    window.PP_OPEN_DUST_CASE = function(caseId) {
        const key = CUR_LOGIN();
        const csDef = DUST_CASES.find(x => x.id === caseId);
        if (!key || !csDef || window._ppUi.caseSpinning) return;
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        if (!isAdm && (data.dust || 0) < csDef.cost) {
            showMessage('✨ Недостаточно пыли', `Кейс «<b>${ESC(csDef.name)}</b>» стоит <b>${csDef.cost} ✨ пыли</b> (у вас ${data.dust || 0}).`);
            return;
        }

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.dust -= csDef.cost;
        const dropRes = ROLL_ONE_ITEM(data, csDef.weights, csDef.filterType, 20);
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);
        SAVE_MY_PP(data);

        const spinPool = COSMETICS.filter(c => !c.free && (!csDef.filterType || csDef.filterType.includes(c.type)));
        const WIN_IDX = 34;
        const reelItems = [];
        for (let i = 0; i < 42; i++) {
            reelItems.push(i === WIN_IDX ? dropRes.item : spinPool[Math.floor(Math.random() * spinPool.length)]);
        }

        window._ppUi.caseSpinning = true;
        window._ppUi.caseLastDrop = null;
        RENDER_LOBBY_HTML();

        const stage = document.getElementById('pp-case-reel-stage');
        if (!stage) {
            window._ppUi.caseSpinning = false;
            window._ppUi.caseLastDrop = Object.assign({ fresh: true, caseName: csDef.name }, dropRes);
            RENDER_LOBBY_HTML();
            return;
        }

        const isFast = window._ppUi.animSpeed === 'fast';
        const durMs = isFast ? 2100 : 5100;

        const slotHtml = it => {
            const m = RARITY_META[it.rarity];
            const ico = it.icon || it.badge || '✨';
            return `<div class="pp-reel-slot" style="border-color:${m.color}; background:linear-gradient(180deg, ${m.bg}, #14110f);">
                <div style="font-size:1.55rem; line-height:1;">${ico}</div>
                <div style="font-size:0.73rem; font-weight:700; color:#fff; max-width:112px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ESC(it.name)}</div>
                <div style="font-size:0.65rem; font-weight:700; color:${m.color};">${m.label}</div>
            </div>`;
        };

        stage.innerHTML = `
            <div class="pp-reel-viewport" id="pp-reel-vp">
                <div class="pp-reel-pointer"></div>
                <div class="pp-reel-strip" id="pp-reel-strip">${reelItems.map(slotHtml).join('')}</div>
            </div>`;

        const vp = document.getElementById('pp-reel-vp');
        const strip = document.getElementById('pp-reel-strip');
        if (vp && strip) {
            const slotW = 136;
            const vpCenter = (vp.offsetWidth || 560) / 2;
            const jitter = Math.floor((Math.random() - 0.5) * 40);
            const targetX = -(WIN_IDX * slotW + 64 - vpCenter + jitter);
            strip.style.transform = 'translateX(0px)';

            const tickSteps = isFast
                ? [80, 180, 310, 480, 720, 1020, 1420, 1800]
                : [110, 220, 350, 500, 680, 900, 1180, 1520, 1940, 2450, 3050, 3750, 4480];
            tickSteps.forEach(ms => setTimeout(() => { if (window._ppUi.caseSpinning) PLAY_SFX('tick'); }, ms));

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    strip.style.transition = `transform ${durMs}ms cubic-bezier(0.06, 0.88, 0.14, 1)`;
                    strip.style.transform = `translateX(${targetX}px)`;
                });
            });

            setTimeout(() => {
                PLAY_SFX(dropRes.item.rarity);
                window._ppUi.caseSpinning = false;
                window._ppUi.caseLastDrop = Object.assign({ fresh: true, caseName: csDef.name }, dropRes);
                RENDER_LOBBY_HTML();
            }, durMs + 220);
        }
    };

    window.PP_CRAFT_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        const data = GET_PP(key);
        if (data.unlocked.includes(cosId)) return;
        const cost = RARITY_META[item.rarity].craftCost;
        if ((data.dust || 0) < cost) {
            showMessage('✨ Недостаточно пыли', `Для создания «${item.name}» нужно ${cost} ✨ Эфирной пыли (у вас ${data.dust}).`);
            return;
        }
        data.dust -= cost;
        data.unlocked.push(cosId);
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        SHOW_XP_TOAST(`✨ Создано и надето: ${item.name}!`, `Потрачено ${cost} ✨ Эфирной пыли`, RARITY_META[item.rarity].color);
        RENDER_LOBBY_HTML();
    };

    window.PP_EQUIP_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        const data = GET_PP(key);
        if (!data.unlocked.includes(cosId) && !IS_BYPASS_ADMIN()) return;
        if (!data.unlocked.includes(cosId)) data.unlocked.push(cosId);
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    window.PP_UPLOAD_CUSTOM_BANNER = function() {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        const lv = CALC_PROFILE_LEVEL(data.xp).level;
        const lim = GET_ACCOUNT_LIMITS(lv, IS_BYPASS_ADMIN());
        if (!lim.customBanner) {
            showMessage('🔒 С 5-го уровня профиля', 'Загрузка собственного изображения для баннера открывается с 5-го уровня профиля!');
            return;
        }
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const reader = new FileReader();
            reader.onload = ev => {
                const img = new Image();
                img.onload = () => {
                    const cw = 960, ch = 260;
                    const c = document.createElement('canvas');
                    c.width = cw; c.height = ch;
                    const scale = Math.max(cw / img.width, ch / img.height);
                    const sw = cw / scale, sh = ch / scale;
                    c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cw, ch);
                    if (CUR_LOGIN() !== key) return;
                    const freshData = GET_PP(key);
                    freshData.equipped.customBannerImg = c.toDataURL('image/jpeg', 0.82);
                    freshData.equipped.banner = 'bn_custom';
                    SAVE_MY_PP(freshData);
                    RENDER_LOBBY_HTML();
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(f);
        };
        inp.click();
    };

    // ================================================================
    // 7. ЛЮБИМЫЕ КЛАССЫ, ВИЗИТКА И 3 МИНИ-ТЕСТА D&D
    // ================================================================
    window.PP_TOGGLE_FAV_CLASS = function(clsName) {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        const arr = data.favs.classes || [];
        const idx = arr.indexOf(clsName);
        if (idx !== -1) arr.splice(idx, 1);
        else {
            if (arr.length >= 3) { showMessage('⚔️ Максимум 3 класса', 'Выберите до 3 любимых классов D&D.'); return; }
            arr.push(clsName);
        }
        data.favs.classes = arr;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    window.PP_SAVE_FAVS_FORM = function() {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        data.favs.role = (document.getElementById('pp-fav-role')?.value || '').trim();
        data.favs.style = (document.getElementById('pp-fav-style')?.value || '').trim();
        data.favs.exp = (document.getElementById('pp-fav-exp')?.value || '').trim();
        data.favs.motto = (document.getElementById('pp-fav-motto')?.value || '').trim().slice(0, 120);
        window._ppUi.editingFavs = false;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    function BUILD_FAVS_PILLS_HTML(pp) {
        const f = pp.favs || {};
        const pills = [];
        if (Array.isArray(f.classes) && f.classes.length) {
            f.classes.forEach(cn => {
                const meta = ALL_DND_CLASSES.find(x => x.id === cn);
                pills.push(`<span style="background:rgba(210,178,120,0.14); border:1px solid rgba(210,178,120,0.45); color:var(--ui-accent,#e6c88c); padding:2px 8px; border-radius:10px; font-size:0.75rem;">${meta ? meta.icon + ' ' : ''}${ESC(cn)}</span>`);
            });
        }
        if (f.role)  pills.push(`<span style="background:rgba(56,189,248,0.13); border:1px solid rgba(56,189,248,0.4); color:#bae6fd; padding:2px 8px; border-radius:10px; font-size:0.75rem;">${ESC(f.role)}</span>`);
        if (f.style) pills.push(`<span style="background:rgba(192,132,252,0.13); border:1px solid rgba(192,132,252,0.4); color:#e9d5ff; padding:2px 8px; border-radius:10px; font-size:0.75rem;">${ESC(f.style)}</span>`);
        if (f.exp)   pills.push(`<span style="background:rgba(74,222,128,0.12); border:1px solid rgba(74,222,128,0.38); color:#bbf7d0; padding:2px 8px; border-radius:10px; font-size:0.75rem;">${ESC(f.exp)}</span>`);
        return pills.join(' ');
    }

    const CLASS_QUIZ = [
        { q: 'Перед вами запертая дверь в древнем подземелье. Ваше первое действие?', opts: [
            { t: 'Вышибу её плечом или топором — зачем тратить время?', s: { 'Варвар': 3, 'Воин': 2, 'Паладин': 1 } },
            { t: 'Достану отмычки и бесшумно проверю замок на ловушки.', s: { 'Плут': 3, 'Следопыт': 2, 'Бард': 1 } },
            { t: 'Изучу руны на косяке — вдруг она открывается магией?', s: { 'Волшебник': 3, 'Колдун': 2, 'Чародей': 2 } },
            { t: 'Прислушаюсь, попрошу благословения и прикрою союзников.', s: { 'Жрец': 3, 'Друид': 2, 'Монах': 2 } }
        ]},
        { q: 'Как вы ведёте себя в разгар тяжёлого боя?', opts: [
            { t: 'Стою на передовой и принимаю главный удар на себя.', s: { 'Воин': 3, 'Паладин': 3, 'Варвар': 2 } },
            { t: 'Обрушиваю разрушительную магию с безопасной дистанции.', s: { 'Чародей': 3, 'Волшебник': 2, 'Колдун': 3 } },
            { t: 'Маневрирую, бью в уязвимые места и исчезаю из виду.', s: { 'Плут': 3, 'Монах': 3, 'Следопыт': 2 } },
            { t: 'Управляю полем боя: лечу, усиливаю отряд и сбиваю врагов.', s: { 'Жрец': 3, 'Бард': 3, 'Друид': 3 } }
        ]},
        { q: 'Вы заходите в шумную таверну в незнакомом городе. Чем займётесь?', opts: [
            { t: 'Закажу выпивку всему залу и соберу все свежие слухи.', s: { 'Бард': 3, 'Плут': 2, 'Паладин': 1 } },
            { t: 'Сяду в тёмном углу, наблюдая за всеми вполуха.', s: { 'Следопыт': 3, 'Колдун': 2, 'Монах': 2 } },
            { t: 'Сразу спрошу трактирщика про работу и награду за чудовищ.', s: { 'Воин': 3, 'Варвар': 2, 'Паладин': 2 } },
            { t: 'Поищу местного мудреца, лекаря или библиотеку поблизости.', s: { 'Волшебник': 3, 'Жрец': 2, 'Друид': 2 } }
        ]},
        { q: 'Какой источник силы ближе всего вам по духу?', opts: [
            { t: 'Годы тренировок, дисциплина тела и стальной характер.', s: { 'Воин': 3, 'Монах': 3, 'Варвар': 2 } },
            { t: 'Знания, древние фолианты и тонкие законы мироздания.', s: { 'Волшебник': 3, 'Бард': 2, 'Плут': 1 } },
            { t: 'Связь с природой, стихиями или высшими силами.', s: { 'Друид': 3, 'Жрец': 3, 'Следопыт': 2, 'Паладин': 2 } },
            { t: 'Врождённый дар или дерзкая сделка ради могущества.', s: { 'Чародей': 3, 'Колдун': 3 } }
        ]},
        { q: 'Злодей предлагает сдаться и обещает исполнить ваше заветное желание. Ваш ответ?', opts: [
            { t: '«Никаких сделок со злом!» — и сразу в атаку.', s: { 'Паладин': 3, 'Варвар': 2, 'Жрец': 2 } },
            { t: 'Выслушаю условия... вдруг я смогу перехитрить его?', s: { 'Колдун': 3, 'Плут': 3, 'Бард': 2 } },
            { t: 'Оценю его магию и слабости, пока он болтает.', s: { 'Волшебник': 3, 'Следопыт': 2, 'Воин': 2 } },
            { t: 'Сохраню полное спокойствие — его иллюзии на меня не действуют.', s: { 'Монах': 3, 'Друид': 2, 'Чародей': 2 } }
        ]},
        { q: 'Что для вас самое кайфовое в D&D-сессии?', opts: [
            { t: 'Нанести сокрушительный крит и перевернуть исход боя!', s: { 'Варвар': 3, 'Паладин': 3, 'Воин': 2, 'Чародей': 2 } },
            { t: 'Придумать гениальный хитрый план и обвести врага вокруг пальца.', s: { 'Плут': 3, 'Бард': 3, 'Волшебник': 2 } },
            { t: 'Спасти отряд в критический момент, когда у всех осталось по 2 ХП.', s: { 'Жрец': 3, 'Друид': 3, 'Паладин': 2 } },
            { t: 'Атмосферный отыгрыш, тайны, расследования и драма персонажа.', s: { 'Колдун': 3, 'Монах': 2, 'Следопыт': 3, 'Бард': 2 } }
        ]}
    ];
    const CLASS_DESC = {
        'Варвар': 'Неудержимая ярость и чистое действие. Вы не ищете обходных путей — вы сами прокладываете дорогу.',
        'Бард': 'Душа партии, мастер слова, хитрости и неожиданных решений.',
        'Воин': 'Надёжная опора любого отряда. Тактика, выдержка и мастерское владение оружием.',
        'Волшебник': 'Интеллект и контроль над реальностью — нужное заклинание на любой случай.',
        'Друид': 'Гармония со стихиями и гибкость: и целитель, и грозный зверь на передовой.',
        'Жрец': 'Хребет выживания партии: поднимете союзника и обрушите небесный гнев.',
        'Колдун': 'Тайные сделки, мрачная харизма и мощная магия после короткой передышки.',
        'Монах': 'Скорость, баланс и самообладание без лат и тяжёлого оружия.',
        'Паладин': 'Свет, клятва и сокрушительная кара во имя союзников.',
        'Плут': 'Острый ум, идеальный расчёт и удар из тени.',
        'Следопыт': 'Охотник и проводник, замечающий опасность раньше всех.',
        'Чародей': 'Чистая стихийная магия в крови, импровизация и метамагия.'
    };
    const ALIGN_QUIZ = [
        { q: 'Вы нашли на дороге кошелёк с 100 золотых и печатью местного купца.', opts: [
            { t: 'Найду купца и верну всё до последней монеты — так правильно.', l: 2, g: 2 },
            { t: 'Верну, если он порядочный человек, иначе отдам бедным.', l: -1, g: 2 },
            { t: 'Оставлю себе: кто потерял, тот сам виноват.', l: 0, g: -1 },
            { t: 'Заберу золото, а печать использую для собственной выгоды.', l: 1, g: -2 }
        ]},
        { q: 'Городской закон запрещает входить в лес, где пропал ребёнок.', opts: [
            { t: 'Добьюсь официального разрешения у стражи и пойду с отрядом.', l: 2, g: 2 },
            { t: 'Плевать на запрет — спасу ребёнка, а со стражей разберусь потом.', l: -2, g: 2 },
            { t: 'Не стану лезть в чужие беды без хорошей платы.', l: 0, g: -1 },
            { t: 'Воспользуюсь суматохой, пока стража занята поисками.', l: -2, g: -2 }
        ]},
        { q: 'Как вы относитесь к правилам, клятвам и обещаниям?', opts: [
            { t: 'Данное слово — свято, даже если оно дорого мне обойдётся.', l: 2, g: 1 },
            { t: 'Правила нужны для порядка, но здравый смысл важнее.', l: 1, g: 0 },
            { t: 'Свобода превыше всего — каждый сам решает, как жить.', l: -2, g: 0 },
            { t: 'Обещания — отличный инструмент, чтобы управлять доверчивыми.', l: 0, g: -2 }
        ]},
        { q: 'Побеждённый разбойник умоляет о пощаде.', opts: [
            { t: 'Свяжу и сдам под честный суд в ближайшем городе.', l: 2, g: 1 },
            { t: 'Отпущу, взяв с него слово больше не грабить путников.', l: -1, g: 2 },
            { t: 'Вытрясу всю информацию и трофеи, потом пусть убирается.', l: -1, g: -1 },
            { t: 'Пощада порождает слабость — решу проблему раз и навсегда.', l: 1, g: -2 }
        ]},
        { q: 'Какой мир кажется вам идеальным?', opts: [
            { t: 'Мир честных законов, где сильные защищают слабых.', l: 2, g: 2 },
            { t: 'Мир полной свободы, доброты и приключений без тиранов.', l: -2, g: 2 },
            { t: 'Мир равновесия, где никто не навязывает свою волю другим.', l: 0, g: 0 },
            { t: 'Мир, в котором правят самые сильные и расчётливые.', l: 1, g: -2 }
        ]}
    ];
    const RACE_QUIZ = [
        { q: 'Где вы чувствуете себя как дома?', opts: [
            { t: 'В древнем звёздном лесу или тихой башне знаний.', s: { 'Эльф': 3, 'Аасимар': 2, 'Фирболг': 2 } },
            { t: 'В тёплой шумной таверне или уютной мастерской в горах.', s: { 'Дварф': 3, 'Полурослик': 3, 'Гном': 2 } },
            { t: 'На оживлённых улицах мегаполиса, где кипят интриги.', s: { 'Тифлинг': 3, 'Чейнджлинг': 3, 'Человек': 2 } },
            { t: 'В бесконечном пути — горы, степи и неизведанные руины.', s: { 'Табакси': 3, 'Драконорождённый': 3, 'Голиаф': 2 } }
        ]},
        { q: 'Какая черта характера описывает вас точнее всего?', opts: [
            { t: 'Любопытство: я сую нос в каждую тайну и люблю новизну.', s: { 'Табакси': 3, 'Гном': 3, 'Полурослик': 2 } },
            { t: 'Гордость, верность клану и твёрдость в убеждениях.', s: { 'Драконорождённый': 3, 'Дварф': 3, 'Голиаф': 2 } },
            { t: 'Загадочность и умение очаровывать или удивлять других.', s: { 'Тифлинг': 3, 'Чейнджлинг': 3, 'Эльф': 2 } },
            { t: 'Амбициозность и способность подстроиться под любой мир.', s: { 'Человек': 3, 'Аасимар': 2, 'Эльф': 1 } }
        ]},
        { q: 'Какой врождённый дар вы бы выбрали?', opts: [
            { t: 'Свободно менять внешность и вживаться в любую роль.', s: { 'Чейнджлинг': 4, 'Тифлинг': 1 } },
            { t: 'Дыхание стихии, драконье величие или небесное сияние.', s: { 'Драконорождённый': 3, 'Аасимар': 3, 'Тифлинг': 2 } },
            { t: 'Сверхъестественное везение, ловкость и неуловимость.', s: { 'Полурослик': 3, 'Табакси': 3, 'Эльф': 2 } },
            { t: 'Несгибаемая стойкость, сила духа и ремесленный талант.', s: { 'Дварф': 3, 'Голиаф': 3, 'Гном': 2, 'Человек': 2 } }
        ]},
        { q: 'Как вы поступаете, когда вас недооценивают?', opts: [
            { t: 'Усмехнусь — пусть так и думают, пока не станет поздно.', s: { 'Тифлинг': 3, 'Полурослик': 2, 'Чейнджлинг': 3 } },
            { t: 'Докажу делом на глазах у всех.', s: { 'Человек': 3, 'Драконорождённый': 3, 'Голиаф': 2 } },
            { t: 'Спокойно пройду мимо — мнение суетливых мне безразлично.', s: { 'Эльф': 3, 'Дварф': 2, 'Аасимар': 2 } },
            { t: 'Изобрету или придумаю нечто такое, от чего все ахнут.', s: { 'Гном': 3, 'Табакси': 2 } }
        ]}
    ];

    function COMPUTE_ALIGNMENT(lScore, gScore) {
        const lc = lScore >= 3 ? 'Законно' : (lScore <= -3 ? 'Хаотично' : 'Нейтрально');
        const ge = gScore >= 3 ? 'добрый' : (gScore <= -3 ? 'злой' : 'нейтральный');
        if (lc === 'Нейтрально' && ge === 'нейтральный') return 'Истинно нейтральный';
        return `${lc}-${ge}`;
    }

    window.PP_START_TEST = function(kind) {
        if (!CUR_LOGIN() || !['class', 'align', 'race'].includes(kind)) return;
        window._ppUi.activeTest = kind;
        window._ppUi.testStep = 0;
        window._ppUi.testScores = (kind === 'align') ? { l: 0, g: 0 } : {};
        RENDER_LOBBY_HTML();
    };

    window.PP_ANSWER_TEST = function(optIdx) {
        const kind = window._ppUi.activeTest;
        const step = window._ppUi.testStep || 0;
        if (kind === 'class' || kind === 'race') {
            const quiz = kind === 'class' ? CLASS_QUIZ : RACE_QUIZ;
            const q = quiz[step], opt = q && q.opts[optIdx];
            if (!opt) return;
            Object.entries(opt.s).forEach(([k, pts]) => { window._ppUi.testScores[k] = (window._ppUi.testScores[k] || 0) + pts; });
            if (step + 1 < quiz.length) { window._ppUi.testStep = step + 1; RENDER_LOBBY_HTML(); return; }
            const sorted = Object.entries(window._ppUi.testScores).sort((a, b) => b[1] - a[1]);
            const top = sorted[0] ? sorted[0][0] : (kind === 'class' ? 'Воин' : 'Человек');
            const second = sorted[1] ? sorted[1][0] : (kind === 'class' ? 'Бард' : 'Эльф');
            const data = GET_PP(CUR_LOGIN());
            if (kind === 'class') {
                const first = !data.tests.dndClass;
                data.tests.dndClass = { main: top, second, date: GET_MSK_PARTS().dateStr };
                SAVE_MY_PP(data);
                if (first) window.PP_ADD_XP(50, `Пройден тест класса: «${top}»`);
            } else {
                const first = !data.tests.dndRace;
                data.tests.dndRace = { main: top, second, date: GET_MSK_PARTS().dateStr };
                SAVE_MY_PP(data);
                if (first) window.PP_ADD_XP(35, `Пройден тест расы: «${top}»`);
            }
            window._ppUi.activeTest = null;
            RENDER_LOBBY_HTML();
        } else if (kind === 'align') {
            const q = ALIGN_QUIZ[step], opt = q && q.opts[optIdx];
            if (!opt) return;
            window._ppUi.testScores.l += (opt.l || 0);
            window._ppUi.testScores.g += (opt.g || 0);
            if (step + 1 < ALIGN_QUIZ.length) { window._ppUi.testStep = step + 1; RENDER_LOBBY_HTML(); return; }
            const alignRes = COMPUTE_ALIGNMENT(window._ppUi.testScores.l, window._ppUi.testScores.g);
            const data = GET_PP(CUR_LOGIN());
            const first = !data.tests.alignment;
            data.tests.alignment = { value: alignRes, date: GET_MSK_PARTS().dateStr };
            SAVE_MY_PP(data);
            if (first) window.PP_ADD_XP(35, `Определено мировоззрение: «${alignRes}»`);
            window._ppUi.activeTest = null;
            RENDER_LOBBY_HTML();
        }
    };

    window.PP_TOGGLE_TEST_BADGES = function() {
        const data = GET_PP(CUR_LOGIN());
        data.tests.showBadges = data.tests.showBadges === false;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    // ================================================================
    // 8. ИНТЕРФЕЙС ВКЛАДОК: КАСТОМИЗАЦИЯ / ГАЧА / КЕЙСЫ / ТЕСТЫ / XP
    // ================================================================
    window.PP_SET_SUBTAB = function(tab) {
        if (!['overview', 'customize', 'gacha', 'cases', 'tests', 'progress'].includes(tab)) return;
        window._ppUi.subTab = tab;
        window._ppUi.activeTest = null;
        RENDER_LOBBY_HTML();
    };

    window.PP_SET_CUST_CAT = function(cat) {
        if (!['banner', 'frame', 'chat', 'title'].includes(cat)) return;
        window._ppUi.custCat = cat;
        RENDER_LOBBY_HTML();
    };

    function BUILD_SPEED_SWITCH_HTML() {
        const sp = window._ppUi.animSpeed || 'normal';
        return `
            <div style="display:inline-flex; gap:4px; align-items:center; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:3px;">
                <button class="btn-small ${sp === 'normal' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="PP_SET_ANIM_SPEED('normal')">🎬 Обычное</button>
                <button class="btn-small ${sp === 'fast' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem;" onclick="PP_SET_ANIM_SPEED('fast')">⚡ Быстрое</button>
            </div>`;
    }

    function BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo) {
        const cat = window._ppUi.custCat || 'banner';
        const isAdm = IS_BYPASS_ADMIN();
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, isAdm);
        const cats = [
            { id: 'banner', lbl: '🖼️ Баннеры' },
            { id: 'frame',  lbl: '⭕ Венцы и Рамки' },
            { id: 'chat',   lbl: '💬 Стили чата' },
            { id: 'title',  lbl: '🏷️ Титулы' }
        ];
        const items = COSMETICS.filter(c => c.type === cat);

        const adminNote = isAdm
            ? `<div style="background:rgba(168,85,247,0.14); border:1px solid #a855f7; border-radius:9px; padding:7px 12px; margin-bottom:10px; font-size:0.8rem; color:#e9d5ff; text-align:left;">👑 <b>Режим Администратора:</b> вся коллекция (включая легендарные SVG-баннеры, венцы, титулы и чаты) открыта для вас сразу!</div>`
            : '';

        const customBannerRow = (cat === 'banner') ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px dashed var(--ui-accent,#d2b278); border-radius:10px; padding:10px 14px; margin-bottom:12px; text-align:left;">
                <div>
                    <b style="color:var(--ui-accent,#d2b278);">📷 Свой кастомный баннер (открывается на 5 ур. профиля)</b><br>
                    <small style="color:var(--ui-muted,#aaa);">Загрузите любую картинку с компьютера в шапку вашего профиля.</small>
                </div>
                <button class="btn-small ${lim.customBanner ? 'btn-save' : ''}" onclick="PP_UPLOAD_CUSTOM_BANNER()">${lim.customBanner ? '📷 Загрузить баннер' : '🔒 С 5 ур.'}</button>
            </div>` : '';

        const cards = items.map(it => {
            const owned = isAdm || pp.unlocked.includes(it.id);
            const eq = pp.equipped[it.type] === it.id;
            const rm = RARITY_META[it.rarity];

            let preview = '';
            if (it.type === 'banner') {
                preview = `<div class="pp-bn-base ${it.cls}" style="height:72px; border-radius:8px; border:1px solid ${rm.color}; display:flex; align-items:flex-end; padding:6px 8px;">
                    ${BANNER_SVG_ARTS[it.id] || ''}
                    <span style="font-size:0.74rem; background:rgba(0,0,0,0.58); padding:2px 7px; border-radius:6px; color:#fff; position:relative; z-index:2;">${it.icon || '🖼️'} ${rm.stars}</span>
                </div>`;
            } else if (it.type === 'frame') {
                preview = `<div style="display:flex; justify-content:center; padding:12px 0;">
                    <span class="pp-av-stage">
                        <div class="${it.cls}" style="width:58px; height:58px; border-radius:50%; background:var(--ui-panel,#221f1c); display:flex; align-items:center; justify-content:center; font-size:1.45rem;">${it.icon || '👤'}</div>
                        ${FRAME_SVG_ORNAMENTS[it.id] || ''}
                    </span>
                </div>`;
            } else if (it.type === 'chat') {
                const styledCls = it.cls !== 'pp-ch-default' ? `pp-ch-styled ${it.cls}` : '';
                preview = `<div class="${styledCls}" data-ch-mark="${ESC(it.badge || '')}" style="padding:9px 10px; border-radius:9px; font-size:0.79rem; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f);">
                    <div style="font-weight:800; color:${rm.color};">${it.badge ? it.badge + ' ' : ''}Герой Таверны</div>
                    <div style="color:var(--ui-text,#e5e0d7); margin-top:2px;">Бросаем на инициативу!</div>
                </div>`;
            } else {
                preview = `<div style="padding:14px 8px; text-align:center; background:radial-gradient(circle, ${rm.bg}, #12100e); border-radius:8px; border:1px solid rgba(255,255,255,0.08);">
                    ${BUILD_DESIGNER_TITLE_HTML(it, null)}
                </div>`;
            }

            let actionBtn = '';
            if (eq) {
                actionBtn = `<button class="btn-small" disabled style="width:100%; opacity:0.7;">✅ Надето</button>`;
            } else if (owned) {
                actionBtn = `<button class="btn-small btn-save" style="width:100%;" onclick="PP_EQUIP_COSMETIC('${it.id}')">✨ Надеть</button>`;
            } else {
                const unlockHint = it.unlockLv ? `Ур. ${it.unlockLv} / ` : '';
                actionBtn = `<button class="btn-small" style="width:100%;" onclick="PP_CRAFT_COSMETIC('${it.id}')">✨ Создать (${rm.craftCost} пыли)</button>
                    <small style="color:var(--ui-muted,#888); font-size:0.7rem !important; text-align:center;">${unlockHint}Гача и Кейсы</small>`;
            }

            return `
                <div class="pp-cos-card ${eq ? 'is-equipped' : ''} ${!owned ? 'is-locked' : ''}">
                    ${preview}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <b style="font-size:0.86rem;">${ESC(it.name)}</b>
                        <span style="font-size:0.69rem; color:${rm.color}; background:${rm.bg}; padding:1px 6px; border-radius:8px; font-weight:700;">${rm.label}</span>
                    </div>
                    <div style="margin-top:auto; display:flex; flex-direction:column; gap:3px;">${actionBtn}</div>
                </div>`;
        }).join('');

        return `
            ${adminNote}
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${cats.map(c => `<button class="btn-small ${cat === c.id ? 'btn-save' : ''}" onclick="PP_SET_CUST_CAT('${c.id}')">${c.lbl}</button>`).join('')}
                </div>
                <span style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:8px; padding:5px 11px; font-size:0.84rem; color:#c084fc;">
                    ✨ Эфирная пыль: <b>${pp.dust || 0}</b>
                </span>
            </div>
            ${customBannerRow}
            <div class="pp-card-grid">${cards}</div>`;
    }

    // === ВКЛАДКА «🌠 ГАЧА (ПРИЗЫВЫ)» — НАСТОЯЩАЯ ГАЧА С БАННЕРОМ И ×1 / ×10 ===
    function BUILD_GACHA_WISH_TAB_HTML(pp) {
        const msk = GET_MSK_PARTS();
        const isAdm = IS_BYPASS_ADMIN();
        const featuredLegs = COSMETICS.filter(c => c.rarity === 'legendary').slice(0, 4);

        const freeCards = ['daily', 'weekly', 'monthly'].map(tk => {
            const cfg = FREE_WISH_POOLS[tk];
            const ready = isAdm || (pp.gacha[cfg.field] !== msk[cfg.keyProp]);
            const remMs = msk[cfg.remProp];
            const chTxt = tk === 'daily' ? 'Обыч. 55% • Редк. 33% • Эпик 10% • Лег. 2%'
                : (tk === 'weekly' ? 'Гарант Редкая+: Редк. 55% • Эпик 35% • Лег. 10%' : 'Гарант Эпик+: Эпик 60% • Лег. 40%');
            return `
                <div class="pp-gacha-card ${ready ? 'is-ready' : ''}">
                    <div>
                        <div style="font-size:2rem; margin-bottom:3px;">${cfg.icon}</div>
                        <div style="font-weight:700; font-size:0.96rem; color:var(--ui-accent,#e6c88c);">${cfg.label}</div>
                        <div style="font-size:0.74rem; color:var(--ui-muted,#888); margin-top:2px;">Сброс: ${cfg.resetTxt}</div>
                        <div style="font-size:0.74rem; color:var(--ui-muted,#aaa); margin-top:6px; background:var(--ui-panel,#221f1c); padding:4px 6px; border-radius:6px;">${chTxt}</div>
                    </div>
                    <div>
                        ${ready
                            ? `<button class="btn-save" style="width:100%; padding:9px; font-size:0.88rem;" onclick="PP_WISH_FREE('${tk}')">🌠 ${isAdm ? 'Призвать (Админ ∞)' : 'Бесплатный призыв'}</button>`
                            : `<div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:7px; font-size:0.8rem; color:var(--ui-muted,#aaa);">
                                ✅ Призвано<br>Через: <b data-pp-rem="${tk}" style="color:var(--ui-accent,#e6c88c);">${FORMAT_REMAINING(remMs)}</b>
                               </div>`}
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.84rem;">
                    🕒 <b id="pp-msk-clock" style="color:var(--ui-accent,#e6c88c);">${msk.clockStr}</b>
                    <span style="margin-left:10px;">✨ Пыль: <b style="color:#c084fc;">${pp.dust || 0}</b></span>
                    <span style="margin-left:10px;">👑 Гарант 5★: <b style="color:#fde047;">${pp.gacha.pityLeg || 0}/15</b></span>
                    <span style="margin-left:10px;">🔮 4★+: <b style="color:#c084fc;">${pp.gacha.pityEpic || 0}/6</b></span>
                </div>
                ${BUILD_SPEED_SWITCH_HTML()}
            </div>

            <!-- ГЛАВНЫЙ БАННЕР АСТРАЛЬНОГО ПРИЗЫВА -->
            <div class="pp-wish-banner">
                ${BANNER_SVG_ARTS.bn_astral}
                <div style="position:relative; z-index:2;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
                        <div>
                            <span style="background:rgba(250,204,21,0.2); border:1px solid #fde047; color:#fde047; font-size:0.72rem; font-weight:800; padding:2px 9px; border-radius:999px;">★★★★★ АСТРАЛЬНЫЙ ПРИЗЫВ</span>
                            <h3 style="margin:6px 0 4px 0; color:#fff; font-size:1.35rem;">Созвездия Хроник Притишья</h3>
                            <div style="font-size:0.83rem; color:#d8d4e8; max-width:520px; line-height:1.4;">
                                Призывайте звёздные метеоры за бесплатные попытки (по МСК) или за Эфирную пыль! Каждая <b>6-я</b> попытка гарантирует <b>Эпик+</b>, каждая <b>15-я</b> — <b>Легендарку 5★</b>.
                            </div>
                        </div>
                        <div style="display:flex; gap:8px; flex-wrap:wrap; align-self:flex-end;">
                            <button class="btn-small" style="padding:10px 14px; font-size:0.88rem; border:1px solid #c084fc;" onclick="PP_WISH_DUST(1)">🌠 ×1 Призыв<br><small style="color:#c084fc;">${isAdm ? 'Админ: 0 ✨' : PAID_WISH_COST_1 + ' ✨ пыли'}</small></button>
                            <button class="btn-save" style="padding:10px 16px; font-size:0.88rem;" onclick="PP_WISH_DUST(10)">🌟 ×10 Призывов<br><small style="opacity:0.88;">${isAdm ? 'Админ: 0 ✨' : PAID_WISH_COST_10 + ' ✨ (−10%)'}</small></button>
                        </div>
                    </div>

                    <div style="display:flex; gap:7px; flex-wrap:wrap; margin-top:12px;">
                        ${featuredLegs.map(it => `<span style="background:rgba(15,12,24,0.72); border:1px solid rgba(251,191,36,0.55); border-radius:8px; padding:4px 9px; font-size:0.76rem; color:#fef08a;">${it.icon || '✨'} ${ESC(it.name)}</span>`).join('')}
                    </div>
                </div>
            </div>

            <div style="font-weight:700; color:var(--ui-accent,#e6c88c); font-size:0.9rem; margin-bottom:8px; text-align:left;">🎁 Бесплатные призывы по таймеру (МСК)</div>
            <div class="pp-gacha-grid">${freeCards}</div>`;
    }

    // === ВКЛАДКА «📦 КЕЙСЫ» — ОТДЕЛЬНЫЕ КЕЙСЫ ЗА ПЫЛЬ С РУЛЕТКОЙ CS-СТИЛЯ ===
    function BUILD_CASES_TAB_HTML(pp) {
        const isAdm = IS_BYPASS_ADMIN();
        const drop = window._ppUi.caseLastDrop;

        const dropBanner = drop ? (() => {
            const rm = RARITY_META[drop.item.rarity];
            const typeLbl = { banner: 'Баннер профиля', frame: 'Рамка аватара', chat: 'Стиль чата', title: 'Титул' }[drop.item.type] || 'Косметика';
            const ico = drop.item.icon || drop.item.badge || '✨';
            const confettiHtml = drop.fresh ? Array.from({ length: 16 }, (_, i) => {
                const ang = (Math.PI * 2 * i) / 16;
                const d = 45 + Math.random() * 75;
                const cols = [rm.color, '#fde047', '#fff', '#c084fc', '#38bdf8'];
                return `<span class="pp-confetti" style="left:50%; top:50%; background:${cols[i % cols.length]}; --cx:${Math.round(Math.cos(ang)*d)}px; --cy:${Math.round(Math.sin(ang)*d)}px;"></span>`;
            }).join('') : '';
            drop.fresh = false;
            return `
                <div class="pp-drop-reveal" style="background:linear-gradient(135deg, ${rm.bg}, #161412); border:2px solid ${rm.color}; box-shadow:0 0 24px ${rm.glow}; border-radius:12px; padding:14px 16px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; text-align:left;">
                    ${confettiHtml}
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:50px; height:50px; border-radius:11px; background:rgba(0,0,0,0.45); border:2px solid ${rm.color}; display:flex; align-items:center; justify-content:center; font-size:1.7rem;">${ico}</div>
                        <div>
                            <div style="font-size:0.76rem; color:${rm.color}; font-weight:800; text-transform:uppercase;">${ESC(drop.caseName || 'Кейс')} • ${rm.label} (${typeLbl})</div>
                            <div style="font-size:1.15rem; font-weight:800; color:#fff; margin:2px 0;">✨ ${ESC(drop.item.name)}</div>
                            <div style="font-size:0.82rem; color:#ddd;">
                                ${drop.isDup ? `Дубликат → <b style="color:#c084fc;">+${drop.dustGain} ✨ пыли</b> и <b>+${drop.xpGain} XP</b>!` : `Добавлено в вашу коллекцию! <b>+${drop.xpGain} XP</b>.`}
                            </div>
                        </div>
                    </div>
                    <button class="btn-save" onclick="PP_EQUIP_COSMETIC('${drop.item.id}')">✨ Надеть сразу</button>
                </div>`;
        })() : '';

        const inspectObj = window._ppUi.inspectCaseId ? DUST_CASES.find(x => x.id === window._ppUi.inspectCaseId) : null;
        const inspectHtml = inspectObj ? (() => {
            const pool = COSMETICS.filter(c => !c.free && (!inspectObj.filterType || inspectObj.filterType.includes(c.type)) && (inspectObj.weights[c.rarity] || 0) > 0);
            return `
                <div style="background:var(--ui-panel2,#161412); border:1px solid ${inspectObj.accent}; border-radius:10px; padding:11px 13px; margin-bottom:14px; text-align:left;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <b style="color:${inspectObj.accent};">🔍 Содержимое: ${inspectObj.icon} ${ESC(inspectObj.name)}</b>
                        <button class="btn-small" style="padding:2px 7px;" onclick="window._ppUi.inspectCaseId=null; RENDER_LOBBY_HTML();">✕</button>
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${pool.map(it => {
                            const rm = RARITY_META[it.rarity];
                            return `<span style="font-size:0.74rem; padding:3px 8px; border-radius:7px; background:${rm.bg}; border:1px solid ${rm.color}; color:#fff;">${it.icon || it.badge || '✨'} ${ESC(it.name)}</span>`;
                        }).join('')}
                    </div>
                </div>`;
        })() : '';

        const casesCards = DUST_CASES.map(c => {
            const canAfford = isAdm || (pp.dust || 0) >= c.cost;
            const wParts = Object.entries(c.weights).filter(([, v]) => v > 0).map(([r, v]) => `<span style="color:${RARITY_META[r].color};">${RARITY_META[r].label.slice(0,4)}. ${v}%</span>`).join(' • ');
            return `
                <div class="pp-gacha-card" style="border-color:${c.accent};">
                    <div>
                        <div style="font-size:2.3rem; margin-bottom:4px;">${c.icon}</div>
                        <div style="font-weight:800; font-size:0.98rem; color:${c.accent};">${ESC(c.name)}</div>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:4px; line-height:1.35;">${ESC(c.desc)}</div>
                        <div style="font-size:0.72rem; margin-top:7px; background:var(--ui-panel,#221f1c); padding:5px 6px; border-radius:6px;">${wParts}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:5px;">
                        <button class="btn-save" style="width:100%; padding:9px; font-size:0.88rem;" ${window._ppUi.caseSpinning ? 'disabled' : ''} onclick="PP_OPEN_DUST_CASE('${c.id}')">
                            🎰 Открыть (${isAdm ? 'Админ: 0 ✨' : c.cost + ' ✨ пыли'})
                        </button>
                        <button class="btn-small" style="width:100%; font-size:0.75rem;" onclick="window._ppUi.inspectCaseId=(window._ppUi.inspectCaseId==='${c.id}'?null:'${c.id}'); RENDER_LOBBY_HTML();">
                            🔍 Что внутри?${!canAfford ? ' (не хватает пыли)' : ''}
                        </button>
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.86rem;">
                    ✨ Ваша Эфирная пыль: <b style="color:#c084fc; font-size:1rem;">${pp.dust || 0}</b>
                    <small style="color:var(--ui-muted,#888); margin-left:6px;">• Рулетка кейсов (как в CS)</small>
                </div>
                ${BUILD_SPEED_SWITCH_HTML()}
            </div>
            ${window._ppUi.caseSpinning ? `<div id="pp-case-reel-stage"></div>` : dropBanner}
            ${inspectHtml}
            <div class="pp-cases-grid">${casesCards}</div>`;
    }

    function BUILD_PROGRESS_TAB_HTML(pp, lvInfo) {
        const msk = GET_MSK_PARTS();
        const caps = (pp.dailyCaps && pp.dailyCaps.day === msk.dayKey) ? pp.dailyCaps : { chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false };
        const isAdm = IS_BYPASS_ADMIN();

        const milestonesHtml = LEVEL_MILESTONES.map(m => {
            const done = isAdm || lvInfo.level >= m.lv;
            return `
                <div style="display:flex; align-items:center; gap:10px; padding:8px 11px; border-radius:8px; background:var(--ui-panel,#221f1c); border:1px solid ${done ? '#4d7c58' : 'var(--ui-border,#3e372f)'}; opacity:${done ? '1' : '0.82'};">
                    <span style="min-width:58px; font-weight:800; color:${done ? '#86efac' : 'var(--ui-accent,#d2b278)'};">${done ? '✅' : '🔒'} Ур.${m.lv}</span>
                    <span style="font-size:0.83rem; color:var(--ui-text,#ddd);">${m.reward}</span>
                </div>`;
        }).join('');

        const sourcesHtml = XP_SOURCES_GUIDE.map(s => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; border-radius:7px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); font-size:0.82rem;">
                <span>${s.icon} ${s.label}</span>
                <span style="white-space:nowrap;"><b style="color:#86efac;">${s.xp}</b> <small style="color:var(--ui-muted,#888);">(${s.cap})</small></span>
            </div>`).join('');

        return `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:14px; text-align:left;">
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:11px; padding:14px; display:flex; flex-direction:column; gap:7px;">
                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.96rem;">⚡ От чего зависит прокачка (XP профиля)</b>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-bottom:2px;">
                        Сегодня получено: визит <b>${caps.visitDone ? '✅' : '—'}</b> • чат <b>${caps.chatCnt || 0}/5</b> • посты/темы <b>${caps.postCnt || 0}/2</b> • реакции <b>${caps.reactCnt || 0}/4</b>
                    </div>
                    ${sourcesHtml}
                </div>
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:11px; padding:14px; display:flex; flex-direction:column; gap:7px;">
                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.96rem;">🏆 Награды и расширение лимитов по уровням</b>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-bottom:2px;">
                        Текущий уровень: <b style="color:#86efac;">Ур. ${lvInfo.level}</b> (${lvInfo.xp} / ${lvInfo.nextCeil} XP до след. уровня)
                    </div>
                    ${milestonesHtml}
                </div>
            </div>`;
    }

    function BUILD_TESTS_TAB_HTML(pp) {
        const active = window._ppUi.activeTest;
        if (active === 'class' || active === 'align' || active === 'race') {
            const list = active === 'class' ? CLASS_QUIZ : (active === 'race' ? RACE_QUIZ : ALIGN_QUIZ);
            const titles = { class: '⚔️ Тест: Какой класс D&D тебе подходит?', align: '⚖️ Тест: Твоё мировоззрение D&D', race: '🧬 Тест: Какая раса D&D тебе близка?' };
            const step = window._ppUi.testStep || 0;
            const q = list[step];
            return `
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:12px; padding:18px; text-align:left; max-width:680px; margin:0 auto;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">${titles[active]}</b>
                        <small style="color:var(--ui-muted,#aaa);">Вопрос ${step + 1} из ${list.length}</small>
                    </div>
                    <div style="font-size:1.05rem; font-weight:600; margin-bottom:14px; line-height:1.4;">${ESC(q.q)}</div>
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${q.opts.map((o, idx) => `<button class="btn-small" style="text-align:left; padding:11px 14px; font-size:0.9rem; line-height:1.35;" onclick="PP_ANSWER_TEST(${idx})">${ESC(o.t)}</button>`).join('')}
                    </div>
                    <div style="margin-top:14px; text-align:right;">
                        <button class="btn-small" onclick="window._ppUi.activeTest=null; RENDER_LOBBY_HTML();">Отменить</button>
                    </div>
                </div>`;
        }

        const clsRes = pp.tests.dndClass, algRes = pp.tests.alignment, raceRes = pp.tests.dndRace;
        return `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(260px, 1fr)); gap:12px; text-align:left;">
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                    <div>
                        <div style="font-size:1.05rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:5px;">⚔️ Какой класс D&D тебе идеален?</div>
                        <p style="font-size:0.83rem; color:var(--ui-muted,#aaa); margin:0 0 9px 0;">6 ролевых ситуаций определят главный класс и мультикласс (+50 XP).</p>
                        ${clsRes ? `<div style="background:var(--ui-panel,#221f1c); border:1px solid #6cb878; border-radius:8px; padding:9px 11px;">
                            <div style="font-weight:700; color:#86efac;">🧭 Класс: ${ESC(clsRes.main)}</div>
                            <div style="font-size:0.8rem; color:var(--ui-accent,#d2b278); margin:2px 0;">Мультикласс: ${ESC(clsRes.second)}</div>
                            <div style="font-size:0.8rem; color:var(--ui-text,#ddd); line-height:1.36; margin-top:3px;">${ESC(CLASS_DESC[clsRes.main] || '')}</div>
                        </div>` : ''}
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn-save btn-small" style="flex:1; padding:8px;" onclick="PP_START_TEST('class')">${clsRes ? '🔄 Пройти заново' : '▶️ Пройти (+50 XP)'}</button>
                        ${clsRes ? `<button class="btn-small" onclick="SET_HUB_MAIN_TAB('play', 'player_chars', 'create')">⚔️ Создать героя</button>` : ''}
                    </div>
                </div>

                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                    <div>
                        <div style="font-size:1.05rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:5px;">⚖️ Твоё мировоззрение D&D</div>
                        <p style="font-size:0.83rem; color:var(--ui-muted,#aaa); margin:0 0 9px 0;">5 моральных дилемм определят твоё мировоззрение (+35 XP).</p>
                        ${algRes ? `<div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-accent,#d2b278); border-radius:8px; padding:9px 11px;">
                            <div style="font-weight:700; color:var(--ui-accent,#e6c88c);">⚖️ ${ESC(algRes.value)}</div>
                            <small style="color:var(--ui-muted,#888);">Пройдено ${ESC(algRes.date || '')}</small>
                        </div>` : ''}
                    </div>
                    <button class="btn-save btn-small" style="padding:8px;" onclick="PP_START_TEST('align')">${algRes ? '🔄 Пройти заново' : '▶️ Пройти (+35 XP)'}</button>
                </div>

                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:14px; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                    <div>
                        <div style="font-size:1.05rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:5px;">🧬 Какая раса тебе близка?</div>
                        <p style="font-size:0.83rem; color:var(--ui-muted,#aaa); margin:0 0 9px 0;">4 быстрых вопроса подберут твой фэнтезийный народ (+35 XP).</p>
                        ${raceRes ? `<div style="background:var(--ui-panel,#221f1c); border:1px solid #38bdf8; border-radius:8px; padding:9px 11px;">
                            <div style="font-weight:700; color:#7dd3fc;">🧬 Раса: ${ESC(raceRes.main)}</div>
                            <div style="font-size:0.8rem; color:var(--ui-muted,#aaa); margin-top:2px;">Также близко: ${ESC(raceRes.second)}</div>
                        </div>` : ''}
                    </div>
                    <button class="btn-save btn-small" style="padding:8px;" onclick="PP_START_TEST('race')">${raceRes ? '🔄 Пройти заново' : '▶️ Пройти (+35 XP)'}</button>
                </div>
            </div>

            <label style="display:inline-flex; align-items:center; gap:8px; margin-top:13px; cursor:pointer; font-size:0.85rem;">
                <input type="checkbox" ${pp.tests.showBadges !== false ? 'checked' : ''} onchange="PP_TOGGLE_TEST_BADGES()" style="width:auto;">
                <span>Показывать значки результатов тестов в шапке моего профиля</span>
            </label>`;
    }

    // ================================================================
    // 9. ДЕКОРИРОВАНИЕ ПРОФИЛЯ, ЧУЖИХ ПРОФИЛЕЙ, ЧАТА И ЛЕНТЫ
    // ================================================================
    function BUILD_BADGES_ROW_HTML(pp, lvInfo) {
        const badges = [BUILD_DESIGNER_TITLE_HTML(GET_TITLE_OBJ(pp), lvInfo.level)];
        if (pp.tests.showBadges !== false) {
            if (pp.tests.dndClass?.main) badges.push(`<span style="background:rgba(20,38,26,0.85); border:1px solid #4d7c58; color:#9be5a8; padding:2px 9px; border-radius:12px; font-size:0.75rem;">🧭 ${ESC(pp.tests.dndClass.main)}</span>`);
            if (pp.tests.dndRace?.main)  badges.push(`<span style="background:rgba(16,35,52,0.85); border:1px solid #38bdf8; color:#bae6fd; padding:2px 9px; border-radius:12px; font-size:0.75rem;">🧬 ${ESC(pp.tests.dndRace.main)}</span>`);
            if (pp.tests.alignment?.value) badges.push(`<span style="background:rgba(30,24,42,0.85); border:1px solid #7c58a8; color:#e9d5ff; padding:2px 9px; border-radius:12px; font-size:0.75rem;">⚖️ ${ESC(pp.tests.alignment.value)}</span>`);
        }
        return badges.join(' ');
    }

    function BUILD_MY_FAVS_CARD_HTML(pp) {
        const f = pp.favs || {};
        if (window._ppUi.editingFavs) {
            const selClasses = Array.isArray(f.classes) ? f.classes : [];
            const selStyle = 'padding:6px 8px; background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); border-radius:7px; text-align:left; color-scheme:dark; width:100%;';
            return `
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:10px; padding:12px 14px; margin-bottom:14px; text-align:left; display:flex; flex-direction:column; gap:9px;">
                    <b style="color:var(--ui-accent,#e6c88c);">🎭 Игровая визитка (любимые классы, роль и стиль)</b>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Любимые классы D&D (выберите до 3):</small>
                        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:5px;">
                            ${ALL_DND_CLASSES.map(cl => {
                                const on = selClasses.includes(cl.id);
                                return `<button class="btn-small ${on ? 'btn-save' : ''}" style="padding:3px 8px; font-size:0.76rem;" onclick="PP_TOGGLE_FAV_CLASS('${cl.id}')">${cl.icon} ${cl.id}</button>`;
                            }).join('')}
                        </div>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Любимая роль:</small><select id="pp-fav-role" style="${selStyle} margin-top:3px;"><option value="">— Не выбрано —</option>${FAV_ROLES.map(r => `<option value="${ESC(r)}" ${f.role === r ? 'selected' : ''}>${ESC(r)}</option>`).join('')}</select></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Любимый стиль игр:</small><select id="pp-fav-style" style="${selStyle} margin-top:3px;"><option value="">— Не выбрано —</option>${FAV_STYLES.map(s => `<option value="${ESC(s)}" ${f.style === s ? 'selected' : ''}>${ESC(s)}</option>`).join('')}</select></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Опыт в НРИ:</small><select id="pp-fav-exp" style="${selStyle} margin-top:3px;"><option value="">— Не выбрано —</option>${EXP_LEVELS.map(e => `<option value="${ESC(e)}" ${f.exp === e ? 'selected' : ''}>${ESC(e)}</option>`).join('')}</select></div>
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Девиз / любимая фраза игрока:</small>
                        <input type="text" id="pp-fav-motto" value="${ESC(f.motto || '')}" placeholder="Напр.: Бросаю на харизму, даже если передо мной дракон!" style="${selStyle} margin-top:3px;">
                    </div>
                    <div style="display:flex; gap:7px; justify-content:flex-end;">
                        <button class="btn-small" onclick="window._ppUi.editingFavs=false; RENDER_LOBBY_HTML();">Отмена</button>
                        <button class="btn-small btn-save" onclick="PP_SAVE_FAVS_FORM()">💾 Сохранить визитку</button>
                    </div>
                </div>`;
        }

        const pills = BUILD_FAVS_PILLS_HTML(pp);
        return `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 13px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; text-align:left;">
                <div style="flex:1; min-width:220px;">
                    ${pills
                        ? `<div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">${pills}</div>`
                        : `<span style="font-size:0.82rem; color:var(--ui-muted,#888);">🎭 Игровая визитка не заполнена — укажите любимые классы, роль и стиль игр!</span>`}
                    ${f.motto ? `<div style="font-size:0.8rem; color:var(--ui-muted,#bbb); font-style:italic; margin-top:5px;">«${ESC(f.motto)}»</div>` : ''}
                </div>
                <button class="btn-small" onclick="window._ppUi.editingFavs=true; RENDER_LOBBY_HTML();">🎭 ${pills ? 'Изменить визитку' : 'Указать любимые классы'}</button>
            </div>`;
    }

    function ENHANCE_MY_PROFILE_SCREEN() {
        const key = CUR_LOGIN();
        if (!key || window._hubMainTab !== 'profile') return;
        const panel = document.querySelector('#lobby-screen .hub-shell > .panel');
        if (!panel) return;

        const pp = GET_PP(key);
        const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, IS_BYPASS_ADMIN());
        const freeGacha = COUNT_FREE_GACHA_READY(key);

        const banner = panel.querySelector('.hub-profile-banner');
        if (banner && !window._hubEditingProfile) {
            APPLY_BANNER_DECOR(banner, pp);
            const avEl = banner.querySelector('img, div[style*="border-radius:50%"]');
            if (avEl) APPLY_AVATAR_FRAME(avEl, pp, true);

            const h2 = banner.querySelector('h2');
            if (h2 && !banner.querySelector('[data-pp-xp-box]')) {
                const xpBox = document.createElement('div');
                xpBox.setAttribute('data-pp-xp-box', '1');
                xpBox.style.cssText = 'margin-top:8px; position:relative; z-index:2;';
                xpBox.innerHTML = `
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:7px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>
                    <div style="max-width:430px;">
                        <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:#e5dfd5; margin-bottom:3px;">
                            <span>Прогресс профиля (Ур. ${lvInfo.level})</span>
                            <span>${lvInfo.xp} / ${lvInfo.nextCeil} XP • ✨ ${pp.dust || 0} пыли</span>
                        </div>
                        <div style="height:6px; background:rgba(0,0,0,0.58); border-radius:4px; overflow:hidden; border:1px solid rgba(255,255,255,0.18);">
                            <div style="width:${lvInfo.pct}%; height:100%; background:linear-gradient(90deg, #c8a66a, #fde047); transition:width 0.3s;"></div>
                        </div>
                    </div>`;
                h2.parentElement.after(xpBox);
            }
        }

        if (banner && !panel.querySelector('[data-pp-subtabs]')) {
            const st = window._ppUi.subTab || 'overview';
            const gBadge = freeGacha > 0 ? ` <span style="background:#4d7c58; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.7rem; margin-left:3px;">${freeGacha}</span>` : '';
            const mkBtn = (id, lbl) => `<button data-custom-bg="1" class="pp-subtab-btn ${st === id ? 'is-active' : ''}" onclick="PP_SET_SUBTAB('${id}')">${lbl}</button>`;

            const subBar = document.createElement('div');
            subBar.className = 'pp-subtabs';
            subBar.setAttribute('data-pp-subtabs', '1');
            subBar.innerHTML = `
                ${mkBtn('overview',  '👤 Обзор')}
                ${mkBtn('customize', '🎨 Кастомизация')}
                ${mkBtn('gacha',     `🌠 Гача${gBadge}`)}
                ${mkBtn('cases',     '📦 Кейсы')}
                ${mkBtn('tests',     '🧭 Тесты')}
                ${mkBtn('progress',  '⭐ Уровень')}
            `;
            banner.after(subBar);

            if (st !== 'overview') {
                let sib = subBar.nextElementSibling;
                while (sib) { sib.style.display = 'none'; sib = sib.nextElementSibling; }
                const body = document.createElement('div');
                body.setAttribute('data-pp-tab-body', '1');
                if (st === 'customize') body.innerHTML = BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo);
                else if (st === 'gacha') body.innerHTML = BUILD_GACHA_WISH_TAB_HTML(pp);
                else if (st === 'cases') body.innerHTML = BUILD_CASES_TAB_HTML(pp);
                else if (st === 'tests') body.innerHTML = BUILD_TESTS_TAB_HTML(pp);
                else if (st === 'progress') body.innerHTML = BUILD_PROGRESS_TAB_HTML(pp, lvInfo);
                subBar.after(body);
            } else {
                const u = CUR_USER();
                const cs = (typeof GC === 'function') ? GC() : [];
                const myH = cs.filter(c => typeof IS_MY_HERO === 'function' && IS_MY_HERO(c, u)).length;
                const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
                const myR = rooms.filter(r => (typeof GET_ROOM_META === 'function') && GET_ROOM_META(r.code).ownerLogin === key).length;
                const myT = ((typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES() : []).filter(t => SAFE_KEY(t.authorLogin) === key).length;

                const overviewExtras = document.createElement('div');
                overviewExtras.innerHTML = `
                    ${BUILD_MY_FAVS_CARD_HTML(pp)}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 12px; margin-bottom:14px; font-size:0.82rem; color:var(--ui-muted,#aaa);">
                        <span>📊 <b>Лимиты уровня ${lvInfo.level}:</b>
                            Герои <b>${myH}/${lim.isUnlimited ? '∞' : lim.heroes}</b> •
                            Комнаты ГМ <b>${myR}/${lim.isUnlimited ? '∞' : lim.rooms}</b> •
                            Шаблоны <b>${myT}/${lim.isUnlimited ? '∞' : lim.templates}</b>
                        </span>
                        <button class="btn-small" style="padding:2px 8px; font-size:0.75rem;" onclick="PP_SET_SUBTAB('progress')">⭐ Как качать XP →</button>
                    </div>`;
                subBar.after(overviewExtras);
            }
        }
    }

    function DECORATE_HUB_NAV() {
        const key = CUR_LOGIN();
        if (!key) return;
        const nav = document.querySelector('.hub-nav-bar');
        if (!nav) return;
        const pp = GET_PP(key);

        const miniAv = nav.querySelector('img, span[style*="border-radius:50%"]');
        if (miniAv) APPLY_AVATAR_FRAME(miniAv, pp, false);

        const profTab = Array.from(nav.querySelectorAll('.hub-tab-btn')).find(b => b.textContent.includes('Профиль'));
        const ready = COUNT_FREE_GACHA_READY(key);
        if (profTab && ready > 0 && !profTab.querySelector('[data-pp-nav-dot]')) {
            profTab.insertAdjacentHTML('beforeend', `<span data-pp-nav-dot="1" title="Есть бесплатный призыв в Гаче!" style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#4ade80; margin-left:5px; vertical-align:middle;"></span>`);
        }
    }

    function DECORATE_CHAT_AND_FEED() {
        document.querySelectorAll('#hub-chat-messages .hub-chat-msg').forEach(msgEl => {
            const av = msgEl.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const chStyle = GET_CHAT_STYLE(pp);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            const ttObj = GET_TITLE_OBJ(pp);

            Array.from(msgEl.classList).forEach(cl => { if (cl.startsWith('pp-ch-')) msgEl.classList.remove(cl); });
            if (chStyle.cls && chStyle.cls !== 'pp-ch-default') {
                msgEl.classList.add('pp-ch-styled', chStyle.cls);
                msgEl.setAttribute('data-ch-mark', chStyle.badge || '');
            } else {
                msgEl.removeAttribute('data-ch-mark');
            }
            if (av) APPLY_AVATAR_FRAME(av, pp, false);
            const nameB = msgEl.querySelector('b');
            if (nameB && !msgEl.querySelector('[data-pp-chat-lv]')) {
                if (chStyle.badge && !nameB.textContent.startsWith(chStyle.badge)) nameB.textContent = `${chStyle.badge} ${nameB.textContent}`;
                nameB.insertAdjacentHTML('afterend', `<span data-pp-chat-lv="1" style="margin-left:5px; transform:scale(0.86); transform-origin:left center; display:inline-block;">${BUILD_DESIGNER_TITLE_HTML(ttObj, lvInfo.level)}</span>`);
            }
        });

        document.querySelectorAll('#hub-feed-stream .hub-feed-card').forEach(card => {
            const av = card.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            if (av) APPLY_AVATAR_FRAME(av, pp, true);
            const nameB = card.querySelector('b');
            if (nameB && !card.querySelector('[data-pp-feed-lv]')) {
                nameB.insertAdjacentHTML('afterend', `<span data-pp-feed-lv="1" style="margin-left:6px; transform:scale(0.88); transform-origin:left center; display:inline-block;">${BUILD_DESIGNER_TITLE_HTML(GET_TITLE_OBJ(pp), lvInfo.level)}</span>`);
            }
        });
    }

    let chatObs = null;
    function ATTACH_HOME_OBSERVERS() {
        if (chatObs) { chatObs.disconnect(); chatObs = null; }
        const targets = [document.getElementById('hub-chat-messages'), document.getElementById('hub-feed-stream')].filter(Boolean);
        if (!targets.length) return;
        chatObs = new MutationObserver(() => DECORATE_CHAT_AND_FEED());
        targets.forEach(t => chatObs.observe(t, { childList: true }));
        DECORATE_CHAT_AND_FEED();
    }

    function UPDATE_MSK_TIMERS_IN_DOM() {
        const msk = GET_MSK_PARTS();
        const clk = document.getElementById('pp-msk-clock');
        if (clk) clk.textContent = msk.clockStr;
        ['daily', 'weekly', 'monthly'].forEach(tk => {
            const el = document.querySelector(`[data-pp-rem="${tk}"]`);
            if (el) el.textContent = FORMAT_REMAINING(msk[FREE_WISH_POOLS[tk].remProp]);
        });
    }

    function APPLY_DYNAMIC_DECORATIONS() {
        ENSURE_PP_CSS();
        if (typeof GET_SESSION === 'function' && GET_SESSION()) return;
        if (!CUR_USER()) return;
        DECORATE_HUB_NAV();
        if (window._hubMainTab === 'home') DECORATE_CHAT_AND_FEED();
        else if (window._hubMainTab === 'profile' && !window._hubEditingProfile && !window._ppUi.editingFavs && !window._ppUi.caseSpinning && !window._ppUi.activeTest && !document.getElementById('pp-wish-overlay')) {
            if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
        }
    }

    // ================================================================
    // 10. БАЛАНСНЫЕ ЛИМИТЫ И ХУКИ В ПРИЛОЖЕНИЕ
    // ================================================================
    function CHECK_HERO_LIMIT_BEFORE_CREATE() {
        if (IS_BYPASS_ADMIN()) return true;
        const u = CUR_USER(), key = CUR_LOGIN();
        if (!u || !key) return true;
        const lvInfo = CALC_PROFILE_LEVEL(GET_PP(key).xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const myHeroes = (typeof GC === 'function' ? GC() : []).filter(c => typeof IS_MY_HERO === 'function' && IS_MY_HERO(c, u));
        if (myHeroes.length >= lim.heroes) {
            showMessage('🔒 Достигнут лимит персонажей', `На <b>${lvInfo.level}-м уровне профиля</b> доступно до <b>${lim.heroes} личных героев</b> (сейчас: ${myHeroes.length}). Повысьте уровень профиля или удалите лишнего героя!`);
            return false;
        }
        return true;
    }

    function CHECK_ROOM_LIMIT_BEFORE_CREATE() {
        if (IS_BYPASS_ADMIN()) return true;
        const key = CUR_LOGIN();
        if (!key) return true;
        const lvInfo = CALC_PROFILE_LEVEL(GET_PP(key).xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const myRooms = ((typeof GET_ROOMS === 'function') ? GET_ROOMS() : []).filter(r => (typeof GET_ROOM_META === 'function') && GET_ROOM_META(r.code).ownerLogin === key);
        if (myRooms.length >= lim.rooms) {
            showMessage('🔒 Достигнут лимит комнат ГМ', `На <b>${lvInfo.level}-м уровне профиля</b> можно держать до <b>${lim.rooms} собственных комнат</b> (сейчас: ${myRooms.length}).`);
            return false;
        }
        return true;
    }

    function CHECK_TPL_LIMIT_BEFORE_SHARE() {
        if (IS_BYPASS_ADMIN()) return true;
        const key = CUR_LOGIN();
        if (!key) return true;
        const lvInfo = CALC_PROFILE_LEVEL(GET_PP(key).xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const myTpls = ((typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES() : []).filter(t => SAFE_KEY(t.authorLogin) === key);
        if (myTpls.length >= lim.templates) {
            showMessage('🔒 Лимит опубликованных шаблонов', `На <b>${lvInfo.level}-м уровне профиля</b> можно опубликовать до <b>${lim.templates} шаблонов</b>.`);
            return false;
        }
        return true;
    }

    const _ORIG_LOBBY_PP = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_PP === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            ENSURE_PP_CSS();
            _ORIG_LOBBY_PP();
            if (!CUR_USER()) return;
            DECORATE_HUB_NAV();
            if (window._hubMainTab === 'profile') ENHANCE_MY_PROFILE_SCREEN();
            else if (window._hubMainTab === 'home') ATTACH_HOME_OBSERVERS();
        };
    }

    const _ORIG_PUB_PROF_PP = window.OPEN_PUBLIC_USER_PROFILE;
    if (typeof _ORIG_PUB_PROF_PP === 'function') {
        window.OPEN_PUBLIC_USER_PROFILE = function(loginKey) {
            ENSURE_PP_CSS();
            _ORIG_PUB_PROF_PP(loginKey);
            const key = SAFE_KEY(loginKey);
            const cont = document.getElementById('hub-public-profile-content');
            if (!key || !cont) return;
            const pp = GET_PP(key);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);

            const hdr = cont.firstElementChild;
            if (hdr) {
                APPLY_BANNER_DECOR(hdr, pp);
                hdr.style.padding = '14px';
                hdr.style.borderRadius = '10px';
                const av = hdr.querySelector('img, div[style*="border-radius:50%"]');
                if (av) APPLY_AVATAR_FRAME(av, pp, true);
                const infoDiv = hdr.children[1];
                if (infoDiv) {
                    const favPills = BUILD_FAVS_PILLS_HTML(pp);
                    infoDiv.insertAdjacentHTML('beforeend',
                        `<div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin-top:7px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>` +
                        (favPills ? `<div style="display:flex; gap:4px; flex-wrap:wrap; margin-top:5px;">${favPills}</div>` : '') +
                        (pp.favs?.motto ? `<div style="font-size:0.78rem; color:#ddd; font-style:italic; margin-top:4px;">«${ESC(pp.favs.motto)}»</div>` : '')
                    );
                }
            }
        };
    }

    const _ORIG_DM_RENDER_PP = window.RENDER_USER_DM_MODAL;
    if (typeof _ORIG_DM_RENDER_PP === 'function') {
        window.RENDER_USER_DM_MODAL = function() {
            ENSURE_PP_CSS();
            _ORIG_DM_RENDER_PP();
            const peer = window._hubDmActivePeer;
            const profCol = document.querySelector('#hub-user-dm-content .hub-dm-prof-col');
            if (!peer || !profCol) return;
            const pp = GET_PP(peer);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            const topCard = profCol.children[1];
            if (topCard) {
                APPLY_BANNER_DECOR(topCard, pp);
                topCard.style.padding = '12px 8px';
                topCard.style.borderRadius = '9px';
                const av = topCard.querySelector('img, div[style*="border-radius:50%"]');
                if (av) APPLY_AVATAR_FRAME(av, pp, true);
                topCard.insertAdjacentHTML('beforeend', `<div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:center; margin-top:5px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>`);
            }
        };
    }

    const _ORIG_HUB_CHAT_PP = window.HUB_SEND_CHAT_MSG;
    if (typeof _ORIG_HUB_CHAT_PP === 'function') {
        window.HUB_SEND_CHAT_MSG = function() {
            const hadTxt = !!(document.getElementById('hub-global-chat-inp')?.value || '').trim();
            _ORIG_HUB_CHAT_PP();
            if (hadTxt) window.PP_ADD_XP(5, '', 'chatCnt', 5);
        };
    }
    const _ORIG_HUB_POST_PP = window.HUB_PUBLISH_FEED_POST;
    if (typeof _ORIG_HUB_POST_PP === 'function') {
        window.HUB_PUBLISH_FEED_POST = function() {
            const hadContent = !!((document.getElementById('hub-feed-post-inp')?.value || '').trim() || (window._hubFeedDraftImgs && window._hubFeedDraftImgs.length));
            _ORIG_HUB_POST_PP();
            if (hadContent) window.PP_ADD_XP(25, 'Публикация поста в Ленте', 'postCnt', 2);
        };
    }
    const _ORIG_HUB_CMT_PP = window.HUB_ADD_FEED_COMMENT;
    if (typeof _ORIG_HUB_CMT_PP === 'function') {
        window.HUB_ADD_FEED_COMMENT = function(postId) {
            const hadTxt = !!(document.getElementById(`hub-fp-cmt-${postId}`)?.value || '').trim();
            _ORIG_HUB_CMT_PP(postId);
            if (hadTxt) window.PP_ADD_XP(5, '', 'reactCnt', 4);
        };
    }
    const _ORIG_LVLUP_CONF_PP = window.CONFIRM_HERO_LEVEL_UP;
    if (typeof _ORIG_LVLUP_CONF_PP === 'function') {
        window.CONFIRM_HERO_LEVEL_UP = function(mode) {
            _ORIG_LVLUP_CONF_PP(mode);
            window.PP_ADD_XP(30, 'Повышение уровня героя в кампании');
        };
    }

    ['PLAYER_CREATE_AND_FILL_NOW_IN_LOBBY', 'PLAYER_CREATE_MANUAL_HERO', 'PLAYER_CREATE_AUTO_HERO', 'PLAYER_CREATE_FROM_TEMPLATE', 'PLAYER_USE_SHARED_USER_TEMPLATE'].forEach(fnName => {
        const orig = window[fnName];
        if (typeof orig !== 'function') return;
        window[fnName] = function() {
            if (!CHECK_HERO_LIMIT_BEFORE_CREATE()) return;
            const before = (typeof GC === 'function') ? GC().length : 0;
            const res = orig.apply(this, arguments);
            const after = (typeof GC === 'function') ? GC().length : 0;
            if (after > before) window.PP_ADD_XP(20, 'Создан новый персонаж');
            return res;
        };
    });

    const _ORIG_CREATE_ROOM_PP = window.CREATE_NEW_ROOM_AS_GM;
    if (typeof _ORIG_CREATE_ROOM_PP === 'function') {
        window.CREATE_NEW_ROOM_AS_GM = function() {
            if (!CHECK_ROOM_LIMIT_BEFORE_CREATE()) return;
            const before = (typeof GET_ROOMS === 'function') ? GET_ROOMS().length : 0;
            const res = _ORIG_CREATE_ROOM_PP.apply(this, arguments);
            const after = (typeof GET_ROOMS === 'function') ? GET_ROOMS().length : 0;
            if (after > before) window.PP_ADD_XP(30, 'Создана новая кампания');
            return res;
        };
    }

    const _ORIG_SHARE_TPL_PP = window.CONFIRM_SHARE_CHAR_TEMPLATE;
    if (typeof _ORIG_SHARE_TPL_PP === 'function') {
        window.CONFIRM_SHARE_CHAR_TEMPLATE = function(charIdx) {
            if (!CHECK_TPL_LIMIT_BEFORE_SHARE()) return;
            const before = (typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES().length : 0;
            const res = _ORIG_SHARE_TPL_PP(charIdx);
            const after = (typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES().length : 0;
            if (after > before) window.PP_ADD_XP(40, 'Опубликован шаблон персонажа');
            return res;
        };
    }

    const _ORIG_END_SESS_PP = window.END_SESSION_RECORD;
    if (typeof _ORIG_END_SESS_PP === 'function') {
        window.END_SESSION_RECORD = function() {
            const r = _ORIG_END_SESS_PP.apply(this, arguments);
            window.PP_ADD_XP(60, 'Завершена игровая сессия');
            return r;
        };
    }

    SYNC_SERVER_TIME();
    SYNC_PP_CLOUD();
    if (mskCountdownTimer) clearInterval(mskCountdownTimer);
    mskCountdownTimer = setInterval(UPDATE_MSK_TIMERS_IN_DOM, 1000);

    if (CUR_USER() && !(typeof GET_SESSION === 'function' && GET_SESSION())) {
        if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
    }
})();
