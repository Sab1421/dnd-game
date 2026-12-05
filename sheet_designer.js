// ================================================================
// 📄 КОНСТРУКТОР ЛИСТА ПЕРСОНАЖА И ДВИЖКА БРОСКОВ (sheet_designer.js)
// Этап 2 Профи-Мастерской:
// • Переименование, иконки и скрытие 6 характеристик (без поломки механик)
// • 4 визуальных стиля Листа (Классика / Карточки RPG / Досье / Свиток)
// • Свои поля, шкалы (бары), списки, чекбоксы и заметки на Листе и Карточке героя
// • Управление видимостью вкладок, переименование Расы/Класса/Листа, скрытие магии
// • Настройка базового броска комнаты: 1к20 (D&D 5e) / 2к6 (PbtA) / 1к100 (CoC) / 3к6
// ================================================================
(function INIT_SHEET_DESIGNER() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOMS_URL = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2/rooms";
    const LS_SD_PREFIX = 'dnd_sheet_design_v1_';

    // Сохраняем пользовательские поля листа раздельно по комнатам!
    if (typeof ROOM_PROGRESS_FIELDS !== 'undefined' && Array.isArray(ROOM_PROGRESS_FIELDS)) {
        if (!ROOM_PROGRESS_FIELDS.includes('customSheetFields')) {
            ROOM_PROGRESS_FIELDS.push('customSheetFields');
        }
    }

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    const BASE_STATS = [
        { key: 'str',  baseKey: 'baseStr', saveKey: 'strength',     defName: 'Сила',         defShort: 'Сил', defIcon: '💪' },
        { key: 'dex',  baseKey: 'baseDex', saveKey: 'dexterity',    defName: 'Ловкость',     defShort: 'Лов', defIcon: '🏃' },
        { key: 'con',  baseKey: 'baseCon', saveKey: 'constitution', defName: 'Телосложение', defShort: 'Тел', defIcon: '❤️' },
        { key: 'intl', baseKey: 'baseInt', saveKey: 'intelligence', defName: 'Интеллект',    defShort: 'Инт', defIcon: '🧠' },
        { key: 'wis',  baseKey: 'baseWis', saveKey: 'wisdom',       defName: 'Мудрость',     defShort: 'Муд', defIcon: '👁️' },
        { key: 'cha',  baseKey: 'baseCha', saveKey: 'charisma',     defName: 'Харизма',      defShort: 'Хар', defIcon: '✨' }
    ];

    const SHEET_STYLES = [
        { id: 'classic',   icon: '📋', name: 'Классика (таблицы)',   desc: 'Привычный строгий лист D&D 5e' },
        { id: 'cards',     icon: '🛡️', name: 'Карточки RPG',         desc: 'Крупные плитки-щиты характеристик 3×2 и аккуратные блоки' },
        { id: 'dossier',   icon: '📁', name: 'Досье / Терминал',     desc: 'Чёткие рамки, техно-акценты для детектива и киберпанка' },
        { id: 'parchment', icon: '📜', name: 'Свиток Хроник',        desc: 'Книжная типографика и тёплые золотые акценты' }
    ];

    const DICE_MODES = [
        { id: 'd20',  icon: '🎲', name: '1к20 (D&D 5e)',       desc: 'Классический 1к20 + модификатор (крит 20, провал 1)' },
        { id: '2d6',  icon: '🎯', name: '2к6 (PbtA)',          desc: '10+ полный успех • 7–9 успех с ценой • 6− провал' },
        { id: 'd100', icon: '💯', name: '1к100 (Процентник)',  desc: 'Бросок ниже порога (база 50 + мод×5), крит ≤5, провал ≥96' },
        { id: '3d6',  icon: '⚖️', name: '3к6 (GURPS-кривая)',  desc: '3к6 + модификатор — меньше случайных крайностей' }
    ];

    const FIELD_TYPES = [
        { id: 'bar',      label: '📊 Шкала (текущ. / макс. с −/+)' },
        { id: 'number',   label: '🔢 Числовое поле' },
        { id: 'text',     label: '✏️ Короткий текст' },
        { id: 'textarea', label: '📝 Большой блок заметок' },
        { id: 'checkbox', label: '☑️ Переключатель (Да / Нет)' },
        { id: 'select',   label: '📋 Выпадающий список' }
    ];

    const FIELD_PLACEMENTS = [
        { id: 'top',         label: '⬆️ Верх Листа (Основное)' },
        { id: 'after_stats', label: '💪 Сразу под Характеристиками' },
        { id: 'bio',         label: '📖 Во вкладке «Характер и Лор»' },
        { id: 'own_tab',     label: '📑 На отдельной своей вкладке' }
    ];

    // ================================================================
    // 1. МОДЕЛЬ КОНФИГА ЛИСТА И СИНХРОНИЗАЦИЯ ПО КОМНАТАМ
    // ================================================================
    function DEFAULT_SHEET_DESIGN() {
        const stats = {};
        BASE_STATS.forEach(s => {
            stats[s.key] = { name: s.defName, short: s.defShort, icon: s.defIcon, hidden: false };
        });
        return {
            style: 'classic',      // 'classic' | 'cards' | 'dossier' | 'parchment'
            sheetTitle: '',        // напр. «Личное дело агента»
            customTabTitle: '✨ Дополнительно',
            defaultTab: 'all',     // 'all' | 'main' | 'skills' | 'features' | 'bio' | 'custom'
            renameRace: '',        // напр. «Происхождение»
            renameClass: '',       // напр. «Архетип»
            renameBg: '',          // напр. «Прошлое»
            hideRace: false,
            hideMagic: false,
            hideAlignment: false,
            tabsHidden: {
                skills: false,
                features: false,
                bio: false
            },
            diceMode: 'd20',       // 'd20' | '2d6' | 'd100' | '3d6'
            stats,
            customFields: [],      // [{ id, name, icon, type, placement, defaultVal, maxVal, options, color, playerEditable, showInCard }]
            updatedAt: 0
        };
    }

    function MERGE_SHEET_DESIGN(raw) {
        const d = DEFAULT_SHEET_DESIGN();
        if (!raw || typeof raw !== 'object') return d;
        const asArr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
        const mergedStats = {};
        BASE_STATS.forEach(s => {
            mergedStats[s.key] = Object.assign({}, d.stats[s.key], (raw.stats && raw.stats[s.key]) || {});
        });
        return {
            style: raw.style || d.style,
            sheetTitle: raw.sheetTitle || '',
            customTabTitle: raw.customTabTitle || d.customTabTitle,
            defaultTab: raw.defaultTab || 'all',
            renameRace: raw.renameRace || '',
            renameClass: raw.renameClass || '',
            renameBg: raw.renameBg || '',
            hideRace: !!raw.hideRace,
            hideMagic: !!raw.hideMagic,
            hideAlignment: !!raw.hideAlignment,
            tabsHidden: Object.assign({}, d.tabsHidden, raw.tabsHidden || {}),
            diceMode: raw.diceMode || 'd20',
            stats: mergedStats,
            customFields: asArr(raw.customFields).filter(f => f && f.id && f.name),
            updatedAt: raw.updatedAt || 0
        };
    }

    const SHEET_PRESETS = {
        dnd5e: {
            label: '📜 Классика D&D 5e',
            desc: 'Стандартный лист D&D 5e, 6 характеристик, броски 1к20.',
            build: () => DEFAULT_SHEET_DESIGN()
        },
        horror: {
            label: '🩸 Детектив / Хоррор (1к100)',
            desc: 'Стиль «Досье», броски 1к100, шкала Рассудка, блок Психотравм и Улик, без магии.',
            build: () => {
                const d = DEFAULT_SHEET_DESIGN();
                d.style = 'dossier';
                d.sheetTitle = 'Личное дело сыщика';
                d.customTabTitle = '🧠 Психика и Дела';
                d.renameRace = 'Происхождение';
                d.renameClass = 'Профессия';
                d.hideMagic = true;
                d.hideAlignment = true;
                d.diceMode = 'd100';
                d.stats.wis.name = 'Воля'; d.stats.wis.short = 'Вол';
                d.stats.cha.name = 'Влияние'; d.stats.cha.short = 'Вли';
                d.customFields = [
                    { id: 'cf_san', name: 'Рассудок', icon: '🧠', type: 'bar', placement: 'after_stats', defaultVal: 70, maxVal: 100, color: '#a855f7', playerEditable: true, showInCard: true },
                    { id: 'cf_luck', name: 'Удача', icon: '🍀', type: 'bar', placement: 'after_stats', defaultVal: 50, maxVal: 100, color: '#22c55e', playerEditable: true, showInCard: true },
                    { id: 'cf_phobia', name: 'Фобии и психотравмы', icon: '👁️', type: 'textarea', placement: 'own_tab', defaultVal: '', color: '#ef4444', playerEditable: true, showInCard: false },
                    { id: 'cf_badge', name: 'Связи / Покровитель', icon: '🕵️', type: 'text', placement: 'top', defaultVal: '', color: '#d2b278', playerEditable: true, showInCard: false }
                ];
                return d;
            }
        },
        cyberpunk: {
            label: '⚡ Киберпанк / Sci-Fi',
            desc: 'Карточки RPG, переименованные статы (Мощь/Рефлексы/Хром/Нетраннинг/Воля/Стиль), шкала Киберпсихоза и слот Имплантов.',
            build: () => {
                const d = DEFAULT_SHEET_DESIGN();
                d.style = 'cards';
                d.sheetTitle = 'Профиль Наёмника';
                d.customTabTitle = '🦾 Хром и Импланты';
                d.renameRace = 'Происхождение';
                d.renameClass = 'Роль';
                d.hideMagic = true;
                d.hideAlignment = true;
                d.stats.str.name = 'Мощь';      d.stats.str.short = 'Мощ'; d.stats.str.icon = '🦾';
                d.stats.dex.name = 'Рефлексы';  d.stats.dex.short = 'Реф'; d.stats.dex.icon = '⚡';
                d.stats.con.name = 'Тело / Хром'; d.stats.con.short = 'Хрм'; d.stats.con.icon = '🛡️';
                d.stats.intl.name = 'Нетраннинг'; d.stats.intl.short = 'Нет'; d.stats.intl.icon = '💻';
                d.stats.wis.name = 'Воля';      d.stats.wis.short = 'Вол'; d.stats.wis.icon = '🧠';
                d.stats.cha.name = 'Стиль';     d.stats.cha.short = 'Стл'; d.stats.cha.icon = '🕶️';
                d.customFields = [
                    { id: 'cf_hum', name: 'Человечность', icon: '⚡', type: 'bar', placement: 'after_stats', defaultVal: 60, maxVal: 100, color: '#22d3ee', playerEditable: true, showInCard: true },
                    { id: 'cf_rep', name: 'Уличная репутация', icon: '🔥', type: 'number', placement: 'top', defaultVal: 1, color: '#f59e0b', playerEditable: true, showInCard: true },
                    { id: 'cf_imp', name: 'Установленные импланты', icon: '🦾', type: 'textarea', placement: 'own_tab', defaultVal: '', color: '#38bdf8', playerEditable: true, showInCard: false },
                    { id: 'cf_wanted', name: 'В розыске корпораций', icon: '🚨', type: 'checkbox', placement: 'top', defaultVal: false, color: '#ef4444', playerEditable: true, showInCard: false }
                ];
                return d;
            }
        },
        pbta: {
            label: '🧭 Нарратив (2к6 PbtA)',
            desc: 'Свиток Хроник, броски 2к6 (10+ успех / 7-9 с ценой / 6- провал), шкала Стресса и Связи.',
            build: () => {
                const d = DEFAULT_SHEET_DESIGN();
                d.style = 'parchment';
                d.sheetTitle = 'Хроника Героя';
                d.customTabTitle = '🤝 Узы и Шрамы';
                d.diceMode = '2d6';
                d.customFields = [
                    { id: 'cf_stress', name: 'Стресс', icon: '💢', type: 'bar', placement: 'after_stats', defaultVal: 0, maxVal: 8, color: '#ef4444', playerEditable: true, showInCard: true },
                    { id: 'cf_bonds', name: 'Узы с отрядом', icon: '🤝', type: 'textarea', placement: 'own_tab', defaultVal: '', color: '#d2b278', playerEditable: true, showInCard: false }
                ];
                return d;
            }
        }
    };

    window._sheetDesignCache = {};
    window._sdUi = {
        activeInWorkshop: false,
        subTab: 'style',  // 'style' | 'stats' | 'fields' | 'dice' | 'presets'
        editFieldId: null
    };

    let activeSdRoom = null;
    let activeSdRef = null;

    function GET_SHEET_DESIGN(rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return DEFAULT_SHEET_DESIGN();
        if (!window._sheetDesignCache[code]) {
            try {
                const raw = localStorage.getItem(LS_SD_PREFIX + code);
                if (raw) window._sheetDesignCache[code] = MERGE_SHEET_DESIGN(JSON.parse(raw));
            } catch (e) {}
        }
        if (!window._sheetDesignCache[code]) window._sheetDesignCache[code] = DEFAULT_SHEET_DESIGN();
        return window._sheetDesignCache[code];
    }
    window.GET_ROOM_SHEET_DESIGN = GET_SHEET_DESIGN;

    function SAVE_SHEET_DESIGN(cfg, rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return;
        const clean = MERGE_SHEET_DESIGN(cfg);
        clean.updatedAt = Date.now();
        window._sheetDesignCache[code] = clean;
        try { localStorage.setItem(LS_SD_PREFIX + code, JSON.stringify(clean)); } catch (e) {}

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${code}/sheet_design`).set(clean).catch(() => {});
        } else {
            fetch(`${FB_ROOMS_URL}/${encodeURIComponent(code)}/sheet_design.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean)
            }).catch(() => {});
        }
        if (CUR_ROOM() === code) {
            if (typeof RMC === 'function') RMC();
            if (document.getElementById('char-sheet-modal')?.classList.contains('active')) OCS();
            if (window._ptRollDrawerOpen && typeof window.RENDER_ROLL_DRAWER === 'function') window.RENDER_ROLL_DRAWER();
        }
    }
    window.SAVE_ROOM_SHEET_DESIGN = SAVE_SHEET_DESIGN;

    function SYNC_SHEET_DESIGN(roomCode) {
        const nextRc = roomCode ? String(roomCode) : null;
        if (nextRc === activeSdRoom && (!nextRc || activeSdRef)) return;
        if (activeSdRef) { activeSdRef.off(); activeSdRef = null; }
        activeSdRoom = nextRc;
        if (!nextRc) return;

        fetch(`${FB_ROOMS_URL}/${encodeURIComponent(nextRc)}/sheet_design.json`)
            .then(r => r.ok ? r.json() : null)
            .then(val => {
                if (activeSdRoom !== nextRc) return;
                window._sheetDesignCache[nextRc] = MERGE_SHEET_DESIGN(val);
                try { localStorage.setItem(LS_SD_PREFIX + nextRc, JSON.stringify(window._sheetDesignCache[nextRc])); } catch (e) {}
                if (typeof RMC === 'function') RMC();
                if (window._sdUi.activeInWorkshop && document.getElementById('gm-workshop-modal-marker')) window.RENDER_GM_WORKSHOP_MODAL();
            }).catch(() => {});

        const attach = () => {
            if (activeSdRoom !== nextRc) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                activeSdRef = firebase.database().ref(`campaign_v2/rooms/${nextRc}/sheet_design`);
                activeSdRef.on('value', snap => {
                    if (activeSdRoom !== nextRc) return;
                    window._sheetDesignCache[nextRc] = MERGE_SHEET_DESIGN(snap.val());
                    try { localStorage.setItem(LS_SD_PREFIX + nextRc, JSON.stringify(window._sheetDesignCache[nextRc])); } catch (e) {}
                    if (typeof RMC === 'function') RMC();
                    if (document.getElementById('char-sheet-modal')?.classList.contains('active') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') OCS();
                    const tag = document.activeElement?.tagName;
                    if (window._sdUi.activeInWorkshop && document.getElementById('gm-workshop-modal-marker') && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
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
    // 2. СТИЛИ КОНСТРУКТОРА И 4 ОФОРМЛЕНИЯ ЛИСТА ПЕРСОНАЖА
    // ================================================================
    function ENSURE_SD_CSS() {
        if (document.getElementById('sheet-designer-css')) return;
        const st = document.createElement('style');
        st.id = 'sheet-designer-css';
        st.textContent = `
            /* Стиль Листа: Карточки RPG */
            .sd-stat-cards-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(145px, 1fr));
                gap: 9px;
                margin-bottom: 12px;
            }
            .sd-stat-shield {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border-strong, #695c4c);
                border-radius: 11px;
                padding: 10px 8px;
                text-align: center;
                display: flex;
                flex-direction: column;
                align-items: center;
                gap: 4px;
            }
            .sd-stat-shield .sd-mod-big {
                font-size: 1.55rem;
                font-weight: 800;
                color: var(--ui-accent, #e6c88c);
                line-height: 1.1;
            }
            /* Стиль Листа: Досье / Терминал */
            #char-sheet-content.sd-style-dossier h2,
            #char-sheet-content.sd-style-dossier h3 {
                font-family: 'Consolas', 'Courier New', monospace !important;
                text-transform: uppercase;
                letter-spacing: 0.8px;
                border-left: 3px solid var(--ui-accent, #22d3ee);
                padding-left: 8px;
            }
            #char-sheet-content.sd-style-dossier table {
                border: 1px solid var(--ui-accent, #22d3ee) !important;
            }
            /* Стиль Листа: Свиток Хроник */
            #char-sheet-content.sd-style-parchment h2,
            #char-sheet-content.sd-style-parchment h3 {
                font-family: Georgia, 'Times New Roman', serif !important;
                letter-spacing: 0.4px;
                border-bottom: 1px solid rgba(210,178,120,0.45);
                padding-bottom: 4px;
            }
            /* Кастомные поля на Листе */
            .sd-custom-fields-wrap {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px;
                padding: 11px 13px;
                margin: 10px 0 12px 0;
                display: flex;
                flex-direction: column;
                gap: 9px;
                text-align: left;
            }
            .sd-cf-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                flex-wrap: wrap;
                background: var(--ui-panel, #221f1c);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 8px;
                padding: 8px 10px;
            }
            .sd-cf-row input[type="text"],
            .sd-cf-row input[type="number"],
            .sd-cf-row select,
            .sd-cf-row textarea {
                background: var(--ui-input-bg, #141210) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border-strong, #52483c) !important;
                border-radius: 6px !important;
                text-align: left !important;
                color-scheme: dark;
            }
        `;
        document.head.appendChild(st);
    }

    // ================================================================
    // 3. ЗНАЧЕНИЯ КАСТОМНЫХ ПОЛЕЙ ИГРОКА И ЖИВОЕ ОБНОВЛЕНИЕ ЛИСТА (OCS)
    // ================================================================
    function GET_HERO_CF_VAL(c, field) {
        if (c && c.customSheetFields && c.customSheetFields[field.id] !== undefined) {
            return c.customSheetFields[field.id];
        }
        return field.defaultVal !== undefined ? field.defaultVal : (field.type === 'checkbox' ? false : (field.type === 'number' || field.type === 'bar' ? 0 : ''));
    }

    window.SD_SET_HERO_FIELD = function(fieldId, val) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const field = GET_SHEET_DESIGN().customFields.find(f => f.id === fieldId);
        if (!field || (!IS_GM() && field.playerEditable === false)) return;
        if (!c.customSheetFields || typeof c.customSheetFields !== 'object') c.customSheetFields = {};
        c.customSheetFields[fieldId] = val;
        SC(cs);
        RMC();
    };

    window.SD_STEP_HERO_BAR = function(fieldId, delta, maxVal) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const cfg = GET_SHEET_DESIGN();
        const f = cfg.customFields.find(x => x.id === fieldId);
        if (!f) return;
        if (!IS_GM() && f.playerEditable === false) return;
        if (!c.customSheetFields || typeof c.customSheetFields !== 'object') c.customSheetFields = {};
        const cur = Number(GET_HERO_CF_VAL(c, f)) || 0;
        const max = Math.max(1, Number(maxVal || f.maxVal) || 100);
        c.customSheetFields[fieldId] = Math.max(0, Math.min(max, cur + delta));
        SC(cs);
        RMC();
        if (document.getElementById('char-sheet-modal')?.classList.contains('active')) ROS();
    };

    function RENDER_CUSTOM_FIELDS_BLOCK(c, fields, title) {
        if (!fields || !fields.length) return '';
        const isGM = IS_GM();
        const rows = fields.map(f => {
            const val = GET_HERO_CF_VAL(c, f);
            const canEdit = isGM || f.playerEditable !== false;
            const col = f.color || '#d2b278';

            if (f.type === 'bar') {
                const num = Number(val) || 0;
                const max = Math.max(1, Number(f.maxVal) || 100);
                const pct = Math.max(0, Math.min(100, Math.round((num / max) * 100)));
                return `
                    <div class="sd-cf-row" style="flex-direction:column; align-items:stretch; border-left:3px solid ${ESC(col)};">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <b style="color:${ESC(col)};">${ESC(f.icon || '📊')} ${ESC(f.name)}</b>
                            <div style="display:inline-flex; align-items:center; gap:5px;">
                                ${canEdit ? `<button class="btn-small" style="padding:1px 7px;" onclick="SD_STEP_HERO_BAR('${ESC_JS(f.id)}', -5, ${max})">−5</button><button class="btn-small" style="padding:1px 7px;" onclick="SD_STEP_HERO_BAR('${ESC_JS(f.id)}', -1, ${max})">−</button>` : ''}
                                <b style="min-width:52px; text-align:center;">${num} / ${max}</b>
                                ${canEdit ? `<button class="btn-small btn-save" style="padding:1px 7px;" onclick="SD_STEP_HERO_BAR('${ESC_JS(f.id)}', 1, ${max})">+</button><button class="btn-small btn-save" style="padding:1px 7px;" onclick="SD_STEP_HERO_BAR('${ESC_JS(f.id)}', 5, ${max})">+5</button>` : ''}
                            </div>
                        </div>
                        <div style="height:6px; background:rgba(0,0,0,0.5); border-radius:4px; overflow:hidden;">
                            <div style="width:${pct}%; height:100%; background:${ESC(col)}; transition:width 0.25s;"></div>
                        </div>
                    </div>`;
            }
            if (f.type === 'number') {
                return `
                    <div class="sd-cf-row" style="border-left:3px solid ${ESC(col)};">
                        <b style="color:${ESC(col)};">${ESC(f.icon || '🔢')} ${ESC(f.name)}</b>
                        ${canEdit
                            ? `<input type="number" value="${Number(val) || 0}" onchange="SD_SET_HERO_FIELD('${ESC_JS(f.id)}', parseFloat(this.value)||0)" style="width:92px; padding:5px 8px;">`
                            : `<b>${Number(val) || 0}</b>`}
                    </div>`;
            }
            if (f.type === 'checkbox') {
                return `
                    <label class="sd-cf-row" style="cursor:${canEdit ? 'pointer' : 'default'}; border-left:3px solid ${ESC(col)};">
                        <b style="color:${ESC(col)};">${ESC(f.icon || '☑️')} ${ESC(f.name)}</b>
                        <input type="checkbox" ${val ? 'checked' : ''} ${!canEdit ? 'disabled' : ''} onchange="SD_SET_HERO_FIELD('${ESC_JS(f.id)}', this.checked)" style="width:20px; height:20px;">
                    </label>`;
            }
            if (f.type === 'select') {
                const opts = String(f.options || '').split(',').map(s => s.trim()).filter(Boolean);
                return `
                    <div class="sd-cf-row" style="border-left:3px solid ${ESC(col)};">
                        <b style="color:${ESC(col)};">${ESC(f.icon || '📋')} ${ESC(f.name)}</b>
                        ${canEdit
                            ? `<select onchange="SD_SET_HERO_FIELD('${ESC_JS(f.id)}', this.value)" style="min-width:170px; padding:5px 8px;">
                                <option value="">— Не выбрано —</option>
                                ${opts.map(o => `<option value="${ESC(o)}" ${val === o ? 'selected' : ''}>${ESC(o)}</option>`).join('')}
                               </select>`
                            : `<b>${ESC(val || '—')}</b>`}
                    </div>`;
            }
            if (f.type === 'textarea') {
                return `
                    <div class="sd-cf-row" style="flex-direction:column; align-items:stretch; border-left:3px solid ${ESC(col)};">
                        <b style="color:${ESC(col)}; margin-bottom:2px;">${ESC(f.icon || '📝')} ${ESC(f.name)}</b>
                        ${canEdit
                            ? `<textarea onchange="SD_SET_HERO_FIELD('${ESC_JS(f.id)}', this.value)" style="width:100%; min-height:72px; padding:7px 9px;">${ESC(val || '')}</textarea>`
                            : `<div style="white-space:pre-wrap; font-size:0.88rem;">${ESC(val || '—')}</div>`}
                    </div>`;
            }
            return `
                <div class="sd-cf-row" style="border-left:3px solid ${ESC(col)};">
                    <b style="color:${ESC(col)};">${ESC(f.icon || '✏️')} ${ESC(f.name)}</b>
                    ${canEdit
                        ? `<input type="text" value="${ESC(val || '')}" onchange="SD_SET_HERO_FIELD('${ESC_JS(f.id)}', this.value)" style="flex:1; max-width:300px; padding:5px 8px;">`
                        : `<b>${ESC(val || '—')}</b>`}
                </div>`;
        }).join('');

        return `
            <div class="sd-custom-fields-wrap">
                ${title ? `<div style="font-size:0.86rem; font-weight:700; color:var(--ui-accent,#d2b278);">${ESC(title)}</div>` : ''}
                ${rows}
            </div>`;
    }

    function APPLY_SHEET_DESIGN_TO_OCS() {
        ENSURE_SD_CSS();
        const rc = CUR_ROOM();
        if (!rc) return;
        const cont = document.getElementById('char-sheet-content');
        const c = GC()[PI];
        if (!cont || !c) return;

        const cfg = GET_SHEET_DESIGN(rc);

        // 1. Стиль оформления Листа
        cont.classList.remove('sd-style-classic', 'sd-style-cards', 'sd-style-dossier', 'sd-style-parchment');
        cont.classList.add('sd-style-' + (cfg.style || 'classic'));

        // 2. Заголовок Листа
        const h2 = cont.querySelector('h2');
        if (h2 && cfg.sheetTitle) {
            h2.textContent = `📋 ${cfg.sheetTitle}: ${c.name || 'Безымянный'}`;
        }

        // 3. Вкладки Листа (скрытие ненужных + добавление своей вкладки при наличии own_tab полей)
        const tabBtns = Array.from(cont.querySelectorAll('button[onclick^="SET_SHEET_TAB("]'));
        const tabBar = tabBtns.length ? tabBtns[0].parentElement : null;
        const ownTabFields = cfg.customFields.filter(f => f.placement === 'own_tab');

        if (tabBar) {
            tabBtns.forEach(btn => {
                const m = (btn.getAttribute('onclick') || '').match(/'([^']+)'/);
                const tid = m ? m[1] : '';
                if (tid && cfg.tabsHidden && cfg.tabsHidden[tid]) btn.style.display = 'none';
            });
            if (ownTabFields.length && !tabBar.querySelector('button[data-sd-custom-tab]')) {
                const isAct = (window._sheetTab === 'custom');
                const btn = document.createElement('button');
                btn.setAttribute('data-sd-custom-tab', '1');
                btn.setAttribute('style', `flex:1; min-width:135px; padding:8px 10px; font-size:0.94rem; border-radius:6px; background:${isAct ? '#c9a96e' : '#181715'}; color:${isAct ? '#181510' : '#ccc'}; border:1px solid ${isAct ? '#e0c58e' : '#3d3830'};`);
                btn.textContent = cfg.customTabTitle || '✨ Дополнительно';
                btn.onclick = () => { window._sheetTab = 'custom'; OCS(); };
                tabBar.appendChild(btn);
            }
        }

        // Если выбрана своя отдельная вкладка — рендерим её вместо стандартных секций
        if (window._sheetTab === 'custom' && tabBar) {
            let sib = tabBar.nextElementSibling;
            const footer = cont.lastElementChild;
            while (sib && sib !== footer) {
                const next = sib.nextElementSibling;
                sib.remove();
                sib = next;
            }
            const wrap = document.createElement('div');
            wrap.innerHTML = `<h3 style="margin-top:0;">${ESC(cfg.customTabTitle || '✨ Дополнительно')}</h3>` +
                (ownTabFields.length ? RENDER_CUSTOM_FIELDS_BLOCK(c, ownTabFields, '') : '<p style="color:var(--ui-muted,#888);">На этой вкладке пока нет полей.</p>');
            tabBar.after(wrap);
            return;
        }

        // 4. Переименование/скрытие Расы, Класса, Предыстории, Магии и Мировоззрения
        cont.querySelectorAll('table tr').forEach(tr => {
            const td0 = tr.children[0];
            if (!td0) return;
            const txt = td0.textContent.trim();

            if (txt === 'Раса' || txt === 'Подраса') {
                if (cfg.hideRace) tr.style.display = 'none';
                else if (txt === 'Раса' && cfg.renameRace) td0.textContent = cfg.renameRace;
            } else if (txt === 'Класс' && cfg.renameClass) {
                td0.textContent = cfg.renameClass;
            } else if (txt === 'Предыстория' && cfg.renameBg) {
                td0.textContent = cfg.renameBg;
            } else if (txt === 'Магические ячейки' && cfg.hideMagic) {
                tr.style.display = 'none';
            } else if (txt === 'Мировоззрение' && cfg.hideAlignment) {
                tr.style.display = 'none';
            }
        });

        // Скрываем кнопку выбора заклинаний если магия отключена в комнате
        if (cfg.hideMagic) {
            cont.querySelectorAll('button[onclick="OPEN_SPELL_SELECTION()"]').forEach(b => b.style.display = 'none');
        }

        // 5. Переименование и скрытие 6 Характеристик в таблице Характеристик и Спасбросков
        const h3List = Array.from(cont.querySelectorAll('h3'));
        const statsH3 = h3List.find(h => h.textContent.includes('Характеристики'));
        const savesH3 = h3List.find(h => h.textContent.includes('Спасброски'));
        const mainH3  = h3List.find(h => h.textContent.includes('Основная информация'));
        const bioH3   = h3List.find(h => h.textContent.includes('Мировоззрение'));

        // Поиск таблицы характеристик (следующая <table> после statsH3)
        let statsTbl = null;
        if (statsH3) {
            let el = statsH3.nextElementSibling;
            while (el && el.tagName !== 'H3') {
                if (el.tagName === 'TABLE') { statsTbl = el; break; }
                el = el.nextElementSibling;
            }
        }

        if (statsTbl) {
            const rows = Array.from(statsTbl.querySelectorAll('tr')).slice(1);
            const cardItems = [];
            rows.forEach((tr, idx) => {
                const meta = BASE_STATS[idx];
                if (!meta) return;
                const scfg = cfg.stats[meta.key] || {};
                if (scfg.hidden) {
                    tr.style.display = 'none';
                    return;
                }
                const labelText = `${scfg.icon || meta.defIcon} ${scfg.name || meta.defName}`;
                if (tr.children[0]) tr.children[0].innerHTML = `<b>${ESC(labelText)}</b>`;
                if (cfg.style === 'cards') {
                    cardItems.push({
                        label: scfg.name || meta.defName,
                        icon: scfg.icon || meta.defIcon,
                        baseHtml: tr.children[1] ? tr.children[1].innerHTML : '',
                        bonusTxt: tr.children[2] ? tr.children[2].textContent.trim() : '',
                        totalTxt: tr.children[3] ? tr.children[3].textContent.trim() : '',
                        modTxt:   tr.children[4] ? tr.children[4].textContent.trim() : ''
                    });
                }
            });

            // Если включён стиль «Карточки RPG» — заменяем таблицу на стильные плитки-щиты (с сохранением +/- кнопок!)
            if (cfg.style === 'cards' && cardItems.length) {
                const grid = document.createElement('div');
                grid.className = 'sd-stat-cards-grid';
                grid.innerHTML = cardItems.map(it => `
                    <div class="sd-stat-shield">
                        <div style="font-size:0.84rem; font-weight:700; color:var(--ui-muted,#ccc);">${ESC(it.icon)} ${ESC(it.label)}</div>
                        <div class="sd-mod-big">${ESC(it.modTxt)}</div>
                        <div style="font-size:0.82rem; color:var(--ui-text,#e5e0d7);">Итог: <b>${ESC(it.totalTxt)}</b>${it.bonusTxt && it.bonusTxt !== '—' ? ` <small style="color:#86efac;">(${ESC(it.bonusTxt)})</small>` : ''}</div>
                        <div style="margin-top:2px;">${it.baseHtml}</div>
                    </div>`).join('');
                statsTbl.replaceWith(grid);
                statsTbl = grid;
            }
        }

        // Переименование и скрытие Спасбросков
        if (savesH3) {
            const svTbl = savesH3.nextElementSibling;
            if (svTbl && svTbl.tagName === 'TABLE') {
                Array.from(svTbl.querySelectorAll('tr')).slice(1).forEach((tr, idx) => {
                    const meta = BASE_STATS[idx];
                    if (!meta) return;
                    const scfg = cfg.stats[meta.key] || {};
                    if (scfg.hidden) { tr.style.display = 'none'; return; }
                    if (tr.children[0]) {
                        const dot = tr.children[0].textContent.trim().startsWith('●') ? '● ' : '○ ';
                        tr.children[0].textContent = dot + (scfg.name || meta.defName);
                    }
                });
            }
        }

        // 6. Вставляем пользовательские поля (top / after_stats / bio)
        const topFields = cfg.customFields.filter(f => f.placement === 'top');
        const afterStatsFields = cfg.customFields.filter(f => f.placement === 'after_stats');
        const bioFields = cfg.customFields.filter(f => f.placement === 'bio');

        if (topFields.length && mainH3) {
            mainH3.insertAdjacentHTML('afterend', RENDER_CUSTOM_FIELDS_BLOCK(c, topFields, ''));
        }
        if (afterStatsFields.length && statsTbl) {
            statsTbl.insertAdjacentHTML('afterend', RENDER_CUSTOM_FIELDS_BLOCK(c, afterStatsFields, '📊 Особые параметры кампании'));
        }
        if (bioFields.length && bioH3) {
            bioH3.insertAdjacentHTML('beforebegin', RENDER_CUSTOM_FIELDS_BLOCK(c, bioFields, '📝 Особые записи'));
        }
        // Во вкладке «Весь лист» добавляем и поля own_tab, чтобы всё было видно в единой прокрутке
        if (window._sheetTab === 'all' && ownTabFields.length && cont.lastElementChild) {
            cont.lastElementChild.insertAdjacentHTML('beforebegin', `<h3 style="margin-top:12px;">${ESC(cfg.customTabTitle || '✨ Дополнительно')}</h3>` + RENDER_CUSTOM_FIELDS_BLOCK(c, ownTabFields, ''));
        }
    }

    // Отображение выбранных кастомных полей (showInCard) в левой карточке героя (RMC)
    function RENDER_CARD_CUSTOM_FIELDS() {
        const rc = CUR_ROOM();
        let box = document.getElementById('sd-hero-card-fields');
        const charCard = document.querySelector('#left-column .char-card');
        const c = (typeof GC === 'function') ? GC()[PI] : null;
        if (!rc || IS_GM() || !charCard || !c) { if (box) box.remove(); return; }

        const cfg = GET_SHEET_DESIGN(rc);
        const cardFields = (cfg.customFields || []).filter(f => f.showInCard);
        if (!cardFields.length) { if (box) box.remove(); return; }

        if (!box) {
            box = document.createElement('div');
            box.id = 'sd-hero-card-fields';
            box.style.cssText = 'margin-top:7px; display:flex; flex-direction:column; gap:4px; text-align:left;';
            const anchor = document.getElementById('gws-player-trackers-box') || charCard.querySelector('.hp-bar');
            if (anchor) anchor.after(box); else charCard.appendChild(box);
        }

        box.innerHTML = cardFields.map(f => {
            const val = GET_HERO_CF_VAL(c, f);
            const col = f.color || '#d2b278';
            if (f.type === 'bar') {
                const num = Number(val) || 0, max = Math.max(1, Number(f.maxVal) || 100);
                const pct = Math.max(0, Math.min(100, Math.round((num / max) * 100)));
                return `<div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:4px 8px;">
                    <div style="display:flex; justify-content:space-between; font-size:0.76rem; margin-bottom:2px;">
                        <span style="color:${ESC(col)}; font-weight:700;">${ESC(f.icon || '📊')} ${ESC(f.name)}</span>
                        <b>${num}/${max}</b>
                    </div>
                    <div style="height:4px; background:rgba(0,0,0,0.45); border-radius:2px; overflow:hidden;"><div style="width:${pct}%; height:100%; background:${ESC(col)};"></div></div>
                </div>`;
            }
            const disp = (f.type === 'checkbox') ? (val ? '✅ Да' : '— Нет') : (val || '—');
            return `<div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:4px 8px; display:flex; justify-content:space-between; font-size:0.76rem;">
                <span style="color:${ESC(col)}; font-weight:700;">${ESC(f.icon || '📌')} ${ESC(f.name)}</span><b>${ESC(disp)}</b>
            </div>`;
        }).join('');
    }

    // ================================================================
    // 4. ДВИЖОК БАЗОВОГО БРОСКА (1к20 / 2к6 PbtA / 1к100 CoC / 3к6) В ПАНЕЛИ «🎲 БРОСКИ»
    // ================================================================
    const _ORIG_EXEC_CHECK_SD = window.EXECUTE_QUICK_CHECK;
    if (typeof _ORIG_EXEC_CHECK_SD === 'function') {
        window.EXECUTE_QUICK_CHECK = function(kind, name) {
            const rc = CUR_ROOM();
            const cfg = rc ? GET_SHEET_DESIGN(rc) : DEFAULT_SHEET_DESIGN();
            const mode = cfg.diceMode || 'd20';

            // Если стандартный 1к20 — оставляем оригинальный бросок, но подменяем отображаемое имя характеристики!
            if (mode === 'd20') {
                _ORIG_EXEC_CHECK_SD(kind, name);
                const meta = BASE_STATS.find(s => s.defName === name);
                if (meta && cfg.stats[meta.key]?.name && cfg.stats[meta.key].name !== meta.defName && window._ptLastRoll) {
                    window._ptLastRoll.title = window._ptLastRoll.title.replace(meta.defName, cfg.stats[meta.key].name);
                    if (typeof window.RENDER_ROLL_DRAWER === 'function') window.RENDER_ROLL_DRAWER();
                }
                return;
            }

            const cs = GC(), c = cs[PI];
            if (!c) return;

            let bonus = 0;
            const meta = BASE_STATS.find(s => s.defName === name);
            const dispName = (meta && cfg.stats[meta.key]?.name) ? cfg.stats[meta.key].name : name;
            let label = dispName;

            if (kind === 'skill') {
                bonus = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, name) : 0;
            } else if (kind === 'save') {
                bonus = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, 'Спасбросок: ' + name) : GM(c[meta?.key || 'str'] || 10);
                label = `Спас: ${dispName}`;
            } else if (kind === 'init') {
                bonus = GM(c.dex || 10) + (parseInt(c.initiativeBonus, 10) || 0);
                label = 'Инициатива';
            } else {
                bonus = GM(c[meta?.key || 'str'] || 10);
                label = `Проверка: ${dispName}`;
            }

            let total = 0, detail = '', color = 'var(--ui-accent,#d2b278)';
            const modStr = (typeof MS === 'function') ? MS(bonus) : ((bonus >= 0 ? '+' : '') + bonus);

            if (mode === '2d6') {
                const d1 = Math.floor(Math.random() * 6) + 1, d2 = Math.floor(Math.random() * 6) + 1;
                total = d1 + d2 + bonus;
                const verdict = total >= 10 ? '✅ Полный успех (10+)' : (total >= 7 ? '⚠️ Успех с ценой (7–9)' : '❌ Провал (6−)');
                color = total >= 10 ? '#6cb878' : (total >= 7 ? '#f59e0b' : '#ef4444');
                detail = `2к6 [${d1}+${d2}] ${modStr} = ${total} • ${verdict}`;
            } else if (mode === 'd100') {
                const roll = Math.floor(Math.random() * 100) + 1;
                const target = Math.max(5, Math.min(95, 50 + bonus * 5));
                total = roll;
                const verdict = roll <= 5 ? '🌟 КРИТ-УСПЕХ!' : (roll >= 96 ? '💀 КРИТ-ПРОВАЛ!' : (roll <= target ? `✅ Успех (≤${target})` : `❌ Провал (>${target})`));
                color = roll <= target && roll < 96 ? '#6cb878' : '#ef4444';
                detail = `1к100 = ${roll} против порога ${target} • ${verdict}`;
            } else if (mode === '3d6') {
                const r = [1, 2, 3].map(() => Math.floor(Math.random() * 6) + 1);
                total = r[0] + r[1] + r[2] + bonus;
                detail = `3к6 [${r.join('+')}] ${modStr} = ${total}`;
            }

            window._ptLastRoll = { title: label, total, detail: `${detail}${window._ptRollSecret ? ' (скрыто)' : ''}`, color };
            window._playerDiceHistory = window._playerDiceHistory || [];
            window._playerDiceHistory.unshift({ label, res: detail, secret: !!window._ptRollSecret });
            if (window._playerDiceHistory.length > 15) window._playerDiceHistory.pop();

            if (!window._ptRollSecret && rc) LOG_COMBAT_TO_CHAT(`🎲 ${label}: ${detail}`);
            if (typeof window.RENDER_ROLL_DRAWER === 'function') window.RENDER_ROLL_DRAWER();
        };
    }

    // Обновляем отображение переименованных/скрытых статов и бейджа броска внутри панели «🎲 Броски»
    const _ORIG_RENDER_DRAWER_SD = window.RENDER_ROLL_DRAWER;
    if (typeof _ORIG_RENDER_DRAWER_SD === 'function') {
        window.RENDER_ROLL_DRAWER = function() {
            _ORIG_RENDER_DRAWER_SD();
            const rc = CUR_ROOM();
            const drawer = document.getElementById('pt-roll-drawer');
            if (!rc || !drawer || !window._ptRollDrawerOpen) return;

            const cfg = GET_SHEET_DESIGN(rc);
            if (window._ptRollTab === 'stats') {
                BASE_STATS.forEach(meta => {
                    const scfg = cfg.stats[meta.key] || {};
                    const btn = drawer.querySelector(`button[onclick="EXECUTE_QUICK_CHECK('stat', '${meta.defName}')"]`);
                    const row = btn ? btn.closest('div[style*="justify-content:space-between"]') : null;
                    if (!row) return;
                    if (scfg.hidden) { row.style.display = 'none'; return; }
                    const titleEl = row.querySelector('div > div');
                    if (titleEl && scfg.name) titleEl.textContent = `${scfg.icon || meta.defIcon} ${scfg.name}`;
                });
            }
            if (cfg.diceMode && cfg.diceMode !== 'd20') {
                const dm = DICE_MODES.find(x => x.id === cfg.diceMode);
                const hdr = drawer.querySelector('b');
                if (hdr && dm && !hdr.textContent.includes(dm.id)) {
                    hdr.innerHTML += ` <small style="color:var(--ui-muted,#aaa); font-weight:normal;">(${dm.id})</small>`;
                }
            }
        };
    }

    // ================================================================
    // 5. ОБРАБОТЧИКИ ПРОФИ-КОНСТРУКТОРА ЛИСТА В МАСТЕРСКОЙ (НА WINDOW)
    // ================================================================
    window.SD_SET_SUBTAB = function(t) { window._sdUi.subTab = t; window._sdUi.editFieldId = null; window.RENDER_GM_WORKSHOP_MODAL(); };

    window.SD_SET_STYLE = function(styleId) {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        cfg.style = styleId;
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_SET_DICE_MODE = function(modeId) {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        cfg.diceMode = modeId;
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_SAVE_GENERAL_STYLE = function() {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        const v = id => document.getElementById(id)?.value;
        const chk = id => !!document.getElementById(id)?.checked;
        cfg.sheetTitle = (v('sd-title') || '').trim();
        cfg.customTabTitle = (v('sd-ctab-title') || '✨ Дополнительно').trim();
        cfg.renameRace = (v('sd-ren-race') || '').trim();
        cfg.renameClass = (v('sd-ren-class') || '').trim();
        cfg.renameBg = (v('sd-ren-bg') || '').trim();
        cfg.hideRace = chk('sd-hide-race');
        cfg.hideMagic = chk('sd-hide-magic');
        cfg.hideAlignment = chk('sd-hide-align');
        cfg.tabsHidden = {
            skills: chk('sd-ht-skills'),
            features: chk('sd-ht-features'),
            bio: chk('sd-ht-bio')
        };
        SAVE_SHEET_DESIGN(cfg);
        showMessage('✅ Лист настроен', 'Новые заголовки и видимость разделов применены для всех игроков комнаты.');
    };

    window.SD_SAVE_STATS_CONFIG = function() {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        BASE_STATS.forEach(s => {
            cfg.stats[s.key] = {
                icon: (document.getElementById(`sd-st-ico-${s.key}`)?.value || s.defIcon).trim(),
                name: (document.getElementById(`sd-st-nam-${s.key}`)?.value || s.defName).trim(),
                short: (document.getElementById(`sd-st-sht-${s.key}`)?.value || s.defShort).trim(),
                hidden: !!document.getElementById(`sd-st-hid-${s.key}`)?.checked
            };
        });
        SAVE_SHEET_DESIGN(cfg);
        showMessage('✅ Характеристики обновлены', 'Новые названия и видимость характеристик применены на Листе и в панели «🎲 Броски».');
    };

    window.SD_RESET_STATS_DEFAULT = function() {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        BASE_STATS.forEach(s => { cfg.stats[s.key] = { name: s.defName, short: s.defShort, icon: s.defIcon, hidden: false }; });
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_SAVE_CUSTOM_FIELD = function() {
        if (!IS_GM()) return;
        const name = (document.getElementById('sd-cf-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название нового поля на Листе.'); return; }
        const type = document.getElementById('sd-cf-type')?.value || 'bar';
        const defRaw = document.getElementById('sd-cf-def')?.value || '';
        const obj = {
            id: window._sdUi.editFieldId || ('cf_' + Date.now()),
            icon: (document.getElementById('sd-cf-icon')?.value || '📌').trim(),
            name,
            type,
            placement: document.getElementById('sd-cf-place')?.value || 'after_stats',
            defaultVal: type === 'checkbox' ? false : ((type === 'number' || type === 'bar') ? (parseFloat(defRaw) || 0) : defRaw.trim()),
            maxVal: Math.max(1, parseInt(document.getElementById('sd-cf-max')?.value, 10) || 100),
            options: (document.getElementById('sd-cf-opts')?.value || '').trim(),
            color: document.getElementById('sd-cf-col')?.value || '#d2b278',
            playerEditable: !!document.getElementById('sd-cf-pled')?.checked,
            showInCard: !!document.getElementById('sd-cf-card')?.checked
        };
        const cfg = GET_SHEET_DESIGN();
        const idx = cfg.customFields.findIndex(x => x.id === obj.id);
        if (idx !== -1) cfg.customFields[idx] = obj;
        else cfg.customFields.push(obj);
        window._sdUi.editFieldId = null;
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_DELETE_CUSTOM_FIELD = function(fid) {
        if (!IS_GM() || !confirm('Удалить это поле с Листа персонажа?')) return;
        const cfg = GET_SHEET_DESIGN();
        cfg.customFields = cfg.customFields.filter(x => x.id !== fid);
        if (window._sdUi.editFieldId === fid) window._sdUi.editFieldId = null;
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_MOVE_FIELD = function(fid, dir) {
        if (!IS_GM()) return;
        const cfg = GET_SHEET_DESIGN();
        const idx = cfg.customFields.findIndex(x => x.id === fid);
        const nxt = idx + dir;
        if (idx === -1 || nxt < 0 || nxt >= cfg.customFields.length) return;
        const tmp = cfg.customFields[idx];
        cfg.customFields[idx] = cfg.customFields[nxt];
        cfg.customFields[nxt] = tmp;
        SAVE_SHEET_DESIGN(cfg);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.SD_APPLY_PRESET = function(key) {
        if (!IS_GM() || !SHEET_PRESETS[key]) return;
        if (!confirm(`Применить шаблон Листа «${SHEET_PRESETS[key].label}» к этой комнате?`)) return;
        SAVE_SHEET_DESIGN(SHEET_PRESETS[key].build());
        window.RENDER_GM_WORKSHOP_MODAL();
        showMessage('✅ Шаблон Листа применён', `Лист персонажа и броски перенастроены под «<b>${ESC(SHEET_PRESETS[key].label)}</b>»!`);
    };

    window.SD_EXPORT_JSON = function() {
        const blob = new Blob([JSON.stringify(GET_SHEET_DESIGN(), null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `sheet_design_room_${CUR_ROOM() || 'custom'}.json`;
        a.click();
    };

    window.SD_IMPORT_JSON = function() {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = ev => {
                try {
                    SAVE_SHEET_DESIGN(MERGE_SHEET_DESIGN(JSON.parse(ev.target.result)));
                    window.RENDER_GM_WORKSHOP_MODAL();
                    showMessage('✅ Шаблон Листа загружен', 'Настройки Листа персонажа применены к комнате.');
                } catch (err) {
                    showMessage('⚠️ Ошибка файла', 'Не удалось прочитать JSON-шаблон Листа.');
                }
            };
            r.readAsText(f);
        };
        inp.click();
    };

    // ================================================================
    // 6. ОТРИСОВКА ВКЛАДКИ «📄 КОНСТРУКТОР ЛИСТА» В МАСТЕРСКОЙ
    // ================================================================
    function BUILD_SHEET_DESIGNER_HTML() {
        const cfg = GET_SHEET_DESIGN();
        const sub = window._sdUi.subTab || 'style';
        const sBtn = (id, lbl) => `<button data-custom-bg="1" class="gws-soft-btn ${sub === id ? 'is-active' : ''}" onclick="SD_SET_SUBTAB('${id}')">${lbl}</button>`;

        let inner = '';
        if (sub === 'style') {
            inner = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🎨 Визуальный стиль Листа персонажа</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        ${SHEET_STYLES.map(st => `
                            <div class="gws-preset-card ${cfg.style === st.id ? 'is-selected' : ''}" onclick="SD_SET_STYLE('${st.id}')">
                                <b style="color:var(--ui-accent,#e6c88c);">${st.icon} ${st.name}</b>
                                <small style="color:var(--ui-muted,#bbb);">${st.desc}</small>
                            </div>`).join('')}
                    </div>
                </div>

                <div class="gws-box" style="display:flex; flex-direction:column; gap:9px;">
                    <b style="color:var(--ui-accent,#d2b278);">🏷️ Заголовки и переименование базовых полей</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Название Листа (вместо «Лист персонажа»):</small><input type="text" id="sd-title" value="${ESC(cfg.sheetTitle)}" placeholder="Лист персонажа" style="width:100%; padding:6px 8px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Название вашей отдельной вкладки:</small><input type="text" id="sd-ctab-title" value="${ESC(cfg.customTabTitle)}" placeholder="✨ Дополнительно" style="width:100%; padding:6px 8px; margin-top:3px;"></div>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px;">
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Раса»:</small><input type="text" id="sd-ren-race" value="${ESC(cfg.renameRace)}" placeholder="Раса" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Класс»:</small><input type="text" id="sd-ren-class" value="${ESC(cfg.renameClass)}" placeholder="Класс" style="width:100%; padding:6px; margin-top:3px;"></div>
                        <div><small style="color:var(--ui-muted,#aaa);">Вместо «Предыстория»:</small><input type="text" id="sd-ren-bg" value="${ESC(cfg.renameBg)}" placeholder="Предыстория" style="width:100%; padding:6px; margin-top:3px;"></div>
                    </div>
                    <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.83rem; padding-top:4px;">
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="sd-hide-magic" ${cfg.hideMagic ? 'checked' : ''} style="width:auto;"> Скрыть магию и ячейки</label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="sd-hide-race" ${cfg.hideRace ? 'checked' : ''} style="width:auto;"> Скрыть поле «Раса»</label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="sd-hide-align" ${cfg.hideAlignment ? 'checked' : ''} style="width:auto;"> Скрыть «Мировоззрение»</label>
                    </div>
                    <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.83rem;">
                        <span style="color:var(--ui-muted,#aaa);">Скрыть вкладки Листа:</span>
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" id="sd-ht-skills" ${cfg.tabsHidden?.skills ? 'checked' : ''} style="width:auto;"> Навыки</label>
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" id="sd-ht-features" ${cfg.tabsHidden?.features ? 'checked' : ''} style="width:auto;"> Черты/Арсенал</label>
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" id="sd-ht-bio" ${cfg.tabsHidden?.bio ? 'checked' : ''} style="width:auto;"> Характер/Лор</label>
                    </div>
                    <div style="text-align:right;"><button class="btn-save" onclick="SD_SAVE_GENERAL_STYLE()">💾 Сохранить стиль и разделы</button></div>
                </div>`;
        } else if (sub === 'stats') {
            inner = `
                <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
                        <div>
                            <b style="color:var(--ui-accent,#d2b278);">💪 Переименование и скрытие 6 характеристик</b><br>
                            <small style="color:var(--ui-muted,#aaa);">Внутренняя математика сохраняется, но игроки видят ваши названия на Листе, Спасбросках и в «🎲 Бросках».</small>
                        </div>
                        <button data-custom-bg="1" class="gws-soft-btn" onclick="SD_RESET_STATS_DEFAULT()">🔄 Сбросить имена</button>
                    </div>
                    ${BASE_STATS.map(s => {
                        const cur = cfg.stats[s.key] || {};
                        return `
                            <div style="display:grid; grid-template-columns:115px 46px 1fr 78px 95px; gap:6px; align-items:center; background:var(--ui-panel,#221f1c); padding:6px 8px; border-radius:7px; border:1px solid var(--ui-border,#3e372f);">
                                <small style="color:var(--ui-muted,#aaa);">${s.defName} (${s.key})</small>
                                <input type="text" id="sd-st-ico-${s.key}" value="${ESC(cur.icon || s.defIcon)}" style="padding:5px; text-align:center !important;">
                                <input type="text" id="sd-st-nam-${s.key}" value="${ESC(cur.name || s.defName)}" style="padding:5px 8px; font-weight:600;">
                                <input type="text" id="sd-st-sht-${s.key}" value="${ESC(cur.short || s.defShort)}" placeholder="Сокр." style="padding:5px 6px;">
                                <label style="display:flex; align-items:center; gap:5px; font-size:0.78rem; cursor:pointer;"><input type="checkbox" id="sd-st-hid-${s.key}" ${cur.hidden ? 'checked' : ''} style="width:auto;"> Скрыть</label>
                            </div>`;
                    }).join('')}
                    <div style="text-align:right; margin-top:4px;"><button class="btn-save" onclick="SD_SAVE_STATS_CONFIG()">💾 Сохранить характеристики</button></div>
                </div>`;
        } else if (sub === 'fields') {
            const ed = window._sdUi.editFieldId ? cfg.customFields.find(x => x.id === window._sdUi.editFieldId) : null;
            const placeLbl = id => (FIELD_PLACEMENTS.find(p => p.id === id)?.label || id);

            const fList = cfg.customFields.map((f, idx) => `
                <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-left:4px solid ${ESC(f.color || '#d2b278')}; border-radius:8px; padding:8px 10px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div style="flex:1; min-width:150px;">
                        <b style="color:${ESC(f.color || '#e6c88c')};">${ESC(f.icon)} ${ESC(f.name)}</b>
                        <div style="font-size:0.74rem; color:var(--ui-muted,#aaa);">${f.type} • ${ESC(placeLbl(f.placement))}${f.showInCard ? ' • ⭐ В карточке' : ''}</div>
                    </div>
                    <div style="display:flex; gap:4px;">
                        <button class="btn-small" style="padding:2px 6px;" ${idx === 0 ? 'disabled' : ''} onclick="SD_MOVE_FIELD('${ESC_JS(f.id)}', -1)">▲</button>
                        <button class="btn-small" style="padding:2px 6px;" ${idx === cfg.customFields.length - 1 ? 'disabled' : ''} onclick="SD_MOVE_FIELD('${ESC_JS(f.id)}', 1)">▼</button>
                        <button class="btn-small" style="padding:2px 7px;" onclick="window._sdUi.editFieldId='${ESC_JS(f.id)}'; RENDER_GM_WORKSHOP_MODAL();">✏️</button>
                        <button class="btn-small btn-danger" style="padding:2px 7px;" onclick="SD_DELETE_CUSTOM_FIELD('${ESC_JS(f.id)}')">🗑️</button>
                    </div>
                </div>`).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.84rem;">Своих полей на Листе пока нет — создайте первое слева!</div>';

            inner = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.1fr 1.1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать поле Листа' : '➕ Добавить своё поле / шкалу на Лист'}</b>
                        <div style="display:flex; gap:6px;">
                            <input type="text" id="sd-cf-icon" value="${ESC(ed?.icon || '🧠')}" style="width:48px; padding:6px; text-align:center !important;">
                            <input type="text" id="sd-cf-name" value="${ESC(ed?.name || '')}" placeholder="Название (Рассудок, Импланты, Ранг...)" style="flex:1; padding:7px 9px;">
                            <input type="color" id="sd-cf-col" value="${ESC(ed?.color || '#a855f7')}" style="width:38px; height:36px; padding:2px; background:transparent; border:1px solid #666; border-radius:7px;">
                        </div>
                        <select id="sd-cf-type" style="padding:6px;">${FIELD_TYPES.map(t => `<option value="${t.id}" ${ed?.type === t.id ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
                        <select id="sd-cf-place" style="padding:6px;">${FIELD_PLACEMENTS.map(p => `<option value="${p.id}" ${(ed?.placement || 'after_stats') === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}</select>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <input type="text" id="sd-cf-def" value="${ESC(ed?.defaultVal ?? '50')}" placeholder="Значение по умолч." style="padding:6px 8px;">
                            <input type="number" id="sd-cf-max" value="${ed?.maxVal ?? 100}" min="1" placeholder="Макс. (для шкалы)" style="padding:6px 8px;">
                        </div>
                        <input type="text" id="sd-cf-opts" value="${ESC(ed?.options || '')}" placeholder="Варианты для списка через запятую (если выбран «Список»)" style="padding:6px 8px;">
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="sd-cf-pled" ${!ed || ed.playerEditable !== false ? 'checked' : ''} style="width:auto;"> Игрок может сам менять это поле</label>
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="sd-cf-card" ${ed?.showInCard ? 'checked' : ''} style="width:auto;"> ⭐ Дублировать в левой карточке героя под ХП</label>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-save" style="flex:1;" onclick="SD_SAVE_CUSTOM_FIELD()">${ed ? '💾 Сохранить поле' : '➕ Добавить на Лист'}</button>
                            ${ed ? `<button data-custom-bg="1" class="gws-soft-btn" onclick="window._sdUi.editFieldId=null; RENDER_GM_WORKSHOP_MODAL();">Отмена</button>` : ''}
                        </div>
                    </div>

                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">📄 Поля Листа комнаты (${cfg.customFields.length})</b>
                        <div style="max-height:330px; overflow-y:auto;">${fList}</div>
                    </div>
                </div>`;
        } else if (sub === 'dice') {
            inner = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🎲 Базовый движок бросков проверок этой комнаты</b>
                    <p style="font-size:0.84rem; color:var(--ui-muted,#aaa); margin:0 0 10px 0;">Определяет, как работают проверки навыков, характеристик и спасбросков в панели «🎲 Броски» у игроков.</p>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
                        ${DICE_MODES.map(dm => `
                            <div class="gws-preset-card ${cfg.diceMode === dm.id ? 'is-selected' : ''}" onclick="SD_SET_DICE_MODE('${dm.id}')">
                                <b style="color:var(--ui-accent,#e6c88c);">${dm.icon} ${dm.name}</b>
                                <small style="color:var(--ui-muted,#bbb); line-height:1.38;">${dm.desc}</small>
                            </div>`).join('')}
                    </div>
                </div>`;
        } else {
            inner = `
                <div class="gws-box">
                    <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:9px;">🧩 Готовые шаблоны Листа персонажа</b>
                    <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:9px;">
                        ${Object.entries(SHEET_PRESETS).map(([k, p]) => `
                            <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:11px; display:flex; flex-direction:column; justify-content:space-between; gap:8px;">
                                <div><b style="color:var(--ui-accent,#e6c88c);">${p.label}</b><div style="font-size:0.8rem; color:var(--ui-muted,#bbb); margin-top:4px; line-height:1.38;">${p.desc}</div></div>
                                <button class="btn-small btn-save" onclick="SD_APPLY_PRESET('${k}')">⚡ Применить шаблон Листа</button>
                            </div>`).join('')}
                    </div>
                </div>
                <div class="gws-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div><b style="color:var(--ui-accent,#d2b278);">💾 Экспорт / Импорт шаблона Листа (.json)</b><br><small style="color:var(--ui-muted,#aaa);">Перенесите свой сконструированный Лист персонажа в другую комнату.</small></div>
                    <div style="display:flex; gap:7px;">
                        <button class="btn-small btn-save" onclick="SD_EXPORT_JSON()">📤 Скачать</button>
                        <button class="btn-small" onclick="SD_IMPORT_JSON()">📥 Загрузить</button>
                    </div>
                </div>`;
        }

        return `
            <div style="display:flex; gap:5px; flex-wrap:wrap;">
                ${sBtn('style',   '🎨 Стиль и Разделы')}
                ${sBtn('stats',   '💪 6 Характеристик')}
                ${sBtn('fields',  `➕ Свои поля (${cfg.customFields.length})`)}
                ${sBtn('dice',    `🎲 Броски (${cfg.diceMode})`)}
                ${sBtn('presets', '🧩 Шаблоны Листа')}
            </div>
            ${inner}`;
    }

    // ================================================================
    // 7. ИНТЕГРАЦИЯ В OCS, RMC, МАСТЕРСКУЮ И СМЕНУ КОМНАТ
    // ================================================================
    const _ORIG_OCS_SD = window.OCS;
    if (typeof _ORIG_OCS_SD === 'function') {
        window.OCS = function() {
            _ORIG_OCS_SD();
            APPLY_SHEET_DESIGN_TO_OCS();
        };
    }

    const _ORIG_RMC_SD = window.RMC;
    if (typeof _ORIG_RMC_SD === 'function') {
        window.RMC = function() {
            _ORIG_RMC_SD();
            RENDER_CARD_CUSTOM_FIELDS();
        };
    }

    const _ORIG_GWS_SET_TAB_SD = window.GWS_SET_TAB;
    if (typeof _ORIG_GWS_SET_TAB_SD === 'function') {
        window.GWS_SET_TAB = function(tab) {
            if (tab === 'sheet') {
                window._sdUi.activeInWorkshop = true;
                if (window._rdbUi) window._rdbUi.activeInWorkshop = false;
                window.RENDER_GM_WORKSHOP_MODAL();
                return;
            }
            window._sdUi.activeInWorkshop = false;
            return _ORIG_GWS_SET_TAB_SD(tab);
        };
    }

    const _ORIG_OPEN_WS_SD = window.OPEN_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_OPEN_WS_SD === 'function') {
        window.OPEN_GM_WORKSHOP_MODAL = function(tab) {
            window._sdUi.activeInWorkshop = (tab === 'sheet');
            if (tab === 'sheet' && window._rdbUi) window._rdbUi.activeInWorkshop = false;
            return _ORIG_OPEN_WS_SD(tab === 'sheet' ? 'overview' : tab);
        };
    }

    const _ORIG_RENDER_WS_SD = window.RENDER_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_RENDER_WS_SD === 'function') {
        window.RENDER_GM_WORKSHOP_MODAL = function() {
            _ORIG_RENDER_WS_SD();
            const marker = document.getElementById('gm-workshop-modal-marker');
            if (!marker) return;
            const nav = marker.querySelector('.gws-nav');
            const body = marker.querySelector('.gws-body');
            if (!nav || !body) return;

            const rc = CUR_ROOM();
            const ws = (window._gmWorkshopCache && rc && window._gmWorkshopCache[rc]) ? window._gmWorkshopCache[rc] : { tier: 'normal' };
            if ((ws.tier || 'normal') !== 'pro') {
                window._sdUi.activeInWorkshop = false;
                return;
            }

            const isActive = !!window._sdUi.activeInWorkshop;
            if (!nav.querySelector('#gws-nav-sheet-btn')) {
                const btn = document.createElement('button');
                btn.id = 'gws-nav-sheet-btn';
                btn.setAttribute('data-custom-bg', '1');
                btn.className = 'gws-nav-btn' + (isActive ? ' is-active' : '');
                btn.textContent = '📄 Конструктор Листа';
                btn.onclick = () => window.GWS_SET_TAB('sheet');
                const dbBtn = nav.querySelector('#gws-nav-roomdb-btn') || Array.from(nav.querySelectorAll('.gws-nav-btn')).find(b => b.textContent.includes('Макет'));
                if (dbBtn) dbBtn.after(btn);
                else nav.appendChild(btn);
            }

            if (isActive) {
                nav.querySelectorAll('.gws-nav-btn').forEach(b => b.classList.toggle('is-active', b.id === 'gws-nav-sheet-btn'));
                body.innerHTML = BUILD_SHEET_DESIGNER_HTML();
            }
        };
    }

    if (typeof window.SWITCH_FIREBASE_ROOM === 'function') {
        const _ORIG_SW_SD = window.SWITCH_FIREBASE_ROOM;
        window.SWITCH_FIREBASE_ROOM = function(rc) {
            const r = _ORIG_SW_SD(rc);
            SYNC_SHEET_DESIGN(rc);
            return r;
        };
    }

    const _ORIG_APPLY_SD = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_SD === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            const r = _ORIG_APPLY_SD();
            SYNC_SHEET_DESIGN(CUR_ROOM());
            RENDER_CARD_CUSTOM_FIELDS();
            return r;
        };
    }

    SYNC_SHEET_DESIGN(CUR_ROOM());
    RENDER_CARD_CUSTOM_FIELDS();
})();
