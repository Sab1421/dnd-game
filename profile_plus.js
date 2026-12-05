// ================================================================
// 🏆 ПРОФИЛЬ 2.0: КАСТОМИЗАЦИЯ, ПРОКАЧКА (XP/УРОВНИ), БАЛАНСНЫЕ ЛИМИТЫ,
// ГАЧА КОСМЕТИКИ (СТРОГО ПО МСК) И МИНИ-ТЕСТЫ D&D (profile_plus.js)
// Хранится в отдельной ветке Firebase campaign_v2/user_profile_plus/{login}
// ================================================================
(function INIT_PROFILE_PLUS_V2() {
    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_CACHE_KEY = 'dnd_profile_plus_cache_v1';

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

    const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
    const IS_BYPASS_ADMIN = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    // ================================================================
    // 1. КАТАЛОГ КОСМЕТИКИ (БАННЕРЫ, РАМКИ АВАТАРА, СТИЛИ ЧАТА, ТИТУЛЫ)
    // ================================================================
    const RARITY_META = {
        common:    { label: 'Обычная',     color: '#9ca3af', bg: 'rgba(156,163,175,0.14)', dust: 20,  xpDup: 15, craftCost: 60  },
        rare:      { label: 'Редкая',      color: '#38bdf8', bg: 'rgba(56,189,248,0.16)',  dust: 45,  xpDup: 25, craftCost: 140 },
        epic:      { label: 'Эпическая',   color: '#c084fc', bg: 'rgba(192,132,252,0.18)', dust: 90,  xpDup: 40, craftCost: 280 },
        legendary: { label: 'Легендарная', color: '#f59e0b', bg: 'rgba(245,158,11,0.22)',  dust: 180, xpDup: 65, craftCost: 520 }
    };

    const COSMETICS = [
        // --- БАННЕРЫ ПРОФИЛЯ ---
        { id: 'bn_default',   type: 'banner', rarity: 'common',    name: 'Каменный очаг',       free: true,  css: 'linear-gradient(135deg, #25201b 0%, #161412 100%)' },
        { id: 'bn_tavern',    type: 'banner', rarity: 'common',    name: 'Тёплая таверна',      unlockLv: 3, css: 'radial-gradient(circle at 85% 25%, rgba(217,119,6,0.34), transparent 55%), linear-gradient(135deg, #3a2415 0%, #1a130e 100%)' },
        { id: 'bn_forest',    type: 'banner', rarity: 'common',    name: 'Сумеречный лес',      css: 'radial-gradient(circle at 80% 20%, rgba(34,197,94,0.26), transparent 55%), linear-gradient(135deg, #162b1f 0%, #101713 100%)' },
        { id: 'bn_frost',     type: 'banner', rarity: 'rare',      name: 'Ледяной пик',         css: 'radial-gradient(circle at 75% 15%, rgba(56,189,248,0.35), transparent 58%), linear-gradient(135deg, #15283a 0%, #10161e 100%)' },
        { id: 'bn_crimson',   type: 'banner', rarity: 'rare',      name: 'Багровая цитадель',   css: 'radial-gradient(circle at 82% 28%, rgba(220,38,38,0.35), transparent 58%), linear-gradient(135deg, #381519 0%, #161011 100%)' },
        { id: 'bn_velvet',    type: 'banner', rarity: 'rare',      name: 'Королевский бархат',  css: 'radial-gradient(circle at 20% 20%, rgba(210,178,120,0.24), transparent 55%), linear-gradient(135deg, #2f1a3c 0%, #17111d 100%)' },
        { id: 'bn_astral',    type: 'banner', rarity: 'epic',      name: 'Звёздный Астрал',     unlockLv: 6, css: 'radial-gradient(circle at 25% 25%, rgba(168,85,247,0.38), transparent 45%), radial-gradient(circle at 80% 70%, rgba(56,189,248,0.32), transparent 50%), linear-gradient(135deg, #17132e 0%, #0d111d 100%)' },
        { id: 'bn_emerald',   type: 'banner', rarity: 'epic',      name: 'Изумрудные руины',    css: 'radial-gradient(circle at 78% 22%, rgba(16,185,129,0.42), transparent 52%), repeating-linear-gradient(45deg, rgba(255,255,255,0.02) 0 10px, transparent 10px 20px), linear-gradient(135deg, #112e26 0%, #0d1614 100%)' },
        { id: 'bn_shadow',    type: 'banner', rarity: 'epic',      name: 'Теневой орден',       css: 'radial-gradient(circle at 75% 30%, rgba(139,92,246,0.36), transparent 50%), linear-gradient(135deg, #1d1626 0%, #0b0a0e 100%)' },
        { id: 'bn_dragon',    type: 'banner', rarity: 'legendary', name: 'Драконье золото',     css: 'radial-gradient(circle at 80% 20%, rgba(245,158,11,0.48), transparent 52%), radial-gradient(circle at 20% 80%, rgba(220,38,38,0.32), transparent 55%), linear-gradient(135deg, #3d220e 0%, #190e09 100%)' },
        { id: 'bn_celestial', type: 'banner', rarity: 'legendary', name: 'Небесный престол',    css: 'radial-gradient(circle at 50% 0%, rgba(253,224,71,0.38), transparent 60%), radial-gradient(circle at 85% 85%, rgba(56,189,248,0.35), transparent 55%), linear-gradient(135deg, #27223a 0%, #14131c 100%)' },

        // --- РАМКИ АВАТАРА ---
        { id: 'fr_default',   type: 'frame',  rarity: 'common',    name: 'Базовая',             free: true,  cls: 'pp-fr-default' },
        { id: 'fr_bronze',    type: 'frame',  rarity: 'common',    name: 'Бронзовый щит',       unlockLv: 2, cls: 'pp-fr-bronze' },
        { id: 'fr_silver',    type: 'frame',  rarity: 'common',    name: 'Серебро стража',      cls: 'pp-fr-silver' },
        { id: 'fr_emerald',   type: 'frame',  rarity: 'rare',      name: 'Венок друида',        cls: 'pp-fr-emerald' },
        { id: 'fr_frost',     type: 'frame',  rarity: 'rare',      name: 'Морозный кристалл',   cls: 'pp-fr-frost' },
        { id: 'fr_ruby',      type: 'frame',  rarity: 'rare',      name: 'Рубиновый жар',       cls: 'pp-fr-ruby' },
        { id: 'fr_goldrune',  type: 'frame',  rarity: 'epic',      name: 'Золотой рунник',      unlockLv: 5, cls: 'pp-fr-goldrune' },
        { id: 'fr_void',      type: 'frame',  rarity: 'epic',      name: 'Теневой вихрь',       cls: 'pp-fr-void' },
        { id: 'fr_astral',    type: 'frame',  rarity: 'epic',      name: 'Астральное сияние',   cls: 'pp-fr-astral' },
        { id: 'fr_dragonfire',type: 'frame',  rarity: 'legendary', name: 'Пламя дракона',       cls: 'pp-fr-dragonfire' },
        { id: 'fr_archmage',  type: 'frame',  rarity: 'legendary', name: 'Корона Архимага',     unlockLv: 10, cls: 'pp-fr-archmage' },

        // --- ВЫДЕЛЕНИЕ И РАМКА СООБЩЕНИЙ В ЧАТЕ ТАВЕРНЫ ---
        { id: 'ch_default',   type: 'chat',   rarity: 'common',    name: 'Обычный стиль',       free: true,  cls: 'pp-ch-default', badge: '' },
        { id: 'ch_amber',     type: 'chat',   rarity: 'common',    name: 'Тёплый янтарь',       unlockLv: 3, cls: 'pp-ch-amber',   badge: '🕯️' },
        { id: 'ch_forest',    type: 'chat',   rarity: 'common',    name: 'Лесной шёпот',        cls: 'pp-ch-forest',  badge: '🌿' },
        { id: 'ch_frost',     type: 'chat',   rarity: 'rare',      name: 'Ледяной иней',        cls: 'pp-ch-frost',   badge: '❄️' },
        { id: 'ch_crimson',   type: 'chat',   rarity: 'rare',      name: 'Клятва паладина',     cls: 'pp-ch-crimson', badge: '⚔️' },
        { id: 'ch_arcane',    type: 'chat',   rarity: 'epic',      name: 'Эфирный росчерк',     cls: 'pp-ch-arcane',  badge: '🔮' },
        { id: 'ch_shadow',    type: 'chat',   rarity: 'epic',      name: 'Чернила теней',       cls: 'pp-ch-shadow',  badge: '🌙' },
        { id: 'ch_dragon',    type: 'chat',   rarity: 'legendary', name: 'Драконье пламя',      unlockLv: 8, cls: 'pp-ch-dragon',  badge: '🐉' },
        { id: 'ch_royal',     type: 'chat',   rarity: 'legendary', name: 'Королевский указ',    cls: 'pp-ch-royal',   badge: '👑' },

        // --- ТИТУЛЫ ПРОФИЛЯ ---
        { id: 'tt_wanderer',  type: 'title',  rarity: 'common',    name: 'Путник',              free: true },
        { id: 'tt_regular',   type: 'title',  rarity: 'common',    name: 'Завсегдатай таверны' },
        { id: 'tt_seeker',    type: 'title',  rarity: 'common',    name: 'Искатель приключений', unlockLv: 4 },
        { id: 'tt_slayer',    type: 'title',  rarity: 'rare',      name: 'Охотник на чудовищ' },
        { id: 'tt_loremaster',type: 'title',  rarity: 'rare',      name: 'Хранитель лора' },
        { id: 'tt_dicemaster',type: 'title',  rarity: 'epic',      name: 'Повелитель кубиков' },
        { id: 'tt_archmage',  type: 'title',  rarity: 'epic',      name: 'Верховный чародей' },
        { id: 'tt_dragonborn',type: 'title',  rarity: 'legendary', name: 'Драконоборец' },
        { id: 'tt_legend',    type: 'title',  rarity: 'legendary', name: 'Легенда Притишья',    unlockLv: 10 }
    ];

    const COSMETIC_MAP = {};
    COSMETICS.forEach(c => { COSMETIC_MAP[c.id] = c; });

    // ================================================================
    // 2. УРОВНИ, ОПЫТ И БАЛАНСНЫЕ ЛИМИТЫ АККАУНТА
    // ================================================================
    function XP_FOR_LEVEL(lv) {
        if (lv <= 1) return 0;
        let total = 0;
        for (let i = 1; i < lv; i++) {
            total += 80 + i * 45;
        }
        return total;
    }

    function CALC_PROFILE_LEVEL(xp) {
        const val = Math.max(0, parseInt(xp, 10) || 0);
        let lv = 1;
        while (lv < 30 && val >= XP_FOR_LEVEL(lv + 1)) lv++;
        const curFloor = XP_FOR_LEVEL(lv);
        const nextCeil = XP_FOR_LEVEL(lv + 1);
        const pct = lv >= 30 ? 100 : Math.max(0, Math.min(100, Math.round(((val - curFloor) / Math.max(1, nextCeil - curFloor)) * 100)));
        return { level: lv, xp: val, curFloor, nextCeil, pct };
    }

    function GET_ACCOUNT_LIMITS(level, isAdmin = false) {
        if (isAdmin) return { heroes: 999, rooms: 999, templates: 999, customBanner: true, isUnlimited: true };
        const lv = Math.max(1, parseInt(level, 10) || 1);
        let heroes = 4;
        let rooms = 2;
        let templates = 3;
        if (lv >= 2) heroes += 1;      // 5
        if (lv >= 3) rooms += 1;       // 3
        if (lv >= 4) heroes += 1;      // 6
        if (lv >= 5) { rooms += 1; templates += 2; } // 4 rooms, 5 tpls
        if (lv >= 6) heroes += 2;      // 8
        if (lv >= 8) { rooms += 2; templates += 3; } // 6 rooms, 8 tpls
        if (lv >= 10) { heroes = 20; rooms = 12; templates = 15; }
        return { heroes, rooms, templates, customBanner: lv >= 5, isUnlimited: false };
    }

    // ================================================================
    // 3. ТОЧНОЕ МОСКОВСКОЕ ВРЕМЯ (МСК, UTC+3) ПО СЕРВЕРУ FIREBASE
    // ================================================================
    window._ppServerOffsetMs = 0;
    window._ppServerTimeSynced = false;
    let mskCountdownTimer = null;

    function SYNC_SERVER_TIME() {
        const bindOffset = () => {
            if (window.firebase && firebase.apps && firebase.apps.length) {
                firebase.database().ref('.info/serverTimeOffset').on('value', snap => {
                    const off = snap.val();
                    if (typeof off === 'number' && !isNaN(off)) {
                        window._ppServerOffsetMs = off;
                        window._ppServerTimeSynced = true;
                        UPDATE_MSK_TIMERS_IN_DOM();
                    }
                });
                return true;
            }
            return false;
        };
        if (!bindOffset()) {
            const t = setInterval(() => { if (bindOffset()) clearInterval(t); }, 600);
            setTimeout(() => clearInterval(t), 20000);
        }
        // Резервная синхронизация через серверный timestamp при отсутствии SDK
        fetch(`${FB_ROOT}/_time_ping.json`, { method: 'GET' })
            .then(r => {
                const dateHdr = r.headers && r.headers.get('Date');
                if (dateHdr && !window._ppServerTimeSynced) {
                    const srv = Date.parse(dateHdr);
                    if (!isNaN(srv)) {
                        window._ppServerOffsetMs = srv - Date.now();
                        window._ppServerTimeSynced = true;
                    }
                }
            }).catch(() => {});
    }

    function NOW_SERVER_MS() {
        return Date.now() + (window._ppServerOffsetMs || 0);
    }

    // Возвращает объект Date, чьи UTC-методы (.getUTCFullYear и т.д.) соответствуют точному Московскому времени (UTC+3)!
    function GET_MSK_PARTS(serverMs) {
        const ms = (serverMs !== undefined ? serverMs : NOW_SERVER_MS()) + 3 * 3600 * 1000;
        const d = new Date(ms);
        const Y = d.getUTCFullYear();
        const M = d.getUTCMonth() + 1;
        const D = d.getUTCDate();
        const H = d.getUTCHours();
        const Min = d.getUTCMinutes();
        const Sec = d.getUTCSeconds();
        const pad = n => String(n).padStart(2, '0');

        const dayKey = `${Y}-${pad(M)}-${pad(D)}`;
        const monthKey = `${Y}-${pad(M)}`;

        // Понедельник 00:00 МСК для текущей недели
        const dow = d.getUTCDay(); // 0=Sun..6=Sat
        const daysSinceMon = (dow + 6) % 7;
        const monStartMs = Date.UTC(Y, M - 1, D - daysSinceMon, 0, 0, 0);
        const monD = new Date(monStartMs);
        const weekKey = `W_${monD.getUTCFullYear()}-${pad(monD.getUTCMonth() + 1)}-${pad(monD.getUTCDate())}`;

        const nextDayMs = Date.UTC(Y, M - 1, D + 1, 0, 0, 0);
        const nextWeekMs = monStartMs + 7 * 86400 * 1000;
        const nextMonthMs = Date.UTC(Y, M, 1, 0, 0, 0);

        return {
            ms, dayKey, weekKey, monthKey,
            clockStr: `${pad(H)}:${pad(Min)}:${pad(Sec)} МСК`,
            dateStr: `${pad(D)}.${pad(M)}.${Y}`,
            remDay: Math.max(0, nextDayMs - ms),
            remWeek: Math.max(0, nextWeekMs - ms),
            remMonth: Math.max(0, nextMonthMs - ms)
        };
    }

    function FORMAT_REMAINING(ms) {
        const totSec = Math.max(0, Math.floor(ms / 1000));
        const days = Math.floor(totSec / 86400);
        const hrs = Math.floor((totSec % 86400) / 3600);
        const mins = Math.floor((totSec % 3600) / 60);
        const secs = totSec % 60;
        const pad = n => String(n).padStart(2, '0');
        if (days > 0) return `${days}д ${pad(hrs)}ч ${pad(mins)}м`;
        return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    }

    // ================================================================
    // 4. КЭШ И СИНХРОНИЗАЦИЯ ПРОФИЛЯ 2.0 (FIREBASE)
    // ================================================================
    window._ppCache = {}; // { [loginKey]: profilePlusData }
    window._ppUi = {
        subTab: 'overview',      // 'overview' | 'customize' | 'gacha' | 'tests'
        custCat: 'banner',       // 'banner' | 'frame' | 'chat' | 'title'
        gachaSpinning: false,
        gachaLastDrop: null,
        activeTest: null,        // null | 'class' | 'align'
        testStep: 0,
        testScores: null
    };
    let ppCloudBound = false;
    let xpToastTimer = null;

    function DEFAULT_PP_DATA() {
        return {
            xp: 0,
            dust: 0,
            unlocked: ['bn_default', 'fr_default', 'ch_default', 'tt_wanderer'],
            equipped: { banner: 'bn_default', frame: 'fr_default', chat: 'ch_default', title: 'tt_wanderer', customBannerImg: '' },
            gacha: { lastDaily: '', lastWeekly: '', lastMonthly: '', totalRolls: 0, pityEpic: 0, pityLeg: 0 },
            dailyCaps: { day: '', chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false },
            tests: { dndClass: null, alignment: null, showBadges: true }
        };
    }

    function GET_PP(login) {
        const key = SAFE_KEY(login);
        const raw = (key && window._ppCache[key]) ? window._ppCache[key] : {};
        const def = DEFAULT_PP_DATA();
        const res = {
            xp: Number(raw.xp) || 0,
            dust: Number(raw.dust) || 0,
            unlocked: Array.isArray(raw.unlocked) ? raw.unlocked.slice() : def.unlocked.slice(),
            equipped: Object.assign({}, def.equipped, raw.equipped || {}),
            gacha: Object.assign({}, def.gacha, raw.gacha || {}),
            dailyCaps: Object.assign({}, def.dailyCaps, raw.dailyCaps || {}),
            tests: Object.assign({}, def.tests, raw.tests || {})
        };
        // Автоматически выдаём базовые и уровневые награды
        const lv = CALC_PROFILE_LEVEL(res.xp).level;
        COSMETICS.forEach(c => {
            if ((c.free || (c.unlockLv && lv >= c.unlockLv)) && !res.unlocked.includes(c.id)) {
                res.unlocked.push(c.id);
            }
        });
        return res;
    }

    function SAVE_MY_PP(nextData) {
        const key = CUR_LOGIN();
        if (!key) return;
        window._ppCache[key] = nextData;
        try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(window._ppCache)); } catch (e) {}
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/user_profile_plus/${key}`).set(nextData).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_profile_plus/${encodeURIComponent(key)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nextData)
            }).catch(() => {});
        }
    }

    function SHOW_XP_TOAST(title, subtitle, accent = '#d2b278') {
        let box = document.getElementById('pp-xp-toast');
        if (!box) {
            box = document.createElement('div');
            box.id = 'pp-xp-toast';
            box.style.cssText = 'position:fixed; bottom:20px; left:20px; max-width:340px; background:var(--ui-panel,#221f1c); border:2px solid #d2b278; border-radius:11px; padding:10px 14px; color:var(--ui-text,#e5e0d7); box-shadow:0 12px 30px rgba(0,0,0,0.88); z-index:96200; text-align:left; pointer-events:auto; cursor:pointer;';
            box.onclick = () => { box.style.display = 'none'; };
            document.body.appendChild(box);
        }
        box.style.borderColor = accent;
        box.innerHTML = `<div style="font-weight:700; color:${accent}; font-size:0.9rem;">${title}</div>${subtitle ? `<div style="font-size:0.8rem; color:var(--ui-muted,#aaa); margin-top:2px;">${subtitle}</div>` : ''}`;
        box.style.display = 'block';
        if (xpToastTimer) clearTimeout(xpToastTimer);
        xpToastTimer = setTimeout(() => { if (box) box.style.display = 'none'; }, 5200);
    }

    window.PP_ADD_XP = function(amount, reason, capField, capMax) {
        const key = CUR_LOGIN();
        if (!key || !amount || amount <= 0) return false;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();

        if (data.dailyCaps.day !== msk.dayKey) {
            data.dailyCaps = { day: msk.dayKey, chatCnt: 0, postCnt: 0, reactCnt: 0, visitDone: false };
        }
        if (capField) {
            if (capMax === 1 && data.dailyCaps[capField]) return false;
            if (typeof capMax === 'number' && capMax > 1) {
                if ((data.dailyCaps[capField] || 0) >= capMax) return false;
                data.dailyCaps[capField] = (data.dailyCaps[capField] || 0) + 1;
            } else if (capMax === 1) {
                data.dailyCaps[capField] = true;
            }
        }

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.xp += Math.round(amount);
        const newLv = CALC_PROFILE_LEVEL(data.xp).level;

        const newlyUnlocked = [];
        if (newLv > oldLv) {
            COSMETICS.forEach(c => {
                if (c.unlockLv && c.unlockLv <= newLv && !data.unlocked.includes(c.id)) {
                    data.unlocked.push(c.id);
                    newlyUnlocked.push(c.name);
                }
            });
            if (newLv >= 4 && oldLv < 4) data.dust += 100;
        }

        SAVE_MY_PP(data);

        if (newLv > oldLv) {
            const rewardStr = newlyUnlocked.length ? `Открыто: ${newlyUnlocked.join(', ')}` : 'Проверьте новые слоты и награды в Профиле!';
            SHOW_XP_TOAST(`🎉 Уровень профиля ${newLv}! (+${amount} XP)`, rewardStr, '#6cb878');
        } else if (reason && amount >= 20) {
            SHOW_XP_TOAST(`✨ +${amount} XP профиля`, reason, '#d2b278');
        }
        return true;
    };

    function CHECK_DAILY_VISIT_BONUS() {
        const key = CUR_LOGIN();
        if (!key || !window._ppServerTimeSynced) return;
        const data = GET_PP(key);
        const msk = GET_MSK_PARTS();
        if (data.dailyCaps.day !== msk.dayKey || !data.dailyCaps.visitDone) {
            window.PP_ADD_XP(35, `Ежедневный визит в Таверну (${msk.dateStr} МСК)`, 'visitDone', 1);
        }
    }

    function COUNT_FREE_GACHA_READY(login) {
        const data = GET_PP(login || CUR_LOGIN());
        const msk = GET_MSK_PARTS();
        let n = 0;
        if (data.gacha.lastDaily !== msk.dayKey) n++;
        if (data.gacha.lastWeekly !== msk.weekKey) n++;
        if (data.gacha.lastMonthly !== msk.monthKey) n++;
        return n;
    }

    function SYNC_PP_CLOUD() {
        try {
            const raw = localStorage.getItem(LS_CACHE_KEY);
            if (raw) window._ppCache = JSON.parse(raw) || {};
        } catch (e) {}

        fetch(`${FB_ROOT}/user_profile_plus.json`)
            .then(r => r.ok ? r.json() : null)
            .then(val => {
                if (val && typeof val === 'object') {
                    window._ppCache = Object.assign({}, window._ppCache, val);
                    try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(window._ppCache)); } catch (e) {}
                    CHECK_DAILY_VISIT_BONUS();
                    APPLY_DYNAMIC_DECORATIONS();
                }
            }).catch(() => {});

        const attach = () => {
            if (ppCloudBound) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                ppCloudBound = true;
                firebase.database().ref('campaign_v2/user_profile_plus').on('value', snap => {
                    const val = snap.val();
                    if (val && typeof val === 'object') {
                        window._ppCache = val;
                        try { localStorage.setItem(LS_CACHE_KEY, JSON.stringify(val)); } catch (e) {}
                        CHECK_DAILY_VISIT_BONUS();
                        APPLY_DYNAMIC_DECORATIONS();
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
    // 5. СТИЛИ (РАМКИ, БАННЕРЫ, СТИЛИ ЧАТА, АНИМАЦИЯ ГАЧИ)
    // ================================================================
    function ENSURE_PP_CSS() {
        if (document.getElementById('profile-plus-css')) return;
        const st = document.createElement('style');
        st.id = 'profile-plus-css';
        st.textContent = `
            @keyframes ppGlowPulse {
                0%, 100% { filter: drop-shadow(0 0 4px rgba(245,158,11,0.55)); }
                50%      { filter: drop-shadow(0 0 11px rgba(251,191,36,0.95)); }
            }
            @keyframes ppVoidPulse {
                0%, 100% { box-shadow: 0 0 0 2px #9333ea, 0 0 10px rgba(147,51,234,0.6); }
                50%      { box-shadow: 0 0 0 2px #c084fc, 0 0 18px rgba(192,132,252,0.9); }
            }
            @keyframes ppAstralShift {
                0%, 100% { box-shadow: 0 0 0 2px #38bdf8, 0 0 12px rgba(56,189,248,0.7); }
                50%      { box-shadow: 0 0 0 2px #a855f7, 0 0 16px rgba(168,85,247,0.85); }
            }
            /* Рамки аватара (работают и на больших 92px, и на мини 34px) */
            .pp-fr-default    { border: 2px solid var(--ui-accent, #d2b278) !important; }
            .pp-fr-bronze     { border: 3px solid #cd7f32 !important; box-shadow: 0 0 0 2px rgba(205,127,50,0.35), 0 4px 10px rgba(0,0,0,0.6) !important; }
            .pp-fr-silver     { border: 3px solid #cbd5e1 !important; box-shadow: 0 0 0 2px rgba(203,213,225,0.35), 0 0 10px rgba(203,213,225,0.4) !important; }
            .pp-fr-emerald    { border: 3px solid #22c55e !important; box-shadow: 0 0 0 2px rgba(34,197,94,0.35), 0 0 12px rgba(16,185,129,0.55) !important; }
            .pp-fr-frost      { border: 3px solid #38bdf8 !important; box-shadow: 0 0 0 2px rgba(125,211,252,0.4), 0 0 14px rgba(56,189,248,0.65) !important; }
            .pp-fr-ruby       { border: 3px solid #ef4444 !important; box-shadow: 0 0 0 2px rgba(248,113,113,0.4), 0 0 14px rgba(220,38,38,0.65) !important; }
            .pp-fr-goldrune   { border: 3px solid #eab308 !important; box-shadow: 0 0 0 2px #713f12, 0 0 16px rgba(234,179,8,0.7) !important; }
            .pp-fr-void       { border: 3px solid #a855f7 !important; animation: ppVoidPulse 2.6s ease-in-out infinite; }
            .pp-fr-astral     { border: 3px solid #60a5fa !important; animation: ppAstralShift 3s ease-in-out infinite; }
            .pp-fr-dragonfire { border: 3px solid #f97316 !important; box-shadow: 0 0 0 2px #991b1b, 0 0 18px rgba(249,115,22,0.85) !important; animation: ppGlowPulse 2.2s ease-in-out infinite; }
            .pp-fr-archmage   { border: 3px solid #fde047 !important; box-shadow: 0 0 0 2px #a855f7, 0 0 20px rgba(250,204,21,0.9) !important; animation: ppGlowPulse 2s ease-in-out infinite; }

            /* Стили сообщений в Общем чате Таверны и Ленте */
            .pp-ch-amber   { border: 1px solid rgba(217,119,6,0.55) !important; border-left: 3px solid #f59e0b !important; background: linear-gradient(90deg, rgba(217,119,6,0.12), var(--ui-chat-msg,#24211d) 45%) !important; }
            .pp-ch-forest  { border: 1px solid rgba(34,197,94,0.45) !important; border-left: 3px solid #22c55e !important; background: linear-gradient(90deg, rgba(34,197,94,0.11), var(--ui-chat-msg,#24211d) 45%) !important; }
            .pp-ch-frost   { border: 1px solid rgba(56,189,248,0.52) !important; border-left: 3px solid #38bdf8 !important; background: linear-gradient(90deg, rgba(56,189,248,0.13), var(--ui-chat-msg,#24211d) 50%) !important; }
            .pp-ch-crimson { border: 1px solid rgba(239,68,68,0.52) !important; border-left: 3px solid #ef4444 !important; background: linear-gradient(90deg, rgba(239,68,68,0.13), var(--ui-chat-msg,#24211d) 50%) !important; }
            .pp-ch-arcane  { border: 1px solid rgba(168,85,247,0.62) !important; border-left: 3px solid #c084fc !important; background: linear-gradient(90deg, rgba(168,85,247,0.16), var(--ui-chat-msg,#24211d) 55%) !important; box-shadow: inset 0 0 14px rgba(168,85,247,0.08); }
            .pp-ch-shadow  { border: 1px solid rgba(129,140,248,0.5) !important; border-left: 3px solid #818cf8 !important; background: linear-gradient(90deg, rgba(49,46,129,0.28), #141318 65%) !important; }
            .pp-ch-dragon  { border: 1px solid rgba(249,115,22,0.72) !important; border-left: 4px solid #f59e0b !important; background: linear-gradient(90deg, rgba(234,88,12,0.2), rgba(153,27,27,0.12) 45%, var(--ui-chat-msg,#24211d) 85%) !important; box-shadow: 0 0 12px rgba(245,158,11,0.14); }
            .pp-ch-royal   { border: 1px solid rgba(250,204,21,0.75) !important; border-left: 4px solid #fde047 !important; background: linear-gradient(90deg, rgba(250,204,21,0.18), rgba(126,34,206,0.14) 55%, var(--ui-chat-msg,#24211d) 90%) !important; box-shadow: 0 0 14px rgba(250,204,21,0.16); }

            /* UI-компоненты Профиля 2.0 */
            .pp-subtabs {
                display: flex; gap: 6px; flex-wrap: wrap;
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 5px; margin-bottom: 16px;
            }
            .pp-subtab-btn {
                flex: 1; min-width: 130px; padding: 8px 12px !important;
                border-radius: 8px !important; font-size: 0.88rem !important; font-weight: 600 !important;
                background: transparent !important; color: var(--ui-muted, #a69e92) !important;
                border: 1px solid transparent !important; cursor: pointer; box-shadow: none !important;
            }
            .pp-subtab-btn.is-active {
                background: var(--ui-btn-bg, #c8a66a) !important;
                color: var(--ui-btn-text, #1a150f) !important;
                border-color: var(--ui-accent, #d2b278) !important;
            }
            .pp-card-grid {
                display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr));
                gap: 10px; text-align: left;
            }
            .pp-cos-card {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border, #3e372f);
                border-radius: 10px; padding: 10px;
                display: flex; flex-direction: column; gap: 8px;
                position: relative;
            }
            .pp-cos-card.is-equipped { border: 2px solid #6cb878; }
            .pp-cos-card.is-locked   { opacity: 0.84; }
            .pp-gacha-grid {
                display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
                margin-bottom: 16px;
            }
            .pp-gacha-card {
                background: var(--ui-panel2, #161412);
                border: 1px solid var(--ui-border-strong, #695c4c);
                border-radius: 12px; padding: 14px;
                display: flex; flex-direction: column; justify-content: space-between; gap: 10px;
                text-align: center;
            }
            .pp-gacha-card.is-ready { border-color: #6cb878; box-shadow: 0 0 18px rgba(108,184,120,0.16); }
            .pp-roulette-track {
                display: flex; gap: 8px; padding: 10px;
                background: #100e0d; border: 2px solid var(--ui-accent, #d2b278);
                border-radius: 10px; overflow: hidden; position: relative;
                margin-bottom: 14px;
            }
            @media (max-width: 820px) {
                .pp-gacha-grid { grid-template-columns: 1fr !important; }
            }
        `;
        document.head.appendChild(st);
    }

    function GET_BANNER_STYLE(pp) {
        if (pp.equipped.banner === 'bn_custom' && pp.equipped.customBannerImg) {
            return `linear-gradient(180deg, rgba(16,14,12,0.52) 0%, rgba(14,12,11,0.88) 100%), url("${pp.equipped.customBannerImg}") center/cover no-repeat`;
        }
        const b = COSMETIC_MAP[pp.equipped.banner] || COSMETIC_MAP.bn_default;
        return b.css;
    }

    function GET_FRAME_CLASS(pp) {
        return (COSMETIC_MAP[pp.equipped.frame] || COSMETIC_MAP.fr_default).cls;
    }

    function GET_CHAT_STYLE(pp) {
        return COSMETIC_MAP[pp.equipped.chat] || COSMETIC_MAP.ch_default;
    }

    function GET_TITLE_NAME(pp) {
        return (COSMETIC_MAP[pp.equipped.title] || COSMETIC_MAP.tt_wanderer).name;
    }

    // ================================================================
    // 6. ГАЧА КОСМЕТИКИ (ПО МСК) + КРАФТ ЗА ПЫЛЬ
    // ================================================================
    const GACHA_POOLS = {
        daily:   { label: 'Ежедневный сундук',   icon: '🎁', resetTxt: 'Обновление в 00:00 МСК',      weights: { common: 55, rare: 33, epic: 10, legendary: 2 },  field: 'lastDaily',   keyProp: 'dayKey',   remProp: 'remDay',   xp: 15 },
        weekly:  { label: 'Еженедельный ларец',  icon: '💎', resetTxt: 'Понедельник 00:00 МСК',        weights: { common: 0,  rare: 55, epic: 35, legendary: 10 }, field: 'lastWeekly',  keyProp: 'weekKey',  remProp: 'remWeek',  xp: 35 },
        monthly: { label: 'Ежемесячный реликварий', icon: '👑', resetTxt: '1-го числа в 00:00 МСК',    weights: { common: 0,  rare: 0,  epic: 60, legendary: 40 }, field: 'lastMonthly', keyProp: 'monthKey', remProp: 'remMonth', xp: 75 }
    };

    function ROLL_RARITY(weights, pityEpic, pityLeg) {
        if (pityLeg >= 14) return 'legendary';
        if (pityEpic >= 5 && (weights.epic > 0 || weights.legendary > 0)) {
            return Math.random() * 100 < Math.max(15, weights.legendary || 0) ? 'legendary' : 'epic';
        }
        const r = Math.random() * 100;
        let acc = 0;
        for (const k of ['legendary', 'epic', 'rare', 'common']) {
            acc += (weights[k] || 0);
            if (r < acc) return k;
        }
        return 'common';
    }

    window.PP_ROLL_GACHA = function(tierKey) {
        const key = CUR_LOGIN();
        const cfg = GACHA_POOLS[tierKey];
        if (!key || !cfg || window._ppUi.gachaSpinning) return;

        const msk = GET_MSK_PARTS();
        const data = GET_PP(key);
        if (data.gacha[cfg.field] === msk[cfg.keyProp]) {
            showMessage('⏳ Уже получено', `Эта бесплатная крутка уже использована в текущем периоде (МСК). Дождитесь обновления по таймеру.`);
            return;
        }

        // Выбираем предмет
        const rarity = ROLL_RARITY(cfg.weights, data.gacha.pityEpic || 0, data.gacha.pityLeg || 0);
        let pool = COSMETICS.filter(c => !c.free && c.rarity === rarity);
        if (!pool.length) pool = COSMETICS.filter(c => !c.free);
        // Небольшой приоритет новым предметам (70% шанс, если есть невыбитые в этой редкости)
        const unowned = pool.filter(c => !data.unlocked.includes(c.id));
        const pickFrom = (unowned.length && Math.random() < 0.7) ? unowned : pool;
        const drop = pickFrom[Math.floor(Math.random() * pickFrom.length)];
        const isDup = data.unlocked.includes(drop.id);
        const rm = RARITY_META[drop.rarity];

        // Обновляем данные сразу, чтобы нельзя было обновить страницу и перекрутить
        data.gacha[cfg.field] = msk[cfg.keyProp];
        data.gacha.totalRolls = (data.gacha.totalRolls || 0) + 1;
        if (drop.rarity === 'legendary') { data.gacha.pityLeg = 0; data.gacha.pityEpic = 0; }
        else if (drop.rarity === 'epic') { data.gacha.pityEpic = 0; data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1; }
        else { data.gacha.pityEpic = (data.gacha.pityEpic || 0) + 1; data.gacha.pityLeg = (data.gacha.pityLeg || 0) + 1; }

        let dustGain = 0;
        let xpGain = cfg.xp;
        if (isDup) {
            dustGain = rm.dust;
            xpGain += rm.xpDup;
            data.dust += dustGain;
        } else {
            data.unlocked.push(drop.id);
        }

        const oldLv = CALC_PROFILE_LEVEL(data.xp).level;
        data.xp += xpGain;
        const newLv = CALC_PROFILE_LEVEL(data.xp).level;
        if (newLv > oldLv) {
            COSMETICS.forEach(c => { if (c.unlockLv && c.unlockLv <= newLv && !data.unlocked.includes(c.id)) data.unlocked.push(c.id); });
        }
        SAVE_MY_PP(data);

        // Короткая визуальная рулетка (1.1 сек) и показ награды
        window._ppUi.gachaSpinning = true;
        window._ppUi.gachaLastDrop = null;
        RENDER_LOBBY_HTML();

        const animEl = document.getElementById('pp-gacha-anim-stage');
        if (animEl) {
            let ticks = 0;
            const spinPool = COSMETICS.filter(c => !c.free);
            const iv = setInterval(() => {
                ticks++;
                const rnd = spinPool[Math.floor(Math.random() * spinPool.length)];
                const rMeta = RARITY_META[rnd.rarity];
                animEl.innerHTML = `<div style="padding:14px; border:2px solid ${rMeta.color}; background:${rMeta.bg}; border-radius:10px; font-weight:700; color:${rMeta.color};">🎲 ${ESC(rnd.name)} <small>(${rMeta.label})</small></div>`;
                if (ticks >= 12) {
                    clearInterval(iv);
                    window._ppUi.gachaSpinning = false;
                    window._ppUi.gachaLastDrop = { item: drop, isDup, dustGain, xpGain };
                    RENDER_LOBBY_HTML();
                }
            }, 85);
        } else {
            window._ppUi.gachaSpinning = false;
            window._ppUi.gachaLastDrop = { item: drop, isDup, dustGain, xpGain };
            RENDER_LOBBY_HTML();
        }
    };

    window.PP_CRAFT_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        const data = GET_PP(key);
        if (data.unlocked.includes(cosId)) return;
        const cost = RARITY_META[item.rarity].craftCost;
        if ((data.dust || 0) < cost) {
            showMessage('✨ Недостаточно пыли', `Для создания «${item.name}» нужно ${cost} ✨ Эфирной пыли (у вас ${data.dust}). Пыль даётся за дубликаты в Гаче и уровни профиля.`);
            return;
        }
        data.dust -= cost;
        data.unlocked.push(cosId);
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        SHOW_XP_TOAST(`✨ Создано и надето: ${item.name}!`, `Потрачено ${cost} ✨ Эфирной пыли`, RARITY_META[item.rarity].color);
        RENDER_LOBBY_HTML();
    };

    window.PP_EQUIP_COSMETIC = function(cosId) {
        const key = CUR_LOGIN();
        const item = COSMETIC_MAP[cosId];
        if (!key || !item) return;
        const data = GET_PP(key);
        if (!data.unlocked.includes(cosId)) return;
        data.equipped[item.type] = cosId;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    window.PP_UPLOAD_CUSTOM_BANNER = function() {
        const key = CUR_LOGIN();
        if (!key) return;
        const data = GET_PP(key);
        const lv = CALC_PROFILE_LEVEL(data.xp).level;
        const lim = GET_ACCOUNT_LIMITS(lv, IS_BYPASS_ADMIN());
        if (!lim.customBanner) {
            showMessage('🔒 С 5-го уровня профиля', 'Загрузка собственного изображения для баннера открывается с 5-го уровня профиля!');
            return;
        }
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = function(e) {
            const f = e.target.files[0]; if (!f) return;
            const reader = new FileReader();
            reader.onload = ev => {
                const img = new Image();
                img.onload = () => {
                    const cw = 960, ch = 260;
                    const c = document.createElement('canvas');
                    c.width = cw; c.height = ch;
                    const scale = Math.max(cw / img.width, ch / img.height);
                    const sw = cw / scale, sh = ch / scale;
                    c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cw, ch);
                    if (CUR_LOGIN() !== key) return;
                    const freshData = GET_PP(key);
                    freshData.equipped.customBannerImg = c.toDataURL('image/jpeg', 0.8);
                    freshData.equipped.banner = 'bn_custom';
                    SAVE_MY_PP(freshData);
                    RENDER_LOBBY_HTML();
                };
                img.src = ev.target.result;
            };
            reader.readAsDataURL(f);
        };
        inp.click();
    };

    // ================================================================
    // 7. МИНИ-ТЕСТЫ D&D (КЛАСС + МИРОВОЗЗРЕНИЕ)
    // ================================================================
    const CLASS_QUIZ = [
        {
            q: 'Перед вами запертая дверь в древнем подземелье. Ваше первое действие?',
            opts: [
                { t: 'Вышибу её плечом или топором — зачем тратить время?', s: { 'Варвар': 3, 'Воин': 2, 'Паладин': 1 } },
                { t: 'Достану отмычки и бесшумно проверю замок на ловушки.', s: { 'Плут': 3, 'Следопыт': 2, 'Бард': 1 } },
                { t: 'Изучу руны на косяке — вдруг она открывается магией?', s: { 'Волшебник': 3, 'Колдун': 2, 'Чародей': 2 } },
                { t: 'Прислушаюсь, попрошу благословения и прикрою союзников.', s: { 'Жрец': 3, 'Друид': 2, 'Монах': 2 } }
            ]
        },
        {
            q: 'Как вы ведёте себя в разгар тяжёлого боя?',
            opts: [
                { t: 'Стою на передовой и принимаю главный удар на себя.', s: { 'Воин': 3, 'Паладин': 3, 'Варвар': 2 } },
                { t: 'Обрушиваю разрушительную магию с безопасной дистанции.', s: { 'Чародей': 3, 'Волшебник': 2, 'Колдун': 3 } },
                { t: 'Маневрирую, бью в уязвимые места и исчезаю из виду.', s: { 'Плут': 3, 'Монах': 3, 'Следопыт': 2 } },
                { t: 'Управляю полем боя: лечу, усиливаю отряд и сбиваю врагов.', s: { 'Жрец': 3, 'Бард': 3, 'Друид': 3 } }
            ]
        },
        {
            q: 'Вы заходите в шумную таверну в незнакомом городе. Чем займётесь?',
            opts: [
                { t: 'Закажу выпивку всему залу и соберу все свежие слухи.', s: { 'Бард': 3, 'Плут': 2, 'Паладин': 1 } },
                { t: 'Сяду в тёмном углу, наблюдая за всеми вполуха.', s: { 'Следопыт': 3, 'Колдун': 2, 'Монах': 2 } },
                { t: 'Сразу спрошу трактирщика про работу и награду за чудовищ.', s: { 'Воин': 3, 'Варвар': 2, 'Паладин': 2 } },
                { t: 'Поищу местного мудреца, лекаря или библиотеку поблизости.', s: { 'Волшебник': 3, 'Жрец': 2, 'Друид': 2 } }
            ]
        },
        {
            q: 'Какой источник силы ближе всего вам по духу?',
            opts: [
                { t: 'Годы тренировок, дисциплина тела и стальной характер.', s: { 'Воин': 3, 'Монах': 3, 'Варвар': 2 } },
                { t: 'Знания, древние фолианты и тонкие законы мироздания.', s: { 'Волшебник': 3, 'Бард': 2, 'Плут': 1 } },
                { t: 'Связь с природой, стихиями или высшими силами.', s: { 'Друид': 3, 'Жрец': 3, 'Следопыт': 2, 'Паладин': 2 } },
                { t: 'Врождённый дар или дерзкая сделка ради могущества.', s: { 'Чародей': 3, 'Колдун': 3 } }
            ]
        },
        {
            q: 'Злодей предлагает сдаться и обещает исполнить ваше заветное желание. Ваш ответ?',
            opts: [
                { t: '«Никаких сделок со злом!» — и сразу в атаку.', s: { 'Паладин': 3, 'Варвар': 2, 'Жрец': 2 } },
                { t: 'Выслушаю условия... вдруг я смогу перехитрить его?', s: { 'Колдун': 3, 'Плут': 3, 'Бард': 2 } },
                { t: 'Оценю его магию и слабости, пока он болтает.', s: { 'Волшебник': 3, 'Следопыт': 2, 'Воин': 2 } },
                { t: 'Сохраню полное спокойствие — его иллюзии на меня не действуют.', s: { 'Монах': 3, 'Друид': 2, 'Чародей': 2 } }
            ]
        },
        {
            q: 'Что для вас самое кайфовое в D&D-сессии?',
            opts: [
                { t: 'Нанести сокрушительный крит и перевернуть исход боя!', s: { 'Варвар': 3, 'Паладин': 3, 'Воин': 2, 'Чародей': 2 } },
                { t: 'Придумать гениальный хитрый план и обвести врага вокруг пальца.', s: { 'Плут': 3, 'Бард': 3, 'Волшебник': 2 } },
                { t: 'Спасти отряд в критический момент, когда у всех осталось по 2 ХП.', s: { 'Жрец': 3, 'Друид': 3, 'Паладин': 2 } },
                { t: 'Атмосферный отыгрыш, тайны, расследования и драма персонажа.', s: { 'Колдун': 3, 'Монах': 2, 'Следопыт': 3, 'Бард': 2 } }
            ]
        }
    ];

    const CLASS_DESC = {
        'Варвар':    'Неудержимая ярость и чистое действие. Вы не ищете обходных путей — вы сами прокладываете дорогу.',
        'Бард':      'Душа партии, мастер слова, хитрости и неожиданных решений. Там, где меч бессилен, вы побеждаете харизмой.',
        'Воин':      'Надёжная опора любого отряда. Тактика, выдержка и мастерское владение любым оружием.',
        'Волшебник': 'Интеллект и контроль над реальностью. У вас всегда найдётся правильное заклинание на любой случай.',
        'Друид':     'Гармония со стихиями и гибкость: в одну секунду вы целитель, в другую — грозный зверь на передовой.',
        'Жрец':      'Хребет выживания партии. Вы умеете и поднять павшего союзника, и обрушить на врагов небесный гнев.',
        'Колдун':    'Тайные сделки, мрачная харизма и мощная магия, которая всегда возвращается после короткой передышки.',
        'Монах':     'Скорость, баланс и самообладание. Вам не нужны ни латы, ни мечи, чтобы стать самым опасным в комнате.',
        'Паладин':   'Свет, клятва и сокрушительная кара. Вы защищаете друзей и не отступаете перед лицом тьмы.',
        'Плут':      'Острый ум, идеальный расчёт и удар из тени. Ни один замок и ни одна тайна от вас не скроются.',
        'Следопыт':  'Охотник и проводник, который видит опасность задолго до остальных и бьёт точно в цель.',
        'Чародей':   'Чистая стихийная магия в крови. Импровизация, яркие вспышки силы и метамагия под настроение.'
    };

    const ALIGN_QUIZ = [
        {
            q: 'Вы нашли на дороге кошелёк с 100 золотых и печатью местного купца.',
            opts: [
                { t: 'Найду купца и верну всё до последней монеты — так правильно.', l: 2, g: 2 },
                { t: 'Верну, если он порядочный человек, иначе отдам бедным.', l: -1, g: 2 },
                { t: 'Оставлю себе: кто потерял, тот сам виноват.', l: 0, g: -1 },
                { t: 'Заберу золото, а печать использую для собственной выгоды.', l: 1, g: -2 }
            ]
        },
        {
            q: 'Городской закон запрещает входить в лес, где пропал ребёнок.',
            opts: [
                { t: 'Добьюсь официального разрешения у стражи и пойду с отрядом.', l: 2, g: 2 },
                { t: 'Плевать на запрет — спасу ребёнка, а со стражей разберусь потом.', l: -2, g: 2 },
                { t: 'Не стану лезть в чужие беды без хорошей платы.', l: 0, g: -1 },
                { t: 'Воспользуюсь суматохой, пока стража занята поисками.', l: -2, g: -2 }
            ]
        },
        {
            q: 'Как вы относитесь к правилам, клятвам и обещаниям?',
            opts: [
                { t: 'Данное слово — свято, даже если оно дорого мне обойдётся.', l: 2, g: 1 },
                { t: 'Правила нужны для порядка, но здравый смысл важнее.', l: 1, g: 0 },
                { t: 'Свобода превыше всего — каждый сам решает, как жить.', l: -2, g: 0 },
                { t: 'Обещания — отличный инструмент, чтобы управлять доверчивыми.', l: 0, g: -2 }
            ]
        },
        {
            q: 'Побеждённый разбойник умоляет о пощаде.',
            opts: [
                { t: 'Свяжу и сдам под честный суд в ближайшем городе.', l: 2, g: 1 },
                { t: 'Отпущу, взяв с него слово больше не грабить путников.', l: -1, g: 2 },
                { t: 'Вытрясу всю информацию и трофеи, потом пусть убирается.', l: -1, g: -1 },
                { t: 'Пощада порождает слабость — решу проблему раз и навсегда.', l: 1, g: -2 }
            ]
        },
        {
            q: 'Какой мир кажется вам идеальным?',
            opts: [
                { t: 'Мир честных законов, где сильные защищают слабых.', l: 2, g: 2 },
                { t: 'Мир полной свободы, доброты и приключений без тиранов.', l: -2, g: 2 },
                { t: 'Мир равновесия, где никто не навязывает свою волю другим.', l: 0, g: 0 },
                { t: 'Мир, в котором правят самые сильные и расчётливые.', l: 1, g: -2 }
            ]
        }
    ];

    function COMPUTE_ALIGNMENT(lScore, gScore) {
        const lc = lScore >= 3 ? 'Законно' : (lScore <= -3 ? 'Хаотично' : 'Нейтрально');
        const ge = gScore >= 3 ? 'добрый' : (gScore <= -3 ? 'злой' : 'нейтральный');
        if (lc === 'Нейтрально' && ge === 'нейтральный') return 'Истинно нейтральный';
        return `${lc}-${ge}`;
    }

    window.PP_START_TEST = function(kind) {
        if (!CUR_LOGIN() || !['class', 'align'].includes(kind)) return;
        window._ppUi.activeTest = kind;
        window._ppUi.testStep = 0;
        window._ppUi.testScores = (kind === 'class') ? {} : { l: 0, g: 0 };
        RENDER_LOBBY_HTML();
    };

    window.PP_ANSWER_TEST = function(optIdx) {
        const kind = window._ppUi.activeTest;
        const step = window._ppUi.testStep || 0;

        if (kind === 'class') {
            const q = CLASS_QUIZ[step];
            const opt = q && q.opts[optIdx];
            if (!opt) return;
            Object.entries(opt.s).forEach(([cls, pts]) => {
                window._ppUi.testScores[cls] = (window._ppUi.testScores[cls] || 0) + pts;
            });
            if (step + 1 < CLASS_QUIZ.length) {
                window._ppUi.testStep = step + 1;
                RENDER_LOBBY_HTML();
                return;
            }
            // Подводим итог теста класса
            const sorted = Object.entries(window._ppUi.testScores).sort((a, b) => b[1] - a[1]);
            const topCls = sorted[0] ? sorted[0][0] : 'Воин';
            const secondCls = sorted[1] ? sorted[1][0] : 'Бард';
            const data = GET_PP(CUR_LOGIN());
            const firstTime = !data.tests.dndClass;
            data.tests.dndClass = { main: topCls, second: secondCls, date: GET_MSK_PARTS().dateStr };
            SAVE_MY_PP(data);
            if (firstTime) window.PP_ADD_XP(50, `Пройден тест класса: «${topCls}»`);
            window._ppUi.activeTest = null;
            RENDER_LOBBY_HTML();
        } else if (kind === 'align') {
            const q = ALIGN_QUIZ[step];
            const opt = q && q.opts[optIdx];
            if (!opt) return;
            window._ppUi.testScores.l += (opt.l || 0);
            window._ppUi.testScores.g += (opt.g || 0);
            if (step + 1 < ALIGN_QUIZ.length) {
                window._ppUi.testStep = step + 1;
                RENDER_LOBBY_HTML();
                return;
            }
            const alignRes = COMPUTE_ALIGNMENT(window._ppUi.testScores.l, window._ppUi.testScores.g);
            const data = GET_PP(CUR_LOGIN());
            const firstTime = !data.tests.alignment;
            data.tests.alignment = { value: alignRes, date: GET_MSK_PARTS().dateStr };
            SAVE_MY_PP(data);
            if (firstTime) window.PP_ADD_XP(35, `Определено мировоззрение: «${alignRes}»`);
            window._ppUi.activeTest = null;
            RENDER_LOBBY_HTML();
        }
    };

    window.PP_TOGGLE_TEST_BADGES = function() {
        const data = GET_PP(CUR_LOGIN());
        data.tests.showBadges = data.tests.showBadges === false;
        SAVE_MY_PP(data);
        RENDER_LOBBY_HTML();
    };

    // ================================================================
    // 8. ИНТЕРФЕЙС ВКЛАДОК ВНУТРИ «👤 ПРОФИЛЬ»
    // ================================================================
    window.PP_SET_SUBTAB = function(tab) {
        if (!['overview', 'customize', 'gacha', 'tests'].includes(tab)) return;
        window._ppUi.subTab = tab;
        window._ppUi.activeTest = null;
        RENDER_LOBBY_HTML();
    };

    window.PP_SET_CUST_CAT = function(cat) {
        if (!['banner', 'frame', 'chat', 'title'].includes(cat)) return;
        window._ppUi.custCat = cat;
        RENDER_LOBBY_HTML();
    };

    function BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo) {
        const cat = window._ppUi.custCat || 'banner';
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, IS_BYPASS_ADMIN());
        const cats = [
            { id: 'banner', lbl: '🖼️ Баннеры' },
            { id: 'frame',  lbl: '⭕ Рамки аватара' },
            { id: 'chat',   lbl: '💬 Стиль в чате' },
            { id: 'title',  lbl: '🏷️ Титулы' }
        ];
        const items = COSMETICS.filter(c => c.type === cat);

        const customBannerRow = (cat === 'banner') ? `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px dashed var(--ui-accent,#d2b278); border-radius:10px; padding:10px 14px; margin-bottom:12px; text-align:left;">
                <div>
                    <b style="color:var(--ui-accent,#d2b278);">📷 Свой кастомный баннер (открывается на 5 ур. профиля)</b><br>
                    <small style="color:var(--ui-muted,#aaa);">Загрузите любую картинку с компьютера в шапку вашего профиля.</small>
                </div>
                <button class="btn-small ${lim.customBanner ? 'btn-save' : ''}" onclick="PP_UPLOAD_CUSTOM_BANNER()">${lim.customBanner ? '📷 Загрузить баннер' : '🔒 С 5 ур.'}</button>
            </div>` : '';

        const cards = items.map(it => {
            const owned = pp.unlocked.includes(it.id);
            const eq = pp.equipped[it.type] === it.id;
            const rm = RARITY_META[it.rarity];

            let preview = '';
            if (it.type === 'banner') {
                preview = `<div style="height:56px; border-radius:8px; background:${it.css}; border:1px solid ${rm.color};"></div>`;
            } else if (it.type === 'frame') {
                preview = `<div style="display:flex; justify-content:center; padding:6px 0;"><div class="${it.cls}" style="width:52px; height:52px; border-radius:50%; background:var(--ui-panel,#221f1c); display:flex; align-items:center; justify-content:center; font-size:1.4rem;">👤</div></div>`;
            } else if (it.type === 'chat') {
                preview = `<div class="${it.cls}" style="padding:7px 9px; border-radius:8px; font-size:0.78rem;"><b style="color:var(--ui-accent,#d2b278);">${it.badge ? it.badge + ' ' : ''}Вы</b><div style="color:var(--ui-text,#ddd); margin-top:2px;">Готов к походу!</div></div>`;
            } else {
                preview = `<div style="padding:10px; text-align:center; background:var(--ui-panel,#221f1c); border-radius:8px; border:1px solid ${rm.color}; color:${rm.color}; font-weight:700; font-size:0.9rem;">«${ESC(it.name)}»</div>`;
            }

            let actionBtn = '';
            if (eq) {
                actionBtn = `<button class="btn-small" disabled style="width:100%; opacity:0.65;">✅ Надето</button>`;
            } else if (owned) {
                actionBtn = `<button class="btn-small btn-save" style="width:100%;" onclick="PP_EQUIP_COSMETIC('${it.id}')">Надеть</button>`;
            } else {
                const unlockHint = it.unlockLv ? `Ур. ${it.unlockLv} или ` : '';
                actionBtn = `<button class="btn-small" style="width:100%;" onclick="PP_CRAFT_COSMETIC('${it.id}')">✨ Создать (${rm.craftCost} пыли)</button>
                             <small style="color:var(--ui-muted,#888); font-size:0.7rem !important; text-align:center;">${unlockHint}выпадает в Гаче</small>`;
            }

            return `
                <div class="pp-cos-card ${eq ? 'is-equipped' : ''} ${!owned ? 'is-locked' : ''}">
                    ${preview}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
                        <b style="font-size:0.86rem;">${ESC(it.name)}</b>
                        <span style="font-size:0.7rem; color:${rm.color}; background:${rm.bg}; padding:1px 6px; border-radius:8px; font-weight:700;">${rm.label}</span>
                    </div>
                    <div style="margin-top:auto; display:flex; flex-direction:column; gap:3px;">${actionBtn}</div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${cats.map(c => `<button class="btn-small ${cat === c.id ? 'btn-save' : ''}" onclick="PP_SET_CUST_CAT('${c.id}')">${c.lbl}</button>`).join('')}
                </div>
                <span style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:8px; padding:5px 11px; font-size:0.84rem; color:#c084fc;">
                    ✨ Эфирная пыль: <b>${pp.dust || 0}</b>
                </span>
            </div>
            ${customBannerRow}
            <div class="pp-card-grid">${cards}</div>
        `;
    }

    function BUILD_GACHA_TAB_HTML(pp) {
        const msk = GET_MSK_PARTS();
        const drop = window._ppUi.gachaLastDrop;

        const dropBanner = drop ? (() => {
            const rm = RARITY_META[drop.item.rarity];
            const typeLbl = { banner: 'Баннер профиля', frame: 'Рамка аватара', chat: 'Стиль чата', title: 'Титул' }[drop.item.type] || 'Косметика';
            return `
                <div style="background:${rm.bg}; border:2px solid ${rm.color}; border-radius:12px; padding:14px 16px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; text-align:left;">
                    <div>
                        <div style="font-size:0.78rem; color:${rm.color}; font-weight:700; text-transform:uppercase;">${rm.label} • ${typeLbl}</div>
                        <div style="font-size:1.18rem; font-weight:800; color:var(--ui-text,#fff); margin:2px 0;">✨ ${ESC(drop.item.name)}</div>
                        <div style="font-size:0.84rem; color:var(--ui-muted,#ddd);">
                            ${drop.isDup
                                ? `Дубликат превращён в <b style="color:#c084fc;">+${drop.dustGain} ✨ пыли</b> и <b>+${drop.xpGain} XP профиля</b>!`
                                : `Новый предмет добавлен в вашу коллекцию! <b>+${drop.xpGain} XP профиля</b>.`}
                        </div>
                    </div>
                    ${!drop.isDup ? `<button class="btn-save" onclick="PP_EQUIP_COSMETIC('${drop.item.id}')">✨ Надеть сразу</button>` : ''}
                </div>`;
        })() : '';

        const tiersHTML = ['daily', 'weekly', 'monthly'].map(tk => {
            const cfg = GACHA_POOLS[tk];
            const ready = pp.gacha[cfg.field] !== msk[cfg.keyProp];
            const remMs = msk[cfg.remProp];
            const chanceTxt = tk === 'daily' ? 'Обыч. 55% • Редк. 33% • Эпик 10% • Лег. 2%'
                : (tk === 'weekly' ? 'Гарант Редкая+: Редк. 55% • Эпик 35% • Лег. 10%' : 'Гарант Эпическая+: Эпик 60% • Лег. 40%');

            return `
                <div class="pp-gacha-card ${ready ? 'is-ready' : ''}">
                    <div>
                        <div style="font-size:2.1rem; margin-bottom:4px;">${cfg.icon}</div>
                        <div style="font-weight:700; font-size:1.02rem; color:var(--ui-accent,#d2b278);">${cfg.label}</div>
                        <div style="font-size:0.76rem; color:var(--ui-muted,#888); margin-top:3px;">${cfg.resetTxt}</div>
                        <div style="font-size:0.76rem; color:var(--ui-muted,#aaa); margin-top:6px; background:var(--ui-panel,#221f1c); padding:5px 7px; border-radius:6px;">${chanceTxt}</div>
                    </div>
                    <div>
                        ${ready
                            ? `<button class="btn-save" style="width:100%; padding:10px; font-size:0.94rem;" ${window._ppUi.gachaSpinning ? 'disabled' : ''} onclick="PP_ROLL_GACHA('${tk}')">🎁 Открыть бесплатно</button>`
                            : `<div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:8px; font-size:0.82rem; color:var(--ui-muted,#aaa);">
                                   ✅ Получено<br>До обновления: <b data-pp-rem="${tk}" style="color:var(--ui-accent,#e6c88c);">${FORMAT_REMAINING(remMs)}</b>
                               </div>`}
                    </div>
                </div>`;
        }).join('');

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 14px; margin-bottom:14px; text-align:left;">
                <div style="font-size:0.86rem;">
                    🕒 Серверное время: <b id="pp-msk-clock" style="color:var(--ui-accent,#e6c88c);">${msk.clockStr}</b>
                    <small style="color:var(--ui-muted,#888);">(${msk.dateStr} • таймеры привязаны к серверу МСК)</small>
                </div>
                <div style="display:flex; gap:12px; font-size:0.84rem;">
                    <span>✨ Пыль: <b style="color:#c084fc;">${pp.dust || 0}</b></span>
                    <span>🎲 Круток: <b>${pp.gacha.totalRolls || 0}</b></span>
                    <span title="Гарантированная легендарка на 15-й крутке">👑 Гарант Лег.: <b>${pp.gacha.pityLeg || 0}/15</b></span>
                </div>
            </div>

            ${window._ppUi.gachaSpinning ? `<div id="pp-gacha-anim-stage" style="margin-bottom:14px;"></div>` : dropBanner}
            <div class="pp-gacha-grid">${tiersHTML}</div>

            <div style="font-size:0.82rem; color:var(--ui-muted,#888); text-align:left; line-height:1.45;">
                💡 <b>Как работает Гача:</b> все крутки полностью бесплатные и сбрасываются по <b>Московскому времени</b>. Повторная косметика автоматически даёт <b>✨ Эфирную пыль</b> и бонусный <b>XP профиля</b> — за пыль можно открыть любой предмет во вкладке «🎨 Кастомизация».
            </div>
        `;
    }

    function BUILD_TESTS_TAB_HTML(pp) {
        const active = window._ppUi.activeTest;
        if (active === 'class' || active === 'align') {
            const list = (active === 'class') ? CLASS_QUIZ : ALIGN_QUIZ;
            const step = window._ppUi.testStep || 0;
            const q = list[step];
            return `
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:12px; padding:18px; text-align:left; max-width:680px; margin:0 auto;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <b style="color:var(--ui-accent,#d2b278);">${active === 'class' ? '⚔️ Тест: Какой класс D&D тебе подходит?' : '⚖️ Тест: Твоё мировоззрение D&D'}</b>
                        <small style="color:var(--ui-muted,#aaa);">Вопрос ${step + 1} из ${list.length}</small>
                    </div>
                    <div style="font-size:1.05rem; font-weight:600; margin-bottom:14px; line-height:1.4;">${ESC(q.q)}</div>
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${q.opts.map((o, idx) => `
                            <button class="btn-small" style="text-align:left; padding:11px 14px; font-size:0.9rem; line-height:1.35;" onclick="PP_ANSWER_TEST(${idx})">${ESC(o.t)}</button>`).join('')}
                    </div>
                    <div style="margin-top:14px; text-align:right;">
                        <button class="btn-small" onclick="window._ppUi.activeTest=null; RENDER_LOBBY_HTML();">Отменить</button>
                    </div>
                </div>`;
        }

        const clsRes = pp.tests.dndClass;
        const algRes = pp.tests.alignment;

        return `
            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:14px; text-align:left;">
                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:16px; display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
                    <div>
                        <div style="font-size:1.1rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:6px;">⚔️ Какой класс D&D тебе идеален?</div>
                        <p style="font-size:0.86rem; color:var(--ui-muted,#aaa); margin:0 0 10px 0;">6 ролевых ситуаций определят твой главный класс, подходящий мультикласс и дадут значок в профиль (+50 XP за первое прохождение).</p>
                        ${clsRes ? `
                            <div style="background:var(--ui-panel,#221f1c); border:1px solid #6cb878; border-radius:9px; padding:10px 12px;">
                                <div style="font-weight:700; color:#86efac; font-size:1rem;">🧭 Твой класс: ${ESC(clsRes.main)}</div>
                                <div style="font-size:0.82rem; color:var(--ui-accent,#d2b278); margin:3px 0;">Близкий для мультикласса: ${ESC(clsRes.second)}</div>
                                <div style="font-size:0.82rem; color:var(--ui-text,#ddd); line-height:1.4; margin-top:4px;">${ESC(CLASS_DESC[clsRes.main] || '')}</div>
                            </div>` : ''}
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button class="btn-save" style="flex:1;" onclick="PP_START_TEST('class')">${clsRes ? '🔄 Пройти заново' : '▶️ Пройти тест (+50 XP)'}</button>
                        ${clsRes ? `<button class="btn-small" onclick="SET_HUB_MAIN_TAB('play', 'player_chars', 'create')">⚔️ Создать героя</button>` : ''}
                    </div>
                </div>

                <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:12px; padding:16px; display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
                    <div>
                        <div style="font-size:1.1rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:6px;">⚖️ Твоё мировоззрение D&D</div>
                        <p style="font-size:0.86rem; color:var(--ui-muted,#aaa); margin:0 0 10px 0;">5 моральных дилемм определят твоё истинное мировоззрение по шкалам Закон/Хаос и Добро/Зло (+35 XP за первое прохождение).</p>
                        ${algRes ? `
                            <div style="background:var(--ui-panel,#221f1c); border:1px solid var(--ui-accent,#d2b278); border-radius:9px; padding:10px 12px;">
                                <div style="font-weight:700; color:var(--ui-accent,#e6c88c); font-size:1rem;">⚖️ Мировоззрение: ${ESC(algRes.value)}</div>
                                <small style="color:var(--ui-muted,#888);">Пройдено ${ESC(algRes.date || '')}</small>
                            </div>` : ''}
                    </div>
                    <button class="btn-save" onclick="PP_START_TEST('align')">${algRes ? '🔄 Пройти заново' : '▶️ Пройти тест (+35 XP)'}</button>
                </div>
            </div>

            <label style="display:inline-flex; align-items:center; gap:8px; margin-top:14px; cursor:pointer; font-size:0.86rem;">
                <input type="checkbox" ${pp.tests.showBadges !== false ? 'checked' : ''} onchange="PP_TOGGLE_TEST_BADGES()" style="width:auto;">
                <span>Показывать значки результатов тестов в шапке моего профиля для других пользователей</span>
            </label>
        `;
    }

    // ================================================================
    // 9. ДЕКОРИРОВАНИЕ ПРОФИЛЯ, ЧУЖИХ ПРОФИЛЕЙ, ЧАТА И ЛЕНТЫ
    // ================================================================
    function BUILD_BADGES_ROW_HTML(pp, lvInfo) {
        const title = GET_TITLE_NAME(pp);
        const badges = [
            `<span style="background:rgba(14,13,12,0.75); border:1px solid var(--ui-accent,#d2b278); color:var(--ui-accent,#e6c88c); padding:2px 9px; border-radius:12px; font-size:0.78rem; font-weight:700;">⭐ Ур. ${lvInfo.level} • ${ESC(title)}</span>`
        ];
        if (pp.tests.showBadges !== false) {
            if (pp.tests.dndClass?.main) badges.push(`<span style="background:rgba(20,38,26,0.82); border:1px solid #4d7c58; color:#9be5a8; padding:2px 9px; border-radius:12px; font-size:0.76rem;">🧭 По духу: <b>${ESC(pp.tests.dndClass.main)}</b></span>`);
            if (pp.tests.alignment?.value) badges.push(`<span style="background:rgba(30,24,42,0.82); border:1px solid #7c58a8; color:#e9d5ff; padding:2px 9px; border-radius:12px; font-size:0.76rem;">⚖️ ${ESC(pp.tests.alignment.value)}</span>`);
        }
        return badges.join(' ');
    }

    function ENHANCE_MY_PROFILE_SCREEN() {
        const key = CUR_LOGIN();
        if (!key || window._hubMainTab !== 'profile') return;
        const panel = document.querySelector('#lobby-screen .hub-shell > .panel');
        if (!panel) return;

        const pp = GET_PP(key);
        const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, IS_BYPASS_ADMIN());
        const freeGacha = COUNT_FREE_GACHA_READY(key);

        // 1. Украшаем баннер профиля и аватар (если не режим редактирования формы)
        const banner = panel.querySelector('.hub-profile-banner');
        if (banner && !window._hubEditingProfile) {
            banner.style.background = GET_BANNER_STYLE(pp);
            const avEl = banner.querySelector('img, div[style*="border-radius:50%"]');
            if (avEl) avEl.classList.add(GET_FRAME_CLASS(pp));

            const h2 = banner.querySelector('h2');
            if (h2 && !banner.querySelector('[data-pp-xp-box]')) {
                const xpBox = document.createElement('div');
                xpBox.setAttribute('data-pp-xp-box', '1');
                xpBox.style.cssText = 'margin-top:8px;';
                xpBox.innerHTML = `
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:7px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>
                    <div style="max-width:420px;">
                        <div style="display:flex; justify-content:space-between; font-size:0.74rem; color:#d5cfc5; margin-bottom:3px;">
                            <span>Прогресс профиля (Ур. ${lvInfo.level})</span>
                            <span>${lvInfo.xp} / ${lvInfo.nextCeil} XP • ✨ ${pp.dust || 0} пыли</span>
                        </div>
                        <div style="height:6px; background:rgba(0,0,0,0.55); border-radius:4px; overflow:hidden; border:1px solid rgba(255,255,255,0.16);">
                            <div style="width:${lvInfo.pct}%; height:100%; background:linear-gradient(90deg, #c8a66a, #fde047); transition:width 0.3s;"></div>
                        </div>
                    </div>`;
                h2.parentElement.after(xpBox);
            }
        }

        // 2. Вставляем подвкладки Профиля 2.0 (Обзор / Кастомизация / Гача / Тесты) сразу под баннером
        if (banner && !panel.querySelector('[data-pp-subtabs]')) {
            const st = window._ppUi.subTab || 'overview';
            const gBadge = freeGacha > 0 ? ` <span style="background:#4d7c58; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.7rem; margin-left:3px;">${freeGacha}</span>` : '';
            const mkBtn = (id, lbl) => `<button data-custom-bg="1" class="pp-subtab-btn ${st === id ? 'is-active' : ''}" onclick="PP_SET_SUBTAB('${id}')">${lbl}</button>`;

            const subBar = document.createElement('div');
            subBar.className = 'pp-subtabs';
            subBar.setAttribute('data-pp-subtabs', '1');
            subBar.innerHTML = `
                ${mkBtn('overview', '👤 Обзор и Герои')}
                ${mkBtn('customize', '🎨 Кастомизация')}
                ${mkBtn('gacha', `🎁 Гача (МСК)${gBadge}`)}
                ${mkBtn('tests', '🧭 Тесты D&D')}
            `;
            banner.after(subBar);

            // Если выбрана не вкладка Обзор — скрываем стандартный контент ниже и рисуем выбранную вкладку
            if (st !== 'overview') {
                let sib = subBar.nextElementSibling;
                while (sib) { sib.style.display = 'none'; sib = sib.nextElementSibling; }
                const body = document.createElement('div');
                body.setAttribute('data-pp-tab-body', '1');
                if (st === 'customize') body.innerHTML = BUILD_CUSTOMIZE_TAB_HTML(pp, lvInfo);
                else if (st === 'gacha') body.innerHTML = BUILD_GACHA_TAB_HTML(pp);
                else if (st === 'tests') body.innerHTML = BUILD_TESTS_TAB_HTML(pp);
                subBar.after(body);
            } else {
                // Во вкладке «Обзор» добавляем аккуратную полоску текущих лимитов аккаунта
                const u = CUR_USER();
                const cs = (typeof GC === 'function') ? GC() : [];
                const myH = cs.filter(c => typeof IS_MY_HERO === 'function' && IS_MY_HERO(c, u)).length;
                const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
                const myR = rooms.filter(r => (typeof GET_ROOM_META === 'function') && GET_ROOM_META(r.code).ownerLogin === key).length;
                const myT = ((typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES() : []).filter(t => SAFE_KEY(t.authorLogin) === key).length;

                const limStrip = document.createElement('div');
                limStrip.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 12px; margin-bottom:14px; font-size:0.82rem; color:var(--ui-muted,#aaa);';
                limStrip.innerHTML = `
                    <span>📊 <b>Лимиты уровня ${lvInfo.level}:</b>
                        Герои <b>${myH}/${lim.isUnlimited ? '∞' : lim.heroes}</b> •
                        Комнаты ГМ <b>${myR}/${lim.isUnlimited ? '∞' : lim.rooms}</b> •
                        Шаблоны <b>${myT}/${lim.isUnlimited ? '∞' : lim.templates}</b>
                    </span>
                    <small style="color:var(--ui-accent,#d2b278);">Повышайте уровень профиля, чтобы открывать новые слоты и косметику!</small>`;
                subBar.after(limStrip);
            }
        }
    }

    // Бейдж доступной бесплатной крутки Гачи на кнопке «👤 Профиль» в шапке Хаба + рамка мини-аватара
    function DECORATE_HUB_NAV() {
        const key = CUR_LOGIN();
        if (!key) return;
        const nav = document.querySelector('.hub-nav-bar');
        if (!nav) return;
        const pp = GET_PP(key);

        const miniAv = nav.querySelector('img, span[style*="border-radius:50%"]');
        if (miniAv) miniAv.classList.add(GET_FRAME_CLASS(pp));

        const profTab = Array.from(nav.querySelectorAll('.hub-tab-btn')).find(b => b.textContent.includes('Профиль'));
        const ready = COUNT_FREE_GACHA_READY(key);
        if (profTab && ready > 0 && !profTab.querySelector('[data-pp-nav-dot]')) {
            profTab.insertAdjacentHTML('beforeend', `<span data-pp-nav-dot="1" title="Есть бесплатная крутка в Гаче!" style="display:inline-block; width:8px; height:8px; border-radius:50%; background:#4ade80; margin-left:5px; vertical-align:middle;"></span>`);
        }
    }

    // Стилизация сообщений в Общем чате Таверны и постов в Ленте (рамки, стили чата, уровни)
    function DECORATE_CHAT_AND_FEED() {
        // 1. Общий чат Таверны
        document.querySelectorAll('#hub-chat-messages .hub-chat-msg').forEach(msgEl => {
            const av = msgEl.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const chStyle = GET_CHAT_STYLE(pp);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);

            Array.from(msgEl.classList).forEach(cl => { if (cl.startsWith('pp-ch-')) msgEl.classList.remove(cl); });
            if (chStyle.cls && chStyle.cls !== 'pp-ch-default') msgEl.classList.add(chStyle.cls);
            if (av) {
                Array.from(av.classList).forEach(cl => { if (cl.startsWith('pp-fr-')) av.classList.remove(cl); });
                av.classList.add(GET_FRAME_CLASS(pp));
            }

            const nameB = msgEl.querySelector('b');
            if (nameB && !msgEl.querySelector('[data-pp-chat-lv]')) {
                if (chStyle.badge && !nameB.textContent.startsWith(chStyle.badge)) {
                    nameB.textContent = `${chStyle.badge} ${nameB.textContent}`;
                }
                nameB.insertAdjacentHTML('afterend', `<span data-pp-chat-lv="1" title="${ESC(GET_TITLE_NAME(pp))}" style="font-size:0.68rem; color:var(--ui-accent,#d2b278); background:rgba(0,0,0,0.35); border:1px solid rgba(210,178,120,0.35); border-radius:6px; padding:0 4px; margin-left:4px;">Ур.${lvInfo.level}</span>`);
            }
        });

        // 2. Посты в Ленте
        document.querySelectorAll('#hub-feed-stream .hub-feed-card').forEach(card => {
            const av = card.querySelector('.hub-avatar-sm');
            const m = (av?.getAttribute('onclick') || '').match(/'([^']+)'/);
            if (!m) return;
            const lk = SAFE_KEY(m[1]);
            const pp = GET_PP(lk);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            if (av) av.classList.add(GET_FRAME_CLASS(pp));
            const nameB = card.querySelector('b');
            if (nameB && !card.querySelector('[data-pp-feed-lv]')) {
                nameB.insertAdjacentHTML('afterend', `<span data-pp-feed-lv="1" style="font-size:0.7rem; color:var(--ui-accent,#d2b278); margin-left:5px;">• Ур.${lvInfo.level} ${ESC(GET_TITLE_NAME(pp))}</span>`);
            }
        });
    }

    let chatObs = null;
    function ATTACH_HOME_OBSERVERS() {
        if (chatObs) { chatObs.disconnect(); chatObs = null; }
        const targets = [document.getElementById('hub-chat-messages'), document.getElementById('hub-feed-stream')].filter(Boolean);
        if (!targets.length) return;
        chatObs = new MutationObserver(() => DECORATE_CHAT_AND_FEED());
        targets.forEach(t => chatObs.observe(t, { childList: true }));
        DECORATE_CHAT_AND_FEED();
    }

    function UPDATE_MSK_TIMERS_IN_DOM() {
        const msk = GET_MSK_PARTS();
        const clk = document.getElementById('pp-msk-clock');
        if (clk) clk.textContent = msk.clockStr;
        ['daily', 'weekly', 'monthly'].forEach(tk => {
            const el = document.querySelector(`[data-pp-rem="${tk}"]`);
            if (el) el.textContent = FORMAT_REMAINING(msk[GACHA_POOLS[tk].remProp]);
        });
    }

    function APPLY_DYNAMIC_DECORATIONS() {
        ENSURE_PP_CSS();
        if (typeof GET_SESSION === 'function' && GET_SESSION()) return;
        if (!CUR_USER()) return;
        DECORATE_HUB_NAV();
        if (window._hubMainTab === 'home') {
            DECORATE_CHAT_AND_FEED();
        } else if (window._hubMainTab === 'profile' && !window._hubEditingProfile && !window._ppUi.gachaSpinning && !window._ppUi.activeTest) {
            if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
        }
    }

    // ================================================================
    // 10. БАЛАНСНЫЕ ЛИМИТЫ (ПЕРСОНАЖИ / КОМНАТЫ / ШАБЛОНЫ)
    // ================================================================
    function CHECK_HERO_LIMIT_BEFORE_CREATE() {
        if (IS_BYPASS_ADMIN()) return true;
        const u = CUR_USER(), key = CUR_LOGIN();
        if (!u || !key) return true;
        const pp = GET_PP(key);
        const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const myHeroes = (typeof GC === 'function' ? GC() : []).filter(c => typeof IS_MY_HERO === 'function' && IS_MY_HERO(c, u));
        if (myHeroes.length >= lim.heroes) {
            showMessage('🔒 Достигнут лимит персонажей', `На <b>${lvInfo.level}-м уровне профиля</b> доступно до <b>${lim.heroes} личных героев</b> (сейчас: ${myHeroes.length}).<br><br>Удалите лишнего персонажа или повысьте уровень профиля, чтобы открыть дополнительные слоты!`);
            return false;
        }
        return true;
    }

    function CHECK_ROOM_LIMIT_BEFORE_CREATE() {
        if (IS_BYPASS_ADMIN()) return true;
        const key = CUR_LOGIN();
        if (!key) return true;
        const pp = GET_PP(key);
        const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const myRooms = rooms.filter(r => (typeof GET_ROOM_META === 'function') && GET_ROOM_META(r.code).ownerLogin === key);
        if (myRooms.length >= lim.rooms) {
            showMessage('🔒 Достигнут лимит комнат ГМ', `На <b>${lvInfo.level}-м уровне профиля</b> можно держать до <b>${lim.rooms} собственных комнат</b> (сейчас: ${myRooms.length}).<br><br>Повысьте уровень профиля (на 3, 5, 8 и 10 ур. открываются новые слоты) или удалите завершённую кампанию.`);
            return false;
        }
        return true;
    }

    function CHECK_TPL_LIMIT_BEFORE_SHARE() {
        if (IS_BYPASS_ADMIN()) return true;
        const key = CUR_LOGIN();
        if (!key) return true;
        const pp = GET_PP(key);
        const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
        const lim = GET_ACCOUNT_LIMITS(lvInfo.level, false);
        const myTpls = ((typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES() : []).filter(t => SAFE_KEY(t.authorLogin) === key);
        if (myTpls.length >= lim.templates) {
            showMessage('🔒 Лимит опубликованных шаблонов', `На <b>${lvInfo.level}-м уровне профиля</b> можно опубликовать до <b>${lim.templates} шаблонов</b>. Удалите старый или поднимите уровень профиля!`);
            return false;
        }
        return true;
    }

    // ================================================================
    // 11. ХУКИ В ПРИЛОЖЕНИЕ (ЛОББИ, ЧУЖИЕ ПРОФИЛИ, ЛИЧКА, XP И ЛИМИТЫ)
    // ================================================================
    const _ORIG_LOBBY_PP = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_PP === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            ENSURE_PP_CSS();
            _ORIG_LOBBY_PP();
            if (!CUR_USER()) return;
            DECORATE_HUB_NAV();
            if (window._hubMainTab === 'profile') ENHANCE_MY_PROFILE_SCREEN();
            else if (window._hubMainTab === 'home') ATTACH_HOME_OBSERVERS();
        };
    }

    // Публичная карточка чужого профиля (по клику из Таверны/Онлайна/Ленты)
    const _ORIG_PUB_PROF_PP = window.OPEN_PUBLIC_USER_PROFILE;
    if (typeof _ORIG_PUB_PROF_PP === 'function') {
        window.OPEN_PUBLIC_USER_PROFILE = function(loginKey) {
            ENSURE_PP_CSS();
            _ORIG_PUB_PROF_PP(loginKey);
            const key = SAFE_KEY(loginKey);
            const cont = document.getElementById('hub-public-profile-content');
            if (!key || !cont) return;
            const pp = GET_PP(key);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);

            const hdr = cont.firstElementChild;
            if (hdr) {
                hdr.style.background = GET_BANNER_STYLE(pp);
                hdr.style.padding = '14px';
                hdr.style.borderRadius = '10px';
                const av = hdr.querySelector('img, div[style*="border-radius:50%"]');
                if (av) av.classList.add(GET_FRAME_CLASS(pp));
                const infoDiv = hdr.children[1];
                if (infoDiv) {
                    infoDiv.insertAdjacentHTML('beforeend', `<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:7px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>`);
                }
            }
        };
    }

    // Боковая карточка профиля в окне Лички пользователей
    const _ORIG_DM_RENDER_PP = window.RENDER_USER_DM_MODAL;
    if (typeof _ORIG_DM_RENDER_PP === 'function') {
        window.RENDER_USER_DM_MODAL = function() {
            ENSURE_PP_CSS();
            _ORIG_DM_RENDER_PP();
            const peer = window._hubDmActivePeer;
            const profCol = document.querySelector('#hub-user-dm-content .hub-dm-prof-col');
            if (!peer || !profCol) return;
            const pp = GET_PP(peer);
            const lvInfo = CALC_PROFILE_LEVEL(pp.xp);
            const topCard = profCol.children[1];
            if (topCard) {
                topCard.style.background = GET_BANNER_STYLE(pp);
                topCard.style.padding = '12px 8px';
                topCard.style.borderRadius = '9px';
                const av = topCard.querySelector('img, div[style*="border-radius:50%"]');
                if (av) av.classList.add(GET_FRAME_CLASS(pp));
                topCard.insertAdjacentHTML('beforeend', `<div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:center; margin-top:4px;">${BUILD_BADGES_ROW_HTML(pp, lvInfo)}</div>`);
            }
        };
    }

    // Хуки начисления XP за активность
    const _ORIG_HUB_CHAT_PP = window.HUB_SEND_CHAT_MSG;
    if (typeof _ORIG_HUB_CHAT_PP === 'function') {
        window.HUB_SEND_CHAT_MSG = function() {
            const hadTxt = !!(document.getElementById('hub-global-chat-inp')?.value || '').trim();
            _ORIG_HUB_CHAT_PP();
            if (hadTxt) window.PP_ADD_XP(5, '', 'chatCnt', 5);
        };
    }
    const _ORIG_HUB_POST_PP = window.HUB_PUBLISH_FEED_POST;
    if (typeof _ORIG_HUB_POST_PP === 'function') {
        window.HUB_PUBLISH_FEED_POST = function() {
            const hadContent = !!((document.getElementById('hub-feed-post-inp')?.value || '').trim() || (window._hubFeedDraftImgs && window._hubFeedDraftImgs.length));
            _ORIG_HUB_POST_PP();
            if (hadContent) window.PP_ADD_XP(25, 'Публикация поста в Ленте', 'postCnt', 2);
        };
    }
    const _ORIG_HUB_CMT_PP = window.HUB_ADD_FEED_COMMENT;
    if (typeof _ORIG_HUB_CMT_PP === 'function') {
        window.HUB_ADD_FEED_COMMENT = function(postId) {
            const hadTxt = !!(document.getElementById(`hub-fp-cmt-${postId}`)?.value || '').trim();
            _ORIG_HUB_CMT_PP(postId);
            if (hadTxt) window.PP_ADD_XP(5, '', 'reactCnt', 4);
        };
    }
    const _ORIG_LVLUP_CONF_PP = window.CONFIRM_HERO_LEVEL_UP;
    if (typeof _ORIG_LVLUP_CONF_PP === 'function') {
        window.CONFIRM_HERO_LEVEL_UP = function(mode) {
            _ORIG_LVLUP_CONF_PP(mode);
            window.PP_ADD_XP(30, 'Повышение уровня героя в кампании');
        };
    }

    // Хуки балансных лимитов + XP на создание героев, комнат и шаблонов
    ['PLAYER_CREATE_AND_FILL_NOW_IN_LOBBY', 'PLAYER_CREATE_MANUAL_HERO', 'PLAYER_CREATE_AUTO_HERO', 'PLAYER_CREATE_FROM_TEMPLATE', 'PLAYER_USE_SHARED_USER_TEMPLATE'].forEach(fnName => {
        const orig = window[fnName];
        if (typeof orig !== 'function') return;
        window[fnName] = function() {
            if (!CHECK_HERO_LIMIT_BEFORE_CREATE()) return;
            const before = (typeof GC === 'function') ? GC().length : 0;
            const res = orig.apply(this, arguments);
            const after = (typeof GC === 'function') ? GC().length : 0;
            if (after > before) window.PP_ADD_XP(20, 'Создан новый персонаж');
            return res;
        };
    });

    const _ORIG_CREATE_ROOM_PP = window.CREATE_NEW_ROOM_AS_GM;
    if (typeof _ORIG_CREATE_ROOM_PP === 'function') {
        window.CREATE_NEW_ROOM_AS_GM = function() {
            if (!CHECK_ROOM_LIMIT_BEFORE_CREATE()) return;
            const before = (typeof GET_ROOMS === 'function') ? GET_ROOMS().length : 0;
            const res = _ORIG_CREATE_ROOM_PP.apply(this, arguments);
            const after = (typeof GET_ROOMS === 'function') ? GET_ROOMS().length : 0;
            if (after > before) window.PP_ADD_XP(30, 'Создана новая кампания');
            return res;
        };
    }

    const _ORIG_SHARE_TPL_PP = window.CONFIRM_SHARE_CHAR_TEMPLATE;
    if (typeof _ORIG_SHARE_TPL_PP === 'function') {
        window.CONFIRM_SHARE_CHAR_TEMPLATE = function(charIdx) {
            if (!CHECK_TPL_LIMIT_BEFORE_SHARE()) return;
            const before = (typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES().length : 0;
            const res = _ORIG_SHARE_TPL_PP(charIdx);
            const after = (typeof GET_SHARED_TEMPLATES === 'function') ? GET_SHARED_TEMPLATES().length : 0;
            if (after > before) window.PP_ADD_XP(40, 'Опубликован шаблон персонажа');
            return res;
        };
    }

    const _ORIG_END_SESS_PP = window.END_SESSION_RECORD;
    if (typeof _ORIG_END_SESS_PP === 'function') {
        window.END_SESSION_RECORD = function() {
            const r = _ORIG_END_SESS_PP.apply(this, arguments);
            window.PP_ADD_XP(60, 'Завершена игровая сессия');
            return r;
        };
    }

    // Старт синхронизации и живого таймера МСК
    SYNC_SERVER_TIME();
    SYNC_PP_CLOUD();
    if (mskCountdownTimer) clearInterval(mskCountdownTimer);
    mskCountdownTimer = setInterval(UPDATE_MSK_TIMERS_IN_DOM, 1000);

    if (CUR_USER() && !(typeof GET_SESSION === 'function' && GET_SESSION())) {
        if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
    }
})();
