// ================================================================
// 📡 ВНЕШНИЕ УВЕДОМЛЕНИЯ С САЙТА v2.3 (external_notifications.js)
// Доставляют оповещения, даже когда браузер/вкладка полностью закрыты!
// • Понятный выбор способа для каждого игрока (Discord / ntfy / PWA / Telegram / Несколько)
// • Встроенные пошаговые инструкции «куда нажимать» для каждого канала
//   (автоматически раскрыты, пока канал не настроен, и сворачиваются после настройки)
// • Живая проверка введённых ссылок и ID + прямые ссылки на установку приложений
// • Быстрая полоска статуса и выбора канала в Профиле игрока
// • Кнопка для ГМ «📣 Созвать партию за стол (Push)»
// ================================================================
(function INIT_EXTERNAL_NOTIFICATIONS_V23() {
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

    const CHANNEL_MODES = [
        { id: 'none',     icon: '🔕', name: 'Только на сайте', sub: 'Без внешних пушей' },
        { id: 'discord',  icon: '💬', name: 'Discord',         sub: 'Свой Webhook (сразу)' },
        { id: 'ntfy',     icon: '📱', name: 'ntfy (Телефон)',  sub: 'Без Discord (сразу)' },
        { id: 'webPush',  icon: '🔔', name: 'Пуши сайта (PWA)',sub: 'Прямо от браузера' },
        { id: 'telegram', icon: '🤖', name: 'Telegram-бот',    sub: 'В личку Telegram' },
        { id: 'multi',    icon: '✨', name: 'Несколько сразу', sub: 'Любая комбинация' }
    ];

    function DEFAULT_USER_CHANNELS() {
        return {
            enabled: true,
            preferredMode: 'none',
            onlyWhenOffline: true,
            tzOffsetMin: -new Date().getTimezoneOffset(),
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

    function INFER_PREFERRED_MODE(cfg) {
        if (!cfg || !cfg.enabled) return 'none';
        const active = [];
        if (cfg.discord && cfg.discord.enabled) active.push('discord');
        if (cfg.ntfy && cfg.ntfy.enabled) active.push('ntfy');
        if (cfg.webPush && cfg.webPush.enabled) active.push('webPush');
        if (cfg.telegram && cfg.telegram.enabled) active.push('telegram');
        if (active.length === 0) return 'none';
        if (active.length === 1) return active[0];
        return 'multi';
    }

    function MERGE_CHANNELS(raw) {
        const d = DEFAULT_USER_CHANNELS();
        if (!raw || typeof raw !== 'object') return d;
        const merged = {
            enabled: raw.enabled !== false,
            preferredMode: raw.preferredMode || '',
            onlyWhenOffline: raw.onlyWhenOffline !== false,
            tzOffsetMin: typeof raw.tzOffsetMin === 'number' ? raw.tzOffsetMin : d.tzOffsetMin,
            quietHours: Object.assign({}, d.quietHours, raw.quietHours || {}),
            events: Object.assign({}, d.events, raw.events || {}),
            ntfy: Object.assign({}, d.ntfy, raw.ntfy || {}),
            discord: Object.assign({}, d.discord, raw.discord || {}),
            telegram: Object.assign({}, d.telegram, raw.telegram || {}),
            webPush: Object.assign({}, d.webPush, raw.webPush || {})
        };
        if (!CHANNEL_MODES.some(m => m.id === merged.preferredMode)) {
            merged.preferredMode = INFER_PREFERRED_MODE(merged);
        }
        return merged;
    }

    window._extNotifMy = DEFAULT_USER_CHANNELS();
    window._extNotifRelay = { workerUrl: '', vapidPublicKey: '', tgBotUsername: '' };
    window._extNotifUsersCache = {};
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
    // 1. PWA: РЕГИСТРАЦИЯ SERVICE WORKER И УСТАНОВКА ПРИЛОЖЕНИЯ
    // ================================================================
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        window._extPwaInstallPrompt = e;
        RENDER_EXT_IF_OPEN();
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
                '📲 Как добавить сайт на экран как приложение',
                '<b>На iPhone / iPad (только через Safari):</b><br>1. Нажмите внизу кнопку <b>«Поделиться»</b> (квадрат со стрелкой вверх).<br>2. Пролистайте вниз и нажмите <b>«На экран „Домой“»</b> → <b>«Добавить»</b>.<br>3. Откройте сайт с новой иконки на рабочем столе.<br><br><b>На Android (Chrome):</b><br>Нажмите три точки <b>⋮</b> справа сверху → <b>«Добавить на главный экран»</b> / <b>«Установить приложение»</b>.<br><br><b>На ПК (Chrome / Edge / Яндекс):</b><br>Нажмите маленький значок экрана со стрелкой прямо в правой части адресной строки.'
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
        INJECT_PROFILE_CHANNEL_STRIP();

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
                    INJECT_PROFILE_CHANNEL_STRIP();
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
    // 3. ЯДРО ДОСТАВКИ ВНЕШНИХ УВЕДОМЛЕНИЙ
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

    function SHOULD_SEND_TO_CHANNEL(cfg, chName) {
        const mode = cfg.preferredMode || 'none';
        if (mode === 'none' || !cfg.enabled) return false;
        if (mode === 'multi') return !!(cfg[chName] && cfg[chName].enabled);
        return mode === chName;
    }

    function IS_VALID_DISCORD_URL(url) {
        return /^https:\/\/(?:discord\.com|discordapp\.com|ptb\.discord\.com|canary\.discord\.com)\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+/i.test(String(url || '').trim());
    }

    window.DISPATCH_EXTERNAL_NOTIFICATION = async function(targetLogin, opts = {}) {
        const key = SAFE_KEY(targetLogin);
        if (!key) return { sent: 0, results: [] };
        const force = !!opts.force;
        const evCat = opts.cat || 'dm';

        const cfg = await FETCH_TARGET_CHANNELS(key);
        if (!cfg || !cfg.enabled || cfg.preferredMode === 'none') {
            return { sent: 0, skipped: 'disabled', results: [] };
        }
        if (!force && cfg.events && cfg.events[evCat] === false) {
            return { sent: 0, skipped: 'cat_off', results: [] };
        }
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

        // 1. ntfy.sh
        if (SHOULD_SEND_TO_CHANNEL(cfg, 'ntfy') && cfg.ntfy && cfg.ntfy.topic) {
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
                    }).then(r => { results.push({ ch: '📱 ntfy', ok: r.ok }); })
                      .catch(() => { results.push({ ch: '📱 ntfy', ok: false }); })
                );
            }
        }

        // 2. Discord Webhook
        if (SHOULD_SEND_TO_CHANNEL(cfg, 'discord') && cfg.discord && IS_VALID_DISCORD_URL(cfg.discord.webhookUrl)) {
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
                }).then(r => { results.push({ ch: '💬 Discord', ok: r.ok }); })
                  .catch(() => { results.push({ ch: '💬 Discord', ok: false }); })
            );
        }

        // 3. Telegram-бот (через Worker)
        if (SHOULD_SEND_TO_CHANNEL(cfg, 'telegram') && cfg.telegram && cfg.telegram.chatId && relay.workerUrl) {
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
                  .then(j => { results.push({ ch: '🤖 Telegram', ok: !!(j && j.ok) }); })
                  .catch(() => { results.push({ ch: '🤖 Telegram', ok: false }); })
            );
        }

        // 4. Web Push (PWA)
        if (SHOULD_SEND_TO_CHANNEL(cfg, 'webPush') && cfg.webPush && cfg.webPush.endpoint && relay.workerUrl) {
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
                    results.push({ ch: '🔔 Web Push (PWA)', ok: !!(j && j.ok) });
                } catch (e) {
                    results.push({ ch: '🔔 Web Push (PWA)', ok: false });
                }
            })());
        }

        await Promise.all(jobs);
        return { sent: results.filter(x => x.ok).length, results };
    };

    // ================================================================
    // 4. ПОДПИСКА НА WEB PUSH (PWA) И ГЕНЕРАЦИЯ VAPID-КЛЮЧЕЙ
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
            showMessage('⚙️ Не настроен Web Push сервер', 'Администратору сайта нужно один раз подключить <b>Cloudflare Worker</b>.<br><br>Пока этого нет, просто выберите <b>💬 Discord</b> или <b>📱 ntfy (Телефон)</b> — они работают прямо сейчас без настройки сервера!');
            return;
        }
        if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
            showMessage('⚠️ Браузер не поддерживает Web Push', 'Если вы на <b>iPhone</b>, сначала добавьте сайт на экран «Домой» через Safari (Поделиться → На экран Домой) и откройте его оттуда.<br><br>Или выберите <b>📱 ntfy</b> / <b>💬 Discord</b> — с ними проще всего.');
            return;
        }
        try {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') {
                showMessage('🔕 Разрешение не выдано', 'Нажмите на значок замка/настроек слева от адреса сайта в браузере и переключите «Уведомления» в положение <b>Разрешить</b>.');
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
            next.enabled = true;
            if (next.preferredMode === 'none') next.preferredMode = 'webPush';
            next.webPush = { enabled: true, endpoint: sub.endpoint, updatedAt: Date.now() };
            SAVE_MY_CHANNELS(next);
            RENDER_EXT_IF_OPEN();
            showMessage('✅ Web Push подключён!', 'Теперь системные уведомления будут приходить прямо от сайта, даже если вкладка закрыта.');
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
        if (next.preferredMode === 'webPush') next.preferredMode = 'none';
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
    // 5. ЖИВАЯ ВАЛИДАЦИЯ ПОЛЕЙ И ОБРАБОТЧИКИ UI
    // ================================================================
    window.EXT_LIVE_VALIDATE = function(kind, val) {
        const s = String(val || '').trim();
        if (kind === 'discord') {
            const el = document.getElementById('ext-dc-hint');
            if (!el) return;
            if (!s) { el.innerHTML = ''; return; }
            if (IS_VALID_DISCORD_URL(s)) {
                el.innerHTML = '<span style="color:#86efac;">✅ Отлично! Ссылка вебхука Discord выглядит правильно — можно жать «Сохранить» и «Тест доставки».</span>';
            } else {
                el.innerHTML = '<span style="color:#f87171;">⚠️ Это не ссылка вебхука. Она должна начинаться с <code>https://discord.com/api/webhooks/...</code> (не ссылка-приглашение на сервер!).</span>';
            }
        } else if (kind === 'ntfy') {
            const el = document.getElementById('ext-ntfy-hint');
            if (!el) return;
            if (!s) { el.innerHTML = ''; return; }
            if (/[^a-zA-Z0-9_-]/.test(s)) {
                el.innerHTML = '<span style="color:#f59e0b;">⚠️ Используйте только английские буквы, цифры, дефис <code>-</code> или <code>_</code> (без пробелов и кириллицы).</span>';
            } else if (s.length < 8) {
                el.innerHTML = '<span style="color:#f59e0b;">⚠️ Слишком короткое имя — кто-то может случайно угадать. Лучше нажмите «🎲 Сгенерировать личный канал».</span>';
            } else {
                el.innerHTML = '<span style="color:#86efac;">✅ Отличное секретное имя канала! Подпишитесь на него в приложении ntfy и нажмите «🚀 Тест доставки».</span>';
            }
        } else if (kind === 'telegram') {
            const el = document.getElementById('ext-tg-hint');
            if (!el) return;
            if (!s) { el.innerHTML = ''; return; }
            if (/^-?\d{5,15}$/.test(s)) {
                el.innerHTML = '<span style="color:#86efac;">✅ Chat ID выглядит правильно (число). Не забудьте нажать «/start» в чате с ботом!</span>';
            } else {
                el.innerHTML = '<span style="color:#f87171;">⚠️ Нужен именно цифровой ID (например <code>512839104</code>), а не @никнейм! Узнайте число через бота из инструкции ниже.</span>';
            }
        }
    };

    function CAPTURE_VISIBLE_INPUTS(next) {
        const chk = id => document.getElementById(id) ? !!document.getElementById(id).checked : null;
        const val = id => document.getElementById(id) ? String(document.getElementById(id).value || '').trim() : null;

        if (chk('ext-only-off') !== null) next.onlyWhenOffline = chk('ext-only-off');
        if (chk('ext-ev-dm') !== null) next.events.dm = chk('ext-ev-dm');
        if (chk('ext-ev-inv') !== null) next.events.invites = chk('ext-ev-inv');
        if (chk('ext-ev-forum') !== null) next.events.forum = chk('ext-ev-forum');
        if (chk('ext-ev-sess') !== null) next.events.session = chk('ext-ev-sess');
        if (chk('ext-qh-on') !== null) next.quietHours.enabled = chk('ext-qh-on');
        if (val('ext-qh-start') !== null) next.quietHours.start = val('ext-qh-start') || '23:00';
        if (val('ext-qh-end') !== null) next.quietHours.end = val('ext-qh-end') || '08:00';

        if (chk('ext-ntfy-on') !== null) next.ntfy.enabled = chk('ext-ntfy-on');
        if (val('ext-ntfy-topic') !== null) next.ntfy.topic = val('ext-ntfy-topic').replace(/[^a-zA-Z0-9_-]/g, '');
        if (val('ext-ntfy-srv') !== null) next.ntfy.server = val('ext-ntfy-srv') || 'https://ntfy.sh';

        if (chk('ext-dc-on') !== null) next.discord.enabled = chk('ext-dc-on');
        if (val('ext-dc-url') !== null) next.discord.webhookUrl = val('ext-dc-url');

        if (chk('ext-tg-on') !== null) next.telegram.enabled = chk('ext-tg-on');
        if (val('ext-tg-chatid') !== null) next.telegram.chatId = val('ext-tg-chatid');
    }

    window.EXT_SELECT_MODE = function(modeId) {
        const next = MERGE_CHANNELS(window._extNotifMy);
        CAPTURE_VISIBLE_INPUTS(next);
        next.preferredMode = modeId;
        next.enabled = (modeId !== 'none');

        if (modeId === 'discord') next.discord.enabled = true;
        else if (modeId === 'ntfy') next.ntfy.enabled = true;
        else if (modeId === 'telegram') next.telegram.enabled = true;
        else if (modeId === 'webPush' && next.webPush.endpoint) next.webPush.enabled = true;

        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
    };

    window.EXT_GEN_NTFY_TOPIC = function() {
        const login = CUR_LOGIN() || 'hero';
        const rnd = Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 5);
        const topic = `dnd_${login.slice(0, 12)}_${rnd}`;
        const next = MERGE_CHANNELS(window._extNotifMy);
        CAPTURE_VISIBLE_INPUTS(next);
        next.ntfy.topic = topic;
        next.ntfy.enabled = true;
        if (next.preferredMode === 'none') next.preferredMode = 'ntfy';
        next.enabled = true;
        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
    };

    window.EXT_COPY_TEXT = function(txt) {
        if (!txt) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(() => {
                showMessage('📋 Скопировано!', `<code>${ESC(txt)}</code> скопировано в буфер обмена — теперь вставьте это в приложение!`);
            }).catch(() => {});
        }
    };

    window.EXT_SAVE_MY_FORM = function(silent = false) {
        const next = MERGE_CHANNELS(window._extNotifMy);
        CAPTURE_VISIBLE_INPUTS(next);
        next.enabled = (next.preferredMode !== 'none');

        if (['discord', 'ntfy', 'telegram'].includes(next.preferredMode)) {
            next[next.preferredMode].enabled = true;
        }

        SAVE_MY_CHANNELS(next);
        RENDER_EXT_IF_OPEN();
        if (!silent) {
            const mObj = CHANNEL_MODES.find(m => m.id === next.preferredMode) || CHANNEL_MODES[0];
            showMessage('✅ Способ сохранён', `Выбранный канал: <b>${mObj.icon} ${mObj.name}</b>.<br>Нажмите <b>«🚀 Тест доставки»</b>, чтобы проверить, что уведомление реально приходит!`);
        }
    };

    window.EXT_TEST_MY_CHANNELS = async function() {
        window.EXT_SAVE_MY_FORM(true);
        const login = CUR_LOGIN();
        if (!login) return;
        const cfg = window._extNotifMy;
        if (cfg.preferredMode === 'none') {
            showMessage('🔕 Внешние пуши выключены', 'Сначала выберите способ получения выше — например, <b>💬 Discord</b> или <b>📱 ntfy (Телефон)</b>.');
            return;
        }
        const res = await window.DISPATCH_EXTERNAL_NOTIFICATION(login, {
            cat: 'dm',
            title: '🎲 Тест уведомлений DnD Таверны',
            body: 'Ура! Если вы видите это сообщение — уведомления вне сайта работают отлично!',
            force: true
        });
        if (!res.results.length) {
            showMessage('⚠️ Канал ещё не заполнен', 'Проверьте шаг 2: вставьте правильную ссылку Discord Webhook, сгенерируйте имя канала ntfy, впишите цифровой Chat ID Telegram или нажмите «Подключить Web Push».');
            return;
        }
        const report = res.results.map(r => `${r.ok ? '✅' : '❌'} <b>${r.ch}</b>`).join('<br>');
        showMessage('📡 Результат теста доставки', `${report}<br><br><small>Проверьте телефон, Discord или Telegram — сообщение должно было прийти прямо сейчас!</small>`);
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
        showMessage('📣 Созыв отправлен!', `Проверено игроков комнаты: <b>${logins.length}</b>.<br>Успешно доставлено во внешние каналы: <b>${delivered}</b>.`);
    };

    // ================================================================
    // 6. ПОШАГОВЫЕ ИНСТРУКЦИИ «КУДА НАЖИМАТЬ» (БЕЗ ЗАУМНЫХ СЛОВ)
    // ================================================================
    function BUILD_GUIDE_BOX(title, isOpenByDefault, stepsHtml) {
        return `
            <details ${isOpenByDefault ? 'open' : ''} style="background:var(--ui-panel,#221f1c); border:1px dashed var(--ui-border-strong,#695c4c); border-radius:8px; padding:8px 11px; font-size:0.8rem; color:var(--ui-text,#ddd); line-height:1.48;">
                <summary style="cursor:pointer; font-weight:700; color:var(--ui-accent,#e6c88c); user-select:none;">${title}</summary>
                <div style="margin-top:8px; padding-top:7px; border-top:1px solid rgba(255,255,255,0.08);">
                    ${stepsHtml}
                </div>
            </details>
        `;
    }

    function DESCRIBE_MY_CHANNEL_SHORT() {
        const cfg = window._extNotifMy;
        const m = cfg.preferredMode || 'none';
        if (m === 'none') return '🔕 Только на сайте (вне сайта выкл.)';
        if (m === 'discord') return IS_VALID_DISCORD_URL(cfg.discord.webhookUrl) ? '💬 Discord (подключён)' : '💬 Discord (нужна ссылка)';
        if (m === 'ntfy') return cfg.ntfy.topic ? `📱 ntfy (${cfg.ntfy.topic})` : '📱 ntfy (нужно имя канала)';
        if (m === 'webPush') return cfg.webPush.endpoint ? '🔔 Пуши сайта PWA (активны)' : '🔔 Пуши сайта PWA (нажмите подключить)';
        if (m === 'telegram') return cfg.telegram.chatId ? '🤖 Telegram-бот (подключён)' : '🤖 Telegram-бот (нужен Chat ID)';
        const list = [];
        if (cfg.discord.enabled && IS_VALID_DISCORD_URL(cfg.discord.webhookUrl)) list.push('Discord');
        if (cfg.ntfy.enabled && cfg.ntfy.topic) list.push('ntfy');
        if (cfg.webPush.enabled && cfg.webPush.endpoint) list.push('Web Push');
        if (cfg.telegram.enabled && cfg.telegram.chatId) list.push('Telegram');
        return list.length ? `✨ Несколько: ${list.join(' + ')}` : '✨ Несколько каналов (настройте ниже)';
    }

    function BUILD_EXT_NOTIF_HTML() {
        const cfg = window._extNotifMy;
        const mode = cfg.preferredMode || 'none';
        const relay = window._extNotifRelay || {};
        const hasRelay = !!(relay.workerUrl);
        const hasVapid = !!(relay.workerUrl && relay.vapidPublicKey);
        const isAdm = IS_ADM();
        const pair = window._extNotifUi.generatedVapidPair;

        const inpStyle = 'background:var(--ui-input-bg,#141210); color:var(--ui-text,#e5e0d7); border:1px solid var(--ui-border-strong,#52483c); border-radius:7px; padding:7px 9px; text-align:left; box-sizing:border-box; color-scheme:dark;';
        const cardStyle = 'background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:12px 14px; display:flex; flex-direction:column; gap:8px; text-align:left;';
        const linkStyle = 'color:var(--ui-accent,#e6c88c); text-decoration:underline; font-weight:700;';

        const showDiscord  = (mode === 'discord' || mode === 'multi');
        const showNtfy     = (mode === 'ntfy' || mode === 'multi');
        const showWebPush  = (mode === 'webPush' || mode === 'multi');
        const showTelegram = (mode === 'telegram' || mode === 'multi');

        const modeCards = CHANNEL_MODES.map(m => {
            const isSel = (mode === m.id);
            const isReadyNow = (m.id === 'none' || m.id === 'discord' || m.id === 'ntfy' || m.id === 'multi')
                || (m.id === 'webPush' && hasVapid)
                || (m.id === 'telegram' && hasRelay);
            return `
                <button data-custom-bg="1" onclick="EXT_SELECT_MODE('${m.id}')"
                    style="text-align:left; padding:9px 10px; border-radius:9px; cursor:pointer; box-shadow:none;
                           background:${isSel ? 'var(--ui-panel,#221f1c)' : 'var(--ui-bg,#141210)'};
                           border:2px solid ${isSel ? 'var(--ui-accent,#d2b278)' : 'var(--ui-border,#3e372f)'};
                           color:var(--ui-text,#e5e0d7); display:flex; flex-direction:column; gap:2px;">
                    <div style="font-weight:700; font-size:0.86rem; color:${isSel ? 'var(--ui-accent,#e6c88c)' : 'var(--ui-text,#e5e0d7)'};">
                        ${m.icon} ${m.name}
                    </div>
                    <div style="font-size:0.72rem; color:${isReadyNow ? 'var(--ui-muted,#9a9286)' : '#d99a4e'};">
                        ${isReadyNow ? m.sub : 'Ждёт настройки админа'}
                    </div>
                </button>`;
        }).join('');

        // Инструкция для Discord (авто-открыта, пока ссылка не вставлена)
        const discordGuide = BUILD_GUIDE_BOX(
            '📖 Пошаговая инструкция: где взять ссылку Discord (1 минута)',
            !IS_VALID_DISCORD_URL(cfg.discord.webhookUrl),
            `
                <div style="margin-bottom:6px; color:var(--ui-muted,#bbb);">
                    💡 <b>Что такое вебхук?</b> Это просто личная секретная ссылка на ваш текстовый канал в Discord, куда сайт сможет присылать вам сообщения. Никого добавлять на сервер не нужно!
                </div>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">
                    <li>Откройте <b>Discord</b> и перейдите на <b>свой личный сервер</b> (если нет — нажмите слева зелёный <b>«+»</b> → <i>«Свой шаблон» → «Для меня и друзей»</i>, он создастся за 5 секунд и будет виден только вам).</li>
                    <li>Наведите мышку на любой текстовый канал (например, <code>#основной</code>) и нажмите шестерёнку <b>⚙️ «Настроить канал»</b>.</li>
                    <li>В левом меню выберите пункт <b>«Интеграции»</b> → нажмите <b>«Создать вебхук»</b> (или <i>«Вебхуки» → «Новый вебхук»</i>).</li>
                    <li>Нажмите синюю кнопку <b>«Копировать URL вебхука»</b>.</li>
                    <li>Вернитесь сюда, вставьте скопированную ссылку в поле ниже и нажмите <b>«💾 Сохранить выбор»</b> → <b>«🚀 Тест доставки»</b>!</li>
                </ol>
                <div style="margin-top:6px; font-size:0.76rem; color:var(--ui-muted,#aaa);">
                    📱 <i>С телефона: в мобильном приложении Discord пункта «Интеграции» иногда нет — просто откройте <b>discord.com/app</b> в браузере (версия для ПК) и скопируйте ссылку один раз, дальше пуши будут приходить прямо в обычное приложение Discord на телефоне!</i>
                </div>
            `
        );

        // Инструкция для ntfy (авто-открыта, пока имя канала пустое)
        const ntfyTopic = cfg.ntfy.topic || '';
        const ntfyGuide = BUILD_GUIDE_BOX(
            '📖 Пошаговая инструкция: как подключить ntfy (без Discord и без регистрации)',
            !ntfyTopic,
            `
                <div style="margin-bottom:6px; color:var(--ui-muted,#bbb);">
                    💡 <b>ntfy</b> — это бесплатная «получалка уведомлений». Регистрироваться, вводить почту или телефон <b>НЕ нужно</b>.
                </div>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">
                    <li>Нажмите кнопку <b>«🎲 Сгенерировать личный канал»</b> выше — сайт придумает для вас уникальное секретное слово (например, <code>dnd_hero_7k2m9</code>).</li>
                    <li>Нажмите <b>«📋 Копировать»</b> рядом с полем.</li>
                    <li>Установите бесплатное приложение <b>ntfy</b>:
                        <a href="https://play.google.com/store/apps/details?id=io.heckel.ntfy" target="_blank" rel="noopener" style="${linkStyle}">Android (Google Play)</a> •
                        <a href="https://apps.apple.com/app/ntfy/id1625396347" target="_blank" rel="noopener" style="${linkStyle}">iPhone (App Store)</a> •
                        <a href="https://ntfy.sh/app" target="_blank" rel="noopener" style="${linkStyle}">Открыть на ПК в браузере</a>.
                    </li>
                    <li>Откройте ntfy → нажмите <b>«+»</b> (<i>Подписаться на тему / Subscribe to topic</i>) → вставьте скопированное секретное слово → нажмите <b>«Подписаться»</b>.</li>
                    <li>Вернитесь сюда и нажмите <b>«🚀 Тест доставки»</b> — на телефон тут же прилетит проверочное уведомление!</li>
                </ol>
                ${ntfyTopic ? `<div style="margin-top:6px;">⚡ <a href="https://ntfy.sh/${encodeURIComponent(ntfyTopic)}" target="_blank" rel="noopener" style="${linkStyle}">Открыть мой канал «${ESC(ntfyTopic)}» на ntfy.sh прямо сейчас →</a></div>` : ''}
            `
        );

        // Инструкция для PWA / Web Push
        const webPushGuide = BUILD_GUIDE_BOX(
            '📖 Пошаговая инструкция: как включить пуши от самого сайта',
            !(cfg.webPush.enabled && cfg.webPush.endpoint),
            `
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">
                    <li><b>Если вы на ПК или Android (Chrome / Edge):</b> просто нажмите зелёную кнопку <b>«🔔 Подключить Web Push»</b> ниже и в окне браузера нажмите <b>«Разрешить»</b>.</li>
                    <li><b>Если вы на iPhone / iPad:</b> Apple разрешает пуши сайтов только с рабочего стола. Откройте сайт в <b>Safari</b> → нажмите <b>«Поделиться»</b> (внизу по центру) → <b>«На экран „Домой“»</b> → откройте сайт с новой иконки и уже там нажмите <b>«🔔 Подключить Web Push»</b>.</li>
                    <li>Нажмите <b>«🚀 Тест доставки»</b>, чтобы проверить уведомление.</li>
                </ol>
            `
        );

        // Инструкция для Telegram
        const tgBotLink = relay.tgBotUsername
            ? `<a href="https://t.me/${encodeURIComponent(relay.tgBotUsername)}" target="_blank" rel="noopener" style="${linkStyle}">@${ESC(relay.tgBotUsername)}</a>`
            : `<b>боту сайта</b>`;
        const tgGuide = BUILD_GUIDE_BOX(
            '📖 Пошаговая инструкция: где взять Telegram Chat ID (30 секунд)',
            !cfg.telegram.chatId,
            `
                <div style="margin-bottom:6px; color:var(--ui-muted,#bbb);">
                    💡 <b>Chat ID</b> — это просто ваш цифровой номер в Telegram (например, <code>512839104</code>). По обычному @нику боты писать первыми не умеют.
                </div>
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">
                    <li>Откройте чат с ${tgBotLink} в Telegram и нажмите кнопку <b>«Старт» (/start)</b> — это обязательно, иначе бот не сможет вам написать!</li>
                    <li>Бот сразу пришлёт ваш цифровой <b>Chat ID</b>. (Если не прислал — напишите <code>/start</code> вспомогательному боту <a href="https://t.me/userinfobot" target="_blank" rel="noopener" style="${linkStyle}">@userinfobot</a>, он покажет строчку <code>Id: 123456789</code>).</li>
                    <li>Скопируйте эти цифры, вставьте в поле ниже и нажмите <b>«💾 Сохранить выбор»</b> → <b>«🚀 Тест доставки»</b>.</li>
                </ol>
            `
        );

        // Инструкция для Админа (Cloudflare Worker)
        const adminWorkerGuide = BUILD_GUIDE_BOX(
            '📖 Шпаргалка для Админа: как за 5 минут поднять бесплатный Worker',
            !hasRelay,
            `
                <ol style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px;">
                    <li>Зайдите на <a href="https://dash.cloudflare.com" target="_blank" rel="noopener" style="${linkStyle}">dash.cloudflare.com</a> → <b>Workers &amp; Pages</b> → <b>Create Worker</b> → вставьте код из файла <code>cloudflare_worker_relay.js</code> → нажмите <b>Deploy</b> и скопируйте ссылку.</li>
                    <li>Нажмите здесь кнопку <b>«🔑 Сгенерировать VAPID»</b> — сайт сам создаст публичный и приватный ключи.</li>
                    <li>(Для Telegram) Напишите <a href="https://t.me/BotFather" target="_blank" rel="noopener" style="${linkStyle}">@BotFather</a> команду <code>/newbot</code> и скопируйте выданный токен.</li>
                    <li>В Cloudflare Worker откройте <b>Settings → Variables and Secrets</b> и добавьте переменные: <code>VAPID_PUBLIC_KEY</code>, <code>VAPID_PRIVATE_KEY</code>, <code>VAPID_SUBJECT</code> (напр. <code>mailto:test@example.com</code>) и <code>TG_BOT_TOKEN</code>.</li>
                    <li>Вставьте URL воркера и @имя бота ниже → нажмите <b>«🔍 Проверить воркер»</b> → <b>«💾 Сохранить для всего сайта»</b>.</li>
                </ol>
            `
        );

        return `
            <div style="display:flex; flex-direction:column; gap:11px; text-align:left;">
                <!-- ШАГ 1: ВЫБОР СПОСОБА ПОЛУЧЕНИЯ -->
                <div style="${cardStyle} border-color:var(--ui-border-strong,#695c4c);">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <div>
                            <b style="color:var(--ui-accent,#d2b278); font-size:0.96rem;">1. Как вы хотите получать уведомления, когда сайт закрыт?</b>
                            <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                                Выберите удобный вариант — подробная инструкция «куда нажимать» появится сразу под выбором.
                            </div>
                        </div>
                        ${mode !== 'none' ? `<button class="btn-small btn-save" onclick="EXT_TEST_MY_CHANNELS()">🚀 Тест доставки</button>` : ''}
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:7px; margin-top:2px;">
                        ${modeCards}
                    </div>
                </div>

                <!-- ШАГ 2: НАСТРОЙКА ВЫБРАННОГО КАНАЛА + ПОШАГОВАЯ ИНСТРУКЦИЯ -->
                ${mode === 'none' ? `
                    <div style="${cardStyle} text-align:center; padding:18px; color:var(--ui-muted,#aaa);">
                        🔕 Внешние уведомления отключены. Вы будете видеть новые сообщения только когда сами откроете сайт.<br>
                        <small style="margin-top:4px;">Чтобы не пропускать личку и созыв на игры, выберите <b>💬 Discord</b> или <b>📱 ntfy (Телефон)</b> выше — настройка занимает 1 минуту по шагам.</small>
                    </div>` : ''}

                ${showDiscord ? `
                    <div style="${cardStyle}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${mode === 'multi'
                                ? `<label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:var(--ui-accent,#e6c88c);"><input type="checkbox" id="ext-dc-on" ${cfg.discord.enabled ? 'checked' : ''} style="width:auto;"><span>💬 Discord Webhook</span></label>`
                                : `<b style="color:var(--ui-accent,#e6c88c);">2. Настройка 💬 Discord (работает сразу!)</b>`}
                        </div>
                        ${discordGuide}
                        <input type="url" id="ext-dc-url" value="${ESC(cfg.discord.webhookUrl)}"
                            oninput="EXT_LIVE_VALIDATE('discord', this.value)"
                            placeholder="Вставьте сюда ссылку вида https://discord.com/api/webhooks/..." style="${inpStyle} width:100%;">
                        <div id="ext-dc-hint" style="font-size:0.77rem;">${cfg.discord.webhookUrl ? (IS_VALID_DISCORD_URL(cfg.discord.webhookUrl) ? '<span style="color:#86efac;">✅ Ссылка вебхука Discord подключена.</span>' : '<span style="color:#f87171;">⚠️ Проверьте ссылку — должна начинаться с https://discord.com/api/webhooks/...</span>') : ''}</div>
                    </div>` : ''}

                ${showNtfy ? `
                    <div style="${cardStyle}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                            ${mode === 'multi'
                                ? `<label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:#86efac;"><input type="checkbox" id="ext-ntfy-on" ${cfg.ntfy.enabled ? 'checked' : ''} style="width:auto;"><span>📱 ntfy (Телефон / ПК)</span></label>`
                                : `<b style="color:#86efac;">2. Настройка 📱 ntfy (телефон/ПК без Discord!)</b>`}
                            <button class="btn-small btn-save" onclick="EXT_GEN_NTFY_TOPIC()">🎲 Сгенерировать личный канал</button>
                        </div>
                        ${ntfyGuide}
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <input type="text" id="ext-ntfy-topic" value="${ESC(ntfyTopic)}"
                                oninput="EXT_LIVE_VALIDATE('ntfy', this.value)"
                                placeholder="Нажмите «Сгенерировать» или введите своё секретное слово..." style="${inpStyle} flex:1; min-width:190px;">
                            <input type="hidden" id="ext-ntfy-srv" value="${ESC(cfg.ntfy.server || 'https://ntfy.sh')}">
                            ${ntfyTopic ? `<button class="btn-small" onclick="EXT_COPY_TEXT('${ESC_JS(ntfyTopic)}')">📋 Копировать</button>` : ''}
                        </div>
                        <div id="ext-ntfy-hint" style="font-size:0.77rem;">${ntfyTopic ? '<span style="color:#86efac;">✅ Личный канал задан. Подпишитесь на него в приложении ntfy и нажмите «🚀 Тест доставки».</span>' : ''}</div>
                    </div>` : ''}

                ${showWebPush ? `
                    <div style="${cardStyle}">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                            <div>
                                <b style="color:var(--ui-accent,#e6c88c);">🔔 Пуши прямо от сайта (PWA — без сторонних приложений)</b>
                                <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                                    Статус: ${cfg.webPush.enabled && cfg.webPush.endpoint ? '<b style="color:#86efac;">✅ Подписан на этом устройстве</b>' : (hasVapid ? 'Готово к подключению — нажмите кнопку справа' : '⏳ Ждёт настройки Worker от Админа')}
                                </div>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                <button class="btn-small" onclick="EXT_INSTALL_PWA()">📲 На экран «Домой»</button>
                                ${cfg.webPush.enabled && cfg.webPush.endpoint
                                    ? `<button class="btn-small btn-danger" onclick="EXT_DISABLE_WEB_PUSH()">Отключить Push</button>`
                                    : `<button class="btn-small btn-save" onclick="EXT_ENABLE_WEB_PUSH()">🔔 Подключить Web Push</button>`}
                            </div>
                        </div>
                        ${webPushGuide}
                    </div>` : ''}

                ${showTelegram ? `
                    <div style="${cardStyle}">
                        ${mode === 'multi'
                            ? `<label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; color:var(--ui-accent,#e6c88c);"><input type="checkbox" id="ext-tg-on" ${cfg.telegram.enabled ? 'checked' : ''} style="width:auto;"><span>🤖 Telegram-бот ${relay.tgBotUsername ? `(@${ESC(relay.tgBotUsername)})` : ''}</span></label>`
                            : `<b style="color:var(--ui-accent,#e6c88c);">2. Настройка 🤖 Telegram-бота ${relay.tgBotUsername ? `(@${ESC(relay.tgBotUsername)})` : ''}</b>`}
                        ${!hasRelay ? '<div style="font-size:0.78rem; color:#f59e0b;">⏳ Администратор ещё не подключил Telegram-бота к сайту — пока можно выбрать <b>💬 Discord</b> или <b>📱 ntfy</b>.</div>' : ''}
                        ${tgGuide}
                        <input type="text" id="ext-tg-chatid" value="${ESC(cfg.telegram.chatId)}"
                            oninput="EXT_LIVE_VALIDATE('telegram', this.value)"
                            placeholder="Вставьте сюда цифровой Chat ID (например: 512839104)" style="${inpStyle} width:100%;">
                        <div id="ext-tg-hint" style="font-size:0.77rem;"></div>
                    </div>` : ''}

                <!-- ШАГ 3: О ЧЁМ УВЕДОМЛЯТЬ И ТИХИЕ ЧАСЫ -->
                ${mode !== 'none' ? `
                    <div style="${cardStyle}">
                        <b style="color:var(--ui-accent,#d2b278); font-size:0.88rem;">3. О чём присылать уведомления и защита от спама</b>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; font-size:0.8rem;">
                            <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-dm" ${cfg.events.dm ? 'checked' : ''} style="width:auto;"> ✉️ Личка</label>
                            <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-inv" ${cfg.events.invites ? 'checked' : ''} style="width:auto;"> 📨 Инвайты / Друзья / LFG</label>
                            <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-forum" ${cfg.events.forum ? 'checked' : ''} style="width:auto;"> 🏛️ Ответы на форуме / @упоминания</label>
                            <label style="display:inline-flex; align-items:center; gap:5px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:4px 8px; border-radius:7px; cursor:pointer;"><input type="checkbox" id="ext-ev-sess" ${cfg.events.session ? 'checked' : ''} style="width:auto;"> 📣 Созыв на сессию от ГМ</label>
                        </div>
                        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:0.82rem;">
                            <input type="checkbox" id="ext-only-off" ${cfg.onlyWhenOffline ? 'checked' : ''} style="width:auto;">
                            <span>Присылать только когда я <b>не онлайн</b> на сайте (чтобы не дублировать)</span>
                        </label>
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.82rem; padding-top:4px; border-top:1px dashed var(--ui-border,#3e372f);">
                            <label style="display:flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" id="ext-qh-on" ${cfg.quietHours.enabled ? 'checked' : ''} style="width:auto;"> 🌙 Тихие часы (не тревожить ночью):</label>
                            <input type="time" id="ext-qh-start" value="${ESC(cfg.quietHours.start)}" style="${inpStyle} padding:3px 6px;">
                            <span>—</span>
                            <input type="time" id="ext-qh-end" value="${ESC(cfg.quietHours.end)}" style="${inpStyle} padding:3px 6px;">
                        </div>
                    </div>` : ''}

                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    ${isAdm ? `<button class="btn-small" onclick="window._extNotifUi.showAdminRelay=!window._extNotifUi.showAdminRelay; EXT_REFRESH_PROFILE_PANEL();">🛡️ Сервер Worker / VAPID (Админ)</button>` : '<span></span>'}
                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                        ${mode !== 'none' ? `<button class="btn-small" onclick="EXT_TEST_MY_CHANNELS()">🚀 Тест доставки</button>` : ''}
                        <button class="btn-save" style="padding:8px 18px;" onclick="EXT_SAVE_MY_FORM(false)">💾 Сохранить выбор</button>
                    </div>
                </div>

                ${isAdm && window._extNotifUi.showAdminRelay ? `
                    <div style="${cardStyle} border-color:var(--ui-border-strong,#695c4c);">
                        <b style="color:var(--ui-accent,#e6c88c);">🛡️ Подключение Cloudflare Worker (для Web Push и Telegram)</b>
                        ${adminWorkerGuide}
                        <input type="url" id="ext-adm-worker" value="${ESC(relay.workerUrl)}" placeholder="https://dnd-push.your-name.workers.dev" style="${inpStyle} width:100%;">
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <input type="text" id="ext-adm-vapid" value="${ESC(relay.vapidPublicKey)}" placeholder="VAPID Public Key (начинается на B...)" style="${inpStyle} flex:1; min-width:200px;">
                            <button class="btn-small" onclick="EXT_GEN_VAPID_KEYS()">🔑 Сгенерировать VAPID</button>
                        </div>
                        ${pair ? `
                            <div style="background:var(--ui-panel,#221f1c); border:1px dashed var(--ui-border-strong,#695c4c); border-radius:7px; padding:8px; font-size:0.76rem; word-break:break-all;">
                                <b>Публичный (уже подставлен выше):</b><br><code>${ESC(pair.pub)}</code><br><br>
                                <b style="color:#f59e0b;">Приватный (вставьте ТОЛЬКО в Secrets Cloudflare Worker!):</b><br><code>${ESC(pair.priv)}</code>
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

    function DESCRIBE_COMBINED_STATUS() {
        const snOn = !(window._snPrefs && window._snPrefs.enabled === false);
        const sitePart = snOn ? 'на сайте вкл.' : 'на сайте выкл.';
        return `${sitePart} • ${DESCRIBE_MY_CHANNEL_SHORT()}`;
    }

    window.EXT_BUILD_PROFILE_PANEL_HTML = function() {
        return `
            <div id="ext-notif-profile-host" style="display:flex; flex-direction:column; gap:10px; text-align:left;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:10px 13px;">
                    <div>
                        <b style="color:var(--ui-accent,#e6c88c); font-size:0.95rem;">📡 Уведомления вне сайта (когда вкладка закрыта)</b>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#aaa); margin-top:2px;">
                            Текущий канал: <b style="color:var(--ui-text,#eee);">${ESC(DESCRIBE_MY_CHANNEL_SHORT())}</b>
                        </div>
                    </div>
                </div>
                ${BUILD_EXT_NOTIF_HTML()}
            </div>`;
    };

    window.RENDER_EXT_NOTIF_SETTINGS_MODAL = function() {
        const cont = document.getElementById('ext-notif-settings-content');
        if (!cont) return;
        const siteHtml = (typeof window.SN_BUILD_PROFILE_SETTINGS_HTML === 'function')
            ? window.SN_BUILD_PROFILE_SETTINGS_HTML()
            : '';
        cont.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:12px;">
                <h2 style="margin:0; border:none; padding:0; font-size:1.18rem;">🔔 Настройки уведомлений</h2>
                <button class="btn-small" onclick="document.getElementById('ext-notif-settings-modal').classList.remove('active')">✕</button>
            </div>
            <div style="max-height:74vh; overflow-y:auto; padding-right:4px; display:flex; flex-direction:column; gap:12px;">
                ${siteHtml}
                ${window.EXT_BUILD_PROFILE_PANEL_HTML()}
            </div>
        `;
    };

    window.EXT_REFRESH_PROFILE_PANEL = function() {
        const host = document.getElementById('ext-notif-profile-host');
        if (host) {
            host.outerHTML = window.EXT_BUILD_PROFILE_PANEL_HTML();
        }
        INJECT_PROFILE_CHANNEL_STRIP();
    };

    window.EXT_REFRESH_PROFILE_STRIP = function() {
        INJECT_PROFILE_CHANNEL_STRIP();
    };

    function RENDER_EXT_IF_OPEN() {
        if (document.getElementById('ext-notif-settings-modal')?.classList.contains('active')) {
            window.EXT_REFRESH_PROFILE_PANEL();
        } else {
            INJECT_PROFILE_CHANNEL_STRIP();
        }
    }

    window.OPEN_EXTERNAL_NOTIF_MODAL = function() {
        const feedModal = document.getElementById('site-notif-modal');
        if (feedModal) feedModal.classList.remove('active');
        let m = document.getElementById('ext-notif-settings-modal');
        if (!m) {
            m = document.createElement('div');
            m.className = 'modal';
            m.id = 'ext-notif-settings-modal';
            m.style.zIndex = '96450';
            m.innerHTML = `<div class="modal-content" id="ext-notif-settings-content" style="max-width:740px; width:96%; padding:16px 18px;"></div>`;
            m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
            document.body.appendChild(m);
        }
        m.classList.add('active');
        window.RENDER_EXT_NOTIF_SETTINGS_MODAL();
    };

    function INJECT_PROFILE_CHANNEL_STRIP() {
        if (CUR_ROOM() || window._hubMainTab !== 'profile' || window._hubEditingProfile) return;
        const panel = document.querySelector('#lobby-screen .hub-shell > .panel');
        if (!panel) return;
        const banner = panel.querySelector('.hub-profile-banner');
        if (!banner) return;

        let strip = document.getElementById('ext-prof-notif-strip');
        if (!strip) {
            strip = document.createElement('div');
            strip.id = 'ext-prof-notif-strip';
            strip.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; padding:8px 12px; margin-bottom:12px; font-size:0.82rem; text-align:left;';
            const subTabs = panel.querySelector('[data-pp-subtabs]');
            if (subTabs) subTabs.before(strip);
            else banner.after(strip);
        }
        strip.innerHTML = `
            <span style="color:var(--ui-muted,#aaa);">🔔 <b>Уведомления:</b> <span style="color:var(--ui-accent,#e6c88c);">${ESC(DESCRIBE_COMBINED_STATUS())}</span></span>
            <button class="btn-small" onclick="OPEN_EXTERNAL_NOTIF_MODAL()">⚙️ Настроить</button>
        `;
    }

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

    const _ORIG_TF_REP_EXT = window.TF_SUBMIT_REPLY;
    if (typeof _ORIG_TF_REP_EXT === 'function') {
        window.TF_SUBMIT_REPLY = function(threadId) {
            const t = window._forumThreads && window._forumThreads[threadId];
            const txt = (document.getElementById('tf-reply-text')?.value || '').trim();
            const r = _ORIG_TF_REP_EXT.apply(this, arguments);
            if (!t || !txt) return r;

            const myKey = CUR_LOGIN();
            const notified = new Set([myKey]);
            const authKey = SAFE_KEY(t.authorLogin);
            if (authKey && !notified.has(authKey)) {
                notified.add(authKey);
                window.DISPATCH_EXTERNAL_NOTIFICATION(authKey, {
                    cat: 'forum',
                    title: `🏛️ Ответ в теме «${t.title}»`,
                    body: `${MY_DISPLAY_NAME()}: ${txt.slice(0, 200)}`
                });
            }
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
            INJECT_PROFILE_CHANNEL_STRIP();
            return r;
        };
    }

    LOAD_LOCAL_CACHES();
    REGISTER_SW_SAFE();
    SYNC_CLOUD_CONFIGS();
    INJECT_GM_SUMMON_BTN();
    INJECT_PROFILE_CHANNEL_STRIP();
})();
