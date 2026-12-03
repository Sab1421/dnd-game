// ================================================================
// 🏛️ МАСТЕРСКАЯ КАМПАНИИ ГЕЙМ-МАСТЕРА (gm_workshop.js)
// Единый командный центр ГМ: Кастомизация оформления комнаты (баннер,
// палитра, вводная, переименование блоков), Пресеты правил (D&D 5e / BG3),
// Сценарий по главам, Облачный блокнот, Генераторы (NPC / Слухи / Лут)
// и переработанный экран входа/создания комнаты для Мастера в Лобби.
// ================================================================
(function INIT_GM_CAMPAIGN_WORKSHOP() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_WS_PREFIX = 'dnd_gm_workshop_v1_';
    const LS_USER_ROOM_THEME_IGNORE = 'dnd_ignore_room_theme_v1';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };
    const CUR_LOGIN = () => { const u = (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null; return (u && u.login) ? String(u.login).toLowerCase().trim() : ''; };
    const IS_ADMIN_NOW = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    // ================================================================
    // 1. ПРЕСЕТЫ ОФОРМЛЕНИЯ, ПРАВИЛ И БАЗЫ ДЛЯ ГЕНЕРАТОРОВ ГМ
    // ================================================================
    const ROOM_BANNERS = [
        { id: 'none',     label: 'Стандарт',        accent: '#d2b278', bg: 'linear-gradient(135deg, #25201b 0%, #161412 100%)', pageTint: '' },
        { id: 'tavern',   label: '🍺 Таверна',       accent: '#e0a958', bg: 'radial-gradient(circle at 80% 25%, rgba(217,119,6,0.34), transparent 55%), linear-gradient(135deg, #3a2314 0%, #19120d 100%)', pageTint: 'rgba(217,119,6,0.04)' },
        { id: 'castle',   label: '🏰 Тёмный замок',  accent: '#9db4d4', bg: 'radial-gradient(circle at 75% 20%, rgba(100,116,139,0.34), transparent 55%), linear-gradient(135deg, #1d2430 0%, #11141a 100%)', pageTint: 'rgba(100,116,139,0.05)' },
        { id: 'forest',   label: '🌲 Древний лес',   accent: '#8dc495', bg: 'radial-gradient(circle at 82% 20%, rgba(34,197,94,0.28), transparent 55%), linear-gradient(135deg, #152b1e 0%, #0f1612 100%)', pageTint: 'rgba(34,197,94,0.04)' },
        { id: 'astral',   label: '🔮 Астрал',        accent: '#c084fc', bg: 'radial-gradient(circle at 25% 20%, rgba(168,85,247,0.36), transparent 48%), radial-gradient(circle at 82% 75%, rgba(56,189,248,0.28), transparent 52%), linear-gradient(135deg, #1b1433 0%, #0e101c 100%)', pageTint: 'rgba(168,85,247,0.05)' },
        { id: 'crimson',  label: '🩸 Багровая луна', accent: '#e07a7a', bg: 'radial-gradient(circle at 82% 25%, rgba(220,38,38,0.36), transparent 55%), linear-gradient(135deg, #381418 0%, #160f10 100%)', pageTint: 'rgba(220,38,38,0.04)' },
        { id: 'frost',    label: '❄️ Ледяной пик',   accent: '#7dd3fc', bg: 'radial-gradient(circle at 78% 18%, rgba(56,189,248,0.34), transparent 56%), linear-gradient(135deg, #14283b 0%, #0f151d 100%)', pageTint: 'rgba(56,189,248,0.04)' },
        { id: 'royal',    label: '👑 Золотой трон',  accent: '#f0c96e', bg: 'radial-gradient(circle at 50% 0%, rgba(245,158,11,0.36), transparent 58%), linear-gradient(135deg, #332212 0%, #18120c 100%)', pageTint: 'rgba(245,158,11,0.04)' }
    ];

    const ROOM_EMBLEMS = ['⚔️', '🐉', '🏰', '🕯️', '🔮', '🌲', '💀', '👑', '🧭', '🩸'];

    const ROOM_PALETTES = {
        inherit: { label: 'Не менять (личная палитра игрока)' },
        tavern:  { label: '🕯️ Тёплая таверна',    bg: '#191715', panel: '#221f1c', panel2: '#161412', border: '#3e372f', accent: '#d2b278' },
        slate:   { label: '🌙 Ночной сланец',     bg: '#151a22', panel: '#1c232e', panel2: '#12171f', border: '#2f3b4f', accent: '#8cb8e6' },
        moss:    { label: '🌲 Хвойный мох',       bg: '#151b17', panel: '#1c241f', panel2: '#111613', border: '#2e3d34', accent: '#9cc49b' },
        plum:    { label: '🔮 Сумеречный аметист', bg: '#19161f', panel: '#221e2a', panel2: '#15121a', border: '#3a324a', accent: '#c2a6df' },
        burgundy:{ label: '🍷 Старый бархат',     bg: '#1c1517', panel: '#261c1f', panel2: '#171113', border: '#463238', accent: '#d6a0a8' },
        abyss:   { label: '🌊 Глубокий фьорд',    bg: '#131b1e', panel: '#1a2529', panel2: '#101619', border: '#2b3d45', accent: '#82c2c2' }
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
    // 2. ХРАНИЛИЩЕ МАСТЕРСКОЙ ПО КОМНАТАМ (FIREBASE + LOCALSTORAGE)
    // ================================================================
    function DEFAULT_WORKSHOP() {
        return {
            theme: {
                emblem: '⚔️',
                subtitle: '',
                bannerId: 'none',
                customBannerImg: '',
                palette: 'inherit',
                accentColor: '',
                labels: { lore: '', tasks: '', party: '' },
                hideTasks: false,
                welcomeTitle: '',
                welcomeText: '',
                welcomeEnabled: false
            },
            chapters: [],       // [{ id, title, status: 'draft'|'active'|'done', notes, sceneId, npcId, updatedAt }]
            gmSecretNotes: '',
            updatedAt: 0
        };
    }

    window._gmWorkshopCache = {}; // { [rc]: workshopObj }
    window._gmWsUi = {
        tab: 'overview',          // 'overview' | 'theme' | 'rules' | 'chapters' | 'tools' | 'generators'
        editingChapterId: null,
        genNpc: null,
        genRumor: '',
        genLoot: null,
        // Состояние нового экрана входа/создания комнаты ГМ в Лобби
        lobbyTab: 'rooms',        // 'rooms' | 'create'
        createPreset: 'dnd5e',    // 'dnd5e' | 'bg3'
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
                const raw = localStorage.getItem(LS_WS_PREFIX + code);
                if (raw) {
                    const p = JSON.parse(raw);
                    const d = DEFAULT_WORKSHOP();
                    window._gmWorkshopCache[code] = {
                        theme: Object.assign(d.theme, p.theme || {}, { labels: Object.assign(d.theme.labels, p.theme?.labels || {}) }),
                        chapters: Array.isArray(p.chapters) ? p.chapters : [],
                        gmSecretNotes: p.gmSecretNotes || '',
                        updatedAt: p.updatedAt || 0
                    };
                }
            } catch (e) {}
        }
        if (!window._gmWorkshopCache[code]) window._gmWorkshopCache[code] = DEFAULT_WORKSHOP();
        const w = window._gmWorkshopCache[code];
        if (!w.theme) w.theme = DEFAULT_WORKSHOP().theme;
        if (!w.theme.labels) w.theme.labels = { lore: '', tasks: '', party: '' };
        if (!Array.isArray(w.chapters)) w.chapters = w.chapters ? Object.values(w.chapters) : [];
        return w;
    }

    function SAVE_WORKSHOP(ws, rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return;
        ws.updatedAt = Date.now();
        window._gmWorkshopCache[code] = ws;
        try { localStorage.setItem(LS_WS_PREFIX + code, JSON.stringify(ws)); } catch (e) {}

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${code}/workshop`).set(ws).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/rooms/${encodeURIComponent(code)}/workshop.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ws)
            }).catch(() => {});
        }
        if (CUR_ROOM() === code) APPLY_ROOM_THEME_VISUALS();
    }

    function SYNC_WORKSHOP_FOR_ROOM(roomCode) {
        const nextRc = roomCode ? String(roomCode) : null;
        if (nextRc === activeWsRoom && (!nextRc || activeWsRef)) return;
        if (activeWsRef) { activeWsRef.off(); activeWsRef = null; }
        activeWsRoom = nextRc;

        if (!nextRc) {
            CLEAR_ROOM_THEME_VISUALS();
            return;
        }

        fetch(`${FB_ROOT}/rooms/${encodeURIComponent(nextRc)}/workshop.json`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (activeWsRoom !== nextRc) return;
                if (data && typeof data === 'object') {
                    const d = DEFAULT_WORKSHOP();
                    window._gmWorkshopCache[nextRc] = {
                        theme: Object.assign(d.theme, data.theme || {}, { labels: Object.assign(d.theme.labels, data.theme?.labels || {}) }),
                        chapters: Array.isArray(data.chapters) ? data.chapters : (data.chapters ? Object.values(data.chapters) : []),
                        gmSecretNotes: data.gmSecretNotes || '',
                        updatedAt: data.updatedAt || 0
                    };
                    try { localStorage.setItem(LS_WS_PREFIX + nextRc, JSON.stringify(window._gmWorkshopCache[nextRc])); } catch (e) {}
                }
                APPLY_ROOM_THEME_VISUALS();
                MAYBE_SHOW_ROOM_WELCOME();
                if (document.getElementById('gm-workshop-modal-marker')) window.RENDER_GM_WORKSHOP_MODAL();
            }).catch(() => {});

        const attach = () => {
            if (activeWsRoom !== nextRc) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                activeWsRef = firebase.database().ref(`campaign_v2/rooms/${nextRc}/workshop`);
                activeWsRef.on('value', snap => {
                    if (activeWsRoom !== nextRc) return;
                    const val = snap.val();
                    if (val && typeof val === 'object') {
                        const d = DEFAULT_WORKSHOP();
                        window._gmWorkshopCache[nextRc] = {
                            theme: Object.assign(d.theme, val.theme || {}, { labels: Object.assign(d.theme.labels, val.theme?.labels || {}) }),
                            chapters: Array.isArray(val.chapters) ? val.chapters : (val.chapters ? Object.values(val.chapters) : []),
                            gmSecretNotes: val.gmSecretNotes || '',
                            updatedAt: val.updatedAt || 0
                        };
                        try { localStorage.setItem(LS_WS_PREFIX + nextRc, JSON.stringify(window._gmWorkshopCache[nextRc])); } catch (e) {}
                    }
                    APPLY_ROOM_THEME_VISUALS();
                    MAYBE_SHOW_ROOM_WELCOME();
                    if (document.getElementById('gm-workshop-modal-marker') && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
                        window.RENDER_GM_WORKSHOP_MODAL();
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
    // 3. СТИЛИ МАСТЕРСКОЙ И ЖИВОЕ ПРИМЕНЕНИЕ ОФОРМЛЕНИЯ КОМНАТЫ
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
            .gws-wrap select option {
                background: var(--ui-panel, #221f1c);
                color: var(--ui-text, #e5e0d7);
            }
            .gws-shell {
                display: grid;
                grid-template-columns: 205px 1fr;
                gap: 14px;
                min-height: 470px;
                max-height: 70vh;
            }
            .gws-nav {
                display: flex; flex-direction: column; gap: 5px;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 8px;
            }
            .gws-nav-btn {
                width: 100%; text-align: left !important;
                padding: 9px 11px !important; border-radius: 8px !important;
                font-size: 0.86rem !important; font-weight: 600 !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important; cursor: pointer; box-shadow: none !important;
            }
            .gws-nav-btn:hover { background: var(--ui-panel, #221f1c) !important; color: var(--ui-text, #e5e0d7) !important; }
            .gws-nav-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .gws-body {
                overflow-y: auto; padding-right: 4px;
                display: flex; flex-direction: column; gap: 12px;
            }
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
            .gws-preset-card {
                background: var(--ui-panel2, #161412);
                border: 2px solid var(--ui-border, #3e372f);
                border-radius: 11px; padding: 14px; cursor: pointer;
                text-align: left; display: flex; flex-direction: column; gap: 6px;
                transition: border-color 0.15s, transform 0.12s;
            }
            .gws-preset-card:hover { border-color: var(--ui-border-strong, #695c4c); }
            .gws-preset-card.is-selected {
                border-color: var(--ui-accent, #d2b278);
                box-shadow: 0 0 0 1px var(--ui-accent, #d2b278);
                background: var(--ui-panel, #221f1c);
            }
            .gws-room-hero-banner {
                max-width: 1740px;
                margin: 0 auto 12px auto;
                border-radius: 12px;
                border: 1px solid var(--ui-border-strong, #695c4c);
                padding: 12px 20px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 14px;
                flex-wrap: wrap;
                box-shadow: 0 6px 20px rgba(0,0,0,0.38);
            }
            @media (max-width: 820px) {
                .gws-shell { grid-template-columns: 1fr !important; max-height: none; }
                .gws-nav { flex-direction: row; flex-wrap: wrap; }
                .gws-nav-btn { width: auto; flex: 1 1 110px; text-align: center !important; padding: 7px 8px !important; }
                .gws-grid-2 { grid-template-columns: 1fr !important; }
            }
        `;
        document.head.appendChild(st);
    }

    function IS_IGNORING_ROOM_THEME() {
        return localStorage.getItem(LS_USER_ROOM_THEME_IGNORE) === '1';
    }

    window.GWS_TOGGLE_USER_ROOM_THEME = function() {
        const next = !IS_IGNORING_ROOM_THEME();
        localStorage.setItem(LS_USER_ROOM_THEME_IGNORE, next ? '1' : '0');
        APPLY_ROOM_THEME_VISUALS();
    };

    function CLEAR_ROOM_THEME_VISUALS() {
        const styleEl = document.getElementById('gm-room-custom-theme-style');
        if (styleEl) styleEl.remove();
        const bannerEl = document.getElementById('gm-room-hero-banner');
        if (bannerEl) bannerEl.remove();
        const h1 = document.querySelector('body > h1');
        if (h1 && CUR_ROOM()) h1.style.display = 'block';
    }

    function APPLY_ROOM_THEME_VISUALS() {
        ENSURE_GM_WS_CSS();
        const rc = CUR_ROOM();
        const h1 = document.querySelector('body > h1');
        if (!rc) {
            CLEAR_ROOM_THEME_VISUALS();
            return;
        }

        const ws = GET_WORKSHOP(rc);
        const th = ws.theme || DEFAULT_WORKSHOP().theme;
        const room = (typeof GET_ROOMS === 'function' ? GET_ROOMS() : []).find(r => String(r.code) === rc) || { code: rc, name: 'Кампания' };
        const ignoreTheme = IS_IGNORING_ROOM_THEME();
        const isComfortEyes = document.body.classList.contains('ui-comfort-eyes');

        // 1. CSS-переменные атмосферы комнаты (не перебивают режим комфорта для глаз и уважают выбор игрока)
        let styleEl = document.getElementById('gm-room-custom-theme-style');
        if (!ignoreTheme && !isComfortEyes && ((th.palette && th.palette !== 'inherit' && ROOM_PALETTES[th.palette]) || th.accentColor)) {
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'gm-room-custom-theme-style';
                document.head.appendChild(styleEl);
            }
            const pal = (th.palette && ROOM_PALETTES[th.palette]) ? ROOM_PALETTES[th.palette] : null;
            const rules = [];
            if (pal && pal.bg) {
                rules.push(`--ui-bg: ${pal.bg}; --ui-panel: ${pal.panel}; --ui-panel2: ${pal.panel2}; --ui-border: ${pal.border};`);
            }
            const acc = th.accentColor || (pal && pal.accent) || '';
            if (acc) rules.push(`--ui-accent: ${acc};`);
            styleEl.textContent = `:root { ${rules.join(' ')} }`;
        } else if (styleEl) {
            styleEl.remove();
        }

        // 2. Атмосферный баннер-шапка комнаты вместо сухого <h1> (если настроен баннер, эмблема, подзаголовок или вводная)
        const hasCustomHeader = !!(
            (th.bannerId && th.bannerId !== 'none') ||
            th.customBannerImg ||
            th.subtitle ||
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
                ? `linear-gradient(90deg, rgba(16,14,12,0.88) 0%, rgba(16,14,12,0.55) 60%, rgba(16,14,12,0.82) 100%), url("${th.customBannerImg}") center/cover no-repeat`
                : bnPreset.bg;
            bannerEl.style.background = bgStyle;
            bannerEl.style.borderColor = th.accentColor || bnPreset.accent || 'var(--ui-border-strong, #695c4c)';

            const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(rc) : { settings: {} };
            const ruleTag = meta.settings?.inspMode === 'bg3' ? '🔥 BG3' : '📜 D&D 5e';
            const hasThemeOverride = !!(th.palette && th.palette !== 'inherit') || !!th.accentColor;

            bannerEl.innerHTML = `
                <div style="display:flex; align-items:center; gap:12px; text-align:left;">
                    <span style="font-size:2rem; line-height:1;">${ESC(th.emblem || '⚔️')}</span>
                    <div>
                        <div style="font-size:1.35rem; font-weight:800; color:${ESC(th.accentColor || bnPreset.accent || '#e6c88c')}; line-height:1.2;">
                            ${ESC(room.name)} <small style="font-size:0.74rem; color:#bbb; font-weight:normal;">(#${ESC(rc)} • ${ruleTag})</small>
                        </div>
                        ${th.subtitle ? `<div style="font-size:0.86rem; color:#d5cfc5; margin-top:2px;">${ESC(th.subtitle)}</div>` : ''}
                    </div>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    ${th.welcomeEnabled && th.welcomeText ? `<button class="btn-small" onclick="GWS_OPEN_WELCOME_MODAL(true)">📜 Вводная</button>` : ''}
                    ${hasThemeOverride && !IS_GM() ? `<button class="btn-small" title="Переключить: оформление комнаты или ваша личная палитра" onclick="GWS_TOGGLE_USER_ROOM_THEME()">${ignoreTheme ? '🎨 Моя тема' : '🎨 Тема комнаты'}</button>` : ''}
                    ${IS_GM() ? `<button class="btn-small" onclick="OPEN_GM_WORKSHOP_MODAL('theme')">🎨 Оформление</button>` : ''}
                </div>`;
        } else {
            if (bannerEl) bannerEl.remove();
            if (h1) h1.style.display = 'block';
        }

        // 3. Кастомные названия блоков и видимость «Задач»
        const tasksEl = document.getElementById('tasks-content');
        if (tasksEl && tasksEl.parentElement) {
            tasksEl.parentElement.style.display = (!IS_GM() && th.hideTasks) ? 'none' : '';
            const tH2 = tasksEl.parentElement.querySelector('h2');
            if (tH2 && th.labels?.tasks) tH2.textContent = '📋 ' + th.labels.tasks;
        }
        const loreBtn = document.querySelector('#left-column button[onclick*="lorebook-modal"]');
        if (loreBtn) loreBtn.textContent = '📖 ' + (th.labels?.lore || 'Лорбук');
        const partyPanel = document.getElementById('party-list')?.parentElement;
        const partyH2 = partyPanel && partyPanel.querySelector('h2');
        if (partyH2) partyH2.textContent = '👥 ' + (th.labels?.party || 'Отряд');
    }

    window.GWS_OPEN_WELCOME_MODAL = function(force = false) {
        const rc = CUR_ROOM();
        if (!rc) return;
        const ws = GET_WORKSHOP(rc);
        const th = ws.theme || {};
        if (!th.welcomeText) return;
        const seenKey = `dnd_seen_welcome_${rc}_${CUR_LOGIN()}`;
        const stamp = String(th.welcomeText.length + '_' + (th.welcomeTitle || '').length);
        if (!force && localStorage.getItem(seenKey) === stamp) return;
        localStorage.setItem(seenKey, stamp);

        const bnPreset = ROOM_BANNERS.find(b => b.id === th.bannerId) || ROOM_BANNERS[0];
        const bgStyle = (th.bannerId === 'custom' && th.customBannerImg)
            ? `linear-gradient(180deg, rgba(16,14,12,0.5), rgba(16,14,12,0.92)), url("${th.customBannerImg}") center/cover`
            : bnPreset.bg;

        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '620px';
        cont.innerHTML = `
            <div style="background:${bgStyle}; border:1px solid ${ESC(th.accentColor || bnPreset.accent || '#d2b278')}; border-radius:10px; padding:18px; margin-bottom:14px; text-align:left;">
                <div style="font-size:1.3rem; font-weight:800; color:${ESC(th.accentColor || bnPreset.accent || '#e6c88c')};">${ESC(th.emblem || '📜')} ${ESC(th.welcomeTitle || 'Добро пожаловать в кампанию')}</div>
                ${th.subtitle ? `<div style="font-size:0.86rem; color:#d5cfc5; margin-top:3px;">${ESC(th.subtitle)}</div>` : ''}
            </div>
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:14px 16px; text-align:left; white-space:pre-wrap; line-height:1.55; font-size:0.95rem; max-height:48vh; overflow-y:auto;">${ESC(th.welcomeText)}</div>
            <div style="margin-top:14px; text-align:right;"><button class="btn-save" onclick="CM('gm-tool-modal')">⚔️ Принято, к игре!</button></div>
        `;
        OM('gm-tool-modal');
    };

    function MAYBE_SHOW_ROOM_WELCOME() {
        if (IS_GM() || !CUR_ROOM()) return;
        const ws = GET_WORKSHOP(CUR_ROOM());
        if (ws.theme && ws.theme.welcomeEnabled && ws.theme.welcomeText) {
            if (!document.querySelector('.modal.active')) window.GWS_OPEN_WELCOME_MODAL(false);
        }
    }

    // ================================================================
    // 4. ЧИСТКА ПУЛЬТА МАСТЕРА (УБИРАЕМ ДУБЛЬ «ЗАДАЧИ ПАРТИИ», ДОБАВЛЯЕМ «МАСТЕРСКУЮ»)
    // ================================================================
    function POLISH_GM_LEFT_COLUMN() {
        if (!IS_GM()) return;
        const gmMenu = document.getElementById('gm-left-menu');
        if (!gmMenu) return;
        const firstPanel = gmMenu.querySelector('.panel');
        const btnWrap = firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]');
        if (!btnWrap) return;

        // 1. Убираем дублирующую кнопку «Задачи партии» (блок «📋 Задачи отряда» уже есть ниже!)
        Array.from(btnWrap.querySelectorAll('button')).forEach(b => {
            if (/задачи партии/i.test(b.textContent || '')) b.remove();
        });

        // 2. Вставляем главную кнопку «🏛️ Мастерская Кампании» первой в Пульт Мастера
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
    // 5. ПЕРЕРАБОТАННЫЙ ЭКРАН ВХОДА И СОЗДАНИЯ КОМНАТЫ ДЛЯ ГМ В ЛОББИ
    // ================================================================
    window.GWS_LOBBY_SET_TAB = function(tab) { window._gmWsUi.lobbyTab = tab; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_PRESET = function(p) { window._gmWsUi.createPreset = p; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_EMBLEM = function(e) { window._gmWsUi.createEmblem = e; RENDER_LOBBY_HTML(); };
    window.GWS_LOBBY_SET_BANNER = function(b) { window._gmWsUi.createBanner = b; RENDER_LOBBY_HTML(); };

    window.GWS_LOBBY_ENTER_WORKSHOP = function(roomCode) {
        openWorkshopAfterEnter = true;
        window.ENTER_ROOM_AS_GM(roomCode);
    };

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
        const next = rooms.filter(x => String(x.code) !== String(roomCode));
        SAVE_ROOMS(next);
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${roomCode}`).remove().catch(() => {});
        }
        RENDER_LOBBY_HTML();
    };

    window.GWS_CREATE_CAMPAIGN_SUBMIT = function(openWs) {
        const name = (document.getElementById('gws-new-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название вашей кампании.'); return; }

        // Проверка балансного лимита комнат из profile_plus.js (если подключен)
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
                showMessage('🔒 Лимит комнат', `На ${lv}-м уровне профиля доступно до ${maxR} собственных комнат (сейчас: ${myRoomsCnt}). Повысьте уровень профиля или удалите старую комнату.`);
                return;
            }
        }

        const rooms = GET_ROOMS();
        let code = '', guard = 0;
        do { code = String(Math.floor(1000 + Math.random() * 9000)); guard++; }
        while (rooms.some(r => String(r.code) === code) && guard < 100);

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
            coMasters: [],
            passHash,
            hasPassword: !!passHash,
            settings: { preset, inspMode: inspVal, mcMode: mcVal, tasksMode: tasksVal }
        };

        rooms.push(newRoom);
        SAVE_ROOMS(rooms);
        if (typeof window.SAVE_ROOM_META === 'function') window.SAVE_ROOM_META(code, newRoom);

        // Сразу сохраняем выбранное оформление Мастерской для новой комнаты
        const ws = DEFAULT_WORKSHOP();
        ws.theme.emblem = window._gmWsUi.createEmblem || '⚔️';
        ws.theme.subtitle = subtitle;
        ws.theme.bannerId = window._gmWsUi.createBanner || 'tavern';
        SAVE_WORKSHOP(ws, code);

        if (typeof window.PP_ADD_XP === 'function') window.PP_ADD_XP(30, 'Создана новая кампания');
        openWorkshopAfterEnter = !!openWs;
        window.ENTER_ROOM_AS_GM(code);
    };

    function RENDER_CLEAN_GM_LOBBY_STEP() {
        const lobby = document.getElementById('lobby-screen');
        if (!lobby || window._lobbyStep !== 'gm_rooms') return;
        if (window._hubMainTab && window._hubMainTab !== 'play') return;

        // Находим старую карточку входа ГМ (оставляя верхнюю шапку Хаба и кнопку Назад нетронутыми!)
        const oldCard = Array.from(lobby.children).find(el => el.classList.contains('panel') && el.querySelector('#lobby-gm-room'));
        if (!oldCard) return;

        ENSURE_GM_WS_CSS();
        const rooms = GET_ROOMS();
        const tab = window._gmWsUi.lobbyTab || 'rooms';
        const me = CUR_LOGIN();

        const tabBtn = (id, lbl) => `<button data-custom-bg="1" class="gws-soft-btn ${tab === id ? 'is-active' : ''}" style="flex:1; padding:9px 14px !important; font-size:0.92rem !important;" onclick="GWS_LOBBY_SET_TAB('${id}')">${lbl}</button>`;

        let bodyHTML = '';
        if (tab === 'rooms') {
            const roomCards = rooms.map(r => {
                const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(r.code) : { settings: {} };
                const ws = GET_WORKSHOP(r.code);
                const canGm = (typeof window.CAN_USER_GM_ROOM === 'function') ? window.CAN_USER_GM_ROOM(r.code) : true;
                const isOwner = !!(meta.ownerLogin && meta.ownerLogin === me);
                const canDel = IS_ADMIN_NOW() || isOwner;
                const bn = ROOM_BANNERS.find(b => b.id === ws.theme?.bannerId) || ROOM_BANNERS[0];

                const badges = [];
                if (isOwner) badges.push('👑 Ваша');
                else if (canGm && meta.ownerLogin) badges.push('🤝 Со-мастер');
                else if (!canGm) badges.push(`🔒 Владелец: @${meta.ownerLogin}`);
                if (meta.hasPassword) badges.push('🔑 Пароль');
                badges.push(meta.settings?.inspMode === 'bg3' ? '🔥 Стиль BG3' : '📜 D&D 5e');

                return `
                    <div style="background:${bn.bg}; border:1px solid ${canGm ? 'var(--ui-border-strong,#695c4c)' : 'var(--ui-border,#3e372f)'}; border-radius:11px; padding:14px 16px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:10px; opacity:${canGm ? '1' : '0.68'};">
                        <div style="display:flex; align-items:center; gap:12px; flex:1; min-width:220px;">
                            <div style="font-size:1.9rem;">${ESC(ws.theme?.emblem || '🏰')}</div>
                            <div>
                                <div style="font-weight:700; font-size:1.05rem; color:var(--ui-accent,#e6c88c);">${ESC(r.name)} <small style="color:#aaa; font-weight:normal;">#${ESC(r.code)}</small></div>
                                ${ws.theme?.subtitle ? `<div style="font-size:0.82rem; color:#ccc; margin-top:1px;">${ESC(ws.theme.subtitle)}</div>` : ''}
                                <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">
                                    ${badges.map(b => `<span style="background:rgba(16,14,12,0.75); border:1px solid rgba(255,255,255,0.14); padding:2px 8px; border-radius:8px; font-size:0.74rem; color:#e5e0d7;">${ESC(b)}</span>`).join('')}
                                </div>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            ${canGm ? `
                                <button class="btn-save" style="padding:8px 14px;" onclick="ENTER_ROOM_AS_GM('${ESC_JS(r.code)}')">👑 Открыть стол</button>
                                <button data-custom-bg="1" class="gws-soft-btn" style="padding:8px 11px !important;" onclick="GWS_LOBBY_ENTER_WORKSHOP('${ESC_JS(r.code)}')">🏛️ Мастерская</button>
                            ` : `<span style="font-size:0.8rem; color:#aaa;">Только просмотр</span>`}
                            ${canDel ? `<button class="btn-small btn-danger" title="Удалить комнату" onclick="GWS_LOBBY_DELETE_ROOM('${ESC_JS(r.code)}')">🗑️</button>` : ''}
                        </div>
                    </div>`;
            }).join('');

            bodyHTML = roomCards || `<div class="gws-box" style="text-align:center; padding:26px; color:var(--ui-muted,#888);">Комнат пока нет — создайте свою первую кампанию во вкладке «➕ Создать кампанию»!</div>`;
        } else {
            const p = window._gmWsUi.createPreset || 'dnd5e';
            const adv = !!window._gmWsUi.createAdvanced;
            bodyHTML = `
                <div style="display:flex; flex-direction:column; gap:14px;">
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:10px;">1. Название, описание и доступ</b>
                        <div class="gws-grid-2" style="display:grid; grid-template-columns:1.3fr 1fr; gap:10px; margin-bottom:10px;">
                            <div>
                                <small style="color:var(--ui-muted,#aaa);">Название кампании:</small>
                                <input type="text" id="gws-new-name" placeholder="Напр.: Тени Невервинтера" style="width:100%; padding:9px 11px; margin-top:4px; font-weight:600;">
                            </div>
                            <div>
                                <small style="color:var(--ui-muted,#aaa);">Пароль для игроков (необязательно):</small>
                                <input type="password" id="gws-new-pass" placeholder="Пусто = открытая комната" style="width:100%; padding:9px 11px; margin-top:4px;">
                            </div>
                        </div>
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">Короткий подзаголовок / жанр (видно в шапке комнаты):</small>
                            <input type="text" id="gws-new-subtitle" placeholder="Напр.: Мрачное фэнтези • Старт с 1 уровня" style="width:100%; padding:8px 11px; margin-top:4px;">
                        </div>
                    </div>

                    <div class="gws-box">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                            <b style="color:var(--ui-accent,#d2b278);">2. Стиль правил кампании</b>
                            <button data-custom-bg="1" class="gws-soft-btn" style="padding:3px 9px !important; font-size:0.76rem !important;" onclick="window._gmWsUi.createAdvanced=!window._gmWsUi.createAdvanced; RENDER_LOBBY_HTML();">
                                ${adv ? '▲ Скрыть тонкие правила' : '⚙️ Тонкие правила'}
                            </button>
                        </div>
                        <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                            <div class="gws-preset-card ${p === 'dnd5e' ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_PRESET('dnd5e')">
                                <div style="font-weight:700; color:var(--ui-accent,#e6c88c); font-size:1rem;">📜 Классический D&D 5e</div>
                                <div style="font-size:0.82rem; color:var(--ui-muted,#bbb); line-height:1.4;">
                                    • Вдохновение: преимущество 2к20 <b>до броска</b> (макс. 1)<br>
                                    • Мультиклассы: требования характеристик 13+<br>
                                    • Строгий классический баланс настолки
                                </div>
                            </div>
                            <div class="gws-preset-card ${p === 'bg3' ? 'is-selected' : ''}" onclick="GWS_LOBBY_SET_PRESET('bg3')">
                                <div style="font-weight:700; color:#f59e0b; font-size:1rem;">🔥 Авторский стиль BG3</div>
                                <div style="font-size:0.82rem; color:var(--ui-muted,#bbb); line-height:1.4;">
                                    • Вдохновение: переброс <b>после провала</b> (до 4 шт.)<br>
                                    • Мультиклассы: свободные без ограничений 13+<br>
                                    • Динамичная игра в духе Baldur's Gate 3
                                </div>
                            </div>
                        </div>

                        ${adv ? `
                            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:8px; margin-top:10px; padding-top:10px; border-top:1px dashed var(--ui-border,#3e372f);">
                                <div>
                                    <small style="color:var(--ui-muted,#aaa);">⭐ Вдохновение:</small>
                                    <select id="gws-new-insp" style="width:100%; padding:7px; margin-top:3px;">
                                        <option value="dnd5e" ${p === 'dnd5e' ? 'selected' : ''}>D&D 5e (2к20 заранее)</option>
                                        <option value="bg3" ${p === 'bg3' ? 'selected' : ''}>BG3 (переброс, макс. 4)</option>
                                    </select>
                                </div>
                                <div>
                                    <small style="color:var(--ui-muted,#aaa);">🎭 Мультиклассы:</small>
                                    <select id="gws-new-mc" style="width:100%; padding:7px; margin-top:3px;">
                                        <option value="dnd5e" ${p === 'dnd5e' ? 'selected' : ''}>По правилам 5e (13+)</option>
                                        <option value="free" ${p === 'bg3' ? 'selected' : ''}>Свободные</option>
                                        <option value="off">Отключены</option>
                                    </select>
                                </div>
                                <div>
                                    <small style="color:var(--ui-muted,#aaa);">📋 Кто пишет «Задачи»:</small>
                                    <select id="gws-new-tasks" style="width:100%; padding:7px; margin-top:3px;">
                                        <option value="gm_only" selected>Только Гейм-Мастер</option>
                                        <option value="all">Мастер и игроки</option>
                                    </select>
                                </div>
                            </div>` : ''}
                    </div>

                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">3. Эмблема и атмосфера комнаты</b>
                        <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:9px;">
                            ${ROOM_EMBLEMS.map(em => `<button data-custom-bg="1" class="gws-soft-btn ${window._gmWsUi.createEmblem === em ? 'is-active' : ''}" style="padding:5px 9px !important; font-size:1rem !important;" onclick="GWS_LOBBY_SET_EMBLEM('${em}')">${em}</button>`).join('')}
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            ${ROOM_BANNERS.map(b => `<button data-custom-bg="1" class="gws-soft-btn ${window._gmWsUi.createBanner === b.id ? 'is-active' : ''}" onclick="GWS_LOBBY_SET_BANNER('${b.id}')">${b.label}</button>`).join('')}
                        </div>
                    </div>

                    <div style="display:flex; gap:10px; flex-wrap:wrap;">
                        <button class="btn-save" style="flex:1.4; padding:12px; font-size:1rem;" onclick="GWS_CREATE_CAMPAIGN_SUBMIT(true)">🏛️ Создать и открыть Мастерскую</button>
                        <button class="btn-cast" style="flex:1; padding:12px; font-size:0.95rem;" onclick="GWS_CREATE_CAMPAIGN_SUBMIT(false)">👑 Создать и сразу на стол</button>
                    </div>
                </div>`;
        }

        oldCard.className = 'panel gws-wrap';
        oldCard.style.cssText = 'max-width:960px; margin:0 auto; padding:22px 24px;';
        oldCard.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:12px; margin-bottom:14px;">
                <div>
                    <h2 style="margin:0; border:none; padding:0; font-size:1.35rem;">👑 Стол и Мастерская Гейм-Мастера</h2>
                    <small style="color:var(--ui-muted,#aaa);">Выберите готовую кампанию или создайте новую с нужными правилами и оформлением</small>
                </div>
                <div style="display:flex; align-items:center; gap:7px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); padding:5px 10px; border-radius:8px;">
                    <small style="color:var(--ui-muted,#aaa);">Ник ГМ:</small>
                    <input type="text" value="${ESC(GET_GM_NAME())}" oninput="SAVE_GM_NAME(this.value)" style="width:140px; padding:4px 8px; font-size:0.86rem;">
                </div>
            </div>

            <div style="display:flex; gap:6px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:4px; margin-bottom:16px;">
                ${tabBtn('rooms', `🏰 Комнаты (${rooms.length})`)}
                ${tabBtn('create', '➕ Создать новую кампанию')}
            </div>

            ${bodyHTML}
        `;
    }

    // ================================================================
    // 6. ПОЛНОРАЗМЕРНАЯ «🏛️ МАСТЕРСКАЯ КАМПАНИИ» (6 ВКЛАДОК ВНУТРИ КОМНАТЫ)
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
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Действия вкладки «🎨 Оформление комнаты» ---
    window.GWS_SET_THEME_FIELD = function(field, val) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.theme[field] = val;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SAVE_THEME_TEXTS = function() {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        ws.theme.subtitle = (document.getElementById('gws-th-sub')?.value || '').trim();
        ws.theme.accentColor = (document.getElementById('gws-th-acc')?.value || '').trim();
        ws.theme.labels = {
            lore: (document.getElementById('gws-lbl-lore')?.value || '').trim(),
            tasks: (document.getElementById('gws-lbl-tasks')?.value || '').trim(),
            party: (document.getElementById('gws-lbl-party')?.value || '').trim()
        };
        ws.theme.hideTasks = !!document.getElementById('gws-th-hidetasks')?.checked;
        ws.theme.welcomeEnabled = !!document.getElementById('gws-th-wel-on')?.checked;
        ws.theme.welcomeTitle = (document.getElementById('gws-th-wel-title')?.value || '').trim();
        ws.theme.welcomeText = (document.getElementById('gws-th-wel-text')?.value || '').trim();
        SAVE_WORKSHOP(ws);
        showMessage('✅ Оформление применено', 'Новый вид комнаты синхронизирован со всеми участниками!');
    };

    window.GWS_UPLOAD_BANNER_IMG = function() {
        if (!IS_GM()) return;
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const reader = new FileReader();
            reader.onload = ev => {
                const img = new Image();
                img.onload = () => {
                    const cw = 1100, ch = 220;
                    const c = document.createElement('canvas');
                    c.width = cw; c.height = ch;
                    const scale = Math.max(cw / img.width, ch / img.height);
                    const sw = cw / scale, sh = ch / scale;
                    c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cw, ch);
                    const ws = GET_WORKSHOP();
                    ws.theme.customBannerImg = c.toDataURL('image/jpeg', 0.8);
                    ws.theme.bannerId = 'custom';
                    SAVE_WORKSHOP(ws);
                    window.RENDER_GM_WORKSHOP_MODAL();
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(f);
        };
        inp.click();
    };

    // --- Действия вкладки «📜 Правила» ---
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
        APPLY_ROOM_THEME_VISUALS();
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SAVE_RULES_FORM = function() {
        if (!IS_GM()) return;
        const rc = CUR_ROOM();
        if (!rc || typeof window.GET_ROOM_META !== 'function') return;
        const meta = window.GET_ROOM_META(rc);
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

        if (nameVal) {
            const rooms = GET_ROOMS();
            const r = rooms.find(x => String(x.code) === rc);
            if (r) { r.name = nameVal; SAVE_ROOMS(rooms); }
        }
        window.SAVE_ROOM_META(rc, meta);
        APPLY_ROOM_THEME_VISUALS();
        showMessage('✅ Правила сохранены', 'Настройки кампании обновлены для всех игроков комнаты.');
    };

    // --- Действия вкладки «🎬 Сценарий и Главы» ---
    window.GWS_SAVE_CHAPTER = function() {
        if (!IS_GM()) return;
        const title = (document.getElementById('gws-ch-title')?.value || '').trim();
        const notes = (document.getElementById('gws-ch-notes')?.value || '').trim();
        const status = document.getElementById('gws-ch-status')?.value || 'draft';
        const sceneId = document.getElementById('gws-ch-scene')?.value || '';
        const npcId = document.getElementById('gws-ch-npc')?.value || '';
        if (!title) { showMessage('⚠️ Введите название', 'Укажите название главы или сцены.'); return; }

        const ws = GET_WORKSHOP();
        if (window._gmWsUi.editingChapterId) {
            const ex = ws.chapters.find(c => c.id === window._gmWsUi.editingChapterId);
            if (ex) Object.assign(ex, { title, notes, status, sceneId, npcId, updatedAt: Date.now() });
            window._gmWsUi.editingChapterId = null;
        } else {
            ws.chapters.push({ id: 'ch_' + Date.now(), title, notes, status, sceneId, npcId, updatedAt: Date.now() });
        }
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_DELETE_CHAPTER = function(chId) {
        if (!IS_GM() || !confirm('Удалить эту главу из сценария?')) return;
        const ws = GET_WORKSHOP();
        ws.chapters = ws.chapters.filter(c => c.id !== chId);
        if (window._gmWsUi.editingChapterId === chId) window._gmWsUi.editingChapterId = null;
        SAVE_WORKSHOP(ws);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_LAUNCH_CHAPTER = function(chId) {
        if (!IS_GM()) return;
        const ws = GET_WORKSHOP();
        const ch = ws.chapters.find(c => c.id === chId);
        if (!ch) return;

        ws.chapters.forEach(x => { if (x.status === 'active') x.status = 'done'; });
        ch.status = 'active';
        SAVE_WORKSHOP(ws);

        if (ch.sceneId && typeof window.GM_LOAD_SCENE === 'function') {
            window.GM_LOAD_SCENE(ch.sceneId);
        }
        if (ch.npcId && typeof window.VN_START_SCENE_WITH_NPC === 'function') {
            window.VN_START_SCENE_WITH_NPC(ch.npcId);
        } else {
            CM('gm-tool-modal');
        }
        LOG_COMBAT_TO_CHAT(`🎬 Начинается глава: «${ch.title}»!`);
    };

    window.GWS_SAVE_CLOUD_NOTES = function() {
        if (!IS_GM()) return;
        const val = document.getElementById('gws-cloud-notes-area')?.value || '';
        const ws = GET_WORKSHOP();
        ws.gmSecretNotes = val;
        localStorage.setItem('dnd_gm_secret_notes', val);
        SAVE_WORKSHOP(ws);
        showMessage('💾 Блокнот сохранён', 'Ваши секретные заметки синхронизированы в облаке комнаты.');
    };

    // --- Генераторы Мастера (NPC / Слухи / Лут) ---
    window.GWS_GEN_RANDOM_NPC = function() {
        const pick = a => a[Math.floor(Math.random() * a.length)];
        const name = `${pick(GEN_FIRST_NAMES)} ${pick(GEN_SURNAMES)}`;
        const role = pick(GEN_ROLES);
        const race = pick(GEN_RACES);
        const quirk = pick(GEN_QUIRKS);
        const motive = pick(GEN_MOTIVES);
        let avatar = '';
        let emotions = {};
        if (window.NPC_ASSETS && Array.isArray(window.NPC_ASSETS.sets) && window.NPC_ASSETS.sets.length) {
            const rndSet = pick(window.NPC_ASSETS.sets);
            avatar = rndSet.preview || '';
            emotions = Object.assign({}, rndSet.emotions || {});
        } else if (window.NPC_ASSETS && Array.isArray(window.NPC_ASSETS.avatars) && window.NPC_ASSETS.avatars.length) {
            avatar = pick(window.NPC_ASSETS.avatars);
            emotions = { neutral: avatar };
        }
        window._gmWsUi.genNpc = { name, role, race, quirk, motive, avatar, emotions };
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_ADD_GEN_NPC_TO_STUDIO = function() {
        if (!IS_GM() || !window._gmWsUi.genNpc) return;
        const g = window._gmWsUi.genNpc;
        const rc = CUR_ROOM();
        if (!rc) return;
        const newNpc = {
            id: 'npc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            name: g.name, role: g.role, race: g.race,
            attitude: g.role === 'Трактирщик' || g.role === 'Странствующий торговец' ? 'merchant' : 'neutral',
            voice: g.quirk,
            gmSecret: g.motive,
            avatar: g.avatar || '',
            emotions: g.emotions || {},
            defaultText: `Приветствую, путники. Я ${g.name}. Что привело вас сюда?`,
            choices: ['Расспросить о местных слухах', 'Предложить дело', 'Уйти'],
            quickLines: [],
            updatedAt: Date.now()
        };
        if (!window._vnNpcsCache) window._vnNpcsCache = {};
        const list = Array.isArray(window._vnNpcsCache[rc]) ? window._vnNpcsCache[rc].slice() : [];
        list.unshift(newNpc);
        window._vnNpcsCache[rc] = list;
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${rc}/vn_studio/npcs/${newNpc.id}`).set(newNpc).catch(() => {});
        }
        showMessage('✅ Добавлен в «🎭 Персонажи NPC»', `«<b>${ESC(g.name)}</b>» (${ESC(g.role)}) сохранён в комнату — можно сразу запустить диалог!`);
    };

    window.GWS_GEN_RANDOM_RUMOR = function() {
        window._gmWsUi.genRumor = GEN_RUMORS[Math.floor(Math.random() * GEN_RUMORS.length)];
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.GWS_SEND_RUMOR_TO_TASKS = function() {
        if (!IS_GM() || !window._gmWsUi.genRumor) return;
        const cur = localStorage.getItem('dnd_tasks') || '';
        const next = (cur ? cur + '\n' : '') + '• [Слух] ' + window._gmWsUi.genRumor;
        localStorage.setItem('dnd_tasks', next);
        if (typeof LDT === 'function') LDT();
        if (typeof RENDER_GM_LEFT_COLUMN === 'function') RENDER_GM_LEFT_COLUMN();
        showMessage('📋 Добавлено в Задачи', 'Слух добавлен в список задач отряда.');
    };

    window.GWS_GEN_RANDOM_LOOT = function() {
        const cs = GC(), rc = CUR_ROOM();
        const idxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
        const avgLv = idxs.length ? Math.round(idxs.reduce((s, i) => s + (cs[i]?.level || 1), 0) / idxs.length) : 1;
        const gold = Math.max(5, (Math.floor(Math.random() * 15) + 5) * avgLv * 2);
        const catalog = (gameData.items && Array.isArray(gameData.items.catalog)) ? gameData.items.catalog : [];
        const picks = [];
        for (let k = 0; k < 2 && catalog.length; k++) {
            picks.push(catalog[Math.floor(Math.random() * catalog.length)].name);
        }
        window._gmWsUi.genLoot = { gold, items: picks, avgLv };
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // --- Построение контента вкладок Мастерской ---
    window.RENDER_GM_WORKSHOP_MODAL = function() {
        ENSURE_GM_WS_CSS();
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '1060px';

        const rc = CUR_ROOM();
        const ws = GET_WORKSHOP(rc);
        const th = ws.theme;
        const room = (typeof GET_ROOMS === 'function' ? GET_ROOMS() : []).find(r => String(r.code) === rc) || { code: rc, name: 'Кампания' };
        const meta = (typeof window.GET_ROOM_META === 'function') ? window.GET_ROOM_META(rc) : { settings: {}, coMasters: [] };
        const tab = window._gmWsUi.tab || 'overview';

        const npcs = (window._vnNpcsCache && rc && Array.isArray(window._vnNpcsCache[rc])) ? window._vnNpcsCache[rc] : (typeof GET_NPCS === 'function' ? GET_NPCS() : []);
        const scenes = (window._roomScenesCache && rc && Array.isArray(window._roomScenesCache[rc])) ? window._roomScenesCache[rc] : [];
        const bestiary = (typeof GET_BESTIARY === 'function') ? GET_BESTIARY() : [];
        const events = (typeof GET_PREPARED_EVENTS === 'function') ? GET_PREPARED_EVENTS() : [];
        const sqs = (window._secretQuestsCache && rc && Array.isArray(window._secretQuestsCache[rc])) ? window._secretQuestsCache[rc] : [];
        const partyCnt = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc).length : GC().length;

        const navBtn = (id, lbl) => `<button data-custom-bg="1" class="gws-nav-btn ${tab === id ? 'is-active' : ''}" onclick="GWS_SET_TAB('${id}')">${lbl}</button>`;

        let bodyHTML = '';

        // 1. ОБЗОР И ИНСТРУМЕНТЫ МИРА
        if (tab === 'overview') {
            const bn = ROOM_BANNERS.find(b => b.id === th.bannerId) || ROOM_BANNERS[0];
            const toolCard = (icon, title, sub, onClickJs) => `
                <button data-custom-bg="1" class="gws-soft-btn" onclick="${onClickJs}"
                    style="padding:11px 12px !important; text-align:left !important; display:flex; align-items:center; gap:10px; border-radius:9px !important;">
                    <span style="font-size:1.5rem;">${icon}</span>
                    <div><div style="font-weight:700; color:var(--ui-accent,#d2b278);">${title}</div><small style="color:var(--ui-muted,#9a9286);">${sub}</small></div>
                </button>`;

            bodyHTML = `
                <div style="background:${bn.bg}; border:1px solid ${ESC(th.accentColor || bn.accent)}; border-radius:11px; padding:16px 18px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <span style="font-size:2.2rem;">${ESC(th.emblem || '⚔️')}</span>
                        <div>
                            <div style="font-size:1.25rem; font-weight:800; color:${ESC(th.accentColor || bn.accent)};">${ESC(room.name)} <small style="color:#bbb; font-weight:normal;">#${ESC(rc)}</small></div>
                            <div style="font-size:0.84rem; color:#d5cfc5;">${ESC(th.subtitle || 'Настройте подзаголовок, баннер и вводную во вкладке «🎨 Оформление»')}</div>
                        </div>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <span style="background:rgba(0,0,0,0.55); border:1px solid rgba(255,255,255,0.16); padding:4px 10px; border-radius:8px; font-size:0.8rem;">${meta.settings?.inspMode === 'bg3' ? '🔥 BG3' : '📜 D&D 5e'}</span>
                        <span style="background:rgba(0,0,0,0.55); border:1px solid rgba(255,255,255,0.16); padding:4px 10px; border-radius:8px; font-size:0.8rem;">👥 Героев: ${partyCnt}</span>
                        <span style="background:rgba(0,0,0,0.55); border:1px solid rgba(255,255,255,0.16); padding:4px 10px; border-radius:8px; font-size:0.8rem;">${meta.hasPassword ? '🔒 С паролем' : '🌍 Открытая'}</span>
                    </div>
                </div>

                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:10px;">🧰 Все студии мира в одном месте</b>
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:8px;">
                        ${toolCard('🎭', 'Персонажи NPC', `В базе: ${npcs.length} • Новелла`, 'OPEN_GM_NPC_MODAL()')}
                        ${toolCard('🗺️', 'Библиотека сцен', `Локаций: ${scenes.length}/12`, 'OPEN_GM_SCENES_MODAL()')}
                        ${toolCard('🎨', 'Редактор карт', 'Конструктор локаций', 'CM(\'gm-tool-modal\'); OPEN_GM_MAP_BUILDER();')}
                        ${toolCard('👹', 'Бестиарий и Фишки', `Монстров: ${bestiary.length}`, 'OPEN_GM_BESTIARY_MODAL()')}
                        ${toolCard('🏪', 'Лавка торговца', 'Товары, цены, шаблоны', 'OPEN_GM_SHOP_MODAL()')}
                        ${toolCard('⚒️', 'Крафт и Рецепты', 'Правила, выдача реагентов', 'if(typeof OPEN_GM_CRAFT_MODAL===\'function\') OPEN_GM_CRAFT_MODAL();')}
                        ${toolCard('📖', 'Лорбук кампании', 'Статьи, карты, тайны', 'CM(\'gm-tool-modal\'); OPEN_GM_LORE_MODAL();')}
                        ${toolCard('🕵️', 'Тайные квесты', `Выдано: ${sqs.length}`, 'if(typeof OPEN_GM_SECRET_QUESTS_MODAL===\'function\') OPEN_GM_SECRET_QUESTS_MODAL();')}
                    </div>
                </div>

                <div class="gws-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div>
                        <b style="color:var(--ui-accent,#d2b278);">💾 Резервная копия кампании</b><br>
                        <small style="color:var(--ui-muted,#aaa);">Сохраните персонажей, карту, NPC, бестиарий, лавку и сценарий в файл .json</small>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn-small" onclick="GM_EXPORT_CAMPAIGN()">💾 Скачать бэкап</button>
                        <button class="btn-small" onclick="GM_IMPORT_CAMPAIGN()">📂 Загрузить бэкап</button>
                    </div>
                </div>`;
        }

        // 2. ОФОРМЛЕНИЕ И КАСТОМИЗАЦИЯ КОМНАТЫ
        else if (tab === 'theme') {
            const palOpts = Object.entries(ROOM_PALETTES).map(([k, p]) => `<option value="${k}" ${th.palette === k ? 'selected' : ''}>${p.label}</option>`).join('');
            bodyHTML = `
                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">🎨 Шапка, эмблема и баннер комнаты</b>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                        ${ROOM_EMBLEMS.map(em => `<button data-custom-bg="1" class="gws-soft-btn ${th.emblem === em ? 'is-active' : ''}" style="padding:5px 9px !important; font-size:1rem !important;" onclick="GWS_SET_THEME_FIELD('emblem','${em}')">${em}</button>`).join('')}
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${ROOM_BANNERS.map(b => `<button data-custom-bg="1" class="gws-soft-btn ${th.bannerId === b.id ? 'is-active' : ''}" onclick="GWS_SET_THEME_FIELD('bannerId','${b.id}')">${b.label}</button>`).join('')}
                        <button data-custom-bg="1" class="gws-soft-btn ${th.bannerId === 'custom' ? 'is-active' : ''}" onclick="GWS_UPLOAD_BANNER_IMG()">📷 Своя обложка с ПК</button>
                    </div>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1.4fr 1fr; gap:10px;">
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">Подзаголовок / лозунг под названием комнаты:</small>
                            <input type="text" id="gws-th-sub" value="${ESC(th.subtitle || '')}" placeholder="Напр.: Хроники павшей Империи" style="width:100%; padding:7px 9px; margin-top:4px;">
                        </div>
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">Атмосферная палитра комнаты:</small>
                            <select onchange="GWS_SET_THEME_FIELD('palette', this.value)" style="width:100%; padding:7px; margin-top:4px;">${palOpts}</select>
                        </div>
                    </div>
                    <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                        <small style="color:var(--ui-muted,#aaa);">Цвет акцента (или пусто для стандарта):</small>
                        <input type="text" id="gws-th-acc" value="${ESC(th.accentColor || '')}" placeholder="#d2b278" style="width:110px; padding:5px 8px;">
                        ${['', '#d2b278', '#8cb8e6', '#8dc495', '#c084fc', '#e07a7a', '#f59e0b'].map(col => `
                            <button data-custom-bg="1" title="${col || 'Сброс'}" onclick="document.getElementById('gws-th-acc').value='${col}'; GWS_SET_THEME_FIELD('accentColor','${col}');"
                                style="width:24px; height:24px; border-radius:50%; padding:0; cursor:pointer; background:${col || '#2a2622'} !important; border:2px solid ${th.accentColor === col ? '#fff' : '#555'} !important; box-shadow:none !important;">${col ? '' : '✕'}</button>`).join('')}
                    </div>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:9px;">
                    <b style="color:var(--ui-accent,#d2b278);">🏷️ Названия разделов интерфейса у игроков</b>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Лорбук»:</small><input type="text" id="gws-lbl-lore" value="${ESC(th.labels?.lore || '')}" placeholder="Лорбук" style="width:100%; padding:6px 8px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Задачи»:</small><input type="text" id="gws-lbl-tasks" value="${ESC(th.labels?.tasks || '')}" placeholder="Задачи" style="width:100%; padding:6px 8px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Отряд»:</small><input type="text" id="gws-lbl-party" value="${ESC(th.labels?.party || '')}" placeholder="Отряд" style="width:100%; padding:6px 8px; margin-top:3px;"></div>
                    </div>
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:0.84rem;">
                        <input type="checkbox" id="gws-th-hidetasks" ${th.hideTasks ? 'checked' : ''} style="width:auto;">
                        <span>Скрыть блок «Задачи» в интерфейсе игроков</span>
                    </label>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                    <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-weight:700; color:var(--ui-accent,#d2b278);">
                        <input type="checkbox" id="gws-th-wel-on" ${th.welcomeEnabled ? 'checked' : ''} style="width:auto;">
                        <span>📜 Показывать приветственную «Вводную» при первом входе игрока в комнату</span>
                    </label>
                    <input type="text" id="gws-th-wel-title" value="${ESC(th.welcomeTitle || '')}" placeholder="Заголовок вводной (напр.: Глава I: Дорога на Притишье)" style="width:100%; padding:7px 9px;">
                    <textarea id="gws-th-wel-text" style="width:100%; min-height:85px; padding:8px 10px;" placeholder="Краткий пролог мира, домашние правила стола, атмосфера...">${ESC(th.welcomeText || '')}</textarea>
                    <div style="display:flex; gap:8px; justify-content:flex-end;">
                        ${th.welcomeText ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="GWS_OPEN_WELCOME_MODAL(true)">👁️ Предпросмотр вводной</button>` : ''}
                        <button class="btn-save" onclick="GWS_SAVE_THEME_TEXTS()">💾 Сохранить и применить оформление</button>
                    </div>
                </div>`;
        }

        // 3. ПРАВИЛА КАМПАНИИ И ДОСТУП
        else if (tab === 'rules') {
            const curP = meta.settings?.inspMode === 'bg3' ? 'bg3' : 'dnd5e';
            const mcM = meta.settings?.mcMode || 'dnd5e';
            bodyHTML = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">⚡ Быстрые пресеты правил</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        <div class="gws-preset-card ${curP === 'dnd5e' ? 'is-selected' : ''}" onclick="GWS_APPLY_RULES_PRESET('dnd5e')">
                            <b style="color:var(--ui-accent,#e6c88c);">📜 Классический D&D 5e</b>
                            <small style="color:var(--ui-muted,#aaa);">Вдохновение 2к20 до броска • Мультиклассы 13+ • Задачи от ГМ</small>
                        </div>
                        <div class="gws-preset-card ${curP === 'bg3' ? 'is-selected' : ''}" onclick="GWS_APPLY_RULES_PRESET('bg3')">
                            <b style="color:#f59e0b;">🔥 Стиль Baldur's Gate 3</b>
                            <small style="color:var(--ui-muted,#aaa);">Переброс после провала (до 4) • Свободные мультиклассы</small>
                        </div>
                    </div>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">⚙️ Тонкие правила и безопасность комнаты #${ESC(rc)}</b>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Название кампании:</small>
                        <input type="text" id="gws-rl-name" value="${ESC(room.name || '')}" style="width:100%; padding:7px 9px; margin-top:3px;">
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:8px;">
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">⭐ Вдохновение:</small>
                            <select id="gws-rl-insp" style="width:100%; padding:7px; margin-top:3px;">
                                <option value="dnd5e" ${meta.settings?.inspMode !== 'bg3' ? 'selected' : ''}>D&D 5e (2к20 заранее)</option>
                                <option value="bg3" ${meta.settings?.inspMode === 'bg3' ? 'selected' : ''}>BG3 (переброс, макс. 4)</option>
                            </select>
                        </div>
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">🎭 Мультиклассы:</small>
                            <select id="gws-rl-mc" style="width:100%; padding:7px; margin-top:3px;">
                                <option value="dnd5e" ${mcM === 'dnd5e' ? 'selected' : ''}>По правилам 5e (13+)</option>
                                <option value="free" ${mcM === 'free' ? 'selected' : ''}>Свободные</option>
                                <option value="off" ${mcM === 'off' ? 'selected' : ''}>Отключены</option>
                            </select>
                        </div>
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">📋 Кто пишет «Задачи»:</small>
                            <select id="gws-rl-tasks" style="width:100%; padding:7px; margin-top:3px;">
                                <option value="gm_only" ${meta.settings?.tasksMode !== 'all' ? 'selected' : ''}>Только Гейм-Мастер</option>
                                <option value="all" ${meta.settings?.tasksMode === 'all' ? 'selected' : ''}>Мастер и игроки</option>
                            </select>
                        </div>
                    </div>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">🔒 Пароль для игроков:</small>
                            <input type="password" id="gws-rl-pass" placeholder="${meta.hasPassword ? '•••••••• (оставьте пустым)' : 'Без пароля'}" style="width:100%; padding:7px 9px; margin-top:3px;">
                            ${meta.hasPassword ? `<label style="display:inline-flex; align-items:center; gap:5px; font-size:0.78rem; margin-top:4px; cursor:pointer;"><input type="checkbox" id="gws-rl-clearpass" style="width:auto;"> Снять пароль</label>` : ''}
                        </div>
                        <div>
                            <small style="color:var(--ui-muted,#aaa);">🤝 Со-мастера (логины через запятую):</small>
                            <input type="text" id="gws-rl-comasters" value="${ESC((meta.coMasters || []).join(', '))}" placeholder="login1, login2" style="width:100%; padding:7px 9px; margin-top:3px;">
                        </div>
                    </div>
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding-top:6px;">
                        <small style="color:var(--ui-muted,#aaa);">👑 Владелец: <b>${ESC(meta.ownerName || meta.ownerLogin || 'Не назначен')}</b> ${!meta.ownerLogin ? `<button class="btn-small" onclick="GM_CLAIM_ROOM_OWNERSHIP(); RENDER_GM_WORKSHOP_MODAL();">Закрепить за собой</button>` : ''}</small>
                        <button class="btn-save" onclick="GWS_SAVE_RULES_FORM()">💾 Сохранить правила</button>
                    </div>
                </div>`;
        }

        // 4. СЦЕНАРИЙ, ГЛАВЫ И ОБЛАЧНЫЙ БЛОКНОТ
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
                    <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-left:4px solid ${sm.c}; border-radius:9px; padding:10px 12px; margin-bottom:8px;">
                        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
                            <div>
                                <b style="color:var(--ui-accent,#e6c88c);">${ESC(ch.title)}</b>
                                <span style="font-size:0.74rem; color:${sm.c}; margin-left:6px;">${sm.i} ${sm.l}</span>
                                <div style="font-size:0.76rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                                    ${scName ? `🗺️ ${ESC(scName)}` : ''}${scName && npcName ? ' • ' : ''}${npcName ? `🎭 ${ESC(npcName)}` : ''}
                                </div>
                            </div>
                            <div style="display:flex; gap:5px;">
                                <button class="btn-small btn-save" style="padding:3px 9px; font-size:0.76rem;" onclick="GWS_LAUNCH_CHAPTER('${ESC_JS(ch.id)}')">🎬 Запустить</button>
                                <button class="btn-small" style="padding:3px 7px; font-size:0.76rem;" onclick="window._gmWsUi.editingChapterId='${ESC_JS(ch.id)}'; RENDER_GM_WORKSHOP_MODAL();">✏️</button>
                                <button class="btn-small btn-danger" style="padding:3px 7px; font-size:0.76rem;" onclick="GWS_DELETE_CHAPTER('${ESC_JS(ch.id)}')">🗑️</button>
                            </div>
                        </div>
                        ${ch.notes ? `<div style="font-size:0.84rem; color:var(--ui-text,#ddd); margin-top:6px; white-space:pre-wrap; line-height:1.4;">${ESC(ch.notes)}</div>` : ''}
                    </div>`;
            }).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.86rem;">Глав пока нет — распишите сцены будущей сессии слева и привяжите к ним карты и NPC!</div>';

            const curNotes = ws.gmSecretNotes || localStorage.getItem('dnd_gm_secret_notes') || '';

            bodyHTML = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1.15fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">${editCh ? '✏️ Редактировать главу' : '➕ Добавить главу / сцену'}</b>
                        <input type="text" id="gws-ch-title" value="${ESC(editCh?.title || '')}" placeholder="Название (напр.: Акт 1 — Засада на тракте)" style="padding:7px 9px;">
                        <select id="gws-ch-status" style="padding:6px;">
                            <option value="draft" ${!editCh || editCh.status === 'draft' ? 'selected' : ''}>📝 Заготовка</option>
                            <option value="active" ${editCh?.status === 'active' ? 'selected' : ''}>▶️ Идёт сейчас</option>
                            <option value="done" ${editCh?.status === 'done' ? 'selected' : ''}>✅ Пройдена</option>
                        </select>
                        <select id="gws-ch-scene" style="padding:6px;">${scOpts}</select>
                        <select id="gws-ch-npc" style="padding:6px;">${npcOpts}</select>
                        <textarea id="gws-ch-notes" style="min-height:85px; padding:7px 9px;" placeholder="Ключевые события, улики, повороты сюжета, подсказки ГМ...">${ESC(editCh?.notes || '')}</textarea>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-save" style="flex:1;" onclick="GWS_SAVE_CHAPTER()">${editCh ? '💾 Сохранить' : '➕ Добавить главу'}</button>
                            ${editCh ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="window._gmWsUi.editingChapterId=null; RENDER_GM_WORKSHOP_MODAL();">Отмена</button>` : ''}
                        </div>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">📖 План сценария (${ws.chapters.length})</b>
                        <div style="max-height:280px; overflow-y:auto;">${chCards}</div>
                    </div>
                </div>

                <div class="gws-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">📓 Облачный секретный блокнот Мастера (видите только вы)</b>
                        <button class="btn-small btn-save" onclick="GWS_SAVE_CLOUD_NOTES()">💾 Сохранить заметки</button>
                    </div>
                    <textarea id="gws-cloud-notes-area" style="width:100%; min-height:105px; padding:8px 10px;" placeholder="Идеи сюжета, имена случайных NPC, секреты игроков...">${ESC(curNotes)}</textarea>
                </div>`;
        }

        // 5. ГЕНЕРАТОРЫ И ШПАРГАЛКА ГМ
        else if (tab === 'generators') {
            const gNpc = window._gmWsUi.genNpc;
            const gRum = window._gmWsUi.genRumor;
            const gLoot = window._gmWsUi.genLoot;

            bodyHTML = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <b style="color:var(--ui-accent,#d2b278);">🎭 Генератор NPC на лету</b>
                            <button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_NPC()">🎲 Сгенерировать</button>
                        </div>
                        ${gNpc ? `
                            <div style="display:flex; gap:12px; align-items:flex-start; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:10px;">
                                ${gNpc.avatar ? `<img src="${gNpc.avatar}" style="width:68px; height:68px; border-radius:9px; object-fit:cover; object-position:top center; border:1px solid var(--ui-accent,#d2b278); flex-shrink:0;">` : ''}
                                <div style="font-size:0.85rem; line-height:1.45;">
                                    <b style="color:var(--ui-accent,#e6c88c); font-size:0.98rem;">${ESC(gNpc.name)}</b><br>
                                    <span style="color:var(--ui-muted,#aaa);">${ESC(gNpc.race)} • ${ESC(gNpc.role)}</span><br>
                                    <b>Привычка:</b> ${ESC(gNpc.quirk)}<br>
                                    <b>Тайный мотив:</b> ${ESC(gNpc.motive)}
                                </div>
                            </div>
                            <button class="btn-small btn-cast" onclick="GWS_ADD_GEN_NPC_TO_STUDIO()">➕ Сохранить в «🎭 Персонажи NPC»</button>
                        ` : `<small style="color:var(--ui-muted,#888);">Нажмите «🎲 Сгенерировать», чтобы мгновенно придумать случайного жителя с портретом, характером и мотивом.</small>`}
                    </div>

                    <div style="display:flex; flex-direction:column; gap:12px;">
                        <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <b style="color:var(--ui-accent,#d2b278);">🍺 Слухи и зацепки в таверне</b>
                                <button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_RUMOR()">🎲 Слух</button>
                            </div>
                            ${gRum ? `
                                <div style="background:var(--ui-panel,#221f1c); border-left:3px solid var(--ui-accent,#d2b278); padding:8px 10px; border-radius:6px; font-size:0.86rem; font-style:italic;">«${ESC(gRum)}»</div>
                                <div style="display:flex; gap:6px;">
                                    <button class="btn-small" onclick="GWS_SEND_RUMOR_TO_TASKS()">📋 В Задачи</button>
                                    <button class="btn-small" onclick="if(typeof BROADCAST_GM_EVENT==='function') BROADCAST_GM_EVENT('🍺 Слух в таверне', '${ESC_JS(gRum)}');">📣 Игрокам</button>
                                </div>` : `<small style="color:var(--ui-muted,#888);">Случайная сюжетная зацепка для паузы в таверне.</small>`}
                        </div>

                        <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                            <div style="display:flex; justify-content:space-between; align-items:center;">
                                <b style="color:var(--ui-accent,#d2b278);">💰 Генератор лута по уровню отряда</b>
                                <button class="btn-small btn-save" onclick="GWS_GEN_RANDOM_LOOT()">🎲 Лут</button>
                            </div>
                            ${gLoot ? `
                                <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:8px 10px; font-size:0.86rem;">
                                    🪙 Золото: <b style="color:#e6c88c;">${gLoot.gold} зм</b> (под ср. ур. ${gLoot.avgLv})<br>
                                    📦 Вещи: <b>${ESC(gLoot.items.join(', ') || 'нет')}</b>
                                </div>` : `<small style="color:var(--ui-muted,#888);">Подбирает награду для сундука или поверженного босса.</small>`}
                        </div>
                    </div>
                </div>

                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:7px;">📊 Шпаргалка Сложности проверок (Сл / DC) D&D 5e</b>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(120px, 1fr)); gap:6px; font-size:0.82rem; text-align:center;">
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px;"><b>Сл 5</b><br><small>Очень легко</small></div>
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px;"><b>Сл 10</b><br><small>Легко</small></div>
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px; border:1px solid var(--ui-accent,#d2b278);"><b>Сл 15</b><br><small>Средне</small></div>
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px;"><b>Сл 20</b><br><small>Сложно</small></div>
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px;"><b>Сл 25</b><br><small>Очень сложно</small></div>
                        <div style="background:var(--ui-panel,#221f1c); padding:6px; border-radius:6px;"><b>Сл 30</b><br><small>Почти невозможно</small></div>
                    </div>
                </div>`;
        }

        // 6. ЗАГОТОВКИ СОБЫТИЙ
        else if (tab === 'events') {
            bodyHTML = `
                <div class="gws-box">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">⚡ Заготовленные события комнаты (${events.length})</b>
                        <button class="btn-small btn-save" onclick="OPEN_GM_EVENTS_MODAL()">➕ Открыть редактор событий</button>
                    </div>
                    ${events.map((ev, i) => `
                        <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:10px 12px; margin-bottom:7px; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                            <div style="flex:1; min-width:200px;"><b style="color:var(--ui-accent,#e6c88c);">${ESC(ev.title)}</b><div style="font-size:0.84rem; color:var(--ui-muted,#ccc); margin-top:2px;">${ESC(ev.text)}</div></div>
                            <button class="btn-small btn-save" onclick="GM_FIRE_PREPARED_EVENT(${i})">📣 Отправить игрокам</button>
                        </div>`).join('') || '<div style="color:var(--ui-muted,#888); padding:16px; text-align:center;">Заготовок событий пока нет.</div>'}
                </div>`;
        }

        cont.innerHTML = `
            <div id="gm-workshop-modal-marker" class="gws-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:12px;">
                    <h2 style="margin:0; border:none; padding:0; font-size:1.28rem;">🏛️ Мастерская Кампании <small style="color:var(--ui-muted,#888); font-weight:normal;">(#${ESC(rc)} — ${ESC(room.name)})</small></h2>
                    <button class="btn-small" onclick="CM('gm-tool-modal')">✕ Закрыть</button>
                </div>

                <div class="gws-shell">
                    <div class="gws-nav">
                        ${navBtn('overview', '📊 Обзор и Студии')}
                        ${navBtn('theme', '🎨 Оформление комнаты')}
                        ${navBtn('rules', '📜 Правила и Доступ')}
                        ${navBtn('chapters', '🎬 Сценарий и Блокнот')}
                        ${navBtn('generators', '🎲 Генераторы ГМ')}
                        ${navBtn('events', '⚡ События (' + events.length + ')')}
                    </div>
                    <div class="gws-body">${bodyHTML}</div>
                </div>
            </div>`;
    };

    // ================================================================
    // 7. ХУКИ В ЛОББИ, ПУЛЬТ ГМ, СМЕНУ КОМНАТЫ И ТЕХНИЧЕСКИЕ СОБЫТИЯ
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

    if (typeof window.SWITCH_FIREBASE_ROOM === 'function') {
        const _ORIG_SW_GWS = window.SWITCH_FIREBASE_ROOM;
        window.SWITCH_FIREBASE_ROOM = function(rc) {
            const res = _ORIG_SW_GWS(rc);
            SYNC_WORKSHOP_FOR_ROOM(rc);
            return res;
        };
    }

    const _ORIG_APPLY_GWS = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_GWS === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            _ORIG_APPLY_GWS();
            SYNC_WORKSHOP_FOR_ROOM(CUR_ROOM());
            POLISH_GM_LEFT_COLUMN();
            APPLY_ROOM_THEME_VISUALS();
            if (openWorkshopAfterEnter && IS_GM() && CUR_ROOM()) {
                openWorkshopAfterEnter = false;
                setTimeout(() => window.OPEN_GM_WORKSHOP_MODAL('overview'), 160);
            }
        };
    }

    SYNC_WORKSHOP_FOR_ROOM(CUR_ROOM());
    POLISH_GM_LEFT_COLUMN();
    APPLY_ROOM_THEME_VISUALS();
})();
