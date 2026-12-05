// ================================================================
// 📍 ИНТЕРАКТИВНЫЕ ЗНАЧКИ НА КАРТЕ И ПОЛНОЦЕННАЯ ЛАВКА ТОРГОВЦА (world_shop.js)
// Сундуки со взломом и общим лутом • Ловушки со спасбросками и авто-обнаружением
// Запертые двери • Переходы между сценами • Источники/Алтари • Записки с тайнами
// Полноценная Лавка: покупка/продажа, медь/серебро/золото, торг (Убеждение), шаблоны ГМ
// ================================================================
(function INIT_WORLD_PINS_AND_SHOP() {
    if (typeof gameData === 'undefined') return;

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const NORM = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    // Совместимость с crafting.js (кнопка «Завезти материалы в Лавку»)
    window.GET_SHOP_ITEMS = function() {
        const sh = (typeof GET_SHOP_STATE === 'function') ? GET_SHOP_STATE() : { items: [] };
        return Array.isArray(sh.items) ? sh.items : [];
    };
    window.SAVE_SHOP_ITEMS = function(items) {
        if (typeof GET_SHOP_STATE !== 'function' || typeof SAVE_SHOP_STATE !== 'function') return;
        const sh = GET_SHOP_STATE();
        sh.items = (items || []).map(it => ({
            name: it.name,
            priceGp: Number(it.priceGp !== undefined ? it.priceGp : (it.price !== undefined ? parseFloat(it.price) : 10)) || 0,
            stock: Math.max(1, parseInt(it.stock, 10) || 5),
            cat: it.cat || GUESS_ITEM_CAT(it.name),
            icon: it.icon || '',
            desc: it.desc || ''
        }));
        SAVE_SHOP_STATE(sh);
    };

    // ================================================================
    // 1. СТИЛИ (ТЁМНЫЕ ПОЛЯ ПОД ПАЛИТРУ САЙТА)
    // ================================================================
    function ENSURE_WS_CSS() {
        if (document.getElementById('world-shop-css')) return;
        const st = document.createElement('style');
        st.id = 'world-shop-css';
        st.textContent = `
            .ws-wrap { text-align: left; }
            .ws-wrap input[type="text"],
            .ws-wrap input[type="number"],
            .ws-wrap select,
            .ws-wrap textarea {
                background: var(--ui-input-bg, #141210) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border-strong, #52483c) !important;
                border-radius: 7px !important;
                text-align: left !important;
                box-sizing: border-box !important;
                color-scheme: dark;
            }
            .ws-wrap select option {
                background: var(--ui-panel, #221f1c);
                color: var(--ui-text, #e5e0d7);
            }
            .ws-tabs {
                display: flex; gap: 6px; flex-wrap: wrap;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px; padding: 5px; margin-bottom: 12px;
            }
            .ws-tab-btn {
                flex: 1; min-width: 110px; padding: 7px 10px !important;
                border-radius: 7px !important; font-size: 0.86rem !important;
                font-weight: 600 !important; cursor: pointer; box-shadow: none !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important;
            }
            .ws-tab-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .ws-soft-btn {
                background: var(--ui-panel, #221f1c) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border, #3e372f) !important;
                border-radius: 7px !important; padding: 5px 10px !important;
                font-size: 0.82rem !important; cursor: pointer; box-shadow: none !important;
            }
            .ws-soft-btn:hover { border-color: var(--ui-accent, #d2b278) !important; }
            .ws-soft-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
                font-weight: 700 !important;
            }
            .ws-box {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 12px 14px;
            }
            .ws-item-row {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px; padding: 10px 12px;
                display: flex; justify-content: space-between; align-items: center;
                gap: 10px; margin-bottom: 8px; flex-wrap: wrap;
            }
            .ws-pin-ctx-menu {
                position: fixed; z-index: 98500;
                background: var(--ui-panel, #221f1c);
                border: 1px solid var(--ui-accent, #d2b278);
                border-radius: 9px; padding: 5px;
                box-shadow: 0 10px 28px rgba(0,0,0,0.88);
                display: flex; flex-direction: column; gap: 3px; min-width: 195px;
            }
            .ws-pin-ctx-menu button {
                text-align: left !important; padding: 6px 10px !important;
                font-size: 0.83rem !important; border-radius: 6px !important;
                background: transparent !important; color: var(--ui-text, #e5e0d7) !important;
                border: none !important; box-shadow: none !important; cursor: pointer;
            }
            .ws-pin-ctx-menu button:hover { background: var(--ui-panel2, #161412) !important; color: var(--ui-accent, #e6c88c) !important; }
            .ws-pin-ctx-menu button.is-danger { color: #f2a3a3 !important; }
            @media (max-width: 720px) {
                .ws-grid-2 { grid-template-columns: 1fr !important; }
            }
        `;
        document.head.appendChild(st);
    }

    // ================================================================
    // 2. ОБЩИЕ УТИЛИТЫ (МОНЕТЫ, РЮКЗАК, БРОСКИ, КАТЕГОРИИ)
    // ================================================================
    function TOTAL_CP(c) {
        const m = (c && c.money) ? c.money : { gp: 0, sp: 0, cp: 0 };
        return (parseInt(m.gp, 10) || 0) * 100 + (parseInt(m.sp, 10) || 0) * 10 + (parseInt(m.cp, 10) || 0);
    }

    function SET_MONEY_FROM_CP(c, totalCp) {
        const safe = Math.max(0, Math.round(totalCp || 0));
        c.money = {
            gp: Math.floor(safe / 100),
            sp: Math.floor((safe % 100) / 10),
            cp: safe % 10
        };
    }

    function FORMAT_CP(cpVal) {
        const cp = Math.max(0, Math.round(cpVal || 0));
        const g = Math.floor(cp / 100);
        const s = Math.floor((cp % 100) / 10);
        const m = cp % 10;
        const parts = [];
        if (g > 0) parts.push(`${g} зм`);
        if (s > 0) parts.push(`${s} см`);
        if (m > 0 || !parts.length) parts.push(`${m} мм`);
        return parts.join(' ');
    }

    function PARSE_PRICE_TO_CP(priceStrOrNum) {
        if (typeof priceStrOrNum === 'number' && !isNaN(priceStrOrNum)) return Math.max(0, Math.round(priceStrOrNum * 100));
        const s = String(priceStrOrNum || '').toLowerCase().replace(',', '.').trim();
        if (!s) return 0;
        const m = s.match(/(\d+(?:\.\d+)?)/);
        if (!m) return 0;
        const n = parseFloat(m[1]) || 0;
        if (s.includes('мм') || s.includes('cp')) return Math.round(n);
        if (s.includes('см') || s.includes('sp')) return Math.round(n * 10);
        if (s.includes('пм') || s.includes('pp')) return Math.round(n * 1000);
        return Math.round(n * 100); // default gp
    }

    function ESTIMATE_ITEM_BASE_CP(item) {
        if (!item) return 100;
        if (item.price) {
            const p = PARSE_PRICE_TO_CP(item.price);
            if (p > 0) return p + (parseInt(item.upgradeLevel, 10) || 0) * 5000 + (item.enchant ? 7500 : 0);
        }
        const tpl = (typeof FIND_CATALOG_ITEM === 'function') ? FIND_CATALOG_ITEM(item.name) : null;
        if (tpl && tpl.price) {
            const p = PARSE_PRICE_TO_CP(tpl.price);
            if (p > 0) return p + (parseInt(item.upgradeLevel, 10) || 0) * 5000 + (item.enchant ? 7500 : 0);
        }
        const t = (typeof GET_ITEM_TYPE === 'function') ? GET_ITEM_TYPE(item) : 'misc';
        const baseByType = { weapon: 1500, armor: 3000, shield: 1000, potion: 5000, accessory: 2500, tool: 1500, misc: 500 };
        return (baseByType[t] || 500) + (parseInt(item.upgradeLevel, 10) || 0) * 5000 + (item.enchant ? 7500 : 0);
    }

    function GUESS_ITEM_CAT(name) {
        const tpl = (typeof FIND_CATALOG_ITEM === 'function') ? FIND_CATALOG_ITEM(name) : null;
        const low = NORM(name);
        if (/трава|лунный цвет|ядовитая железа|огненный мох|склянка|слиток|сталь|мифрил|крепкая кожа|точильный|магическая пыль|кристалл маны|рунический|сердце элементаля/.test(low)) return 'materials';
        if (tpl) {
            if (tpl.isWeapon || tpl.type === 'weapon') return 'weapon';
            if (tpl.isShield || tpl.ac || tpl.type === 'armor' || tpl.type === 'shield') return 'armor';
            if (tpl.heal || tpl.type === 'potion') return 'potion';
        }
        if (/меч|топор|лук|арбалет|кинжал|булав|молот|копь|рапир|алебард|посох|секир|ским|дротик/.test(low)) return 'weapon';
        if (/доспех|кольчуг|лат|кирас|щит|панцир|шлем/.test(low)) return 'armor';
        if (/зел|эликсир|противояд|яд |масло |алхимическ|кислотн/.test(low)) return 'potion';
        return 'gear';
    }

    function GIVE_ITEM_TO_CHAR(c, itemName, qty, sourceNote) {
        if (!c || !itemName) return;
        if (!c.inventory) c.inventory = [];
        const addQ = Math.max(1, parseInt(qty, 10) || 1);
        const existing = c.inventory.find(it => !it.equipped && NORM(it.name) === NORM(itemName) && !it.enchant && !it.upgradeLevel);
        if (existing) {
            existing.qty = String((parseInt(existing.qty, 10) || 1) + addQ);
        } else {
            const obj = (typeof CREATE_ITEM_OBJECT === 'function')
                ? CREATE_ITEM_OBJECT(itemName, String(addQ), '', sourceNote || '')
                : { name: itemName, qty: String(addQ), weight: 0.5, desc: sourceNote || '', icon: '📦', equipped: false };
            c.inventory.push(obj);
        }
    }

    function HAS_ITEM_IN_BAG(c, itemName) {
        if (!c || !itemName) return false;
        return (c.inventory || []).some(it => it && NORM(it.name) === NORM(itemName) && (parseInt(it.qty, 10) || 1) > 0);
    }

    function ROLL_SKILL_OR_SAVE(c, checkName, withThievesTools = false) {
        let bonus = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, checkName) : 0;
        let adv = false;
        let note = '';

        if (withThievesTools) {
            const hasProf = Array.isArray(c.toolProficiencies) && c.toolProficiencies.some(t => /воровск/i.test(t));
            const hasKit = (c.inventory || []).some(it => /воровск|отмыч/i.test(it.name || ''));
            if (hasKit && hasProf) { adv = true; note = '🔧 Отмычки + владение (2к20)'; }
            else if (hasKit) { bonus += 2; note = '🔧 Воровские инструменты (+2)'; }
        }

        // Учитываем заряженное Вдохновение D&D 5e
        let usedInsp = false;
        if (window._inspArmed && typeof GET_INSPIRATION_COUNT === 'function' && GET_INSPIRATION_COUNT(c) > 0) {
            c.inspiration = GET_INSPIRATION_COUNT(c) - 1;
            window._inspArmed = false;
            adv = true;
            usedInsp = true;
            note = (note ? note + ' • ' : '') + '⭐ Вдохновение';
        }

        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = adv ? (Math.floor(Math.random() * 20) + 1) : r1;
        const d20 = adv ? Math.max(r1, r2) : r1;
        const total = d20 + bonus;
        return { d20, r1, r2, adv, bonus, total, note, usedInsp };
    }

    function GET_PASSIVE_PERCEPTION(c) {
        const bon = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, 'Восприятие') : GM(c?.wis || 10);
        const obs = (c && Array.isArray(c.chosenFeats) && c.chosenFeats.includes('Наблюдатель')) ? 5 : 0;
        return 10 + bon + obs;
    }

    function CAN_PLAYER_INTERACT() {
        if (typeof IS_ROOM_PAUSED === 'function' && IS_ROOM_PAUSED()) {
            showMessage('⏸️ Игра на паузе', 'Взаимодействие с картой и лавкой недоступно во время паузы.');
            return false;
        }
        if (!IS_GM() && typeof IS_HERO_INACTIVE_IN_ROOM === 'function' && IS_HERO_INACTIVE_IN_ROOM(PI)) {
            showMessage('🟠 Вы в статусе Офф', 'Сначала нажмите «🟢 Вернуться в игру».');
            return false;
        }
        return true;
    }

    function APPLY_SCENE_DATA_TO_MAP(sceneObj, keepParty = true) {
        if (!sceneObj || !sceneObj.mapData) return false;
        const curSt = GET_MAP_STATE();
        const raw = JSON.parse(JSON.stringify(sceneObj.mapData));
        if (raw.img === undefined && raw.bg !== undefined) raw.img = raw.bg;
        if (raw.revealedAreas === undefined && Array.isArray(raw.fogZones)) raw.revealedAreas = raw.fogZones;
        if (raw.fog === undefined) raw.fog = (raw.fogMode && raw.fogMode !== 'none');
        const nextSt = Object.assign({}, curSt, raw);

        if (keepParty) {
            const curPlayers = (curSt.tokens || []).filter(t => t.isPlayer);
            const sceneEnemies = (nextSt.tokens || []).filter(t => !t.isPlayer);
            const scenePlayers = (nextSt.tokens || []).filter(t => t.isPlayer);
            const merged = curPlayers.map(cp => {
                const sp = scenePlayers.find(x => x.charIdx === cp.charIdx);
                return sp ? Object.assign({}, cp, { x: sp.x, y: sp.y }) : cp;
            });
            nextSt.tokens = merged.concat(sceneEnemies);
        }
        if (nextSt.turnOrder) nextSt.turnOrder.active = false;
        SAVE_MAP_STATE(nextSt);
        RENDER_MAP_AREA();
        return true;
    }

    // ================================================================
    // 3. ИНТЕРАКТИВНЫЕ ЗНАЧКИ НА КАРТЕ (6 ТИПОВ + РЕДАКТОР + ПКМ-МЕНЮ)
    // ================================================================
    const PIN_TYPES = [
        { id: 'chest',  icon: '💰', label: 'Сундук / Тайник', color: '#eab308' },
        { id: 'trap',   icon: '⚠️', label: 'Ловушка',         color: '#ef4444' },
        { id: 'door',   icon: '🚪', label: 'Дверь / Замок',   color: '#a855f7' },
        { id: 'portal', icon: '🌀', label: 'Переход сцены',   color: '#38bdf8' },
        { id: 'shrine', icon: '⛲', label: 'Источник / Алтарь', color: '#22c55e' },
        { id: 'note',   icon: '📜', label: 'Записка / Улика', color: '#d2b278' },
        { id: 'shop',   icon: '🏪', label: 'Лавка торговца',  color: '#f59e0b' }
    ];

    window._wsPinDraft = null;
    window._wsPinEditIdx = -1;
    window._wsPinCoords = { x: 50, y: 50 };
    window._wsPinActiveBanner = '';

    function MAKE_DEFAULT_PIN_DRAFT(type = 'chest') {
        const meta = PIN_TYPES.find(t => t.id === type) || PIN_TYPES[0];
        const base = {
            pinType: type,
            icon: meta.icon,
            color: meta.color,
            label: meta.label,
            actionText: '',
            hidden: type === 'trap',
            oneTime: type === 'chest' || type === 'trap' || type === 'shrine',
            perPlayer: false,
            // Сундук / Дверь
            locked: type === 'door',
            lockDC: 14,
            forceDC: 16,
            keyItem: '',
            lootItems: type === 'chest' ? [{ name: 'Зелье лечения', qty: 1 }] : [],
            goldReward: type === 'chest' ? 25 : 0,
            // Ловушка
            spotDC: 13,
            disarmDC: 13,
            saveStat: 'Ловкость',
            saveDC: 13,
            trapDmg: '2к6',
            trapHalfOnSave: true,
            trapCond: '',
            // Переход
            targetSceneId: '',
            allowPlayerTravel: true,
            // Алтарь / Источник
            shrineEffect: 'heal', // 'heal' | 'tempHp' | 'cleanse' | 'slot1' | 'insp'
            shrineFormula: '2к4+2',
            // Записка с секретом
            secretSkill: 'Расследование',
            secretDC: 13,
            secretText: ''
        };
        if (type === 'chest') base.actionText = 'Тяжёлый окованный сундук, слегка присыпанный пылью.';
        else if (type === 'trap') base.actionText = 'Скрытая нажимная плита: при срабатывании из стен вылетают отравленные дротики!';
        else if (type === 'door') base.actionText = 'Массивная дубовая дверь с тяжёлым железным замком.';
        else if (type === 'portal') base.actionText = 'Проход ведёт в следующую локацию.';
        else if (type === 'shrine') base.actionText = 'Чистый источник мягко светится, наполняя путников силами.';
        else if (type === 'note') base.actionText = 'На старом пергаменте неровным почерком оставлена запись...';
        else if (type === 'shop') base.actionText = 'Здесь можно пополнить запасы, купить снаряжение или продать трофеи.';
        return base;
    }

    function CAPTURE_PIN_DRAFT_FROM_DOM() {
        const d = window._wsPinDraft;
        if (!d) return;
        const val = id => document.getElementById(id)?.value;
        const chk = id => !!document.getElementById(id)?.checked;
        if (val('wsp-icon') !== undefined) d.icon = val('wsp-icon').trim() || '📍';
        if (val('wsp-label') !== undefined) d.label = val('wsp-label').trim() || 'Объект';
        if (val('wsp-color') !== undefined) d.color = val('wsp-color') || '#d2b278';
        if (val('wsp-text') !== undefined) d.actionText = val('wsp-text').trim();
        if (document.getElementById('wsp-hidden')) d.hidden = chk('wsp-hidden');
        if (document.getElementById('wsp-onetime')) d.oneTime = chk('wsp-onetime');
        if (document.getElementById('wsp-perplayer')) d.perPlayer = chk('wsp-perplayer');

        if (d.pinType === 'chest' || d.pinType === 'door') {
            if (document.getElementById('wsp-locked')) d.locked = chk('wsp-locked');
            if (val('wsp-lockdc') !== undefined) d.lockDC = Math.max(5, parseInt(val('wsp-lockdc'), 10) || 14);
            if (val('wsp-forcedc') !== undefined) d.forceDC = Math.max(5, parseInt(val('wsp-forcedc'), 10) || 16);
            if (val('wsp-key') !== undefined) d.keyItem = val('wsp-key').trim();
        }
        if (d.pinType === 'chest') {
            if (val('wsp-gold') !== undefined) d.goldReward = Math.max(0, parseInt(val('wsp-gold'), 10) || 0);
        }
        if (d.pinType === 'trap') {
            if (val('wsp-spotdc') !== undefined) d.spotDC = Math.max(5, parseInt(val('wsp-spotdc'), 10) || 13);
            if (val('wsp-disarmdc') !== undefined) d.disarmDC = Math.max(5, parseInt(val('wsp-disarmdc'), 10) || 13);
            if (val('wsp-savestat') !== undefined) d.saveStat = val('wsp-savestat');
            if (val('wsp-savedc') !== undefined) d.saveDC = Math.max(5, parseInt(val('wsp-savedc'), 10) || 13);
            if (val('wsp-trapdmg') !== undefined) d.trapDmg = val('wsp-trapdmg').trim() || '2к6';
            if (document.getElementById('wsp-halfsave')) d.trapHalfOnSave = chk('wsp-halfsave');
            if (val('wsp-trapcond') !== undefined) d.trapCond = val('wsp-trapcond');
        }
        if (d.pinType === 'portal' || d.pinType === 'door') {
            if (val('wsp-scene') !== undefined) d.targetSceneId = val('wsp-scene');
            if (document.getElementById('wsp-pltravel')) d.allowPlayerTravel = chk('wsp-pltravel');
        }
        if (d.pinType === 'shrine') {
            if (val('wsp-sheff') !== undefined) d.shrineEffect = val('wsp-sheff');
            if (val('wsp-shform') !== undefined) d.shrineFormula = val('wsp-shform').trim() || '2к4+2';
        }
        if (d.pinType === 'note') {
            if (val('wsp-secskill') !== undefined) d.secretSkill = val('wsp-secskill');
            if (val('wsp-secdc') !== undefined) d.secretDC = Math.max(5, parseInt(val('wsp-secdc'), 10) || 13);
            if (val('wsp-sectext') !== undefined) d.secretText = val('wsp-sectext').trim();
        }
    }

    window.WS_PIN_TOGGLE_LOCKED = function(checked) {
        CAPTURE_PIN_DRAFT_FROM_DOM();
        if (window._wsPinDraft) window._wsPinDraft.locked = !!checked;
        RENDER_PIN_CREATOR_MODAL();
    };

    window.WS_PIN_SET_TYPE = function(typeId) {
        const prevHidden = window._wsPinDraft ? window._wsPinDraft.hidden : false;
        window._wsPinDraft = MAKE_DEFAULT_PIN_DRAFT(typeId);
        if (typeId !== 'trap') window._wsPinDraft.hidden = prevHidden && false;
        RENDER_PIN_CREATOR_MODAL();
    };

    window.WS_PIN_ADD_LOOT = function() {
        CAPTURE_PIN_DRAFT_FROM_DOM();
        const name = (document.getElementById('wsp-new-loot-name')?.value || '').trim();
        const qty = Math.max(1, parseInt(document.getElementById('wsp-new-loot-qty')?.value, 10) || 1);
        if (!name || !window._wsPinDraft) return;
        if (!Array.isArray(window._wsPinDraft.lootItems)) window._wsPinDraft.lootItems = [];
        const ex = window._wsPinDraft.lootItems.find(x => NORM(x.name) === NORM(name));
        if (ex) ex.qty += qty;
        else window._wsPinDraft.lootItems.push({ name, qty });
        RENDER_PIN_CREATOR_MODAL();
    };

    window.WS_PIN_REMOVE_LOOT = function(idx) {
        CAPTURE_PIN_DRAFT_FROM_DOM();
        if (window._wsPinDraft && Array.isArray(window._wsPinDraft.lootItems)) {
            window._wsPinDraft.lootItems.splice(idx, 1);
        }
        RENDER_PIN_CREATOR_MODAL();
    };

    window.WS_PIN_SAVE = function() {
        CAPTURE_PIN_DRAFT_FROM_DOM();
        const d = window._wsPinDraft;
        if (!d) return;

        const st = GET_MAP_STATE();
        if (!st.pins) st.pins = [];

        const pinObj = Object.assign({
            id: Date.now(),
            x: window._wsPinCoords.x,
            y: window._wsPinCoords.y,
            used: false,
            unlocked: !d.locked,
            disarmed: false,
            usedBy: [],
            secretFoundBy: []
        }, JSON.parse(JSON.stringify(d)));

        if (window._wsPinEditIdx >= 0 && st.pins[window._wsPinEditIdx]) {
            const old = st.pins[window._wsPinEditIdx];
            pinObj.id = old.id || pinObj.id;
            pinObj.x = old.x;
            pinObj.y = old.y;
            pinObj.unlocked = !pinObj.locked;
            st.pins[window._wsPinEditIdx] = pinObj;
        } else {
            st.pins.push(pinObj);
        }

        SAVE_MAP_STATE(st);
        CM('gm-tool-modal');
        RENDER_MAP_AREA();
    };

    function RENDER_PIN_CREATOR_MODAL() {
        ENSURE_WS_CSS();
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '880px';

        const d = window._wsPinDraft || MAKE_DEFAULT_PIN_DRAFT('chest');
        const rc = CUR_ROOM();
        const scenes = (window._roomScenesCache && rc && Array.isArray(window._roomScenesCache[rc])) ? window._roomScenesCache[rc] : [];
        const sceneOpts = `<option value="">— Не привязано к сцене —</option>` +
            scenes.map(sc => `<option value="${ESC(sc.id)}" ${d.targetSceneId === sc.id ? 'selected' : ''}>🗺️ ${ESC(sc.name)}</option>`).join('');

        let datalistOptions = '';
        if (gameData.items && gameData.items.catalog) {
            gameData.items.catalog.forEach(item => { datalistOptions += `<option value="${ESC(item.name)}"></option>`; });
        }

        const typePills = PIN_TYPES.map(t => `
            <button data-custom-bg="1" class="ws-soft-btn ${d.pinType === t.id ? 'is-active' : ''}"
                onclick="WS_PIN_SET_TYPE('${t.id}')">${t.icon} ${t.label}</button>`).join('');

        let mechHTML = '';
        if (d.pinType === 'chest') {
            const lootRows = (d.lootItems || []).map((li, i) => `
                <span style="display:inline-flex; align-items:center; gap:6px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border-strong,#695c4c); padding:3px 8px; border-radius:6px; font-size:0.8rem;">
                    📦 ${ESC(li.name)} ×${li.qty} <b style="cursor:pointer; color:#f2a3a3;" onclick="WS_PIN_REMOVE_LOOT(${i})">✕</b>
                </span>`).join('') || '<small style="color:var(--ui-muted,#888);">Предметов пока нет</small>';

            mechHTML = `
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.86rem;">
                        <input type="checkbox" id="wsp-locked" ${d.locked ? 'checked' : ''} onchange="WS_PIN_TOGGLE_LOCKED(this.checked)">
                        <span>🔒 Заперт на замок</span>
                    </label>
                    ${d.locked ? `
                        <span style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Сл взлома:</span>
                        <input type="number" id="wsp-lockdc" value="${d.lockDC}" min="5" max="30" style="width:62px; padding:5px;">
                        <span style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Сл Силой:</span>
                        <input type="number" id="wsp-forcedc" value="${d.forceDC}" min="5" max="30" style="width:62px; padding:5px;">
                    ` : ''}
                </div>
                ${d.locked ? `<div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🔑 Ключ (если есть предмет — откроет без броска):</label><input type="text" id="wsp-key" value="${ESC(d.keyItem)}" placeholder="Напр.: Старый медный ключ" style="width:100%; padding:6px 9px; margin-top:3px;"></div>` : ''}
                <div>
                    <label style="font-size:0.82rem; color:var(--ui-accent,#d2b278); font-weight:600;">🪙 Золото внутри (зм):</label>
                    <input type="number" id="wsp-gold" value="${d.goldReward || 0}" min="0" style="width:110px; padding:6px 8px; margin-left:8px;">
                </div>
                <div>
                    <div style="font-size:0.82rem; color:var(--ui-accent,#d2b278); font-weight:600; margin-bottom:5px;">🎁 Предметы внутри сундука:</div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:7px;">${lootRows}</div>
                    <div style="display:flex; gap:6px;">
                        <input type="text" id="wsp-new-loot-name" list="ws-pin-catalog" placeholder="Предмет из базы или свой..." style="flex:1; padding:6px 9px;" onkeypress="if(event.key==='Enter'){ event.preventDefault(); WS_PIN_ADD_LOOT(); }">
                        <input type="number" id="wsp-new-loot-qty" value="1" min="1" style="width:62px; padding:6px;">
                        <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_PIN_ADD_LOOT()">+ Добавить</button>
                    </div>
                </div>`;
        } else if (d.pinType === 'trap') {
            const saves = ['Ловкость', 'Телосложение', 'Сила', 'Мудрость', 'Интеллект', 'Харизма'];
            const conds = [
                { id: '', lbl: 'Без состояния' },
                { id: 'poisoned', lbl: '🧪 Отравлен' },
                { id: 'restrained', lbl: '🕸️ Опутан' },
                { id: 'prone', lbl: '⬇️ Сбит с ног' },
                { id: 'blinded', lbl: '🙈 Ослеплён' },
                { id: 'stunned', lbl: '💫 Оглушён' }
            ];
            mechHTML = `
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">👀 Сл обнаружения (Пасс. Воспр.):</label><input type="number" id="wsp-spotdc" value="${d.spotDC}" min="5" max="30" style="width:100%; padding:6px; margin-top:3px;"></div>
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🔧 Сл обезвреживания (Ловк. рук):</label><input type="number" id="wsp-disarmdc" value="${d.disarmDC}" min="5" max="30" style="width:100%; padding:6px; margin-top:3px;"></div>
                </div>
                <div style="display:grid; grid-template-columns:1.2fr 80px 1fr; gap:8px;">
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🛡️ Спасбросок:</label><select id="wsp-savestat" style="width:100%; padding:6px; margin-top:3px;">${saves.map(s => `<option value="${s}" ${d.saveStat === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Сл:</label><input type="number" id="wsp-savedc" value="${d.saveDC}" min="5" max="30" style="width:100%; padding:6px; margin-top:3px;"></div>
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🩸 Урон (кубы):</label><input type="text" id="wsp-trapdmg" value="${ESC(d.trapDmg)}" placeholder="2к6" style="width:100%; padding:6px; margin-top:3px;"></div>
                </div>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <select id="wsp-trapcond" style="flex:1; padding:6px;">${conds.map(c => `<option value="${c.id}" ${d.trapCond === c.id ? 'selected' : ''}>${c.lbl}</option>`).join('')}</select>
                    <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="wsp-halfsave" ${d.trapHalfOnSave ? 'checked' : ''}> Половина урона при успехе</label>
                </div>
                <label style="display:flex; align-items:center; gap:6px; font-size:0.82rem; cursor:pointer;"><input type="checkbox" id="wsp-onetime" ${d.oneTime ? 'checked' : ''}> Одноразовая (разряжается после срабатывания)</label>`;
        } else if (d.pinType === 'door') {
            mechHTML = `
                <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.88rem;">
                    <input type="checkbox" id="wsp-locked" ${d.locked ? 'checked' : ''}> <b>🔒 Дверь заперта</b>
                </label>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🔧 Сл взлома (Ловк. рук):</label><input type="number" id="wsp-lockdc" value="${d.lockDC}" min="5" max="30" style="width:100%; padding:6px; margin-top:3px;"></div>
                    <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">💪 Сл выбить (Атлетика):</label><input type="number" id="wsp-forcedc" value="${d.forceDC}" min="5" max="30" style="width:100%; padding:6px; margin-top:3px;"></div>
                </div>
                <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🔑 Ключ (необязательно):</label><input type="text" id="wsp-key" value="${ESC(d.keyItem)}" placeholder="Напр.: Ключ от подвала" style="width:100%; padding:6px 9px; margin-top:3px;"></div>
                <div><label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">🗺️ Переход в сохранённую сцену после открытия (необязательно):</label><select id="wsp-scene" style="width:100%; padding:6px; margin-top:3px;">${sceneOpts}</select></div>`;
        } else if (d.pinType === 'portal') {
            mechHTML = `
                <div>
                    <label style="font-size:0.84rem; color:var(--ui-accent,#d2b278); font-weight:600;">🗺️ Целевая сцена комнаты:</label>
                    <select id="wsp-scene" style="width:100%; padding:8px; margin-top:4px;">${sceneOpts}</select>
                    ${!scenes.length ? '<small style="color:#d99a4e; display:block; margin-top:4px;">Сохраните локации через «🗺️ Сцены комнаты» в Пульте Мастера — они появятся здесь.</small>' : ''}
                </div>
                <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-size:0.84rem;">
                    <input type="checkbox" id="wsp-pltravel" ${d.allowPlayerTravel ? 'checked' : ''}>
                    <span>Разрешить игрокам самостоятельно переходить в эту сцену по клику</span>
                </label>`;
        } else if (d.pinType === 'shrine') {
            mechHTML = `
                <div style="display:grid; grid-template-columns:1.3fr 1fr; gap:8px;">
                    <div>
                        <label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Эффект объекта:</label>
                        <select id="wsp-sheff" style="width:100%; padding:6px; margin-top:3px;">
                            <option value="heal" ${d.shrineEffect === 'heal' ? 'selected' : ''}>💚 Исцеление ХП</option>
                            <option value="tempHp" ${d.shrineEffect === 'tempHp' ? 'selected' : ''}>🛡️ Временные ХП</option>
                            <option value="cleanse" ${d.shrineEffect === 'cleanse' ? 'selected' : ''}>✨ Снять все дебаффы + 1к6 ХП</option>
                            <option value="slot1" ${d.shrineEffect === 'slot1' ? 'selected' : ''}>💎 Восстановить 1 ячейку 1-го круга</option>
                            <option value="insp" ${d.shrineEffect === 'insp' ? 'selected' : ''}>⭐ Даровать +1 Вдохновение</option>
                        </select>
                    </div>
                    <div>
                        <label style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Формула (напр. 2к4+2):</label>
                        <input type="text" id="wsp-shform" value="${ESC(d.shrineFormula)}" style="width:100%; padding:6px; margin-top:3px;">
                    </div>
                </div>
                <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.83rem;">
                    <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="wsp-onetime" ${d.oneTime ? 'checked' : ''}> 1 раз на весь отряд</label>
                    <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="wsp-perplayer" ${d.perPlayer ? 'checked' : ''}> 1 раз на каждого героя</label>
                </div>`;
        } else if (d.pinType === 'note') {
            const skills = (gameData.allSkills || ['Расследование', 'История', 'Магия', 'Восприятие', 'Религия']);
            mechHTML = `
                <div style="font-size:0.82rem; color:var(--ui-accent,#d2b278); font-weight:600;">🔍 Скрытая деталь / улика (откроется при успешной проверке, необязательно):</div>
                <div style="display:grid; grid-template-columns:1.3fr 80px; gap:8px;">
                    <select id="wsp-secskill" style="padding:6px;">${skills.map(s => `<option value="${s}" ${d.secretSkill === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
                    <input type="number" id="wsp-secdc" value="${d.secretDC}" min="5" max="30" title="Сложность Сл" style="padding:6px;">
                </div>
                <textarea id="wsp-sectext" style="width:100%; min-height:66px; padding:7px 9px;" placeholder="Тайный текст, который увидит только тот, кто прошёл проверку...">${ESC(d.secretText || '')}</textarea>`;
        } else if (d.pinType === 'shop') {
            mechHTML = `<div style="font-size:0.86rem; color:var(--ui-muted,#aaa); line-height:1.45;">
                Клик игрока по этому значку сразу откроет <b>🏪 Лавку Торговца</b> этой комнаты (настраивается в Пульте Мастера).
            </div>`;
        }

        cont.innerHTML = `
            <div class="ws-wrap">
                <h2 style="margin-top:0;">${window._wsPinEditIdx >= 0 ? '✏️ Редактировать значок' : `📍 Новый значок на карте (${window._wsPinCoords.x}%, ${window._wsPinCoords.y}%)`}</h2>
                <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:12px;">${typePills}</div>
                <datalist id="ws-pin-catalog">${datalistOptions}</datalist>

                <div class="ws-grid-2" style="display:grid; grid-template-columns:1fr 1.15fr; gap:14px; align-items:start;">
                    <div class="ws-box" style="display:flex; flex-direction:column; gap:9px;">
                        <b style="color:var(--ui-accent,#d2b278);">Внешний вид и описание</b>
                        <div style="display:flex; gap:8px;">
                            <input type="text" id="wsp-icon" value="${ESC(d.icon)}" style="width:58px; padding:7px; font-size:1.2rem; text-align:center !important;">
                            <input type="text" id="wsp-label" value="${ESC(d.label)}" placeholder="Подпись на карте..." style="flex:1; padding:7px 9px; font-weight:600;">
                            <input type="color" id="wsp-color" value="${ESC(d.color || '#d2b278')}" style="width:40px; height:36px; padding:2px; background:transparent; border:1px solid #52483c; border-radius:7px; cursor:pointer;">
                        </div>
                        <textarea id="wsp-text" style="width:100%; min-height:92px; padding:8px 10px;" placeholder="Что увидят игроки при осмотре...">${ESC(d.actionText || '')}</textarea>
                        <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-size:0.84rem;">
                            <input type="checkbox" id="wsp-hidden" ${d.hidden ? 'checked' : ''}>
                            <span>👁️ <b>Скрыт от игроков</b> (виден только Мастеру${d.pinType === 'trap' ? ' или при высокой Пасс. Внимательности' : ''})</span>
                        </label>
                    </div>

                    <div class="ws-box" style="display:flex; flex-direction:column; gap:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">Механика и интерактив</b>
                        ${mechHTML}
                    </div>
                </div>

                <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:14px;">
                    <button class="btn-save" onclick="WS_PIN_SAVE()">${window._wsPinEditIdx >= 0 ? '💾 Сохранить значок' : '✅ Поставить на карту'}</button>
                    <button onclick="CM('gm-tool-modal')">Отмена</button>
                </div>
            </div>
        `;
    }
    window.RENDER_PIN_CREATOR_MODAL_PUB = RENDER_PIN_CREATOR_MODAL;

    window.OPEN_GM_CREATE_PIN_MODAL = function(xPct = 50, yPct = 50, editIdx = -1) {
        window._wsPinEditIdx = editIdx;
        window._wsPinCoords = { x: xPct, y: yPct };
        if (editIdx >= 0) {
            const st = GET_MAP_STATE();
            const existing = st.pins && st.pins[editIdx];
            if (existing) {
                const pType = existing.pinType || (existing.hpEffect < 0 ? 'trap' : (existing.itemReward || existing.goldReward ? 'chest' : 'note'));
                window._wsPinDraft = Object.assign(MAKE_DEFAULT_PIN_DRAFT(pType), JSON.parse(JSON.stringify(existing)));
                if (existing.itemReward && (!window._wsPinDraft.lootItems || !window._wsPinDraft.lootItems.length)) {
                    window._wsPinDraft.lootItems = [{ name: existing.itemReward, qty: 1 }];
                }
            }
        } else {
            window._wsPinDraft = MAKE_DEFAULT_PIN_DRAFT('chest');
        }
        RENDER_PIN_CREATOR_MODAL();
        OM('gm-tool-modal');
    };

    // --- ИНТЕРАКТИВНЫЕ ОКНА ПРИ КЛИКЕ НА ЗНАЧОК ---
    function SHOW_PIN_MODAL(pinIdx) {
        ENSURE_WS_CSS();
        const st = GET_MAP_STATE();
        const pin = st.pins && st.pins[pinIdx];
        if (!pin) return;
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '590px';

        const cs = GC();
        const c = cs[PI];
        const isGM = IS_GM();
        const pType = pin.pinType || 'legacy';

        const gmQuickBar = isGM ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:12px; padding-top:10px; border-top:1px dashed var(--ui-border,#3e372f);">
                <button data-custom-bg="1" class="ws-soft-btn" onclick="OPEN_GM_CREATE_PIN_MODAL(${pin.x}, ${pin.y}, ${pinIdx})">✏️ Редактировать</button>
                <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_TOGGLE_PIN_HIDDEN(${pinIdx}); SHOW_PIN_MODAL_PUB(${pinIdx});">${pin.hidden ? '👁️ Показать игрокам' : '🙈 Скрыть от игроков'}</button>
                <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_RESET_PIN(${pinIdx}); SHOW_PIN_MODAL_PUB(${pinIdx});">🔄 Сбросить объект</button>
                <button class="btn-small btn-danger" style="margin-left:auto;" onclick="GM_DELETE_MAP_PIN(${pinIdx}); CM('gm-tool-modal');">🗑️ Удалить</button>
            </div>` : '';

        let body = '';

        // 1. СУНДУК / ТАЙНИК
        if (pType === 'chest') {
            const isLocked = !!(pin.locked && !pin.unlocked);
            const hasKey = !!(c && pin.keyItem && HAS_ITEM_IN_BAG(c, pin.keyItem));
            const itemsLeft = Array.isArray(pin.lootItems) ? pin.lootItems : [];
            const goldLeft = parseInt(pin.goldReward, 10) || 0;
            const isEmpty = !isLocked && itemsLeft.length === 0 && goldLeft <= 0;

            if (isLocked) {
                body = `
                    <div class="ws-box" style="margin-bottom:10px;">${ESC(pin.actionText || 'Сундук крепко заперт.')}</div>
                    <div style="display:flex; flex-direction:column; gap:7px;">
                        ${hasKey ? `<button class="btn-save" onclick="WS_ACT_UNLOCK(${pinIdx}, 'key')">🔑 Открыть ключом «${ESC(pin.keyItem)}»</button>` : ''}
                        <button class="btn-cast" onclick="WS_ACT_UNLOCK(${pinIdx}, 'pick')">🔧 Взломать замок (Ловкость рук, Сл ${pin.lockDC || 14})</button>
                        <button data-custom-bg="1" class="ws-soft-btn" style="padding:9px !important;" onclick="WS_ACT_UNLOCK(${pinIdx}, 'force')">💪 Взломать силой (Атлетика, Сл ${pin.forceDC || 16})</button>
                    </div>`;
            } else if (isEmpty) {
                body = `<div class="ws-box" style="text-align:center; color:var(--ui-muted,#888); padding:18px;">📭 Сундук уже пуст — всё содержимое забрано.</div>`;
            } else {
                const rows = [];
                if (goldLeft > 0) {
                    rows.push(`
                        <div class="ws-item-row">
                            <span>🪙 <b>Золото: ${goldLeft} зм</b></span>
                            ${!isGM ? `<button class="btn-small btn-save" onclick="WS_TAKE_CHEST_GOLD(${pinIdx})">Забрать</button>` : ''}
                        </div>`);
                }
                itemsLeft.forEach((li, lIdx) => {
                    rows.push(`
                        <div class="ws-item-row">
                            <span>📦 <b>${ESC(li.name)}</b> <small style="color:var(--ui-muted,#aaa);">×${li.qty || 1}</small></span>
                            ${!isGM ? `<button class="btn-small btn-save" onclick="WS_TAKE_CHEST_ITEM(${pinIdx}, ${lIdx})">В рюкзак</button>` : ''}
                        </div>`);
                });
                body = `
                    <div class="ws-box" style="margin-bottom:10px;">${ESC(pin.actionText || 'Сундук открыт!')}</div>
                    ${rows.join('')}
                    ${!isGM ? `<button class="btn-save" style="width:100%; padding:10px; margin-top:4px;" onclick="WS_TAKE_ALL_CHEST(${pinIdx})">🎒 Забрать всё в рюкзак</button>` : ''}`;
            }
        }
        // 2. ЛОВУШКА
        else if (pType === 'trap') {
            if (pin.disarmed) {
                body = `<div class="ws-box" style="border-color:#4d7c58; color:#9be5a8;">✅ <b>Ловушка обезврежена</b> и больше не представляет опасности.</div>`;
            } else if (pin.oneTime && pin.used) {
                body = `<div class="ws-box" style="color:var(--ui-muted,#888);">⚙️ Механизм ловушки уже сработал и разряжен.</div>`;
            } else {
                body = `
                    <div class="ws-box" style="margin-bottom:10px;">
                        ${ESC(pin.actionText)}<br>
                        <small style="color:var(--ui-muted,#aaa); display:block; margin-top:6px;">
                            Спасбросок: <b>${ESC(pin.saveStat || 'Ловкость')} Сл ${pin.saveDC || 13}</b> • Урон: <b>${ESC(pin.trapDmg || '2к6')}</b>${pin.trapCond ? ` • Эффект: <b>${ESC(pin.trapCond)}</b>` : ''}
                        </small>
                    </div>
                    ${!isGM ? `
                        <div style="display:flex; gap:8px; flex-wrap:wrap;">
                            <button class="btn-save" style="flex:1;" onclick="WS_ACT_DISARM_TRAP(${pinIdx})">🔧 Обезвредить (Сл ${pin.disarmDC || 13})</button>
                            <button class="btn-danger" style="flex:1;" onclick="WS_ACT_TRIGGER_TRAP(${pinIdx})">💥 Сработала! (Спасбросок)</button>
                        </div>` : ''}`;
            }
        }
        // 3. ДВЕРЬ / ПРОХОД
        else if (pType === 'door') {
            const isLocked = !!(pin.locked && !pin.unlocked);
            const hasKey = !!(c && pin.keyItem && HAS_ITEM_IN_BAG(c, pin.keyItem));
            const targetSc = pin.targetSceneId && CUR_ROOM() && window._roomScenesCache?.[CUR_ROOM()]?.find(s => s.id === pin.targetSceneId);

            if (isLocked) {
                body = `
                    <div class="ws-box" style="margin-bottom:10px;">🔒 ${ESC(pin.actionText || 'Дверь заперта.')}</div>
                    <div style="display:flex; flex-direction:column; gap:7px;">
                        ${hasKey ? `<button class="btn-save" onclick="WS_ACT_UNLOCK(${pinIdx}, 'key')">🔑 Отпереть ключом «${ESC(pin.keyItem)}»</button>` : ''}
                        <button class="btn-cast" onclick="WS_ACT_UNLOCK(${pinIdx}, 'pick')">🔧 Взломать замок (Ловкость рук, Сл ${pin.lockDC || 14})</button>
                        <button data-custom-bg="1" class="ws-soft-btn" style="padding:9px !important;" onclick="WS_ACT_UNLOCK(${pinIdx}, 'force')">💪 Выбить дверь (Атлетика, Сл ${pin.forceDC || 16})</button>
                    </div>`;
            } else {
                body = `
                    <div class="ws-box" style="border-color:#4d7c58; margin-bottom:10px;">🔓 <b>Проход открыт!</b> ${ESC(pin.actionText || '')}</div>
                    ${targetSc ? `<button class="btn-save" style="width:100%; padding:10px;" onclick="WS_ACT_PORTAL(${pinIdx})">🚪 Пройти в «${ESC(targetSc.name)}» ➡️</button>` : ''}`;
            }
        }
        // 4. ПЕРЕХОД МЕЖДУ СЦЕНАМИ
        else if (pType === 'portal') {
            const targetSc = pin.targetSceneId && CUR_ROOM() && window._roomScenesCache?.[CUR_ROOM()]?.find(s => s.id === pin.targetSceneId);
            body = `
                <div class="ws-box" style="margin-bottom:12px;">${ESC(pin.actionText || 'Переход в другую локацию.')}</div>
                ${targetSc
                    ? `<button class="btn-save" style="width:100%; padding:11px;" onclick="WS_ACT_PORTAL(${pinIdx})">
                        ${isGM || pin.allowPlayerTravel ? `🌀 Перейти в «${ESC(targetSc.name)}»` : `📣 Попросить Мастера перейти в «${ESC(targetSc.name)}»`}
                       </button>`
                    : `<div style="color:var(--ui-muted,#888); font-size:0.86rem;">Сцена для перехода ещё не привязана Мастером.</div>`}`;
        }
        // 5. ИСТОЧНИК / АЛТАРЬ
        else if (pType === 'shrine') {
            const myId = c?.id || ('idx_' + PI);
            const already = (pin.oneTime && pin.used) || (pin.perPlayer && Array.isArray(pin.usedBy) && pin.usedBy.includes(myId));
            const effLabels = {
                heal: `💚 Восстановить ${pin.shrineFormula || '2к4+2'} ХП`,
                tempHp: `🛡️ Получить ${pin.shrineFormula || '10'} временных ХП`,
                cleanse: '✨ Снять все дебаффы и +1к6 ХП',
                slot1: '💎 Восстановить 1 ячейку 1-го круга',
                insp: '⭐ Получить +1 Вдохновение'
            };
            body = `
                <div class="ws-box" style="margin-bottom:10px;">${ESC(pin.actionText || 'Особый объект силы.')}</div>
                ${already
                    ? `<div style="color:var(--ui-muted,#888); text-align:center; padding:8px;">Сила этого места уже исчерпана для вас.</div>`
                    : (!isGM ? `<button class="btn-save" style="width:100%; padding:10px;" onclick="WS_ACT_SHRINE(${pinIdx})">${effLabels[pin.shrineEffect] || '✨ Активировать'}</button>` : '')}`;
        }
        // 6. ЗАПИСКА / УЛИКА
        else if (pType === 'note') {
            const myId = c?.id || ('idx_' + PI);
            const foundSecret = isGM || (Array.isArray(pin.secretFoundBy) && pin.secretFoundBy.includes(myId));
            body = `
                <div class="ws-box" style="font-family:Georgia, serif; font-size:0.98rem; line-height:1.55; white-space:pre-wrap; margin-bottom:10px;">${ESC(pin.actionText || 'Пусто...')}</div>
                ${pin.secretText ? (foundSecret
                    ? `<div class="ws-box" style="border-color:var(--ui-accent,#d2b278); margin-bottom:10px;"><b style="color:var(--ui-accent,#d2b278);">🔍 Тайная деталь:</b><div style="margin-top:4px; white-space:pre-wrap;">${ESC(pin.secretText)}</div></div>`
                    : `<button class="btn-cast" style="width:100%; margin-bottom:10px;" onclick="WS_ACT_INSPECT_NOTE(${pinIdx})">🔍 Внимательно изучить (${ESC(pin.secretSkill || 'Расследование')}, Сл ${pin.secretDC || 13})</button>`) : ''}
                ${!isGM ? `<button data-custom-bg="1" class="ws-soft-btn" onclick="WS_SAVE_NOTE_TO_BOOK(${pinIdx})">📓 Сохранить в «Улики» своего блокнота</button>` : ''}`;
        }

        cont.innerHTML = `
            <div class="ws-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px; margin-bottom:12px;">
                    <h2 style="margin:0; border:none; padding:0;">${ESC(pin.icon || '📍')} ${ESC(pin.label)}</h2>
                    <button class="btn-small" onclick="CM('gm-tool-modal')">✕</button>
                </div>
                ${window._wsPinActiveBanner || ''}
                ${body}
                ${gmQuickBar}
            </div>`;
        OM('gm-tool-modal');
    }
    window.SHOW_PIN_MODAL_PUB = SHOW_PIN_MODAL;

    // --- ОБРАБОТЧИКИ ДЕЙСТВИЙ СО ЗНАЧКАМИ (НА WINDOW) ---
    window.WS_ACT_UNLOCK = function(pinIdx, method) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c) return;

        if (method === 'key') {
            if (!pin.keyItem || !HAS_ITEM_IN_BAG(c, pin.keyItem)) return;
            pin.unlocked = true;
            if (pin.pinType === 'door') pin.icon = '🔓';
            SAVE_MAP_STATE(st);
            window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">🔑 Замок открыт ключом «<b>${ESC(pin.keyItem)}</b>»!</div>`;
            LOG_COMBAT_TO_CHAT(`🔑 открывает «${pin.label}» ключом «${pin.keyItem}»!`);
            RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
            return;
        }

        const isForce = method === 'force';
        const dc = isForce ? (pin.forceDC || 16) : (pin.lockDC || 14);
        const skill = isForce ? 'Атлетика' : 'Ловкость рук';
        const roll = ROLL_SKILL_OR_SAVE(c, skill, !isForce);
        if (roll.usedInsp) { SC(cs); RMC(); }
        const ok = (roll.d20 === 20) || (roll.d20 !== 1 && roll.total >= dc);

        if (ok) {
            pin.unlocked = true;
            if (pin.pinType === 'door') pin.icon = '🔓';
            SAVE_MAP_STATE(st);
            window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">✅ <b>Успех!</b> (${skill}: ${roll.d20}${MS(roll.bonus)} = <b>${roll.total}</b> против Сл ${dc}${roll.note ? ' • ' + roll.note : ''}) — замок открыт!</div>`;
            LOG_COMBAT_TO_CHAT(`🔓 успешно открывает «${pin.label}» (${skill}: ${roll.total} vs Сл ${dc})!`);
        } else {
            window._wsPinActiveBanner = `<div style="background:#331a1a; border-left:4px solid #d66565; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">❌ <b>Не поддаётся!</b> (${skill}: ${roll.d20}${MS(roll.bonus)} = <b>${roll.total}</b> против Сл ${dc}${roll.note ? ' • ' + roll.note : ''})</div>`;
            LOG_COMBAT_TO_CHAT(`🔒 не смог открыть «${pin.label}» (${skill}: ${roll.total} vs Сл ${dc}).`);
        }
        RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_TAKE_CHEST_GOLD = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        const gold = parseInt(pin?.goldReward, 10) || 0;
        if (!pin || !c || gold <= 0 || (pin.locked && !pin.unlocked)) return;

        SET_MONEY_FROM_CP(c, TOTAL_CP(c) + gold * 100);
        pin.goldReward = 0;
        if (!pin.lootItems?.length) pin.used = true;
        SC(cs); SAVE_MAP_STATE(st); RMC();
        window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:7px 10px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">🪙 Забрано <b>+${gold} зм</b>!</div>`;
        LOG_COMBAT_TO_CHAT(`🪙 забирает ${gold} зм из «${pin.label}».`);
        RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_TAKE_CHEST_ITEM = function(pinIdx, lIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        const li = pin?.lootItems?.[lIdx];
        if (!pin || !c || !li || (pin.locked && !pin.unlocked)) return;

        GIVE_ITEM_TO_CHAR(c, li.name, li.qty || 1, 'Найдено: ' + pin.label);
        pin.lootItems.splice(lIdx, 1);
        if (!pin.lootItems.length && !(pin.goldReward > 0)) pin.used = true;
        SC(cs); SAVE_MAP_STATE(st); RMC();
        window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:7px 10px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">📦 Получено в рюкзак: <b>${ESC(li.name)} ×${li.qty || 1}</b>!</div>`;
        LOG_COMBAT_TO_CHAT(`📦 забирает «${li.name} ×${li.qty || 1}» из «${pin.label}».`);
        RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_TAKE_ALL_CHEST = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c || (pin.locked && !pin.unlocked)) return;
        const parts = [];
        const gold = parseInt(pin.goldReward, 10) || 0;
        if (gold > 0) { SET_MONEY_FROM_CP(c, TOTAL_CP(c) + gold * 100); parts.push(`${gold} зм`); pin.goldReward = 0; }
        (pin.lootItems || []).forEach(li => {
            GIVE_ITEM_TO_CHAR(c, li.name, li.qty || 1, 'Найдено: ' + pin.label);
            parts.push(`${li.name} ×${li.qty || 1}`);
        });
        pin.lootItems = [];
        pin.used = true;
        SC(cs); SAVE_MAP_STATE(st); RMC();
        window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:7px 10px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">🎒 Забрано всё: <b>${ESC(parts.join(', '))}</b>!</div>`;
        LOG_COMBAT_TO_CHAT(`🎒 забирает содержимое «${pin.label}»: ${parts.join(', ')}.`);
        RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_ACT_DISARM_TRAP = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c || pin.disarmed) return;
        const dc = pin.disarmDC || 13;
        const roll = ROLL_SKILL_OR_SAVE(c, 'Ловкость рук', true);
        if (roll.usedInsp) { SC(cs); RMC(); }
        const ok = (roll.d20 === 20) || (roll.d20 !== 1 && roll.total >= dc);

        if (ok) {
            pin.disarmed = true;
            pin.hidden = false;
            SAVE_MAP_STATE(st);
            window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">🔧 <b>Обезврежено!</b> (${roll.d20}${MS(roll.bonus)} = <b>${roll.total}</b> против Сл ${dc})</div>`;
            LOG_COMBAT_TO_CHAT(`🔧 успешно обезвреживает ловушку «${pin.label}» (${roll.total} vs Сл ${dc})!`);
            RENDER_MAP_AREA(); SHOW_PIN_MODAL(pinIdx);
        } else if (roll.d20 === 1 || (dc - roll.total) >= 5) {
            LOG_COMBAT_TO_CHAT(`💥 проваливает обезвреживание «${pin.label}» (${roll.total} vs Сл ${dc}) — ловушка срабатывает!`);
            window.WS_ACT_TRIGGER_TRAP(pinIdx);
        } else {
            window._wsPinActiveBanner = `<div style="background:#332616; border-left:4px solid #d99a4e; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">⚠️ Не удалось обезвредить (${roll.total} против Сл ${dc}), но механизм не сработал.</div>`;
            LOG_COMBAT_TO_CHAT(`🔧 не смог обезвредить «${pin.label}» (${roll.total} vs Сл ${dc}).`);
            SHOW_PIN_MODAL(pinIdx);
        }
    };

    window.WS_ACT_TRIGGER_TRAP = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c || pin.disarmed || (pin.oneTime && pin.used)) return;

        pin.hidden = false;
        if (pin.oneTime) pin.used = true;

        const saveStat = pin.saveStat || 'Ловкость';
        const dc = pin.saveDC || 13;
        const roll = ROLL_SKILL_OR_SAVE(c, 'Спасбросок: ' + saveStat, false);
        const saved = (roll.d20 === 20) || (roll.d20 !== 1 && roll.total >= dc);

        const rawDmg = Math.max(1, window.ROLL(pin.trapDmg || '2к6'));
        const finalDmg = saved ? (pin.trapHalfOnSave ? Math.floor(rawDmg / 2) : 0) : rawDmg;

        if (finalDmg > 0) {
            if (typeof APPLY_DAMAGE_WITH_TEMP_HP === 'function') APPLY_DAMAGE_WITH_TEMP_HP(c, finalDmg);
            else c.hp = Math.max(0, (c.hp ?? 10) - finalDmg);
        }

        const myTok = (st.tokens || []).find(t => t.isPlayer && t.charIdx === PI);
        if (myTok) {
            myTok.hp = c.hp;
            if (!saved && pin.trapCond) {
                if (!Array.isArray(myTok.conditions)) myTok.conditions = [];
                if (!myTok.conditions.includes(pin.trapCond)) myTok.conditions.push(pin.trapCond);
            }
        }
        SC(cs); SAVE_MAP_STATE(st); RMC(); RENDER_MAP_AREA();

        const condTxt = (!saved && pin.trapCond) ? ` и накладывает состояние <b>${ESC(pin.trapCond)}</b>` : '';
        const txt = `💥 <b>Ловушка «${ESC(pin.label)}» сработала!</b><br>Спасбросок (${saveStat} Сл ${dc}): <b>${roll.d20}${MS(roll.bonus)} = ${roll.total}</b> — ${saved ? '<b style="color:#6cb878;">УСПЕХ</b>' : '<b style="color:#ef4444;">ПРОВАЛ</b>'}.<br>Получено урона: <b>${finalDmg} ХП</b>${condTxt} (осталось ${c.hp}/${c.maxHp} ХП).`;
        window._wsPinActiveBanner = `<div style="background:#331a1a; border-left:4px solid #ef4444; padding:9px 11px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">${txt}</div>`;
        LOG_COMBAT_TO_CHAT(txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
        SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_ACT_PORTAL = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const rc = CUR_ROOM();
        const sc = pin && pin.targetSceneId && window._roomScenesCache?.[rc]?.find(s => s.id === pin.targetSceneId);
        if (!pin || !sc || (pin.locked && !pin.unlocked)) return;

        if (IS_GM() || pin.allowPlayerTravel) {
            CM('gm-tool-modal');
            APPLY_SCENE_DATA_TO_MAP(sc, true);
            LOG_COMBAT_TO_CHAT(`🌀 Отряд переходит в локацию «${sc.name}»!`);
        } else {
            CM('gm-tool-modal');
            LOG_COMBAT_TO_CHAT(`🌀 подходит к переходу «${pin.label}» (ведёт в «${sc.name}») и ждёт перехода от Мастера.`);
            showMessage('🌀 Запрос отправлен', `Вы подошли к переходу в «<b>${ESC(sc.name)}</b>». Гейм-Мастер может переключить локацию в 1 клик.`);
        }
    };

    window.WS_ACT_SHRINE = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c) return;

        const myId = c.id || ('idx_' + PI);
        if ((pin.oneTime && pin.used) || (pin.perPlayer && (pin.usedBy || []).includes(myId))) return;

        let msg = '';
        if (pin.shrineEffect === 'heal') {
            const h = Math.max(1, window.ROLL(pin.shrineFormula || '2к4+2'));
            c.hp = Math.min(c.maxHp || 10, (c.hp ?? 0) + h);
            msg = `💚 Восстановлено <b>+${h} ХП</b> (${c.hp}/${c.maxHp}).`;
        } else if (pin.shrineEffect === 'tempHp') {
            const g = Math.max(1, window.ROLL(pin.shrineFormula || '10'));
            c.tempHP = Math.max(c.tempHP || 0, g);
            msg = `🛡️ Получено <b>+${g} временных ХП</b>!`;
        } else if (pin.shrineEffect === 'cleanse') {
            const myTok = (st.tokens || []).find(t => t.isPlayer && t.charIdx === PI);
            if (myTok) myTok.conditions = (myTok.conditions || []).filter(cd => ['conc', 'rage', 'dodge', 'invisible'].includes(cd));
            const h = Math.max(1, window.ROLL('1к6'));
            c.hp = Math.min(c.maxHp || 10, (c.hp ?? 0) + h);
            msg = `✨ Все негативные состояния сняты, восстановлено <b>+${h} ХП</b>!`;
        } else if (pin.shrineEffect === 'slot1') {
            if (!c.usedSpellSlots) c.usedSpellSlots = {};
            c.usedSpellSlots[1] = Math.max(0, (c.usedSpellSlots[1] || 0) - 1);
            msg = '💎 Восстановлена <b>1 ячейка заклинаний 1-го круга</b>!';
        } else if (pin.shrineEffect === 'insp') {
            const cur = (typeof GET_INSPIRATION_COUNT === 'function') ? GET_INSPIRATION_COUNT(c) : 0;
            c.inspiration = Math.max(cur, Math.min(5, cur + 1));
            msg = '⭐ Вы получили <b>+1 Вдохновение</b>!';
        }

        const myTok = (st.tokens || []).find(t => t.isPlayer && t.charIdx === PI);
        if (myTok) myTok.hp = c.hp;
        if (pin.oneTime) pin.used = true;
        if (pin.perPlayer) { if (!Array.isArray(pin.usedBy)) pin.usedBy = []; pin.usedBy.push(myId); }
        SC(cs); SAVE_MAP_STATE(st); RMC(); RENDER_MAP_AREA();

        window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.88rem;">${msg}</div>`;
        LOG_COMBAT_TO_CHAT(`${pin.icon} активирует «${pin.label}»: ${msg.replace(/<[^>]+>/g, '')}`);
        SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_ACT_INSPECT_NOTE = function(pinIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const cs = GC(), c = cs[PI];
        if (!pin || !c) return;
        const skill = pin.secretSkill || 'Расследование';
        const dc = pin.secretDC || 13;
        const roll = ROLL_SKILL_OR_SAVE(c, skill, false);
        if (roll.usedInsp) { SC(cs); RMC(); }
        const ok = (roll.d20 === 20) || (roll.d20 !== 1 && roll.total >= dc);

        if (ok) {
            if (!Array.isArray(pin.secretFoundBy)) pin.secretFoundBy = [];
            const myId = c.id || ('idx_' + PI);
            if (!pin.secretFoundBy.includes(myId)) pin.secretFoundBy.push(myId);
            SAVE_MAP_STATE(st);
            window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">🔍 <b>Успех!</b> (${skill}: ${roll.total} vs Сл ${dc}) — вы заметили скрытую деталь!</div>`;
            LOG_COMBAT_TO_CHAT(`🔍 находит скрытую улику в «${pin.label}» (${skill}: ${roll.total} vs Сл ${dc}).`);
        } else {
            window._wsPinActiveBanner = `<div style="background:#2b2017; border-left:4px solid #d99a4e; padding:8px 10px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">Ничего необычного не замечено (${skill}: ${roll.total} против Сл ${dc}).</div>`;
        }
        SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_SAVE_NOTE_TO_BOOK = function(pinIdx) {
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        const rc = CUR_ROOM(), c = GC()[PI];
        if (!pin || !rc || !c) return;
        const heroKey = String(c.id || ('idx_' + PI)).replace(/[^a-zA-Z0-9_-]/g, '_');
        const lsKey = `dnd_pnote_v1_${rc}_${heroKey}`;
        let obj = { general: '', npcs: '', clues: '' };
        try { obj = Object.assign(obj, JSON.parse(localStorage.getItem(lsKey) || '{}')); } catch (e) {}
        const myId = c.id || ('idx_' + PI);
        const sec = (pin.secretText && Array.isArray(pin.secretFoundBy) && pin.secretFoundBy.includes(myId)) ? `\n[Тайна]: ${pin.secretText}` : '';
        const entry = `\n• ${pin.label}: ${pin.actionText || ''}${sec}`;
        if (!obj.clues.includes(pin.label + ':')) {
            obj.clues = (obj.clues ? obj.clues + '\n' : '') + entry.trim();
            obj.updatedAt = Date.now();
            localStorage.setItem(lsKey, JSON.stringify(obj));
            if (window._playerNotesCache) window._playerNotesCache[lsKey] = obj;
        }
        window._wsPinActiveBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:7px 10px; border-radius:7px; margin-bottom:10px; font-size:0.85rem;">📓 Запись сохранена во вкладку «Улики» вашего блокнота!</div>`;
        SHOW_PIN_MODAL(pinIdx);
    };

    window.WS_GM_TOGGLE_PIN_HIDDEN = function(pinIdx) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        if (!pin) return;
        pin.hidden = !pin.hidden;
        SAVE_MAP_STATE(st);
        RENDER_MAP_AREA();
    };

    window.WS_GM_RESET_PIN = function(pinIdx) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        if (!pin) return;
        pin.used = false;
        pin.disarmed = false;
        pin.usedBy = [];
        pin.unlocked = !pin.locked;
        if (pin.pinType === 'door' && pin.locked) pin.icon = '🚪';
        SAVE_MAP_STATE(st);
        RENDER_MAP_AREA();
    };

    // Контекстное меню значка для Мастера по ПКМ
    function CLOSE_PIN_CTX_MENU() {
        const ex = document.getElementById('ws-pin-ctx-menu');
        if (ex) ex.remove();
    }
    document.addEventListener('click', CLOSE_PIN_CTX_MENU);

    window.WS_OPEN_GM_PIN_MENU = function(e, pinIdx) {
        if (!IS_GM()) return;
        e.preventDefault(); e.stopPropagation();
        CLOSE_PIN_CTX_MENU();
        ENSURE_WS_CSS();
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        if (!pin) return;

        const m = document.createElement('div');
        m.id = 'ws-pin-ctx-menu';
        m.className = 'ws-pin-ctx-menu';
        m.style.left = Math.min(window.innerWidth - 210, e.clientX) + 'px';
        m.style.top = Math.min(window.innerHeight - 190, e.clientY) + 'px';
        m.onclick = ev => ev.stopPropagation();
        m.innerHTML = `
            <div style="font-size:0.78rem; color:var(--ui-accent,#d2b278); font-weight:700; padding:4px 8px; border-bottom:1px solid var(--ui-border,#3e372f);">${ESC(pin.icon || '📍')} ${ESC(pin.label)}</div>
            <button onclick="document.getElementById('ws-pin-ctx-menu')?.remove(); window._wsPinActiveBanner=''; SHOW_PIN_MODAL_PUB(${pinIdx});">▶️ Открыть / Проверить</button>
            <button onclick="document.getElementById('ws-pin-ctx-menu')?.remove(); OPEN_GM_CREATE_PIN_MODAL(${pin.x}, ${pin.y}, ${pinIdx});">✏️ Редактировать</button>
            <button onclick="document.getElementById('ws-pin-ctx-menu')?.remove(); WS_GM_TOGGLE_PIN_HIDDEN(${pinIdx});">${pin.hidden ? '👁️ Показать игрокам' : '🙈 Скрыть от игроков'}</button>
            <button onclick="document.getElementById('ws-pin-ctx-menu')?.remove(); WS_GM_RESET_PIN(${pinIdx});">🔄 Сбросить состояние</button>
            <button class="is-danger" onclick="document.getElementById('ws-pin-ctx-menu')?.remove(); GM_DELETE_MAP_PIN(${pinIdx});">🗑️ Удалить с карты</button>
        `;
        document.body.appendChild(m);
    };

    // Перехватываем клик по значку на карте (с сохранением NPC-значков из vn_studio.js!)
    const _ORIG_PIN_INT_WS = window.INTERACT_WITH_MAP_PIN;
    window.INTERACT_WITH_MAP_PIN = function(pinIdx) {
        if (window._justFinishedDragTs && Date.now() - window._justFinishedDragTs < 250) return;
        const st = GET_MAP_STATE(), pin = st.pins && st.pins[pinIdx];
        if (!pin) return;
        if (pin.npcId && typeof _ORIG_PIN_INT_WS === 'function') return _ORIG_PIN_INT_WS(pinIdx);

        if (pin.pinType === 'shop') {
            if (IS_GM()) window.OPEN_GM_SHOP_MODAL();
            else {
                if (!CAN_PLAYER_INTERACT()) return;
                window.OPEN_PLAYER_SHOP_MODAL();
            }
            return;
        }
        if (pin.pinType) {
            if (!IS_GM() && !CAN_PLAYER_INTERACT()) return;
            window._wsPinActiveBanner = '';
            SHOW_PIN_MODAL(pinIdx);
            return;
        }
        if (typeof _ORIG_PIN_INT_WS === 'function') return _ORIG_PIN_INT_WS(pinIdx);
    };

    // Автообнаружение и автосрабатывание ловушек при движении фишки игрока!
    let _lastCheckedTokPos = '';
    function CHECK_PROXIMITY_TRAPS() {
        if (IS_GM()) return;
        const sess = (typeof GET_SESSION === 'function') ? GET_SESSION() : null;
        if (!sess || sess.role !== 'player') return;
        const st = GET_MAP_STATE();
        const myTok = (st.tokens || []).find(t => t.isPlayer && t.charIdx === PI);
        if (!myTok || !st.pins || !st.pins.length) return;

        const posKey = `${CUR_ROOM()}_${myTok.x}_${myTok.y}`;
        if (posKey === _lastCheckedTokPos) return;
        _lastCheckedTokPos = posKey;

        const c = GC()[PI];
        if (!c) return;
        const passPerc = GET_PASSIVE_PERCEPTION(c);

        for (let i = 0; i < st.pins.length; i++) {
            const p = st.pins[i];
            if (!p || p.pinType !== 'trap' || p.disarmed || (p.oneTime && p.used)) continue;
            const dist = Math.hypot((myTok.x - p.x), (myTok.y - p.y));
            if (p.hidden && dist <= 9 && passPerc >= (p.spotDC || 13)) {
                p.hidden = false;
                SAVE_MAP_STATE(st);
                RENDER_MAP_AREA();
                LOG_COMBAT_TO_CHAT(`👀 замечает скрытую ловушку «${p.label}» (Пассивная Внимательность ${passPerc} ≥ Сл ${p.spotDC || 13})!`);
                showMessage('👀 Обнаружена ловушка!', `Благодаря Пассивной Внимательности (<b>${passPerc}</b>) вы вовремя заметили: <b>${ESC(p.label)}</b>!<br><small>Нажмите на значок ловушки, чтобы попробовать обезвредить её.</small>`);
                return;
            }
            if (dist <= 3.6) {
                window._wsPinActiveBanner = '';
                window.WS_ACT_TRIGGER_TRAP(i);
                return;
            }
        }
    }

    // Визуальные индикаторы значков на карте + ПКМ-меню ГМ
    const _ORIG_RENDER_MAP_WS = window.RENDER_MAP_AREA;
    if (typeof _ORIG_RENDER_MAP_WS === 'function') {
        window.RENDER_MAP_AREA = function() {
            _ORIG_RENDER_MAP_WS();
            const st = GET_MAP_STATE();
            const isGM = IS_GM();
            (st.pins || []).forEach((pin, pIdx) => {
                const el = document.getElementById('map-pin-' + pIdx);
                if (!el) return;
                if (isGM) {
                    el.oncontextmenu = e => window.WS_OPEN_GM_PIN_MENU(e, pIdx);
                    el.title = `${pin.label} (ЛКМ — открыть/двигать, ПКМ — меню значка)`;
                }
                if (pin.hidden && isGM) {
                    el.style.opacity = '0.58';
                    const sp = el.querySelector('span');
                    if (sp && !sp.textContent.includes('👁️')) sp.textContent = '👁️ ' + sp.textContent;
                }
                if ((pin.oneTime && pin.used) || pin.disarmed) {
                    el.style.opacity = '0.48';
                }
                if (pin.locked && !pin.unlocked) {
                    const sp = el.querySelector('span');
                    if (sp && !sp.textContent.includes('🔒')) sp.textContent = '🔒 ' + sp.textContent;
                }
            });
            CHECK_PROXIMITY_TRAPS();
        };
    }

    // ================================================================
    // 4. ПОЛНОЦЕННАЯ ЛАВКА ТОРГОВЦА (КУПИТЬ / ПРОДАТЬ / ТОРГ / ШАБЛОНЫ ГМ)
    // ================================================================
    const SHOP_PRESETS = {
        blacksmith: {
            title: 'Кузница и Оружейная', keeper: 'Кузнец Торвальд',
            items: [
                { name: 'Кинжал', priceGp: 2, stock: 5, cat: 'weapon' },
                { name: 'Короткий меч', priceGp: 10, stock: 3, cat: 'weapon' },
                { name: 'Длинный меч', priceGp: 15, stock: 3, cat: 'weapon' },
                { name: 'Боевой топор', priceGp: 10, stock: 2, cat: 'weapon' },
                { name: 'Секира', priceGp: 30, stock: 2, cat: 'weapon' },
                { name: 'Щит', priceGp: 10, stock: 4, cat: 'armor' },
                { name: 'Кожаный доспех', priceGp: 10, stock: 3, cat: 'armor' },
                { name: 'Чешуйчатый доспех', priceGp: 50, stock: 2, cat: 'armor' },
                { name: 'Кольчуга', priceGp: 75, stock: 2, cat: 'armor' },
                { name: 'Железный слиток', priceGp: 10, stock: 10, cat: 'materials' },
                { name: 'Закалённая сталь', priceGp: 35, stock: 4, cat: 'materials' },
                { name: 'Точильный камень', priceGp: 6, stock: 8, cat: 'materials' }
            ]
        },
        alchemist: {
            title: 'Лавка Алхимика и Травника', keeper: 'Алхимик Мирабель',
            items: [
                { name: 'Зелье лечения', priceGp: 50, stock: 6, cat: 'potion' },
                { name: 'Большое зелье лечения', priceGp: 150, stock: 2, cat: 'potion' },
                { name: 'Противоядие', priceGp: 50, stock: 5, cat: 'potion' },
                { name: 'Алхимический огонь', priceGp: 50, stock: 4, cat: 'potion' },
                { name: 'Целебная трава', priceGp: 5, stock: 12, cat: 'materials' },
                { name: 'Лунный цвет', priceGp: 15, stock: 6, cat: 'materials' },
                { name: 'Ядовитая железа', priceGp: 18, stock: 5, cat: 'materials' },
                { name: 'Огненный мох', priceGp: 12, stock: 6, cat: 'materials' },
                { name: 'Стеклянная склянка', priceGp: 2, stock: 15, cat: 'materials' }
            ]
        },
        general: {
            title: 'Походная лавка и Таверна', keeper: 'Хозяин Бром',
            items: [
                { name: 'Походный рацион (1 день)', priceGp: 0.5, stock: 25, cat: 'gear' },
                { name: 'Факел', priceGp: 0.1, stock: 25, cat: 'gear' },
                { name: 'Верёвка (50 фт)', priceGp: 1, stock: 6, cat: 'gear' },
                { name: 'Стрелы', priceGp: 0.1, stock: 60, cat: 'gear' },
                { name: 'Арбалетные болты', priceGp: 0.1, stock: 60, cat: 'gear' },
                { name: 'Воровские инструменты', priceGp: 25, stock: 2, cat: 'gear' },
                { name: 'Крепкая кожа', priceGp: 8, stock: 8, cat: 'materials' },
                { name: 'Зелье лечения', priceGp: 50, stock: 3, cat: 'potion' }
            ]
        },
        arcane: {
            title: 'Лавка Диковин и Арканы', keeper: 'Чародей Вейн',
            items: [
                { name: 'Магическая фокусировка', priceGp: 10, stock: 4, cat: 'gear' },
                { name: 'Книга заклинаний', priceGp: 50, stock: 2, cat: 'gear' },
                { name: 'Магическая пыль', priceGp: 25, stock: 10, cat: 'materials' },
                { name: 'Кристалл маны', priceGp: 60, stock: 4, cat: 'materials' },
                { name: 'Рунический камень', priceGp: 45, stock: 5, cat: 'materials' },
                { name: 'Сердце элементаля', priceGp: 80, stock: 2, cat: 'materials' },
                { name: 'Эликсир каменной кожи', priceGp: 90, stock: 2, cat: 'potion' }
            ]
        }
    };

    window._wsShopUi = {
        plTab: 'buy',        // 'buy' | 'sell'
        cat: 'all',          // 'all' | 'weapon' | 'armor' | 'potion' | 'materials' | 'gear'
        search: '',
        banner: ''
    };

    function NORMALIZE_SHOP(sh) {
        const s = Object.assign({
            active: false, title: 'Лавка торговца', keeper: 'Торговец',
            priceMult: 1.0, buybackPct: 50, allowSell: true, allowHaggle: true, haggleDC: 14,
            haggleMods: {}, items: []
        }, sh || {});
        if (!Array.isArray(s.items)) s.items = [];
        if (!s.haggleMods || typeof s.haggleMods !== 'object') s.haggleMods = {};
        return s;
    }

    function GET_HERO_SHOP_MULT(shop, c) {
        const base = Number(shop.priceMult) || 1.0;
        const heroKey = String(c?.id || ('idx_' + PI));
        const hMod = shop.haggleMods && shop.haggleMods[heroKey];
        const extra = hMod ? (Number(hMod.mult) || 1.0) : 1.0;
        return base * extra;
    }

    // --- ЛАВКА ДЛЯ ИГРОКА ---
    window.WS_SHOP_SET_TAB = function(tab) { window._wsShopUi.plTab = tab; window._wsShopUi.banner = ''; window.OPEN_PLAYER_SHOP_MODAL(); };
    window.WS_SHOP_ON_SEARCH = function(val) {
        window._wsShopUi.search = val || '';
        window.OPEN_PLAYER_SHOP_MODAL();
        const inp = document.getElementById('ws-shop-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };
    window.WS_SHOP_SET_CAT = function(cat) { window._wsShopUi.cat = cat; window.OPEN_PLAYER_SHOP_MODAL(); };

    window.WS_SHOP_HAGGLE = function() {
        if (!CAN_PLAYER_INTERACT()) return;
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        const cs = GC(), c = cs[PI];
        if (!c || !shop.allowHaggle) return;

        const heroKey = String(c.id || ('idx_' + PI));
        if (shop.haggleMods[heroKey]) return;

        const dc = parseInt(shop.haggleDC, 10) || 14;
        const roll = ROLL_SKILL_OR_SAVE(c, 'Убеждение', false);
        if (roll.usedInsp) { SC(cs); RMC(); }

        let mult = 1.0, label = '', col = '#d99a4e', bg = '#2b2017';
        if (roll.d20 === 20) {
            mult = 0.75; label = '🌟 Крит! Торговец в восторге: скидка −25%!'; col = '#6cb878'; bg = '#192e1e';
        } else if (roll.d20 !== 1 && roll.total >= dc) {
            mult = 0.85; label = '✅ Успешный торг! Персональная скидка −15%.'; col = '#6cb878'; bg = '#192e1e';
        } else if (roll.d20 === 1 || (dc - roll.total) >= 5) {
            mult = 1.10; label = '😠 Торговец оскорбился наглой ценой: наценка +10%.'; col = '#ef4444'; bg = '#331a1a';
        } else {
            mult = 1.0; label = '⚖️ Торговец остался непреклонен — цены без изменений.';
        }

        shop.haggleMods[heroKey] = { mult, label };
        SAVE_SHOP_STATE(shop);
        window._wsShopUi.banner = `<div style="background:${bg}; border-left:4px solid ${col}; padding:8px 11px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">🗣️ <b>Торг (Убеждение Сл ${dc}):</b> ${roll.d20}${MS(roll.bonus)} = <b>${roll.total}</b> — ${label}</div>`;
        LOG_COMBAT_TO_CHAT(`🗣️ торгуется с «${shop.keeper}» (Убеждение: ${roll.total} vs Сл ${dc}) — ${label}`);
        window.OPEN_PLAYER_SHOP_MODAL();
    };

    window.PLAYER_BUY_SHOP_ITEM = function(idx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        const it = shop.items[idx];
        if (!it || it.stock <= 0) return;

        const cs = GC(), c = cs[PI];
        if (!c) return;
        const qtyInp = document.getElementById('ws-buy-qty-' + idx);
        const qty = Math.max(1, Math.min(it.stock, parseInt(qtyInp?.value, 10) || 1));

        const mult = GET_HERO_SHOP_MULT(shop, c);
        const unitCp = Math.max(1, Math.round((Number(it.priceGp) || 0) * 100 * mult));
        const totalCostCp = unitCp * qty;
        const myCp = TOTAL_CP(c);

        if (myCp < totalCostCp) {
            showMessage('🪙 Недостаточно монет', `Нужно <b>${FORMAT_CP(totalCostCp)}</b>, а у вас <b>${FORMAT_CP(myCp)}</b>.`);
            return;
        }

        SET_MONEY_FROM_CP(c, myCp - totalCostCp);
        it.stock -= qty;
        GIVE_ITEM_TO_CHAR(c, it.name, qty, 'Куплено в лавке: ' + shop.title);

        SAVE_SHOP_STATE(shop);
        SC(cs); RMC();
        window._wsShopUi.banner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 11px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">🛒 Куплено: <b>${ESC(it.name)} ×${qty}</b> за <b>${FORMAT_CP(totalCostCp)}</b>!</div>`;
        LOG_COMBAT_TO_CHAT(`🛒 покупает «${it.name} ×${qty}» за ${FORMAT_CP(totalCostCp)} в лавке «${shop.title}».`);
        window.OPEN_PLAYER_SHOP_MODAL();
    };

    window.WS_PLAYER_SELL_ITEM = function(invIdx) {
        if (!CAN_PLAYER_INTERACT()) return;
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        if (!shop.allowSell) return;
        const cs = GC(), c = cs[PI];
        const item = c && c.inventory && c.inventory[invIdx];
        if (!item || item.equipped) return;

        const have = parseInt(item.qty, 10) || 1;
        const qtyInp = document.getElementById('ws-sell-qty-' + invIdx);
        const qty = Math.max(1, Math.min(have, parseInt(qtyInp?.value, 10) || 1));

        const pct = Math.max(10, Math.min(100, parseInt(shop.buybackPct, 10) || 50)) / 100;
        const heroKey = String(c.id || ('idx_' + PI));
        const hBonus = (shop.haggleMods[heroKey]?.mult < 1) ? 1.15 : 1.0;
        const unitSellCp = Math.max(1, Math.round(ESTIMATE_ITEM_BASE_CP(item) * pct * hBonus));
        const totalGainCp = unitSellCp * qty;

        if (qty >= have) c.inventory.splice(invIdx, 1);
        else item.qty = String(have - qty);
        SET_MONEY_FROM_CP(c, TOTAL_CP(c) + totalGainCp);

        // Добавляем проданную вещь на витрину торговца (чтобы можно было выкупить обратно!)
        const exShop = shop.items.find(x => NORM(x.name) === NORM(item.name));
        if (exShop) exShop.stock = (parseInt(exShop.stock, 10) || 0) + qty;
        else shop.items.push({ name: item.name, priceGp: Math.max(0.1, Math.round(ESTIMATE_ITEM_BASE_CP(item)) / 100), stock: qty, cat: GUESS_ITEM_CAT(item.name) });

        SAVE_SHOP_STATE(shop);
        SC(cs); RMC();
        window._wsShopUi.banner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 11px; border-radius:7px; margin-bottom:10px; font-size:0.86rem;">💰 Продано: <b>${ESC(item.name)} ×${qty}</b> за <b>+${FORMAT_CP(totalGainCp)}</b>!</div>`;
        LOG_COMBAT_TO_CHAT(`💰 продаёт «${item.name} ×${qty}» за ${FORMAT_CP(totalGainCp)} в лавке «${shop.title}».`);
        window.OPEN_PLAYER_SHOP_MODAL();
    };

    window.OPEN_PLAYER_SHOP_MODAL = function() {
        ENSURE_WS_CSS();
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '860px';

        const tab = window._wsShopUi.plTab || 'buy';
        const myCp = TOTAL_CP(c);
        const mult = GET_HERO_SHOP_MULT(shop, c);
        const heroKey = String(c.id || ('idx_' + PI));
        const myHaggle = shop.haggleMods[heroKey];

        const tBtn = (id, lbl) => `<button data-custom-bg="1" class="ws-tab-btn ${tab === id ? 'is-active' : ''}" onclick="WS_SHOP_SET_TAB('${id}')">${lbl}</button>`;

        let bodyHTML = '';
        if (tab === 'buy') {
            const cat = window._wsShopUi.cat || 'all';
            const q = (window._wsShopUi.search || '').toLowerCase().trim();
            const cats = [
                { id: 'all', lbl: 'Все' },
                { id: 'weapon', lbl: '⚔️ Оружие' },
                { id: 'armor', lbl: '🛡️ Броня' },
                { id: 'potion', lbl: '🧪 Зелья' },
                { id: 'materials', lbl: '🌿 Материалы' },
                { id: 'gear', lbl: '🎒 Прочее' }
            ];
            const filtered = shop.items
                .map((it, idx) => ({ it, idx, cat: it.cat || GUESS_ITEM_CAT(it.name) }))
                .filter(x => (cat === 'all' || x.cat === cat) && (!q || NORM(x.it.name).includes(NORM(q))));

            const rows = filtered.map(({ it, idx }) => {
                const tpl = (typeof FIND_CATALOG_ITEM === 'function') ? FIND_CATALOG_ITEM(it.name) : null;
                const icon = it.icon || (tpl ? tpl.icon : '📦');
                const stats = [];
                if (tpl?.damage) stats.push(`⚔️ ${tpl.damage}`);
                if (tpl?.ac) stats.push(`🛡️ КБ ${tpl.ac}`);
                if (tpl?.heal) stats.push(`💚 ${tpl.heal}`);
                const desc = it.desc || (tpl ? tpl.description : '');
                const unitCp = Math.max(1, Math.round((Number(it.priceGp) || 0) * 100 * mult));
                const canBuy = myCp >= unitCp && it.stock > 0;

                return `
                    <div class="ws-item-row">
                        <div style="flex:1; min-width:210px;">
                            <div><b>${icon} ${ESC(it.name)}</b> <small style="color:var(--ui-muted,#888);">(осталось: ${it.stock})</small> ${stats.length ? `<small style="color:var(--ui-accent,#d2b278); margin-left:4px;">${stats.join(' • ')}</small>` : ''}</div>
                            ${desc ? `<div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:2px;">${ESC(desc)}</div>` : ''}
                        </div>
                        <div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">
                            <b style="color:${canBuy ? 'var(--ui-accent,#e6c88c)' : '#f2a3a3'}; min-width:70px; text-align:right;">🪙 ${FORMAT_CP(unitCp)}</b>
                            ${it.stock > 1 ? `<input type="number" id="ws-buy-qty-${idx}" value="1" min="1" max="${it.stock}" style="width:54px; padding:4px 6px; font-size:0.84rem;">` : ''}
                            <button class="btn-small btn-save" ${!canBuy ? 'disabled style="opacity:0.45;"' : ''} onclick="PLAYER_BUY_SHOP_ITEM(${idx})">Купить</button>
                        </div>
                    </div>`;
            }).join('') || '<div style="text-align:center; padding:24px; color:var(--ui-muted,#888);">По этому фильтру товаров нет</div>';

            bodyHTML = `
                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; justify-content:space-between; margin-bottom:10px;">
                    <div style="display:flex; gap:4px; flex-wrap:wrap;">
                        ${cats.map(ct => `<button data-custom-bg="1" class="ws-soft-btn ${cat === ct.id ? 'is-active' : ''}" style="padding:3px 8px !important; font-size:0.76rem !important;" onclick="WS_SHOP_SET_CAT('${ct.id}')">${ct.lbl}</button>`).join('')}
                    </div>
                    <input type="text" id="ws-shop-search-inp" value="${ESC(window._wsShopUi.search)}" oninput="WS_SHOP_ON_SEARCH(this.value)" placeholder="🔍 Поиск товара..." style="width:185px; padding:5px 9px; font-size:0.82rem;">
                </div>
                <div style="max-height:46vh; overflow-y:auto; padding-right:2px;">${rows}</div>`;
        } else {
            if (!shop.allowSell) {
                bodyHTML = `<div class="ws-box" style="text-align:center; padding:26px; color:var(--ui-muted,#888);">Этот торговец не скупает вещи у путников.</div>`;
            } else {
                const pct = Math.max(10, Math.min(100, parseInt(shop.buybackPct, 10) || 50)) / 100;
                const hBonus = (myHaggle && myHaggle.mult < 1) ? 1.15 : 1.0;
                const sellable = (c.inventory || []).map((it, idx) => ({ it, idx })).filter(x => x.it && !x.it.equipped);

                const rows = sellable.map(({ it, idx }) => {
                    const qty = parseInt(it.qty, 10) || 1;
                    const unitCp = Math.max(1, Math.round(ESTIMATE_ITEM_BASE_CP(it) * pct * hBonus));
                    return `
                        <div class="ws-item-row">
                            <div style="flex:1; min-width:200px;">
                                <b>${it.icon || '📦'} ${ESC(it.name)}</b> <small style="color:var(--ui-muted,#888);">(у вас: ×${qty})</small>
                            </div>
                            <div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">
                                <b style="color:#86efac;">+${FORMAT_CP(unitCp)} / шт.</b>
                                ${qty > 1 ? `<input type="number" id="ws-sell-qty-${idx}" value="1" min="1" max="${qty}" style="width:54px; padding:4px 6px; font-size:0.84rem;">` : ''}
                                <button class="btn-small btn-save" onclick="WS_PLAYER_SELL_ITEM(${idx})">Продать</button>
                            </div>
                        </div>`;
                }).join('') || '<div style="text-align:center; padding:24px; color:var(--ui-muted,#888);">В рюкзаке нет снятых предметов для продажи.</div>';

                bodyHTML = `
                    <div style="font-size:0.82rem; color:var(--ui-muted,#aaa); margin-bottom:8px;">Торговец скупает вещи за <b>${Math.round(pct * hBonus * 100)}%</b> от стоимости (надетые вещи нужно сначала снять в Рюкзаке).</div>
                    <div style="max-height:46vh; overflow-y:auto; padding-right:2px;">${rows}</div>`;
            }
        }

        cont.innerHTML = `
            <div class="ws-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
                    <div>
                        <h2 style="margin:0; border:none; padding:0;">🏪 ${ESC(shop.title)}</h2>
                        <small style="color:var(--ui-muted,#aaa);">Торговец: <b style="color:var(--ui-accent,#d2b278);">${ESC(shop.keeper)}</b></small>
                    </div>
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                        ${shop.allowHaggle
                            ? (myHaggle
                                ? `<small style="color:var(--ui-accent,#d2b278); background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px;">${ESC(myHaggle.label.slice(0, 38))}</small>`
                                : `<button data-custom-bg="1" class="ws-soft-btn" onclick="WS_SHOP_HAGGLE()">🗣️ Торговаться (Сл ${shop.haggleDC || 14})</button>`)
                            : ''}
                        <span style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:8px; padding:5px 10px; font-size:0.86rem; color:#86efac;">
                            🪙 <b>${FORMAT_CP(myCp)}</b>
                        </span>
                    </div>
                </div>
                <div class="ws-tabs">
                    ${tBtn('buy', `🛒 Купить (${shop.items.filter(x => x.stock > 0).length})`)}
                    ${tBtn('sell', '💰 Продать из рюкзака')}
                </div>
                ${window._wsShopUi.banner || ''}
                ${bodyHTML}
                <div style="margin-top:12px; text-align:right;"><button onclick="CM('gm-tool-modal')">Уйти из лавки</button></div>
            </div>`;
        OM('gm-tool-modal');
    };

    // --- ПУЛЬТ ЛАВКИ ДЛЯ ГЕЙМ-МАСТЕРА ---
    window.WS_GM_LOAD_SHOP_PRESET = function(key) {
        if (!IS_GM() || !SHOP_PRESETS[key]) return;
        const p = SHOP_PRESETS[key];
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        shop.title = p.title;
        shop.keeper = p.keeper;
        shop.items = JSON.parse(JSON.stringify(p.items));
        shop.haggleMods = {};
        SAVE_SHOP_STATE(shop);
        window.OPEN_GM_SHOP_MODAL();
    };

    window.WS_GM_UPDATE_SHOP_CFG = function(field, val) {
        if (!IS_GM()) return;
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        shop[field] = val;
        SAVE_SHOP_STATE(shop);
        window.OPEN_GM_SHOP_MODAL();
    };

    window.WS_GM_PLACE_SHOP_PIN = function() {
        if (!IS_GM()) return;
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        const st = GET_MAP_STATE();
        if (!st.pins) st.pins = [];
        const ex = st.pins.find(p => p.pinType === 'shop');
        if (ex) {
            ex.label = shop.title || 'Лавка';
        } else {
            st.pins.push({
                id: Date.now(), x: 50, y: 50, pinType: 'shop',
                icon: '🏪', color: '#f59e0b', label: shop.title || 'Лавка торговца',
                actionText: `Лавка «${shop.title}» (${shop.keeper}).`, hidden: false
            });
        }
        SAVE_MAP_STATE(st);
        CM('gm-tool-modal');
        RENDER_MAP_AREA();
        showMessage('🏪 Значок лавки на карте', 'Значок лавки поставлен в центре карты — перетащите его мышкой в нужное здание.');
    };

    window.WS_GM_AUTOFILL_SHOP_PRICE = function(itemName) {
        const t = (typeof FIND_CATALOG_ITEM === 'function') ? FIND_CATALOG_ITEM(itemName) : null;
        const priceEl = document.getElementById('new-shop-item-price');
        if (t && t.price && priceEl) {
            const cp = PARSE_PRICE_TO_CP(t.price);
            if (cp > 0) priceEl.value = String(Math.round(cp) / 100);
        }
    };

    window.GM_ADD_SHOP_ITEM = function() {
        const name = (document.getElementById('new-shop-item-name')?.value || '').trim();
        if (!name) return;
        const priceGp = Math.max(0, parseFloat(document.getElementById('new-shop-item-price')?.value) || 10);
        const stock = Math.max(1, parseInt(document.getElementById('new-shop-item-stock')?.value, 10) || 3);
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        shop.items.unshift({ name, priceGp, stock, cat: GUESS_ITEM_CAT(name) });
        SAVE_SHOP_STATE(shop);
        window.OPEN_GM_SHOP_MODAL();
    };

    const _ORIG_TOGGLE_SHOP_WS = window.GM_TOGGLE_SHOP_ACTIVE;
    if (typeof _ORIG_TOGGLE_SHOP_WS === 'function') {
        window.GM_TOGGLE_SHOP_ACTIVE = function() {
            const before = NORMALIZE_SHOP(GET_SHOP_STATE());
            if (!before.active) {
                before.haggleMods = {};
                SAVE_SHOP_STATE(before);
            }
            return _ORIG_TOGGLE_SHOP_WS();
        };
    }

    window.OPEN_GM_SHOP_MODAL = function() {
        ENSURE_WS_CSS();
        const shop = NORMALIZE_SHOP(GET_SHOP_STATE());
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '960px';

        let datalistOptions = '';
        if (gameData.items && gameData.items.catalog) {
            gameData.items.catalog.forEach(item => { datalistOptions += `<option value="${ESC(item.name)}">${ESC(item.name)} (${item.price || ''})</option>`; });
        }

        const rowsHTML = shop.items.map((it, idx) => `
            <tr>
                <td style="text-align:left;"><b>${ESC(it.name)}</b></td>
                <td><input type="number" step="0.1" min="0" value="${it.priceGp}" onchange="GM_UPDATE_SHOP_ITEM(${idx}, 'priceGp', parseFloat(this.value))" style="width:82px; padding:4px 6px;"> зм</td>
                <td><input type="number" min="0" value="${it.stock}" onchange="GM_UPDATE_SHOP_ITEM(${idx}, 'stock', parseInt(this.value))" style="width:72px; padding:4px 6px;"> шт.</td>
                <td><button class="btn-small btn-danger" onclick="GM_REMOVE_SHOP_ITEM(${idx})">🗑️</button></td>
            </tr>`).join('');

        cont.innerHTML = `
            <div class="ws-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px;">
                    <h2 style="margin:0; border:none; padding:0;">🏪 Управление Лавкой Торговца</h2>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_PLACE_SHOP_PIN()">📍 Значок на карту</button>
                        <button class="${shop.active ? 'btn-danger' : 'btn-save'}" onclick="GM_TOGGLE_SHOP_ACTIVE()">
                            ${shop.active ? '🔒 Закрыть для игроков' : '🔓 Открыть игрокам'}
                        </button>
                    </div>
                </div>

                <!-- Шаблоны ассортимента -->
                <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
                    <small style="color:var(--ui-muted,#888);">Готовые лавки:</small>
                    <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_LOAD_SHOP_PRESET('blacksmith')">⚔️ Кузница</button>
                    <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_LOAD_SHOP_PRESET('alchemist')">⚗️ Алхимик</button>
                    <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_LOAD_SHOP_PRESET('general')">🎒 Походная</button>
                    <button data-custom-bg="1" class="ws-soft-btn" onclick="WS_GM_LOAD_SHOP_PRESET('arcane')">🔮 Магическая</button>
                    ${typeof GM_CRAFT_ADD_MATERIALS_TO_SHOP === 'function' ? `<button data-custom-bg="1" class="ws-soft-btn" onclick="GM_CRAFT_ADD_MATERIALS_TO_SHOP(); OPEN_GM_SHOP_MODAL();">🌿 +14 материалов</button>` : ''}
                </div>

                <!-- Настройки лавки и цен -->
                <div class="ws-box" style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px;">
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <input type="text" id="gm-shop-title" value="${ESC(shop.title)}" onchange="WS_GM_UPDATE_SHOP_CFG('title', this.value)" placeholder="Название лавки..." style="flex:1.4; min-width:180px; padding:7px 9px;">
                        <input type="text" id="gm-shop-keeper" value="${ESC(shop.keeper)}" onchange="WS_GM_UPDATE_SHOP_CFG('keeper', this.value)" placeholder="Имя торговца..." style="flex:1; min-width:150px; padding:7px 9px;">
                    </div>
                    <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:center; font-size:0.83rem;">
                        <label style="display:flex; align-items:center; gap:5px;">
                            Наценка:
                            <select onchange="WS_GM_UPDATE_SHOP_CFG('priceMult', parseFloat(this.value))" style="padding:4px 7px;">
                                <option value="0.8" ${shop.priceMult === 0.8 ? 'selected' : ''}>80% (Дёшево)</option>
                                <option value="1" ${shop.priceMult === 1 ? 'selected' : ''}>100% (Стандарт)</option>
                                <option value="1.25" ${shop.priceMult === 1.25 ? 'selected' : ''}>125% (Дорого)</option>
                                <option value="1.5" ${shop.priceMult === 1.5 ? 'selected' : ''}>150% (Дефицит)</option>
                            </select>
                        </label>
                        <label style="display:flex; align-items:center; gap:5px;">
                            Скупка:
                            <select onchange="WS_GM_UPDATE_SHOP_CFG('buybackPct', parseInt(this.value,10))" style="padding:4px 7px;">
                                <option value="40" ${shop.buybackPct === 40 ? 'selected' : ''}>40%</option>
                                <option value="50" ${shop.buybackPct === 50 ? 'selected' : ''}>50% (D&D 5e)</option>
                                <option value="70" ${shop.buybackPct === 70 ? 'selected' : ''}>70% (Щедро)</option>
                            </select>
                        </label>
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" ${shop.allowSell ? 'checked' : ''} onchange="WS_GM_UPDATE_SHOP_CFG('allowSell', this.checked)"> Скупка вещей</label>
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" ${shop.allowHaggle ? 'checked' : ''} onchange="WS_GM_UPDATE_SHOP_CFG('allowHaggle', this.checked)"> Торг (Сл <input type="number" value="${shop.haggleDC || 14}" min="5" max="30" onchange="event.stopPropagation(); WS_GM_UPDATE_SHOP_CFG('haggleDC', parseInt(this.value,10)||14)" style="width:48px; padding:2px 4px;">)</label>
                    </div>
                </div>

                <!-- Добавить товар -->
                <datalist id="gm-shop-datalist">${datalistOptions}</datalist>
                <div class="ws-box" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
                    <input type="text" id="new-shop-item-name" list="gm-shop-datalist" placeholder="Товар из базы D&D или свой..." style="flex:2; min-width:200px; padding:7px 9px;"
                        oninput="WS_GM_AUTOFILL_SHOP_PRICE(this.value)">
                    <input type="number" step="0.1" id="new-shop-item-price" placeholder="Цена (зм)" value="15" min="0" style="width:95px; padding:7px;">
                    <input type="number" id="new-shop-item-stock" placeholder="Кол-во" value="3" min="1" style="width:76px; padding:7px;">
                    <button class="btn-save" onclick="GM_ADD_SHOP_ITEM()">+ На витрину</button>
                </div>

                <div style="max-height:36vh; overflow-y:auto;">
                    <table>
                        <tr><th>Товар</th><th>Цена</th><th>В наличии</th><th></th></tr>
                        ${rowsHTML || '<tr><td colspan="4" style="color:var(--ui-muted,#888);">Витрина пуста — выберите готовый шаблон выше или добавьте товар вручную.</td></tr>'}
                    </table>
                </div>

                <div style="margin-top:14px; text-align:right;"><button onclick="CM('gm-tool-modal')">Закрыть</button></div>
            </div>`;
        OM('gm-tool-modal');
    };
})();
