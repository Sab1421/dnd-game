// ================================================================
// ⚧️ ПОЛ ПЕРСОНАЖА, РАСОВЫЕ НЮАНСЫ, СТАРТОВОЕ СНАРЯЖЕНИЕ
// И СИСТЕМА КОНТЕКСТНЫХ ПОДСКАЗОК (?) (char_polish_and_help.js)
// • Выбор пола в Листе персонажа + лорные/физиологические особенности всех 23 рас
// • Быстрая смена облика (пола) для Чейнджлингов + автогенератор возраста/роста/веса
// • Удобное окно ручного добора стартового снаряжения по классу (или стартового золота)
// • Всплывающие контекстные подсказки (?) в Листе, Атаках, Рюкзаке, Отдыхе и Мастерской
// ================================================================
(function INIT_CHAR_POLISH_AND_HELP_V1() {
    if (typeof gameData === 'undefined') return;

    const LS_HINTS_KEY = 'dnd_contextual_hints_enabled_v1';
    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    let hintsEnabled = true;
    try {
        const raw = localStorage.getItem(LS_HINTS_KEY);
        if (raw === '0' || raw === 'false') hintsEnabled = false;
    } catch (e) {}

    window.CPH_TOGGLE_HINTS = function(val) {
        hintsEnabled = (val !== undefined) ? !!val : !hintsEnabled;
        try { localStorage.setItem(LS_HINTS_KEY, hintsEnabled ? '1' : '0'); } catch (e) {}
        if (document.getElementById('char-sheet-modal')?.classList.contains('active')) OCS();
        if (document.getElementById('attacks-modal')?.classList.contains('active')) OAT();
        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
        if (document.getElementById('ui-settings-modal')?.classList.contains('active') && typeof RENDER_UI_SETTINGS_MODAL === 'function') RENDER_UI_SETTINGS_MODAL();
    };

    // ================================================================
    // 1. ПОЛ ПЕРСОНАЖА И РАСОВЫЕ ОСОБЕННОСТИ (ВСЕ 23 РАСЫ D&D)
    // ================================================================
    const GENDER_OPTIONS = [
        { id: '',           icon: '—',  label: 'Не указан' },
        { id: 'Мужской',    icon: '♂️', label: 'Мужской' },
        { id: 'Женский',    icon: '♀️', label: 'Женский' },
        { id: 'Небинарный', icon: '⚧️', label: 'Небинарный / Бесполый' },
        { id: 'Изменчивый', icon: '🔄', label: 'Изменчивый (меняется по желанию)' }
    ];

    const RACE_GENDER_LORE = {
        'Человек': {
            ageRange: [18, 65], heightCm: [155, 192], weightKg: [52, 95],
            note: 'Люди крайне разнообразны в традициях и внешности. Зрелость наступает около 18 лет, живут обычно меньше века.'
        },
        'Эльф': {
            ageRange: [100, 650], heightCm: [155, 185], weightKg: [45, 72],
            note: 'Эльфы стройны и часто андрогинны на взгляд других рас (у мужчин не растёт борода). Благословлённые Кореллоном могут менять пол после длинного отдыха.',
            subNotes: {
                'Дроу': 'У дроу Подземья царит жёсткий матриархат: жрицы Лолт правят домами, а мужчины обычно становятся воинами, разведчиками или магами. Женщины часто немного выше мужчин.',
                'Эладрин': 'Эладрины связаны со сменой сезонов Страны Фей — вместе с настроением и сезоном может меняться оттенок их глаз, волос и даже облик.'
            }
        },
        'Дварф': {
            ageRange: [50, 300], heightCm: [122, 150], weightKg: [60, 88],
            note: 'Коренастые и плотные. В ряде кланов и мужчины, и женщины носят ухоженные бороды (или косы) и одинаково гордятся ими — чужаки нередко путают пол дварфов.'
        },
        'Полурослик': {
            ageRange: [20, 120], heightCm: [88, 102], weightKg: [17, 23],
            note: 'Невысокие и проворные (около метра ростом). В общинах полуросликов роли полностью равноправны, ценятся уют, ремесло и смекалка.'
        },
        'Гном': {
            ageRange: [40, 380], heightCm: [90, 118], weightKg: [18, 25],
            note: 'Живые черты лица, яркие глаза и страсть к изобретениям. Гномы не придают значения внешним условностям пола — уважают ум и чувство юмора.'
        },
        'Полуэльф': {
            ageRange: [20, 150], heightCm: [155, 185], weightKg: [50, 82],
            note: 'Сочетают человеческую выразительность и эльфийскую грацию; в отличие от чистокровных эльфов, у мужчин-полуэльфов может расти борода.'
        },
        'Полуорк': {
            ageRange: [14, 60], heightCm: [170, 205], weightKg: [75, 125],
            note: 'Крупное телосложение, заметные клыки и выносливость вне зависимости от пола. В племенах статус определяется силой и стойкостью, а не полом.'
        },
        'Драконорождённый': {
            ageRange: [15, 68], heightCm: [182, 210], weightKg: [95, 135],
            note: 'Рептильная раса, вылупляющаяся из яиц: явных «человеческих» половых признаков нет. Пол различают по тембру голоса, форме чешуйчатых гребней или манере держаться.'
        },
        'Тифлинг': {
            ageRange: [18, 85], heightCm: [155, 188], weightKg: [52, 92],
            note: 'Рога, хвост и необычные оттенки кожи/глаз. Многие тифлинги сами выбирают себе «имя-добродетель» (Надежда, Покой, Кредо) вне зависимости от пола.'
        },
        'Аасимар': {
            ageRange: [18, 120], heightCm: [158, 190], weightKg: [54, 90],
            note: 'Небесная искра часто делает их черты особенно гармоничными или сияющими; нередко встречаются андрогинные образы «вестников».'
        },
        'Генейси': {
            ageRange: [18, 95], heightCm: [158, 192], weightKg: [55, 95],
            note: 'Потомки стихийных планов: волосы, кожа и голос несут отпечаток стихии (пламя, вода, ветер, камень). Пол может быть привычным или свободно-стихийным.'
        },
        'Голиаф': {
            ageRange: [18, 65], heightCm: [215, 245], weightKg: [125, 155],
            note: 'Гиганты-горцы с природными каменными узорами на коже. В племенах голиафов царит полное равенство: каждый сам отвечает за свой вклад в выживание клана.'
        },
        'Кенку': {
            ageRange: [12, 50], heightCm: [140, 160], weightKg: [40, 55],
            note: 'Вороноподобный народ без собственного голоса (говорят имитацией услышанных фраз). Внешне самцы и самки почти неразличимы — отличаются по оттенкам оперения и жестам.'
        },
        'Табакси': {
            ageRange: [18, 70], heightCm: [165, 195], weightKg: [55, 85],
            note: 'Кошачий народ с пятнистым или полосатым мехом. Имена и роли в кланах общие для обоих полов, главное — любопытство и жажда историй.'
        },
        'Фирболг': {
            ageRange: [30, 350], heightCm: [210, 245], weightKg: [110, 145],
            note: 'Кроткие лесные великаны. Редко используют личные имена среди чужаков и спокойно относятся к любым обращениям, ценя гармонию с природой.'
        },
        'Чейнджлинг': {
            ageRange: [15, 70], heightCm: [155, 185], weightKg: [50, 80],
            note: 'Мастера перевоплощения! В истинной бледной форме чейнджлинги бесполы/андрогинны и могут свободно менять свой пол и внешность действием («Изменение облика»).',
            canShiftGender: true
        },
        'Шифтер': {
            ageRange: [16, 60], heightCm: [155, 188], weightKg: [52, 90],
            note: 'Потомки оборотней с звериными чертами (глаза, клыки, чуткий слух). При «Сдвиге» звериная натура проявляется ярче.'
        },
        'Юань-ти': {
            ageRange: [18, 75], heightCm: [158, 188], weightKg: [52, 86],
            note: 'Змееподобные гуманоиды с холодным рассудком и чешуйчатыми участками кожи. Внешние различия сглажены; высоко ценятся хладнокровие и хитрость.'
        },
        'Тритон': {
            ageRange: [15, 160], heightCm: [148, 172], weightKg: [52, 78],
            note: 'Защитники океанских глубин с перепонками и жабрами. В подводных городах царит воинское равенство между мужчинами и женщинами.'
        },
        'Локсодон': {
            ageRange: [60, 350], heightCm: [215, 245], weightKg: [140, 185],
            note: 'Слоноподобные мудрецы с хоботом и бивнями. Спокойны, верны семье и сообществу; и мужчины, и женщины обладают внушительной силой и бивнями.'
        },
        'Кентавр': {
            ageRange: [18, 75], heightCm: [195, 225], weightKg: [260, 340],
            note: 'Верхняя часть тела гуманоидная, нижняя — конская. В табунах одинаково почитаются и охотники, и хранительницы традиций.'
        },
        'Минотавр': {
            ageRange: [17, 110], heightCm: [185, 215], weightKg: [110, 150],
            note: 'Могучий народ с бычьими головами и рогами (рога есть у обоих полов, часто украшаются резьбой или кольцами).'
        },
        'Ааракокра': {
            ageRange: [3, 25], heightCm: [145, 165], weightKg: [36, 48],
            note: 'Крылатый птичий народ (зрелость уже к 3 годам, живут около 30 лет). Самцы часто имеют более яркое оперение, а самки — приглушённые природные тона.'
        }
    };

    function GET_RACE_LORE_INFO(race, subrace) {
        const info = RACE_GENDER_LORE[race];
        if (!info) return null;
        let text = info.note;
        if (subrace && info.subNotes && info.subNotes[subrace]) {
            text += ' ' + info.subNotes[subrace];
        }
        return Object.assign({}, info, { fullNote: text });
    }

    window.CPH_SET_GENDER = function(val) {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        c.gender = String(val || '').trim();
        if (c.gender !== 'Изменчивый') c.currentShiftedGender = '';
        SC(cs); RMC(); ROS();
    };

    window.CPH_CYCLE_CHANGELING_FORM = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const forms = ['Мужской облик', 'Женский облик', 'Андрогинный облик', 'Истинная форма'];
        const curIdx = forms.indexOf(c.currentShiftedGender || '');
        c.currentShiftedGender = forms[(curIdx + 1) % forms.length];
        SC(cs); RMC(); ROS();
        if (typeof LOG_COMBAT_TO_CHAT === 'function' && typeof GET_SESSION === 'function' && GET_SESSION()?.roomCode) {
            LOG_COMBAT_TO_CHAT(`🎭 ${c.name || 'Чейнджлинг'} меняет облик → ${c.currentShiftedGender}.`);
        }
    };

    window.CPH_ROLL_PHYSICAL_TRAITS = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const info = RACE_GENDER_LORE[c.race] || { ageRange: [18, 45], heightCm: [160, 188], weightKg: [55, 90] };
        const rnd = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
        c.charAge = String(rnd(info.ageRange[0], info.ageRange[1])) + ' лет';
        c.charHeight = String(rnd(info.heightCm[0], info.heightCm[1])) + ' см';
        c.charWeight = String(rnd(info.weightKg[0], info.weightKg[1])) + ' кг';
        SC(cs); ROS();
    };

    // ================================================================
    // 2. РУЧНОЙ ДОБОР СТАРТОВОГО СНАРЯЖЕНИЯ ПО КЛАССУ (ИЛИ ЗОЛОТОМ)
    // ================================================================
    const ADVENTURER_PACKS = {
        'dungeon': {
            name: 'Набор исследователя подземелий',
            items: [
                { name: 'Факел', qty: 10, weight: 1, icon: '🔥', desc: 'Горит 1 час, освещая 20 фт ярким и 20 фт тусклым светом.' },
                { name: 'Пеньковая верёвка (50 фт)', qty: 1, weight: 10, icon: '🪢', desc: 'Прочная верёвка длиной 50 футов.' },
                { name: 'Рационы (на 1 день)', qty: 10, weight: 2, icon: '🍖', desc: 'Сухой паёк для путешествий.' },
                { name: 'Бурдюк с водой', qty: 1, weight: 5, icon: '💧', desc: 'Запас питьевой воды.' },
                { name: 'Лом', qty: 1, weight: 5, icon: '🔧', desc: 'Даёт преимущество на проверки Силы при взломе.' }
            ]
        },
        'explorer': {
            name: 'Набор путешественника',
            items: [
                { name: 'Спальник и тёплое одеяло', qty: 1, weight: 7, icon: '🏕️', desc: 'Походное снаряжение для ночёвок под открытым небом.' },
                { name: 'Факел', qty: 10, weight: 1, icon: '🔥', desc: 'Источник огня и света.' },
                { name: 'Рационы (на 1 день)', qty: 10, weight: 2, icon: '🍖', desc: 'Сухой паёк.' },
                { name: 'Пеньковая верёвка (50 фт)', qty: 1, weight: 10, icon: '🪢', desc: 'Походная верёвка.' },
                { name: 'Огниво', qty: 1, weight: 1, icon: '✨', desc: 'Для разведения костра.' }
            ]
        },
        'burglar': {
            name: 'Набор взломщика',
            items: [
                { name: 'Воровские инструменты', qty: 1 },
                { name: 'Фонарь с закрытым стеклом', qty: 1, weight: 2, icon: '🏮', desc: 'Даёт свет 30 фт, можно приглушить.' },
                { name: 'Лом', qty: 1, weight: 5, icon: '🔧', desc: 'Преимущество на взлом замков/дверей силой.' },
                { name: 'Пеньковая верёвка (50 фт)', qty: 1, weight: 10, icon: '🪢', desc: 'Верёвка с крюком.' },
                { name: 'Рационы (на 1 день)', qty: 5, weight: 2, icon: '🍖', desc: 'Сухой паёк.' }
            ]
        },
        'scholar': {
            name: 'Набор учёного',
            items: [
                { name: 'Книга знаний и записей', qty: 1, weight: 5, icon: '📖', desc: 'Том со справочными записями и заметками.' },
                { name: 'Чернила, перо и пергамент (10 л.)', qty: 1, weight: 1, icon: '🖋️', desc: 'Принадлежности для письма и карт.' },
                { name: 'Магическая фокусировка', qty: 1, weight: 1, icon: '🔮', desc: 'Кристалл или жезл для сотворения заклинаний.' },
                { name: 'Зелье лечения', qty: 1 }
            ]
        },
        'priest': {
            name: 'Набор священника',
            items: [
                { name: 'Священный символ', qty: 1, weight: 1, icon: '✝️', desc: 'Амулет или эмблема божества для заклинаний.' },
                { name: 'Свечи и благовония', qty: 10, weight: 0.2, icon: '🕯️', desc: 'Для обрядов и освещения.' },
                { name: 'Набор целителя', qty: 1, weight: 3, icon: '🩹', desc: 'Бинты и мази (10 использований для стабилизации).' },
                { name: 'Зелье лечения', qty: 1 }
            ]
        }
    };

    const CLASS_STARTER_KITS = {
        'Воин': {
            goldRoll: '5к4', goldMult: 10,
            weapons: [
                { label: 'Длинный меч + Щит', items: [{ name: 'Длинный меч', equip: true }, { name: 'Щит', equip: true }] },
                { label: 'Двуручный меч (2к6)', items: [{ name: 'Двуручный меч', equip: true }] },
                { label: 'Длинный лук + 20 стрел + Короткий меч', items: [{ name: 'Длинный лук', equip: true }, { name: 'Стрелы', qty: 20 }, { name: 'Короткий меч' }] }
            ],
            armors: [
                { label: 'Кольчуга (КБ 16, тяжёлый)', items: [{ name: 'Кольчуга', equip: true }] },
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Лёгкий арбалет + 20 болтов', items: [{ name: 'Лёгкий арбалет' }, { name: 'Болты', qty: 20 }] },
                { label: '2 Топорика (для метания)', items: [{ name: 'Топорик', qty: 2 }] }
            ],
            defaultPack: 'dungeon'
        },
        'Варвар': {
            goldRoll: '2к4', goldMult: 10,
            weapons: [
                { label: 'Двуручный топор (1к12)', items: [{ name: 'Двуручный топор', equip: true }] },
                { label: 'Двуручный меч (2к6)', items: [{ name: 'Двуручный меч', equip: true }] },
                { label: 'Боевой молот + Щит', items: [{ name: 'Боевой молот', equip: true }, { name: 'Щит', equip: true }] }
            ],
            armors: [
                { label: 'Без доспехов (Защита без брони: 10 + Ловк + Тел)', items: [] },
                { label: 'Шкурный доспех (КБ 12 + Ловк макс. 2)', items: [{ name: 'Шкурный доспех', equip: true }] }
            ],
            extras: [
                { label: '4 Метательных копья', items: [{ name: 'Метательное копьё', qty: 4 }] },
                { label: '2 Топорика + Зелье лечения', items: [{ name: 'Топорик', qty: 2 }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'explorer'
        },
        'Паладин': {
            goldRoll: '5к4', goldMult: 10,
            weapons: [
                { label: 'Длинный меч + Щит', items: [{ name: 'Длинный меч', equip: true }, { name: 'Щит', equip: true }] },
                { label: 'Боевой молот + Щит', items: [{ name: 'Боевой молот', equip: true }, { name: 'Щит', equip: true }] },
                { label: 'Алебарда (1к10, досягаемость)', items: [{ name: 'Алебарда', equip: true }] }
            ],
            armors: [
                { label: 'Кольчуга (КБ 16, тяжёлый)', items: [{ name: 'Кольчуга', equip: true }] },
                { label: 'Чешуйчатый доспех (КБ 14 + Ловк макс. 2)', items: [{ name: 'Чешуйчатый доспех', equip: true }] }
            ],
            extras: [
                { label: '5 Метательных копий + Священный символ', items: [{ name: 'Метательное копьё', qty: 5 }] },
                { label: 'Зелье лечения + Копьё', items: [{ name: 'Зелье лечения' }, { name: 'Копьё' }] }
            ],
            defaultPack: 'priest'
        },
        'Плут': {
            goldRoll: '4к4', goldMult: 10,
            weapons: [
                { label: 'Рапира (1к8, фехтовальное)', items: [{ name: 'Рапира', equip: true }] },
                { label: '2 Коротких меча (парное, лёгкое)', items: [{ name: 'Короткий меч', equip: true }, { name: 'Короткий меч', equip: true }] }
            ],
            armors: [
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Короткий лук + 20 стрел + 2 Кинжала', items: [{ name: 'Короткий лук' }, { name: 'Стрелы', qty: 20 }, { name: 'Кинжал', qty: 2 }] },
                { label: 'Воровские инструменты + 3 Кинжала', items: [{ name: 'Воровские инструменты' }, { name: 'Кинжал', qty: 3 }] }
            ],
            defaultPack: 'burglar'
        },
        'Следопыт': {
            goldRoll: '5к4', goldMult: 10,
            weapons: [
                { label: 'Длинный лук + 20 стрел', items: [{ name: 'Длинный лук', equip: true }, { name: 'Стрелы', qty: 20 }] },
                { label: '2 Коротких меча (парное)', items: [{ name: 'Короткий меч', equip: true }, { name: 'Короткий меч', equip: true }] }
            ],
            armors: [
                { label: 'Чешуйчатый доспех (КБ 14 + Ловк макс. 2)', items: [{ name: 'Чешуйчатый доспех', equip: true }] },
                { label: 'Кожаный доспех (КБ 11 + Ловк, тихий)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: '2 Кинжала + Зелье лечения', items: [{ name: 'Кинжал', qty: 2 }, { name: 'Зелье лечения' }] },
                { label: 'Короткий меч + Стрелы (20 шт.)', items: [{ name: 'Короткий меч' }, { name: 'Стрелы', qty: 20 }] }
            ],
            defaultPack: 'explorer'
        },
        'Монах': {
            goldRoll: '5к4', goldMult: 1,
            weapons: [
                { label: 'Короткий меч (1к6)', items: [{ name: 'Короткий меч', equip: true }] },
                { label: 'Боевой посох (1к6/1к8)', items: [{ name: 'Боевой посох', equip: true }] }
            ],
            armors: [
                { label: 'Без доспехов (Защита без брони: 10 + Ловк + Мудр)', items: [] }
            ],
            extras: [
                { label: '10 Дротиков', items: [{ name: 'Дротик', qty: 10 }] },
                { label: '2 Кинжала + Зелье лечения', items: [{ name: 'Кинжал', qty: 2 }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'explorer'
        },
        'Жрец': {
            goldRoll: '5к4', goldMult: 10,
            weapons: [
                { label: 'Булава + Щит', items: [{ name: 'Булава', equip: true }, { name: 'Щит', equip: true }] },
                { label: 'Боевой молот + Щит', items: [{ name: 'Боевой молот', equip: true }, { name: 'Щит', equip: true }] }
            ],
            armors: [
                { label: 'Чешуйчатый доспех (КБ 14 + Ловк макс. 2)', items: [{ name: 'Чешуйчатый доспех', equip: true }] },
                { label: 'Кольчуга (КБ 16, для доменов с тяж. броней)', items: [{ name: 'Кольчуга', equip: true }] },
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Лёгкий арбалет + 20 болтов', items: [{ name: 'Лёгкий арбалет' }, { name: 'Болты', qty: 20 }] },
                { label: '2 Зелья лечения', items: [{ name: 'Зелье лечения', qty: 2 }] }
            ],
            defaultPack: 'priest'
        },
        'Друид': {
            goldRoll: '2к4', goldMult: 10,
            weapons: [
                { label: 'Скимитар + Щит', items: [{ name: 'Скимитар', equip: true }, { name: 'Щит', equip: true }] },
                { label: 'Боевой посох (1к6/1к8)', items: [{ name: 'Боевой посох', equip: true }] }
            ],
            armors: [
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] },
                { label: 'Шкурный доспех (КБ 12 + Ловк макс. 2)', items: [{ name: 'Шкурный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Инструменты травничества + Кинжал', items: [{ name: 'Инструменты травничества' }, { name: 'Кинжал' }] },
                { label: 'Праща + 20 снарядов + Зелье лечения', items: [{ name: 'Праща' }, { name: 'Снаряды для пращи', qty: 20 }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'explorer'
        },
        'Бард': {
            goldRoll: '5к4', goldMult: 10,
            weapons: [
                { label: 'Рапира (1к8, фехтовальное)', items: [{ name: 'Рапира', equip: true }] },
                { label: 'Длинный меч (1к8)', items: [{ name: 'Длинный меч', equip: true }] },
                { label: 'Короткий лук + 20 стрел', items: [{ name: 'Короткий лук', equip: true }, { name: 'Стрелы', qty: 20 }] }
            ],
            armors: [
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Лютня (муз. инструмент) + Кинжал', items: [{ name: 'Лютня', weight: 2, icon: '🪕', desc: 'Музыкальный инструмент барда (фокусировка).' }, { name: 'Кинжал' }] },
                { label: 'Флейта + 2 Кинжала + Зелье лечения', items: [{ name: 'Флейта', weight: 1, icon: '🪈', desc: 'Музыкальный инструмент барда.' }, { name: 'Кинжал', qty: 2 }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'scholar'
        },
        'Волшебник': {
            goldRoll: '4к4', goldMult: 10,
            weapons: [
                { label: 'Боевой посох (1к6/1к8)', items: [{ name: 'Боевой посох', equip: true }] },
                { label: 'Кинжал (1к4, фехтовальное)', items: [{ name: 'Кинжал', equip: true }] }
            ],
            armors: [
                { label: 'Мантия мага (без доспеха, для Доспеха мага)', items: [] }
            ],
            extras: [
                { label: 'Книга заклинаний + Кинжал', items: [{ name: 'Книга заклинаний', weight: 3, icon: '📕', desc: 'Гримуар с записями заклинаний волшебника.' }, { name: 'Кинжал' }] },
                { label: 'Книга заклинаний + Зелье лечения', items: [{ name: 'Книга заклинаний', weight: 3, icon: '📕', desc: 'Гримуар волшебника.' }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'scholar'
        },
        'Чародей': {
            goldRoll: '3к4', goldMult: 10,
            weapons: [
                { label: 'Лёгкий арбалет + 20 болтов', items: [{ name: 'Лёгкий арбалет', equip: true }, { name: 'Болты', qty: 20 }] },
                { label: 'Боевой посох + 2 Кинжала', items: [{ name: 'Боевой посох', equip: true }, { name: 'Кинжал', qty: 2 }] }
            ],
            armors: [
                { label: 'Одежда чародея (без доспеха)', items: [] }
            ],
            extras: [
                { label: '2 Кинжала + Зелье лечения', items: [{ name: 'Кинжал', qty: 2 }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'dungeon'
        },
        'Колдун': {
            goldRoll: '4к4', goldMult: 10,
            weapons: [
                { label: 'Лёгкий арбалет + 20 болтов + Кинжал', items: [{ name: 'Лёгкий арбалет', equip: true }, { name: 'Болты', qty: 20 }, { name: 'Кинжал' }] },
                { label: 'Боевой посох + 2 Кинжала', items: [{ name: 'Боевой посох', equip: true }, { name: 'Кинжал', qty: 2 }] }
            ],
            armors: [
                { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] }
            ],
            extras: [
                { label: 'Гримуар договора + Зелье лечения', items: [{ name: 'Гримуар договора', weight: 2, icon: '📓', desc: 'Знак покровителя и магическая фокусировка.' }, { name: 'Зелье лечения' }] }
            ],
            defaultPack: 'scholar'
        }
    };

    const FALLBACK_STARTER_KIT = {
        goldRoll: '4к4', goldMult: 10,
        weapons: [
            { label: 'Длинный меч (1к8)', items: [{ name: 'Длинный меч', equip: true }] },
            { label: 'Короткий лук + 20 стрел', items: [{ name: 'Короткий лук', equip: true }, { name: 'Стрелы', qty: 20 }] },
            { label: 'Боевой посох + Кинжал', items: [{ name: 'Боевой посох', equip: true }, { name: 'Кинжал' }] }
        ],
        armors: [
            { label: 'Кожаный доспех (КБ 11 + Ловк)', items: [{ name: 'Кожаный доспех', equip: true }] },
            { label: 'Без доспехов', items: [] }
        ],
        extras: [
            { label: 'Зелье лечения + Кинжал', items: [{ name: 'Зелье лечения' }, { name: 'Кинжал' }] }
        ],
        defaultPack: 'explorer'
    };

    function NEEDS_STARTER_GEAR(c) {
        if (!c || c._starterGearClaimed || c._starterGearDismissed) return false;
        const inv = Array.isArray(c.inventory) ? c.inventory : [];
        const hasMoney = c.money && ((c.money.gp || 0) + (c.money.sp || 0) + (c.money.cp || 0)) >= 20;
        return inv.length === 0 && !hasMoney;
    }

    window.CPH_DISMISS_STARTER_GEAR = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        c._starterGearDismissed = true;
        SC(cs);
        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
        if (document.getElementById('char-sheet-modal')?.classList.contains('active')) ROS();
    };

    window.CPH_OPEN_STARTER_GEAR_MODAL = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const kit = CLASS_STARTER_KITS[c.className] || FALLBACK_STARTER_KIT;

        let modal = document.getElementById('cph-starter-gear-modal');
        if (!modal) {
            modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'cph-starter-gear-modal';
            modal.style.zIndex = '96300';
            modal.innerHTML = `<div class="modal-content" id="cph-starter-gear-body" style="max-width:620px; width:95%; text-align:left;"></div>`;
            modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('active'); });
            document.body.appendChild(modal);
        }

        const selStyle = 'width:100%; padding:8px 10px; margin-top:4px; background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); border-radius:7px; text-align:left; color-scheme:dark;';
        const boxStyle = 'background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:10px 12px; margin-bottom:9px;';

        document.getElementById('cph-starter-gear-body').innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:8px; margin-bottom:12px;">
                <h2 style="margin:0; border:none; padding:0; font-size:1.18rem;">🎒 Стартовое снаряжение (${ESC(c.className || 'Искатель приключений')})</h2>
                <button class="btn-small" onclick="document.getElementById('cph-starter-gear-modal').classList.remove('active')">✕</button>
            </div>

            <div style="${boxStyle}">
                <b style="color:var(--ui-accent,#d2b278);">1. Основное оружие:</b>
                <select id="cph-sg-wep" style="${selStyle}">
                    ${kit.weapons.map((w, i) => `<option value="${i}">${ESC(w.label)}</option>`).join('')}
                </select>
            </div>

            <div style="${boxStyle}">
                <b style="color:var(--ui-accent,#d2b278);">2. Доспех / Защита:</b>
                <select id="cph-sg-arm" style="${selStyle}">
                    ${kit.armors.map((a, i) => `<option value="${i}">${ESC(a.label)}</option>`).join('')}
                </select>
            </div>

            <div style="${boxStyle}">
                <b style="color:var(--ui-accent,#d2b278);">3. Доп. снаряжение класса:</b>
                <select id="cph-sg-ext" style="${selStyle}">
                    ${kit.extras.map((e, i) => `<option value="${i}">${ESC(e.label)}</option>`).join('')}
                </select>
            </div>

            <div style="${boxStyle}">
                <b style="color:var(--ui-accent,#d2b278);">4. Походный набор (+15 зм в кошелёк):</b>
                <select id="cph-sg-pack" style="${selStyle}">
                    ${Object.entries(ADVENTURER_PACKS).map(([k, p]) => `<option value="${k}" ${k === kit.defaultPack ? 'selected' : ''}>${ESC(p.name)}</option>`).join('')}
                </select>
            </div>

            <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:space-between; align-items:center; margin-top:12px; padding-top:10px; border-top:1px dashed var(--ui-border,#3e372f);">
                <button class="btn-small" title="Вместо вещей бросить кубики золота по правилам D&D 5e и купить всё самим в Лавке" onclick="CPH_CLAIM_STARTER_GOLD()">
                    🪙 Взять золотом (${kit.goldRoll}${kit.goldMult > 1 ? '×' + kit.goldMult : ''} зм)
                </button>
                <div style="display:flex; gap:7px;">
                    <button onclick="document.getElementById('cph-starter-gear-modal').classList.remove('active')">Позже</button>
                    <button class="btn-save" onclick="CPH_CLAIM_STARTER_KIT()">✅ Получить выбранный набор</button>
                </div>
            </div>
        `;
        modal.classList.add('active');
    };

    function PUSH_KIT_ITEM(c, spec) {
        if (!spec || !spec.name) return;
        let obj = (typeof CREATE_ITEM_OBJECT === 'function')
            ? CREATE_ITEM_OBJECT(spec.name, spec.qty || 1, spec.weight !== undefined ? spec.weight : '', spec.desc || '')
            : { name: spec.name, qty: String(spec.qty || 1), weight: spec.weight || 1, desc: spec.desc || '', icon: spec.icon || '📦', equipped: false };
        if (spec.icon && (!obj.icon || obj.icon === '📦')) obj.icon = spec.icon;
        if (spec.equip) obj.equipped = true;
        c.inventory.push(obj);
    }

    window.CPH_CLAIM_STARTER_KIT = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const kit = CLASS_STARTER_KITS[c.className] || FALLBACK_STARTER_KIT;
        const wIdx = parseInt(document.getElementById('cph-sg-wep')?.value, 10) || 0;
        const aIdx = parseInt(document.getElementById('cph-sg-arm')?.value, 10) || 0;
        const eIdx = parseInt(document.getElementById('cph-sg-ext')?.value, 10) || 0;
        const pKey = document.getElementById('cph-sg-pack')?.value || kit.defaultPack;

        if (!Array.isArray(c.inventory)) c.inventory = [];
        if (!c.money) c.money = { gp: 0, sp: 0, cp: 0 };

        (kit.weapons[wIdx]?.items || []).forEach(it => PUSH_KIT_ITEM(c, it));
        (kit.armors[aIdx]?.items || []).forEach(it => PUSH_KIT_ITEM(c, it));
        (kit.extras[eIdx]?.items || []).forEach(it => PUSH_KIT_ITEM(c, it));
        (ADVENTURER_PACKS[pKey]?.items || []).forEach(it => PUSH_KIT_ITEM(c, it));

        c.money.gp = (parseInt(c.money.gp, 10) || 0) + 15;
        c._starterGearClaimed = true;
        AB(c); SC(cs); RMC();

        document.getElementById('cph-starter-gear-modal')?.classList.remove('active');
        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
        if (document.getElementById('char-sheet-modal')?.classList.contains('active')) ROS();
        showMessage('🎒 Стартовое снаряжение получено!', 'Выбранное оружие и доспех автоматически надеты, походный набор сложен в рюкзак, а в кошелёк добавлено <b>+15 зм</b>.');
    };

    window.CPH_CLAIM_STARTER_GOLD = function() {
        const cs = GC(), c = cs[PI];
        if (!c) return;
        const kit = CLASS_STARTER_KITS[c.className] || FALLBACK_STARTER_KIT;
        const rolled = Math.max(2, (typeof window.ROLL === 'function') ? window.ROLL(kit.goldRoll) : 10);
        const totalGold = rolled * (kit.goldMult || 10);

        if (!c.money) c.money = { gp: 0, sp: 0, cp: 0 };
        c.money.gp = (parseInt(c.money.gp, 10) || 0) + totalGold;
        c._starterGearClaimed = true;
        SC(cs); RMC();

        document.getElementById('cph-starter-gear-modal')?.classList.remove('active');
        if (document.getElementById('inventory-modal')?.classList.contains('active')) OINV();
        if (document.getElementById('char-sheet-modal')?.classList.contains('active')) ROS();
        showMessage('🪙 Стартовое золото получено!', `Бросок ${kit.goldRoll} = <b>${rolled}</b>${kit.goldMult > 1 ? ` × ${kit.goldMult}` : ''} → в кошелёк добавлено <b>+${totalGold} зм</b>!<br><br>Теперь вы можете закупить нужное снаряжение в <b>🏪 Лавке</b> или добавить в Рюкзаке.`);
    };

    // ================================================================
    // 3. СИСТЕМА КОНТЕКСТНЫХ ПОДСКАЗОК (?) ПО ВСЕМУ САЙТУ
    // ================================================================
    const HELP_GLOSSARY = {
        pb:         { title: 'Бонус мастерства (БМ)', text: 'Растёт вместе с уровнем героя (+2 на 1–4 ур., +3 на 5–8 ур., до +6 на 17+ ур.). Автоматически прибавляется к атакам оружием, заклинаниям, а также к навыкам и спасброскам, которыми вы владеете.' },
        stats:      { title: 'Характеристики и Модификатор', text: '6 базовых параметров героя. В бросках используется именно Модификатор: каждые +2 значения выше 10 дают +1 к броскам (10–11 → +0, 12–13 → +1, 14–15 → +2, 16–17 → +3).' },
        ac:         { title: 'Класс Брони (КБ)', text: 'Насколько трудно попасть по вашему персонажу. Враг должен выбросить на 1к20 + свой бонус атаки число равное или выше вашего КБ, чтобы нанести урон.' },
        init:       { title: 'Инициатива и Скорость', text: 'Инициатива (1к20 + Ловкость) определяет порядок ходов в начале боя: кто выбросил больше, тот ходит первым. Скорость — сколько футов вы можете пройти за 1 ход (1 клетка = 5 фт).' },
        hitDice:    { title: 'Кость хитов', text: 'Запас жизненных сил вашего класса. Во время Короткого отдыха (привала) вы можете потратить Кости хитов и бросить их, чтобы подлечиться без зелий и магии. На Длинном отдыхе они восстанавливаются.' },
        passive:    { title: 'Пассивная Внимательность', text: 'Равна 10 + ваш бонус Восприятия. Мастер использует её скрытно, чтобы понять, заметили ли вы засаду, тайник или ловушку, даже если вы специально не искали.' },
        insp:       { title: 'Вдохновение', text: 'Особая награда от Гейм-Мастера за хороший отыгрыш или яркую идею. Позволяет получить Преимущество (бросок 2к20 с выбором лучшего) на важную проверку, атаку или спасбросок.' },
        slots:      { title: 'Магические ячейки', text: 'Энергия для сотворения заклинаний 1–9 круга. Заговоры (0 круг) тратятся бесконечно, а заклинания кругов расходуют 1 ячейку своего круга или выше. Восстанавливаются на Длинном отдыхе (у Колдуна — на Коротком).' },
        saves:      { title: 'Спасброски', text: 'Рефлекторная попытка увернуться от огненного шара (Ловкость), перебороть яд (Телосложение) или устоять против чар (Мудрость). Кружок ● означает, что к броску добавляется ваш Бонус мастерства.' },
        skills:     { title: 'Навыки (● владение, ★ экспертность)', text: 'Проверки конкретных умений (Скрытность, Убеждение, Магия). ○ — только характеристика; ● — характеристика + БМ; ★ — характеристика + двойной БМ.' },
        spellDC:    { title: 'Сл спасброска и Бонус маг. атаки', text: 'Сл (Сложность) = 8 + БМ + мод. вашей основной характеристики: именно столько нужно выкинуть врагу, чтобы увернуться от вашего заклинания. Бонус маг. атаки прибавляется к 1к20 при прицельных лучах/снарядах.' },
        hands:      { title: 'Занято рук (правило D&D 5e)', text: 'У героя 2 руки: можно держать двуручное оружие, одноручное + щит, либо два лёгких оружия одновременно (с чертой «Использование двух оружий» — любые одноручные).' },
        weight:     { title: 'Вес и перегруз', text: 'Грузоподъёмность = Сила × 15 фунтов (+500 фнт с Мешком хранения). При перегрузе персонажу тяжело передвигаться.' },
        wsTiers:    { title: 'Уровни глубины Мастерской', text: '🟢 Лёгкий — готовая D&D-комната без лишних кнопок. 🟡 Средний — свой мир, сюжет, визуал и свои предметы/магия поверх D&D. 🔴 Профи — полный конструктор с нуля (своя БД классов/рас, свой Лист персонажа, счётчики, кнопки и движок бросков).' }
    };

    function ENSURE_CPH_CSS() {
        if (document.getElementById('cph-help-css')) return;
        const st = document.createElement('style');
        st.id = 'cph-help-css';
        st.textContent = `
            .cph-q {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: 17px;
                height: 17px;
                border-radius: 50%;
                margin-left: 5px;
                font-size: 0.72rem;
                font-weight: 800;
                font-style: normal;
                line-height: 1;
                vertical-align: middle;
                cursor: help;
                background: var(--ui-panel2, #161412);
                color: var(--ui-accent, #d2b278);
                border: 1px solid var(--ui-border-strong, #695c4c);
                user-select: none;
                transition: transform 0.12s, border-color 0.12s;
            }
            .cph-q:hover {
                border-color: var(--ui-accent, #e6c88c);
                transform: scale(1.12);
            }
            #cph-help-popover {
                position: fixed;
                z-index: 99200;
                max-width: 310px;
                background: var(--ui-panel, #221f1c);
                color: var(--ui-text, #e5e0d7);
                border: 1px solid var(--ui-accent, #d2b278);
                border-radius: 10px;
                padding: 10px 12px;
                box-shadow: 0 12px 30px rgba(0, 0, 0, 0.85);
                font-size: 0.82rem;
                line-height: 1.44;
                text-align: left;
                display: none;
                pointer-events: none;
            }
        `;
        document.head.appendChild(st);
    }

    function SHOW_HELP_POPOVER(targetEl, key) {
        const entry = HELP_GLOSSARY[key];
        if (!entry || !targetEl) return;
        ENSURE_CPH_CSS();
        let pop = document.getElementById('cph-help-popover');
        if (!pop) {
            pop = document.createElement('div');
            pop.id = 'cph-help-popover';
            document.body.appendChild(pop);
        }
        pop.innerHTML = `<div style="font-weight:700; color:var(--ui-accent,#e6c88c); margin-bottom:4px;">❓ ${ESC(entry.title)}</div><div>${ESC(entry.text)}</div>`;
        pop.style.display = 'block';

        const r = targetEl.getBoundingClientRect();
        const pw = pop.offsetWidth || 280;
        const ph = pop.offsetHeight || 100;
        let left = r.left + r.width / 2 - pw / 2;
        let top = r.top - ph - 8;
        if (left < 10) left = 10;
        if (left + pw > window.innerWidth - 10) left = window.innerWidth - pw - 10;
        if (top < 10) top = r.bottom + 8;
        pop.style.left = Math.round(left) + 'px';
        pop.style.top = Math.round(top) + 'px';
    }

    function HIDE_HELP_POPOVER() {
        const pop = document.getElementById('cph-help-popover');
        if (pop) pop.style.display = 'none';
    }

    document.addEventListener('mouseover', (e) => {
        const q = e.target.closest && e.target.closest('.cph-q[data-cph-key]');
        if (q) SHOW_HELP_POPOVER(q, q.getAttribute('data-cph-key'));
    });
    document.addEventListener('mouseout', (e) => {
        if (e.target.closest && e.target.closest('.cph-q[data-cph-key]')) HIDE_HELP_POPOVER();
    });
    document.addEventListener('click', (e) => {
        const q = e.target.closest && e.target.closest('.cph-q[data-cph-key]');
        if (q) {
            e.stopPropagation();
            SHOW_HELP_POPOVER(q, q.getAttribute('data-cph-key'));
        } else {
            HIDE_HELP_POPOVER();
        }
    });

    function APPEND_Q_BADGE(el, key) {
        if (!hintsEnabled || !el || !HELP_GLOSSARY[key]) return;
        if (el.querySelector(`.cph-q[data-cph-key="${key}"]`)) return;
        const sp = document.createElement('span');
        sp.className = 'cph-q';
        sp.setAttribute('data-cph-key', key);
        sp.textContent = '?';
        el.appendChild(sp);
    }

    // ================================================================
    // 4. ИНТЕГРАЦИЯ В ЛИСТ ПЕРСОНАЖА (OCS), КАРТОЧКУ (RMC), РЮКЗАК (OINV),
    //    АТАКИ (OAT), МАСТЕРСКУЮ И НАСТРОЙКИ ВИДА
    // ================================================================
    function ENHANCE_CHAR_SHEET() {
        ENSURE_CPH_CSS();
        const cont = document.getElementById('char-sheet-content');
        const cs = GC(), c = cs[PI];
        if (!cont || !c) return;

        // 1. Кнопка ручного добора стартового снаряжения вверху Листа (если рюкзак пуст)
        if (NEEDS_STARTER_GEAR(c) && !cont.querySelector('#cph-sheet-starter-btn')) {
            const h2 = cont.querySelector('h2');
            if (h2) {
                h2.insertAdjacentHTML('afterend', `
                    <div id="cph-sheet-starter-btn" style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:9px; padding:9px 12px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; text-align:left;">
                        <span style="font-size:0.86rem;">🎒 <b>Стартовое снаряжение не выбрано:</b> вы можете подобрать стартовый набор класса или взять золото.</span>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-small btn-save" onclick="CPH_OPEN_STARTER_GEAR_MODAL()">📦 Выбрать снаряжение</button>
                            <button class="btn-small" title="Скрыть напоминание" onclick="CPH_DISMISS_STARTER_GEAR()">✕</button>
                        </div>
                    </div>`);
            }
        }

        // 2. Поле «Пол персонажа» + расовые особенности пола в таблице «Основная информация»
        const nameRow = Array.from(cont.querySelectorAll('table tr')).find(tr => tr.children[0] && tr.children[0].textContent.trim() === 'Имя персонажа');
        if (nameRow && !cont.querySelector('#cph-gender-row')) {
            const curG = c.gender || '';
            const isStd = GENDER_OPTIONS.some(o => o.id === curG);
            const raceLore = GET_RACE_LORE_INFO(c.race, c.subrace);

            const tr = document.createElement('tr');
            tr.id = 'cph-gender-row';
            const optsHtml = GENDER_OPTIONS.map(o => `<option value="${ESC(o.id)}" ${curG === o.id ? 'selected' : ''}>${o.icon} ${o.label}</option>`).join('')
                + `<option value="__custom__" ${curG && !isStd ? 'selected' : ''}>✏️ Свой вариант...</option>`;

            const changelingBtn = (raceLore && raceLore.canShiftGender)
                ? `<button class="btn-small" style="padding:4px 8px; font-size:0.78rem;" title="Чейнджлинг: сменить текущий облик" onclick="CPH_CYCLE_CHANGELING_FORM()">🎭 ${ESC(c.currentShiftedGender || 'Сменить облик')}</button>`
                : '';

            tr.innerHTML = `
                <td>Пол персонажа</td>
                <td>
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <select onchange="if(this.value==='__custom__'){const v=prompt('Укажите пол или обращение персонажа:', '${ESC_JS(curG)}'); if(v!==null) CPH_SET_GENDER(v);} else CPH_SET_GENDER(this.value);" style="flex:1; min-width:160px;">
                            ${optsHtml}
                        </select>
                        ${!isStd && curG ? `<span style="font-size:0.84rem; color:var(--ui-accent,#e6c88c); font-weight:700;">${ESC(curG)}</span>` : ''}
                        ${changelingBtn}
                    </div>
                    ${raceLore ? `<div style="font-size:0.76rem; color:var(--ui-muted,#a69e92); text-align:left; margin-top:5px; line-height:1.38;">🧬 <b>${ESC(c.race)}${c.subrace ? ' (' + ESC(c.subrace) + ')' : ''}:</b> ${ESC(raceLore.fullNote)}</div>` : ''}
                </td>`;
            nameRow.after(tr);
        }

        // 3. Возраст / Рост / Вес во вкладке «Характер и Лор» (с кнопкой автоподбора по расе)
        const alignH3 = Array.from(cont.querySelectorAll('h3')).find(h => h.textContent.includes('Мировоззрение'));
        if (alignH3 && !cont.querySelector('#cph-phys-box')) {
            const box = document.createElement('div');
            box.id = 'cph-phys-box';
            box.style.cssText = 'background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:10px 12px; margin-bottom:12px; text-align:left;';
            box.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:7px;">
                    <b style="color:var(--ui-accent,#d2b278); font-size:0.88rem;">📏 Внешность: Возраст, Рост и Вес</b>
                    <button class="btn-small" style="padding:3px 8px; font-size:0.76rem;" onclick="CPH_ROLL_PHYSICAL_TRAITS()">🎲 Подставить по нормам расы</button>
                </div>
                <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:7px;">
                    <div><small style="color:var(--ui-muted,#aaa);">Возраст:</small><input type="text" value="${ESC(c.charAge || '')}" onchange="UCF('charAge', this.value)" placeholder="25 лет" style="width:100%; padding:5px 7px; margin-top:3px;"></div>
                    <div><small style="color:var(--ui-muted,#aaa);">Рост:</small><input type="text" value="${ESC(c.charHeight || '')}" onchange="UCF('charHeight', this.value)" placeholder="175 см" style="width:100%; padding:5px 7px; margin-top:3px;"></div>
                    <div><small style="color:var(--ui-muted,#aaa);">Вес:</small><input type="text" value="${ESC(c.charWeight || '')}" onchange="UCF('charWeight', this.value)" placeholder="70 кг" style="width:100%; padding:5px 7px; margin-top:3px;"></div>
                </div>`;
            alignH3.before(box);
        }

        // 4. Контекстные подсказки (?) в Листе персонажа
        if (hintsEnabled) {
            cont.querySelectorAll('h3').forEach(h => {
                const t = h.textContent;
                if (t.includes('Характеристики')) APPEND_Q_BADGE(h, 'stats');
                else if (t.includes('Спасброски')) APPEND_Q_BADGE(h, 'saves');
                else if (t.includes('Навыки')) APPEND_Q_BADGE(h, 'skills');
            });
            cont.querySelectorAll('table tr').forEach(tr => {
                const td0 = tr.children[0];
                if (!td0) return;
                const txt = td0.textContent.trim();
                if (txt.includes('Уровень и Бонус Мастерства')) APPEND_Q_BADGE(td0, 'pb');
                else if (txt === 'Класс Брони (КБ)') APPEND_Q_BADGE(td0, 'ac');
                else if (txt.includes('Инициатива / Скорость')) APPEND_Q_BADGE(td0, 'init');
                else if (txt === 'Кость хитов') APPEND_Q_BADGE(td0, 'hitDice');
                else if (txt === 'Пассивная Внимательность') APPEND_Q_BADGE(td0, 'passive');
                else if (txt === 'Вдохновение') APPEND_Q_BADGE(td0, 'insp');
                else if (txt === 'Магические ячейки') APPEND_Q_BADGE(td0, 'slots');
                else if (txt === 'Грузоподъёмность') APPEND_Q_BADGE(td0, 'weight');
            });
        }
    }

    // Отображение значка пола в подзаголовке карточки героя
    const _ORIG_RMC_CPH = window.RMC;
    if (typeof _ORIG_RMC_CPH === 'function') {
        window.RMC = function() {
            _ORIG_RMC_CPH();
            const cs = GC(), c = cs[PI];
            const sub = document.getElementById('main-char-subtitle');
            if (!c || !sub) return;
            const gObj = GENDER_OPTIONS.find(x => x.id === c.gender);
            const gBadge = c.currentShiftedGender
                ? `🎭 ${c.currentShiftedGender}`
                : (c.gender ? `${gObj ? gObj.icon + ' ' : ''}${c.gender}` : '');
            if (gBadge && !sub.textContent.includes(gBadge)) {
                sub.textContent = `${gBadge} | ${sub.textContent}`;
            }
        };
    }

    // Хук в OCS
    const _ORIG_OCS_CPH = window.OCS;
    if (typeof _ORIG_OCS_CPH === 'function') {
        window.OCS = function() {
            _ORIG_OCS_CPH();
            ENHANCE_CHAR_SHEET();
        };
    }

    // Хук в Рюкзак (OINV): кнопка ручного добора стартового снаряжения + подсказки (?)
    const _ORIG_OINV_CPH = window.OINV;
    if (typeof _ORIG_OINV_CPH === 'function') {
        window.OINV = function() {
            _ORIG_OINV_CPH();
            const cont = document.getElementById('inventory-content');
            const cs = GC(), c = cs[PI];
            if (!cont || !c) return;

            if (NEEDS_STARTER_GEAR(c) && !cont.querySelector('#cph-inv-starter-banner')) {
                const h2 = cont.querySelector('h2');
                if (h2) {
                    h2.insertAdjacentHTML('afterend', `
                        <div id="cph-inv-starter-banner" style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:9px; padding:10px 12px; margin-bottom:11px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; text-align:left;">
                            <div>
                                <b style="color:var(--ui-accent,#e6c88c);">🎒 Ваш рюкзак пуст — получить стартовый набор?</b>
                                <div style="font-size:0.8rem; color:var(--ui-muted,#aaa);">Подберите оружие, доспех и походный набор для класса «${ESC(c.className || 'героя')}» или возьмите стартовым золотом.</div>
                            </div>
                            <div style="display:flex; gap:6px;">
                                <button class="btn-small btn-save" onclick="CPH_OPEN_STARTER_GEAR_MODAL()">📦 Выбрать набор</button>
                                <button class="btn-small" onclick="CPH_DISMISS_STARTER_GEAR()">✕</button>
                            </div>
                        </div>`);
                }
            }

            if (hintsEnabled) {
                const weightLbl = cont.querySelector('.carry-info span');
                if (weightLbl) APPEND_Q_BADGE(weightLbl, 'weight');
                const handsLbl = Array.from(cont.querySelectorAll('h3 small')).find(s => s.textContent.includes('Занято рук'));
                if (handsLbl) APPEND_Q_BADGE(handsLbl, 'hands');
            }
        };
    }

    // Хук в Атаки и Заклинания (OAT): подсказки (?) для Сл спасброска и Ячеек
    const _ORIG_OAT_CPH = window.OAT;
    if (typeof _ORIG_OAT_CPH === 'function') {
        window.OAT = function() {
            _ORIG_OAT_CPH();
            if (!hintsEnabled) return;
            const cont = document.getElementById('attacks-content');
            if (!cont) return;
            const dcRow = Array.from(cont.querySelectorAll('div')).find(d => d.textContent.includes('Сл спасброска магии'));
            if (dcRow) APPEND_Q_BADGE(dcRow, 'spellDC');
            const slotsLbl = Array.from(cont.querySelectorAll('span')).find(s => s.textContent.includes('Ячейки:'));
            if (slotsLbl) APPEND_Q_BADGE(slotsLbl, 'slots');
        };
    }

    // Хук в Мастерскую Кампании: подсказка (?) у переключателя уровней Лёгкий/Средний/Профи
    const _ORIG_WS_CPH = window.RENDER_GM_WORKSHOP_MODAL;
    if (typeof _ORIG_WS_CPH === 'function') {
        window.RENDER_GM_WORKSHOP_MODAL = function() {
            _ORIG_WS_CPH();
            if (!hintsEnabled) return;
            const m = document.getElementById('gm-workshop-modal-marker');
            if (!m) return;
            const tierHdr = Array.from(m.querySelectorAll('b')).find(b => b.textContent.includes('Уровень глубины') || b.textContent.includes('Глубина настроек'));
            if (tierHdr) APPEND_Q_BADGE(tierHdr, 'wsTiers');
        };
    }

    // Переключатель «❓ Контекстные подсказки» внутри окна «⚙️ Настройки вида»
    const _ORIG_UI_SET_CPH = window.RENDER_UI_SETTINGS_MODAL;
    if (typeof _ORIG_UI_SET_CPH === 'function') {
        window.RENDER_UI_SETTINGS_MODAL = function() {
            _ORIG_UI_SET_CPH();
            const cont = document.getElementById('ui-settings-content');
            if (!cont || cont.querySelector('#cph-hints-toggle-btn')) return;
            const resetBtn = cont.querySelector('button[onclick="RESET_UI_PREFS()"]');
            if (resetBtn && resetBtn.parentElement) {
                const btn = document.createElement('button');
                btn.id = 'cph-hints-toggle-btn';
                btn.className = 'btn-small';
                btn.setAttribute('data-custom-bg', '1');
                btn.style.cssText = 'background:var(--ui-panel2); color:var(--ui-text); border:1px solid var(--ui-border-strong); box-shadow:none;';
                btn.textContent = hintsEnabled ? '❓ Подсказки: ВКЛ' : '❓ Подсказки: ВЫКЛ';
                btn.onclick = () => window.CPH_TOGGLE_HINTS();
                resetBtn.after(btn);
            }
        };
    }

    ENSURE_CPH_CSS();
})();
