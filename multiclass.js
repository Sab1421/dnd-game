// ================================================================
// 🎭 СИСТЕМА МУЛЬТИКЛАССОВ D&D 5e (multiclass.js)
// Нативно встроено в Level Up (XP), Лист персонажа (ручная сборка)
// и Настройки комнаты Гейм-Мастера (правила требований).
// Автоматический расчёт: ХП по костям каждого класса, общие ячейки магии +
// Договор Колдуна, заклинания каждого класса, подклассы, ASI/Черты,
// Дополнительная атака, владения бронёй/оружием/навыками и Короткий отдых.
// ================================================================
(function INIT_MULTICLASS_ENGINE() {
    if (typeof gameData === 'undefined') return;

    // 1. Сохраняем мультиклассовые поля по комнатам и в слепке 1 уровня
    const MC_ROOM_FIELDS = [
        'classes', '_levelClasses', 'multiclassProficiencies',
        '_mcSkillGranted', 'usedPactSlots'
    ];
    if (typeof ROOM_PROGRESS_FIELDS !== 'undefined' && Array.isArray(ROOM_PROGRESS_FIELDS)) {
        MC_ROOM_FIELDS.forEach(f => {
            if (!ROOM_PROGRESS_FIELDS.includes(f)) ROOM_PROGRESS_FIELDS.push(f);
        });
    }


    if (typeof window.CREATE_CLEAN_LEVEL1_SNAPSHOT === 'function') {
        const _ORIG_SNAP_MC = window.CREATE_CLEAN_LEVEL1_SNAPSHOT;
        window.CREATE_CLEAN_LEVEL1_SNAPSHOT = function(c) {
            const snap = _ORIG_SNAP_MC(c);
            if (!snap) return snap;
            snap.classes = snap.className ? [{ name: snap.className, level: 1, subclass: snap.subclass || '', subclassLocked: !!snap.subclassLocked }] : [];
            snap._levelClasses = snap.className ? { 1: snap.className } : {};
            snap.multiclassProficiencies = { armor: [], weapons: [], tools: [] };
            snap._mcSkillGranted = [];
            return snap;
        };
    }

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    // ================================================================
    // 2. ПРАВИЛА D&D 5e (ТРЕБОВАНИЯ, ВЛАДЕНИЯ, ТАБЛИЦЫ ЯЧЕЕК, ПОДКЛАССЫ)
    // ================================================================
    const MC_PREREQS = {
        'Варвар':    { mode: 'and', reqs: [['str', 13]], text: 'Сила 13' },
        'Бард':      { mode: 'and', reqs: [['cha', 13]], text: 'Харизма 13' },
        'Воин':      { mode: 'or',  reqs: [['str', 13], ['dex', 13]], text: 'Сила 13 или Ловкость 13' },
        'Волшебник': { mode: 'and', reqs: [['intl', 13]], text: 'Интеллект 13' },
        'Друид':     { mode: 'and', reqs: [['wis', 13]], text: 'Мудрость 13' },
        'Жрец':      { mode: 'and', reqs: [['wis', 13]], text: 'Мудрость 13' },
        'Колдун':    { mode: 'and', reqs: [['cha', 13]], text: 'Харизма 13' },
        'Монах':     { mode: 'and', reqs: [['dex', 13], ['wis', 13]], text: 'Ловкость 13 и Мудрость 13' },
        'Паладин':   { mode: 'and', reqs: [['str', 13], ['cha', 13]], text: 'Сила 13 и Харизма 13' },
        'Плут':      { mode: 'and', reqs: [['dex', 13]], text: 'Ловкость 13' },
        'Следопыт':  { mode: 'and', reqs: [['dex', 13], ['wis', 13]], text: 'Ловкость 13 и Мудрость 13' },
        'Чародей':   { mode: 'and', reqs: [['cha', 13]], text: 'Харизма 13' }
    };

    const MC_PROFS = {
        'Варвар':    { armor: ['щит'], weapons: ['Простое оружие', 'Воинское оружие'], tools: [], skillCount: 0, text: 'Щиты, простое и воинское оружие' },
        'Бард':      { armor: ['легкий'], weapons: [], tools: ['Музыкальный инструмент'], skillCount: 1, text: 'Лёгкие доспехи, +1 навык, муз. инструмент' },
        'Воин':      { armor: ['легкий', 'средний', 'щит'], weapons: ['Простое оружие', 'Воинское оружие'], tools: [], skillCount: 0, text: 'Лёгкие/средние доспехи, щиты, всё оружие' },
        'Волшебник': { armor: [], weapons: [], tools: [], skillCount: 0, text: 'Доступ к магии и книге Волшебника' },
        'Друид':     { armor: ['легкий', 'средний', 'щит'], weapons: [], tools: [], skillCount: 0, text: 'Лёгкие/средние доспехи, щиты' },
        'Жрец':      { armor: ['легкий', 'средний', 'щит'], weapons: [], tools: [], skillCount: 0, text: 'Лёгкие/средние доспехи, щиты (+ бонусы домена)' },
        'Колдун':    { armor: ['легкий'], weapons: ['Простое оружие'], tools: [], skillCount: 0, text: 'Лёгкие доспехи, простое оружие, ячейки Договора' },
        'Монах':     { armor: [], weapons: ['Простое оружие', 'Короткие мечи'], tools: [], skillCount: 0, text: 'Простое оружие, короткие мечи, Боевые искусства' },
        'Паладин':   { armor: ['легкий', 'средний', 'щит'], weapons: ['Простое оружие', 'Воинское оружие'], tools: [], skillCount: 0, text: 'Лёгкие/средние доспехи, щиты, всё оружие' },
        'Плут':      { armor: ['легкий'], weapons: [], tools: ['Воровские инструменты'], skillCount: 1, text: 'Лёгкие доспехи, +1 навык, воровские инструменты' },
        'Следопыт':  { armor: ['легкий', 'средний', 'щит'], weapons: ['Простое оружие', 'Воинское оружие'], tools: [], skillCount: 1, text: 'Лёгкие/средние доспехи, щиты, всё оружие, +1 навык' },
        'Чародей':   { armor: [], weapons: [], tools: [], skillCount: 0, text: 'Доступ к магии Чародея и выбору происхождения' }
    };

    const FULL_CASTERS = ['Бард', 'Жрец', 'Друид', 'Чародей', 'Волшебник'];
    const HALF_CASTERS = ['Паладин', 'Следопыт'];
    const CAST_STAT_MAP = {
        'Волшебник': 'intl', 'Жрец': 'wis', 'Друид': 'wis', 'Следопыт': 'wis',
        'Бард': 'cha', 'Паладин': 'cha', 'Колдун': 'cha', 'Чародей': 'cha'
    };

    const FULL_SLOT_TABLE = [
        [2,0,0,0,0,0,0,0,0],[3,0,0,0,0,0,0,0,0],[4,2,0,0,0,0,0,0,0],[4,3,0,0,0,0,0,0,0],
        [4,3,2,0,0,0,0,0,0],[4,3,3,0,0,0,0,0,0],[4,3,3,1,0,0,0,0,0],[4,3,3,2,0,0,0,0,0],
        [4,3,3,3,1,0,0,0,0],[4,3,3,3,2,0,0,0,0],[4,3,3,3,2,1,0,0,0],[4,3,3,3,2,1,0,0,0],
        [4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,0,0],[4,3,3,3,2,1,1,1,0],[4,3,3,3,2,1,1,1,0],
        [4,3,3,3,2,1,1,1,1],[4,3,3,3,3,1,1,1,1],[4,3,3,3,3,2,1,1,1],[4,3,3,3,3,2,2,1,1]
    ];
    const HALF_SLOT_TABLE = [
        [0,0,0,0,0,0,0,0,0],[2,0,0,0,0,0,0,0,0],[3,0,0,0,0,0,0,0,0],[3,0,0,0,0,0,0,0,0],
        [4,2,0,0,0,0,0,0,0],[4,2,0,0,0,0,0,0,0],[4,3,0,0,0,0,0,0,0],[4,3,0,0,0,0,0,0,0],
        [4,3,2,0,0,0,0,0,0],[4,3,2,0,0,0,0,0,0],[4,3,3,0,0,0,0,0,0],[4,3,3,0,0,0,0,0,0],
        [4,3,3,1,0,0,0,0,0],[4,3,3,1,0,0,0,0,0],[4,3,3,2,0,0,0,0,0],[4,3,3,2,0,0,0,0,0],
        [4,3,3,3,1,0,0,0,0],[4,3,3,3,1,0,0,0,0],[4,3,3,3,2,0,0,0,0],[4,3,3,3,2,0,0,0,0]
    ];

    window._mcUi = {
        lvlTargetClass: '',
        showNewClassPicker: false
    };

    // ================================================================
    // 3. МОДЕЛЬ ДАННЫХ И ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ МУЛЬТИКЛАССА
    // ================================================================
    function GET_MC_ROOM_MODE() {
        if (typeof window.GET_ROOM_META !== 'function') return 'dnd5e';
        const meta = window.GET_ROOM_META(CUR_ROOM());
        return (meta && meta.settings && meta.settings.mcMode) ? meta.settings.mcMode : 'dnd5e'; // 'dnd5e' | 'free' | 'off'
    }

    function SUBCLASS_MIN_LV(clsName) {
        if (['Жрец', 'Колдун', 'Чародей'].includes(clsName)) return 1;
        if (['Друид', 'Волшебник'].includes(clsName)) return 2;
        return 3;
    }

    function CLASS_HD_SIDES(clsName) {
        const hdStr = (clsName && gameData.classes && gameData.classes[clsName]?.hd) || '1к8';
        return parseInt(String(hdStr).match(/[кkd]\s*(\d+)/i)?.[1], 10) || 8;
    }

    function CHECK_SINGLE_CLASS_PREREQ(c, clsName) {
        const rule = MC_PREREQS[clsName];
        if (!rule) return { ok: true, text: '' };
        const vals = {
            str: c.str || c.baseStr || 10,
            dex: c.dex || c.baseDex || 10,
            con: c.con || c.baseCon || 10,
            intl: c.intl || c.baseInt || 10,
            wis: c.wis || c.baseWis || 10,
            cha: c.cha || c.baseCha || 10
        };
        const ok = (rule.mode === 'or')
            ? rule.reqs.some(([k, min]) => vals[k] >= min)
            : rule.reqs.every(([k, min]) => vals[k] >= min);
        return { ok, text: rule.text };
    }

    window.CHECK_MC_ELIGIBILITY = function(c, targetClass) {
        const mode = GET_MC_ROOM_MODE();
        if (!c || !gameData.classes[targetClass]) return { ok: false, reason: 'Неизвестный класс' };
        const list = window.GET_CHAR_CLASSES(c);
        if (list.some(cl => cl.name === targetClass)) return { ok: true, reason: '' };
        if (mode === 'off') return { ok: false, reason: 'Мультиклассы отключены Мастером в этой комнате' };
        if (mode === 'free') return { ok: true, reason: 'Свободный мультикласс (правило комнаты)' };

        // По PHB D&D 5e нужно соответствовать требованиям текущего стартового класса И нового класса
        const primary = list[0];
        if (primary) {
            const pChk = CHECK_SINGLE_CLASS_PREREQ(c, primary.name);
            if (!pChk.ok) {
                return { ok: false, reason: `Для мультикласса из «${primary.name}» требуется ${pChk.text}` };
            }
        }
        const nChk = CHECK_SINGLE_CLASS_PREREQ(c, targetClass);
        if (!nChk.ok) {
            return { ok: false, reason: `Требуется: ${nChk.text}` };
        }
        return { ok: true, reason: nChk.text };
    };

    window.GET_CHAR_CLASSES = function(c) {
        if (!c || !c.className) return [];
        const totalLv = Math.max(1, parseInt(c.level, 10) || 1);

        if (!Array.isArray(c.classes) || c.classes.length === 0) {
            return [{
                name: c.className,
                level: totalLv,
                subclass: c.subclass || '',
                subclassLocked: !!c.subclassLocked
            }];
        }

        const clean = c.classes
            .filter(cl => cl && cl.name && gameData.classes[cl.name] && (parseInt(cl.level, 10) || 0) > 0)
            .map((cl, idx) => ({
                name: cl.name,
                level: Math.max(1, parseInt(cl.level, 10) || 1),
                subclass: idx === 0 ? (cl.subclass || c.subclass || '') : (cl.subclass || ''),
                subclassLocked: idx === 0 ? !!(cl.subclassLocked || c.subclassLocked) : !!cl.subclassLocked
            }));

        if (!clean.length) {
            return [{ name: c.className, level: totalLv, subclass: c.subclass || '', subclassLocked: !!c.subclassLocked }];
        }
        return clean;
    };

    function SYNC_CHAR_CLASSES(c) {
        if (!c || !c.className) return [];
        const totalLv = Math.max(1, parseInt(c.level, 10) || 1);

        if (!Array.isArray(c.classes) || c.classes.length === 0) {
            c.classes = [{
                name: c.className,
                level: totalLv,
                subclass: c.subclass || '',
                subclassLocked: !!c.subclassLocked
            }];
        } else {
            // Синхронизируем основной класс и подкласс с c.classes[0]
            if (c.classes[0]) {
                if (c.subclass && !c.classes[0].subclass) c.classes[0].subclass = c.subclass;
                if (c.subclassLocked) c.classes[0].subclassLocked = true;
                c.className = c.classes[0].name;
                c.subclass = c.classes[0].subclass || '';
                c.subclassLocked = !!c.classes[0].subclassLocked;
            }
            // Нормализуем числа до сложения уровней.
            c.classes = c.classes
                .filter(cl => cl && gameData.classes[cl.name] && (parseInt(cl.level, 10) || 0) > 0)
                .map(cl => Object.assign({}, cl, { level: parseInt(cl.level, 10) }));
            if (!c.classes.length) {
                c.classes = [{ name: c.className, level: totalLv, subclass: c.subclass || '', subclassLocked: !!c.subclassLocked }];
            }
            const sum = c.classes.reduce((acc, cl) => acc + (parseInt(cl.level, 10) || 0), 0);
            if (sum !== totalLv) {
                if (sum < totalLv) {
                    c.classes[0].level += (totalLv - sum);
                } else {
                    // Уменьшаем с последнего класса при ручном снижении уровня
                    let diff = sum - totalLv;
                    for (let i = c.classes.length - 1; i >= 0 && diff > 0; i--) {
                        const minKeep = (i === 0) ? 1 : 0;
                        const canSub = Math.max(0, c.classes[i].level - minKeep);
                        const take = Math.min(canSub, diff);
                        c.classes[i].level -= take;
                        diff -= take;
                    }
                    c.classes = c.classes.filter(cl => cl.level > 0);
                }
            }
        }

        // Гарантируем _levelClasses для честного расчёта ХП по уровням
        if (!c._levelClasses || typeof c._levelClasses !== 'object') c._levelClasses = {};
        if (!c._levelClasses[1]) c._levelClasses[1] = c.classes[0].name;
        const assignedCounts = {};
        for (let lv = 1; lv <= totalLv; lv++) {
            const cn = c._levelClasses[lv];
            if (cn && c.classes.some(cl => cl.name === cn && (assignedCounts[cn] || 0) < cl.level)) {
                assignedCounts[cn] = (assignedCounts[cn] || 0) + 1;
            } else {
                c._levelClasses[lv] = null;
            }
        }
        for (let lv = 1; lv <= totalLv; lv++) {
            if (!c._levelClasses[lv]) {
                const needCls = c.classes.find(cl => (assignedCounts[cl.name] || 0) < cl.level) || c.classes[0];
                c._levelClasses[lv] = needCls.name;
                assignedCounts[needCls.name] = (assignedCounts[needCls.name] || 0) + 1;
            }
        }

        // Формируем суммарную строку Костей Хитов (например «3к10 + 2к6»)
        const hdBySides = {};
        c.classes.forEach(cl => {
            const s = CLASS_HD_SIDES(cl.name);
            hdBySides[s] = (hdBySides[s] || 0) + cl.level;
        });
        c.hitDice = Object.keys(hdBySides)
            .map(Number).sort((a, b) => b - a)
            .map(s => `${hdBySides[s]}к${s}`).join(' + ');

        return c.classes;
    }

    window.GET_CLASS_LEVEL = function(c, clsName) {
        const found = window.GET_CHAR_CLASSES(c).find(cl => cl.name === clsName);
        return found ? found.level : 0;
    };

    window.FORMAT_CHAR_CLASSES = function(c, includeSub = true) {
        const list = window.GET_CHAR_CLASSES(c);
        if (!list.length) return c?.className || '';
        if (list.length === 1) {
            const cl = list[0];
            return cl.name + (includeSub && cl.subclass ? ` (${cl.subclass})` : '');
        }
        return list.map(cl => `${cl.name} ${cl.level}${includeSub && cl.subclass ? ` (${cl.subclass})` : ''}`).join(' / ');
    };

    function GRANT_MULTICLASS_PROFICIENCIES(c, newClsName) {
        const p = MC_PROFS[newClsName];
        if (!p) return;
        if (!c.multiclassProficiencies) c.multiclassProficiencies = {};
        ['armor', 'weapons', 'tools'].forEach(key => {
            if (!Array.isArray(c.multiclassProficiencies[key])) c.multiclassProficiencies[key] = [];
        });
        if (!c._mcSkillGranted) c._mcSkillGranted = [];

        (p.armor || []).forEach(a => { if (!c.multiclassProficiencies.armor.includes(a)) c.multiclassProficiencies.armor.push(a); });
        (p.weapons || []).forEach(w => {
            if (!c.multiclassProficiencies.weapons.includes(w)) c.multiclassProficiencies.weapons.push(w);
            if (!c.weaponProficiencies) c.weaponProficiencies = [];
            if (!c.weaponProficiencies.includes(w)) c.weaponProficiencies.push(w);
        });
        (p.tools || []).forEach(t => {
            if (!c.multiclassProficiencies.tools.includes(t)) c.multiclassProficiencies.tools.push(t);
            if (!c.toolProficiencies) c.toolProficiencies = [];
            if (!c.toolProficiencies.includes(t)) c.toolProficiencies.push(t);
        });

        if (p.skillCount > 0 && !c._mcSkillGranted.includes(newClsName)) {
            c._mcSkillGranted.push(newClsName);
            c.bonusSkillSlots = (c.bonusSkillSlots || 0) + p.skillCount;
            c.skillsLocked = false;
        }

        const note = `<b>Мультикласс (${newClsName}):</b> ${p.text}`;
        if (!String(c.abilities || '').includes(`Мультикласс (${newClsName})`)) {
            c.abilities = (c.abilities ? c.abilities + '<br>• ' : '• ') + note;
        }
    }

    // ================================================================
    // 4. АВТОМАТИЧЕСКИЕ ХУКИ D&D 5e (ХП, КБ, ВЛАДЕНИЯ, ЯЧЕЙКИ, ЗАКЛИНАНИЯ, БОЙ)
    // ================================================================

    // A) Расчёт ХП с учётом кости хитов КАЖДОГО отдельного уровня (например Воин 1к10 + Волшебник 1к6)
    const _ORIG_RHP_MC = window.RHP;
    window.RHP = function(c) {
        if (!c || !c.className || !gameData.classes[c.className]) return;
        const classes = SYNC_CHAR_CLASSES(c);
        if (classes.length <= 1) return _ORIG_RHP_MC(c);

        const lv = Math.max(1, parseInt(c.level, 10) || 1);
        const cm = GM(c.con || 10);
        const startHd = CLASS_HD_SIDES(classes[0].name);

        if (!c._hpRolls || typeof c._hpRolls !== 'object') c._hpRolls = {};
        c._hpRolls[1] = startHd;
        c._hpClass = classes[0].name;

        for (let i = 2; i <= lv; i++) {
            const lvHd = CLASS_HD_SIDES(c._levelClasses[i] || classes[0].name);
            if (!c._hpRolls[i]) c._hpRolls[i] = Math.floor(lvHd / 2) + 1;
        }

        const isHillDwarf = (c.race === 'Дварф' && c.subrace === 'Холмовой') ? 1 : 0;
        const toughPerLv = (c.chosenFeats && c.chosenFeats.includes('Стойкий')) ? 2 : 0;

        let totalMax = 0;
        for (let i = 1; i <= lv; i++) {
            const rollVal = c._hpRolls[i] || CLASS_HD_SIDES(c._levelClasses[i] || classes[0].name);
            totalMax += Math.max(1, rollVal + cm) + isHillDwarf + toughPerLv;
        }

        // Учитываем зачарование «Жизненная сила» из crafting.js
        if (Array.isArray(c.inventory)) {
            c.inventory.forEach(it => { if (it && it.equipped && it.enchant && it.enchant.maxHpBonus) totalMax += Number(it.enchant.maxHpBonus) || 0; });
        }

        const oldMax = c.maxHp || totalMax;
        c.maxHp = totalMax;
        if (c.hp === undefined || c.hp === null || !c._hpInitialized) {
            c.hp = totalMax;
            c._hpInitialized = true;
        } else if (totalMax > oldMax) {
            c.hp += (totalMax - oldMax);
        } else if (c.hp > totalMax) {
            c.hp = totalMax;
        }
    };

    const _ORIG_AB_MC = window.AB;
    if (typeof _ORIG_AB_MC === 'function') {
        window.AB = function(c) {
            _ORIG_AB_MC(c);
            if (c && c.className) {
                SYNC_CHAR_CLASSES(c);
                // Монах без доспехов и щита получает бонус скорости от уровня Монаха
                const monkLv = window.GET_CLASS_LEVEL(c, 'Монах');
                if (monkLv >= 2) {
                    const hasArmorOrShield = (c.inventory || []).some(i => i && i.equipped && ((i.ac && i.type !== 'potion') || i.isShield));
                    if (!hasArmorOrShield) {
                        const mSpd = monkLv >= 18 ? 30 : (monkLv >= 14 ? 25 : (monkLv >= 10 ? 20 : (monkLv >= 6 ? 15 : 10)));
                        c.speed = (parseInt(c.speed, 10) || 30) + mSpd;
                    }
                }
                // Варвар 5+ (Быстрое передвижение, без тяжёлого доспеха)
                const barbLv = window.GET_CLASS_LEVEL(c, 'Варвар');
                if (barbLv >= 5) {
                    const hasHeavy = (c.inventory || []).some(i => i && i.equipped && i.ac && !i.isShield && (i.properties || '').toLowerCase().replace(/ё/g, 'е').includes('тяжелый'));
                    if (!hasHeavy) c.speed = (parseInt(c.speed, 10) || 30) + 10;
                }
            }
        };
    }

    // Б) Владения доспехами и щитами с учётом всех классов, подклассов Жреца и multiclassProficiencies
    const _ORIG_ARMOR_PROF_MC = window.HAS_ARMOR_PROF;
    window.HAS_ARMOR_PROF = function(c, armorProp) {
        if (typeof _ORIG_ARMOR_PROF_MC === 'function' && _ORIG_ARMOR_PROF_MC(c, armorProp)) return true;
        if (!c) return false;
        const prop = (armorProp || '').toLowerCase().replace(/ё/g, 'е');
        const classes = window.GET_CHAR_CLASSES(c);
        const mcArm = (c.multiclassProficiencies && Array.isArray(c.multiclassProficiencies.armor)) ? c.multiclassProficiencies.armor : [];

        if (prop.includes('тяжелый')) {
            if (classes.some(cl => cl.name === 'Жрец' && ['Война', 'Буря', 'Жизнь', 'Природа', 'Порядок'].includes(cl.subclass))) return true;
            return mcArm.includes('тяжелый');
        }
        if (prop.includes('средний')) {
            return mcArm.includes('средний') || mcArm.includes('тяжелый');
        }
        if (prop.includes('легкий')) {
            return mcArm.includes('легкий') || mcArm.includes('средний') || mcArm.includes('тяжелый');
        }
        if (prop.includes('щит')) {
            return mcArm.includes('щит');
        }
        return false;
    };

    // В) КБ: Защита без доспехов работает, если Варвар или Монах взят ВТОРЫМ классом
    const _ORIG_CAC_MC = window.CAC;
    if (typeof _ORIG_CAC_MC === 'function') {
        window.CAC = function(c) {
            let ac = _ORIG_CAC_MC(c);
            if (!c) return ac;
            const classes = window.GET_CHAR_CLASSES(c);
            if (classes.length <= 1) return ac;

            const inv = c.inventory || [];
            const hasArmor = inv.some(i => i && i.equipped && i.ac && !i.isShield && i.type !== 'potion');
            if (hasArmor) return ac;

            const hasShield = inv.some(i => i && i.equipped && (i.isShield || i.type === 'shield'));
            const shieldB = inv.reduce((s, i) => (i && i.equipped && (i.isShield || i.type === 'shield')) ? s + (parseInt(i.ac, 10) || 2) : s, 0);
            const extraB = inv.reduce((s, i) => {
                if (!i || !i.equipped) return s;
                let add = 0;
                if ((i.name || '').toLowerCase().replace(/ё/g, 'е').includes('кольцо защиты')) add += 1;
                if (i.enchant && i.enchant.acBonus) add += Number(i.enchant.acBonus) || 0;
                return s + add;
            }, 0);
            const dm = GM(c.dex || 10), cm = GM(c.con || 10), wm = GM(c.wis || 10);

            if (classes.some(cl => cl.name === 'Варвар')) ac = Math.max(ac, 10 + dm + cm + shieldB + extraB);
            if (!hasShield && classes.some(cl => cl.name === 'Монах')) ac = Math.max(ac, 10 + dm + wm + extraB);
            return ac;
        };
    }

    // Г) Общие ячейки заклинаний по PHB D&D 5e + отдельная Магия Договора Колдуна
    window.GET_MULTICLASS_SPELL_BREAKDOWN = function(c) {
        const reg = { 1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0,9:0 };
        const pact = { level: 0, count: 0, arcanum: [] };
        const classes = window.GET_CHAR_CLASSES(c);
        if (!classes.length) return { reg, pact, total: Object.assign({}, reg), casterClasses: [], isMultiCaster: false };

        const spellcastingClasses = classes.filter(cl => FULL_CASTERS.includes(cl.name) || (HALF_CASTERS.includes(cl.name) && cl.level >= 2));
        const warlock = classes.find(cl => cl.name === 'Колдун');

        if (spellcastingClasses.length === 1) {
            const cl = spellcastingClasses[0];
            const tbl = FULL_CASTERS.includes(cl.name) ? FULL_SLOT_TABLE : HALF_SLOT_TABLE;
            const row = tbl[Math.min(20, Math.max(1, cl.level)) - 1];
            for (let i = 0; i < 9; i++) reg[i + 1] = row[i] || 0;
        } else if (spellcastingClasses.length >= 2) {
            let effLv = 0;
            spellcastingClasses.forEach(cl => {
                if (FULL_CASTERS.includes(cl.name)) effLv += cl.level;
                else if (HALF_CASTERS.includes(cl.name)) effLv += Math.floor(cl.level / 2);
            });
            if (effLv > 0) {
                const row = FULL_SLOT_TABLE[Math.min(20, effLv) - 1];
                for (let i = 0; i < 9; i++) reg[i + 1] = row[i] || 0;
            }
        }

        if (warlock) {
            const wlv = warlock.level;
            pact.count = wlv >= 17 ? 4 : (wlv >= 11 ? 3 : (wlv >= 2 ? 2 : 1));
            pact.level = wlv >= 9 ? 5 : (wlv >= 7 ? 4 : (wlv >= 5 ? 3 : (wlv >= 3 ? 2 : 1)));
            if (wlv >= 11) pact.arcanum.push(6);
            if (wlv >= 13) pact.arcanum.push(7);
            if (wlv >= 15) pact.arcanum.push(8);
            if (wlv >= 17) pact.arcanum.push(9);
        }

        const total = Object.assign({}, reg);
        if (pact.count > 0 && pact.level > 0) total[pact.level] = (total[pact.level] || 0) + pact.count;
        pact.arcanum.forEach(alv => { total[alv] = (total[alv] || 0) + 1; });

        return {
            reg, pact, total,
            casterClasses: spellcastingClasses.concat(warlock ? [warlock] : []),
            isMultiCaster: (spellcastingClasses.length + (warlock ? 1 : 0)) >= 2
        };
    };

    window.GET_SPELL_SLOTS = function(c) {
        return window.GET_MULTICLASS_SPELL_BREAKDOWN(c).total;
    };

    window.NORMALIZE_WARLOCK_SLOTS = function(c) {
        if (!c) return;
        const br = window.GET_MULTICLASS_SPELL_BREAKDOWN(c);
        if (!br.pact.count) return;
        if (br.casterClasses.length === 1 && c.className === 'Колдун') {
            if (!c.usedSpellSlots) c.usedSpellSlots = {1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0,9:0};
            let spent = 0;
            for (let i = 1; i <= 5; i++) { spent += (c.usedSpellSlots[i] || 0); c.usedSpellSlots[i] = 0; }
            c.usedSpellSlots[br.pact.level] = Math.min(br.pact.count, spent);
        }
    };

    // Д) Заклинания для изучения: считаются ОТДЕЛЬНО для каждого маг-класса по его собственному уровню!
    function GET_CLASS_ONLY_KNOWN_MC(c) {
        const bonusSet = new Set([].concat(c._featBonusSpells || [], c._subclassBonusSpells || []));
        return (c.knownSpells || []).filter(n => !bonusSet.has(n));
    }

    function BUILD_MC_SPELL_GROUPS(char) {
        const classes = window.GET_CHAR_CLASSES(char);
        if (!classes.length || !gameData.knownSpellsTable) return { groups: [], totalNeed: 0 };

        const allKnown = char.knownSpells || [];
        const classKnown = GET_CLASS_ONLY_KNOWN_MC(char);
        const groups = [];
        let totalNeed = 0;
        const multi = classes.length > 1;

        classes.forEach(cl => {
            const tbl = gameData.knownSpellsTable[cl.name];
            if (!tbl) return;
            const cfg = tbl[Math.min(20, Math.max(1, cl.level))];
            if (!cfg) return;
            const prefix = multi ? `[${cl.name} ур.${cl.level}] ` : '';

            if (cl.name === 'Колдун') {
                const knownCant = classKnown.filter(n => gameData.spells.some(s => s.name === n && s.level === 0 && s.classes.includes('Колдун'))).length;
                const needCant = Math.max(0, (cfg[0] || 0) - knownCant);
                if (needCant > 0) {
                    const avail = gameData.spells.filter(s => s.classes.includes('Колдун') && s.level === 0 && !allKnown.includes(s.name));
                    const take = Math.min(needCant, avail.length);
                    if (take > 0) { groups.push({ id: `mc_w_0`, title: `${prefix}Заговоры Колдуна (до ${take})`, max: take, spells: avail }); totalNeed += take; }
                }
                const maxPactLv = cl.level >= 9 ? 5 : cl.level >= 7 ? 4 : cl.level >= 5 ? 3 : cl.level >= 3 ? 2 : 1;
                const knownPact = classKnown.filter(n => gameData.spells.some(s => s.name === n && s.classes.includes('Колдун') && s.level >= 1 && s.level <= 5)).length;
                const needPact = Math.max(0, (cfg[1] || 0) - knownPact);
                if (needPact > 0) {
                    const avail = gameData.spells.filter(s => s.classes.includes('Колдун') && s.level >= 1 && s.level <= maxPactLv && !allKnown.includes(s.name))
                        .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
                    const take = Math.min(needPact, avail.length);
                    if (take > 0) { groups.push({ id: `mc_w_pact`, title: `${prefix}Заклинания Договора 1–${maxPactLv} кр. (до ${take})`, max: take, spells: avail }); totalNeed += take; }
                }
                for (let arcLv = 6; arcLv <= 9; arcLv++) {
                    if (!cfg[arcLv]) continue;
                    const knownArc = classKnown.filter(n => gameData.spells.some(s => s.name === n && s.classes.includes('Колдун') && s.level === arcLv)).length;
                    const needArc = Math.max(0, cfg[arcLv] - knownArc);
                    if (needArc > 0) {
                        const avail = gameData.spells.filter(s => s.classes.includes('Колдун') && s.level === arcLv && !allKnown.includes(s.name));
                        const take = Math.min(needArc, avail.length);
                        if (take > 0) { groups.push({ id: `mc_w_arc_${arcLv}`, title: `${prefix}Арканум ${arcLv} кр. (до ${take})`, max: take, spells: avail }); totalNeed += take; }
                    }
                }
            } else {
                const clsSpells = gameData.spells.filter(sp => sp.classes.includes(cl.name));
                Object.keys(cfg).map(Number).sort((a, b) => a - b).forEach(lvInt => {
                    const targetCnt = cfg[lvInt] || 0;
                    if (targetCnt <= 0) return;
                    const knownCnt = classKnown.filter(n => clsSpells.some(sp => sp.name === n && sp.level === lvInt)).length;
                    const need = Math.max(0, targetCnt - knownCnt);
                    if (need > 0) {
                        const avail = clsSpells.filter(sp => sp.level === lvInt && !allKnown.includes(sp.name)).sort((a, b) => a.name.localeCompare(b.name));
                        const take = Math.min(need, avail.length);
                        if (take > 0) {
                            groups.push({
                                id: `mc_${cl.name}_${lvInt}`,
                                title: `${prefix}${lvInt === 0 ? 'Заговоры' : lvInt + '-й круг'} (до ${take})`,
                                max: take,
                                spells: avail
                            });
                            totalNeed += take;
                        }
                    }
                });
            }
        });

        return { groups, totalNeed };
    }

    window.GET_KNOWN_SPELLS_DEFICIT = function(c) {
        return BUILD_MC_SPELL_GROUPS(c).totalNeed;
    };

    window.OPEN_SPELL_SELECTION = function() {
        const csList = GC(), char = csList[PI];
        if (!char) return;
        if (!char.classLocked) { showMessage('🔒 Сначала сохраните класс', 'Нажмите «🔒 Сохранить класс», прежде чем выбирать заклинания!'); return; }

        const { groups, totalNeed } = BUILD_MC_SPELL_GROUPS(char);
        if (totalNeed <= 0 || !groups.length) {
            char._spellsOffered = true;
            SC(csList);
            showMessage('✅ Все заклинания выбраны', 'Все доступные для ваших классов и уровней заклинания уже изучены.');
            ROS();
            return;
        }

        document.getElementById('spell-choice-title').textContent = `Изучение заклинаний (${window.FORMAT_CHAR_CLASSES(char, false)})`;
        document.getElementById('spell-choice-info').textContent = `Отметьте нужные заклинания в каждой категории (доступно всего: ${totalNeed}):`;

        let listHtml = '<div style="display:flex; flex-direction:column; gap:10px; text-align:left;">';
        groups.forEach(g => {
            listHtml += `<div style="background:var(--ui-panel2, #181715); border:1px solid var(--ui-border, #3e372f); border-radius:8px; padding:9px;">
                <div style="display:flex; justify-content:space-between; align-items:center; color:var(--ui-accent, #d2b278); font-weight:bold; margin-bottom:6px;">
                    <span>${ESC(g.title)}</span><small id="sp-cnt-${ESC(g.id)}" style="color:var(--ui-muted, #aaa);">0 / ${g.max}</small>
                </div><div style="display:flex; flex-direction:column; gap:4px;">`;
            g.spells.forEach(sp => {
                listHtml += `<label style="display:flex; align-items:flex-start; padding:6px 8px; background:var(--ui-panel, #24211d); border-radius:6px; cursor:pointer; font-size:0.85em;">
                    <input type="checkbox" class="spell-check-grouped" data-group="${ESC(g.id)}" data-max="${g.max}" value="${ESC(sp.name)}" style="width:auto; margin-right:8px; margin-top:3px;">
                    <div><b>${ESC(sp.name)}</b> <span style="color:var(--ui-accent, #d2b278);">(${sp.level === 0 ? 'заговор' : sp.level + ' круг'})</span><br><small style="color:var(--ui-muted, #aaa);">${ESC(sp.desc)}</small></div>
                </label>`;
            });
            listHtml += '</div></div>';
        });
        listHtml += '</div>';

        const listEl = document.getElementById('spell-choice-list');
        listEl.innerHTML = listHtml;

        listEl.querySelectorAll('.spell-check-grouped').forEach(cb => {
            cb.addEventListener('change', function() {
                const gid = this.getAttribute('data-group');
                const max = parseInt(this.getAttribute('data-max'), 10) || 1;
                const checked = listEl.querySelectorAll(`.spell-check-grouped[data-group="${gid}"]:checked`);
                if (checked.length > max) { this.checked = false; return; }
                const cntEl = document.getElementById('sp-cnt-' + gid);
                if (cntEl) cntEl.textContent = `${checked.length} / ${max}`;
            });
        });

        document.getElementById('spell-choice-confirm').onclick = function() {
            const allChecked = listEl.querySelectorAll('.spell-check-grouped:checked');
            if (!allChecked.length) { showMessage('Ошибка', 'Выберите хотя бы одно заклинание.'); return; }
            const freshCs = GC(), freshChar = freshCs[PI];
            if (!freshChar) return;
            if (!freshChar.knownSpells) freshChar.knownSpells = [];
            Array.from(allChecked).forEach(cb => { if (!freshChar.knownSpells.includes(cb.value)) freshChar.knownSpells.push(cb.value); });
            if (window.GET_KNOWN_SPELLS_DEFICIT(freshChar) <= 0) freshChar._spellsOffered = true;
            SC(freshCs);
            closeModal('spell-choice-modal');
            ROS(); RMC();
        };
        OM('spell-choice-modal');
    };

    // Е) Подклассовые заклинания для ВСЕХ классов персонажа
    window.ADD_SUBCLASS_SPELLS = function(c) {
        if (!c || !gameData.classSubSpells) return;
        const classes = window.GET_CHAR_CLASSES(c);
        if (!c.knownSpells) c.knownSpells = [];
        if (!c._subclassBonusSpells) c._subclassBonusSpells = [];
        const aliasMap = { 'Сон': 'Усыпление' };
        let added = false;

        classes.forEach(cl => {
            if (!cl.subclass) return;
            const byLv = gameData.classSubSpells[cl.name]?.[cl.subclass];
            if (!byLv) return;
            Object.entries(byLv).forEach(([reqLv, spArr]) => {
                if (cl.level >= parseInt(reqLv, 10)) {
                    (spArr || []).forEach(rawName => {
                        const spName = aliasMap[rawName] || rawName;
                        if (gameData.spells.some(s => s.name === spName)) {
                            if (!c.knownSpells.includes(spName)) { c.knownSpells.push(spName); added = true; }
                            if (!c._subclassBonusSpells.includes(spName)) { c._subclassBonusSpells.push(spName); added = true; }
                        }
                    });
                }
            });
        });
        if (added) { const cs = GC(); cs[PI] = c; SC(cs); }
    };

    // Ж) Классовые умения и ASI/Черты открываются по ИНДИВИДУАЛЬНОМУ уровню каждого класса!
    window.CHECK_CLASS_FEATURES = function(c) {
        if (!c || !c.className) return;
        const classes = SYNC_CHAR_CLASSES(c);
        if (!c.pendingChoices) c.pendingChoices = [];
        if (!c._completedChoices) c._completedChoices = [];
        const multi = classes.length > 1;

        classes.forEach((cl, idx) => {
            let featLevels = [4, 8, 12, 16, 19];
            if (cl.name === 'Воин') featLevels = [4, 6, 8, 12, 14, 16, 19];
            if (cl.name === 'Плут') featLevels = [4, 8, 10, 12, 16, 19];

            featLevels.forEach(lvl => {
                const legacyLbl = 'ASI/Черта (ур.' + lvl + ')';
                const label = (idx === 0) ? legacyLbl : `ASI/Черта (${cl.name} ур.${lvl})`;
                if (cl.level >= lvl && !c.pendingChoices.some(p => p.label === label) && !c._completedChoices.includes(label)) {
                    c.pendingChoices.push({ type: 'asi_or_feat', label, count: 1, options: [] });
                }
            });

            if (gameData.classFeatures && gameData.classFeatures[cl.name]) {
                gameData.classFeatures[cl.name].forEach(f => {
                    const label = (idx === 0 || !multi) ? f.label : `${f.label} (${cl.name})`;
                    if (cl.level >= f.level && !c.pendingChoices.some(p => p.label === label || p.label === f.label) && !c._completedChoices.includes(label) && !c._completedChoices.includes(f.label)) {
                        c.pendingChoices.push(Object.assign({}, f, { label }));
                    }
                });
            }
        });
    };

    // З) Дополнительная атака в бою (не складывается между классами — берётся максимум)
    window.GET_MAX_ATTACKS_PER_ACTION = function(c) {
        if (!c) return 1;
        const classes = window.GET_CHAR_CLASSES(c);
        let best = 1;
        classes.forEach(cl => {
            if (cl.name === 'Воин') best = Math.max(best, cl.level >= 20 ? 4 : (cl.level >= 11 ? 3 : (cl.level >= 5 ? 2 : 1)));
            else if (['Варвар', 'Паладин', 'Следопыт', 'Монах'].includes(cl.name) && cl.level >= 5) best = Math.max(best, 2);
        });
        return best;
    };

    // И) Короткий отдых: восстанавливает ячейки Договора Колдуна и Магическое восстановление Волшебника даже если они — второй класс!
    const _ORIG_DSR_MC = window.DSR;
    if (typeof _ORIG_DSR_MC === 'function') {
        window.DSR = function() {
            const cBefore = GC()[PI];
            const prevUsed = cBefore ? Object.assign({}, cBefore.usedSpellSlots || {}) : {};
            const prevArcane = cBefore ? !!cBefore.arcaneRecoveryUsed : false;
            _ORIG_DSR_MC();

            const cs = GC(), c = cs[PI];
            if (!c) return;
            const br = window.GET_MULTICLASS_SPELL_BREAKDOWN(c);
            const classes = window.GET_CHAR_CLASSES(c);
            if (classes.length <= 1) return;

            let changed = false;
            const extraNotes = [];
            if (!c.usedSpellSlots) c.usedSpellSlots = {1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0,9:0};

            // Восстанавливаем ячейки Магии Договора (Колдун)
            if (br.pact.count > 0 && br.pact.level > 0 && c.className !== 'Колдун') {
                const curU = c.usedSpellSlots[br.pact.level] || 0;
                const restore = Math.min(curU, br.pact.count);
                if (restore > 0) {
                    c.usedSpellSlots[br.pact.level] = Math.max(0, curU - restore);
                    changed = true;
                    extraNotes.push(`✨ Магия Договора (Колдун): восстановлено ${restore} яч. ${br.pact.level}-го круга.`);
                }
            }

            // Магическое восстановление (Волшебник как второй класс)
            const wizLv = window.GET_CLASS_LEVEL(c, 'Волшебник');
            if (wizLv >= 1 && c.className !== 'Волшебник' && !prevArcane) {
                let budget = Math.ceil(wizLv / 2);
                const recList = [];
                for (let sLv = Math.min(5, budget); sLv >= 1; sLv--) {
                    while ((c.usedSpellSlots[sLv] || 0) > 0 && budget >= sLv) {
                        c.usedSpellSlots[sLv]--;
                        budget -= sLv;
                        recList.push(sLv + ' кр.');
                    }
                }
                if (recList.length) {
                    c.arcaneRecoveryUsed = true;
                    changed = true;
                    extraNotes.push(`🔮 Магическое восстановление (Волшебник ${wizLv}): возвращены ${recList.join(', ')}.`);
                }
            }

            if (changed) {
                SC(cs); RMC();
                const mb = document.getElementById('message-body');
                if (mb && extraNotes.length) mb.innerHTML += '<br><br>' + extraNotes.join('<br>');
            }
        };
    }

    // К) Карточка героя (RMC) и список отряда (RPL) показывают все классы («Воин 3 / Жрец 2»)
    const _ORIG_RMC_MC = window.RMC;
    if (typeof _ORIG_RMC_MC === 'function') {
        window.RMC = function() {
            _ORIG_RMC_MC();
            const c = GC()[PI];
            if (!c) return;
            const classes = window.GET_CHAR_CLASSES(c);
            if (classes.length > 1) {
                const subEl = document.getElementById('main-char-subtitle');
                if (subEl) {
                    subEl.textContent = `${c.race || ''}${c.subrace ? ` (${c.subrace})` : ''} | ${window.FORMAT_CHAR_CLASSES(c, false)} | Ур. ${c.level || 1}`;
                }
            }
        };
    }

    // ================================================================
    // 5. ВЫБОР КЛАССА ПРИ ПОВЫШЕНИИ УРОВНЯ (XP → LEVEL UP)
    // ================================================================
    function BUILD_MC_LEVELUP_UNLOCKS(c, chosenCls, nextTotalLv) {
        const classes = window.GET_CHAR_CLASSES(c);
        const existing = classes.find(cl => cl.name === chosenCls);
        const isNewCls = !existing;
        const nextClsLv = existing ? (existing.level + 1) : 1;
        const items = [];

        const oldPb = GPB(nextTotalLv - 1), newPb = GPB(nextTotalLv);
        if (newPb > oldPb) items.push(`📈 Общий Бонус мастерства вырастет: <b>+${oldPb} → +${newPb}</b>`);

        if (isNewCls && MC_PROFS[chosenCls]) {
            items.push(`🎭 <b>Новый класс (${chosenCls} ур. 1):</b> ${ESC(MC_PROFS[chosenCls].text)}`);
        }

        if (nextClsLv === SUBCLASS_MIN_LV(chosenCls) && !(existing && existing.subclass)) {
            items.push(`🌟 Откроется выбор <b>Подкласса (${chosenCls})</b>`);
        }

        let featLvs = [4, 8, 12, 16, 19];
        if (chosenCls === 'Воин') featLvs = [4, 6, 8, 12, 14, 16, 19];
        if (chosenCls === 'Плут') featLvs = [4, 8, 10, 12, 16, 19];
        if (featLvs.includes(nextClsLv)) {
            items.push(`🌟 Откроется <b>Повышение характеристик (+2) или Черта</b> (${chosenCls} ур.${nextClsLv})`);
        }

        if (gameData.classFeatures && gameData.classFeatures[chosenCls]) {
            gameData.classFeatures[chosenCls]
                .filter(f => f.level === nextClsLv)
                .forEach(f => items.push(`⚡ Умение (${chosenCls}): <b>${ESC(f.label)}</b>`));
        }

        // Предпросмотр ячеек магии с учётом мультикласса
        const simClasses = JSON.parse(JSON.stringify(classes));
        const simEx = simClasses.find(x => x.name === chosenCls);
        if (simEx) simEx.level += 1; else simClasses.push({ name: chosenCls, level: 1, subclass: '' });
        const simChar = Object.assign({}, c, { level: nextTotalLv, classes: simClasses });

        const oldSlots = window.GET_SPELL_SLOTS(c);
        const newSlots = window.GET_SPELL_SLOTS(simChar);
        const diffs = [];
        for (let i = 1; i <= 9; i++) {
            if ((newSlots[i] || 0) > (oldSlots[i] || 0)) diffs.push(`${i} кр.: ${oldSlots[i] || 0}→${newSlots[i]}`);
        }
        if (diffs.length) items.push(`💎 Новые ячейки магии: <b>${diffs.join(', ')}</b>`);

        const spDef = window.GET_KNOWN_SPELLS_DEFICIT(simChar);
        if (spDef > 0) items.push(`✨ Доступно новых заклинаний: <b>${spDef}</b>`);

        if (nextClsLv === 5 && ['Варвар', 'Воин', 'Монах', 'Паладин', 'Следопыт'].includes(chosenCls)) {
            items.push('⚔️ <b>Дополнительная атака</b> (2 атаки за Действие)');
        }
        return items;
    }

    window.MC_SET_LVLUP_CLASS = function(clsName) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const chk = window.CHECK_MC_ELIGIBILITY(c, clsName);
        if (!chk.ok) { showMessage('🔒 Недоступно', chk.reason); return; }
        window._mcUi.lvlTargetClass = clsName;
        // Сбрасываем предварительный бросок ХП, если сменилась кость хитов
        if (c._pendingHpRollCls && c._pendingHpRollCls !== clsName) {
            delete c._pendingHpRollFor;
            delete c._pendingHpRollVal;
            delete c._pendingHpRollCls;
            SC(cs);
        }
        window.OPEN_LEVEL_UP_MODAL();
    };

    window.OPEN_LEVEL_UP_MODAL = function() {
        const cs = GC(), c = cs[PI];
        if (!c || !window.CAN_HERO_LEVEL_UP(c)) return;

        const classes = SYNC_CHAR_CLASSES(c);
        const curLv = Math.max(1, parseInt(c.level, 10) || 1);
        const nextLv = curLv + 1;
        const mcMode = GET_MC_ROOM_MODE();

        if (!window._mcUi.lvlTargetClass || !gameData.classes[window._mcUi.lvlTargetClass] || (mcMode === 'off' && window._mcUi.lvlTargetClass !== classes[0].name)) {
            window._mcUi.lvlTargetClass = classes[0].name;
        }
        const chosenCls = window._mcUi.lvlTargetClass;
        const existingCls = classes.find(cl => cl.name === chosenCls);
        const nextClsLv = existingCls ? (existingCls.level + 1) : 1;

        const hd = CLASS_HD_SIDES(chosenCls);
        const avgRoll = Math.floor(hd / 2) + 1;
        const cm = GM(c.con || 10);
        const hillBonus = (c.race === 'Дварф' && c.subrace === 'Холмовой') ? 1 : 0;
        const toughBonus = (c.chosenFeats && c.chosenFeats.includes('Стойкий')) ? 2 : 0;
        const extraFlat = hillBonus + toughBonus;

        const avgGain = Math.max(1, avgRoll + cm) + extraFlat;
        const rolledDie = (c._pendingHpRollFor === nextLv && c._pendingHpRollCls === chosenCls && c._pendingHpRollVal) ? c._pendingHpRollVal : null;
        const rolledGain = rolledDie ? (Math.max(1, rolledDie + cm) + extraFlat) : null;
        const unlocks = BUILD_MC_LEVELUP_UNLOCKS(c, chosenCls, nextLv);

        let modal = document.getElementById('progression-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal'; modal.id = 'progression-modal'; modal.style.zIndex = '96300';
            modal.innerHTML = `<div class="modal-content" id="progression-modal-content" style="max-width:700px; width:95%;"></div>`;
            modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('active'); });
            document.body.appendChild(modal);
        }
        const cont = document.getElementById('progression-modal-content');
        cont.style.maxWidth = '700px';

        // Выбор класса на этот уровень (текущие классы + кнопка «+ Мультикласс»)
        const curClsBtns = classes.map(cl => `
            <button class="btn-small ${chosenCls === cl.name ? 'btn-save' : ''}" style="padding:7px 12px;"
                onclick="MC_SET_LVLUP_CLASS('${ESC_JS(cl.name)}')">
                ⬆️ ${ESC(cl.name)} (${cl.level} → ${cl.level + 1}) • 1к${CLASS_HD_SIDES(cl.name)}
            </button>`).join('');

        const otherClassNames = Object.keys(gameData.classes).filter(cn => !classes.some(cl => cl.name === cn));
        let mcGridHTML = '';
        if (mcMode !== 'off' && window._mcUi.showNewClassPicker) {
            mcGridHTML = `
                <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--ui-border,#3e372f); display:grid; grid-template-columns:repeat(auto-fill, minmax(185px, 1fr)); gap:6px;">
                    ${otherClassNames.map(cn => {
                        const chk = window.CHECK_MC_ELIGIBILITY(c, cn);
                        const isSel = chosenCls === cn;
                        return `
                            <button class="btn-small ${isSel ? 'btn-save' : ''}" ${!chk.ok ? 'disabled style="opacity:0.42; text-align:left; padding:6px 8px;"' : 'style="text-align:left; padding:6px 8px;"'}
                                title="${ESC(chk.reason || MC_PROFS[cn]?.text || '')}"
                                onclick="MC_SET_LVLUP_CLASS('${ESC_JS(cn)}')">
                                <b>${ESC(cn)}</b> <small>(1к${CLASS_HD_SIDES(cn)})</small><br>
                                <small style="color:${chk.ok ? '#86efac' : '#f2a3a3'}; font-size:0.72rem !important;">
                                    ${chk.ok ? (MC_PREREQS[cn]?.text || 'Доступно') : `🔒 ${chk.reason}`}
                                </small>
                            </button>`;
                    }).join('')}
                </div>`;
        }

        const bonusBreakdown = [cm !== 0 ? `Тел ${MS(cm)}` : null, hillBonus ? 'Холм. дварф +1' : null, toughBonus ? 'Стойкий +2' : null].filter(Boolean).join(', ');

        cont.innerHTML = `
            <h2 style="margin-top:0;">🎉 Повышение уровня: ${curLv} → ${nextLv}</h2>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:9px; padding:11px 13px; margin-bottom:11px; text-align:left;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:7px;">
                    <b style="color:var(--ui-accent,#d2b278); font-size:0.88rem;">🎭 В какой класс вложить этот уровень:</b>
                    ${mcMode !== 'off' ? `<button class="btn-small" style="padding:3px 9px; font-size:0.78rem;" onclick="window._mcUi.showNewClassPicker=!window._mcUi.showNewClassPicker; OPEN_LEVEL_UP_MODAL();">${window._mcUi.showNewClassPicker ? '▲ Скрыть новые классы' : '➕ Добавить новый класс (Мультикласс)'}</button>` : ''}
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">${curClsBtns}</div>
                ${mcGridHTML}
            </div>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:11px 13px; margin-bottom:11px; text-align:left; font-size:0.88rem;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:5px;">
                    Что откроет «${ESC(chosenCls)}» (ур. ${nextClsLv}):
                </div>
                ${unlocks.length
                    ? unlocks.map(u => `<div style="margin:3px 0;">• ${u}</div>`).join('')
                    : `<div style="color:var(--ui-muted,#aaa);">• Прирост максимума ХП и +1 Кость Хитов (1к${hd})</div>`}
            </div>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:9px; padding:11px 13px; margin-bottom:13px; text-align:left;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:6px;">❤️ Прирост ХП за уровень «${ESC(chosenCls)}» (кость 1к${hd}${bonusBreakdown ? ' • ' + bonusBreakdown : ''}):</div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <button class="btn-save" style="padding:10px;" onclick="CONFIRM_HERO_LEVEL_UP('avg')">
                        📊 Среднее (D&D 5e)<br><small>+${avgGain} ХП (кость: ${avgRoll})</small>
                    </button>
                    ${rolledDie
                        ? `<button class="btn-cast" style="padding:10px;" onclick="CONFIRM_HERO_LEVEL_UP('roll')">
                            ✅ Взять бросок: +${rolledGain} ХП<br><small>Выпало ${rolledDie} на 1к${hd}</small>
                           </button>`
                        : `<button class="btn-cast" style="padding:10px;" onclick="ROLL_LEVEL_UP_HP_DIE()">
                            🎲 Бросить 1к${hd}<br><small>Рискнуть ради макс. ХП</small>
                           </button>`}
                </div>
            </div>

            <div style="text-align:right;">
                <button onclick="document.getElementById('progression-modal').classList.remove('active')">Позже</button>
            </div>
        `;
        modal.classList.add('active');
    };

    window.ROLL_LEVEL_UP_HP_DIE = function() {
        const cs = GC(), c = cs[PI];
        if (!c || !window.CAN_HERO_LEVEL_UP(c)) return;
        const nextLv = Math.max(1, parseInt(c.level, 10) || 1) + 1;
        const chosenCls = window._mcUi.lvlTargetClass || c.className;
        if (!window.CHECK_MC_ELIGIBILITY(c, chosenCls).ok) return;
        if (c._pendingHpRollFor === nextLv && c._pendingHpRollCls === chosenCls && c._pendingHpRollVal) return;
        const hd = CLASS_HD_SIDES(chosenCls);
        c._pendingHpRollFor = nextLv;
        c._pendingHpRollCls = chosenCls;
        c._pendingHpRollVal = Math.floor(Math.random() * hd) + 1;
        SC(cs);
        window.OPEN_LEVEL_UP_MODAL();
    };

    window.CONFIRM_HERO_LEVEL_UP = function(mode) {
        const cs = GC(), c = cs[PI];
        if (!c || !window.CAN_HERO_LEVEL_UP(c)) return;

        const classes = SYNC_CHAR_CLASSES(c);
        const curLv = Math.max(1, parseInt(c.level, 10) || 1);
        const nextLv = curLv + 1;
        const chosenCls = window._mcUi.lvlTargetClass || classes[0].name;
        const eligibility = window.CHECK_MC_ELIGIBILITY(c, chosenCls);
        if (!eligibility.ok) { showMessage('🔒 Недоступно', eligibility.reason); return; }
        const hd = CLASS_HD_SIDES(chosenCls);

        const chosenDie = (mode === 'roll' && c._pendingHpRollFor === nextLv && c._pendingHpRollCls === chosenCls && c._pendingHpRollVal)
            ? c._pendingHpRollVal
            : (Math.floor(hd / 2) + 1);

        if (!c._hpRolls || typeof c._hpRolls !== 'object') c._hpRolls = { 1: CLASS_HD_SIDES(classes[0].name) };
        if (!c._levelClasses || typeof c._levelClasses !== 'object') c._levelClasses = { 1: classes[0].name };

        const existing = classes.find(cl => cl.name === chosenCls);
        if (existing) {
            existing.level += 1;
        } else {
            classes.push({ name: chosenCls, level: 1, subclass: '', subclassLocked: false });
            GRANT_MULTICLASS_PROFICIENCIES(c, chosenCls);
        }

        c.classes = classes;
        c._levelClasses[nextLv] = chosenCls;
        c._hpRolls[nextLv] = chosenDie;
        delete c._pendingHpRollFor;
        delete c._pendingHpRollVal;
        delete c._pendingHpRollCls;

        const oldMaxHp = c.maxHp || 10;
        c.level = nextLv;
        c._spellsOffered = false;

        AB(c);
        RHP(c);
        ADD_SUBCLASS_SPELLS(c);
        CHECK_CLASS_FEATURES(c);

        const hpGained = Math.max(1, (c.maxHp || oldMaxHp) - oldMaxHp);
        SC(cs);

        const st = GET_MAP_STATE();
        const myTok = st && st.tokens && st.tokens.find(t => t.isPlayer && t.charIdx === PI);
        if (myTok) { myTok.hp = c.hp; myTok.maxHp = c.maxHp; myTok.ac = CAC(c); SAVE_MAP_STATE(st); }

        window._mcUi.showNewClassPicker = false;
        document.getElementById('progression-modal')?.classList.remove('active');
        LOG_COMBAT_TO_CHAT(`🎉 получает уровень ${nextLv} (${window.FORMAT_CHAR_CLASSES(c, false)} • +${hpGained} макс. ХП)!`);
        RMC(); RPL();
        if (typeof RENDER_MAP_AREA === 'function') RENDER_MAP_AREA();

        const needsSub = c.classes.some(cl => cl.level >= SUBCLASS_MIN_LV(cl.name) && !cl.subclass);
        const hasPending = (c.pendingChoices || []).some(p => ['asi_or_feat', 'feat', 'expertise'].includes(p.type))
            || needsSub
            || window.GET_KNOWN_SPELLS_DEFICIT(c) > 0;

        if (window.CAN_HERO_LEVEL_UP(c)) {
            window.OPEN_LEVEL_UP_MODAL();
        } else if (hasPending) {
            window._sheetTab = 'main';
            OCS();
        } else {
            showMessage(`🎉 Уровень ${nextLv}!`, `Вы развили класс <b>${ESC(chosenCls)}</b> (+${hpGained} макс. ХП).<br>Текущая сборка: <b>${ESC(window.FORMAT_CHAR_CLASSES(c, true))}</b>.`);
        }
    };

    // ================================================================
    // 6. РУЧНОЕ УПРАВЛЕНИЕ МУЛЬТИКЛАССАМИ И ПОДКЛАССАМИ В ЛИСТЕ ПЕРСОНАЖА (OCS)
    // ================================================================
    window.MC_SET_SECONDARY_SUBCLASS = function(clsIdx, val) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        SYNC_CHAR_CLASSES(c);
        if (c.classes[clsIdx]) {
            c.classes[clsIdx].subclass = val;
            if (clsIdx === 0) c.subclass = val;
            SC(cs); ROS();
        }
    };

    window.MC_LOCK_SECONDARY_SUBCLASS = function(clsIdx) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        SYNC_CHAR_CLASSES(c);
        if (c.classes[clsIdx] && c.classes[clsIdx].subclass) {
            c.classes[clsIdx].subclassLocked = true;
            if (clsIdx === 0) c.subclassLocked = true;
            ADD_SUBCLASS_SPELLS(c);
            AB(c);
            SC(cs); RMC(); ROS();
        }
    };

    window.MC_SHEET_ADD_CLASS_MANUAL = function() {
        const sel = document.getElementById('mc-sheet-add-select');
        const clsName = sel ? sel.value : '';
        if (!clsName) return;
        const cs = GC(), c = cs[PI];
        if (!c) return;

        const canEditLv = (typeof window.CAN_EDIT_GAME_VALUES === 'function') ? window.CAN_EDIT_GAME_VALUES() : IS_GM();
if (!canEditLv) { showMessage('🔒 Защита уровня', 'Повышать уровень и брать мультикласс можно через накопленный опыт (XP) или с помощью Мастера.'); return; }

        const chk = window.CHECK_MC_ELIGIBILITY(c, clsName);
        if (!chk.ok) { showMessage('🔒 Требования не выполнены', chk.reason); return; }

        const classes = SYNC_CHAR_CLASSES(c);
        if (classes.some(cl => cl.name === clsName)) return;

        // Если текущий уровень >= 2 и есть свободный уровень у основного класса — спрашиваем, перераспределить или повысить общий уровень
        const curLv = Math.max(1, parseInt(c.level, 10) || 1);
        if (curLv >= 20) { showMessage('⚠️ Максимум 20 уровень', 'Суммарный уровень персонажа не может превышать 20.'); return; }

        const nextLv = curLv + 1;
        const hd = CLASS_HD_SIDES(clsName);
        classes.push({ name: clsName, level: 1, subclass: '', subclassLocked: false });
        c.classes = classes;
        c.level = nextLv;
        c._levelClasses[nextLv] = clsName;
        if (!c._hpRolls) c._hpRolls = { 1: CLASS_HD_SIDES(classes[0].name) };
        c._hpRolls[nextLv] = Math.floor(hd / 2) + 1;
        c._spellsOffered = false;

        GRANT_MULTICLASS_PROFICIENCIES(c, clsName);
        AB(c); RHP(c); ADD_SUBCLASS_SPELLS(c); CHECK_CLASS_FEATURES(c);
        SC(cs); RMC(); ROS();
    };

    window.MC_SHEET_STEP_CLASS_LV = function(clsIdx, delta) {
        const cs = GC(), c = cs[PI];
        if (!c) return;

        const canEditLv = (typeof window.CAN_EDIT_GAME_VALUES === 'function') ? window.CAN_EDIT_GAME_VALUES() : IS_GM();
        if (!canEditLv) { showMessage('🔒 Защита уровня', 'Повышать уровень и брать мультикласс можно через накопленный опыт (XP) или с помощью Мастера.'); return; }
        
        const classes = SYNC_CHAR_CLASSES(c);
        const cl = classes[clsIdx];
        if (!cl) return;

        const curTotal = Math.max(1, parseInt(c.level, 10) || 1);
        if (delta > 0) {
            if (curTotal >= 20) return;
            cl.level += 1;
            const nextLv = curTotal + 1;
            c.level = nextLv;
            c._levelClasses[nextLv] = cl.name;
            if (!c._hpRolls) c._hpRolls = { 1: CLASS_HD_SIDES(classes[0].name) };
            c._hpRolls[nextLv] = Math.floor(CLASS_HD_SIDES(cl.name) / 2) + 1;
        } else if (delta < 0) {
            const minKeep = (clsIdx === 0) ? 1 : 0;
            if (cl.level <= minKeep) return;
            cl.level -= 1;
            // Удаляем последний уровень этого класса из _levelClasses
            for (let lv = curTotal; lv >= 2; lv--) {
                if (c._levelClasses[lv] === cl.name) {
                    // Сдвигаем верхние уровни вниз
                    for (let j = lv; j < curTotal; j++) {
                        c._levelClasses[j] = c._levelClasses[j + 1];
                        c._hpRolls[j] = c._hpRolls[j + 1];
                    }
                    delete c._levelClasses[curTotal];
                    delete c._hpRolls[curTotal];
                    break;
                }
            }
            if (cl.level <= 0) classes.splice(clsIdx, 1);
            c.level = Math.max(1, curTotal - 1);
        }

        c.classes = classes;
        c._spellsOffered = false;
        AB(c); RHP(c); ADD_SUBCLASS_SPELLS(c); CHECK_CLASS_FEATURES(c);
        SC(cs); RMC(); ROS();
    };

    const _ORIG_OCS_MC = window.OCS;
    if (typeof _ORIG_OCS_MC === 'function') {
        window.OCS = function() {
            _ORIG_OCS_MC();
            const cont = document.getElementById('char-sheet-content');
            const c = GC()[PI];
            if (!cont || !c || !c.classLocked) return;

            const classes = SYNC_CHAR_CLASSES(c);
            const mcMode = GET_MC_ROOM_MODE();

            // 1. Вставляем кнопку «Выбрать заклинания», если есть дефицит по второму маг-классу (даже если основной — не маг!)
            const spDef = window.GET_KNOWN_SPELLS_DEFICIT(c);
            if (spDef > 0 && !cont.querySelector('button[onclick="OPEN_SPELL_SELECTION()"]')) {
                const h2 = cont.querySelector('h2');
                if (h2) {
                    const btn = document.createElement('button');
                    btn.className = 'btn-save';
                    btn.style.cssText = 'margin-right:8px; margin-bottom:10px;';
                    btn.textContent = `✨ Выбрать новые заклинания (${spDef})`;
                    btn.onclick = () => window.OPEN_SPELL_SELECTION();
                    h2.after(btn);
                }
            }

            // 2. В таблице Основной информации дополняем строку «Класс» мультиклассовым составом и подклассами
            const clsLabelTd = Array.from(cont.querySelectorAll('td')).find(td => td.textContent.trim() === 'Класс');
            if (!clsLabelTd || !clsLabelTd.parentElement) return;
            const clsRow = clsLabelTd.parentElement;
            const clsValTd = clsLabelTd.nextElementSibling;
            if (!clsValTd || clsValTd.dataset.mcEnhanced) return;
            clsValTd.dataset.mcEnhanced = '1';

            const otherOpts = Object.keys(gameData.classes)
                .filter(cn => !classes.some(cl => cl.name === cn))
                .map(cn => {
                    const chk = window.CHECK_MC_ELIGIBILITY(c, cn);
                    return `<option value="${ESC(cn)}" ${!chk.ok ? 'disabled' : ''}>${ESC(cn)} (1к${CLASS_HD_SIDES(cn)})${!chk.ok ? ' — ' + ESC(chk.reason) : ''}</option>`;
                }).join('');

            const canEditLv = (typeof window.CAN_EDIT_GAME_VALUES === 'function') ? window.CAN_EDIT_GAME_VALUES() : IS_GM();

            const rowsHTML = classes.map((cl, idx) => `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 8px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:6px; margin-bottom:4px; font-size:0.86rem;">
                    <span><b>${ESC(cl.name)}</b> <small style="color:var(--ui-accent,#d2b278);">ур. ${cl.level}</small>${cl.subclass ? ` <small style="color:var(--ui-muted,#aaa);">(${ESC(cl.subclass)})</small>` : ''}</span>
                    ${canEditLv ? `<div style="display:inline-flex; gap:4px; align-items:center;">
                    <button class="btn-small" style="padding:1px 7px;" ${(idx === 0 && cl.level <= 1) ? 'disabled' : ''} title="Убрать 1 уровень этого класса" onclick="MC_SHEET_STEP_CLASS_LV(${idx}, -1)">−</button>
                   <button class="btn-small btn-save" style="padding:1px 7px;" ${(c.level || 1) >= 20 ? 'disabled' : ''} title="Добавить 1 уровень этого класса" onclick="MC_SHEET_STEP_CLASS_LV(${idx}, 1)">+</button>
               </div>` : ''}
            </div>`).join('');

const addRowHTML = (canEditLv && mcMode !== 'off' && (c.level || 1) < 20 && otherOpts) ? `
    <div style="display:flex; gap:5px; margin-top:5px;">
        <select id="mc-sheet-add-select" style="flex:1; padding:4px 7px; font-size:0.8rem; text-align:left;">
            <option value="">🎭 + Добавить мультикласс...</option>
            ${otherOpts}
        </select>
        <button class="btn-small btn-save" style="padding:4px 9px; font-size:0.8rem;" onclick="MC_SHEET_ADD_CLASS_MANUAL()">+ Взять</button>
    </div>` : '';    


            clsValTd.innerHTML = `<div style="text-align:left;">${rowsHTML}${addRowHTML}</div>`;

            // 3. Строки выбора Подклассов для 2-го и 3-го классов (если они достигли нужного уровня)
            classes.forEach((cl, idx) => {
                if (idx === 0) return;
                if (cl.level < SUBCLASS_MIN_LV(cl.name)) return;
                const subs = gameData.classes[cl.name]?.sub || [];
                if (!subs.length) return;

                const tr = document.createElement('tr');
                if (cl.subclassLocked && cl.subclass) {
                    tr.innerHTML = `<td>Подкласс (${ESC(cl.name)})</td><td><span class="locked-field">✅ ${ESC(cl.subclass)}</span></td>`;
                } else {
                    const opts = `<option value="">— Выберите подкласс —</option>` +
                        subs.map(sn => `<option value="${ESC(sn)}" ${cl.subclass === sn ? 'selected' : ''}>${ESC(sn)}</option>`).join('');
                    tr.innerHTML = `<td>Подкласс (${ESC(cl.name)})</td><td>
                        <div style="display:flex; gap:6px;">
                            <select onchange="MC_SET_SECONDARY_SUBCLASS(${idx}, this.value)" class="${!cl.subclass ? 'incomplete' : ''}">${opts}</select>
                            ${cl.subclass ? `<button class="btn-small btn-save" onclick="MC_LOCK_SECONDARY_SUBCLASS(${idx})">Сохранить</button>` : ''}
                        </div>
                    </td>`;
                }
                clsRow.after(tr);
            });

            // 4. Показываем ячейки Магии Договора отдельно в строке «Магические ячейки», если у героя Колдун + другой маг-класс
            const br = window.GET_MULTICLASS_SPELL_BREAKDOWN(c);
            if (br.pact.count > 0 && br.isMultiCaster) {
                const slotTd = Array.from(cont.querySelectorAll('td')).find(td => td.textContent.trim() === 'Магические ячейки');
                if (slotTd && slotTd.nextElementSibling) {
                    slotTd.nextElementSibling.innerHTML += `<div style="margin-top:4px; font-size:0.84rem; color:#c084fc;">✨ В т.ч. Магия Договора (Колдун, восст. на Коротком отдыхе): <b>${br.pact.count} яч. ${br.pact.level}-го круга</b></div>`;
                }
            }
        };
    }

    // ================================================================
    // 7. НАСТРОЙКА МУЛЬТИКЛАССОВ В ОКНЕ «⚙️ НАСТРОЙКИ КОМНАТЫ» (room_rules.js)
    // ================================================================
    const _ORIG_ROOM_SET_MC = window.OPEN_GM_ROOM_SETTINGS_MODAL;
    if (typeof _ORIG_ROOM_SET_MC === 'function') {
        window.OPEN_GM_ROOM_SETTINGS_MODAL = function() {
            _ORIG_ROOM_SET_MC();
            const inspSel = document.getElementById('rr-set-insp');
            if (!inspSel || document.getElementById('rr-set-mc')) return;
            const grid = inspSel.closest('div[style*="grid-template-columns"]');
            if (!grid) return;
            const mcMode = GET_MC_ROOM_MODE();
            const wrap = document.createElement('div');
            wrap.style.gridColumn = '1 / -1';
            wrap.innerHTML = `
                <label style="font-size:0.86rem; color:var(--ui-accent,#c9a96e); font-weight:bold;">🎭 Правило Мультиклассов:</label>
                <select id="rr-set-mc" style="margin-top:4px; text-align:left; width:100%;">
                    <option value="dnd5e" ${mcMode === 'dnd5e' ? 'selected' : ''}>📜 По правилам D&D 5e (проверка требований характеристик 13+)</option>
                    <option value="free"  ${mcMode === 'free'  ? 'selected' : ''}>🔓 Свободные мультиклассы (без требований характеристик)</option>
                    <option value="off"   ${mcMode === 'off'   ? 'selected' : ''}>🚫 Отключены (только один класс)</option>
                </select>`;
            grid.appendChild(wrap);
        };
    }

    const _ORIG_SAVE_ROOM_SET_MC = window.SAVE_GM_ROOM_SETTINGS;
    if (typeof _ORIG_SAVE_ROOM_SET_MC === 'function') {
        window.SAVE_GM_ROOM_SETTINGS = function() {
            const mcVal = document.getElementById('rr-set-mc')?.value;
            _ORIG_SAVE_ROOM_SET_MC();
            if (mcVal && CUR_ROOM() && typeof window.GET_ROOM_META === 'function' && typeof window.SAVE_ROOM_META === 'function') {
                const meta = window.GET_ROOM_META(CUR_ROOM());
                meta.settings.mcMode = mcVal;
                window.SAVE_ROOM_META(CUR_ROOM(), meta);
            }
        };
    }


    // Л) Корректная характеристика заклинателя в OAT и CAST_SPELL (если основной класс — немаг, напр. Воин / Жрец)
    function GET_BEST_CASTER_CLASS_FOR_SPELL(c, spellName) {
        const classes = window.GET_CHAR_CLASSES(c);
        const casters = classes.filter(cl => CAST_STAT_MAP[cl.name]);
        if (!casters.length) return c.className;
        if (spellName) {
            const sp = gameData.spells.find(s => s.name === spellName);
            if (sp && Array.isArray(sp.classes)) {
                const matching = casters.filter(cl => sp.classes.includes(cl.name));
                if (matching.length) {
                    matching.sort((a, b) => (c[CAST_STAT_MAP[b.name]] || 10) - (c[CAST_STAT_MAP[a.name]] || 10));
                    return matching[0].name;
                }
            }
        }
        casters.sort((a, b) => (c[CAST_STAT_MAP[b.name]] || 10) - (c[CAST_STAT_MAP[a.name]] || 10));
        return casters[0].name;
    }

    const _ORIG_CAST_MC = window.CAST_SPELL;
    if (typeof _ORIG_CAST_MC === 'function') {
        window.CAST_SPELL = function(spellName) {
            const cs = GC(), c = cs[PI];
            if (!c || window.GET_CHAR_CLASSES(c).length <= 1) return _ORIG_CAST_MC(spellName);
            const origClass = c.className;
            const bestCls = GET_BEST_CASTER_CLASS_FOR_SPELL(c, spellName);
            if (bestCls && bestCls !== origClass) {
                c.className = bestCls;
                SC(cs);
                try { return _ORIG_CAST_MC(spellName); }
                finally {
                    const fCs = GC();
                    if (fCs[PI]) { fCs[PI].className = origClass; SC(fCs); }
                }
            }
            return _ORIG_CAST_MC(spellName);
        };
    }

    const _ORIG_OAT_MC = window.OAT;
    if (typeof _ORIG_OAT_MC === 'function') {
        window.OAT = function() {
            const cs = GC(), c = cs[PI];
            if (!c || window.GET_CHAR_CLASSES(c).length <= 1) return _ORIG_OAT_MC();
            const origClass = c.className;
            const bestCls = GET_BEST_CASTER_CLASS_FOR_SPELL(c, null);
            if (bestCls && bestCls !== origClass && !CAST_STAT_MAP[origClass]) {
                c.className = bestCls;
                SC(cs);
                try { return _ORIG_OAT_MC(); }
                finally {
                    const fCs = GC();
                    if (fCs[PI]) { fCs[PI].className = origClass; SC(fCs); }
                }
            }
            return _ORIG_OAT_MC();
        };
    }

    // М) В окне «☕ Короткий отдых» показываем подсказки для Колдуна/Волшебника, если они — второй класс
    const _ORIG_SSR_MC = window.SSR;
    if (typeof _ORIG_SSR_MC === 'function') {
        window.SSR = function() {
            _ORIG_SSR_MC();
            const c = GC()[PI];
            const cont = document.getElementById('rest-content');
            if (!c || !cont || window.GET_CHAR_CLASSES(c).length <= 1) return;
            const br = window.GET_MULTICLASS_SPELL_BREAKDOWN(c);
            const infoBox = cont.querySelector('div[style*="margin-bottom:12px"]');
            if (!infoBox) return;

            if (br.pact.count > 0 && c.className !== 'Колдун' && !infoBox.textContent.includes('Магия Договора')) {
                infoBox.insertAdjacentHTML('beforeend', `<div style="color:#c084fc; margin-top:5px;">✨ <b>Магия Договора (Колдун):</b> восстановится ${br.pact.count} яч. ${br.pact.level}-го круга!</div>`);
            }
            const wizLv = window.GET_CLASS_LEVEL(c, 'Волшебник');
            if (wizLv >= 1 && c.className !== 'Волшебник' && !infoBox.textContent.includes('Магическое восстановление')) {
                const maxRec = Math.ceil(wizLv / 2);
                infoBox.insertAdjacentHTML('beforeend', `<div style="color:#38bdf8; margin-top:5px;">🔮 <b>Магическое восстановление (Волшебник ${wizLv}):</b> ${c.arcaneRecoveryUsed ? 'уже использовано сегодня' : `восстановит до ${maxRec} сумм. круга ячеек`}</div>`);
            }
        };
    }

    // Н) Отображение мультиклассов в списке отряда (RPL)
    const _ORIG_RPL_MC = window.RPL;
    if (typeof _ORIG_RPL_MC === 'function') {
        window.RPL = function() {
            _ORIG_RPL_MC();
            const cs = GC();
            const details = document.querySelectorAll('#party-list .party-member .party-detail');
            const others = cs.filter((_, i) => i !== PI);
            details.forEach((el, idx) => {
                const ch = others[idx];
                if (!ch) return;
                if (window.GET_CHAR_CLASSES(ch).length > 1) {
                    el.textContent = `${ch.race || 'Раса'} | ${window.FORMAT_CHAR_CLASSES(ch, false)} (Ур. ${ch.level || 1})`;
                }
            });
        };
    }

    if (typeof RMC === 'function') RMC();
})();
