// ================================================================
// 📚 ДВИЖОК ИЗОЛИРОВАННОЙ БАЗЫ ДАННЫХ КОМНАТЫ (room_db_engine.js)
// Этап 1 Профи-Мастерской: своя БД классов, рас, предметов, заклинаний,
// навыков, черт и предысторий — СТРОГО внутри конкретной комнаты!
// При выходе в Лобби или переходе в другую комнату gameData мгновенно
// откатывается к чистому эталону без конфликтов с остальными модулями.
// ================================================================
(function INIT_ROOM_DB_ENGINE() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOMS_URL = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2/rooms";
    const LS_DB_PREFIX = 'dnd_room_db_v1_';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const NORM = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    const STAT_LABELS = {
        str: 'Сила', dex: 'Ловкость', con: 'Телосложение',
        intl: 'Интеллект', wis: 'Мудрость', cha: 'Харизма'
    };
    const STAT_TO_FULL = {
        str: 'strength', dex: 'dexterity', con: 'constitution',
        intl: 'intelligence', wis: 'wisdom', cha: 'charisma'
    };
    const FULL_TO_STAT = {
        strength: 'str', dexterity: 'dex', constitution: 'con',
        intelligence: 'intl', wisdom: 'wis', charisma: 'cha'
    };

    // ================================================================
    // 1. НЕПРИКАСАЕМЫЙ ЭТАЛОН БАЗЫ ДАННЫХ (SNAPSHOT ОРИГИНАЛЬНОГО gameData)
    // ================================================================
    function DEEP_CLONE(v) {
        try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; }
    }

    const BASE_SNAPSHOT = {
        spells:           DEEP_CLONE(gameData.spells || []),
        allSkills:        DEEP_CLONE(gameData.allSkills || []),
        races:            DEEP_CLONE(gameData.races || {}),
        classes:          DEEP_CLONE(gameData.classes || {}),
        knownSpellsTable: DEEP_CLONE(gameData.knownSpellsTable || {}),
        feats:            DEEP_CLONE(gameData.feats || []),
        backgrounds:      DEEP_CLONE(gameData.backgrounds || {}),
        itemsCatalog:     DEEP_CLONE((gameData.items && gameData.items.catalog) ? gameData.items.catalog : []),
        langStd:          DEEP_CLONE((gameData.languages && gameData.languages.standard) ? gameData.languages.standard : []),
        langExo:          DEEP_CLONE((gameData.languages && gameData.languages.exotic) ? gameData.languages.exotic : []),
        langSec:          DEEP_CLONE((gameData.languages && gameData.languages.secret) ? gameData.languages.secret : [])
    };
    window._BASE_GAME_DATA_SNAPSHOT = BASE_SNAPSHOT;

    // ================================================================
    // 2. МОДЕЛЬ ДАННЫХ И СИНХРОНИЗАЦИЯ ПО КОМНАТАМ (FIREBASE)
    // ================================================================
    function DEFAULT_ROOM_DB() {
        return {
            mode: 'extend', // 'extend' (Дополнить D&D 5e) | 'scratch' (Чистый лист — только свои записи)
            hidden: {
                classes: [],
                races: [],
                items: [],
                spells: [],
                skills: [],
                feats: [],
                backgrounds: []
            },
            custom: {
                classes: [],      // [{ name, hd, st:['strength','constitution'], sk:2, sl:[...], sub:[...], casterType:'none'|'full'|'half', castStat:'intl', desc }]
                races: [],        // [{ name, sp:30, ab:{...}, tr:[...], langs:[...], subraces:[...], desc }]
                items: [],        // [{ name, type, weight, price, damage, damageType, ac, heal, properties, icon, imgIcon, description }]
                spells: [],       // [{ name, level, school, time, range, duration, classes:[...], desc }]
                skills: [],       // [{ name, stat:'intl'|'dex'|... }]
                feats: [],        // [{ name, desc, speedBonus, initiativeBonus, toughBonus, statOpt }]
                backgrounds: []   // [{ name, sl:[...], tr:[...], desc }]
            },
            updatedAt: 0
        };
    }

    function MERGE_ROOM_DB(raw) {
        const d = DEFAULT_ROOM_DB();
        if (!raw || typeof raw !== 'object') return d;
        const asArr = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : []);
        const cats = ['classes', 'races', 'items', 'spells', 'skills', 'feats', 'backgrounds'];
        const res = {
            mode: raw.mode === 'scratch' ? 'scratch' : 'extend',
            hidden: {},
            custom: {},
            updatedAt: raw.updatedAt || 0
        };
        cats.forEach(c => {
            res.hidden[c] = asArr(raw.hidden && raw.hidden[c]).map(String);
            res.custom[c] = asArr(raw.custom && raw.custom[c]).filter(x => x && x.name);
        });
        return res;
    }

    window._roomDbCache = {};       // { [rc]: roomDb }
    window._activeCustomSkills = {}; // { [skillName]: statKey }
    window._activeCustomCasters = {}; // { [className]: { type:'full'|'half', stat:'intl'|... } }
    window._rdbUi = {
        activeInWorkshop: false,
        cat: 'items',        // 'classes'|'races'|'items'|'spells'|'skills'|'feats'|'io'
        searchBase: '',
        showBaseList: false,
        editName: ''         // имя редактируемого кастомного элемента
    };

    let activeDbRoom = null;
    let activeDbRef = null;
    let dbSyncVersion = 0;

    function GET_ROOM_DB(rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return DEFAULT_ROOM_DB();
        if (!window._roomDbCache[code]) {
            try {
                const raw = localStorage.getItem(LS_DB_PREFIX + code);
                if (raw) window._roomDbCache[code] = MERGE_ROOM_DB(JSON.parse(raw));
            } catch (e) {}
        }
        if (!window._roomDbCache[code]) window._roomDbCache[code] = DEFAULT_ROOM_DB();
        return window._roomDbCache[code];
    }
    window.GET_ROOM_CUSTOM_DB = GET_ROOM_DB;

    function SAVE_ROOM_DB(dbObj, rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return;
        const clean = MERGE_ROOM_DB(dbObj);
        clean.updatedAt = Date.now();
        window._roomDbCache[code] = clean;
        try { localStorage.setItem(LS_DB_PREFIX + code, JSON.stringify(clean)); } catch (e) {}

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${code}/custom_db`).set(clean).catch(() => {});
        } else {
            fetch(`${FB_ROOMS_URL}/${encodeURIComponent(code)}/custom_db.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(clean)
            }).catch(() => {});
        }
        if (CUR_ROOM() === code) APPLY_ROOM_DB_TO_GAMEDATA(code);
    }
    window.SAVE_ROOM_CUSTOM_DB = SAVE_ROOM_DB;

    // ================================================================
    // 3. БЕЗОПАСНЫЙ ОТКАТ И НАКАТ gameData (IN-PLACE, БЕЗ ПОТЕРИ ССЫЛОК)
    // ================================================================
    function REPLACE_OBJ_KEYS(target, source) {
        Object.keys(target).forEach(k => { delete target[k]; });
        Object.keys(source).forEach(k => { target[k] = DEEP_CLONE(source[k]); });
    }

    function REPLACE_ARRAY(target, source) {
        target.length = 0;
        source.forEach(item => target.push(DEEP_CLONE(item)));
    }

    function BUILD_STANDARD_KNOWN_TABLE(casterType) {
        if (casterType === 'full') return DEEP_CLONE(BASE_SNAPSHOT.knownSpellsTable['Бард'] || {});
        if (casterType === 'half') return DEEP_CLONE(BASE_SNAPSHOT.knownSpellsTable['Паладин'] || {});
        return null;
    }

    function RESTORE_BASE_GAME_DATA() {
        REPLACE_ARRAY(gameData.spells, BASE_SNAPSHOT.spells);
        REPLACE_ARRAY(gameData.allSkills, BASE_SNAPSHOT.allSkills);
        REPLACE_OBJ_KEYS(gameData.races, BASE_SNAPSHOT.races);
        REPLACE_OBJ_KEYS(gameData.classes, BASE_SNAPSHOT.classes);
        REPLACE_OBJ_KEYS(gameData.knownSpellsTable, BASE_SNAPSHOT.knownSpellsTable);
        REPLACE_ARRAY(gameData.feats, BASE_SNAPSHOT.feats);
        REPLACE_OBJ_KEYS(gameData.backgrounds, BASE_SNAPSHOT.backgrounds);
        if (gameData.items && Array.isArray(gameData.items.catalog)) {
            REPLACE_ARRAY(gameData.items.catalog, BASE_SNAPSHOT.itemsCatalog);
        }
        if (gameData.languages) {
            REPLACE_ARRAY(gameData.languages.standard, BASE_SNAPSHOT.langStd);
            REPLACE_ARRAY(gameData.languages.exotic, BASE_SNAPSHOT.langExo);
            REPLACE_ARRAY(gameData.languages.secret, BASE_SNAPSHOT.langSec);
        }
        window._activeCustomSkills = {};
        window._activeCustomCasters = {};
    }

    function APPLY_ROOM_DB_TO_GAMEDATA(roomCode) {
        RESTORE_BASE_GAME_DATA();
        const code = String(roomCode || CUR_ROOM() || '');
        if (!code) return;
        const db = GET_ROOM_DB(code);
        const isScratch = (db.mode === 'scratch');

        // 1. НАВЫКИ
        const hidSkills = new Set(db.hidden.skills || []);
        if (isScratch && db.custom.skills.length > 0) {
            gameData.allSkills.length = 0;
        } else if (hidSkills.size) {
            const kept = gameData.allSkills.filter(s => !hidSkills.has(s));
            if (kept.length > 0 || db.custom.skills.length > 0) REPLACE_ARRAY(gameData.allSkills, kept);
        }
        db.custom.skills.forEach(sk => {
            if (!gameData.allSkills.includes(sk.name)) gameData.allSkills.push(sk.name);
            window._activeCustomSkills[sk.name] = sk.stat || 'intl';
        });

        // 2. КЛАССЫ
        const hidClasses = new Set(db.hidden.classes || []);
        if (isScratch && db.custom.classes.length > 0) {
            Object.keys(gameData.classes).forEach(k => delete gameData.classes[k]);
        } else {
            hidClasses.forEach(cn => {
                if (Object.keys(gameData.classes).length > 1 || db.custom.classes.length > 0) delete gameData.classes[cn];
            });
        }
        db.custom.classes.forEach(cl => {
            const sl = Array.isArray(cl.sl) && cl.sl.length ? cl.sl : ['Все'];
            gameData.classes[cl.name] = {
                hd: cl.hd || '1к8',
                st: Array.isArray(cl.st) && cl.st.length ? cl.st : ['strength', 'constitution'],
                sk: Math.max(0, parseInt(cl.sk, 10) || 2),
                sl: sl,
                sub: Array.isArray(cl.sub) ? cl.sub : [],
                _isCustom: true,
                _desc: cl.desc || ''
            };
            if (cl.casterType === 'full' || cl.casterType === 'half') {
                gameData.knownSpellsTable[cl.name] = BUILD_STANDARD_KNOWN_TABLE(cl.casterType);
                window._activeCustomCasters[cl.name] = { type: cl.casterType, stat: cl.castStat || 'intl' };
            }
        });

        // 3. РАСЫ
        const hidRaces = new Set(db.hidden.races || []);
        if (isScratch && db.custom.races.length > 0) {
            Object.keys(gameData.races).forEach(k => delete gameData.races[k]);
        } else {
            hidRaces.forEach(rn => {
                if (Object.keys(gameData.races).length > 1 || db.custom.races.length > 0) delete gameData.races[rn];
            });
        }
        db.custom.races.forEach(rcObj => {
            const subMap = {};
            (rcObj.subraces || []).forEach(sr => {
                const sName = String(sr || '').trim();
                if (sName) subMap[sName] = { ab: {}, tr: [] };
            });
            const raceEntry = {
                sp: Math.max(5, parseInt(rcObj.sp, 10) || 30),
                ab: rcObj.ab || {},
                sk: Math.max(0, parseInt(rcObj.sk, 10) || 0),
                la: { a: Array.isArray(rcObj.langs) && rcObj.langs.length ? rcObj.langs : ['Общий'], c: [] },
                tr: Array.isArray(rcObj.tr) ? rcObj.tr : [],
                as: [],
                _isCustom: true
            };
            if (Object.keys(subMap).length) raceEntry.sub = subMap;
            gameData.races[rcObj.name] = raceEntry;
        });

        // 4. ПРЕДМЕТЫ
        if (gameData.items && Array.isArray(gameData.items.catalog)) {
            const hidItems = new Set(db.hidden.items || []);
            if (isScratch && db.custom.items.length > 0) {
                gameData.items.catalog.length = 0;
            } else if (hidItems.size) {
                const kept = gameData.items.catalog.filter(it => !hidItems.has(it.name));
                REPLACE_ARRAY(gameData.items.catalog, kept);
            }
            db.custom.items.forEach(it => {
                const cleanIt = {
                    name: it.name,
                    type: it.type || 'misc',
                    weight: Number(it.weight) || 1,
                    price: it.price || '10 зм',
                    icon: it.icon || '📦',
                    description: it.description || '',
                    _isCustom: true
                };
                if (it.imgIcon) cleanIt.imgIcon = it.imgIcon;
                if (it.type === 'weapon') {
                    cleanIt.isWeapon = true;
                    cleanIt.damage = it.damage || '1к8';
                    cleanIt.damageType = it.damageType || 'рубящий';
                    cleanIt.properties = it.properties || 'одноручное';
                } else if (it.type === 'armor') {
                    cleanIt.ac = parseInt(it.ac, 10) || 12;
                    cleanIt.properties = it.properties || 'лёгкий';
                } else if (it.type === 'shield') {
                    cleanIt.isShield = true;
                    cleanIt.ac = parseInt(it.ac, 10) || 2;
                    cleanIt.properties = 'щит';
                } else if (it.type === 'potion' && it.heal) {
                    cleanIt.heal = it.heal;
                }
                const exIdx = gameData.items.catalog.findIndex(x => NORM(x.name) === NORM(cleanIt.name));
                if (exIdx !== -1) gameData.items.catalog[exIdx] = cleanIt;
                else gameData.items.catalog.unshift(cleanIt);
            });
        }

        // 5. ЗАКЛИНАНИЯ
        const hidSpells = new Set(db.hidden.spells || []);
        if (isScratch && db.custom.spells.length > 0) {
            gameData.spells.length = 0;
        } else if (hidSpells.size) {
            const kept = gameData.spells.filter(sp => !hidSpells.has(sp.name));
            REPLACE_ARRAY(gameData.spells, kept);
        }
        db.custom.spells.forEach(sp => {
            const entry = {
                name: sp.name,
                level: Math.max(0, Math.min(9, parseInt(sp.level, 10) || 0)),
                school: sp.school || 'Воплощение',
                time: sp.time || '1 д.',
                range: sp.range || '60 фт.',
                duration: sp.duration || 'Мгн.',
                classes: Array.isArray(sp.classes) && sp.classes.length ? sp.classes : Object.keys(gameData.classes),
                desc: sp.desc || '',
                _isCustom: true
            };
            const exIdx = gameData.spells.findIndex(x => NORM(x.name) === NORM(entry.name));
            if (exIdx !== -1) gameData.spells[exIdx] = entry;
            else gameData.spells.unshift(entry);
        });

        // 6. ЧЕРТЫ
        const hidFeats = new Set(db.hidden.feats || []);
        if (isScratch && db.custom.feats.length > 0) {
            gameData.feats.length = 0;
        } else if (hidFeats.size) {
            const kept = gameData.feats.filter(f => !hidFeats.has(f.name));
            REPLACE_ARRAY(gameData.feats, kept);
        }
        db.custom.feats.forEach(ft => {
            const eff = { autoAbilities: ft.desc || '' };
            if (ft.speedBonus) eff.speedBonus = parseInt(ft.speedBonus, 10) || 0;
            if (ft.initiativeBonus) eff.initiativeBonus = parseInt(ft.initiativeBonus, 10) || 0;
            if (ft.toughBonus) eff.toughBonus = parseInt(ft.toughBonus, 10) || 0;
            if (ft.statOpt && STAT_LABELS[ft.statOpt]) {
                eff.chooseStat = { options: [ft.statOpt], bonus: 1, label: `+1 к ${STAT_LABELS[ft.statOpt]}` };
            }
            const entry = { name: ft.name, desc: ft.desc || '', effect: eff, _isCustom: true };
            const exIdx = gameData.feats.findIndex(x => NORM(x.name) === NORM(entry.name));
            if (exIdx !== -1) gameData.feats[exIdx] = entry;
            else gameData.feats.unshift(entry);
        });

        // 7. ПРЕДЫСТОРИИ
        const hidBgs = new Set(db.hidden.backgrounds || []);
        if (isScratch && db.custom.backgrounds.length > 0) {
            Object.keys(gameData.backgrounds).forEach(k => delete gameData.backgrounds[k]);
        } else {
            hidBgs.forEach(bn => {
                if (Object.keys(gameData.backgrounds).length > 1 || db.custom.backgrounds.length > 0) delete gameData.backgrounds[bn];
            });
        }
        db.custom.backgrounds.forEach(bg => {
            gameData.backgrounds[bg.name] = {
                sl: Array.isArray(bg.sl) && bg.sl.length ? bg.sl : ['История', 'Проницательность'],
                tr: Array.isArray(bg.tr) && bg.tr.length ? bg.tr : [bg.desc || 'Особое происхождение из мира кампании.'],
                id: ['Свой путь. Моя история пишется прямо сейчас.'],
                bo: ['Я связан с этим миром особыми узами.'],
                fl: ['Прошлое иногда настигает меня.'],
                _isCustom: true
            };
        });
    }
    window.APPLY_ROOM_DB_TO_GAMEDATA = APPLY_ROOM_DB_TO_GAMEDATA;

    function SYNC_ROOM_DB(roomCode) {
        const nextRc = roomCode ? String(roomCode) : null;
        if (nextRc === activeDbRoom && (!nextRc || activeDbRef)) return;
        if (activeDbRef) { activeDbRef.off(); activeDbRef = null; }
        activeDbRoom = nextRc;
        const version = ++dbSyncVersion;

        if (!nextRc) {
            RESTORE_BASE_GAME_DATA();
            return;
        }

        // Сначала применяем локальный кэш мгновенно
        APPLY_ROOM_DB_TO_GAMEDATA(nextRc);
        const cachedAtRequest = window._roomDbCache[nextRc];

        fetch(`${FB_ROOMS_URL}/${encodeURIComponent(nextRc)}/custom_db.json`)
            .then(r => {
                if (!r.ok) throw new Error(`Room DB: HTTP ${r.status}`);
                return r.json();
            })
            .then(val => {
                if (version !== dbSyncVersion || activeDbRoom !== nextRc || activeDbRef ||
                    window._roomDbCache[nextRc] !== cachedAtRequest) return;
                window._roomDbCache[nextRc] = MERGE_ROOM_DB(val);
                try { localStorage.setItem(LS_DB_PREFIX + nextRc, JSON.stringify(window._roomDbCache[nextRc])); } catch (e) {}
                APPLY_ROOM_DB_TO_GAMEDATA(nextRc);
                if (window._rdbUi.activeInWorkshop && document.getElementById('gm-workshop-modal-marker')) {
                    window.RENDER_GM_WORKSHOP_MODAL();
                }
            }).catch(() => {});

        const attach = () => {
            if (version !== dbSyncVersion || activeDbRoom !== nextRc || activeDbRef) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                const ref = firebase.database().ref(`campaign_v2/rooms/${nextRc}/custom_db`);
                activeDbRef = ref;
                ref.on('value', snap => {
                    if (version !== dbSyncVersion || activeDbRoom !== nextRc || activeDbRef !== ref) return;
                    window._roomDbCache[nextRc] = MERGE_ROOM_DB(snap.val());
                    try { localStorage.setItem(LS_DB_PREFIX + nextRc, JSON.stringify(window._roomDbCache[nextRc])); } catch (e) {}
                    APPLY_ROOM_DB_TO_GAMEDATA(nextRc);
                    const tag = document.activeElement?.tagName;
                    if (window._rdbUi.activeInWorkshop && document.getElementById('gm-workshop-modal-marker') && tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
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
    // 4. МЕХАНИЧЕСКАЯ СОВМЕСТИМОСТЬ КАСТОМНЫХ НАВЫКОВ И МАГ-КЛАССОВ
    // ================================================================
    const _ORIG_CHK_RDB = window.GET_CHAR_CHECK_BONUS;
    if (typeof _ORIG_CHK_RDB === 'function') {
        window.GET_CHAR_CHECK_BONUS = function(c, checkName) {
            if (c && window._activeCustomSkills && window._activeCustomSkills[checkName]) {
                const statKey = window._activeCustomSkills[checkName];
                const baseMod = GM(c[statKey] || 10);
                const pb = GPB(c.level || 1);
                const hasProf = Array.isArray(c.skills) && c.skills.includes(checkName);
                const hasExp = Array.isArray(c.expertise) && c.expertise.includes(checkName);
                return baseMod + (hasProf ? pb : 0) + (hasExp ? pb : 0);
            }
            return _ORIG_CHK_RDB(c, checkName);
        };
    }

    // Ячейки заклинаний для кастомных маг-классов (full / half)
    const FULL_SLOTS = [
        [2,0,0,0,0,0,0,0,0],[3,0,0,0,0,0,0,0,0],[4,2,0,0,0,0,0,0,0],[4,3,0,0,0,0,0,0,0],
        [4,3,2,0,0,0,0,0,0],[4,3,3,0,0,0,0,0,0],[4,3,3,1,0,0,0,0,0],[4,3,3,2,0,0,0,0,0],
        [4,3,3,3,1,0,0,0,0],[4,3,3,3,2,0,0,0,0],[4,3,3,3,2,1,0,0,0],[4,3,3,3,2,1,0,0,0],
        [4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,1,0],[4,3,3,3,2,1,1,1,0],
        [4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]
    ];
    const _ORIG_SLOTS_RDB = window.GET_SPELL_SLOTS;
    if (typeof _ORIG_SLOTS_RDB === 'function') {
        window.GET_SPELL_SLOTS = function(c) {
            const base = _ORIG_SLOTS_RDB(c);
            if (!c || !window._activeCustomCasters || !Object.keys(window._activeCustomCasters).length) return base;
            const classes = (typeof window.GET_CHAR_CLASSES === 'function') ? window.GET_CHAR_CLASSES(c) : [{ name: c.className, level: c.level || 1 }];
            let extraEff = 0;
            classes.forEach(cl => {
                const cc = window._activeCustomCasters[cl.name];
                if (!cc) return;
                if (cc.type === 'full') extraEff += cl.level;
                else if (cc.type === 'half') extraEff += Math.floor(cl.level / 2);
            });
            if (extraEff <= 0) return base;
            const row = FULL_SLOTS[Math.min(20, extraEff) - 1];
            const out = Object.assign({}, base);
            for (let i = 0; i < 9; i++) out[i + 1] = Math.max(out[i + 1] || 0, row[i] || 0);
            return out;
        };
    }

    // ================================================================
    // 5. ОБРАБОТЧИКИ РЕДАКТОРА БД В МАСТЕРСКОЙ (НА WINDOW)
    // ================================================================
    window.RDB_SET_CAT = function(cat) {
        window._rdbUi.cat = cat;
        window._rdbUi.editName = '';
        window._rdbUi.searchBase = '';
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.RDB_SEARCH_BASE = function(val) {
        window._rdbUi.searchBase = val || '';
        window.RENDER_GM_WORKSHOP_MODAL();
        const inp = document.getElementById('rdb-base-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    };

    window.RDB_SET_MODE = function(mode) {
        if (!IS_GM()) return;
        const db = GET_ROOM_DB();
        db.mode = (mode === 'scratch') ? 'scratch' : 'extend';
        SAVE_ROOM_DB(db);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.RDB_TOGGLE_HIDE_BASE = function(cat, name) {
        if (!IS_GM()) return;
        const db = GET_ROOM_DB();
        if (!Array.isArray(db.hidden[cat])) db.hidden[cat] = [];
        const idx = db.hidden[cat].indexOf(name);
        if (idx !== -1) db.hidden[cat].splice(idx, 1);
        else db.hidden[cat].push(name);
        SAVE_ROOM_DB(db);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.RDB_DELETE_CUSTOM = function(cat, name) {
        if (!IS_GM() || !confirm(`Удалить «${name}» из базы данных этой комнаты?`)) return;
        const db = GET_ROOM_DB();
        db.custom[cat] = (db.custom[cat] || []).filter(x => x.name !== name);
        if (window._rdbUi.editName === name) window._rdbUi.editName = '';
        SAVE_ROOM_DB(db);
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    window.RDB_EDIT_CUSTOM = function(cat, name) {
        window._rdbUi.cat = cat;
        window._rdbUi.editName = name;
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    function UPSERT_CUSTOM(cat, entry) {
        const db = GET_ROOM_DB();
        const prevName = window._rdbUi.editName;
        const idx = db.custom[cat].findIndex(x => NORM(x.name) === NORM(prevName || entry.name));
        if (idx !== -1) db.custom[cat][idx] = entry;
        else db.custom[cat].unshift(entry);
        window._rdbUi.editName = '';
        SAVE_ROOM_DB(db);
        window.RENDER_GM_WORKSHOP_MODAL();
    }

    window.RDB_SAVE_CLASS = function() {
        const name = (document.getElementById('rdb-cl-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название класса.'); return; }
        const hd = document.getElementById('rdb-cl-hd')?.value || '1к8';
        const st1 = document.getElementById('rdb-cl-st1')?.value || 'strength';
        const st2 = document.getElementById('rdb-cl-st2')?.value || 'constitution';
        const sk = Math.max(0, Math.min(8, parseInt(document.getElementById('rdb-cl-sk')?.value, 10) || 2));
        const sub = (document.getElementById('rdb-cl-sub')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const slRaw = (document.getElementById('rdb-cl-sl')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const casterType = document.getElementById('rdb-cl-caster')?.value || 'none';
        const castStat = document.getElementById('rdb-cl-cstat')?.value || 'intl';
        const desc = (document.getElementById('rdb-cl-desc')?.value || '').trim();

        UPSERT_CUSTOM('classes', {
            name, hd, st: st1 === st2 ? [st1] : [st1, st2],
            sk, sl: slRaw.length ? slRaw : ['Все'], sub, casterType, castStat, desc
        });
    };

    window.RDB_SAVE_RACE = function() {
        const name = (document.getElementById('rdb-rc-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название расы или вида.'); return; }
        const sp = Math.max(5, parseInt(document.getElementById('rdb-rc-sp')?.value, 10) || 30);
        const s1 = document.getElementById('rdb-rc-s1')?.value || '';
        const v1 = parseInt(document.getElementById('rdb-rc-v1')?.value, 10) || 2;
        const s2 = document.getElementById('rdb-rc-s2')?.value || '';
        const v2 = parseInt(document.getElementById('rdb-rc-v2')?.value, 10) || 1;
        const ab = {};
        if (s1 && STAT_TO_FULL[s1]) ab[STAT_TO_FULL[s1]] = v1;
        if (s2 && STAT_TO_FULL[s2] && s2 !== s1) ab[STAT_TO_FULL[s2]] = v2;
        const tr = (document.getElementById('rdb-rc-tr')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const langs = (document.getElementById('rdb-rc-lang')?.value || 'Общий').split(',').map(s => s.trim()).filter(Boolean);
        const subraces = (document.getElementById('rdb-rc-sub')?.value || '').split(',').map(s => s.trim()).filter(Boolean);

        UPSERT_CUSTOM('races', { name, sp, ab, tr, langs, subraces });
    };

    window.RDB_SAVE_ITEM = function() {
        const name = (document.getElementById('rdb-it-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название предмета.'); return; }
        const type = document.getElementById('rdb-it-type')?.value || 'weapon';
        const entry = {
            name, type,
            icon: (document.getElementById('rdb-it-icon')?.value || '📦').trim(),
            price: (document.getElementById('rdb-it-price')?.value || '10 зм').trim(),
            weight: parseFloat(document.getElementById('rdb-it-weight')?.value) || 1,
            damage: (document.getElementById('rdb-it-dmg')?.value || '').trim(),
            damageType: (document.getElementById('rdb-it-dmgtype')?.value || 'рубящий').trim(),
            ac: parseInt(document.getElementById('rdb-it-ac')?.value, 10) || 0,
            heal: (document.getElementById('rdb-it-heal')?.value || '').trim(),
            properties: (document.getElementById('rdb-it-props')?.value || '').trim(),
            imgIcon: (document.getElementById('rdb-it-img')?.value || '').trim(),
            description: (document.getElementById('rdb-it-desc')?.value || '').trim()
        };
        UPSERT_CUSTOM('items', entry);
    };

    window.RDB_SAVE_SPELL = function() {
        const name = (document.getElementById('rdb-sp-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название заклинания или способности.'); return; }
        const level = Math.max(0, Math.min(9, parseInt(document.getElementById('rdb-sp-lv')?.value, 10) || 0));
        const school = (document.getElementById('rdb-sp-school')?.value || 'Воплощение').trim();
        const time = (document.getElementById('rdb-sp-time')?.value || '1 д.').trim();
        const range = (document.getElementById('rdb-sp-range')?.value || '60 фт.').trim();
        const duration = (document.getElementById('rdb-sp-dur')?.value || 'Мгн.').trim();
        const classes = (document.getElementById('rdb-sp-cls')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const desc = (document.getElementById('rdb-sp-desc')?.value || '').trim();
        UPSERT_CUSTOM('spells', { name, level, school, time, range, duration, classes, desc });
    };

    window.RDB_SAVE_SKILL = function() {
        const name = (document.getElementById('rdb-sk-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Например: Хакерство, Пилотирование или Оккультизм.'); return; }
        const stat = document.getElementById('rdb-sk-stat')?.value || 'intl';
        UPSERT_CUSTOM('skills', { name, stat });
    };

    window.RDB_SAVE_FEAT = function() {
        const name = (document.getElementById('rdb-ft-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название черты или перка.'); return; }
        UPSERT_CUSTOM('feats', {
            name,
            desc: (document.getElementById('rdb-ft-desc')?.value || '').trim(),
            statOpt: document.getElementById('rdb-ft-stat')?.value || '',
            speedBonus: parseInt(document.getElementById('rdb-ft-spd')?.value, 10) || 0,
            initiativeBonus: parseInt(document.getElementById('rdb-ft-init')?.value, 10) || 0,
            toughBonus: parseInt(document.getElementById('rdb-ft-hp')?.value, 10) || 0
        });
    };

    window.RDB_SAVE_BG = function() {
        const name = (document.getElementById('rdb-bg-name')?.value || '').trim();
        if (!name) { showMessage('⚠️ Введите название', 'Укажите название предыстории.'); return; }
        const sl = (document.getElementById('rdb-bg-sl')?.value || '').split(',').map(s => s.trim()).filter(Boolean);
        const desc = (document.getElementById('rdb-bg-desc')?.value || '').trim();
        UPSERT_CUSTOM('backgrounds', { name, sl, tr: desc ? [desc] : [], desc });
    };

    window.RDB_EXPORT_JSON = function() {
        const db = GET_ROOM_DB();
        const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `room_db_${CUR_ROOM() || 'custom'}.json`;
        a.click();
    };

    window.RDB_IMPORT_JSON = function() {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.json';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = ev => {
                try {
                    const parsed = JSON.parse(ev.target.result);
                    SAVE_ROOM_DB(MERGE_ROOM_DB(parsed));
                    window.RENDER_GM_WORKSHOP_MODAL();
                    showMessage('✅ База данных импортирована', 'Пак классов, рас, предметов и заклинаний применён к этой комнате!');
                } catch (err) {
                    showMessage('⚠️ Ошибка файла', 'Не удалось прочитать JSON-файл базы данных.');
                }
            };
            r.readAsText(f);
        };
        inp.click();
    };

    window.RDB_RESET_ALL = function() {
        if (!IS_GM() || !confirm('Сбросить всю пользовательскую Базу Данных этой комнаты к стандартной D&D 5e?')) return;
        SAVE_ROOM_DB(DEFAULT_ROOM_DB());
        window.RENDER_GM_WORKSHOP_MODAL();
    };

    // ================================================================
    // 6. ИНТЕРФЕЙС ВКЛАДКИ «📚 БАЗА ДАННЫХ» ВНУТРИ МАСТЕРСКОЙ ГМ
    // ================================================================
    function BUILD_BASE_TOGGLE_LIST(cat, db) {
        const q = NORM(window._rdbUi.searchBase || '');
        let names = [];
        if (cat === 'classes') names = Object.keys(BASE_SNAPSHOT.classes);
        else if (cat === 'races') names = Object.keys(BASE_SNAPSHOT.races);
        else if (cat === 'skills') names = BASE_SNAPSHOT.allSkills.slice();
        else if (cat === 'feats') names = BASE_SNAPSHOT.feats.map(x => x.name);
        else if (cat === 'backgrounds') names = Object.keys(BASE_SNAPSHOT.backgrounds);
        else if (cat === 'items') names = BASE_SNAPSHOT.itemsCatalog.map(x => x.name);
        else if (cat === 'spells') names = BASE_SNAPSHOT.spells.map(x => x.name);

        const filtered = names.filter(n => !q || NORM(n).includes(q)).slice(0, 60);
        const hidSet = new Set(db.hidden[cat] || []);

        return `
            <div class="gws-box" style="margin-top:8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                    <b style="color:var(--ui-accent,#d2b278); font-size:0.86rem;">👁️ Стандартные записи D&D 5e (можно скрыть ненужные в этой комнате)</b>
                    <input type="text" id="rdb-base-search-inp" value="${ESC(window._rdbUi.searchBase)}" oninput="RDB_SEARCH_BASE(this.value)" placeholder="🔍 Поиск по базе..." style="width:170px; padding:4px 8px; font-size:0.8rem;">
                </div>
                <div style="display:flex; gap:5px; flex-wrap:wrap; max-height:150px; overflow-y:auto;">
                    ${filtered.map(n => {
                        const isHid = hidSet.has(n);
                        return `<button data-custom-bg="1" class="gws-soft-btn" onclick="RDB_TOGGLE_HIDE_BASE('${cat}', '${ESC_JS(n)}')"
                            style="padding:3px 8px !important; font-size:0.75rem !important; opacity:${isHid ? '0.45' : '1'}; text-decoration:${isHid ? 'line-through' : 'none'}; border-color:${isHid ? '#824444' : '#3e372f'} !important;">
                            ${isHid ? '🙈' : '👁️'} ${ESC(n)}
                        </button>`;
                    }).join('')}
                </div>
            </div>`;
    }

    function BUILD_ROOM_DB_EDITOR_HTML(tier) {
        const db = GET_ROOM_DB();
        const isPro = (tier === 'pro');
        const allCats = [
            { id: 'items',       lbl: `🎒 Предметы (${db.custom.items.length})`,        proOnly: false },
            { id: 'spells',      lbl: `✨ Заклинания (${db.custom.spells.length})`,     proOnly: false },
            { id: 'classes',     lbl: `⚔️ Классы (${db.custom.classes.length})`,        proOnly: true },
            { id: 'races',       lbl: `🧝 Расы (${db.custom.races.length})`,            proOnly: true },
            { id: 'skills',      lbl: `🎯 Навыки (${db.custom.skills.length})`,         proOnly: true },
            { id: 'feats',       lbl: `🌟 Черты и Предыст. (${db.custom.feats.length + db.custom.backgrounds.length})`, proOnly: true },
            { id: 'io',          lbl: '📦 Импорт / Экспорт',                            proOnly: false }
        ].filter(c => isPro || !c.proOnly);

        if (!allCats.some(c => c.id === window._rdbUi.cat)) window._rdbUi.cat = 'items';
        const cat = window._rdbUi.cat;
        const editName = window._rdbUi.editName;

        const modeBar = isPro ? `
            <div class="gws-box" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                <div>
                    <b style="color:var(--ui-accent,#d2b278);">📚 Режим Базы Данных этой комнаты (#${ESC(CUR_ROOM())})</b><br>
                    <small style="color:var(--ui-muted,#aaa);">Изменения действуют <b>только в этой комнате</b> и не затрагивают другие кампании.</small>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button data-custom-bg="1" class="gws-soft-btn ${db.mode === 'extend' ? 'is-active' : ''}" onclick="RDB_SET_MODE('extend')">➕ Дополнить D&D 5e</button>
                    <button data-custom-bg="1" class="gws-soft-btn ${db.mode === 'scratch' ? 'is-active' : ''}" onclick="RDB_SET_MODE('scratch')">🆕 Своя БД с нуля</button>
                </div>
            </div>` : `
            <div class="gws-box" style="font-size:0.84rem; color:var(--ui-muted,#aaa);">
                <b style="color:var(--ui-accent,#d2b278);">📦 Авторский контент комнаты (Средний режим):</b> добавляйте свои предметы и заклинания поверх D&D 5e. Для создания своих Классов, Рас, Навыков и режима «Своя БД с нуля» переключитесь на <b>🔴 Профи</b>.
            </div>`;

        const catBar = `<div style="display:flex; gap:5px; flex-wrap:wrap;">${allCats.map(c => `<button data-custom-bg="1" class="gws-soft-btn ${cat === c.id ? 'is-active' : ''}" onclick="RDB_SET_CAT('${c.id}')">${c.lbl}</button>`).join('')}</div>`;

        const renderCustomList = (listCat, subtitleFn) => {
            const arr = db.custom[listCat] || [];
            return arr.map(item => `
                <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:8px 10px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div style="flex:1; min-width:160px;">
                        <b style="color:var(--ui-accent,#e6c88c);">${ESC(item.icon ? item.icon + ' ' : '')}${ESC(item.name)}</b>
                        <div style="font-size:0.76rem; color:var(--ui-muted,#aaa);">${ESC(subtitleFn(item))}</div>
                    </div>
                    <div style="display:flex; gap:4px;">
                        <button class="btn-small" style="padding:3px 7px; font-size:0.76rem;" onclick="RDB_EDIT_CUSTOM('${listCat}', '${ESC_JS(item.name)}')">✏️</button>
                        <button class="btn-small btn-danger" style="padding:3px 7px; font-size:0.76rem;" onclick="RDB_DELETE_CUSTOM('${listCat}', '${ESC_JS(item.name)}')">🗑️</button>
                    </div>
                </div>`).join('') || '<div style="text-align:center; padding:18px; color:var(--ui-muted,#888); font-size:0.84rem;">Своих записей в этой категории пока нет.</div>';
        };

        let content = '';
        if (cat === 'items') {
            const ed = editName ? db.custom.items.find(x => x.name === editName) : null;
            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.1fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать предмет' : '➕ Добавить предмет в БД комнаты'}</b>
                        <div style="display:flex; gap:6px;">
                            <input type="text" id="rdb-it-icon" value="${ESC(ed?.icon || '⚔️')}" style="width:48px; padding:6px; text-align:center !important;">
                            <input type="text" id="rdb-it-name" value="${ESC(ed?.name || '')}" placeholder="Название (напр.: Плазменный клинок)" style="flex:1; padding:7px 9px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
                            <select id="rdb-it-type" style="padding:6px;">
                                <option value="weapon" ${!ed || ed.type === 'weapon' ? 'selected' : ''}>⚔️ Оружие</option>
                                <option value="armor" ${ed?.type === 'armor' ? 'selected' : ''}>🛡️ Доспех</option>
                                <option value="shield" ${ed?.type === 'shield' ? 'selected' : ''}>🛡️ Щит</option>
                                <option value="potion" ${ed?.type === 'potion' ? 'selected' : ''}>🧪 Зелье</option>
                                <option value="accessory" ${ed?.type === 'accessory' ? 'selected' : ''}>💍 Артефакт</option>
                                <option value="tool" ${ed?.type === 'tool' ? 'selected' : ''}>🔧 Инструмент</option>
                                <option value="misc" ${ed?.type === 'misc' ? 'selected' : ''}>📦 Прочее</option>
                            </select>
                            <input type="text" id="rdb-it-price" value="${ESC(ed?.price || '25 зм')}" placeholder="Цена (25 зм)" style="padding:6px;">
                            <input type="number" step="0.1" id="rdb-it-weight" value="${ed?.weight ?? 2}" placeholder="Вес" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 70px 80px; gap:6px;">
                            <input type="text" id="rdb-it-dmg" value="${ESC(ed?.damage || '')}" placeholder="Урон (1к10)" style="padding:6px;">
                            <input type="text" id="rdb-it-dmgtype" value="${ESC(ed?.damageType || 'рубящий')}" placeholder="Тип урона" style="padding:6px;">
                            <input type="number" id="rdb-it-ac" value="${ed?.ac || ''}" placeholder="КБ" style="padding:6px;">
                            <input type="text" id="rdb-it-heal" value="${ESC(ed?.heal || '')}" placeholder="Хил" style="padding:6px;">
                        </div>
                        <input type="text" id="rdb-it-props" value="${ESC(ed?.properties || '')}" placeholder="Свойства (лёгкое, фехтовальное, средний, тяжёлый...)" style="padding:6px 8px;">
                        <input type="url" id="rdb-it-img" value="${ESC(ed?.imgIcon || '')}" placeholder="URL иконки PNG (необязательно)" style="padding:6px 8px;">
                        <textarea id="rdb-it-desc" style="min-height:54px; padding:7px 9px;" placeholder="Описание предмета...">${ESC(ed?.description || '')}</textarea>
                        <button class="btn-save" onclick="RDB_SAVE_ITEM()">${ed ? '💾 Сохранить' : '➕ Добавить предмет'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🎒 Свои предметы комнаты (${db.custom.items.length})</b>
                        <div style="max-height:290px; overflow-y:auto;">${renderCustomList('items', x => `${x.type} • ${x.price}${x.damage ? ' • ⚔️ ' + x.damage : ''}${x.ac ? ' • 🛡️ КБ ' + x.ac : ''}${x.heal ? ' • 💚 ' + x.heal : ''}`)}</div>
                    </div>
                </div>
                ${isPro && db.mode === 'extend' ? BUILD_BASE_TOGGLE_LIST('items', db) : ''}`;
        } else if (cat === 'spells') {
            const ed = editName ? db.custom.spells.find(x => x.name === editName) : null;
            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.1fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать заклинание' : '➕ Добавить заклинание / способность'}</b>
                        <div style="display:grid; grid-template-columns:1.6fr 80px; gap:6px;">
                            <input type="text" id="rdb-sp-name" value="${ESC(ed?.name || '')}" placeholder="Название (напр.: Вспышка Ошибки)" style="padding:7px 9px;">
                            <input type="number" id="rdb-sp-lv" value="${ed?.level ?? 1}" min="0" max="9" title="Круг (0 = заговор)" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <input type="text" id="rdb-sp-school" value="${ESC(ed?.school || 'Воплощение')}" placeholder="Школа / Тип" style="padding:6px;">
                            <input type="text" id="rdb-sp-time" value="${ESC(ed?.time || '1 д.')}" placeholder="Время (1 д. / 1 бонус.д.)" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <input type="text" id="rdb-sp-range" value="${ESC(ed?.range || '60 фт.')}" placeholder="Дистанция" style="padding:6px;">
                            <input type="text" id="rdb-sp-dur" value="${ESC(ed?.duration || 'Мгн.')}" placeholder="Длительность" style="padding:6px;">
                        </div>
                        <input type="text" id="rdb-sp-cls" value="${ESC((ed?.classes || []).join(', '))}" placeholder="Классы через запятую (пусто = доступно всем)" style="padding:6px 8px;">
                        <textarea id="rdb-sp-desc" style="min-height:66px; padding:7px 9px;" placeholder="Эффект, урон (напр. 3к8 огнём), спасбросок...">${ESC(ed?.desc || '')}</textarea>
                        <button class="btn-save" onclick="RDB_SAVE_SPELL()">${ed ? '💾 Сохранить' : '➕ Добавить заклинание'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">✨ Свои заклинания (${db.custom.spells.length})</b>
                        <div style="max-height:290px; overflow-y:auto;">${renderCustomList('spells', x => `${x.level === 0 ? 'Заговор' : x.level + ' круг'} • ${x.school} • ${(x.classes || []).join(', ') || 'Все классы'}`)}</div>
                    </div>
                </div>
                ${isPro && db.mode === 'extend' ? BUILD_BASE_TOGGLE_LIST('spells', db) : ''}`;
        } else if (cat === 'classes') {
            const ed = editName ? db.custom.classes.find(x => x.name === editName) : null;
            const stOpts = sel => Object.entries(STAT_TO_FULL).map(([k, full]) => `<option value="${full}" ${sel === full ? 'selected' : ''}>${STAT_LABELS[k]}</option>`).join('');
            const cStatOpts = sel => Object.entries(STAT_LABELS).map(([k, l]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${l}</option>`).join('');
            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать класс' : '➕ Создать свой класс'}</b>
                        <div style="display:grid; grid-template-columns:1.6fr 90px; gap:6px;">
                            <input type="text" id="rdb-cl-name" value="${ESC(ed?.name || '')}" placeholder="Название (напр.: Изобретатель / Нетраннер)" style="padding:7px 9px;">
                            <select id="rdb-cl-hd" style="padding:6px;">${['1к6','1к8','1к10','1к12'].map(h => `<option value="${h}" ${ed?.hd === h ? 'selected' : ''}>ХП ${h}</option>`).join('')}</select>
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 75px; gap:6px;">
                            <select id="rdb-cl-st1" title="Спасбросок 1" style="padding:6px;">${stOpts(ed?.st?.[0] || 'intelligence')}</select>
                            <select id="rdb-cl-st2" title="Спасбросок 2" style="padding:6px;">${stOpts(ed?.st?.[1] || 'constitution')}</select>
                            <input type="number" id="rdb-cl-sk" value="${ed?.sk ?? 2}" min="0" max="8" title="Кол-во навыков" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1.2fr 1fr; gap:6px;">
                            <select id="rdb-cl-caster" style="padding:6px;">
                                <option value="none" ${!ed || ed.casterType === 'none' ? 'selected' : ''}>Без магии (воинский)</option>
                                <option value="full" ${ed?.casterType === 'full' ? 'selected' : ''}>✨ Полный маг (1–9 круг)</option>
                                <option value="half" ${ed?.casterType === 'half' ? 'selected' : ''}>⚔️ Полукастер (1–5 круг)</option>
                            </select>
                            <select id="rdb-cl-cstat" style="padding:6px;">${cStatOpts(ed?.castStat || 'intl')}</select>
                        </div>
                        <input type="text" id="rdb-cl-sub" value="${ESC((ed?.sub || []).join(', '))}" placeholder="Подклассы через запятую (Алхимик, Боевой кузнец...)" style="padding:6px 8px;">
                        <input type="text" id="rdb-cl-sl" value="${ESC((ed?.sl || []).join(', '))}" placeholder="Доступные навыки через запятую (пусто = Все)" style="padding:6px 8px;">
                        <textarea id="rdb-cl-desc" style="min-height:50px; padding:6px 8px;" placeholder="Короткое описание класса...">${ESC(ed?.desc || '')}</textarea>
                        <button class="btn-save" onclick="RDB_SAVE_CLASS()">${ed ? '💾 Сохранить класс' : '➕ Добавить класс'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">⚔️ Свои классы (${db.custom.classes.length})</b>
                        <div style="max-height:290px; overflow-y:auto;">${renderCustomList('classes', x => `Кость ${x.hd} • Навыков: ${x.sk}${x.casterType && x.casterType !== 'none' ? ' • Магия (' + x.casterType + ')' : ''}${x.sub?.length ? ' • Подклассы: ' + x.sub.join(', ') : ''}`)}</div>
                    </div>
                </div>
                ${db.mode === 'extend' ? BUILD_BASE_TOGGLE_LIST('classes', db) : ''}`;
        } else if (cat === 'races') {
            const ed = editName ? db.custom.races.find(x => x.name === editName) : null;
            const abEntries = ed && ed.ab ? Object.entries(ed.ab) : [];
            const s1Def = abEntries[0] ? (FULL_TO_STAT[abEntries[0][0]] || '') : 'dex';
            const v1Def = abEntries[0] ? abEntries[0][1] : 2;
            const s2Def = abEntries[1] ? (FULL_TO_STAT[abEntries[1][0]] || '') : 'intl';
            const v2Def = abEntries[1] ? abEntries[1][1] : 1;
            const statSel = (sel) => `<option value="">— Нет —</option>` + Object.entries(STAT_LABELS).map(([k, l]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${l}</option>`).join('');

            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1.15fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать расу' : '➕ Создать свою расу / вид'}</b>
                        <div style="display:grid; grid-template-columns:1.6fr 95px; gap:6px;">
                            <input type="text" id="rdb-rc-name" value="${ESC(ed?.name || '')}" placeholder="Название (напр.: Кованый / Киборг / Вампир)" style="padding:7px 9px;">
                            <input type="number" id="rdb-rc-sp" value="${ed?.sp ?? 30}" step="5" min="5" max="90" title="Скорость (фт)" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 56px 1fr 56px; gap:6px;">
                            <select id="rdb-rc-s1" style="padding:6px;">${statSel(s1Def)}</select>
                            <input type="number" id="rdb-rc-v1" value="${v1Def}" min="-2" max="4" style="padding:6px;">
                            <select id="rdb-rc-s2" style="padding:6px;">${statSel(s2Def)}</select>
                            <input type="number" id="rdb-rc-v2" value="${v2Def}" min="-2" max="4" style="padding:6px;">
                        </div>
                        <input type="text" id="rdb-rc-tr" value="${ESC((ed?.tr || []).join(', '))}" placeholder="Черты расы через запятую (Тёмное зрение 60, Иммунитет к яду...)" style="padding:6px 8px;">
                        <input type="text" id="rdb-rc-lang" value="${ESC((ed?.langs || ['Общий']).join(', '))}" placeholder="Языки через запятую" style="padding:6px 8px;">
                        <input type="text" id="rdb-rc-sub" value="${ESC((ed?.subraces || []).join(', '))}" placeholder="Подрасы через запятую (необязательно)" style="padding:6px 8px;">
                        <button class="btn-save" onclick="RDB_SAVE_RACE()">${ed ? '💾 Сохранить расу' : '➕ Добавить расу'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🧝 Свои расы (${db.custom.races.length})</b>
                        <div style="max-height:290px; overflow-y:auto;">${renderCustomList('races', x => `Скор. ${x.sp} фт • ${(x.tr || []).slice(0, 3).join(', ') || 'Без особых черт'}`)}</div>
                    </div>
                </div>
                ${db.mode === 'extend' ? BUILD_BASE_TOGGLE_LIST('races', db) : ''}`;
        } else if (cat === 'skills') {
            const ed = editName ? db.custom.skills.find(x => x.name === editName) : null;
            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1.2fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:8px;">
                        <b style="color:var(--ui-accent,#d2b278);">${ed ? '✏️ Редактировать навык' : '➕ Добавить свой навык'}</b>
                        <input type="text" id="rdb-sk-name" value="${ESC(ed?.name || '')}" placeholder="Название (Хакерство, Алхимия, Пилотирование...)" style="padding:7px 9px;">
                        <select id="rdb-sk-stat" style="padding:7px;">
                            ${Object.entries(STAT_LABELS).map(([k, l]) => `<option value="${k}" ${ed?.stat === k ? 'selected' : ''}>Базовая хар-ка: ${l}</option>`).join('')}
                        </select>
                        <button class="btn-save" onclick="RDB_SAVE_SKILL()">${ed ? '💾 Сохранить навык' : '➕ Добавить навык'}</button>
                    </div>
                    <div class="gws-box">
                        <b style="color:var(--ui-accent,#d2b278); display:block; margin-bottom:8px;">🎯 Свои навыки комнаты (${db.custom.skills.length})</b>
                        <div style="max-height:240px; overflow-y:auto;">${renderCustomList('skills', x => `Зависит от: ${STAT_LABELS[x.stat] || 'Интеллект'}`)}</div>
                    </div>
                </div>
                ${db.mode === 'extend' ? BUILD_BASE_TOGGLE_LIST('skills', db) : ''}`;
        } else if (cat === 'feats') {
            content = `
                <div class="gws-grid-2" style="display:grid; grid-template-columns:1fr 1fr; gap:12px; align-items:start;">
                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">🌟 Новая черта / перк (${db.custom.feats.length})</b>
                        <input type="text" id="rdb-ft-name" placeholder="Название черты..." style="padding:7px 9px;">
                        <div style="display:grid; grid-template-columns:1.2fr 70px 70px 70px; gap:5px;">
                            <select id="rdb-ft-stat" style="padding:5px;"><option value="">Без +1</option>${Object.entries(STAT_LABELS).map(([k, l]) => `<option value="${k}">+1 ${l}</option>`).join('')}</select>
                            <input type="number" id="rdb-ft-spd" placeholder="+Скор" style="padding:5px;">
                            <input type="number" id="rdb-ft-init" placeholder="+Иниц" style="padding:5px;">
                            <input type="number" id="rdb-ft-hp" placeholder="+ХП/у" style="padding:5px;">
                        </div>
                        <textarea id="rdb-ft-desc" style="min-height:54px; padding:6px 8px;" placeholder="Описание эффекта черты..."></textarea>
                        <button class="btn-save" onclick="RDB_SAVE_FEAT()">➕ Добавить черту</button>
                        <div style="max-height:140px; overflow-y:auto; margin-top:4px;">${renderCustomList('feats', x => x.desc.slice(0, 65))}</div>
                    </div>

                    <div class="gws-box" style="display:flex; flex-direction:column; gap:7px;">
                        <b style="color:var(--ui-accent,#d2b278);">📜 Новая предыстория (${db.custom.backgrounds.length})</b>
                        <input type="text" id="rdb-bg-name" placeholder="Название (напр.: Изгой Ошибки / Корпорат)" style="padding:7px 9px;">
                        <input type="text" id="rdb-bg-sl" placeholder="2 навыка через запятую (Скрытность, Выживание)" style="padding:6px 8px;">
                        <textarea id="rdb-bg-desc" style="min-height:54px; padding:6px 8px;" placeholder="Особенность и история..."></textarea>
                        <button class="btn-save" onclick="RDB_SAVE_BG()">➕ Добавить предысторию</button>
                        <div style="max-height:140px; overflow-y:auto; margin-top:4px;">${renderCustomList('backgrounds', x => (x.sl || []).join(', '))}</div>
                    </div>
                </div>`;
        } else {
            const totCustom = Object.values(db.custom).reduce((s, a) => s + a.length, 0);
            const totHidden = Object.values(db.hidden).reduce((s, a) => s + a.length, 0);
            content = `
                <div class="gws-box" style="display:flex; flex-direction:column; gap:10px;">
                    <b style="color:var(--ui-accent,#d2b278);">📦 Статистика и перенос Базы Данных комнаты #${ESC(CUR_ROOM())}</b>
                    <div style="font-size:0.88rem; color:var(--ui-muted,#ccc);">
                        Режим: <b>${db.mode === 'scratch' ? '🆕 Своя БД с нуля' : '➕ Дополнить D&D 5e'}</b> •
                        Своих записей: <b>${totCustom}</b> •
                        Скрытых стандартных: <b>${totHidden}</b>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn-save" onclick="RDB_EXPORT_JSON()">📤 Скачать БД комнаты (.json)</button>
                        <button class="btn-cast" onclick="RDB_IMPORT_JSON()">📥 Импортировать БД (.json)</button>
                        <button class="btn-danger" style="margin-left:auto;" onclick="RDB_RESET_ALL()">🔄 Сбросить к D&D 5e</button>
                    </div>
                </div>`;
        }

        return `${modeBar}${catBar}${content}`;
    }

    // ================================================================
    // 7. ИНТЕГРАЦИЯ В МАСТЕРСКУЮ ГМ (gm_workshop.js) И СМЕНУ КОМНАТ
    // ================================================================
    const _ORIG_GWS_SET_TAB_RDB = window.GWS_SET_TAB;
    if (typeof _ORIG_GWS_SET_TAB_RDB === 'function') {
        window.GWS_SET_TAB = function(tab) {
            if (tab === 'roomdb') {
                window._rdbUi.activeInWorkshop = true;
                window.RENDER_GM_WORKSHOP_MODAL();
                return;
            }
            window._rdbUi.activeInWorkshop = false;
            return _ORIG_GWS_SET_TAB_RDB(tab);
        };
    }

    const _ORIG_OPEN_WS_RDB = window.OPEN_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_OPEN_WS_RDB === 'function') {
        window.OPEN_GM_WORKSHOP_MODAL = function(tab) {
            window._rdbUi.activeInWorkshop = (tab === 'roomdb');
            return _ORIG_OPEN_WS_RDB(tab === 'roomdb' ? 'overview' : tab);
        };
    }

    const _ORIG_RENDER_WS_RDB = window.RENDER_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_RENDER_WS_RDB === 'function') {
        window.RENDER_GM_WORKSHOP_MODAL = function() {
            _ORIG_RENDER_WS_RDB();
            const marker = document.getElementById('gm-workshop-modal-marker');
            if (!marker) return;
            const nav = marker.querySelector('.gws-nav');
            const body = marker.querySelector('.gws-body');
            if (!nav || !body) return;

            const rc = CUR_ROOM();
            const ws = (window._gmWorkshopCache && rc && window._gmWorkshopCache[rc]) ? window._gmWorkshopCache[rc] : { tier: 'normal' };
            const tier = ws.tier || 'normal';
            if (tier === 'easy') {
                window._rdbUi.activeInWorkshop = false;
                return;
            }

            const db = GET_ROOM_DB(rc);
            const cnt = Object.values(db.custom).reduce((s, a) => s + a.length, 0);
            const isActive = !!window._rdbUi.activeInWorkshop;

            if (!nav.querySelector('#gws-nav-roomdb-btn')) {
                const btn = document.createElement('button');
                btn.id = 'gws-nav-roomdb-btn';
                btn.setAttribute('data-custom-bg', '1');
                btn.className = 'gws-nav-btn' + (isActive ? ' is-active' : '');
                btn.textContent = tier === 'pro' ? `📚 База данных (${cnt})` : `📦 Свои предметы/магия (${cnt})`;
                btn.onclick = () => window.GWS_SET_TAB('roomdb');
                const assetsBtn = Array.from(nav.querySelectorAll('.gws-nav-btn')).find(b => b.textContent.includes('Ассеты') || b.textContent.includes('Правила'));
                if (assetsBtn) assetsBtn.after(btn);
                else nav.appendChild(btn);
            }

            if (isActive) {
                nav.querySelectorAll('.gws-nav-btn').forEach(b => b.classList.toggle('is-active', b.id === 'gws-nav-roomdb-btn'));
                body.innerHTML = BUILD_ROOM_DB_EDITOR_HTML(tier);
            }
        };
    }

    if (typeof window.SWITCH_FIREBASE_ROOM === 'function') {
        const _ORIG_SW_RDB = window.SWITCH_FIREBASE_ROOM;
        window.SWITCH_FIREBASE_ROOM = function(rc) {
            const r = _ORIG_SW_RDB(rc);
            SYNC_ROOM_DB(rc);
            return r;
        };
    }

    const _ORIG_APPLY_RDB = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_RDB === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            SYNC_ROOM_DB(CUR_ROOM());
            return _ORIG_APPLY_RDB();
        };
    }

    SYNC_ROOM_DB(CUR_ROOM());
})();
