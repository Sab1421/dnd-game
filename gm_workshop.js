// ================================================================
// 🏛️ ПОЛНОЦЕННАЯ МАСТЕРСКАЯ ГЕЙМ-МАСТЕРА v2.0 (gm_workshop.js)
// 3 режима сложности: 🟢 Лёгкий | 🟡 Нормальный | 🔴 Профи (Полный Конструктор)
// • Визуал: свой задний фон (с затемнением/размытием), 7 цветов, шрифты, баннеры, вводная
// • Макет: расположение колонок, размер карты, скрытие/переименование блоков, своя валюта
// • Счётчики и Очки: глобальные трекеры комнаты + индивидуальные шкалы игроков на столе
// • Свои кнопки и Макросы: броски, изменение счётчиков, события, проверки (ГМ / Игрокам)
// • Свои Ассеты: загрузка портретов NPC, фишек/объектов на карту, карт и артефактов
// • Правила и Движок: D&D 5e / BG3, криты, множитель XP, спасброски от смерти, пароли
// • Сценарий, Облачный блокнот, Генераторы и Экспорт/Импорт пресета всей системы
// ================================================================
(function INIT_GM_WORKSHOP_PRO() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_WS_PREFIX = 'dnd_gm_workshop_v2_';
    const LS_WS_OLD_PREFIX = 'dnd_gm_workshop_v1_';
    const LS_USER_ROOM_THEME_IGNORE = 'dnd_ignore_room_theme_v1';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };
    const CUR_LOGIN = () => { const u = (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null; return (u && u.login) ? String(u.login).toLowerCase().trim() : ''; };
    const IS_ADMIN_NOW = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    // ================================================================
    // 1. БАЗЫ ПРЕСЕТОВ, РЕЖИМОВ, ОФОРМЛЕНИЯ И ГЕНЕРАТОРОВ
    // ================================================================
    const TIER_META = {
        easy:   { id: 'easy',   icon: '🟢', name: 'Лёгкий',     short: 'Быстрый старт',      desc: 'Минимум настроек: название, пресет D&D 5e или BG3 и сразу в игру. Без лишних меню.' },
        normal: { id: 'normal', icon: '🟡', name: 'Нормальный', short: 'Свой мир и сюжет',   desc: 'Атмосфера, баннеры, вводная, переименование блоков, сценарий по главам, блокнот и события.' },
        pro:    { id: 'pro',    icon: '🔴', name: 'Профи',      short: 'Полный конструктор', desc: 'Абсолютный контроль: свой фон, цвета, шрифты, раскладка, счётчики/очки, свои кнопки, ассеты и правила.' }
    };

    const ROOM_BANNERS = [
        { id: 'none',    label: 'Стандарт',        accent: '#d2b278', bg: 'linear-gradient(135deg, #25201b 0%, #161412 100%)' },
        { id: 'tavern',  label: '🍺 Таверна',       accent: '#e0a958', bg: 'radial-gradient(circle at 80% 25%, rgba(217,119,6,0.34), transparent 55%), linear-gradient(135deg, #3a2314 0%, #19120d 100%)' },
        { id: 'castle',  label: '🏰 Тёмный замок',  accent: '#9db4d4', bg: 'radial-gradient(circle at 75% 20%, rgba(100,116,139,0.34), transparent 55%), linear-gradient(135deg, #1d2430 0%, #11141a 100%)' },
        { id: 'forest',  label: '🌲 Древний лес',   accent: '#8dc495', bg: 'radial-gradient(circle at 82% 20%, rgba(34,197,94,0.28), transparent 55%), linear-gradient(135deg, #152b1e 0%, #0f1612 100%)' },
        { id: 'astral',  label: '🔮 Астрал',        accent: '#c084fc', bg: 'radial-gradient(circle at 25% 20%, rgba(168,85,247,0.36), transparent 48%), radial-gradient(circle at 82% 75%, rgba(56,189,248,0.28), transparent 52%), linear-gradient(135deg, #1b1433 0%, #0e101c 100%)' },
        { id: 'crimson', label: '🩸 Багровая луна', accent: '#e07a7a', bg: 'radial-gradient(circle at 82% 25%, rgba(220,38,38,0.36), transparent 55%), linear-gradient(135deg, #381418 0%, #160f10 100%)' },
        { id: 'frost',   label: '❄️ Ледяной пик',   accent: '#7dd3fc', bg: 'radial-gradient(circle at 78% 18%, rgba(56,189,248,0.34), transparent 56%), linear-gradient(135deg, #14283b 0%, #0f151d 100%)' },
        { id: 'cyber',   label: '⚡ Неон-Сити',     accent: '#22d3ee', bg: 'radial-gradient(circle at 20% 20%, rgba(236,72,153,0.34), transparent 50%), radial-gradient(circle at 85% 75%, rgba(34,211,238,0.34), transparent 55%), linear-gradient(135deg, #111827 0%, #090d16 100%)' },
        { id: 'royal',   label: '👑 Золотой трон',  accent: '#f0c96e', bg: 'radial-gradient(circle at 50% 0%, rgba(245,158,11,0.36), transparent 58%), linear-gradient(135deg, #332212 0%, #18120c 100%)' }
    ];

    const ROOM_EMBLEMS = ['⚔️', '🐉', '🏰', '🕯️', '🔮', '🌲', '💀', '👑', '🧭', '🩸', '⚡', '👁️'];

    const ROOM_PALETTES = {
        inherit:  { label: 'Не менять (личная палитра игрока)' },
        tavern:   { label: '🕯️ Тёплая таверна',    bg: '#191715', panel: '#221f1c', panel2: '#161412', border: '#3e372f', accent: '#d2b278', text: '#ebe8e2' },
        slate:    { label: '🌙 Ночной сланец',     bg: '#151a22', panel: '#1c232e', panel2: '#12171f', border: '#2f3b4f', accent: '#8cb8e6', text: '#e5ecf5' },
        moss:     { label: '🌲 Хвойный мох',       bg: '#151b17', panel: '#1c241f', panel2: '#111613', border: '#2e3d34', accent: '#9cc49b', text: '#e4ede5' },
        plum:     { label: '🔮 Сумеречный аметист', bg: '#19161f', panel: '#221e2a', panel2: '#15121a', border: '#3a324a', accent: '#c2a6df', text: '#ece7f2' },
        burgundy: { label: '🍷 Старый бархат',     bg: '#1c1517', panel: '#261c1f', panel2: '#171113', border: '#463238', accent: '#d6a0a8', text: '#f0e6e8' },
        cyber:    { label: '⚡ Неон-Киберпанк',    bg: '#0b0f17', panel: '#131a27', panel2: '#0d121c', border: '#263854', accent: '#22d3ee', text: '#e2f1f8' },
        custom:   { label: '🎨 Свои цвета (вручную)' }
    };

    const FONT_PRESETS = {
        default: { label: 'Стандарт (Segoe UI)',       css: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" },
        serif:   { label: '📖 Фэнтези-книга (Georgia)', css: "Georgia, 'Times New Roman', serif" },
        mono:    { label: '💻 Техно / Терминал (Mono)', css: "'Consolas', 'Courier New', monospace" },
        rounded: { label: '✨ Мягкий современный',      css: "'Trebuchet MS', 'Segoe UI', sans-serif" }
    };

    const LAYOUT_PRESETS = [
        { id: 'classic',   icon: '🏛️', name: 'Классический',   desc: 'Слева пульт/герой • Центр карта • Справа чат' },
        { id: 'chat_left', icon: '💬', name: 'Чат слева',      desc: 'Слева чат • Центр карта • Справа пульт/герой' },
        { id: 'map_focus', icon: '🗺️', name: 'Фокус на карте', desc: 'Увеличенная карта (540px) и компактные боковые колонки' },
        { id: 'stacked',   icon: '📜', name: 'Широкий стол',   desc: 'Карта максимально широкая, чат переносится под карту' }
    ];

    const SYSTEM_TEMPLATES = {
        dnd_classic: {
            label: '📜 Классика D&D 5e',
            desc: 'Тёплая таверна, стандартные правила 5e, счётчик Дней и Репутации.',
            apply: (ws) => {
                ws.tier = 'normal';
                ws.theme.emblem = '⚔️'; ws.theme.bannerId = 'tavern'; ws.theme.palette = 'tavern'; ws.theme.font = 'default';
                ws.engine.critRule = 'double_dice'; ws.engine.xpMult = 1; ws.engine.currency = { gp: 'зм', sp: 'см', cp: 'мм' };
                ws.trackers = [
                    { id: 'tr_day', name: 'День похода', icon: '☀️', scope: 'room', value: 1, min: 1, max: 365, color: '#e0a958', visibleToPlayers: true, playerEditable: false },
                    { id: 'tr_rep', name: 'Репутация отряда', icon: '🛡️', scope: 'room', value: 0, min: -100, max: 100, color: '#6cb878', visibleToPlayers: true, playerEditable: false }
                ];
            }
        },
        dark_horror: {
            label: '🩸 Тёмное фэнтези и Рассудок',
            desc: 'Багровая палитра, шрифт-книга, личный «Рассудок» у каждого героя, «Уровень Ошибки» и кнопка проверки Рассудка.',
            apply: (ws) => {
                ws.tier = 'pro';
                ws.theme.emblem = '👁️'; ws.theme.bannerId = 'crimson'; ws.theme.palette = 'burgundy'; ws.theme.font = 'serif';
                ws.theme.labels = { lore: 'Запретный Гримуар', tasks: 'Расследование', party: 'Выжившие', map: 'Карта местности', chat: 'Хроника' };
                ws.engine.critRule = 'brutal'; ws.engine.deathRule = 'hardcore';
                ws.trackers = [
                    { id: 'tr_corrupt', name: 'Уровень Ошибки', icon: '🌑', scope: 'room', value: 15, min: 0, max: 100, color: '#ef4444', visibleToPlayers: true, playerEditable: false },
                    { id: 'tr_san',     name: 'Рассудок',       icon: '🧠', scope: 'player', value: 100, min: 0, max: 100, color: '#a855f7', visibleToPlayers: true, playerEditable: false, playerValues: {} }
                ];
                ws.macros = [
                    { id: 'mc_san', icon: '🧠', label: 'Проверка Рассудка (1к100)', color: 'purple', audience: 'all', actionType: 'roll', formula: '1к100', targetTrackerId: '', delta: 0, text: 'Бросок проверки Рассудка (нужно меньше текущего значения)!' },
                    { id: 'mc_err', icon: '🌑', label: '+5 Уровень Ошибки',          color: 'red',    audience: 'gm',  actionType: 'tracker', formula: '', targetTrackerId: 'tr_corrupt', delta: 5, text: 'Тьма сгущается вокруг отряда...' }
                ];
            }
        },
        cyberpunk: {
            label: '⚡ Неон / Sci-Fi песочница',
            desc: 'Киберпанк-цвета, моно-шрифт, Кредиты вместо золота, Тревога корпорации, Человечность и свои макросы.',
            apply: (ws) => {
                ws.tier = 'pro';
                ws.theme.emblem = '⚡'; ws.theme.bannerId = 'cyber'; ws.theme.palette = 'cyber'; ws.theme.font = 'mono'; ws.theme.radius = 4;
                ws.theme.labels = { lore: 'База данных', tasks: 'Контракты', party: 'Команда', map: 'Тактический радар', chat: 'Канал связи' };
                ws.engine.currency = { gp: 'кр.', sp: 'ц.', cp: 'б.' };
                ws.trackers = [
                    { id: 'tr_alert', name: 'Тревога охраны', icon: '🚨', scope: 'room', value: 0, min: 0, max: 10, color: '#ef4444', visibleToPlayers: true, playerEditable: false },
                    { id: 'tr_hum',   name: 'Человечность',   icon: '🦾', scope: 'player', value: 50, min: 0, max: 100, color: '#22d3ee', visibleToPlayers: true, playerEditable: false, playerValues: {} }
                ];
                ws.macros = [
                    { id: 'mc_hack',  icon: '💻', label: 'Взлом сети (1к20+3)', color: 'blue', audience: 'all', actionType: 'roll', formula: '1к20+3', targetTrackerId: '', delta: 0, text: 'Попытка взлома терминала!' },
                    { id: 'mc_alarm', icon: '🚨', label: '+1 Тревога',          color: 'red',  audience: 'gm',  actionType: 'tracker', formula: '', targetTrackerId: 'tr_alert', delta: 1, text: 'Датчики зафиксировали проникновение!' }
                ];
            }
        },
        bg3_story: {
            label: '🔥 Авторский BG3 + Сюжет',
            desc: 'Свободные мультиклассы, переброс вдохновения, фокус на карте и счётчик Припасов лагеря.',
            apply: (ws) => {
                ws.tier = 'normal';
                ws.theme.emblem = '🐉'; ws.theme.bannerId = 'royal'; ws.theme.palette = 'tavern'; ws.layout.mode = 'map_focus';
                ws.engine.critRule = 'double_dice'; ws.engine.xpMult = 1.25;
                ws.trackers = [
                    { id: 'tr_camp', name: 'Припасы лагеря', icon: '🍖', scope: 'room', value: 40, min: 0, max: 200, color: '#f59e0b', visibleToPlayers: true, playerEditable: false }
                ];
            }
        }
    };

    const GEN_FIRST_NAMES = ['Бром', 'Элира', 'Торвальд', 'Вейн', 'Мирабель', 'Каэлин', 'Гаррик', 'Изольда', 'Дориан', 'Селина', 'Орин', 'Лира', 'Малкор', 'Варра', 'Сайлас', 'Астрид', 'Корвус', 'Фенрис', 'Тамара', 'Рейнар'];
    const GEN_SURNAMES = ['Железнорук', 'Тихий Шаг', 'из Притишья', 'Пепельный', 'Серебряный Лист', 'Камнебой', 'Черновод', 'Хмурый', 'Златоуст', 'Вороново Крыло', 'из Столицы', 'Северная Звезда'];
    const GEN_ROLES = ['Трактирщик', 'Странствующий торговец', 'Капитан стражи', 'Отставной следопыт', 'Травница', 'Кузнец', 'Тайный информатор', 'Библиотекарь', 'Наёмник', 'Дворянин в изгнании', 'Староста', 'Алхимик'];
    const GEN_RACES = ['Человек', 'Эльф', 'Дварф', 'Полурослик', 'Тифлинг', 'Полуорк', 'Гном', 'Полуэльф'];
    const GEN_QUIRKS = [
        'Постоянно крутит на пальце потрёпанное серебряное кольцо',
        'Говорит полушёпотом и оглядывается на двери',
        'Часто кашляет и запивает каждую фразу тёплым отваром',
        'Никогда не называет имён напрямую — только прозвищами',
        'Улыбается слишком вежливо, но рука всегда близко к поясу',
        'Записывает слова собеседников в крошечную потёртую книжку',
        'Обожает спорить на мелкие монеты и хвастаться прошлым',
        'Смотрит в глаза не моргая и отвечает вопросом на вопрос'
    ];
    const GEN_MOTIVES = [
        'Ищет пропавшего родственника в ближайших руинах',
        'Задолжал крупную сумму местной гильдии воров',
        'Скрывает древнюю реликвию, за которой охотится Империя',
        'Хочет выжить конкурента из деревни чужими руками',
        'Тайно собирает сведения о порождениях Ошибки',
        'Мечтает накопить на билет в столицу и начать новую жизнь'
    ];
    const GEN_RUMORS = [
        'Ночью у старой мельницы видели синие огни — скот боится подходить к реке.',
        'Имперский обоз с налогами пропал в двух днях пути к северу. Выжил только один конь.',
        'В подвале заброшенной часовни нашли запечатанную дверь, которая теплеет на ощупь.',
        'Местный кузнец скупает редкие травы втридорога, но никому не говорит зачем.',
        'В таверне объявился незнакомец в сером плаще — он ищет смельчаков для «тихой работы на одну ночь».',
        'На границе леса нашли следы огромного зверя и обломок клинка с незнакомыми рунами.',
        'Говорят, смотритель деревни в молодости служил в личной гвардии самого Императора.',
        'Вода в южном колодце на рассвете на минуту становится горькой, как полынь.'
    ];

    // ================================================================
    // 2. СТРУКТУРА ДАННЫХ МАСТЕРСКОЙ И СИНХРОНИЗАЦИЯ FIREBASE
    // ================================================================
    function DEFAULT_WORKSHOP() {
        return {
            tier: 'normal', // 'easy' | 'normal' | 'pro'
            theme: {
                emblem: '⚔️',
                subtitle: '',
                bannerId: 'none',
                customBannerImg: '',
                palette: 'inherit',
                colors: { bg: '#191715', panel: '#221f1c', panel2: '#161412', border: '#3e372f', accent: '#d2b278', text: '#ebe8e2', btnBg: '#c8a66a' },
                accentColor: '',
                pageBgImg: '',
                pageBgDim: 72,
                pageBgBlur: 2,
                font: 'default',
                radius: 10,
                labels: { lore: '', tasks: '', party: '', map: '', chat: '' },
                hideTasks: false,
                hideParty: false,
                hideRest: false,
                welcomeTitle: '',
                welcomeText: '',
                welcomeEnabled: false
            },
            layout: {
                mode: 'classic', // 'classic' | 'chat_left' | 'map_focus' | 'stacked'
                mapHeight: 410
            },
            engine: {
                critRule: 'double_dice', // 'double_dice' | 'brutal' | 'double_total'
                nat1Fail: true,
                xpMult: 1.0,
                deathRule: 'standard',   // 'standard' | 'hardcore' | 'knockout'
                startLevel: 1,
                currency: { gp: 'зм', sp: 'см', cp: 'мм' }
            },
            trackers: [],       // [{ id, name, icon, scope:'room'|'player', value, min, max, color, visibleToPlayers, playerEditable, playerValues:{} }]
            macros: [],         // [{ id, icon, label, color, audience:'gm'|'players'|'all', actionType:'roll'|'tracker'|'event'|'check', formula, targetTrackerId, delta, text, checkSkill, checkDC }]
            assets: {
                portraits: [],  // [{ id, name, img }]
                objects: [],    // [{ id, name, img }]
                maps: [],       // [{ id, name, img }]
                items: []       // [{ id, name, type, stat, desc, img }]
            },
            chapters: [],       // [{ id, title, status, notes, sceneId, npcId, updatedAt }]
            gmSecretNotes: '',
            updatedAt: 0
        };
    }

    function MERGE_WORKSHOP(raw) {
        const d = DEFAULT_WORKSHOP();
        if (!raw || typeof raw !== 'object') return d;
        const asArr = v => (Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []))
            .filter(x => x && typeof x === 'object' && !Array.isArray(x));
        return {
            tier: raw.tier || d.tier,
            theme: Object.assign({}, d.theme, raw.theme || {}, {
                colors: Object.assign({}, d.theme.colors, raw.theme?.colors || {}),
                labels: Object.assign({}, d.theme.labels, raw.theme?.labels || {})
            }),
            layout: Object.assign({}, d.layout, raw.layout || {}),
            engine: Object.assign({}, d.engine, raw.engine || {}, {
                currency: Object.assign({}, d.engine.currency, raw.engine?.currency || {})
            }),
            trackers: asArr(raw.trackers).map(t => Object.assign({ playerValues: {} }, t)),
            macros: asArr(raw.macros),
            assets: {
                portraits: asArr(raw.assets?.portraits),
                objects:   asArr(raw.assets?.objects),
                maps:      asArr(raw.assets?.maps),
                items:     asArr(raw.assets?.items)
            },
            chapters: asArr(raw.chapters),
            gmSecretNotes: raw.gmSecretNotes || '',
            updatedAt: raw.updatedAt || 0
        };
    }

    window._gmWorkshopCache = {};
    window._gmWsUi = {
        tab: 'overview',          // 'overview'|'theme'|'layout'|'trackers'|'macros'|'assets'|'rules'|'chapters'|'generators'|'templates'
        assetTab: 'portraits',    // 'portraits'|'objects'|'maps'|'items'
        editingChapterId: null,
        editingTrackerId: null,
        editingMacroId: null,
        genNpc: null,
        genRumor: '',
        genLoot: null,
        // Лобби ГМ
        lobbyTab: 'rooms',        // 'rooms' | 'create'
        createTier: 'easy',       // 'easy' | 'normal' | 'pro'
        createPreset: 'dnd5e',
        createSysTpl: 'dnd_classic',
        createEmblem: '⚔️',
        createBanner: 'tavern',
        createAdvanced: false
    };

    let activeWsRoom = null;
    let activeWsRef = null;
    let openWorkshopAfterEnter = false;

    function GET_WORKSHOP(rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return DEFAULT_WORKSHOP();
        if (!window._gmWorkshopCache[code]) {
            try {
                const raw = localStorage.getItem(LS_WS_PREFIX + code) || localStorage.getItem(LS_WS_OLD_PREFIX + code);
                if (raw) window._gmWorkshopCache[code] = MERGE_WORKSHOP(JSON.parse(raw));
            } catch (e) {}
        }
        if (!window._gmWorkshopCache[code]) window._gmWorkshopCache[code] = DEFAULT_WORKSHOP();
        return window._gmWorkshopCache[code];
    }

    function SAVE_WORKSHOP(ws, rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return;
        const clean = MERGE_WORKSHOP(ws);
        clean.updatedAt = Date.now();
        window._gmWorkshopCache[code] = clean;
        try { localStorage.setItem(LS_WS_PREFIX + code, JSON.stringify(clean)); } catch (e) {}

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${code}/workshop`).set(clean).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/rooms/${encodeURIComponent(code)}/workshop.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean)
            }).catch(() => {});
        }
        if (CUR_ROOM() === code) APPLY_ALL_WORKSHOP_LIVE();
    }

    function SYNC_WORKSHOP_FOR_ROOM(roomCode) {
        const nextRc = roomCode ? String(roomCode) : null;
        if (nextRc === activeWsRoom && (!nextRc || activeWsRef)) return;
        if (activeWsRef) { activeWsRef.off(); activeWsRef = null; }
        activeWsRoom = nextRc;

        if (!nextRc) {
            CLEAR_WORKSHOP_LIVE();
            return;
        }

        let wsRestTimer = 0;
        const attach = () => {
            if (activeWsRoom !== nextRc) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                activeWsRef = firebase.database().ref(`campaign_v2/rooms/${nextRc}/workshop`);
                activeWsRef.on('value', snap => {
                    if (activeWsRoom !== nextRc) return;
                    const val = snap.val();
                    if (val && typeof val === 'object') {
                        window._gmWorkshopCache[nextRc] = MERGE_WORKSHOP(val);
                        try { localStorage.setItem(LS_WS_PREFIX + nextRc, JSON.stringify(window._gmWorkshopCache[nextRc])); } catch (e) {}
                    }
                    APPLY_ALL_WORKSHOP_LIVE();
                    MAYBE_SHOW_ROOM_WELCOME();
                    const tag = document.activeElement?.tagName;
                    if (document.getElementById('gm-workshop-modal-marker') && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
                        window.RENDER_GM_WORKSHOP_MODAL();
                    }
                });
                return true;
            }
            return false;
        };
        if (!attach()) {
            const t = setInterval(() => { if (attach()) { clearInterval(t); if (wsRestTimer) { clearTimeout(wsRestTimer); wsRestTimer = 0; } } }, 350);
            setTimeout(() => clearInterval(t), 20000);
            wsRestTimer = setTimeout(() => {
                wsRestTimer = 0;
                if (activeWsRoom !== nextRc || activeWsRef) return;
                fetch(`${FB_ROOT}/rooms/${encodeURIComponent(nextRc)}/workshop.json`)
                    .then(r => r.ok ? r.json() : null)
                    .then(data => {
                        if (activeWsRoom !== nextRc || activeWsRef) return;
                        if (data && typeof data === 'object') {
                            window._gmWorkshopCache[nextRc] = MERGE_WORKSHOP(data);
                            try { localStorage.setItem(LS_WS_PREFIX + nextRc, JSON.stringify(window._gmWorkshopCache[nextRc])); } catch (e) {}
                        }
                        APPLY_ALL_WORKSHOP_LIVE();
                        MAYBE_SHOW_ROOM_WELCOME();
                        if (document.getElementById('gm-workshop-modal-marker')) window.RENDER_GM_WORKSHOP_MODAL();
                    }).catch(() => {});
            }, 1800);
        }
    }

    // ================================================================
    // 3. СТИЛИ, ЖИВОЙ ФОН, РАСКЛАДКА КОЛОНОК, ТРЕКЕРЫ И МАКРО-КНОПКИ НА СТОЛЕ
    // ================================================================
    function ENSURE_GM_WS_CSS() {
        if (document.getElementById('gm-workshop-css')) return;
        const st = document.createElement('style');
        st.id = 'gm-workshop-css';
        st.textContent = `
            .gws-wrap { text-align: left; }
            .gws-wrap input[type="text"],
            .gws-wrap input[type="password"],
            .gws-wrap input[type="number"],
            .gws-wrap input[type="url"],
            .gws-wrap select,
            .gws-wrap textarea {
                background: var(--ui-input-bg, #141210) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border-strong, #52483c) !important;
                border-radius: 7px !important;
                text-align: left !important;
                box-sizing: border-box !important;
                color-scheme: dark;
            }
            .gws-wrap select option { background: var(--ui-panel, #221f1c); color: var(--ui-text, #e5e0d7); }
            .gws-shell {
                display: grid;
                grid-template-columns: 215px 1fr;
                gap: 14px;
                min-height: 490px;
                max-height: 74vh;
            }
            .gws-nav {
                display: flex; flex-direction: column; gap: 4px;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 8px;
                overflow-y: auto;
            }
            .gws-nav-btn {
                width: 100%; text-align: left !important;
                padding: 8px 10px !important; border-radius: 8px !important;
                font-size: 0.84rem !important; font-weight: 600 !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important; cursor: pointer; box-shadow: none !important;
            }
            .gws-nav-btn:hover { background: var(--ui-panel, #221f1c) !important; color: var(--ui-text, #e5e0d7) !important; }
            .gws-nav-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .gws-body { overflow-y: auto; padding-right: 4px; display: flex; flex-direction: column; gap: 12px; }
            .gws-box {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 13px 15px;
            }
            .gws-soft-btn {
                background: var(--ui-panel, #221f1c) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border, #3e372f) !important;
                border-radius: 7px !important; padding: 6px 10px !important;
                font-size: 0.82rem !important; cursor: pointer; box-shadow: none !important;
            }
            .gws-soft-btn:hover { border-color: var(--ui-accent, #d2b278) !important; }
            .gws-soft-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
                font-weight: 700 !important;
            }
            .gws-tier-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
            .gws-preset-card {
                background: var(--ui-panel2, #161412);
                border: 2px solid var(--ui-border, #3e372f);
                border-radius: 11px; padding: 12px 13px; cursor: pointer;
                text-align: left; display: flex; flex-direction: column; gap: 5px;
                transition: border-color 0.15s;
            }
            .gws-preset-card:hover { border-color: var(--ui-border-strong, #695c4c); }
            .gws-preset-card.is-selected {
                border-color: var(--ui-accent, #d2b278);
                box-shadow: 0 0 0 1px var(--ui-accent, #d2b278);
                background: var(--ui-panel, #221f1c);
            }
            .gws-room-hero-banner {
                max-width: 1740px; margin: 0 auto 10px auto;
                border-radius: 12px; border: 1px solid var(--ui-border-strong, #695c4c);
                padding: 11px 18px; display: flex; justify-content: space-between;
                align-items: center; gap: 12px; flex-wrap: wrap;
                box-shadow: 0 6px 20px rgba(0,0,0,0.38);
            }
            /* Живая панель кастомных счётчиков комнаты над картой */
            .gws-trackers-bar {
                display: flex; gap: 8px; flex-wrap: wrap;
                margin-bottom: 10px;
            }
            .gws-tracker-chip {
                flex: 1 1 175px;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px; padding: 7px 10px;
                display: flex; flex-direction: column; gap: 5px; text-align: left;
            }
            /* Живая панель пользовательских кнопок (макросов) */
            .gws-macro-bar {
                display: flex; gap: 6px; flex-wrap: wrap;
                padding: 8px 10px;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px;
            }
            .gws-macro-btn {
                padding: 6px 11px !important; border-radius: 7px !important;
                font-size: 0.82rem !important; font-weight: 600 !important;
                cursor: pointer; border: 1px solid rgba(255,255,255,0.18) !important;
                color: #fff !important; box-shadow: none !important;
            }
            .gws-mcol-gold   { background: linear-gradient(180deg, #c8a66a, #9e7c42) !important; color: #16120c !important; }
            .gws-mcol-green  { background: linear-gradient(180deg, #3c8c4a, #2b6936) !important; }
            .gws-mcol-red    { background: linear-gradient(180deg, #a83c3c, #7a2828) !important; }
            .gws-mcol-blue   { background: linear-gradient(180deg, #336ea8, #234e7a) !important; }
            .gws-mcol-purple { background: linear-gradient(180deg, #7444a8, #522e7a) !important; }

            /* Слой пользовательского заднего фона комнаты */
            #gws-page-bg-layer {
                position: fixed; inset: 0; z-index: -1; pointer-events: none;
                background-size: cover; background-position: center; background-repeat: no-repeat;
            }
            .gws-asset-grid {
                display: grid; grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
                gap: 9px;
            }
            .gws-asset-card {
                background: var(--ui-panel, #221f1c);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px; padding: 8px;
                display: flex; flex-direction: column; gap: 6px; text-align: center;
            }
            @media (max-width: 860px) {
                .gws-shell { grid-template-columns: 1fr !important; max-height: none; }
                .gws-nav { flex-direction: row; flex-wrap: wrap; }
                .gws-nav-btn { width: auto; flex: 1 1 105px; text-align: center !important; padding: 7px 6px !important; font-size: 0.78rem !important; }
                .gws-grid-2, .gws-tier-grid { grid-template-columns: 1fr !important; }
            }
        `;
        document.head.appendChild(st);
    }

    function IS_IGNORING_ROOM_THEME() { return localStorage.getItem(LS_USER_ROOM_THEME_IGNORE) === '1'; }
    window.GWS_TOGGLE_USER_ROOM_THEME = function() {
        localStorage.setItem(LS_USER_ROOM_THEME_IGNORE, IS_IGNORING_ROOM_THEME() ? '0' : '1');
        APPLY_ALL_WORKSHOP_LIVE();
    };

    function CLEAR_WORKSHOP_LIVE() {
        ['gm-room-custom-theme-style', 'gm-room-layout-style', 'gm-room-hero-banner', 'gws-page-bg-layer', 'gws-room-trackers-bar', 'gws-player-trackers-box', 'gws-table-macros-bar'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.remove();
        });
        const h1 = document.querySelector('body > h1');
        if (h1 && CUR_ROOM()) h1.style.display = 'block';
    }

    function APPLY_ALL_WORKSHOP_LIVE() {
        ENSURE_GM_WS_CSS();
        const rc = CUR_ROOM();
        const h1 = document.querySelector('body > h1');
        if (!rc) { CLEAR_WORKSHOP_LIVE(); return; }

        const ws = GET_WORKSHOP(rc);
        const th = ws.theme;
        const lay = ws.layout;
        const room = (typeof GET_ROOMS === 'function' ? GET_ROOMS() : []).find(r => String(r.code) === rc) || { code: rc, name: 'Кампания' };
        const ignoreTheme = IS_IGNORING_ROOM_THEME();
        const isComfortEyes = document.body.classList.contains('ui-comfort-eyes');

        // --- 1. ТЕМА, ЦВЕТА, ШРИФТ, СКРУГЛЕНИЯ И ЗАДНИЙ ФОН СТРАНИЦЫ ---
        let styleEl = document.getElementById('gm-room-custom-theme-style');
        let bgLayer = document.getElementById('gws-page-bg-layer');

        if (!ignoreTheme && !isComfortEyes) {
            const rootVars = [];
            const extraCss = [];

            if (th.palette === 'custom' && th.colors) {
                const c = th.colors;
                if (c.bg) rootVars.push(`--ui-bg: ${c.bg};`);
                if (c.panel) rootVars.push(`--ui-panel: ${c.panel};`);
                if (c.panel2) rootVars.push(`--ui-panel2: ${c.panel2};`);
                if (c.border) rootVars.push(`--ui-border: ${c.border}; --ui-border-strong: ${c.border};`);
                if (c.accent) rootVars.push(`--ui-accent: ${c.accent};`);
                if (c.text) rootVars.push(`--ui-text: ${c.text};`);
                if (c.btnBg) rootVars.push(`--ui-btn-bg: ${c.btnBg};`);
            } else if (th.palette && th.palette !== 'inherit' && ROOM_PALETTES[th.palette]) {
                const pal = ROOM_PALETTES[th.palette];
                rootVars.push(`--ui-bg: ${pal.bg}; --ui-panel: ${pal.panel}; --ui-panel2: ${pal.panel2}; --ui-border: ${pal.border}; --ui-accent: ${th.accentColor || pal.accent}; --ui-text: ${pal.text};`);
            } else if (th.accentColor) {
                rootVars.push(`--ui-accent: ${th.accentColor};`);
            }

            if (th.font && th.font !== 'default' && FONT_PRESETS[th.font]) {
                extraCss.push(`body { font-family: ${FONT_PRESETS[th.font].css} !important; }`);
            }
            if (typeof th.radius === 'number' && th.radius !== 10) {
                extraCss.push(`.panel, .modal-content, .gws-room-hero-banner { border-radius: ${th.radius}px !important; }`);
            }

            if (th.pageBgImg) {
                if (!bgLayer) {
                    bgLayer = document.createElement('div');
                    bgLayer.id = 'gws-page-bg-layer';
                    document.body.prepend(bgLayer);
                }
                const dim = Math.max(20, Math.min(92, Number(th.pageBgDim ?? 72))) / 100;
                const blur = Math.max(0, Math.min(12, Number(th.pageBgBlur ?? 2)));
                bgLayer.style.backgroundImage = `linear-gradient(rgba(10,9,8,${dim}), rgba(10,9,8,${dim})), url("${th.pageBgImg}")`;
                bgLayer.style.filter = blur > 0 ? `blur(${blur}px)` : 'none';
                bgLayer.style.transform = blur > 0 ? 'scale(1.03)' : 'none';
                extraCss.push(`body { background: transparent !important; }`);
            } else if (bgLayer) {
                bgLayer.remove();
            }

            if (rootVars.length || extraCss.length) {
                if (!styleEl) {
                    styleEl = document.createElement('style');
                    styleEl.id = 'gm-room-custom-theme-style';
                    document.head.appendChild(styleEl);
                }
                styleEl.textContent = (rootVars.length ? `:root { ${rootVars.join(' ')} }\n` : '') + extraCss.join('\n');
            } else if (styleEl) {
                styleEl.remove();
            }
        } else {
            if (styleEl) styleEl.remove();
            if (bgLayer) bgLayer.remove();
        }

        // --- 2. РАСКЛАДКА КОЛОНОК И ВЫСОТА КАРТЫ ---
        let layEl = document.getElementById('gm-room-layout-style');
        const layRules = [];
        if (lay.mode === 'chat_left') {
            layRules.push(`@media (min-width: 1020px) { #right-column { order: 1; } #center-column { order: 2; } #left-column { order: 3; } }`);
        } else if (lay.mode === 'map_focus') {
            layRules.push(`@media (min-width: 1020px) { #left-column { flex: 0 0 285px; width: 285px; } #right-column { flex: 0 0 325px; width: 325px; } }`);
            layRules.push(`#map-area { height: ${Math.max(460, lay.mapHeight || 520)}px !important; }`);
        } else if (lay.mode === 'stacked') {
            layRules.push(`@media (min-width: 1020px) { .main-layout { flex-wrap: wrap !important; } #center-column { flex: 1 1 calc(100% - 350px) !important; } #right-column { flex: 1 1 100% !important; width: 100% !important; position: static !important; } #chat-messages { height: 280px !important; max-height: 280px !important; } }`);
        }
        if (lay.mapHeight && lay.mapHeight !== 410 && lay.mode !== 'map_focus') {
            layRules.push(`#map-area { height: ${lay.mapHeight}px !important; }`);
        }
        if (layRules.length) {
            if (!layEl) { layEl = document.createElement('style'); layEl.id = 'gm-room-layout-style'; document.head.appendChild(layEl); }
            layEl.textContent = layRules.join('\n');
        } else if (layEl) {
            layEl.remove();
        }

        // --- 3. БАННЕР-ШАПКА КОМНАТЫ ---
        const hasCustomHeader = !!(
            (th.bannerId && th.bannerId !== 'none') ||
            th.customBannerImg || th.subtitle ||
            (th.emblem && th.emblem !== '⚔️') ||
            (th.welcomeEnabled && th.welcomeText)
        );
        let bannerEl = document.getElementById('gm-room-hero-banner');
        if (hasCustomHeader && h1) {
            h1.style.display = 'none';
            if (!bannerEl) {
                bannerEl = document.createElement('div');
                bannerEl.id = 'gm-room-hero-banner';
                bannerEl.className = 'gws-room-hero-banner';
                h1.after(bannerEl);
            }
            const bnPreset = ROOM_BANNERS.find(b => b.id === th.bannerId) || ROOM_BANNERS[0];
            const bgStyle = (th.bannerId === 'custom' && th.customBannerImg)
                ? `linear-gradient(90deg, rgba(16,14,12,0.88) 0%, rgba(16,14,12,0.52) 60%, rgba(16,14,12,0.84) 100%), url("${th.customBannerImg}") center/cover no-repeat`
                : bnPreset.bg;
            const accCol = th.accentColor || (th.palette === 'custom' ? th.colors?.accent : '') || bnPreset.accent || '#e6c88c';
            bannerEl.style.background = bgStyle;
            bannerEl.style.borderColor = accCol;

            const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(rc) : { settings: {} };
            const ruleTag = meta.settings?.inspMode === 'bg3' ? '🔥 BG3' : '📜 D&D 5e';
            const tierMeta = TIER_META[ws.tier] || TIER_META.normal;
            const hasThemeOverride = !!(th.palette && th.palette !== 'inherit') || !!th.accentColor || !!th.pageBgImg;

            bannerEl.innerHTML = `
                <div style="display:flex; align-items:center; gap:12px; text-align:left;">
                    <span style="font-size:2rem; line-height:1;">${ESC(th.emblem || '⚔️')}</span>
                    <div>
                        <div style="font-size:1.3rem; font-weight:800; color:${ESC(accCol)}; line-height:1.2;">
                            ${ESC(room.name)} <small style="font-size:0.74rem; color:#ccc; font-weight:normal;">(#${ESC(rc)} • ${ruleTag})</small>
                        </div>
                        ${th.subtitle ? `<div style="font-size:0.85rem; color:#d5cfc5; margin-top:2px;">${ESC(th.subtitle)}</div>` : ''}
                    </div>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    ${th.welcomeEnabled && th.welcomeText ? `<button class="btn-small" onclick="GWS_OPEN_WELCOME_MODAL(true)">📜 Вводная</button>` : ''}
                    ${hasThemeOverride && !IS_GM() ? `<button class="btn-small" onclick="GWS_TOGGLE_USER_ROOM_THEME()">${ignoreTheme ? '🎨 Моя тема' : '🎨 Тема комнаты'}</button>` : ''}
                    ${IS_GM() ? `<button class="btn-small" onclick="OPEN_GM_WORKSHOP_MODAL('overview')">🏛️ Мастерская (${tierMeta.icon})</button>` : ''}
                </div>`;
        } else {
            if (bannerEl) bannerEl.remove();
            if (h1) h1.style.display = 'block';
        }

        // --- 4. ПЕРЕИМЕНОВАНИЕ И СКРЫТИЕ БЛОКОВ ---
        const tasksEl = document.getElementById('tasks-content');
        if (tasksEl && tasksEl.parentElement) {
            tasksEl.parentElement.style.display = (!IS_GM() && th.hideTasks) ? 'none' : '';
            const tH2 = tasksEl.parentElement.querySelector('h2');
            if (tH2) tH2.textContent = '📋 ' + (th.labels?.tasks || 'Задачи');
        }
        const loreBtn = document.querySelector('#left-column button[onclick*="lorebook-modal"]');
        if (loreBtn) loreBtn.textContent = '📖 ' + (th.labels?.lore || 'Лорбук');
        const partyPanel = document.getElementById('party-list')?.parentElement;
        if (partyPanel) {
            partyPanel.style.display = (!IS_GM() && th.hideParty) ? 'none' : '';
            const partyH2 = partyPanel.querySelector('h2');
            if (partyH2) partyH2.textContent = '👥 ' + (th.labels?.party || 'Отряд');
        }
        const mapPanelH2 = document.getElementById('map-area')?.parentElement?.querySelector('h2');
        if (mapPanelH2 && th.labels?.map) mapPanelH2.textContent = '🗺️ ' + th.labels.map;
        const chatH2 = document.getElementById('chat-messages')?.parentElement?.querySelector('h2');
        if (chatH2 && th.labels?.chat) chatH2.textContent = '💬 ' + th.labels.chat;
        document.querySelectorAll('#left-column .btn-rest').forEach(b => {
            b.style.display = (!IS_GM() && th.hideRest) ? 'none' : '';
        });

        // --- 5. ЖИВЫЕ КАСТОМНЫЕ СЧЁТЧИКИ И МАКРО-КНОПКИ НА СТОЛЕ ---
        RENDER_LIVE_TRACKERS_ON_TABLE(ws);
        RENDER_LIVE_MACROS_ON_TABLE(ws);
    }

    function RENDER_LIVE_TRACKERS_ON_TABLE(ws) {
        const isGM = IS_GM();
        const allTr = Array.isArray(ws.trackers) ? ws.trackers : [];

        // А) Глобальные счётчики комнаты — полоской прямо над картой!
        let roomBar = document.getElementById('gws-room-trackers-bar');
        const mapPanel = document.getElementById('map-area')?.parentElement;
        const roomTrs = allTr.filter(t => t.scope !== 'player' && (isGM || t.visibleToPlayers !== false));

        if (mapPanel && roomTrs.length) {
            if (!roomBar) {
                roomBar = document.createElement('div');
                roomBar.id = 'gws-room-trackers-bar';
                roomBar.className = 'gws-trackers-bar';
                const mapArea = document.getElementById('map-area');
                if (mapArea) mapArea.before(roomBar);
            }
            roomBar.innerHTML = roomTrs.map(t => {
                const min = Number(t.min) || 0, max = Math.max(min + 1, Number(t.max) || 100);
                const val = Number(t.value) || 0;
                const pct = Math.max(0, Math.min(100, Math.round(((val - min) / (max - min)) * 100)));
                const col = t.color || '#d2b278';
                const canEdit = isGM || !!t.playerEditable;
                return `
                    <div class="gws-tracker-chip" style="border-left:3px solid ${ESC(col)};">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                            <span style="font-size:0.82rem; font-weight:700; color:${ESC(col)};">${ESC(t.icon || '📊')} ${ESC(t.name)}${!t.visibleToPlayers && isGM ? ' <small title="Скрыто от игроков">🙈</small>' : ''}</span>
                            <div style="display:flex; align-items:center; gap:4px;">
                                ${canEdit ? `<button data-custom-bg="1" class="gws-soft-btn" style="padding:1px 6px !important; font-size:0.76rem !important;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', -1)">−</button>` : ''}
                                <b style="font-size:0.86rem; min-width:38px; text-align:center;">${val}<small style="color:var(--ui-muted,#888); font-weight:normal;">/${max}</small></b>
                                ${canEdit ? `<button data-custom-bg="1" class="gws-soft-btn" style="padding:1px 6px !important; font-size:0.76rem !important;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', 1)">+</button>` : ''}
                            </div>
                        </div>
                        <div style="height:5px; background:rgba(0,0,0,0.45); border-radius:3px; overflow:hidden;">
                            <div style="width:${pct}%; height:100%; background:${ESC(col)}; transition:width 0.25s;"></div>
                        </div>
                    </div>`;
            }).join('');
        } else if (roomBar) {
            roomBar.remove();
        }

        // Б) Личные счётчики игрока (Рассудок, Сытость, Человечность и т.д.) — в карточке героя слева
        let plBox = document.getElementById('gws-player-trackers-box');
        const charCard = document.querySelector('#left-column .char-card');
        const plTrs = allTr.filter(t => t.scope === 'player' && (isGM || t.visibleToPlayers !== false));
        const c = (typeof GC === 'function') ? GC()[PI] : null;

        if (!isGM && charCard && c && plTrs.length) {
            const heroKey = String(c.id || ('idx_' + PI));
            if (!plBox) {
                plBox = document.createElement('div');
                plBox.id = 'gws-player-trackers-box';
                plBox.style.cssText = 'margin-top:8px; display:flex; flex-direction:column; gap:5px; text-align:left;';
                const hpBar = charCard.querySelector('.hp-bar');
                if (hpBar) hpBar.after(plBox);
                else charCard.appendChild(plBox);
            }
            plBox.innerHTML = plTrs.map(t => {
                const min = Number(t.min) || 0, max = Math.max(min + 1, Number(t.max) || 100);
                const val = (t.playerValues && t.playerValues[heroKey] !== undefined) ? Number(t.playerValues[heroKey]) : (Number(t.value) || 0);
                const pct = Math.max(0, Math.min(100, Math.round(((val - min) / (max - min)) * 100)));
                const col = t.color || '#a855f7';
                return `
                    <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:5px 8px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; font-size:0.78rem; margin-bottom:3px;">
                            <span style="color:${ESC(col)}; font-weight:700;">${ESC(t.icon || '📊')} ${ESC(t.name)}</span>
                            <span style="display:inline-flex; align-items:center; gap:4px;">
                                ${t.playerEditable ? `<button data-custom-bg="1" class="gws-soft-btn" style="padding:0 5px !important; font-size:0.72rem !important;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', -1, '${ESC_JS(heroKey)}')">−</button>` : ''}
                                <b>${val}/${max}</b>
                                ${t.playerEditable ? `<button data-custom-bg="1" class="gws-soft-btn" style="padding:0 5px !important; font-size:0.72rem !important;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', 1, '${ESC_JS(heroKey)}')">+</button>` : ''}
                            </span>
                        </div>
                        <div style="height:4px; background:rgba(0,0,0,0.45); border-radius:2px; overflow:hidden;">
                            <div style="width:${pct}%; height:100%; background:${ESC(col)};"></div>
                        </div>
                    </div>`;
            }).join('');
        } else if (plBox) {
            plBox.remove();
        }
    }

    function RENDER_LIVE_MACROS_ON_TABLE(ws) {
        const isGM = IS_GM();
        const macros = (ws.macros || []).filter(m => {
            if (isGM) return m.audience === 'gm' || m.audience === 'all';
            return m.audience === 'players' || m.audience === 'all';
        });

        let bar = document.getElementById('gws-table-macros-bar');
        const centerCol = document.getElementById('center-column');
        if (!centerCol || !macros.length) {
            if (bar) bar.remove();
            return;
        }
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'gws-table-macros-bar';
            bar.className = 'gws-macro-bar';
            const mapPanel = document.getElementById('map-area')?.parentElement;
            if (mapPanel) mapPanel.after(bar);
            else centerCol.appendChild(bar);
        }
        bar.innerHTML = `<span style="font-size:0.76rem; color:var(--ui-muted,#888); align-self:center; margin-right:2px;">⚡ Действия комнаты:</span>` +
            macros.map(m => `<button data-custom-bg="1" class="gws-macro-btn gws-mcol-${ESC(m.color || 'gold')}" onclick="GWS_RUN_MACRO('${ESC_JS(m.id)}')">${ESC(m.icon || '⚡')} ${ESC(m.label)}</button>`).join('');
    }

    // --- Действия живых трекеров и макро-кнопок ---
    window.GWS_STEP_TRACKER = function(trackerId, delta, heroKey) {
        const rc = CUR_ROOM();
        if (!rc) return;
        const ws = GET_WORKSHOP(rc);
        const t = ws.trackers.find(x => x.id === trackerId);
        if (!t) return;
        if (!IS_GM() && !t.playerEditable) return;

        const min = Number(t.min) || 0, max = Number(t.max) || 100;
        if (t.scope === 'player') {
            const hk = heroKey || String(GC()[PI]?.id || ('idx_' + PI));
            if (!t.playerValues || typeof t.playerValues !== 'object') t.playerValues = {};
            const cur = t.playerValues[hk] !== undefined ? Number(t.playerValues[hk]) : (Number(t.value) || 0);
            t.playerValues[hk] = Math.max(min, Math.min(max, cur + delta));
        } else {
            t.value = Math.max(min, Math.min(max, (Number(t.value) || 0) + delta));
        }
        SAVE_WORKSHOP(ws, rc);
        if (document.getElementById('gm-workshop-modal-marker')) window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_RUN_MACRO = function(macroId) {
        const ws = GET_WORKSHOP();
        const m = (ws.macros || []).find(x => x.id === macroId);
        if (!m) return;

        if (m.actionType === 'roll') {
            const formula = (m.formula || '1к20').trim();
            const res = (typeof window.ROLL === 'function') ? window.ROLL(formula) : (Math.floor(Math.random() * 20) + 1);
            const note = m.text ? ` — ${m.text}` : '';
            LOG_COMBAT_TO_CHAT(`${m.icon || '🎲'} [${m.label}] (${formula}) → 🎲 ${res}${note}`);
            showMessage(`${m.icon || '🎲'} ${m.label}`, `Бросок <b>${ESC(formula)}</b>: выпало <b style="font-size:1.35rem; color:var(--ui-accent,#e6c88c);">${res}</b>${m.text ? `<div style="margin-top:8px; color:var(--ui-muted,#bbb);">${ESC(m.text)}</div>` : ''}`);
        } else if (m.actionType === 'tracker') {
            const t = ws.trackers.find(x => x.id === m.targetTrackerId);
            if (!t) { showMessage('⚠️ Счётчик не найден', 'Привяжите существующий счётчик в настройках этой кнопки.'); return; }
            const d = parseInt(m.delta, 10) || 1;
            window.GWS_STEP_TRACKER(t.id, d);
            const sign = d >= 0 ? `+${d}` : String(d);
            LOG_COMBAT_TO_CHAT(`${m.icon || '📊'} ${t.name}: ${sign} (теперь ${t.value}/${t.max})${m.text ? ' — ' + m.text : ''}`);
        } else if (m.actionType === 'event') {
            if (IS_GM() && typeof BROADCAST_GM_EVENT === 'function') {
                BROADCAST_GM_EVENT(`${m.icon || '📣'} ${m.label}`, m.text || m.label);
            } else {
                LOG_COMBAT_TO_CHAT(`${m.icon || '📣'} ${m.label}: ${m.text || ''}`);
            }
        } else if (m.actionType === 'check') {
            const skill = m.checkSkill || 'Восприятие';
            const dc = parseInt(m.checkDC, 10) || 14;
            if (IS_GM()) {
                if (typeof SAVE_ACTIVE_SKILL_CHECK === 'function') {
                    SAVE_ACTIVE_SKILL_CHECK({ id: Date.now(), check: skill, dc, target: 'all', note: m.text || m.label, responses: [] });
                    LOG_COMBAT_TO_CHAT(`🎯 ГМ запрашивает проверку: ${skill} (Сл ${dc}) — ${m.label}`);
                    showMessage('🎯 Проверка отправлена', `Игрокам отправлен запрос проверки <b>${ESC(skill)} (Сл ${dc})</b>.`);
                }
            } else {
                const c = GC()[PI];
                const bon = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, skill) : 0;
                const d20 = Math.floor(Math.random() * 20) + 1;
                const tot = d20 + bon;
                const ok = d20 === 20 || (d20 !== 1 && tot >= dc);
                LOG_COMBAT_TO_CHAT(`🎯 ${m.label} (${skill} Сл ${dc}): к20=${d20}${MS(bon)} = ${tot} — ${ok ? 'УСПЕХ!' : 'ПРОВАЛ'}`);
                showMessage(`🎯 ${m.label}`, `Проверка <b>${ESC(skill)}</b> (Сл ${dc}):<br>к20=${d20}${MS(bon)} = <b style="font-size:1.3rem; color:${ok ? '#6cb878' : '#ef4444'};">${tot} (${ok ? 'УСПЕХ' : 'ПРОВАЛ'})</b>`);
            }
        }
    };

    window.GWS_OPEN_WELCOME_MODAL = function(force = false) {
        const rc = CUR_ROOM(); if (!rc) return;
        const ws = GET_WORKSHOP(rc), th = ws.theme;
        if (!th.welcomeText) return;
        const seenKey = `dnd_seen_welcome_${rc}_${CUR_LOGIN()}`;
        const stamp = String(th.welcomeText.length + '_' + (th.welcomeTitle || '').length);
        if (!force && localStorage.getItem(seenKey) === stamp) return;
        localStorage.setItem(seenKey, stamp);

        const bn = ROOM_BANNERS.find(b => b.id === th.bannerId) || ROOM_BANNERS[0];
        const bgStyle = (th.bannerId === 'custom' && th.customBannerImg)
            ? `linear-gradient(180deg, rgba(16,14,12,0.5), rgba(16,14,12,0.92)), url("${th.customBannerImg}") center/cover`
            : bn.bg;

        const cont = document.getElementById('gm-tool-modal-content'); if (!cont) return;
        cont.style.maxWidth = '640px';
        cont.innerHTML = `
            <div style="background:${bgStyle}; border:1px solid ${ESC(th.accentColor || bn.accent || '#d2b278')}; border-radius:10px; padding:18px; margin-bottom:14px; text-align:left;">
                <div style="font-size:1.3rem; font-weight:800; color:${ESC(th.accentColor || bn.accent || '#e6c88c')};">${ESC(th.emblem || '📜')} ${ESC(th.welcomeTitle || 'Добро пожаловать в кампанию')}</div>
                ${th.subtitle ? `<div style="font-size:0.86rem; color:#d5cfc5; margin-top:3px;">${ESC(th.subtitle)}</div>` : ''}
            </div>
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:14px 16px; text-align:left; white-space:pre-wrap; line-height:1.55; font-size:0.95rem; max-height:48vh; overflow-y:auto;">${ESC(th.welcomeText)}</div>
            <div style="margin-top:14px; text-align:right;"><button class="btn-save" onclick="CM('gm-tool-modal')">⚔️ Принято, к игре!</button></div>`;
        OM('gm-tool-modal');
    };

    function MAYBE_SHOW_ROOM_WELCOME() {
        if (IS_GM() || !CUR_ROOM()) return;
        const ws = GET_WORKSHOP(CUR_ROOM());
        if (ws.theme?.welcomeEnabled && ws.theme?.welcomeText && !document.querySelector('.modal.active')) {
            window.GWS_OPEN_WELCOME_MODAL(false);
        }
    }

    // ================================================================
    // 4. ЧИСТКА ПУЛЬТА МАСТЕРА
    // ================================================================
    function POLISH_GM_LEFT_COLUMN() {
        if (!IS_GM()) return;
        const gmMenu = document.getElementById('gm-left-menu');
        const firstPanel = gmMenu && gmMenu.querySelector('.panel');
        const btnWrap = firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]');
        if (!btnWrap) return;

        Array.from(btnWrap.querySelectorAll('button')).forEach(b => {
            if (/задачи партии/i.test(b.textContent || '')) b.remove();
        });

        if (!btnWrap.querySelector('#gm-campaign-workshop-btn')) {
            const btn = document.createElement('button');
            btn.id = 'gm-campaign-workshop-btn';
            btn.className = 'btn-save';
            btn.style.cssText = 'padding:10px; font-weight:700;';
            btn.textContent = '🏛️ Мастерская Кампании';
            btn.onclick = () => window.OPEN_GM_WORKSHOP_MODAL('overview');
            btnWrap.prepend(btn);
        }
    }

    // ================================================================
    // 5. ЭКРАН ЛОББИ ГМ (С ВЫБОРОМ УРОВНЯ ГЛУБИНЫ: 🟢 ЛЁГКИЙ / 🟡 НОРМ / 🔴 ПРОФИ)
    // ================================================================
    window.GWS_LOBBY_SET_TAB = function(t) { window._gmWsUi.lobbyTab = t; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_TIER = function(t) { window._gmWsUi.createTier = t; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_PRESET = function(p) { window._gmWsUi.createPreset = p; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_SYSTPL = function(k) { window._gmWsUi.createSysTpl = k; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_EMBLEM = function(e) { window._gmWsUi.createEmblem = e; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_BANNER = function(b) { window._gmWsUi.createBanner = b; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_ENTER_WORKSHOP = function(rc) { openWorkshopAfterEnter = true; window.ENTER_ROOM_AS_GM(rc); };

    window.GWS_LOBBY_DELETE_ROOM = function(roomCode) {
        const rooms = GET_ROOMS();
        const r = rooms.find(x => String(x.code) === String(roomCode));
        if (!r) return;
        const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(roomCode) : {};
        if (!IS_ADMIN_NOW() && meta.ownerLogin && meta.ownerLogin !== CUR_LOGIN()) {
            showMessage('🔒 Нет прав', 'Удалить комнату может только её владелец или Админ.');
            return;
        }
        if (!confirm(`Удалить комнату #${r.code} «${r.name}» навсегда?`)) return;
        SAVE_ROOMS(rooms.filter(x => String(x.code) !== String(roomCode)));
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${roomCode}`).remove().catch(() => {});
        }
        RENDER_LOBBY_HTML();
    };

    window.GWS_CREATE_CAMPAIGN_SUBMIT = function(openWs) {
        const name = (document.getElementById('gws-new-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название вашей кампании.'); return; }

        if (!IS_ADMIN_NOW() && typeof window.GET_ROOM_META === 'function' && window._ppCache && CUR_LOGIN()) {
            const myRoomsCnt = GET_ROOMS().filter(r => window.GET_ROOM_META(r.code).ownerLogin === CUR_LOGIN()).length;
            const xp = Number(window._ppCache[CUR_LOGIN()]?.xp) || 0;
            let lv = 1, tot = 0;
            while (lv < 30) { const step = 80 + lv * 45; if (xp >= tot + step) { tot += step; lv++; } else break; }
            let maxR = 2;
            if (lv >= 3) maxR += 1;
            if (lv >= 5) maxR += 1;
            if (lv >= 8) maxR += 2;
            if (lv >= 10) maxR = 12;
            if (myRoomsCnt >= maxR) {
                showMessage('🔒 Лимит комнат', `На ${lv}-м уровне профиля доступно до ${maxR} комнат (сейчас: ${myRoomsCnt}).`);
                return;
            }
        }

        const rooms = GET_ROOMS();
        let code = '', guard = 0;
        do { code = String(Math.floor(1000 + Math.random() * 9000)); guard++; }
        while (rooms.some(r => String(r.code) === code) && guard < 100);

        const tier = window._gmWsUi.createTier || 'easy';
        const preset = window._gmWsUi.createPreset || 'dnd5e';
        const subtitle = (document.getElementById('gws-new-subtitle')?.value || '').trim();
        const passRaw = (document.getElementById('gws-new-pass')?.value || '').trim();
        const inspVal = document.getElementById('gws-new-insp')?.value || (preset === 'bg3' ? 'bg3' : 'dnd5e');
        const mcVal = document.getElementById('gws-new-mc')?.value || (preset === 'bg3' ? 'free' : 'dnd5e');
        const tasksVal = document.getElementById('gws-new-tasks')?.value || 'gm_only';

        const hashFn = (typeof HASH_PASSWORD === 'function') ? HASH_PASSWORD : (s => 'h_' + s.length);
        const passHash = passRaw ? hashFn(`${code}:${passRaw}`) : '';
        const user = (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;

        const newRoom = {
            code, name,
            createdAt: new Date().toLocaleDateString('ru-RU'),
            ownerLogin: CUR_LOGIN(),
            ownerName: user ? (user.displayName || user.login) : GET_GM_NAME(),
            coMasters: [], passHash, hasPassword: !!passHash,
            settings: { preset, inspMode: inspVal, mcMode: mcVal, tasksMode: tasksVal }
        };

        rooms.push(newRoom);
        SAVE_ROOMS(rooms);
        if (typeof window.SAVE_ROOM_META === 'function') window.SAVE_ROOM_META(code, newRoom);

        const ws = DEFAULT_WORKSHOP();
        if (tier === 'pro' && SYSTEM_TEMPLATES[window._gmWsUi.createSysTpl]) {
            SYSTEM_TEMPLATES[window._gmWsUi.createSysTpl].apply(ws);
        }
        ws.tier = tier;
        if (tier !== 'easy') {
            ws.theme.emblem = window._gmWsUi.createEmblem || ws.theme.emblem;
            ws.theme.subtitle = subtitle;
            if (tier === 'normal') ws.theme.bannerId = window._gmWsUi.createBanner || 'tavern';
        }
        SAVE_WORKSHOP(ws, code);

        if (typeof window.PP_ADD_XP === 'function') window.PP_ADD_XP(30, 'Создана новая кампания');
        openWorkshopAfterEnter = !!openWs || (tier === 'pro');
        window.ENTER_ROOM_AS_GM(code);
    };

    function RENDER_CLEAN_GM_LOBBY_STEP() {
        const lobby = document.getElementById('lobby-screen');
        if (!lobby || window._lobbyStep !== 'gm_rooms') return;
        if (window._hubMainTab && window._hubMainTab !== 'play') return;

        const oldCard = Array.from(lobby.children).find(el => el.classList.contains('panel') && el.querySelector('#lobby-gm-room'));
        if (!oldCard) return;

        ENSURE_GM_WS_CSS();
        const rooms = GET_ROOMS();
        const tab = window._gmWsUi.lobbyTab || 'rooms';
        const me = CUR_LOGIN();
        const tabBtn = (id, lbl) => `<button data-custom-bg="1" class="gws-soft-btn ${tab === id ? 'is-active' : ''}" style="flex:1; padding:9px 14px !important; font-size:0.9rem !important;" onclick="GWS_LOBBY_SET_TAB('${id}')">${lbl}</button>`;

        let bodyHTML = '';
        if (tab === 'rooms') {
            bodyHTML = rooms.map(r => {
                const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(r.code) : { settings: {} };
                const ws = GET_WORKSHOP(r.code);
                const tMeta = TIER_META[ws.tier] || TIER_META.normal;
                const canGm = (typeof window.CAN_USER_GM_ROOM === 'function') ? window.CAN_USER_GM_ROOM(r.code) : true;
                const isOwner = !!(meta.ownerLogin && meta.ownerLogin === me);
                const canDel = IS_ADMIN_NOW() || isOwner;
                const bn = ROOM_BANNERS.find(b => b.id === ws.theme?.bannerId) || ROOM_BANNERS[0];

                const badges = [`${tMeta.icon} ${tMeta.name}`];
                if (isOwner) badges.push('👑 Ваша');
                else if (canGm && meta.ownerLogin) badges.push('🤝 Со-мастер');
                else if (!canGm) badges.push(`🔒 @${meta.ownerLogin}`);
                if (meta.hasPassword) badges.push('🔑 Пароль');
                badges.push(meta.settings?.inspMode === 'bg3' ? '🔥 BG3' : '📜 5e');

                return `
                    <div style="background:${bn.bg}; border:1px solid ${canGm ? 'var(--ui-border-strong,#695c4c)' : 'var(--ui-border,#3e372f)'}; border-radius:11px; padding:13px 15px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:10px; opacity:${canGm ? '1' : '0.68'};">
                        <div style="display:flex; align-items:center; gap:11px; flex:1; min-width:210px;">
                            <div style="font-size:1.85rem;">${ESC(ws.theme?.emblem || '🏰')}</div>
                            <div>
                                <div style="font-weight:700; font-size:1.02rem; color:var(--ui-accent,#e6c88c);">${ESC(r.name)} <small style="color:#aaa; font-weight:normal;">#${ESC(r.code)}</small></div>
                                ${ws.theme?.subtitle ? `<div style="font-size:0.8rem; color:#ccc; margin-top:1px;">${ESC(ws.theme.subtitle)}</div>` : ''}
                                <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:5px;">
                                    ${badges.map(b => `<span style="background:rgba(16,14,12,0.75); border:1px solid rgba(255,255,255,0.14); padding:2px 7px; border-radius:8px; font-size:0.72rem; color:#e5e0d7;">${ESC(b)}</span>`).join('')}
                                </div>
                            </div>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                            ${canGm ? `
                                <button class="btn-save" style="padding:8px 13px;" onclick="ENTER_ROOM_AS_GM('${ESC_JS(r.code)}')">👑 На стол</button>
                                <button data-custom-bg="1" class="gws-soft-btn" style="padding:8px 11px !important;" onclick="GWS_LOBBY_ENTER_WORKSHOP('${ESC_JS(r.code)}')">🏛️ Мастерская</button>
                            ` : `<span style="font-size:0.8rem; color:#aaa;">Только просмотр</span>`}
                            ${canDel ? `<button class="btn-small btn-danger" onclick="GWS_LOBBY_DELETE_ROOM('${ESC_JS(r.code)}')">🗑️</button>` : ''}
                        </div>
                    </div>`;
            }).join('') || `<div class="gws-box" style="text-align:center; padding:26px; color:var(--ui-muted,#888);">Комнат пока нет — создайте свою первую кампанию!</div>`;
        } else {
            const tier = window._gmWsUi.createTier || 'easy';
            const p = window._gmWsUi.createPreset || 'dnd5e';
            const adv = !!window._gmWsUi.createAdvanced;

            bodyHTML = `
                <div style="display:flex; flex-direction:column; gap:13px;">
                    <!-- ШАГ 1: ВЫБОР ГЛУБИНЫ НАСТРОЙКИ -->
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">1. Выберите режим глубины Мастерской (можно сменить в любой момент)</b>
                        <div class="gws-tier-grid">
                            ${['easy', 'normal', 'pro'].map(tid => {
                                const tm = TIER_META[tid];
                                return `
                                    <div class="gws-preset-card ${tier === tid ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_TIER('${tid}')">
                                        <div style="font-weight:800; font-size:0.98rem; color:var(--ui-accent,#e6c88c);">${tm.icon} ${tm.name}</div>
                                        <div style="font-size:0.78rem; color:#86efac; font-weight:600;">${tm.short}</div>
                                        <div style="font-size:0.78rem; color:var(--ui-muted,#bbb); line-height:1.38;">${tm.desc}</div>
                                    </div>`;
                            }).join('')}
                        </div>
                    </div>

                    <!-- ШАГ 2: ОСНОВНОЕ -->
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:9px;">2. Название и доступ</b>
                        <div class="gws-grid-2" style="display:grid; grid-template-columns:1.3fr 1fr; gap:10px;">
                            <div><small style="color:var(--ui-muted,#aaa);">Название кампании:</small><input type="text" id="gws-new-name" placeholder="Напр.: Тени Невервинтера" style="width:100%; padding:8px 10px; margin-top:4px; font-weight:600;"></div>
                            <div><small style="color:var(--ui-muted,#aaa);">Пароль (необязательно):</small><input type="password" id="gws-new-pass" placeholder="Пусто = открытая" style="width:100%; padding:8px 10px; margin-top:4px;"></div>
                        </div>
                        ${tier !== 'easy' ? `<div style="margin-top:8px;"><small style="color:var(--ui-muted,#aaa);">Подзаголовок / сеттинг:</small><input type="text" id="gws-new-subtitle" placeholder="Напр.: Мрачное фэнтези • Старт с 1 уровня" style="width:100%; padding:8px 10px; margin-top:4px;"></div>` : ''}
                    </div>

                    <!-- ШАГ 3: БАЗА ПРАВИЛ ИЛИ ПОЛНЫЙ ШАБЛОН СИСТЕМЫ -->
                    <div class="gws-box">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:9px; flex-wrap:wrap;">
                            <b style="color:var(--ui-accent,#d2b278);">3. ${tier === 'pro' ? 'Стартовый шаблон системы (всё перенастраивается в Профи-конструкторе)' : 'Стиль правил кампании'}</b>
                            ${tier !== 'easy' ? `<button data-custom-bg="1" class="gws-soft-btn" style="padding:3px 8px !important; font-size:0.75rem !important;" onclick="window._gmWsUi.createAdvanced=!window._gmWsUi.createAdvanced; RENDER_LOBBY_HTML();">${adv ? '▲ Скрыть' : '⚙️ Тонкие правила'}</button>` : ''}
                        </div>
                        ${tier === 'pro' ? `
                            <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
                                ${Object.entries(SYSTEM_TEMPLATES).map(([k, tpl]) => `
                                    <div class="gws-preset-card ${window._gmWsUi.createSysTpl === k ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_SYSTPL('${k}')">
                                        <b style="color:var(--ui-accent,#e6c88c); font-size:0.92rem;">${tpl.label}</b>
                                        <small style="color:var(--ui-muted,#bbb); line-height:1.36;">${tpl.desc}</small>
                                    </div>`).join('')}
                            </div>
                        ` : `
                            <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
                                <div class="gws-preset-card ${p === 'dnd5e' ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_PRESET('dnd5e')">
                                    <b style="color:var(--ui-accent,#e6c88c);">📜 Классический D&D 5e</b>
                                    <small style="color:var(--ui-muted,#bbb);">Вдохновение 2к20 до броска • Мультиклассы 13+</small>
                                </div>
                                <div class="gws-preset-card ${p === 'bg3' ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_PRESET('bg3')">
                                    <b style="color:#f59e0b;">🔥 Авторский стиль BG3</b>
                                    <small style="color:var(--ui-muted,#bbb);">Переброс после провала (до 4) • Свободные мультиклассы</small>
                                </div>
                            </div>`}
                        ${adv && tier !== 'easy' ? `
                            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px; margin-top:10px; padding-top:10px; border-top:1px dashed var(--ui-border,#3e372f);">
                                <div><small style="color:var(--ui-muted,#aaa);">⭐ Вдохновение:</small><select id="gws-new-insp" style="width:100%; padding:6px; margin-top:3px;"><option value="dnd5e" ${p === 'dnd5e' ? 'selected' : ''}>D&D 5e</option><option value="bg3" ${p === 'bg3' ? 'selected' : ''}>BG3 (до 4)</option></select></div>
                                <div><small style="color:var(--ui-muted,#aaa);">🎭 Мультиклассы:</small><select id="gws-new-mc" style="width:100%; padding:6px; margin-top:3px;"><option value="dnd5e" ${p === 'dnd5e' ? 'selected' : ''}>5e (13+)</option><option value="free" ${p === 'bg3' ? 'selected' : ''}>Свободные</option><option value="off">Выкл</option></select></div>
                                <div><small style="color:var(--ui-muted,#aaa);">📋 Задачи:</small><select id="gws-new-tasks" style="width:100%; padding:6px; margin-top:3px;"><option value="gm_only" selected>Только ГМ</option><option value="all">Все</option></select></div>
                            </div>` : ''}
                    </div>

                    ${tier === 'normal' ? `
                        <div class="gws-box">
                            <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">4. Эмблема и атмосфера</b>
                            <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:8px;">
                                ${ROOM_EMBLEMS.map(em => `<button data-custom-bg="1" class="gws-soft-btn ${window._gmWsUi.createEmblem === em ? 'is-active' : ''}" style="padding:4px 8px !important; font-size:0.96rem !important;" onclick="GWS_LOBBY_SET_EMBLEM('${em}')">${em}</button>`).join('')}
                            </div>
                            <div style="display:flex; gap:5px; flex-wrap:wrap;">
                                ${ROOM_BANNERS.map(b => `<button data-custom-bg="1" class="gws-soft-btn ${window._gmWsUi.createBanner === b.id ? 'is-active' : ''}" onclick="GWS_LOBBY_SET_BANNER('${b.id}')">${b.label}</button>`).join('')}
                            </div>
                        </div>` : ''}

                    <div style="display:flex; gap:10px; flex-wrap:wrap;">
                        ${tier === 'easy'
                            ? `<button class="btn-save" style="width:100%; padding:12px; font-size:1rem;" onclick="GWS_CREATE_CAMPAIGN_SUBMIT(false)">👑 Создать и сразу на игровой стол ➡️</button>`
                            : `<button class="btn-save" style="flex:1.4; padding:12px; font-size:1rem;" onclick="GWS_CREATE_CAMPAIGN_SUBMIT(true)">🏛️ Создать и открыть Конструктор Мастерской</button>
                               <button class="btn-cast" style="flex:1; padding:12px; font-size:0.94rem;" onclick="GWS_CREATE_CAMPAIGN_SUBMIT(false)">👑 Сразу на стол</button>`}
                    </div>
                </div>`;
        }

        oldCard.className = 'panel gws-wrap';
        oldCard.style.cssText = 'max-width:980px; margin:0 auto; padding:20px 22px;';
        oldCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:11px; margin-bottom:14px;">
                <div>
                    <h2 style="margin:0; border:none; padding:0; font-size:1.3rem;">👑 Стол и Мастерская Гейм-Мастера</h2>
                    <small style="color:var(--ui-muted,#aaa);">От быстрого старта в 2 клика до полного конструктора своей системы</small>
                </div>
                <div style="display:flex; align-items:center; gap:7px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); padding:5px 10px; border-radius:8px;">
                    <small style="color:var(--ui-muted,#aaa);">Ник ГМ:</small>
                    <input type="text" value="${ESC(GET_GM_NAME())}" oninput="SAVE_GM_NAME(this.value)" style="width:135px; padding:4px 8px; font-size:0.85rem;">
                </div>
            </div>
            <div style="display:flex; gap:6px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:4px; margin-bottom:14px;">
                ${tabBtn('rooms', `🏰 Комнаты (${rooms.length})`)}
                ${tabBtn('create', '➕ Создать кампанию')}
            </div>
            ${bodyHTML}`;
    }

    // ================================================================
    // 6. ОБРАБОТЧИКИ ВСЕХ МОДУЛЕЙ ПОЛНОЙ МАСТЕРСКОЙ (НА WINDOW)
    // ================================================================
    window.OPEN_GM_WORKSHOP_MODAL = function(tab) {
        if (!IS_GM()) return;
        if (tab) window._gmWsUi.tab = tab;
        window.RENDER_GM_WORKSHOP_MODAL();
        OM('gm-tool-modal');
    };

    window.GWS_SET_TAB = function(tab) {
        window._gmWsUi.tab = tab;
        window._gmWsUi.editingChapterId = null;
        window._gmWsUi.editingTrackerId = null;
        window._gmWsUi.editingMacroId = null;
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SWITCH_ROOM_TIER = function(newTier) {
        if (!IS_GM() || !TIER_META[newTier]) return;
        const ws = GET_WORKSHOP();
        ws.tier = newTier;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Визуал, цвета, фон ---
    window.GWS_SET_THEME_FIELD = function(field, val) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.theme[field] = val;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SET_CUSTOM_COLOR = function(key, val) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.theme.palette = 'custom';
        ws.theme.colors[key] = val;
        if (key === 'accent') ws.theme.accentColor = val;
        SAVE_WORKSHOP(ws);
    };

    window.GWS_SAVE_THEME_FULL = function() {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        const v = id => document.getElementById(id)?.value;
        if (v('gws-th-sub') !== undefined) ws.theme.subtitle = v('gws-th-sub').trim();
        if (v('gws-th-bgurl') !== undefined && v('gws-th-bgurl').trim().startsWith('http')) ws.theme.pageBgImg = v('gws-th-bgurl').trim();
        if (v('gws-th-dim') !== undefined) ws.theme.pageBgDim = parseInt(v('gws-th-dim'), 10) || 72;
        if (v('gws-th-blur') !== undefined) ws.theme.pageBgBlur = parseInt(v('gws-th-blur'), 10) || 0;
        if (v('gws-th-font') !== undefined) ws.theme.font = v('gws-th-font');
        if (v('gws-th-radius') !== undefined) ws.theme.radius = parseInt(v('gws-th-radius'), 10) || 10;
        if (document.getElementById('gws-th-wel-on')) ws.theme.welcomeEnabled = !!document.getElementById('gws-th-wel-on').checked;
        if (v('gws-th-wel-title') !== undefined) ws.theme.welcomeTitle = v('gws-th-wel-title').trim();
        if (v('gws-th-wel-text') !== undefined) ws.theme.welcomeText = v('gws-th-wel-text').trim();
        SAVE_WORKSHOP(ws);
        showMessage('✅ Визуал сохранён', 'Оформление комнаты применено для всех участников.');
    };

    function UPLOAD_COMPRESSED_IMG(maxW, maxH, asPng, cb) {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const reader = new FileReader();
            reader.onload = ev => {
                const img = new Image();
                img.onload = () => {
                    const scale = Math.min(1, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
                    const c = document.createElement('canvas');
                    c.width = Math.max(1, Math.round(img.width * scale));
                    c.height = Math.max(1, Math.round(img.height * scale));
                    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                    const dataUrl = (asPng && /png|webp/i.test(f.type)) ? c.toDataURL('image/webp', 0.84) : c.toDataURL('image/jpeg', 0.78);
                    cb(dataUrl, f.name.replace(/\.[^.]+$/, ''));
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(f);
        };
        inp.click();
    }

    window.GWS_UPLOAD_BANNER_IMG = function() {
        if (!IS_GM()) return;
        UPLOAD_COMPRESSED_IMG(1100, 260, false, (url) => {
            const ws = GET_WORKSHOP();
            ws.theme.customBannerImg = url;
            ws.theme.bannerId = 'custom';
            SAVE_WORKSHOP(ws);
            window.RENDER_GM_WORKSHOP_MODAL();
        });
    };

    window.GWS_UPLOAD_PAGE_BG = function() {
        if (!IS_GM()) return;
        UPLOAD_COMPRESSED_IMG(1280, 760, false, (url) => {
            const ws = GET_WORKSHOP();
            ws.theme.pageBgImg = url;
            SAVE_WORKSHOP(ws);
            window.RENDER_GM_WORKSHOP_MODAL();
        });
    };

    window.GWS_CLEAR_PAGE_BG = function() {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.theme.pageBgImg = '';
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Макет и переименование блоков ---
    window.GWS_SET_LAYOUT_MODE = function(mode) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.layout.mode = mode;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SAVE_LAYOUT_FORM = function() {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        const v = id => document.getElementById(id)?.value;
        ws.layout.mapHeight = Math.max(280, Math.min(720, parseInt(v('gws-lay-maph'), 10) || 410));
        ws.theme.labels = {
            lore:  (v('gws-lbl-lore') || '').trim(),
            tasks: (v('gws-lbl-tasks') || '').trim(),
            party: (v('gws-lbl-party') || '').trim(),
            map:   (v('gws-lbl-map') || '').trim(),
            chat:  (v('gws-lbl-chat') || '').trim()
        };
        ws.theme.hideTasks = !!document.getElementById('gws-th-hidetasks')?.checked;
        ws.theme.hideParty = !!document.getElementById('gws-th-hideparty')?.checked;
        ws.theme.hideRest  = !!document.getElementById('gws-th-hiderest')?.checked;
        ws.engine.currency = {
            gp: (v('gws-cur-gp') || 'зм').trim(),
            sp: (v('gws-cur-sp') || 'см').trim(),
            cp: (v('gws-cur-cp') || 'мм').trim()
        };
        SAVE_WORKSHOP(ws);
        showMessage('✅ Макет обновлён', 'Расположение колонок, названия блоков и валюта сохранены!');
    };

    // --- Счётчики и Очки (Трекеры) ---
    window.GWS_SAVE_TRACKER = function() {
        if (!IS_GM()) return;
        const name = (document.getElementById('gws-tr-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Например: Рассудок, Тревога или Репутация.'); return; }
        const obj = {
            id: window._gmWsUi.editingTrackerId || ('tr_' + Date.now()),
            name,
            icon: (document.getElementById('gws-tr-icon')?.value || '📊').trim(),
            scope: document.getElementById('gws-tr-scope')?.value || 'room',
            value: parseInt(document.getElementById('gws-tr-val')?.value, 10) || 0,
            min: parseInt(document.getElementById('gws-tr-min')?.value, 10) || 0,
            max: parseInt(document.getElementById('gws-tr-max')?.value, 10) || 100,
            color: document.getElementById('gws-tr-col')?.value || '#d2b278',
            visibleToPlayers: !!document.getElementById('gws-tr-vis')?.checked,
            playerEditable: !!document.getElementById('gws-tr-pled')?.checked,
            playerValues: {}
        };
        const ws = GET_WORKSHOP();
        const idx = ws.trackers.findIndex(x => x.id === obj.id);
        if (idx !== -1) {
            obj.playerValues = ws.trackers[idx].playerValues || {};
            ws.trackers[idx] = obj;
        } else {
            ws.trackers.push(obj);
        }
        window._gmWsUi.editingTrackerId = null;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_DELETE_TRACKER = function(tid) {
        if (!IS_GM() || !confirm('Удалить этот счётчик?')) return;
        const ws = GET_WORKSHOP();
        ws.trackers = ws.trackers.filter(x => x.id !== tid);
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_ADD_TRACKER_PACK = function(kind) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        const packs = {
            horror: [
                { id: 'tr_san_' + Date.now(), name: 'Рассудок', icon: '🧠', scope: 'player', value: 100, min: 0, max: 100, color: '#a855f7', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                { id: 'tr_err_' + (Date.now() + 1), name: 'Уровень Угрозы', icon: '🌑', scope: 'room', value: 10, min: 0, max: 100, color: '#ef4444', visibleToPlayers: true, playerEditable: false, playerValues: {} }
            ],
            travel: [
                { id: 'tr_day_' + Date.now(), name: 'День похода', icon: '☀️', scope: 'room', value: 1, min: 1, max: 365, color: '#f59e0b', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                { id: 'tr_sup_' + (Date.now() + 1), name: 'Припасы отряда', icon: '🍖', scope: 'room', value: 20, min: 0, max: 100, color: '#6cb878', visibleToPlayers: true, playerEditable: false, playerValues: {} }
            ],
            intrigue: [
                { id: 'tr_rep_' + Date.now(), name: 'Репутация', icon: '👑', scope: 'room', value: 0, min: -100, max: 100, color: '#38bdf8', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                { id: 'tr_sus_' + (Date.now() + 1), name: 'Подозрение стражи', icon: '🚨', scope: 'room', value: 0, min: 0, max: 10, color: '#ef4444', visibleToPlayers: true, playerEditable: false, playerValues: {} }
            ]
        };
        (packs[kind] || []).forEach(t => ws.trackers.push(t));
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Свои кнопки и Макросы ---
    window.GWS_SAVE_MACRO = function() {
        if (!IS_GM()) return;
        const label = (document.getElementById('gws-mc-label')?.value || '').trim();
        if (!label) { showMessage('⚠️ Введите текст кнопки', 'Например: Проверка Рассудка или +1 Тревога.'); return; }
        const obj = {
            id: window._gmWsUi.editingMacroId || ('mc_' + Date.now()),
            icon: (document.getElementById('gws-mc-icon')?.value || '⚡').trim(),
            label,
            color: document.getElementById('gws-mc-col')?.value || 'gold',
            audience: document.getElementById('gws-mc-aud')?.value || 'all',
            actionType: document.getElementById('gws-mc-type')?.value || 'roll',
            formula: (document.getElementById('gws-mc-form')?.value || '1к20').trim(),
            targetTrackerId: document.getElementById('gws-mc-tr')?.value || '',
            delta: parseInt(document.getElementById('gws-mc-delta')?.value, 10) || 1,
            checkSkill: document.getElementById('gws-mc-skill')?.value || 'Восприятие',
            checkDC: parseInt(document.getElementById('gws-mc-dc')?.value, 10) || 14,
            text: (document.getElementById('gws-mc-text')?.value || '').trim()
        };
        const ws = GET_WORKSHOP();
        const idx = ws.macros.findIndex(x => x.id === obj.id);
        if (idx !== -1) ws.macros[idx] = obj; else ws.macros.push(obj);
        window._gmWsUi.editingMacroId = null;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_DELETE_MACRO = function(mid) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.macros = ws.macros.filter(x => x.id !== mid);
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Свои Ассеты (Портреты, Объекты карты, Карты, Артефакты) ---
    window.GWS_SET_ASSET_TAB = function(t) { window._gmWsUi.assetTab = t; window.RENDER_GM_WORKSHOP_MODAL(); };

    window.GWS_UPLOAD_CUSTOM_ASSET = function(kind) {
        if (!IS_GM()) return;
        const maxSide = (kind === 'maps') ? 1200 : (kind === 'portraits' ? 520 : 256);
        UPLOAD_COMPRESSED_IMG(maxSide, maxSide, kind !== 'maps', (dataUrl, fileTitle) => {
            const nameInp = (document.getElementById('gws-as-name')?.value || '').trim();
            const ws = GET_WORKSHOP();
            ws.assets[kind].unshift({ id: 'as_' + Date.now(), name: nameInp || fileTitle || 'Ассет', img: dataUrl });
            SAVE_WORKSHOP(ws);
            window.RENDER_GM_WORKSHOP_MODAL();
        });
    };

    window.GWS_ADD_ASSET_URL = function(kind) {
        if (!IS_GM()) return;
        const url = (document.getElementById('gws-as-url')?.value || '').trim();
        const name = (document.getElementById('gws-as-name')?.value || '').trim() || 'Ассет по ссылке';
        if (!url || !/^https?:\/\//i.test(url)) { showMessage('⚠️ Неверная ссылка', 'Вставьте прямую ссылку https:// на картинку.'); return; }
        const ws = GET_WORKSHOP();
        ws.assets[kind].unshift({ id: 'as_' + Date.now(), name, img: url });
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_DELETE_ASSET = function(kind, id) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.assets[kind] = (ws.assets[kind] || []).filter(a => a.id !== id);
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    async function SAVE_WORKSHOP_NPC(npc, rc) {
        try {
            if (window.firebase?.apps?.length) {
                await window.firebase.database().ref(`campaign_v2/rooms/${rc}/vn_studio/npcs/${npc.id}`).set(npc);
            } else {
                const response = await fetch(`${FB_ROOT}/rooms/${encodeURIComponent(rc)}/vn_studio/npcs/${encodeURIComponent(npc.id)}.json`, {
                    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(npc)
                });
                if (!response.ok) throw new Error(`HTTP ${response.status}`);
            }
            return true;
        } catch (err) {
            showMessage('⚠️ NPC не сохранён', 'Не удалось сохранить NPC в облаке. Повторите попытку.');
            return false;
        }
    }

    window.GWS_USE_ASSET_AS_NPC = async function(assetId) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP(), a = (ws.assets.portraits || []).find(x => x.id === assetId);
        const rc = CUR_ROOM(); if (!a || !rc) return;
        const npc = {
            id: 'npc_' + Date.now(), name: a.name, role: 'Свой персонаж', race: '', attitude: 'neutral',
            voice: '', gmSecret: '', avatar: a.img, emotions: { neutral: a.img },
            defaultText: 'Приветствую путников...', choices: ['Поговорить', 'Уйти'], quickLines: [], updatedAt: Date.now()
        };
        if (!window._vnNpcsCache) window._vnNpcsCache = {};
        const list = Array.isArray(window._vnNpcsCache[rc]) ? window._vnNpcsCache[rc].slice() : [];
        if (!await SAVE_WORKSHOP_NPC(npc, rc)) return;
        list.unshift(npc); window._vnNpcsCache[rc] = list;
        showMessage('🎭 NPC создан', `«<b>${ESC(a.name)}</b>» добавлен в «🎭 Персонажи NPC»!`);
    };

    window.GWS_PLACE_ASSET_ON_MAP = function(assetId, asToken) {
        const ws = GET_WORKSHOP(), a = (ws.assets.objects || []).find(x => x.id === assetId);
        if (!a) return;
        const st = GET_MAP_STATE();
        if (asToken) {
            if (!st.tokens) st.tokens = [];
            st.tokens.push({ id: Date.now(), name: a.name, icon: '👹', img: a.img, hp: 20, maxHp: 20, ac: 13, x: 50, y: 50, isPlayer: false });
        } else {
            if (!st.pins) st.pins = [];
            st.pins.push({ id: Date.now(), x: 50, y: 50, pinType: 'note', icon: '📍', label: a.name, color: '#d2b278', actionText: a.name, customImg: a.img, hidden: false });
        }
        SAVE_MAP_STATE(st);
        CM('gm-tool-modal');
        RENDER_MAP_AREA();
        showMessage('📍 Добавлено на карту', `Объект «<b>${ESC(a.name)}</b>» появился в центре карты!`);
    };

    window.GWS_APPLY_ASSET_MAP = function(assetId) {
        const ws = GET_WORKSHOP(), a = (ws.assets.maps || []).find(x => x.id === assetId);
        if (!a) return;
        const st = GET_MAP_STATE();
        st.img = a.img;
        st.title = a.name;
        st.collisionMask = ''; st.mapCols = 0; st.mapRows = 0;
        st.revealedAreas = [];
        SAVE_MAP_STATE(st);
        CM('gm-tool-modal');
        RENDER_MAP_AREA();
    };

    window.GWS_CREATE_CUSTOM_ARTIFACT = function() {
        const name = (document.getElementById('gws-art-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название предмета/артефакта.'); return; }
        const ws = GET_WORKSHOP();
        ws.assets.items.unshift({
            id: 'art_' + Date.now(),
            name,
            type: document.getElementById('gws-art-type')?.value || 'weapon',
            stat: (document.getElementById('gws-art-stat')?.value || '').trim(),
            desc: (document.getElementById('gws-art-desc')?.value || '').trim(),
            img: (document.getElementById('gws-art-img')?.value || '').trim()
        });
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_GIVE_ARTIFACT_TO_SHOP = function(artId) {
        const ws = GET_WORKSHOP(), a = (ws.assets.items || []).find(x => x.id === artId);
        if (!a || typeof GET_SHOP_STATE !== 'function') return;
        const sh = GET_SHOP_STATE();
        if (!Array.isArray(sh.items)) sh.items = [];
        sh.items.unshift({ name: a.name, priceGp: 75, stock: 1, desc: a.desc });
        SAVE_SHOP_STATE(sh);
        showMessage('🏪 В Лавке!', `Артефакт «<b>${ESC(a.name)}</b>» добавлен на витрину Лавки (75 зм).`);
    };

    // --- Правила, Движок и Системные шаблоны ---
    window.GWS_APPLY_RULES_PRESET = function(preset) {
        if (!IS_GM()) return;
        const rc = CUR_ROOM();
        if (!rc || typeof window.GET_ROOM_META !== 'function') return;
        const meta = window.GET_ROOM_META(rc);
        meta.settings.preset = preset;
        meta.settings.inspMode = (preset === 'bg3') ? 'bg3' : 'dnd5e';
        meta.settings.mcMode = (preset === 'bg3') ? 'free' : 'dnd5e';
        meta.settings.tasksMode = 'gm_only';
        window.SAVE_ROOM_META(rc, meta);
        APPLY_ALL_WORKSHOP_LIVE();
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SAVE_RULES_FORM = function() {
        if (!IS_GM()) return;
        const rc = CUR_ROOM();
        if (!rc || typeof window.GET_ROOM_META !== 'function') return;
        const meta = window.GET_ROOM_META(rc);
        const ws = GET_WORKSHOP(rc);

        const nameVal = (document.getElementById('gws-rl-name')?.value || '').trim();
        meta.settings.inspMode = document.getElementById('gws-rl-insp')?.value === 'bg3' ? 'bg3' : 'dnd5e';
        meta.settings.mcMode = document.getElementById('gws-rl-mc')?.value || 'dnd5e';
        meta.settings.tasksMode = document.getElementById('gws-rl-tasks')?.value === 'all' ? 'all' : 'gm_only';
        meta.coMasters = (document.getElementById('gws-rl-comasters')?.value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

        const newPass = (document.getElementById('gws-rl-pass')?.value || '').trim();
        const clearPass = !!document.getElementById('gws-rl-clearpass')?.checked;
        const hashFn = (typeof HASH_PASSWORD === 'function') ? HASH_PASSWORD : (s => 'h_' + s.length);
        if (clearPass) meta.passHash = '';
        else if (newPass) meta.passHash = hashFn(`${rc}:${newPass}`);

        if (document.getElementById('gws-eng-crit')) ws.engine.critRule = document.getElementById('gws-eng-crit').value;
        if (document.getElementById('gws-eng-xp')) ws.engine.xpMult = parseFloat(document.getElementById('gws-eng-xp').value) || 1;
        if (document.getElementById('gws-eng-death')) ws.engine.deathRule = document.getElementById('gws-eng-death').value;
        if (document.getElementById('gws-eng-nat1')) ws.engine.nat1Fail = !!document.getElementById('gws-eng-nat1').checked;

        if (nameVal) {
            const rooms = GET_ROOMS();
            const r = rooms.find(x => String(x.code) === rc);
            if (r) { r.name = nameVal; SAVE_ROOMS(rooms); }
        }
        window.SAVE_ROOM_META(rc, meta);
        SAVE_WORKSHOP(ws, rc);
        showMessage('✅ Правила и движок сохранены', 'Настройки комнаты обновлены для всех игроков.');
    };

    window.GWS_APPLY_SYSTEM_TEMPLATE = function(tplKey) {
        if (!IS_GM() || !SYSTEM_TEMPLATES[tplKey]) return;
        if (!confirm(`Применить шаблон «${SYSTEM_TEMPLATES[tplKey].label}» к текущей комнате? Это обновит оформление, счётчики и макросы.`)) return;
        const ws = GET_WORKSHOP();
        SYSTEM_TEMPLATES[tplKey].apply(ws);
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
        showMessage('✅ Шаблон применён', `Комната перенастроена под «<b>${ESC(SYSTEM_TEMPLATES[tplKey].label)}</b>»!`);
    };

    window.GWS_EXPORT_WORKSHOP_PRESET = function() {
        const ws = GET_WORKSHOP();
        const blob = new Blob([JSON.stringify(ws, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `workshop_preset_room_${CUR_ROOM() || 'custom'}.json`;
        a.click();
    };

    window.GWS_IMPORT_WORKSHOP_PRESET = function() {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = ev => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    SAVE_WORKSHOP(MERGE_WORKSHOP(parsed));
                    window.RENDER_GM_WORKSHOP_MODAL();
                    showMessage('✅ Пресет загружен', 'Все настройки Мастерской, цвета, счётчики и кнопки применены к этой комнате!');
                } catch (err) {
                    showMessage('⚠️ Ошибка файла', 'Не удалось прочитать JSON-пресет Мастерской.');
                }
            };
            r.readAsText(f);
        };
        inp.click();
    };

    // --- Сценарий, Блокнот, Генераторы ---
    window.GWS_SAVE_CHAPTER = function() {
        if (!IS_GM()) return;
        const title = (document.getElementById('gws-ch-title')?.value || '').trim();
        if (!title) { showMessage('⚠️ Введите название', 'Укажите название главы.'); return; }
        const obj = {
            title,
            notes: (document.getElementById('gws-ch-notes')?.value || '').trim(),
            status: document.getElementById('gws-ch-status')?.value || 'draft',
            sceneId: document.getElementById('gws-ch-scene')?.value || '',
            npcId: document.getElementById('gws-ch-npc')?.value || '',
            updatedAt: Date.now()
        };
        const ws = GET_WORKSHOP();
        if (window._gmWsUi.editingChapterId) {
            const ex = ws.chapters.find(c => c.id === window._gmWsUi.editingChapterId);
            if (!ex) {
                showMessage('⚠️ Глава удалена', 'Редактируемая глава больше не существует. Обновите список глав.');
                return;
            }
            Object.assign(ex, obj);
            window._gmWsUi.editingChapterId = null;
        } else {
            ws.chapters.push(Object.assign({ id: 'ch_' + Date.now() }, obj));
        }
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_DELETE_CHAPTER = function(chId) {
        if (!IS_GM() || !confirm('Удалить эту главу?')) return;
        const ws = GET_WORKSHOP();
        ws.chapters = ws.chapters.filter(c => c.id !== chId);
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_LAUNCH_CHAPTER = function(chId) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP(), ch = ws.chapters.find(c => c.id === chId);
        if (!ch) return;
        ws.chapters.forEach(x => { if (x.status === 'active') x.status = 'done'; });
        ch.status = 'active';
        SAVE_WORKSHOP(ws);
        if (ch.sceneId && typeof window.GM_LOAD_SCENE === 'function') window.GM_LOAD_SCENE(ch.sceneId);
        if (ch.npcId && typeof window.VN_START_SCENE_WITH_NPC === 'function') window.VN_START_SCENE_WITH_NPC(ch.npcId);
        else CM('gm-tool-modal');
        LOG_COMBAT_TO_CHAT(`🎬 Начинается глава: «${ch.title}»!`);
    };

    window.GWS_SAVE_CLOUD_NOTES = function() {
        if (!IS_GM()) return;
        const val = document.getElementById('gws-cloud-notes-area')?.value || '';
        const ws = GET_WORKSHOP();
        ws.gmSecretNotes = val;
        localStorage.setItem('dnd_gm_secret_notes', val);
        SAVE_WORKSHOP(ws);
        showMessage('💾 Блокнот сохранён', 'Секретные заметки синхронизированы в облаке комнаты.');
    };

    window.GWS_GEN_RANDOM_NPC = function() {
        const pick = a => a[Math.floor(Math.random() * a.length)];
        let avatar = '', emotions = {};
        if (window.NPC_ASSETS?.sets?.length) { const s = pick(window.NPC_ASSETS.sets); avatar = s.preview || ''; emotions = Object.assign({}, s.emotions || {}); }
        else if (window.NPC_ASSETS?.avatars?.length) { avatar = pick(window.NPC_ASSETS.avatars); emotions = { neutral: avatar }; }
        window._gmWsUi.genNpc = { name: `${pick(GEN_FIRST_NAMES)} ${pick(GEN_SURNAMES)}`, role: pick(GEN_ROLES), race: pick(GEN_RACES), quirk: pick(GEN_QUIRKS), motive: pick(GEN_MOTIVES), avatar, emotions };
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_ADD_GEN_NPC_TO_STUDIO = async function() {
        if (!IS_GM() || !window._gmWsUi.genNpc) return;
        const g = window._gmWsUi.genNpc, rc = CUR_ROOM(); if (!rc) return;
        const npc = {
            id: 'npc_' + Date.now(), name: g.name, role: g.role, race: g.race,
            attitude: /трактирщик|торговец/i.test(g.role) ? 'merchant' : 'neutral',
            voice: g.quirk, gmSecret: g.motive, avatar: g.avatar, emotions: g.emotions,
            defaultText: `Приветствую, путники. Я ${g.name}. Чем могу помочь?`,
            choices: ['Расспросить о слухах', 'Предложить дело', 'Уйти'], quickLines: [], updatedAt: Date.now()
        };
        if (!window._vnNpcsCache) window._vnNpcsCache = {};
        const list = Array.isArray(window._vnNpcsCache[rc]) ? window._vnNpcsCache[rc].slice() : [];
        if (!await SAVE_WORKSHOP_NPC(npc, rc)) return;
        list.unshift(npc); window._vnNpcsCache[rc] = list;
        showMessage('✅ Добавлен в «🎭 Персонажи NPC»', `«<b>${ESC(g.name)}</b>» сохранён в комнату!`);
    };

    window.GWS_GEN_RANDOM_RUMOR = function() { window._gmWsUi.genRumor = GEN_RUMORS[Math.floor(Math.random() * GEN_RUMORS.length)]; window.RENDER_GM_WORKSHOP_MODAL(); };
    window.GWS_SEND_RUMOR_TO_TASKS = function() {
        if (!IS_GM() || !window._gmWsUi.genRumor) return;
        const cur = localStorage.getItem('dnd_tasks') || '';
        localStorage.setItem('dnd_tasks', (cur ? cur + '\n' : '') + '• [Слух] ' + window._gmWsUi.genRumor);
        if (typeof LDT === 'function') LDT();
        if (typeof RENDER_GM_LEFT_COLUMN === 'function') RENDER_GM_LEFT_COLUMN();
        showMessage('📋 Добавлено', 'Слух добавлен в список задач отряда.');
    };
    window.GWS_GEN_RANDOM_LOOT = function() {
        const cs = GC(), rc = CUR_ROOM();
        const idxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
        const avgLv = idxs.length ? Math.round(idxs.reduce((s, i) => s + (cs[i]?.level || 1), 0) / idxs.length) : 1;
        const gold = Math.max(5, (Math.floor(Math.random() * 15) + 5) * avgLv * 2);
        const cat = (gameData.items && Array.isArray(gameData.items.catalog)) ? gameData.items.catalog : [];
        const items = [];
        for (let i = 0; i < 2 && cat.length; i++) items.push(cat[Math.floor(Math.random() * cat.length)].name);
        window._gmWsUi.genLoot = { gold, items, avgLv };
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // ================================================================
    // 7. ОТРИСОВКА ПОЛНОЦЕННОГО ОКНА МАСТЕРСКОЙ (АДАПТИВНО ПОД РЕЖИМ!)
    // ================================================================
    window.RENDER_GM_WORKSHOP_MODAL = function() {
        ENSURE_GM_WS_CSS();
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '1120px';

        const rc = CUR_ROOM();
        const ws = GET_WORKSHOP(rc);
        const tier = ws.tier || 'normal';
        const th = ws.theme;
        const lay = ws.layout;
        const eng = ws.engine;
        const room = (typeof GET_ROOMS === 'function' ? GET_ROOMS() : []).find(r => String(r.code) === rc) || { code: rc, name: 'Кампания' };
        const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(rc) : { settings: {}, coMasters: [] };

        const npcs = (window._vnNpcsCache?.[rc]) || (typeof GET_NPCS === 'function' ? GET_NPCS() : []);
        const scenes = (window._roomScenesCache?.[rc]) || [];
        const bestiary = (typeof GET_BESTIARY === 'function') ? GET_BESTIARY() : [];
        const events = (typeof GET_PREPARED_EVENTS === 'function') ? GET_PREPARED_EVENTS() : [];
        const sqs = (window._secretQuestsCache?.[rc]) || [];
        const partyIdxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : GC().map((_, i) => i);

        // Вкладки зависят от выбранной глубины: Лёгкий (3), Нормальный (6), Профи (все 10!)
        const allTabs = [
            { id: 'overview',   lbl: '📊 Обзор и Студии',      min: 'easy' },
            { id: 'theme',      lbl: '🎨 Визуал, Фон и Цвета', min: 'normal' },
            { id: 'layout',     lbl: '📐 Макет и Блоки',       min: 'pro' },
            { id: 'trackers',   lbl: `📊 Счётчики (${ws.trackers.length})`, min: 'pro' },
            { id: 'macros',     lbl: `🔘 Свои кнопки (${ws.macros.length})`, min: 'pro' },
            { id: 'assets',     lbl: '📦 Свои Ассеты',         min: 'pro' },
            { id: 'rules',      lbl: '⚙️ Правила и Движок',    min: 'easy' },
            { id: 'chapters',   lbl: '🎬 Сценарий и Блокнот',  min: 'normal' },
            { id: 'generators', lbl: '🎲 Генераторы ГМ',       min: 'easy' },
            { id: 'templates',  lbl: '💾 Шаблоны системы',     min: 'normal' }
        ];
        const tierRank = { easy: 1, normal: 2, pro: 3 };
        const visibleTabs = allTabs.filter(t => tierRank[tier] >= tierRank[t.min]);
        if (!visibleTabs.some(t => t.id === window._gmWsUi.tab)) window._gmWsUi.tab = 'overview';
        const tab = window._gmWsUi.tab;

        let bodyHTML = '';

        // 1. ОБЗОР + ПЕРЕКЛЮЧАТЕЛЬ РЕЖИМА ГЛУБИНЫ
        if (tab === 'overview') {
            const toolCard = (icon, title, sub, js) => `
                <button data-custom-bg="1" class="gws-soft-btn" onclick="${js}" style="padding:10px 11px !important; text-align:left !important; display:flex; align-items:center; gap:9px; border-radius:9px !important;">
                    <span style="font-size:1.45rem;">${icon}</span>
                    <div><div style="font-weight:700; color:var(--ui-accent,#d2b278);">${title}</div><small style="color:var(--ui-muted,#9a9286);">${sub}</small></div>
                </button>`;

            bodyHTML = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🎚️ Режим глубины Мастерской этой комнаты</b>
                    <div class="gws-tier-grid">
                        ${['easy', 'normal', 'pro'].map(tid => {
                            const tm = TIER_META[tid];
                            return `
                                <div class="gws-preset-card ${tier === tid ? 'is-selected' : ''}" onclick="GWS_SWITCH_ROOM_TIER('${tid}')">
                                    <div style="font-weight:800; color:var(--ui-accent,#e6c88c);">${tm.icon} ${tm.name}</div>
                                    <small style="color:var(--ui-muted,#bbb); line-height:1.35;">${tm.desc}</small>
                                </div>`;
                        }).join('')}
                    </div>
                </div>

                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:9px;">🧰 Студии и инструменты кампании #${ESC(rc)}</b>
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(205px, 1fr)); gap:8px;">
                        ${toolCard('🎭', 'Персонажи NPC', `В базе: ${npcs.length} • Новелла`, 'OPEN_GM_NPC_MODAL()')}
                        ${toolCard('🗺️', 'Библиотека сцен', `Локаций: ${scenes.length}/12`, 'OPEN_GM_SCENES_MODAL()')}
                        ${toolCard('🎨', 'Редактор карт', 'Конструктор локаций', 'CM(\'gm-tool-modal\'); OPEN_GM_MAP_BUILDER();')}
                        ${toolCard('👹', 'Бестиарий и Фишки', `Монстров: ${bestiary.length}`, 'OPEN_GM_BESTIARY_MODAL()')}
                        ${toolCard('🏪', 'Лавка торговца', 'Товары, цены, шаблоны', 'OPEN_GM_SHOP_MODAL()')}
                        ${toolCard('⚒️', 'Крафт и Рецепты', 'Алхимия, кузня, чары', 'if(typeof OPEN_GM_CRAFT_MODAL===\'function\') OPEN_GM_CRAFT_MODAL();')}
                        ${toolCard('📖', 'Лорбук', 'Статьи и тайны мира', 'CM(\'gm-tool-modal\'); OPEN_GM_LORE_MODAL();')}
                        ${toolCard('⚡', 'События', `Заготовок: ${events.length}`, 'OPEN_GM_EVENTS_MODAL()')}
                        ${toolCard('🕵️', 'Тайные квесты', `Выдано: ${sqs.length}`, 'if(typeof OPEN_GM_SECRET_QUESTS_MODAL===\'function\') OPEN_GM_SECRET_QUESTS_MODAL();')}
                    </div>
                </div>`;
        }

        // 2. ВИЗУАЛ, ФОН, ЦВЕТА И ШРИФТЫ
        else if (tab === 'theme') {
            const palOpts = Object.entries(ROOM_PALETTES).map(([k, p]) => `<option value="${k}" ${th.palette === k ? 'selected' : ''}>${p.label}</option>`).join('');
            const c = th.colors || DEFAULT_WORKSHOP().theme.colors;
            const colPick = (k, lbl) => `
                <label style="display:flex; align-items:center; justify-content:space-between; gap:6px; background:var(--ui-panel,#221f1c); padding:6px 8px; border-radius:7px; border:1px solid var(--ui-border,#3e372f); font-size:0.78rem;">
                    <span>${lbl}</span>
                    <input type="color" value="${ESC(c[k] || '#221f1c')}" oninput="GWS_SET_CUSTOM_COLOR('${k}', this.value)" style="width:32px; height:26px; padding:1px; background:transparent; border:1px solid #666; border-radius:5px; cursor:pointer;">
                </label>`;

            bodyHTML = `
                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">🎨 Шапка, эмблема и баннер комнаты</b>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${ROOM_EMBLEMS.map(em => `<button data-custom-bg="1" class="gws-soft-btn ${th.emblem === em ? 'is-active' : ''}" style="padding:4px 8px !important; font-size:1rem !important;" onclick="GWS_SET_THEME_FIELD('emblem','${em}')">${em}</button>`).join('')}
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${ROOM_BANNERS.map(b => `<button data-custom-bg="1" class="gws-soft-btn ${th.bannerId === b.id ? 'is-active' : ''}" onclick="GWS_SET_THEME_FIELD('bannerId','${b.id}')">${b.label}</button>`).join('')}
                        <button data-custom-bg="1" class="gws-soft-btn ${th.bannerId === 'custom' ? 'is-active' : ''}" onclick="GWS_UPLOAD_BANNER_IMG()">📷 Своя шапка</button>
                    </div>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1.3fr 1fr; gap:10px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Подзаголовок комнаты:</small><input type="text" id="gws-th-sub" value="${ESC(th.subtitle || '')}" placeholder="Хроники павшей Империи..." style="width:100%; padding:7px 9px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Цветовая палитра:</small><select onchange="GWS_SET_THEME_FIELD('palette', this.value)" style="width:100%; padding:7px; margin-top:3px;">${palOpts}</select></div>
                    </div>
                </div>

                ${tier === 'pro' ? `
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">🖼️ Задний фон всей комнаты (Обои стола)</b>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            <button class="btn-small btn-save" onclick="GWS_UPLOAD_PAGE_BG()">📷 Загрузить фон с ПК</button>
                            <input type="url" id="gws-th-bgurl" value="${ESC((th.pageBgImg && !th.pageBgImg.startsWith('data:')) ? th.pageBgImg : '')}" placeholder="Или прямая ссылка https:// на картинку фона..." style="flex:1; min-width:200px; padding:6px 9px;">
                            ${th.pageBgImg ? `<button class="btn-small btn-danger" onclick="GWS_CLEAR_PAGE_BG()">✕ Убрать фон</button>` : ''}
                        </div>
                        <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:12px;">
                            <label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Затемнение фона (чтобы текст легко читался): <b>${th.pageBgDim ?? 72}%</b><input type="range" id="gws-th-dim" min="25" max="92" value="${th.pageBgDim ?? 72}" style="width:100%; margin-top:4px;"></label>
                            <label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Размытие фона: <b>${th.pageBgBlur ?? 2}px</b><input type="range" id="gws-th-blur" min="0" max="10" value="${th.pageBgBlur ?? 2}" style="width:100%; margin-top:4px;"></label>
                        </div>
                    </div>

                    <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">🖌️ Свои цвета, шрифт и форма панелей (Профи)</b>
                        <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:7px;">
                            ${colPick('bg', 'Фон')}
                            ${colPick('panel', 'Панели')}
                            ${colPick('panel2', 'Внутр. блоки')}
                            ${colPick('border', 'Рамки')}
                            ${colPick('accent', 'Акцент')}
                            ${colPick('text', 'Текст')}
                            ${colPick('btnBg', 'Кнопки')}
                        </div>
                        <div class="gws-grid-2" style="display:grid; grid-template-columns:1.2fr 1fr; gap:10px;">
                            <div><small style="color:var(--ui-muted,#aaa);">Шрифт комнаты:</small><select id="gws-th-font" style="width:100%; padding:7px; margin-top:3px;">${Object.entries(FONT_PRESETS).map(([k, f]) => `<option value="${k}" ${th.font === k ? 'selected' : ''}>${f.label}</option>`).join('')}</select></div>
                            <div><small style="color:var(--ui-muted,#aaa);">Скругление углов панелей:</small><select id="gws-th-radius" style="width:100%; padding:7px; margin-top:3px;"><option value="4" ${th.radius === 4 ? 'selected' : ''}>Острые (4px — техно)</option><option value="10" ${th.radius === 10 ? 'selected' : ''}>Стандарт (10px)</option><option value="16" ${th.radius === 16 ? 'selected' : ''}>Мягкие (16px)</option></select></div>
                        </div>
                    </div>` : ''}

                <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:700; color:var(--ui-accent,#d2b278);">
                        <input type="checkbox" id="gws-th-wel-on" ${th.welcomeEnabled ? 'checked' : ''} style="width:auto;">
                        <span>📜 Приветственная «Вводная» при входе игрока</span>
                    </label>
                    <input type="text" id="gws-th-wel-title" value="${ESC(th.welcomeTitle || '')}" placeholder="Заголовок вводной..." style="width:100%; padding:7px 9px;">
                    <textarea id="gws-th-wel-text" style="width:100%; min-height:78px; padding:8px 10px;" placeholder="Пролог, атмосфера мира, домашние правила...">${ESC(th.welcomeText || '')}</textarea>
                    <div style="display:flex; gap:8px; justify-content:flex-end;">
                        ${th.welcomeText ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_OPEN_WELCOME_MODAL(true)">👁️ Предпросмотр</button>` : ''}
                        <button class="btn-save" onclick="GWS_SAVE_THEME_FULL()">💾 Сохранить и применить визуал</button>
                    </div>
                </div>`;
        }

        // 3. МАКЕТ, РАСПОЛОЖЕНИЕ, БЛОКИ И ВАЛЮТА (ПРОФИ)
        else if (tab === 'layout') {
            bodyHTML = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:9px;">📐 Расположение колонок игрового стола</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px; margin-bottom:10px;">
                        ${LAYOUT_PRESETS.map(lp => `
                            <div class="gws-preset-card ${lay.mode === lp.id ? 'is-selected' : ''}" onclick="GWS_SET_LAYOUT_MODE('${lp.id}')">
                                <b style="color:var(--ui-accent,#e6c88c);">${lp.icon} ${lp.name}</b>
                                <small style="color:var(--ui-muted,#bbb);">${lp.desc}</small>
                            </div>`).join('')}
                    </div>
                    <label style="font-size:0.84rem; color:var(--ui-muted,#aaa);">Высота окна Карты (пикселей): <b>${lay.mapHeight || 410}px</b>
                        <input type="range" id="gws-lay-maph" min="320" max="660" step="10" value="${lay.mapHeight || 410}" style="width:100%; margin-top:4px;">
                    </label>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:9px;">
                    <b style="color:var(--ui-accent,#d2b278);">🏷️ Переименование и видимость блоков интерфейса</b>
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(155px, 1fr)); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Лорбук»:</small><input type="text" id="gws-lbl-lore" value="${ESC(th.labels?.lore || '')}" placeholder="Лорбук" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Задачи»:</small><input type="text" id="gws-lbl-tasks" value="${ESC(th.labels?.tasks || '')}" placeholder="Задачи" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Отряд»:</small><input type="text" id="gws-lbl-party" value="${ESC(th.labels?.party || '')}" placeholder="Отряд" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Карта»:</small><input type="text" id="gws-lbl-map" value="${ESC(th.labels?.map || '')}" placeholder="Карта" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Чат»:</small><input type="text" id="gws-lbl-chat" value="${ESC(th.labels?.chat || '')}" placeholder="Чат" style="width:100%; padding:6px; margin-top:3px;"></div>
                    </div>
                    <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.84rem;">
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="gws-th-hidetasks" ${th.hideTasks ? 'checked' : ''} style="width:auto;"> Скрыть «Задачи» у игроков</label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="gws-th-hideparty" ${th.hideParty ? 'checked' : ''} style="width:auto;"> Скрыть «Отряд» у игроков</label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="gws-th-hiderest" ${th.hideRest ? 'checked' : ''} style="width:auto;"> Скрыть кнопки Отдыха у игроков</label>
                    </div>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                    <b style="color:var(--ui-accent,#d2b278);">🪙 Своя система валюты сеттинга</b>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Крупная (вместо «зм»):</small><input type="text" id="gws-cur-gp" value="${ESC(eng.currency?.gp || 'зм')}" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Средняя (вместо «см»):</small><input type="text" id="gws-cur-sp" value="${ESC(eng.currency?.sp || 'см')}" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Мелкая (вместо «мм»):</small><input type="text" id="gws-cur-cp" value="${ESC(eng.currency?.cp || 'мм')}" style="width:100%; padding:6px; margin-top:3px;"></div>
                    </div>
                    <div style="text-align:right; margin-top:4px;"><button class="btn-save" onclick="GWS_SAVE_LAYOUT_FORM()">💾 Сохранить макет и блоки</button></div>
                </div>`;
        }

        // 4. СВОИ СЧЁТЧИКИ И ОЧКИ (ПРОФИ)
        else if (tab === 'trackers') {
            const ed = window._gmWsUi.editingTrackerId ? ws.trackers.find(x => x.id === window._gmWsUi.editingTrackerId) : null;
            const cs = GC();

            const listHTML = ws.trackers.map(t => {
                let perPlayerCtrl = '';
                if (t.scope === 'player') {
                    perPlayerCtrl = `<div style="margin-top:7px; padding-top:7px; border-top:1px dashed var(--ui-border,#3e372f); display:flex; flex-direction:column; gap:4px;">` +
                        partyIdxs.filter(i => cs[i]).map(i => {
                            const ch = cs[i], hk = String(ch.id || ('idx_' + i));
                            const val = (t.playerValues && t.playerValues[hk] !== undefined) ? t.playerValues[hk] : t.value;
                            return `<div style="display:flex; justify-content:space-between; align-items:center; font-size:0.8rem;">
                                <span>👤 ${ESC(ch.name)}</span>
                                <span style="display:inline-flex; gap:4px; align-items:center;">
                                    <button class="btn-small" style="padding:1px 6px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', -5, '${ESC_JS(hk)}')">−5</button>
                                    <button class="btn-small" style="padding:1px 6px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', -1, '${ESC_JS(hk)}')">−</button>
                                    <b>${val}/${t.max}</b>
                                    <button class="btn-small btn-save" style="padding:1px 6px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', 1, '${ESC_JS(hk)}')">+</button>
                                    <button class="btn-small btn-save" style="padding:1px 6px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', 5, '${ESC_JS(hk)}')">+5</button>
                                </span></div>`;
                        }).join('') + `</div>`;
                }
                return `
                    <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-left:4px solid ${ESC(t.color || '#d2b278')}; border-radius:9px; padding:9px 11px; margin-bottom:8px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                            <div>
                                <b style="color:${ESC(t.color || '#e6c88c')};">${ESC(t.icon)} ${ESC(t.name)}</b>
                                <small style="color:var(--ui-muted,#888); margin-left:5px;">(${t.scope === 'player' ? 'Личный на игрока' : 'Общий на комнату'} • ${t.min}..${t.max})</small>
                            </div>
                            <div style="display:flex; gap:5px; align-items:center;">
                                ${t.scope !== 'player' ? `<button class="btn-small" style="padding:2px 7px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', -1)">−</button><b>${t.value}</b><button class="btn-small btn-save" style="padding:2px 7px;" onclick="GWS_STEP_TRACKER('${ESC_JS(t.id)}', 1)">+</button>` : ''}
                                <button class="btn-small" style="padding:2px 7px;" onclick="window._gmWsUi.editingTrackerId='${ESC_JS(t.id)}'; RENDER_GM_WORKSHOP_MODAL();">✏️</button>
                                <button class="btn-small btn-danger" style="padding:2px 7px;" onclick="GWS_DELETE_TRACKER('${ESC_JS(t.id)}')">🗑️</button>
                            </div>
                        </div>
                        ${perPlayerCtrl}
                    </div>`;
            }).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.86rem;">Счётчиков пока нет — добавьте свой слева или выберите готовый набор выше!</div>';

            bodyHTML = `
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <small style="color:var(--ui-muted,#888);">Готовые наборы счётчиков:</small>
                    <button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_ADD_TRACKER_PACK('horror')">🧠 Рассудок + Угроза</button>
                    <button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_ADD_TRACKER_PACK('travel')">☀️ Дни + Припасы</button>
                    <button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_ADD_TRACKER_PACK('intrigue')">👑 Репутация + Тревога</button>
                </div>

                <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1.25fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать счётчик' : '➕ Новый счётчик / шкала'}</b>
                        <div style="display:flex; gap:6px;">
                            <input type="text" id="gws-tr-icon" value="${ESC(ed?.icon || '🧠')}" style="width:52px; padding:6px; text-align:center !important;">
                            <input type="text" id="gws-tr-name" value="${ESC(ed?.name || '')}" placeholder="Название (Рассудок, Мана, Тревога...)" style="flex:1; padding:7px 9px;">
                            <input type="color" id="gws-tr-col" value="${ESC(ed?.color || '#a855f7')}" style="width:38px; height:36px; padding:2px; background:transparent; border:1px solid #666; border-radius:7px;">
                        </div>
                        <select id="gws-tr-scope" style="padding:7px;">
                            <option value="room" ${!ed || ed.scope === 'room' ? 'selected' : ''}>🏰 Общий для всей комнаты (над картой)</option>
                            <option value="player" ${ed?.scope === 'player' ? 'selected' : ''}>👤 Личный у каждого игрока (в карточке героя)</option>
                        </select>
                        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
                            <div><small style="color:var(--ui-muted,#aaa);">Старт:</small><input type="number" id="gws-tr-val" value="${ed ? ed.value : 50}" style="width:100%; padding:6px;"></div>
                            <div><small style="color:var(--ui-muted,#aaa);">Мин:</small><input type="number" id="gws-tr-min" value="${ed ? ed.min : 0}" style="width:100%; padding:6px;"></div>
                            <div><small style="color:var(--ui-muted,#aaa);">Макс:</small><input type="number" id="gws-tr-max" value="${ed ? ed.max : 100}" style="width:100%; padding:6px;"></div>
                        </div>
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="gws-tr-vis" ${!ed || ed.visibleToPlayers !== false ? 'checked' : ''} style="width:auto;"> Виден игрокам</label>
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="gws-tr-pled" ${ed?.playerEditable ? 'checked' : ''} style="width:auto;"> Игроки могут сами менять (− / +)</label>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-save" style="flex:1;" onclick="GWS_SAVE_TRACKER()">${ed ? '💾 Сохранить' : '➕ Добавить счётчик'}</button>
                            ${ed ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="window._gmWsUi.editingTrackerId=null; RENDER_GM_WORKSHOP_MODAL();">Отмена</button>` : ''}
                        </div>
                    </div>

                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">📊 Активные счётчики комнаты (${ws.trackers.length})</b>
                        <div style="max-height:360px; overflow-y:auto;">${listHTML}</div>
                    </div>
                </div>`;
        }

        // 5. СВОИ КНОПКИ И МАКРОСЫ (ПРОФИ)
        else if (tab === 'macros') {
            const ed = window._gmWsUi.editingMacroId ? ws.macros.find(x => x.id === window._gmWsUi.editingMacroId) : null;
            const trOpts = '<option value="">— Выберите счётчик —</option>' + ws.trackers.map(t => `<option value="${ESC(t.id)}" ${ed?.targetTrackerId === t.id ? 'selected' : ''}>${ESC(t.icon)} ${ESC(t.name)}</option>`).join('');
            const skills = gameData.allSkills || ['Восприятие', 'Скрытность', 'Расследование', 'Убеждение', 'Атлетика', 'Магия'];

            const mCards = ws.macros.map(m => `
                <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:9px 11px; margin-bottom:7px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div>
                        <span class="gws-macro-btn gws-mcol-${ESC(m.color || 'gold')}" style="display:inline-block; padding:3px 9px !important; font-size:0.8rem !important; margin-right:6px;">${ESC(m.icon)} ${ESC(m.label)}</span>
                        <small style="color:var(--ui-muted,#888);">${m.audience === 'gm' ? '👑 Только ГМ' : (m.audience === 'players' ? '⚔️ Игрокам' : '👥 Всем')}</small>
                    </div>
                    <div style="display:flex; gap:5px;">
                        <button class="btn-small btn-save" style="padding:3px 8px;" onclick="GWS_RUN_MACRO('${ESC_JS(m.id)}')">▶️ Тест</button>
                        <button class="btn-small" style="padding:3px 7px;" onclick="window._gmWsUi.editingMacroId='${ESC_JS(m.id)}'; RENDER_GM_WORKSHOP_MODAL();">✏️</button>
                        <button class="btn-small btn-danger" style="padding:3px 7px;" onclick="GWS_DELETE_MACRO('${ESC_JS(m.id)}')">🗑️</button>
                    </div>
                </div>`).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.85rem;">Кнопок пока нет — создайте макросы слева, и они появятся прямо на игровом столе!</div>';

            bodyHTML = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.1fr 1.1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать кнопку' : '➕ Создать свою кнопку действия'}</b>
                        <div style="display:flex; gap:6px;">
                            <input type="text" id="gws-mc-icon" value="${ESC(ed?.icon || '🎲')}" style="width:52px; padding:6px; text-align:center !important;">
                            <input type="text" id="gws-mc-label" value="${ESC(ed?.label || '')}" placeholder="Название кнопки..." style="flex:1; padding:7px 9px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <select id="gws-mc-col" style="padding:6px;">
                                <option value="gold" ${!ed || ed.color === 'gold' ? 'selected' : ''}>🟡 Золотая</option>
                                <option value="green" ${ed?.color === 'green' ? 'selected' : ''}>🟢 Зелёная</option>
                                <option value="red" ${ed?.color === 'red' ? 'selected' : ''}>🔴 Красная</option>
                                <option value="blue" ${ed?.color === 'blue' ? 'selected' : ''}>🔵 Синяя</option>
                                <option value="purple" ${ed?.color === 'purple' ? 'selected' : ''}>🟣 Фиолетовая</option>
                            </select>
                            <select id="gws-mc-aud" style="padding:6px;">
                                <option value="all" ${!ed || ed.audience === 'all' ? 'selected' : ''}>👥 Видна всем</option>
                                <option value="gm" ${ed?.audience === 'gm' ? 'selected' : ''}>👑 Только ГМ</option>
                                <option value="players" ${ed?.audience === 'players' ? 'selected' : ''}>⚔️ Только Игрокам</option>
                            </select>
                        </div>
                        <select id="gws-mc-type" style="padding:7px;">
                            <option value="roll" ${!ed || ed.actionType === 'roll' ? 'selected' : ''}>🎲 Бросок формулы (напр. 1к100, 2к6+3)</option>
                            <option value="tracker" ${ed?.actionType === 'tracker' ? 'selected' : ''}>📊 Изменить счётчик комнаты (+/−)</option>
                            <option value="check" ${ed?.actionType === 'check' ? 'selected' : ''}>🎯 Быстрая проверка навыка (Сл)</option>
                            <option value="event" ${ed?.actionType === 'event' ? 'selected' : ''}>📣 Атмосферное объявление / Событие</option>
                        </select>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <input type="text" id="gws-mc-form" value="${ESC(ed?.formula || '1к20')}" placeholder="Формула (1к100)" style="padding:6px 8px;">
                            <input type="number" id="gws-mc-delta" value="${ed ? ed.delta : 1}" placeholder="Шаг счётчика" style="padding:6px 8px;">
                        </div>
                        <select id="gws-mc-tr" style="padding:6px;">${trOpts}</select>
                        <div style="display:grid; grid-template-columns:1.3fr 70px; gap:6px;">
                            <select id="gws-mc-skill" style="padding:6px;">${skills.map(s => `<option value="${s}" ${ed?.checkSkill === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
                            <input type="number" id="gws-mc-dc" value="${ed?.checkDC || 14}" min="5" max="30" style="padding:6px;">
                        </div>
                        <input type="text" id="gws-mc-text" value="${ESC(ed?.text || '')}" placeholder="Текст описания / объявления в чат..." style="padding:7px 9px;">
                        <div style="display:flex; gap:6px;">
                            <button class="btn-save" style="flex:1;" onclick="GWS_SAVE_MACRO()">${ed ? '💾 Сохранить кнопку' : '➕ Добавить на стол'}</button>
                            ${ed ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="window._gmWsUi.editingMacroId=null; RENDER_GM_WORKSHOP_MODAL();">Отмена</button>` : ''}
                        </div>
                    </div>

                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🔘 Кнопки на игровом столе (${ws.macros.length})</b>
                        <div style="max-height:360px; overflow-y:auto;">${mCards}</div>
                    </div>
                </div>`;
        }

        // 6. СВОИ АССЕТЫ И КОНТЕНТ КОМНАТЫ (ПРОФИ)
        else if (tab === 'assets') {
            const at = window._gmWsUi.assetTab || 'portraits';
            const aTabBtn = (id, lbl) => `<button data-custom-bg="1" class="gws-soft-btn ${at === id ? 'is-active' : ''}" onclick="GWS_SET_ASSET_TAB('${id}')">${lbl}</button>`;

            let inner = '';
            if (at === 'items') {
                const arts = ws.assets.items || [];
                inner = `
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">⚔️ Конструктор авторских предметов / артефактов</b>
                        <div style="display:grid; grid-template-columns:1.3fr 1fr 1fr; gap:7px;">
                            <input type="text" id="gws-art-name" placeholder="Название (Клинок Ошибки)" style="padding:7px 9px;">
                            <select id="gws-art-type" style="padding:7px;"><option value="weapon">⚔️ Оружие</option><option value="armor">🛡️ Доспех</option><option value="potion">🧪 Зелье</option><option value="accessory">💍 Артефакт</option></select>
                            <input type="text" id="gws-art-stat" placeholder="1к10 / КБ 17 / 3к6" style="padding:7px 9px;">
                        </div>
                        <input type="url" id="gws-art-img" placeholder="Ссылка на иконку PNG (необязательно)" style="padding:6px 9px;">
                        <textarea id="gws-art-desc" style="min-height:56px; padding:7px 9px;" placeholder="Особые свойства, лор, проклятие..."></textarea>
                        <button class="btn-save" onclick="GWS_CREATE_CUSTOM_ARTIFACT()">💾 Добавить артефакт в библиотеку комнаты</button>
                    </div>
                    <div class="gws-asset-grid">
                        ${arts.map(a => `
                            <div class="gws-asset-card">
                                ${a.img ? `<img src="${ESC(a.img)}" style="height:64px; object-fit:contain; margin:0 auto;">` : `<div style="font-size:2rem;">${a.type === 'weapon' ? '⚔️' : (a.type === 'armor' ? '🛡️' : '💍')}</div>`}
                                <b style="font-size:0.84rem; color:var(--ui-accent,#e6c88c);">${ESC(a.name)}</b>
                                <small style="color:var(--ui-muted,#aaa);">${ESC(a.stat || a.type)}</small>
                                <div style="display:flex; gap:4px; margin-top:auto;">
                                    <button class="btn-small btn-save" style="flex:1; padding:3px 6px; font-size:0.74rem;" onclick="GWS_GIVE_ARTIFACT_TO_SHOP('${ESC_JS(a.id)}')">🏪 В Лавку</button>
                                    <button class="btn-small btn-danger" style="padding:3px 6px; font-size:0.74rem;" onclick="GWS_DELETE_ASSET('items','${ESC_JS(a.id)}')">🗑️</button>
                                </div>
                            </div>`).join('') || '<small style="color:var(--ui-muted,#888);">Авторских артефактов пока нет.</small>'}
                    </div>`;
            } else {
                const list = ws.assets[at] || [];
                const titles = { portraits: 'Свои портреты NPC', objects: 'Свои фишки / декор на карту', maps: 'Свои карты / фоны локаций' };
                inner = `
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">➕ Загрузить: ${titles[at]}</b>
                        <div style="display:flex; gap:7px; flex-wrap:wrap;">
                            <input type="text" id="gws-as-name" placeholder="Название ассета..." style="flex:1; min-width:160px; padding:7px 9px;">
                            <button class="btn-save" onclick="GWS_UPLOAD_CUSTOM_ASSET('${at}')">📷 Файл с ПК</button>
                        </div>
                        <div style="display:flex; gap:7px;">
                            <input type="url" id="gws-as-url" placeholder="Или прямая ссылка https:// на картинку..." style="flex:1; padding:6px 9px;">
                            <button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_ADD_ASSET_URL('${at}')">🔗 По ссылке</button>
                        </div>
                    </div>
                    <div class="gws-asset-grid">
                        ${list.map(a => `
                            <div class="gws-asset-card">
                                <img src="${ESC(a.img)}" style="width:100%; height:96px; object-fit:${at === 'maps' ? 'cover' : 'contain'}; border-radius:6px; background:var(--ui-panel2,#161412);">
                                <div style="font-size:0.8rem; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${ESC(a.name)}</div>
                                <div style="display:flex; gap:4px; margin-top:auto;">
                                    ${at === 'portraits' ? `<button class="btn-small btn-save" style="flex:1; padding:3px 5px; font-size:0.72rem;" onclick="GWS_USE_ASSET_AS_NPC('${ESC_JS(a.id)}')">🎭 В NPC</button>` : ''}
                                    ${at === 'objects' ? `<button class="btn-small btn-save" style="flex:1; padding:3px 5px; font-size:0.72rem;" onclick="GWS_PLACE_ASSET_ON_MAP('${ESC_JS(a.id)}', true)">👹 Фишка</button><button class="btn-small" style="padding:3px 5px; font-size:0.72rem;" onclick="GWS_PLACE_ASSET_ON_MAP('${ESC_JS(a.id)}', false)">📍</button>` : ''}
                                    ${at === 'maps' ? `<button class="btn-small btn-save" style="flex:1; padding:3px 5px; font-size:0.72rem;" onclick="GWS_APPLY_ASSET_MAP('${ESC_JS(a.id)}')">🗺️ На стол</button>` : ''}
                                    <button class="btn-small btn-danger" style="padding:3px 6px; font-size:0.72rem;" onclick="GWS_DELETE_ASSET('${at}','${ESC_JS(a.id)}')">🗑️</button>
                                </div>
                            </div>`).join('') || '<small style="color:var(--ui-muted,#888);">Ассетов в этой категории пока нет.</small>'}
                    </div>`;
            }

            bodyHTML = `
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${aTabBtn('portraits', `🎭 Портреты (${ws.assets.portraits.length})`)}
                    ${aTabBtn('objects',   `📍 Фишки и Объекты (${ws.assets.objects.length})`)}
                    ${aTabBtn('maps',      `🗺️ Карты (${ws.assets.maps.length})`)}
                    ${aTabBtn('items',     `⚔️ Артефакты (${ws.assets.items.length})`)}
                </div>
                ${inner}`;
        }

        // 7. ПРАВИЛА И ДВИЖОК
        else if (tab === 'rules') {
            const curP = meta.settings?.inspMode === 'bg3' ? 'bg3' : 'dnd5e';
            const mcM = meta.settings?.mcMode || 'dnd5e';
            bodyHTML = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">⚡ Быстрые пресеты правил</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
                        <div class="gws-preset-card ${curP === 'dnd5e' ? 'is-selected' : ''}" onclick="GWS_APPLY_RULES_PRESET('dnd5e')">
                            <b style="color:var(--ui-accent,#e6c88c);">📜 Классический D&D 5e</b>
                            <small style="color:var(--ui-muted,#aaa);">Вдохновение 2к20 до броска • Мультиклассы 13+</small>
                        </div>
                        <div class="gws-preset-card ${curP === 'bg3' ? 'is-selected' : ''}" onclick="GWS_APPLY_RULES_PRESET('bg3')">
                            <b style="color:#f59e0b;">🔥 Стиль Baldur's Gate 3</b>
                            <small style="color:var(--ui-muted,#aaa);">Переброс после провала (до 4) • Свободные мультиклассы</small>
                        </div>
                    </div>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">⚙️ Настройки правил и доступа комнаты #${ESC(rc)}</b>
                    <input type="text" id="gws-rl-name" value="${ESC(room.name || '')}" placeholder="Название кампании" style="width:100%; padding:7px 9px;">
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">⭐ Вдохновение:</small><select id="gws-rl-insp" style="width:100%; padding:6px; margin-top:3px;"><option value="dnd5e" ${meta.settings?.inspMode !== 'bg3' ? 'selected' : ''}>D&D 5e</option><option value="bg3" ${meta.settings?.inspMode === 'bg3' ? 'selected' : ''}>BG3 (до 4)</option></select></div>
                        <div><small style="color:var(--ui-muted,#aaa);">🎭 Мультиклассы:</small><select id="gws-rl-mc" style="width:100%; padding:6px; margin-top:3px;"><option value="dnd5e" ${mcM === 'dnd5e' ? 'selected' : ''}>5e (13+)</option><option value="free" ${mcM === 'free' ? 'selected' : ''}>Свободные</option><option value="off" ${mcM === 'off' ? 'selected' : ''}>Выкл</option></select></div>
                        <div><small style="color:var(--ui-muted,#aaa);">📋 Кто пишет «Задачи»:</small><select id="gws-rl-tasks" style="width:100%; padding:6px; margin-top:3px;"><option value="gm_only" ${meta.settings?.tasksMode !== 'all' ? 'selected' : ''}>Только ГМ</option><option value="all" ${meta.settings?.tasksMode === 'all' ? 'selected' : ''}>Все</option></select></div>
                    </div>

                    ${tier === 'pro' ? `
                        <div style="padding-top:8px; border-top:1px dashed var(--ui-border,#3e372f); display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:8px;">
                            <div>
                                <small style="color:var(--ui-muted,#aaa);">💥 Правило крита (20):</small>
                                <select id="gws-eng-crit" style="width:100%; padding:6px; margin-top:3px;">
                                    <option value="double_dice" ${eng.critRule === 'double_dice' ? 'selected' : ''}>Стандарт 5e (×2 кубы)</option>
                                    <option value="brutal" ${eng.critRule === 'brutal' ? 'selected' : ''}>Брутальный (макс + куб)</option>
                                    <option value="double_total" ${eng.critRule === 'double_total' ? 'selected' : ''}>Двойной итог (×2 всё)</option>
                                </select>
                            </div>
                            <div>
                                <small style="color:var(--ui-muted,#aaa);">📈 Множитель опыта (XP):</small>
                                <select id="gws-eng-xp" style="width:100%; padding:6px; margin-top:3px;">
                                    <option value="0.5" ${eng.xpMult === 0.5 ? 'selected' : ''}>×0.5 (Медленная)</option>
                                    <option value="1" ${eng.xpMult === 1 ? 'selected' : ''}>×1.0 (Стандарт)</option>
                                    <option value="1.5" ${eng.xpMult === 1.5 ? 'selected' : ''}>×1.5 (Ускоренная)</option>
                                    <option value="2" ${eng.xpMult === 2 ? 'selected' : ''}>×2.0 (Быстрая)</option>
                                </select>
                            </div>
                            <div>
                                <small style="color:var(--ui-muted,#aaa);">💀 Спасброски от смерти:</small>
                                <select id="gws-eng-death" style="width:100%; padding:6px; margin-top:3px;">
                                    <option value="standard" ${eng.deathRule === 'standard' ? 'selected' : ''}>Стандарт (3/3)</option>
                                    <option value="hardcore" ${eng.deathRule === 'hardcore' ? 'selected' : ''}>Хардкор (2/2)</option>
                                    <option value="knockout" ${eng.deathRule === 'knockout' ? 'selected' : ''}>Только нокаут</option>
                                </select>
                            </div>
                        </div>
                        <label style="display:flex; align-items:center; gap:7px; font-size:0.84rem; cursor:pointer;">
                            <input type="checkbox" id="gws-eng-nat1" ${eng.nat1Fail !== false ? 'checked' : ''} style="width:auto;">
                            <span>Критическая неудача на натуральной «1» (к20)</span>
                        </label>` : ''}

                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">🔒 Пароль для игроков:</small>
                            <input type="password" id="gws-rl-pass" placeholder="${meta.hasPassword ? '••••••••' : 'Без пароля'}" style="width:100%; padding:6px 9px; margin-top:3px;">
                            ${meta.hasPassword ? `<label style="display:inline-flex; align-items:center; gap:5px; font-size:0.78rem; margin-top:4px; cursor:pointer;"><input type="checkbox" id="gws-rl-clearpass" style="width:auto;"> Снять пароль</label>` : ''}
                        </div>
                        <div><small style="color:var(--ui-muted,#aaa);">🤝 Со-мастера (логины через запятую):</small><input type="text" id="gws-rl-comasters" value="${ESC((meta.coMasters || []).join(', '))}" placeholder="login1, login2" style="width:100%; padding:6px 9px; margin-top:3px;"></div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <small style="color:var(--ui-muted,#aaa);">👑 Владелец: <b>${ESC(meta.ownerName || meta.ownerLogin || 'Свободна')}</b> ${!meta.ownerLogin ? `<button class="btn-small" onclick="GM_CLAIM_ROOM_OWNERSHIP(); RENDER_GM_WORKSHOP_MODAL();">Закрепить</button>` : ''}</small>
                        <button class="btn-save" onclick="GWS_SAVE_RULES_FORM()">💾 Сохранить правила</button>
                    </div>
                </div>`;
        }

        // 8. СЦЕНАРИЙ И ОБЛАЧНЫЙ БЛОКНОТ
        else if (tab === 'chapters') {
            const editCh = window._gmWsUi.editingChapterId ? ws.chapters.find(c => c.id === window._gmWsUi.editingChapterId) : null;
            const scOpts = '<option value="">— Без привязки карты —</option>' + scenes.map(s => `<option value="${ESC(s.id)}" ${editCh?.sceneId === s.id ? 'selected' : ''}>🗺️ ${ESC(s.name)}</option>`).join('');
            const npcOpts = '<option value="">— Без стартового NPC —</option>' + npcs.map(n => `<option value="${ESC(n.id || '')}" ${editCh?.npcId === n.id ? 'selected' : ''}>🎭 ${ESC(n.name)}</option>`).join('');
            const stMeta = { draft: { i: '📝', l: 'Заготовка', c: '#9ca3af' }, active: { i: '▶️', l: 'Идёт сейчас', c: '#6cb878' }, done: { i: '✅', l: 'Пройдена', c: '#d2b278' } };

            const chCards = ws.chapters.map(ch => {
                const sm = stMeta[ch.status] || stMeta.draft;
                const scName = scenes.find(s => s.id === ch.sceneId)?.name;
                const npcName = npcs.find(n => n.id === ch.npcId)?.name;
                return `
                    <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-left:4px solid ${sm.c}; border-radius:8px; padding:9px 11px; margin-bottom:7px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
                            <div>
                                <b style="color:var(--ui-accent,#e6c88c);">${ESC(ch.title)}</b> <small style="color:${sm.c};">${sm.i} ${sm.l}</small>
                                <div style="font-size:0.75rem; color:var(--ui-muted,#aaa);">${scName ? `🗺️ ${ESC(scName)}` : ''}${scName && npcName ? ' • ' : ''}${npcName ? `🎭 ${ESC(npcName)}` : ''}</div>
                            </div>
                            <div style="display:flex; gap:4px;">
                                <button class="btn-small btn-save" style="padding:3px 8px; font-size:0.75rem;" onclick="GWS_LAUNCH_CHAPTER('${ESC_JS(ch.id)}')">🎬 Пуск</button>
                                <button class="btn-small" style="padding:3px 6px; font-size:0.75rem;" onclick="window._gmWsUi.editingChapterId='${ESC_JS(ch.id)}'; RENDER_GM_WORKSHOP_MODAL();">✏️</button>
                                <button class="btn-small btn-danger" style="padding:3px 6px; font-size:0.75rem;" onclick="GWS_DELETE_CHAPTER('${ESC_JS(ch.id)}')">🗑️</button>
                            </div>
                        </div>
                        ${ch.notes ? `<div style="font-size:0.83rem; color:var(--ui-text,#ddd); margin-top:5px; white-space:pre-wrap;">${ESC(ch.notes)}</div>` : ''}
                    </div>`;
            }).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.85rem;">Глав сценария пока нет.</div>';

            bodyHTML = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1.15fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${editCh ? '✏️ Редактировать главу' : '➕ Добавить главу'}</b>
                        <input type="text" id="gws-ch-title" value="${ESC(editCh?.title || '')}" placeholder="Название главы..." style="padding:7px 9px;">
                        <select id="gws-ch-status" style="padding:6px;"><option value="draft" ${!editCh || editCh.status === 'draft' ? 'selected' : ''}>📝 Заготовка</option><option value="active" ${editCh?.status === 'active' ? 'selected' : ''}>▶️ Идёт сейчас</option><option value="done" ${editCh?.status === 'done' ? 'selected' : ''}>✅ Пройдена</option></select>
                        <select id="gws-ch-scene" style="padding:6px;">${scOpts}</select>
                        <select id="gws-ch-npc" style="padding:6px;">${npcOpts}</select>
                        <textarea id="gws-ch-notes" style="min-height:80px; padding:7px 9px;" placeholder="Сюжет, улики, подсказки...">${ESC(editCh?.notes || '')}</textarea>
                        <button class="btn-save" onclick="GWS_SAVE_CHAPTER()">${editCh ? '💾 Сохранить' : '➕ Добавить главу'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">📖 Главы кампании (${ws.chapters.length})</b>
                        <div style="max-height:260px; overflow-y:auto;">${chCards}</div>
                    </div>
                </div>
                <div class="gws-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">📓 Облачный секретный блокнот ГМ</b>
                        <button class="btn-small btn-save" onclick="GWS_SAVE_CLOUD_NOTES()">💾 Сохранить</button>
                    </div>
                    <textarea id="gws-cloud-notes-area" style="width:100%; min-height:100px; padding:8px 10px;">${ESC(ws.gmSecretNotes || localStorage.getItem('dnd_gm_secret_notes') || '')}</textarea>
                </div>`;
        }

        // 9. ГЕНЕРАТОРЫ И ШПАРГАЛКА ГМ
        else if (tab === 'generators') {
            const gNpc = window._gmWsUi.genNpc, gRum = window._gmWsUi.genRumor, gLoot = window._gmWsUi.genLoot;
            bodyHTML = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:9px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;"><b style="color:var(--ui-accent,#d2b278);">🎭 Генератор NPC</b><button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_NPC()">🎲 Сгенерировать</button></div>
                        ${gNpc ? `
                            <div style="display:flex; gap:10px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:9px; font-size:0.84rem;">
                                ${gNpc.avatar ? `<img src="${gNpc.avatar}" style="width:64px; height:64px; border-radius:8px; object-fit:cover; object-position:top center; flex-shrink:0;">` : ''}
                                <div><b style="color:var(--ui-accent,#e6c88c);">${ESC(gNpc.name)}</b><br><small style="color:var(--ui-muted,#aaa);">${ESC(gNpc.race)} • ${ESC(gNpc.role)}</small><br><b>Привычка:</b> ${ESC(gNpc.quirk)}<br><b>Мотив:</b> ${ESC(gNpc.motive)}</div>
                            </div>
                            <button class="btn-small btn-cast" onclick="GWS_ADD_GEN_NPC_TO_STUDIO()">➕ Сохранить в «🎭 Персонажи NPC»</button>` : '<small style="color:var(--ui-muted,#888);">Сгенерирует случайного NPC с портретом, характером и мотивом.</small>'}
                    </div>
                    <div style="display:flex; flex-direction:column; gap:10px;">
                        <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                            <div style="display:flex; justify-content:space-between; align-items:center;"><b style="color:var(--ui-accent,#d2b278);">🍺 Слух в таверне</b><button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_RUMOR()">🎲 Слух</button></div>
                            ${gRum ? `<div style="font-size:0.85rem; font-style:italic; background:var(--ui-panel,#221f1c); border-left:3px solid var(--ui-accent,#d2b278); padding:7px 9px; border-radius:6px;">«${ESC(gRum)}»</div>
                                <div style="display:flex; gap:6px;"><button class="btn-small" onclick="GWS_SEND_RUMOR_TO_TASKS()">📋 В Задачи</button><button class="btn-small" onclick="if(typeof BROADCAST_GM_EVENT==='function') BROADCAST_GM_EVENT('🍺 Слух', '${ESC_JS(gRum)}');">📣 Игрокам</button></div>` : ''}
                        </div>
                        <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                            <div style="display:flex; justify-content:space-between; align-items:center;"><b style="color:var(--ui-accent,#d2b278);">💰 Генератор лута</b><button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_LOOT()">🎲 Лут</button></div>
                            ${gLoot ? `<div style="font-size:0.85rem;">🪙 <b>${gLoot.gold} ${ESC(eng.currency?.gp || 'зм')}</b> (ср. ур. ${gLoot.avgLv})<br>📦 ${ESC(gLoot.items.join(', '))}</div>` : ''}
                        </div>
                    </div>
                </div>`;
        }

        // 10. ШАБЛОНЫ СИСТЕМЫ И ЭКСПОРТ / ИМПОРТ ПРЕСЕТА
        else if (tab === 'templates') {
            bodyHTML = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:9px;">🧩 Готовые сборки систем (в 1 клик перенастроят комнату)</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        ${Object.entries(SYSTEM_TEMPLATES).map(([k, tpl]) => `
                            <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:12px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
                                <div><b style="color:var(--ui-accent,#e6c88c);">${tpl.label}</b><div style="font-size:0.8rem; color:var(--ui-muted,#bbb); margin-top:4px; line-height:1.4;">${tpl.desc}</div></div>
                                <button class="btn-small btn-save" onclick="GWS_APPLY_SYSTEM_TEMPLATE('${k}')">⚡ Применить к комнате</button>
                            </div>`).join('')}
                    </div>
                </div>

                <div class="gws-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div>
                        <b style="color:var(--ui-accent,#d2b278);">💾 Пресет вашей Мастерской (.json)</b><br>
                        <small style="color:var(--ui-muted,#aaa);">Экспортируйте свою уникальную систему (цвета, фон, раскладку, счётчики, кнопки, ассеты) и перенесите в любую другую комнату.</small>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                        <button class="btn-small btn-save" onclick="GWS_EXPORT_WORKSHOP_PRESET()">📤 Скачать пресет</button>
                        <button class="btn-small" onclick="GWS_IMPORT_WORKSHOP_PRESET()">📥 Загрузить пресет</button>
                    </div>
                </div>

                <div class="gws-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div>
                        <b style="color:var(--ui-accent,#d2b278);">📦 Полный бэкап кампании</b><br>
                        <small style="color:var(--ui-muted,#aaa);">Резервная копия персонажей, карты, бестиария, NPC и лавки.</small>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                        <button class="btn-small" onclick="GM_EXPORT_CAMPAIGN()">💾 Бэкап</button>
                        <button class="btn-small" onclick="GM_IMPORT_CAMPAIGN()">📂 Восстановить</button>
                    </div>
                </div>`;
        }

        const tBadge = TIER_META[tier] || TIER_META.normal;
        cont.innerHTML = `
            <div id="gm-workshop-modal-marker" class="gws-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:12px;">
                    <h2 style="margin:0; border:none; padding:0; font-size:1.25rem;">
                        🏛️ Мастерская Кампании
                        <span style="font-size:0.78rem; background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); color:var(--ui-accent,#e6c88c); padding:2px 8px; border-radius:10px; margin-left:6px; vertical-align:middle;">${tBadge.icon} ${tBadge.name}</span>
                    </h2>
                    <div style="display:flex; gap:6px; align-items:center;">
                        ${tier !== 'pro' ? `<button class="btn-small btn-cast" style="font-size:0.78rem;" onclick="GWS_SWITCH_ROOM_TIER('pro')">🔴 Открыть Профи-конструктор</button>` : ''}
                        <button class="btn-small" onclick="CM('gm-tool-modal')">✕ Закрыть</button>
                    </div>
                </div>

                <div class="gws-shell">
                    <div class="gws-nav">
                        ${visibleTabs.map(t => `<button data-custom-bg="1" class="gws-nav-btn ${tab === t.id ? 'is-active' : ''}" onclick="GWS_SET_TAB('${t.id}')">${t.lbl}</button>`).join('')}
                    </div>
                    <div class="gws-body">${bodyHTML}</div>
                </div>
            </div>`;
    };

    // ================================================================
    // 8. ХУКИ В ПРИЛОЖЕНИЕ (МНОЖИТЕЛЬ XP, ЛОББИ, ПУЛЬТ ГМ, СМЕНА КОМНАТЫ)
    // ================================================================
    const _ORIG_LOBBY_GWS = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_GWS === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            _ORIG_LOBBY_GWS();
            RENDER_CLEAN_GM_LOBBY_STEP();
        };
    }

    const _ORIG_GM_LEFT_GWS = window.RENDER_GM_LEFT_COLUMN;
    if (typeof _ORIG_GM_LEFT_GWS === 'function') {
        window.RENDER_GM_LEFT_COLUMN = function() {
            _ORIG_GM_LEFT_GWS();
            POLISH_GM_LEFT_COLUMN();
        };
    }

    const _ORIG_RMC_GWS = window.RMC;
    if (typeof _ORIG_RMC_GWS === 'function') {
        window.RMC = function() {
            _ORIG_RMC_GWS();
            if (CUR_ROOM()) RENDER_LIVE_TRACKERS_ON_TABLE(GET_WORKSHOP());
        };
    }

    // Применяем множитель XP комнаты при выдаче опыта через награды/XP
    const _ORIG_GRANT_XP_GWS = window.GM_CONFIRM_GRANT_XP;
    if (typeof _ORIG_GRANT_XP_GWS === 'function') {
        window.GM_CONFIRM_GRANT_XP = function() {
            const ws = GET_WORKSHOP();
            const mult = Number(ws.engine?.xpMult) || 1;
            const inp = document.getElementById('prog-xp-amount');
            if (inp && mult !== 1) {
                const base = parseInt(inp.value, 10) || 0;
                if (base > 0) inp.value = String(Math.round(base * mult));
            }
            return _ORIG_GRANT_XP_GWS.apply(this, arguments);
        };
    }

    if (typeof window.SWITCH_FIREBASE_ROOM === 'function') {
        const _ORIG_SW_GWS = window.SWITCH_FIREBASE_ROOM;
        window.SWITCH_FIREBASE_ROOM = function(rc) {
            const res = _ORIG_SW_GWS(rc);
            SYNC_WORKSHOP_FOR_ROOM(rc);
            return res;
        };
    }

    // Отрисовка загруженных PNG-спрайтов для кастомных фишек и объектов на карте (оборачивается 1 раз!)
    const _ORIG_MAP_RENDER_GWS = window.RENDER_MAP_AREA;
    if (typeof _ORIG_MAP_RENDER_GWS === 'function') {
        window.RENDER_MAP_AREA = function() {
            _ORIG_MAP_RENDER_GWS();
            const st = (typeof GET_MAP_STATE === 'function') ? GET_MAP_STATE() : null;
            if (!st) return;
            (st.tokens || []).forEach((tok, idx) => {
                if (!tok || !tok.img) return;
                const el = document.getElementById('map-tok-' + idx) || document.getElementById('map-token-' + idx);
                if (!el) return;
                const inner = el.querySelector('.token-circle, .token-avatar') || el.firstElementChild;
                if (inner && !inner.querySelector('img')) {
                    inner.style.backgroundImage = `url("${tok.img}")`;
                    inner.style.backgroundSize = 'cover';
                    inner.style.backgroundPosition = 'center';
                    inner.textContent = '';
                }
            });
            (st.pins || []).forEach((pin, idx) => {
                if (!pin || !pin.customImg) return;
                const el = document.getElementById('map-pin-' + idx);
                if (!el || el.querySelector('img[data-gws-pin-img]')) return;
                const firstSpan = el.querySelector('div, span');
                if (firstSpan) {
                    firstSpan.innerHTML = `<img data-gws-pin-img="1" src="${pin.customImg}" style="width:28px; height:28px; object-fit:contain; display:block; filter:drop-shadow(0 2px 4px rgba(0,0,0,0.85));">`;
                }
            });
        };
    }

    const _ORIG_APPLY_GWS = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_GWS === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            _ORIG_APPLY_GWS();
            SYNC_WORKSHOP_FOR_ROOM(CUR_ROOM());
            POLISH_GM_LEFT_COLUMN();
            APPLY_ALL_WORKSHOP_LIVE();
            if (openWorkshopAfterEnter && IS_GM() && CUR_ROOM()) {
                openWorkshopAfterEnter = false;
                setTimeout(() => window.OPEN_GM_WORKSHOP_MODAL('overview'), 160);
            }
        };
    }

    SYNC_WORKSHOP_FOR_ROOM(CUR_ROOM());
    POLISH_GM_LEFT_COLUMN();
    APPLY_ALL_WORKSHOP_LIVE();
})();
