// ================================================================
// 🏛️ КЛАССИЧЕСКИЙ РОЛЕВОЙ ФОРУМ ТАВЕРНЫ («КРОВЬ ТИТАНОВ» / OLD-SCHOOL RPG)
// Разделы, темы, ветки обсуждений, BB-коды, спойлеры, цитирование,
// форумные броски кубиков [roll], подписи, ранги и лайки (tavern_forum.js)
// Хранится в ветке Firebase campaign_v2/tavern_forum
// ================================================================
(function INIT_TAVERN_FORUM_V1() {
  const FB_ROOT = "https://dnds-23b7d-default-rtdb.firebaseio.com/campaign_v2";
  const LS_THREADS_KEY = 'dnd_tavern_forum_threads_v1';
  const LS_SIGS_KEY = 'dnd_tavern_forum_sigs_v1';
  const LS_READ_KEY = 'dnd_tavern_forum_read_v1';

  const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const SAFE_KEY = s => String(s || '').toLowerCase().trim().replace(/[.#$\[\]\/]/g, '_');

  const CUR_USER = () => (typeof GET_CURRENT_USER === 'function') ? GET_CURRENT_USER() : null;
  const CUR_LOGIN = () => { const u = CUR_USER(); return u && u.login ? SAFE_KEY(u.login) : ''; };
  const IS_ADM = () => (typeof window.IS_ADMIN === 'function') && window.IS_ADMIN();

  // ================================================================
  // 1. РАЗДЕЛЫ ФОРУМА И ПРЕФИКСЫ ТЕМ
  // ================================================================
  const FORUM_CATEGORIES = [
    {
      id: 'tavern',
      icon: '🍻',
      title: 'Трактир «У Притишья»',
      desc: 'Свободные беседы у очага, знакомства игроков, байки из жизни и околоигровой трёп.'
    },
    {
      id: 'lfg',
      icon: '⚔️',
      title: 'Набор в походы и кампании',
      desc: 'Поиск игроков и Гейм-Мастеров, анонсы приключений, ваншотов и долгих хроник.'
    },
    {
      id: 'chronicles',
      icon: '📜',
      title: 'Хроники, отчёты и лор',
      desc: 'Летописи прошедших партий, авторские миры, квенты героев и художественные рассказы.'
    },
    {
      id: 'rules',
      icon: '🎲',
      title: 'Правила, билды и механики D&D',
      desc: 'Обсуждение классов, мультиклассов, заклинаний, хоумбрю и тактики сражений.'
    },
    {
      id: 'workshop',
      icon: '🛠️',
      title: 'Мастерская и предложения по сайту',
      desc: 'Идеи по развитию портала, обсуждение новых модулей, карт, листов и интерфейсов.'
    }
  ];

  const TOPIC_PREFIXES = [
    { id: '', label: 'Без префикса', color: '#9a9286' },
    { id: 'Обсуждение', label: '[Обсуждение]', color: '#d2b278' },
    { id: 'Поиск группы', label: '[Поиск группы]', color: '#6cb878' },
    { id: 'Лор', label: '[Лор]', color: '#c084fc' },
    { id: 'Гайд', label: '[Гайд]', color: '#38bdf8' },
    { id: 'Вопрос', label: '[Вопрос]', color: '#f59e0b' },
    { id: 'Идея', label: '[Идея]', color: '#f472b6' }
  ];

  const FORUM_RANKS = [
    { min: 0, title: 'Новичок таверны', icon: '🌱' },
    { min: 5, title: 'Бывалый путник', icon: '🥾' },
    { min: 15, title: 'Странствующий бард', icon: '🪕' },
    { min: 35, title: 'Ветеран походов', icon: '⚔️' },
    { min: 70, title: 'Хранитель хроник', icon: '📜' },
    { min: 130, title: 'Легенда Притишья', icon: '👑' }
  ];

  function GET_FORUM_RANK(postCount) {
    let best = FORUM_RANKS[0];
    for (const r of FORUM_RANKS) {
      if (postCount >= r.min) best = r;
    }
    return best;
  }

  // ================================================================
  // 2. СОСТОЯНИЕ ФОРУМА И ЛОКАЛЬНЫЙ КЭШ
  // ================================================================
  window._forumThreads = {};      // { [threadId]: threadObj }
  window._forumSignatures = {};   // { [loginKey]: string }
  window._forumUi = {
    view: 'categories',           // 'categories' | 'category' | 'thread' | 'new_thread' | 'search'
    catId: 'tavern',
    threadId: null,
    page: 1,
    searchQuery: '',
    filterMode: 'all',            // 'all' | 'unread' | 'mine'
    newCatId: 'tavern',
    newPrefix: '',
    newDraftImgs: [],
    replyDraftImgs: [],
    editingPost: null             // { threadId, postId, text }
  };

  let forumCloudBound = false;
  let forumSyncStarted = false;

  try {
    const rawT = localStorage.getItem(LS_THREADS_KEY);
    if (rawT) window._forumThreads = JSON.parse(rawT) || {};
    const rawS = localStorage.getItem(LS_SIGS_KEY);
    if (rawS) window._forumSignatures = JSON.parse(rawS) || {};
  } catch (e) {}

  function GET_READ_MAP() {
    try { return JSON.parse(localStorage.getItem(LS_READ_KEY) || '{}') || {}; } catch (e) { return {}; }
  }
  function MARK_THREAD_READ(tid, ts) {
    const k = CUR_LOGIN();
    if (!k || !tid) return;
    const map = GET_READ_MAP();
    map[`${k}:${tid}`] = Math.max(Number(map[`${k}:${tid}`] || 0), Number(ts || Date.now()));
    try { localStorage.setItem(LS_READ_KEY, JSON.stringify(map)); } catch (e) {}
  }
  function IS_THREAD_UNREAD(t) {
    const k = CUR_LOGIN();
    if (!k || !t || !t.id) return false;
    if (SAFE_KEY(t.lastPostLogin || t.authorLogin) === k && !GET_READ_MAP()[`${k}:${t.id}`]) {
      MARK_THREAD_READ(t.id, t.lastPostTs || t.createdAt);
      return false;
    }
    const seenTs = Number(GET_READ_MAP()[`${k}:${t.id}`] || 0);
    return Number(t.lastPostTs || t.createdAt || 0) > seenTs;
  }

  function GET_USER_PROFILE_SAFE(loginKey) {
    const lk = SAFE_KEY(loginKey);
    const prof = (window._hubProfilesCache && window._hubProfilesCache[lk]) || {};
    const accs = (typeof GET_ACCOUNTS === 'function') ? GET_ACCOUNTS() : {};
    const acc = accs[lk] || {};
    return {
      login: lk,
      displayName: prof.displayName || acc.displayName || acc.login || lk || 'Путник',
      avatar: prof.avatar || '',
      status: prof.status || '☕ В таверне'
    };
  }

  function IS_ONLINE_SAFE(loginKey) {
    const lk = SAFE_KEY(loginKey);
    if (!lk) return false;
    if (lk === CUR_LOGIN()) return true;
    return Object.values(window._hubOnlineUsers || {}).some(u => u && SAFE_KEY(u.login) === lk);
  }

  function FORMAT_DATE_RU(ts) {
    const d = new Date(Number(ts) || Date.now());
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function GET_ALL_THREADS_ARRAY() {
    return Object.values(window._forumThreads || {}).filter(t => t && t.id && t.title);
  }

  function GET_THREAD_POSTS_ARRAY(t) {
    if (!t || !t.posts || typeof t.posts !== 'object') return [];
    return Object.values(t.posts)
      .filter(p => p && p.id)
      .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0));
  }

  function COUNT_USER_FORUM_POSTS(loginKey) {
    const lk = SAFE_KEY(loginKey);
    let cnt = 0;
    GET_ALL_THREADS_ARRAY().forEach(t => {
      GET_THREAD_POSTS_ARRAY(t).forEach(p => {
        if (SAFE_KEY(p.login) === lk) cnt++;
      });
    });
    return cnt;
  }

  // ================================================================
  // 3. ПАРСЕР BB-КОДОВ И ЧЕСТНЫЕ ФОРУМНЫЕ БРОСКИ КУБИКОВ [roll]
  // ================================================================
  function RESOLVE_ROLL_TAGS_ON_SUBMIT(rawText) {
    return String(rawText || '').replace(/\[roll\]([^\[]+?)\[\/roll\]/gi, (_, exprRaw) => {
      const expr = exprRaw.trim().toLowerCase().replace(/\s+/g, '');
      const m = expr.match(/^(\d{1,2})d(\d{1,3})([+-]\d{1,3})?$/);
      if (!m) return `[roll]${exprRaw}[/roll]`;
      const count = Math.max(1, Math.min(20, parseInt(m[1], 10)));
      const sides = Math.max(2, Math.min(1000, parseInt(m[2], 10)));
      const mod = m[3] ? parseInt(m[3], 10) : 0;
      const rolls = [];
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        sum += r;
      }
      const total = sum + mod;
      const modStr = mod > 0 ? `+${mod}` : (mod < 0 ? `${mod}` : '');
      return `[rolled:${count}d${sides}${modStr}=${total}|${rolls.join(',')}]`;
    });
  }

  function RENDER_FORUM_BBCODE(rawText) {
    let s = ESC(rawText || '');

    // Зафиксированные броски кубиков [rolled:1d20+5=22|17]
    s = s.replace(/\[rolled:([^=\]]+)=([+-]?\d+)\|([^\]]*)\]/g, (_, formula, total, rollsStr) => {
      const rolls = rollsStr.split(',').map(x => parseInt(x, 10)).filter(n => !isNaN(n));
      const isCrit20 = /^1d20([+-]\d+)?$/i.test(formula) && rolls[0] === 20;
      const isCrit1 = /^1d20([+-]\d+)?$/i.test(formula) && rolls[0] === 1;
      const borderCol = isCrit20 ? '#eab308' : (isCrit1 ? '#ef4444' : 'var(--ui-accent,#d2b278)');
      const badge = isCrit20 ? ' 🔥 КРИТ!' : (isCrit1 ? ' 💀 ПРОВАЛ!' : '');
      return `<span class="tf-roll-chip" style="border-color:${borderCol};" title="Выпало на костях: [${ESC(rollsStr)}]">🎲 <b>${ESC(formula)}</b> → <b style="color:${borderCol}; font-size:1.02em;">${ESC(total)}</b>${badge} <small style="color:var(--ui-muted,#9a9286);">(${ESC(rollsStr)})</small></span>`;
    });

    s = s.replace(/\[roll\]([^\[]+?)\[\/roll\]/gi, '<span class="tf-roll-chip">🎲 $1</span>');

    for (let pass = 0; pass < 2; pass++) {
      s = s.replace(/\[quote=([^\]]+)\]([\s\S]*?)\[\/quote\]/gi, (_, author, body) =>
        `<div class="tf-quote-box"><div class="tf-quote-hdr">❝ ${author} писал(а):</div><div class="tf-quote-body">${body.trim()}</div></div>`
      );
      s = s.replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, (_, body) =>
        `<div class="tf-quote-box"><div class="tf-quote-hdr">❝ Цитата:</div><div class="tf-quote-body">${body.trim()}</div></div>`
      );
    }

    s = s.replace(/\[spoiler=([^\]]+)\]([\s\S]*?)\[\/spoiler\]/gi, (_, title, body) =>
      `<details class="tf-spoiler"><summary>👁️ Спойлер: ${title}</summary><div class="tf-spoiler-body">${body.trim()}</div></details>`
    );
    s = s.replace(/\[spoiler\]([\s\S]*?)\[\/spoiler\]/gi, (_, body) =>
      `<details class="tf-spoiler"><summary>👁️ Скрытый текст (нажмите, чтобы открыть)</summary><div class="tf-spoiler-body">${body.trim()}</div></details>`
    );

    s = s
      .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<b>$1</b>')
      .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<i>$1</i>')
      .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>')
      .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>')
      .replace(/\*\*([^\*]+)\*\*/g, '<b>$1</b>')
      .replace(/\*([^\*]+)\*/g, '<i>$1</i>');

    return s.replace(/\n/g, '<br>');
  }

  // ================================================================
  // 4. ОБЛАЧНАЯ СИНХРОНИЗАЦИЯ FIREBASE
  // ================================================================
  function SYNC_FORUM_CLOUD() {
    if (forumSyncStarted) return;
    forumSyncStarted = true;

    let restFallbackTimer = 0;
    const attach = () => {
      if (forumCloudBound) return true;
      if (window.firebase && firebase.apps && firebase.apps.length) {
        forumCloudBound = true;
        if (restFallbackTimer) { clearTimeout(restFallbackTimer); restFallbackTimer = 0; }
        const root = firebase.database().ref('campaign_v2/tavern_forum');
        root.child('threads').on('value', snap => {
          const val = snap.val();
          window._forumThreads = (val && typeof val === 'object') ? val : {};
          try { localStorage.setItem(LS_THREADS_KEY, JSON.stringify(window._forumThreads)); } catch (e) {}
          REFRESH_FORUM_IF_ACTIVE();
        });
        root.child('signatures').on('value', snap => {
          const val = snap.val();
          window._forumSignatures = (val && typeof val === 'object') ? val : {};
          try { localStorage.setItem(LS_SIGS_KEY, JSON.stringify(window._forumSignatures)); } catch (e) {}
          REFRESH_FORUM_IF_ACTIVE();
        });
        return true;
      }
      return false;
    };
    if (!attach()) {
      const t = setInterval(() => { if (attach()) clearInterval(t); }, 350);
      setTimeout(() => clearInterval(t), 20000);
      restFallbackTimer = setTimeout(() => {
        restFallbackTimer = 0;
        if (forumCloudBound) return;
        Promise.all([
          fetch(`${FB_ROOT}/tavern_forum/threads.json`).then(r => r.ok ? r.json() : null).catch(() => null),
          fetch(`${FB_ROOT}/tavern_forum/signatures.json`).then(r => r.ok ? r.json() : null).catch(() => null)
        ]).then(([threads, sigs]) => {
          if (forumCloudBound) return;
          if (threads && typeof threads === 'object') {
            window._forumThreads = threads;
            try { localStorage.setItem(LS_THREADS_KEY, JSON.stringify(threads)); } catch (e) {}
          }
          if (sigs && typeof sigs === 'object') {
            window._forumSignatures = sigs;
            try { localStorage.setItem(LS_SIGS_KEY, JSON.stringify(sigs)); } catch (e) {}
          }
          REFRESH_FORUM_IF_ACTIVE();
        });
      }, 2000);
    }
  }

  function SAVE_THREAD_TO_CLOUD(threadObj) {
    if (!threadObj || !threadObj.id) return;
    window._forumThreads[threadObj.id] = threadObj;
    try { localStorage.setItem(LS_THREADS_KEY, JSON.stringify(window._forumThreads)); } catch (e) {}
    if (window.firebase && firebase.apps && firebase.apps.length) {
      firebase.database().ref(`campaign_v2/tavern_forum/threads/${threadObj.id}`).set(threadObj).catch(() => {});
    } else {
      fetch(`${FB_ROOT}/tavern_forum/threads/${encodeURIComponent(threadObj.id)}.json`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(threadObj)
      }).catch(() => {});
    }
  }

  function REFRESH_FORUM_IF_ACTIVE() {
    if (typeof GET_SESSION === 'function' && GET_SESSION()) return;
    if (!CUR_USER()) return;
    UPDATE_FORUM_NAV_BADGE();
    if (window._hubMainTab === 'forum') {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.id === 'tf-reply-text' || activeEl.id === 'tf-new-text' || activeEl.id === 'tf-new-title' || activeEl.id === 'tf-edit-post-ta')) {
        return;
      }
      RENDER_FORUM_ROOT();
    }
  }

  function COUNT_UNREAD_THREADS() {
    return GET_ALL_THREADS_ARRAY().filter(IS_THREAD_UNREAD).length;
  }

  function UPDATE_FORUM_NAV_BADGE() {
    const btn = document.querySelector('[data-forum-tab-btn]');
    if (!btn) return;
    const cnt = COUNT_UNREAD_THREADS();
    let b = btn.querySelector('[data-tf-badge]');
    if (cnt > 0) {
      if (!b) {
        btn.insertAdjacentHTML('beforeend', `<span data-tf-badge="1" style="background:#a84848; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.68rem; margin-left:4px; font-weight:700;">${cnt}</span>`);
      } else {
        b.textContent = String(cnt);
      }
    } else if (b) {
      b.remove();
    }
  }

  // ================================================================
  // 5. СТИЛИ КЛАССИЧЕСКОГО РОЛЕВОГО ФОРУМА
  // ================================================================
  function ENSURE_FORUM_CSS() {
    if (document.getElementById('tavern-forum-css')) return;
    const st = document.createElement('style');
    st.id = 'tavern-forum-css';
    st.textContent = `
      .tf-wrap {
        display: flex;
        flex-direction: column;
        gap: 14px;
        text-align: left;
      }
      .tf-topbar {
        background: var(--ui-panel, #221f1c);
        border: 1px solid var(--ui-border-strong, #695c4c);
        border-radius: 12px;
        padding: 12px 16px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
        box-shadow: var(--ui-shadow, 0 4px 14px rgba(0,0,0,0.34));
      }
      .tf-breadcrumbs {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 0.9rem;
        color: var(--ui-muted, #a69e92);
      }
      .tf-crumb-link {
        color: var(--ui-accent, #d2b278);
        font-weight: 700;
        cursor: pointer;
        text-decoration: none;
      }
      .tf-crumb-link:hover { text-decoration: underline; }

      .tf-board-box {
        background: var(--ui-panel, #221f1c);
        border: 1px solid var(--ui-border-strong, #695c4c);
        border-radius: 12px;
        overflow: hidden;
        box-shadow: var(--ui-shadow, 0 4px 14px rgba(0,0,0,0.34));
      }
      .tf-board-head {
        background: linear-gradient(90deg, rgba(210,178,120,0.18), rgba(22,20,18,0.9));
        border-bottom: 1px solid var(--ui-border-strong, #695c4c);
        padding: 10px 15px;
        display: grid;
        grid-template-columns: 1fr 120px 250px;
        gap: 10px;
        font-size: 0.8rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ui-accent, #d2b278);
      }
      .tf-cat-row {
        display: grid;
        grid-template-columns: 1fr 120px 250px;
        gap: 10px;
        align-items: center;
        padding: 13px 15px;
        border-bottom: 1px solid var(--ui-border, #3e372f);
        background: var(--ui-panel2, #161412);
        transition: background 0.14s;
      }
      .tf-cat-row:last-child { border-bottom: none; }
      .tf-cat-row:hover { background: rgba(210,178,120,0.06); }
      .tf-cat-icon {
        width: 44px;
        height: 44px;
        border-radius: 10px;
        background: var(--ui-panel, #221f1c);
        border: 1px solid var(--ui-border-strong, #695c4c);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.45rem;
        flex-shrink: 0;
      }

      .tf-topic-row {
        display: grid;
        grid-template-columns: 1fr 120px 250px;
        gap: 10px;
        align-items: center;
        padding: 11px 15px;
        border-bottom: 1px solid var(--ui-border, #3e372f);
        background: var(--ui-panel2, #161412);
        transition: background 0.14s;
      }
      .tf-topic-row:last-child { border-bottom: none; }
      .tf-topic-row:hover { background: rgba(210,178,120,0.06); }
      .tf-topic-row.is-pinned {
        background: linear-gradient(90deg, rgba(210,178,120,0.11), var(--ui-panel2, #161412) 55%);
        border-left: 3px solid var(--ui-accent, #d2b278);
      }

      .tf-post-card {
        display: grid;
        grid-template-columns: 205px 1fr;
        background: var(--ui-panel, #221f1c);
        border: 1px solid var(--ui-border-strong, #695c4c);
        border-radius: 11px;
        overflow: hidden;
        box-shadow: 0 3px 10px rgba(0,0,0,0.28);
      }
      .tf-post-card.is-op {
        border-color: var(--ui-accent, #d2b278);
      }
      .tf-post-author {
        background: var(--ui-panel2, #161412);
        border-right: 1px solid var(--ui-border, #3e372f);
        padding: 14px 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 6px;
      }
      .tf-post-main {
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 12px 16px;
        min-width: 0;
      }
      .tf-post-meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        padding-bottom: 8px;
        margin-bottom: 10px;
        border-bottom: 1px dashed var(--ui-border, #3e372f);
        font-size: 0.78rem;
        color: var(--ui-muted, #9a9286);
      }
      .tf-post-body {
        font-size: 0.94rem;
        line-height: 1.56;
        color: var(--ui-text, #e5e0d7);
        word-break: break-word;
      }
      .tf-signature {
        margin-top: 14px;
        padding-top: 8px;
        border-top: 1px solid rgba(255,255,255,0.08);
        font-size: 0.8rem;
        color: var(--ui-muted, #9a9286);
        font-style: italic;
      }

      .tf-quote-box {
        background: rgba(12, 11, 10, 0.65);
        border: 1px solid var(--ui-border, #3e372f);
        border-left: 3px solid var(--ui-accent, #d2b278);
        border-radius: 0 8px 8px 0;
        padding: 8px 12px;
        margin: 8px 0;
      }
      .tf-quote-hdr {
        font-size: 0.78rem;
        font-weight: 700;
        color: var(--ui-accent, #d2b278);
        margin-bottom: 4px;
      }
      .tf-quote-body {
        font-size: 0.88rem;
        color: var(--ui-muted, #bbb3a6);
      }
      .tf-spoiler {
        background: rgba(12, 11, 10, 0.55);
        border: 1px dashed var(--ui-border-strong, #695c4c);
        border-radius: 8px;
        padding: 6px 10px;
        margin: 8px 0;
      }
      .tf-spoiler summary {
        cursor: pointer;
        font-size: 0.84rem;
        font-weight: 700;
        color: var(--ui-accent, #d2b278);
        user-select: none;
      }
      .tf-spoiler-body {
        margin-top: 8px;
        padding-top: 6px;
        border-top: 1px solid rgba(255,255,255,0.08);
        font-size: 0.9rem;
      }
      .tf-roll-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        background: #12100e;
        border: 1px solid var(--ui-accent, #d2b278);
        border-radius: 7px;
        padding: 2px 9px;
        margin: 2px 0;
        font-size: 0.86rem;
      }
      .tf-bb-bar {
        display: flex;
        gap: 5px;
        flex-wrap: wrap;
        align-items: center;
      }
      .tf-bb-btn {
        padding: 4px 8px !important;
        font-size: 0.78rem !important;
        background: var(--ui-panel, #221f1c) !important;
        color: var(--ui-text, #e5e0d7) !important;
        border: 1px solid var(--ui-border, #3e372f) !important;
        border-radius: 6px !important;
        cursor: pointer;
        box-shadow: none !important;
      }
      .tf-bb-btn:hover { border-color: var(--ui-accent, #d2b278) !important; }

      @media (max-width: 860px) {
        .tf-board-head { display: none; }
        .tf-cat-row, .tf-topic-row { grid-template-columns: 1fr; }
        .tf-post-card { grid-template-columns: 1fr; }
        .tf-post-author {
          flex-direction: row;
          text-align: left;
          border-right: none;
          border-bottom: 1px solid var(--ui-border, #3e372f);
          padding: 10px 12px;
        }
      }
    `;
    document.head.appendChild(st);
  }

  // ================================================================
  // 6. НАВИГАЦИЯ И ДЕЙСТВИЯ ПОЛЬЗОВАТЕЛЯ НА ФОРУМЕ
  // ================================================================
  window.TF_GO_HOME = function() {
    window._forumUi.view = 'categories';
    window._forumUi.threadId = null;
    window._forumUi.page = 1;
    RENDER_FORUM_ROOT();
  };

  window.TF_OPEN_CATEGORY = function(catId, page = 1) {
    window._forumUi.view = 'category';
    window._forumUi.catId = catId || 'tavern';
    window._forumUi.threadId = null;
    window._forumUi.page = page || 1;
    RENDER_FORUM_ROOT();
  };

  window.TF_OPEN_THREAD = function(threadId, page = 1) {
    const t = window._forumThreads[threadId];
    if (!t) return;
    window._forumUi.view = 'thread';
    window._forumUi.catId = t.catId || 'tavern';
    window._forumUi.threadId = threadId;
    const posts = GET_THREAD_POSTS_ARRAY(t);
    const totalPages = Math.max(1, Math.ceil(posts.length / 12));
    window._forumUi.page = page === 'last' ? totalPages : Math.max(1, Math.min(totalPages, page || 1));

    t.views = (Number(t.views) || 0) + 1;
    MARK_THREAD_READ(threadId, Math.max(Number(t.lastPostTs) || 0, Date.now()));
    UPDATE_FORUM_NAV_BADGE();
    RENDER_FORUM_ROOT();

    if (window.firebase && firebase.apps && firebase.apps.length) {
      firebase.database().ref(`campaign_v2/tavern_forum/threads/${threadId}/views`).set(t.views).catch(() => {});
    }
  };

  window.TF_OPEN_NEW_THREAD = function(defaultCatId) {
    window._forumUi.view = 'new_thread';
    window._forumUi.newCatId = defaultCatId || window._forumUi.catId || 'tavern';
    window._forumUi.newDraftImgs = [];
    RENDER_FORUM_ROOT();
    setTimeout(() => document.getElementById('tf-new-title')?.focus(), 40);
  };

  window.TF_RUN_SEARCH = function(q, filterMode) {
    if (q !== undefined) window._forumUi.searchQuery = String(q);
    if (filterMode !== undefined) window._forumUi.filterMode = filterMode;
    window._forumUi.view = 'search';
    RENDER_FORUM_ROOT();
  };

  window.TF_INSERT_BB = function(targetId, tag, param) {
    const ta = document.getElementById(targetId);
    if (!ta) return;
    const s = ta.selectionStart || 0;
    const e = ta.selectionEnd || 0;
    const sel = ta.value.slice(s, e);
    let ins = '';
    if (tag === 'b') ins = `[b]${sel || 'жирный текст'}[/b]`;
    else if (tag === 'i') ins = `[i]${sel || 'курсив'}[/i]`;
    else if (tag === 'u') ins = `[u]${sel || 'подчёркнутый'}[/u]`;
    else if (tag === 's') ins = `[s]${sel || 'зачёркнутый'}[/s]`;
    else if (tag === 'quote') ins = `[quote${param ? '=' + param : ''}]${sel || 'цитата'}[/quote]\n`;
    else if (tag === 'spoiler') ins = `[spoiler=Скрытое]${sel || 'текст под спойлером'}[/spoiler]`;
    else if (tag === 'roll') ins = `[roll]${sel || '1d20'}[/roll]`;
    ta.value = ta.value.slice(0, s) + ins + ta.value.slice(e);
    ta.focus();
    ta.setSelectionRange(s + ins.length, s + ins.length);
  };

  window.TF_UPLOAD_DRAFT_IMG = function(mode) {
    const arr = mode === 'new' ? window._forumUi.newDraftImgs : window._forumUi.replyDraftImgs;
    if (arr.length >= 3) {
      showMessage('🖼️ Лимит изображений', 'К одному сообщению на форуме можно прикрепить до 3 картинок.');
      return;
    }
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*';
    inp.onchange = e => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = ev => {
        const img = new Image();
        img.onload = () => {
          const maxSide = 900;
          const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
          const c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(img.width * scale));
          c.height = Math.max(1, Math.round(img.height * scale));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          arr.push(c.toDataURL('image/jpeg', 0.8));
          RENDER_FORUM_DRAFT_IMGS(mode);
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(f);
    };
    inp.click();
  };

  window.TF_REMOVE_DRAFT_IMG = function(mode, idx) {
    const arr = mode === 'new' ? window._forumUi.newDraftImgs : window._forumUi.replyDraftImgs;
    arr.splice(idx, 1);
    RENDER_FORUM_DRAFT_IMGS(mode);
  };

  function RENDER_FORUM_DRAFT_IMGS(mode) {
    const box = document.getElementById(mode === 'new' ? 'tf-new-imgs-box' : 'tf-reply-imgs-box');
    if (!box) return;
    const arr = mode === 'new' ? window._forumUi.newDraftImgs : window._forumUi.replyDraftImgs;
    if (!arr.length) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = 'flex';
    box.innerHTML = arr.map((src, idx) => `
      <div style="position:relative; width:72px; height:72px;">
        <img src="${src}" style="width:100%; height:100%; object-fit:cover; border-radius:7px; border:1px solid var(--ui-border-strong,#695c4c);">
        <button data-custom-bg="1" onclick="TF_REMOVE_DRAFT_IMG('${mode}', ${idx})" style="position:absolute; top:-5px; right:-5px; width:19px; height:19px; border-radius:50%; padding:0; font-size:0.68rem; background:#7e3d3d; color:#fff; border:1px solid #f87171; cursor:pointer; box-shadow:none;">✕</button>
      </div>`).join('');
  }

  window.TF_CREATE_THREAD = function() {
    const u = CUR_USER(), myKey = CUR_LOGIN();
    if (!u || !myKey) return;
    const catId = document.getElementById('tf-new-cat')?.value || 'tavern';
    const prefix = document.getElementById('tf-new-prefix')?.value || '';
    const title = (document.getElementById('tf-new-title')?.value || '').trim();
    const rawText = (document.getElementById('tf-new-text')?.value || '').trim();
    const images = (window._forumUi.newDraftImgs || []).slice(0, 3);

    if (title.length < 3) {
      showMessage('⚠️ Короткий заголовок', 'Введите заголовок темы (минимум 3 символа).');
      return;
    }
    if (!rawText && !images.length) {
      showMessage('⚠️ Пустое сообщение', 'Напишите текст первого сообщения или прикрепите картинку.');
      return;
    }

    const now = Date.now();
    const tid = 'th_' + now + '_' + Math.random().toString(36).slice(2, 6);
    const pid = 'fp_' + now + '_' + Math.random().toString(36).slice(2, 6);
    const text = RESOLVE_ROLL_TAGS_ON_SUBMIT(rawText).slice(0, 5000);

    const firstPost = {
      id: pid,
      login: myKey,
      text,
      images,
      ts: now,
      likes: {}
    };

    const thread = {
      id: tid,
      catId,
      prefix,
      title: title.slice(0, 140),
      authorLogin: myKey,
      createdAt: now,
      lastPostTs: now,
      lastPostLogin: myKey,
      pinned: false,
      locked: false,
      views: 1,
      posts: { [pid]: firstPost }
    };

    window._forumUi.newDraftImgs = [];
    SAVE_THREAD_TO_CLOUD(thread);
    MARK_THREAD_READ(tid, now + 10);

    if (typeof window.PP_ADD_XP === 'function') {
      window.PP_ADD_XP(25, 'Создана тема на форуме Таверны', 'forumThreadCnt', 2);
    }
    window.TF_OPEN_THREAD(tid, 1);
  };

  window.TF_SUBMIT_REPLY = function(threadId) {
    const u = CUR_USER(), myKey = CUR_LOGIN();
    const t = window._forumThreads[threadId];
    if (!u || !myKey || !t) return;
    if (t.locked && !IS_ADM()) {
      showMessage('🔒 Тема закрыта', 'Автор или модератор закрыл эту тему для новых ответов.');
      return;
    }
    const ta = document.getElementById('tf-reply-text');
    const rawText = (ta ? ta.value : '').trim();
    const images = (window._forumUi.replyDraftImgs || []).slice(0, 3);
    if (!rawText && !images.length) return;

    const now = Date.now();
    const pid = 'fp_' + now + '_' + Math.random().toString(36).slice(2, 6);
    const text = RESOLVE_ROLL_TAGS_ON_SUBMIT(rawText).slice(0, 4000);

    if (!t.posts || typeof t.posts !== 'object') t.posts = {};
    t.posts[pid] = {
      id: pid,
      login: myKey,
      text,
      images,
      ts: now,
      likes: {}
    };
    t.lastPostTs = now;
    t.lastPostLogin = myKey;

    if (ta) ta.value = '';
    window._forumUi.replyDraftImgs = [];
    SAVE_THREAD_TO_CLOUD(t);
    MARK_THREAD_READ(threadId, now + 10);

    if (typeof window.PP_ADD_XP === 'function') {
      window.PP_ADD_XP(8, '', 'forumPostCnt', 5);
    }
    window.TF_OPEN_THREAD(threadId, 'last');
  };

  window.TF_QUOTE_POST = function(threadId, postId) {
    const t = window._forumThreads[threadId];
    const p = t && t.posts && t.posts[postId];
    if (!p) return;
    const prof = GET_USER_PROFILE_SAFE(p.login);
    const cleanSnippet = String(p.text || '')
      .replace(/\[quote[^\]]*\][\s\S]*?\[\/quote\]/gi, '')
      .trim()
      .slice(0, 320);
    const ta = document.getElementById('tf-reply-text');
    if (!ta) return;
    const block = `[quote=${prof.displayName}]${cleanSnippet}[/quote]\n`;
    ta.value = (ta.value ? ta.value + '\n' : '') + block;
    ta.focus();
    ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  window.TF_MENTION_AUTHOR = function(loginKey) {
    const ta = document.getElementById('tf-reply-text');
    if (!ta) return;
    const tag = `[b]@${SAFE_KEY(loginKey)}[/b], `;
    if (!ta.value.startsWith(tag)) ta.value = tag + ta.value;
    ta.focus();
    ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  window.TF_TOGGLE_POST_LIKE = function(threadId, postId) {
    const myKey = CUR_LOGIN();
    const t = window._forumThreads[threadId];
    const p = t && t.posts && t.posts[postId];
    if (!myKey || !p) return;
    if (!p.likes || typeof p.likes !== 'object') p.likes = {};
    const had = !!p.likes[myKey];
    if (had) delete p.likes[myKey];
    else p.likes[myKey] = true;
    RENDER_FORUM_ROOT();

    if (window.firebase && firebase.apps && firebase.apps.length) {
      const ref = firebase.database().ref(`campaign_v2/tavern_forum/threads/${threadId}/posts/${postId}/likes/${myKey}`);
      if (had) ref.remove().catch(() => {}); else ref.set(true).catch(() => {});
    } else {
      SAVE_THREAD_TO_CLOUD(t);
    }
  };

  window.TF_START_EDIT_POST = function(threadId, postId) {
    const myKey = CUR_LOGIN();
    const t = window._forumThreads[threadId];
    const p = t && t.posts && t.posts[postId];
    if (!p || (!IS_ADM() && SAFE_KEY(p.login) !== myKey)) return;
    window._forumUi.editingPost = { threadId, postId, text: p.text || '' };
    RENDER_FORUM_ROOT();
    setTimeout(() => document.getElementById('tf-edit-post-ta')?.focus(), 30);
  };

  window.TF_SAVE_EDIT_POST = function() {
    const ed = window._forumUi.editingPost;
    if (!ed) return;
    const t = window._forumThreads[ed.threadId];
    const p = t && t.posts && t.posts[ed.postId];
    const newTxt = (document.getElementById('tf-edit-post-ta')?.value || '').trim();
    if (!p || !CUR_LOGIN() || (!IS_ADM() && SAFE_KEY(p.login) !== CUR_LOGIN())) return;
    if (p && newTxt) {
      p.text = RESOLVE_ROLL_TAGS_ON_SUBMIT(newTxt).slice(0, 5000);
      p.editedAt = Date.now();
      SAVE_THREAD_TO_CLOUD(t);
    }
    window._forumUi.editingPost = null;
    RENDER_FORUM_ROOT();
  };

  window.TF_DELETE_POST = function(threadId, postId) {
    const myKey = CUR_LOGIN();
    const t = window._forumThreads[threadId];
    const p = t && t.posts && t.posts[postId];
    if (!p || (!IS_ADM() && SAFE_KEY(p.login) !== myKey)) return;
    const allPosts = GET_THREAD_POSTS_ARRAY(t);
    if (allPosts.length && allPosts[0].id === postId) {
      if (!confirm('Это первое сообщение темы. Удалить всю тему целиком?')) return;
      delete window._forumThreads[threadId];
      try { localStorage.setItem(LS_THREADS_KEY, JSON.stringify(window._forumThreads)); } catch (e) {}
      if (window.firebase && firebase.apps && firebase.apps.length) {
        firebase.database().ref(`campaign_v2/tavern_forum/threads/${threadId}`).remove().catch(() => {});
      } else {
        fetch(`${FB_ROOT}/tavern_forum/threads/${encodeURIComponent(threadId)}.json`, { method: 'DELETE' }).catch(() => {});
      }
      window.TF_OPEN_CATEGORY(t.catId || 'tavern');
      return;
    }
    if (!confirm('Удалить это сообщение?')) return;
    delete t.posts[postId];
    const rem = GET_THREAD_POSTS_ARRAY(t);
    const last = rem[rem.length - 1];
    if (last) {
      t.lastPostTs = last.ts;
      t.lastPostLogin = last.login;
    }
    SAVE_THREAD_TO_CLOUD(t);
    RENDER_FORUM_ROOT();
  };

  window.TF_TOGGLE_THREAD_FLAG = function(threadId, flagName) {
    const myKey = CUR_LOGIN();
    const t = window._forumThreads[threadId];
    if (!t || !['pinned', 'locked'].includes(flagName)) return;
    if (flagName === 'pinned' && !IS_ADM()) return;
    if (flagName === 'locked' && !IS_ADM() && SAFE_KEY(t.authorLogin) !== myKey) return;
    t[flagName] = !t[flagName];
    SAVE_THREAD_TO_CLOUD(t);
    RENDER_FORUM_ROOT();
  };

  window.TF_OPEN_SIGNATURE_MODAL = function() {
    const myKey = CUR_LOGIN();
    if (!myKey) return;
    const curSig = window._forumSignatures[myKey] || '';
    let m = document.getElementById('tf-sig-modal');
    if (!m) {
      m = document.createElement('div');
      m.className = 'modal';
      m.id = 'tf-sig-modal';
      m.style.zIndex = '96600';
      m.innerHTML = `<div class="modal-content" id="tf-sig-modal-body" style="max-width:500px; width:94%;"></div>`;
      m.addEventListener('click', e => { if (e.target === m) m.classList.remove('active'); });
      document.body.appendChild(m);
    }
    document.getElementById('tf-sig-modal-body').innerHTML = `
      <h2 style="margin-top:0;">✍️ Моя подпись на форуме</h2>
      <p style="font-size:0.86rem; color:var(--ui-muted,#aaa); text-align:left;">
        Подпись отображается под чертой в конце каждого вашего сообщения на форуме (поддерживаются теги <code>[b]</code>, <code>[i]</code>, <code>[u]</code>, до 180 символов).
      </p>
      <textarea id="tf-sig-input" maxlength="180" style="width:100%; min-height:74px; padding:9px; text-align:left;">${ESC(curSig)}</textarea>
      <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:12px;">
        <button class="btn-save" onclick="TF_SAVE_SIGNATURE()">💾 Сохранить подпись</button>
        <button onclick="document.getElementById('tf-sig-modal').classList.remove('active')">Отмена</button>
      </div>
    `;
    m.classList.add('active');
  };

  window.TF_SAVE_SIGNATURE = function() {
    const myKey = CUR_LOGIN();
    if (!myKey) return;
    const val = (document.getElementById('tf-sig-input')?.value || '').trim().slice(0, 180);
    window._forumSignatures[myKey] = val;
    try { localStorage.setItem(LS_SIGS_KEY, JSON.stringify(window._forumSignatures)); } catch (e) {}
    if (window.firebase && firebase.apps && firebase.apps.length) {
      firebase.database().ref(`campaign_v2/tavern_forum/signatures/${myKey}`).set(val).catch(() => {});
    } else {
      fetch(`${FB_ROOT}/tavern_forum/signatures/${encodeURIComponent(myKey)}.json`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(val)
      }).catch(() => {});
    }
    document.getElementById('tf-sig-modal')?.classList.remove('active');
    RENDER_FORUM_ROOT();
  };

  // ================================================================
  // 7. ОТРИСОВКА ИНТЕРФЕЙСА ФОРУМА
  // ================================================================
  function BUILD_BB_TOOLBAR(targetId, mode) {
    return `
      <div class="tf-bb-bar">
        <button data-custom-bg="1" class="tf-bb-btn" title="Жирный [b]...[/b]" onclick="TF_INSERT_BB('${targetId}','b')"><b>B</b></button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Курсив [i]...[/i]" onclick="TF_INSERT_BB('${targetId}','i')"><i>I</i></button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Подчёркнутый [u]...[/u]" onclick="TF_INSERT_BB('${targetId}','u')"><u>U</u></button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Зачёркнутый [s]...[/s]" onclick="TF_INSERT_BB('${targetId}','s')"><s>S</s></button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Цитата [quote]...[/quote]" onclick="TF_INSERT_BB('${targetId}','quote')">❝ Цитата</button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Спойлер [spoiler]...[/spoiler]" onclick="TF_INSERT_BB('${targetId}','spoiler')">👁️ Спойлер</button>
        <button data-custom-bg="1" class="tf-bb-btn" title="Честный бросок кубика в посте [roll]1d20[/roll]" onclick="TF_INSERT_BB('${targetId}','roll')">🎲 Бросок [roll]</button>
        ${mode ? `<button data-custom-bg="1" class="tf-bb-btn" title="Прикрепить картинку (до 3 шт.)" onclick="TF_UPLOAD_DRAFT_IMG('${mode}')">🖼️ Фото</button>` : ''}
      </div>
    `;
  }

  function BUILD_TOPIC_ROW_HTML(t, showCatBadge = false) {
    const posts = GET_THREAD_POSTS_ARRAY(t);
    const repliesCount = Math.max(0, posts.length - 1);
    const lastPost = posts[posts.length - 1] || { login: t.authorLogin, ts: t.createdAt };
    const authProf = GET_USER_PROFILE_SAFE(t.authorLogin);
    const lastProf = GET_USER_PROFILE_SAFE(lastPost.login);
    const unread = IS_THREAD_UNREAD(t);
    const isHot = repliesCount >= 8;
    const prefObj = TOPIC_PREFIXES.find(p => p.id === t.prefix);
    const catObj = FORUM_CATEGORIES.find(c => c.id === t.catId);

    const statusIcon = t.pinned ? '📌' : (t.locked ? '🔒' : (isHot ? '🔥' : (unread ? '📜' : '💬')));

    return `
      <div class="tf-topic-row ${t.pinned ? 'is-pinned' : ''}">
        <div style="display:flex; align-items:flex-start; gap:11px; min-width:0;">
          <div style="font-size:1.3rem; line-height:1.2; padding-top:2px; flex-shrink:0;" title="${t.pinned ? 'Закреплена' : (t.locked ? 'Закрыта' : 'Тема')}">${statusIcon}</div>
          <div style="min-width:0; flex:1;">
            <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:3px;">
              ${t.pinned ? `<span style="background:var(--ui-accent,#d2b278); color:#161412; font-size:0.68rem; font-weight:800; padding:1px 6px; border-radius:5px;">ЗАКРЕП</span>` : ''}
              ${prefObj && prefObj.id ? `<span style="color:${prefObj.color}; font-weight:700; font-size:0.84rem;">${ESC(prefObj.label)}</span>` : ''}
              <a href="javascript:void(0)" onclick="TF_OPEN_THREAD('${ESC_JS(t.id)}', 1)"
                 style="color:var(--ui-text,#ebe8e2); font-weight:700; font-size:0.96rem; text-decoration:none; word-break:break-word;">
                ${ESC(t.title)}
              </a>
              ${unread ? `<span style="background:#a84848; color:#fff; font-size:0.66rem; font-weight:800; padding:1px 6px; border-radius:8px;">NEW</span>` : ''}
            </div>
            <div style="font-size:0.78rem; color:var(--ui-muted,#9a9286);">
              Автор: <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(t.authorLogin)}')">${ESC(authProf.displayName)}</b>
              • ${FORMAT_DATE_RU(t.createdAt)}
              ${showCatBadge && catObj ? ` • <span style="cursor:pointer; text-decoration:underline;" onclick="TF_OPEN_CATEGORY('${ESC_JS(catObj.id)}')">${catObj.icon} ${ESC(catObj.title)}</span>` : ''}
            </div>
          </div>
        </div>
        <div style="font-size:0.82rem; color:var(--ui-muted,#aaa); text-align:center;">
          <div>Ответов: <b style="color:var(--ui-text,#e5e0d7);">${repliesCount}</b></div>
          <div style="font-size:0.74rem;">Просм.: ${Number(t.views) || 1}</div>
        </div>
        <div style="font-size:0.79rem; color:var(--ui-muted,#aaa); min-width:0;">
          <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
            От <b style="color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(lastPost.login)}')">${ESC(lastProf.displayName)}</b>
          </div>
          <div style="display:flex; align-items:center; gap:5px; margin-top:2px;">
            <small>${FORMAT_DATE_RU(lastPost.ts)}</small>
            <button data-custom-bg="1" class="tf-bb-btn" style="padding:1px 6px !important; font-size:0.72rem !important;" title="К последнему ответу" onclick="TF_OPEN_THREAD('${ESC_JS(t.id)}', 'last')">➡️</button>
          </div>
        </div>
      </div>
    `;
  }

  function RENDER_CATEGORIES_VIEW() {
    const allThreads = GET_ALL_THREADS_ARRAY();
    let totalPosts = 0;
    const authorsSet = new Set();
    allThreads.forEach(t => {
      const ps = GET_THREAD_POSTS_ARRAY(t);
      totalPosts += ps.length;
      ps.forEach(p => { if (p.login) authorsSet.add(SAFE_KEY(p.login)); });
    });

    const catRows = FORUM_CATEGORIES.map(cat => {
      const catThreads = allThreads.filter(t => t.catId === cat.id);
      let catReplies = 0;
      let latestThread = null;
      catThreads.forEach(t => {
        const ps = GET_THREAD_POSTS_ARRAY(t);
        catReplies += Math.max(0, ps.length - 1);
        if (!latestThread || (Number(t.lastPostTs) || 0) > (Number(latestThread.lastPostTs) || 0)) {
          latestThread = t;
        }
      });
      const hasUnread = catThreads.some(IS_THREAD_UNREAD);

      let lastColHTML = `<span style="color:var(--ui-muted,#888); font-size:0.8rem;">Тем пока нет</span>`;
      if (latestThread) {
        const lpProf = GET_USER_PROFILE_SAFE(latestThread.lastPostLogin || latestThread.authorLogin);
        lastColHTML = `
          <div style="min-width:0;">
            <div style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-weight:700; font-size:0.82rem;">
              <a href="javascript:void(0)" onclick="TF_OPEN_THREAD('${ESC_JS(latestThread.id)}', 'last')" style="color:var(--ui-accent,#d2b278); text-decoration:none;">
                ${ESC(latestThread.title)}
              </a>
            </div>
            <div style="font-size:0.75rem; color:var(--ui-muted,#9a9286); margin-top:2px;">
              ${ESC(lpProf.displayName)} • ${FORMAT_DATE_RU(latestThread.lastPostTs || latestThread.createdAt)}
            </div>
          </div>
        `;
      }

      return `
        <div class="tf-cat-row">
          <div style="display:flex; align-items:center; gap:12px; min-width:0;">
            <div class="tf-cat-icon">${cat.icon}</div>
            <div style="min-width:0;">
              <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                <a href="javascript:void(0)" onclick="TF_OPEN_CATEGORY('${ESC_JS(cat.id)}')"
                   style="font-size:1.02rem; font-weight:800; color:var(--ui-accent,#d2b278); text-decoration:none;">
                  ${ESC(cat.title)}
                </a>
                ${hasUnread ? `<span style="background:#a84848; color:#fff; font-size:0.65rem; font-weight:800; padding:1px 6px; border-radius:8px;">NEW</span>` : ''}
              </div>
              <div style="font-size:0.83rem; color:var(--ui-muted,#aaa); margin-top:3px; line-height:1.38;">${ESC(cat.desc)}</div>
            </div>
          </div>
          <div style="text-align:center; font-size:0.83rem; color:var(--ui-muted,#aaa);">
            <div>Тем: <b style="color:var(--ui-text,#e5e0d7);">${catThreads.length}</b></div>
            <div>Ответов: <b style="color:var(--ui-text,#e5e0d7);">${catReplies}</b></div>
          </div>
          ${lastColHTML}
        </div>
      `;
    }).join('');

    const recentThreads = allThreads
      .slice()
      .sort((a, b) => (Number(b.lastPostTs) || 0) - (Number(a.lastPostTs) || 0))
      .slice(0, 6);

    const recentBlock = recentThreads.length
      ? recentThreads.map(t => BUILD_TOPIC_ROW_HTML(t, true)).join('')
      : `<div style="padding:26px 16px; text-align:center; color:var(--ui-muted,#888);">
           📜 Свиток обсуждений пока чист. Нажмите <b>«➕ Новая тема»</b>, чтобы открыть первую беседу в Таверне!
         </div>`;

    return `
      <div class="tf-board-box">
        <div class="tf-board-head">
          <div>Раздел форума</div>
          <div style="text-align:center;">Статистика</div>
          <div>Последнее сообщение</div>
        </div>
        ${catRows}
      </div>

      <div class="tf-board-box">
        <div class="tf-board-head" style="grid-template-columns: 1fr;">
          <div>🔥 Свежие обсуждения во всех разделах</div>
        </div>
        ${recentBlock}
      </div>

      <div class="panel" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding:11px 15px; font-size:0.84rem;">
        <div style="color:var(--ui-muted,#aaa);">
          📊 <b>Летопись форума:</b> тем — <b style="color:var(--ui-text,#e5e0d7);">${allThreads.length}</b>,
          сообщений — <b style="color:var(--ui-text,#e5e0d7);">${totalPosts}</b>,
          участников — <b style="color:var(--ui-accent,#d2b278);">${authorsSet.size}</b>
        </div>
        <button class="btn-small" onclick="TF_OPEN_SIGNATURE_MODAL()">✍️ Настроить подпись в постах</button>
      </div>
    `;
  }

  function RENDER_CATEGORY_VIEW() {
    const catId = window._forumUi.catId || 'tavern';
    const cat = FORUM_CATEGORIES.find(c => c.id === catId) || FORUM_CATEGORIES[0];
    const threads = GET_ALL_THREADS_ARRAY()
      .filter(t => t.catId === cat.id)
      .sort((a, b) => {
        if (!!a.pinned !== !!b.pinned) return a.pinned ? -1 : 1;
        return (Number(b.lastPostTs) || 0) - (Number(a.lastPostTs) || 0);
      });

    const perPage = 15;
    const totalPages = Math.max(1, Math.ceil(threads.length / perPage));
    const page = Math.max(1, Math.min(totalPages, window._forumUi.page || 1));
    const slice = threads.slice((page - 1) * perPage, page * perPage);

    const rowsHTML = slice.length
      ? slice.map(t => BUILD_TOPIC_ROW_HTML(t, false)).join('')
      : `<div style="padding:34px 16px; text-align:center; color:var(--ui-muted,#888);">
           В разделе «${ESC(cat.title)}» пока нет ни одной темы.<br><br>
           <button class="btn-save" onclick="TF_OPEN_NEW_THREAD('${ESC_JS(cat.id)}')">➕ Создать первую тему</button>
         </div>`;

    const pager = totalPages > 1 ? `
      <div style="display:flex; gap:5px; justify-content:flex-end; flex-wrap:wrap;">
        ${Array.from({ length: totalPages }, (_, i) => i + 1).map(pNum => `
          <button class="btn-small ${pNum === page ? 'btn-save' : ''}" onclick="TF_OPEN_CATEGORY('${ESC_JS(cat.id)}', ${pNum})">${pNum}</button>
        `).join('')}
      </div>` : '';

    return `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
        <div>
          <h2 style="margin:0; border:none; padding:0; font-size:1.22rem;">${cat.icon} ${ESC(cat.title)}</h2>
          <div style="font-size:0.84rem; color:var(--ui-muted,#aaa);">${ESC(cat.desc)}</div>
        </div>
        <button class="btn-save" onclick="TF_OPEN_NEW_THREAD('${ESC_JS(cat.id)}')">➕ Новая тема</button>
      </div>

      ${pager}
      <div class="tf-board-box">
        <div class="tf-board-head">
          <div>Тема и автор</div>
          <div style="text-align:center;">Ответы</div>
          <div>Последнее сообщение</div>
        </div>
        ${rowsHTML}
      </div>
      ${pager}
    `;
  }

  function RENDER_THREAD_VIEW() {
    const tid = window._forumUi.threadId;
    const t = window._forumThreads[tid];
    if (!t) return RENDER_CATEGORIES_VIEW();

    const myKey = CUR_LOGIN();
    const isAdm = IS_ADM();
    const isAuthor = SAFE_KEY(t.authorLogin) === myKey;
    const posts = GET_THREAD_POSTS_ARRAY(t);
    const perPage = 12;
    const totalPages = Math.max(1, Math.ceil(posts.length / perPage));
    const page = Math.max(1, Math.min(totalPages, window._forumUi.page || 1));
    const startIdx = (page - 1) * perPage;
    const slice = posts.slice(startIdx, startIdx + perPage);
    const prefObj = TOPIC_PREFIXES.find(p => p.id === t.prefix);

    const pagerHTML = totalPages > 1 ? `
      <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
        <span style="font-size:0.8rem; color:var(--ui-muted,#888);">Страницы:</span>
        ${Array.from({ length: totalPages }, (_, i) => i + 1).map(pNum => `
          <button class="btn-small ${pNum === page ? 'btn-save' : ''}" style="padding:3px 9px;" onclick="TF_OPEN_THREAD('${ESC_JS(tid)}', ${pNum})">${pNum}</button>
        `).join('')}
      </div>` : '';

    const postsHTML = slice.map((p, idx) => {
      const globalNum = startIdx + idx + 1;
      const lk = SAFE_KEY(p.login);
      const prof = GET_USER_PROFILE_SAFE(lk);
      const online = IS_ONLINE_SAFE(lk);
      const userPostCnt = COUNT_USER_FORUM_POSTS(lk);
      const rank = GET_FORUM_RANK(userPostCnt);
      const sig = window._forumSignatures[lk] || '';
      const likesObj = (p.likes && typeof p.likes === 'object') ? p.likes : {};
      const likeCnt = Object.keys(likesObj).length;
      const liked = !!(myKey && likesObj[myKey]);
      const canMod = isAdm || lk === myKey;
      const isEditing = window._forumUi.editingPost && window._forumUi.editingPost.postId === p.id;
      const imgs = Array.isArray(p.images) ? p.images.filter(Boolean) : [];

      const ppRaw = (window._ppCache && window._ppCache[lk]) || null;
      const frameCls = (ppRaw && ppRaw.equipped && ppRaw.equipped.frame) ? `pp-fr-${ppRaw.equipped.frame.replace(/^fr_/, '')}` : '';

      const avHTML = prof.avatar
        ? `<img src="${prof.avatar}" loading="lazy" decoding="async" class="${frameCls}" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(lk)}')" style="width:68px; height:68px; border-radius:50%; object-fit:cover; border:2px solid var(--ui-accent,#d2b278); cursor:pointer;">`
        : `<div class="${frameCls}" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(lk)}')" style="width:68px; height:68px; border-radius:50%; background:var(--ui-panel,#221f1c); border:2px solid var(--ui-border-strong,#695c4c); display:flex; align-items:center; justify-content:center; font-size:1.85rem; cursor:pointer;">👤</div>`;

      const imgsHTML = imgs.length ? `
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(170px, 1fr)); gap:8px; margin-top:10px;">
          ${imgs.map(src => `<img src="${src}" loading="lazy" decoding="async" onclick="if(window.HUB_OPEN_IMG_LIGHTBOX) HUB_OPEN_IMG_LIGHTBOX(this.src)" style="width:100%; max-height:280px; object-fit:cover; border-radius:8px; border:1px solid var(--ui-border-strong,#52483c); cursor:zoom-in;">`).join('')}
        </div>` : '';

      const bodyHTML = isEditing ? `
        <div style="display:flex; flex-direction:column; gap:7px;">
          ${BUILD_BB_TOOLBAR('tf-edit-post-ta', null)}
          <textarea id="tf-edit-post-ta" style="width:100%; min-height:110px; padding:9px; text-align:left;">${ESC(window._forumUi.editingPost.text)}</textarea>
          <div style="display:flex; gap:6px;">
            <button class="btn-small btn-save" onclick="TF_SAVE_EDIT_POST()">💾 Сохранить</button>
            <button class="btn-small" onclick="window._forumUi.editingPost=null; RENDER_FORUM_ROOT();">Отмена</button>
          </div>
        </div>
      ` : `
        <div class="tf-post-body">${RENDER_FORUM_BBCODE(p.text)}</div>
        ${imgsHTML}
        ${sig ? `<div class="tf-signature">${RENDER_FORUM_BBCODE(sig)}</div>` : ''}
      `;

      return `
        <div class="tf-post-card ${globalNum === 1 ? 'is-op' : ''}">
          <div class="tf-post-author">
            ${avHTML}
            <div style="min-width:0;">
              <div style="font-weight:800; font-size:0.95rem; color:var(--ui-accent,#d2b278); cursor:pointer;" onclick="OPEN_PUBLIC_USER_PROFILE('${ESC_JS(lk)}')">
                ${ESC(prof.displayName)}
              </div>
              <div style="font-size:0.75rem; color:var(--ui-muted,#888);">
                @${ESC(lk)} • ${online ? '<span style="color:#6cb878;">🟢 в сети</span>' : '⚫ оффлайн'}
              </div>
              <div style="margin-top:4px; font-size:0.76rem; color:var(--ui-text,#ddd); background:var(--ui-panel,#221f1c); border:1px solid var(--ui-border,#3e372f); border-radius:8px; padding:2px 8px;">
                ${rank.icon} ${rank.title}
              </div>
              <div style="font-size:0.74rem; color:var(--ui-muted,#9a9286); margin-top:3px;">
                Сообщений: <b>${userPostCnt}</b>
              </div>
              ${lk !== myKey ? `
                <div style="display:flex; gap:4px; justify-content:center; margin-top:6px;">
                  <button data-custom-bg="1" class="tf-bb-btn" title="Написать в личку" onclick="OPEN_USER_DM_MODAL('${ESC_JS(lk)}')">✉️ ЛС</button>
                  <button data-custom-bg="1" class="tf-bb-btn" title="Обратиться в ответе" onclick="TF_MENTION_AUTHOR('${ESC_JS(lk)}')">💬 @Ник</button>
                </div>` : ''}
            </div>
          </div>

          <div class="tf-post-main">
            <div>
              <div class="tf-post-meta">
                <div>
                  <b style="color:var(--ui-accent,#d2b278);">#${globalNum}</b>
                  • Опубликовано: ${FORMAT_DATE_RU(p.ts)}
                  ${p.editedAt ? ` <i>(ред. ${FORMAT_DATE_RU(p.editedAt)})</i>` : ''}
                </div>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                  <button data-custom-bg="1" class="tf-bb-btn" onclick="TF_TOGGLE_POST_LIKE('${ESC_JS(tid)}','${ESC_JS(p.id)}')"
                          style="${liked ? 'border-color:#d2b278 !important; color:#d2b278 !important;' : ''}">
                    👍 ${likeCnt > 0 ? likeCnt : 'Полезно'}
                  </button>
                  ${(!t.locked || isAdm) ? `<button data-custom-bg="1" class="tf-bb-btn" onclick="TF_QUOTE_POST('${ESC_JS(tid)}','${ESC_JS(p.id)}')">❝ Цитировать</button>` : ''}
                  ${canMod ? `<button data-custom-bg="1" class="tf-bb-btn" onclick="TF_START_EDIT_POST('${ESC_JS(tid)}','${ESC_JS(p.id)}')">✏️ Ред.</button>` : ''}
                  ${canMod ? `<button data-custom-bg="1" class="tf-bb-btn" onclick="TF_DELETE_POST('${ESC_JS(tid)}','${ESC_JS(p.id)}')">🗑️</button>` : ''}
                </div>
              </div>
              ${bodyHTML}
            </div>
          </div>
        </div>
      `;
    }).join('');

    const replyBlock = (t.locked && !isAdm) ? `
      <div class="panel" style="text-align:center; color:var(--ui-muted,#aaa); padding:16px;">
        🔒 Эта тема закрыта для дальнейших ответов.
      </div>
    ` : `
      <div class="panel" style="display:flex; flex-direction:column; gap:9px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
          <b style="color:var(--ui-accent,#d2b278); font-size:0.98rem;">✍️ Быстрый ответ в тему</b>
          ${BUILD_BB_TOOLBAR('tf-reply-text', 'reply')}
        </div>
        <textarea id="tf-reply-text" placeholder="Напишите ваш ответ... Можно использовать [b]жирный[/b], [quote]...[/quote], [spoiler]...[/spoiler] или бросить кубик [roll]1d20+4[/roll]"
                  style="width:100%; min-height:105px; padding:10px; text-align:left;"></textarea>
        <div id="tf-reply-imgs-box" style="display:none; gap:8px; flex-wrap:wrap;"></div>
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <small style="color:var(--ui-muted,#888);">Подсказка: тег <code>[roll]1d20+3[/roll]</code> автоматически выбросит кости при отправке.</small>
          <button class="btn-save" style="padding:8px 18px;" onclick="TF_SUBMIT_REPLY('${ESC_JS(tid)}')">📨 Отправить ответ</button>
        </div>
      </div>
    `;

    return `
      <div class="panel" style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; padding:12px 15px;">
        <div>
          <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
            ${t.pinned ? `<span style="background:var(--ui-accent,#d2b278); color:#161412; font-size:0.72rem; font-weight:800; padding:2px 7px; border-radius:5px;">📌 ЗАКРЕПЛЕНА</span>` : ''}
            ${t.locked ? `<span style="background:#7e3d3d; color:#fff; font-size:0.72rem; font-weight:800; padding:2px 7px; border-radius:5px;">🔒 ЗАКРЫТА</span>` : ''}
            ${prefObj && prefObj.id ? `<span style="color:${prefObj.color}; font-weight:800;">${ESC(prefObj.label)}</span>` : ''}
            <h2 style="margin:0; border:none; padding:0; font-size:1.22rem;">${ESC(t.title)}</h2>
          </div>
          <div style="font-size:0.8rem; color:var(--ui-muted,#9a9286); margin-top:3px;">
            Сообщений: <b>${posts.length}</b> • Просмотров: <b>${Number(t.views) || 1}</b>
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${isAdm ? `<button class="btn-small" onclick="TF_TOGGLE_THREAD_FLAG('${ESC_JS(tid)}', 'pinned')">${t.pinned ? '📌 Открепить' : '📌 Закрепить'}</button>` : ''}
          ${(isAdm || isAuthor) ? `<button class="btn-small" onclick="TF_TOGGLE_THREAD_FLAG('${ESC_JS(tid)}', 'locked')">${t.locked ? '🔓 Открыть тему' : '🔒 Закрыть тему'}</button>` : ''}
        </div>
      </div>

      ${pagerHTML}
      <div style="display:flex; flex-direction:column; gap:12px;">${postsHTML}</div>
      ${pagerHTML}
      ${replyBlock}
    `;
  }

  function RENDER_NEW_THREAD_VIEW() {
    const selCat = window._forumUi.newCatId || 'tavern';
    return `
      <div class="panel" style="display:flex; flex-direction:column; gap:11px;">
        <h2 style="margin:0; border:none; padding:0; font-size:1.2rem;">➕ Создание новой темы на форуме</h2>
        <div style="display:grid; grid-template-columns: 1fr 220px; gap:10px;">
          <div>
            <label style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Раздел форума:</label>
            <select id="tf-new-cat" style="width:100%; padding:8px; margin-top:4px; text-align:left;">
              ${FORUM_CATEGORIES.map(c => `<option value="${c.id}" ${c.id === selCat ? 'selected' : ''}>${c.icon} ${ESC(c.title)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Префикс (тег):</label>
            <select id="tf-new-prefix" style="width:100%; padding:8px; margin-top:4px; text-align:left;">
              ${TOPIC_PREFIXES.map(p => `<option value="${p.id}">${ESC(p.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div>
          <label style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Заголовок темы:</label>
          <input type="text" id="tf-new-title" maxlength="140" placeholder="Например: Ищем 2 игроков в мрачную кампанию по Притишью..."
                 style="width:100%; padding:9px 11px; margin-top:4px; text-align:left; font-weight:700;">
        </div>

        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:5px;">
            <label style="font-size:0.82rem; color:var(--ui-muted,#aaa);">Сообщение:</label>
            ${BUILD_BB_TOOLBAR('tf-new-text', 'new')}
          </div>
          <textarea id="tf-new-text" placeholder="Опишите суть обсуждения, правила набора, историю персонажа или идею..."
                    style="width:100%; min-height:165px; padding:10px; text-align:left; line-height:1.5;"></textarea>
        </div>

        <div id="tf-new-imgs-box" style="display:none; gap:8px; flex-wrap:wrap;"></div>

        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <button onclick="TF_GO_HOME()">⬅️ Отмена</button>
          <button class="btn-save" style="padding:9px 20px;" onclick="TF_CREATE_THREAD()">📜 Опубликовать тему</button>
        </div>
      </div>
    `;
  }

  function RENDER_SEARCH_VIEW() {
    const q = (window._forumUi.searchQuery || '').toLowerCase().trim();
    const mode = window._forumUi.filterMode || 'all';
    const myKey = CUR_LOGIN();

    const matched = GET_ALL_THREADS_ARRAY().filter(t => {
      if (mode === 'unread' && !IS_THREAD_UNREAD(t)) return false;
      if (mode === 'mine' && SAFE_KEY(t.authorLogin) !== myKey) return false;
      if (!q) return true;
      if (t.title.toLowerCase().includes(q)) return true;
      return GET_THREAD_POSTS_ARRAY(t).some(p => (p.text || '').toLowerCase().includes(q));
    }).sort((a, b) => (Number(b.lastPostTs) || 0) - (Number(a.lastPostTs) || 0));

    return `
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button class="btn-small ${mode === 'all' ? 'btn-save' : ''}" onclick="TF_RUN_SEARCH(undefined, 'all')">📚 Все темы</button>
        <button class="btn-small ${mode === 'unread' ? 'btn-save' : ''}" onclick="TF_RUN_SEARCH(undefined, 'unread')">🆕 Непрочитанные</button>
        <button class="btn-small ${mode === 'mine' ? 'btn-save' : ''}" onclick="TF_RUN_SEARCH(undefined, 'mine')">👤 Мои темы</button>
      </div>
      <div class="tf-board-box">
        <div class="tf-board-head">
          <div>Найдено тем: ${matched.length}</div>
          <div style="text-align:center;">Ответы</div>
          <div>Последнее сообщение</div>
        </div>
        ${matched.length
          ? matched.map(t => BUILD_TOPIC_ROW_HTML(t, true)).join('')
          : `<div style="padding:28px; text-align:center; color:var(--ui-muted,#888);">По вашему запросу тем не найдено.</div>`}
      </div>
    `;
  }

  window.RENDER_FORUM_ROOT = RENDER_FORUM_ROOT;
  function RENDER_FORUM_ROOT() {
    ENSURE_FORUM_CSS();
    const root = document.getElementById('tavern-forum-root');
    if (!root) return;

    const ui = window._forumUi;
    const cat = FORUM_CATEGORIES.find(c => c.id === ui.catId);
    const thread = ui.threadId ? window._forumThreads[ui.threadId] : null;

    let crumbs = `<span class="tf-crumb-link" onclick="TF_GO_HOME()">🏛️ Форум Таверны</span>`;
    if (ui.view === 'category' && cat) {
      crumbs += ` <span>»</span> <b>${cat.icon} ${ESC(cat.title)}</b>`;
    } else if (ui.view === 'thread' && thread) {
      const tCat = FORUM_CATEGORIES.find(c => c.id === thread.catId) || FORUM_CATEGORIES[0];
      crumbs += ` <span>»</span> <span class="tf-crumb-link" onclick="TF_OPEN_CATEGORY('${ESC_JS(tCat.id)}')">${tCat.icon} ${ESC(tCat.title)}</span>`;
      crumbs += ` <span>»</span> <span style="color:var(--ui-text,#e5e0d7); font-weight:700;">${ESC(thread.title)}</span>`;
    } else if (ui.view === 'new_thread') {
      crumbs += ` <span>»</span> <b>➕ Новая тема</b>`;
    } else if (ui.view === 'search') {
      crumbs += ` <span>»</span> <b>🔍 Поиск и фильтры</b>`;
    }

    let contentHTML = '';
    if (ui.view === 'category') contentHTML = RENDER_CATEGORY_VIEW();
    else if (ui.view === 'thread') contentHTML = RENDER_THREAD_VIEW();
    else if (ui.view === 'new_thread') contentHTML = RENDER_NEW_THREAD_VIEW();
    else if (ui.view === 'search') contentHTML = RENDER_SEARCH_VIEW();
    else contentHTML = RENDER_CATEGORIES_VIEW();

    root.innerHTML = `
      <div class="tf-wrap">
        <div class="tf-topbar">
          <div class="tf-breadcrumbs">${crumbs}</div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <input type="text" value="${ESC(ui.searchQuery || '')}" placeholder="🔍 Поиск по форуму..."
                   onkeypress="if(event.key==='Enter'){ event.preventDefault(); TF_RUN_SEARCH(this.value, 'all'); }"
                   style="width:190px; padding:6px 10px; font-size:0.83rem; text-align:left;">
            <button class="btn-small" onclick="TF_RUN_SEARCH(undefined, 'unread')">🆕 Новые</button>
            <button class="btn-small btn-save" onclick="TF_OPEN_NEW_THREAD()">➕ Новая тема</button>
          </div>
        </div>
        ${contentHTML}
      </div>
    `;

    if (ui.view === 'new_thread') RENDER_FORUM_DRAFT_IMGS('new');
    if (ui.view === 'thread') RENDER_FORUM_DRAFT_IMGS('reply');
  }

  // ================================================================
  // 8. ИНТЕГРАЦИЯ ВКЛАДКИ «🏛️ ФОРУМ» В ШАПКУ ХАБА
  // ================================================================
  const _ORIG_LOBBY_FORUM = window.RENDER_LOBBY_HTML;
  if (typeof _ORIG_LOBBY_FORUM === 'function') {
    window.RENDER_LOBBY_HTML = function() {
      ENSURE_FORUM_CSS();
      _ORIG_LOBBY_FORUM();
      const u = CUR_USER();
      const lobby = document.getElementById('lobby-screen');
      if (!u || !lobby) return;

      const tabsGroup = lobby.querySelector('.hub-tabs-group');
      if (tabsGroup && !tabsGroup.querySelector('[data-forum-tab-btn]')) {
        const isForum = window._hubMainTab === 'forum';
        const unread = COUNT_UNREAD_THREADS();
        const badge = unread > 0
          ? `<span data-tf-badge="1" style="background:#a84848; color:#fff; border-radius:10px; padding:1px 6px; font-size:0.68rem; margin-left:4px; font-weight:700;">${unread}</span>`
          : '';
        tabsGroup.insertAdjacentHTML(
          'beforeend',
          `<button data-custom-bg="1" data-forum-tab-btn="1" class="hub-tab-btn ${isForum ? 'is-active' : ''}" onclick="SET_HUB_MAIN_TAB('forum')">🏛️ Форум${badge}</button>`
        );
      }

      if (window._hubMainTab === 'forum') {
        SYNC_FORUM_CLOUD();
        const shell = lobby.querySelector('.hub-shell');
        if (shell) {
          shell.classList.add('is-wide');
          const grid = shell.querySelector('.hub-home-grid');
          const root = document.createElement('div');
          root.id = 'tavern-forum-root';
          if (grid) grid.replaceWith(root);
          else shell.appendChild(root);
          RENDER_FORUM_ROOT();
        }
      }
    };
  }

  // Не качаем весь форум с картинками на F5 — подключаемся сразу, как только открыта вкладка Форума
  if (CUR_USER() && !(typeof GET_SESSION === 'function' && GET_SESSION()) && window._hubMainTab === 'forum') {
    SYNC_FORUM_CLOUD();
    setTimeout(() => { if (typeof RENDER_LOBBY_HTML === 'function') RENDER_LOBBY_HTML(); }, 100);
  }
})();
