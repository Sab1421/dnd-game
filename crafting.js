// ================================================================
// ⚒️ СИСТЕМА КРАФТА, АЛХИМИИ, УЛУЧШЕНИЯ СНАРЯЖЕНИЯ И ЗАЧАРОВАНИЯ (crafting.js)
// Нативно встроено в «🎒 Рюкзак» игрока и «⚒️ Мастерская и Рецепты» Гейм-Мастера.
// Все бонусы (+1/+2/+3, стихийный урон, вампиризм, крит 19-20, КБ, ХП, спасы, яды)
// работают автоматически в бою и Листе персонажа.
// ================================================================
(function INIT_CRAFTING_SYSTEM() {
    if (typeof gameData === 'undefined') return;

    const FB_ROOMS_URL = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2/rooms";

    if (typeof ROOM_PROGRESS_FIELDS !== 'undefined' && Array.isArray(ROOM_PROGRESS_FIELDS)) {
        if (!ROOM_PROGRESS_FIELDS.includes('_craftGatherUsed')) ROOM_PROGRESS_FIELDS.push('_craftGatherUsed');
    }

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const NORM = s => String(s || '').toLowerCase().replace(/ё/g, 'е').trim();
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    // ================================================================
    // 1. БАЗА МАТЕРИАЛОВ, РЕЦЕПТОВ, УЛУЧШЕНИЙ И ЗАЧАРОВАНИЙ
    // ================================================================
    const MATERIALS = [
        // Алхимия
        { name: 'Целебная трава',   cat: 'alchemy', icon: '🌿', weight: 0.2, price: '5 зм',   desc: 'Ароматные листья для варки целебных зелий и отваров.' },
        { name: 'Лунный цвет',      cat: 'alchemy', icon: '🪷', weight: 0.2, price: '15 зм',  desc: 'Редкий цветок, усиливающий зелья лечения и эликсиры.' },
        { name: 'Ядовитая железа',  cat: 'alchemy', icon: '🧪', weight: 0.3, price: '18 зм',  desc: 'Токсичный реагент для ядов и кислотных склянок.' },
        { name: 'Огненный мох',     cat: 'alchemy', icon: '🔥', weight: 0.2, price: '12 зм',  desc: 'Горючий мох для алхимического огня и масел.' },
        { name: 'Стеклянная склянка', cat: 'alchemy', icon: '🫙', weight: 0.2, price: '2 зм', desc: 'Пустая прочная колба с пробкой.' },
        // Кузня и кожевничество
        { name: 'Железный слиток',  cat: 'forge',   icon: '🪨', weight: 2,   price: '10 зм',  desc: 'Базовый металл для ковки оружия, стрел и закалки +1.' },
        { name: 'Закалённая сталь', cat: 'forge',   icon: '⛓️', weight: 2,   price: '35 зм',  desc: 'Высокопрочная сталь для мастерского снаряжения +2.' },
        { name: 'Мифриловая руда',  cat: 'forge',   icon: '💎', weight: 1.5, price: '95 зм',  desc: 'Легендарный лёгкий металл для улучшений +3.' },
        { name: 'Крепкая кожа',     cat: 'forge',   icon: '🧥', weight: 1,   price: '8 зм',   desc: 'Выделанная шкура для доспехов, ремней и рукоятей.' },
        { name: 'Точильный камень', cat: 'forge',   icon: '🪨', weight: 0.5, price: '6 зм',   desc: 'Абразивный брусок для доводки клинков и доспехов.' },
        // Зачарование
        { name: 'Магическая пыль',  cat: 'enchant', icon: '✨', weight: 0.1, price: '25 зм',  desc: 'Измельчённые кристаллы эфира — основа любых чар.' },
        { name: 'Кристалл маны',    cat: 'enchant', icon: '🔮', weight: 0.3, price: '60 зм',  desc: 'Концентрированный источник магии для сильных зачарований.' },
        { name: 'Рунический камень',cat: 'enchant', icon: '🪨', weight: 0.5, price: '45 зм',  desc: 'Камень с вырезанным контуром руны для защиты и чар.' },
        { name: 'Сердце элементаля',cat: 'enchant', icon: '☄️', weight: 0.5, price: '80 зм',  desc: 'Сгусток стихийной энергии огня, льда или бури.' }
    ];

    // Добавляем все материалы в каталог D&D (для автоподсказок в Рюкзаке, Наградах и Лавке)
    if (gameData.items && Array.isArray(gameData.items.catalog)) {
        MATERIALS.forEach(m => {
            if (!gameData.items.catalog.some(x => NORM(x.name) === NORM(m.name))) {
                gameData.items.catalog.push({
                    name: m.name, type: 'misc', weight: m.weight, price: m.price,
                    icon: m.icon, description: m.desc
                });
            }
        });
    }

    const ALCHEMY_RECIPES = [
        {
            id: 'alc_heal_1', cat: 'alchemy', name: 'Зелье лечения', icon: '🧪', qty: 1,
            gold: 10, dc: 11, skill: 'Природа', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Целебная трава', qty: 2 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: { name: 'Зелье лечения', type: 'potion', icon: '🧪', weight: 0.5, price: '50 зм', heal: '2к4+2', desc: 'Восстанавливает 2к4+2 ХП при выпивании.' }
        },
        {
            id: 'alc_heal_2', cat: 'alchemy', name: 'Большое зелье лечения', icon: '❤️‍🩹', qty: 1,
            gold: 35, dc: 14, skill: 'Медицина', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Целебная трава', qty: 2 }, { name: 'Лунный цвет', qty: 2 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: { name: 'Большое зелье лечения', type: 'potion', icon: '❤️‍🩹', weight: 0.5, price: '150 зм', heal: '4к4+4', desc: 'Восстанавливает 4к4+4 ХП при выпивании.' }
        },
        {
            id: 'alc_antidote', cat: 'alchemy', name: 'Противоядие', icon: '💚', qty: 1,
            gold: 8, dc: 11, skill: 'Медицина', tool: 'Инструменты травничества',
            ingredients: [{ name: 'Целебная трава', qty: 1 }, { name: 'Ядовитая железа', qty: 1 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: { name: 'Противоядие', type: 'potion', icon: '💚', weight: 0.3, price: '50 зм', craftEffect: { kind: 'antidote' }, desc: 'Снимает состояние «Отравление» и даёт преимущество на спасы от яда на 1 час.' }
        },
        {
            id: 'alc_stoneskin', cat: 'alchemy', name: 'Эликсир каменной кожи', icon: '🛡️', qty: 1,
            gold: 20, dc: 13, skill: 'Природа', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Лунный цвет', qty: 1 }, { name: 'Магическая пыль', qty: 1 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: { name: 'Эликсир каменной кожи', type: 'potion', icon: '🛡️', weight: 0.5, price: '90 зм', craftEffect: { kind: 'tempHp', amount: 12 }, desc: 'Даёт +12 временных ХП.' }
        },
        {
            id: 'alc_viper_poison', cat: 'alchemy', name: 'Яд гадюки (смазка)', icon: '☠️', qty: 1,
            gold: 15, dc: 13, skill: 'Природа', tool: 'Набор отравителя',
            ingredients: [{ name: 'Ядовитая железа', qty: 2 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: {
                name: 'Яд гадюки', type: 'potion', icon: '☠️', weight: 0.3, price: '80 зм',
                craftEffect: { kind: 'coating', label: '☠️ Яд гадюки', bonusDice: '1к6', dmgType: 'ядом', charges: 3 },
                desc: 'Наносится на оружие: следующие 3 попадания наносят +1к6 урона ядом.'
            }
        },
        {
            id: 'alc_sharp_oil', cat: 'alchemy', name: 'Масло остроты (смазка)', icon: '✨', qty: 1,
            gold: 25, dc: 14, skill: 'Магия', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Огненный мох', qty: 1 }, { name: 'Магическая пыль', qty: 1 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: {
                name: 'Масло остроты', type: 'potion', icon: '✨', weight: 0.3, price: '110 зм',
                craftEffect: { kind: 'coating', label: '✨ Масло остроты', atkBonus: 2, dmgBonus: 2, charges: 3 },
                desc: 'Наносится на оружие: следующие 3 атаки получают +2 к попаданию и +2 к урону.'
            }
        },
        {
            id: 'alc_fire_bomb', cat: 'alchemy', name: 'Алхимический огонь', icon: '💣', qty: 1,
            gold: 12, dc: 12, skill: 'Магия', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Огненный мох', qty: 2 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: {
                name: 'Алхимический огонь', type: 'potion', icon: '💣', weight: 1, price: '50 зм',
                craftEffect: { kind: 'bomb', dice: '2к6', dmgType: 'огнём' },
                desc: 'Метательная колба: в бою бросается в выбранную цель на карте (2к6 урона огнём).'
            }
        },
        {
            id: 'alc_acid_bomb', cat: 'alchemy', name: 'Кислотная склянка', icon: '🧫', qty: 1,
            gold: 12, dc: 12, skill: 'Природа', tool: 'Инструменты алхимика',
            ingredients: [{ name: 'Ядовитая железа', qty: 1 }, { name: 'Огненный мох', qty: 1 }, { name: 'Стеклянная склянка', qty: 1 }],
            result: {
                name: 'Кислотная склянка', type: 'potion', icon: '🧫', weight: 1, price: '50 зм',
                craftEffect: { kind: 'bomb', dice: '2к6', dmgType: 'кислотой' },
                desc: 'Метательная колба: в бою наносит 2к6 урона кислотой выбранной цели на карте.'
            }
        }
    ];

    const FORGE_RECIPES = [
        {
            id: 'frg_arrows', cat: 'forge', name: 'Стрелы (×20)', icon: '🏹', qty: 20,
            gold: 1, dc: 10, skill: 'Ловкость рук', tool: 'Инструменты плотника',
            ingredients: [{ name: 'Железный слиток', qty: 1 }],
            result: { name: 'Стрелы', type: 'misc', icon: '🏹', weight: 0.05, price: '1 зм', desc: 'Колчан из 20 кованых стрел.' }
        },
        {
            id: 'frg_bolts', cat: 'forge', name: 'Арбалетные болты (×20)', icon: '🏹', qty: 20,
            gold: 1, dc: 10, skill: 'Ловкость рук', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 1 }],
            result: { name: 'Арбалетные болты', type: 'misc', icon: '🏹', weight: 0.07, price: '1 зм', desc: '20 тяжёлых арбалетных болтов.' }
        },
        {
            id: 'frg_dagger', cat: 'forge', name: 'Кинжал', icon: '🗡️', qty: 1,
            gold: 2, dc: 11, skill: 'Атлетика', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 1 }],
            result: { name: 'Кинжал', type: 'weapon', isWeapon: true, icon: '🗡️', damage: '1к4', damageType: 'колющий', finesse: true, properties: 'лёгкое, фехтовальное, метательное (20/60)', weight: 1, price: '2 зм', desc: 'Лёгкий кованый клинок.' }
        },
        {
            id: 'frg_longsword', cat: 'forge', name: 'Длинный меч', icon: '⚔️', qty: 1,
            gold: 10, dc: 13, skill: 'Атлетика', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 2 }, { name: 'Крепкая кожа', qty: 1 }],
            result: { name: 'Длинный меч', type: 'weapon', isWeapon: true, icon: '⚔️', damage: '1к8', damageType: 'рубящий', properties: 'универсальное (1к10)', weight: 3, price: '15 зм', desc: 'Классический рыцарский клинок.' }
        },
        {
            id: 'frg_greataxe', cat: 'forge', name: 'Секира', icon: '🪓', qty: 1,
            gold: 15, dc: 13, skill: 'Атлетика', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 3 }, { name: 'Крепкая кожа', qty: 1 }],
            result: { name: 'Секира', type: 'weapon', isWeapon: true, icon: '🪓', damage: '1к12', damageType: 'рубящий', properties: 'тяжёлое, двуручное', weight: 7, price: '30 зм', desc: 'Массивная двуручная секира.' }
        },
        {
            id: 'frg_shield', cat: 'forge', name: 'Щит', icon: '🛡️', qty: 1,
            gold: 6, dc: 11, skill: 'Атлетика', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 1 }, { name: 'Крепкая кожа', qty: 1 }],
            result: { name: 'Щит', type: 'shield', isShield: true, icon: '🛡️', ac: 2, properties: 'щит', weight: 6, price: '10 зм', desc: 'Укреплённый щит (+2 к КБ).' }
        },
        {
            id: 'frg_leather', cat: 'forge', name: 'Кожаный доспех', icon: '🧥', qty: 1,
            gold: 8, dc: 11, skill: 'Ловкость рук', tool: 'Инструменты кожевника',
            ingredients: [{ name: 'Крепкая кожа', qty: 3 }],
            result: { name: 'Кожаный доспех', type: 'armor', icon: '🛡️', ac: 11, properties: 'лёгкий', weight: 10, price: '10 зм', desc: 'Гибкий лёгкий доспех (КБ 11 + Ловк).' }
        },
        {
            id: 'frg_chainmail', cat: 'forge', name: 'Кольчуга', icon: '⛓️', qty: 1,
            gold: 35, dc: 14, skill: 'Атлетика', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 3 }, { name: 'Закалённая сталь', qty: 1 }],
            result: { name: 'Кольчуга', type: 'armor', icon: '🛡️', ac: 16, properties: 'тяжёлый', weight: 55, price: '75 зм', desc: 'Тяжёлый стальной доспех (КБ 16).' }
        },
        {
            id: 'frg_lockpicks', cat: 'forge', name: 'Воровские инструменты', icon: '🔧', qty: 1,
            gold: 10, dc: 12, skill: 'Ловкость рук', tool: 'Инструменты кузнеца',
            ingredients: [{ name: 'Железный слиток', qty: 1 }, { name: 'Точильный камень', qty: 1 }],
            result: { name: 'Воровские инструменты', type: 'tool', icon: '🔧', weight: 1, price: '25 зм', desc: 'Тонкие отмычки и щипцы для замков и ловушек.' }
        }
    ];

    const UPGRADE_TIERS = [
        {
            level: 1, title: '+1 (Закалённое)', dc: 13, gold: 35,
            weaponIng: [{ name: 'Железный слиток', qty: 2 }, { name: 'Точильный камень', qty: 1 }],
            armorIng:  [{ name: 'Железный слиток', qty: 2 }, { name: 'Крепкая кожа', qty: 1 }],
            descWeapon: '+1 к попаданию и +1 к урону', descArmor: '+1 к КБ'
        },
        {
            level: 2, title: '+2 (Мастерское)', dc: 16, gold: 120,
            weaponIng: [{ name: 'Закалённая сталь', qty: 2 }, { name: 'Магическая пыль', qty: 1 }],
            armorIng:  [{ name: 'Закалённая сталь', qty: 2 }, { name: 'Магическая пыль', qty: 1 }],
            descWeapon: '+2 к попаданию и +2 к урону', descArmor: '+2 к КБ'
        },
        {
            level: 3, title: '+3 (Легендарное)', dc: 19, gold: 350,
            weaponIng: [{ name: 'Мифриловая руда', qty: 2 }, { name: 'Кристалл маны', qty: 1 }],
            armorIng:  [{ name: 'Мифриловая руда', qty: 2 }, { name: 'Кристалл маны', qty: 1 }],
            descWeapon: '+3 к попаданию и +3 к урону', descArmor: '+3 к КБ'
        }
    ];

    const ENCHANTMENTS = [
        // Для оружия
        { id: 'w_fire',     forType: 'weapon', icon: '🔥', name: 'Пламенное',     dc: 14, gold: 50,  ing: [{ name: 'Магическая пыль', qty: 2 }, { name: 'Сердце элементаля', qty: 1 }], bonusDice: '1к6', dmgType: 'огнём',      desc: '+1к6 урона огнём при каждом попадании.' },
        { id: 'w_frost',    forType: 'weapon', icon: '❄️', name: 'Морозное',      dc: 14, gold: 50,  ing: [{ name: 'Магическая пыль', qty: 2 }, { name: 'Сердце элементаля', qty: 1 }], bonusDice: '1к6', dmgType: 'холодом',    desc: '+1к6 урона холодом при каждом попадании.' },
        { id: 'w_storm',    forType: 'weapon', icon: '⚡', name: 'Грозовое',      dc: 14, gold: 50,  ing: [{ name: 'Магическая пыль', qty: 2 }, { name: 'Кристалл маны', qty: 1 }],     bonusDice: '1к6', dmgType: 'молнией',    desc: '+1к6 урона молнией при каждом попадании.' },
        { id: 'w_radiant',  forType: 'weapon', icon: '✨', name: 'Светоносное',   dc: 15, gold: 65,  ing: [{ name: 'Кристалл маны', qty: 1 },   { name: 'Рунический камень', qty: 1 }], bonusDice: '1к6', dmgType: 'излучением', desc: '+1к6 урона излучением (особо опасно для нежити).' },
        { id: 'w_vampiric', forType: 'weapon', icon: '🩸', name: 'Вампирское',    dc: 16, gold: 90,  ing: [{ name: 'Кристалл маны', qty: 1 },   { name: 'Ядовитая железа', qty: 2 }],   bonusDice: '1к4', dmgType: 'некротикой', lifesteal: true, desc: '+1к4 некротического урона и лечит вас на половину этого урона.' },
        { id: 'w_keen',     forType: 'weapon', icon: '🎯', name: 'Острота',       dc: 15, gold: 75,  ing: [{ name: 'Рунический камень', qty: 1 }, { name: 'Точильный камень', qty: 2 }], crit19: true, desc: 'Критический удар срабатывает на 19 и 20 на к20!' },
        // Для доспехов, щитов и аксессуаров
        { id: 'a_ward',     forType: 'gear',   icon: '🛡️', name: 'Ограждение',    dc: 15, gold: 75,  ing: [{ name: 'Рунический камень', qty: 1 }, { name: 'Магическая пыль', qty: 2 }], acBonus: 1, desc: 'Даёт +1 к Классу Брони (КБ) пока надето.' },
        { id: 'a_resil',    forType: 'gear',   icon: '🍀', name: 'Стойкость',     dc: 15, gold: 80,  ing: [{ name: 'Рунический камень', qty: 1 }, { name: 'Кристалл маны', qty: 1 }],   saveBonus: 1, desc: 'Даёт +1 ко всем Спасброскам пока надето.' },
        { id: 'a_swift',    forType: 'gear',   icon: '💨', name: 'Лёгкость',      dc: 13, gold: 45,  ing: [{ name: 'Магическая пыль', qty: 2 },   { name: 'Лунный цвет', qty: 1 }],     speedBonus: 5, desc: 'Увеличивает скорость передвижения на +5 футов.' },
        { id: 'a_vitality', forType: 'gear',   icon: '❤️', name: 'Жизненная сила',dc: 14, gold: 65,  ing: [{ name: 'Кристалл маны', qty: 1 },     { name: 'Целебная трава', qty: 2 }],  maxHpBonus: 5, desc: 'Увеличивает максимум ХП на +5 пока надето.' },
        { id: 'a_element',  forType: 'gear',   icon: '🔥', name: 'Защита от стихий', dc: 15, gold: 70, ing: [{ name: 'Сердце элементаля', qty: 1 }, { name: 'Рунический камень', qty: 1 }], desc: 'Даёт сопротивление огню и холоду (урон стихиями вдвое меньше).' }
    ];

    // ================================================================
    // 2. СОСТОЯНИЕ И СИНХРОНИЗАЦИЯ ПО КОМНАТАМ (FIREBASE)
    // ================================================================
    const DEFAULT_ROOM_CFG = () => ({
        settings: { requireMaterials: true, requireRoll: true, allowEnchant: true },
        customRecipes: []
    });

    window._craftRoomCache = {}; // { [rc]: { settings, customRecipes } }
    window._craftUi = {
        invTab: 'bag',          // 'bag' | 'alchemy' | 'forge' | 'enchant'
        forgeSub: 'upgrade',    // 'upgrade' | 'craft'
        selectedGearIdx: -1,    // Индекс выбранной вещи для улучшения/зачарования
        lastBanner: '',
        gmTab: 'rules',         // 'rules' | 'recipes' | 'mats'
        gmPickedImg: ''
    };
    window._craftLastCtxIdx = null;

    let activeCraftRoom = null;
    let activeCraftRef = null;

    function GET_ROOM_CRAFT(rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return DEFAULT_ROOM_CFG();
        if (!window._craftRoomCache[code]) {
            try {
                const raw = localStorage.getItem('dnd_craft_room_' + code);
                if (raw) window._craftRoomCache[code] = Object.assign(DEFAULT_ROOM_CFG(), JSON.parse(raw));
            } catch (e) {}
        }
        if (!window._craftRoomCache[code]) window._craftRoomCache[code] = DEFAULT_ROOM_CFG();
        const cfg = window._craftRoomCache[code];
        if (!cfg.settings) cfg.settings = DEFAULT_ROOM_CFG().settings;
        if (!Array.isArray(cfg.customRecipes)) cfg.customRecipes = cfg.customRecipes ? Object.values(cfg.customRecipes) : [];
        return cfg;
    }

    function SAVE_ROOM_CRAFT(cfg, rc) {
        const code = String(rc || CUR_ROOM() || '');
        if (!code) return;
        window._craftRoomCache[code] = cfg;
        try { localStorage.setItem('dnd_craft_room_' + code, JSON.stringify(cfg)); } catch (e) {}

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/rooms/${code}/crafting`).set(cfg).catch(() => {});
        } else {
            fetch(`${FB_ROOMS_URL}/${encodeURIComponent(code)}/crafting.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cfg)
            }).catch(() => {});
        }
    }

    function SYNC_CRAFT_FOR_ROOM(roomCode) {
        const nextRc = roomCode ? String(roomCode) : null;
        if (nextRc === activeCraftRoom && (!nextRc || activeCraftRef)) return;
        if (activeCraftRef) { activeCraftRef.off(); activeCraftRef = null; }
        activeCraftRoom = nextRc;
        if (!nextRc) return;

        fetch(`${FB_ROOMS_URL}/${encodeURIComponent(nextRc)}/crafting.json`)
            .then(r => r.ok ? r.json() : null)
            .then(data => {
                if (activeCraftRoom !== nextRc || !data) return;
                window._craftRoomCache[nextRc] = Object.assign(DEFAULT_ROOM_CFG(), data);
                if (document.getElementById('gm-craft-modal-marker')) window.RENDER_GM_CRAFT_MODAL();
            })
            .catch(() => {});

        const attach = () => {
            if (activeCraftRoom !== nextRc) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                activeCraftRef = firebase.database().ref(`campaign_v2/rooms/${nextRc}/crafting`);
                activeCraftRef.on('value', (snap) => {
                    if (activeCraftRoom !== nextRc) return;
                    const val = snap.val();
                    if (val) {
                        window._craftRoomCache[nextRc] = Object.assign(DEFAULT_ROOM_CFG(), val);
                        try { localStorage.setItem('dnd_craft_room_' + nextRc, JSON.stringify(window._craftRoomCache[nextRc])); } catch (e) {}
                        if (document.getElementById('gm-craft-modal-marker')) window.RENDER_GM_CRAFT_MODAL();
                        if (document.getElementById('inventory-modal')?.classList.contains('active') && window._craftUi.invTab !== 'bag') OINV();
                    }
                });
                return true;
            }
            return false;
        };
        if (!attach()) {
            const t = setInterval(() => { if (attach()) clearInterval(t); }, 700);
            setTimeout(() => clearInterval(t), 20000);
        }
    }

    // ================================================================
    // 3. СТИЛИ МАСТЕРСКОЙ (ТЁМНЫЕ ПОЛЯ, БЕЗ БЕЛЫХ БЛОКОВ)
    // ================================================================
    function ENSURE_CRAFT_CSS() {
        if (document.getElementById('crafting-module-css')) return;
        const st = document.createElement('style');
        st.id = 'crafting-module-css';
        st.textContent = `
            .cr-tabs {
                display: flex; gap: 6px; flex-wrap: wrap;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 9px; padding: 5px; margin-bottom: 12px;
            }
            .cr-tab-btn {
                flex: 1; min-width: 110px; padding: 7px 10px !important;
                border-radius: 7px !important; font-size: 0.86rem !important;
                font-weight: 600 !important; cursor: pointer; box-shadow: none !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important;
            }
            .cr-tab-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .cr-soft-btn {
                background: var(--ui-panel, #221f1c) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border, #3e372f) !important;
                border-radius: 7px !important; padding: 5px 10px !important;
                font-size: 0.82rem !important; cursor: pointer; box-shadow: none !important;
            }
            .cr-soft-btn:hover { border-color: var(--ui-accent, #d2b278) !important; }
            .cr-soft-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
                font-weight: 700 !important;
            }
            .cr-grid {
                display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
                gap: 10px; text-align: left;
            }
            .cr-card {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 11px 12px;
                display: flex; flex-direction: column; gap: 7px; text-align: left;
            }
            .cr-card.is-selected { border-color: var(--ui-accent, #d2b278); box-shadow: inset 3px 0 0 var(--ui-accent, #d2b278); }
            .cr-ing-pill {
                display: inline-flex; align-items: center; gap: 4px;
                padding: 2px 7px; border-radius: 6px; font-size: 0.76rem;
                background: var(--ui-panel, #221f1c); border: 1px solid var(--ui-border, #3e372f);
            }
            .cr-ing-pill.ok { border-color: #4d7c58; color: #9be5a8; }
            .cr-ing-pill.miss { border-color: #824444; color: #f2a3a3; }
            .cr-wrap input[type="text"], .cr-wrap input[type="number"], .cr-wrap select, .cr-wrap textarea {
                background: var(--ui-input-bg, #141210) !important;
                color: var(--ui-text, #e5e0d7) !important;
                border: 1px solid var(--ui-border-strong, #52483c) !important;
                border-radius: 7px !important; text-align: left !important;
                box-sizing: border-box !important; color-scheme: dark;
            }
            .cr-wrap select option { background: var(--ui-panel, #221f1c); color: var(--ui-text, #e5e0d7); }
        `;
        document.head.appendChild(st);
    }

    // ================================================================
    // 4. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ РЕСУРСОВ, ДЕНЕГ И БРОСКОВ
    // ================================================================
    function TOTAL_CP(c) {
        const m = (c && c.money) ? c.money : { gp: 0, sp: 0, cp: 0 };
        return (parseInt(m.gp, 10) || 0) * 100 + (parseInt(m.sp, 10) || 0) * 10 + (parseInt(m.cp, 10) || 0);
    }

    function HAS_GOLD(c, gpCost) {
        return TOTAL_CP(c) >= Math.round((gpCost || 0) * 100);
    }

    function SPEND_GOLD(c, gpCost) {
        if (!gpCost || gpCost <= 0) return true;
        const needCp = Math.round(gpCost * 100);
        let left = TOTAL_CP(c) - needCp;
        if (left < 0) return false;
        c.money = {
            gp: Math.floor(left / 100),
            sp: Math.floor((left % 100) / 10),
            cp: left % 10
        };
        return true;
    }

    function ITEM_QTY(it) {
        return it ? Math.max(0, parseInt(it.qty ?? 1, 10) || 0) : 0;
    }

    function COUNT_ITEM(c, itemName) {
        const target = NORM(itemName);
        return (Array.isArray(c?.inventory) ? c.inventory : []).reduce((sum, it) =>
            (it && !it.equipped && NORM(it.name) === target) ? sum + ITEM_QTY(it) : sum, 0);
    }

    function CONSUME_ITEM(c, itemName, qtyNeed) {
        let left = Math.max(0, parseInt(qtyNeed, 10) || 0);
        const target = NORM(itemName);
        if (COUNT_ITEM(c, itemName) < left) return false;
        for (let i = (c.inventory || []).length - 1; i >= 0 && left > 0; i--) {
            const it = c.inventory[i];
            if (!it || it.equipped || NORM(it.name) !== target) continue;
            const have = ITEM_QTY(it);
            if (have > left) { it.qty = String(have - left); left = 0; }
            else { left -= have; c.inventory.splice(i, 1); }
        }
    }

    function ADD_ITEM_STACK(c, obj) {
        if (!c || !obj || !obj.name) return;
        if (!Array.isArray(c.inventory)) c.inventory = [];
        const addQ = ITEM_QTY(obj);
        if (!addQ) return;
        const signature = it => JSON.stringify(Object.keys(it).sort().reduce((out, key) => {
            if (key !== 'qty' && key !== 'equipped') out[key] = it[key];
            return out;
        }, {}));
        const ex = c.inventory.find(it => it && !it.equipped && signature(it) === signature(obj));
        if (ex) {
            ex.qty = String(ITEM_QTY(ex) + addQ);
        } else {
            c.inventory.push(Object.assign({}, JSON.parse(JSON.stringify(obj)), { equipped: false, qty: String(addQ) }));
        }
    }

    function CHECK_INGREDIENTS(c, ingList, requireMats) {
        if (!requireMats || !Array.isArray(ingList) || !ingList.length) return true;
        const totals = new Map();
        for (const ing of ingList) {
            if (!ing || !ing.name) return false;
            const qty = Number(ing.qty ?? 1);
            if (!Number.isInteger(qty) || qty <= 0) return false;
            const key = NORM(ing.name);
            totals.set(key, (totals.get(key) || 0) + qty);
        }
        return [...totals].every(([name, qty]) => COUNT_ITEM(c, name) >= qty);
    }

    function GET_CRAFT_BONUS(c, skillName, toolName) {
        const baseSkill = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, skillName) : GM(c.intl || 10);
        const hasToolProf = Array.isArray(c.toolProficiencies) && toolName && c.toolProficiencies.some(t => NORM(t) === NORM(toolName));
        const hasToolItem = toolName && (c.inventory || []).some(it => it && ITEM_QTY(it) > 0 && NORM(it.name) === NORM(toolName));
        const toolBonus = (hasToolProf || hasToolItem) ? GPB(c.level || 1) : 0;
        const adv = !!(hasToolProf && hasToolItem);
        return { bonus: baseSkill + toolBonus, adv, hasTool: hasToolProf || hasToolItem };
    }

    function ROLL_CRAFT_CHECK(c, dc, skillName, toolName, requireRoll) {
        if (!requireRoll) return { ok: true, crit: false, d20: 20, total: dc, bonus: 0, text: 'автоуспех (правило комнаты)' };
        const info = GET_CRAFT_BONUS(c, skillName, toolName);
        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = info.adv ? (Math.floor(Math.random() * 20) + 1) : r1;
        const d20 = Math.max(r1, r2);
        const total = d20 + info.bonus;
        const crit = (d20 === 20);
        const ok = crit || (d20 !== 1 && total >= dc);
        const advStr = info.adv ? ` [${r1},${r2}]` : '';
        return { ok, crit, d20, total, bonus: info.bonus, text: `к20=${d20}${advStr}${MS(info.bonus)} = ${total} против Сл ${dc}` };
    }

    function RENDER_ITEM_ICON(item, sizePx = 24) {
        if (item && item.imgIcon) {
            return `<img src="${ESC(item.imgIcon)}" style="width:${sizePx}px; height:${sizePx}px; object-fit:contain; vertical-align:middle; border-radius:4px;">`;
        }
        return item?.icon || '📦';
    }

    function ALL_RECIPES_BY_CAT(cat) {
        const cfg = GET_ROOM_CRAFT();
        const base = (cat === 'alchemy') ? ALCHEMY_RECIPES : FORGE_RECIPES;
        const custom = (cfg.customRecipes || []).filter(r => r && r.cat === cat);
        return custom.concat(base);
    }

    // ================================================================
    // 5. ИГРОВЫЕ ЭФФЕКТЫ (100% АВТОМАТИЧЕСКИЕ ХУКИ В КБ, ХП, СПАСЫ, БОЙ)
    // ================================================================

    // КБ: +1 от зачарования «🛡️ Ограждение»
    const _ORIG_CAC_CR = window.CAC;
    if (typeof _ORIG_CAC_CR === 'function') {
        window.CAC = function(c) {
            let ac = _ORIG_CAC_CR(c);
            if (c && Array.isArray(c.inventory)) {
                c.inventory.forEach(i => { if (i && i.equipped && i.enchant && i.enchant.acBonus) ac += Number(i.enchant.acBonus) || 0; });
            }
            return ac;
        };
    }

    // Скорость: +5 фт от «💨 Лёгкость»
    const _ORIG_AB_CR = window.AB;
    if (typeof _ORIG_AB_CR === 'function') {
        window.AB = function(c) {
            _ORIG_AB_CR(c);
            if (c && Array.isArray(c.inventory)) {
                let spAdd = 0;
                c.inventory.forEach(i => { if (i && i.equipped && i.enchant && i.enchant.speedBonus) spAdd += Number(i.enchant.speedBonus) || 0; });
                if (spAdd) c.speed = (parseInt(c.speed, 10) || 30) + spAdd;
            }
        };
    }

    // Макс. ХП: +5 от «❤️ Жизненная сила»
    const _ORIG_RHP_CR = window.RHP;
    if (typeof _ORIG_RHP_CR === 'function') {
        window.RHP = function(c) {
            _ORIG_RHP_CR(c);
            if (c && Array.isArray(c.inventory)) {
                let hpAdd = 0;
                c.inventory.forEach(i => { if (i && i.equipped && i.enchant && i.enchant.maxHpBonus) hpAdd += Number(i.enchant.maxHpBonus) || 0; });
                if (hpAdd) {
                    c.maxHp = (c.maxHp || 10) + hpAdd;
                    if (c.hp > c.maxHp) c.hp = c.maxHp;
                }
            }
        };
    }

    // Спасброски: +1 от «🍀 Стойкость»
    const _ORIG_CHK_CR = window.GET_CHAR_CHECK_BONUS;
    if (typeof _ORIG_CHK_CR === 'function') {
        window.GET_CHAR_CHECK_BONUS = function(c, checkName) {
            let bon = _ORIG_CHK_CR(c, checkName);
            if (c && String(checkName || '').startsWith('Спасбросок:') && Array.isArray(c.inventory)) {
                c.inventory.forEach(i => { if (i && i.equipped && i.enchant && i.enchant.saveBonus) bon += Number(i.enchant.saveBonus) || 0; });
            }
            return bon;
        };
    }

    // Бой: бонус +1/+2/+3, стихийные чары, крит 19-20, вампиризм и яды/масла на оружии!
    let _activeAttackItemIdx = null;
    const _ORIG_EXEC_WEP_CR = window._FEATS_EXEC_WEAPON_ATTACK;
    if (typeof _ORIG_EXEC_WEP_CR === 'function') {
        window._FEATS_EXEC_WEAPON_ATTACK = function(invIdx, opts) {
            _activeAttackItemIdx = invIdx;
            try { return _ORIG_EXEC_WEP_CR(invIdx, opts); }
            finally { _activeAttackItemIdx = null; }
        };
    }

    const _ORIG_APPLY_DMG_CR = window.BG3_APPLY_DAMAGE_TO_SELECTED_TOKEN;
    if (typeof _ORIG_APPLY_DMG_CR === 'function') {
        window.BG3_APPLY_DAMAGE_TO_SELECTED_TOKEN = function(dmg, atkTotal, isCrit, actionTitle) {
            if (_activeAttackItemIdx === null) return _ORIG_APPLY_DMG_CR(dmg, atkTotal, isCrit, actionTitle);

            const cs = GC();
            const c = cs[PI];
            const item = c && c.inventory && c.inventory[_activeAttackItemIdx];
            if (!item || (!item.magicBonus && !item.enchant && !item.coating)) {
                return _ORIG_APPLY_DMG_CR(dmg, atkTotal, isCrit, actionTitle);
            }

            const mBon = parseInt(item.magicBonus, 10) || 0;
            const coat = item.coating || null;
            const ench = item.enchant || null;
            const extraNotes = [];

            let adjAtk = atkTotal;
            let adjDmg = dmg;
            let adjCrit = isCrit;

            // Если не натуральная «1», добавляем магический бонус заточки и Масло остроты
            if (atkTotal !== 1) {
                const atkAdd = mBon + (coat && coat.atkBonus ? Number(coat.atkBonus) : 0);
                adjAtk += atkAdd;
                if (mBon > 0) extraNotes.push(`+${mBon}`);
                if (coat && coat.atkBonus) extraNotes.push(`✨+${coat.atkBonus}`);

                // Острота: проверка крита на 19
                if (!adjCrit && ench && ench.crit19) {
                    const pb = GPB(c.level || 1);
                    const sm = GM(c.str || 10), dm = GM(c.dex || 10);
                    const am = (item.finesse && dm >= sm) || item.ranged ? dm : sm;
                    const gwmPen = (window._featPowerAtkGwm && !item.ranged && /тяж[ёе]л/i.test(item.properties || '')) ? -5 : 0;
                    const shPen = (window._featPowerAtkSharp && (item.ranged || /боеприпасы/i.test(item.properties || ''))) ? -5 : 0;
                    const rawD20 = atkTotal - (am + pb + gwmPen + shPen);
                    if (rawD20 === 19) {
                        adjCrit = true;
                        adjDmg += Math.max(1, window.ROLL(item.damage || '1к6'));
                        extraNotes.push('🎯 Крит 19!');
                    }
                }
            }

            adjDmg += mBon + (coat && coat.dmgBonus ? Number(coat.dmgBonus) : 0);

            let bonusElemDmg = 0;
            if (ench && ench.bonusDice) {
                bonusElemDmg = Math.max(1, window.ROLL(ench.bonusDice));
                if (adjCrit) bonusElemDmg += Math.max(1, window.ROLL(ench.bonusDice));
                adjDmg += bonusElemDmg;
                extraNotes.push(`${ench.icon}+${bonusElemDmg} ${ench.dmgType || ''}`);
            }

            if (coat && coat.bonusDice) {
                let cDmg = Math.max(1, window.ROLL(coat.bonusDice));
                if (adjCrit) cDmg += Math.max(1, window.ROLL(coat.bonusDice));
                adjDmg += cDmg;
                extraNotes.push(`${coat.label}: +${cDmg} ${coat.dmgType || ''}`);
            }

            const finalTitle = extraNotes.length ? `${actionTitle} [${extraNotes.join(', ')}]` : actionTitle;
            const stBefore = GET_MAP_STATE();
            const tBefore = stBefore?.tokens && stBefore.tokens[window._bg3SelectedTargetIdx];
            const hitCheck = adjCrit || (atkTotal !== 1 && adjAtk >= (tBefore ? (tBefore.ac || 12) : 12));

            _ORIG_APPLY_DMG_CR(adjDmg, adjAtk, adjCrit, finalTitle);

            // Списываем заряд смазки/яда и применяем Вампиризм при попадании
            let dirtyChar = false;
            const freshCs = GC();
            const freshC = freshCs[PI];
            const freshItem = freshC && freshC.inventory && freshC.inventory[_activeAttackItemIdx];
            if (freshItem && freshItem.coating) {
                freshItem.coating.charges = (Number(freshItem.coating.charges) || 1) - 1;
                if (freshItem.coating.charges <= 0) delete freshItem.coating;
                dirtyChar = true;
            }
            if (hitCheck && ench && ench.lifesteal && bonusElemDmg > 0 && freshC) {
                const heal = Math.max(1, Math.floor(bonusElemDmg / 2));
                freshC.hp = Math.min(freshC.maxHp || 10, (freshC.hp || 0) + heal);
                dirtyChar = true;
                window._bg3CombatLogBanner = (window._bg3CombatLogBanner || '') +
                    `<div style="background:#261620; border-left:3px solid #e06080; padding:5px 10px; border-radius:6px; margin-bottom:8px; font-size:0.84rem; color:#fbcfe8;">🩸 <b>Вампирское зачарование:</b> поглощено <b>+${heal} ХП</b> (${freshC.hp}/${freshC.maxHp}).</div>`;
            }
            if (dirtyChar) { SC(freshCs); RMC(); }
        };
    }

    // Использование сваренных зелий, эликсиров, противоядий, смазок и бомб через CA('use')
    const _ORIG_SCM_CR = window.SCM;
    if (typeof _ORIG_SCM_CR === 'function') {
        window.SCM = function(e, idx) {
            window._craftLastCtxIdx = idx;
            _ORIG_SCM_CR(e, idx);
            const menu = document.getElementById('context-menu');
            const c = GC()[PI];
            const item = c && c.inventory && c.inventory[idx];
            if (!menu || !item) return;

            const t = GET_ITEM_TYPE(item);
            if (['weapon', 'armor', 'shield', 'accessory'].includes(t)) {
                const btn = document.createElement('button');
                btn.textContent = t === 'accessory' ? '✨ Зачаровать' : '⚒️ Улучшить / Зачаровать';
                btn.onclick = () => window.CRAFT_OPEN_ITEM_IN_TAB(idx, t === 'accessory' ? 'enchant' : 'forge');
                const editBtn = Array.from(menu.querySelectorAll('button')).find(b => b.textContent.includes('Редактировать'));
                if (editBtn) editBtn.before(btn);
                else menu.appendChild(btn);
            }
        };
    }

    const _ORIG_DRINK_BG3 = window.BG3_PLAYER_DRINK_POTION;
    if (typeof _ORIG_DRINK_BG3 === 'function') {
        window.BG3_PLAYER_DRINK_POTION = function(invIdx) {
            window._craftLastCtxIdx = invIdx;
            return _ORIG_DRINK_BG3(invIdx);
        };
    }

    window.CRAFT_USE_BOMB_IN_COMBAT = function(invIdx) {
        const cs = GC(), c = cs[PI];
        const item = c && c.inventory && c.inventory[invIdx];
        if (!item || !item.craftEffect || item.craftEffect.kind !== 'bomb' || ITEM_QTY(item) <= 0) return;
        const st = GET_MAP_STATE();
        if (!st) return;
        const tok = st.tokens && st.tokens[window._bg3SelectedTargetIdx];
        if (!tok || tok.isPlayer || Number(tok.hp) <= 0) {
            showMessage('🎯 Выберите цель', 'Выберите живого противника перед броском бомбы.');
            return;
        }
        const to = ENSURE_TURN_STATE(st);
        if (c.inCombat && (!to || to.actionsLeft <= 0)) { showMessage('⚡ Нет Действия', 'Бросок алхимической бомбы требует Действия.'); return; }
        const dmg = Math.max(1, window.ROLL(item.craftEffect.dice || '2к6'));
        USE_ITEM_QUANTITY(c, invIdx);
        if (c.inCombat) { to.actionsLeft = 0; to.attacksLeft = 0; }
        SC(cs);

        if (tok) {
            tok.hp = Math.max(0, (tok.hp || 0) - dmg);
            if (tok.isPlayer && cs[tok.charIdx]) { cs[tok.charIdx].hp = tok.hp; SC(cs); }
            SAVE_MAP_STATE(st);
            const msg = `💣 <b>${ESC(item.name)}</b> → «<b>${ESC(tok.name)}</b>»: нанесено <b>${dmg} урона</b> (${item.craftEffect.dmgType || ''})!${tok.hp <= 0 ? ' 💀 <b>ПОВЕРЖЕН!</b>' : ` (${tok.hp}/${tok.maxHp} ХП)`}`;
            window._bg3CombatLogBanner = `<div style="background:#331e14; border-left:4px solid #f97316; padding:8px 12px; border-radius:6px; margin-bottom:8px; font-size:0.9rem; color:#ffedd5;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        } else {
            SAVE_MAP_STATE(st);
            LOG_COMBAT_TO_CHAT(`💣 бросает «${item.name}» — урон ${dmg} (${item.craftEffect.dmgType || ''}).`);
            showMessage(`💣 ${item.name}`, `Взрыв нанёс <b>${dmg} урона</b> (${item.craftEffect.dmgType || ''})!`);
        }
        RMC();
        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
        if (typeof RENDER_MAP_AREA === 'function') RENDER_MAP_AREA();
    };

    const _ORIG_CA_CR = window.CA;
    if (typeof _ORIG_CA_CR === 'function') {
        window.CA = function(act) {
            if (act === 'use') {
                const idx = (typeof ctxItem !== 'undefined' && ctxItem !== null) ? ctxItem : window._craftLastCtxIdx;
                const cs = GC(), c = cs[PI], item = (idx !== null && c && c.inventory) ? c.inventory[idx] : null;
                if (item && (item.craftEffect || item.heal)) {
                    if (item.heal) {
                        const healed = Math.max(1, window.ROLL(item.heal));
                        APPLY_HEAL(c, healed);
                        USE_ITEM_QUANTITY(c, idx);
                        SC(cs); HCM(); RMC();
                        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
                        LOG_COMBAT_TO_CHAT(`🧪 выпивает «${item.name}» (${item.heal}) → +${healed} ХП (${c.hp}/${c.maxHp}).`);
                        showMessage('🧪 Зелье выпито', `«<b>${ESC(item.name)}</b>» восстановило <b style="color:#6cb878;">+${healed} ХП</b> (${c.hp}/${c.maxHp}).`);
                        return;
                    }
                    const eff = item.craftEffect;
                    if (eff.kind === 'tempHp') {
                        const gain = parseInt(eff.amount, 10) || 10;
                        c.tempHP = Math.max(c.tempHP || 0, gain);
                        USE_ITEM_QUANTITY(c, idx);
                        SC(cs); HCM(); RMC();
                        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
                        LOG_COMBAT_TO_CHAT(`🛡️ выпивает «${item.name}» → +${gain} временных ХП!`);
                        showMessage('🛡️ Эликсир выпит', `Вы получили <b style="color:#5b8fb8;">+${gain} временных ХП</b>!`);
                        return;
                    }
                    if (eff.kind === 'antidote') {
                        const st = GET_MAP_STATE();
                        const myTok = (st.tokens || []).find(t => t.isPlayer && t.charIdx === PI);
                        if (myTok && Array.isArray(myTok.conditions)) {
                            myTok.conditions = myTok.conditions.filter(cd => cd !== 'poisoned');
                            SAVE_MAP_STATE(st);
                        }
                        USE_ITEM_QUANTITY(c, idx);
                        SC(cs); HCM(); RMC();
                        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
                        LOG_COMBAT_TO_CHAT(`💚 выпивает «${item.name}» — отравление снято!`);
                        showMessage('💚 Противоядие', 'Состояние «Отравление» снято, получено преимущество на спасброски от яда на 1 час.');
                        return;
                    }
                    if (eff.kind === 'coating') {
                        const wep = (c.inventory || []).find(w => w && w.equipped && w.isWeapon);
                        if (!wep) { HCM(); showMessage('⚔️ Нет оружия в руках', 'Сначала экипируйте оружие, на которое хотите нанести яд или масло.'); return; }
                        wep.coating = Object.assign({}, eff);
                        USE_ITEM_QUANTITY(c, idx);
                        SC(cs); HCM(); RMC();
                        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
                        if (typeof RENDER_BG3_COMBAT_HUD === 'function') RENDER_BG3_COMBAT_HUD();
                        LOG_COMBAT_TO_CHAT(`🧪 наносит «${item.name}» на «${wep.name}» (${eff.charges} удара)!`);
                        showMessage('🧪 Оружие обработано', `«<b>${ESC(item.name)}</b>» нанесено на <b>${ESC(wep.name)}</b> (действует <b>${eff.charges} удара</b>).`);
                        return;
                    }
                    if (eff.kind === 'bomb') {
                        HCM();
                        window.CRAFT_USE_BOMB_IN_COMBAT(idx);
                        return;
                    }
                }
            }
            return _ORIG_CA_CR(act);
        };
    }

    // Обновляем отображение оружия (с бонусами +1/+2/+3, чарами и смазкой) и бомб в боевом HUD
    const _ORIG_HUD_CR = window.RENDER_BG3_COMBAT_HUD;
    if (typeof _ORIG_HUD_CR === 'function') {
        window.RENDER_BG3_COMBAT_HUD = function() {
            _ORIG_HUD_CR();
            const hud = document.getElementById('bg3-player-combat-hud');
            const c = GC()[PI];
            if (!hud || !c || !c.inCombat) return;
            const cat = window._bg3HotbarCategory || 'weapons';

            if (cat === 'weapons') {
                const pb = GPB(c.level || 1), sm = GM(c.str || 10), dm = GM(c.dex || 10);
                (c.inventory || []).forEach((item, idx) => {
                    if (!item || !item.equipped || !item.isWeapon) return;
                    if (!item.magicBonus && !item.enchant && !item.coating) return;
                    const btn = hud.querySelector(`button[onclick="BG3_PLAYER_USE_WEAPON(${idx})"]`);
                    if (!btn) return;
                    const am = item.finesse ? Math.max(sm, dm) : (item.ranged ? dm : sm);
                    const mBon = parseInt(item.magicBonus, 10) || 0;
                    const cAtk = item.coating?.atkBonus || 0;
                    const cDmg = item.coating?.dmgBonus || 0;
                    const extraTags = [];
                    if (item.enchant?.bonusDice) extraTags.push(`${item.enchant.icon}+${item.enchant.bonusDice}`);
                    if (item.enchant?.crit19) extraTags.push('🎯19-20');
                    if (item.coating) extraTags.push(`${item.coating.label.split(' ')[0]}×${item.coating.charges}`);
                    const smEl = btn.querySelector('small');
                    if (smEl) {
                        smEl.textContent = `Попадание ${MS(am + pb + mBon + cAtk)} | ${item.damage || '1к4'}${MS(am + mBon + cDmg)}${extraTags.length ? ' ' + extraTags.join(' ') : ''}`;
                    }
                });
            } else if (cat === 'items') {
                (c.inventory || []).forEach((item, idx) => {
                    if (!item || !item.craftEffect) return;
                    const btn = hud.querySelector(`button[onclick="BG3_PLAYER_DRINK_POTION(${idx})"]`);
                    if (!btn) return;
                    if (item.craftEffect.kind === 'bomb') {
                        btn.setAttribute('onclick', `CRAFT_USE_BOMB_IN_COMBAT(${idx})`);
                        const smEl = btn.querySelector('small');
                        if (smEl) smEl.textContent = `💣 ${item.craftEffect.dice} ${item.craftEffect.dmgType || ''} • 🟢 Действие`;
                    } else if (item.craftEffect.kind === 'coating') {
                        const smEl = btn.querySelector('small');
                        if (smEl) smEl.textContent = `⚔️ Нанести на оружие • 🔶 Бонус`;
                    }
                });
            }
        };
    }

    // Сброс дневного поиска трав на Отдыхе
    const _ORIG_DSR_CR = window.DSR;
    if (typeof _ORIG_DSR_CR === 'function') {
        window.DSR = function() { _ORIG_DSR_CR(); const cs = GC(); if (cs[PI]) { cs[PI]._craftGatherUsed = false; SC(cs); } };
    }
    const _ORIG_LR_CR = window.EXECUTE_LONG_REST_FOR_PARTY;
    if (typeof _ORIG_LR_CR === 'function') {
        window.EXECUTE_LONG_REST_FOR_PARTY = function() {
            _ORIG_LR_CR();
            const cs = GC(), rc = CUR_ROOM();
            const idxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
            idxs.forEach(i => {
                if (!cs[i]) return;
                if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[i], rc, ch => { ch._craftGatherUsed = false; });
                else cs[i]._craftGatherUsed = false;
            });
            SC(cs);
        };
    }

    // ================================================================
    // 6. ИГРОВЫЕ ДЕЙСТВИЯ КРАФТА (ВСЕ НА WINDOW)
    // ================================================================
    window.CRAFT_SET_INV_TAB = function(tab) {
        window._craftUi.invTab = tab;
        window._craftUi.lastBanner = '';
        OINV();
    };

    window.CRAFT_SET_FORGE_SUB = function(sub) {
        window._craftUi.forgeSub = sub;
        window._craftUi.lastBanner = '';
        OINV();
    };

    window.CRAFT_SELECT_TARGET_ITEM = function(invIdx) {
        window._craftUi.selectedGearIdx = invIdx;
        window._craftUi.lastBanner = '';
        OINV();
    };

    window.CRAFT_OPEN_ITEM_IN_TAB = function(invIdx, tab) {
        HCM();
        window._craftUi.invTab = tab;
        window._craftUi.forgeSub = 'upgrade';
        window._craftUi.selectedGearIdx = invIdx;
        window._craftUi.lastBanner = '';
        OINV();
    };

    window.CRAFT_FORAGE_MATERIALS = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        if (c.inCombat) { showMessage('⚔️ Бой!', 'Во время боя нельзя собирать травы.'); return; }
        if (c._craftGatherUsed) { showMessage('🌿 Уже искали', 'Повторный поиск доступен после Короткого или Длинного отдыха.'); return; }

        const b1 = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, 'Выживание') : GM(c.wis || 10);
        const b2 = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, 'Природа') : GM(c.intl || 10);
        const bon = Math.max(b1, b2);
        const d20 = Math.floor(Math.random() * 20) + 1;
        const tot = d20 + bon;

        const pool = ['Целебная трава', 'Огненный мох', 'Лунный цвет', 'Ядовитая железа', 'Крепкая кожа', 'Железный слиток', 'Магическая пыль'];
        let found = [];
        if (tot >= 18) found = [pool[Math.floor(Math.random() * 4)], pool[4 + Math.floor(Math.random() * 3)], 'Стеклянная склянка'];
        else if (tot >= 12) found = [pool[Math.floor(Math.random() * 3)], pool[Math.floor(Math.random() * 5)]];
        else if (tot >= 8) found = [pool[0]];

        c._craftGatherUsed = true;
        found.forEach(fn => {
            const tpl = MATERIALS.find(m => m.name === fn);
            if (tpl) ADD_ITEM_STACK(c, { name: tpl.name, type: 'misc', icon: tpl.icon, weight: tpl.weight, price: tpl.price, desc: tpl.desc, qty: 1 });
        });
        SC(cs);

        const txt = found.length
            ? `🌿 <b>Поиск материалов</b> (к20=${d20}${MS(bon)} = <b>${tot}</b>): найдено — <b>${found.join(', ')}</b>!`
            : `🌿 <b>Поиск материалов</b> (к20=${d20}${MS(bon)} = <b>${tot}</b>): на этот раз ничего ценного не попалось.`;
        window._craftUi.lastBanner = `<div style="background:${found.length ? '#192e1e' : '#2b2017'}; border-left:4px solid ${found.length ? '#6cb878' : '#d99a4e'}; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${txt}</div>`;
        LOG_COMBAT_TO_CHAT(txt.replace(/<[^>]+>/g, ''));
        RMC(); OINV();
    };

    window.CRAFT_EXEC_RECIPE = function(recipeId) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const cfg = GET_ROOM_CRAFT();
        const allRecs = ALL_RECIPES_BY_CAT('alchemy').concat(ALL_RECIPES_BY_CAT('forge'));
        const rec = allRecs.find(r => r.id === recipeId);
        if (!rec || !rec.result || !rec.result.name) return;
        if (!Number.isFinite(Number(rec.gold || 0)) || Number(rec.gold || 0) < 0) return;

        const reqMats = cfg.settings.requireMaterials !== false;
        if (!HAS_GOLD(c, rec.gold || 0)) { showMessage('🪙 Недостаточно золота', `Нужно ${rec.gold} зм.`); return; }
        if (!CHECK_INGREDIENTS(c, rec.ingredients, reqMats)) { showMessage('📦 Не хватает материалов', 'Соберите или купите нужные ингредиенты.'); return; }

        const roll = ROLL_CRAFT_CHECK(c, rec.dc || 12, rec.skill || 'Природа', rec.tool || '', cfg.settings.requireRoll !== false);

        if (roll.ok) {
            SPEND_GOLD(c, rec.gold || 0);
            if (reqMats) (rec.ingredients || []).forEach(ing => CONSUME_ITEM(c, ing.name, ing.qty || 1));

            const outQty = (roll.crit && rec.cat === 'alchemy') ? (rec.qty || 1) * 2 : (rec.qty || 1);
            const resItem = Object.assign({ qty: String(outQty) }, rec.result, { qty: String(outQty) });
            ADD_ITEM_STACK(c, resItem);
            if (roll.crit && rec.cat !== 'alchemy' && rec.gold > 0) {
                c.money.gp = (parseInt(c.money.gp, 10) || 0) + Math.floor(rec.gold / 2);
            }
            SC(cs);

            const critNote = roll.crit ? (rec.cat === 'alchemy' ? ' 🌟 <b>ШЕДЕВР! Сварено ×2!</b>' : ' 🌟 <b>ШЕДЕВР! Возвращено 50% золота!</b>') : '';
            const msg = `✅ Создано: <b>${ESC(rec.result.name)} ×${outQty}</b> (${roll.text}).${critNote}`;
            window._craftUi.lastBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        } else {
            SPEND_GOLD(c, Math.ceil((rec.gold || 0) / 2));
            if (reqMats) (rec.ingredients || []).forEach(ing => CONSUME_ITEM(c, ing.name, Math.max(1, Math.floor((ing.qty || 1) / 2))));
            SC(cs);
            const msg = `❌ Неудача при создании «<b>${ESC(rec.name)}</b>» (${roll.text}). Потрачена половина ресурсов.`;
            window._craftUi.lastBanner = `<div style="background:#331a1a; border-left:4px solid #d66565; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        }
        RMC(); OINV();
    };

    window.CRAFT_EXEC_UPGRADE = function(invIdx) {
        const cs = GC(), c = cs[PI];
        const item = c && c.inventory && c.inventory[invIdx];
        if (!item) return;

        const curLv = parseInt(item.upgradeLevel, 10) || 0;
        if (curLv < 0 || !['weapon', 'armor', 'shield'].includes(GET_ITEM_TYPE(item))) return;
        if (curLv >= 3) { showMessage('⭐ Максимум', 'Предмет уже улучшен до легендарного +3!'); return; }
        if (ITEM_QTY(item) !== 1) { showMessage('📦 Разделите стопку', 'Улучшать можно только один предмет за раз.'); return; }

        const tier = UPGRADE_TIERS[curLv];
        if (!tier) return;
        const isWep = GET_ITEM_TYPE(item) === 'weapon';
        const ings = isWep ? tier.weaponIng : tier.armorIng;
        const cfg = GET_ROOM_CRAFT();
        const reqMats = cfg.settings.requireMaterials !== false;

        if (!HAS_GOLD(c, tier.gold)) { showMessage('🪙 Недостаточно золота', `Для улучшения ${tier.title} нужно ${tier.gold} зм.`); return; }
        if (!CHECK_INGREDIENTS(c, ings, reqMats)) { showMessage('📦 Не хватает материалов', 'Соберите нужные металлы и камни.'); return; }

        const roll = ROLL_CRAFT_CHECK(c, tier.dc, 'Атлетика', 'Инструменты кузнеца', cfg.settings.requireRoll !== false);
        if (roll.ok) {
            SPEND_GOLD(c, roll.crit ? Math.floor(tier.gold / 2) : tier.gold);
            if (reqMats) ings.forEach(ing => CONSUME_ITEM(c, ing.name, ing.qty));

            if (!item.baseName) item.baseName = item.name.replace(/\s*\+\d+/, '').replace(/\s*\[[^\]]+\]$/, '').trim();
            item.upgradeLevel = tier.level;

            if (isWep) {
                item.magicBonus = tier.level;
            } else {
                if (item.baseAc === undefined) item.baseAc = parseInt(item.ac, 10) || (item.isShield ? 2 : 11);
                item.ac = item.baseAc + tier.level;
            }
            const enchSuffix = item.enchant ? ` [${item.enchant.icon} ${item.enchant.name}]` : '';
            item.name = `${item.baseName} +${tier.level}${enchSuffix}`;

            AB(c); RHP(c); SC(cs);
            const st = GET_MAP_STATE();
            const tok = (st?.tokens || []).find(t => t && t.isPlayer && t.charIdx === PI);
            if (tok) { tok.ac = CAC(c); tok.maxHp = c.maxHp; SAVE_MAP_STATE(st); }

            const msg = `⚒️ <b>Успешная закалка!</b> «<b>${ESC(item.name)}</b>» (${isWep ? tier.descWeapon : tier.descArmor}) — ${roll.text}.${roll.crit ? ' 🌟 Крит: скидка 50% золота!' : ''}`;
            window._craftUi.lastBanner = `<div style="background:#192e1e; border-left:4px solid #6cb878; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        } else {
            SPEND_GOLD(c, Math.ceil(tier.gold / 2));
            if (reqMats) ings.forEach(ing => CONSUME_ITEM(c, ing.name, Math.max(1, Math.floor(ing.qty / 2))));
            SC(cs);
            const msg = `❌ Закалка «<b>${ESC(item.name)}</b>» сорвалась (${roll.text}). Вещь цела, но потеряна половина материалов и золота.`;
            window._craftUi.lastBanner = `<div style="background:#331a1a; border-left:4px solid #d66565; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        }
        RMC(); OINV();
    };

    window.CRAFT_EXEC_ENCHANT = function(invIdx, enchId) {
        const cs = GC(), c = cs[PI];
        const item = c && c.inventory && c.inventory[invIdx];
        const ench = ENCHANTMENTS.find(e => e.id === enchId);
        if (!item || !ench) return;
        if (!['weapon', 'armor', 'shield', 'accessory'].includes(GET_ITEM_TYPE(item))) return;
        if (ITEM_QTY(item) !== 1) { showMessage('📦 Разделите стопку', 'Зачаровывать можно только один предмет за раз.'); return; }

        const cfg = GET_ROOM_CRAFT();
        if (cfg.settings.allowEnchant === false) { showMessage('🔒 Зачарование закрыто', 'Мастер временно отключил зачарование в этой комнате.'); return; }
        if (item.enchant && !confirm(`Заменить текущее зачарование «${item.enchant.name}» на «${ench.name}»?`)) return;

        const reqMats = cfg.settings.requireMaterials !== false;
        if (!HAS_GOLD(c, ench.gold)) { showMessage('🪙 Недостаточно золота', `Для чар «${ench.name}» нужно ${ench.gold} зм.`); return; }
        if (!CHECK_INGREDIENTS(c, ench.ing, reqMats)) { showMessage('📦 Не хватает реагентов', 'Нужны магические камни/пыль.'); return; }

        const roll = ROLL_CRAFT_CHECK(c, ench.dc, 'Магия', 'Инструменты ювелира', cfg.settings.requireRoll !== false);
        if (roll.ok) {
            SPEND_GOLD(c, roll.crit ? Math.floor(ench.gold / 2) : ench.gold);
            if (reqMats) ench.ing.forEach(ing => CONSUME_ITEM(c, ing.name, ing.qty));

            if (!item.baseName) item.baseName = item.name.replace(/\s*\+\d+/, '').replace(/\s*\[[^\]]+\]$/, '').trim();
            item.enchant = {
                id: ench.id, icon: ench.icon, name: ench.name,
                bonusDice: ench.bonusDice || '', dmgType: ench.dmgType || '',
                lifesteal: !!ench.lifesteal, crit19: !!ench.crit19,
                acBonus: ench.acBonus || 0, saveBonus: ench.saveBonus || 0,
                speedBonus: ench.speedBonus || 0, maxHpBonus: ench.maxHpBonus || 0,
                desc: ench.desc
            };
            const lvPart = item.upgradeLevel ? ` +${item.upgradeLevel}` : '';
            item.name = `${item.baseName}${lvPart} [${ench.icon} ${ench.name}]`;
            if (!String(item.desc || '').includes(ench.desc)) {
                item.desc = (item.desc ? item.desc + ' | ' : '') + `✨ Чары (${ench.name}): ${ench.desc}`;
            }

            AB(c); RHP(c); SC(cs);
            const st = GET_MAP_STATE();
            const tok = (st?.tokens || []).find(t => t && t.isPlayer && t.charIdx === PI);
            if (tok) { tok.ac = CAC(c); tok.maxHp = c.maxHp; tok.hp = c.hp; SAVE_MAP_STATE(st); }

            const msg = `✨ <b>Зачарование удалось!</b> «<b>${ESC(item.name)}</b>» — ${ench.desc} (${roll.text}).`;
            window._craftUi.lastBanner = `<div style="background:#241936; border-left:4px solid #a855f7; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; color:#f3e8ff; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        } else {
            SPEND_GOLD(c, Math.ceil(ench.gold / 2));
            if (reqMats) ench.ing.forEach(ing => CONSUME_ITEM(c, ing.name, Math.max(1, Math.floor(ing.qty / 2))));
            SC(cs);
            const msg = `❌ Ритуал зачарования «<b>${ESC(item.name)}</b>» рассеялся (${roll.text}). Предмет не пострадал, потеряна половина реагентов.`;
            window._craftUi.lastBanner = `<div style="background:#331a1a; border-left:4px solid #d66565; padding:8px 12px; border-radius:7px; margin-bottom:10px; font-size:0.88rem; text-align:left;">${msg}</div>`;
            LOG_COMBAT_TO_CHAT(msg.replace(/<[^>]+>/g, ''));
        }
        RMC(); OINV();
    };

    // ================================================================
    // 7. ИНТЕРФЕЙС ВКЛАДОК ВНУТРИ «🎒 РЮКЗАК» (OINV)
    // ================================================================
    function BUILD_ING_PILLS(c, list, reqMats) {
        if (!Array.isArray(list) || !list.length) return '<small style="color:var(--ui-muted,#888);">Без материалов</small>';
        return list.map(ing => {
            const have = COUNT_ITEM(c, ing.name);
            const ok = !reqMats || have >= (ing.qty || 1);
            return `<span class="cr-ing-pill ${ok ? 'ok' : 'miss'}">${ESC(ing.name)}: <b>${have}/${ing.qty || 1}</b></span>`;
        }).join(' ');
    }

    function BUILD_RECIPES_TAB_HTML(c, cat) {
        const cfg = GET_ROOM_CRAFT();
        const reqMats = cfg.settings.requireMaterials !== false;
        const reqRoll = cfg.settings.requireRoll !== false;
        const list = ALL_RECIPES_BY_CAT(cat);

        const forageBar = (cat === 'alchemy') ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:9px 12px; margin-bottom:10px; text-align:left;">
                <div style="font-size:0.84rem; color:var(--ui-muted,#aaa);">
                    <b style="color:var(--ui-accent,#d2b278);">🌿 Полевой сбор (1 раз за отдых):</b> проверка Природы / Выживания для поиска трав и реагентов.
                </div>
                <button class="btn-small btn-save" ${c._craftGatherUsed ? 'disabled style="opacity:0.45;"' : ''} onclick="CRAFT_FORAGE_MATERIALS()">
                    ${c._craftGatherUsed ? '✅ Искали (до отдыха)' : '🌿 Поискать материалы'}
                </button>
            </div>` : '';

        const cards = list.map(rec => {
            const hasG = HAS_GOLD(c, rec.gold || 0);
            const hasM = CHECK_INGREDIENTS(c, rec.ingredients, reqMats);
            const can = hasG && hasM;
            const bInfo = GET_CRAFT_BONUS(c, rec.skill || 'Природа', rec.tool || '');

            return `
                <div class="cr-card">
                    <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                        <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.94rem;">
                            ${RENDER_ITEM_ICON(rec.result || rec, 22)} ${ESC(rec.name)}
                        </div>
                        <span style="font-size:0.76rem; color:${hasG ? '#e6c88c' : '#f2a3a3'}; white-space:nowrap;">🪙 ${rec.gold || 0} зм</span>
                    </div>
                    <div style="font-size:0.8rem; color:var(--ui-muted,#aaa); line-height:1.38;">${ESC(rec.result?.desc || '')}</div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">${BUILD_ING_PILLS(c, rec.ingredients, reqMats)}</div>
                    <div style="margin-top:auto; padding-top:6px; border-top:1px dashed var(--ui-border,#3e372f); display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <small style="color:var(--ui-muted,#9a9286); font-size:0.74rem !important;">
                            ${reqRoll ? `🎲 Сл ${rec.dc || 12} (${ESC(rec.skill || 'Магия')} ${MS(bInfo.bonus)}${bInfo.adv ? ' • 2к20' : ''})` : '⚡ Автоуспех'}
                        </small>
                        <button class="btn-small btn-save" ${!can ? 'disabled style="opacity:0.45;"' : ''} onclick="CRAFT_EXEC_RECIPE('${ESC_JS(rec.id)}')">
                            ${cat === 'alchemy' ? '⚗️ Сварить' : '⚒️ Выковать'}
                        </button>
                    </div>
                </div>`;
        }).join('');

        return `${forageBar}<div class="cr-grid">${cards}</div>`;
    }

    function BUILD_UPGRADE_OR_ENCHANT_HTML(c, mode) {
        const cfg = GET_ROOM_CRAFT();
        if (mode === 'enchant' && cfg.settings.allowEnchant === false) {
            return `<div style="padding:26px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:10px;">🔒 Мастер отключил зачарование в настройках этой комнаты.</div>`;
        }

        const reqMats = cfg.settings.requireMaterials !== false;
        const reqRoll = cfg.settings.requireRoll !== false;
        const allowedTypes = (mode === 'enchant') ? ['weapon', 'armor', 'shield', 'accessory'] : ['weapon', 'armor', 'shield'];
        const gearList = (c.inventory || [])
            .map((item, idx) => ({ item, idx, type: GET_ITEM_TYPE(item) }))
            .filter(x => allowedTypes.includes(x.type));

        if (!gearList.length) {
            return `<div style="padding:26px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:10px;">
                В рюкзаке нет подходящего снаряжения (${mode === 'enchant' ? 'оружия, доспехов, щитов или колец/амулетов' : 'оружия, доспехов или щитов'}).
            </div>`;
        }

        if (!gearList.some(g => g.idx === window._craftUi.selectedGearIdx)) {
            window._craftUi.selectedGearIdx = gearList[0].idx;
        }
        const sel = gearList.find(g => g.idx === window._craftUi.selectedGearIdx) || gearList[0];

        const selectorHTML = gearList.map(g => `
            <button data-custom-bg="1" class="cr-soft-btn ${g.idx === sel.idx ? 'is-active' : ''}"
                style="display:flex; align-items:center; justify-content:space-between; gap:8px; width:100%; margin-bottom:5px; text-align:left;"
                onclick="CRAFT_SELECT_TARGET_ITEM(${g.idx})">
                <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${RENDER_ITEM_ICON(g.item, 18)} <b>${ESC(g.item.name)}</b></span>
                <small style="opacity:0.8; flex-shrink:0;">${g.item.equipped ? 'Надето' : 'Рюкзак'}</small>
            </button>`).join('');

        let rightHTML = '';
        if (mode === 'upgrade') {
            const curLv = parseInt(sel.item.upgradeLevel, 10) || 0;
            const isWep = sel.type === 'weapon';
            if (curLv >= 3) {
                rightHTML = `<div class="cr-card"><b style="color:#6cb878;">⭐ Максимальный уровень улучшения (+3)!</b><div style="font-size:0.86rem; color:var(--ui-muted,#aaa);">«${ESC(sel.item.name)}» уже является легендарным снаряжением. Вы можете добавить на него магические чары во вкладке «✨ Зачарование».</div></div>`;
            } else {
                const tier = UPGRADE_TIERS[curLv];
                const ings = isWep ? tier.weaponIng : tier.armorIng;
                const can = HAS_GOLD(c, tier.gold) && CHECK_INGREDIENTS(c, ings, reqMats);
                const bInfo = GET_CRAFT_BONUS(c, 'Атлетика', 'Инструменты кузнеца');

                rightHTML = `
                    <div class="cr-card">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                            <b style="color:var(--ui-accent,#d2b278); font-size:1.02rem;">⚒️ Улучшение до ${tier.title}</b>
                            <span style="font-size:0.84rem; color:${HAS_GOLD(c, tier.gold) ? '#e6c88c' : '#f2a3a3'};">🪙 ${tier.gold} зм</span>
                        </div>
                        <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:9px 11px; font-size:0.88rem;">
                            <div>Предмет: <b>${ESC(sel.item.name)}</b></div>
                            <div style="color:#86efac; margin-top:4px;">Эффект: <b>${isWep ? tier.descWeapon : tier.descArmor}</b> (сработает автоматически)</div>
                            <div style="font-size:0.78rem; color:var(--ui-muted,#888); margin-top:4px;">🛡️ При неудаче предмет не сломается — потратится только половина ресурсов.</div>
                        </div>
                        <div style="display:flex; gap:5px; flex-wrap:wrap;">${BUILD_ING_PILLS(c, ings, reqMats)}</div>
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding-top:6px; border-top:1px dashed var(--ui-border,#3e372f);">
                            <small style="color:var(--ui-muted,#aaa);">${reqRoll ? `🎲 Сл ${tier.dc} (Атлетика / Кузнец ${MS(bInfo.bonus)}${bInfo.adv ? ' • 2к20' : ''})` : '⚡ Автоуспех'}</small>
                            <button class="btn-save" ${!can ? 'disabled style="opacity:0.45;"' : ''} onclick="CRAFT_EXEC_UPGRADE(${sel.idx})">⚒️ Улучшить до +${tier.level}</button>
                        </div>
                    </div>`;
            }
        } else {
            const pool = ENCHANTMENTS.filter(e => sel.type === 'weapon' ? e.forType === 'weapon' : e.forType === 'gear');
            const bInfo = GET_CRAFT_BONUS(c, 'Магия', 'Инструменты ювелира');
            rightHTML = `
                <div style="font-size:0.84rem; color:var(--ui-muted,#aaa); margin-bottom:6px; text-align:left;">
                    Выбран предмет: <b style="color:var(--ui-accent,#d2b278);">${ESC(sel.item.name)}</b>${sel.item.enchant ? ` • текущие чары: <b>${sel.item.enchant.icon} ${ESC(sel.item.enchant.name)}</b>` : ''}
                </div>
                <div class="cr-grid">
                    ${pool.map(e => {
                        const can = HAS_GOLD(c, e.gold) && CHECK_INGREDIENTS(c, e.ing, reqMats);
                        const active = sel.item.enchant && sel.item.enchant.id === e.id;
                        return `
                            <div class="cr-card ${active ? 'is-selected' : ''}">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                    <b style="color:var(--ui-accent,#d2b278);">${e.icon} ${ESC(e.name)}</b>
                                    <span style="font-size:0.78rem; color:${HAS_GOLD(c, e.gold) ? '#e6c88c' : '#f2a3a3'};">🪙 ${e.gold} зм</span>
                                </div>
                                <div style="font-size:0.8rem; color:var(--ui-text,#ddd); line-height:1.38;">${ESC(e.desc)}</div>
                                <div style="display:flex; gap:4px; flex-wrap:wrap;">${BUILD_ING_PILLS(c, e.ing, reqMats)}</div>
                                <div style="margin-top:auto; padding-top:6px; border-top:1px dashed var(--ui-border,#3e372f); display:flex; justify-content:space-between; align-items:center; gap:6px;">
                                    <small style="color:var(--ui-muted,#9a9286); font-size:0.74rem !important;">${reqRoll ? `🎲 Сл ${e.dc} (Магия ${MS(bInfo.bonus)})` : '⚡ Автоуспех'}</small>
                                    <button class="btn-small btn-cast" ${!can || active ? 'disabled style="opacity:0.45;"' : ''} onclick="CRAFT_EXEC_ENCHANT(${sel.idx}, '${e.id}')">${active ? '✅ Наложено' : '✨ Зачаровать'}</button>
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
        }

        return `
            <div style="display:grid; grid-template-columns:230px 1fr; gap:12px; align-items:start;">
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px; max-height:380px; overflow-y:auto;">
                    <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-bottom:6px; text-align:left;">Ваше снаряжение:</div>
                    ${selectorHTML}
                </div>
                <div>${rightHTML}</div>
            </div>`;
    }

    const _ORIG_OINV_CR = window.OINV;
    if (typeof _ORIG_OINV_CR === 'function') {
        window.OINV = function() {
            ENSURE_CRAFT_CSS();
            _ORIG_OINV_CR();
            const cont = document.getElementById('inventory-content');
            const c = GC()[PI];
            if (!cont || !c) return;

            const tab = window._craftUi.invTab || 'bag';
            const tBtn = (id, lbl) => `<button data-custom-bg="1" class="cr-tab-btn ${tab === id ? 'is-active' : ''}" onclick="CRAFT_SET_INV_TAB('${id}')">${lbl}</button>`;
            const tabBarHTML = `
                <div class="cr-tabs">
                    ${tBtn('bag', '🎒 Вещи')}
                    ${tBtn('alchemy', '⚗️ Алхимия')}
                    ${tBtn('forge', '⚒️ Кузня и Улучшения')}
                    ${tBtn('enchant', '✨ Зачарование')}
                </div>`;

            // Вкладка «🎒 Вещи»: вставляем только панель вкладок под <h2> и улучшаем иконки PNG-предметов
            if (tab === 'bag') {
                cont.style.maxWidth = '';
                const h2 = cont.querySelector('h2');
                if (h2) h2.insertAdjacentHTML('afterend', tabBarHTML);

                // Подставляем реальные PNG-иконки предметам, если они были созданы с картинкой из fantasy_gear
                (c.inventory || []).forEach((it, idx) => {
                    if (!it || !it.imgIcon) return;
                    const slotEl = cont.querySelector(`.inv-slot[oncontextmenu*=",${idx})"] .item-icon`);
                    if (slotEl) slotEl.innerHTML = `<img src="${ESC(it.imgIcon)}" style="width:32px; height:32px; object-fit:contain;">`;
                });
                return;
            }

            // Вкладки крафта: показываем шапку, баланс золота, вкладки и рабочую область
            cont.style.maxWidth = '920px';
            const gp = parseInt(c.money?.gp, 10) || 0, sp = parseInt(c.money?.sp, 10) || 0, cp = parseInt(c.money?.cp, 10) || 0;
            const totalG = Math.round((gp + sp / 10 + cp / 100) * 100) / 100;

            let bodyHTML = '';
            if (tab === 'alchemy') {
                bodyHTML = BUILD_RECIPES_TAB_HTML(c, 'alchemy');
            } else if (tab === 'forge') {
                const sub = window._craftUi.forgeSub || 'upgrade';
                bodyHTML = `
                    <div style="display:flex; gap:6px; margin-bottom:10px;">
                        <button data-custom-bg="1" class="cr-soft-btn ${sub === 'upgrade' ? 'is-active' : ''}" onclick="CRAFT_SET_FORGE_SUB('upgrade')">⬆️ Улучшить своё снаряжение (+1/+2/+3)</button>
                        <button data-custom-bg="1" class="cr-soft-btn ${sub === 'craft' ? 'is-active' : ''}" onclick="CRAFT_SET_FORGE_SUB('craft')">⚒️ Выковать новый предмет</button>
                    </div>
                    ${sub === 'upgrade' ? BUILD_UPGRADE_OR_ENCHANT_HTML(c, 'upgrade') : BUILD_RECIPES_TAB_HTML(c, 'forge')}`;
            } else if (tab === 'enchant') {
                bodyHTML = BUILD_UPGRADE_OR_ENCHANT_HTML(c, 'enchant');
            }

            cont.innerHTML = `
                <div class="cr-wrap">
                    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                        <h2 style="margin:0; border:none; padding:0;">🎒 Рюкзак и Мастерская</h2>
                        <span style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:4px 10px; font-size:0.86rem; color:var(--ui-accent,#e6c88c);">
                            🪙 Кошелёк: <b>${totalG} зм</b> <small style="color:var(--ui-muted,#888);">(${gp} зм ${sp} см ${cp} мм)</small>
                        </span>
                    </div>
                    ${tabBarHTML}
                    ${window._craftUi.lastBanner || ''}
                    <div style="max-height:58vh; overflow-y:auto; padding-right:2px;">
                        ${bodyHTML}
                    </div>
                    <div style="margin-top:12px; text-align:right;">
                        <button onclick="CM('inventory-modal')">Закрыть</button>
                    </div>
                </div>`;
        };
    }

    // ================================================================
    // 8. ПУЛЬТ МАСТЕРА: «⚒️ МАСТЕРСКАЯ И РЕЦЕПТЫ» (ПРАВИЛА, РЕЦЕПТЫ, МАТЕРИАЛЫ)
    // ================================================================
    window.OPEN_GM_CRAFT_MODAL = function() {
        if (!IS_GM()) return;
        window.RENDER_GM_CRAFT_MODAL();
        OM('gm-tool-modal');
    };

    window.GM_CRAFT_SET_TAB = function(tab) {
        window._craftUi.gmTab = tab;
        window.RENDER_GM_CRAFT_MODAL();
    };

    window.GM_CRAFT_TOGGLE_RULE = function(key) {
        if (!IS_GM()) return;
        const cfg = GET_ROOM_CRAFT();
        cfg.settings[key] = !cfg.settings[key];
        SAVE_ROOM_CRAFT(cfg);
        window.RENDER_GM_CRAFT_MODAL();
    };

    window.GM_CRAFT_ADD_MATERIALS_TO_SHOP = function() {
        if (!IS_GM() || typeof GET_SHOP_ITEMS !== 'function' || typeof SAVE_SHOP_ITEMS !== 'function') return;
        const shop = GET_SHOP_ITEMS().slice();
        let added = 0;
        MATERIALS.forEach(m => {
            if (!shop.some(s => NORM(s.name) === NORM(m.name))) {
                shop.push({
                    name: m.name,
                    price: parseInt(m.price, 10) || 10,
                    icon: m.icon,
                    desc: m.desc
                });
                added++;
            }
        });
        SAVE_SHOP_ITEMS(shop);
        showMessage('🏪 Лавка пополнена', added > 0 ? `В Лавку Торговца добавлено <b>${added}</b> видов трав, руд и магических реагентов!` : 'Все материалы для крафта уже есть в Лавке.');
    };

    window.GM_CRAFT_GRANT_POUCH = function(kind) {
        if (!IS_GM()) return;
        const rc = CUR_ROOM(), cs = GC();
        const target = document.getElementById('gm-cr-mat-target')?.value || 'all';
        const idxs = (target === 'all')
            ? (typeof GET_ROOM_PARTY_INDICES === 'function' ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i))
            : [parseInt(target, 10)];

        const packs = {
            alchemy: [['Целебная трава', 4], ['Лунный цвет', 2], ['Ядовитая железа', 2], ['Огненный мох', 2], ['Стеклянная склянка', 5]],
            forge:   [['Железный слиток', 4], ['Закалённая сталь', 2], ['Крепкая кожа', 3], ['Точильный камень', 2]],
            enchant: [['Магическая пыль', 4], ['Кристалл маны', 2], ['Рунический камень', 2], ['Сердце элементаля', 1]]
        };
        const items = packs[kind] || packs.alchemy;

        idxs.forEach(i => {
            if (!cs[i]) return;
            const fn = ch => {
                items.forEach(([mName, qty]) => {
                    const tpl = MATERIALS.find(m => m.name === mName);
                    if (tpl) ADD_ITEM_STACK(ch, { name: tpl.name, type: 'misc', icon: tpl.icon, weight: tpl.weight, price: tpl.price, desc: tpl.desc, qty });
                });
            };
            if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[i], rc, fn);
            else fn(cs[i]);
        });
        SC(cs); RPL();
        const label = { alchemy: 'Алхимика', forge: 'Кузнеца', enchant: 'Зачарователя' }[kind] || '';
        LOG_COMBAT_TO_CHAT(`📦 Гейм-Мастер выдал набор материалов (${label})!`);
        showMessage('📦 Материалы выданы', `Стартовый мешок материалов (${label}) добавлен в рюкзак выбранным игрокам.`);
    };

    window.GM_CRAFT_SAVE_CUSTOM_RECIPE = function() {
        if (!IS_GM()) return;
        const name = (document.getElementById('gm-cr-r-name')?.value || '').trim();
        const cat = document.getElementById('gm-cr-r-cat')?.value || 'forge';
        const gold = Math.max(0, parseInt(document.getElementById('gm-cr-r-gold')?.value, 10) || 0);
        const dc = Math.max(5, Math.min(30, parseInt(document.getElementById('gm-cr-r-dc')?.value, 10) || 13));
        const itemType = document.getElementById('gm-cr-r-type')?.value || 'potion';
        const statVal = (document.getElementById('gm-cr-r-stat')?.value || '').trim();
        const desc = (document.getElementById('gm-cr-r-desc')?.value || '').trim();
        const ing1Name = document.getElementById('gm-cr-r-ing1')?.value || '';
        const ing1Qty = Math.max(1, parseInt(document.getElementById('gm-cr-r-ing1q')?.value, 10) || 1);
        const ing2Name = document.getElementById('gm-cr-r-ing2')?.value || '';
        const ing2Qty = Math.max(1, parseInt(document.getElementById('gm-cr-r-ing2q')?.value, 10) || 1);

        if (!name) { showMessage('⚠️ Введите название', 'Укажите название создаваемого предмета.'); return; }

        const ingredients = [];
        if (ing1Name) ingredients.push({ name: ing1Name, qty: ing1Qty });
        if (ing2Name && ing2Name !== ing1Name) ingredients.push({ name: ing2Name, qty: ing2Qty });

        const resObj = {
            name, type: itemType, weight: 1,
            icon: itemType === 'weapon' ? '⚔️' : (itemType === 'armor' || itemType === 'shield' ? '🛡️' : (itemType === 'potion' ? '🧪' : '📦')),
            imgIcon: window._craftUi.gmPickedImg || '',
            desc: desc || 'Особый рецепт этой кампании.'
        };
        if (itemType === 'weapon') { resObj.isWeapon = true; resObj.damage = statVal || '1к8'; resObj.damageType = 'рубящий'; resObj.properties = 'одноручное'; }
        else if (itemType === 'armor') { resObj.ac = parseInt(statVal, 10) || 14; resObj.properties = 'средний'; }
        else if (itemType === 'shield') { resObj.isShield = true; resObj.ac = parseInt(statVal, 10) || 2; resObj.properties = 'щит'; }
        else if (itemType === 'potion' && statVal) { resObj.heal = statVal; }

        const cfg = GET_ROOM_CRAFT();
        cfg.customRecipes.unshift({
            id: 'cust_' + Date.now(), cat, name, icon: resObj.icon, qty: 1,
            gold, dc, skill: cat === 'alchemy' ? 'Природа' : 'Атлетика',
            tool: cat === 'alchemy' ? 'Инструменты алхимика' : 'Инструменты кузнеца',
            ingredients, result: resObj
        });
        window._craftUi.gmPickedImg = '';
        SAVE_ROOM_CRAFT(cfg);
        window.RENDER_GM_CRAFT_MODAL();
    };

    window.GM_CRAFT_DELETE_RECIPE = function(recId) {
        if (!IS_GM()) return;
        const cfg = GET_ROOM_CRAFT();
        cfg.customRecipes = (cfg.customRecipes || []).filter(r => r.id !== recId);
        SAVE_ROOM_CRAFT(cfg);
        window.RENDER_GM_CRAFT_MODAL();
    };

    window.RENDER_GM_CRAFT_MODAL = function() {
        ENSURE_CRAFT_CSS();
        const cont = document.getElementById('gm-tool-modal-content');
        if (!cont) return;
        cont.style.maxWidth = '920px';

        const cfg = GET_ROOM_CRAFT();
        const st = cfg.settings;
        const tab = window._craftUi.gmTab || 'rules';
        const rc = CUR_ROOM();
        const cs = GC();
        const partyIdxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);

        const tBtn = (id, lbl) => `<button data-custom-bg="1" class="cr-tab-btn ${tab === id ? 'is-active' : ''}" onclick="GM_CRAFT_SET_TAB('${id}')">${lbl}</button>`;

        let body = '';
        if (tab === 'rules') {
            const ruleRow = (key, title, desc) => `
                <label style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; cursor:pointer; text-align:left;">
                    <div><b>${title}</b><br><small style="color:var(--ui-muted,#aaa);">${desc}</small></div>
                    <input type="checkbox" ${st[key] !== false ? 'checked' : ''} onchange="GM_CRAFT_TOGGLE_RULE('${key}')" style="width:20px; height:20px;">
                </label>`;
            body = `
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${ruleRow('requireMaterials', '📦 Требовать материалы и реагенты', 'Если выключить — игроки смогут крафтить и улучшать вещи только за золото.')}
                    ${ruleRow('requireRoll', '🎲 Требовать бросок навыка (Сл)', 'Если выключить — крафт, закалка и зачарование срабатывают со 100% успехом без броска.')}
                    ${ruleRow('allowEnchant', '✨ Разрешить Зачарование в этой комнате', 'Открывает или скрывает вкладку магических чар у игроков.')}
                </div>
                <div style="margin-top:14px; padding-top:12px; border-top:1px dashed var(--ui-border,#3e372f); display:flex; gap:8px; flex-wrap:wrap;">
                    <button class="btn-save" onclick="GM_CRAFT_ADD_MATERIALS_TO_SHOP()">🏪 Завезти все 14 материалов в Лавку Торговца</button>
                </div>`;
        } else if (tab === 'mats') {
            const targetOpts = `<option value="all">👥 Всему отряду в комнате</option>` +
                partyIdxs.filter(i => cs[i]).map(i => `<option value="${i}">👤 ${ESC(cs[i].name || 'Герой')}</option>`).join('');
            body = `
                <div style="text-align:left; display:flex; flex-direction:column; gap:10px;">
                    <div>
                        <label style="font-size:0.84rem; color:var(--ui-muted,#aaa);">Кому выдать:</label>
                        <select id="gm-cr-mat-target" style="width:100%; padding:8px; margin-top:4px;">${targetOpts}</select>
                    </div>
                    <div class="cr-grid">
                        <div class="cr-card"><b>🌿 Набор Алхимика</b><small style="color:var(--ui-muted,#aaa);">4 травы, 2 лунных цвета, 2 железы, 2 огн. мха, 5 склянок</small><button class="btn-small btn-save" onclick="GM_CRAFT_GRANT_POUCH('alchemy')">Выдать мешок</button></div>
                        <div class="cr-card"><b>⚒️ Набор Кузнеца</b><small style="color:var(--ui-muted,#aaa);">4 железа, 2 стали, 3 кожи, 2 точильных камня</small><button class="btn-small btn-save" onclick="GM_CRAFT_GRANT_POUCH('forge')">Выдать мешок</button></div>
                        <div class="cr-card"><b>✨ Набор Зачарователя</b><small style="color:var(--ui-muted,#aaa);">4 маг. пыли, 2 кристалла, 2 руны, 1 сердце элементаля</small><button class="btn-small btn-save" onclick="GM_CRAFT_GRANT_POUCH('enchant')">Выдать мешок</button></div>
                    </div>
                </div>`;
        } else {
            const matOpts = '<option value="">— Без материала —</option>' + MATERIALS.map(m => `<option value="${ESC(m.name)}">${m.icon} ${ESC(m.name)}</option>`).join('');
            const gearImgs = (window.NPC_ASSETS && Array.isArray(window.NPC_ASSETS.gear)) ? window.NPC_ASSETS.gear.slice(0, 18) : [];
            const gearPicker = gearImgs.length ? `
                <div>
                    <small style="color:var(--ui-muted,#aaa); display:block; margin-bottom:4px;">Иконка предмета (из fantasy_gear, необязательно):</small>
                    <div style="display:flex; gap:5px; flex-wrap:wrap; max-height:76px; overflow-y:auto;">
                        ${gearImgs.map(u => `<img src="${u}" onclick="window._craftUi.gmPickedImg=(window._craftUi.gmPickedImg==='${ESC_JS(u)}'?'':'${ESC_JS(u)}'); RENDER_GM_CRAFT_MODAL();" style="width:34px; height:34px; object-fit:contain; border-radius:6px; cursor:pointer; background:var(--ui-panel,#221f1c); border:${window._craftUi.gmPickedImg === u ? '2px solid #d2b278' : '1px solid #3e372f'};">`).join('')}
                    </div>
                </div>` : '';

            const custList = (cfg.customRecipes || []).map(r => `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:8px; margin-bottom:6px;">
                    <span>${RENDER_ITEM_ICON(r.result, 20)} <b>${ESC(r.name)}</b> <small style="color:var(--ui-muted,#888);">(${r.cat === 'alchemy' ? 'Алхимия' : 'Кузня'} • ${r.gold} зм • Сл ${r.dc})</small></span>
                    <button class="btn-small btn-danger" onclick="GM_CRAFT_DELETE_RECIPE('${ESC_JS(r.id)}')">🗑️</button>
                </div>`).join('') || '<div style="color:var(--ui-muted,#888); font-size:0.84rem; padding:10px;">Своих рецептов в этой комнате пока нет.</div>';

            body = `
                <div style="display:grid; grid-template-columns:1.15fr 1fr; gap:14px; text-align:left; align-items:start;">
                    <div class="cr-card">
                        <b style="color:var(--ui-accent,#d2b278);">➕ Создать свой рецепт кампании</b>
                        <input type="text" id="gm-cr-r-name" placeholder="Название предмета (напр.: Клинок Притишья)" style="padding:7px 9px;">
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                            <select id="gm-cr-r-cat" style="padding:7px;"><option value="forge">⚒️ В Кузню</option><option value="alchemy">⚗️ В Алхимию</option></select>
                            <select id="gm-cr-r-type" style="padding:7px;"><option value="weapon">⚔️ Оружие</option><option value="armor">🛡️ Доспех</option><option value="shield">🛡️ Щит</option><option value="potion">🧪 Зелье</option><option value="misc">📦 Предмет</option></select>
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:6px;">
                            <input type="number" id="gm-cr-r-gold" value="25" min="0" placeholder="Золото (зм)" style="padding:6px 8px;">
                            <input type="number" id="gm-cr-r-dc" value="13" min="5" max="30" placeholder="Сл" style="padding:6px 8px;">
                            <input type="text" id="gm-cr-r-stat" placeholder="Урон/КБ/Хил" style="padding:6px 8px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 62px; gap:6px;">
                            <select id="gm-cr-r-ing1" style="padding:6px;">${matOpts}</select>
                            <input type="number" id="gm-cr-r-ing1q" value="2" min="1" style="padding:6px;">
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 62px; gap:6px;">
                            <select id="gm-cr-r-ing2" style="padding:6px;">${matOpts}</select>
                            <input type="number" id="gm-cr-r-ing2q" value="1" min="1" style="padding:6px;">
                        </div>
                        <textarea id="gm-cr-r-desc" style="min-height:54px; padding:7px 9px;" placeholder="Описание предмета..."></textarea>
                        ${gearPicker}
                        <button class="btn-save" onclick="GM_CRAFT_SAVE_CUSTOM_RECIPE()">💾 Добавить рецепт в комнату</button>
                    </div>
                    <div>
                        <div style="font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:8px;">📜 Рецепты комнаты #${ESC(rc)}</div>
                        ${custList}
                    </div>
                </div>`;
        }

        cont.innerHTML = `
            <div id="gm-craft-modal-marker" class="cr-wrap">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px;">
                    <h2 style="margin:0; border:none; padding:0;">⚒️ Мастерская, Алхимия и Рецепты</h2>
                    <button class="btn-small" onclick="CM('gm-tool-modal')">✕ Закрыть</button>
                </div>
                <div class="cr-tabs">
                    ${tBtn('rules', '⚙️ Правила комнаты')}
                    ${tBtn('mats', '📦 Выдать материалы')}
                    ${tBtn('recipes', '📜 Свои рецепты')}
                </div>
                ${body}
            </div>`;
    };

    function INJECT_GM_CRAFT_BUTTON() {
        if (!IS_GM()) return;
        const gmMenu = document.getElementById('gm-left-menu');
        const firstPanel = gmMenu && gmMenu.querySelector('.panel');
        const btnWrap = firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]');
        if (!btnWrap || btnWrap.querySelector('#gm-craft-studio-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'gm-craft-studio-btn';
        btn.textContent = '⚒️ Мастерская и Рецепты';
        btn.onclick = () => window.OPEN_GM_CRAFT_MODAL();
        const shopBtn = Array.from(btnWrap.querySelectorAll('button')).find(b => b.textContent.includes('Лавка'));
        if (shopBtn) shopBtn.after(btn);
        else btnWrap.appendChild(btn);
    }

    const _ORIG_GM_LEFT_CR = window.RENDER_GM_LEFT_COLUMN;
    if (typeof _ORIG_GM_LEFT_CR === 'function') {
        window.RENDER_GM_LEFT_COLUMN = function() { _ORIG_GM_LEFT_CR(); INJECT_GM_CRAFT_BUTTON(); };
    }

    if (typeof window.SWITCH_FIREBASE_ROOM === 'function') {
        const _ORIG_SW_CR = window.SWITCH_FIREBASE_ROOM;
        window.SWITCH_FIREBASE_ROOM = function(rc) { const r = _ORIG_SW_CR(rc); SYNC_CRAFT_FOR_ROOM(rc); return r; };
    }

    const _ORIG_APPLY_CR = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_CR === 'function') {
        window.APPLY_ROLE_VIEW = function() { _ORIG_APPLY_CR(); SYNC_CRAFT_FOR_ROOM(CUR_ROOM()); INJECT_GM_CRAFT_BUTTON(); };
    }

    SYNC_CRAFT_FOR_ROOM(CUR_ROOM());
    INJECT_GM_CRAFT_BUTTON();
})();