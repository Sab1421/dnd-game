// ================================================================
// 🌐 БИБЛИОТЕКА МОДУЛЬНЫХ ШАБЛОНОВ МАСТЕРСКОЙ (workshop_hub.js)
// Этап 3 Профи-Мастерской:
// • 7 модульных категорий: Целая система • Лист персонажа • База данных
//   • Пак предметов • Кнопки и счётчики • Карта/Сцена • Тема и макет
// • Анонимная публикация (🕵️ Анонимный мастер + односторонний ownerHash для удаления)
// • Два режима импорта: ➕ Добавить к текущему | 🔄 Заменить раздел
// • Доступ из Мастерской (на всех 3 уровнях: 🟢/🟡/🔴) и из Лобби Гейм-Мастера
// ================================================================
(function INIT_WORKSHOP_TEMPLATE_HUB() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_HUB_CACHE = 'dnd_workshop_hub_cache_v1';
    const LS_LIKED_KEY = 'dnd_workshop_hub_liked_v1';
    const LS_WS_V2_PREFIX = 'dnd_gm_workshop_v2_';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const NORM = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };
    const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const CUR_LOGIN = () => { const u = CUR_USER(); return (u && u.login) ? String(u.login).toLowerCase().trim() : ''; };
    const IS_ADMIN_NOW = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    // Односторонний хэш логина: позволяет автору удалять свои анонимные шаблоны,
    // но не даёт никому восстановить логин из базы Firebase!
    function MAKE_OWNER_HASH(login) {
        const s = `dnd_ws_anon_v1::${String(login || '').toLowerCase().trim()}::salt_9481`;
        let h1 = 0xdeadbeef ^ s.length, h2 = 0x41c6ce57 ^ s.length;
        for (let i = 0; i < s.length; i++) {
            const ch = s.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        return 'oh_' + (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
    }

    const HUB_CATS = [
        { id: 'all',         icon: '🌐', name: 'Все шаблоны',       proOnly: false },
        { id: 'full_system', icon: '🧩', name: 'Целая система',     proOnly: true  },
        { id: 'sheet',       icon: '📄', name: 'Лист персонажа',    proOnly: true  },
        { id: 'db',          icon: '📚', name: 'База данных',       proOnly: true  },
        { id: 'items',       icon: '⚔️', name: 'Пак предметов',     proOnly: false },
        { id: 'mechanics',   icon: '🔘', name: 'Кнопки и счётчики', proOnly: true  },
        { id: 'map',         icon: '🗺️', name: 'Карта / Сцена',     proOnly: false },
        { id: 'theme',       icon: '🎨', name: 'Тема и макет',      proOnly: false }
    ];

    const CAT_MAP = {};
    HUB_CATS.forEach(c => { CAT_MAP[c.id] = c; });

    // Встроенные стартовые модули (всегда доступны как образцы, даже в пустой базе)
    const OFFICIAL_TEMPLATES = [
        {
            id: 'off_sanity_mod',
            official: true,
            category: 'mechanics',
            title: 'Модуль «Рассудок и Ужас»',
            desc: 'Добавляет шкалу Уровня Угрозы на стол, личный Рассудок каждому игроку и 2 готовые кнопки проверки и нагнетания ужаса.',
            tags: ['хоррор', 'рассудок', 'тёмное фэнтези'],
            authorDisplay: 'Официальный модуль',
            authorLogin: '',
            isAnonymous: false,
            createdAt: 'Базовый набор',
            likes: 12,
            downloads: 34,
            payload: {
                trackers: [
                    { id: 'tr_off_threat', name: 'Уровень Угрозы', icon: '🌑', scope: 'room', value: 10, min: 0, max: 100, color: '#ef4444', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                    { id: 'tr_off_san', name: 'Рассудок', icon: '🧠', scope: 'player', value: 100, min: 0, max: 100, color: '#a855f7', visibleToPlayers: true, playerEditable: false, playerValues: {} }
                ],
                macros: [
                    { id: 'mc_off_san', icon: '🧠', label: 'Проверка Рассудка (1к100)', color: 'purple', audience: 'all', actionType: 'roll', formula: '1к100', targetTrackerId: '', delta: 0, text: 'Нужно выбросить меньше текущего Рассудка!' },
                    { id: 'mc_off_thr', icon: '🌑', label: '+5 Угроза', color: 'red', audience: 'gm', actionType: 'tracker', formula: '', targetTrackerId: 'tr_off_threat', delta: 5, text: 'Напряжение в локации нарастает...' }
                ]
            }
        },
        {
            id: 'off_survival_mod',
            official: true,
            category: 'mechanics',
            title: 'Модуль «Поход и Выживание»',
            desc: 'Счётчик Дней похода, Припасов отряда, личная шкала Усталости и кнопка проверки Выживания для ночёвки в диких землях.',
            tags: ['выживание', 'поход', 'песочница'],
            authorDisplay: 'Официальный модуль',
            authorLogin: '',
            isAnonymous: false,
            createdAt: 'Базовый набор',
            likes: 9,
            downloads: 27,
            payload: {
                trackers: [
                    { id: 'tr_off_days', name: 'День похода', icon: '☀️', scope: 'room', value: 1, min: 1, max: 365, color: '#f59e0b', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                    { id: 'tr_off_food', name: 'Припасы лагеря', icon: '🍖', scope: 'room', value: 25, min: 0, max: 100, color: '#6cb878', visibleToPlayers: true, playerEditable: false, playerValues: {} },
                    { id: 'tr_off_exh', name: 'Усталость', icon: '🥵', scope: 'player', value: 0, min: 0, max: 6, color: '#ef4444', visibleToPlayers: true, playerEditable: true, playerValues: {} }
                ],
                macros: [
                    { id: 'mc_off_camp', icon: '🏕️', label: 'Разбить лагерь (Выживание)', color: 'green', audience: 'all', actionType: 'check', checkSkill: 'Выживание', checkDC: 13, text: 'Поиск безопасного места для ночлега.' },
                    { id: 'mc_off_day', icon: '☀️', label: '+1 День похода', color: 'gold', audience: 'gm', actionType: 'tracker', targetTrackerId: 'tr_off_days', delta: 1, text: 'Наступает новый рассвет.' }
                ]
            }
        },
        {
            id: 'off_cyber_items',
            official: true,
            category: 'items',
            title: 'Пак «Арсенал Неон-Сити»',
            desc: 'Набор футуристического снаряжения для киберпанк-кампаний: монокатана, импульсный пистолет, нановолоконная куртка и стимпак.',
            tags: ['киберпанк', 'sci-fi', 'оружие'],
            authorDisplay: 'Официальный модуль',
            authorLogin: '',
            isAnonymous: false,
            createdAt: 'Базовый набор',
            likes: 15,
            downloads: 41,
            payload: {
                dbItems: [
                    { name: 'Монокатана', type: 'weapon', icon: '⚔️', price: '120 кр.', weight: 2, damage: '1к10', damageType: 'рубящий', properties: 'фехтовальное, лёгкое', description: 'Мономолекулярное лезвие, рассекающее броню.' },
                    { name: 'Импульсный пистолет', type: 'weapon', icon: '🔫', price: '95 кр.', weight: 1.5, damage: '1к8', damageType: 'электричеством', properties: 'боеприпасы (60/180)', description: 'Компактный энергопистолет с тихим разрядом.' },
                    { name: 'Нановолоконная куртка', type: 'armor', icon: '🧥', price: '150 кр.', weight: 4, ac: 14, properties: 'лёгкий', description: 'Стильная бронекуртка с вшитыми кевларовыми пластинами.' },
                    { name: 'Медицинский стимпак', type: 'potion', icon: '💉', price: '45 кр.', weight: 0.2, heal: '3к4+3', description: 'Моментальный автоинъектор регенерации (3к4+3 ХП).' }
                ]
            }
        },
        {
            id: 'off_detective_sheet',
            official: true,
            category: 'sheet',
            title: 'Лист «Сыщик 1к100» (Досье)',
            desc: 'Готовый лист без магии для детективных и мистических расследований: стиль Досье, броски 1к100, шкалы Рассудка и Удачи, блок Улик.',
            tags: ['детектив', '1к100', 'мистика'],
            authorDisplay: 'Официальный модуль',
            authorLogin: '',
            isAnonymous: false,
            createdAt: 'Базовый набор',
            likes: 11,
            downloads: 29,
            payload: {
                sheetDesign: {
                    style: 'dossier',
                    sheetTitle: 'Личное дело сыщика',
                    customTabTitle: '🔍 Улики и Психика',
                    renameRace: 'Происхождение',
                    renameClass: 'Специализация',
                    hideMagic: true,
                    hideAlignment: true,
                    diceMode: 'd100',
                    stats: {
                        str:  { name: 'Сила', short: 'Сил', icon: '💪', hidden: false },
                        dex:  { name: 'Ловкость', short: 'Лов', icon: '🏃', hidden: false },
                        con:  { name: 'Выносливость', short: 'Вын', icon: '❤️', hidden: false },
                        intl: { name: 'Дедукция', short: 'Дед', icon: '🧠', hidden: false },
                        wis:  { name: 'Воля', short: 'Вол', icon: '👁️', hidden: false },
                        cha:  { name: 'Влияние', short: 'Вли', icon: '✨', hidden: false }
                    },
                    customFields: [
                        { id: 'cf_det_san', name: 'Рассудок', icon: '🧠', type: 'bar', placement: 'after_stats', defaultVal: 70, maxVal: 100, color: '#a855f7', playerEditable: true, showInCard: true },
                        { id: 'cf_det_luck', name: 'Удача', icon: '🍀', type: 'bar', placement: 'after_stats', defaultVal: 50, maxVal: 100, color: '#22c55e', playerEditable: true, showInCard: true },
                        { id: 'cf_det_notes', name: 'Личные зацепки и контакты', icon: '📁', type: 'textarea', placement: 'own_tab', defaultVal: '', color: '#d2b278', playerEditable: true, showInCard: false }
                    ]
                }
            }
        }
    ];

    window._whTemplatesCache = []; // облачные шаблоны сообщества
    window._whUi = {
        activeInWorkshop: false,
        subMode: 'browse',   // 'browse' | 'publish'
        catFilter: 'all',
        search: '',
        onlyMine: false,
        pubCat: 'theme',
        pubAnon: false,
        pubSceneId: '__current__',
        previewId: null
    };
    let whCloudBound = false;

    // ================================================================
    // 1. СИНХРОНИЗАЦИЯ БИБЛИОТЕКИ ШАБЛОНОВ С FIREBASE
    // ================================================================
    function SYNC_WH_CLOUD() {
        try {
            const raw = localStorage.getItem(LS_HUB_CACHE);
            if (raw) window._whTemplatesCache = JSON.parse(raw) || [];
        } catch (e) {}

        fetch(`${FB_ROOT}/workshop_templates.json`)
            .then(r => r.ok ? r.json() : null)
            .then(val => {
                if (val && typeof val === 'object') {
                    window._whTemplatesCache = Object.values(val).filter(x => x && x.id).sort((a, b) => (b.ts || 0) - (a.ts || 0));
                    try { localStorage.setItem(LS_HUB_CACHE, JSON.stringify(window._whTemplatesCache)); } catch (e) {}
                    REFRESH_HUB_IF_OPEN();
                }
            }).catch(() => {});

        const attach = () => {
            if (whCloudBound) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                whCloudBound = true;
                firebase.database().ref('campaign_v2/workshop_templates').on('value', snap => {
                    const val = snap.val();
                    window._whTemplatesCache = (val && typeof val === 'object')
                        ? Object.values(val).filter(x => x && x.id).sort((a, b) => (b.ts || 0) - (a.ts || 0))
                        : [];
                    try { localStorage.setItem(LS_HUB_CACHE, JSON.stringify(window._whTemplatesCache)); } catch (e) {}
                    REFRESH_HUB_IF_OPEN();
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

    function REFRESH_HUB_IF_OPEN() {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (window._whUi.activeInWorkshop && document.getElementById('gm-workshop-modal-marker')) {
            window.RENDER_GM_WORKSHOP_MODAL();
        } else if (document.getElementById('wh-standalone-hub-marker')) {
            window.OPEN_WORKSHOP_HUB_STANDALONE();
        }
    }

    function ALL_HUB_TEMPLATES() {
        return (window._whTemplatesCache || []).concat(OFFICIAL_TEMPLATES);
    }

    function GET_LIKED_IDS() {
        try { return JSON.parse(localStorage.getItem(LS_LIKED_KEY) || '[]'); } catch (e) { return []; }
    }

    function IS_MY_TEMPLATE(tpl) {
        if (!tpl || tpl.official) return false;
        const me = CUR_LOGIN();
        if (!me) return false;
        if (tpl.ownerHash && tpl.ownerHash === MAKE_OWNER_HASH(me)) return true;
        if (tpl.authorLogin && NORM(tpl.authorLogin) === NORM(me)) return true;
        return false;
    }

    // ================================================================
    // 2. СБОРКА ПОЛЕЗНОЙ НАГРУЗКИ (PAYLOAD) ПРИ ПУБЛИКАЦИИ ИЗ КОМНАТЫ
    // ================================================================
    function READ_CURRENT_ROOM_WORKSHOP(rc) {
        if (window._gmWorkshopCache && window._gmWorkshopCache[rc]) {
            return JSON.parse(JSON.stringify(window._gmWorkshopCache[rc]));
        }
        try {
            const raw = localStorage.getItem(LS_WS_V2_PREFIX + rc);
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return {};
    }

    function WRITE_ROOM_WORKSHOP(rc, wsObj) {
        wsObj.updatedAt = Date.now();
        if (!window._gmWorkshopCache) window._gmWorkshopCache = {};
        window._gmWorkshopCache[rc] = wsObj;
        try { localStorage.setItem(LS_WS_V2_PREFIX + rc, JSON.stringify(wsObj)); } catch (e) {}
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${rc}/workshop`).set(wsObj).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/rooms/${encodeURIComponent(rc)}/workshop.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(wsObj)
            }).catch(() => {});
        }
    }

    function EXTRACT_PAYLOAD_FROM_ROOM(cat, rc) {
        const ws = READ_CURRENT_ROOM_WORKSHOP(rc);
        const db = (typeof window.GET_ROOM_CUSTOM_DB === 'function') ? JSON.parse(JSON.stringify(window.GET_ROOM_CUSTOM_DB(rc))) : null;
        const sd = (typeof window.GET_ROOM_SHEET_DESIGN === 'function') ? JSON.parse(JSON.stringify(window.GET_ROOM_SHEET_DESIGN(rc))) : null;

        if (cat === 'theme') {
            return { theme: ws.theme || {}, layout: ws.layout || {} };
        }
        if (cat === 'mechanics') {
            const cleanTrackers = (ws.trackers || []).map(t => Object.assign({}, t, { playerValues: {} }));
            return { trackers: cleanTrackers, macros: ws.macros || [], engine: ws.engine || {} };
        }
        if (cat === 'sheet') {
            return { sheetDesign: sd || {} };
        }
        if (cat === 'db') {
            return { customDb: db || {} };
        }
        if (cat === 'items') {
            const dbItems = (db && db.custom && Array.isArray(db.custom.items)) ? db.custom.items : [];
            const artItems = (ws.assets && Array.isArray(ws.assets.items)) ? ws.assets.items : [];
            const craftRecs = (window._craftRoomCache && window._craftRoomCache[rc] && Array.isArray(window._craftRoomCache[rc].customRecipes))
                ? window._craftRoomCache[rc].customRecipes : [];
            return { dbItems, artItems, craftRecipes: craftRecs };
        }
        if (cat === 'map') {
            let mapSnap = null;
            const scId = window._whUi.pubSceneId || '__current__';
            if (scId !== '__current__' && window._roomScenesCache && window._roomScenesCache[rc]) {
                const sc = window._roomScenesCache[rc].find(s => s.id === scId);
                if (sc && sc.mapData) mapSnap = JSON.parse(JSON.stringify(sc.mapData));
            }
            if (!mapSnap && typeof GET_MAP_STATE === 'function') {
                mapSnap = JSON.parse(JSON.stringify(GET_MAP_STATE()));
            }
            if (mapSnap) {
                // Убираем фишки игроков, оставляем только карту, врагов и интерактивные значки!
                mapSnap.tokens = (mapSnap.tokens || []).filter(t => t && !t.isPlayer);
                if (mapSnap.turnOrder) mapSnap.turnOrder.active = false;
            }
            return { mapData: mapSnap };
        }
        // 'full_system'
        const cleanTrackers = (ws.trackers || []).map(t => Object.assign({}, t, { playerValues: {} }));
        return {
            theme: ws.theme || {},
            layout: ws.layout || {},
            engine: ws.engine || {},
            trackers: cleanTrackers,
            macros: ws.macros || [],
            customDb: db || {},
            sheetDesign: sd || {}
        };
    }

    function DESCRIBE_PAYLOAD_SUMMARY(tpl) {
        const p = tpl.payload || {};
        const parts = [];
        if (p.theme && (p.theme.palette && p.theme.palette !== 'inherit' || p.theme.bannerId && p.theme.bannerId !== 'none' || p.theme.pageBgImg)) parts.push('🎨 Тема');
        if (p.layout && p.layout.mode && p.layout.mode !== 'classic') parts.push(`📐 Макет (${p.layout.mode})`);
        if (Array.isArray(p.trackers) && p.trackers.length) parts.push(`📊 Счётчиков: ${p.trackers.length}`);
        if (Array.isArray(p.macros) && p.macros.length) parts.push(`🔘 Кнопок: ${p.macros.length}`);
        if (p.sheetDesign) {
            const fc = (p.sheetDesign.customFields || []).length;
            parts.push(`📄 Лист (${p.sheetDesign.style || 'classic'}, ${p.sheetDesign.diceMode || 'd20'}${fc ? ', полей: ' + fc : ''})`);
        }
        if (p.customDb && p.customDb.custom) {
            const c = p.customDb.custom;
            const tot = Object.values(c).reduce((s, a) => s + (Array.isArray(a) ? a.length : 0), 0);
            if (tot) parts.push(`📚 Записей БД: ${tot}`);
        }
        if (Array.isArray(p.dbItems) && p.dbItems.length) parts.push(`⚔️ Предметов: ${p.dbItems.length}`);
        if (Array.isArray(p.artItems) && p.artItems.length) parts.push(`💍 Артефактов: ${p.artItems.length}`);
        if (Array.isArray(p.craftRecipes) && p.craftRecipes.length) parts.push(`⚒️ Рецептов: ${p.craftRecipes.length}`);
        if (p.mapData) {
            const pins = (p.mapData.pins || []).length;
            const toks = (p.mapData.tokens || []).length;
            parts.push(`🗺️ Карта (значков: ${pins}, врагов: ${toks})`);
        }
        return parts.join(' • ') || 'Готовый модуль Мастерской';
    }

    // ================================================================
    // 3. ПУБЛИКАЦИЯ, ЛАЙК, УДАЛЕНИЕ И ПРИМЕНЕНИЕ ШАБЛОНА В КОМНАТУ
    // ================================================================
    window.WH_PUBLISH_TEMPLATE = function() {
        const rc = CUR_ROOM();
        const user = CUR_USER();
        const me = CUR_LOGIN();
        if (!rc || !IS_GM() || !me) { showMessage('⚠️ Только для Мастера', 'Войдите в свою комнату как Гейм-Мастер, чтобы поделиться шаблоном.'); return; }

        const ws = READ_CURRENT_ROOM_WORKSHOP(rc);
        const tier = ws.tier || 'normal';
        const cat = window._whUi.pubCat || 'theme';
        if (tier === 'easy') { showMessage('🔒 Режим «Лёгкий»', 'Переключите комнату на «🟡 Нормальный» или «🔴 Профи», чтобы публиковать шаблоны.'); return; }
        if (tier !== 'pro' && CAT_MAP[cat]?.proOnly) { showMessage('🔒 Нужен режим «Профи»', `Публикация категории «${CAT_MAP[cat].name}» открыта в режиме 🔴 Профи.`); return; }

        const title = (document.getElementById('wh-pub-title')?.value || '').trim();
        const desc = (document.getElementById('wh-pub-desc')?.value || '').trim();
        const tagsRaw = (document.getElementById('wh-pub-tags')?.value || '').trim();
        const isAnon = !!document.getElementById('wh-pub-anon')?.checked;

        if (!title) { showMessage('⚠️ Введите название', 'Укажите понятное название шаблона (например: «Киберпанк — Лист и Предметы»).'); return; }

        const payload = EXTRACT_PAYLOAD_FROM_ROOM(cat, rc);
        const payloadSize = JSON.stringify(payload).length;
        if (payloadSize > 950000) {
            showMessage('⚠️ Слишком большой файл', 'В шаблоне слишком тяжёлые картинки (> 900 КБ). Уменьшите фон/карту или выберите более узкую категорию.');
            return;
        }

        const tplId = 'wt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        const tplObj = {
            id: tplId,
            category: cat,
            title,
            desc: desc || 'Пользовательский шаблон из Мастерской.',
            tags: tagsRaw ? tagsRaw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).slice(0, 6) : [],
            isAnonymous: isAnon,
            authorDisplay: isAnon ? 'Анонимный мастер' : (user.displayName || user.login),
            authorLogin: isAnon ? '' : me,
            ownerHash: MAKE_OWNER_HASH(me),
            createdAt: new Date().toLocaleDateString('ru-RU'),
            ts: Date.now(),
            likes: 0,
            downloads: 0,
            payload
        };

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/workshop_templates/${tplId}`).set(tplObj).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/workshop_templates/${encodeURIComponent(tplId)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(tplObj)
            }).catch(() => {});
        }

        window._whTemplatesCache.unshift(tplObj);
        try { localStorage.setItem(LS_HUB_CACHE, JSON.stringify(window._whTemplatesCache)); } catch (e) {}

        if (typeof window.PP_ADD_XP === 'function') window.PP_ADD_XP(45, `Опубликован шаблон «${title}»`);
        window._whUi.subMode = 'browse';
        window._whUi.catFilter = cat;
        window.RENDER_GM_WORKSHOP_MODAL();
        showMessage('🌐 Шаблон опубликован!', `«<b>${ESC(title)}</b>» появился в Библиотеке сообщества${isAnon ? ' под именем <b>🕵️ Анонимный мастер</b>' : ''}!`);
    };

    window.WH_DELETE_TEMPLATE = function(tplId) {
        const tpl = (window._whTemplatesCache || []).find(x => x.id === tplId);
        if (!tpl) return;
        if (!IS_ADMIN_NOW() && !IS_MY_TEMPLATE(tpl)) { showMessage('🔒 Нет прав', 'Удалить шаблон может только его автор или Админ.'); return; }
        if (!confirm(`Удалить шаблон «${tpl.title}» из Библиотеки сообщества?`)) return;

        window._whTemplatesCache = window._whTemplatesCache.filter(x => x.id !== tplId);
        try { localStorage.setItem(LS_HUB_CACHE, JSON.stringify(window._whTemplatesCache)); } catch (e) {}
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/workshop_templates/${tplId}`).remove().catch(() => {});
        } else {
            fetch(`${FB_ROOT}/workshop_templates/${encodeURIComponent(tplId)}.json`, { method: 'DELETE' }).catch(() => {});
        }
        if (window._whUi.previewId === tplId) window._whUi.previewId = null;
        REFRESH_HUB_IF_OPEN();
    };

    window.WH_LIKE_TEMPLATE = function(tplId) {
        const liked = GET_LIKED_IDS();
        if (liked.includes(tplId)) return;
        liked.push(tplId);
        try { localStorage.setItem(LS_LIKED_KEY, JSON.stringify(liked)); } catch (e) {}

        const tpl = (window._whTemplatesCache || []).find(x => x.id === tplId);
        if (tpl) {
            tpl.likes = (Number(tpl.likes) || 0) + 1;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                firebase.database().ref(`campaign_v2/workshop_templates/${tplId}/likes`).set(tpl.likes).catch(() => {});
            }
        }
        REFRESH_HUB_IF_OPEN();
    };

    window.WH_APPLY_TEMPLATE = function(tplId, mergeMode) {
        const rc = CUR_ROOM();
        if (!rc || !IS_GM()) {
            showMessage('ℹ️ Сначала откройте комнату', 'Зайдите в нужную комнату как Гейм-Мастер, откройте «🏛️ Мастерскую Кампании → 🌐 Шаблоны сообщества» и примените шаблон в 1 клик!');
            return;
        }
        const tpl = ALL_HUB_TEMPLATES().find(x => x.id === tplId);
        if (!tpl || !tpl.payload) return;

        const p = tpl.payload;
        const replace = (mergeMode === 'replace');
        const ws = READ_CURRENT_ROOM_WORKSHOP(rc);
        let wsDirty = false;

        // Автоматически повышаем уровень глубины комнаты, если применён Профи-шаблон
        if (['full_system', 'sheet', 'db', 'mechanics'].includes(tpl.category) && ws.tier !== 'pro') {
            ws.tier = 'pro';
            wsDirty = true;
        }

        // 1. Тема и макет
        if (p.theme) {
            ws.theme = replace ? Object.assign({}, p.theme) : Object.assign({}, ws.theme || {}, p.theme);
            wsDirty = true;
        }
        if (p.layout) {
            ws.layout = Object.assign({}, ws.layout || {}, p.layout);
            wsDirty = true;
        }
        if (p.engine) {
            ws.engine = Object.assign({}, ws.engine || {}, p.engine);
            wsDirty = true;
        }

        // 2. Счётчики и Макросы: сохраняем связи при переназначении ID.
        const trackerIds = new Map();
        if (Array.isArray(p.trackers)) {
            if (replace) ws.trackers = JSON.parse(JSON.stringify(p.trackers));
            else {
                if (!Array.isArray(ws.trackers)) ws.trackers = [];
                p.trackers.forEach(tr => {
                    const existing = ws.trackers.find(x => NORM(x.name) === NORM(tr.name));
                    const id = existing ? existing.id : 'tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
                    trackerIds.set(tr.id, id);
                    if (!existing) {
                        ws.trackers.push(Object.assign({}, JSON.parse(JSON.stringify(tr)), { id }));
                    }
                });
            }
            wsDirty = true;
        }
        if (Array.isArray(p.macros)) {
            if (replace) ws.macros = JSON.parse(JSON.stringify(p.macros));
            else {
                if (!Array.isArray(ws.macros)) ws.macros = [];
                p.macros.forEach(mc => {
                    if (!ws.macros.some(x => NORM(x.label) === NORM(mc.label))) {
                        ws.macros.push(Object.assign({}, JSON.parse(JSON.stringify(mc)), {
                            id: 'mc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
                            targetTrackerId: trackerIds.get(mc.targetTrackerId) || mc.targetTrackerId || ''
                        }));
                    }
                });
            }
            wsDirty = true;
        }

        // 3. Артефакты в ассетах Мастерской
        if (Array.isArray(p.artItems) && p.artItems.length) {
            if (!ws.assets) ws.assets = { portraits: [], objects: [], maps: [], items: [] };
            if (!Array.isArray(ws.assets.items)) ws.assets.items = [];
            if (replace) ws.assets.items = JSON.parse(JSON.stringify(p.artItems));
            else {
                p.artItems.forEach(it => {
                    if (!ws.assets.items.some(x => NORM(x.name) === NORM(it.name))) ws.assets.items.unshift(JSON.parse(JSON.stringify(it)));
                });
            }
            wsDirty = true;
        }

        if (wsDirty) WRITE_ROOM_WORKSHOP(rc, ws);

        // 4. База данных комнаты (полная или пак предметов)
        if (typeof window.GET_ROOM_CUSTOM_DB === 'function' && typeof window.SAVE_ROOM_CUSTOM_DB === 'function') {
            if (p.customDb) {
                if (replace) {
                    window.SAVE_ROOM_CUSTOM_DB(p.customDb, rc);
                } else {
                    const curDb = window.GET_ROOM_CUSTOM_DB(rc);
                    const cats = ['classes', 'races', 'items', 'spells', 'skills', 'feats', 'backgrounds'];
                    cats.forEach(c => {
                        const inc = (p.customDb.custom && Array.isArray(p.customDb.custom[c])) ? p.customDb.custom[c] : [];
                        inc.forEach(item => {
                            if (!curDb.custom[c].some(x => NORM(x.name) === NORM(item.name))) curDb.custom[c].unshift(JSON.parse(JSON.stringify(item)));
                        });
                    });
                    window.SAVE_ROOM_CUSTOM_DB(curDb, rc);
                }
            } else if (Array.isArray(p.dbItems) && p.dbItems.length) {
                const curDb = window.GET_ROOM_CUSTOM_DB(rc);
                if (replace) curDb.custom.items = JSON.parse(JSON.stringify(p.dbItems));
                else {
                    p.dbItems.forEach(it => {
                        if (!curDb.custom.items.some(x => NORM(x.name) === NORM(it.name))) curDb.custom.items.unshift(JSON.parse(JSON.stringify(it)));
                    });
                }
                window.SAVE_ROOM_CUSTOM_DB(curDb, rc);
            }
        }

        // 5. Конструктор Листа персонажа
        if (p.sheetDesign && typeof window.GET_ROOM_SHEET_DESIGN === 'function' && typeof window.SAVE_ROOM_SHEET_DESIGN === 'function') {
            if (replace) {
                window.SAVE_ROOM_SHEET_DESIGN(p.sheetDesign, rc);
            } else {
                const curSd = window.GET_ROOM_SHEET_DESIGN(rc);
                const merged = Object.assign({}, curSd, p.sheetDesign);
                const incFields = Array.isArray(p.sheetDesign.customFields) ? p.sheetDesign.customFields : [];
                merged.customFields = (curSd.customFields || []).slice();
                incFields.forEach(f => {
                    if (!merged.customFields.some(x => NORM(x.name) === NORM(f.name))) merged.customFields.push(JSON.parse(JSON.stringify(f)));
                });
                window.SAVE_ROOM_SHEET_DESIGN(merged, rc);
            }
        }

        // 6. Карта / Сцена
        if (p.mapData && typeof GET_MAP_STATE === 'function' && typeof SAVE_MAP_STATE === 'function') {
            const curMap = GET_MAP_STATE();
            const players = (curMap.tokens || []).filter(t => t && t.isPlayer);
            const nextMap = Object.assign({}, curMap, JSON.parse(JSON.stringify(p.mapData)));
            nextMap.tokens = players.concat((p.mapData.tokens || []).filter(t => t && !t.isPlayer));
            SAVE_MAP_STATE(nextMap);
            if (typeof RENDER_MAP_AREA === 'function') RENDER_MAP_AREA();
        }

        // Счётчик скачиваний в Firebase
        if (!tpl.official) {
            tpl.downloads = (Number(tpl.downloads) || 0) + 1;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                firebase.database().ref(`campaign_v2/workshop_templates/${tpl.id}/downloads`).set(tpl.downloads).catch(() => {});
            }
        }

        if (typeof window.APPLY_ROLE_VIEW === 'function') window.APPLY_ROLE_VIEW();
        window.RENDER_GM_WORKSHOP_MODAL();
        showMessage('✅ Шаблон применён!', `«<b>${ESC(tpl.title)}</b>» успешно импортирован в комнату #${ESC(rc)} (${replace ? 'с заменой раздела' : 'добавлен к текущему'})!`);
    };

    // ================================================================
    // 4. UI-ОБРАБОТЧИКИ И ОТРИСОВКА БИБЛИОТЕКИ
    // ================================================================
    window.WH_SET_SUBMODE = function(m) { window._whUi.subMode = m; window._whUi.previewId = null; REFRESH_HUB_IF_OPEN(); };
    window.WH_SET_CAT = function(c) { window._whUi.catFilter = c; window._whUi.previewId = null; REFRESH_HUB_IF_OPEN(); };
    window.WH_SET_PUB_CAT = function(c) { window._whUi.pubCat = c; REFRESH_HUB_IF_OPEN(); };
    window.WH_ON_SEARCH = function(v) {
        window._whUi.search = v || '';
        REFRESH_HUB_IF_OPEN();
        const inp = document.getElementById('wh-hub-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    function BUILD_HUB_HTML(inRoom) {
        const rc = CUR_ROOM();
        const ws = rc ? READ_CURRENT_ROOM_WORKSHOP(rc) : { tier: 'normal' };
        const tier = ws.tier || 'normal';
        const subMode = inRoom ? (window._whUi.subMode || 'browse') : 'browse';

        const modeBar = inRoom ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button data-custom-bg="1" class="gws-soft-btn ${subMode === 'browse' ? 'is-active' : ''}" onclick="WH_SET_SUBMODE('browse')">🌐 Библиотека сообщества</button>
                    <button data-custom-bg="1" class="gws-soft-btn ${subMode === 'publish' ? 'is-active' : ''}" onclick="WH_SET_SUBMODE('publish')">📤 Поделиться шаблоном</button>
                </div>
                <small style="color:var(--ui-muted,#888);">Шаблоны других мастеров + официальные модули</small>
            </div>` : '';

        // --- РЕЖИМ ПУБЛИКАЦИИ ---
        if (subMode === 'publish' && inRoom) {
            if (tier === 'easy') {
                return `${modeBar}
                    <div class="gws-box" style="text-align:center; padding:24px;">
                        <b style="color:var(--ui-accent,#d2b278);">📤 Публикация шаблонов доступна с уровня «🟡 Нормальный»</b>
                        <p style="font-size:0.86rem; color:var(--ui-muted,#aaa); margin:8px 0 12px 0;">В режиме «🟢 Лёгкий» вы можете свободно скачивать и применять любые чужие шаблоны. Чтобы делиться своими наработками, переключите комнату на «🟡 Нормальный» или «🔴 Профи».</p>
                        <button class="btn-save" onclick="GWS_SWITCH_ROOM_TIER('normal')">🟡 Переключить на «Нормальный»</button>
                    </div>`;
            }

            const pubCats = HUB_CATS.filter(c => c.id !== 'all' && (tier === 'pro' || !c.proOnly));
            if (!pubCats.some(c => c.id === window._whUi.pubCat)) window._whUi.pubCat = pubCats[0].id;
            const pCat = window._whUi.pubCat;

            const previewPayload = EXTRACT_PAYLOAD_FROM_ROOM(pCat, rc);
            const summary = DESCRIBE_PAYLOAD_SUMMARY({ payload: previewPayload });
            const scenes = (window._roomScenesCache && rc && Array.isArray(window._roomScenesCache[rc])) ? window._roomScenesCache[rc] : [];

            return `${modeBar}
                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">1. Что именно вы хотите опубликовать из комнаты #${ESC(rc)}?</b>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${pubCats.map(c => `<button data-custom-bg="1" class="gws-soft-btn ${pCat === c.id ? 'is-active' : ''}" onclick="WH_SET_PUB_CAT('${c.id}')">${c.icon} ${c.name}</button>`).join('')}
                    </div>

                    ${pCat === 'map' ? `
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">Какую карту упаковать в шаблон (фишки игроков автоматически не включаются):</small>
                            <select onchange="window._whUi.pubSceneId=this.value; RENDER_GM_WORKSHOP_MODAL();" style="width:100%; padding:7px; margin-top:3px;">
                                <option value="__current__" ${window._whUi.pubSceneId === '__current__' ? 'selected' : ''}>🗺️ Текущая открытая карта на столе</option>
                                ${scenes.map(s => `<option value="${ESC(s.id)}" ${window._whUi.pubSceneId === s.id ? 'selected' : ''}>🗺️ Сцена: ${ESC(s.name)}</option>`).join('')}
                            </select>
                        </div>` : ''}

                    <div style="background:var(--ui-panel,#221f1c); border:1px dashed var(--ui-accent,#d2b278); border-radius:8px; padding:8px 11px; font-size:0.82rem; color:var(--ui-muted,#ccc);">
                        📦 <b>Будет упаковано:</b> ${ESC(summary)}
                    </div>

                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1.3fr 1fr; gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Название шаблона:</small><input type="text" id="wh-pub-title" placeholder="Напр.: Мрачный детектив 1к100" style="width:100%; padding:7px 9px; margin-top:3px; font-weight:600;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Теги через запятую:</small><input type="text" id="wh-pub-tags" placeholder="хоррор, 1к100, детектив" style="width:100%; padding:7px 9px; margin-top:3px;"></div>
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Описание (что внутри и для каких игр подходит):</small>
                        <textarea id="wh-pub-desc" style="width:100%; min-height:70px; padding:7px 9px; margin-top:3px;" placeholder="Опишите ваш шаблон, чтобы другие мастера поняли, как его использовать..."></textarea>
                    </div>

                    <label style="display:flex; align-items:flex-start; gap:8px; padding:9px 11px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); border-radius:8px; cursor:pointer;">
                        <input type="checkbox" id="wh-pub-anon" style="width:18px; height:18px; margin-top:2px;">
                        <div style="font-size:0.84rem;">
                            <b>🕵️ Опубликовать анонимно (без указания авторства)</b><br>
                            <small style="color:var(--ui-muted,#aaa);">В базе и на карточке будет указано «Анонимный мастер», без ссылки на ваш профиль. При этом вы всё равно сможете удалить свой шаблон позже.</small>
                        </div>
                    </label>

                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <small style="color:#86efac;">✨ За публикацию начисляется +45 XP профиля</small>
                        <button class="btn-save" style="padding:9px 18px;" onclick="WH_PUBLISH_TEMPLATE()">🌐 Опубликовать в Библиотеку</button>
                    </div>
                </div>`;
        }

        // --- РЕЖИМ ПРОСМОТРА И ИМПОРТА ---
        const catF = window._whUi.catFilter || 'all';
        const q = NORM(window._whUi.search || '');
        const liked = GET_LIKED_IDS();

        const list = ALL_HUB_TEMPLATES().filter(t => {
            if (catF !== 'all' && t.category !== catF) return false;
            if (window._whUi.onlyMine && !IS_MY_TEMPLATE(t)) return false;
            if (q) {
                const hay = NORM(`${t.title} ${t.desc} ${(t.tags || []).join(' ')} ${t.authorDisplay}`);
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        const cards = list.map(t => {
            const cm = CAT_MAP[t.category] || { icon: '📦', name: 'Модуль' };
            const isMine = IS_MY_TEMPLATE(t);
            const canDel = !t.official && (isMine || IS_ADMIN_NOW());
            const isLiked = liked.includes(t.id);
            const summary = DESCRIBE_PAYLOAD_SUMMARY(t);
            const authorHtml = t.official
                ? `<span style="color:#86efac;">⭐ Официальный модуль</span>`
                : (t.isAnonymous || !t.authorLogin
                    ? `<span style="color:var(--ui-muted,#aaa);">🕵️ Анонимный мастер</span>`
                    : `<span style="color:var(--ui-accent,#d2b278); cursor:pointer; text-decoration:underline;" onclick="if(typeof OPEN_PUBLIC_USER_PROFILE==='function') OPEN_PUBLIC_USER_PROFILE('${ESC_JS(t.authorLogin)}');">👤 ${ESC(t.authorDisplay)}</span>`);

            return `
                <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,${t.official ? '#4d7c58' : '#3e372f'}); border-radius:10px; padding:12px 13px; display:flex; flex-direction:column; gap:7px; text-align:left;">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <div>
                            <span style="font-size:0.72rem; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); padding:2px 7px; border-radius:8px; color:var(--ui-accent,#e6c88c);">${cm.icon} ${cm.name}</span>
                            <div style="font-weight:700; font-size:0.98rem; color:var(--ui-text,#fff); margin-top:4px;">${ESC(t.title)}</div>
                        </div>
                        <div style="display:flex; gap:4px; align-items:center; flex-shrink:0;">
                            <button data-custom-bg="1" class="gws-soft-btn" style="padding:2px 7px !important; font-size:0.76rem !important; ${isLiked ? 'border-color:#e07a7a !important; color:#f2a3a3 !important;' : ''}" onclick="WH_LIKE_TEMPLATE('${ESC_JS(t.id)}')">❤️ ${t.likes || 0}</button>
                            ${canDel ? `<button class="btn-small btn-danger" style="padding:2px 6px; font-size:0.74rem;" title="Удалить" onclick="WH_DELETE_TEMPLATE('${ESC_JS(t.id)}')">🗑️</button>` : ''}
                        </div>
                    </div>

                    <div style="font-size:0.82rem; color:var(--ui-muted,#bbb); line-height:1.4;">${ESC(t.desc)}</div>
                    <div style="font-size:0.76rem; color:var(--ui-accent,#d2b278); background:var(--ui-panel2,#161412); padding:5px 8px; border-radius:6px;">${ESC(summary)}</div>

                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; font-size:0.74rem; color:var(--ui-muted,#888);">
                        <span>${authorHtml} • ${ESC(t.createdAt || '')}${isMine ? ' • <b>(Ваш)</b>' : ''}</span>
                        <span>📥 ${t.downloads || 0}</span>
                    </div>

                    ${inRoom ? `
                        <div style="display:flex; gap:6px; margin-top:auto; padding-top:6px; border-top:1px dashed var(--ui-border,#3e372f);">
                            <button class="btn-small btn-save" style="flex:1;" onclick="WH_APPLY_TEMPLATE('${ESC_JS(t.id)}', 'merge')">➕ Добавить к комнате</button>
                            <button data-custom-bg="1" class="gws-soft-btn" title="Заменит соответствующий раздел целиком" onclick="if(confirm('Заменить этот раздел комнаты шаблоном «${ESC_JS(t.title)}»?')) WH_APPLY_TEMPLATE('${ESC_JS(t.id)}', 'replace');">🔄 Заменить</button>
                        </div>` : `
                        <div style="font-size:0.76rem; color:var(--ui-muted,#888); padding-top:5px; border-top:1px dashed var(--ui-border,#3e372f);">
                            Откройте любую вашу комнату ГМ → 🏛️ Мастерская → 🌐 Шаблоны, чтобы импортировать в 1 клик.
                        </div>`}
                </div>`;
        }).join('') || '<div class="gws-box" style="text-align:center; padding:24px; color:var(--ui-muted,#888);">По этому фильтру шаблонов пока нет. Будьте первым, кто поделится!</div>';

        return `${modeBar}
            <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; justify-content:space-between;">
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                    ${HUB_CATS.map(c => `<button data-custom-bg="1" class="gws-soft-btn ${catF === c.id ? 'is-active' : ''}" style="padding:4px 8px !important; font-size:0.76rem !important;" onclick="WH_SET_CAT('${c.id}')">${c.icon} ${c.name}</button>`).join('')}
                </div>
                <div style="display:flex; gap:6px; align-items:center;">
                    <label style="display:inline-flex; align-items:center; gap:4px; font-size:0.78rem; cursor:pointer; color:var(--ui-muted,#aaa);"><input type="checkbox" ${window._whUi.onlyMine ? 'checked' : ''} onchange="window._whUi.onlyMine=this.checked; ${inRoom ? 'RENDER_GM_WORKSHOP_MODAL()' : 'OPEN_WORKSHOP_HUB_STANDALONE()'};" style="width:auto;"> Мои</label>
                    <input type="text" id="wh-hub-search-inp" value="${ESC(window._whUi.search)}" oninput="WH_ON_SEARCH(this.value)" placeholder="🔍 Поиск..." style="width:155px; padding:4px 8px; font-size:0.8rem;">
                </div>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:10px;">${cards}</div>`;
    }

    // Просмотр Библиотеки шаблонов прямо из Лобби ГМ (до входа в комнату)
    window.OPEN_WORKSHOP_HUB_STANDALONE = function() {
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '1040px';
        cont.innerHTML = `
            <div id="wh-standalone-hub-marker" class="gws-wrap" style="display:flex; flex-direction:column; gap:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px;">
                    <h2 style="margin:0; border:none; padding:0;">🌐 Библиотека модульных шаблонов Мастерской</h2>
                    <button class="btn-small" onclick="CM('gm-tool-modal')">✕ Закрыть</button>
                </div>
                <div style="max-height:68vh; overflow-y:auto; display:flex; flex-direction:column; gap:10px;">
                    ${BUILD_HUB_HTML(false)}
                </div>
            </div>`;
        OM('gm-tool-modal');
    };

    // ================================================================
    // 5. ИНТЕГРАЦИЯ В МАСТЕРСКУЮ ГМ И ЛОББИ ГМ
    // ================================================================
    const _ORIG_GWS_SET_TAB_WH = window.GWS_SET_TAB;
    if (typeof _ORIG_GWS_SET_TAB_WH === 'function') {
        window.GWS_SET_TAB = function(tab) {
            if (tab === 'hub') {
                window._whUi.activeInWorkshop = true;
                if (window._rdbUi) window._rdbUi.activeInWorkshop = false;
                if (window._sdUi) window._sdUi.activeInWorkshop = false;
                window.RENDER_GM_WORKSHOP_MODAL();
                return;
            }
            window._whUi.activeInWorkshop = false;
            return _ORIG_GWS_SET_TAB_WH(tab);
        };
    }

    const _ORIG_OPEN_WS_WH = window.OPEN_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_OPEN_WS_WH === 'function') {
        window.OPEN_GM_WORKSHOP_MODAL = function(tab) {
            window._whUi.activeInWorkshop = (tab === 'hub');
            if (tab === 'hub') {
                if (window._rdbUi) window._rdbUi.activeInWorkshop = false;
                if (window._sdUi) window._sdUi.activeInWorkshop = false;
            }
            return _ORIG_OPEN_WS_WH(tab === 'hub' ? 'overview' : tab);
        };
    }

    const _ORIG_RENDER_WS_WH = window.RENDER_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_RENDER_WS_WH === 'function') {
        window.RENDER_GM_WORKSHOP_MODAL = function() {
            _ORIG_RENDER_WS_WH();
            const marker = document.getElementById('gm-workshop-modal-marker');
            if (!marker) return;
            const nav = marker.querySelector('.gws-nav');
            const body = marker.querySelector('.gws-body');
            if (!nav || !body) return;

            const isActive = !!window._whUi.activeInWorkshop;
            const totCnt = ALL_HUB_TEMPLATES().length;

            if (!nav.querySelector('#gws-nav-hub-btn')) {
                const btn = document.createElement('button');
                btn.id = 'gws-nav-hub-btn';
                btn.setAttribute('data-custom-bg', '1');
                btn.className = 'gws-nav-btn' + (isActive ? ' is-active' : '');
                btn.textContent = `🌐 Шаблоны сообщества (${totCnt})`;
                btn.onclick = () => window.GWS_SET_TAB('hub');
                nav.appendChild(btn);
            }

            if (isActive) {
                nav.querySelectorAll('.gws-nav-btn').forEach(b => b.classList.toggle('is-active', b.id === 'gws-nav-hub-btn'));
                body.innerHTML = BUILD_HUB_HTML(true);
            }
        };
    }

    // Добавляем кнопку «🌐 Библиотека шаблонов» в Лобби Гейм-Мастера
    const _ORIG_LOBBY_WH = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_WH === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            _ORIG_LOBBY_WH();
            if (window._lobbyStep !== 'gm_rooms') return;
            const lobby = document.getElementById('lobby-screen');
            const tabRow = lobby && lobby.querySelector('button[onclick*="GWS_LOBBY_SET_TAB"]')?.parentElement;
            if (tabRow && !tabRow.querySelector('#wh-lobby-open-btn')) {
                const btn = document.createElement('button');
                btn.id = 'wh-lobby-open-btn';
                btn.setAttribute('data-custom-bg', '1');
                btn.className = 'gws-soft-btn';
                btn.style.cssText = 'padding:9px 14px !important; font-size:0.9rem !important;';
                btn.textContent = `🌐 Шаблоны (${ALL_HUB_TEMPLATES().length})`;
                btn.onclick = () => window.OPEN_WORKSHOP_HUB_STANDALONE();
                tabRow.appendChild(btn);
            }
        };
    }

    SYNC_WH_CLOUD();
})();
