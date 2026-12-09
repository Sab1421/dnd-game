// ================================================================
// 📡 ВНЕШНИЕ УВЕДОМЛЕНИЯ С САЙТА (external_notifications.js)
// Доставляют оповещения, даже когда браузер/вкладка полностью закрыты!
// Игрок сам выбирает удобный канал (или несколько сразу):
//   1. 📱 ntfy (бесплатные пуши на Android/iOS/ПК — работает СРАЗУ без сервера)
//   2. 💬 Discord Webhook (в личный сервер Discord — работает СРАЗУ без сервера)
//   3. 🔔 Настоящий Web Push (PWA, пуши прямо от сайта — через Cloudflare Worker)
//   4. 🤖 Telegram-бот (сообщения в ЛС ТГ — через тот же Cloudflare Worker)
// + Кнопка для ГМ «📣 Созвать партию за стол»
// + Встроенный генератор VAPID-ключей для Админа (без консоли и npm!)
// ================================================================
(function INIT_EXTERNAL_NOTIFICATIONS_V1() {
    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
    const LS_MY_EXT_KEY = 'dnd_ext_notif_my_v1';
    const LS_RELAY_KEY = 'dnd_ext_notif_relay_v1';

    const ESC = s => String(s || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

    const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };
    const IS_ADM = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    function DEFAULT_USER_CHANNELS() {
        return {
            enabled: true,
            onlyWhenOffline: true,
            tzOffsetMin: -new Date().getTimezoneOffset(), // напр. +180 для МСК
            quietHours: { enabled: false, start: '23:00', end: '08:00' },
            events: {
                dm: true,
                invites: true,
                forum: true,
                session: true
            },
            ntfy: {
                enabled: false,
                server: 'https://ntfy.sh',
                topic: ''
            },
            discord: {
                enabled: false,
                webhookUrl: ''
            },
            telegram: {
                enabled: false,
                chatId: ''
            },
            webPush: {
                enabled: false,
                endpoint: '',
                updatedAt: 0
            }
        };
    }

    function MERGE_CHANNELS(raw) {
        const d = DEFAULT_USER_CHANNELS();
        if (!raw || typeof raw !== 'object') return d;
        return {
            enabled: raw.enabled !== false,
            onlyWhenOffline: raw.onlyWhenOffline !== false,
            tzOffsetMin: typeof raw.tzOffsetMin === 'number' ? raw.tzOffsetMin : d.tzOffsetMin,
            quietHours: Object.assign({}, d.quietHours, raw.quietHours || {}),
            events: Object.assign({}, d.events, raw.events || {}),
            ntfy: Object.assign({}, d.ntfy, raw.ntfy || {}),
            discord: Object.assign({}, d.discord, raw.discord || {}),
            telegram: Object.assign({}, d.telegram, raw.telegram || {}),
            webPush: Object.assign({}, d.webPush, raw.webPush || {})
        };
    }

    window._extNotifMy = DEFAULT_USER_CHANNELS();
    window._extNotifRelay = { workerUrl: '', vapidPublicKey: '', tgBotUsername: '' };
    window._extNotifUsersCache = {}; // { [login]: channelConfig }
    window._extNotifUi = {
        activeInNotifModal: false,
        showAdminRelay: false,
        generatedVapidPair: null,
        relayTestStatus: ''
    };
    window._extPwaInstallPrompt = null;

    let swRegistration = null;
    let relayBound = false;
    let myChanBoundLogin = '';

    // ================================================================
    // 1. PWA: РЕГИСТРАЦИЯ SERVICE WORKER И КНОПКА УСТАНОВКИ ПРИЛОЖЕНИЯ
    // ================================================================
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        window._extPwaInstallPrompt = e;
        if (document.getElementById('site-notif-modal')?.classList.contains('active')) {
            RENDER_EXT_IF_OPEN();
        }
    });

    function REGISTER_SW_SAFE() {
        if (!('serviceWorker' in navigator)) return;
        if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
        navigator.serviceWorker.register('./sw.js', { scope: './' })
            .then((reg) => {
                swRegistration = reg;
                SYNC_LOGIN_TO_SW();
            })
            .catch(() => {});

        navigator.serviceWorker.addEventListener('message', (event) => {
            const msg = event.data || {};
            if (msg.type === 'OPEN_FROM_PUSH' && typeof window.OPEN_SITE_NOTIFICATIONS_MODAL === 'function') {
                window.OPEN_SITE_NOTIFICATIONS_MODAL();
            }
        });
    }

    function SYNC_LOGIN_TO_SW() {
        const login = CUR_LOGIN();
        if (!login || !navigator.serviceWorker) return;
        const post = (worker) => {
            try { if (worker) worker.postMessage({ type: 'SET_USER_LOGIN', login }); } catch (e) {}
        };
        if (navigator.serviceWorker.controller) post(navigator.serviceWorker.controller);
        if (swRegistration && swRegistration.active) post(swRegistration.active);
    }

    window.EXT_INSTALL_PWA = async function() {
        const p = window._extPwaInstallPrompt;
        if (!p) {
            showMessage(
                '📱 Установка на экран',
                'На <b>iPhone / iPad (Safari)</b>: нажмите кнопку <b>«Поделиться»</b> → <b>«На экран „Домой“»</b>.<br><br>На <b>Android / ПК (Chrome, Edge)</b>: нажмите значок установки в адресной строке браузера.'
            );
            return;
        }
        p.prompt();
        await p.userChoice.catch(() => {});
        window._extPwaInstallPrompt = null;
        RENDER_EXT_IF_OPEN();
    };

    // ================================================================
    // 2. СИНХРОНИЗАЦИЯ НАСТРОЕК КАНАЛОВ И RELAY-КОНФИГА (FIREBASE)
    // ================================================================
    function LOAD_LOCAL_CACHES() {
        try {
            const rawMy = localStorage.getItem(LS_MY_EXT_KEY);
            if (rawMy) window._extNotifMy = MERGE_CHANNELS(JSON.parse(rawMy));
            const rawRel = localStorage.getItem(LS_RELAY_KEY);
            if (rawRel) window._extNotifRelay = Object.assign({ workerUrl: '', vapidPublicKey: '', tgBotUsername: '' }, JSON.parse(rawRel));
        } catch (e) {}
    }

    function SAVE_MY_CHANNELS(nextCfg) {
        const login = CUR_LOGIN();
        window._extNotifMy = MERGE_CHANNELS(nextCfg);
        window._extNotifMy.tzOffsetMin = -new Date().getTimezoneOffset();
        try { localStorage.setItem(LS_MY_EXT_KEY, JSON.stringify(window._extNotifMy)); } catch (e) {}
        if (!login) return;
        window._extNotifUsersCache[login] = window._extNotifMy;
        SYNC_LOGIN_TO_SW();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/user_push_channels/${login}`).set(window._extNotifMy).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_push_channels/${encodeURIComponent(login)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(window._extNotifMy)
            }).catch(() => {});
        }
    }

    function SAVE_RELAY_CONFIG(cfg) {
        if (!IS_ADM()) return;
        window._extNotifRelay = {
            workerUrl: String(cfg.workerUrl || '').trim().replace(/\/+$/, ''),
            vapidPublicKey: String(cfg.vapidPublicKey || '').trim(),
            tgBotUsername: String(cfg.tgBotUsername || '').trim().replace(/^@/, '')
        };
        try { localStorage.setItem(LS_RELAY_KEY, JSON.stringify(window._extNotifRelay)); } catch (e) {}
        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref('campaign_v2/site_config/push_relay').set(window._extNotifRelay).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/site_config/push_relay.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(window._extNotifRelay)
            }).catch(() => {});
        }
    }

    function SYNC_CLOUD_CONFIGS() {
        // 1. Общий relay-конфиг сайта (workerUrl + vapidPublicKey + tgBotUsername)
        if (!relayBound) {
            fetch(`${FB_ROOT}/site_config/push_relay.json`)
                .then(r => r.ok ? r.json() : null)
                .then(val => {
                    if (val && typeof val === 'object') {
                        window._extNotifRelay = Object.assign({ workerUrl: '', vapidPublicKey: '', tgBotUsername: '' }, val);
                        try { localStorage.setItem(LS_RELAY_KEY, JSON.stringify(window._extNotifRelay)); } catch (e) {}
                        RENDER_EXT_IF_OPEN();
                    }
                }).catch(() => {});

            const bindRel = () => {
                if (relayBound) return true;
                if (window.firebase && firebase.apps && firebase.apps.length) {
                    relayBound = true;
                    firebase.database().ref('campaign_v2/site_config/push_relay').on('value', snap => {
                        const val = snap.val();
                        if (val && typeof val === 'object') {
                            window._extNotifRelay = Object.assign({ workerUrl: '', vapidPublicKey: '', tgBotUsername: '' }, val);
                            try { localStorage.setItem(LS_RELAY_KEY, JSON.stringify(window._extNotifRelay)); } catch (e) {}
                            RENDER_EXT_IF_OPEN();
                        }
                    });
                    return true;
                }
                return false;
            };
            if (!bindRel()) {
                const t = setInterval(() => { if (bindRel()) clearInterval(t); }, 700);
                setTimeout(() => clearInterval(t), 20000);
            }
        }

        // 2. Мои персональные каналы
        const login = CUR_LOGIN();
        if (!login || login === myChanBoundLogin) return;
        myChanBoundLogin = login;
        SYNC_LOGIN_TO_SW();

        fetch(`${FB_ROOT}/user_push_channels/${encodeURIComponent(login)}.json`)
            .then(r => r.ok ? r.json() : null)
            .then(val => {
                if (CUR_LOGIN() !== login) return;
                if (val && typeof val === 'object') {
                    window._extNotifMy = MERGE_CHANNELS(val);
                    window._extNotifUsersCache[login] = window._extNotifMy;
                    try { localStorage.setItem(LS_MY_EXT_KEY, JSON.stringify(window._extNotifMy)); } catch (e) {}
                    RENDER_EXT_IF_OPEN();
                }
            }).catch(() => {});
    }

    async function FETCH_TARGET_CHANNELS(targetLogin) {
        const key = SAFE_KEY(targetLogin);
        if (!key) return null;
        if (key === CUR_LOGIN()) return window._extNotifMy;
        const cached = window._extNotifUsersCache[key];
        if (cached && cached._fetchedAt && (Date.now() - cached._fetchedAt < 25000)) {
            return cached;
        }
        try {
            const r = await fetch(`${FB_ROOT}/user_push_channels/${encodeURIComponent(key)}.json`);
            if (!r.ok) return null;
            const val = await r.json();
            if (!val || typeof val !== 'object') return null;
            const merged = MERGE_CHANNELS(val);
            merged._fetchedAt = Date.now();
            window._extNotifUsersCache[key] = merged;
            return merged;
        } catch (e) {
            return null;
        }
    }

    // ================================================================
    // 3. ЯДРО ДОСТАВКИ ВНЕШНИХ УВЕДОМЛЕНИЙ (NTFY + DISCORD + TG + WEBPUSH)
    // ================================================================
    function IS_TARGET_CURRENTLY_ONLINE(targetLogin) {
        const key = SAFE_KEY(targetLogin);
        if (!key) return false;
        const now = Date.now();
        return Object.values(window._hubOnlineUsers || {}).some(u => {
            if (!u || SAFE_KEY(u.login) !== key) return false;
            if (!u.ts) return true;
            return (now - Number(u.ts)) < 95000;
        });
    }

    function IS_TARGET_IN_QUIET_HOURS(cfg) {
        const qh = cfg && cfg.quietHours;
        if (!qh || !qh.enabled) return false;
        const tzMin = typeof cfg.tzOffsetMin === 'number' ? cfg.tzOffsetMin : 180;
        const targetNow = new Date(Date.now() + tzMin * 60000);
        const curMin = targetNow.getUTCHours() * 60 + targetNow.getUTCMinutes();
        const parseHM = str => {
            const m = String(str || '00:00').match(/^(\d{1,2}):(\d{2})$/);
            return m ? (parseInt(m[1], 10) * 60 + parseInt(m[2], 10)) : 0;
        };
        const s = parseHM(qh.start), e = parseHM(qh.end);
        if (s === e) return false;
        return s < e ? (curMin >= s && curMin < e) : (curMin >= s || curMin < e);
    }

    function GET_SITE_BASE_URL() {
        try { return location.origin + location.pathname; } catch (e) { return 'https://sab1421.github.io/dnd-game/'; }
    }

    window.DISPATCH_EXTERNAL_NOTIFICATION = async function(targetLogin, opts = {}) {
        const key = SAFE_KEY(targetLogin);
        if (!key) return { sent: 0, results: [] };
        const force = !!opts.force;
        const evCat = opts.cat || 'dm'; // 'dm' | 'invites' | 'forum' | 'session'

        const cfg = await FETCH_TARGET_CHANNELS(key);
        if (!cfg || !cfg.enabled) return { sent: 0, skipped: 'disabled', results: [] };
        if (!force && cfg.events && cfg.events[evCat] === false) return { sent: 0, skipped: 'cat_off', results: [] };
        if (!force && cfg.onlyWhenOffline && IS_TARGET_CURRENTLY_ONLINE(key)) {
            return { sent: 0, skipped: 'user_online', results: [] };
        }
        if (!force && IS_TARGET_IN_QUIET_HOURS(cfg)) {
            return { sent: 0, skipped: 'quiet_hours', results: [] };
        }

        const title = String(opts.title || '🔔 DnD Таверна').slice(0, 120);
        const body = String(opts.body || 'Новое событие на сайте').slice(0, 400);
        const clickUrl = opts.url || GET_SITE_BASE_URL();
        const relay = window._extNotifRelay || {};
        const jobs = [];
        const results = [];

        // 1. ntfy.sh (Zero-backend, JSON POST — поддерживает кириллицу и эмодзи!)
        if (cfg.ntfy && cfg.ntfy.enabled && cfg.ntfy.topic) {
            const srv = String(cfg.ntfy.server || 'https://ntfy.sh').trim().replace(/\/+$/, '');
            const topic = String(cfg.ntfy.topic).trim().replace(/[^a-zA-Z0-9_-]/g, '');
            if (topic) {
                jobs.push(
                    fetch(srv, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            topic,
                            title,
                            message: body,
                            click: clickUrl,
                            tags: [evCat === 'session' ? 'crossed_swords' : (evCat === 'dm' ? 'envelope' : 'game_die')]
                        })
                    }).then(r => { results.push({ ch: 'ntfy', ok: r.ok }); })
                      .catch(() => { results.push({ ch: 'ntfy', ok: false }); })
                );
            }
        }

        // 2. Discord Webhook (Zero-backend, прямой POST с красивым Embed)
        if (cfg.discord && cfg.discord.enabled && /^https:\/\/(?:discord\.com|discordapp\.com)\/api\/webhooks\//i.test(cfg.discord.webhookUrl || '')) {
            const colorMap = { dm: 0xd2b278, invites: 0x6cb878, forum: 0xc084fc, session: 0xef4444 };
            jobs.push(
                fetch(cfg.discord.webhookUrl.trim(), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        username: 'DnD Таверна',
                        embeds: [{
                            title,
                            description: `${body}\n\n[⚔️ Открыть сайт](${clickUrl})`,
                            color: colorMap[evCat] || 0xd2b278,
                            timestamp: new Date().toISOString()
                        }]
                    })
                }).then(r => { results.push({ ch: 'discord', ok: r.ok }); })
                  .catch(() => { results.push({ ch: 'discord', ok: false }); })
            );
        }

        // 3. Telegram-бот (через Cloudflare Worker ретранслятор)
        if (cfg.telegram && cfg.telegram.enabled && cfg.telegram.chatId && relay.workerUrl) {
            jobs.push(
                fetch(`${relay.workerUrl}/telegram`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        chatId: String(cfg.telegram.chatId).trim(),
                        title,
                        body,
                        url: clickUrl
                    })
                }).then(r => r.json().catch(() => ({ ok: r.ok })))
                  .then(j => { results.push({ ch: 'telegram', ok: !!(j && j.ok) }); })
                  .catch(() => { results.push({ ch: 'telegram', ok: false }); })
            );
        }

        // 4. Настоящий Web Push (PWA) — пишем свежий текст в Firebase и дёргаем VAPID-пинг через Worker
        if (cfg.webPush && cfg.webPush.enabled && cfg.webPush.endpoint && relay.workerUrl) {
            jobs.push((async () => {
                try {
                    const latestPayload = { title, body, url: clickUrl, tag: `dnd_${evCat}`, ts: Date.now() };
                    await fetch(`${FB_ROOT}/user_push_latest/${encodeURIComponent(key)}.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(latestPayload)
                    }).catch(() => {});

                    const r = await fetch(`${relay.workerUrl}/webpush`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ endpoint: cfg.webPush.endpoint })
                    });
                    const j = await r.json().catch(() => ({ ok: r.ok }));
                    results.push({ ch: 'webPush', ok: !!(j && j.ok) });
                } catch (e) {
                    results.push({ ch: 'webPush', ok: false });
                }
            })());
        }

        await Promise.all(jobs);
        return { sent: results.filter(x => x.ok).length, results };
    };

    // ================================================================
    // 4. ПОДПИСКА НА WEB PUSH (PWA) И ГЕНЕРАЦИЯ VAPID-КЛЮЧЕЙ В БРАУЗЕРЕ
    // ================================================================
    function URL_B64_TO_UINT8(base64String) {
        const pad = '='.repeat((4 - (base64String.length % 4)) % 4);
        const base64 = (base64String + pad).replace(/-/g, '+').replace(/_/g, '/');
        const raw = atob(base64);
        const out = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
        return out;
    }

    function BYTES_TO_B64URL(bytes) {
        let bin = '';
        const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
        for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    window.EXT_ENABLE_WEB_PUSH = async function() {
        const relay = window._extNotifRelay || {};
        if (!relay.workerUrl || !relay.vapidPublicKey) {
            showMessage('⚙️ Не настроен Web Push сервер', 'Администратору сайта нужно один раз указать <b>Worker URL</b> и <b>VAPID Public Key</b> внизу этого окна.<br><br>Пока это не сделано, используйте <b>📱 ntfy</b> или <b>💬 Discord Webhook</b> — они работают прямо сейчас без настройки!');
            return;
        }
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            showMessage('⚠️ Браузер не поддерживает Web Push', 'На iPhone сначала добавьте сайт на экран «Домой» (Поделиться → На экран Домой), либо используйте <b>📱 ntfy</b> / <b>🤖 Telegram</b>.');
            return;
        }
        try {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
                showMessage('🔕 Разрешение не выдано', 'Разрешите уведомления для этого сайта в настройках браузера.');
                return;
            }
            const reg = swRegistration || await navigator.serviceWorker.register('./sw.js', { scope: './' });
            await navigator.serviceWorker.ready;
            let sub = await reg.pushManager.getSubscription();
            if (!sub) {
                sub = await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: URL_B64_TO_UINT8(relay.vapidPublicKey)
                });
            }
            const next = MERGE_CHANNELS(window._extNotifMy);
            next.webPush = { enabled: true, endpoint: sub.endpoint, updatedAt: Date.now() };
            SAVE_MY_CHANNELS(next);
            RENDER_EXT_IF_OPEN();
            showMessage('✅ Web Push подключён!', 'Теперь пуш-уведомления будут приходить прямо от сайта, даже если вкладка закрыта.');
        } catch (e) {
            showMessage('⚠️ Ошибка подписки Web Push', ESC(e.message || String(e)));
        }
    };

    window.EXT_DISABLE_WEB_PUSH = async function() {
        try {
            const reg = swRegistration || (navigator.serviceWorker ? await navigator.serviceWorker.getRegistration() : null);
            const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
            if (sub) await sub.unsubscribe().catch(() => {});
        } catch (e) {}
        const next = MERGE_CHANNELS(window._extNotifMy);
        next.webPush = { enabled: false, endpoint: '', updatedAt: Date.now() };
        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
    };

    window.EXT_GEN_VAPID_KEYS = async function() {
        if (!IS_ADM() || !window.crypto || !crypto.subtle) return;
        try {
            const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
            const pubRaw = await crypto.subtle.exportKey('raw', kp.publicKey);
            const privJwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
            const pubB64 = BYTES_TO_B64URL(new Uint8Array(pubRaw));
            const privB64 = privJwk.d;
            window._extNotifUi.generatedVapidPair = { pub: pubB64, priv: privB64 };
            const pubInp = document.getElementById('ext-adm-vapid');
            if (pubInp) pubInp.value = pubB64;
            RENDER_EXT_IF_OPEN();
        } catch (e) {
            showMessage('⚠️ Ошибка генерации', String(e.message || e));
        }
    };

    // ================================================================
    // 5. ДЕЙСТВИЯ ПОЛЬЗОВАТЕЛЯ И ГЕЙМ-МАСТЕРА (UI HANDLERS)
    // ================================================================
    window.EXT_GEN_NTFY_TOPIC = function() {
        const login = CUR_LOGIN() || 'hero';
        const rnd = Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 5);
        const topic = `dnd_${login.slice(0, 12)}_${rnd}`;
        const inp = document.getElementById('ext-ntfy-topic');
        if (inp) inp.value = topic;
        const next = MERGE_CHANNELS(window._extNotifMy);
        next.ntfy.topic = topic;
        next.ntfy.enabled = true;
        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
    };

    window.EXT_COPY_TEXT = function(txt) {
        if (!txt) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(() => {
                showMessage('📋 Скопировано', `<code>${ESC(txt)}</code> скопировано в буфер обмена!`);
            }).catch(() => {});
        }
    };

    window.EXT_SAVE_MY_FORM = function() {
        const next = MERGE_CHANNELS(window._extNotifMy);
        const chk = id => !!document.getElementById(id)?.checked;
        const val = id => (document.getElementById(id)?.value || '').trim();

        next.enabled = chk('ext-en-all');
        next.onlyWhenOffline = chk('ext-only-off');
        next.events = {
            dm: chk('ext-ev-dm'),
            invites: chk('ext-ev-inv'),
            forum: chk('ext-ev-forum'),
            session: chk('ext-ev-sess')
        };
        next.quietHours = {
            enabled: chk('ext-qh-on'),
            start: val('ext-qh-start') || '23:00',
            end: val('ext-qh-end') || '08:00'
        };
        next.ntfy = {
            enabled: chk('ext-ntfy-on'),
            server: val('ext-ntfy-srv') || 'https://ntfy.sh',
            topic: val('ext-ntfy-topic').replace(/[^a-zA-Z0-9_-]/g, '')
        };
        next.discord = {
            enabled: chk('ext-dc-on'),
            webhookUrl: val('ext-dc-url')
        };
        next.telegram = {
            enabled: chk('ext-tg-on'),
            chatId: val('ext-tg-chatid')
        };

        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
        showMessage('✅ Каналы сохранены', 'Ваши внешние каналы уведомлений сохранены и синхронизированы.');
    };

    window.EXT_TEST_MY_CHANNELS = async function() {
        window.EXT_SAVE_MY_FORM();
        const login = CUR_LOGIN();
        if (!login) return;
        const res = await window.DISPATCH_EXTERNAL_NOTIFICATION(login, {
            cat: 'dm',
            title: '🎲 Тест уведомлений DnD Таверны',
            body: 'Если вы видите это сообщение — внешние уведомления работают отлично!',
            force: true
        });
        if (!res.results.length) {
            showMessage('ℹ️ Нет активных каналов', 'Включите галочкой хотя бы один канал (ntfy, Discord, Telegram или Web Push) и заполните его поле.');
            return;
        }
        const report = res.results.map(r => `${r.ok ? '✅' : '❌'} <b>${r.ch}</b>`).join('<br>');
        showMessage('📡 Результат теста доставки', `${report}<br><br><small>Проверьте телефон / Discord / Telegram!</small>`);
    };

    window.EXT_ADMIN_SAVE_RELAY = function() {
        if (!IS_ADM()) return;
        SAVE_RELAY_CONFIG({
            workerUrl: document.getElementById('ext-adm-worker')?.value || '',
            vapidPublicKey: document.getElementById('ext-adm-vapid')?.value || '',
            tgBotUsername: document.getElementById('ext-adm-tgbot')?.value || ''
        });
        RENDER_EXT_IF_OPEN();
        showMessage('✅ Relay сохранён', 'Cloudflare Worker и ключи подключены для всех пользователей сайта.');
    };

    window.EXT_ADMIN_TEST_RELAY = async function() {
        const url = (document.getElementById('ext-adm-worker')?.value || window._extNotifRelay.workerUrl || '').trim().replace(/\/+$/, '');
        if (!url) { showMessage('⚠️ Укажите URL', 'Вставьте адрес вашего Cloudflare Worker.'); return; }
        window._extNotifUi.relayTestStatus = '⏳ Проверка...';
        RENDER_EXT_IF_OPEN();
        try {
            const r = await fetch(url);
            const j = await r.json();
            window._extNotifUi.relayTestStatus = j.ok
                ? `✅ Воркер отвечает! Telegram: ${j.telegramReady ? 'OK' : 'не задан токен'} • Web Push: ${j.webPushReady ? 'OK' : 'не заданы VAPID'}`
                : '❌ Неожиданный ответ воркера';
        } catch (e) {
            window._extNotifUi.relayTestStatus = '❌ Не удалось достучаться до воркера';
        }
        RENDER_EXT_IF_OPEN();
    };

    // Кнопка Гейм-Мастера «📣 Созвать партию за стол»
    window.GM_EXT_SUMMON_PARTY = async function() {
        if (!IS_GM()) return;
        const rc = CUR_ROOM();
        if (!rc) return;
        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const rObj = rooms.find(x => String(x.code) === rc);
        const roomName = rObj ? rObj.name : `Кампания #${rc}`;
        const note = (prompt(`Короткое сообщение для созыва игроков в комнату #${rc} «${roomName}»:`, 'Собираемся за столом — сессия начинается!') || '').trim();
        if (!note) return;

        const cs = (typeof GC === 'function') ? GC() : [];
        const idxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
        const myKey = CUR_LOGIN();
        const logins = Array.from(new Set(
            idxs.map(i => cs[i] && SAFE_KEY(cs[i].owner || cs[i].ownerId || ''))
                .filter(k => k && k !== myKey)
        ));

        if (!logins.length) {
            showMessage('👥 Нет игроков в комнате', 'В этой комнате пока нет закреплённых персонажей других игроков.');
            return;
        }

        let delivered = 0;
        for (const lk of logins) {
            const res = await window.DISPATCH_EXTERNAL_NOTIFICATION(lk, {
                cat: 'session',
                title: `⚔️ Мастер зовёт за стол (#${rc})`,
                body: `«${roomName}»: ${note}`,
                force: true
            });
            if (res.sent > 0) delivered++;
        }
        if (typeof LOG_COMBAT_TO_CHAT === 'function') {
            LOG_COMBAT_TO_CHAT(`📣 Мастер созывает отряд: «${note}»`);
        }
        showMessage('📣 Созыв отправлен!', `Проверено игроков комнаты: <b>${logins.length}</b>.<br>Успешно доставлено во внешние каналы: <b>${delivered}</b> (тем, кто подключил ntfy / Discord / Telegram / Web Push).`);
    };

    // ================================================================
    // 6. ИНТЕРФЕЙС ВКЛАДКИ «📡 ВНЕШНИЕ УВЕДОМЛЕНИЯ» В ОКНЕ ОПОВЕЩЕНИЙ
    // ================================================================
    function BUILD_EXT_NOTIF_HTML() {
        const cfg = window._extNotifMy;
        const relay = window._extNotifRelay || {};
        const hasRelay = !!(relay.workerUrl);
        const hasVapid = !!(relay.workerUrl && relay.vapidPublicKey);
        const isAdm = IS_ADM();
        const pair = window._extNotifUi.generatedVapidPair;

        const inpStyle = 'background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); border-radius:7px; padding:7px 9px; text-align:left; box-sizing:border-box; color-scheme:dark;';
        const cardStyle = 'background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:12px 14px; display:flex; flex-direction:column; gap:8px; text-align:left;';

        return `
            <div style="display:flex; flex-direction:column; gap:11px; text-align:left;">
                <div style="${cardStyle} border-color:var(--ui-accent,#d2b278);">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <div>
                            <b style="color:var(--ui-accent,#d2b278); font-size:0.96rem;">📡 Уведомления вне сайта (когда вкладка закрыта)</b>
                            <div style="font-size:0.8rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                                Выберите любой удобный канал — при новой личке, инвайте, ответе на форуме или созыве от ГМ сигнал прилетит прямо на телефон или ПК.
                            </div>
                        </div>
                        <button class="btn-small btn-save" onclick="EXT_TEST_MY_CHANNELS()">🚀 Тест доставки</button>
                    </div>

                    <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:0.84rem;">
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="ext-en-all" ${cfg.enabled ? 'checked' : ''} style="width:auto;"> Включить внешние уведомления</label>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer;"><input type="checkbox" id="ext-only-off" ${cfg.onlyWhenOffline ? 'checked' : ''} style="width:auto;"> Шли только когда я не онлайн на сайте</label>
                    </div>

                    <div style="display:flex; gap:7px; flex-wrap:wrap; font-size:0.8rem;">
                        <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-dm" ${cfg.events.dm ? 'checked' : ''} style="width:auto;"> ✉️ Личка</label>
                        <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-inv" ${cfg.events.invites ? 'checked' : ''} style="width:auto;"> 📨 Инвайты / Друзья</label>
                        <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-forum" ${cfg.events.forum ? 'checked' : ''} style="width:auto;"> 🏛️ Ответы и @упоминания</label>
                        <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-sess" ${cfg.events.session ? 'checked' : ''} style="width:auto;"> 📣 Созыв на сессию</label>
                    </div>

                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.82rem; padding-top:4px; border-top:1px dashed var(--ui-border,#3e372f);">
                        <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" id="ext-qh-on" ${cfg.quietHours.enabled ? 'checked' : ''} style="width:auto;"> 🌙 Тихие часы (по вашему времени):</label>
                        <input type="time" id="ext-qh-start" value="${ESC(cfg.quietHours.start)}" style="${inpStyle} padding:3px 6px;">
                        <span>—</span>
                        <input type="time" id="ext-qh-end" value="${ESC(cfg.quietHours.end)}" style="${inpStyle} padding:3px 6px;">
                    </div>
                </div>

                <!-- КАНАЛ 1: NTFY (РАБОТАЕТ СРАЗУ БЕЗ СЕРВЕРА) -->
                <div style="${cardStyle}">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:#86efac;">
                            <input type="checkbox" id="ext-ntfy-on" ${cfg.ntfy.enabled ? 'checked' : ''} style="width:auto;">
                            <span>📱 ntfy — бесплатные пуши на телефон и ПК (работает сразу!)</span>
                        </label>
                        <button class="btn-small" onclick="EXT_GEN_NTFY_TOPIC()">🎲 Сгенерировать личный канал</button>
                    </div>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); line-height:1.4;">
                        1) Поставьте бесплатное приложение <b>ntfy</b> (Google Play / App Store) или откройте <b>ntfy.sh/app</b>.<br>
                        2) Нажмите «Сгенерировать личный канал», скопируйте имя и подпишитесь на него в приложении (аккаунт не нужен).
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <input type="text" id="ext-ntfy-topic" value="${ESC(cfg.ntfy.topic)}" placeholder="Секретное имя канала (напр.: dnd_lwolf_9x4k2)" style="${inpStyle} flex:1; min-width:190px;">
                        <input type="hidden" id="ext-ntfy-srv" value="${ESC(cfg.ntfy.server || 'https://ntfy.sh')}">
                        ${cfg.ntfy.topic ? `<button class="btn-small" onclick="EXT_COPY_TEXT('${ESC_JS(cfg.ntfy.topic)}')">📋 Копировать</button>` : ''}
                    </div>
                </div>

                <!-- КАНАЛ 2: DISCORD WEBHOOK (РАБОТАЕТ СРАЗУ БЕЗ СЕРВЕРА) -->
                <div style="${cardStyle}">
                    <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:#93c5fd;">
                        <input type="checkbox" id="ext-dc-on" ${cfg.discord.enabled ? 'checked' : ''} style="width:auto;">
                        <span>💬 Discord Webhook (работает сразу!)</span>
                    </label>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa);">
                        На своём сервере Discord: <i>Настройки канала → Интеграции → Вебхуки → Новый вебхук → Копировать URL</i>.
                    </div>
                    <input type="url" id="ext-dc-url" value="${ESC(cfg.discord.webhookUrl)}" placeholder="https://discord.com/api/webhooks/..." style="${inpStyle} width:100%;">
                </div>

                <!-- КАНАЛ 3: НАСТОЯЩИЙ WEB PUSH (PWA) -->
                <div style="${cardStyle}">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <div>
                            <b style="color:var(--ui-accent,#e6c88c);">🔔 Web Push от самого сайта (PWA, без лишних приложений)</b>
                            <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                                Статус: ${cfg.webPush.enabled && cfg.webPush.endpoint ? '<b style="color:#86efac;">✅ Подписан на этом устройстве</b>' : (hasVapid ? 'Готово к подключению' : '⏳ Ждёт настройки Worker + VAPID от Админа')}
                            </div>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <button class="btn-small" onclick="EXT_INSTALL_PWA()">📲 Установить как приложение</button>
                            ${cfg.webPush.enabled && cfg.webPush.endpoint
                                ? `<button class="btn-small btn-danger" onclick="EXT_DISABLE_WEB_PUSH()">Отключить Push</button>`
                                : `<button class="btn-small btn-save" onclick="EXT_ENABLE_WEB_PUSH()">🔔 Подключить Web Push</button>`}
                        </div>
                    </div>
                </div>

                <!-- КАНАЛ 4: TELEGRAM-БОТ -->
                <div style="${cardStyle}">
                    <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:#38bdf8;">
                        <input type="checkbox" id="ext-tg-on" ${cfg.telegram.enabled ? 'checked' : ''} style="width:auto;">
                        <span>🤖 Telegram-бот ${relay.tgBotUsername ? `(@${ESC(relay.tgBotUsername)})` : ''}</span>
                    </label>
                    <div style="font-size:0.79rem; color:var(--ui-muted,#aaa);">
                        ${hasRelay
                            ? (relay.tgBotUsername
                                ? `Откройте <b>@${ESC(relay.tgBotUsername)}</b> в Telegram, нажмите <b>/start</b> и вставьте полученный Chat ID ниже:`
                                : 'Напишите <b>/start</b> боту сайта (или узнайте свой ID через <b>@userinfobot</b>) и вставьте число ниже:')
                            : '⏳ Для работы Telegram-бота Админу нужно подключить бесплатный Cloudflare Worker ниже.'}
                    </div>
                    <input type="text" id="ext-tg-chatid" value="${ESC(cfg.telegram.chatId)}" placeholder="Ваш Telegram Chat ID (напр.: 123456789)" style="${inpStyle} width:100%;">
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    ${isAdm ? `<button class="btn-small" onclick="window._extNotifUi.showAdminRelay=!window._extNotifUi.showAdminRelay; RENDER_SITE_NOTIFICATIONS_MODAL();">🛡️ Настройка Worker / VAPID (Админ)</button>` : '<span></span>'}
                    <button class="btn-save" style="padding:8px 18px;" onclick="EXT_SAVE_MY_FORM()">💾 Сохранить мои каналы</button>
                </div>

                ${isAdm && window._extNotifUi.showAdminRelay ? `
                    <div style="${cardStyle} border-color:#a855f7;">
                        <b style="color:#c084fc;">🛡️ Подключение Cloudflare Worker (для Telegram-бота и Web Push)</b>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); line-height:1.4;">
                            Разверните файл <code>cloudflare_worker_relay.js</code> на бесплатном Cloudflare Workers, добавьте секреты <code>TG_BOT_TOKEN</code>, <code>VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code> и вставьте URL сюда:
                        </div>
                        <input type="url" id="ext-adm-worker" value="${ESC(relay.workerUrl)}" placeholder="https://dnd-push.your-name.workers.dev" style="${inpStyle} width:100%;">
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <input type="text" id="ext-adm-vapid" value="${ESC(relay.vapidPublicKey)}" placeholder="VAPID Public Key (начинается на B...)" style="${inpStyle} flex:1; min-width:200px;">
                            <button class="btn-small" onclick="EXT_GEN_VAPID_KEYS()">🔑 Сгенерировать VAPID</button>
                        </div>
                        ${pair ? `
                            <div style="background:var(--ui-panel,#221f1c); border:1px dashed #c084fc; border-radius:7px; padding:8px; font-size:0.76rem; word-break:break-all;">
                                <b>Публичный (уже подставлен выше):</b><br><code>${ESC(pair.pub)}</code><br><br>
                                <b style="color:#f59e0b;">Приватный (скопируйте ТОЛЬКО в Secrets Cloudflare Worker, в сайт не вставляйте!):</b><br><code>${ESC(pair.priv)}</code>
                            </div>` : ''}
                        <input type="text" id="ext-adm-tgbot" value="${ESC(relay.tgBotUsername)}" placeholder="Юзернейм Telegram-бота без @ (напр.: DndPritisheBot)" style="${inpStyle} width:100%;">
                        ${window._extNotifUi.relayTestStatus ? `<div style="font-size:0.8rem; color:var(--ui-accent,#e6c88c);">${ESC(window._extNotifUi.relayTestStatus)}</div>` : ''}
                        <div style="display:flex; gap:7px; justify-content:flex-end;">
                            <button class="btn-small" onclick="EXT_ADMIN_TEST_RELAY()">🔍 Проверить воркер</button>
                            <button class="btn-save btn-small" onclick="EXT_ADMIN_SAVE_RELAY()">💾 Сохранить для всего сайта</button>
                        </div>
                    </div>` : ''}
            </div>
        `;
    }

    function RENDER_EXT_IF_OPEN() {
        if (document.getElementById('site-notif-modal')?.classList.contains('active') && typeof window.RENDER_SITE_NOTIFICATIONS_MODAL === 'function') {
            window.RENDER_SITE_NOTIFICATIONS_MODAL();
        }
    }

    window.OPEN_EXTERNAL_NOTIF_MODAL = function() {
        window._extNotifUi.activeInNotifModal = true;
        if (typeof window.OPEN_SITE_NOTIFICATIONS_MODAL === 'function') {
            window.OPEN_SITE_NOTIFICATIONS_MODAL();
        }
    };

    // Встраиваем кнопку «📡 Вне сайта» в шапку Центра уведомлений (site_notifications.js)
    const _ORIG_RENDER_SN_EXT = window.RENDER_SITE_NOTIFICATIONS_MODAL;
    if (typeof _ORIG_RENDER_SN_EXT === 'function') {
        window.RENDER_SITE_NOTIFICATIONS_MODAL = function() {
            _ORIG_RENDER_SN_EXT();
            const cont = document.getElementById('site-notif-content');
            if (!cont) return;
            const hdrRow = cont.firstElementChild;
            const btnBar = hdrRow && hdrRow.children[1];
            if (!btnBar) return;

            const isExt = !!window._extNotifUi.activeInNotifModal;
            if (!btnBar.querySelector('#ext-notif-mode-btn')) {
                const btn = document.createElement('button');
                btn.id = 'ext-notif-mode-btn';
                btn.className = 'btn-small ' + (isExt ? 'btn-save' : '');
                btn.textContent = isExt ? '⬅️ Лента' : '📡 Вне сайта';
                btn.title = 'Настроить пуши вне сайта: ntfy, Discord, Telegram, Web Push';
                btn.onclick = () => {
                    window._extNotifUi.activeInNotifModal = !window._extNotifUi.activeInNotifModal;
                    window.RENDER_SITE_NOTIFICATIONS_MODAL();
                };
                btnBar.prepend(btn);
            }

            if (isExt) {
                let sib = hdrRow.nextElementSibling;
                while (sib) { const n = sib.nextElementSibling; sib.remove(); sib = n; }
                const body = document.createElement('div');
                body.style.cssText = 'max-height:66vh; overflow-y:auto; padding-right:3px;';
                body.innerHTML = BUILD_EXT_NOTIF_HTML();
                hdrRow.after(body);
            }
        };
    }

    // Встраиваем кнопку «📣 Созвать партию» в Пульт Мастера
    function INJECT_GM_SUMMON_BTN() {
        if (!IS_GM() || !CUR_ROOM()) return;
        const gmMenu = document.getElementById('gm-left-menu');
        const firstPanel = gmMenu && gmMenu.querySelector('.panel');
        const btnWrap = firstPanel && firstPanel.querySelector('div[style*="flex-direction:column"]');
        if (!btnWrap || btnWrap.querySelector('#gm-ext-summon-btn')) return;

        const btn = document.createElement('button');
        btn.id = 'gm-ext-summon-btn';
        btn.textContent = '📣 Созвать партию (Push)';
        btn.title = 'Отправить внешнее уведомление всем игрокам комнаты, чтобы заходили за стол';
        btn.onclick = () => window.GM_EXT_SUMMON_PARTY();
        btnWrap.appendChild(btn);
    }

    // ================================================================
    // 7. ХУКИ СОБЫТИЙ САЙТА (ЛИЧКА, ИНВАЙТЫ, ДРУЗЬЯ, LFG, ФОРУМ, КОММЕНТЫ)
    // ================================================================
    function MY_DISPLAY_NAME() {
        const lk = CUR_LOGIN();
        const prof = (window._hubProfilesCache && window._hubProfilesCache[lk]) || {};
        const u = CUR_USER();
        return prof.displayName || (u && (u.displayName || u.login)) || 'Игрок';
    }

    // 1. Личные сообщения (home_hub.js → USER_DM_SEND)
    const _ORIG_DM_SEND_EXT = window.USER_DM_SEND;
    if (typeof _ORIG_DM_SEND_EXT === 'function') {
        window.USER_DM_SEND = function() {
            const peerKey = window._hubDmActivePeer;
            const txt = (document.getElementById('hub-dm-msg-inp')?.value || '').trim();
            const r = _ORIG_DM_SEND_EXT.apply(this, arguments);
            if (peerKey && txt && SAFE_KEY(peerKey) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(peerKey, {
                    cat: 'dm',
                    title: `✉️ Личка от ${MY_DISPLAY_NAME()}`,
                    body: txt.slice(0, 220)
                });
            }
            return r;
        };
    }

    // 2. Заявка в друзья (party_social.js)
    const _ORIG_FR_EXT = window.PS_SEND_FRIEND_REQUEST;
    if (typeof _ORIG_FR_EXT === 'function') {
        window.PS_SEND_FRIEND_REQUEST = function(targetLogin) {
            const r = _ORIG_FR_EXT.apply(this, arguments);
            if (targetLogin && SAFE_KEY(targetLogin) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(targetLogin, {
                    cat: 'invites',
                    title: '🤝 Заявка в друзья',
                    body: `${MY_DISPLAY_NAME()} (@${CUR_LOGIN()}) хочет добавить вас в друзья.`
                });
            }
            return r;
        };
    }

    // 3. Приглашение в комнату (party_social.js)
    const _ORIG_INV_EXT = window.PS_SEND_INVITE_FROM_FORM;
    if (typeof _ORIG_INV_EXT === 'function') {
        window.PS_SEND_INVITE_FROM_FORM = function() {
            const peerRaw = (document.getElementById('ps-inv-target-inp')?.value || '').trim().replace(/^@/, '');
            const rc = (document.getElementById('ps-inv-room-sel')?.value || '').trim();
            const note = (document.getElementById('ps-inv-note-inp')?.value || '').trim();
            const r = _ORIG_INV_EXT.apply(this, arguments);
            if (peerRaw && rc && SAFE_KEY(peerRaw) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(peerRaw, {
                    cat: 'invites',
                    title: `📨 Приглашение в комнату #${rc}`,
                    body: `${MY_DISPLAY_NAME()} зовёт в игру${note ? ': «' + note + '»' : '!'}`
                });
            }
            return r;
        };
    }

    // 4. Отклик на LFG и принятие в партию (party_social.js)
    const _ORIG_LFG_APP_EXT = window.PS_SUBMIT_LFG_APPLICATION;
    if (typeof _ORIG_LFG_APP_EXT === 'function') {
        window.PS_SUBMIT_LFG_APPLICATION = function(postId) {
            const post = (window._psLfgPosts || []).find(p => p.id === postId);
            const note = (document.getElementById(`ps-lfg-app-note-${postId}`)?.value || '').trim();
            const r = _ORIG_LFG_APP_EXT.apply(this, arguments);
            if (post && post.hostLogin && SAFE_KEY(post.hostLogin) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(post.hostLogin, {
                    cat: 'invites',
                    title: `🎲 Новый отклик в «${post.title}»`,
                    body: `${MY_DISPLAY_NAME()} хочет вступить в партию${note ? ': «' + note + '»' : '.'}`
                });
            }
            return r;
        };
    }

    const _ORIG_LFG_DEC_EXT = window.PS_HANDLE_LFG_APPLICANT;
    if (typeof _ORIG_LFG_DEC_EXT === 'function') {
        window.PS_HANDLE_LFG_APPLICANT = function(postId, appLogin, decision) {
            const post = (window._psLfgPosts || []).find(p => p.id === postId);
            const r = _ORIG_LFG_DEC_EXT.apply(this, arguments);
            if (decision === 'accepted' && appLogin && SAFE_KEY(appLogin) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(appLogin, {
                    cat: 'invites',
                    title: `✅ Вы приняты в «${post ? post.title : 'партию'}»!`,
                    body: post && post.roomCode
                        ? `Заявка одобрена — вас ждёт приглашение в комнату #${post.roomCode}.`
                        : 'Организатор одобрил вашу заявку в партию!'
                });
            }
            return r;
        };
    }

    // 5. Ответ в теме форума и @упоминания (tavern_forum.js)
    const _ORIG_TF_REP_EXT = window.TF_SUBMIT_REPLY;
    if (typeof _ORIG_TF_REP_EXT === 'function') {
        window.TF_SUBMIT_REPLY = function(threadId) {
            const t = window._forumThreads && window._forumThreads[threadId];
            const txt = (document.getElementById('tf-reply-text')?.value || '').trim();
            const r = _ORIG_TF_REP_EXT.apply(this, arguments);
            if (!t || !txt) return r;

            const myKey = CUR_LOGIN();
            const notified = new Set([myKey]);
            // Уведомляем автора темы
            const authKey = SAFE_KEY(t.authorLogin);
            if (authKey && !notified.has(authKey)) {
                notified.add(authKey);
                window.DISPATCH_EXTERNAL_NOTIFICATION(authKey, {
                    cat: 'forum',
                    title: `🏛️ Ответ в теме «${t.title}»`,
                    body: `${MY_DISPLAY_NAME()}: ${txt.slice(0, 200)}`
                });
            }
            // Уведомляем всех упомянутых через @login
            const mentions = txt.match(/@([a-zA-Z0-9_.-]{2,32})/g) || [];
            mentions.forEach(m => {
                const mk = SAFE_KEY(m.slice(1));
                if (mk && !notified.has(mk)) {
                    notified.add(mk);
                    window.DISPATCH_EXTERNAL_NOTIFICATION(mk, {
                        cat: 'forum',
                        title: `💬 Вас упомянули на форуме («${t.title}»)`,
                        body: `${MY_DISPLAY_NAME()}: ${txt.slice(0, 200)}`
                    });
                }
            });
            return r;
        };
    }

    // 6. Комментарий к посту в Ленте (home_hub.js)
    const _ORIG_FEED_CMT_EXT = window.HUB_ADD_FEED_COMMENT;
    if (typeof _ORIG_FEED_CMT_EXT === 'function') {
        window.HUB_ADD_FEED_COMMENT = function(postId) {
            const post = (window._hubFeedPosts || []).find(p => p.id === postId);
            const txt = (document.getElementById(`hub-fp-cmt-${postId}`)?.value || '').trim();
            const r = _ORIG_FEED_CMT_EXT.apply(this, arguments);
            if (post && txt && SAFE_KEY(post.login) !== CUR_LOGIN()) {
                window.DISPATCH_EXTERNAL_NOTIFICATION(post.login, {
                    cat: 'forum',
                    title: `💬 Комментарий к вашему посту`,
                    body: `${MY_DISPLAY_NAME()}: ${txt.slice(0, 200)}`
                });
            }
            return r;
        };
    }

    // 7. Хуки перерисовки Пульта ГМ и смены аккаунта
    const _ORIG_GM_LEFT_EXT = window.RENDER_GM_LEFT_COLUMN;
    if (typeof _ORIG_GM_LEFT_EXT === 'function') {
        window.RENDER_GM_LEFT_COLUMN = function() { _ORIG_GM_LEFT_EXT(); INJECT_GM_SUMMON_BTN(); };
    }

    const _ORIG_APPLY_EXT = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_EXT === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            const r = _ORIG_APPLY_EXT();
            SYNC_CLOUD_CONFIGS();
            INJECT_GM_SUMMON_BTN();
            return r;
        };
    }

    const _ORIG_LOBBY_EXT = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_EXT === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            const r = _ORIG_LOBBY_EXT();
            SYNC_CLOUD_CONFIGS();
            return r;
        };
    }

    LOAD_LOCAL_CACHES();
    REGISTER_SW_SAFE();
    SYNC_CLOUD_CONFIGS();
    INJECT_GM_SUMMON_BTN();
})();
