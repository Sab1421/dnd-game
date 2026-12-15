// ================================================================
// 🏆 ПРОФИЛЬ 8.9 (55 .webp Кубов с анимацией и пьедесталами, Кузница Слияния, Достижения, 3 скорости кейсов): 6 УРОВНЕЙ РЕДКОСТИ (ОБЫЧНАЯ → МИФИЧЕСКАЯ),
// 47 БАННЕРОВ, 47 РАМОК, 20 СТИЛЕЙ ЧАТА (83 .WEBP АРТА),
// 12 УНИКАЛЬНЫХ МИФИЧЕСКИХ СЦЕН БАННЕРОВ + 14 УНИКАЛЬНЫХ МИФИЧЕСКИХ
// ЭФФЕКТОВ РАМОК + НАСТРОЙКА ЦВЕТА СВЕЧЕНИЯ, РОВНОЕ ОТОБРАЖЕНИЕ
// КАСТОМИЗАЦИИ И РАМОК В ЧАТЕ ПОЛЬЗОВАТЕЛЕЙ (profile_plus.js)
// Хранится в ветке Firebase campaign_v2/user_profile_plus/{login}
// ================================================================
(function INIT_PROFILE_PLUS_V8_9() {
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
    // 1. ШЕСТЬ УРОВНЕЙ РЕДКОСТИ (ОБЫЧНАЯ → НЕОБЫЧНАЯ → РЕДКАЯ → ЭПИК → ЛЕГЕНДА → МИФИК)
    // ================================================================
    const RARITY_ORDER = { common: 1, uncommon: 2, rare: 3, epic: 4, legendary: 5, mythic: 6 };
    const RARITY_META = {
        common:    { label: 'Обычная',     stars: '★',      color: '#9ca3af', bg: 'rgba(148,163,184,0.13)', glow: 'rgba(148,163,184,0.34)', beam: '#cbd5e1', dust: 10,  xpDup: 10,  craftCost: 50 },
        uncommon:  { label: 'Необычная',   stars: '★★',     color: '#4ade80', bg: 'rgba(74,222,128,0.14)',  glow: 'rgba(74,222,128,0.48)',  beam: '#4ade80', dust: 25,  xpDup: 15,  craftCost: 120 },
        rare:      { label: 'Редкая',      stars: '★★★',    color: '#38bdf8', bg: 'rgba(56,189,248,0.16)',  glow: 'rgba(56,189,248,0.60)',  beam: '#38bdf8', dust: 60,  xpDup: 22,  craftCost: 260 },
        epic:      { label: 'Эпическая',   stars: '★★★★',   color: '#c084fc', bg: 'rgba(192,132,252,0.19)', glow: 'rgba(192,132,252,0.75)', beam: '#c084fc', dust: 140, xpDup: 38,  craftCost: 560 },
        legendary: { label: 'Легендарная', stars: '★★★★★',  color: '#fbbf24', bg: 'rgba(245,158,11,0.22)',  glow: 'rgba(251,191,36,0.90)',  beam: '#fde047', dust: 320, xpDup: 65,  craftCost: 1200 },
        mythic:    { label: 'Мифическая',  stars: '✦ 6★ ✦', color: '#ff4d8d', bg: 'rgba(244,63,94,0.25)',   glow: 'rgba(255,77,141,0.96)',  beam: '#ff3e81', dust: 650, xpDup: 115, craftCost: 2400 }
    };

    // Правила Кузницы Слияния (Bongo Cat style): сбалансировано против абуза пыли и слишком лёгких Мификов
    // 5 Обычных -> 1 Необычный | 5 Необычных -> 1 Редкий | 4 Редких -> 1 Эпик | 5 Эпиков -> 1 Легендарка | 5 Легендарок -> 1 Мифик
    const FUSION_RECIPES = [
        { from: 'common',    to: 'uncommon',  need: 5, xp: 15, label: 'Обычные → Необычный' },
        { from: 'uncommon',  to: 'rare',      need: 5, xp: 25, label: 'Необычные → Редкий' },
        { from: 'rare',      to: 'epic',      need: 4, xp: 40, label: 'Редкие → Эпический' },
        { from: 'epic',      to: 'legendary', need: 5, xp: 65, label: 'Эпические → Легендарный' },
        { from: 'legendary', to: 'mythic',    need: 5, xp: 110, label: 'Легендарные → ✦ Мифический' }
    ];
    const FUSION_MAP = {};
    FUSION_RECIPES.forEach(r => { FUSION_MAP[r.from] = r; });

    const MYTHIC_GLOW_PRESETS = [
        { id: 'auto',    label: 'Родной цвет рамки', swatch: 'conic-gradient(from 0deg, #fbbf24, #ff4d8d, #38bdf8, #a855f7, #fbbf24)' },
        { id: 'prism',   label: 'Призма (Радуга)',   swatch: 'linear-gradient(135deg, #ff4d8d, #fde047, #22d3ee, #c084fc)' },
        { id: '#ff4d8d', label: 'Алый Мифик',        swatch: '#ff4d8d' },
        { id: '#fbbf24', label: 'Драконье золото',   swatch: '#fbbf24' },
        { id: '#f97316', label: 'Пламя Аверно',      swatch: '#f97316' },
        { id: '#ef4444', label: 'Кровавый рубин',    swatch: '#ef4444' },
        { id: '#a855f7', label: 'Аметист Бездны',    swatch: '#a855f7' },
        { id: '#22d3ee', label: 'Неон Циан',         swatch: '#22d3ee' },
        { id: '#38bdf8', label: 'Лисьи огни',        swatch: '#38bdf8' },
        { id: '#34d399', label: 'Изумруд',           swatch: '#34d399' },
        { id: '#f472b6', label: 'Сакура',            swatch: '#f472b6' },
        { id: '#f8fafc', label: 'Лунный свет',       swatch: '#f8fafc' }
    ];

    // ================================================================
    // 2. ТЕМАТИЧЕСКИЕ КОЛЛЕКЦИИ-СЕТЫ (32 СТИЛЯ: ЭПИК / ЛЕГЕНДА / МИФИК)
    // ================================================================
    const COLLECTIONS = [
        { id: 'set_dragon',        name: 'Сокровищница Дракона',  style: 'Тёмный Эпик (BG3)',       icon: '🐉', accent: '#fbbf24', rarity: 'mythic' },
        { id: 'set_astral',        name: 'Астральная Библиотека', style: 'Сияющее Аниме (HSR)',     icon: '🌌', accent: '#818cf8', rarity: 'mythic' },
        { id: 'set_sakura',        name: 'Лунная Сакура',         style: 'Японская акварель',       icon: '🌸', accent: '#f472b6', rarity: 'mythic' },
        { id: 'set_neon',          name: 'Неоновый Маготех',      style: 'Киберпанк (Arcane)',      icon: '⚡', accent: '#22d3ee', rarity: 'mythic' },
        { id: 'set_averno',        name: 'Врата Аверно',          style: 'Дарк-масло (Diablo)',     icon: '🔥', accent: '#f97316', rarity: 'mythic' },
        { id: 'set_vampire',       name: 'Замок Кровавой Луны',   style: 'Готика (Castlevania)',    icon: '🦇', accent: '#ef4444', rarity: 'mythic' },
        { id: 'set_celestial',     name: 'Небесное Святилище',    style: 'Высокое фэнтези',         icon: '🕊️', accent: '#fef08a', rarity: 'mythic' },
        { id: 'set_eldritch',      name: 'Разлом Древних',        style: 'Космический Лавкрафт',    icon: '🐙', accent: '#c084fc', rarity: 'mythic' },
        { id: 'set_nouveau',       name: 'Витраж Ар-Нуво',        style: 'Стиль Альфонса Мухи',     icon: '💎', accent: '#34d399', rarity: 'mythic' },
        { id: 'set_kitsune',       name: 'Дух Кицунэ',            style: 'Тушь и Укиё-э (Okami)',   icon: '🦊', accent: '#38bdf8', rarity: 'mythic' },
        { id: 'set_underdark',     name: 'Грибное Подземье',      style: 'Биолюминесценция D&D',    icon: '🍄', accent: '#e879f9', rarity: 'mythic' },
        { id: 'set_synthwave',     name: 'Синтвейв Дракон',       style: 'Ретровейв 80-х',          icon: '🌆', accent: '#f43f5e', rarity: 'mythic' },
        { id: 'set_arcane_relics', name: 'Артефакты Судьбы',      style: 'Элитные реликвии',        icon: '⏳', accent: '#fbbf24', rarity: 'mythic' },
        { id: 'set_gothic',        name: 'Готический Собор',      style: 'Тушь (Darkest Dungeon)',  icon: '🕯️', accent: '#a855f7', rarity: 'legendary' },
        { id: 'set_pixel',         name: 'Пиксельный Замок',      style: '16-bit Ретро-пиксель',    icon: '👾', accent: '#60a5fa', rarity: 'legendary' },
        { id: 'set_woodland',      name: 'Лесная Таверна',        style: 'Уютная сказка (Ghibli)',  icon: '🌿', accent: '#4ade80', rarity: 'legendary' },
        { id: 'set_frost',         name: 'Северное Сияние',       style: 'Скандинавский концепт',   icon: '❄️', accent: '#7dd3fc', rarity: 'legendary' },
        { id: 'set_steampunk',     name: 'Небесный Стимпанк',     style: 'Викторианская латунь',    icon: '⚙️', accent: '#f59e0b', rarity: 'legendary' },
        { id: 'set_atlantis',      name: 'Подводная Атлантида',   style: 'Глубинное фэнтези',       icon: '🌊', accent: '#2dd4bf', rarity: 'legendary' },
        { id: 'set_egypt',         name: 'Пески Древнего Египта', style: 'Пустынный эпос',          icon: '🏜️', accent: '#eab308', rarity: 'legendary' },
        { id: 'set_pirate',        name: 'Корсары и Кракен',      style: 'Морские легенды',         icon: '🏴‍☠️', accent: '#38bdf8', rarity: 'legendary' },
        { id: 'set_alchemy',       name: 'Лаборатория Алхимика',  style: 'Уютная иллюстрация',      icon: '🧪', accent: '#4ade80', rarity: 'legendary' },
        { id: 'set_autumn',        name: 'Осенняя Сказка',        style: 'Тёплая живопись',         icon: '🍁', accent: '#fb923c', rarity: 'legendary' },
        { id: 'set_knight',        name: 'Цитадель Рыцарей',      style: 'Суровый реализм',         icon: '⚔️', accent: '#94a3b8', rarity: 'legendary' },
        { id: 'set_wildwest',      name: 'Магический Фронтир',    style: 'Графический роман',       icon: '🤠', accent: '#f59e0b', rarity: 'legendary' },
        { id: 'set_epic_glade',      name: 'Лунная Поляна',         style: 'Атмосферный инди-арт',   icon: '🌙', accent: '#5eead4', rarity: 'epic' },
        { id: 'set_epic_lighthouse', name: 'Штормовой Маяк',        style: 'Морской концепт-арт',    icon: '🏮', accent: '#fbbf24', rarity: 'epic' },
        { id: 'set_epic_grotto',     name: 'Хрустальный Грот',      style: 'Кристальная живопись',   icon: '💎', accent: '#a78bfa', rarity: 'epic' },
        { id: 'set_epic_study',      name: 'Кабинет Мага',          style: 'Уютное фэнтези',         icon: '📜', accent: '#f59e0b', rarity: 'epic' },
        { id: 'set_epic_oasis',      name: 'Ночной Оазис',          style: 'Ночная гуашь',           icon: '🏜️', accent: '#60a5fa', rarity: 'epic' },
        { id: 'set_epic_arch',       name: 'Древняя Каменная Арка', style: 'Пейзажное фэнтези',      icon: '🌿', accent: '#86efac', rarity: 'epic' },
        { id: 'set_epic_wintercamp', name: 'Зимний Привал',         style: 'Снежная сказка',         icon: '🔥', accent: '#93c5fd', rarity: 'epic' }
    ];
    const COLLECTION_MAP = {};
    COLLECTIONS.forEach(c => { COLLECTION_MAP[c.id] = c; });

    // ================================================================
    // 3. SVG-ОВЕРЛЕИ ДЛЯ БАЗОВЫХ (НЕОБЫЧНЫХ / РЕДКИХ) ПРЕДМЕТОВ
    // ================================================================
    const BANNER_SVG_ARTS = {
        bn_frost: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><defs><linearGradient id="gfr" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bae6fd" stop-opacity="0.32"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0"/></linearGradient></defs><polygon points="0,160 95,55 180,160" fill="url(#gfr)"/><polygon points="120,160 245,28 360,160" fill="url(#gfr)" opacity="0.8"/><polygon points="410,160 520,38 600,160" fill="url(#gfr)"/></svg>`,
        bn_crimson: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M0 160 L0 110 L40 110 L40 80 L60 80 L60 110 L110 110 L125 45 L140 110 L470 110 L490 30 L515 70 L535 20 L555 85 L600 85 L600 160 Z" fill="rgba(0,0,0,0.42)"/><circle cx="515" cy="46" r="34" fill="rgba(239,68,68,0.28)"/></svg>`,
        bn_velvet: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M460 120 L478 46 L505 88 L525 32 L545 88 L572 46 L590 120 Z" fill="rgba(250,204,21,0.18)" stroke="rgba(253,224,71,0.45)" stroke-width="1.5"/></svg>`,
        bn_sakura: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><circle cx="515" cy="52" r="38" fill="rgba(254,240,138,0.22)"/><path d="M350 0 Q430 48 595 22" fill="none" stroke="rgba(90,45,65,0.75)" stroke-width="5"/></svg>`,
        bn_astral: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g stroke="rgba(192,132,252,0.38)" fill="none"><circle cx="485" cy="80" r="62" stroke-width="1.4" stroke-dasharray="6 4"/><circle cx="485" cy="80" r="44" stroke-width="1.2"/><circle cx="485" cy="80" r="22" stroke="rgba(56,189,248,0.55)"/></g></svg>`,
        bn_emerald: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><g fill="none" stroke="rgba(52,211,153,0.36)" stroke-width="1.5"><path d="M440 160 V58 A55 55 0 0 1 550 58 V160"/><polygon points="495,46 514,76 495,106 476,76" fill="rgba(16,185,129,0.28)"/></g></svg>`,
        bn_shadow: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M510 22 A46 46 0 1 0 546 112 A36 36 0 1 1 510 22 Z" fill="rgba(196,181,253,0.32)"/></svg>`,
        bn_aurora: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><polygon points="0,160 85,108 175,160 280,98 380,160 510,90 600,160" fill="rgba(6,12,18,0.55)"/></svg>`,
        bn_dragon: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M12 12 H588 V148 H12 Z" fill="none" stroke="rgba(251,191,36,0.45)" stroke-width="1.8"/></svg>`,
        bn_celestial: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><circle cx="495" cy="80" r="32" fill="rgba(254,240,138,0.16)" stroke="rgba(254,240,138,0.45)" stroke-width="2"/></svg>`,
        bn_abyss: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M490 0 L472 52 L505 74 L462 126 L496 160" fill="none" stroke="#f0abfc" stroke-width="3"/></svg>`,
        bn_averno: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><path d="M465 160 C465 88 492 26 525 26 C558 26 585 88 585 160" fill="none" stroke="#f97316" stroke-width="2.5"/></svg>`,
        bn_starlib: `<svg viewBox="0 0 600 160" preserveAspectRatio="none" class="pp-bn-svg"><polygon points="495,38 504,64 530,72 504,80 495,106 486,80 460,72 486,64" fill="rgba(253,224,71,0.34)" stroke="#fde047"/></svg>`
    };

    const FRAME_SVG_ORNAMENTS = {
        fr_emerald: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="46" fill="none" stroke="#22c55e" stroke-width="2.2" stroke-dasharray="8 4"/></svg>`,
        fr_frost: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#7dd3fc" stroke-width="2.2"/><polygon points="50,0 55,14 50,18 45,14" fill="#e0f2fe"/><polygon points="50,100 55,86 50,82 45,86" fill="#e0f2fe"/></svg>`,
        fr_ruby: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#dc2626" stroke-width="2.8"/><polygon points="50,1 57,10 50,19 43,10" fill="#ef4444" stroke="#fecaca"/></svg>`,
        fr_goldrune: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><circle cx="50" cy="50" r="46" fill="none" stroke="#facc15" stroke-width="2.4" stroke-dasharray="12 5 3 5"/></svg>`,
        fr_void: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><path d="M50 4 A46 46 0 0 1 96 50" fill="none" stroke="#c084fc" stroke-width="3.2" stroke-linecap="round"/><path d="M50 96 A46 46 0 0 1 4 50" fill="none" stroke="#7e22ce" stroke-width="3.2" stroke-linecap="round"/></svg>`,
        fr_astral: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><circle cx="50" cy="50" r="46" fill="none" stroke="#38bdf8" stroke-width="1.8" stroke-dasharray="10 6"/><polygon points="50,0 53,10 62,12 53,15 50,24 47,15 38,12 47,10" fill="#fde047"/></svg>`,
        fr_prism: `<svg viewBox="0 0 100 100" class="pp-fr-svg pp-fr-spin"><polygon points="50,2 84,16 98,50 84,84 50,98 16,84 2,50 16,16" fill="none" stroke="#f472b6" stroke-width="2.4"/></svg>`,
        fr_dragonfire: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#f97316" stroke-width="3"/><polygon points="50,0 56,14 50,18 44,14" fill="#fde047"/></svg>`,
        fr_archmage: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="52" r="43" fill="none" stroke="#fde047" stroke-width="2.5"/><path d="M27 18 L34 3 L45 12 L50 0 L55 12 L66 3 L73 18 Z" fill="#facc15" stroke="#713f12"/></svg>`,
        fr_celestial: `<svg viewBox="0 0 100 100" class="pp-fr-svg"><circle cx="50" cy="50" r="45" fill="none" stroke="#fde047" stroke-width="2.6"/></svg>`
    };

    // ================================================================
    // 4. КАТАЛОГ КОСМЕТИКИ (47 БАННЕРОВ + 47 РАМОК + 20 ЧАТОВ + 16 ТИТУЛОВ)
    // ================================================================
    const COSMETICS = [
        // --- БАННЕРЫ CSS/SVG (3 Обычных + 7 Необычных + 6 Редких) ---
        { id: 'bn_default',   type: 'banner', rarity: 'common',    name: 'Каменный очаг',       free: true,  cls: 'pp-bn-default',   icon: '🏰' },
        { id: 'bn_tavern',    type: 'banner', rarity: 'common',    name: 'Тёплая таверна',      unlockLv: 3, cls: 'pp-bn-tavern',    icon: '🍺' },
        { id: 'bn_forest',    type: 'banner', rarity: 'common',    name: 'Сумеречный лес',      cls: 'pp-bn-forest',    icon: '🌲' },
        { id: 'bn_frost',     type: 'banner', rarity: 'uncommon',  name: 'Ледяной склон',       cls: 'pp-bn-frost',     icon: '❄️' },
        { id: 'bn_crimson',   type: 'banner', rarity: 'uncommon',  name: 'Багровая стена',      cls: 'pp-bn-crimson',   icon: '🩸' },
        { id: 'bn_velvet',    type: 'banner', rarity: 'uncommon',  name: 'Королевский бархат',  cls: 'pp-bn-velvet',    icon: '👑' },
        { id: 'bn_sakura',    type: 'banner', rarity: 'uncommon',  name: 'Розовый ветер',       cls: 'pp-bn-sakura',    icon: '🌸' },
        { id: 'bn_emerald',   type: 'banner', rarity: 'uncommon',  name: 'Изумрудные врата',    cls: 'pp-bn-emerald',   icon: '💎' },
        { id: 'bn_shadow',    type: 'banner', rarity: 'uncommon',  name: 'Теневой орден',       cls: 'pp-bn-shadow',    icon: '🌙' },
        { id: 'bn_aurora',    type: 'banner', rarity: 'uncommon',  name: 'Полярный свет',       cls: 'pp-bn-aurora',    icon: '✨' },
        { id: 'bn_astral',    type: 'banner', rarity: 'rare',      name: 'Звёздный Астрал',     unlockLv: 6, cls: 'pp-bn-astral',    icon: '🌌' },
        { id: 'bn_dragon',    type: 'banner', rarity: 'rare',      name: 'Золото чешуи',        cls: 'pp-bn-dragon',    icon: '🐉' },
        { id: 'bn_celestial', type: 'banner', rarity: 'rare',      name: 'Небесный луч',        cls: 'pp-bn-celestial', icon: '☀️' },
        { id: 'bn_abyss',     type: 'banner', rarity: 'rare',      name: 'Разлом Бездны',       cls: 'pp-bn-abyss',     icon: '🔮' },
        { id: 'bn_averno',    type: 'banner', rarity: 'rare',      name: 'Огненная арка',       cls: 'pp-bn-averno',    icon: '🔥' },
        { id: 'bn_starlib',   type: 'banner', rarity: 'rare',      name: 'Звёздный Архив',      cls: 'pp-bn-starlib',   icon: '📚' },

        // --- ЭПИЧЕСКИЕ БАННЕРЫ .WEBP (7 шт.) ---
        { id: 'bn_epic_glade',      type: 'banner', rarity: 'epic', name: 'Лунная поляна',         img: 'assets/banners/bn_epic_glade.webp',      fx: 'fireflies', set: 'set_epic_glade',      icon: '🌙' },
        { id: 'bn_epic_lighthouse', type: 'banner', rarity: 'epic', name: 'Штормовой маяк',        img: 'assets/banners/bn_epic_lighthouse.webp', fx: 'rain',      set: 'set_epic_lighthouse', icon: '🏮' },
        { id: 'bn_epic_grotto',     type: 'banner', rarity: 'epic', name: 'Хрустальный грот',      img: 'assets/banners/bn_epic_grotto.webp',     fx: 'spores',    set: 'set_epic_grotto',     icon: '💎' },
        { id: 'bn_epic_study',      type: 'banner', rarity: 'epic', name: 'Кабинет мага',          img: 'assets/banners/bn_epic_study.webp',      fx: 'golddust',  set: 'set_epic_study',      icon: '📜' },
        { id: 'bn_epic_oasis',      type: 'banner', rarity: 'epic', name: 'Ночной оазис',          img: 'assets/banners/bn_epic_oasis.webp',      fx: 'stars',     set: 'set_epic_oasis',      icon: '🏜️' },
        { id: 'bn_epic_arch',       type: 'banner', rarity: 'epic', name: 'Древняя каменная арка', img: 'assets/banners/bn_epic_arch.webp',       fx: 'golddust',  set: 'set_epic_arch',       icon: '🌿' },
        { id: 'bn_epic_wintercamp', type: 'banner', rarity: 'epic', name: 'Зимний привал',         img: 'assets/banners/bn_epic_wintercamp.webp', fx: 'snow',      set: 'set_epic_wintercamp', icon: '🔥' },

        // --- ЛЕГЕНДАРНЫЕ БАННЕРЫ .WEBP (12 шт.) ---
        { id: 'bn_art_tavern',    type: 'banner', rarity: 'legendary', name: 'Лесная Таверна',        img: 'assets/banners/bn_art_tavern.webp',    fx: 'fireflies', set: 'set_woodland',  icon: '🌿' },
        { id: 'bn_art_autumn',    type: 'banner', rarity: 'legendary', name: 'Осенняя Сказка',        img: 'assets/banners/bn_art_autumn.webp',    fx: 'leaves',    set: 'set_autumn',    icon: '🍁' },
        { id: 'bn_art_pixel',     type: 'banner', rarity: 'legendary', name: 'Пиксельный Замок',      img: 'assets/banners/bn_art_pixel.webp',     fx: 'stars',     set: 'set_pixel',     icon: '👾' },
        { id: 'bn_art_steampunk', type: 'banner', rarity: 'legendary', name: 'Небесный Стимпанк',     img: 'assets/banners/bn_art_steampunk.webp', fx: 'embers',    set: 'set_steampunk', icon: '⚙️' },
        { id: 'bn_art_alchemy',   type: 'banner', rarity: 'legendary', name: 'Лаборатория Алхимика',  img: 'assets/banners/bn_art_alchemy.webp',   fx: 'spores',    set: 'set_alchemy',   icon: '🧪' },
        { id: 'bn_art_egypt',     type: 'banner', rarity: 'legendary', name: 'Пески Древнего Египта', img: 'assets/banners/bn_art_egypt.webp',     fx: 'golddust',  set: 'set_egypt',     icon: '🏜️' },
        { id: 'bn_art_pirate',    type: 'banner', rarity: 'legendary', name: 'Корсары и Кракен',      img: 'assets/banners/bn_art_pirate.webp',    fx: 'rain',      set: 'set_pirate',    icon: '🏴‍☠️' },
        { id: 'bn_art_knight',    type: 'banner', rarity: 'legendary', name: 'Цитадель Рыцарей',      img: 'assets/banners/bn_art_knight.webp',    fx: 'embers',    set: 'set_knight',    icon: '⚔️' },
        { id: 'bn_art_wildwest',  type: 'banner', rarity: 'legendary', name: 'Магический Фронтир',    img: 'assets/banners/bn_art_wildwest.webp',  fx: 'golddust',  set: 'set_wildwest',  icon: '🤠' },
        { id: 'bn_art_gothic',    type: 'banner', rarity: 'legendary', name: 'Готический Собор',      img: 'assets/banners/bn_art_gothic.webp',    fx: 'void',      set: 'set_gothic',    icon: '🕯️' },
        { id: 'bn_art_aurora',    type: 'banner', rarity: 'legendary', name: 'Северное Сияние',       img: 'assets/banners/bn_art_aurora.webp',    fx: 'snow',      set: 'set_frost',     icon: '❄️' },
        { id: 'bn_art_atlantis',  type: 'banner', rarity: 'legendary', name: 'Подводная Атлантида',   img: 'assets/banners/bn_art_atlantis.webp',  fx: 'bubbles',   set: 'set_atlantis',  icon: '🌊' },

        // --- МИФИЧЕСКИЕ БАННЕРЫ .WEBP (12 шт. — У КАЖДОГО СВОЯ УНИКАЛЬНАЯ 60FPS СЦЕНА!) ---
        { id: 'bn_art_dragon_hoard',   type: 'banner', rarity: 'mythic', name: 'Сокровищница Дракона',  img: 'assets/banners/bn_art_dragon_hoard.webp',   fx: 'dragon_hoard',   set: 'set_dragon',    icon: '🐉' },
        { id: 'bn_art_astral_library', type: 'banner', rarity: 'mythic', name: 'Астральная Библиотека', img: 'assets/banners/bn_art_astral_library.webp', fx: 'astral_const',   set: 'set_astral',    icon: '🌌' },
        { id: 'bn_art_sakura',         type: 'banner', rarity: 'mythic', name: 'Лунная Сакура',         img: 'assets/banners/bn_art_sakura.webp',         fx: 'sakura_moon',    set: 'set_sakura',    icon: '🌸' },
        { id: 'bn_art_neon',           type: 'banner', rarity: 'mythic', name: 'Неоновый Маготех',      img: 'assets/banners/bn_art_neon.webp',           fx: 'neon_grid',      set: 'set_neon',      icon: '⚡' },
        { id: 'bn_art_averno',         type: 'banner', rarity: 'mythic', name: 'Врата Аверно',          img: 'assets/banners/bn_art_averno.webp',         fx: 'averno_inferno', set: 'set_averno',    icon: '🔥' },
        { id: 'bn_art_vampire',        type: 'banner', rarity: 'mythic', name: 'Замок Кровавой Луны',   img: 'assets/banners/bn_art_vampire.webp',        fx: 'vampire_bats',   set: 'set_vampire',   icon: '🦇' },
        { id: 'bn_art_celestial',      type: 'banner', rarity: 'mythic', name: 'Небесное Святилище',    img: 'assets/banners/bn_art_celestial.webp',      fx: 'celestial_rays', set: 'set_celestial', icon: '🕊️' },
        { id: 'bn_art_eldritch',       type: 'banner', rarity: 'mythic', name: 'Разлом Древних',        img: 'assets/banners/bn_art_eldritch.webp',       fx: 'eldritch_rift',  set: 'set_eldritch',  icon: '🐙' },
        { id: 'bn_art_nouveau',        type: 'banner', rarity: 'mythic', name: 'Витраж Ар-Нуво',        img: 'assets/banners/bn_art_nouveau.webp',        fx: 'nouveau_prism',  set: 'set_nouveau',   icon: '💎' },
        { id: 'bn_art_kitsune',        type: 'banner', rarity: 'mythic', name: 'Дух Кицунэ',            img: 'assets/banners/bn_art_kitsune.webp',        fx: 'kitsune_wisps',  set: 'set_kitsune',   icon: '🦊' },
        { id: 'bn_art_underdark',      type: 'banner', rarity: 'mythic', name: 'Грибное Подземье',      img: 'assets/banners/bn_art_underdark.webp',      fx: 'underdark_spores',set: 'set_underdark', icon: '🍄' },
        { id: 'bn_art_synthwave',      type: 'banner', rarity: 'mythic', name: 'Синтвейв Дракон 80-х',  img: 'assets/banners/bn_art_synthwave.webp',      fx: 'synth_waves',    set: 'set_synthwave', icon: '🌆' },

        // --- РАМКИ CSS/SVG (3 Обычных + 5 Необычных + 5 Редких) ---
        { id: 'fr_default',    type: 'frame', rarity: 'common',    name: 'Базовая',            free: true,  cls: 'pp-fr-default',    icon: '⭕' },
        { id: 'fr_bronze',     type: 'frame', rarity: 'common',    name: 'Бронзовый щит',      unlockLv: 2, cls: 'pp-fr-bronze',     icon: '🛡️' },
        { id: 'fr_silver',     type: 'frame', rarity: 'common',    name: 'Серебро стража',     cls: 'pp-fr-silver',     icon: '⚔️' },
        { id: 'fr_emerald',    type: 'frame', rarity: 'uncommon',  name: 'Изумрудный обод',    cls: 'pp-fr-emerald',    icon: '🌿' },
        { id: 'fr_frost',      type: 'frame', rarity: 'uncommon',  name: 'Морозный кристалл',  cls: 'pp-fr-frost',      icon: '❄️' },
        { id: 'fr_ruby',       type: 'frame', rarity: 'uncommon',  name: 'Рубиновый жар',      cls: 'pp-fr-ruby',       icon: '♦️' },
        { id: 'fr_goldrune',   type: 'frame', rarity: 'uncommon',  name: 'Золотой рунник',     unlockLv: 5, cls: 'pp-fr-goldrune',   icon: '✨' },
        { id: 'fr_void',       type: 'frame', rarity: 'uncommon',  name: 'Теневой вихрь',      cls: 'pp-fr-void',       icon: '🌀' },
        { id: 'fr_astral',     type: 'frame', rarity: 'rare',      name: 'Астральный круг',    cls: 'pp-fr-astral',     icon: '🌌' },
        { id: 'fr_prism',      type: 'frame', rarity: 'rare',      name: 'Радужная призма',    cls: 'pp-fr-prism',      icon: '🌈' },
        { id: 'fr_dragonfire', type: 'frame', rarity: 'rare',      name: 'Огненный венец',     cls: 'pp-fr-dragonfire', icon: '🔥' },
        { id: 'fr_archmage',   type: 'frame', rarity: 'rare',      name: 'Корона Архимага',    unlockLv: 10, cls: 'pp-fr-archmage',  icon: '👑' },
        { id: 'fr_celestial',  type: 'frame', rarity: 'rare',      name: 'Нимб Света',         cls: 'pp-fr-celestial',  icon: '☀️' },

        // --- ЭПИЧЕСКИЕ РАМКИ .WEBP (7 шт.) ---
        { id: 'fr_epic_glade',      type: 'frame', rarity: 'epic', name: 'Лунный камень',     img: 'assets/frames/fr_epic_glade.webp',      glow: '#5eead4', set: 'set_epic_glade',      icon: '🌙' },
        { id: 'fr_epic_lighthouse', type: 'frame', rarity: 'epic', name: 'Бронза Маяка',      img: 'assets/frames/fr_epic_lighthouse.webp', glow: '#f59e0b', set: 'set_epic_lighthouse', icon: '🏮' },
        { id: 'fr_epic_grotto',     type: 'frame', rarity: 'epic', name: 'Кварц Грота',       img: 'assets/frames/fr_epic_grotto.webp',     glow: '#a78bfa', set: 'set_epic_grotto',     icon: '💎' },
        { id: 'fr_epic_study',      type: 'frame', rarity: 'epic', name: 'Латунь Архивариуса',img: 'assets/frames/fr_epic_study.webp',      glow: '#fbbf24', set: 'set_epic_study',      icon: '📜' },
        { id: 'fr_epic_oasis',      type: 'frame', rarity: 'epic', name: 'Полумесяц Оазиса',  img: 'assets/frames/fr_epic_oasis.webp',      glow: '#60a5fa', set: 'set_epic_oasis',      icon: '🏜️' },
        { id: 'fr_epic_arch',       type: 'frame', rarity: 'epic', name: 'Каменный Плющ',     img: 'assets/frames/fr_epic_arch.webp',       glow: '#86efac', set: 'set_epic_arch',       icon: '🌿' },
        { id: 'fr_epic_wintercamp', type: 'frame', rarity: 'epic', name: 'Морозный Очаг',     img: 'assets/frames/fr_epic_wintercamp.webp', glow: '#93c5fd', set: 'set_epic_wintercamp', icon: '🔥' },

        // --- ЛЕГЕНДАРНЫЕ РАМКИ .WEBP (13 шт.) ---
        { id: 'fr_art_druid',     type: 'frame', rarity: 'legendary', name: 'Лесной Друид',       img: 'assets/frames/fr_art_druid.webp',     glow: '#4ade80', set: 'set_woodland',      icon: '🌿' },
        { id: 'fr_art_autumn',    type: 'frame', rarity: 'legendary', name: 'Осенний Венок',      img: 'assets/frames/fr_art_autumn.webp',    glow: '#fb923c', set: 'set_autumn',        icon: '🍁' },
        { id: 'fr_art_pixel',     type: 'frame', rarity: 'legendary', name: 'Пиксельная Корона',  img: 'assets/frames/fr_art_pixel.webp',     glow: '#facc15', set: 'set_pixel',         icon: '👾' },
        { id: 'fr_art_steampunk', type: 'frame', rarity: 'legendary', name: 'Латунный Механизм',  img: 'assets/frames/fr_art_steampunk.webp', glow: '#f59e0b', set: 'set_steampunk',     icon: '⚙️' },
        { id: 'fr_art_alchemy',   type: 'frame', rarity: 'legendary', name: 'Колбы Алхимика',     img: 'assets/frames/fr_art_alchemy.webp',   glow: '#34d399', set: 'set_alchemy',       icon: '🧪' },
        { id: 'fr_art_egypt',     type: 'frame', rarity: 'legendary', name: 'Крылатый Скарабей',  img: 'assets/frames/fr_art_egypt.webp',     glow: '#38bdf8', set: 'set_egypt',         icon: '🏜️' },
        { id: 'fr_art_pirate',    type: 'frame', rarity: 'legendary', name: 'Штурвал Кракена',    img: 'assets/frames/fr_art_pirate.webp',    glow: '#2dd4bf', set: 'set_pirate',        icon: '🏴‍☠️' },
        { id: 'fr_art_knight',    type: 'frame', rarity: 'legendary', name: 'Доспех Рыцаря',      img: 'assets/frames/fr_art_knight.webp',    glow: '#ef4444', set: 'set_knight',        icon: '⚔️' },
        { id: 'fr_art_wildwest',  type: 'frame', rarity: 'legendary', name: 'Звезда Фронтира',    img: 'assets/frames/fr_art_wildwest.webp',  glow: '#f59e0b', set: 'set_wildwest',      icon: '🤠' },
        { id: 'fr_art_gothic',    type: 'frame', rarity: 'legendary', name: 'Готические Шипы',    img: 'assets/frames/fr_art_gothic.webp',    glow: '#a855f7', set: 'set_gothic',        icon: '🕯️' },
        { id: 'fr_art_frost',     type: 'frame', rarity: 'legendary', name: 'Северные Руны Льда', img: 'assets/frames/fr_art_frost.webp',     glow: '#7dd3fc', set: 'set_frost',         icon: '❄️' },
        { id: 'fr_art_atlantis',  type: 'frame', rarity: 'legendary', name: 'Жемчуг Атлантиды',   img: 'assets/frames/fr_art_atlantis.webp',  glow: '#22d3ee', set: 'set_atlantis',      icon: '🌊' },
        { id: 'fr_art_tarot',     type: 'frame', rarity: 'legendary', name: 'Аркана Таро',        img: 'assets/frames/fr_art_tarot.webp',     glow: '#fde047', set: 'set_arcane_relics', icon: '🃏' },

        // --- МИФИЧЕСКИЕ РАМКИ .WEBP (14 шт. — У КАЖДОЙ СВОЙ УНИКАЛЬНЫЙ МИКРО-CANVAS ЭФФЕКТ!) ---
        { id: 'fr_art_dragon_ruby', type: 'frame', rarity: 'mythic', name: 'Драконье Золото',       img: 'assets/frames/fr_art_dragon_ruby.webp', glow: '#f97316', auraFx: 'm_inferno',   set: 'set_dragon',        icon: '🐉' },
        { id: 'fr_art_astral',      type: 'frame', rarity: 'mythic', name: 'Астральная Астролябия', img: 'assets/frames/fr_art_astral.webp',      glow: '#818cf8', auraFx: 'm_constell',  set: 'set_astral',        icon: '🌌' },
        { id: 'fr_art_sakura',      type: 'frame', rarity: 'mythic', name: 'Сакура Кинцуги',        img: 'assets/frames/fr_art_sakura.webp',      glow: '#f472b6', auraFx: 'm_sakura',    set: 'set_sakura',        icon: '🌸' },
        { id: 'fr_art_neon',        type: 'frame', rarity: 'mythic', name: 'Голограмма Неона',      img: 'assets/frames/fr_art_neon.webp',        glow: '#22d3ee', auraFx: 'm_lightning', set: 'set_neon',          icon: '⚡' },
        { id: 'fr_art_averno',      type: 'frame', rarity: 'mythic', name: 'Обсидиан Аверно',       img: 'assets/frames/fr_art_averno.webp',      glow: '#ea580c', auraFx: 'm_embers',    set: 'set_averno',        icon: '🔥' },
        { id: 'fr_art_vampire',     type: 'frame', rarity: 'mythic', name: 'Крылья Вампира',        img: 'assets/frames/fr_art_vampire.webp',     glow: '#dc2626', auraFx: 'm_bats',      set: 'set_vampire',       icon: '🦇' },
        { id: 'fr_art_celestial',   type: 'frame', rarity: 'mythic', name: 'Крылья Серафима',       img: 'assets/frames/fr_art_celestial.webp',   glow: '#fef08a', auraFx: 'm_halo_rays', set: 'set_celestial',     icon: '🕊️' },
        { id: 'fr_art_eldritch',    type: 'frame', rarity: 'mythic', name: 'Око Бездны',            img: 'assets/frames/fr_art_eldritch.webp',    glow: '#c084fc', auraFx: 'm_abyss_ring',set: 'set_eldritch',      icon: '🐙' },
        { id: 'fr_art_nouveau',     type: 'frame', rarity: 'mythic', name: 'Витражные Опалы',       img: 'assets/frames/fr_art_nouveau.webp',     glow: '#34d399', auraFx: 'm_prism_gems',set: 'set_nouveau',       icon: '💎' },
        { id: 'fr_art_kitsune',     type: 'frame', rarity: 'mythic', name: 'Маска Кицунэ',          img: 'assets/frames/fr_art_kitsune.webp',     glow: '#38bdf8', auraFx: 'm_foxfire',   set: 'set_kitsune',       icon: '🦊' },
        { id: 'fr_art_underdark',   type: 'frame', rarity: 'mythic', name: 'Споры Подземья',        img: 'assets/frames/fr_art_underdark.webp',   glow: '#e879f9', auraFx: 'm_spores',    set: 'set_underdark',     icon: '🍄' },
        { id: 'fr_art_synthwave',   type: 'frame', rarity: 'mythic', name: 'Хромированный Синтвейв',img: 'assets/frames/fr_art_synthwave.webp',   glow: '#f43f5e', auraFx: 'm_synth_arc', set: 'set_synthwave',     icon: '🌆' },
        { id: 'fr_art_chrono',      type: 'frame', rarity: 'mythic', name: 'Пески Времени',         img: 'assets/frames/fr_art_chrono.webp',      glow: '#38bdf8', auraFx: 'm_hourglass', set: 'set_arcane_relics', icon: '⏳' },
        { id: 'fr_art_phoenix',     type: 'frame', rarity: 'mythic', name: 'Крылья Феникса',        img: 'assets/frames/fr_art_phoenix.webp',     glow: '#fbbf24', auraFx: 'm_phoenix',   set: 'set_arcane_relics', icon: '🔥' },

        // --- СТИЛИ ЧАТА (20 шт.: все базовые CSS — Обычные + 10 арт-текстур Эпик/Легенда/Мифик!) ---
        { id: 'ch_default',   type: 'chat', rarity: 'common',   name: 'Обычный стиль',     free: true,  cls: 'pp-ch-default', badge: '' },
        { id: 'ch_amber',     type: 'chat', rarity: 'common',   name: 'Тёплый свиток',     unlockLv: 3, cls: 'pp-ch-amber',   badge: '🕯️' },
        { id: 'ch_forest',    type: 'chat', rarity: 'common',   name: 'Лесной шёпот',      cls: 'pp-ch-forest',  badge: '🌿' },
        { id: 'ch_frost',     type: 'chat', rarity: 'common',   name: 'Морозное стекло',   cls: 'pp-ch-frost',   badge: '❄️' },
        { id: 'ch_crimson',   type: 'chat', rarity: 'common',   name: 'Клятва паладина',   cls: 'pp-ch-crimson', badge: '⚔️' },
        { id: 'ch_dragon',    type: 'chat', rarity: 'common',   name: 'Тлеющий уголь',     cls: 'pp-ch-dragon',  badge: '🔥' },
        { id: 'ch_royal',     type: 'chat', rarity: 'common',   name: 'Золотая кайма',     cls: 'pp-ch-royal',   badge: '✨' },
        { id: 'ch_arcane',    type: 'chat', rarity: 'common',   name: 'Эфирный манускрипт',cls: 'pp-ch-arcane',  badge: '🔮' },
        { id: 'ch_shadow',    type: 'chat', rarity: 'common',   name: 'Чернила полуночи',  cls: 'pp-ch-shadow',  badge: '🌙' },
        { id: 'ch_oracle',    type: 'chat', rarity: 'common',   name: 'Звёздный оракул',   cls: 'pp-ch-oracle',  badge: '🌠' },

        { id: 'ch_epic_scroll',    type: 'chat', rarity: 'epic', name: 'Свиток Архивариуса', img: 'assets/chats/ch_epic_scroll.webp',    fx: 'golddust', badge: '📜' },
        { id: 'ch_epic_frost',     type: 'chat', rarity: 'epic', name: 'Морозный Сланец',    img: 'assets/chats/ch_epic_frost.webp',     fx: 'snow',     badge: '❄️' },
        { id: 'ch_epic_runestone', type: 'chat', rarity: 'epic', name: 'Рунический Камень',  img: 'assets/chats/ch_epic_runestone.webp', fx: 'spores',   badge: '🌿' },

        { id: 'ch_leg_dragon',    type: 'chat', rarity: 'legendary', name: 'Драконий Обсидиан',     img: 'assets/chats/ch_leg_dragon.webp',    fx: 'embers',   badge: '🐉' },
        { id: 'ch_leg_sakura',    type: 'chat', rarity: 'legendary', name: 'Сакура Кинцуги',         img: 'assets/chats/ch_leg_sakura.webp',    fx: 'petals',   badge: '🌸' },
        { id: 'ch_leg_astral',    type: 'chat', rarity: 'legendary', name: 'Астральная Астролябия',  img: 'assets/chats/ch_leg_astral.webp',    fx: 'stars',    badge: '🌌' },
        { id: 'ch_leg_steampunk', type: 'chat', rarity: 'legendary', name: 'Механизм Стимпанка',     img: 'assets/chats/ch_leg_steampunk.webp', fx: 'golddust', badge: '⚙️' },

        { id: 'ch_myth_abyss',   type: 'chat', rarity: 'mythic', name: 'Разлом Бездны',   img: 'assets/chats/ch_myth_abyss.webp',   fx: 'eldritch_rift', badge: '✦' },
        { id: 'ch_myth_phoenix', type: 'chat', rarity: 'mythic', name: 'Пламя Феникса',   img: 'assets/chats/ch_myth_phoenix.webp', fx: 'averno_inferno',badge: '🔥' },
        { id: 'ch_myth_neon',    type: 'chat', rarity: 'mythic', name: 'Неоновый Маготех',img: 'assets/chats/ch_myth_neon.webp',    fx: 'neon_grid',     badge: '⚡' },

        // --- СКИНЫ КУБИКОВ / ДАЙСОВ (55 .WEBP АРТОВ ПО ВСЕМ 6 РЕДКОСТЯМ + 30 РАЗДЕЛЬНЫХ ПЬЕДЕСТАЛОВ) ---
        { id: 'dc_com_stone', type: 'dice', rarity: 'common', name: 'Треснувший Камень', free: true, icon: '🪨', img: 'assets/dice/dc_com_stone.webp', hasPedestal: true, glow: '#9ca3af' },
        { id: 'dc_unc_jade', type: 'dice', rarity: 'uncommon', name: 'Лесной Нефрит', icon: '🌿', img: 'assets/dice/dc_unc_jade.webp', hasPedestal: true, glow: '#4ade80' },
        { id: 'dc_rar_sapphire', type: 'dice', rarity: 'rare', name: 'Сапфировая Филигрань', icon: '💎', img: 'assets/dice/dc_rar_sapphire.webp', hasPedestal: true, glow: '#38bdf8' },
        { id: 'dc_epi_amethyst', type: 'dice', rarity: 'epic', name: 'Тайный Аметист', icon: '🔮', img: 'assets/dice/dc_epi_amethyst.webp', hasPedestal: true, glow: '#c084fc' },
        { id: 'dc_leg_dragon_magma', type: 'dice', rarity: 'legendary', name: 'Драконья Магма', icon: '🐉', img: 'assets/dice/dc_leg_dragon_magma.webp', hasPedestal: true, glow: '#f97316' },
        { id: 'dc_myt_astral_orbit', type: 'dice', rarity: 'mythic', name: 'Астральная Орбита', icon: '🌌', img: 'assets/dice/dc_myt_astral_orbit.webp', hasPedestal: true, glow: '#fbbf24' },
        { id: 'dc_com_wood', type: 'dice', rarity: 'common', name: 'Старый Дуб', icon: '🪵', img: 'assets/dice/dc_com_wood.webp', hasPedestal: true, glow: '#b45309' },
        { id: 'dc_com_iron', type: 'dice', rarity: 'common', name: 'Ржавое Железо', icon: '⚒️', img: 'assets/dice/dc_com_iron.webp', hasPedestal: true, glow: '#94a3b8' },
        { id: 'dc_com_bone', type: 'dice', rarity: 'common', name: 'Резная Кость', icon: '🦴', img: 'assets/dice/dc_com_bone.webp', hasPedestal: true, glow: '#e7d5b8' },
        { id: 'dc_unc_copper', type: 'dice', rarity: 'uncommon', name: 'Патинированная Медь', icon: '🪙', img: 'assets/dice/dc_unc_copper.webp', hasPedestal: true, glow: '#2dd4bf' },
        { id: 'dc_unc_obsidian', type: 'dice', rarity: 'uncommon', name: 'Тёмный Обсидиан', icon: '🌑', img: 'assets/dice/dc_unc_obsidian.webp', hasPedestal: true, glow: '#64748b' },
        { id: 'dc_unc_leather', type: 'dice', rarity: 'uncommon', name: 'Кожа и Рог', icon: '🥾', img: 'assets/dice/dc_unc_leather.webp', hasPedestal: true, glow: '#d97706' },
        { id: 'dc_rar_ice', type: 'dice', rarity: 'rare', name: 'Ледниковый Кристалл', icon: '❄️', img: 'assets/dice/dc_rar_ice.webp', hasPedestal: true, glow: '#7dd3fc' },
        { id: 'dc_rar_clockwork', type: 'dice', rarity: 'rare', name: 'Паровой Механизм', icon: '⚙️', img: 'assets/dice/dc_rar_clockwork.webp', hasPedestal: true, glow: '#f59e0b' },
        { id: 'dc_rar_seaglass', type: 'dice', rarity: 'rare', name: 'Морское Стекло', icon: '🌊', img: 'assets/dice/dc_rar_seaglass.webp', hasPedestal: true, glow: '#2dd4bf' },
        { id: 'dc_epi_storm', type: 'dice', rarity: 'epic', name: 'Грозовая Молния', icon: '⚡', img: 'assets/dice/dc_epi_storm.webp', hasPedestal: true, glow: '#38bdf8' },
        { id: 'dc_epi_void', type: 'dice', rarity: 'epic', name: 'Некротическая Бездна', icon: '🌀', img: 'assets/dice/dc_epi_void.webp', hasPedestal: true, glow: '#a855f7' },
        { id: 'dc_epi_bramble', type: 'dice', rarity: 'epic', name: 'Живой Терновник', icon: '🌿', img: 'assets/dice/dc_epi_bramble.webp', hasPedestal: true, glow: '#4ade80' },
        { id: 'dc_leg_solar', type: 'dice', rarity: 'legendary', name: 'Ангельский Свет', icon: '☀️', img: 'assets/dice/dc_leg_solar.webp', hasPedestal: true, glow: '#fde047' },
        { id: 'dc_leg_hellfire', type: 'dice', rarity: 'legendary', name: 'Адское Пламя', icon: '🔥', img: 'assets/dice/dc_leg_hellfire.webp', hasPedestal: true, glow: '#ef4444' },
        { id: 'dc_leg_dwarven', type: 'dice', rarity: 'legendary', name: 'Кузница Дварфов', icon: '⚒️', img: 'assets/dice/dc_leg_dwarven.webp', hasPedestal: true, glow: '#fb923c' },
        { id: 'dc_myt_nebula', type: 'dice', rarity: 'mythic', name: 'Космическая Туманность', icon: '🌌', img: 'assets/dice/dc_myt_nebula.webp', hasPedestal: true, glow: '#e879f9' },
        { id: 'dc_myt_chrono', type: 'dice', rarity: 'mythic', name: 'Хроно-Сфера Времени', icon: '⏳', img: 'assets/dice/dc_myt_chrono.webp', hasPedestal: true, glow: '#38bdf8' },
        { id: 'dc_myt_starcore', type: 'dice', rarity: 'mythic', name: 'Ядро Божественной Звезды', icon: '🌟', img: 'assets/dice/dc_myt_starcore.webp', hasPedestal: true, glow: '#fef08a' },
        { id: 'dc_myt_eldritch', type: 'dice', rarity: 'mythic', name: 'Кристалл Вечной Бездны', icon: '🐙', img: 'assets/dice/dc_myt_eldritch.webp', hasPedestal: true, glow: '#c084fc' },
        { id: 'dc_com_wood_cube', type: 'dice', rarity: 'common', name: 'Дубовый Куб', icon: '🪵', img: 'assets/dice/dc_com_wood_cube.webp', hasPedestal: true, glow: '#b45309' },
        { id: 'dc_com_slate', type: 'dice', rarity: 'common', name: 'Каменный Сланец', icon: '🪨', img: 'assets/dice/dc_com_slate.webp', hasPedestal: true, glow: '#94a3b8' },
        { id: 'dc_com_terracotta', type: 'dice', rarity: 'common', name: 'Глиняный Октаэдр', icon: '🏺', img: 'assets/dice/dc_com_terracotta.webp', hasPedestal: true, glow: '#c27849' },
        { id: 'dc_com_ivory', type: 'dice', rarity: 'common', name: 'Слоновая Кость', icon: '🦴', img: 'assets/dice/dc_com_ivory.webp', hasPedestal: true, glow: '#e7d5b8' },
        { id: 'dc_com_rustrock', type: 'dice', rarity: 'common', name: 'Медный Самородок', icon: '🥉', img: 'assets/dice/dc_com_rustrock.webp', hasPedestal: true, glow: '#b87333' },
        { id: 'dc_unc_patina_cube', type: 'dice', rarity: 'uncommon', name: 'Медный Куб Патины', icon: '🌿', img: 'assets/dice/dc_unc_patina_cube.webp', hasPedestal: false, glow: '#34d399' },
        { id: 'dc_unc_slate_bronze', type: 'dice', rarity: 'uncommon', name: 'Бронзовый Сланец', icon: '🪨', img: 'assets/dice/dc_unc_slate_bronze.webp', hasPedestal: false, glow: '#a38968' },
        { id: 'dc_unc_bone_rune', type: 'dice', rarity: 'uncommon', name: 'Руническая Кость', icon: '🦴', img: 'assets/dice/dc_unc_bone_rune.webp', hasPedestal: false, glow: '#d6c3a5' },
        { id: 'dc_unc_brass', type: 'dice', rarity: 'uncommon', name: 'Старинная Латунь', icon: '⚙️', img: 'assets/dice/dc_unc_brass.webp', hasPedestal: false, glow: '#d4af37' },
        { id: 'dc_unc_teal_jade', type: 'dice', rarity: 'uncommon', name: 'Изумрудный Малахит', icon: '🌿', img: 'assets/dice/dc_unc_teal_jade.webp', hasPedestal: false, glow: '#10b981' },
        { id: 'dc_rar_frost_rune', type: 'dice', rarity: 'rare', name: 'Северные Руны Льда', icon: '❄️', img: 'assets/dice/dc_rar_frost_rune.webp', hasPedestal: false, glow: '#7dd3fc' },
        { id: 'dc_rar_steampunk_cube', type: 'dice', rarity: 'rare', name: 'Куб Стимпанка', icon: '⚙️', img: 'assets/dice/dc_rar_steampunk_cube.webp', hasPedestal: false, glow: '#f59e0b' },
        { id: 'dc_rar_amethyst_cryst', type: 'dice', rarity: 'rare', name: 'Кристалл Аметиста', icon: '🔮', img: 'assets/dice/dc_rar_amethyst_cryst.webp', hasPedestal: false, glow: '#c084fc' },
        { id: 'dc_rar_aqua_filigree', type: 'dice', rarity: 'rare', name: 'Аквамариновый Узор', icon: '🌊', img: 'assets/dice/dc_rar_aqua_filigree.webp', hasPedestal: false, glow: '#2dd4bf' },
        { id: 'dc_rar_midnight_saph', type: 'dice', rarity: 'rare', name: 'Полуночный Сапфир', icon: '🌌', img: 'assets/dice/dc_rar_midnight_saph.webp', hasPedestal: false, glow: '#60a5fa' },
        { id: 'dc_epi_lightning', type: 'dice', rarity: 'epic', name: 'Сфера Шторма', icon: '⚡', img: 'assets/dice/dc_epi_lightning.webp', hasPedestal: false, glow: '#38bdf8' },
        { id: 'dc_epi_necrotic', type: 'dice', rarity: 'epic', name: 'Проклятый Изумруд', icon: '💀', img: 'assets/dice/dc_epi_necrotic.webp', hasPedestal: false, glow: '#4ade80' },
        { id: 'dc_epi_forest_rune', type: 'dice', rarity: 'epic', name: 'Лесной Рунный Камень', icon: '🌲', img: 'assets/dice/dc_epi_forest_rune.webp', hasPedestal: false, glow: '#84cc16' },
        { id: 'dc_epi_blood_ruby', type: 'dice', rarity: 'epic', name: 'Кровавый Рубин', icon: '🩸', img: 'assets/dice/dc_epi_blood_ruby.webp', hasPedestal: false, glow: '#ef4444' },
        { id: 'dc_epi_starlight', type: 'dice', rarity: 'epic', name: 'Звёздное Сияние', icon: '✨', img: 'assets/dice/dc_epi_starlight.webp', hasPedestal: false, glow: '#818cf8' },
        { id: 'dc_leg_seraph', type: 'dice', rarity: 'legendary', name: 'Крылья Серафима', icon: '🕊️', img: 'assets/dice/dc_leg_seraph.webp', hasPedestal: false, glow: '#fde047' },
        { id: 'dc_leg_demon_cube', type: 'dice', rarity: 'legendary', name: 'Куб Повелителя Бездны', icon: '😈', img: 'assets/dice/dc_leg_demon_cube.webp', hasPedestal: false, glow: '#ef4444' },
        { id: 'dc_leg_forge_rune', type: 'dice', rarity: 'legendary', name: 'Огненная Руна', icon: '🔥', img: 'assets/dice/dc_leg_forge_rune.webp', hasPedestal: false, glow: '#f97316' },
        { id: 'dc_leg_phoenix', type: 'dice', rarity: 'legendary', name: 'Крылья Феникса', icon: '🔥', img: 'assets/dice/dc_leg_phoenix.webp', hasPedestal: false, glow: '#fb923c' },
        { id: 'dc_leg_emerald_dragon', type: 'dice', rarity: 'legendary', name: 'Нефритовый Дракон', icon: '🐉', img: 'assets/dice/dc_leg_emerald_dragon.webp', hasPedestal: false, glow: '#34d399' },
        { id: 'dc_myt_astrolabe', type: 'dice', rarity: 'mythic', name: 'Астролябия Хрономанта', icon: '🧭', img: 'assets/dice/dc_myt_astrolabe.webp', hasPedestal: false, glow: '#fbbf24' },
        { id: 'dc_myt_celestial_halo', type: 'dice', rarity: 'mythic', name: 'Солнечный Нимб', icon: '☀️', img: 'assets/dice/dc_myt_celestial_halo.webp', hasPedestal: false, glow: '#fef08a' },
        { id: 'dc_myt_star_prism', type: 'dice', rarity: 'mythic', name: 'Звёздная Призма', icon: '💎', img: 'assets/dice/dc_myt_star_prism.webp', hasPedestal: false, glow: '#38bdf8' },
        { id: 'dc_myt_rainbow_opal', type: 'dice', rarity: 'mythic', name: 'Радужный Опал', icon: '🌈', img: 'assets/dice/dc_myt_rainbow_opal.webp', hasPedestal: false, glow: '#ff4d8d' },
        { id: 'dc_myt_void_cube', type: 'dice', rarity: 'mythic', name: 'Куб Сингулярности', icon: '🌀', img: 'assets/dice/dc_myt_void_cube.webp', hasPedestal: false, glow: '#a855f7' },

        // --- ТИТУЛЫ (16 шт. по всем 6 редкостям) ---
        { id: 'tt_wanderer',      type: 'title', rarity: 'common',    name: 'Путник',                free: true,  icon: '🥾', cls: 'pp-tt-common' },
        { id: 'tt_regular',       type: 'title', rarity: 'common',    name: 'Завсегдатай таверны',   icon: '🍺', cls: 'pp-tt-common' },
        { id: 'tt_seeker',        type: 'title', rarity: 'common',    name: 'Искатель приключений',  icon: '🧭', cls: 'pp-tt-common' },
        { id: 'tt_slayer',        type: 'title', rarity: 'uncommon',  name: 'Охотник на чудовищ',    icon: '⚔️', cls: 'pp-tt-rare-red' },
        { id: 'tt_loremaster',    type: 'title', rarity: 'uncommon',  name: 'Хранитель лора',        icon: '📜', cls: 'pp-tt-rare-blue' },
        { id: 'tt_storyteller',   type: 'title', rarity: 'uncommon',  name: 'Сказитель хроник',      icon: '🪕', cls: 'pp-tt-rare-teal' },
        { id: 'tt_dicemaster',    type: 'title', rarity: 'rare',      name: 'Повелитель кубиков',    icon: '🎲', cls: 'pp-tt-epic-gold' },
        { id: 'tt_archmage',      type: 'title', rarity: 'rare',      name: 'Верховный чародей',     icon: '🔮', cls: 'pp-tt-epic-arcane' },
        { id: 'tt_epic_warden',   type: 'title', rarity: 'epic',      name: 'Страж Маяка',           icon: '🏮', cls: 'pp-tt-epic-gold' },
        { id: 'tt_epic_alchemist',type: 'title', rarity: 'epic',      name: 'Мастер Эликсиров',      icon: '🧪', cls: 'pp-tt-epic-arcane' },
        { id: 'tt_dragonborn',    type: 'title', rarity: 'legendary', name: 'Драконоборец',          icon: '🐉', cls: 'pp-tt-leg-fire' },
        { id: 'tt_architect',     type: 'title', rarity: 'legendary', name: 'Архитектор Миров',      icon: '🌌', cls: 'pp-tt-leg-astral' },
        { id: 'tt_legend',        type: 'title', rarity: 'legendary', name: 'Легенда Притишья',      icon: '👑', cls: 'pp-tt-leg-royal' },
        { id: 'tt_starlord',      type: 'title', rarity: 'legendary', name: 'Владыка Созвездий',     icon: '🌠', cls: 'pp-tt-leg-astral' },
        { id: 'tt_mythic_prism',  type: 'title', rarity: 'mythic',    name: 'Хранитель Миров',       icon: '✦',  cls: 'pp-tt-mythic-prism' },
        { id: 'tt_mythic_eternal',type: 'title', rarity: 'mythic',    name: 'Вечное Пламя',          icon: '🔥', cls: 'pp-tt-mythic-flame' }
    ];

    const COSMETIC_MAP = {};
    COSMETICS.forEach(c => { COSMETIC_MAP[c.id] = c; });

    // ================================================================
    // 5. КЕЙСЫ ЗА ПЫЛЬ, СИСТЕМА ДОСТИЖЕНИЙ (С ТИТУЛАМИ), ИНВЕНТАРЬ И СИНХРОНИЗАЦИЯ
    // ================================================================
    const DUST_CASES = [
        {
            id: 'case_wanderer', img: 'assets/gacha/chest_wanderer.webp', icon: '📦', name: 'Кейс Странника', cost: 80, accent: '#94a3b8',
            desc: 'Стартовый деревянный сундук — шанс выбить Необычную, Редкую, Эпическую или Легендарную косметику.',
            weights: { common: 34, uncommon: 30, rare: 20, epic: 11, legendary: 4, mythic: 1 }, filterType: null
        },
        {
            id: 'case_visual', img: 'assets/gacha/chest_visual.webp', icon: '🖼️', name: 'Кейс Облика (Баннеры и Рамки)', cost: 200, accent: '#38bdf8',
            desc: 'Только баннеры профиля и рамки аватаров! Повышенный шанс рисованных Эпиков, Легендарок и Мификов.',
            weights: { common: 10, uncommon: 18, rare: 22, epic: 26, legendary: 18, mythic: 6 }, filterType: ['banner', 'frame']
        },
        {
            id: 'case_archmage', img: 'assets/gacha/chest_archmage.webp', icon: '💎', name: 'Ларец Архимага', cost: 360, accent: '#c084fc',
            desc: 'Гарант Редкая+! Высокий шанс рисованных Эпиков (36%), Легендарок (26%) и Мификов (10%).',
            weights: { common: 0, uncommon: 0, rare: 28, epic: 36, legendary: 26, mythic: 10 }, filterType: null
        },
        {
            id: 'case_dragon', img: 'assets/gacha/chest_dragon.webp', icon: '🐉', name: 'Сокровищница Дракона', cost: 780, accent: '#ff4d8d',
            desc: 'Элитный сундук: только рисованные арты — Эпик (18%), Легендарки (54%) и ✦ Мифики (28%)!',
            weights: { common: 0, uncommon: 0, rare: 0, epic: 18, legendary: 54, mythic: 28 }, filterType: null
        },
        {
            id: 'case_dice', img: 'assets/gacha/chest_visual.webp', icon: '🎲', name: 'Шкатулка Костей (Только Дайсы)', cost: 160, accent: '#22d3ee',
            desc: 'Спец-сундук: падают ТОЛЬКО скины кубиков (d4–d100) всех 6 редкостей — до Мифических кубов!',
            weights: { common: 14, uncommon: 20, rare: 22, epic: 22, legendary: 16, mythic: 6 }, filterType: ['dice']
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
        { lv: 4,  reward: '✨ +150 Эфирной пыли • 6 слотов героев' },
        { lv: 5,  reward: '📷 Свой баннер картинкой • ✨ Рамка «Золотой рунник» • 4 комнаты' },
        { lv: 6,  reward: '🌌 Баннер «Звёздный Астрал» • 8 слотов героев' },
        { lv: 8,  reward: '🔥 Стиль чата «Тлеющий уголь» • +250 ✨ пыли • 6 комнат ГМ' },
        { lv: 10, reward: '👑 Корона Архимага • 🏆 Достижение «Живая легенда» • 20 героев / 12 комнат' }
    ];

    const XP_SOURCES_GUIDE = [
        { icon: '🏆', label: 'Выполнение Достижений профиля',     xp: '+40–280 XP', cap: '+Титулы и ✨ пыль' },
        { icon: '☀️', label: 'Ежедневный визит в Таверну (МСК)',  xp: '+35 XP', cap: '1 раз/день' },
        { icon: '🏰', label: 'Завершение игровой сессии',         xp: '+60 XP', cap: 'без лимита' },
        { icon: '🧭', label: 'Прохождение мини-тестов D&D',       xp: '+35–50 XP', cap: 'за каждый тест' },
        { icon: '⚗️', label: 'Слияние косметики в Кузнице',       xp: '+15–110 XP', cap: 'за каждое слияние' },
        { icon: '🌐', label: 'Публикация шаблона (герой / Мастерская)', xp: '+40–45 XP', cap: 'за публикацию' },
        { icon: '⬆️', label: 'Повышение уровня героя / новая кампания', xp: '+30 XP', cap: 'за событие' },
        { icon: '🏛️', label: 'Новая тема на Форуме или пост в Ленте', xp: '+25 XP', cap: 'до 2 раз/день' },
        { icon: '🌠', label: 'Призывы Гачи и открытие Кейсов',    xp: '+15–75 XP', cap: '+бонус за дубли' },
        { icon: '💬', label: 'Общение в Таверне, комментарии, лайки', xp: '+5–8 XP', cap: 'до 5 раз/день' }
    ];

    // ================================================================
    // 5B. СИСТЕМА ДОСТИЖЕНИЙ (18 АЧИВОК — ВСЕ 15 ТИТУЛОВ ТЕПЕРЬ ТОЛЬКО ЗА ДОСТИЖЕНИЯ!)
    // ================================================================
    function COUNT_COMPLETED_SETS(pp) {
        let done = 0;
        COLLECTIONS.forEach(s => {
            const items = COSMETICS.filter(c => c.set === s.id);
            if (items.length && items.every(it => (pp.inv[it.id] || 0) > 0 || pp.unlocked.includes(it.id))) done++;
        });
        return done;
    }

    function GET_USER_WORLD_COUNTS(loginKey) {
        const u = CUR_USER();
        const isMe = u && SAFE_KEY(u.login) === loginKey;
        const heroes = isMe && typeof GC === 'function' ? GC().filter(c => typeof IS_MY_HERO === 'function' && IS_MY_HERO(c, u)).length : 0;
        const rooms = typeof GET_ROOMS === 'function' ? GET_ROOMS().filter(r => typeof GET_ROOM_META === 'function' && GET_ROOM_META(r.code).ownerLogin === loginKey).length : 0;
        const tpls = typeof GET_SHARED_TEMPLATES === 'function' ? GET_SHARED_TEMPLATES().filter(t => SAFE_KEY(t.authorLogin) === loginKey).length : 0;
        return { heroes, rooms, tpls };
    }

    const ACHIEVEMENTS = [
        // --- ⚔️ ИГРОВОЙ ПУТЬ ---
        {
            id: 'ach_first_hero', cat: 'play', icon: '🧭', name: 'Путь искателя',
            desc: 'Создайте своего первого персонажа D&D.',
            goal: 1, xp: 45, dust: 40, titleId: 'tt_seeker',
            prog: (pp, wc) => Math.max(pp.stats.heroesCreated || 0, wc.heroes)
        },
        {
            id: 'ach_session_1', cat: 'play', icon: '⚔️', name: 'Боевое крещение',
            desc: 'Завершите первую игровую сессию (или соберите 3 героев).',
            goal: 1, xp: 60, dust: 60, titleId: 'tt_slayer',
            prog: (pp, wc) => (pp.stats.sessions || 0) >= 1 || wc.heroes >= 3 ? 1 : 0
        },
        {
            id: 'ach_gm_room', cat: 'play', icon: '🌌', name: 'Творец реальности',
            desc: 'Создайте собственную комнату кампании как Гейм-Мастер.',
            goal: 1, xp: 130, dust: 140, titleId: 'tt_architect',
            prog: (pp, wc) => Math.max(pp.stats.roomsCreated || 0, wc.rooms)
        },
        {
            id: 'ach_sessions_5', cat: 'play', icon: '🐉', name: 'Гроза подземелий',
            desc: 'Завершите 5 игровых сессий (или совершите 5 повышений уровня героя).',
            goal: 5, xp: 140, dust: 160, titleId: 'tt_dragonborn',
            prog: (pp) => Math.max(pp.stats.sessions || 0, pp.stats.lvlUps || 0)
        },
        {
            id: 'ach_level_10', cat: 'play', icon: '👑', name: 'Живая легенда',
            desc: 'Достигните 10-го уровня профиля.',
            goal: 10, xp: 200, dust: 240, titleId: 'tt_legend',
            prog: (pp) => CALC_PROFILE_LEVEL(pp.xp).level
        },

        // --- 🏛️ ТАВЕРНА И СООБЩЕСТВО ---
        {
            id: 'ach_card_filled', cat: 'social', icon: '🎭', name: 'Знакомьтесь, это я!',
            desc: 'Заполните игровую визитку: выберите класс, роль и напишите девиз.',
            goal: 3, xp: 45, dust: 45, titleId: null,
            prog: (pp) => ((pp.favs?.classes?.length ? 1 : 0) + (pp.favs?.role ? 1 : 0) + (pp.favs?.motto ? 1 : 0))
        },
        {
            id: 'ach_tavern_10', cat: 'social', icon: '🍺', name: 'Завсегдатай таверны',
            desc: 'Отправьте 10 сообщений в общем чате Таверны.',
            goal: 10, xp: 40, dust: 35, titleId: 'tt_regular',
            prog: (pp) => pp.stats.chatMsgs || 0
        },
        {
            id: 'ach_posts_3', cat: 'social', icon: '📜', name: 'Хранитель хроник',
            desc: 'Опубликуйте 3 поста в Ленте Таверны.',
            goal: 3, xp: 65, dust: 65, titleId: 'tt_loremaster',
            prog: (pp) => pp.stats.feedPosts || 0
        },
        {
            id: 'ach_template_1', cat: 'social', icon: '🪕', name: 'Щедрый сказитель',
            desc: 'Опубликуйте хотя бы 1 шаблон персонажа для сообщества.',
            goal: 1, xp: 70, dust: 70, titleId: 'tt_storyteller',
            prog: (pp, wc) => Math.max(pp.stats.templatesShared || 0, wc.tpls)
        },
        {
            id: 'ach_visits_5', cat: 'social', icon: '🏮', name: 'Свет в ночи',
            desc: 'Посетите Таверну в 5 разных дней (или достигните 5-го уровня профиля).',
            goal: 5, xp: 95, dust: 105, titleId: 'tt_epic_warden',
            prog: (pp) => Math.max(pp.stats.visits || 0, CALC_PROFILE_LEVEL(pp.xp).level)
        },
        {
            id: 'ach_chat_50', cat: 'social', icon: '💬', name: 'Душа компании',
            desc: 'Отправьте 50 сообщений в чате Таверны.',
            goal: 50, xp: 90, dust: 110, titleId: null,
            prog: (pp) => pp.stats.chatMsgs || 0
        },

        // --- 🧭 ТЕСТЫ, ГАЧА И КУЗНИЦА ---
        {
            id: 'ach_tests_all', cat: 'craft', icon: '🎲', name: 'Познай себя',
            desc: 'Пройдите все 3 мини-теста D&D (класс, раса и мировоззрение).',
            goal: 3, xp: 80, dust: 85, titleId: 'tt_dicemaster',
            prog: (pp) => (pp.tests?.dndClass ? 1 : 0) + (pp.tests?.dndRace ? 1 : 0) + (pp.tests?.alignment ? 1 : 0)
        },
        {
            id: 'ach_gacha_15', cat: 'craft', icon: '🔮', name: 'Зов созвездий',
            desc: 'Совершите 15 призывов в Гаче или открытий Кейсов.',
            goal: 15, xp: 85, dust: 95, titleId: 'tt_archmage',
            prog: (pp) => pp.gacha?.totalRolls || 0
        },
        {
            id: 'ach_forge_3', cat: 'craft', icon: '🧪', name: 'Алхимик Кузницы',
            desc: 'Проведите 3 слияния косметики в ⚗️ Кузнице.',
            goal: 3, xp: 100, dust: 120, titleId: 'tt_epic_alchemist',
            prog: (pp) => pp.stats.fusions || 0
        },
        {
            id: 'ach_forge_mythic', cat: 'craft', icon: '🔥', name: 'Вечное пламя Кузницы',
            desc: 'Выкуйте Мифический предмет в ⚗️ Кузнице (или сделайте 50 круток).',
            goal: 1, xp: 280, dust: 320, titleId: 'tt_mythic_eternal',
            prog: (pp) => ((pp.stats.mythicForged || 0) >= 1 || (pp.gacha?.totalRolls || 0) >= 50) ? 1 : 0
        },

        // --- ✨ КОЛЛЕКЦИЯ ---
        {
            id: 'ach_full_set', cat: 'collect', icon: '🌠', name: 'Коллекционер созвездий',
            desc: 'Соберите хотя бы 1 полный арт-сет (баннер + рамка одной коллекции).',
            goal: 1, xp: 150, dust: 165, titleId: 'tt_starlord',
            prog: (pp) => COUNT_COMPLETED_SETS(pp)
        },
        {
            id: 'ach_sets_5', cat: 'collect', icon: '🏛️', name: 'Музей Притишья',
            desc: 'Соберите 5 полных тематических коллекций-сетов.',
            goal: 5, xp: 180, dust: 220, titleId: null,
            prog: (pp) => COUNT_COMPLETED_SETS(pp)
        },
        {
            id: 'ach_mythic_3', cat: 'collect', icon: '✦', name: 'Хранитель миров',
            desc: 'Соберите в коллекции 3 разных Мифических предмета (баннеры, рамки, чаты или кубы).',
            goal: 3, xp: 240, dust: 280, titleId: 'tt_mythic_prism',
            prog: (pp) => COSMETICS.filter(c => c.type !== 'title' && c.rarity === 'mythic' && ((pp.inv[c.id] || 0) > 0 || pp.unlocked.includes(c.id))).length
        },
        {
            id: 'ach_nat20', cat: 'play', icon: '💥', name: 'Нат 20! Благословение судьбы',
            desc: 'Выбросите чистую 20 (критический успех) на кубе d20 в Лотке кубиков.',
            goal: 1, xp: 80, dust: 80, titleId: null,
            prog: (pp) => pp.stats.nat20 || 0
        },
        {
            id: 'ach_nat1', cat: 'play', icon: '💀', name: 'Нат 1! Любимец Хаоса',
            desc: 'Выбросите чистую 1 (критический провал) на кубе d20 — бывает с каждым!',
            goal: 1, xp: 60, dust: 60, titleId: null,
            prog: (pp) => pp.stats.nat1 || 0
        }
    ];
    const ACH_BY_TITLE = {};
    ACHIEVEMENTS.forEach(a => { if (a.titleId) ACH_BY_TITLE[a.titleId] = a; });

    function COUNT_CLAIMABLE_ACHIEVEMENTS(login) {
        const key = SAFE_KEY(login || CUR_LOGIN());
        if (!key) return 0;
        const pp = GET_PP(key);
        const wc = GET_USER_WORLD_COUNTS(key);
        let n = 0;
        ACHIEVEMENTS.forEach(a => {
            if (pp.achievements && pp.achievements[a.id]?.claimedAt) return;
            if (a.prog(pp, wc) >= a.goal) n++;
        });
        return n;
    }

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
                    if (!isNaN(srv)) { window._ppServerOffsetMs = srv - Date.now(); window._ppServerTimeSynced = true; }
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
        const curMonthStart = Date.UTC(Y, M - 1, 1, 0, 0, 0);
        const nextMonthStart = Date.UTC(Y, M, 1, 0, 0, 0);
        return {
            ms, dayKey, weekKey, monthKey,
            clockStr: `${pad(H)}:${pad(Min)}:${pad(Sec)} МСК`,
            dateStr: `${pad(D)}.${pad(M)}.${Y}`,
            remDay: Math.max(0, Date.UTC(Y, M - 1, D + 1, 0, 0, 0) - ms),
            remWeek: Math.max(0, monStartMs + 7 * 86400 * 1000 - ms),
            remMonth: Math.max(0, nextMonthStart - ms),
            durDay: 86400 * 1000,
            durWeek: 7 * 86400 * 1000,
            durMonth: Math.max(86400 * 1000, nextMonthStart - curMonthStart)
        };
    }

    function FORMAT_REMAINING(ms) {
        const totSec = Math.max(0, Math.floor(ms / 1000));
        const days = Math.floor(totSec / 86400);
        const hrs = Math.floor((totSec % 86400) / 3600);
        const mins = Math.floor((totSec % 3600) / 60);
        const secs = totSec % 60;
        const pad = n => String(n).padStart(2, '0');
        return days > 0 ? `${days}д ${pad(hrs)}ч ${pad(mins)}м` : `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }

    let savedSpeed = 'normal';
    try { const sp = localStorage.getItem(LS_SPEED_KEY); if (['normal', 'fast', 'instant'].includes(sp)) savedSpeed = sp; } catch (e) {}

    window._ppCache = {};
    window._ppCaseTimers = [];
    window._ppUi = {
        subTab: 'overview',      // 'overview' | 'customize' | 'forge' | 'gacha' | 'cases' | 'achievements' | 'tests' | 'progress'
        custCat: 'banner',       // 'banner' | 'frame' | 'sets' | 'chat' | 'title'
        rarityFilter: 'all',
        forgeTier: 'common',     // 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'
        forgeSlots: [],          // array of item IDs selected for Bongo-Cat fusion
        forgeLastResult: null,
        achCat: 'all',           // 'all' | 'play' | 'social' | 'craft' | 'collect'
        animSpeed: savedSpeed,   // 'normal' | 'fast' | 'instant'
        editingFavs: false,
        caseSpinning: false,
        caseLastDrop: null,
        inspectCaseId: null,
        gachaLastDrops: null,
        activeTest: null,
        testStep: 0,
        testScores: null
    };
    let ppCloudBound = false;
    let xpToastTimer = null;

    window.PP_SET_ANIM_SPEED = function(speed) {
        window._ppUi.animSpeed = ['normal', 'fast', 'instant'].includes(speed) ? speed : 'normal';
        try { localStorage.setItem(LS_SPEED_KEY, window._ppUi.animSpeed); } catch (e) {}
        RENDER_LOBBY_HTML();
    };

    function DEFAULT_PP_DATA() {
        return {
            xp: 0,
            dust: 0,
            unlocked: ['bn_default', 'fr_default', 'ch_default', 'dc_com_stone', 'tt_wanderer'],
            inv: {},
            claimedLvItems: [],
            equipped: { banner: 'bn_default', frame: 'fr_default', chat: 'ch_default', dice: 'dc_com_stone', title: 'tt_wanderer', customBannerImg: '', mythicGlow: 'auto' },
            gacha: { lastDaily: '', lastWeekly: '', lastMonthly: '', totalRolls: 0, pityEpic: 0, pityLeg: 0, pityMythic: 0 },
            dailyCaps: { day: '', chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false },
            stats: { sessions: 0, chatMsgs: 0, feedPosts: 0, heroesCreated: 0, roomsCreated: 0, templatesShared: 0, lvlUps: 0, fusions: 0, mythicForged: 0, salvaged: 0, casesOpened: 0, visits: 0, diceRolls: 0, nat20: 0, nat1: 0 },
            achievements: {},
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

    function SYNC_UNLOCKED_FROM_INV(data) {
        const set = new Set(['bn_default', 'fr_default', 'ch_default', 'dc_com_stone', 'tt_wanderer']);
        // Сохраняем уже открытые титулы (из достижений или старой версии)
        (data.unlocked || []).forEach(id => {
            const obj = COSMETIC_MAP[id];
            if (obj && (obj.free || obj.type === 'title')) set.add(id);
        });
        Object.entries(data.inv || {}).forEach(([id, cnt]) => {
            if ((Number(cnt) || 0) > 0 && COSMETIC_MAP[id]) set.add(id);
        });
        data.unlocked = Array.from(set);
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
            inv: (raw.inv && typeof raw.inv === 'object') ? Object.assign({}, raw.inv) : null,
            claimedLvItems: Array.isArray(raw.claimedLvItems) ? raw.claimedLvItems.slice() : [],
            equipped: Object.assign({}, def.equipped, raw.equipped || {}),
            gacha: Object.assign({}, def.gacha, raw.gacha || {}),
            dailyCaps: Object.assign({}, def.dailyCaps, raw.dailyCaps || {}),
            stats: Object.assign({}, def.stats, raw.stats || {}),
            achievements: (raw.achievements && typeof raw.achievements === 'object') ? Object.assign({}, raw.achievements) : {},
            tests: Object.assign({}, def.tests, raw.tests || {}),
            favs: Object.assign({}, def.favs, raw.favs || {})
        };
        if (!Array.isArray(res.favs.classes)) res.favs.classes = [];

        // Мягкая миграция со старой версии (unlocked -> inv с количеством копий)
        if (!res.inv) {
            res.inv = {};
            res.unlocked.forEach(id => {
                const obj = COSMETIC_MAP[id];
                if (obj && !obj.free && obj.type !== 'title') res.inv[id] = 1;
            });
        }
        // Мягкая миграция старых SVG-дайсов v8.1 -> новые 55 .webp артов v8.2
        const LEGACY_DICE_MAP = {
            dc_default: 'dc_com_stone', dc_wood: 'dc_com_wood', dc_iron: 'dc_com_iron',
            dc_emerald: 'dc_unc_jade', dc_frost: 'dc_rar_ice', dc_ruby: 'dc_epi_blood_ruby',
            dc_amethyst: 'dc_epi_amethyst', dc_obsidian: 'dc_unc_obsidian', dc_amber: 'dc_leg_forge_rune',
            dc_epic_moonstone: 'dc_rar_seaglass', dc_epic_grotto: 'dc_rar_amethyst_cryst', dc_epic_brass: 'dc_rar_clockwork',
            dc_leg_dragon: 'dc_leg_dragon_magma', dc_leg_sakura: 'dc_myt_rainbow_opal', dc_leg_astral: 'dc_myt_astral_orbit',
            dc_myth_averno: 'dc_leg_hellfire', dc_myth_abyss: 'dc_myt_eldritch', dc_myth_neon: 'dc_epi_storm'
        };
        if (res.equipped.dice && LEGACY_DICE_MAP[res.equipped.dice]) {
            res.equipped.dice = LEGACY_DICE_MAP[res.equipped.dice];
        }
        if (!COSMETIC_MAP[res.equipped.dice]) res.equipped.dice = 'dc_com_stone';
        Object.keys(LEGACY_DICE_MAP).forEach(oldId => {
            const newId = LEGACY_DICE_MAP[oldId];
            if (res.inv && res.inv[oldId] > 0) {
                if (newId !== 'dc_com_stone') res.inv[newId] = (res.inv[newId] || 0) + res.inv[oldId];
                delete res.inv[oldId];
            }
            const ui = res.unlocked.indexOf(oldId);
            if (ui !== -1) {
                res.unlocked.splice(ui, 1);
                if (!res.unlocked.includes(newId)) res.unlocked.push(newId);
            }
        });

        // Однократная выдача наград за уровень (чтобы нельзя было бесконечно переплавлять их в Кузнице)
        const lv = CALC_PROFILE_LEVEL(res.xp).level;
        COSMETICS.forEach(c => {
            if (c.free) {
                if (!res.unlocked.includes(c.id)) res.unlocked.push(c.id);
                return;
            }
            if (c.unlockLv && lv >= c.unlockLv && !res.claimedLvItems.includes(c.id)) {
                res.claimedLvItems.push(c.id);
                if (c.type !== 'title' && !(res.inv[c.id] > 0)) res.inv[c.id] = 1;
                if (!res.unlocked.includes(c.id)) res.unlocked.push(c.id);
            }
            if (isAdmOwner && !res.unlocked.includes(c.id)) {
                res.unlocked.push(c.id);
            }
        });
        return res;
    }

    function SAVE_MY_PP(nextData) {
        const key = CUR_LOGIN();
        if (!key) return;
        SYNC_UNLOCKED_FROM_INV(nextData);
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

    function GRANT_LEVEL_REWARDS(data, oldLv) {
        const newLv = CALC_PROFILE_LEVEL(data.xp).level;
        const newlyUnlocked = [];
        if (newLv > oldLv) {
            COSMETICS.forEach(c => {
                if (c.unlockLv && c.unlockLv <= newLv && !data.claimedLvItems.includes(c.id)) {
                    data.claimedLvItems.push(c.id);
                    if (c.type !== 'title') data.inv[c.id] = (data.inv[c.id] || 0) + 1;
                    if (!data.unlocked.includes(c.id)) data.unlocked.push(c.id);
                    newlyUnlocked.push(c.name);
                }
            });
            if (newLv >= 4 && oldLv < 4) data.dust += 150;
            if (newLv >= 8 && oldLv < 8) data.dust += 250;
        }
        return { newLv, newlyUnlocked };
    }

    window.PP_ADD_XP = function(amount, reason, capField, capMax, statKey) {
        const key = CUR_LOGIN();
        if (!key || !amount || amount <= 0) return false;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();

        if (statKey) {
            data.stats[statKey] = (data.stats[statKey] || 0) + 1;
        }

        if (data.dailyCaps.day !== msk.dayKey) {
            data.dailyCaps = { day: msk.dayKey, chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false };
        }
        if (capField) {
            if (capMax === 1 && data.dailyCaps[capField]) {
                if (statKey) SAVE_MY_PP(data);
                return false;
            }
            if (typeof capMax === 'number' && capMax > 1) {
                if ((data.dailyCaps[capField] || 0) >= capMax) {
                    if (statKey) SAVE_MY_PP(data);
                    return false;
                }
                data.dailyCaps[capField] = (data.dailyCaps[capField] || 0) + 1;
            } else if (capMax === 1) {
                data.dailyCaps[capField] = true;
            }
        }

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.xp += Math.round(amount);
        const { newLv, newlyUnlocked } = GRANT_LEVEL_REWARDS(data, oldLv);
        SAVE_MY_PP(data);

        if (newLv > oldLv) {
            const rewardStr = newlyUnlocked.length ? `Открыто: ${newlyUnlocked.join(', ')}` : 'Новые слоты и награды уже ждут в Профиле!';
            SHOW_XP_TOAST(`🎉 Уровень профиля ${newLv}! (+${amount} XP)`, rewardStr, '#6cb878');
        } else if (reason && amount >= 20) {
            SHOW_XP_TOAST(`✨ +${amount} XP профиля`, reason, '#d2b278');
        }
        return true;
    };

    window.PP_CLAIM_ACHIEVEMENT = function(achId) {
        const key = CUR_LOGIN();
        const ach = ACHIEVEMENTS.find(a => a.id === achId);
        if (!key || !ach) return;
        const data = GET_PP(key);
        if (data.achievements[ach.id]?.claimedAt) return;
        const wc = GET_USER_WORLD_COUNTS(key);
        if (ach.prog(data, wc) < ach.goal && !IS_BYPASS_ADMIN()) return;

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.achievements[ach.id] = { claimedAt: GET_MSK_PARTS().dateStr };
        data.xp += (ach.xp || 0);
        data.dust += (ach.dust || 0);
        let titleName = '';
        if (ach.titleId && COSMETIC_MAP[ach.titleId]) {
            if (!data.unlocked.includes(ach.titleId)) data.unlocked.push(ach.titleId);
            titleName = COSMETIC_MAP[ach.titleId].name;
        }
        const { newLv } = GRANT_LEVEL_REWARDS(data, oldLv);
        SAVE_MY_PP(data);
        PLAY_SFX(ach.titleId && COSMETIC_MAP[ach.titleId]?.rarity === 'mythic' ? 'mythic' : 'legendary');
        const sub = `+${ach.xp} XP • +${ach.dust} ✨ пыли${titleName ? ` • 🏷️ Титул «${titleName}»` : ''}${newLv > oldLv ? ` • 🎉 Ур. ${newLv}!` : ''}`;
        SHOW_XP_TOAST(`🏆 Достижение: ${ach.name}!`, sub, '#fde047');
        RENDER_LOBBY_HTML();
    };

    window.PP_CLAIM_ALL_ACHIEVEMENTS = function() {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        const wc = GET_USER_WORLD_COUNTS(key);
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        let cnt = 0, totXp = 0, totDust = 0, titles = [];
        ACHIEVEMENTS.forEach(ach => {
            if (data.achievements[ach.id]?.claimedAt) return;
            if (ach.prog(data, wc) >= ach.goal) {
                data.achievements[ach.id] = { claimedAt: GET_MSK_PARTS().dateStr };
                data.xp += (ach.xp || 0);
                data.dust += (ach.dust || 0);
                totXp += (ach.xp || 0);
                totDust += (ach.dust || 0);
                if (ach.titleId && COSMETIC_MAP[ach.titleId]) {
                    if (!data.unlocked.includes(ach.titleId)) data.unlocked.push(ach.titleId);
                    titles.push(COSMETIC_MAP[ach.titleId].name);
                }
                cnt++;
            }
        });
        if (!cnt) return;
        GRANT_LEVEL_REWARDS(data, oldLv);
        SAVE_MY_PP(data);
        PLAY_SFX('legendary');
        SHOW_XP_TOAST(`🏆 Забрано достижений: ${cnt}!`, `+${totXp} XP • +${totDust} ✨ пыли${titles.length ? ` • Титулы: ${titles.join(', ')}` : ''}`, '#fde047');
        RENDER_LOBBY_HTML();
    };


    function BUILD_DICE_SKIN_PAYLOAD(dcObj) {
        const d = dcObj || COSMETIC_MAP.dc_com_stone;
        const rm = RARITY_META[d.rarity] || RARITY_META.common;
        return {
            id: d.id, name: d.name, rarity: d.rarity,
            img: d.img || '', hasPedestal: !!d.hasPedestal, glow: d.glow || rm.color
        };
    }

    function RENDER_DICE_THUMB(it, size = 76, isStatic = false) {
        const payload = BUILD_DICE_SKIN_PAYLOAD(it);
        if (typeof window.DICE_RENDER_SHOWCASE_HTML === 'function') {
            return window.DICE_RENDER_SHOWCASE_HTML(payload, size, { static: isStatic });
        }
        if (it.img) {
            return `<img src="${it.img}" alt="${ESC(it.name)}" style="width:${size}px; height:${size}px; object-fit:contain; display:inline-block;">`;
        }
        return `<span style="font-size:2rem;">${it.icon || '🎲'}</span>`;
    }

    window.PP_GET_ACTIVE_DICE_SKIN = function(login) {
        const key = SAFE_KEY(login || CUR_LOGIN());
        const pp = GET_PP(key);
        const dcObj = COSMETIC_MAP[pp.equipped?.dice] || COSMETIC_MAP.dc_com_stone;
        return BUILD_DICE_SKIN_PAYLOAD(dcObj);
    };

    window.PP_GET_DICE_SKIN_CATALOG = function() {
        const key = CUR_LOGIN();
        const pp = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        const skins = COSMETICS
            .filter(c => c.type === 'dice')
            .sort((a, b) => (RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]))
            .map(c => Object.assign(BUILD_DICE_SKIN_PAYLOAD(c), {
                owned: !!(isAdm || c.free || (Number(pp.inv[c.id]) || 0) > 0)
            }));
        return { skins, equippedId: pp.equipped?.dice || 'dc_com_stone', isAdmin: isAdm };
    };

    window.PP_INSPECT_DICE_SKIN = function(cosId) {
        const it = COSMETIC_MAP[cosId];
        if (!it || it.type !== 'dice') return;
        const skin = BUILD_DICE_SKIN_PAYLOAD(it);
        const key = CUR_LOGIN();
        const pp = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        const owned = !!(isAdm || it.free || (Number(pp.inv[it.id]) || 0) > 0);
        const equipped = pp.equipped?.dice === it.id;
        const craftCost = RARITY_META[it.rarity]?.craftCost || 0;
        if (typeof window.OPEN_DICE_INSPECT_MODAL === 'function') {
            window.OPEN_DICE_INSPECT_MODAL(skin, { owned, equipped, craftCost });
        } else {
            window.PP_TEST_DICE_SKIN(cosId);
        }
    };

    window.PP_TEST_DICE_SKIN = function(cosId) {
        const it = COSMETIC_MAP[cosId];
        if (!it || it.type !== 'dice') return;
        const skin = BUILD_DICE_SKIN_PAYLOAD(it);
        if (typeof window.DICE_ROLL_VISUAL === 'function') {
            window.DICE_ROLL_VISUAL({ sides: 20, count: 1, mod: 0, skinOverride: skin, isPreview: true, postToChat: false });
        } else {
            showMessage('🎲 Куб: ' + ESC(it.name), 'Подключите dice_fx.js в index.html, чтобы видеть 60fps-анимацию броска!');
        }
    };

    window.PP_ON_DICE_ROLL = function(info) {
        const key = CUR_LOGIN();
        if (!key || !info) return;
        const data = GET_PP(key);
        data.stats.diceRolls = (data.stats.diceRolls || 0) + 1;
        if (info.isNat20) data.stats.nat20 = (data.stats.nat20 || 0) + 1;
        if (info.isNat1) data.stats.nat1 = (data.stats.nat1 || 0) + 1;
        SAVE_MY_PP(data);
    };

    window.PP_SET_MYTHIC_GLOW = function(val) {
        const key = CUR_LOGIN();
        if (!key) return;
        const clean = (val === 'auto' || val === 'prism' || /^#[0-9a-f]{6}$/i.test(String(val || ''))) ? String(val) : 'auto';
        const data = GET_PP(key);
        data.equipped.mythicGlow = clean;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    function CHECK_DAILY_VISIT_BONUS() {
        const key = CUR_LOGIN();
        if (!key || !window._ppServerTimeSynced) return;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();
        if (data.dailyCaps.day !== msk.dayKey || !data.dailyCaps.visitDone) {
            window.PP_ADD_XP(35, `Ежедневный визит в Таверну (${msk.dateStr} МСК)`, 'visitDone', 1, 'visits');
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

        let restFallbackTimer = 0;
        const attach = () => {
            if (ppCloudBound) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                ppCloudBound = true;
                if (restFallbackTimer) { clearTimeout(restFallbackTimer); restFallbackTimer = 0; }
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
            const t = setInterval(() => { if (attach()) clearInterval(t); }, 350);
            setTimeout(() => clearInterval(t), 20000);
            // Резервный REST-запрос запускаем только если Firebase SDK не успел подключиться за 2.2 сек
            restFallbackTimer = setTimeout(() => {
                restFallbackTimer = 0;
                if (ppCloudBound) return;
                fetch(`${FB_ROOT}/user_profile_plus.json`)
                    .then(r => r.ok ? r.json() : null)
                    .then(val => {
                        if (ppCloudBound) return;
                        if (val && typeof val === 'object') {
                            window._ppCache = Object.assign({}, window._ppCache, val);
                            try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(window._ppCache)); } catch (e) {}
                            CHECK_DAILY_VISIT_BONUS();
                            APPLY_DYNAMIC_DECORATIONS();
                        }
                    }).catch(() => {});
            }, 2200);
        }
    }

    // ================================================================
    // 6. CSS: АРТ-ЧАТЫ (.WEBP), УНИКАЛЬНЫЕ МИФИЧЕСКИЕ РАМКИ (МИКРО-CANVAS),
    //    БАННЕРЫ И РОВНАЯ ВЁРСТКА В ЧАТЕ ПОЛЬЗОВАТЕЛЕЙ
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
                0%, 100% { filter: drop-shadow(0 0 5px var(--pp-fg, rgba(251,191,36,0.65))); }
                50%      { filter: drop-shadow(0 0 13px var(--pp-fg, rgba(251,191,36,0.98))); }
            }
            @keyframes ppVoidPulse {
                0%, 100% { box-shadow: 0 0 0 2px #9333ea, 0 0 12px rgba(147,51,234,0.65); }
                50%      { box-shadow: 0 0 0 3px #d8b4fe, 0 0 22px rgba(192,132,252,0.95); }
            }
            @keyframes ppPrismHue {
                0%   { border-color: #f43f5e; box-shadow: 0 0 16px rgba(244,63,94,0.85); }
                33%  { border-color: #38bdf8; box-shadow: 0 0 16px rgba(56,189,248,0.85); }
                66%  { border-color: #c084fc; box-shadow: 0 0 16px rgba(192,132,252,0.85); }
                100% { border-color: #f43f5e; box-shadow: 0 0 16px rgba(244,63,94,0.85); }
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
            @keyframes ppMythicBreath {
                0%, 100% { box-shadow: inset 0 0 26px rgba(255,77,141,0.14); }
                50%      { box-shadow: inset 0 0 42px rgba(251,191,36,0.22); }
            }

            /* === БАННЕРЫ ПРОФИЛЯ (CSS + CANVAS 60FPS FX) === */
            .pp-bn-base { position: relative; overflow: hidden; }
            .pp-bn-base > *:not(.pp-bn-svg):not(.pp-fx-canvas) { position: relative; z-index: 3; }
            .pp-bn-svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 1; }
            .pp-fx-canvas {
                position: absolute; inset: 0; width: 100%; height: 100%;
                pointer-events: none; z-index: 2; display: block;
            }
            .pp-bn-art {
                background-size: cover !important;
                background-position: center right !important;
                background-repeat: no-repeat !important;
            }
            .pp-bn-mythic-live { animation: ppMythicBreath 5s ease-in-out infinite; }
            .pp-bn-base::after {
                content: ''; position: absolute; inset: 0; pointer-events: none; z-index: 1;
                background: linear-gradient(120deg, transparent 36%, rgba(255,255,255,0.06) 50%, transparent 64%);
                animation: ppShimmerSweep 8.5s ease-in-out infinite;
            }
            .pp-bn-default   { background: linear-gradient(135deg, #27221c 0%, #151311 100%) !important; }
            .pp-bn-tavern    { background: radial-gradient(circle at 82% 22%, rgba(245,158,11,0.42), transparent 52%), linear-gradient(135deg, #3c2210 0%, #17100b 100%) !important; }
            .pp-bn-forest    { background: radial-gradient(circle at 78% 18%, rgba(74,222,128,0.28), transparent 48%), linear-gradient(135deg, #132c1e 0%, #0b1410 100%) !important; }
            .pp-bn-frost     { background: radial-gradient(circle at 78% 16%, rgba(125,211,252,0.48), transparent 54%), linear-gradient(135deg, #0e2c44 0%, #0a1420 100%) !important; }
            .pp-bn-crimson   { background: radial-gradient(circle at 85% 24%, rgba(239,68,68,0.48), transparent 52%), linear-gradient(135deg, #421118 0%, #140a0c 100%) !important; }
            .pp-bn-velvet    { background: radial-gradient(circle at 20% 18%, rgba(250,204,21,0.28), transparent 50%), linear-gradient(135deg, #36174d 0%, #130b1c 100%) !important; }
            .pp-bn-sakura    { background: radial-gradient(circle at 82% 22%, rgba(244,114,182,0.45), transparent 52%), linear-gradient(135deg, #3c1833 0%, #150e1c 100%) !important; }
            .pp-bn-astral    { background: radial-gradient(circle at 20% 22%, rgba(168,85,247,0.48), transparent 45%), linear-gradient(120deg, #141030, #1f1342, #0b182c) !important; background-size: 160% 160% !important; animation: ppBgFlow 12s ease infinite; }
            .pp-bn-emerald   { background: radial-gradient(circle at 82% 25%, rgba(16,185,129,0.52), transparent 50%), linear-gradient(135deg, #0a362a 0%, #081713 100%) !important; }
            .pp-bn-shadow    { background: radial-gradient(circle at 80% 25%, rgba(139,92,246,0.45), transparent 48%), linear-gradient(135deg, #1d1230 0%, #08070e 100%) !important; }
            .pp-bn-aurora    { background: linear-gradient(125deg, #0d2b36, #144d40, #282458, #0f2332) !important; background-size: 240% 240% !important; animation: ppBgFlow 9s ease infinite; }
            .pp-bn-dragon    { background: radial-gradient(circle at 82% 20%, rgba(251,191,36,0.55), transparent 48%), linear-gradient(125deg, #4b2009, #2f1008, #190a06) !important; background-size: 170% 170% !important; animation: ppBgFlow 10s ease infinite; }
            .pp-bn-celestial { background: radial-gradient(circle at 50% 0%, rgba(254,240,138,0.52), transparent 56%), linear-gradient(130deg, #2d2448, #1b243c, #111220) !important; }
            .pp-bn-abyss     { background: radial-gradient(circle at 75% 30%, rgba(217,70,239,0.52), transparent 46%), linear-gradient(125deg, #2b0c34, #12081e, #2d0b1d) !important; }
            .pp-bn-averno    { background: radial-gradient(circle at 85% 30%, rgba(249,115,22,0.58), transparent 48%), linear-gradient(130deg, #3c1008, #1e0907, #441608) !important; }
            .pp-bn-starlib   { background: radial-gradient(circle at 82% 38%, rgba(250,204,21,0.4), transparent 45%), linear-gradient(135deg, #1b1736 0%, #241914 55%, #120f1e 100%) !important; }

            /* === РАМКИ АВАТАРА + МАСКИРОВАННЫЙ СВЕТ НА АРТЕ + ОРГАНИЧЕСКИЙ VFX === */
            @keyframes ppSheenDiag {
                0%   { background-position: -160% -160%; }
                45%  { background-position: 180% 180%; }
                100% { background-position: 180% 180%; }
            }
            @keyframes ppSheenPulse {
                0%, 100% { opacity: 0.16; }
                50%      { opacity: 0.62; }
            }
            @keyframes ppSheenRotate {
                0%   { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            @keyframes ppBackBreath {
                0%, 100% { opacity: 0.34; transform: scale(0.96); }
                50%      { opacity: 0.62; transform: scale(1.04); }
            }
            .pp-av-stage {
                position: relative; display: inline-flex; align-items: center; justify-content: center;
                flex-shrink: 0; vertical-align: middle; overflow: visible !important;
            }
            .pp-fr-svg { position: absolute; inset: -16%; width: 132%; height: 132%; pointer-events: none; z-index: 4; }
            .pp-fr-backglow {
                position: absolute; inset: -24%; width: 148%; height: 148%;
                border-radius: 50%; pointer-events: none; z-index: 3;
                background: radial-gradient(circle, transparent 42%, var(--pp-mg, rgba(251,191,36,0.45)) 66%, transparent 80%);
                filter: blur(8px);
                animation: ppBackBreath 3.6s ease-in-out infinite;
            }
            .pp-fr-backglow.is-prism {
                background: conic-gradient(from 0deg, rgba(255,77,141,0.48), rgba(253,224,71,0.45), rgba(52,211,153,0.45), rgba(56,189,248,0.48), rgba(192,132,252,0.48), rgba(255,77,141,0.48));
                -webkit-mask-image: radial-gradient(circle, transparent 46%, #000 64%, transparent 78%);
                mask-image: radial-gradient(circle, transparent 46%, #000 64%, transparent 78%);
                animation: ppSheenRotate 7s linear infinite;
            }
            .pp-fr-img {
                position: absolute; inset: -22%; width: 144%; height: 144%;
                object-fit: contain; pointer-events: none; z-index: 5;
                user-select: none; -webkit-user-drag: none;
            }
            /* Маскированный блик — подсвечивает ТОЛЬКО нарисованную текстуру самой рамки (металл, камни, руны, лаву) */
            .pp-fr-sheen {
                position: absolute; inset: -22%; width: 144%; height: 144%;
                pointer-events: none; z-index: 6;
                -webkit-mask-image: var(--pp-mask); mask-image: var(--pp-mask);
                -webkit-mask-size: contain; mask-size: contain;
                -webkit-mask-repeat: no-repeat; mask-repeat: no-repeat;
                -webkit-mask-position: center; mask-position: center;
                mix-blend-mode: screen;
                overflow: hidden;
            }
            .pp-fr-sheen.sh-gold {
                background: linear-gradient(125deg, transparent 34%, rgba(254,243,199,0.58) 49%, rgba(251,191,36,0.35) 54%, transparent 68%);
                background-size: 260% 260%;
                animation: ppSheenDiag 4.2s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-chrome {
                background: linear-gradient(118deg, transparent 35%, rgba(255,255,255,0.75) 48%, rgba(56,189,248,0.45) 53%, rgba(244,63,94,0.35) 58%, transparent 70%);
                background-size: 260% 260%;
                animation: ppSheenDiag 3.2s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-molten {
                background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(251,146,60,0.62) 66%, rgba(239,68,68,0.45) 78%, transparent 95%);
                animation: ppSheenPulse 2.4s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-opal {
                background: conic-gradient(from 0deg, rgba(52,211,153,0.48), rgba(56,189,248,0.45), rgba(192,132,252,0.52), rgba(253,224,71,0.45), rgba(244,114,182,0.45), rgba(52,211,153,0.48));
                opacity: 0.55;
                animation: ppSheenRotate 6.5s linear infinite;
            }
            .pp-fr-sheen.sh-neon {
                background: linear-gradient(90deg, rgba(34,211,238,0.5) 0%, transparent 42%, transparent 58%, rgba(244,114,182,0.55) 100%);
                animation: ppSheenPulse 2.1s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-void {
                background: radial-gradient(circle at 50% 12%, rgba(216,180,254,0.78) 0%, rgba(168,85,247,0.38) 38%, transparent 74%);
                animation: ppSheenPulse 2.8s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-heaven {
                background: linear-gradient(180deg, rgba(255,254,240,0.68) 0%, rgba(254,240,138,0.32) 45%, transparent 82%);
                animation: ppSheenPulse 3.2s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-kintsugi {
                background: linear-gradient(135deg, transparent 36%, rgba(253,224,71,0.55) 49%, rgba(251,207,232,0.4) 55%, transparent 68%);
                background-size: 260% 260%;
                animation: ppSheenDiag 4.8s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-foxfire {
                background: radial-gradient(circle at 50% 65%, transparent 38%, rgba(56,189,248,0.58) 65%, rgba(129,140,248,0.35) 85%, transparent 100%);
                animation: ppSheenPulse 2.5s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-bio {
                background: conic-gradient(from 40deg, rgba(56,189,248,0.45), rgba(232,121,249,0.5), rgba(139,92,246,0.35), rgba(56,189,248,0.45));
                opacity: 0.48;
                animation: ppSheenPulse 3.5s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-moon {
                background: linear-gradient(140deg, transparent 35%, rgba(248,250,252,0.48) 49%, rgba(220,38,38,0.42) 55%, transparent 69%);
                background-size: 260% 260%;
                animation: ppSheenDiag 4.5s ease-in-out infinite;
            }
            .pp-fr-sheen.sh-chrono {
                background: conic-gradient(from 0deg, transparent 0deg, rgba(253,224,71,0.55) 26deg, rgba(56,189,248,0.45) 52deg, transparent 88deg);
                animation: ppSheenRotate 6s linear infinite;
            }
            .pp-fr-canvas {
                position: absolute; inset: -28%; width: 156%; height: 156%;
                pointer-events: none; z-index: 7; display: block;
            }
            .pp-fr-img.is-epic      { filter: drop-shadow(0 0 4px var(--pp-fg, rgba(192,132,252,0.5))); }
            .pp-fr-img.is-legendary { animation: ppGlowPulse 3.2s ease-in-out infinite; }
            .pp-fr-img.is-mythic    { filter: drop-shadow(0 0 4px rgba(0,0,0,0.65)) drop-shadow(0 0 8px var(--pp-mg, rgba(251,191,36,0.45))); }

            .pp-fr-spin { animation: ppSpinSlow 14s linear infinite; }
            .pp-fr-default    { border: 2px solid var(--ui-accent, #d2b278) !important; }
            .pp-fr-art-host   { border: 1.5px solid rgba(255,255,255,0.16) !important; box-shadow: 0 0 10px rgba(0,0,0,0.55) !important; }
            .pp-fr-bronze     { border: 3px solid #cd7f32 !important; box-shadow: 0 0 0 2px rgba(205,127,50,0.4), 0 4px 12px rgba(0,0,0,0.65) !important; }
            .pp-fr-silver     { border: 3px solid #e2e8f0 !important; box-shadow: 0 0 0 2px rgba(203,213,225,0.45), 0 0 12px rgba(226,232,240,0.5) !important; }
            .pp-fr-emerald    { border: 2.5px solid #22c55e !important; box-shadow: 0 0 14px rgba(16,185,129,0.65) !important; }
            .pp-fr-frost      { border: 2.5px solid #38bdf8 !important; box-shadow: 0 0 16px rgba(56,189,248,0.75) !important; }
            .pp-fr-ruby       { border: 2.5px solid #ef4444 !important; box-shadow: 0 0 16px rgba(220,38,38,0.75) !important; }
            .pp-fr-goldrune   { border: 2.5px solid #facc15 !important; box-shadow: 0 0 18px rgba(234,179,8,0.85) !important; }
            .pp-fr-void       { border: 2.5px solid #a855f7 !important; animation: ppVoidPulse 2.4s ease-in-out infinite; }
            .pp-fr-astral     { border: 2.5px solid #60a5fa !important; box-shadow: 0 0 18px rgba(96,165,250,0.85) !important; }
            .pp-fr-prism      { border: 3px solid #f43f5e !important; animation: ppPrismHue 4s linear infinite; }
            .pp-fr-dragonfire { border: 3px solid #f97316 !important; box-shadow: 0 0 18px rgba(249,115,22,0.9) !important; animation: ppGlowPulse 2.1s ease-in-out infinite; }
            .pp-fr-archmage   { border: 3px solid #fde047 !important; box-shadow: 0 0 20px rgba(250,204,21,0.92) !important; animation: ppGlowPulse 1.9s ease-in-out infinite; }
            .pp-fr-celestial  { border: 3px solid #fef08a !important; box-shadow: 0 0 20px rgba(254,240,138,0.92) !important; animation: ppGlowPulse 2.2s ease-in-out infinite; }

            /* === ДИЗАЙНЕРСКИЕ ПЛАШКИ-ТИТУЛЫ === */
            .pp-title-pill {
                position: relative; display: inline-flex; align-items: center; gap: 4px;
                padding: 2px 9px; border-radius: 999px; font-size: 0.72rem; font-weight: 800;
                letter-spacing: 0.2px; overflow: hidden; white-space: nowrap; vertical-align: middle;
                line-height: 1.25;
            }
            .pp-tt-common { background: linear-gradient(180deg, #2b2620 0%, #191613 100%); border: 1px solid #7c6f5d; color: #e2d8c8; }
            .pp-tt-rare-red { background: linear-gradient(135deg, #4b151a 0%, #240c10 100%); border: 1px solid #f87171; color: #fecaca; box-shadow: 0 0 8px rgba(239,68,68,0.32); }
            .pp-tt-rare-blue { background: linear-gradient(135deg, #0f2f4a 0%, #0b1929 100%); border: 1px solid #38bdf8; color: #bae6fd; box-shadow: 0 0 8px rgba(56,189,248,0.32); }
            .pp-tt-rare-teal { background: linear-gradient(135deg, #113a35 0%, #0a1f1d 100%); border: 1px solid #2dd4bf; color: #ccfbf1; box-shadow: 0 0 8px rgba(45,212,191,0.3); }
            .pp-tt-epic-gold { background: linear-gradient(125deg, #3c2a0c, #5c3c0e, #241908); border: 1.5px solid #facc15; color: #fef08a; box-shadow: 0 0 12px rgba(234,179,8,0.42); }
            .pp-tt-epic-arcane { background: linear-gradient(125deg, #2e1065, #581c87, #1e1038); border: 1.5px solid #c084fc; color: #f3e8ff; box-shadow: 0 0 12px rgba(168,85,247,0.48); }
            .pp-tt-epic-gold::after, .pp-tt-epic-arcane::after,
            .pp-tt-leg-fire::after, .pp-tt-leg-astral::after, .pp-tt-leg-royal::after,
            .pp-tt-mythic-prism::after, .pp-tt-mythic-flame::after {
                content: ''; position: absolute; inset: 0; pointer-events: none;
                background: linear-gradient(115deg, transparent 30%, rgba(255,255,255,0.32) 50%, transparent 70%);
                animation: ppShimmerSweep 3.4s ease-in-out infinite;
            }
            .pp-tt-leg-fire { background: linear-gradient(120deg, #5c1609, #9a3412, #450a0a); background-size: 200% 200%; animation: ppBgFlow 5s ease infinite; border: 1.5px solid #fbbf24; color: #fef08a; box-shadow: 0 0 15px rgba(245,158,11,0.62); }
            .pp-tt-leg-astral { background: linear-gradient(120deg, #1e1b4b, #4c1d95, #0c4a6e); background-size: 220% 220%; animation: ppBgFlow 6s ease infinite; border: 1.5px solid #7dd3fc; color: #f0f9ff; box-shadow: 0 0 15px rgba(56,189,248,0.58); }
            .pp-tt-leg-royal { background: linear-gradient(120deg, #422006, #854d0e, #3b0764); background-size: 220% 220%; animation: ppBgFlow 5.5s ease infinite; border: 1.5px solid #fde047; color: #fef9c3; box-shadow: 0 0 16px rgba(250,204,21,0.68); }
            .pp-tt-mythic-prism {
                background: linear-gradient(120deg, #500724, #701a75, #1e1b4b, #9d174d);
                background-size: 260% 260%; animation: ppBgFlow 4.2s ease infinite;
                border: 1.5px solid #ff4d8d; color: #fff1f2;
                text-shadow: 0 0 10px rgba(255,77,141,0.95);
                box-shadow: inset 0 0 12px rgba(253,224,71,0.35), 0 0 18px rgba(255,77,141,0.78);
            }
            .pp-tt-mythic-flame {
                background: linear-gradient(120deg, #450a0a, #b91c1c, #ea580c, #7c2d12);
                background-size: 260% 260%; animation: ppBgFlow 4s ease infinite;
                border: 1.5px solid #fde047; color: #fef9c3;
                text-shadow: 0 0 10px rgba(251,146,60,0.95);
                box-shadow: inset 0 0 12px rgba(254,240,138,0.38), 0 0 18px rgba(239,68,68,0.82);
            }

            /* === СТИЛИ ЧАТА ПОЛЬЗОВАТЕЛЕЙ (КОМПАКТНАЯ 2-СТРОЧНАЯ ВЁРСТКА + ZERO-LAG VFX) === */
            #hub-chat-messages .hub-chat-msg.pp-ch-row {
                position: relative;
                overflow: hidden;
                flex-shrink: 0 !important;
                contain: layout style paint;
                box-sizing: border-box !important;
                border-radius: 10px !important;
                padding: 9px 11px !important;
                display: flex !important;
                flex-direction: column !important;
                align-items: stretch !important;
                gap: 7px !important;
                text-align: left !important;
            }
            /* За пределами видимой области чата все CSS-анимации и переливы на паузе (0% нагрузки GPU) */
            #hub-chat-messages .hub-chat-msg.pp-ch-row:not(.pp-ch-inview),
            #hub-chat-messages .hub-chat-msg.pp-ch-row:not(.pp-ch-inview) *,
            #hub-chat-messages .hub-chat-msg.pp-ch-row:not(.pp-ch-inview) *::after {
                animation-play-state: paused !important;
            }
            /* В компактном чате мягкий градиент вместо тяжёлого GPU filter:blur(8px) */
            #hub-chat-messages .pp-fr-backglow {
                filter: none !important;
                inset: -18%; width: 136%; height: 136%;
            }
            #hub-chat-messages .hub-chat-msg.pp-ch-row > .pp-fx-canvas {
                border-radius: 10px;
                z-index: 1;
            }
            .pp-ch-head {
                position: relative; z-index: 3;
                display: flex; align-items: center; gap: 10px;
                min-width: 0;
            }
            .pp-ch-head > .pp-av-stage,
            .pp-ch-head > .hub-avatar-sm {
                margin: 2px 2px 2px 3px;
                flex-shrink: 0;
            }
            .pp-ch-meta {
                flex: 1; min-width: 0;
                display: flex; flex-direction: column; gap: 3px;
            }
            .pp-ch-name-row {
                display: flex; align-items: center; justify-content: space-between;
                gap: 6px; min-width: 0; line-height: 1.2;
            }
            .pp-ch-name {
                font-size: 0.84rem; font-weight: 700; cursor: pointer;
                white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
                text-shadow: 0 1px 4px rgba(0,0,0,0.9);
                min-width: 0;
            }
            .pp-ch-msg-right {
                display: inline-flex; align-items: center; gap: 4px;
                flex-shrink: 0; white-space: nowrap;
            }
            .pp-ch-title-row {
                display: flex; align-items: center; gap: 4px; min-width: 0;
            }
            .pp-ch-title-row .pp-title-pill {
                font-size: 0.65rem !important;
                padding: 1px 7px !important;
                max-width: 100%;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .pp-ch-msg-text {
                position: relative; z-index: 2;
                width: 100%; box-sizing: border-box;
                color: var(--ui-text, #ece6dc);
                font-size: 0.85rem; line-height: 1.4;
                word-break: break-word;
                white-space: pre-wrap;
                text-shadow: 0 1px 3px rgba(0,0,0,0.85);
            }
            .pp-ch-art .pp-ch-msg-text:not(.has-roll-card) {
                background: rgba(10, 9, 14, 0.48);
                border: 1px solid rgba(255, 255, 255, 0.08);
                border-radius: 7px;
                padding: 5px 8px;
            }
            .pp-ch-msg-text.has-roll-card {
                background: transparent !important;
                border: none !important;
                padding: 0 !important;
                white-space: normal !important;
            }
            .pp-ch-art {
                background-size: cover !important;
                background-position: center right !important;
                background-repeat: no-repeat !important;
                border: 1px solid color-mix(in srgb, var(--pp-ch-border, #d2b278) 65%, rgba(255,255,255,0.12)) !important;
                box-shadow: 0 3px 10px rgba(0,0,0,0.42) !important;
            }
            .pp-ch-mythic-art {
                border-width: 1.25px !important;
                box-shadow: 0 3px 12px rgba(0,0,0,0.52), inset 0 0 18px rgba(0,0,0,0.35) !important;
            }
            .pp-ch-amber   { border: 1px solid rgba(217,119,6,0.55) !important; border-left: 3px solid #f59e0b !important; background: linear-gradient(90deg, rgba(180,83,9,0.18), #211c16 65%) !important; }
            .pp-ch-forest  { border: 1px solid rgba(34,197,94,0.45) !important; border-left: 3px solid #22c55e !important; background: linear-gradient(90deg, rgba(21,128,61,0.18), #151e18 65%) !important; }
            .pp-ch-frost   { border: 1px solid rgba(125,211,252,0.55) !important; border-left: 3px solid #38bdf8 !important; background: linear-gradient(100deg, rgba(14,116,144,0.22), #121c26 68%) !important; }
            .pp-ch-crimson { border: 1px solid rgba(248,113,113,0.55) !important; border-left: 3px solid #ef4444 !important; background: linear-gradient(100deg, rgba(153,27,27,0.25), #221315 68%) !important; }
            .pp-ch-arcane  { border: 1px solid rgba(192,132,252,0.68) !important; border-left: 4px solid #c084fc !important; background: linear-gradient(105deg, rgba(107,33,168,0.32), #1a1326 68%) !important; }
            .pp-ch-shadow  { border: 1px solid rgba(129,140,248,0.62) !important; border-left: 4px solid #818cf8 !important; background: linear-gradient(110deg, rgba(30,27,75,0.58), #0f0e16 72%) !important; }
            .pp-ch-dragon  { border: 1px solid rgba(249,115,22,0.58) !important; border-left: 3px solid #fb923c !important; background: linear-gradient(105deg, rgba(154,52,18,0.24), #1d1410 70%) !important; }
            .pp-ch-royal   { border: 1px solid rgba(250,204,21,0.58) !important; border-left: 3px solid #facc15 !important; background: linear-gradient(105deg, rgba(133,77,14,0.24), #19141e 72%) !important; }
            .pp-ch-oracle  { border: 1px solid rgba(56,189,248,0.68) !important; border-left: 4px solid #38bdf8 !important; background: linear-gradient(105deg, rgba(12,74,110,0.36), #101524 72%) !important; }

            /* === ВКЛАДКИ, КАРТОЧКИ, ГАЧА И ВИТРИНЫ ПРИЗЫВОВ === */
            .pp-subtabs {
                display: flex; gap: 5px; flex-wrap: wrap;
                background: var(--ui-panel2, #161412); border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 5px; margin-bottom: 14px;
            }
            .pp-subtab-btn {
                flex: 1; min-width: 102px; padding: 8px 9px !important;
                border-radius: 8px !important; font-size: 0.83rem !important; font-weight: 600 !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important; cursor: pointer; box-shadow: none !important;
            }
            .pp-subtab-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important; color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .pp-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(222px, 1fr)); gap: 10px; text-align: left; }
            .pp-cos-card {
                background: var(--ui-panel2, #161412); border: 1px solid var(--ui-border, #3e372f);
                border-radius: 11px; padding: 11px; display: flex; flex-direction: column; gap: 8px;
                position: relative; transition: border-color 0.14s ease;
            }
            .pp-cos-card:hover { border-color: var(--ui-border-strong, #695c4c); }
            .pp-cos-card.is-equipped { border: 1.5px solid #4d7c58 !important; }
            .pp-cos-card.is-mythic-card { border-color: var(--ui-border-strong, #695c4c); }
            .pp-cos-card.is-locked { opacity: 0.9; }

            .pp-rarity-dot {
                display: inline-block; width: 7px; height: 7px; border-radius: 50%;
                flex-shrink: 0; vertical-align: middle;
            }
            .pp-rarity-chip {
                display: inline-flex; align-items: center; gap: 5px;
                font-size: 0.69rem; font-weight: 700; padding: 2px 7px; border-radius: 7px;
                background: var(--ui-panel, #221f1c); border: 1px solid var(--ui-border, #3e372f);
                color: var(--ui-text, #ddd); white-space: nowrap;
            }

            .pp-wish-banner {
                position: relative; overflow: hidden; border-radius: 12px;
                border: 1px solid var(--ui-border-strong, #695c4c);
                background: linear-gradient(90deg, rgba(22,20,18,0.95) 0%, rgba(22,20,18,0.74) 55%, rgba(22,20,18,0.38) 100%),
                            url("assets/gacha/gacha_splash.webp") center right / cover no-repeat,
                            var(--ui-panel2, #161412);
                padding: 18px 20px; margin-bottom: 14px; min-height: 182px; text-align: left;
            }
            .pp-free-wish-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px; }
            .pp-free-wish-card {
                position: relative; overflow: hidden; border-radius: 12px;
                min-height: 196px; padding: 14px;
                display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
                text-align: left; background-size: cover !important; background-position: center right !important;
                border: 1px solid var(--ui-border-strong, #695c4c);
                transition: border-color 0.16s ease;
            }
            .pp-free-wish-card:hover { border-color: var(--ui-accent, #d2b278); }
            .pp-free-wish-card.is-ready { border-color: var(--ui-accent, #d2b278); }

            .pp-wish-overlay {
                position: fixed; inset: 0; z-index: 98500;
                background: #04030a;
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                padding: 20px; overflow: hidden;
            }
            .pp-wish-canvas { position: fixed; inset: 0; width: 100vw; height: 100vh; pointer-events: none; z-index: 1; }
            .pp-wish-card-grid {
                display: grid; grid-template-columns: repeat(auto-fit, minmax(156px, 1fr));
                gap: 10px; width: min(980px, 95vw); max-height: 70vh; overflow-y: auto; padding: 6px;
            }
            .pp-wish-drop-card {
                border-radius: 11px; padding: 12px 10px; text-align: center;
                display: flex; flex-direction: column; align-items: center; gap: 6px;
                position: relative; overflow: hidden;
                animation: ppRevealPop 0.46s cubic-bezier(0.22, 1, 0.36, 1) both;
            }

            .pp-cases-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; margin-bottom: 14px; }
            .pp-gacha-card {
                background: var(--ui-panel2, #161412); border: 1px solid var(--ui-border-strong, #695c4c);
                border-radius: 12px; padding: 14px; display: flex; flex-direction: column;
                justify-content: space-between; gap: 10px; text-align: left; transition: border-color 0.15s ease;
            }
            .pp-gacha-card:hover { border-color: var(--ui-accent, #d2b278); }
            .pp-chest-art {
                width: 104px; height: 104px; object-fit: contain; display: block; margin: 0 auto 4px auto;
                filter: drop-shadow(0 6px 12px rgba(0,0,0,0.55)); transition: transform 0.18s ease;
            }
            .pp-gacha-card:hover .pp-chest-art { transform: translateY(-2px); }

            .pp-reel-viewport {
                position: relative; overflow: hidden; height: 124px;
                background: var(--ui-panel2, #161412);
                border: 1.5px solid var(--ui-accent, #d2b278); border-radius: 11px; margin-bottom: 14px;
                box-shadow: inset 0 0 28px rgba(0,0,0,0.85);
            }
            .pp-reel-pointer {
                position: absolute; top: 0; bottom: 0; left: 50%; width: 2px; transform: translateX(-50%);
                background: var(--ui-accent, #d2b278); z-index: 6; pointer-events: none;
            }
            .pp-reel-pointer::before, .pp-reel-pointer::after { content: ''; position: absolute; left: 50%; transform: translateX(-50%); border-left: 6px solid transparent; border-right: 6px solid transparent; }
            .pp-reel-pointer::before { top: 0; border-top: 8px solid var(--ui-accent, #d2b278); }
            .pp-reel-pointer::after  { bottom: 0; border-bottom: 8px solid var(--ui-accent, #d2b278); }
            .pp-reel-strip { display: flex; align-items: center; gap: 8px; height: 100%; will-change: transform; }
            .pp-reel-slot {
                width: 132px; height: 98px; flex-shrink: 0; border-radius: 9px;
                display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
                padding: 5px; box-sizing: border-box; text-align: center;
                background: var(--ui-panel, #221f1c); border: 1px solid var(--ui-border, #3e372f);
            }
            .pp-drop-reveal { position: relative; overflow: hidden; animation: ppRevealPop 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
            .pp-confetti { position: absolute; width: 7px; height: 7px; border-radius: 2px; pointer-events: none; animation: ppConfettiFall 0.9s ease-out forwards; }

            /* === КУЗНИЦА СЛИЯНИЯ И ДОСТИЖЕНИЯ (В ЕДИНОМ СПОКОЙНОМ СТИЛЕ ТАВЕРНЫ) === */
            .pp-forge-altar {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border-strong, #695c4c);
                border-radius: 12px; padding: 15px 16px; margin-bottom: 14px;
            }
            .pp-forge-slots-row {
                display: flex; align-items: center; justify-content: center;
                gap: 9px; flex-wrap: wrap; margin: 14px 0;
            }
            .pp-forge-slot {
                width: 82px; height: 82px; border-radius: 9px;
                background: var(--ui-panel, #221f1c);
                border: 1.5px dashed var(--ui-border-strong, #695c4c);
                display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px;
                padding: 4px; box-sizing: border-box; cursor: pointer; position: relative;
                transition: border-color 0.14s ease;
            }
            .pp-forge-slot.is-filled {
                border-style: solid;
                border-color: var(--ui-accent, #d2b278);
                background: var(--ui-panel, #221f1c);
            }
            .pp-forge-slot:hover { border-color: var(--ui-accent, #d2b278); }
            .pp-forge-out {
                width: 92px; height: 92px; border-radius: 10px;
                display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
                border: 1.5px solid var(--ui-accent, #d2b278);
                background: var(--ui-panel, #221f1c);
                padding: 6px; box-sizing: border-box; text-align: center;
            }
            .pp-ach-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(295px, 1fr)); gap: 10px; text-align: left; }
            .pp-ach-card {
                background: var(--ui-panel2, #161412); border: 1px solid var(--ui-border, #3e372f);
                border-radius: 11px; padding: 12px 13px; display: flex; flex-direction: column; gap: 8px;
                transition: border-color 0.14s ease;
            }
            .pp-ach-card.is-ready { border: 1.5px solid var(--ui-accent, #d2b278); }
            .pp-ach-card.is-done  { border-color: #4d7c58; opacity: 0.9; }
            .pp-subtab-btn { min-width: 84px !important; padding: 7px 7px !important; font-size: 0.8rem !important; }
            @media (max-width: 860px) { .pp-free-wish-grid { grid-template-columns: 1fr !important; } }
        `;
        document.head.appendChild(st);
    }

    // ================================================================
    // 7. CANVAS 60FPS-СЦЕНЫ ДЛЯ БАННЕРОВ И 14 УНИКАЛЬНЫХ МИФИЧЕСКИХ РАМОК
    // ================================================================
    function PICK(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    // Общий контроллер видимости 60fps-холстов: всё в кадре рисуется в полном HD 60fps,
    // а прокрученное за экран или свёрнутое во вкладку мгновенно ставится на паузу без нагрузки CPU/GPU
    const _ppLiveCanvases = new Set();
    let _ppVisObs = null;
    if (typeof IntersectionObserver === 'function') {
        _ppVisObs = new IntersectionObserver(entries => {
            for (let i = 0; i < entries.length; i++) {
                const ent = entries[i];
                const ctrl = ent.target && ent.target._ppCanvasCtrl;
                if (ctrl) ctrl.setInView(ent.isIntersecting);
            }
        }, { rootMargin: '90px 0px' });
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            _ppLiveCanvases.forEach(ctrl => ctrl.wake());
        }
    });

    function BIND_CANVAS_LIFECYCLE(canvas, targetEl, onResize, onDraw) {
        let rafId = 0;
        let inView = true;
        let disposed = false;
        let ro = null;

        const cleanup = () => {
            if (disposed) return;
            disposed = true;
            if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            _ppLiveCanvases.delete(ctrl);
            if (_ppVisObs) { try { _ppVisObs.unobserve(canvas); } catch (e) {} }
            if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
            delete canvas._ppCanvasCtrl;
            delete canvas._ppCleanup;
        };

        const step = () => {
            rafId = 0;
            if (disposed || !canvas.isConnected) { cleanup(); return; }
            if (!inView || document.hidden) return;
            onDraw();
            if (!disposed && inView && !document.hidden) {
                rafId = requestAnimationFrame(step);
            }
        };

        const wake = () => {
            if (disposed || !canvas.isConnected) { cleanup(); return; }
            if (inView && !document.hidden && !rafId) {
                rafId = requestAnimationFrame(step);
            }
        };

        const ctrl = {
            setInView(v) {
                inView = !!v;
                if (inView) wake();
                else if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
            },
            wake,
            cleanup
        };

        canvas._ppCanvasCtrl = ctrl;
        canvas._ppCleanup = cleanup;
        _ppLiveCanvases.add(ctrl);

        if (typeof ResizeObserver === 'function' && targetEl) {
            ro = new ResizeObserver(() => {
                if (disposed || !canvas.isConnected) { cleanup(); return; }
                onResize();
            });
            ro.observe(targetEl);
        }
        if (_ppVisObs) _ppVisObs.observe(canvas);
        wake();
        return ctrl;
    }

    function MOUNT_BANNER_CANVAS_FX(hostEl, fxType, rarity, density = 1) {
        if (!hostEl || !fxType) return;
        hostEl.querySelectorAll(':scope > .pp-fx-canvas').forEach(c => { if (c._ppCleanup) c._ppCleanup(); c.remove(); });

        const canvas = document.createElement('canvas');
        canvas.className = 'pp-fx-canvas';
        hostEl.insertAdjacentElement('afterbegin', canvas);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const isMythic = rarity === 'mythic';
        const isEpic = rarity === 'epic';
        const cnt = Math.max(8, Math.round((isMythic ? 36 : (isEpic ? 16 : 22)) * density));

        let W = 0, H = 0;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const resize = () => {
            const nw = Math.max(120, hostEl.clientWidth || 640);
            const nh = Math.max(40, hostEl.clientHeight || 160);
            if (nw !== W || nh !== H) {
                W = nw; H = nh;
                canvas.width = Math.round(W * dpr);
                canvas.height = Math.round(H * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        };
        resize();

        const rnd = (a, b) => a + Math.random() * (b - a);
        const spawn = (init) => {
            const p = {
                x: rnd(W * 0.12, W),
                y: init ? rnd(0, H) : 0,
                vx: 0, vy: 0,
                r: rnd(1.5, 3.5),
                a: rnd(0.45, 0.95),
                ph: rnd(0, Math.PI * 2),
                rot: rnd(0, Math.PI * 2),
                vrot: rnd(-0.04, 0.04),
                col: '#ffffff'
            };
            if (fxType === 'vampire_bats') {
                p.x = init ? rnd(W * 0.2, W) : W + rnd(10, 45);
                p.y = rnd(H * 0.1, H * 0.78);
                p.vx = -rnd(1.3, 2.7); p.vy = rnd(-0.25, 0.25);
                p.r = rnd(4.5, 8.5); p.col = '#18090c';
            } else if (fxType === 'celestial_rays' || fxType === 'nouveau_prism') {
                p.x = rnd(W * 0.25, W * 0.95); p.y = init ? rnd(0, H) : -12;
                p.vx = -rnd(0.3, 0.8); p.vy = rnd(0.5, 1.15);
                p.r = fxType === 'nouveau_prism' ? rnd(3.5, 6.5) : rnd(4, 7.5);
                p.col = fxType === 'nouveau_prism'
                    ? PICK(['#34d399', '#38bdf8', '#c084fc', '#fde047'])
                    : PICK(['#fef9c3', '#fde047', '#ffffff']);
            } else if (fxType === 'eldritch_rift') {
                p.x = W * 0.78 + rnd(-35, 35); p.y = H * 0.45 + rnd(-25, 25);
                const ang = rnd(0, Math.PI * 2), spd = rnd(0.4, 1.4);
                p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd;
                p.r = rnd(1.6, 3.4);
                p.col = PICK(['#f0abfc', '#fb7185', '#fde047']);
            } else if (fxType === 'kitsune_wisps') {
                p.x = init ? rnd(W * 0.25, W) : W * 0.65 + rnd(-40, 120);
                p.y = init ? rnd(0, H) : H + rnd(6, 20);
                p.vx = -rnd(0.3, 0.9); p.vy = -rnd(0.5, 1.2);
                p.r = rnd(2.2, 4.2);
                p.col = PICK(['#e0f2fe', '#38bdf8', '#818cf8']);
            } else if (fxType === 'dragon_hoard' || fxType === 'averno_inferno' || fxType === 'embers') {
                p.x = rnd(W * 0.2, W); p.y = init ? rnd(0, H) : H + rnd(4, 20);
                p.vx = rnd(-0.4, 0.4); p.vy = -rnd(0.65, fxType === 'averno_inferno' ? 1.95 : 1.45);
                p.r = rnd(1.7, 3.6);
                p.col = fxType === 'averno_inferno'
                    ? PICK(['#fde047', '#fb923c', '#ef4444'])
                    : PICK(['#fef08a', '#fbbf24', '#f97316']);
            } else if (fxType === 'sakura_moon' || fxType === 'petals') {
                p.x = init ? rnd(W * 0.15, W + 20) : rnd(W * 0.35, W + 40);
                p.y = init ? rnd(0, H) : -rnd(8, 28);
                p.vx = -rnd(0.65, 1.45); p.vy = rnd(0.45, 1.05);
                p.r = rnd(4.2, 7.2);
                p.col = PICK(['#fff1f2', '#fbcfe8', '#f9a8d4', '#f472b6']);
                p.a = rnd(0.68, 0.96);
            } else if (fxType === 'leaves') {
                p.y = init ? rnd(0, H) : -rnd(8, 24);
                p.vx = -rnd(0.45, 1.15); p.vy = rnd(0.45, 1.05);
                p.r = rnd(3.8, 6.4);
                p.col = PICK(['#fb923c', '#f59e0b', '#ef4444', '#eab308']);
            } else if (fxType === 'snow' || fxType === 'rain') {
                p.y = init ? rnd(0, H) : -rnd(8, 24);
                p.vx = fxType === 'rain' ? -rnd(1.8, 2.8) : rnd(-0.35, 0.35);
                p.vy = fxType === 'rain' ? rnd(5.5, 9.0) : rnd(0.45, 1.2);
                p.r = fxType === 'rain' ? rnd(8, 15) : rnd(1.3, 3.0);
                p.col = fxType === 'rain' ? 'rgba(186,230,253,0.55)' : 'rgba(240,249,255,0.88)';
            } else if (fxType === 'bubbles') {
                p.y = init ? rnd(0, H) : H + rnd(6, 22);
                p.vx = rnd(-0.2, 0.2); p.vy = -rnd(0.35, 0.9);
                p.r = rnd(2.2, 5.2); p.col = '#a5f3fc';
            } else if (fxType === 'neon' || fxType === 'neon_grid' || fxType === 'synth_waves') {
                p.y = init ? rnd(0, H) : -rnd(8, 20);
                p.vx = fxType === 'synth_waves' ? -rnd(0.8, 1.8) : 0;
                p.vy = fxType === 'synth_waves' ? rnd(0.2, 0.6) : rnd(2.8, 5.4);
                p.r = rnd(8, 18);
                p.col = fxType === 'synth_waves' ? PICK(['#f43f5e', '#38bdf8']) : PICK(['#22d3ee', '#f43f5e']);
            } else {
                p.vx = rnd(-0.25, 0.25); p.vy = rnd(-0.25, 0.15);
                p.r = rnd(1.4, 3.2);
                p.col = (fxType === 'spores' || fxType === 'underdark_spores') ? PICK(['#67e8f9', '#e879f9', '#a78bfa'])
                    : (fxType === 'fireflies' ? PICK(['#fef08a', '#a3e635', '#fde047'])
                    : (fxType === 'golddust' ? PICK(['#fef08a', '#fbbf24', '#fcd34d'])
                    : (fxType === 'void' ? PICK(['#e879f9', '#a855f7', '#818cf8'])
                    : PICK(['#ffffff', '#bae6fd', '#fde047']))));
            }
            return p;
        };

        const parts = Array.from({ length: cnt }, () => spawn(true));
        let t = 0;

        const drawFrame = () => {
            t += 0.016;
            ctx.clearRect(0, 0, W, H);

            if (fxType === 'sakura_moon') {
                // Мягкое лунно-розовое свечение в правом углу у цветущей сакуры
                const mg = ctx.createRadialGradient(W * 0.84, H * 0.25, 6, W * 0.84, H * 0.25, H * 0.95);
                mg.addColorStop(0, `rgba(251,207,232,${0.10 + Math.sin(t * 1.4) * 0.04})`);
                mg.addColorStop(1, 'transparent');
                ctx.fillStyle = mg; ctx.fillRect(0, 0, W, H);
            } else if (fxType === 'celestial_rays') {
                ctx.save();
                for (let r = 0; r < 4; r++) {
                    const rx = W * (0.45 + r * 0.14) + Math.sin(t * 0.7 + r) * 18;
                    const rg = ctx.createLinearGradient(rx, 0, rx - 90, H);
                    rg.addColorStop(0, 'rgba(254,249,195,0.13)'); rg.addColorStop(1, 'transparent');
                    ctx.fillStyle = rg;
                    ctx.beginPath(); ctx.moveTo(rx - 18, 0); ctx.lineTo(rx + 28, 0); ctx.lineTo(rx - 45, H); ctx.lineTo(rx - 125, H); ctx.closePath(); ctx.fill();
                }
                ctx.restore();
            } else if (fxType === 'eldritch_rift') {
                ctx.save();
                const rcx = W * 0.78, rcy = H * 0.48;
                const rad = 18 + ((t * 28) % 58);
                ctx.strokeStyle = `rgba(232,121,249,${Math.max(0, 1 - rad / 76) * 0.55})`;
                ctx.lineWidth = 2;
                ctx.beginPath(); ctx.arc(rcx, rcy, rad, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();
            } else if (fxType === 'synth_waves') {
                ctx.save();
                ctx.strokeStyle = 'rgba(244,63,94,0.22)'; ctx.lineWidth = 1;
                const horizon = H * 0.72;
                for (let g = 1; g <= 3; g++) {
                    const gy = horizon + ((t * 14 * g) % (H - horizon + 4));
                    ctx.beginPath(); ctx.moveTo(W * 0.45, gy); ctx.lineTo(W, gy); ctx.stroke();
                }
                ctx.restore();
            } else if (fxType === 'neon_grid' || fxType === 'neon') {
                ctx.save();
                const sy = ((t * 42) % (H + 30)) - 15;
                const sg = ctx.createLinearGradient(0, sy - 10, 0, sy + 10);
                sg.addColorStop(0, 'transparent'); sg.addColorStop(0.5, 'rgba(34,211,238,0.14)'); sg.addColorStop(1, 'transparent');
                ctx.fillStyle = sg; ctx.fillRect(0, sy - 10, W, 20);
                ctx.restore();
            }

            if (fxType === 'astral_const') {
                ctx.save();
                for (let i = 0; i < parts.length; i++) {
                    for (let j = i + 1; j < parts.length; j++) {
                        const dx = parts[i].x - parts[j].x, dy = parts[i].y - parts[j].y;
                        const dist = Math.hypot(dx, dy);
                        if (dist < 68) {
                            ctx.strokeStyle = `rgba(196,181,253,${(1 - dist / 68) * 0.28})`;
                            ctx.lineWidth = 0.9;
                            ctx.beginPath(); ctx.moveTo(parts[i].x, parts[i].y); ctx.lineTo(parts[j].x, parts[j].y); ctx.stroke();
                        }
                    }
                }
                ctx.restore();
            }

            for (let i = 0; i < parts.length; i++) {
                const p = parts[i];
                p.ph += 0.045; p.rot += p.vrot;
                p.x += p.vx + (fxType === 'sakura_moon' || fxType === 'petals' || fxType === 'leaves' || fxType === 'snow' || fxType === 'bubbles' || fxType === 'kitsune_wisps' ? Math.sin(p.ph) * 0.55 : 0);
                p.y += p.vy + (fxType === 'sakura_moon' ? Math.cos(p.ph * 0.8) * 0.2 : 0);

                if (p.y < -32 || p.y > H + 32 || p.x < -48 || p.x > W + 52) {
                    parts[i] = spawn(false);
                    continue;
                }

                ctx.save();
                if (fxType === 'sakura_moon' || fxType === 'petals') {
                    // Настоящий нежно-розовый лепесток сакуры с характерной выемкой и лёгким свечением!
                    ctx.translate(p.x, p.y);
                    ctx.rotate(p.rot);
                    ctx.scale(1, 0.5 + Math.abs(Math.sin(p.ph)) * 0.5);
                    ctx.globalAlpha = p.a;
                    ctx.shadowBlur = 7; ctx.shadowColor = '#f472b6';
                    ctx.fillStyle = p.col;
                    const s = p.r;
                    ctx.beginPath();
                    ctx.moveTo(0, -s * 0.45);
                    ctx.bezierCurveTo(s * 0.75, -s, s * 1.15, s * 0.15, 0, s * 0.85);
                    ctx.bezierCurveTo(-s * 1.15, s * 0.15, -s * 0.75, -s, 0, -s * 0.45);
                    ctx.closePath();
                    ctx.fill();
                } else if (fxType === 'vampire_bats') {
                    const flap = Math.sin(p.ph * 3.6) * 0.55;
                    ctx.translate(p.x, p.y);
                    ctx.fillStyle = 'rgba(15,6,10,0.88)';
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.quadraticCurveTo(-p.r * 0.6, -p.r * (0.9 + flap), -p.r * 1.3, -p.r * flap * 0.5);
                    ctx.quadraticCurveTo(-p.r * 0.7, p.r * 0.3, 0, p.r * 0.25);
                    ctx.quadraticCurveTo(p.r * 0.7, p.r * 0.3, p.r * 1.3, -p.r * flap * 0.5);
                    ctx.quadraticCurveTo(p.r * 0.6, -p.r * (0.9 + flap), 0, 0);
                    ctx.fill();
                } else if (fxType === 'celestial_rays') {
                    ctx.translate(p.x, p.y); ctx.rotate(Math.sin(p.ph) * 0.35);
                    ctx.fillStyle = 'rgba(255,254,240,0.85)';
                    ctx.beginPath(); ctx.ellipse(0, 0, p.r * 1.3, p.r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
                } else if (fxType === 'nouveau_prism') {
                    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
                    ctx.fillStyle = p.col; ctx.globalAlpha = 0.45 + 0.45 * Math.sin(p.ph);
                    ctx.beginPath();
                    ctx.moveTo(0, -p.r); ctx.lineTo(p.r * 0.65, 0); ctx.lineTo(0, p.r); ctx.lineTo(-p.r * 0.65, 0);
                    ctx.closePath(); ctx.fill();
                } else if (fxType === 'rain' || fxType === 'neon' || fxType === 'neon_grid') {
                    ctx.strokeStyle = p.col;
                    ctx.globalAlpha = fxType === 'rain' ? 0.52 : 0.42;
                    ctx.lineWidth = fxType === 'rain' ? 1.1 : 1.6;
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 1.4, p.y - p.r); ctx.stroke();
                } else if (fxType === 'leaves') {
                    ctx.translate(p.x, p.y); ctx.rotate(p.rot);
                    ctx.scale(1, 0.55 + Math.abs(Math.sin(p.ph)) * 0.45);
                    ctx.fillStyle = p.col; ctx.globalAlpha = p.a;
                    ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2); ctx.fill();
                } else if (fxType === 'bubbles') {
                    ctx.globalAlpha = p.a * 0.75; ctx.strokeStyle = p.col; ctx.lineWidth = 1;
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
                } else if (fxType === 'dragon_hoard' || fxType === 'averno_inferno' || fxType === 'embers' || fxType === 'kitsune_wisps' || fxType === 'eldritch_rift') {
                    const flick = 0.55 + 0.45 * Math.sin(p.ph * 2.2);
                    ctx.globalAlpha = p.a * flick;
                    ctx.shadowBlur = 11; ctx.shadowColor = p.col;
                    ctx.strokeStyle = p.col; ctx.lineWidth = p.r * 0.85; ctx.lineCap = 'round';
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 3.5, p.y - p.vy * 4.2); ctx.stroke();
                    ctx.fillStyle = '#fff';
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.45, 0, Math.PI * 2); ctx.fill();
                } else {
                    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(p.ph * 1.6));
                    ctx.globalAlpha = p.a * tw;
                    ctx.shadowBlur = 9; ctx.shadowColor = p.col;
                    ctx.fillStyle = p.col;
                    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
                }
                ctx.restore();
            }
        };
        BIND_CANVAS_LIFECYCLE(canvas, hostEl, resize, drawFrame);
    }

    // ================================================================
    // 7B. ОРГАНИЧЕСКИЕ AAA-АНИМАЦИИ ДЛЯ КАЖДОЙ ИЗ 14 МИФИЧЕСКИХ РАМОК
    //     Никаких грубых векторных палок/кружочков — только мягкий свет,
    //     блики на самих камнях/металле, туман, лепестки, искры и боке!
    // ================================================================
    const MYTHIC_SHEEN_MAP = {
        m_inferno:    'sh-gold',
        m_constell:   'sh-chrono',
        m_sakura:     'sh-kintsugi',
        m_lightning:  'sh-neon',
        m_embers:     'sh-molten',
        m_bats:       'sh-moon',
        m_halo_rays:  'sh-heaven',
        m_abyss_ring: 'sh-void',
        m_prism_gems: 'sh-opal',
        m_foxfire:    'sh-foxfire',
        m_spores:     'sh-bio',
        m_synth_arc:  'sh-chrome',
        m_hourglass:  'sh-chrono',
        m_phoenix:    'sh-molten'
    };

    function HEX_RGBA(hex, alpha) {
        const h = String(hex || '#ffffff').replace('#', '');
        const r = parseInt(h.slice(0, 2), 16) || 255;
        const g = parseInt(h.slice(2, 4), 16) || 255;
        const b = parseInt(h.slice(4, 6), 16) || 255;
        return `rgba(${r},${g},${b},${alpha})`;
    }

    function MOUNT_MYTHIC_FRAME_CANVAS(stageEl, auraFx, color, isPrism, isCustomColor) {
        if (!stageEl || !auraFx) return;
        stageEl.querySelectorAll(':scope > .pp-fr-canvas').forEach(c => { if (c._ppCleanup) c._ppCleanup(); c.remove(); });

        const canvas = document.createElement('canvas');
        canvas.className = 'pp-fr-canvas';
        stageEl.appendChild(canvas);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let size = 0;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const syncSize = () => {
            const hostW = stageEl.clientWidth || stageEl.offsetWidth || 62;
            const target = Math.max(64, Math.round(hostW * 1.56));
            if (target !== size) {
                size = target;
                canvas.width = Math.round(size * dpr);
                canvas.height = Math.round(size * dpr);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            }
        };
        syncSize();

        const prismPal = ['#ff6b9d', '#fde047', '#34d399', '#38bdf8', '#c084fc'];
        const colOf = (nativeHex, idx = 0) => {
            if (isPrism) return prismPal[idx % prismPal.length];
            if (isCustomColor && color) return color;
            return nativeHex || color || '#fbbf24';
        };

        // Мягкий объёмный огонёк / боке (радиальный градиент без жёстких границ)
        const drawOrb = (x, y, r, hex, alpha, whiteCore = true) => {
            if (alpha <= 0.01 || r <= 0.2) return;
            const g = ctx.createRadialGradient(x, y, 0, x, y, r);
            if (whiteCore) g.addColorStop(0, `rgba(255,255,255,${Math.min(1, alpha * 1.1)})`);
            g.addColorStop(whiteCore ? 0.28 : 0, HEX_RGBA(hex, alpha * 0.85));
            g.addColorStop(0.65, HEX_RGBA(hex, alpha * 0.28));
            g.addColorStop(1, HEX_RGBA(hex, 0));
            ctx.fillStyle = g;
            ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        };

        // Ювелирный блик-звёздочка прямо на самоцвете или грани металла (тонкий оптический flare)
        const drawGemFlare = (x, y, len, hex, alpha, rot = 0) => {
            if (alpha <= 0.02) return;
            drawOrb(x, y, len * 0.72, hex, alpha * 0.65, true);
            ctx.save();
            ctx.translate(x, y); ctx.rotate(rot);
            const g1 = ctx.createLinearGradient(-len, 0, len, 0);
            g1.addColorStop(0, 'rgba(255,255,255,0)');
            g1.addColorStop(0.46, HEX_RGBA(hex, alpha * 0.7));
            g1.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
            g1.addColorStop(0.54, HEX_RGBA(hex, alpha * 0.7));
            g1.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g1;
            ctx.beginPath(); ctx.ellipse(0, 0, len, Math.max(0.65, len * 0.09), 0, 0, Math.PI * 2); ctx.fill();
            ctx.rotate(Math.PI / 2);
            ctx.beginPath(); ctx.ellipse(0, 0, len * 0.82, Math.max(0.6, len * 0.08), 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        };

        // Нежный полупрозрачный лепесток сакуры
        const drawSoftPetal = (x, y, s, rot, tilt, hex, alpha) => {
            if (alpha <= 0.02) return;
            ctx.save();
            ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, tilt);
            ctx.globalAlpha = alpha;
            const g = ctx.createRadialGradient(0, -s * 0.1, 0, 0, 0, s);
            g.addColorStop(0, '#fff1f2');
            g.addColorStop(0.55, hex);
            g.addColorStop(1, HEX_RGBA(hex, 0.25));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.moveTo(0, -s * 0.35);
            ctx.bezierCurveTo(s * 0.65, -s * 0.9, s * 0.95, s * 0.15, 0, s * 0.75);
            ctx.bezierCurveTo(-s * 0.95, s * 0.15, -s * 0.65, -s * 0.9, 0, -s * 0.35);
            ctx.closePath(); ctx.fill();
            ctx.restore();
        };

        // Пул мягких органических частиц с детерминированными фазами
        const motes = Array.from({ length: 16 }, (_, i) => ({
            ang: (Math.PI * 2 * i) / 16 + (i % 3) * 0.19,
            off: (i * 0.173) % 1,
            spd: 0.22 + (i % 5) * 0.09,
            sz: 1.5 + (i % 4) * 0.75,
            ph: i * 1.37
        }));

        let t = 0;
        const drawFrame = () => {
            t += 0.018;
            ctx.clearRect(0, 0, size, size);

            const cx = size / 2, cy = size / 2;
            const R = size * 0.365;   // точно по телу кольца нарисованной рамки!
            const sc = size / 100;

            ctx.save();
            ctx.translate(cx, cy);
            ctx.globalCompositeOperation = 'lighter';

            if (auraFx === 'm_inferno') {
                // 1. ДРАКОНЬЕ ЗОЛОТО: блики на 4 рубинах (12/3/6/9 ч) + мягкие золотые угли, поднимающиеся от огненной каймы
                const rubyAngles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
                rubyAngles.forEach((a, i) => {
                    const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * 2.2 + i * 1.57), 2);
                    const rx = Math.cos(a) * (R * 1.03), ry = Math.sin(a) * (R * 1.03);
                    drawGemFlare(rx, ry, (5.5 + pulse * 4) * sc, colOf('#fbbf24', i), 0.25 + pulse * 0.65, t * 0.3);
                });
                for (let i = 0; i < 10; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * m.spd * 0.75) % 1;
                    const side = (i % 2 === 0 ? 1 : -1);
                    const ex = side * (R * (0.78 + Math.sin(m.ph) * 0.24)) + Math.sin(pr * 4 + m.ph) * 3.5 * sc;
                    const ey = R * 0.85 - pr * (R * 1.85);
                    drawOrb(ex, ey, (2.4 + m.sz * 0.5) * sc * (1 - pr * 0.4), colOf(i % 2 === 0 ? '#f97316' : '#fde047', i), Math.sin(pr * Math.PI) * 0.75, true);
                }
            } else if (auraFx === 'm_constell') {
                // 2. АСТРАЛЬНАЯ АСТРОЛЯБИЯ: сияющие блики на 4 угловых звёздных кристаллах + шёлковый шлейф звёздной пыли
                const gemAngles = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
                gemAngles.forEach((a, i) => {
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 + i * 1.7), 3);
                    const gx = Math.cos(a) * (R * 1.02), gy = Math.sin(a) * (R * 1.02);
                    drawGemFlare(gx, gy, (4.5 + tw * 5.5) * sc, colOf(i % 2 === 0 ? '#93c5fd' : '#c084fc', i), 0.2 + tw * 0.75, 0);
                });
                // Шёлковый поток крошечной звёздной пыли вдоль кольца
                for (let k = 0; k < 12; k++) {
                    const a = t * 0.65 - k * 0.14;
                    const fade = 1 - k / 12;
                    const rr = R * 1.04 + Math.sin(a * 3 + t) * 2.5 * sc;
                    drawOrb(Math.cos(a) * rr, Math.sin(a) * rr, (2.8 * fade + 0.6) * sc, colOf(k % 2 === 0 ? '#fde047' : '#818cf8', k), fade * 0.62, true);
                }
            } else if (auraFx === 'm_sakura') {
                // 3. САКУРА КИНЦУГИ: нежные полупрозрачные лепестки отлетают от 4 цветочных углов + мягкая золотая пыльца
                ctx.globalCompositeOperation = 'source-over';
                const corners = [-Math.PI * 0.75, -Math.PI * 0.25, Math.PI * 0.25, Math.PI * 0.75];
                for (let i = 0; i < 8; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.24 * (0.8 + (i % 3) * 0.2)) % 1;
                    const ca = corners[i % 4];
                    const bx = Math.cos(ca) * (R * 0.96), by = Math.sin(ca) * (R * 0.96);
                    const px = bx - pr * 13 * sc + Math.sin(pr * 5 + m.ph) * 4 * sc;
                    const py = by + pr * 12 * sc;
                    const al = Math.sin(pr * Math.PI) * 0.82;
                    drawSoftPetal(px, py, (3.2 + (i % 2) * 1.1) * sc, m.ph + pr * 3.5, 0.55 + Math.abs(Math.sin(pr * 4 + i)) * 0.45, colOf('#f9a8d4', i), al);
                }
                ctx.globalCompositeOperation = 'lighter';
                for (let g = 0; g < 6; g++) {
                    const m = motes[g + 8];
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.5 + m.ph), 2);
                    const gx = Math.cos(m.ang) * (R * 0.98), gy = Math.sin(m.ang) * (R * 0.98);
                    drawOrb(gx, gy, (2.2 + tw * 1.4) * sc, colOf('#fde047', g), tw * 0.55, true);
                }
            } else if (auraFx === 'm_lightning') {
                // 4. ГОЛОГРАММА НЕОНА: мягкое свечение 4 силовых узлов + тонкие разряды ВДОЛЬ самого кольца (слева циан, справа маджента)
                const nodes = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
                nodes.forEach((a, i) => {
                    const p = 0.5 + 0.5 * Math.sin(t * 3.5 + i * 1.5);
                    const c = i === 1 ? colOf('#e879f9', 1) : (i === 3 ? colOf('#22d3ee', 0) : colOf('#a855f7', 2));
                    drawOrb(Math.cos(a) * R, Math.sin(a) * R, (6 + p * 3.5) * sc, c, 0.35 + p * 0.42, true);
                });
                // Тонкая микро-искра бежит строго по желобку кольца
                for (let b = 0; b < 2; b++) {
                    const active = Math.sin(t * 4.4 + b * 2.9);
                    if (active > 0.15) {
                        const baseA = b === 0 ? (Math.PI + Math.sin(t * 1.7) * 0.9) : (Math.sin(t * 1.9 + 1) * 0.9);
                        const arcCol = b === 0 ? colOf('#22d3ee', 0) : colOf('#f472b6', 1);
                        ctx.save();
                        ctx.strokeStyle = HEX_RGBA(arcCol, active * 0.65);
                        ctx.lineWidth = 2.6 * sc; ctx.lineCap = 'round';
                        ctx.beginPath();
                        const pts = [];
                        for (let s = 0; s <= 5; s++) {
                            const sa = baseA + (s - 2.5) * 0.14;
                            const jit = (s === 0 || s === 5) ? 0 : Math.sin(t * 28 + s * 7 + b * 3) * 2.2 * sc;
                            const px = Math.cos(sa) * (R + jit), py = Math.sin(sa) * (R + jit);
                            pts.push([px, py]);
                            if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                        }
                        ctx.stroke();
                        ctx.strokeStyle = `rgba(255,255,255,${active * 0.85})`;
                        ctx.lineWidth = 0.8 * sc;
                        ctx.stroke();
                        ctx.restore();
                    }
                }
            } else if (auraFx === 'm_embers') {
                // 5. ОБСИДИАН АВЕРНО: тлеющие лавовые трещины + медленный поток мелкого раскалённого пепла вверх
                for (let k = 0; k < 6; k++) {
                    const a = (Math.PI * 2 * k) / 6 + 0.5;
                    const p = 0.4 + 0.6 * Math.sin(t * 2.4 + k * 1.3);
                    drawOrb(Math.cos(a) * (R * 0.92), Math.sin(a) * (R * 0.92), (5.5 + p * 3) * sc, colOf('#ea580c', k), 0.22 + p * 0.32, false);
                }
                for (let i = 0; i < 12; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * m.spd * 0.85) % 1;
                    const ex = Math.cos(m.ang) * (R * 0.95) + Math.sin(pr * 4 + m.ph) * 4 * sc;
                    const ey = Math.sin(m.ang) * (R * 0.55) + R * 0.45 - pr * (R * 1.65);
                    drawOrb(ex, ey, (1.8 + m.sz * 0.45) * sc * (1 - pr * 0.5), colOf(pr < 0.35 ? '#fde047' : '#f97316', i), Math.sin(pr * Math.PI) * 0.85, true);
                }
            } else if (auraFx === 'm_bats') {
                // 6. КРЫЛЬЯ ВАМПИРА: бархатный багровый туман снизу и по бокам + холодный блеск 4 кровавых рубинов
                for (let i = 0; i < 6; i++) {
                    const a = Math.PI * 0.12 + (Math.PI * 0.76 * i) / 5 + Math.sin(t * 0.7 + i) * 0.16;
                    const rr = R * 1.02 + Math.sin(t * 1.3 + i * 2) * 3 * sc;
                    drawOrb(Math.cos(a) * rr, Math.sin(a) * rr, (11 + (i % 2) * 4) * sc, colOf('#dc2626', i), 0.16 + 0.08 * Math.sin(t * 1.6 + i), false);
                }
                const rubies = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
                rubies.forEach((a, i) => {
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 1.9 + i * 1.57), 3);
                    drawGemFlare(Math.cos(a) * (R * 1.02), Math.sin(a) * (R * 1.02), (4.5 + tw * 4.5) * sc, colOf('#ef4444', i), 0.2 + tw * 0.75, Math.PI / 4);
                });
            } else if (auraFx === 'm_halo_rays') {
                // 7. КРЫЛЬЯ СЕРАФИМА: мягкое небесное сияние за короной (12ч) + деликатные золотистые пылинки света, плывущие вверх
                const topPulse = 0.75 + 0.25 * Math.sin(t * 2.0);
                drawOrb(0, -R * 1.08, 18 * sc * topPulse, colOf('#fef08a', 0), 0.45 * topPulse, true);
                drawGemFlare(0, -R * 1.02, (8 + topPulse * 3.5) * sc, colOf('#fef08a', 0), 0.65 * topPulse, 0);
                for (let i = 0; i < 10; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.22 * m.spd) % 1;
                    const sx = (i % 2 === 0 ? 1 : -1) * (R * (0.65 + (i % 3) * 0.16)) + Math.sin(pr * 4 + m.ph) * 3 * sc;
                    const sy = R * 0.55 - pr * (R * 1.6);
                    drawOrb(sx, sy, (2.1 + m.sz * 0.35) * sc, colOf('#fef9c3', i), Math.sin(pr * Math.PI) * 0.72, true);
                }
            } else if (auraFx === 'm_abyss_ring') {
                // 8. ОКО БЕЗДНЫ: таинственная фиолетовая дымка и энергия, стягивающаяся прямо к Оку на 12 часах
                const eyePulse = 0.65 + 0.35 * Math.sin(t * 2.5);
                drawOrb(0, -R * 1.02, 13 * sc * eyePulse, colOf('#c084fc', 0), 0.58 * eyePulse, true);
                drawGemFlare(0, -R * 1.02, (7 + eyePulse * 3) * sc, colOf('#e879f9', 1), 0.55 * eyePulse, 0);
                for (let i = 0; i < 10; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.28 * m.spd) % 1;
                    const a = m.ang + pr * 0.9;
                    const rr = R * (1.28 - pr * 0.32); // мягкое притяжение внутрь к Бездне
                    drawOrb(Math.cos(a) * rr, Math.sin(a) * rr, (3.2 * (1 - pr * 0.3)) * sc, colOf(i % 2 === 0 ? '#a855f7' : '#e879f9', i), Math.sin(pr * Math.PI) * 0.68, true);
                }
            } else if (auraFx === 'm_prism_gems') {
                // 9. ВИТРАЖНЫЕ ОПАЛЫ: переливающиеся радужные блики на 4 опалах (12/3/6/9 ч) и на витражных лепестках
                const opals = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
                opals.forEach((a, i) => {
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.1 + i * 1.6), 2.2);
                    const c = prismPal[(i + Math.floor(t * 0.8)) % prismPal.length];
                    drawGemFlare(Math.cos(a) * (R * 1.02), Math.sin(a) * (R * 1.02), (5 + tw * 5) * sc, isCustomColor && !isPrism ? color : c, 0.28 + tw * 0.72, t * 0.25);
                });
                for (let i = 0; i < 6; i++) {
                    const m = motes[i];
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.8 + m.ph), 3);
                    const c = prismPal[(i + 2) % prismPal.length];
                    drawOrb(Math.cos(m.ang) * (R * 0.98), Math.sin(m.ang) * (R * 0.98), (3.2 + tw * 2) * sc, isCustomColor && !isPrism ? color : c, tw * 0.52, true);
                }
            } else if (auraFx === 'm_foxfire') {
                // 10. МАСКА КИЦУНЭ: воздушные спектральные язычки синего лисьего пламени, мягко поднимающиеся от боков и низа
                for (let i = 0; i < 10; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.34 * m.spd) % 1;
                    const side = i % 2 === 0 ? 1 : -1;
                    const fx = side * (R * (0.86 + Math.sin(m.ph) * 0.16)) + Math.sin(pr * 6 + m.ph) * 4.5 * sc;
                    const fy = R * 0.78 - pr * (R * 1.72);
                    const rad = (5.5 * Math.sin(pr * Math.PI) + 1.5) * sc;
                    drawOrb(fx, fy, rad, colOf(i % 2 === 0 ? '#38bdf8' : '#818cf8', i), Math.sin(pr * Math.PI) * 0.65, true);
                }
                // Мягкий огонёк у маски Кицунэ на 12 ч
                const mp = 0.5 + 0.5 * Math.sin(t * 2.2);
                drawOrb(0, -R * 0.98, (6 + mp * 3) * sc, colOf('#7dd3fc', 0), 0.25 + mp * 0.28, false);
            } else if (auraFx === 'm_spores') {
                // 11. СПОРЫ ПОДЗЕМЬЯ: мягкое биолюминесцентное боке (голубые и лиловые споры), лениво всплывающее от грибов
                for (let i = 0; i < 12; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.18 * m.spd) % 1;
                    const a = m.ang + Math.sin(t * 0.9 + m.ph) * 0.18;
                    const rr = R * 0.92 + pr * 13 * sc;
                    const col = colOf(i % 2 === 0 ? '#67e8f9' : '#e879f9', i);
                    drawOrb(Math.cos(a) * rr, Math.sin(a) * rr - pr * 4 * sc, (2.6 + (i % 3) * 1.1) * sc, col, Math.sin(pr * Math.PI) * 0.72, true);
                }
            } else if (auraFx === 'm_synth_arc') {
                // 12. ХРОМИРОВАННЫЙ СИНТВЕЙВ: анаморфные 80s блики прямо на хромовых бликах рамки + неоновый закат наверху!
                drawOrb(0, -R * 1.04, 15 * sc, colOf('#f43f5e', 0), 0.34 + 0.16 * Math.sin(t * 2.3), false);
                const glints = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.22, Math.PI * 0.78];
                glints.forEach((a, i) => {
                    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 2.7 + i * 1.9), 3);
                    const c = i % 2 === 0 ? colOf('#22d3ee', 0) : colOf('#f472b6', 1);
                    drawGemFlare(Math.cos(a) * (R * 1.01), Math.sin(a) * (R * 1.01), (5.5 + tw * 6) * sc, c, 0.22 + tw * 0.78, 0);
                });
            } else if (auraFx === 'm_hourglass') {
                // 13. ПЕСКИ ВРЕМЕНИ: мерцающие песчинки в песочных часах наверху (12ч) + шёлковая пыль времени по дуге
                const hp = 0.6 + 0.4 * Math.sin(t * 2.2);
                drawOrb(0, -R * 1.02, 10 * sc * hp, colOf('#38bdf8', 0), 0.42 * hp, true);
                for (let s = 0; s < 5; s++) {
                    const pr = (s / 5 + t * 0.45) % 1;
                    drawOrb(Math.sin(s * 3 + t) * 1.6 * sc, -R * 1.12 + pr * 10 * sc, 1.8 * sc, colOf('#fde047', s), Math.sin(pr * Math.PI) * 0.85, true);
                }
                for (let k = 0; k < 10; k++) {
                    const a = -0.7 + ((t * 0.55 + k * 0.14) % 2.8);
                    const fade = Math.sin(((a + 0.7) / 2.8) * Math.PI);
                    const rr = R * 1.03 + Math.sin(a * 4) * 2.5 * sc;
                    drawOrb(Math.cos(a) * rr, Math.sin(a) * rr, (2.8 * fade + 0.5) * sc, colOf(k % 2 === 0 ? '#7dd3fc' : '#fde047', k), fade * 0.68, true);
                }
            } else if (auraFx === 'm_phoenix') {
                // 14. КРЫЛЬЯ ФЕНИКСА: жаркое солнечное сияние у головы феникса + золотые искры-перья, взлетающие с крыльев вверх
                const fp = 0.65 + 0.35 * Math.sin(t * 2.6);
                drawOrb(0, -R * 1.05, 14 * sc * fp, colOf('#fbbf24', 0), 0.48 * fp, true);
                for (let i = 0; i < 12; i++) {
                    const m = motes[i];
                    const pr = (m.off + t * 0.36 * m.spd) % 1;
                    const side = i % 2 === 0 ? 1 : -1;
                    const px = side * (R * (0.88 + pr * 0.2)) + Math.sin(pr * 4 + m.ph) * 3 * sc;
                    const py = R * 0.55 - pr * (R * 1.75);
                    drawOrb(px, py, (2.6 + (1 - pr) * 2.4) * sc, colOf(pr < 0.4 ? '#fef08a' : '#f97316', i), Math.sin(pr * Math.PI) * 0.82, true);
                }
            }

            ctx.restore();
        };
        BIND_CANVAS_LIFECYCLE(canvas, stageEl, syncSize, drawFrame);
    }

    function RESOLVE_MYTHIC_GLOW(frObj, pp) {
        const pref = (pp && pp.equipped && pp.equipped.mythicGlow) || 'auto';
        if (pref === 'prism') return { isPrism: true, isCustom: false, color: frObj.glow || '#ff4d8d' };
        if (pref && pref !== 'auto' && /^#[0-9a-f]{6}$/i.test(pref)) return { isPrism: false, isCustom: true, color: pref };
        return { isPrism: frObj.auraFx === 'm_prism_gems', isCustom: false, color: frObj.glow || '#fbbf24' };
    }

    function APPLY_BANNER_DECOR(el, pp, enableFx = true) {
        if (!el || !pp) return;
        Array.from(el.classList).forEach(cl => { if (cl.startsWith('pp-bn-')) el.classList.remove(cl); });
        el.querySelectorAll(':scope > .pp-bn-svg, :scope > .pp-fx-canvas').forEach(s => { if (s._ppCleanup) s._ppCleanup(); s.remove(); });
        el.classList.add('pp-bn-base');

        if (pp.equipped.banner === 'bn_custom' && pp.equipped.customBannerImg) {
            el.classList.add('pp-bn-art');
            el.style.background = `linear-gradient(90deg, rgba(14,12,11,0.86) 0%, rgba(14,12,11,0.48) 55%, rgba(14,12,11,0.22) 100%), url("${pp.equipped.customBannerImg}") center/cover no-repeat`;
            return;
        }
        const b = COSMETIC_MAP[pp.equipped.banner] || COSMETIC_MAP.bn_default;
        if (b.img) {
            el.classList.add('pp-bn-art');
            if (b.rarity === 'mythic') el.classList.add('pp-bn-mythic-live');
            el.style.background = `linear-gradient(90deg, rgba(12,11,14,0.84) 0%, rgba(12,11,14,0.5) 48%, rgba(12,11,14,0.14) 100%), url("${b.img}") center right / cover no-repeat`;
            if (enableFx && b.fx) MOUNT_BANNER_CANVAS_FX(el, b.fx, b.rarity, 1);
            return;
        }
        el.style.background = '';
        el.classList.add(b.cls || 'pp-bn-default');
        const svgArt = BANNER_SVG_ARTS[b.id];
        if (svgArt) el.insertAdjacentHTML('afterbegin', svgArt);
    }

    function BUILD_FRAME_ART_OVERLAY_HTML(frObj, pp) {
        if (!frObj || !frObj.img) return '';
        if (frObj.rarity === 'mythic') {
            const mg = RESOLVE_MYTHIC_GLOW(frObj, pp);
            const fxKey = frObj.auraFx || 'm_constell';
            const sheenCls = MYTHIC_SHEEN_MAP[fxKey] || 'sh-gold';
            const backHtml = `<span class="pp-fr-backglow ${mg.isPrism ? 'is-prism' : ''}" style="--pp-mg:${HEX_RGBA(mg.color, 0.55)};"></span>`;
            const imgHtml = `<img src="${frObj.img}" alt="" class="pp-fr-img is-mythic" data-pp-mfx="${fxKey}" data-pp-mcol="${mg.color}" data-pp-mprism="${mg.isPrism ? '1' : '0'}" data-pp-mcustom="${mg.isCustom ? '1' : '0'}" style="--pp-mg:${HEX_RGBA(mg.color, 0.52)};" loading="lazy">`;
            const sheenHtml = `<span class="pp-fr-sheen ${sheenCls}" style="--pp-mask:url('${frObj.img}');"></span>`;
            return backHtml + imgHtml + sheenHtml;
        }
        const fg = frObj.glow || RARITY_META[frObj.rarity].color;
        return `<img src="${frObj.img}" alt="" class="pp-fr-img is-${frObj.rarity}" style="--pp-fg:${fg};" loading="lazy">`;
    }

    function ACTIVATE_MYTHIC_FRAME_CANVAS_IN(rootEl) {
        if (!rootEl) return;
        rootEl.querySelectorAll('.pp-fr-img[data-pp-mfx]').forEach(img => {
            const stage = img.parentElement;
            if (!stage || !stage.classList.contains('pp-av-stage')) return;
            MOUNT_MYTHIC_FRAME_CANVAS(
                stage,
                img.getAttribute('data-pp-mfx'),
                img.getAttribute('data-pp-mcol'),
                img.getAttribute('data-pp-mprism') === '1',
                img.getAttribute('data-pp-mcustom') === '1'
            );
        });
    }

    function APPLY_AVATAR_FRAME(avEl, pp, withOrnament = true, lazyCanvas = false) {
        if (!avEl || !pp) return;
        const frObj = COSMETIC_MAP[pp.equipped.frame] || COSMETIC_MAP.fr_default;
        Array.from(avEl.classList).forEach(cl => { if (cl.startsWith('pp-fr-')) avEl.classList.remove(cl); });

        if (frObj.img) {
            avEl.classList.add('pp-fr-art-host');
            const mgCol = frObj.rarity === 'mythic' ? RESOLVE_MYTHIC_GLOW(frObj, pp).color : (frObj.glow || RARITY_META[frObj.rarity].color);
            avEl.style.borderColor = mgCol;
            if (!withOrnament) return;
            const parent = avEl.parentElement;
            if (!parent) return;
            let stage = parent.classList.contains('pp-av-stage') ? parent : null;
            if (!stage) {
                stage = document.createElement('span');
                stage.className = 'pp-av-stage';
                parent.insertBefore(stage, avEl);
                stage.appendChild(avEl);
            }
            stage.querySelectorAll(':scope > .pp-fr-svg, :scope > .pp-fr-img, :scope > .pp-fr-canvas, :scope > .pp-fr-sheen, :scope > .pp-fr-backglow').forEach(s => { if (s._ppCleanup) s._ppCleanup(); s.remove(); });
            stage.insertAdjacentHTML('beforeend', BUILD_FRAME_ART_OVERLAY_HTML(frObj, pp));
            if (frObj.rarity === 'mythic' && !lazyCanvas) {
                const mg = RESOLVE_MYTHIC_GLOW(frObj, pp);
                MOUNT_MYTHIC_FRAME_CANVAS(stage, frObj.auraFx || 'm_constell', mg.color, mg.isPrism, mg.isCustom);
            }
            return;
        }

        avEl.classList.add(frObj.cls || 'pp-fr-default');
        if (!withOrnament) return;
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
            stage.querySelectorAll(':scope > .pp-fr-svg, :scope > .pp-fr-img, :scope > .pp-fr-canvas, :scope > .pp-fr-sheen, :scope > .pp-fr-backglow').forEach(s => { if (s._ppCleanup) s._ppCleanup(); s.remove(); });
            if (svg) stage.insertAdjacentHTML('beforeend', svg);
        }
    }

    function GET_CHAT_STYLE(pp) { return COSMETIC_MAP[pp.equipped.chat] || COSMETIC_MAP.ch_default; }
    function GET_TITLE_OBJ(pp)  { return COSMETIC_MAP[pp.equipped.title] || COSMETIC_MAP.tt_wanderer; }

    function BUILD_DESIGNER_TITLE_HTML(ttObj, lvNum, compact = false) {
        const t = ttObj || COSMETIC_MAP.tt_wanderer;
        const cls = t.cls || 'pp-tt-common';
        const lvPart = lvNum ? `<span style="opacity:0.86; font-weight:700; margin-right:2px;">Ур.${lvNum}</span>• ` : '';
        const sz = compact ? 'font-size:0.68rem; padding:1.5px 8px;' : '';
        return `<span class="pp-title-pill ${cls}" style="${sz}">${t.icon || '🏷️'} ${lvPart}${ESC(t.name)}</span>`;
    }

    // ================================================================
    // 8. ГАЧА (КИНЕМАТОГРАФИЧНЫЙ CANVAS 60FPS ПРИЗЫВ) И КЕЙСЫ ЗА ПЫЛЬ
    // ================================================================
    const FREE_WISH_POOLS = {
        daily: {
            label: 'Ежедневный призыв', sub: 'Звёздный Осколок',
            img: 'assets/gacha/wish_daily.webp', accent: '#38bdf8', glow: 'rgba(56,189,248,0.42)',
            badge: 'Ежедневно • 00:00 МСК', resetTxt: '00:00 МСК',
            weights: { common: 34, uncommon: 28, rare: 20, epic: 11, legendary: 5, mythic: 2 },
            field: 'lastDaily', keyProp: 'dayKey', remProp: 'remDay', durProp: 'durDay', xp: 15
        },
        weekly: {
            label: 'Еженедельный призыв', sub: 'Астральный Фонарь',
            img: 'assets/gacha/wish_weekly.webp', accent: '#c084fc', glow: 'rgba(192,132,252,0.46)',
            badge: 'Гарант Редкая+ • Пн МСК', resetTxt: 'Пн 00:00 МСК',
            weights: { common: 0, uncommon: 0, rare: 32, epic: 36, legendary: 23, mythic: 9 },
            field: 'lastWeekly', keyProp: 'weekKey', remProp: 'remWeek', durProp: 'durWeek', xp: 35
        },
        monthly: {
            label: 'Лунный призыв', sub: 'Корона Затмения',
            img: 'assets/gacha/wish_monthly.webp', accent: '#fbbf24', glow: 'rgba(251,191,36,0.52)',
            badge: 'Гарант Эпик+ • 1-е число', resetTxt: '1-е число МСК',
            weights: { common: 0, uncommon: 0, rare: 0, epic: 20, legendary: 52, mythic: 28 },
            field: 'lastMonthly', keyProp: 'monthKey', remProp: 'remMonth', durProp: 'durMonth', xp: 75
        }
    };
    const PAID_WISH_WEIGHTS = { common: 26, uncommon: 26, rare: 20, epic: 15, legendary: 10, mythic: 3 };
    const PAID_WISH_COST_1 = 120;
    const PAID_WISH_COST_10 = 1080;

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
                const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
                o1.type = 'sine'; o2.type = 'triangle';
                o1.frequency.setValueAtTime(160, now); o1.frequency.exponentialRampToValueAtTime(880, now + 0.85);
                o2.frequency.setValueAtTime(320, now); o2.frequency.exponentialRampToValueAtTime(1320, now + 0.85);
                g.gain.setValueAtTime(0.008, now); g.gain.linearRampToValueAtTime(0.08, now + 0.55);
                g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
                o1.connect(g); o2.connect(g); g.connect(ctx.destination);
                o1.start(now); o2.start(now); o1.stop(now + 0.98); o2.stop(now + 0.98);
            } else if (kind === 'escalate') {
                const o = ctx.createOscillator(), g = ctx.createGain();
                o.type = 'sine'; o.frequency.setValueAtTime(620, now); o.frequency.exponentialRampToValueAtTime(1240, now + 0.25);
                g.gain.setValueAtTime(0.06, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
                o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.3);
            } else {
                const notes = kind === 'mythic' ? [523, 659, 784, 988, 1318, 1568, 2093]
                    : (kind === 'legendary' ? [523, 659, 784, 1046, 1318]
                    : (kind === 'epic' ? [440, 554, 659, 880]
                    : (kind === 'rare' ? [392, 523, 659] : [330, 440])));
                notes.forEach((f, i) => {
                    const o = ctx.createOscillator(), g = ctx.createGain();
                    o.type = 'triangle'; o.frequency.setValueAtTime(f, now + i * 0.055);
                    g.gain.setValueAtTime(0.085, now + i * 0.055);
                    g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.5);
                    o.connect(g); g.connect(ctx.destination); o.start(now + i * 0.055); o.stop(now + i * 0.055 + 0.54);
                });
            }
        } catch (e) {}
    }

    function ROLL_ONE_ITEM(data, weights, filterTypes, baseXp) {
        let rarity = 'common';
        if ((data.gacha.pityMythic || 0) >= 34 && (weights.mythic || 0) > 0) {
            rarity = 'mythic';
        } else if ((data.gacha.pityLeg || 0) >= 14 && ((weights.legendary || 0) > 0 || (weights.mythic || 0) > 0)) {
            rarity = (Math.random() * 100 < Math.max(18, weights.mythic || 0)) ? 'mythic' : 'legendary';
        } else if ((data.gacha.pityEpic || 0) >= 5 && ((weights.epic || 0) > 0 || (weights.legendary || 0) > 0)) {
            rarity = (Math.random() * 100 < Math.max(15, weights.legendary || 0)) ? 'legendary' : 'epic';
        } else {
            const r = Math.random() * 100;
            let acc = 0;
            for (const k of ['mythic', 'legendary', 'epic', 'rare', 'uncommon', 'common']) {
                acc += (weights[k] || 0);
                if (r < acc) { rarity = k; break; }
            }
        }

        // Титулы полностью убраны из Гачи и Кейсов — они выдаются за Достижения!
        const typeOk = c => !c.free && c.type !== 'title' && (!filterTypes || filterTypes.includes(c.type));
        let pool = COSMETICS.filter(c => typeOk(c) && c.rarity === rarity);
        if (!pool.length) pool = COSMETICS.filter(typeOk);
        const unowned = pool.filter(c => !((data.inv[c.id] || 0) > 0));
        const pickFrom = (unowned.length && Math.random() < 0.72) ? unowned : pool;
        const drop = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        const prevCount = Number(data.inv[drop.id]) || 0;
        const isDup = prevCount > 0;
        const rm = RARITY_META[drop.rarity];

        data.gacha.totalRolls = (data.gacha.totalRolls || 0) + 1;
        if (drop.rarity === 'mythic') {
            data.gacha.pityMythic = 0; data.gacha.pityLeg = 0; data.gacha.pityEpic = 0;
        } else if (drop.rarity === 'legendary') {
            data.gacha.pityLeg = 0; data.gacha.pityEpic = 0; data.gacha.pityMythic = (data.gacha.pityMythic || 0) + 1;
        } else if (drop.rarity === 'epic') {
            data.gacha.pityEpic = 0; data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1; data.gacha.pityMythic = (data.gacha.pityMythic || 0) + 1;
        } else {
            data.gacha.pityEpic = (data.gacha.pityEpic || 0) + 1;
            data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1;
            data.gacha.pityMythic = (data.gacha.pityMythic || 0) + 1;
        }

        // Копии копятся в инвентаре (для Кузницы Слияния или ручного распыления в пыль!)
        data.inv[drop.id] = prevCount + 1;
        if (!data.unlocked.includes(drop.id)) data.unlocked.push(drop.id);
        const xpGain = (baseXp || 15) + (isDup ? rm.xpDup : 0);
        data.xp += xpGain;
        return { item: drop, isDup, copyNum: data.inv[drop.id], dustGain: 0, salvageVal: rm.dust, xpGain };
    }

    function FINALIZE_LEVEL_UNLOCKS(data, oldLv) {
        GRANT_LEVEL_REWARDS(data, oldLv);
    }

    function BUILD_DROP_THUMB_HTML(it, rm, pp) {
        if (it.type === 'banner' && it.img) {
            return `<div style="width:100%; height:62px; border-radius:8px; border:1px solid ${rm.color}; background:url('${it.img}') center/cover no-repeat; box-shadow:0 4px 12px rgba(0,0,0,0.6);"></div>`;
        }
        if (it.type === 'frame' && it.img) {
            const gCol = it.rarity === 'mythic' ? RESOLVE_MYTHIC_GLOW(it, pp).color : (it.glow || rm.color);
            return `<img src="${it.img}" alt="" style="width:68px; height:68px; object-fit:contain; filter:drop-shadow(0 0 10px ${gCol});">`;
        }
        if (it.type === 'chat' && it.img) {
            return `<div style="width:100%; height:44px; border-radius:7px; border:1px solid ${rm.color}; background:url('${it.img}') center/cover no-repeat;"></div>`;
        }
        if (it.type === 'dice') return `<div style="padding:2px 0; display:flex; justify-content:center;">${RENDER_DICE_THUMB(it, 78, false)}</div>`;
        if (it.type === 'title') return `<div style="padding:10px 0;">${BUILD_DESIGNER_TITLE_HTML(it, null)}</div>`;
        if (it.type === 'banner') return `<div class="pp-bn-base ${it.cls}" style="width:100%; height:54px; border-radius:7px; border:1px solid ${rm.color};">${BANNER_SVG_ARTS[it.id] || ''}</div>`;
        return `<div style="font-size:2.1rem; line-height:1;">${it.icon || it.badge || '✨'}</div>`;
    }

    function SHOW_WISH_CINEMATIC(drops, sourceTitle) {
        document.getElementById('pp-wish-overlay')?.remove();
        const pp = GET_PP(CUR_LOGIN());
        const bestRarity = drops.reduce((best, d) => (RARITY_ORDER[d.item.rarity] > RARITY_ORDER[best] ? d.item.rarity : best), 'common');
        const bestMeta = RARITY_META[bestRarity];
        const spMode = window._ppUi.animSpeed || 'normal';
        const isFast = spMode === 'fast';
        const isInstant = spMode === 'instant';
        const totalDurMs = isInstant ? 60 : (isFast ? 820 : 3050);

        const ov = document.createElement('div');
        ov.id = 'pp-wish-overlay';
        ov.className = 'pp-wish-overlay';
        ov.innerHTML = `
            <canvas id="pp-wish-canvas" class="pp-wish-canvas"></canvas>
            <div id="pp-wish-hud" style="position:fixed; top:18px; left:0; right:0; display:flex; justify-content:space-between; align-items:center; padding:0 22px; z-index:9; pointer-events:none;">
                <span style="font-size:0.86rem; letter-spacing:2px; text-transform:uppercase; color:var(--ui-accent,#e6c88c); text-shadow:0 2px 10px #000;">✨ ${ESC(sourceTitle)}</span>
                <button class="btn-small" style="pointer-events:auto;" onclick="PP_SKIP_WISH_ANIM()">⏭️ Пропустить</button>
            </div>
            <div id="pp-wish-reveal-slot" style="position:relative; z-index:6; width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center;"></div>
        `;
        document.body.appendChild(ov);

        const canvas = document.getElementById('pp-wish-canvas');
        const ctx = canvas ? canvas.getContext('2d') : null;
        let W = window.innerWidth, H = window.innerHeight;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        if (canvas && ctx) {
            canvas.width = Math.round(W * dpr);
            canvas.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        const warpStars = Array.from({ length: 170 }, () => {
            const ang = Math.random() * Math.PI * 2;
            const dist = 30 + Math.random() * Math.max(W, H) * 0.72;
            return { ang, dist, spd: 0.7 + Math.random() * 2.2, sz: 0.8 + Math.random() * 2.1, hue: Math.random() < 0.35 ? '#fde047' : '#e0f2fe' };
        });
        const trail = [];
        const burstSparks = [];

        const escalationCols = ['#93c5fd'];
        if (RARITY_ORDER[bestRarity] >= 4) escalationCols.push('#c084fc');
        if (RARITY_ORDER[bestRarity] >= 5) escalationCols.push('#fbbf24');
        if (RARITY_ORDER[bestRarity] >= 6) escalationCols.push('#ff4d8d');

        let revealed = false;
        let escalatedStep = 0;
        let impactTriggered = false;
        const t0 = performance.now();
        PLAY_SFX('whoosh');

        const hexToRgba = (hex, a) => {
            const h = String(hex || '#ffffff').replace('#', '');
            const r = parseInt(h.slice(0, 2), 16) || 255;
            const g = parseInt(h.slice(2, 4), 16) || 255;
            const b = parseInt(h.slice(4, 6), 16) || 255;
            return `rgba(${r},${g},${b},${a})`;
        };

        const renderRevealCards = () => {
            if (revealed) return;
            revealed = true;
            PLAY_SFX(bestRarity);
            const hud = document.getElementById('pp-wish-hud');
            if (hud) hud.style.display = 'none';

            const cardsHtml = drops.map((d, idx) => {
                const rm = RARITY_META[d.item.rarity];
                const tLbl = { banner: 'Баннер', frame: 'Рамка', chat: 'Стиль чата', dice: 'Кубики', title: 'Титул' }[d.item.type] || 'Награда';
                const delay = isFast ? idx * 35 : idx * 90;
                const setInfo = d.item.set && COLLECTION_MAP[d.item.set] ? COLLECTION_MAP[d.item.set] : null;
                return `
                    <div class="pp-wish-drop-card" style="animation-delay:${delay}ms; background:linear-gradient(180deg, ${rm.bg}, #141118); border:2px solid ${rm.color}; box-shadow:0 0 26px ${rm.glow};">
                        <div style="font-size:0.71rem; color:${rm.color}; font-weight:800; letter-spacing:0.5px;">${rm.stars} • ${rm.label}</div>
                        ${BUILD_DROP_THUMB_HTML(d.item, rm, pp)}
                        <div style="font-weight:800; font-size:0.88rem; color:#fff; line-height:1.2;">${ESC(d.item.name)}</div>
                        ${setInfo ? `<div style="font-size:0.68rem; color:${setInfo.accent}; opacity:0.92;">${setInfo.icon} ${ESC(setInfo.style)}</div>` : ''}
                        <div style="font-size:0.74rem; color:#ccc;">${tLbl} • ${d.isDup ? `<b style="color:#c084fc;">Копия ×${d.copyNum || 2} (в Кузницу)</b>` : '<b style="color:#86efac;">НОВОЕ!</b>'}</div>
                        <button class="btn-small btn-save" style="width:100%; padding:4px 6px; font-size:0.74rem; margin-top:auto;" onclick="PP_EQUIP_COSMETIC('${d.item.id}'); document.getElementById('pp-wish-overlay')?.remove();">✨ Надеть</button>
                    </div>`;
            }).join('');

            const totDust = drops.reduce((s, d) => s + (d.dustGain || 0), 0);
            const totXp = drops.reduce((s, d) => s + (d.xpGain || 0), 0);
            const slot = document.getElementById('pp-wish-reveal-slot');
            if (slot) {
                slot.innerHTML = `
                    <div style="display:flex; flex-direction:column; align-items:center; gap:12px; width:100%;">
                        <div style="text-align:center;">
                            <div style="font-size:0.86rem; color:${bestMeta.color}; font-weight:800; letter-spacing:1.5px; text-transform:uppercase; text-shadow:0 0 14px ${bestMeta.glow};">${bestMeta.stars} • ${ESC(sourceTitle)}</div>
                            <h2 style="margin:4px 0 0 0; border:none; padding:0; color:#fff; font-size:1.38rem; text-shadow:0 2px 12px #000;">✨ Получено наград: ${drops.length} <small style="color:#86efac; font-size:0.85rem;">(+${totXp} XP${totDust ? `, +${totDust} ✨ пыли` : ''})</small></h2>
                        </div>
                        <div class="pp-wish-card-grid">${cardsHtml}</div>
                        <button class="btn-save" style="padding:10px 28px; font-size:0.96rem;" onclick="document.getElementById('pp-wish-overlay')?.remove(); RENDER_LOBBY_HTML();">✅ Забрать в коллекцию</button>
                    </div>`;
                if (typeof window.DICE_ACTIVATE_FX_IN === 'function') window.DICE_ACTIVATE_FX_IN(slot);
            }
        };

        window.PP_SKIP_WISH_ANIM = renderRevealCards;

        const drawFrame = (now) => {
            if (!ov.isConnected || !ctx) return;
            const elapsed = now - t0;
            const p = Math.min(1.5, elapsed / totalDurMs);
            const cx = W / 2, cy = H / 2;

            const bg = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.max(W, H) * 0.72);
            bg.addColorStop(0, revealed ? hexToRgba(bestMeta.beam, 0.22) : '#181138');
            bg.addColorStop(0.5, '#090714');
            bg.addColorStop(1, '#020206');
            ctx.fillStyle = bg;
            ctx.fillRect(0, 0, W, H);

            const warpFactor = revealed ? 0.35 : (1 + Math.min(p, 0.85) * 7.5);
            for (const s of warpStars) {
                s.dist += s.spd * warpFactor;
                if (s.dist > Math.max(W, H) * 0.75) s.dist = 18 + Math.random() * 90;
                const x1 = cx + Math.cos(s.ang) * s.dist;
                const y1 = cy + Math.sin(s.ang) * s.dist;
                const tailLen = revealed ? 2 : (s.spd * warpFactor * 3.8);
                const x2 = cx + Math.cos(s.ang) * Math.max(4, s.dist - tailLen);
                const y2 = cy + Math.sin(s.ang) * Math.max(4, s.dist - tailLen);
                ctx.strokeStyle = s.hue;
                ctx.globalAlpha = Math.min(0.9, 0.25 + (s.dist / (W * 0.6)) * 0.7);
                ctx.lineWidth = s.sz;
                ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x1, y1); ctx.stroke();
            }
            ctx.globalAlpha = 1;

            const escIdx = Math.min(escalationCols.length - 1, Math.floor(Math.min(0.99, p / 0.78) * escalationCols.length));
            if (!revealed && escIdx > escalatedStep && p < 0.82) {
                escalatedStep = escIdx;
                PLAY_SFX('escalate');
            }
            const curCol = revealed ? bestMeta.beam : escalationCols[escIdx];

            if (!revealed && p < 0.85) {
                const charge = Math.min(1, p / 0.75);
                const ringR = Math.min(W, H) * (0.14 + charge * 0.08);
                ctx.save();
                ctx.translate(cx, cy);
                ctx.globalAlpha = Math.max(0, (1 - Math.max(0, (p - 0.76) / 0.09)) * 0.85);
                ctx.shadowBlur = 22; ctx.shadowColor = curCol;

                ctx.save(); ctx.rotate(elapsed * 0.0009);
                ctx.strokeStyle = curCol; ctx.lineWidth = 2.2;
                ctx.setLineDash([16, 8, 4, 8]);
                ctx.beginPath(); ctx.arc(0, 0, ringR, 0, Math.PI * 2); ctx.stroke();
                ctx.restore();

                ctx.save(); ctx.rotate(-elapsed * 0.0014);
                ctx.strokeStyle = '#fde047'; ctx.lineWidth = 1.4;
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const a = (Math.PI * 2 * k) / 6;
                    const px = Math.cos(a) * ringR * 0.68, py = Math.sin(a) * ringR * 0.68;
                    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.closePath(); ctx.stroke();

                const dR = ringR * (0.34 + Math.sin(elapsed * 0.008) * 0.03);
                ctx.fillStyle = hexToRgba(curCol, 0.25);
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const a = (Math.PI * 2 * k) / 6 - Math.PI / 2;
                    const px = Math.cos(a) * dR, py = Math.sin(a) * dR;
                    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.closePath(); ctx.fill(); ctx.stroke();
                ctx.beginPath();
                for (let k = 0; k < 3; k++) {
                    const a = (Math.PI * 2 * k) / 3 - Math.PI / 2;
                    const px = Math.cos(a) * dR * 0.72, py = Math.sin(a) * dR * 0.72;
                    if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
                }
                ctx.closePath(); ctx.stroke();
                ctx.restore(); ctx.restore();
            }

            if (!revealed && p >= 0.06 && p <= 0.84) {
                const cp = Math.min(1, (p - 0.06) / 0.76);
                const ease = 1 - Math.pow(1 - cp, 2.3);
                const sx = -W * 0.08, sy = H * 0.12;
                const mx = W * 0.62, my = H * 0.04;
                const ex = cx, ey = cy;
                const inv = 1 - ease;
                const bx = inv * inv * sx + 2 * inv * ease * mx + ease * ease * ex;
                const by = inv * inv * sy + 2 * inv * ease * my + ease * ease * ey;

                for (let k = 0; k < 5; k++) {
                    trail.push({
                        x: bx + (Math.random() - 0.5) * 14, y: by + (Math.random() - 0.5) * 14,
                        vx: (Math.random() - 0.5) * 1.6, vy: (Math.random() - 0.5) * 1.6,
                        r: 1.8 + Math.random() * 4.5, life: 1,
                        col: Math.random() < 0.25 ? '#ffffff' : curCol
                    });
                }

                for (let i = trail.length - 1; i >= 0; i--) {
                    const tp = trail[i];
                    tp.x += tp.vx; tp.y += tp.vy; tp.life -= 0.036;
                    if (tp.life <= 0) { trail.splice(i, 1); continue; }
                    ctx.save(); ctx.globalAlpha = tp.life * 0.85;
                    ctx.shadowBlur = 14; ctx.shadowColor = tp.col; ctx.fillStyle = tp.col;
                    ctx.beginPath(); ctx.arc(tp.x, tp.y, tp.r * tp.life, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                }

                ctx.save();
                const coreR = 24 + ease * 26;
                const cg = ctx.createRadialGradient(bx, by, 2, bx, by, coreR * 2.2);
                cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.32, curCol); cg.addColorStop(1, 'transparent');
                ctx.fillStyle = cg;
                ctx.beginPath(); ctx.arc(bx, by, coreR * 2.2, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }

            if (p >= 0.82 && !impactTriggered) {
                impactTriggered = true;
                for (let i = 0; i < 85; i++) {
                    const ang = Math.random() * Math.PI * 2;
                    const spd = 2.5 + Math.random() * 14;
                    burstSparks.push({
                        x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
                        r: 2 + Math.random() * 4.5, life: 1,
                        col: (i % 3 === 0) ? '#ffffff' : (bestRarity === 'mythic' && i % 3 === 1 ? '#fde047' : bestMeta.beam)
                    });
                }
            }

            if (p >= 0.82) {
                const bp = Math.min(1, (p - 0.82) / 0.38);
                ctx.save(); ctx.translate(cx, cy); ctx.rotate(elapsed * 0.0005);
                const rayAlpha = revealed ? 0.16 : (0.45 * (1 - bp * 0.5));
                const rayCount = bestRarity === 'mythic' ? 14 : 10;
                for (let i = 0; i < rayCount; i++) {
                    ctx.rotate((Math.PI * 2) / rayCount);
                    const rg = ctx.createLinearGradient(0, 0, Math.max(W, H) * 0.7, 0);
                    rg.addColorStop(0, hexToRgba(bestMeta.beam, rayAlpha)); rg.addColorStop(1, 'transparent');
                    ctx.fillStyle = rg;
                    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.max(W, H) * 0.7, -38); ctx.lineTo(Math.max(W, H) * 0.7, 38); ctx.closePath(); ctx.fill();
                }
                ctx.restore();

                if (bp < 1) {
                    const ringRad = bp * Math.max(W, H) * 0.65;
                    ctx.save();
                    ctx.strokeStyle = hexToRgba(bestMeta.beam, (1 - bp) * 0.9); ctx.lineWidth = 6 * (1 - bp) + 1;
                    ctx.beginPath(); ctx.arc(cx, cy, ringRad, 0, Math.PI * 2); ctx.stroke();
                    ctx.strokeStyle = hexToRgba('#ffffff', (1 - bp) * 0.8); ctx.lineWidth = 3 * (1 - bp);
                    ctx.beginPath(); ctx.arc(cx, cy, ringRad * 0.72, 0, Math.PI * 2); ctx.stroke();
                    if (bp < 0.45) {
                        ctx.fillStyle = `rgba(255,255,255,${(1 - bp / 0.45) * 0.85})`;
                        ctx.fillRect(0, 0, W, H);
                    }
                    ctx.restore();
                }

                for (let i = burstSparks.length - 1; i >= 0; i--) {
                    const sp = burstSparks[i];
                    sp.x += sp.vx; sp.y += sp.vy; sp.vx *= 0.96; sp.vy *= 0.96; sp.life -= 0.022;
                    if (sp.life <= 0) { burstSparks.splice(i, 1); continue; }
                    ctx.save(); ctx.globalAlpha = sp.life; ctx.shadowBlur = 12; ctx.shadowColor = sp.col; ctx.fillStyle = sp.col;
                    ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r * sp.life, 0, Math.PI * 2); ctx.fill();
                    ctx.restore();
                }
            }

            if (!revealed && p >= 0.94) renderRevealCards();
            requestAnimationFrame(drawFrame);
        };
        requestAnimationFrame(drawFrame);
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


    window.PP_WISH_DICE = function(count) {
        const key = CUR_LOGIN();
        if (!key) return;
        const n = count === 5 ? 5 : 1;
        const cost = n === 5 ? 495 : 110;
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        if (!isAdm && (data.dust || 0) < cost) {
            showMessage('✨ Недостаточно Эфирной пыли', `Для спец-призыва Кубов ×${n} нужно <b>${cost} ✨ пыли</b> (у вас ${data.dust || 0}).`);
            return;
        }
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.dust -= cost;
        const diceWeights = { common: 18, uncommon: 22, rare: 22, epic: 20, legendary: 13, mythic: 5 };
        const drops = [];
        for (let i = 0; i < n; i++) {
            const w = (n === 5 && i === 4 && !drops.some(d => RARITY_ORDER[d.item.rarity] >= 4))
                ? { common: 0, uncommon: 0, rare: 0, epic: 55, legendary: 33, mythic: 12 }
                : diceWeights;
            drops.push(ROLL_ONE_ITEM(data, w, ['dice'], 14));
        }
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);
        SAVE_MY_PP(data);
        window._ppUi.gachaLastDrops = drops;
        SHOW_WISH_CINEMATIC(drops, `Спец-призыв Кубов ×${n}`);
    };

    window.PP_WISH_DUST = function(count) {
        const key = CUR_LOGIN();
        if (!key) return;
        const n = count === 10 ? 10 : 1;
        const cost = n === 10 ? PAID_WISH_COST_10 : PAID_WISH_COST_1;
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();

        if (!isAdm && (data.dust || 0) < cost) {
            showMessage('✨ Недостаточно Эфирной пыли', `Для ×${n} призыва нужно <b>${cost} ✨ пыли</b> (у вас ${data.dust || 0}).`);
            return;
        }
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.dust -= cost;
        const drops = [];
        for (let i = 0; i < n; i++) {
            const w = (n === 10 && i === 9 && !drops.some(d => RARITY_ORDER[d.item.rarity] >= 4))
                ? { common: 0, uncommon: 0, rare: 0, epic: 55, legendary: 35, mythic: 10 }
                : PAID_WISH_WEIGHTS;
            drops.push(ROLL_ONE_ITEM(data, w, null, 12));
        }
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);
        SAVE_MY_PP(data);
        window._ppUi.gachaLastDrops = drops;
        SHOW_WISH_CINEMATIC(drops, `Астральный призыв ×${n}`);
    };

    function CLEAR_CASE_TIMERS() {
        (window._ppCaseTimers || []).forEach(tid => clearTimeout(tid));
        window._ppCaseTimers = [];
    }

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

        const spMode = window._ppUi.animSpeed || 'normal';
        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (!isAdm) data.dust -= csDef.cost;
        data.stats.casesOpened = (data.stats.casesOpened || 0) + 1;
        const dropRes = ROLL_ONE_ITEM(data, csDef.weights, csDef.filterType, 20);
        FINALIZE_LEVEL_UNLOCKS(data, oldLv);

        // Мгновенный режим (0 сек) — сразу карточка награды без рулетки!
        if (spMode === 'instant') {
            window._ppUi.caseSpinning = false;
            window._ppUi.caseLastDrop = Object.assign({ fresh: true, caseName: csDef.name }, dropRes);
            SAVE_MY_PP(data);
            PLAY_SFX(dropRes.item.rarity);
            RENDER_LOBBY_HTML();
            return;
        }

        // ВАЖНО: ставим caseSpinning = true ДО SAVE_MY_PP, чтобы облачный слушатель не прервал анимацию!
        CLEAR_CASE_TIMERS();
        window._ppUi.caseSpinning = true;
        window._ppUi.caseLastDrop = null;
        SAVE_MY_PP(data);

        const isFast = spMode === 'fast';
        const spinPool = COSMETICS.filter(c => !c.free && c.type !== 'title' && (!csDef.filterType || csDef.filterType.includes(c.type)));
        const WIN_IDX = isFast ? 10 : 34;
        const TOTAL_SLOTS = isFast ? 15 : 42;
        const durMs = isFast ? 720 : 4600;

        const reelItems = [];
        for (let i = 0; i < TOTAL_SLOTS; i++) {
            reelItems.push(i === WIN_IDX ? dropRes.item : spinPool[Math.floor(Math.random() * spinPool.length)]);
        }

        const finishCase = () => {
            if (!window._ppUi.caseSpinning) return;
            CLEAR_CASE_TIMERS();
            PLAY_SFX(dropRes.item.rarity);
            window._ppUi.caseSpinning = false;
            window._ppUi.caseLastDrop = Object.assign({ fresh: true, caseName: csDef.name }, dropRes);
            RENDER_LOBBY_HTML();
        };
        window.PP_SKIP_CASE_SPIN = finishCase;

        RENDER_LOBBY_HTML();

        const stage = document.getElementById('pp-case-reel-stage');
        if (!stage) { finishCase(); return; }

        const slotHtml = it => {
            const m = RARITY_META[it.rarity];
            let thumb = `<div style="font-size:1.55rem; line-height:1;">${it.icon || it.badge || '✨'}</div>`;
            if (it.type === 'frame' && it.img) thumb = `<img src="${it.img}" alt="" style="width:44px; height:44px; object-fit:contain;">`;
            else if (it.type === 'dice') thumb = RENDER_DICE_THUMB(it, 48, true);
            else if ((it.type === 'banner' || it.type === 'chat') && it.img) thumb = `<div style="width:112px; height:40px; border-radius:6px; background:url('${it.img}') center/cover no-repeat; border:1px solid ${m.color};"></div>`;
            return `<div class="pp-reel-slot" style="border-color:${m.color}; background:linear-gradient(180deg, ${m.bg}, #14110f);">
                ${thumb}
                <div style="font-size:0.71rem; font-weight:700; color:#fff; max-width:116px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ESC(it.name)}</div>
                <div style="font-size:0.63rem; font-weight:800; color:${m.color};">${m.label}</div>
            </div>`;
        };

        stage.innerHTML = `
            <div class="pp-reel-viewport" id="pp-reel-vp">
                <div class="pp-reel-pointer"></div>
                <button class="btn-small" style="position:absolute; top:7px; right:8px; z-index:9; padding:2px 8px; font-size:0.72rem; background:rgba(12,10,14,0.85);" onclick="PP_SKIP_CASE_SPIN()">⏭️ Пропустить</button>
                <div class="pp-reel-strip" id="pp-reel-strip">${reelItems.map(slotHtml).join('')}</div>
            </div>`;

        const vp = document.getElementById('pp-reel-vp');
        const strip = document.getElementById('pp-reel-strip');
        if (vp && strip) {
            const slotW = 140;
            const vpCenter = (vp.offsetWidth || 560) / 2;
            const jitter = Math.floor((Math.random() - 0.5) * 34);
            const targetX = -(WIN_IDX * slotW + 66 - vpCenter + jitter);
            strip.style.transform = 'translateX(0px)';

            const tickSteps = isFast
                ? [70, 180, 340, 540]
                : [110, 220, 350, 500, 680, 900, 1180, 1520, 1940, 2450, 3050, 3680, 4220];
            tickSteps.forEach(ms => {
                window._ppCaseTimers.push(setTimeout(() => { if (window._ppUi.caseSpinning) PLAY_SFX('tick'); }, ms));
            });

            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    const easeCurve = isFast ? 'cubic-bezier(0.15, 0.9, 0.25, 1)' : 'cubic-bezier(0.06, 0.88, 0.14, 1)';
                    strip.style.transition = `transform ${durMs}ms ${easeCurve}`;
                    strip.style.transform = `translateX(${targetX}px)`;
                });
            });

            window._ppCaseTimers.push(setTimeout(finishCase, durMs + 140));
        }
    };

    window.PP_CRAFT_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        if (item.type === 'title') {
            showMessage('🏆 Титул за достижение', 'Титулы больше не создаются за пыль — выполните соответствующее Достижение!');
            return;
        }
        const data = GET_PP(key);
        if ((data.inv[cosId] || 0) > 0) return;
        const cost = RARITY_META[item.rarity].craftCost;
        if ((data.dust || 0) < cost) {
            showMessage('✨ Недостаточно пыли', `Для создания «${item.name}» нужно <b>${cost} ✨ Эфирной пыли</b> (у вас ${data.dust}).`);
            return;
        }
        data.dust -= cost;
        data.inv[cosId] = (data.inv[cosId] || 0) + 1;
        if (!data.unlocked.includes(cosId)) data.unlocked.push(cosId);
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        SHOW_XP_TOAST(`✨ Создано и надето: ${item.name}!`, `Потрачено ${cost} ✨ Эфирной пыли`, RARITY_META[item.rarity].color);
        RENDER_LOBBY_HTML();
    };

    // === ⚗️ КУЗНИЦА СЛИЯНИЯ (BONGO CAT STYLE) И РАСПЫЛЕНИЕ ===
    function UNEQUIP_IF_DEPLETED(data, itemId) {
        if ((data.inv[itemId] || 0) > 0) return;
        const it = COSMETIC_MAP[itemId];
        if (!it) return;
        if (data.equipped[it.type] === itemId) {
            const defId = { banner: 'bn_default', frame: 'fr_default', chat: 'ch_default', dice: 'dc_com_stone', title: 'tt_wanderer' }[it.type];
            if (defId) data.equipped[it.type] = defId;
        }
    }

    window.PP_SET_FORGE_TIER = function(tier) {
        if (!FUSION_MAP[tier]) return;
        window._ppUi.forgeTier = tier;
        window._ppUi.forgeSlots = [];
        RENDER_LOBBY_HTML();
    };

    window.PP_FORGE_ADD_SLOT = function(cosId) {
        const key = CUR_LOGIN();
        const it = COSMETIC_MAP[cosId];
        const tier = window._ppUi.forgeTier || 'common';
        const rec = FUSION_MAP[tier];
        if (!key || !it || !rec || it.rarity !== tier || it.free || it.type === 'title') return;
        const data = GET_PP(key);
        const owned = Number(data.inv[cosId]) || 0;
        const alreadyPicked = (window._ppUi.forgeSlots || []).filter(x => x === cosId).length;
        if (alreadyPicked >= owned) return;
        if ((window._ppUi.forgeSlots || []).length >= rec.need) return;
        window._ppUi.forgeSlots.push(cosId);
        RENDER_LOBBY_HTML();
    };

    window.PP_FORGE_REMOVE_SLOT = function(idx) {
        if (!Array.isArray(window._ppUi.forgeSlots)) return;
        window._ppUi.forgeSlots.splice(idx, 1);
        RENDER_LOBBY_HTML();
    };

    window.PP_FORGE_CLEAR = function() {
        window._ppUi.forgeSlots = [];
        RENDER_LOBBY_HTML();
    };

    window.PP_FORGE_AUTOFILL = function(dupsOnly) {
        const key = CUR_LOGIN();
        const tier = window._ppUi.forgeTier || 'common';
        const rec = FUSION_MAP[tier];
        if (!key || !rec) return;
        const data = GET_PP(key);
        const slots = [];
        const items = COSMETICS.filter(c => !c.free && c.type !== 'title' && c.rarity === tier && (data.inv[c.id] || 0) > 0);
        // Сначала кладём дубликаты, потом (если dupsOnly=false) — не надетые, потом остальные
        items.sort((a, b) => {
            const eqA = data.equipped[a.type] === a.id ? 1 : 0;
            const eqB = data.equipped[b.type] === b.id ? 1 : 0;
            if (eqA !== eqB) return eqA - eqB;
            return (data.inv[b.id] || 0) - (data.inv[a.id] || 0);
        });
        for (const it of items) {
            const avail = dupsOnly ? Math.max(0, (data.inv[it.id] || 0) - 1) : (data.inv[it.id] || 0);
            for (let k = 0; k < avail && slots.length < rec.need; k++) slots.push(it.id);
        }
        window._ppUi.forgeSlots = slots;
        if (slots.length < rec.need) {
            SHOW_XP_TOAST('⚗️ Не хватает предметов', `Выбрано ${slots.length} из ${rec.need} (${dupsOnly ? 'только дубли' : 'все доступные'}).`, '#fbbf24');
        }
        RENDER_LOBBY_HTML();
    };

    window.PP_EXECUTE_FUSION = function() {
        const key = CUR_LOGIN();
        const tier = window._ppUi.forgeTier || 'common';
        const rec = FUSION_MAP[tier];
        const slots = (window._ppUi.forgeSlots || []).slice();
        if (!key || !rec || slots.length !== rec.need) return;

        const data = GET_PP(key);
        const neededCounts = {};
        for (const id of slots) {
            const it = COSMETIC_MAP[id];
            if (!it || it.rarity !== tier || it.free || it.type === 'title') return;
            neededCounts[id] = (neededCounts[id] || 0) + 1;
        }
        for (const [id, needCnt] of Object.entries(neededCounts)) {
            if ((Number(data.inv[id]) || 0) < needCnt) {
                showMessage('⚗️ Не хватает копий', 'Состав инвентаря изменился — обновите слоты Кузницы.');
                window._ppUi.forgeSlots = [];
                RENDER_LOBBY_HTML();
                return;
            }
        }

        // Проверяем: если ВСЕ принесённые в жертву предметы одного типа — гарантируем тот же тип (если он есть в целевой редкости)
        const typesSet = new Set(slots.map(id => COSMETIC_MAP[id].type));
        const lockedType = typesSet.size === 1 ? Array.from(typesSet)[0] : null;

        let pool = COSMETICS.filter(c => !c.free && c.type !== 'title' && c.rarity === rec.to && (!lockedType || c.type === lockedType));
        if (!pool.length) pool = COSMETICS.filter(c => !c.free && c.type !== 'title' && c.rarity === rec.to);
        if (!pool.length) return;

        // Списываем пожертвованные предметы
        for (const [id, needCnt] of Object.entries(neededCounts)) {
            data.inv[id] = Math.max(0, (Number(data.inv[id]) || 0) - needCnt);
            if (data.inv[id] === 0) delete data.inv[id];
            UNEQUIP_IF_DEPLETED(data, id);
        }

        // 80% приоритет на предмет, которого ещё нет в инвентаре!
        const unowned = pool.filter(c => !((data.inv[c.id] || 0) > 0));
        const pickFrom = (unowned.length && Math.random() < 0.80) ? unowned : pool;
        const forged = pickFrom[Math.floor(Math.random() * pickFrom.length)];

        const prevCnt = Number(data.inv[forged.id]) || 0;
        const isDup = prevCnt > 0;
        data.inv[forged.id] = prevCnt + 1;
        if (!data.unlocked.includes(forged.id)) data.unlocked.push(forged.id);

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.xp += rec.xp;
        data.stats.fusions = (data.stats.fusions || 0) + 1;
        if (rec.to === 'mythic') data.stats.mythicForged = (data.stats.mythicForged || 0) + 1;
        GRANT_LEVEL_REWARDS(data, oldLv);
        SAVE_MY_PP(data);

        window._ppUi.forgeSlots = [];
        window._ppUi.forgeLastResult = { item: forged, isDup, copyNum: data.inv[forged.id], xpGain: rec.xp, fresh: true, lockedType: !!lockedType };
        PLAY_SFX(forged.rarity);
        RENDER_LOBBY_HTML();
    };

    window.PP_SALVAGE_ONE = function(cosId) {
        const key = CUR_LOGIN();
        const it = COSMETIC_MAP[cosId];
        if (!key || !it || it.free || it.type === 'title') return;
        const data = GET_PP(key);
        const cur = Number(data.inv[cosId]) || 0;
        if (cur <= 0) return;
        const gain = RARITY_META[it.rarity].dust;
        data.inv[cosId] = cur - 1;
        if (data.inv[cosId] <= 0) delete data.inv[cosId];
        UNEQUIP_IF_DEPLETED(data, cosId);
        data.dust += gain;
        data.stats.salvaged = (data.stats.salvaged || 0) + 1;
        // Убираем лишний слот из Кузницы если он ссылался на этот предмет
        const slots = window._ppUi.forgeSlots || [];
        const rem = slots.filter(x => x === cosId).length - (data.inv[cosId] || 0);
        for (let k = 0; k < rem; k++) {
            const idx = slots.lastIndexOf(cosId);
            if (idx !== -1) slots.splice(idx, 1);
        }
        SAVE_MY_PP(data);
        PLAY_SFX('tick');
        SHOW_XP_TOAST(`✨ Распылено: ${it.name}`, `Получено +${gain} ✨ Эфирной пыли`, '#c084fc');
        RENDER_LOBBY_HTML();
    };

    window.PP_SALVAGE_ALL_DUPS = function() {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        let cnt = 0, dustGain = 0;
        Object.keys(data.inv || {}).forEach(id => {
            const it = COSMETIC_MAP[id];
            const have = Number(data.inv[id]) || 0;
            if (!it || it.free || it.type === 'title' || have <= 1) return;
            const extra = have - 1;
            data.inv[id] = 1;
            cnt += extra;
            dustGain += extra * RARITY_META[it.rarity].dust;
        });
        if (!cnt) {
            showMessage('✨ Дубликатов нет', 'У вас сейчас нет лишних копий (все предметы в 1 экземпляре).');
            return;
        }
        data.dust += dustGain;
        data.stats.salvaged = (data.stats.salvaged || 0) + cnt;
        window._ppUi.forgeSlots = [];
        SAVE_MY_PP(data);
        PLAY_SFX('rare');
        SHOW_XP_TOAST(`✨ Распылено дубликатов: ${cnt}`, `Получено +${dustGain} ✨ Эфирной пыли (по 1 копии каждого предмета сохранено)`, '#c084fc');
        RENDER_LOBBY_HTML();
    };

    window.PP_EQUIP_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        const data = GET_PP(key);
        const owned = item.free || (item.type === 'title' ? data.unlocked.includes(cosId) : (data.inv[cosId] || 0) > 0);
        if (!owned && !IS_BYPASS_ADMIN()) return;
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        if (!(typeof window.GET_SESSION === 'function' && window.GET_SESSION())) {
            if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
        }
    };

    window.PP_EQUIP_SET = function(setId) {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        const isAdm = IS_BYPASS_ADMIN();
        const setItems = COSMETICS.filter(c => c.set === setId);
        let equippedAny = false;
        setItems.forEach(it => {
            if (isAdm || data.unlocked.includes(it.id)) {
                if (!data.unlocked.includes(it.id)) data.unlocked.push(it.id);
                data.equipped[it.type] = it.id;
                equippedAny = true;
            }
        });
        if (!equippedAny) {
            showMessage('🔒 Сет ещё не открыт', 'Предметы этого сета выпадают в Гаче и Кейсах или создаются за Эфирную пыль.');
            return;
        }
        SAVE_MY_PP(data);
        const sObj = COLLECTION_MAP[setId];
        SHOW_XP_TOAST(`✨ Надет сет «${sObj ? sObj.name : setId}»!`, 'Баннер и рамка применены к вашему профилю', sObj ? sObj.accent : '#d2b278');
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
    // 9. ИГРОВАЯ ВИЗИТКА, 3 МИНИ-ТЕСТА D&D И ИНТЕРФЕЙС ВКЛАДОК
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
        return (lc === 'Нейтрально' && ge === 'нейтральный') ? 'Истинно нейтральный' : `${lc}-${ge}`;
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

    window.PP_SET_SUBTAB = function(tab) {
        if (!['overview', 'customize', 'forge', 'gacha', 'cases', 'achievements', 'tests', 'progress'].includes(tab)) return;
        window._ppUi.subTab = tab;
        window._ppUi.activeTest = null;
        RENDER_LOBBY_HTML();
    };

    window.PP_SET_CUST_CAT = function(cat) {
        if (!['banner', 'frame', 'sets', 'chat', 'dice', 'title'].includes(cat)) return;
        window._ppUi.custCat = cat;
        RENDER_LOBBY_HTML();
    };

    window.PP_SET_RARITY_FILTER = function(rf) {
        window._ppUi.rarityFilter = rf || 'all';
        RENDER_LOBBY_HTML();
    };

    function BUILD_SPEED_SWITCH_HTML() {
        const sp = window._ppUi.animSpeed || 'normal';
        return `
            <div style="display:inline-flex; gap:4px; align-items:center; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:3px; flex-wrap:wrap;">
                <button class="btn-small ${sp === 'normal' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.74rem;" onclick="PP_SET_ANIM_SPEED('normal')">🎬 Обычное</button>
                <button class="btn-small ${sp === 'fast' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.74rem;" onclick="PP_SET_ANIM_SPEED('fast')">⚡ Быстрое</button>
                <button class="btn-small ${sp === 'instant' ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.74rem;" onclick="PP_SET_ANIM_SPEED('instant')">⏭️ Мгновенно</button>
            </div>`;
    }

    function RARITY_CHIP_HTML(rarKey) {
        const rm = RARITY_META[rarKey] || RARITY_META.common;
        return `<span class="pp-rarity-chip"><span class="pp-rarity-dot" style="background:${rm.color};"></span>${rm.label}</span>`;
    }

    function BUILD_MYTHIC_GLOW_PICKER_HTML(pp) {
        const cur = (pp.equipped && pp.equipped.mythicGlow) || 'auto';
        const isCustomHex = /^#[0-9a-f]{6}$/i.test(cur) && !MYTHIC_GLOW_PRESETS.some(p => p.id.toLowerCase() === cur.toLowerCase());
        const pickerVal = /^#[0-9a-f]{6}$/i.test(cur) ? cur : '#d2b278';
        return `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:11px; padding:11px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; text-align:left;">
                <div>
                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.88rem;">✦ Цвет свечения Мифических рамок</b>
                    <div style="font-size:0.76rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                        Выберите родной оттенок рамки, Призму или собственный цвет свечения.
                    </div>
                </div>
                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    ${MYTHIC_GLOW_PRESETS.map(p => {
                        const on = cur.toLowerCase() === p.id.toLowerCase();
                        return `<button data-custom-bg="1" title="${ESC(p.label)}" onclick="PP_SET_MYTHIC_GLOW('${p.id}')"
                            style="width:24px; height:24px; padding:0; border-radius:50%; cursor:pointer; background:${p.swatch};
                                   border:${on ? '2px solid #fff' : '1px solid rgba(255,255,255,0.28)'};
                                   transform:${on ? 'scale(1.12)' : 'scale(1)'};"></button>`;
                    }).join('')}
                    <label title="Выбрать произвольный цвет свечения" style="display:inline-flex; align-items:center; gap:4px; background:var(--ui-panel,#221f1c); border:${isCustomHex ? '1.5px solid var(--ui-accent,#d2b278)' : '1px solid var(--ui-border,#3e372f)'}; border-radius:7px; padding:3px 7px; font-size:0.74rem; cursor:pointer; color:var(--ui-text,#ddd);">
                        🎨 Свой:
                        <input type="color" value="${pickerVal}" onchange="PP_SET_MYTHIC_GLOW(this.value)" style="width:20px; height:18px; border:none; padding:0; background:transparent; cursor:pointer;">
                    </label>
                </div>
            </div>`;
    }

    function BUILD_COLLECTIONS_GRID_HTML(pp, isAdm) {
        const rf = window._ppUi.rarityFilter || 'all';
        const sets = COLLECTIONS.filter(s => rf === 'all' || s.rarity === rf);
        return `
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(285px, 1fr)); gap:11px; text-align:left;">
                ${sets.map(s => {
                    const items = COSMETICS.filter(c => c.set === s.id);
                    const ownedCnt = items.filter(it => isAdm || pp.unlocked.includes(it.id)).length;
                    const bn = items.find(it => it.type === 'banner');
                    const frs = items.filter(it => it.type === 'frame');
                    const rm = RARITY_META[s.rarity] || RARITY_META.legendary;
                    const pct = items.length ? Math.round((ownedCnt / items.length) * 100) : 0;

                    return `
                        <div class="pp-cos-card" style="border-color:${ownedCnt === items.length ? '#4d7c58' : 'var(--ui-border-strong,#695c4c)'};">
                            <div style="position:relative; height:84px; border-radius:8px; overflow:hidden; border:1px solid var(--ui-border,#3e372f); background:${bn && bn.img ? `linear-gradient(90deg, rgba(16,14,12,0.72), rgba(16,14,12,0.18)), url('${bn.img}') center/cover no-repeat` : 'var(--ui-panel,#221f1c)'}; display:flex; align-items:center; justify-content:space-between; padding:8px 10px;">
                                <div style="display:flex; gap:6px; align-items:center; position:relative; z-index:2;">
                                    ${frs.slice(0, 3).map(fr => `<img src="${fr.img}" alt="" style="width:60px; height:60px; object-fit:contain; filter:drop-shadow(0 4px 8px rgba(0,0,0,0.75));" loading="lazy">`).join('')}
                                </div>
                                <span style="position:relative; z-index:2; align-self:flex-start;">${RARITY_CHIP_HTML(s.rarity)}</span>
                            </div>
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                <div>
                                    <div style="font-weight:700; font-size:0.88rem; color:var(--ui-text,#eee);">${s.icon} ${ESC(s.name)}</div>
                                    <div style="font-size:0.74rem; color:var(--ui-muted,#999);">${ESC(s.style)}</div>
                                </div>
                                <span style="font-size:0.76rem; font-weight:700; color:${ownedCnt === items.length ? '#86efac' : 'var(--ui-muted,#aaa)'};">${ownedCnt}/${items.length}</span>
                            </div>
                            <div style="height:5px; background:rgba(0,0,0,0.45); border-radius:4px; overflow:hidden;">
                                <div style="width:${pct}%; height:100%; background:${ownedCnt === items.length ? '#4d7c58' : 'linear-gradient(90deg, #9a7d4a, #d2b278)'};"></div>
                            </div>
                            <button class="btn-small ${ownedCnt > 0 ? 'btn-save' : ''}" style="width:100%;" onclick="PP_EQUIP_SET('${s.id}')">
                                ${ownedCnt === items.length ? '✨ Надеть весь сет' : (ownedCnt > 0 ? `✨ Надеть открытое (${ownedCnt}/${items.length})` : '🔒 Выпадает в Гаче / Кейсах')}
                            </button>
                        </div>`;
                }).join('')}
            </div>`;
    }

    function BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo) {
        const cat = window._ppUi.custCat || 'banner';
        const rf = window._ppUi.rarityFilter || 'all';
        const isAdm = IS_BYPASS_ADMIN();
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, isAdm);
        const cntOf = t => COSMETICS.filter(c => c.type === t).length;
        const cats = [
            { id: 'banner', lbl: `🖼️ Баннеры (${cntOf('banner')})` },
            { id: 'frame',  lbl: `⭕ Рамки (${cntOf('frame')})` },
            { id: 'sets',   lbl: `📚 Коллекции (${COLLECTIONS.length})` },
            { id: 'chat',   lbl: `💬 Чат (${cntOf('chat')})` },
            { id: 'dice',   lbl: `🎲 Кубики (${cntOf('dice')})` },
            { id: 'title',  lbl: `🏷️ Титулы (${cntOf('title')})` }
        ];
        const rarityBtns = [
            { id: 'all',       lbl: 'Все' },
            { id: 'mythic',    lbl: 'Мифические' },
            { id: 'legendary', lbl: 'Легендарные' },
            { id: 'epic',      lbl: 'Эпические' },
            { id: 'rare',      lbl: 'Редкие' },
            { id: 'uncommon',  lbl: 'Необычные' },
            { id: 'common',    lbl: 'Обычные' }
        ];

        const adminNote = isAdm
            ? `<div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-left:3px solid var(--ui-accent,#d2b278); border-radius:9px; padding:8px 12px; margin-bottom:10px; font-size:0.8rem; color:var(--ui-text,#ddd); text-align:left;">👑 <b style="color:var(--ui-accent,#e6c88c);">Режим Администратора:</b> вся косметика (${cntOf('banner')} баннеров, ${cntOf('frame')} рамок, ${cntOf('chat')} стилей чата, ${cntOf('dice')} кубов и ${COLLECTIONS.length} коллекций) открыта сразу.</div>`
            : '';

        const topBar = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 12px; margin-bottom:10px;">
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    ${cats.map(c => `<button class="btn-small ${cat === c.id ? 'btn-save' : ''}" onclick="PP_SET_CUST_CAT('${c.id}')">${c.lbl}</button>`).join('')}
                </div>
                <span style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:4px 10px; font-size:0.82rem; color:var(--ui-text,#ddd);">
                    ✨ Эфирная пыль: <b style="color:var(--ui-accent,#e6c88c);">${pp.dust || 0}</b>
                </span>
            </div>`;

        const filterBar = `
            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:11px; align-items:center;">
                <small style="color:var(--ui-muted,#888); margin-right:3px;">Редкость:</small>
                ${rarityBtns.map(b => {
                    const rm = RARITY_META[b.id];
                    const on = rf === b.id;
                    const dot = rm ? `<span class="pp-rarity-dot" style="background:${rm.color}; margin-right:5px;"></span>` : '';
                    return `<button class="btn-small ${on ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.75rem; display:inline-flex; align-items:center;" onclick="PP_SET_RARITY_FILTER('${b.id}')">${dot}${b.lbl}</button>`;
                }).join('')}
            </div>`;

        if (cat === 'sets') {
            return `${adminNote}${topBar}${filterBar}${BUILD_COLLECTIONS_GRID_HTML(pp, isAdm)}`;
        }

        const items = COSMETICS
            .filter(c => c.type === cat && (rf === 'all' || c.rarity === rf))
            .sort((a, b) => (RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]));

        const customBannerRow = (cat === 'banner') ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border-strong,#695c4c); border-radius:10px; padding:10px 14px; margin-bottom:12px; text-align:left;">
                <div>
                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.88rem;">📷 Свой кастомный баннер (с 5-го уровня профиля)</b><br>
                    <small style="color:var(--ui-muted,#aaa);">Загрузите любую картинку с компьютера в шапку вашего профиля.</small>
                </div>
                <button class="btn-small ${lim.customBanner ? 'btn-save' : ''}" onclick="PP_UPLOAD_CUSTOM_BANNER()">${lim.customBanner ? '📷 Загрузить баннер' : '🔒 С 5 ур.'}</button>
            </div>` : '';

        const mythicGlowBar = (cat === 'frame') ? BUILD_MYTHIC_GLOW_PICKER_HTML(pp) : '';

        const cards = items.map(it => {
            const owned = isAdm || it.free || (it.type === 'title' ? pp.unlocked.includes(it.id) : (Number(pp.inv[it.id]) || 0) > 0);
            const eq = pp.equipped[it.type] === it.id;
            const rm = RARITY_META[it.rarity];
            const setInfo = it.set && COLLECTION_MAP[it.set] ? COLLECTION_MAP[it.set] : null;

            let preview = '';
            if (it.type === 'banner') {
                if (it.img) {
                    preview = `<div class="pp-bn-base pp-bn-art" style="height:82px; border-radius:8px; border:1px solid var(--ui-border,#3e372f); background:linear-gradient(90deg, rgba(16,14,12,0.55), rgba(16,14,12,0.1)), url('${it.img}') center right/cover no-repeat; display:flex; align-items:flex-end; justify-content:space-between; padding:6px 8px;">
                        <span style="font-size:0.68rem; background:rgba(16,14,12,0.78); padding:2px 7px; border-radius:6px; color:var(--ui-text,#e5e0d7); position:relative; z-index:3;">${it.fx ? '✨ 60fps FX' : (it.icon || '🖼️')}</span>
                    </div>`;
                } else {
                    preview = `<div class="pp-bn-base ${it.cls}" style="height:74px; border-radius:8px; border:1px solid var(--ui-border,#3e372f); display:flex; align-items:flex-end; padding:6px 8px;">
                        ${BANNER_SVG_ARTS[it.id] || ''}
                        <span style="font-size:0.7rem; background:rgba(0,0,0,0.62); padding:2px 7px; border-radius:6px; color:#eee; position:relative; z-index:2;">${it.icon || '🖼️'}</span>
                    </div>`;
                }
            } else if (it.type === 'frame') {
                if (it.img) {
                    preview = `<div style="display:flex; justify-content:center; padding:16px 0; background:var(--ui-panel,#221f1c); border-radius:8px; border:1px solid var(--ui-border,#3e372f);">
                        <span class="pp-av-stage">
                            <div class="pp-fr-art-host" style="width:62px; height:62px; border-radius:50%; background:radial-gradient(circle, #2a2420, #12100f); display:flex; align-items:center; justify-content:center; font-size:1.45rem;">${it.icon || '👤'}</div>
                            ${BUILD_FRAME_ART_OVERLAY_HTML(it, pp)}
                        </span>
                    </div>`;
                } else {
                    preview = `<div style="display:flex; justify-content:center; padding:12px 0; background:var(--ui-panel,#221f1c); border-radius:8px; border:1px solid var(--ui-border,#3e372f);">
                        <span class="pp-av-stage">
                            <div class="${it.cls}" style="width:58px; height:58px; border-radius:50%; background:var(--ui-panel2,#161412); display:flex; align-items:center; justify-content:center; font-size:1.45rem;">${it.icon || '👤'}</div>
                            ${FRAME_SVG_ORNAMENTS[it.id] || ''}
                        </span>
                    </div>`;
                }
            } else if (it.type === 'chat') {
                if (it.img) {
                    preview = `<div class="pp-ch-art" style="height:68px; border-radius:8px; border-color:var(--ui-border,#3e372f) !important; background:linear-gradient(90deg, rgba(16,14,12,0.82) 0%, rgba(16,14,12,0.48) 54%, rgba(16,14,12,0.16) 100%), url('${it.img}') center right / cover no-repeat; padding:8px 10px; display:flex; flex-direction:column; justify-content:space-between;">
                        <div style="font-weight:700; font-size:0.78rem; color:var(--ui-accent,#e6c88c); text-shadow:0 1px 4px #000;">${it.badge ? it.badge + ' ' : ''}Герой Таверны</div>
                        <div style="color:#f3efe8; font-size:0.76rem; text-shadow:0 1px 4px #000;">Бросаем кубики на удачу!</div>
                    </div>`;
                } else {
                    preview = `<div class="${it.cls !== 'pp-ch-default' ? it.cls : ''}" style="padding:9px 10px; border-radius:8px; font-size:0.79rem; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f);">
                        <div style="font-weight:700; color:var(--ui-accent,#e6c88c);">${it.badge ? it.badge + ' ' : ''}Герой Таверны</div>
                        <div style="color:var(--ui-text,#e5e0d7); margin-top:2px;">Бросаем на инициативу!</div>
                    </div>`;
                }
            } else if (it.type === 'dice') {
                const showD = RENDER_DICE_THUMB(it, 118, false);
                preview = `<div class="dfx4-card-stage" style="--dfx-accent:var(--ui-border-strong,#695c4c);" title="Нажмите, чтобы открыть анимированный осмотр облика и 3D-тест" onclick="PP_INSPECT_DICE_SKIN('${it.id}')">
                    ${showD}
                    <button class="btn-small dfx4-test-btn" onclick="event.stopPropagation(); PP_INSPECT_DICE_SKIN('${it.id}');">👁️ Осмотр</button>
                </div>`;
            } else {
                preview = `<div style="padding:14px 8px; text-align:center; background:var(--ui-panel,#221f1c); border-radius:8px; border:1px solid var(--ui-border,#3e372f);">
                    ${BUILD_DESIGNER_TITLE_HTML(it, null, false)}
                </div>`;
            }

            const copyCnt = (it.type !== 'title' && !it.free) ? (Number(pp.inv[it.id]) || 0) : 0;
            const copyBadge = copyCnt > 1 ? `<span style="position:absolute; top:8px; left:8px; z-index:6; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); color:var(--ui-accent,#e6c88c); font-size:0.68rem; font-weight:800; padding:1px 6px; border-radius:6px;">×${copyCnt}</span>` : '';

            let actionBtn = '';
            if (eq) {
                actionBtn = `<button class="btn-small" disabled style="width:100%; opacity:0.75;">✅ Надето</button>`;
            } else if (owned) {
                actionBtn = `<button class="btn-small btn-save" style="width:100%;" onclick="PP_EQUIP_COSMETIC('${it.id}')">✨ Надеть</button>`;
            } else if (it.type === 'title') {
                const ach = ACH_BY_TITLE[it.id];
                actionBtn = `<button class="btn-small" style="width:100%;" onclick="PP_SET_SUBTAB('achievements')">🏆 К достижениям →</button>
                    <small style="color:var(--ui-muted,#888); font-size:0.7rem !important; text-align:center;">${ach ? `Достижение «${ESC(ach.name)}»` : 'Выдаётся за достижения'}</small>`;
            } else {
                const unlockHint = it.unlockLv ? `Ур. ${it.unlockLv} • ` : '';
                actionBtn = `<button class="btn-small" style="width:100%;" onclick="PP_CRAFT_COSMETIC('${it.id}')">✨ Создать (${rm.craftCost} пыли)</button>
                    <small style="color:var(--ui-muted,#888); font-size:0.7rem !important; text-align:center;">${unlockHint}Гача • Кейсы • Кузница</small>`;
            }

            const subLine = setInfo ? `${setInfo.icon} ${ESC(setInfo.style)}` : '';

            return `
                <div class="pp-cos-card ${eq ? 'is-equipped' : ''} ${it.rarity === 'mythic' ? 'is-mythic-card' : ''} ${!owned ? 'is-locked' : ''}">
                    ${copyBadge}${preview}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <b style="font-size:0.84rem; line-height:1.25; color:var(--ui-text,#eee);">${ESC(it.name)}</b>
                        ${RARITY_CHIP_HTML(it.rarity)}
                    </div>
                    ${subLine ? `<div style="font-size:0.72rem; color:var(--ui-muted,#999); margin-top:-4px;">${subLine}</div>` : ''}
                    <div style="margin-top:auto; display:flex; flex-direction:column; gap:3px;">${actionBtn}</div>
                </div>`;
        }).join('');

        return `
            ${adminNote}
            ${topBar}
            ${filterBar}
            ${customBannerRow}
            ${mythicGlowBar}
            <div class="pp-card-grid">${cards || '<div style="grid-column:1/-1; text-align:center; padding:24px; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:10px;">В этой редкости пока нет предметов выбранной категории.</div>'}</div>`;
    }

    function BUILD_FORGE_TAB_HTML(pp) {
        const tier = FUSION_MAP[window._ppUi.forgeTier] ? window._ppUi.forgeTier : 'common';
        const rec = FUSION_MAP[tier];
        const fromRm = RARITY_META[rec.from];
        const toRm = RARITY_META[rec.to];
        const slots = Array.isArray(window._ppUi.forgeSlots) ? window._ppUi.forgeSlots : [];

        let dupCnt = 0, dupDust = 0;
        Object.entries(pp.inv || {}).forEach(([id, cnt]) => {
            const it = COSMETIC_MAP[id];
            const n = Number(cnt) || 0;
            if (it && !it.free && it.type !== 'title' && n > 1) {
                dupCnt += (n - 1);
                dupDust += (n - 1) * RARITY_META[it.rarity].dust;
            }
        });

        const res = window._ppUi.forgeLastResult;
        const resultBanner = res ? (() => {
            const rm = RARITY_META[res.item.rarity];
            const typeLbl = { banner: 'Баннер профиля', frame: 'Рамка аватара', chat: 'Стиль чата', dice: 'Скин кубиков' }[res.item.type] || 'Косметика';
            res.fresh = false;
            return `
                <div class="pp-drop-reveal" style="background:var(--ui-panel2,#161412); border:1px solid #4d7c58; border-radius:11px; padding:13px 15px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; text-align:left;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:68px; flex-shrink:0; display:flex; align-items:center; justify-content:center;">${BUILD_DROP_THUMB_HTML(res.item, rm, pp)}</div>
                        <div>
                            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:0.76rem; color:var(--ui-muted,#aaa);">
                                <span>⚗️ Выковано в Кузнице</span> ${RARITY_CHIP_HTML(res.item.rarity)} <span>(${typeLbl})</span>
                            </div>
                            <div style="font-size:1.05rem; font-weight:700; color:var(--ui-accent,#e6c88c); margin:3px 0;">${ESC(res.item.name)}</div>
                            <div style="font-size:0.8rem; color:var(--ui-text,#ddd);">
                                ${res.isDup ? `Копия <b>×${res.copyNum}</b> в инвентаре • <b style="color:#86efac;">+${res.xpGain} XP</b>` : `<b style="color:#86efac;">Новый предмет в коллекции • +${res.xpGain} XP</b>`}
                            </div>
                        </div>
                    </div>
                    <button class="btn-small btn-save" onclick="PP_EQUIP_COSMETIC('${res.item.id}')">✨ Надеть сразу</button>
                </div>`;
        })() : '';

        const slotCounts = {};
        slots.forEach(id => { slotCounts[id] = (slotCounts[id] || 0) + 1; });
        const sacrificingEquipped = Object.entries(slotCounts).some(([id, used]) => {
            const it = COSMETIC_MAP[id];
            return it && pp.equipped[it.type] === id && used >= (Number(pp.inv[id]) || 0);
        });

        const typesPicked = Array.from(new Set(slots.map(id => COSMETIC_MAP[id]?.type).filter(Boolean)));
        let catGuaranteeTxt = 'Случайная категория (Баннер / Рамка / Чат / Кубики)';
        if (slots.length > 0 && typesPicked.length === 1) {
            const t = typesPicked[0];
            const hasTargetType = COSMETICS.some(c => !c.free && c.type === t && c.rarity === rec.to);
            if (hasTargetType) {
                const ruT = { banner: 'Баннер профиля', frame: 'Рамка аватара', chat: 'Стиль чата', dice: 'Скин кубиков' }[t];
                catGuaranteeTxt = `🎯 Гарантированно: ${ruT} (${toRm.label})`;
            }
        }

        const altarSlotsHtml = Array.from({ length: rec.need }, (_, i) => {
            const id = slots[i];
            if (!id || !COSMETIC_MAP[id]) {
                return `<div class="pp-forge-slot" style="color:var(--ui-muted,#777); font-size:0.75rem;" title="Нажмите на предмет ниже, чтобы положить в слот">+<br><small>${i + 1}/${rec.need}</small></div>`;
            }
            const it = COSMETIC_MAP[id];
            let thumb = `<span style="font-size:1.45rem;">${it.icon || it.badge || '✨'}</span>`;
            if (it.type === 'dice') thumb = RENDER_DICE_THUMB(it, 46, true);
            else if (it.type === 'frame' && it.img) thumb = `<img src="${it.img}" alt="" style="width:44px; height:44px; object-fit:contain;">`;
            else if ((it.type === 'banner' || it.type === 'chat') && it.img) thumb = `<div style="width:66px; height:32px; border-radius:5px; background:url('${it.img}') center/cover no-repeat; border:1px solid var(--ui-border,#3e372f);"></div>`;
            return `<div class="pp-forge-slot is-filled" title="Нажмите, чтобы убрать из алтаря" onclick="PP_FORGE_REMOVE_SLOT(${i})">
                <span style="position:absolute; top:2px; right:4px; font-size:0.65rem; color:var(--ui-muted,#aaa);">✕</span>
                ${thumb}
                <div style="font-size:0.63rem; color:var(--ui-text,#ddd); max-width:72px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ESC(it.name)}</div>
            </div>`;
        }).join('');

        const invItems = COSMETICS
            .filter(c => !c.free && c.type !== 'title' && c.rarity === tier && (Number(pp.inv[c.id]) || 0) > 0)
            .sort((a, b) => (Number(pp.inv[b.id]) || 0) - (Number(pp.inv[a.id]) || 0));

        const invGridHtml = invItems.length ? invItems.map(it => {
            const have = Number(pp.inv[it.id]) || 0;
            const used = slotCounts[it.id] || 0;
            const left = Math.max(0, have - used);
            const isEq = pp.equipped[it.type] === it.id;
            const tLbl = { banner: 'Баннер', frame: 'Рамка', chat: 'Чат', dice: 'Кубики' }[it.type] || '';
            let thumb = `<div style="height:48px; display:flex; align-items:center; justify-content:center; font-size:1.5rem; background:var(--ui-panel,#221f1c); border-radius:7px;">${it.icon || it.badge || '✨'}</div>`;
            if (it.type === 'banner' && it.img) thumb = `<div style="height:50px; border-radius:7px; background:url('${it.img}') center right/cover no-repeat; border:1px solid var(--ui-border,#3e372f);"></div>`;
            else if (it.type === 'chat' && it.img) thumb = `<div style="height:44px; border-radius:7px; background:url('${it.img}') center right/cover no-repeat; border:1px solid var(--ui-border,#3e372f);"></div>`;
            else if (it.type === 'frame' && it.img) thumb = `<div style="height:52px; display:flex; align-items:center; justify-content:center; background:var(--ui-panel,#221f1c); border-radius:7px; border:1px solid var(--ui-border,#3e372f);"><img src="${it.img}" alt="" style="width:46px; height:46px; object-fit:contain;"></div>`;
            else if (it.type === 'dice') thumb = `<div style="height:54px; display:flex; align-items:center; justify-content:center; background:var(--ui-panel,#221f1c); border-radius:7px; border:1px solid var(--ui-border,#3e372f);">${RENDER_DICE_THUMB(it, 50, true)}</div>`;
            else if (it.type === 'banner') thumb = `<div class="pp-bn-base ${it.cls}" style="height:46px; border-radius:7px; border:1px solid var(--ui-border,#3e372f);">${BANNER_SVG_ARTS[it.id] || ''}</div>`;

            return `
                <div class="pp-cos-card" style="padding:9px; gap:6px; opacity:${left > 0 ? '1' : '0.48'}; border-color:${used > 0 ? 'var(--ui-accent,#d2b278)' : 'var(--ui-border,#3e372f)'};">
                    ${thumb}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
                        <b style="font-size:0.79rem; color:var(--ui-text,#eee); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ESC(it.name)}</b>
                        <span style="font-size:0.7rem; font-weight:700; color:${have > 1 ? '#86efac' : 'var(--ui-muted,#aaa)'}; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:1px 6px; border-radius:6px;">×${have}${used ? ` (−${used})` : ''}</span>
                    </div>
                    <div style="font-size:0.7rem; color:var(--ui-muted,#999); margin-top:-3px;">${tLbl}${isEq ? ' • <span style="color:#86efac;">Надето</span>' : ''}</div>
                    <div style="display:flex; gap:5px; margin-top:auto;">
                        <button class="btn-small btn-save" style="flex:1; padding:4px 6px; font-size:0.73rem;" ${left <= 0 || slots.length >= rec.need ? 'disabled' : ''} onclick="PP_FORGE_ADD_SLOT('${it.id}')">⚗️ В алтарь</button>
                        <button class="btn-small" style="padding:4px 7px; font-size:0.73rem;" title="Распылить 1 копию в Эфирную пыль" onclick="PP_SALVAGE_ONE('${it.id}')">+${fromRm.dust} ✨</button>
                    </div>
                </div>`;
        }).join('') : `<div style="grid-column:1/-1; text-align:center; padding:24px 14px; color:var(--ui-muted,#999); background:var(--ui-panel2,#161412); border-radius:10px; border:1px dashed var(--ui-border,#3e372f);">
            У вас пока нет предметов редкости «${fromRm.label}» в инвентаре.<br>
            <small>Открывайте Гачу или Кейсы — все копии сохраняются здесь для переплавки.</small>
        </div>`;

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.84rem; color:var(--ui-text,#ddd);">
                    ✨ Эфирная пыль: <b style="color:var(--ui-accent,#e6c88c);">${pp.dust || 0}</b>
                    <small style="color:var(--ui-muted,#888); margin-left:8px;">• Переплавляйте копии и ненужные скины в более высокую редкость</small>
                </div>
                <button class="btn-small" ${dupCnt <= 0 ? 'disabled' : ''} onclick="PP_SALVAGE_ALL_DUPS()">
                    ✨ Распылить все дубли (${dupCnt} шт. → +${dupDust} ✨)
                </button>
            </div>

            ${resultBanner}

            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:12px;">
                ${FUSION_RECIPES.map(r => {
                    const fm = RARITY_META[r.from], tm = RARITY_META[r.to];
                    const on = tier === r.from;
                    const cntHave = COSMETICS.filter(c => !c.free && c.type !== 'title' && c.rarity === r.from).reduce((s, c) => s + (Number(pp.inv[c.id]) || 0), 0);
                    return `<button class="btn-small ${on ? 'btn-save' : ''}" style="padding:5px 10px; font-size:0.76rem; display:inline-flex; align-items:center; gap:5px;" onclick="PP_SET_FORGE_TIER('${r.from}')">
                        <span class="pp-rarity-dot" style="background:${fm.color};"></span>
                        <span>${r.need}× ${fm.label} →</span>
                        <span class="pp-rarity-dot" style="background:${tm.color};"></span>
                        <span>${tm.label}</span>
                        <small style="opacity:0.78;">(${cntHave})</small>
                    </button>`;
                }).join('')}
            </div>

            <div class="pp-forge-altar">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap; text-align:left;">
                    <div>
                        <b style="color:var(--ui-accent,#e6c88c); font-size:0.96rem;">⚗️ Алтарь Слияния: ${rec.need}× ${fromRm.label} → 1× ${toRm.label}</b>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:3px;">${catGuaranteeTxt} • <b style="color:#86efac;">+${rec.xp} XP</b> • 80% шанс нового предмета</div>
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        <button class="btn-small" style="font-size:0.75rem;" onclick="PP_FORGE_AUTOFILL(true)">🎲 Заполнить дублями</button>
                        <button class="btn-small" style="font-size:0.75rem;" onclick="PP_FORGE_AUTOFILL(false)">⚡ Любыми</button>
                        <button class="btn-small" style="font-size:0.75rem;" onclick="PP_FORGE_CLEAR()">🧹 Очистить</button>
                    </div>
                </div>

                <div class="pp-forge-slots-row">
                    ${altarSlotsHtml}
                    <div style="font-size:1.3rem; color:var(--ui-muted,#888); padding:0 4px;">→</div>
                    <div class="pp-forge-out">
                        <span class="pp-rarity-dot" style="width:10px; height:10px; background:${toRm.color};"></span>
                        <div style="font-size:0.72rem; font-weight:700; color:var(--ui-text,#eee);">${toRm.label}</div>
                        <div style="font-size:0.66rem; color:var(--ui-muted,#999);">+${rec.xp} XP</div>
                    </div>
                </div>

                ${sacrificingEquipped ? `<div style="font-size:0.78rem; color:var(--ui-accent,#e6c88c); background:var(--ui-panel,#221f1c); border:1px solid var(--ui-accent,#d2b278); border-radius:8px; padding:7px 11px; margin-bottom:10px;">⚠️ В алтаре последняя копия надетого предмета — после слияния слот вернётся к базовому.</div>` : ''}

                <div style="text-align:center;">
                    <button class="btn-save" style="width:100%; max-width:320px; padding:9px 16px; font-size:0.9rem;" ${slots.length !== rec.need ? 'disabled' : ''} onclick="PP_EXECUTE_FUSION()">
                        ⚗️ Слить в «${toRm.label}» (${slots.length}/${rec.need})
                    </button>
                </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; text-align:left; flex-wrap:wrap; gap:6px;">
                <b style="color:var(--ui-accent,#e6c88c); font-size:0.88rem;">🎒 Ваши предметы категории «${fromRm.label}»</b>
                <small style="color:var(--ui-muted,#888);">Распыление 1 шт. даёт +${fromRm.dust} ✨ пыли</small>
            </div>
            <div class="pp-card-grid" style="grid-template-columns:repeat(auto-fill, minmax(186px, 1fr));">${invGridHtml}</div>`;
    }

    function BUILD_ACHIEVEMENTS_TAB_HTML(pp) {
        const key = CUR_LOGIN();
        const wc = GET_USER_WORLD_COUNTS(key);
        const cat = window._ppUi.achCat || 'all';
        const isAdm = IS_BYPASS_ADMIN();

        const cats = [
            { id: 'all',     lbl: '🏆 Все' },
            { id: 'play',    lbl: '⚔️ Игровой путь' },
            { id: 'social',  lbl: '🏛️ Таверна' },
            { id: 'craft',   lbl: '⚗️ Тесты и Кузница' },
            { id: 'collect', lbl: '✨ Коллекция' }
        ];

        let readyCnt = 0, doneCnt = 0;
        const enriched = ACHIEVEMENTS.map(a => {
            const cur = Math.min(a.goal, Math.max(0, a.prog(pp, wc)));
            const claimed = !!(pp.achievements && pp.achievements[a.id]?.claimedAt);
            const ready = !claimed && cur >= a.goal;
            if (ready) readyCnt++;
            if (claimed) doneCnt++;
            return { a, cur, claimed, ready };
        });

        const list = enriched
            .filter(x => cat === 'all' || x.a.cat === cat)
            .sort((x, y) => (y.ready - x.ready) || (x.claimed - y.claimed));

        const cardsHtml = list.map(({ a, cur, claimed, ready }) => {
            const pct = Math.round((cur / Math.max(1, a.goal)) * 100);
            const tt = a.titleId ? COSMETIC_MAP[a.titleId] : null;
            return `
                <div class="pp-ach-card ${ready ? 'is-ready' : ''} ${claimed ? 'is-done' : ''}">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <div style="display:flex; align-items:center; gap:9px;">
                            <span style="font-size:1.35rem; line-height:1;">${a.icon}</span>
                            <div>
                                <div style="font-weight:700; font-size:0.89rem; color:${claimed ? '#86efac' : (ready ? 'var(--ui-accent,#e6c88c)' : 'var(--ui-text,#eee)')};">${ESC(a.name)}</div>
                                <div style="font-size:0.76rem; color:var(--ui-muted,#aaa); line-height:1.35; margin-top:2px;">${ESC(a.desc)}</div>
                            </div>
                        </div>
                        <span style="font-size:0.74rem; font-weight:700; color:${cur >= a.goal ? '#86efac' : 'var(--ui-muted,#aaa)'}; white-space:nowrap;">${cur}/${a.goal}</span>
                    </div>

                    <div style="height:5px; background:rgba(0,0,0,0.48); border-radius:4px; overflow:hidden;">
                        <div style="width:${pct}%; height:100%; background:${claimed ? '#4d7c58' : 'linear-gradient(90deg, #9a7d4a, #d2b278)'};"></div>
                    </div>

                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-top:auto;">
                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-size:0.75rem;">
                            <span style="color:#86efac; font-weight:700;">+${a.xp} XP</span>
                            <span style="color:var(--ui-accent,#d2b278); font-weight:700;">+${a.dust} ✨</span>
                            ${tt ? BUILD_DESIGNER_TITLE_HTML(tt, null, true) : ''}
                        </div>
                        ${claimed
                            ? `<span style="font-size:0.74rem; color:#86efac; font-weight:700;">✅ Получено</span>`
                            : (ready || isAdm
                                ? `<button class="btn-small btn-save" style="padding:4px 10px; font-size:0.75rem;" onclick="PP_CLAIM_ACHIEVEMENT('${a.id}')">🎁 ${ready ? 'Забрать' : 'Забрать (Адм)'}</button>`
                                : `<span style="font-size:0.72rem; color:var(--ui-muted,#777);">В процессе</span>`)}
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.85rem; color:var(--ui-text,#ddd);">
                    🏆 Выполнено достижений: <b style="color:var(--ui-accent,#e6c88c);">${doneCnt} / ${ACHIEVEMENTS.length}</b>
                    <small style="color:var(--ui-muted,#888); margin-left:6px;">• Уникальные титулы и бонусы XP открываются здесь</small>
                </div>
                ${readyCnt > 0 ? `<button class="btn-small btn-save" onclick="PP_CLAIM_ALL_ACHIEVEMENTS()">🎁 Забрать все готовые (${readyCnt})</button>` : ''}
            </div>
            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:11px;">
                ${cats.map(c => `<button class="btn-small ${cat === c.id ? 'btn-save' : ''}" style="padding:4px 10px; font-size:0.76rem;" onclick="window._ppUi.achCat='${c.id}'; RENDER_LOBBY_HTML();">${c.lbl}</button>`).join('')}
            </div>
            <div class="pp-ach-grid">${cardsHtml}</div>`;
    }

    function BUILD_GACHA_WISH_TAB_HTML(pp) {
        const msk = GET_MSK_PARTS();
        const isAdm = IS_BYPASS_ADMIN();
        const featuredMyths = COSMETICS.filter(c => c.rarity === 'mythic' && c.img && c.type === 'banner').slice(0, 5);

        const freeCards = ['daily', 'weekly', 'monthly'].map(tk => {
            const cfg = FREE_WISH_POOLS[tk];
            const ready = isAdm || (pp.gacha[cfg.field] !== msk[cfg.keyProp]);
            const remMs = msk[cfg.remProp];
            const durMs = msk[cfg.durProp] || 86400000;
            const progPct = ready ? 100 : Math.max(4, Math.min(98, Math.round((1 - remMs / durMs) * 100)));
            const chTxt = tk === 'daily' ? 'Эпик 11% • Лег. 5% • Мифик 2%'
                : (tk === 'weekly' ? 'Редк. 32% • Эпик 36% • Лег. 23% • Мифик 9%' : 'Эпик 20% • Лег. 52% • Мифик 28%');

            return `
                <div class="pp-free-wish-card ${ready ? 'is-ready' : ''}"
                     style="background:linear-gradient(180deg, rgba(18,16,14,0.52) 0%, rgba(18,16,14,0.82) 56%, rgba(16,14,12,0.96) 100%), url('${cfg.img}') center right / cover no-repeat;">
                    <div style="position:relative; z-index:2;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
                            <span style="font-size:0.69rem; font-weight:700; padding:2px 8px; border-radius:6px; background:rgba(22,20,18,0.85); border:1px solid var(--ui-border-strong,#695c4c); color:var(--ui-accent,#e6c88c);">${ESC(cfg.badge)}</span>
                            ${ready ? `<span style="font-size:0.68rem; font-weight:700; padding:2px 7px; border-radius:6px; background:#233d29; border:1px solid #4d7c58; color:#86efac;">Готово</span>` : ''}
                        </div>
                        <div style="font-weight:700; font-size:1rem; color:var(--ui-text,#fff);">${ESC(cfg.label)}</div>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#bbb); margin-top:2px;">${ESC(cfg.sub)}</div>
                    </div>

                    <div style="position:relative; z-index:2; display:flex; flex-direction:column; gap:7px;">
                        <div style="font-size:0.73rem; color:var(--ui-muted,#ccc); background:rgba(18,16,14,0.82); border:1px solid var(--ui-border,#3e372f); padding:5px 8px; border-radius:7px;">
                            ${chTxt}
                        </div>
                        ${ready
                            ? `<button class="btn-save btn-small" style="width:100%; padding:8px; font-size:0.86rem;" onclick="PP_WISH_FREE('${tk}')">🌠 ${isAdm ? 'Призвать (Админ ∞)' : 'Призвать бесплатно'}</button>`
                            : `<div style="background:rgba(18,16,14,0.86); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:7px 9px;">
                                <div style="display:flex; justify-content:space-between; font-size:0.76rem; color:var(--ui-muted,#aaa); margin-bottom:4px;">
                                    <span>⏳ До обновления</span>
                                    <b data-pp-rem="${tk}" style="color:var(--ui-accent,#e6c88c);">${FORMAT_REMAINING(remMs)}</b>
                                </div>
                                <div style="height:4px; background:rgba(255,255,255,0.1); border-radius:4px; overflow:hidden;">
                                    <div data-pp-prog="${tk}" style="width:${progPct}%; height:100%; background:var(--ui-accent,#d2b278);"></div>
                                </div>
                               </div>`}
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.82rem; display:flex; gap:12px; flex-wrap:wrap; color:var(--ui-muted,#aaa);">
                    <span>🕒 <b id="pp-msk-clock" style="color:var(--ui-text,#eee);">${msk.clockStr}</b></span>
                    <span>✨ Пыль: <b style="color:var(--ui-accent,#e6c88c);">${pp.dust || 0}</b></span>
                    <span>Эпик+: <b style="color:var(--ui-text,#eee);">${pp.gacha.pityEpic || 0}/6</b></span>
                    <span>Лег.+: <b style="color:var(--ui-text,#eee);">${pp.gacha.pityLeg || 0}/15</b></span>
                    <span>Мифик: <b style="color:var(--ui-text,#eee);">${pp.gacha.pityMythic || 0}/35</b></span>
                </div>
                ${BUILD_SPEED_SWITCH_HTML()}
            </div>

            <div class="pp-wish-banner">
                <div style="position:relative; z-index:2; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap;">
                        <div>
                            <span style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); color:var(--ui-accent,#e6c88c); font-size:0.71rem; font-weight:700; padding:2px 9px; border-radius:7px;">🌠 АСТРАЛЬНЫЙ ПРИЗЫВ</span>
                            <h3 style="margin:7px 0 4px 0; color:var(--ui-accent,#e6c88c); font-size:1.3rem;">Созвездия Хроник Притишья</h3>
                            <div style="font-size:0.83rem; color:var(--ui-text,#ddd); max-width:520px; line-height:1.42;">
                                47 баннеров, 47 рамок, 20 стилей чата и 55 арт-кубов в 32 коллекциях. Гарант: каждые <b>6</b> — Эпик, каждые <b>15</b> — Легендарка, каждые <b>35</b> — Мифик.
                            </div>
                        </div>
                        <div style="display:flex; gap:8px; flex-wrap:wrap; align-self:flex-end;">
                            <button class="btn-small" style="padding:9px 14px; font-size:0.85rem;" onclick="PP_WISH_DUST(1)">🌠 ×1 Призыв<br><small style="color:var(--ui-muted,#aaa);">${isAdm ? 'Админ: 0 ✨' : PAID_WISH_COST_1 + ' ✨ пыли'}</small></button>
                            <button class="btn-save" style="padding:9px 16px; font-size:0.85rem;" onclick="PP_WISH_DUST(10)">🌟 ×10 Призывов<br><small style="opacity:0.85;">${isAdm ? 'Админ: 0 ✨' : PAID_WISH_COST_10 + ' ✨ (−10%)'}</small></button>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${featuredMyths.map(it => `<span style="background:rgba(22,20,18,0.85); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:3px 8px; font-size:0.74rem; color:var(--ui-text,#ddd);">${it.icon || '✨'} ${ESC(it.name)}</span>`).join('')}
                    </div>
                </div>
            </div>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:13px 15px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; text-align:left;">
                <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:240px;">
                    ${RENDER_DICE_THUMB(COSMETIC_MAP.dc_myt_astral_orbit, 66, false)}
                    <div>
                        <div style="font-weight:700; font-size:0.98rem; color:var(--ui-accent,#e6c88c);">🎲 Сокровищница Мастера Костей (55 скинов)</div>
                        <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-top:3px;">Спец-крутка: выпадают только скины кубиков всех 6 редкостей. В ×5 гарантирован Эпик+.</div>
                    </div>
                </div>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                    <button class="btn-small" style="padding:8px 12px;" onclick="PP_WISH_DICE(1)">🎲 ×1 Куб<br><small style="color:var(--ui-muted,#aaa);">${isAdm ? 'Админ: 0 ✨' : '110 ✨ пыли'}</small></button>
                    <button class="btn-save" style="padding:8px 14px;" onclick="PP_WISH_DICE(5)">🎲 ×5 Кубов<br><small style="opacity:0.85;">${isAdm ? 'Админ: 0 ✨' : '495 ✨ (−10%)'}</small></button>
                </div>
            </div>

            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; text-align:left;">
                <b style="color:var(--ui-accent,#e6c88c); font-size:0.92rem;">✨ Бесплатные призывы по расписанию (МСК)</b>
                <small style="color:var(--ui-muted,#888);">Обновление по серверному времени</small>
            </div>
            <div class="pp-free-wish-grid">${freeCards}</div>`;
    }

    function BUILD_CASES_TAB_HTML(pp) {
        const isAdm = IS_BYPASS_ADMIN();
        const drop = window._ppUi.caseLastDrop;

        const dropBanner = drop ? (() => {
            const rm = RARITY_META[drop.item.rarity];
            const typeLbl = { banner: 'Баннер профиля', frame: 'Рамка аватара', chat: 'Стиль чата', dice: 'Скин кубиков', title: 'Титул' }[drop.item.type] || 'Косметика';
            drop.fresh = false;
            return `
                <div class="pp-drop-reveal" style="background:var(--ui-panel2,#161412); border:1px solid #4d7c58; border-radius:11px; padding:13px 15px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; text-align:left;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <div style="width:70px; flex-shrink:0; display:flex; align-items:center; justify-content:center;">${BUILD_DROP_THUMB_HTML(drop.item, rm, pp)}</div>
                        <div>
                            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:0.75rem; color:var(--ui-muted,#aaa);">
                                <span>${ESC(drop.caseName || 'Кейс')}</span> ${RARITY_CHIP_HTML(drop.item.rarity)} <span>(${typeLbl})</span>
                            </div>
                            <div style="font-size:1.08rem; font-weight:700; color:var(--ui-accent,#e6c88c); margin:3px 0;">${ESC(drop.item.name)}</div>
                            <div style="font-size:0.8rem; color:var(--ui-text,#ddd);">
                                ${drop.isDup ? `Копия <b>×${drop.copyNum || 2}</b> (для Кузницы или распыления за +${drop.salvageVal || rm.dust} ✨) • <b style="color:#86efac;">+${drop.xpGain} XP</b>` : `<b style="color:#86efac;">Новый предмет в коллекции • +${drop.xpGain} XP</b>`}
                            </div>
                        </div>
                    </div>
                    <button class="btn-small btn-save" onclick="PP_EQUIP_COSMETIC('${drop.item.id}')">✨ Надеть сразу</button>
                </div>`;
        })() : '';

        const inspectObj = window._ppUi.inspectCaseId ? DUST_CASES.find(x => x.id === window._ppUi.inspectCaseId) : null;
        const inspectHtml = inspectObj ? (() => {
            const pool = COSMETICS
                .filter(c => !c.free && c.type !== 'title' && (!inspectObj.filterType || inspectObj.filterType.includes(c.type)) && (inspectObj.weights[c.rarity] || 0) > 0)
                .sort((a, b) => RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity]);
            return `
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:10px; padding:12px 14px; margin-bottom:14px; text-align:left;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                        <b style="color:var(--ui-accent,#e6c88c);">🔍 Содержимое: ${ESC(inspectObj.name)} (${pool.length} предметов)</b>
                        <button class="btn-small" style="padding:2px 7px;" onclick="window._ppUi.inspectCaseId=null; RENDER_LOBBY_HTML();">✕</button>
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap; max-height:190px; overflow-y:auto;">
                        ${pool.map(it => {
                            const rm = RARITY_META[it.rarity];
                            return `<span style="display:inline-flex; align-items:center; gap:5px; font-size:0.74rem; padding:3px 8px; border-radius:7px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); color:var(--ui-text,#ddd);"><span class="pp-rarity-dot" style="background:${rm.color};"></span>${ESC(it.name)}</span>`;
                        }).join('')}
                    </div>
                </div>`;
        })() : '';

        const casesCards = DUST_CASES.map(c => {
            const canAfford = isAdm || (pp.dust || 0) >= c.cost;
            const wParts = Object.entries(c.weights).filter(([, v]) => v > 0)
                .map(([r, v]) => `<span style="display:inline-flex; align-items:center; gap:3px; margin-right:6px;"><span class="pp-rarity-dot" style="background:${RARITY_META[r].color};"></span>${RARITY_META[r].label.slice(0,4)}. ${v}%</span>`).join('');
            return `
                <div class="pp-gacha-card">
                    <div>
                        <img src="${c.img}" alt="${ESC(c.name)}" class="pp-chest-art" loading="lazy">
                        <div style="font-weight:700; font-size:0.98rem; color:var(--ui-accent,#d2b278); text-align:center;">${ESC(c.name)}</div>
                        <div style="font-size:0.8rem; color:var(--ui-muted,#aaa); margin-top:5px; line-height:1.38;">${ESC(c.desc)}</div>
                        <div style="font-size:0.72rem; color:var(--ui-text,#ccc); margin-top:8px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:6px 8px; border-radius:7px; line-height:1.5;">${wParts}</div>
                    </div>
                    <div style="display:flex; flex-direction:column; gap:5px;">
                        <button class="btn-save btn-small" style="width:100%; padding:8px; font-size:0.86rem;" ${window._ppUi.caseSpinning ? 'disabled' : ''} onclick="PP_OPEN_DUST_CASE('${c.id}')">
                            🎰 Открыть (${isAdm ? 'Админ: 0 ✨' : c.cost + ' ✨ пыли'})
                        </button>
                        <button class="btn-small" style="width:100%; font-size:0.76rem;" onclick="window._ppUi.inspectCaseId=(window._ppUi.inspectCaseId==='${c.id}'?null:'${c.id}'); RENDER_LOBBY_HTML();">
                            🔍 Что внутри?${!canAfford ? ' (не хватает пыли)' : ''}
                        </button>
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 13px; margin-bottom:12px; text-align:left;">
                <div style="font-size:0.85rem; color:var(--ui-text,#ddd);">
                    ✨ Эфирная пыль: <b style="color:var(--ui-accent,#e6c88c);">${pp.dust || 0}</b>
                    <small style="color:var(--ui-muted,#888); margin-left:6px;">• Рулетка кейсов</small>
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
            return `<div style="display:flex; align-items:center; gap:10px; padding:8px 11px; border-radius:8px; background:var(--ui-panel,#221f1c); border:1px solid ${done ? '#4d7c58' : 'var(--ui-border,#3e372f)'}; opacity:${done ? '1' : '0.82'};">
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
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-bottom:2px;">Сегодня: визит <b>${caps.visitDone ? '✅' : '—'}</b> • чат <b>${caps.chatCnt || 0}/5</b> • посты/темы <b>${caps.postCnt || 0}/2</b> • реакции <b>${caps.reactCnt || 0}/4</b></div>
                    ${sourcesHtml}
                </div>
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:11px; padding:14px; display:flex; flex-direction:column; gap:7px;">
                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.96rem;">🏆 Награды и расширение лимитов по уровням</b>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-bottom:2px;">Текущий уровень: <b style="color:#86efac;">Ур. ${lvInfo.level}</b> (${lvInfo.xp} / ${lvInfo.nextCeil} XP)</div>
                    ${milestonesHtml}
                </div>
            </div>`;
    }

    function BUILD_TESTS_TAB_HTML(pp) {
        const active = window._ppUi.activeTest;
        if (active === 'class' || active === 'align' || active === 'race') {
            const list = active === 'class' ? CLASS_QUIZ : (active === 'race' ? RACE_QUIZ : ALIGN_QUIZ);
            const titles = { class: '⚔️ Тест: Какой класс D&D тебе подходит?', align: '⚖️ Тест: Твоё мировоззрение D&D', race: '🧬 Тест: Какая раса D&D тебе близка?' };
            const step = window._ppUi.testStep || 0, q = list[step];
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
                    <div style="margin-top:14px; text-align:right;"><button class="btn-small" onclick="window._ppUi.activeTest=null; RENDER_LOBBY_HTML();">Отменить</button></div>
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
    // 10. ДЕКОРИРОВАНИЕ ПРОФИЛЯ, ЧАТА ПОЛЬЗОВАТЕЛЕЙ, ЛЕНТЫ И ХУКИ
    // ================================================================
    function BUILD_BADGES_ROW_HTML(pp, lvInfo) {
        const badges = [BUILD_DESIGNER_TITLE_HTML(GET_TITLE_OBJ(pp), lvInfo.level, false)];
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
                    ${pills ? `<div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">${pills}</div>` : `<span style="font-size:0.82rem; color:var(--ui-muted,#888);">🎭 Игровая визитка не заполнена — укажите любимые классы, роль и стиль игр!</span>`}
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
            APPLY_BANNER_DECOR(banner, pp, true);
            const avEl = banner.querySelector('img, div[style*="border-radius:50%"]');
            if (avEl) APPLY_AVATAR_FRAME(avEl, pp, true);

            const h2 = banner.querySelector('h2');
            if (h2 && !banner.querySelector('[data-pp-xp-box]')) {
                const xpBox = document.createElement('div');
                xpBox.setAttribute('data-pp-xp-box', '1');
                xpBox.style.cssText = 'margin-top:8px; position:relative; z-index:3;';
                xpBox.innerHTML = `
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:7px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>
                    <div style="max-width:430px;">
                        <div style="display:flex; justify-content:space-between; font-size:0.75rem; color:#e5dfd5; margin-bottom:3px; text-shadow:0 1px 4px rgba(0,0,0,0.85);">
                            <span>Прогресс профиля (Ур. ${lvInfo.level})</span>
                            <span>${lvInfo.xp} / ${lvInfo.nextCeil} XP • ✨ ${pp.dust || 0} пыли</span>
                        </div>
                        <div style="height:6px; background:rgba(0,0,0,0.62); border-radius:4px; overflow:hidden; border:1px solid rgba(255,255,255,0.2);">
                            <div style="width:${lvInfo.pct}%; height:100%; background:linear-gradient(90deg, #c8a66a, #fde047); transition:width 0.3s;"></div>
                        </div>
                    </div>`;
                h2.parentElement.after(xpBox);
            }
        }

        if (banner && !panel.querySelector('[data-pp-subtabs]')) {
            if (window._ppUi.subTab === 'notifs') window._ppUi.subTab = 'overview';
            const st = window._ppUi.subTab || 'overview';
            const achReady = COUNT_CLAIMABLE_ACHIEVEMENTS(key);
            const gBadge = freeGacha > 0 ? ` <span style="background:#4d7c58; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.68rem; margin-left:2px;">${freeGacha}</span>` : '';
            const aBadge = achReady > 0 ? ` <span style="background:#d97706; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.68rem; margin-left:2px;">${achReady}</span>` : '';
            const mkBtn = (id, lbl) => `<button data-custom-bg="1" class="pp-subtab-btn ${st === id ? 'is-active' : ''}" onclick="PP_SET_SUBTAB('${id}')">${lbl}</button>`;

            const subBar = document.createElement('div');
            subBar.className = 'pp-subtabs';
            subBar.setAttribute('data-pp-subtabs', '1');
            subBar.innerHTML = `
                ${mkBtn('overview',     '👤 Обзор')}
                ${mkBtn('customize',    '🎨 Облик')}
                ${mkBtn('forge',        '⚗️ Кузница')}
                ${mkBtn('gacha',        `🌠 Гача${gBadge}`)}
                ${mkBtn('cases',        '📦 Кейсы')}
                ${mkBtn('achievements', `🏆 Ачивки${aBadge}`)}
                ${mkBtn('tests',        '🧭 Тесты')}
                ${mkBtn('progress',     '⭐ Уровень')}
            `;
            banner.after(subBar);

            if (st !== 'overview') {
                let sib = subBar.nextElementSibling;
                while (sib) { sib.style.display = 'none'; sib = sib.nextElementSibling; }
                const body = document.createElement('div');
                body.setAttribute('data-pp-tab-body', '1');
                if (st === 'customize') body.innerHTML = BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo);
                else if (st === 'forge') body.innerHTML = BUILD_FORGE_TAB_HTML(pp);
                else if (st === 'gacha') body.innerHTML = BUILD_GACHA_WISH_TAB_HTML(pp);
                else if (st === 'cases') body.innerHTML = BUILD_CASES_TAB_HTML(pp);
                else if (st === 'achievements') body.innerHTML = BUILD_ACHIEVEMENTS_TAB_HTML(pp);
                else if (st === 'tests') body.innerHTML = BUILD_TESTS_TAB_HTML(pp);
                else if (st === 'progress') body.innerHTML = BUILD_PROGRESS_TAB_HTML(pp, lvInfo);
                subBar.after(body);
                ACTIVATE_MYTHIC_FRAME_CANVAS_IN(body);
                if (typeof window.DICE_ACTIVATE_FX_IN === 'function') window.DICE_ACTIVATE_FX_IN(body);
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
        const ready = COUNT_FREE_GACHA_READY(key) + COUNT_CLAIMABLE_ACHIEVEMENTS(key);
        if (profTab && ready > 0 && !profTab.querySelector('[data-pp-nav-dot]')) {
            profTab.insertAdjacentHTML('beforeend', `<span data-pp-nav-dot="1" title="Есть бесплатный призыв в Гаче!" style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#4ade80; margin-left:5px; vertical-align:middle;"></span>`);
        }
    }

    // Наблюдатель видимости строго внутри окна чата:
    // Canvas FX (фон + мифическая рамка) создаётся ТОЛЬКО для ~4-5 сообщений, реально видимых в кадре,
    // а при прокрутке за кадр холсты мгновенно уничтожаются -> 0 лагов и 100% HD-качество!
    let chatRowVisObs = null;
    let chatRowVisRoot = null;

    function UNMOUNT_CHAT_ROW_FX(msgEl) {
        if (!msgEl) return;
        msgEl.classList.remove('pp-ch-inview');
        msgEl.querySelectorAll('.pp-fx-canvas, .pp-fr-canvas').forEach(c => {
            if (c._ppCleanup) c._ppCleanup();
            c.remove();
        });
    }

    function MOUNT_CHAT_ROW_FX(msgEl) {
        if (!msgEl || !msgEl.isConnected) return;
        msgEl.classList.add('pp-ch-inview');
        const fxType = msgEl.getAttribute('data-pp-ch-fx');
        const fxRar = msgEl.getAttribute('data-pp-ch-rar');
        if (fxType && !msgEl.querySelector(':scope > .pp-fx-canvas')) {
            MOUNT_BANNER_CANVAS_FX(msgEl, fxType, fxRar || 'epic', 0.42);
        }
        const mImg = msgEl.querySelector('.pp-fr-img[data-pp-mfx]');
        if (mImg && mImg.parentElement && !mImg.parentElement.querySelector(':scope > .pp-fr-canvas')) {
            MOUNT_MYTHIC_FRAME_CANVAS(
                mImg.parentElement,
                mImg.getAttribute('data-pp-mfx'),
                mImg.getAttribute('data-pp-mcol'),
                mImg.getAttribute('data-pp-mprism') === '1',
                mImg.getAttribute('data-pp-mcustom') === '1'
            );
        }
    }

    function ENSURE_CHAT_VIS_OBSERVER() {
        const chatBox = document.getElementById('hub-chat-messages');
        if (!chatBox || typeof IntersectionObserver !== 'function') return null;
        if (chatRowVisObs && chatRowVisRoot === chatBox) return chatRowVisObs;
        if (chatRowVisObs) { try { chatRowVisObs.disconnect(); } catch (e) {} }
        chatRowVisRoot = chatBox;
        chatRowVisObs = new IntersectionObserver(entries => {
            for (let i = 0; i < entries.length; i++) {
                const ent = entries[i];
                if (ent.isIntersecting) MOUNT_CHAT_ROW_FX(ent.target);
                else UNMOUNT_CHAT_ROW_FX(ent.target);
            }
        }, { root: chatBox, rootMargin: '70px 0px' });
        return chatRowVisObs;
    }

    // Компактная 2-строчная вёрстка сообщений в чате пользователей (без перекосов и без лагов)!
    function DECORATE_CHAT_AND_FEED() {
        const visObs = ENSURE_CHAT_VIS_OBSERVER();
        document.querySelectorAll('#hub-chat-messages .hub-chat-msg').forEach(msgEl => {
            const av = msgEl.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const chStyle = GET_CHAT_STYLE(pp);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            const ttObj = GET_TITLE_OBJ(pp);
            const rmCh = RARITY_META[chStyle.rarity] || RARITY_META.common;
            const msgSig = `${chStyle.id}|${pp.equipped.frame || ''}|${pp.equipped.mythicGlow || 'auto'}|${lvInfo.level}|${ttObj.id}`;
            if (msgEl.getAttribute('data-pp-ch-built') === '1' && msgEl.getAttribute('data-pp-decor-sig') === msgSig) return;

            // Пересобираем разметку сообщения 1 раз: сверху [Аватар + Ник + Время/✕ + Титул], снизу на 100% ширины текст или карточка броска
            if (!msgEl.getAttribute('data-pp-ch-built')) {
                msgEl.setAttribute('data-pp-ch-built', '1');
                const origName = (msgEl.querySelector('b')?.textContent || lk).trim();
                const delBtnOrig = msgEl.querySelector('.hub-chat-del, button[onclick*="HUB_DELETE_CHAT_MSG"]');
                let timeEl = msgEl.querySelector('.hub-chat-time, span[style*="float:right"]');
                if (!timeEl) {
                    const smalls = Array.from(msgEl.querySelectorAll('small')).filter(s => !s.textContent.trim().startsWith('@'));
                    timeEl = smalls.length ? smalls[smalls.length - 1] : null;
                }
                const timeTxt = timeEl ? timeEl.textContent.trim() : '';

                // Если dice_fx.js уже успел превратить текст в .dfx-chat-card — бережно переносим саму карточку!
                const existingRollCard = msgEl.querySelector('.dfx-chat-card');
                const textNodeEl = msgEl.querySelector('.hub-chat-text');
                let bodyText = (!existingRollCard && textNodeEl) ? textNodeEl.textContent.trim() : '';
                if (!existingRollCard && !bodyText) {
                    const clone = msgEl.cloneNode(true);
                    clone.querySelectorAll('.hub-avatar-sm, b, span[style*="float:right"], small, button, [data-pp-chat-lv]').forEach(el => el.remove());
                    bodyText = clone.textContent.replace(/^\s*[:—–-]\s*/, '').trim();
                }

                av.style.width = '34px';
                av.style.height = '34px';
                av.style.marginRight = '0';
                av.style.float = 'none';
                av.style.flexShrink = '0';

                const badgePrefix = chStyle.badge ? `${chStyle.badge} ` : '';
                const nameCol = chStyle.img ? '#fff' : (chStyle.rarity !== 'common' ? rmCh.color : 'var(--ui-accent, #e6c88c)');

                msgEl.innerHTML = '';
                msgEl.classList.add('pp-ch-row');

                const headDiv = document.createElement('div');
                headDiv.className = 'pp-ch-head';
                headDiv.appendChild(av);

                const metaDiv = document.createElement('div');
                metaDiv.className = 'pp-ch-meta';
                metaDiv.innerHTML = `
                    <div class="pp-ch-name-row">
                        <b class="pp-ch-name" style="color:${nameCol};" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(lk)}')">${badgePrefix}${ESC(origName)}</b>
                        <span class="pp-ch-msg-right">
                            ${timeTxt ? `<span style="font-size:0.69rem; color:#c8c2b8; opacity:0.86; text-shadow:0 1px 3px #000;">${ESC(timeTxt)}</span>` : ''}
                        </span>
                    </div>
                    <div class="pp-ch-title-row" data-pp-chat-lv="1">${BUILD_DESIGNER_TITLE_HTML(ttObj, lvInfo.level, true)}</div>
                `;
                if (delBtnOrig) {
                    const rightSlot = metaDiv.querySelector('.pp-ch-msg-right');
                    if (rightSlot) rightSlot.appendChild(delBtnOrig);
                }
                headDiv.appendChild(metaDiv);
                msgEl.appendChild(headDiv);

                const textDiv = document.createElement('div');
                textDiv.className = 'pp-ch-msg-text' + (existingRollCard ? ' has-roll-card' : '');
                if (existingRollCard) textDiv.appendChild(existingRollCard);
                else textDiv.textContent = bodyText;
                msgEl.appendChild(textDiv);
            }

            // Применяем стиль чата (арт-текстуру .webp или CSS-стиль) — а Canvas FX смонтирует IntersectionObserver ТОЛЬКО в видимом окне!
            msgEl.setAttribute('data-pp-decor-sig', msgSig);
            Array.from(msgEl.classList).forEach(cl => { if (cl.startsWith('pp-ch-') && cl !== 'pp-ch-row' && cl !== 'pp-ch-art' && cl !== 'pp-ch-mythic-art' && cl !== 'pp-ch-inview') msgEl.classList.remove(cl); });
            msgEl.classList.remove('pp-ch-art', 'pp-ch-mythic-art');
            msgEl.querySelectorAll(':scope > .pp-fx-canvas').forEach(c => { if (c._ppCleanup) c._ppCleanup(); c.remove(); });

            if (chStyle.img) {
                msgEl.classList.add('pp-ch-art');
                if (chStyle.rarity === 'mythic') msgEl.classList.add('pp-ch-mythic-art');
                msgEl.style.setProperty('--pp-ch-border', rmCh.color);
                msgEl.style.setProperty('--pp-ch-glow', rmCh.glow);
                msgEl.style.background = `linear-gradient(90deg, rgba(10,9,13,0.84) 0%, rgba(10,9,13,0.56) 55%, rgba(10,9,13,0.22) 100%), url("${chStyle.img}") center right / cover no-repeat`;
                if (chStyle.fx) {
                    msgEl.setAttribute('data-pp-ch-fx', chStyle.fx);
                    msgEl.setAttribute('data-pp-ch-rar', chStyle.rarity || 'epic');
                } else {
                    msgEl.removeAttribute('data-pp-ch-fx');
                    msgEl.removeAttribute('data-pp-ch-rar');
                }
            } else {
                msgEl.style.background = '';
                msgEl.style.removeProperty('--pp-ch-border');
                msgEl.style.removeProperty('--pp-ch-glow');
                msgEl.removeAttribute('data-pp-ch-fx');
                msgEl.removeAttribute('data-pp-ch-rar');
                if (chStyle.cls && chStyle.cls !== 'pp-ch-default') msgEl.classList.add(chStyle.cls);
            }

            // Полноценная рамка аватара (арт + блик + ленивый мифический canvas строго для видимых строк)
            const curAv = msgEl.querySelector('.hub-avatar-sm');
            if (curAv) APPLY_AVATAR_FRAME(curAv, pp, true, !!visObs);

            if (visObs) {
                visObs.observe(msgEl);
                if (msgEl.classList.contains('pp-ch-inview')) MOUNT_CHAT_ROW_FX(msgEl);
            } else {
                MOUNT_CHAT_ROW_FX(msgEl);
            }
        });

        document.querySelectorAll('#hub-feed-stream .hub-feed-card').forEach(card => {
            const av = card.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            const ttObj = GET_TITLE_OBJ(pp);
            const cardSig = `${pp.equipped.frame || ''}|${pp.equipped.mythicGlow || 'auto'}|${lvInfo.level}|${ttObj.id}`;
            if (card.getAttribute('data-pp-decor-sig') === cardSig) return;
            card.setAttribute('data-pp-decor-sig', cardSig);
            if (av) APPLY_AVATAR_FRAME(av, pp, true);
            const nameB = card.querySelector('b');
            if (nameB) {
                const oldBadge = card.querySelector('[data-pp-feed-lv]');
                if (oldBadge) oldBadge.innerHTML = BUILD_DESIGNER_TITLE_HTML(ttObj, lvInfo.level, true);
                else nameB.insertAdjacentHTML('afterend', `<span data-pp-feed-lv="1" style="margin-left:6px; display:inline-block;">${BUILD_DESIGNER_TITLE_HTML(ttObj, lvInfo.level, true)}</span>`);
            }
        });
    }

    let chatObs = null;
    let decorRafId = 0;
    function SCHEDULE_DECORATE_HOME() {
        if (decorRafId) return;
        decorRafId = requestAnimationFrame(() => {
            decorRafId = 0;
            DECORATE_CHAT_AND_FEED();
        });
    }
    function ATTACH_HOME_OBSERVERS() {
        if (chatObs) { chatObs.disconnect(); chatObs = null; }
        const targets = [document.getElementById('hub-chat-messages'), document.getElementById('hub-feed-stream')].filter(Boolean);
        if (!targets.length) return;
        chatObs = new MutationObserver(() => SCHEDULE_DECORATE_HOME());
        targets.forEach(t => chatObs.observe(t, { childList: true }));
        DECORATE_CHAT_AND_FEED();
    }

    function UPDATE_MSK_TIMERS_IN_DOM() {
        const clk = document.getElementById('pp-msk-clock');
        if (!clk && !document.querySelector('[data-pp-rem]')) return;
        const msk = GET_MSK_PARTS();
        if (clk) clk.textContent = msk.clockStr;
        ['daily', 'weekly', 'monthly'].forEach(tk => {
            const cfg = FREE_WISH_POOLS[tk];
            const rem = msk[cfg.remProp];
            const el = document.querySelector(`[data-pp-rem="${tk}"]`);
            if (el) el.textContent = FORMAT_REMAINING(rem);
            const bar = document.querySelector(`[data-pp-prog="${tk}"]`);
            if (bar) {
                const dur = msk[cfg.durProp] || 86400000;
                bar.style.width = `${Math.max(4, Math.min(98, Math.round((1 - rem / dur) * 100)))}%`;
            }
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
                APPLY_BANNER_DECOR(hdr, pp, true);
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
                APPLY_BANNER_DECOR(topCard, pp, false);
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
            if (hadTxt) window.PP_ADD_XP(5, '', 'chatCnt', 5, 'chatMsgs');
        };
    }
    const _ORIG_HUB_POST_PP = window.HUB_PUBLISH_FEED_POST;
    if (typeof _ORIG_HUB_POST_PP === 'function') {
        window.HUB_PUBLISH_FEED_POST = function() {
            const hadContent = !!((document.getElementById('hub-feed-post-inp')?.value || '').trim() || (window._hubFeedDraftImgs && window._hubFeedDraftImgs.length));
            _ORIG_HUB_POST_PP();
            if (hadContent) window.PP_ADD_XP(25, 'Публикация поста в Ленте', 'postCnt', 2, 'feedPosts');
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
            window.PP_ADD_XP(30, 'Повышение уровня героя в кампании', null, null, 'lvlUps');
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
            if (after > before) window.PP_ADD_XP(20, 'Создан новый персонаж', null, null, 'heroesCreated');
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
            if (after > before) window.PP_ADD_XP(30, 'Создана новая кампания', null, null, 'roomsCreated');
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
            if (after > before) window.PP_ADD_XP(40, 'Опубликован шаблон персонажа', null, null, 'templatesShared');
            return res;
        };
    }

    const _ORIG_END_SESS_PP = window.END_SESSION_RECORD;
    if (typeof _ORIG_END_SESS_PP === 'function') {
        window.END_SESSION_RECORD = function() {
            const r = _ORIG_END_SESS_PP.apply(this, arguments);
            window.PP_ADD_XP(60, 'Завершена игровая сессия', null, null, 'sessions');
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
