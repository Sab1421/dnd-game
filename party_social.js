// ================================================================
// 🤝 ДРУЗЬЯ, ПРИГЛАШЕНИЯ В КАМПАНИИ И ДОСКА НАБОРА В ПАРТИЮ (LFG)
// Файл: party_social.js
// Интегрируется с home_hub.js, profile_plus.js, room_rules.js и ui_settings.js
// ================================================================
(function INIT_PARTY_SOCIAL_SYSTEM() {
    const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";

    const ESC = s => String(s || '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

    const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
    const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_ADMIN_NOW = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

    const LFG_FORMATS = [
        'Кампания (долгая)',
        'Ваншот (1–2 сессии)',
        'Текстовая / Форумная',
        'Голос + Карта',
        'Для новичков D&D'
    ];

    window._psFriends = {};       // { [peerKey]: { peer, status: 'friends'|'pending_in'|'pending_out', ts } }
    window._psInvites = {};       // { [invId]: { id, fromLogin, fromName, toLogin, roomCode, roomName, roleHint, note, ts } }
    window._psLfgPosts = [];      // [ { id, hostLogin, hostName, kind, title, roomCode, roomName, format, levelRange, schedule, slotsMax, desc, createdAt, ts, applicants } ]
    window._psUi = {
        tab: 'friends',           // 'friends' | 'invites' | 'lfg'
        friendSearch: '',
        lfgFilter: 'all',         // 'all' | 'gm_lf_players' | 'player_lf_gm' | 'mine'
        showLfgForm: false,
        applyingLfgId: null,
        presetInvitePeer: '',
        presetInviteRoom: ''
    };

    let boundOwnerKey = '';
    let friendsRef = null;
    let invitesRef = null;
    let lfgRef = null;
    let lfgBound = false;
    let initialFriendsLoaded = false;
    let initialInvitesLoaded = false;
    let psToastTimer = null;

    // ================================================================
    // 1. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ПРОФИЛЕЙ И ОНЛАЙН-СТАТУСА
    // ================================================================
    function GET_USER_INFO(loginKey) {
        const key = SAFE_KEY(loginKey);
        const accounts = (typeof GET_ACCOUNTS === 'function') ? GET_ACCOUNTS() : {};
        const acc = accounts[key] || {};
        const prof = (window._hubProfilesCache && window._hubProfilesCache[key]) || {};
        return {
            login: key,
            displayName: prof.displayName || acc.displayName || acc.login || loginKey || 'Игрок',
            avatar: prof.avatar || '',
            status: prof.status || '☕ В таверне'
        };
    }

    function GET_USER_PRESENCE(loginKey) {
        const key = SAFE_KEY(loginKey);
        if (!key) return { online: false, where: 'Не в сети' };
        if (key === CUR_LOGIN()) {
            const rc = CUR_ROOM();
            return { online: true, where: rc ? `В комнате #${rc}` : 'На Главной' };
        }
        const entries = Object.values(window._hubOnlineUsers || {}).filter(u => u && SAFE_KEY(u.login) === key);
        if (!entries.length) return { online: false, where: 'Не в сети' };
        const latest = entries.sort((a, b) => (b.ts || 0) - (a.ts || 0))[0];
        return { online: true, where: latest.where || 'В сети' };
    }

    function GET_MY_HEROES() {
        const u = CUR_USER();
        const cs = (typeof GC === 'function') ? GC() : [];
        if (!u) return [];
        return cs.filter(c => c && (typeof IS_MY_HERO === 'function' ? IS_MY_HERO(c, u) : SAFE_KEY(c.owner) === CUR_LOGIN()));
    }

    function COUNT_SOCIAL_BADGES() {
        const myKey = CUR_LOGIN();
        if (!myKey) return 0;
        const inReqs = Object.values(window._psFriends || {}).filter(f => f && f.status === 'pending_in').length;
        const invCnt = Object.values(window._psInvites || {}).filter(i => i && i.id).length;
        let lfgPending = 0;
        (window._psLfgPosts || []).forEach(p => {
            if (SAFE_KEY(p.hostLogin) === myKey && p.applicants && typeof p.applicants === 'object') {
                lfgPending += Object.values(p.applicants).filter(a => a && a.status === 'pending').length;
            }
        });
        return inReqs + invCnt + lfgPending;
    }

    function SHOW_SOCIAL_TOAST(title, subtitle, targetTab) {
        let box = document.getElementById('ps-social-toast');
        if (!box) {
            box = document.createElement('div');
            box.id = 'ps-social-toast';
            box.style.cssText = [
                'position:fixed', 'bottom:92px', 'right:20px', 'max-width:340px',
                'background:var(--ui-panel,#221f1c)', 'border:2px solid var(--ui-accent,#d2b278)',
                'border-radius:11px', 'padding:11px 14px', 'color:var(--ui-text,#e5e0d7)',
                'box-shadow:0 12px 30px rgba(0,0,0,0.88)', 'z-index:96150',
                'cursor:pointer', 'text-align:left'
            ].join(';');
            document.body.appendChild(box);
        }
        box.innerHTML = `
            <div style="font-size:0.8rem; color:var(--ui-accent,#d2b278); font-weight:700; margin-bottom:3px;">${ESC(title)}</div>
            <div style="font-size:0.86rem; line-height:1.35;">${ESC(subtitle)}</div>
        `;
        box.style.display = 'block';
        box.onclick = () => {
            box.style.display = 'none';
            window.OPEN_PARTY_SOCIAL_MODAL(targetTab || 'friends');
        };
        if (psToastTimer) clearTimeout(psToastTimer);
        psToastTimer = setTimeout(() => { if (box) box.style.display = 'none'; }, 6500);
    }

    // ================================================================
    // 2. СИНХРОНИЗАЦИЯ С FIREBASE (ДРУЗЬЯ, ИНВАЙТЫ, ДОСКА LFG)
    // ================================================================
    function SYNC_PARTY_SOCIAL_CLOUD() {
        const myKey = CUR_LOGIN();

        // 1. Общая доска набора LFG (доступна всем авторизованным)
        if (!lfgBound) {
            fetch(`${FB_ROOT}/lfg_board.json`)
                .then(r => r.ok ? r.json() : null)
                .then(val => {
                    if (!lfgBound) {
                        window._psLfgPosts = Object.values(val || {}).filter(x => x && x.id).sort((a, b) => (b.ts || 0) - (a.ts || 0));
                        REFRESH_SOCIAL_UI_SAFE();
                    }
                }).catch(() => {});

            const attachLfg = () => {
                if (lfgBound) return true;
                if (window.firebase && firebase.apps && firebase.apps.length) {
                    lfgBound = true;
                    lfgRef = firebase.database().ref('campaign_v2/lfg_board');
                    lfgRef.on('value', snap => {
                        const val = snap.val();
                        window._psLfgPosts = (val && typeof val === 'object')
                            ? Object.values(val).filter(x => x && x.id).sort((a, b) => (b.ts || 0) - (a.ts || 0))
                            : [];
                        UPDATE_SOCIAL_BADGES();
                        REFRESH_SOCIAL_UI_SAFE();
                    });
                    return true;
                }
                return false;
            };
            if (!attachLfg()) {
                const t = setInterval(() => { if (attachLfg()) clearInterval(t); }, 700);
                setTimeout(() => clearInterval(t), 20000);
            }
        }

        // 2. Персональные ветки друзей и приглашений
        if (myKey === boundOwnerKey && (!myKey || (friendsRef && invitesRef))) return;

        if (friendsRef) { friendsRef.off(); friendsRef = null; }
        if (invitesRef) { invitesRef.off(); invitesRef = null; }
        boundOwnerKey = myKey;
        initialFriendsLoaded = false;
        initialInvitesLoaded = false;
        window._psFriends = {};
        window._psInvites = {};

        if (!myKey) {
            UPDATE_SOCIAL_BADGES();
            return;
        }

        Promise.all([
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(myKey)}.json`).then(r => r.ok ? r.json() : null).catch(() => null),
            fetch(`${FB_ROOT}/room_invites/${encodeURIComponent(myKey)}.json`).then(r => r.ok ? r.json() : null).catch(() => null)
        ]).then(([frData, invData]) => {
            if (boundOwnerKey !== myKey) return;
            if (!friendsRef) window._psFriends = (frData && typeof frData === 'object') ? frData : {};
            if (!invitesRef) window._psInvites = (invData && typeof invData === 'object') ? invData : {};
            UPDATE_SOCIAL_BADGES();
            REFRESH_SOCIAL_UI_SAFE();
        });

        const attachPersonal = () => {
            if (boundOwnerKey !== myKey || (friendsRef && invitesRef)) return true;
            if (window.firebase && firebase.apps && firebase.apps.length) {
                const root = firebase.database().ref('campaign_v2');

                friendsRef = root.child(`user_friends/${myKey}`);
                friendsRef.on('value', snap => {
                    if (boundOwnerKey !== myKey) return;
                    const prev = window._psFriends || {};
                    const next = snap.val() || {};
                    window._psFriends = next;

                    if (initialFriendsLoaded) {
                        Object.values(next).forEach(item => {
                            if (!item || !item.peer) return;
                            const oldItem = prev[item.peer];
                            if (item.status === 'pending_in' && (!oldItem || oldItem.status !== 'pending_in')) {
                                const info = GET_USER_INFO(item.peer);
                                SHOW_SOCIAL_TOAST('🤝 Новая заявка в друзья', `${info.displayName} (@${item.peer}) хочет добавить вас в друзья`, 'friends');
                            } else if (item.status === 'friends' && oldItem && oldItem.status === 'pending_out') {
                                const info = GET_USER_INFO(item.peer);
                                SHOW_SOCIAL_TOAST('✅ Заявка принята', `${info.displayName} теперь в вашем списке друзей!`, 'friends');
                            }
                        });
                    }
                    initialFriendsLoaded = true;
                    UPDATE_SOCIAL_BADGES();
                    REFRESH_SOCIAL_UI_SAFE();
                });

                invitesRef = root.child(`room_invites/${myKey}`);
                invitesRef.on('value', snap => {
                    if (boundOwnerKey !== myKey) return;
                    const prev = window._psInvites || {};
                    const next = snap.val() || {};
                    window._psInvites = next;

                    if (initialInvitesLoaded) {
                        Object.values(next).forEach(inv => {
                            if (inv && inv.id && !prev[inv.id]) {
                                SHOW_SOCIAL_TOAST(
                                    `📨 Приглашение в комнату #${inv.roomCode}`,
                                    `${inv.fromName || inv.fromLogin} зовёт в «${inv.roomName || 'Кампанию'}»`,
                                    'invites'
                                );
                            }
                        });
                    }
                    initialInvitesLoaded = true;
                    UPDATE_SOCIAL_BADGES();
                    REFRESH_SOCIAL_UI_SAFE();
                });

                return true;
            }
            return false;
        };

        if (!attachPersonal()) {
            const t = setInterval(() => { if (attachPersonal()) clearInterval(t); }, 700);
            setTimeout(() => clearInterval(t), 20000);
        }
    }

    function REFRESH_SOCIAL_UI_SAFE() {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (document.getElementById('party-social-modal')?.classList.contains('active')) {
            RENDER_PARTY_SOCIAL_MODAL();
        }
        RENDER_HOME_LFG_WIDGET();
    }

    // ================================================================
    // 3. ДЕЙСТВИЯ: ДРУЗЬЯ (ДОБАВИТЬ / ПРИНЯТЬ / УДАЛИТЬ)
    // ================================================================
    window.PS_SEND_FRIEND_REQUEST = function(targetLogin) {
        const myKey = CUR_LOGIN();
        const peerKey = SAFE_KEY(targetLogin);
        if (!myKey || !peerKey || myKey === peerKey) return;

        const existing = window._psFriends[peerKey];
        if (existing && (existing.status === 'friends' || existing.status === 'pending_out')) return;
        if (existing && existing.status === 'pending_in') {
            window.PS_ACCEPT_FRIEND_REQUEST(peerKey);
            return;
        }

        const now = Date.now();
        const myRec = { peer: peerKey, status: 'pending_out', ts: now };
        const peerRec = { peer: myKey, status: 'pending_in', ts: now };

        window._psFriends[peerKey] = myRec;
        UPDATE_SOCIAL_BADGES();
        REFRESH_SOCIAL_UI_SAFE();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            const root = firebase.database().ref('campaign_v2');
            root.child(`user_friends/${myKey}/${peerKey}`).set(myRec).catch(() => {});
            root.child(`user_friends/${peerKey}/${myKey}`).set(peerRec).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(myKey)}/${encodeURIComponent(peerKey)}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(myRec) }).catch(() => {});
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(peerKey)}/${encodeURIComponent(myKey)}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(peerRec) }).catch(() => {});
        }
    };

    window.PS_ACCEPT_FRIEND_REQUEST = function(peerLogin) {
        const myKey = CUR_LOGIN();
        const peerKey = SAFE_KEY(peerLogin);
        if (!myKey || !peerKey) return;

        const now = Date.now();
        const myRec = { peer: peerKey, status: 'friends', ts: now };
        const peerRec = { peer: myKey, status: 'friends', ts: now };

        window._psFriends[peerKey] = myRec;
        UPDATE_SOCIAL_BADGES();
        REFRESH_SOCIAL_UI_SAFE();

        if (typeof window.PP_ADD_XP === 'function') {
            window.PP_ADD_XP(10, `Новый друг: @${peerKey}`);
        }

        if (window.firebase && firebase.apps && firebase.apps.length) {
            const root = firebase.database().ref('campaign_v2');
            root.child(`user_friends/${myKey}/${peerKey}`).set(myRec).catch(() => {});
            root.child(`user_friends/${peerKey}/${myKey}`).set(peerRec).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(myKey)}/${encodeURIComponent(peerKey)}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(myRec) }).catch(() => {});
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(peerKey)}/${encodeURIComponent(myKey)}.json`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(peerRec) }).catch(() => {});
        }
    };

    window.PS_REMOVE_FRIEND = function(peerLogin) {
        const myKey = CUR_LOGIN();
        const peerKey = SAFE_KEY(peerLogin);
        if (!myKey || !peerKey) return;

        delete window._psFriends[peerKey];
        UPDATE_SOCIAL_BADGES();
        REFRESH_SOCIAL_UI_SAFE();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            const root = firebase.database().ref('campaign_v2');
            root.child(`user_friends/${myKey}/${peerKey}`).remove().catch(() => {});
            root.child(`user_friends/${peerKey}/${myKey}`).remove().catch(() => {});
        } else {
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(myKey)}/${encodeURIComponent(peerKey)}.json`, { method: 'DELETE' }).catch(() => {});
            fetch(`${FB_ROOT}/user_friends/${encodeURIComponent(peerKey)}/${encodeURIComponent(myKey)}.json`, { method: 'DELETE' }).catch(() => {});
        }
    };

    // ================================================================
    // 4. ДЕЙСТВИЯ: ПРИГЛАШЕНИЯ В КОМНАТУ (ОТПРАВКА И БЫСТРЫЙ ВХОД)
    // ================================================================
    function DISPATCH_ROOM_INVITE(toLogin, roomCode, note, roleHint = 'player') {
        const u = CUR_USER();
        const myKey = CUR_LOGIN();
        const peerKey = SAFE_KEY(toLogin);
        const rc = String(roomCode || '').trim();
        if (!u || !myKey || !peerKey || !rc || myKey === peerKey) return false;

        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const roomObj = rooms.find(r => String(r.code) === rc);
        const roomName = roomObj ? roomObj.name : `Кампания #${rc}`;
        const meInfo = GET_USER_INFO(myKey);
        const now = Date.now();
        const id = 'inv_' + now + '_' + Math.random().toString(36).slice(2, 6);

        const inv = {
            id,
            fromLogin: myKey,
            fromName: meInfo.displayName,
            toLogin: peerKey,
            roomCode: rc,
            roomName,
            roleHint,
            note: String(note || '').trim().slice(0, 220),
            ts: now
        };

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/room_invites/${peerKey}/${id}`).set(inv).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/room_invites/${encodeURIComponent(peerKey)}/${encodeURIComponent(id)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inv)
            }).catch(() => {});
        }
        return true;
    }

    window.PS_SEND_INVITE_FROM_FORM = function() {
        const peerRaw = (document.getElementById('ps-inv-target-inp')?.value || '').trim().replace(/^@/, '');
        const rc = (document.getElementById('ps-inv-room-sel')?.value || '').trim();
        const note = (document.getElementById('ps-inv-note-inp')?.value || '').trim();

        const peerKey = SAFE_KEY(peerRaw);
        if (!peerKey || peerKey === CUR_LOGIN()) {
            showMessage('⚠️ Укажите игрока', 'Выберите друга из списка или введите корректный @логин игрока.');
            return;
        }
        if (!rc) {
            showMessage('⚠️ Выберите комнату', 'Укажите комнату кампании, в которую хотите пригласить игрока.');
            return;
        }
        if (DISPATCH_ROOM_INVITE(peerKey, rc, note, 'player')) {
            const noteEl = document.getElementById('ps-inv-note-inp');
            if (noteEl) noteEl.value = '';
            showMessage('📨 Приглашение отправлено!', `Игрок <b>@${ESC(peerKey)}</b> получил приглашение в комнату <b>#${ESC(rc)}</b>.`);
        }
    };

    window.PS_ACCEPT_ROOM_INVITE = function(invId) {
        const myKey = CUR_LOGIN();
        const inv = window._psInvites[invId];
        if (!myKey || !inv) return;

        const rc = String(inv.roomCode || '');
        const heroSel = document.getElementById(`ps-inv-hero-${invId}`);
        const chosenHeroId = heroSel ? heroSel.value : '';

        if (!rc) return;

        const modal = document.getElementById('party-social-modal');
        if (modal) modal.classList.remove('active');

        // Если пригласили как со-мастера и есть права ГМ на комнату
        if (inv.roleHint === 'gm' && typeof window.CAN_USER_GM_ROOM === 'function' && window.CAN_USER_GM_ROOM(rc) && typeof ENTER_ROOM_AS_GM === 'function') {
            ENTER_ROOM_AS_GM(rc);
            const session = typeof GET_SESSION === 'function' ? GET_SESSION() : null;
            if (session?.role === 'gm' && String(session.roomCode) === rc) {
                window.PS_DECLINE_ROOM_INVITE(invId, true);
            }
            return;
        }

        // Иначе входим как Игрок выбранным персонажем
        const heroes = GET_MY_HEROES();
        const hero = heroes.find(h => h.id === chosenHeroId) || heroes[0];
        if (!hero) {
            window._hubMainTab = 'play';
            window._lobbyStep = 'player_chars';
            window._charCreateTab = 'create';
            if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML();
            showMessage('🛡️ Создайте персонажа', `Приглашение в комнату <b>#${ESC(rc)}</b> принято! Сначала создайте героя (или возьмите шаблон), затем выберите комнату #${ESC(rc)}.`);
            return;
        }

        window._selectedBaseHeroId = hero.id;
        window._openSheetAfterJoin = false;
        if (typeof PLAYER_JOIN_SELECTED_ROOM === 'function') {
            PLAYER_JOIN_SELECTED_ROOM(rc);
            const session = typeof GET_SESSION === 'function' ? GET_SESSION() : null;
            if (session?.role === 'player' && String(session.roomCode) === rc &&
                String(session.heroId) === String(hero.id)) {
                window.PS_DECLINE_ROOM_INVITE(invId, true);
            }
        }
    };

    window.PS_DECLINE_ROOM_INVITE = function(invId, silent = false) {
        const myKey = CUR_LOGIN();
        if (!myKey || !invId) return;
        delete window._psInvites[invId];
        UPDATE_SOCIAL_BADGES();
        if (!silent) REFRESH_SOCIAL_UI_SAFE();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/room_invites/${myKey}/${invId}`).remove().catch(() => {});
        } else {
            fetch(`${FB_ROOT}/room_invites/${encodeURIComponent(myKey)}/${encodeURIComponent(invId)}.json`, { method: 'DELETE' }).catch(() => {});
        }
    };

    // ================================================================
    // 5. ДЕЙСТВИЯ: ДОСКА НАБОРА В ПАРТИЮ (LFG)
    // ================================================================
    window.PS_CREATE_LFG_POST = function() {
        const u = CUR_USER();
        const myKey = CUR_LOGIN();
        if (!u || !myKey) return;

        const kind = document.getElementById('ps-lfg-kind')?.value === 'player_lf_gm' ? 'player_lf_gm' : 'gm_lf_players';
        const title = (document.getElementById('ps-lfg-title')?.value || '').trim();
        const rc = (document.getElementById('ps-lfg-room')?.value || '').trim();
        const format = document.getElementById('ps-lfg-format')?.value || LFG_FORMATS[0];
        const levelRange = (document.getElementById('ps-lfg-levels')?.value || '1–5 ур.').trim();
        const schedule = (document.getElementById('ps-lfg-schedule')?.value || '').trim();
        const slotsMax = Math.max(1, Math.min(12, parseInt(document.getElementById('ps-lfg-slots')?.value, 10) || 4));
        const desc = (document.getElementById('ps-lfg-desc')?.value || '').trim();

        if (!title) {
            showMessage('⚠️ Введите заголовок', 'Укажите название кампании или ваншота для набора.');
            return;
        }

        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const rObj = rc ? rooms.find(r => String(r.code) === rc) : null;
        const meInfo = GET_USER_INFO(myKey);
        const now = Date.now();
        const id = 'lfg_' + now + '_' + Math.random().toString(36).slice(2, 6);

        const post = {
            id,
            hostLogin: myKey,
            hostName: meInfo.displayName,
            kind,
            title: title.slice(0, 110),
            roomCode: rc,
            roomName: rObj ? rObj.name : '',
            format,
            levelRange: levelRange.slice(0, 30),
            schedule: schedule.slice(0, 80),
            slotsMax,
            desc: desc.slice(0, 900),
            createdAt: new Date(now).toLocaleDateString('ru-RU'),
            ts: now,
            applicants: {}
        };

        window._psLfgPosts.unshift(post);
        window._psUi.showLfgForm = false;
        RENDER_PARTY_SOCIAL_MODAL();
        RENDER_HOME_LFG_WIDGET();

        if (typeof window.PP_ADD_XP === 'function') {
            window.PP_ADD_XP(15, 'Объявление о наборе в партию', 'postCnt', 2);
        }

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/lfg_board/${id}`).set(post).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/lfg_board/${encodeURIComponent(id)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(post)
            }).catch(() => {});
        }
    };

    window.PS_SUBMIT_LFG_APPLICATION = function(postId) {
        const myKey = CUR_LOGIN();
        const post = window._psLfgPosts.find(p => p.id === postId);
        if (!myKey || !post) return;

        const heroId = document.getElementById(`ps-lfg-app-hero-${postId}`)?.value || '';
        const note = (document.getElementById(`ps-lfg-app-note-${postId}`)?.value || '').trim();
        const heroes = GET_MY_HEROES();
        const hero = heroes.find(h => h.id === heroId);
        const meInfo = GET_USER_INFO(myKey);

        const appObj = {
            login: myKey,
            displayName: meInfo.displayName,
            heroId: hero ? hero.id : '',
            heroName: hero ? (hero.name || 'Герой') : 'Без готового героя',
            heroClass: hero ? `${hero.race || ''} ${hero.className || ''}`.trim() : '',
            note: note.slice(0, 240),
            status: 'pending',
            ts: Date.now()
        };

        if (!post.applicants || typeof post.applicants !== 'object') post.applicants = {};
        post.applicants[myKey] = appObj;
        window._psUi.applyingLfgId = null;
        RENDER_PARTY_SOCIAL_MODAL();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/lfg_board/${postId}/applicants/${myKey}`).set(appObj).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/lfg_board/${encodeURIComponent(postId)}/applicants/${encodeURIComponent(myKey)}.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(appObj)
            }).catch(() => {});
        }
    };

    window.PS_HANDLE_LFG_APPLICANT = function(postId, appLogin, decision) {
        const myKey = CUR_LOGIN();
        const appKey = SAFE_KEY(appLogin);
        const post = window._psLfgPosts.find(p => p.id === postId);
        if (!post || (SAFE_KEY(post.hostLogin) !== myKey && !IS_ADMIN_NOW())) return;
        if (!post.applicants || !post.applicants[appKey]) return;

        post.applicants[appKey].status = decision;
        UPDATE_SOCIAL_BADGES();
        RENDER_PARTY_SOCIAL_MODAL();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/lfg_board/${postId}/applicants/${appKey}/status`).set(decision).catch(() => {});
        } else {
            fetch(`${FB_ROOT}/lfg_board/${encodeURIComponent(postId)}/applicants/${encodeURIComponent(appKey)}/status.json`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(decision)
            }).catch(() => {});
        }

        if (decision === 'accepted' && post.roomCode) {
            DISPATCH_ROOM_INVITE(appKey, post.roomCode, `Ваша заявка в «${post.title}» одобрена!`, 'player');
            showMessage('✅ Игрок принят в партию!', `Заявка одобрена, а игроку <b>@${ESC(appKey)}</b> автоматически отправлено приглашение в комнату <b>#${ESC(post.roomCode)}</b>.`);
        }
    };

    window.PS_DELETE_LFG_POST = function(postId) {
        const myKey = CUR_LOGIN();
        const post = window._psLfgPosts.find(p => p.id === postId);
        if (!post || (SAFE_KEY(post.hostLogin) !== myKey && !IS_ADMIN_NOW())) return;
        if (!confirm('Закрыть и удалить это объявление о наборе?')) return;

        window._psLfgPosts = window._psLfgPosts.filter(p => p.id !== postId);
        UPDATE_SOCIAL_BADGES();
        RENDER_PARTY_SOCIAL_MODAL();
        RENDER_HOME_LFG_WIDGET();

        if (window.firebase && firebase.apps && firebase.apps.length) {
            firebase.database().ref(`campaign_v2/lfg_board/${postId}`).remove().catch(() => {});
        } else {
            fetch(`${FB_ROOT}/lfg_board/${encodeURIComponent(postId)}.json`, { method: 'DELETE' }).catch(() => {});
        }
    };

    // ================================================================
    // 6. МОДАЛЬНОЕ ОКНО: ДРУЗЬЯ / ПРИГЛАШЕНИЯ / НАБОР В ПАРТИЮ
    // ================================================================
    window.OPEN_PARTY_SOCIAL_MODAL = function(tab, opts = {}) {
        if (!CUR_USER()) return;
        SYNC_PARTY_SOCIAL_CLOUD();

        if (tab) window._psUi.tab = tab;
        if (opts.invitePeer !== undefined) window._psUi.presetInvitePeer = SAFE_KEY(opts.invitePeer);
        if (opts.inviteRoom !== undefined) window._psUi.presetInviteRoom = String(opts.inviteRoom || '');
        else if (CUR_ROOM() && !window._psUi.presetInviteRoom) window._psUi.presetInviteRoom = CUR_ROOM();

        let m = document.getElementById('party-social-modal');
        if (!m) {
            m = document.createElement('div');
            m.className = 'modal';
            m.id = 'party-social-modal';
            m.style.zIndex = '95800';
            m.innerHTML = `<div class="modal-content" id="party-social-content" style="max-width:920px; width:96%; padding:16px 18px;"></div>`;
            m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
            document.body.appendChild(m);
        }
        m.classList.add('active');
        RENDER_PARTY_SOCIAL_MODAL();
    };

    window.PS_SET_MODAL_TAB = function(tab) {
        window._psUi.tab = tab;
        RENDER_PARTY_SOCIAL_MODAL();
    };

    function BUILD_FRIENDS_TAB_HTML() {
        const myKey = CUR_LOGIN();
        const allEntries = Object.values(window._psFriends || {}).filter(f => f && f.peer && f.peer !== myKey);
        const incoming = allEntries.filter(f => f.status === 'pending_in');
        const outgoing = allEntries.filter(f => f.status === 'pending_out');
        const friends = allEntries.filter(f => f.status === 'friends').sort((a, b) => {
            const oa = GET_USER_PRESENCE(a.peer).online ? 1 : 0;
            const ob = GET_USER_PRESENCE(b.peer).online ? 1 : 0;
            return ob - oa;
        });

        const q = (window._psUi.friendSearch || '').toLowerCase().trim();
        const accounts = (typeof GET_ACCOUNTS === 'function') ? GET_ACCOUNTS() : {};
        const candidateKeys = Array.from(new Set(
            Object.keys(accounts)
                .concat(Object.keys(window._hubProfilesCache || {}))
                .concat(Object.values(window._hubOnlineUsers || {}).map(u => u && u.login))
                .map(SAFE_KEY)
                .filter(k => k && k !== myKey && !window._psFriends[k])
        ));
        const searchMatches = q
            ? candidateKeys.filter(k => k.includes(q) || GET_USER_INFO(k).displayName.toLowerCase().includes(q)).slice(0, 12)
            : candidateKeys.filter(k => GET_USER_PRESENCE(k).online).slice(0, 6);

        const renderAvatar = (info) => info.avatar
            ? `<img src="${info.avatar}" style="width:38px; height:38px; border-radius:50%; object-fit:cover; border:1px solid var(--ui-accent,#d2b278); flex-shrink:0;">`
            : `<div style="width:38px; height:38px; border-radius:50%; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); display:flex; align-items:center; justify-content:center; flex-shrink:0;">👤</div>`;

        const incomingHTML = incoming.length ? `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:10px; padding:11px 13px; margin-bottom:12px;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.88rem; margin-bottom:8px;">📩 Входящие заявки в друзья (${incoming.length})</div>
                ${incoming.map(f => {
                    const info = GET_USER_INFO(f.peer);
                    return `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 9px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; margin-bottom:5px; flex-wrap:wrap;">
                        <div style="display:flex; align-items:center; gap:9px;">
                            ${renderAvatar(info)}
                            <div>
                                <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(f.peer)}')">${ESC(info.displayName)}</b>
                                <small style="color:var(--ui-muted,#888); margin-left:4px;">@${ESC(f.peer)}</small>
                            </div>
                        </div>
                        <div style="display:flex; gap:6px;">
                            <button class="btn-small btn-save" onclick="PS_ACCEPT_FRIEND_REQUEST('${ESC_JS(f.peer)}')">✅ Принять</button>
                            <button class="btn-small btn-danger" onclick="PS_REMOVE_FRIEND('${ESC_JS(f.peer)}')">✕</button>
                        </div>
                    </div>`;
                }).join('')}
            </div>` : '';

        const friendsHTML = friends.length ? friends.map(f => {
            const info = GET_USER_INFO(f.peer);
            const pres = GET_USER_PRESENCE(f.peer);
            return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:9px 12px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:9px; margin-bottom:7px; flex-wrap:wrap;">
                <div style="display:flex; align-items:center; gap:10px; min-width:200px;">
                    ${renderAvatar(info)}
                    <div>
                        <div>
                            <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(f.peer)}')">${ESC(info.displayName)}</b>
                            <small style="color:var(--ui-muted,#888); margin-left:4px;">@${ESC(f.peer)}</small>
                        </div>
                        <div style="font-size:0.78rem; color:${pres.online ? '#6cb878' : 'var(--ui-muted,#888)'};">
                            ${pres.online ? `🟢 ${ESC(pres.where)}` : '⚫ Не в сети'} • <span style="color:var(--ui-muted,#aaa);">${ESC(info.status)}</span>
                        </div>
                    </div>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button class="btn-small btn-save" onclick="OPEN_PARTY_SOCIAL_MODAL('invites', { invitePeer: '${ESC_JS(f.peer)}' })">📨 Позвать в игру</button>
                    <button class="btn-small" onclick="document.getElementById('party-social-modal').classList.remove('active'); if(typeof OPEN_USER_DM_MODAL==='function') OPEN_USER_DM_MODAL('${ESC_JS(f.peer)}');">✉️ Личка</button>
                    <button class="btn-small btn-danger" title="Удалить из друзей" onclick="if(confirm('Удалить ${ESC_JS(info.displayName)} из друзей?')) PS_REMOVE_FRIEND('${ESC_JS(f.peer)}')">✕</button>
                </div>
            </div>`;
        }).join('') : `<div style="padding:20px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:9px;">Список друзей пока пуст — найдите союзников в поиске ниже или в Общем чате Таверны!</div>`;

        const discoverHTML = searchMatches.map(k => {
            const info = GET_USER_INFO(k);
            const pres = GET_USER_PRESENCE(k);
            return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; margin-bottom:5px;">
                <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                    ${renderAvatar(info)}
                    <div style="min-width:0;">
                        <div style="font-weight:700; font-size:0.86rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                            ${pres.online ? '<span style="color:#6cb878;">●</span> ' : ''}${ESC(info.displayName)} <small style="color:var(--ui-muted,#888); font-weight:normal;">@${ESC(k)}</small>
                        </div>
                        <div style="font-size:0.75rem; color:var(--ui-muted,#888);">${ESC(info.status)}</div>
                    </div>
                </div>
                <button class="btn-small btn-save" onclick="PS_SEND_FRIEND_REQUEST('${ESC_JS(k)}')">➕ В друзья</button>
            </div>`;
        }).join('');

        return `
            ${incomingHTML}
            <div style="margin-bottom:14px;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.92rem; margin-bottom:8px;">👥 Мои друзья (${friends.length})</div>
                ${friendsHTML}
            </div>
            ${outgoing.length ? `<div style="font-size:0.8rem; color:var(--ui-muted,#888); margin-bottom:12px;">⏳ Отправленные заявки: ${outgoing.map(o => `@${ESC(o.peer)}`).join(', ')}</div>` : ''}
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:12px;">
                <div style="font-weight:700; font-size:0.88rem; margin-bottom:7px;">🔍 Найти игроков и добавить в друзья</div>
                <input type="text" id="ps-friend-search-inp" value="${ESC(window._psUi.friendSearch || '')}"
                    oninput="window._psUi.friendSearch=this.value; RENDER_PARTY_SOCIAL_MODAL(); setTimeout(()=>{const el=document.getElementById('ps-friend-search-inp'); if(el){el.focus(); el.setSelectionRange(el.value.length,el.value.length);}},0);"
                    placeholder="Введите никнейм или @логин..."
                    style="width:100%; padding:8px 10px; margin-bottom:9px; text-align:left;">
                ${discoverHTML || '<div style="font-size:0.82rem; color:var(--ui-muted,#888); text-align:center; padding:8px;">Новых игроков по запросу не найдено</div>'}
            </div>
        `;
    }

    function BUILD_INVITES_TAB_HTML() {
        const myKey = CUR_LOGIN();
        const invites = Object.values(window._psInvites || {}).filter(x => x && x.id).sort((a, b) => (b.ts || 0) - (a.ts || 0));
        const heroes = GET_MY_HEROES();
        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const friends = Object.values(window._psFriends || {}).filter(f => f && f.status === 'friends');

        const heroOpts = heroes.length
            ? heroes.map(h => `<option value="${ESC(h.id)}">🛡️ ${ESC(h.name || 'Герой')} (${ESC(h.className || 'Без класса')})</option>`).join('')
            : '<option value="">➕ Создать героя при входе</option>';

        const incomingHTML = invites.length ? invites.map(inv => `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:10px; padding:12px 14px; margin-bottom:9px; text-align:left;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <div>
                        <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.98rem;">🏰 Комната #${ESC(inv.roomCode)} — ${ESC(inv.roomName)}</div>
                        <div style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Пригласил: <b>${ESC(inv.fromName || inv.fromLogin)}</b> (@${ESC(inv.fromLogin)})</div>
                    </div>
                    <button class="btn-small btn-danger" onclick="PS_DECLINE_ROOM_INVITE('${ESC_JS(inv.id)}')">✕ Отклонить</button>
                </div>
                ${inv.note ? `<div style="font-size:0.85rem; background:var(--ui-panel,#221f1c); border-left:3px solid var(--ui-accent,#d2b278); padding:6px 10px; border-radius:0 6px 6px 0; margin-bottom:9px;">«${ESC(inv.note)}»</div>` : ''}
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <select id="ps-inv-hero-${ESC(inv.id)}" style="flex:1; min-width:200px; padding:7px 9px; text-align:left;">${heroOpts}</select>
                    <button class="btn-save" style="padding:8px 16px;" onclick="PS_ACCEPT_ROOM_INVITE('${ESC_JS(inv.id)}')">🚪 Принять и войти в комнату</button>
                </div>
            </div>
        `).join('') : `<div style="padding:18px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:9px; margin-bottom:14px;">Активных приглашений в кампании пока нет.</div>`;

        const roomOpts = rooms.length
            ? rooms.map(r => `<option value="${ESC(r.code)}" ${String(r.code) === String(window._psUi.presetInviteRoom) ? 'selected' : ''}>🏰 #${ESC(r.code)} — ${ESC(r.name)}</option>`).join('')
            : '<option value="">Нет доступных комнат</option>';

        const friendsDatalist = friends.map(f => `<option value="${ESC(f.peer)}">${ESC(GET_USER_INFO(f.peer).displayName)}</option>`).join('');

        return `
            <div style="margin-bottom:14px;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.92rem; margin-bottom:8px;">📥 Входящие приглашения (${invites.length})</div>
                ${incomingHTML}
            </div>

            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border-strong,#695c4c); border-radius:10px; padding:13px 15px;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278); font-size:0.94rem; margin-bottom:9px;">📤 Отправить приглашение в комнату</div>
                <datalist id="ps-friends-datalist">${friendsDatalist}</datalist>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:9px; margin-bottom:9px;">
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Логин игрока (или выберите друга):</small>
                        <input type="text" id="ps-inv-target-inp" list="ps-friends-datalist" value="${ESC(window._psUi.presetInvitePeer || '')}"
                            placeholder="@логин игрока..." style="width:100%; padding:8px 10px; margin-top:4px; text-align:left;">
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Комната кампании:</small>
                        <select id="ps-inv-room-sel" style="width:100%; padding:8px 10px; margin-top:4px; text-align:left;">${roomOpts}</select>
                    </div>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <input type="text" id="ps-inv-note-inp" placeholder="Короткое сообщение (например: «Собираемся через 10 минут, нужен клирик!»)" style="flex:1; min-width:220px; padding:8px 10px; text-align:left;">
                    <button class="btn-save" style="padding:8px 16px;" onclick="PS_SEND_INVITE_FROM_FORM()">📨 Отправить инвайт</button>
                </div>
            </div>
        `;
    }

    function BUILD_LFG_TAB_HTML() {
        const myKey = CUR_LOGIN();
        const rooms = (typeof GET_ROOMS === 'function') ? GET_ROOMS() : [];
        const heroes = GET_MY_HEROES();
        const filter = window._psUi.lfgFilter || 'all';

        const fBtn = (id, label) => `<button class="btn-small ${filter === id ? 'btn-save' : ''}" style="padding:4px 9px; font-size:0.78rem;" onclick="window._psUi.lfgFilter='${id}'; RENDER_PARTY_SOCIAL_MODAL();">${label}</button>`;

        const formHTML = window._psUi.showLfgForm ? `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-accent,#d2b278); border-radius:10px; padding:13px 15px; margin-bottom:13px; display:flex; flex-direction:column; gap:9px;">
                <div style="font-weight:700; color:var(--ui-accent,#d2b278);">📝 Новое объявление на доске набора</div>
                <div style="display:grid; grid-template-columns:1fr 1.4fr; gap:8px;">
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Тип объявления:</small>
                        <select id="ps-lfg-kind" style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                            <option value="gm_lf_players">👑 Мастер ищет игроков</option>
                            <option value="player_lf_gm">⚔️ Игрок / отряд ищет Мастера</option>
                        </select>
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Название кампании / ваншота:</small>
                        <input type="text" id="ps-lfg-title" placeholder="Напр.: Тайны забытого склепа (1–3 ур.)" style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                    </div>
                </div>
                <div style="display:grid; grid-template-columns:1.1fr 1fr 0.7fr 0.6fr; gap:8px;">
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Комната (необязательно):</small>
                        <select id="ps-lfg-room" style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                            <option value="">Без привязки к комнате</option>
                            ${rooms.map(r => `<option value="${ESC(r.code)}">#${ESC(r.code)} — ${ESC(r.name)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Формат:</small>
                        <select id="ps-lfg-format" style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                            ${LFG_FORMATS.map(fmt => `<option value="${ESC(fmt)}">${ESC(fmt)}</option>`).join('')}
                        </select>
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Уровни:</small>
                        <input type="text" id="ps-lfg-levels" value="1–3 ур." style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                    </div>
                    <div>
                        <small style="color:var(--ui-muted,#aaa);">Мест:</small>
                        <input type="number" id="ps-lfg-slots" value="4" min="1" max="12" style="width:100%; padding:7px 9px; margin-top:3px;">
                    </div>
                </div>
                <div>
                    <small style="color:var(--ui-muted,#aaa);">Когда играем (расписание / часовой пояс):</small>
                    <input type="text" id="ps-lfg-schedule" placeholder="Напр.: По субботам в 19:00 МСК или по договорённости" style="width:100%; padding:7px 9px; margin-top:3px; text-align:left;">
                </div>
                <div>
                    <small style="color:var(--ui-muted,#aaa);">Описание сюжета, правил и пожеланий к игрокам:</small>
                    <textarea id="ps-lfg-desc" style="width:100%; min-height:72px; padding:8px 10px; margin-top:3px; text-align:left;" placeholder="Опишите атмосферу, допустимые книги/хоумбрю и кого ждёте в отряд..."></textarea>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:8px;">
                    <button class="btn-save" onclick="PS_CREATE_LFG_POST()">🚀 Опубликовать набор</button>
                    <button class="btn-small" onclick="window._psUi.showLfgForm=false; RENDER_PARTY_SOCIAL_MODAL();">Отмена</button>
                </div>
            </div>` : '';

        const list = (window._psLfgPosts || []).filter(p => {
            if (filter === 'gm_lf_players') return p.kind === 'gm_lf_players';
            if (filter === 'player_lf_gm') return p.kind === 'player_lf_gm';
            if (filter === 'mine') return SAFE_KEY(p.hostLogin) === myKey;
            return true;
        });

        const cardsHTML = list.map(p => {
            const isHost = SAFE_KEY(p.hostLogin) === myKey;
            const canDel = isHost || IS_ADMIN_NOW();
            const appsObj = (p.applicants && typeof p.applicants === 'object') ? p.applicants : {};
            const appsList = Object.values(appsObj).filter(a => a && a.login);
            const acceptedCnt = appsList.filter(a => a.status === 'accepted').length;
            const myApp = appsObj[myKey];
            const isApplying = window._psUi.applyingLfgId === p.id;

            const badgeKind = p.kind === 'gm_lf_players'
                ? '<span style="background:rgba(139,92,246,0.2); border:1px solid #8b5cf6; color:#d8b4fe; padding:2px 8px; border-radius:10px; font-size:0.74rem; font-weight:700;">👑 Мастер ищет игроков</span>'
                : '<span style="background:rgba(76,175,80,0.2); border:1px solid #4caf50; color:#86efac; padding:2px 8px; border-radius:10px; font-size:0.74rem; font-weight:700;">⚔️ Поиск Мастера / Партии</span>';

            const applicantsSection = isHost ? `
                <div style="margin-top:9px; padding-top:8px; border-top:1px dashed var(--ui-border,#3e372f);">
                    <div style="font-size:0.8rem; font-weight:700; color:var(--ui-accent,#d2b278); margin-bottom:6px;">📋 Отклики игроков (${appsList.length}):</div>
                    ${appsList.length ? appsList.map(a => `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:7px; padding:6px 9px; margin-bottom:5px; font-size:0.82rem; flex-wrap:wrap;">
                            <div>
                                <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(a.login)}')">${ESC(a.displayName)}</b>
                                <span style="color:var(--ui-muted,#aaa);"> • Герой: <b>${ESC(a.heroName)}</b> ${a.heroClass ? `(${ESC(a.heroClass)})` : ''}</span>
                                ${a.note ? `<div style="color:var(--ui-text,#ddd); margin-top:2px;">«${ESC(a.note)}»</div>` : ''}
                            </div>
                            <div style="display:flex; gap:5px; align-items:center;">
                                ${a.status === 'pending' ? `
                                    <button class="btn-small btn-save" style="padding:3px 8px; font-size:0.75rem;" onclick="PS_HANDLE_LFG_APPLICANT('${ESC_JS(p.id)}', '${ESC_JS(a.login)}', 'accepted')">✅ Принять</button>
                                    <button class="btn-small btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="PS_HANDLE_LFG_APPLICANT('${ESC_JS(p.id)}', '${ESC_JS(a.login)}', 'declined')">✕</button>
                                ` : (a.status === 'accepted'
                                    ? '<span style="color:#6cb878; font-weight:700;">✅ Принят</span>'
                                    : '<span style="color:#d66565;">❌ Отклонён</span>')}
                            </div>
                        </div>
                    `).join('') : '<div style="font-size:0.78rem; color:var(--ui-muted,#888);">Пока никто не откликнулся</div>'}
                </div>` : '';

            let playerActionHTML = '';
            if (!isHost) {
                if (myApp) {
                    const stTxt = myApp.status === 'accepted'
                        ? '<span style="color:#6cb878; font-weight:700;">✅ Вы приняты в партию! Проверьте вкладку «📨 Приглашения».</span>'
                        : (myApp.status === 'declined'
                            ? '<span style="color:#d66565;">❌ Заявка отклонена организатором</span>'
                            : '<span style="color:var(--ui-accent,#d2b278);">⏳ Ваша заявка на рассмотрении</span>');
                    playerActionHTML = `<div style="margin-top:8px; font-size:0.82rem;">${stTxt}</div>`;
                } else if (isApplying) {
                    playerActionHTML = `
                        <div style="margin-top:9px; padding:9px; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-accent,#d2b278); border-radius:8px; display:flex; flex-direction:column; gap:7px;">
                            <select id="ps-lfg-app-hero-${ESC(p.id)}" style="padding:6px 8px; text-align:left; font-size:0.84rem;">
                                ${heroes.map(h => `<option value="${ESC(h.id)}">🛡️ ${ESC(h.name || 'Герой')} (${ESC(h.race || '')} ${ESC(h.className || '')})</option>`).join('')}
                                <option value="">✨ Создам нового героя под кампанию</option>
                            </select>
                            <input type="text" id="ps-lfg-app-note-${ESC(p.id)}" placeholder="Пара слов о себе или концепте персонажа..." style="padding:6px 9px; text-align:left; font-size:0.84rem;">
                            <div style="display:flex; gap:6px;">
                                <button class="btn-small btn-save" onclick="PS_SUBMIT_LFG_APPLICATION('${ESC_JS(p.id)}')">📨 Отправить заявку</button>
                                <button class="btn-small" onclick="window._psUi.applyingLfgId=null; RENDER_PARTY_SOCIAL_MODAL();">Отмена</button>
                            </div>
                        </div>`;
                } else {
                    playerActionHTML = `
                        <div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">
                            <button class="btn-small btn-save" onclick="window._psUi.applyingLfgId='${ESC_JS(p.id)}'; RENDER_PARTY_SOCIAL_MODAL();">✋ Откликнуться в партию</button>
                            <button class="btn-small" onclick="document.getElementById('party-social-modal').classList.remove('active'); if(typeof OPEN_USER_DM_MODAL==='function') OPEN_USER_DM_MODAL('${ESC_JS(p.hostLogin)}');">✉️ Написать автору</button>
                        </div>`;
                }
            }

            return `
            <div style="background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:12px 14px; margin-bottom:9px; text-align:left;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <div>
                        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">
                            ${badgeKind}
                            <span style="font-size:0.75rem; background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); padding:2px 7px; border-radius:8px; color:var(--ui-accent,#d2b278);">
                                👥 Мест: <b>${acceptedCnt}/${p.slotsMax || 4}</b>
                            </span>
                            ${p.roomCode ? `<span style="font-size:0.75rem; color:#6cb878;">🏰 Комната #${ESC(p.roomCode)}</span>` : ''}
                        </div>
                        <div style="font-weight:700; font-size:1.02rem; color:var(--ui-text,#fff);">${ESC(p.title)}</div>
                        <div style="font-size:0.78rem; color:var(--ui-muted,#9a9286); margin-top:2px;">
                            Автор: <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(p.hostLogin)}')">${ESC(p.hostName)}</b> (@${ESC(p.hostLogin)}) • ${ESC(p.format)} • ${ESC(p.levelRange)}
                            ${p.schedule ? ` • 🕒 ${ESC(p.schedule)}` : ''}
                        </div>
                    </div>
                    ${canDel ? `<button class="btn-small btn-danger" style="padding:2px 7px; font-size:0.74rem;" onclick="PS_DELETE_LFG_POST('${ESC_JS(p.id)}')">🗑️</button>` : ''}
                </div>
                ${p.desc ? `<div style="font-size:0.86rem; line-height:1.42; white-space:pre-wrap; margin-top:5px;">${ESC(p.desc)}</div>` : ''}
                ${playerActionHTML}
                ${applicantsSection}
            </div>`;
        }).join('') || `<div style="padding:26px; text-align:center; color:var(--ui-muted,#888); background:var(--ui-panel2,#161412); border:1px dashed var(--ui-border,#3e372f); border-radius:10px;">Открытых наборов по этому фильтру пока нет. Создайте первое объявление!</div>`;

        return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:11px;">
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    ${fBtn('all', '🌐 Все')}
                    ${fBtn('gm_lf_players', '👑 Ищут игроков')}
                    ${fBtn('player_lf_gm', '⚔️ Ищут Мастера')}
                    ${fBtn('mine', '📋 Мои наборы')}
                </div>
                <button class="btn-small btn-save" onclick="window._psUi.showLfgForm=!window._psUi.showLfgForm; RENDER_PARTY_SOCIAL_MODAL();">+ Создать набор</button>
            </div>
            ${formHTML}
            <div>${cardsHTML}</div>
        `;
    }

    window.RENDER_PARTY_SOCIAL_MODAL = RENDER_PARTY_SOCIAL_MODAL;
    function RENDER_PARTY_SOCIAL_MODAL() {
        const cont = document.getElementById('party-social-content');
        if (!cont) return;

        const tab = window._psUi.tab || 'friends';
        const inReqs = Object.values(window._psFriends || {}).filter(f => f && f.status === 'pending_in').length;
        const invCnt = Object.values(window._psInvites || {}).filter(i => i && i.id).length;
        const lfgCnt = (window._psLfgPosts || []).length;

        const tabBtn = (id, label, badge) => `
            <button data-custom-bg="1" class="hub-tab-btn ${tab === id ? 'is-active' : ''}" onclick="PS_SET_MODAL_TAB('${id}')">
                ${label}${badge > 0 ? ` <span style="background:#a84848; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.7rem; margin-left:3px;">${badge}</span>` : ''}
            </button>`;

        let bodyHTML = '';
        if (tab === 'invites') bodyHTML = BUILD_INVITES_TAB_HTML();
        else if (tab === 'lfg') bodyHTML = BUILD_LFG_TAB_HTML();
        else bodyHTML = BUILD_FRIENDS_TAB_HTML();

        cont.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--ui-border,#3e372f); padding-bottom:9px; margin-bottom:12px;">
                <h2 style="margin:0; border:none; padding:0; font-size:1.22rem;">🤝 Друзья, Приглашения и Набор в партию</h2>
                <button class="btn-small" onclick="document.getElementById('party-social-modal').classList.remove('active')">✕ Закрыть</button>
            </div>
            <div class="hub-tabs-group" style="margin-bottom:13px;">
                ${tabBtn('friends', '👥 Друзья', inReqs)}
                ${tabBtn('invites', '📨 Приглашения', invCnt)}
                ${tabBtn('lfg', `🎲 Набор в партию (${lfgCnt})`, 0)}
            </div>
            <div style="max-height:62vh; overflow-y:auto; padding-right:3px; text-align:left;">
                ${bodyHTML}
            </div>
        `;
    }

    // ================================================================
    // 7. ИНЪЕКЦИИ В НАВИГАЦИЮ ХАБА, ГЛАВНУЮ, ПРОФИЛИ И ШАПКУ КОМНАТЫ
    // ================================================================
    function UPDATE_SOCIAL_BADGES() {
        const cnt = COUNT_SOCIAL_BADGES();
        ['ps-hub-nav-badge', 'ps-room-bar-badge'].forEach(id => {
            const el = document.getElementById(id);
            if (!el) return;
            el.textContent = String(cnt);
            el.style.display = cnt > 0 ? 'inline-block' : 'none';
        });
    }

    function INJECT_HUB_SOCIAL_BUTTON() {
        if (!CUR_USER()) return;
        const nav = document.querySelector('.hub-nav-bar');
        if (!nav || nav.querySelector('#ps-hub-nav-btn')) {
            UPDATE_SOCIAL_BADGES();
            return;
        }
        const dmBtn = nav.querySelector('button[onclick*="OPEN_USER_DM_MODAL"]');
        if (!dmBtn || !dmBtn.parentElement) return;

        const cnt = COUNT_SOCIAL_BADGES();
        const btn = document.createElement('button');
        btn.id = 'ps-hub-nav-btn';
        btn.className = 'btn-small';
        btn.title = 'Друзья, приглашения в кампании и доска набора игроков';
        btn.innerHTML = `🤝 Друзья <span id="ps-hub-nav-badge" style="display:${cnt > 0 ? 'inline-block' : 'none'}; background:#a84848; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.7rem; margin-left:3px; font-weight:bold;">${cnt}</span>`;
        btn.onclick = () => window.OPEN_PARTY_SOCIAL_MODAL('friends');
        dmBtn.after(btn);
    }

    function RENDER_HOME_LFG_WIDGET() {
        if (CUR_ROOM() || window._hubMainTab !== 'home') return;
        const leftCol = document.querySelector('#lobby-screen .hub-left-col');
        if (!leftCol) return;

        let widget = document.getElementById('ps-home-lfg-widget');
        if (!widget) {
            widget = document.createElement('div');
            widget.id = 'ps-home-lfg-widget';
            widget.className = 'panel';
            widget.style.textAlign = 'left';
            const updPanel = leftCol.querySelector('.hub-updates-panel');
            if (updPanel) updPanel.before(widget);
            else leftCol.appendChild(widget);
        }

        const posts = (window._psLfgPosts || []).slice(0, 2);
        const rows = posts.length ? posts.map(p => `
            <div style="padding:7px 9px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:8px; margin-bottom:6px; cursor:pointer;"
                 onclick="OPEN_PARTY_SOCIAL_MODAL('lfg')">
                <div style="font-weight:700; font-size:0.83rem; color:var(--ui-accent,#d2b278); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                    ${p.kind === 'gm_lf_players' ? '👑' : '⚔️'} ${ESC(p.title)}
                </div>
                <div style="font-size:0.74rem; color:var(--ui-muted,#9a9286); margin-top:2px;">
                    @${ESC(p.hostLogin)} • ${ESC(p.levelRange)} • ${ESC(p.format)}
                </div>
            </div>`).join('')
            : `<div style="font-size:0.82rem; color:var(--ui-muted,#888); margin-bottom:6px;">Открытых наборов пока нет — создайте первый!</div>`;

        widget.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <h2 style="margin:0; border:none; padding:0; font-size:1.04rem;">🎲 Набор в партии (${(window._psLfgPosts || []).length})</h2>
                <button class="btn-small" style="padding:3px 8px; font-size:0.74rem;" onclick="OPEN_PARTY_SOCIAL_MODAL('lfg')">Все →</button>
            </div>
            ${rows}
        `;
    }

    function INJECT_ROOM_BAR_INVITE_BUTTON() {
        const rc = CUR_ROOM();
        const bar = document.getElementById('role-status-bar');
        if (!rc || !bar || bar.style.display === 'none') return;
        if (bar.querySelector('#ps-room-invite-btn')) {
            UPDATE_SOCIAL_BADGES();
            return;
        }
        const row = bar.querySelector('[data-admin-topbar-row]') || bar.lastElementChild;
        if (!row) return;

        const cnt = COUNT_SOCIAL_BADGES();
        const btn = document.createElement('button');
        btn.id = 'ps-room-invite-btn';
        btn.className = 'btn-small';
        btn.title = 'Пригласить друга в эту комнату или проверить заявки';
        btn.innerHTML = `📨 Позвать <span id="ps-room-bar-badge" style="display:${cnt > 0 ? 'inline-block' : 'none'}; background:#a84848; color:#fff; border-radius:10px; padding:1px 5px; font-size:0.68rem; margin-left:2px;">${cnt}</span>`;
        btn.onclick = () => window.OPEN_PARTY_SOCIAL_MODAL('invites', { inviteRoom: rc });
        row.prepend(btn);
    }

    // ================================================================
    // 8. ХУКИ В ПРИЛОЖЕНИЕ (ЛОББИ, ПРОФИЛЬ, ЛИЧКА, КОМНАТА, ВЫХОД)
    // ================================================================
    const _ORIG_LOBBY_PS = window.RENDER_LOBBY_HTML;
    if (typeof _ORIG_LOBBY_PS === 'function') {
        window.RENDER_LOBBY_HTML = function() {
            _ORIG_LOBBY_PS();
            if (!CUR_USER()) return;
            INJECT_HUB_SOCIAL_BUTTON();
            RENDER_HOME_LFG_WIDGET();
        };
    }

    const _ORIG_PUB_PROF_PS = window.OPEN_PUBLIC_USER_PROFILE;
    if (typeof _ORIG_PUB_PROF_PS === 'function') {
        window.OPEN_PUBLIC_USER_PROFILE = function(loginKey) {
            _ORIG_PUB_PROF_PS(loginKey);
            const key = SAFE_KEY(loginKey);
            const myKey = CUR_LOGIN();
            const cont = document.getElementById('hub-public-profile-content');
            if (!key || !myKey || key === myKey || !cont) return;

            const btnRow = cont.lastElementChild?.firstElementChild;
            if (!btnRow || btnRow.querySelector('[data-ps-prof-btn]')) return;

            const rel = window._psFriends[key];
            const frBtn = document.createElement('button');
            frBtn.className = 'btn-small';
            frBtn.setAttribute('data-ps-prof-btn', '1');
            if (rel && rel.status === 'friends') {
                frBtn.textContent = '🤝 В друзьях';
                frBtn.disabled = true;
            } else if (rel && rel.status === 'pending_out') {
                frBtn.textContent = '⏳ Заявка отправлена';
                frBtn.disabled = true;
            } else if (rel && rel.status === 'pending_in') {
                frBtn.className = 'btn-small btn-save';
                frBtn.textContent = '✅ Принять в друзья';
                frBtn.onclick = () => { window.PS_ACCEPT_FRIEND_REQUEST(key); window.OPEN_PUBLIC_USER_PROFILE(key); };
            } else {
                frBtn.textContent = '➕ В друзья';
                frBtn.onclick = () => { window.PS_SEND_FRIEND_REQUEST(key); window.OPEN_PUBLIC_USER_PROFILE(key); };
            }
            btnRow.appendChild(frBtn);

            const invBtn = document.createElement('button');
            invBtn.className = 'btn-small';
            invBtn.setAttribute('data-ps-prof-btn', '1');
            invBtn.textContent = '📨 Позвать в игру';
            invBtn.onclick = () => {
                document.getElementById('hub-public-profile-modal')?.classList.remove('active');
                window.OPEN_PARTY_SOCIAL_MODAL('invites', { invitePeer: key });
            };
            btnRow.appendChild(invBtn);
        };
    }

    const _ORIG_DM_RENDER_PS = window.RENDER_USER_DM_MODAL;
    if (typeof _ORIG_DM_RENDER_PS === 'function') {
        window.RENDER_USER_DM_MODAL = function() {
            _ORIG_DM_RENDER_PS();
            const peer = window._hubDmActivePeer;
            const profCol = document.querySelector('#hub-user-dm-content .hub-dm-prof-col');
            if (!peer || !profCol || profCol.querySelector('[data-ps-dm-actions]')) return;

            const rel = window._psFriends[peer];
            const wrap = document.createElement('div');
            wrap.setAttribute('data-ps-dm-actions', '1');
            wrap.style.cssText = 'display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;';

            const frLabel = (rel && rel.status === 'friends') ? '🤝 В друзьях'
                : (rel && rel.status === 'pending_out') ? '⏳ Заявка отправлена'
                : (rel && rel.status === 'pending_in') ? '✅ Принять в друзья' : '➕ В друзья';
            const frDisabled = rel && (rel.status === 'friends' || rel.status === 'pending_out');

            wrap.innerHTML = `
                <button class="btn-small" style="flex:1;" ${frDisabled ? 'disabled' : ''}
                    onclick="${rel && rel.status === 'pending_in' ? `PS_ACCEPT_FRIEND_REQUEST('${ESC_JS(peer)}')` : `PS_SEND_FRIEND_REQUEST('${ESC_JS(peer)}')`}; RENDER_USER_DM_MODAL();">
                    ${frLabel}
                </button>
                <button class="btn-small btn-save" style="flex:1;"
                    onclick="document.getElementById('hub-user-dm-modal').classList.remove('active'); OPEN_PARTY_SOCIAL_MODAL('invites', { invitePeer: '${ESC_JS(peer)}' });">
                    📨 Позвать
                </button>
            `;
            const topCard = profCol.children[1];
            if (topCard) topCard.after(wrap);
        };
    }

    const _ORIG_APPLY_PS = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_PS === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            _ORIG_APPLY_PS();
            SYNC_PARTY_SOCIAL_CLOUD();
            INJECT_ROOM_BAR_INVITE_BUTTON();
        };
    }

    const _ORIG_LOGOUT_PS = window.LOGOUT_ACCOUNT;
    if (typeof _ORIG_LOGOUT_PS === 'function') {
        window.LOGOUT_ACCOUNT = function() {
            if (friendsRef) { friendsRef.off(); friendsRef = null; }
            if (invitesRef) { invitesRef.off(); invitesRef = null; }
            boundOwnerKey = '';
            window._psFriends = {};
            window._psInvites = {};
            return _ORIG_LOGOUT_PS();
        };
    }

    SYNC_PARTY_SOCIAL_CLOUD();
    if (CUR_USER() && !CUR_ROOM()) {
        INJECT_HUB_SOCIAL_BUTTON();
        RENDER_HOME_LFG_WIDGET();
    } else if (CUR_ROOM()) {
        INJECT_ROOM_BAR_INVITE_BUTTON();
    }
})();