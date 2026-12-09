// ================================================================
// ✨ АВТОМАТИЧЕСКИЕ ЭФФЕКТЫ И УМНАЯ ЛОГИКА ЗАКЛИНАНИЙ (spell_effects.js)
// • Окно выбора цели перед кастом: Себя / Союзники / Враги / Область (AoE) /
//   Неодушевлённые объекты (сундуки, двери, ловушки, стены, окружение)
// • Апкаст (усиление заклинания ячейкой более высокого круга) + скейлинг заговоров (5/11/17 ур.)
// • Реальные баффы (Щит +5 КБ, Доспех мага 13+Ловк, Благословение +1к4, Ускорение +2 КБ/скорость/действие,
//   Доспех Агатиса, Невидимость, Каменная кожа, Огненный щит и др.)
// • Дебаффы, контроль и автоспасброски (Удержание, Усыпление 5к8 ХП, Ужас, Паутина, Слепота, Волна грома)
// • Автоматическая проверка Концентрации при получении урона (с учётом черты «Боевой заклинатель»)
// ================================================================
(function INIT_SMART_SPELL_EFFECTS() {
    if (typeof gameData === 'undefined') return;

    if (typeof ROOM_PROGRESS_FIELDS !== 'undefined' && Array.isArray(ROOM_PROGRESS_FIELDS)) {
        ['activeSpellEffects', 'activeConcentration'].forEach(f => {
            if (!ROOM_PROGRESS_FIELDS.includes(f)) ROOM_PROGRESS_FIELDS.push(f);
        });
    }

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const NORM = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    const CAST_STAT_BY_CLASS = {
        'Волшебник': 'intl', 'Жрец': 'wis', 'Друид': 'wis', 'Следопыт': 'wis',
        'Бард': 'cha', 'Паладин': 'cha', 'Колдун': 'cha', 'Чародей': 'cha'
    };

    const STAT_RU = {
        str: 'Сила', dex: 'Ловкость', con: 'Телосложение',
        intl: 'Интеллект', wis: 'Мудрость', cha: 'Харизма'
    };

    // ================================================================
    // 1. БАЗА СПЕЦЭФФЕКТОВ И АВТОАНАЛИЗАТОР ЛЮБОГО ЗАКЛИНАНИЯ
    // ================================================================
    const SPECIAL_SPELLS = {
        'щит': {
            kind: 'buff', targetMode: 'self', icon: '🛡️',
            buff: { id: 'shield', name: 'Щит', icon: '🛡️', acBonus: 5, rounds: 1, desc: '+5 к КБ до начала следующего хода' }
        },
        'доспех мага': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '✨',
            buff: { id: 'mage_armor', name: 'Доспех мага', icon: '✨', mageArmor: true, rounds: 480, desc: 'Базовый КБ = 13 + Ловк (без доспехов)' }
        },
        'доспех агатиса': {
            kind: 'buff', targetMode: 'self', icon: '❄️', tempHpBase: 5, tempHpPerUpcast: 5,
            buff: { id: 'agathys', name: 'Доспех Агатиса', icon: '❄️', thornsDmg: 5, thornsType: 'холодом', rounds: 60, desc: '+5 врем. ХП и 5 урона холодом атакующим в ближнем бою' }
        },
        'благословение': {
            kind: 'buff', targetMode: 'multi_ally', maxTargets: 3, icon: '🙏',
            buff: { id: 'bless', name: 'Благословение', icon: '🙏', blessDice: '1к4', rounds: 10, desc: '+1к4 к атакам и спасброскам' }
        },
        'ускорение': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '⚡',
            buff: { id: 'haste', name: 'Ускорение', icon: '⚡', acBonus: 2, speedMult: 2, extraAction: true, rounds: 10, desc: '+2 КБ, скорость ×2, +1 действие в бою' }
        },
        'невидимость': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '👻', condition: 'invisible',
            buff: { id: 'invis', name: 'Невидимость', icon: '👻', invisible: true, rounds: 60, desc: 'Невидимость до атаки или каста' }
        },
        'невидимость (высшая)': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '👻', condition: 'invisible',
            buff: { id: 'greater_invis', name: 'Высшая невидимость', icon: '👻', invisible: true, rounds: 10, desc: 'Невидимость даже при атаках и касте' }
        },
        'высшая невидимость': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '👻', condition: 'invisible',
            buff: { id: 'greater_invis', name: 'Высшая невидимость', icon: '👻', invisible: true, rounds: 10, desc: 'Невидимость даже при атаках и касте' }
        },
        'размытый образ': {
            kind: 'buff', targetMode: 'self', icon: '🌫️',
            buff: { id: 'blur', name: 'Размытый образ', icon: '🌫️', acBonus: 2, rounds: 10, desc: 'Помеха на атаки по вам (условно +2 КБ)' }
        },
        'зеркальное отражение': {
            kind: 'buff', targetMode: 'self', icon: '🪞',
            buff: { id: 'mirror', name: 'Зеркальное отражение', icon: '🪞', acBonus: 3, charges: 3, rounds: 10, desc: '3 иллюзорные копии (+3 КБ)' }
        },
        'защита от добра и зла': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '✝️',
            buff: { id: 'prot_eg', name: 'Защита от добра и зла', icon: '✝️', acBonus: 2, saveBonus: 1, rounds: 100, desc: 'Защита от нежити, исчадий, фей и аберраций' }
        },
        'защита от оружия': {
            kind: 'buff', targetMode: 'self', icon: '🛡️',
            buff: { id: 'blade_ward', name: 'Защита от оружия', icon: '🛡️', resistPhysical: true, rounds: 1, desc: 'Сопротивление урону от оружия (половина урона)' }
        },
        'каменная кожа': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '🪨',
            buff: { id: 'stoneskin', name: 'Каменная кожа', icon: '🪨', resistPhysical: true, rounds: 60, desc: 'Сопротивление немагическому физическому урону' }
        },
        'огненный щит': {
            kind: 'buff', targetMode: 'self', icon: '🔥',
            buff: { id: 'fire_shield', name: 'Огненный щит', icon: '🔥', thornsDmg: 9, thornsType: 'огнём', rounds: 100, desc: 'Атакующие в ближнем бою получают 2к8 огнём' }
        },
        'магическое оружие': {
            kind: 'buff', targetMode: 'self', icon: '⚔️',
            buff: { id: 'magic_wep', name: 'Магическое оружие +1', icon: '⚔️', atkBonus: 1, dmgBonus: 1, rounds: 60, desc: '+1 к попаданию и +1 к урону оружием' }
        },
        'полет': {
            kind: 'buff', targetMode: 'ally_or_self', icon: '🪽',
            buff: { id: 'fly', name: 'Полёт', icon: '🪽', speedBonus: 30, rounds: 100, desc: 'Скорость полёта 60 фт' }
        },
        'аура силы': {
            kind: 'buff', targetMode: 'multi_ally', maxTargets: 5, icon: '🌟',
            buff: { id: 'aura_pow', name: 'Аура силы', icon: '🌟', atkBonus: 1, dmgBonus: 1, rounds: 10, desc: '+1 к атакам и урону' }
        },
        'волшебная стрела': {
            kind: 'auto_hit', targetMode: 'enemy', darts: 3, dartDice: '1к4+1', dmgType: 'силовым полем', icon: '✨', canObject: true
        },
        'усыпление': {
            kind: 'sleep', targetMode: 'aoe', radiusFt: 20, poolDice: '5к8', upcastDice: '2к8', icon: '💤'
        },
        'волна грома': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 15, saveStat: 'con', dice: '2к8', dmgType: 'громом', halfOnSave: true, pushFt: 10, icon: '💥', canObject: true
        },
        'огненные ладони': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 15, saveStat: 'dex', dice: '3к6', dmgType: 'огнём', halfOnSave: true, icon: '🔥', canObject: true
        },
        'огненный шар': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 20, saveStat: 'dex', dice: '8к6', dmgType: 'огнём', halfOnSave: true, icon: '☄️', canObject: true
        },
        'молния': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 30, saveStat: 'dex', dice: '8к6', dmgType: 'молнией', halfOnSave: true, icon: '⚡', canObject: true
        },
        'конус холода': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 30, saveStat: 'con', dice: '8к8', dmgType: 'холодом', halfOnSave: true, icon: '❄️', canObject: true
        },
        'цепь молний': {
            kind: 'save_dmg', targetMode: 'aoe', radiusFt: 30, saveStat: 'dex', dice: '10к8', dmgType: 'молнией', halfOnSave: true, icon: '⚡', canObject: true
        },
        'удержание личности': {
            kind: 'control', targetMode: 'enemy', saveStat: 'wis', condition: 'paralyzed', condLabel: 'Парализован', icon: '⛓️'
        },
        'удержание чудовища (высшее)': {
            kind: 'control', targetMode: 'aoe', radiusFt: 25, saveStat: 'wis', condition: 'paralyzed', condLabel: 'Парализован', icon: '⛓️'
        },
        'глухота/слепота': {
            kind: 'control', targetMode: 'enemy', saveStat: 'con', condition: 'blinded', condLabel: 'Ослеплён', icon: '🙈'
        },
        'очарование личности': {
            kind: 'control', targetMode: 'enemy', saveStat: 'wis', condition: 'charmed', condLabel: 'Очарован', icon: '💘'
        },
        'очарование чудовища': {
            kind: 'control', targetMode: 'enemy', saveStat: 'wis', condition: 'charmed', condLabel: 'Очарован', icon: '💘'
        },
        'гипнотический узор': {
            kind: 'control', targetMode: 'aoe', radiusFt: 25, saveStat: 'wis', condition: 'charmed', condLabel: 'Очарован', icon: '🌀'
        },
        'ужас': {
            kind: 'control', targetMode: 'aoe', radiusFt: 25, saveStat: 'wis', condition: 'frightened', condLabel: 'Испуган', icon: '😱'
        },
        'паутина': {
            kind: 'zone_control', targetMode: 'aoe', radiusFt: 20, saveStat: 'dex', condition: 'restrained', condLabel: 'Опутан', zoneIcon: '🕸️', icon: '🕸️', canObject: true
        },
        'чёрные щупальца': {
            kind: 'zone_control', targetMode: 'aoe', radiusFt: 20, saveStat: 'dex', dice: '3к6', dmgType: 'дробящим', condition: 'restrained', condLabel: 'Опутан', zoneIcon: '🐙', icon: '🐙'
        },
        'туманный шаг': {
            kind: 'teleport', targetMode: 'point', maxFt: 30, icon: '💨'
        },
        'лечение ран': {
            kind: 'heal', targetMode: 'ally_or_self', dice: '1к8', addMod: true, icon: '💚'
        },
        'лечение ран (3 круг)': {
            kind: 'heal', targetMode: 'ally_or_self', dice: '3к8', addMod: true, icon: '💚'
        },
        'массовое лечение ран': {
            kind: 'heal', targetMode: 'multi_ally', maxTargets: 6, dice: '3к8', addMod: true, icon: '💚'
        },
        'массовое исцеление': {
            kind: 'heal', targetMode: 'multi_ally', maxTargets: 6, flatHeal: 120, icon: '💖'
        },
        'полное восстановление': {
            kind: 'heal', targetMode: 'ally_or_self', fullHeal: true, cleanse: true, icon: '💖'
        },
        'высшее восстановление': {
            kind: 'cleanse', targetMode: 'ally_or_self', cleanse: true, icon: '✨'
        },
        'рассеивание магии': {
            kind: 'dispel', targetMode: 'any', icon: '🌀', canObject: true
        },
        'починка': {
            kind: 'object_utility', targetMode: 'object', icon: '🔧', canObject: true
        },
        'волшебная рука': {
            kind: 'object_utility', targetMode: 'object', icon: '🖐️', canObject: true
        },
        'телекинез': {
            kind: 'object_utility', targetMode: 'any', icon: '🔮', canObject: true
        },
        'разрушение': {
            kind: 'save_dmg', targetMode: 'any', saveStat: 'dex', dice: '10к6+40', dmgType: 'силовым полем', halfOnSave: false, icon: '💥', canObject: true
        },
        'слово силы: оглушение': {
            kind: 'hp_threshold', targetMode: 'enemy', hpLimit: 150, condition: 'stunned', condLabel: 'Оглушён', icon: '💫'
        },
        'слово силы: смерть': {
            kind: 'hp_threshold', targetMode: 'enemy', hpLimit: 100, instantKill: true, icon: '💀'
        },
        'слово силы: убийство': {
            kind: 'hp_threshold', targetMode: 'enemy', hpLimit: 100, instantKill: true, icon: '💀'
        },
        'тьма': {
            kind: 'zone', targetMode: 'point', radiusFt: 15, zoneIcon: '🌑', icon: '🌑', canObject: true
        },
        'тишина': {
            kind: 'zone', targetMode: 'point', radiusFt: 20, zoneIcon: '🔇', icon: '🔇', canObject: true
        },
        'дневной свет': {
            kind: 'zone', targetMode: 'point', radiusFt: 30, zoneIcon: '☀️', icon: '☀️', canObject: true
        },
        'малая иллюзия': {
            kind: 'zone', targetMode: 'point', radiusFt: 5, zoneIcon: '🎭', icon: '🎭', canObject: true
        },
        'пляшущие огоньки': {
            kind: 'zone', targetMode: 'point', radiusFt: 10, zoneIcon: '✨', icon: '✨', canObject: true
        },
        'огненная стена': {
            kind: 'zone_control', targetMode: 'aoe', radiusFt: 20, saveStat: 'dex', dice: '5к8', dmgType: 'огнём', zoneIcon: '🔥', icon: '🔥', canObject: true
        },
        'каменная стена': {
            kind: 'zone', targetMode: 'point', radiusFt: 15, zoneIcon: '🧱', icon: '🧱', canObject: true
        },
        'силовая стена': {
            kind: 'zone', targetMode: 'point', radiusFt: 15, zoneIcon: '🔷', icon: '🔷', canObject: true
        }
    };

    function ANALYZE_SPELL(sp) {
        if (!sp) return null;
        const key = NORM(sp.name);
        const isConc = /конц/i.test(sp.duration || '');
        if (SPECIAL_SPELLS[key]) {
            return Object.assign({ isConc, sp }, SPECIAL_SPELLS[key]);
        }

        const desc = String(sp.desc || '');
        const low = NORM(desc);
        const rng = NORM(sp.range || '');

        // Определяем AoE
        const aoeM = `${rng} ${low}`.match(/(\d+)\s*[-–]?\s*фт\.?\s*(сфер|куб|конус|цилиндр|радиус|лини|квадрат)/i);
        const isAoe = !!aoeM;
        const radiusFt = aoeM ? Math.min(40, Math.max(10, parseInt(aoeM[1], 10) || 15)) : 0;

        // Ищем формулу кубов
        const diceM = desc.match(/(\d+[кдd]\d+(?:\s*[+-]\s*\d+)?)/i);
        const dice = diceM ? diceM[1].replace(/[dд]/gi, 'к').replace(/\s+/g, '') : '';

        // Определяем спасбросок
        let saveStat = '';
        if (/спас\s*ловк|спасбросок\s*ловк/i.test(low)) saveStat = 'dex';
        else if (/спас\s*тел|спасбросок\s*тел/i.test(low)) saveStat = 'con';
        else if (/спас\s*мудр|спасбросок\s*мудр/i.test(low)) saveStat = 'wis';
        else if (/спас\s*сил|спасбросок\s*сил/i.test(low)) saveStat = 'str';
        else if (/спас\s*инт|спасбросок\s*инт/i.test(low)) saveStat = 'intl';
        else if (/спас\s*хар|спасбросок\s*хар/i.test(low)) saveStat = 'cha';

        // Тип урона
        const dmgTypes = [
            ['огн', 'огнём'], ['холод', 'холодом'], ['молн', 'молнией'], ['гром', 'громом'],
            ['кислот', 'кислотой'], ['яд', 'ядом'], ['некрот', 'некротикой'], ['излуч', 'излучением'],
            ['псих', 'психикой'], ['силов', 'силовым полем'], ['дробящ', 'дробящим']
        ];
        const foundDmgT = dmgTypes.find(([rx]) => low.includes(rx));
        const dmgType = foundDmgT ? foundDmgT[1] : 'магией';

        // Лечение
        if (/леч|исцел|восстанавливает.*хп|жизн/i.test(low) && !/не лечится/i.test(low)) {
            return {
                sp, isConc, kind: 'heal', icon: '💚',
                targetMode: /несколько|массов/i.test(`${NORM(sp.name)} ${low}`) ? 'multi_ally' : 'ally_or_self',
                maxTargets: 5, dice: dice || '2к8', addMod: true
            };
        }

        // Урон
        if (dice && /урон|огн|холод|молн|кислот|некрот|излуч|псих|яд|гром|дробящ/i.test(low)) {
            if (saveStat || isAoe) {
                return {
                    sp, isConc, kind: 'save_dmg', icon: '💥',
                    targetMode: isAoe ? 'aoe' : 'enemy',
                    radiusFt: radiusFt || 15,
                    saveStat: saveStat || 'dex',
                    dice, dmgType, halfOnSave: sp.level > 0, canObject: true
                };
            }
            return {
                sp, isConc, kind: 'atk_dmg', icon: '✨',
                targetMode: 'enemy', dice, dmgType, canObject: true
            };
        }

        // Контроль / состояния
        if (/парализ|очаров|испуг|ослеп|оглуш|опут|сбивает с ног|замедл|сонн/i.test(low)) {
            let cond = 'frightened', cLbl = 'Ослаблен';
            if (/парализ/i.test(low)) { cond = 'paralyzed'; cLbl = 'Парализован'; }
            else if (/очаров/i.test(low)) { cond = 'charmed'; cLbl = 'Очарован'; }
            else if (/испуг/i.test(low)) { cond = 'frightened'; cLbl = 'Испуган'; }
            else if (/ослеп/i.test(low)) { cond = 'blinded'; cLbl = 'Ослеплён'; }
            else if (/оглуш/i.test(low)) { cond = 'stunned'; cLbl = 'Оглушён'; }
            else if (/опут|хвата/i.test(low)) { cond = 'restrained'; cLbl = 'Опутан'; }
            else if (/сбивает/i.test(low)) { cond = 'prone'; cLbl = 'Сбит с ног'; }
            return {
                sp, isConc, kind: 'control', icon: '🌀',
                targetMode: isAoe ? 'aoe' : 'enemy', radiusFt: radiusFt || 20,
                saveStat: saveStat || 'wis', condition: cond, condLabel: cLbl
            };
        }

        // Бафф на себя / союзника
        if (rng.includes('на себя') || /защит|сопротивл|преимущ|бонус|зрение|аур/i.test(low)) {
            return {
                sp, isConc, kind: 'buff', icon: '✨',
                targetMode: rng.includes('на себя') ? 'self' : 'ally_or_self',
                buff: { id: 'sp_' + key.slice(0, 12), name: sp.name, icon: '✨', rounds: isConc ? 10 : 60, desc: sp.desc }
            };
        }

        // Прочие ролевые / объектные заклинания
        return {
            sp, isConc, kind: 'narrative', icon: '✨',
            targetMode: 'any', canObject: true
        };
    }

    // ================================================================
    // 2. РАСЧЁТ ХАРАКТЕРИСТИКИ КАСТЕРА, СЛ, СКЕЙЛИНГА ЗАГОВОРОВ И АПКАСТА
    // ================================================================
    function GET_CASTER_STATS(c, sp) {
        const pb = (typeof GPB === 'function') ? GPB(c.level || 1) : 2;
        let statKey = CAST_STAT_BY_CLASS[c.className] || 'intl';

        // Учитываем мультиклассы (если кастер-класс — второй)
        if (typeof window.GET_CHAR_CLASSES === 'function' && sp && Array.isArray(sp.classes)) {
            const match = window.GET_CHAR_CLASSES(c)
                .filter(cl => CAST_STAT_BY_CLASS[cl.name] && sp.classes.includes(cl.name));
            if (match.length) {
                match.sort((a, b) => (c[CAST_STAT_BY_CLASS[b.name]] || 10) - (c[CAST_STAT_BY_CLASS[a.name]] || 10));
                statKey = CAST_STAT_BY_CLASS[match[0].name];
            }
        }
        const mod = (typeof GM === 'function') ? GM(c[statKey] || 10) : 0;
        return { statKey, mod, pb, atkBonus: pb + mod, spellDC: 8 + pb + mod };
    }

    function SCALE_DICE_FORMULA(baseDice, spLevel, castSlot, charLevel) {
        const m = String(baseDice || '').match(/^(\d+)к(\d+)([+-]\d+)?$/i);
        if (!m) return baseDice;
        let cnt = parseInt(m[1], 10) || 1;
        const sides = parseInt(m[2], 10) || 6;
        const flat = m[3] || '';
        if (spLevel === 0) {
            const lv = parseInt(charLevel, 10) || 1;
            const mult = lv >= 17 ? 4 : (lv >= 11 ? 3 : (lv >= 5 ? 2 : 1));
            cnt = cnt * mult;
        } else if (castSlot > spLevel) {
            cnt += (castSlot - spLevel);
        }
        return `${cnt}к${sides}${flat}`;
    }

    function GET_AVAILABLE_SLOTS_FOR_SPELL(c, minLevel) {
        if (minLevel <= 0) return [0];
        const maxSlots = (typeof GET_SPELL_SLOTS === 'function') ? GET_SPELL_SLOTS(c) : {};
        const used = c.usedSpellSlots || {};
        const avail = [];
        for (let lv = minLevel; lv <= 9; lv++) {
            const left = Math.max(0, (maxSlots[lv] || 0) - (used[lv] || 0));
            if (left > 0) avail.push({ lv, left, max: maxSlots[lv] || 0 });
        }
        return avail;
    }

    // ================================================================
    // 3. АКТИВНЫЕ ЭФФЕКТЫ НА ГЕРОЕ И ХУКИ (КБ, СКОРОСТЬ, СПАСЫ, КОНЦЕНТРАЦИЯ)
    // ================================================================
    function APPLY_BUFF_TO_CHAR(ch, buffObj, isConc) {
        if (!ch || !buffObj) return;
        if (!Array.isArray(ch.activeSpellEffects)) ch.activeSpellEffects = [];

        if (isConc) {
            // Снимаем старую концентрацию этого же кастера
            if (ch.activeConcentration && ch.activeConcentration.spellName) {
                ch.activeSpellEffects = ch.activeSpellEffects.filter(e => !e.isConc);
            }
            ch.activeConcentration = { spellName: buffObj.name, icon: buffObj.icon || '✨', startedAt: Date.now() };
        }

        const entry = Object.assign({ isConc: !!isConc, addedAt: Date.now() }, buffObj);
        const exIdx = ch.activeSpellEffects.findIndex(e => e.id === entry.id);
        if (exIdx !== -1) ch.activeSpellEffects[exIdx] = entry;
        else ch.activeSpellEffects.push(entry);
    }

    window.SE_DROP_BUFF = function(buffId) {
        const cs = GC(), c = cs[PI];
        if (!c || !Array.isArray(c.activeSpellEffects)) return;
        const found = c.activeSpellEffects.find(e => e.id === buffId);
        c.activeSpellEffects = c.activeSpellEffects.filter(e => e.id !== buffId);
        if (found && found.isConc) c.activeConcentration = null;
        AB(c); SC(cs);
        const st = GET_MAP_STATE();
        const tok = (st.tokens || []).find(t => t && t.isPlayer && t.charIdx === PI);
        if (tok) {
            tok.ac = CAC(c);
            if (found && found.invisible && Array.isArray(tok.conditions)) {
                tok.conditions = tok.conditions.filter(x => x !== 'invisible');
            }
            if (found && found.isConc && Array.isArray(tok.conditions)) {
                tok.conditions = tok.conditions.filter(x => x !== 'conc');
            }
            SAVE_MAP_STATE(st);
        }
        RMC(); RENDER_MAP_AREA();
    };

    window.SE_DROP_CONCENTRATION = function(reason) {
        const cs = GC(), c = cs[PI];
        if (!c || !c.activeConcentration) return;
        const spName = c.activeConcentration.spellName;
        c.activeConcentration = null;
        if (Array.isArray(c.activeSpellEffects)) {
            c.activeSpellEffects = c.activeSpellEffects.filter(e => !e.isConc);
        }
        AB(c); SC(cs);

        const st = GET_MAP_STATE();
        const myTok = (st.tokens || []).find(t => t && t.isPlayer && t.charIdx === PI);
        if (myTok) {
            myTok.ac = CAC(c);
            if (Array.isArray(myTok.conditions)) {
                myTok.conditions = myTok.conditions.filter(x => x !== 'conc' && x !== 'invisible');
            }
        }
        // Снимаем зоны концентрации этого героя с карты
        if (Array.isArray(st.pins)) {
            st.pins = st.pins.filter(p => !(p && p._spellZoneOwner === PI && p._spellConc));
        }
        SAVE_MAP_STATE(st);
        LOG_COMBAT_TO_CHAT(`💔 Концентрация на «${spName}» потеряна${reason ? ' (' + reason + ')' : ''}!`);
        RMC(); RENDER_MAP_AREA();
    };

    // Хук в КБ: Щит (+5), Ускорение (+2), Доспех мага (13+Ловк), Размытый образ и др.
    const _ORIG_CAC_SE = window.CAC;
    if (typeof _ORIG_CAC_SE === 'function') {
        window.CAC = function(c) {
            let ac = _ORIG_CAC_SE(c);
            if (!c || !Array.isArray(c.activeSpellEffects) || !c.activeSpellEffects.length) return ac;

            const hasArmor = (c.inventory || []).some(i => i && i.equipped && i.ac && !i.isShield && i.type !== 'potion');
            const hasMageArmor = c.activeSpellEffects.some(e => e && e.mageArmor);
            if (hasMageArmor && !hasArmor) {
                const dm = GM(c.dex || 10);
                const shieldB = (c.inventory || []).reduce((s, i) => (i && i.equipped && (i.isShield || i.type === 'shield')) ? s + (parseInt(i.ac, 10) || 2) : s, 0);
                ac = Math.max(ac, 13 + dm + shieldB);
            }
            c.activeSpellEffects.forEach(e => {
                if (e && e.acBonus) ac += Number(e.acBonus) || 0;
            });
            return ac;
        };
    }

    // Хук в скорость: Ускорение (×2), Полёт (+30)
    const _ORIG_AB_SE = window.AB;
    if (typeof _ORIG_AB_SE === 'function') {
        window.AB = function(c) {
            _ORIG_AB_SE(c);
            if (!c || !Array.isArray(c.activeSpellEffects) || !c.activeSpellEffects.length) return;
            c.activeSpellEffects.forEach(e => {
                if (!e) return;
                if (e.speedBonus) c.speed = (parseInt(c.speed, 10) || 30) + (Number(e.speedBonus) || 0);
                if (e.speedMult && e.speedMult > 1) c.speed = Math.round((parseInt(c.speed, 10) || 30) * e.speedMult);
            });
        };
    }

    // Хук в спасброски: Защита от добра и зла (+1), Благословение (+1к4 → среднее +2 или реальный бросок при проверке)
    const _ORIG_CHK_SE = window.GET_CHAR_CHECK_BONUS;
    if (typeof _ORIG_CHK_SE === 'function') {
        window.GET_CHAR_CHECK_BONUS = function(c, checkName) {
            let bon = _ORIG_CHK_SE(c, checkName);
            if (c && String(checkName || '').startsWith('Спасбросок:') && Array.isArray(c.activeSpellEffects)) {
                c.activeSpellEffects.forEach(e => {
                    if (e && e.saveBonus) bon += Number(e.saveBonus) || 0;
                    if (e && e.blessDice) bon += Math.floor(Math.random() * 4) + 1;
                });
            }
            return bon;
        };
    }

    // Хук в сброс действий хода: Ускорение даёт +1 Действие!
    const _ORIG_RESET_ACT_SE = window.RESET_ACTIONS_FOR_CURRENT_FIGHTER;
    if (typeof _ORIG_RESET_ACT_SE === 'function') {
        window.RESET_ACTIONS_FOR_CURRENT_FIGHTER = function(st) {
            _ORIG_RESET_ACT_SE(st);
            const to = ENSURE_TURN_STATE(st);
            const tok = st.tokens && st.tokens[(to.currentIdx || 0) % Math.max(1, (st.tokens || []).length)];
            if (tok && tok.isPlayer) {
                const cs = GC(), ch = cs[tok.charIdx];
                if (ch && Array.isArray(ch.activeSpellEffects)) {
                    // Снимаем 1-раундовые эффекты (Щит, Защита от оружия) в начале нового хода
                    const hadShort = ch.activeSpellEffects.some(e => e && e.rounds === 1);
                    if (hadShort) {
                        ch.activeSpellEffects = ch.activeSpellEffects.filter(e => !(e && e.rounds === 1));
                        SC(cs);
                        tok.ac = CAC(ch);
                    }
                    if (ch.activeSpellEffects.some(e => e && e.extraAction)) {
                        to.actionsLeft = (to.actionsLeft || 1) + 1;
                        to.attacksLeft = (to.attacksLeft || 1) + 1;
                    }
                }
            }
        };
    }

    // Хук в урон по игроку: Сопротивление физическому урону + АВТОПРОВЕРКА КОНЦЕНТРАЦИИ!
    const _ORIG_DMG_TEMP_SE = window.APPLY_DAMAGE_WITH_TEMP_HP;
    if (typeof _ORIG_DMG_TEMP_SE === 'function') {
        window.APPLY_DAMAGE_WITH_TEMP_HP = function(c, dmg) {
            let finalDmg = Number(dmg) || 0;
            if (c && Array.isArray(c.activeSpellEffects) && finalDmg > 0) {
                if (c.activeSpellEffects.some(e => e && e.resistPhysical)) {
                    finalDmg = Math.max(1, Math.floor(finalDmg / 2));
                }
            }
            const res = _ORIG_DMG_TEMP_SE(c, finalDmg);

            // Автоматический спасбросок Концентрации при получении урона!
            if (c && c.activeConcentration && finalDmg > 0) {
                const dc = Math.max(10, Math.floor(finalDmg / 2));
                const conSave = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, 'Спасбросок: Телосложение') : GM(c.con || 10);
                const hasWarCaster = Array.isArray(c.chosenFeats) && c.chosenFeats.includes('Боевой заклинатель');
                const r1 = Math.floor(Math.random() * 20) + 1;
                const r2 = hasWarCaster ? (Math.floor(Math.random() * 20) + 1) : r1;
                const d20 = Math.max(r1, r2);
                const tot = d20 + conSave;
                const kept = (c.hp > 0) && (d20 === 20 || (d20 !== 1 && tot >= dc));
                const spName = c.activeConcentration.spellName;
                const advNote = hasWarCaster ? ` [Боевой закл.: ${r1},${r2}]` : '';

                if (kept) {
                    LOG_COMBAT_TO_CHAT(`🧠 Концентрация на «${spName}» удержана! (Спас Тел: к20=${d20}${advNote}${MS(conSave)} = ${tot} vs Сл ${dc})`);
                } else {
                    c.activeConcentration = null;
                    if (Array.isArray(c.activeSpellEffects)) {
                        c.activeSpellEffects = c.activeSpellEffects.filter(e => !e.isConc);
                    }
                    LOG_COMBAT_TO_CHAT(`💔 Концентрация на «${spName}» СОРВАНА уроном ${finalDmg}! (Спас Тел: к20=${d20}${advNote}${MS(conSave)} = ${tot} vs Сл ${dc})`);
                }
            }
            return res;
        };
    }

    // Очистка активных эффектов на Длинном отдыхе
    const _ORIG_LR_SE = window.EXECUTE_LONG_REST_FOR_PARTY;
    if (typeof _ORIG_LR_SE === 'function') {
        window.EXECUTE_LONG_REST_FOR_PARTY = function() {
            _ORIG_LR_SE();
            const cs = GC(), rc = CUR_ROOM();
            const idxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
            idxs.forEach(i => {
                if (!cs[i]) return;
                const fn = ch => { ch.activeSpellEffects = []; ch.activeConcentration = null; };
                if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[i], rc, fn);
                else fn(cs[i]);
            });
            SC(cs);
        };
    }

    // ================================================================
    // 4. МОДАЛЬНОЕ ОКНО ВЫБОРА ЦЕЛИ, ОБЪЕКТА И КРУГА ЯЧЕЙКИ ПЕРЕД КАСТОМ
    // ================================================================
    window._seCastDraft = null;

    function OPEN_SPELL_TARGET_MODAL(spellName, fromCombatHud) {
        const cs = GC(), c = cs[PI];
        const sp = gameData.spells.find(s => s.name === spellName);
        if (!c || !sp) return false;

        const availSlots = GET_AVAILABLE_SLOTS_FOR_SPELL(c, sp.level || 0);
        if (sp.level > 0 && (!availSlots.length)) {
            showMessage('✨ Нет ячеек магии', `Для заклинания «<b>${ESC(sp.name)}</b>» (${sp.level} круг) не осталось свободных ячеек ${sp.level}-го круга или выше. Отдохните!`);
            window._lastCastSucceeded = false;
            return false;
        }

        const meta = ANALYZE_SPELL(sp);
        const cStats = GET_CASTER_STATS(c, sp);
        const st = GET_MAP_STATE();
        const tokens = st.tokens || [];
        const pins = st.pins || [];
        const myTok = tokens.find(t => t && t.isPlayer && t.charIdx === PI);

        // Предвыбор цели в зависимости от типа заклинания
        let defTab = 'creatures';
        let preSelected = [];
        if (meta.targetMode === 'self') {
            preSelected = ['__self__'];
        } else if (meta.targetMode === 'ally_or_self' || meta.targetMode === 'multi_ally') {
            preSelected = ['__self__'];
        } else if (meta.targetMode === 'object') {
            defTab = 'objects';
        } else if (meta.targetMode === 'point') {
            defTab = 'point';
        } else {
            const selIdx = window._bg3SelectedTargetIdx;
            if (tokens[selIdx] && (!tokens[selIdx].isPlayer || tokens[selIdx].charIdx !== PI) && (tokens[selIdx].hp ?? 1) > 0) {
                preSelected = [String(selIdx)];
            } else {
                const firstE = tokens.findIndex(t => t && !t.isPlayer && (t.hp ?? 1) > 0);
                if (firstE !== -1) preSelected = [String(firstE)];
            }
        }

        window._seCastDraft = {
            spellName,
            sp,
            meta,
            cStats,
            fromCombatHud: !!fromCombatHud,
            castSlot: sp.level === 0 ? 0 : availSlots[0].lv,
            availSlots,
            targetTab: defTab, // 'creatures' | 'objects' | 'point'
            selectedToks: preSelected,
            selectedPinIdx: pins.length ? 0 : -1,
            freeObjectText: '',
            pointX: myTok ? Math.min(92, myTok.x + 12) : 50,
            pointY: myTok ? myTok.y : 50
        };

        RENDER_SPELL_TARGET_MODAL();
        return true;
    }

    window.SE_SET_CAST_SLOT = function(lv) {
        if (!window._seCastDraft) return;
        window._seCastDraft.castSlot = parseInt(lv, 10) || 0;
        RENDER_SPELL_TARGET_MODAL();
    };

    window.SE_SET_TARGET_TAB = function(tab) {
        if (!window._seCastDraft) return;
        window._seCastDraft.targetTab = tab;
        RENDER_SPELL_TARGET_MODAL();
    };

    window.SE_TOGGLE_TARGET_TOK = function(key) {
        const d = window._seCastDraft;
        if (!d) return;
        const multi = (d.meta.targetMode === 'multi_ally' || d.meta.targetMode === 'aoe');
        if (multi) {
            const idx = d.selectedToks.indexOf(key);
            if (idx !== -1) d.selectedToks.splice(idx, 1);
            else d.selectedToks.push(key);
        } else {
            d.selectedToks = [key];
        }
        RENDER_SPELL_TARGET_MODAL();
    };

    function RENDER_SPELL_TARGET_MODAL() {
        const d = window._seCastDraft;
        if (!d) return;

        let modal = document.getElementById('se-spell-cast-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'se-spell-cast-modal';
            modal.style.zIndex = '96200';
            modal.innerHTML = `<div class="modal-content" id="se-spell-cast-content" style="max-width:640px; width:95%; text-align:left;"></div>`;
            modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('active'); });
            document.body.appendChild(modal);
        }
        const cont = document.getElementById('se-spell-cast-content');
        const st = GET_MAP_STATE();
        const tokens = st.tokens || [];
        const pins = st.pins || [];
        const myTok = tokens.find(t => t && t.isPlayer && t.charIdx === PI);
        const cs = GC(), c = cs[PI];

        // Селектор круга ячейки (апкаст!)
        const slotBar = d.sp.level > 0 ? `
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
                <small style="color:var(--ui-muted,#aaa);">Ячейка каста:</small>
                ${d.availSlots.map(s => `
                    <button class="btn-small ${d.castSlot === s.lv ? 'btn-save' : ''}" style="padding:3px 9px; font-size:0.78rem;"
                        onclick="SE_SET_CAST_SLOT(${s.lv})">
                        ${s.lv} круг (${s.left}/${s.max})${s.lv > d.sp.level ? ' ⬆️' : ''}
                    </button>`).join('')}
            </div>` : '';

        const tabBtn = (id, lbl) => `<button class="btn-small ${d.targetTab === id ? 'btn-save' : ''}" style="flex:1; padding:6px 8px; font-size:0.82rem;" onclick="SE_SET_TARGET_TAB('${id}')">${lbl}</button>`;

        let tabBody = '';
        if (d.targetTab === 'creatures') {
            const isSelfSel = d.selectedToks.includes('__self__');
            const selfRow = `
                <button class="btn-small ${isSelfSel ? 'btn-save' : ''}" style="width:100%; text-align:left; padding:7px 10px; margin-bottom:6px; display:flex; justify-content:space-between;"
                    onclick="SE_TOGGLE_TARGET_TOK('__self__')">
                    <span>👤 <b>На себя (${ESC(c?.name || 'Герой')})</b></span>
                    <small>❤️ ${c?.hp}/${c?.maxHp} • 🛡️ КБ ${CAC(c)}</small>
                </button>`;

            const tokRows = tokens.map((t, idx) => {
                if (!t || (t.isPlayer && t.charIdx === PI) || (t.hp ?? 1) <= 0) return '';
                const isSel = d.selectedToks.includes(String(idx));
                const dist = (myTok && typeof window.CALC_MAP_DISTANCE_FT === 'function')
                    ? ` • 📏 ${window.CALC_MAP_DISTANCE_FT(st, myTok.x, myTok.y, t.x, t.y)} фт` : '';
                const roleTag = t.isPlayer ? '🤝 Союзник' : '👹 Враг';
                return `
                    <button class="btn-small ${isSel ? 'btn-save' : ''}" style="width:100%; text-align:left; padding:7px 10px; margin-bottom:5px; display:flex; justify-content:space-between; align-items:center;"
                        onclick="SE_TOGGLE_TARGET_TOK('${idx}')">
                        <span>${isSel ? '🎯 ' : ''}${ESC(t.icon || (t.isPlayer ? '🛡️' : '👹'))} <b>${ESC(t.name)}</b> <small style="opacity:0.8;">(${roleTag}${dist})</small></span>
                        <small>❤️ ${t.hp}/${t.maxHp} • КБ ${t.ac || 12}</small>
                    </button>`;
            }).join('');

            const aoeHint = d.meta.targetMode === 'aoe'
                ? `<div style="font-size:0.8rem; color:#fde047; margin-bottom:7px;">💥 Заклинание по площади (радиус ~${d.meta.radiusFt || 15} фт): выберите главную цель-центр — все рядом попадут в зону автоматически!</div>`
                : '';

            tabBody = `${aoeHint}${selfRow}${tokRows || '<div style="color:var(--ui-muted,#888); font-size:0.84rem; padding:10px; text-align:center;">Других живых фишек на карте нет.</div>'}`;
        } else if (d.targetTab === 'objects') {
            const visiblePins = pins
                .map((p, idx) => ({ p, idx }))
                .filter(x => x.p && (!x.p.hidden || IS_GM()));

            const pinBtns = visiblePins.map(({ p, idx }) => `
                <button class="btn-small ${d.selectedPinIdx === idx ? 'btn-save' : ''}" style="width:100%; text-align:left; padding:7px 10px; margin-bottom:5px; display:flex; justify-content:space-between;"
                    onclick="window._seCastDraft.selectedPinIdx=${idx}; RENDER_SPELL_TARGET_MODAL_PUB();">
                    <span>${ESC(p.icon || '📍')} <b>${ESC(p.label)}</b> ${p.locked && !p.unlocked ? '<small>(🔒 заперто)</small>' : ''}</span>
                    <small style="opacity:0.75;">(${p.x}%, ${p.y}%)</small>
                </button>`).join('');

            tabBody = `
                <div style="font-size:0.82rem; color:var(--ui-muted,#aaa); margin-bottom:7px;">
                    🧱 Применить заклинание к <b>значку на карте</b> (сундук, дверь, ловушка) или <b>объекту окружения</b> (стена, пол, факел, замок):
                </div>
                ${pinBtns ? `<div style="max-height:150px; overflow-y:auto; margin-bottom:8px;">${pinBtns}</div>` : ''}
                <div>
                    <small style="color:var(--ui-muted,#aaa);">Или укажите любой объект окружения вручную (стена, деревянная дверь, факел, мост...):</small>
                    <input type="text" id="se-free-obj-inp" value="${ESC(d.freeObjectText)}"
                        oninput="window._seCastDraft.freeObjectText=this.value;"
                        placeholder="Напр.: Деревянная дверь таверны / Каменная стена / Факел на стене"
                        style="width:100%; padding:7px 9px; margin-top:4px; background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); border-radius:7px; text-align:left; box-sizing:border-box;">
                </div>`;
        } else {
            tabBody = `
                <div style="font-size:0.82rem; color:var(--ui-muted,#aaa); margin-bottom:8px;">
                    📍 Выберите точку на карте (% координат) для ${d.meta.kind === 'teleport' ? 'телепортации (до 30 фт)' : 'размещения магической зоны / эффекта'}:
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                    <label style="font-size:0.82rem;">По горизонтали X (0–100%):
                        <input type="range" min="5" max="95" value="${Math.round(d.pointX)}" oninput="window._seCastDraft.pointX=Number(this.value); document.getElementById('se-pt-lbl').textContent=window._seCastDraft.pointX+'% / '+window._seCastDraft.pointY+'%';" style="width:100%;">
                    </label>
                    <label style="font-size:0.82rem;">По вертикали Y (0–100%):
                        <input type="range" min="5" max="95" value="${Math.round(d.pointY)}" oninput="window._seCastDraft.pointY=Number(this.value); document.getElementById('se-pt-lbl').textContent=window._seCastDraft.pointX+'% / '+window._seCastDraft.pointY+'%';" style="width:100%;">
                    </label>
                </div>
                <div style="margin-top:6px; font-size:0.84rem; color:var(--ui-accent,#d2b278);">Точка на карте: <b id="se-pt-lbl">${Math.round(d.pointX)}% / ${Math.round(d.pointY)}%</b></div>`;
        }

        const previewDice = d.meta.dice ? SCALE_DICE_FORMULA(d.meta.dice, d.sp.level, d.castSlot, c?.level) : '';
        const concWarn = (d.meta.isConc && c?.activeConcentration)
            ? `<div style="background:#332414; border-left:3px solid #f59e0b; padding:6px 10px; border-radius:6px; font-size:0.8rem; color:#fde68a; margin-bottom:9px;">⚠️ Требует Концентрации — текущая концентрация на «<b>${ESC(c.activeConcentration.spellName)}</b>» прекратится!</div>`
            : '';

        cont.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px; margin-bottom:10px;">
                <h2 style="margin:0; border:none; padding:0; font-size:1.2rem;">${d.meta.icon || '✨'} ${ESC(d.sp.name)}</h2>
                <button class="btn-small" onclick="document.getElementById('se-spell-cast-modal').classList.remove('active')">✕</button>
            </div>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:9px 11px; margin-bottom:10px; font-size:0.84rem;">
                <div style="color:var(--ui-accent,#d2b278); margin-bottom:3px;">
                    <b>${d.sp.level === 0 ? 'Заговор' : d.sp.level + ' круг'}</b> • ${ESC(d.sp.school)} • ⏱️ ${ESC(d.sp.time)} • 📏 ${ESC(d.sp.range)} • ⏳ ${ESC(d.sp.duration)}
                </div>
                <div style="color:var(--ui-text,#ddd); line-height:1.4;">${ESC(d.sp.desc)}</div>
                <div style="margin-top:5px; font-size:0.78rem; color:var(--ui-muted,#aaa);">
                    🎯 Атака закл.: <b>${MS(d.cStats.atkBonus)}</b> • 🛡️ Сл спасброска: <b>${d.cStats.spellDC}</b>${previewDice ? ` • 🎲 Формула: <b>${previewDice}</b>` : ''}
                </div>
            </div>

            ${concWarn}
            ${slotBar}

            <div style="display:flex; gap:5px; margin-bottom:9px;">
                ${tabBtn('creatures', '⚔️ Существа / Себя')}
                ${tabBtn('objects', '🧱 Объект / Предмет')}
                ${tabBtn('point', '📍 Точка / Зона')}
            </div>

            <div style="max-height:34vh; overflow-y:auto; margin-bottom:12px;">${tabBody}</div>

            <div style="display:flex; justify-content:flex-end; gap:8px;">
                <button onclick="document.getElementById('se-spell-cast-modal').classList.remove('active')">Отмена</button>
                <button class="btn-save" onclick="SE_CONFIRM_CAST()">✨ Применить заклинание</button>
            </div>
        `;
        modal.classList.add('active');
    }
    window.RENDER_SPELL_TARGET_MODAL_PUB = RENDER_SPELL_TARGET_MODAL;

    // ================================================================
    // 5. ИСПОЛНЕНИЕ ЭФФЕКТА ЗАКЛИНАНИЯ (ПО СУЩЕСТВАМ, ОБЛАСТИ И ОБЪЕКТАМ)
    // ================================================================
    function ROLL_TARGET_SAVE(tok, cs, saveStatKey, dc) {
        let mod = 0;
        if (tok.isPlayer && cs[tok.charIdx]) {
            mod = (typeof GET_CHAR_CHECK_BONUS === 'function')
                ? GET_CHAR_CHECK_BONUS(cs[tok.charIdx], 'Спасбросок: ' + (STAT_RU[saveStatKey] || 'Ловкость'))
                : GM(cs[tok.charIdx][saveStatKey] || 10);
        } else {
            // Приближённый бонус спасброска монстра от его КБ/ХП
            mod = Math.max(-1, Math.min(6, Math.floor(((tok.ac || 12) - 10) / 2)));
        }
        const d20 = Math.floor(Math.random() * 20) + 1;
        const tot = d20 + mod;
        const saved = (d20 === 20) || (d20 !== 1 && tot >= dc);
        return { d20, mod, tot, saved };
    }

    function DAMAGE_TOKEN_AND_CHAR(st, cs, tIdx, dmg) {
        const tok = st.tokens && st.tokens[tIdx];
        if (!tok || dmg <= 0) return;
        const rc = CUR_ROOM();
        if (tok.isPlayer && cs[tok.charIdx]) {
            const fn = ch => {
                if (typeof APPLY_DAMAGE_WITH_TEMP_HP === 'function') APPLY_DAMAGE_WITH_TEMP_HP(ch, dmg);
                else ch.hp = Math.max(0, (ch.hp ?? 10) - dmg);
                tok.hp = ch.hp;
            };
            if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[tok.charIdx], rc, fn);
            else fn(cs[tok.charIdx]);
        } else {
            tok.hp = Math.max(0, (tok.hp || 0) - dmg);
        }
    }

    function HEAL_TOKEN_AND_CHAR(st, cs, tIdx, amount, fullHeal, cleanse) {
        const tok = st.tokens && st.tokens[tIdx];
        const rc = CUR_ROOM();
        const applyToHero = ch => {
            if (!ch) return 0;
            const before = ch.hp ?? 0;
            const gain = fullHeal ? ((ch.maxHp || 10) - before) : amount;
            ch.hp = Math.min(ch.maxHp || 10, before + Math.max(0, gain));
            return ch.hp - before;
        };
        let healed = 0;
        if (tIdx === '__self__') {
            if (cs[PI]) {
                if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[PI], rc, ch => { healed = applyToHero(ch); });
                else healed = applyToHero(cs[PI]);
                const myT = (st.tokens || []).find(t => t && t.isPlayer && t.charIdx === PI);
                if (myT) {
                    myT.hp = cs[PI].hp;
                    if (cleanse && Array.isArray(myT.conditions)) myT.conditions = myT.conditions.filter(x => ['conc', 'invisible', 'rage'].includes(x));
                }
            }
            return healed;
        }
        if (!tok) return 0;
        if (tok.isPlayer && cs[tok.charIdx]) {
            if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[tok.charIdx], rc, ch => { healed = applyToHero(ch); tok.hp = ch.hp; });
            else { healed = applyToHero(cs[tok.charIdx]); tok.hp = cs[tok.charIdx].hp; }
        } else {
            const before = tok.hp || 0;
            tok.hp = Math.min(tok.maxHp || 20, fullHeal ? (tok.maxHp || 20) : (before + amount));
            healed = tok.hp - before;
        }
        if (cleanse && Array.isArray(tok.conditions)) {
            tok.conditions = tok.conditions.filter(x => ['conc', 'invisible', 'rage'].includes(x));
        }
        return healed;
    }

    function ADD_COND_TO_TOKEN(tok, condId) {
        if (!tok || !condId) return;
        if (!Array.isArray(tok.conditions)) tok.conditions = [];
        if (!tok.conditions.includes(condId)) tok.conditions.push(condId);
    }

    window.SE_CONFIRM_CAST = function() {
        const d = window._seCastDraft;
        if (!d) return;

        const cs = GC(), c = cs[PI];
        if (!c) return;
        const st = GET_MAP_STATE();
        const tokens = st.tokens || [];
        const myTok = tokens.find(t => t && t.isPlayer && t.charIdx === PI);
        const sp = d.sp, meta = d.meta, cStats = d.cStats;

        // 1. Списываем ячейку заклинания (если не заговор)
        if (sp.level > 0) {
            if (!c.usedSpellSlots) c.usedSpellSlots = {1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0,9:0};
            c.usedSpellSlots[d.castSlot] = (c.usedSpellSlots[d.castSlot] || 0) + 1;
        }

        // 2. Списываем действие в бою (если каст из хотбара или в бою)
        const isBonus = /бонус/i.test(sp.time || '');
        const isReact = /реакц/i.test(sp.time || '');
        if (c.inCombat && st.turnOrder && st.turnOrder.active && !isReact) {
            const to = ENSURE_TURN_STATE(st);
            if (isBonus) to.bonusLeft = Math.max(0, to.bonusLeft - 1);
            else { to.actionsLeft = Math.max(0, to.actionsLeft - 1); if (to.actionsLeft === 0) to.attacksLeft = 0; }
            to.hasActed = true;
        }

        // 3. Обработка Концентрации
        if (meta.isConc) {
            if (Array.isArray(st.pins)) {
                st.pins = st.pins.filter(p => !(p && p._spellZoneOwner === PI && p._spellConc));
            }
            if (Array.isArray(c.activeSpellEffects)) {
                c.activeSpellEffects = c.activeSpellEffects.filter(e => !e.isConc);
            }
            c.activeConcentration = { spellName: sp.name, icon: meta.icon || '✨', startedAt: Date.now() };
            if (myTok) ADD_COND_TO_TOKEN(myTok, 'conc');
        }

        const logLines = [];
        const castSlotNote = (sp.level > 0 && d.castSlot > sp.level) ? ` (апкаст ${d.castSlot} кр.)` : '';

        // === ВЕТКА A: ПРИМЕНЕНИЕ К НЕОДУШЕВЛЁННОМУ ОБЪЕКТУ / ЗНАЧКУ ===
        if (d.targetTab === 'objects') {
            const freeTxt = (document.getElementById('se-free-obj-inp')?.value || d.freeObjectText || '').trim();
            const pin = (!freeTxt && d.selectedPinIdx >= 0 && st.pins) ? st.pins[d.selectedPinIdx] : null;
            const objLabel = freeTxt || (pin ? pin.label : 'объект окружения');

            let effDesc = `воздействует на «<b>${ESC(objLabel)}</b>»`;
            if (meta.dice) {
                const formula = SCALE_DICE_FORMULA(meta.dice, sp.level, d.castSlot, c.level);
                const objDmg = Math.max(1, window.ROLL(formula));
                effDesc = `наносит <b>${objDmg} урона</b> (${meta.dmgType || 'магией'}) объекту «<b>${ESC(objLabel)}</b>»!`;
                if (pin && pin.locked && !pin.unlocked && objDmg >= 14) {
                    pin.unlocked = true;
                    if (pin.pinType === 'door') pin.icon = '🔓';
                    effDesc += ' 💥 <b>Замок/преграда разрушены — объект открыт!</b>';
                }
            } else if (NORM(sp.name) === 'починка') {
                effDesc = `аккуратно чинит повреждение на «<b>${ESC(objLabel)}</b>»!`;
            } else if (NORM(sp.name) === 'волшебная рука' || NORM(sp.name) === 'телекинез') {
                effDesc = `дистанционно манипулирует объектом «<b>${ESC(objLabel)}</b>»!`;
                if (pin && pin.pinType === 'trap' && !pin.disarmed) {
                    pin.used = true; pin.hidden = false;
                    effDesc += ' ⚙️ <b>Ловушка безопасно разряжена издалека!</b>';
                }
            } else if (meta.kind === 'dispel') {
                effDesc = `рассеивает магические чары на «<b>${ESC(objLabel)}</b>»!`;
                if (pin && pin._spellZone) {
                    st.pins.splice(d.selectedPinIdx, 1);
                    effDesc += ' ✨ <b>Магическая зона снята с карты!</b>';
                }
            }
            logLines.push(`🧱 ${meta.icon} <b>${ESC(sp.name)}</b>${castSlotNote}: ${effDesc}`);
        }
        // === ВЕТКА B: ТОЧКА / ЗОНА / ТЕЛЕПОРТАЦИЯ ===
        else if (d.targetTab === 'point' || meta.kind === 'teleport' || meta.kind === 'zone') {
            if (meta.kind === 'teleport' && myTok) {
                myTok.x = d.pointX;
                myTok.y = d.pointY;
                logLines.push(`💨 <b>${ESC(sp.name)}</b>: ${ESC(c.name)} мгновенно телепортируется в точку (${Math.round(d.pointX)}%, ${Math.round(d.pointY)}%)!`);
            } else {
                if (!st.pins) st.pins = [];
                st.pins.push({
                    id: Date.now(),
                    x: d.pointX, y: d.pointY,
                    pinType: 'note',
                    icon: meta.zoneIcon || meta.icon || '✨',
                    color: '#a855f7',
                    label: `${sp.name} (${meta.radiusFt || 15} фт)`,
                    actionText: `Магическая зона от ${c.name}: ${sp.desc}`,
                    hidden: false,
                    _spellZone: true,
                    _spellZoneOwner: PI,
                    _spellConc: !!meta.isConc
                });
                logLines.push(`${meta.zoneIcon || '✨'} <b>${ESC(sp.name)}</b>${castSlotNote}: на карте создана магическая зона (${meta.radiusFt || 15} фт)!`);
            }
        }
        // === ВЕТКА C: СУЩЕСТВА / СЕБЯ / AoE ===
        else {
            let targets = d.selectedToks.slice();
            if (!targets.length) targets = ['__self__'];

            // Если AoE — автоматически собираем все живые фишки в радиусе от центральной цели!
            if (meta.targetMode === 'aoe') {
                const centerKey = targets[0];
                const centerTok = (centerKey === '__self__') ? myTok : tokens[parseInt(centerKey, 10)];
                if (centerTok && typeof window.CALC_MAP_DISTANCE_FT === 'function') {
                    const rad = meta.radiusFt || 15;
                    const inZone = [];
                    tokens.forEach((t, idx) => {
                        if (!t || (t.hp ?? 1) <= 0) return;
                        if (meta.kind !== 'heal' && t.isPlayer && t.charIdx === PI) return;
                        const dist = window.CALC_MAP_DISTANCE_FT(st, centerTok.x, centerTok.y, t.x, t.y);
                        if (dist <= rad + 2.5) inZone.push(String(idx));
                    });
                    if (inZone.length) targets = inZone;
                }
            }

            // 1) БАФФ
            if (meta.kind === 'buff') {
                const b = Object.assign({}, meta.buff);
                if (meta.tempHpBase) {
                    const gain = meta.tempHpBase + Math.max(0, d.castSlot - sp.level) * (meta.tempHpPerUpcast || 5);
                    c.tempHP = Math.max(c.tempHP || 0, gain);
                    b.thornsDmg = gain;
                }
                targets.forEach(tk => {
                    if (tk === '__self__') {
                        APPLY_BUFF_TO_CHAR(c, b, meta.isConc);
                        if (meta.condition && myTok) ADD_COND_TO_TOKEN(myTok, meta.condition);
                        logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b>${castSlotNote} → <b>${ESC(c.name)}</b>: ${ESC(b.desc)}`);
                    } else {
                        const tok = tokens[parseInt(tk, 10)];
                        if (tok && tok.isPlayer && cs[tok.charIdx]) {
                            APPLY_BUFF_TO_CHAR(cs[tok.charIdx], b, false);
                            tok.ac = CAC(cs[tok.charIdx]);
                            if (meta.condition) ADD_COND_TO_TOKEN(tok, meta.condition);
                            logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b>${castSlotNote} → <b>${ESC(tok.name)}</b>: ${ESC(b.desc)}`);
                        } else if (tok) {
                            if (meta.condition) ADD_COND_TO_TOKEN(tok, meta.condition);
                            logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b> → <b>${ESC(tok.name)}</b>!`);
                        }
                    }
                });
            }
            // 2) ЛЕЧЕНИЕ / СНЯТИЕ ДЕБАФФОВ
            else if (meta.kind === 'heal' || meta.kind === 'cleanse') {
                const formula = meta.dice ? SCALE_DICE_FORMULA(meta.dice, sp.level, d.castSlot, c.level) : '';
                targets.forEach(tk => {
                    const rollVal = meta.flatHeal || (formula ? Math.max(1, window.ROLL(formula) + (meta.addMod ? cStats.mod : 0)) : 0);
                    const gained = HEAL_TOKEN_AND_CHAR(st, cs, tk === '__self__' ? '__self__' : parseInt(tk, 10), rollVal, !!meta.fullHeal, !!meta.cleanse);
                    const name = tk === '__self__' ? c.name : (tokens[parseInt(tk, 10)]?.name || 'Цель');
                    logLines.push(`💚 <b>${ESC(sp.name)}</b>${castSlotNote} → <b>${ESC(name)}</b>: ${gained > 0 ? `+${gained} ХП` : 'состояния сняты'}!`);
                });
            }
            // 3) АВТОПОПАДАНИЕ (Волшебная стрела)
            else if (meta.kind === 'auto_hit') {
                const totalDarts = (meta.darts || 3) + Math.max(0, d.castSlot - sp.level);
                let totalDmg = 0;
                const rolls = [];
                for (let i = 0; i < totalDarts; i++) {
                    const r = Math.max(1, window.ROLL(meta.dartDice || '1к4+1'));
                    rolls.push(r); totalDmg += r;
                }
                const tIdx = parseInt(targets[0], 10);
                const tok = tokens[tIdx];
                if (tok) {
                    DAMAGE_TOKEN_AND_CHAR(st, cs, tIdx, totalDmg);
                    logLines.push(`✨ <b>${ESC(sp.name)}</b> (${totalDarts} стрел: ${rolls.join('+')}) → <b>${ESC(tok.name)}</b>: автопопадание <b>${totalDmg} урона</b> (${meta.dmgType})!${tok.hp <= 0 ? ' 💀 ПОВЕРЖЕН!' : ''}`);
                } else {
                    logLines.push(`✨ <b>${ESC(sp.name)}</b> (${totalDarts} стрел): <b>${totalDmg} урона</b> (${meta.dmgType})!`);
                }
            }
            // 4) УСЫПЛЕНИЕ (Пул ХП 5к8)
            else if (meta.kind === 'sleep') {
                const extraDice = Math.max(0, d.castSlot - sp.level) * 2;
                let pool = window.ROLL(`${5 + extraDice}к8`);
                const initPool = pool;
                const sorted = targets
                    .map(k => ({ idx: parseInt(k, 10), tok: tokens[parseInt(k, 10)] }))
                    .filter(x => x.tok && x.tok.hp > 0)
                    .sort((a, b) => a.tok.hp - b.tok.hp);
                const slept = [];
                sorted.forEach(x => {
                    if (x.tok.hp <= pool) {
                        pool -= x.tok.hp;
                        ADD_COND_TO_TOKEN(x.tok, 'unconscious');
                        slept.push(`${x.tok.name} (${x.tok.hp} ХП)`);
                    }
                });
                logLines.push(`💤 <b>Усыпление</b>${castSlotNote} (пул <b>${initPool} ХП</b>): ${slept.length ? `усыплены — <b>${slept.join(', ')}</b>!` : 'никого не удалось усыпить (у целей больше ХП).'}`);
            }
            // 5) УРОН СО СПАСБРОСКОМ (Огненный шар, Молния, Волна грома, Священное пламя и др.)
            else if (meta.kind === 'save_dmg' || meta.kind === 'zone_control') {
                const formula = meta.dice ? SCALE_DICE_FORMULA(meta.dice, sp.level, d.castSlot, c.level) : '';
                const baseDmg = formula ? Math.max(1, window.ROLL(formula)) : 0;
                targets.forEach(tk => {
                    const tIdx = parseInt(tk, 10);
                    const tok = tokens[tIdx];
                    if (!tok) return;
                    const sv = ROLL_TARGET_SAVE(tok, cs, meta.saveStat || 'dex', cStats.spellDC);
                    const dmg = sv.saved ? (meta.halfOnSave ? Math.floor(baseDmg / 2) : 0) : baseDmg;
                    if (dmg > 0) DAMAGE_TOKEN_AND_CHAR(st, cs, tIdx, dmg);
                    if (!sv.saved && meta.condition) ADD_COND_TO_TOKEN(tok, meta.condition);
                    if (!sv.saved && meta.pushFt && myTok) {
                        const dx = tok.x - myTok.x, dy = tok.y - myTok.y;
                        const len = Math.max(1, Math.hypot(dx, dy));
                        tok.x = Math.max(4, Math.min(96, Math.round((tok.x + (dx / len) * 6) * 10) / 10));
                        tok.y = Math.max(4, Math.min(96, Math.round((tok.y + (dy / len) * 6) * 10) / 10));
                    }
                    logLines.push(`${meta.icon} <b>${ESC(tok.name)}</b> — спас ${STAT_RU[meta.saveStat] || 'Ловк'} (${sv.tot} vs Сл ${cStats.spellDC}): ${sv.saved ? 'успех' : 'провал'} → ${dmg > 0 ? `<b>${dmg} урона</b>` : 'без урона'}${!sv.saved && meta.condLabel ? ` + <b>${meta.condLabel}</b>` : ''}${tok.hp <= 0 ? ' 💀 ПОВЕРЖЕН!' : ''}`);
                });
            }
            // 6) АТАКА ЗАКЛИНАНИЕМ (Огненный снаряд, Луч холода, Леденящее прикосновение)
            else if (meta.kind === 'atk_dmg') {
                const formula = SCALE_DICE_FORMULA(meta.dice, sp.level, d.castSlot, c.level);
                const tIdx = parseInt(targets[0], 10);
                const tok = tokens[tIdx];
                const d20 = Math.floor(Math.random() * 20) + 1;
                const isCrit = d20 === 20;
                const atkTot = d20 === 1 ? 1 : (d20 + cStats.atkBonus);
                const tAC = tok ? (tok.ac || 12) : 12;
                const hit = isCrit || (d20 !== 1 && atkTot >= tAC);

                if (hit) {
                    let dmg = Math.max(1, window.ROLL(formula));
                    if (isCrit) dmg += Math.max(1, window.ROLL(formula));
                    if (tok) DAMAGE_TOKEN_AND_CHAR(st, cs, tIdx, dmg);
                    logLines.push(`🎯 <b>${ESC(sp.name)}</b>${castSlotNote} → <b>${ESC(tok ? tok.name : 'Цель')}</b>: попадание <b>${atkTot}</b> (КБ ${tAC})${isCrit ? ' 💥 КРИТ!' : ''} → <b>${dmg} урона</b> (${meta.dmgType})!${tok && tok.hp <= 0 ? ' 💀 ПОВЕРЖЕН!' : ''}`);
                } else {
                    logLines.push(`🛡️ <b>${ESC(sp.name)}</b> → <b>${ESC(tok ? tok.name : 'Цель')}</b>: ПРОМАХ (${atkTot} vs КБ ${tAC}).`);
                }
            }
            // 7) КОНТРОЛЬ (Удержание, Слепота, Ужас, Очарование)
            else if (meta.kind === 'control') {
                targets.forEach(tk => {
                    const tIdx = parseInt(tk, 10);
                    const tok = tokens[tIdx];
                    if (!tok) return;
                    const sv = ROLL_TARGET_SAVE(tok, cs, meta.saveStat || 'wis', cStats.spellDC);
                    if (!sv.saved) ADD_COND_TO_TOKEN(tok, meta.condition);
                    logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b> → <b>${ESC(tok.name)}</b> (спас ${STAT_RU[meta.saveStat] || 'Мудр'}: ${sv.tot} vs Сл ${cStats.spellDC}): ${sv.saved ? '🛡️ сопротивлялся' : `⛓️ наложено «<b>${meta.condLabel}</b>»`}`);
                });
            }
            // 8) ПОРОГ ХП (Слово силы: оглушение / смерть)
            else if (meta.kind === 'hp_threshold') {
                const tIdx = parseInt(targets[0], 10);
                const tok = tokens[tIdx];
                if (tok) {
                    if ((tok.hp || 0) <= meta.hpLimit) {
                        if (meta.instantKill) DAMAGE_TOKEN_AND_CHAR(st, cs, tIdx, tok.hp || 999);
                        else ADD_COND_TO_TOKEN(tok, meta.condition);
                        logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b> → <b>${ESC(tok.name)}</b>: сработало! ${meta.instantKill ? '💀 Цель мгновенно повержена!' : `Наложено «${meta.condLabel}»!`}`);
                    } else {
                        logLines.push(`${meta.icon} <b>${ESC(sp.name)}</b> → <b>${ESC(tok.name)}</b>: у цели слишком много ХП (>${meta.hpLimit}).`);
                    }
                }
            }
            // 9) РАССЕИВАНИЕ МАГИИ
            else if (meta.kind === 'dispel') {
                targets.forEach(tk => {
                    if (tk === '__self__') {
                        c.activeSpellEffects = [];
                        logLines.push(`🌀 <b>Рассеивание магии</b>: все магические эффекты сняты с ${ESC(c.name)}.`);
                    } else {
                        const tok = tokens[parseInt(tk, 10)];
                        if (tok) {
                            tok.conditions = [];
                            if (tok.isPlayer && cs[tok.charIdx]) cs[tok.charIdx].activeSpellEffects = [];
                            logLines.push(`🌀 <b>Рассеивание магии</b>: магические эффекты и состояния сняты с <b>${ESC(tok.name)}</b>!`);
                        }
                    }
                });
            }
            // 10) ПРОЧИЕ РОЛЕВЫЕ ЗАКЛИНАНИЯ
            else {
                const names = targets.map(tk => tk === '__self__' ? c.name : (tokens[parseInt(tk, 10)]?.name || 'цель')).join(', ');
                logLines.push(`✨ <b>${ESC(sp.name)}</b>${castSlotNote} → <b>${ESC(names)}</b>: ${ESC(sp.desc)}`);
            }
        }

        // Синхронизируем КБ/скорость и сохраняем
        AB(c);
        if (myTok) { myTok.ac = CAC(c); myTok.hp = c.hp; }
        SC(cs);
        SAVE_MAP_STATE(st);

        window._lastCastSucceeded = true;
        document.getElementById('se-spell-cast-modal')?.classList.remove('active');

        const summaryHtml = logLines.join('<br>');
        window._bg3CombatLogBanner = `<div style="background:#211936; border-left:4px solid #a855f7; padding:8px 12px; border-radius:7px; margin-bottom:8px; font-size:0.88rem; color:#f3e8ff;">${summaryHtml}</div>`;
        LOG_COMBAT_TO_CHAT(summaryHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

        if (typeof window.PLAY_MAP_VFX === 'function') {
            const vfxType = meta.kind === 'heal' ? 'heal' : (/огн/i.test(meta.dmgType || sp.name) ? 'fire' : (/холод/i.test(meta.dmgType || sp.name) ? 'frost' : 'arcane'));
            window.PLAY_MAP_VFX(vfxType, { label: `${meta.icon || '✨'} ${sp.name}` });
        }

        RMC();
        if (typeof RENDER_MAP_AREA === 'function') RENDER_MAP_AREA();
        if (document.getElementById('attacks-modal')?.classList.contains('active') && typeof OAT === 'function') OAT();
        if (!c.inCombat) {
            showMessage(`${meta.icon || '✨'} ${sp.name}`, summaryHtml);
        }
    };

    // ================================================================
    // 6. ПАНЕЛЬ АКТИВНЫХ БАФФОВ И КОНЦЕНТРАЦИИ В КАРТОЧКЕ ГЕРОЯ (RMC)
    // ================================================================
    function RENDER_ACTIVE_SPELLS_IN_CARD() {
        const charCard = document.querySelector('#left-column .char-card');
        const c = (typeof GC === 'function') ? GC()[PI] : null;
        let box = document.getElementById('se-active-buffs-box');
        if (IS_GM() || !charCard || !c) { if (box) box.remove(); return; }

        const effs = Array.isArray(c.activeSpellEffects) ? c.activeSpellEffects : [];
        const conc = c.activeConcentration;
        if (!effs.length && !conc) { if (box) box.remove(); return; }

        if (!box) {
            box = document.createElement('div');
            box.id = 'se-active-buffs-box';
            box.style.cssText = 'margin-top:8px; display:flex; flex-direction:column; gap:4px; text-align:left;';
            const hpBar = charCard.querySelector('.hp-bar');
            if (hpBar) hpBar.after(box); else charCard.appendChild(box);
        }

        const concHTML = conc ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; background:#241936; border:1px solid #a855f7; border-radius:7px; padding:4px 8px; font-size:0.76rem; color:#e9d5ff;">
                <span>🧠 Конц.: <b>${ESC(conc.spellName)}</b></span>
                <button class="btn-small" style="padding:1px 6px; font-size:0.7rem;" title="Прекратить концентрацию" onclick="SE_DROP_CONCENTRATION('отменено вручную')">✕</button>
            </div>` : '';

        const pillsHTML = effs.length ? `
            <div style="display:flex; gap:4px; flex-wrap:wrap;">
                ${effs.map(e => `
                    <span title="${ESC(e.desc || e.name)}" style="display:inline-flex; align-items:center; gap:4px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:7px; padding:2px 7px; font-size:0.74rem; color:var(--ui-accent,#e6c88c);">
                        ${ESC(e.icon || '✨')} ${ESC(e.name)}
                        <b style="cursor:pointer; color:#f87171; margin-left:2px;" onclick="SE_DROP_BUFF('${ESC_JS(e.id)}')">×</b>
                    </span>`).join('')}
            </div>` : '';

        box.innerHTML = concHTML + pillsHTML;
    }

    const _ORIG_RMC_SE = window.RMC;
    if (typeof _ORIG_RMC_SE === 'function') {
        window.RMC = function() {
            _ORIG_RMC_SE();
            RENDER_ACTIVE_SPELLS_IN_CARD();
        };
    }

    // ================================================================
    // 7. ПЕРЕХВАТ CAST_SPELL И BG3_PLAYER_CAST_SPELL
    // ================================================================
    window.CAST_SPELL = function(spellName) {
        if (typeof IS_ROOM_PAUSED === 'function' && IS_ROOM_PAUSED()) {
            showMessage('⏸️ Игра на паузе', 'Сотворение заклинаний недоступно на паузе.');
            window._lastCastSucceeded = false;
            return false;
        }
        return OPEN_SPELL_TARGET_MODAL(spellName, false);
    };

    window.BG3_PLAYER_CAST_SPELL = function(spellName) {
        const cs = GC(), c = cs[PI];
        const sp = gameData.spells.find(s => s.name === spellName);
        if (!c || !sp) return;
        const st = GET_MAP_STATE(), to = ENSURE_TURN_STATE(st);
        const isBonus = /бонус/i.test(sp.time || '');
        const isReact = /реакц/i.test(sp.time || '');
        if (!isReact) {
            if (isBonus && to.bonusLeft <= 0) { showMessage('🔶 Нет бонусного действия', 'Вы уже потратили бонусное действие в этом ходу.'); return; }
            if (!isBonus && to.actionsLeft <= 0) { showMessage('🟢 Нет действия', 'Вы уже потратили основное действие в этом ходу.'); return; }
        }
        OPEN_SPELL_TARGET_MODAL(spellName, true);
    };

    RENDER_ACTIVE_SPELLS_IN_CARD();
})();
