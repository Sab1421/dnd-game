// ================================================================
// ⚔️ УДОБСТВО БОЯ, РЕЖИМЫ ПРАВИЛ (D&D 5e / BG3), СПАСБРОСКИ ОТ СМЕРТИ
// И ПРЯМАЯ СТЫКОВКА ЗАПРОСОВ ПРОВЕРОК ГМ ↔ ИГРОК (combat_flow_plus.js)
// • Тактический Пульт боя для ГМ прямо под картой (без прыжков по окнам):
//   старт боя с автоброском инициативы (5e: 1к20 / BG3: 1к4), ручной выбор
//   цели для атаки врага, авто-ход ИИ, быстрые −/+ ХП и передача хода
// • Режим BG3 «Общая связка союзников»: игроки, идущие подряд в очереди,
//   могут переключать ход между собой в 1 клик
// • Полноценные Спасброски от смерти в боевом HUD (Стандарт 3/3, Хардкор 2/2, Нокаут)
// • Правила критов комнаты из Мастерской (Стандарт / Брутальный / Двойной итог)
// • Быстрый запрос проверки от ГМ (в т.ч. со Скрытой Сл) + живой трекер ответов
//   и мгновенный баннер броска у игрока с Преимуществом/Помехой и Вдохновением
// ================================================================
(function INIT_COMBAT_FLOW_PLUS_V1() {
    if (typeof gameData === 'undefined') return;

    if (typeof ROOM_PROGRESS_FIELDS !== 'undefined' && Array.isArray(ROOM_PROGRESS_FIELDS)) {
        if (!ROOM_PROGRESS_FIELDS.includes('deathSaves')) ROOM_PROGRESS_FIELDS.push('deathSaves');
    }

    const ESC = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const ESC_JS = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const CUR_ROOM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return (s && s.roomCode) ? String(s.roomCode) : null; };
    const IS_GM = () => { const s = (typeof GET_SESSION === 'function') ? GET_SESSION() : null; return !!(s && s.role === 'gm'); };

    const STAT_KEYS = [
        { name: 'Сила', key: 'str' },
        { name: 'Ловкость', key: 'dex' },
        { name: 'Телосложение', key: 'con' },
        { name: 'Интеллект', key: 'intl' },
        { name: 'Мудрость', key: 'wis' },
        { name: 'Харизма', key: 'cha' }
    ];

    window._cfpState = {
        gmTargetPlayerTokIdx: -1,
        quickCheckOpen: false,
        playerRollMode: 'normal', // 'normal' | 'adv' | 'dis'
        initDiceMode: null        // null = авто от режима комнаты ('bg3' -> 1к4, 'dnd5e' -> 1к20)
    };

    function GET_ROOM_PRESET() {
        const rc = CUR_ROOM();
        const meta = (typeof window.GET_ROOM_META === 'function' && rc) ? window.GET_ROOM_META(rc) : { settings: {} };
        return (meta.settings && (meta.settings.preset === 'bg3' || meta.settings.inspMode === 'bg3')) ? 'bg3' : 'dnd5e';
    }

    function GET_ROOM_ENGINE() {
        const rc = CUR_ROOM();
        const ws = (window._gmWorkshopCache && rc && window._gmWorkshopCache[rc]) ? window._gmWorkshopCache[rc] : {};
        return Object.assign({ critRule: 'double_dice', deathRule: 'standard', nat1Fail: true }, ws.engine || {});
    }

    // ================================================================
    // 1. СТАРТ БОЯ С АВТОБРОСКОМ ИНИЦИАТИВЫ (D&D 5e: 1к20 | BG3: 1к4)
    // ================================================================
    window.CFP_START_COMBAT_WITH_INITIATIVE = function(diceOverride) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE();
        if (typeof SYNC_PLAYER_TOKENS_WITH_CHARS === 'function') SYNC_PLAYER_TOKENS_WITH_CHARS(st);
        const tokens = st.tokens || [];
        if (!tokens.length) {
            showMessage('🗺️ На карте нет фишек', 'Выставьте героев и врагов на карту перед началом боя.');
            return;
        }

        const preset = GET_ROOM_PRESET();
        const dieSides = diceOverride || (preset === 'bg3' ? 4 : 20);
        const cs = GC();
        const rc = CUR_ROOM();

        const partyIdxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);
        partyIdxs.forEach(i => {
            if (!cs[i]) return;
            const fn = ch => { ch.inCombat = true; };
            if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[i], rc, fn);
            else fn(cs[i]);
        });
        SC(cs);

        const logOrder = [];
        tokens.forEach(t => {
            if (!t) return;
            let initMod = 0;
            if (t.isPlayer && cs[t.charIdx]) {
                const ch = (typeof GET_CHAR_FOR_ROOM === 'function') ? GET_CHAR_FOR_ROOM(cs[t.charIdx], rc) : cs[t.charIdx];
                initMod = GM(ch.dex || 10) + (parseInt(ch.initiativeBonus, 10) || 0);
            } else {
                initMod = Math.max(-1, Math.min(5, Math.floor(((t.ac || 12) - 10) / 2)));
            }
            const roll = Math.floor(Math.random() * dieSides) + 1;
            t.init = roll + initMod;
            t._initRoll = roll;
            t._initMod = initMod;
        });

        tokens.sort((a, b) => (b.init || 0) - (a.init || 0));
        tokens.forEach((t, idx) => {
            if ((t.hp ?? 1) > 0) logOrder.push(`${idx + 1}. ${t.name} (${t.init})`);
        });

        const firstAlive = Math.max(0, tokens.findIndex(t => t && (t.hp ?? 0) > 0));
        st.turnOrder = {
            active: true,
            round: 1,
            currentIdx: firstAlive,
            actionsLeft: 1,
            attacksLeft: 1,
            bonusLeft: 1
        };
        if (typeof RESET_ACTIONS_FOR_CURRENT_FIGHTER === 'function') RESET_ACTIONS_FOR_CURRENT_FIGHTER(st);
        SAVE_MAP_STATE(st);

        if (typeof CANCEL_REST_POLL_IF_COMBAT === 'function') CANCEL_REST_POLL_IF_COMBAT('Мастер');
        LOG_COMBAT_TO_CHAT(`⚔️ НАЧАЛО БОЯ (${preset === 'bg3' ? 'BG3 1к4' : 'D&D 5e 1к20'})! Очередь: ${logOrder.join(' → ')}`);
        RENDER_GM_LEFT_COLUMN();
        RPL();
        RENDER_MAP_AREA();
    };

    // ================================================================
    // 2. ПРАВИЛО КРИТОВ КОМНАТЫ (БРУТАЛЬНЫЙ / ДВОЙНОЙ ИТОГ / 5e)
    // ================================================================
    const _ORIG_BG3_USE_WEP_CFP = window.BG3_PLAYER_USE_WEAPON;
    if (typeof _ORIG_BG3_USE_WEP_CFP === 'function') {
        window.BG3_PLAYER_USE_WEAPON = function(invIdx) {
            const eng = GET_ROOM_ENGINE();
            if (!eng.critRule || eng.critRule === 'double_dice') {
                return _ORIG_BG3_USE_WEP_CFP.apply(this, arguments);
            }
            const cs = GC(), c = cs[PI];
            const item = c && c.inventory && c.inventory[invIdx];
            if (!item) return;

            if (typeof window._CR_CHECK_ATTACK_REACH === 'function' && typeof window._CR_GET_WEAPON_RANGE_FT === 'function') {
                const rng = window._CR_GET_WEAPON_RANGE_FT(item);
                const chk = window._CR_CHECK_ATTACK_REACH(rng.max, item.name);
                if (!chk.ok) { showMessage('📏 Цель вне досягаемости', chk.reason); return; }
            }

            const st = GET_MAP_STATE();
            const to = ENSURE_TURN_STATE(st);
            if (to.attacksLeft <= 0) return;

            const pb = GPB(c.level || 1);
            const sm = GM(c.str || 10), dm = GM(c.dex || 10);
            const am = item.finesse ? Math.max(sm, dm) : (item.ranged ? dm : sm);
            const d20 = Math.floor(Math.random() * 20) + 1;
            const atkTotal = d20 + am + pb;
            const isCrit = (d20 === 20);
            const baseFormula = item.damage || '1к4';
            let dmg = Math.max(1, ROLL(baseFormula) + am);

            if (isCrit) {
                if (eng.critRule === 'brutal') {
                    const m = String(baseFormula).match(/(\d+)[кдd](\d+)/i);
                    const maxDie = m ? (parseInt(m[1], 10) * parseInt(m[2], 10)) : 6;
                    dmg = Math.max(1, maxDie + ROLL(baseFormula) + am);
                } else if (eng.critRule === 'double_total') {
                    dmg = dmg * 2;
                }
            }

            to.attacksLeft = Math.max(0, to.attacksLeft - 1);
            if (to.attacksLeft === 0) to.actionsLeft = 0;
            to.hasActed = true;
            SAVE_MAP_STATE(st);

            BG3_APPLY_DAMAGE_TO_SELECTED_TOKEN(dmg, (d20 === 1 && eng.nat1Fail !== false) ? 1 : atkTotal, isCrit, item.name);
            RMC();
            RENDER_MAP_AREA();
        };
    }

    // ================================================================
    // 3. РЕЖИМ BG3 «ОБЩАЯ СВЯЗКА СОЮЗНИКОВ» (SHARED INITIATIVE)
    // ================================================================
    function CAN_SWITCH_TO_MY_TURN_BG3(st, to) {
        if (GET_ROOM_PRESET() !== 'bg3') return false;
        const tokens = st.tokens || [];
        if (!tokens.length || !to.active) return false;
        const curIdx = (to.currentIdx || 0) % tokens.length;
        const curTok = tokens[curIdx];
        if (!curTok || !curTok.isPlayer || curTok.charIdx === PI) return false;
        const myIdx = tokens.findIndex(t => t && t.isPlayer && t.charIdx === PI && (t.hp ?? 0) > 0);
        if (myIdx === -1) return false;

        // Проверяем, что между curIdx и myIdx нет живого врага!
        const step = myIdx > curIdx ? 1 : -1;
        for (let i = curIdx; i !== myIdx; i += step) {
            const t = tokens[i];
            if (t && !t.isPlayer && (t.hp ?? 0) > 0) return false;
        }
        return true;
    }

    window.CFP_BG3_TAKE_SHARED_TURN = function() {
        const st = GET_MAP_STATE();
        const to = ENSURE_TURN_STATE(st);
        if (!CAN_SWITCH_TO_MY_TURN_BG3(st, to)) return;
        const myIdx = (st.tokens || []).findIndex(t => t && t.isPlayer && t.charIdx === PI && (t.hp ?? 0) > 0);
        if (myIdx === -1) return;
        to.currentIdx = myIdx;
        if (typeof RESET_ACTIONS_FOR_CURRENT_FIGHTER === 'function') RESET_ACTIONS_FOR_CURRENT_FIGHTER(st);
        SAVE_MAP_STATE(st);
        LOG_COMBAT_TO_CHAT(`🔥 [Связка BG3] «${st.tokens[myIdx].name}» перехватывает ход в группе союзников!`);
        RENDER_MAP_AREA();
    };

    // ================================================================
    // 4. ТАКТИЧЕСКИЙ ПУЛЬТ БОЯ ДЛЯ ГМ ПРЯМО ПОД КАРТОЙ (0 ЛИШНИХ ОКОН!)
    // ================================================================
    window.CFP_GM_ENEMY_ATTACK_TARGET = function(targetTokIdx) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE();
        if (typeof SYNC_PLAYER_TOKENS_WITH_CHARS === 'function') SYNC_PLAYER_TOKENS_WITH_CHARS(st);
        const to = ENSURE_TURN_STATE(st);
        const tokens = st.tokens || [];
        const enemyTok = tokens[(to.currentIdx || 0) % Math.max(1, tokens.length)];
        const targetTok = tokens[targetTokIdx];
        if (!enemyTok || !targetTok || (targetTok.hp ?? 0) <= 0) return;

        const rc = CUR_ROOM();
        const cs = GC();
        const targetChar = targetTok.isPlayer && cs[targetTok.charIdx]
            ? ((typeof GET_CHAR_FOR_ROOM === 'function') ? GET_CHAR_FOR_ROOM(cs[targetTok.charIdx], rc) : cs[targetTok.charIdx])
            : null;
        const targetAC = targetChar ? CAC(targetChar) : (targetTok.ac || 12);

        const d20 = Math.floor(Math.random() * 20) + 1;
        const atkBonus = Number.isFinite(parseInt(enemyTok.atkBonus, 10)) ? parseInt(enemyTok.atkBonus, 10) : 4;
        const totalAtk = d20 + atkBonus;
        const isCrit = d20 === 20;
        const eng = GET_ROOM_ENGINE();
        const isHit = isCrit || ((d20 !== 1 || eng.nat1Fail === false) && totalAtk >= targetAC);

        if (isHit) {
            const form = enemyTok.dmgFormula || '1к6+2';
            let dmg = Math.max(1, ROLL(form));
            if (isCrit) {
                if (eng.critRule === 'brutal') {
                    const m = String(form).match(/(\d+)[кдd](\d+)/i);
                    dmg += m ? (parseInt(m[1], 10) * parseInt(m[2], 10)) : 6;
                } else {
                    dmg *= 2;
                }
            }
            if (targetTok.isPlayer && cs[targetTok.charIdx]) {
                const fn = ch => {
                    if (typeof APPLY_DAMAGE_WITH_TEMP_HP === 'function') APPLY_DAMAGE_WITH_TEMP_HP(ch, dmg);
                    else ch.hp = Math.max(0, (ch.hp ?? 10) - dmg);
                    targetTok.hp = ch.hp;
                };
                if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[targetTok.charIdx], rc, fn);
                else fn(cs[targetTok.charIdx]);
                SC(cs);
            } else {
                targetTok.hp = Math.max(0, (targetTok.hp || 0) - dmg);
            }
            SAVE_MAP_STATE(st);
            LOG_COMBAT_TO_CHAT(`👹 «${enemyTok.name}» атакует «${targetTok.name}»: ${totalAtk} vs КБ ${targetAC}${isCrit ? ' [КРИТ!]' : ''} → −${dmg} ХП (ост. ${targetTok.hp}/${targetTok.maxHp})`);
        } else {
            LOG_COMBAT_TO_CHAT(`🛡️ «${enemyTok.name}» атакует «${targetTok.name}», но промахивается (${totalAtk} vs КБ ${targetAC}).`);
        }

        RMC(); RPL();
        GM_NEXT_TURN();
    };

    window.CFP_GM_ADJUST_SELECTED_HP = function(delta) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE();
        const tok = st.tokens && st.tokens[window._bg3SelectedTargetIdx];
        if (!tok) return;
        const rc = CUR_ROOM();
        const cs = GC();

        if (tok.isPlayer && cs[tok.charIdx]) {
            const fn = ch => {
                if (delta < 0 && typeof APPLY_DAMAGE_WITH_TEMP_HP === 'function') APPLY_DAMAGE_WITH_TEMP_HP(ch, Math.abs(delta));
                else ch.hp = Math.max(0, Math.min(ch.maxHp || 10, (ch.hp ?? 10) + delta));
                tok.hp = ch.hp;
            };
            if (typeof MUTATE_HERO_IN_ROOM === 'function') MUTATE_HERO_IN_ROOM(cs[tok.charIdx], rc, fn);
            else fn(cs[tok.charIdx]);
            SC(cs);
        } else {
            tok.hp = Math.max(0, Math.min(tok.maxHp || 30, (tok.hp ?? 10) + delta));
        }
        SAVE_MAP_STATE(st);
        RMC(); RPL(); RENDER_MAP_AREA();
    };

    window.CFP_GM_JUMP_TO_TURN = function(tokIdx) {
        if (!IS_GM()) return;
        const st = GET_MAP_STATE();
        const to = ENSURE_TURN_STATE(st);
        if (!st.tokens || !st.tokens[tokIdx]) return;
        to.active = true;
        to.currentIdx = tokIdx;
        if (typeof RESET_ACTIONS_FOR_CURRENT_FIGHTER === 'function') RESET_ACTIONS_FOR_CURRENT_FIGHTER(st);
        SAVE_MAP_STATE(st);
        LOG_COMBAT_TO_CHAT(`⏭️ Мастер передал ход: «${st.tokens[tokIdx].name}»`);
        RENDER_MAP_AREA();
    };

    function RENDER_GM_COMBAT_DOCK() {
        const centerCol = document.getElementById('center-column');
        if (!centerCol) return;
        let dock = document.getElementById('cfp-gm-combat-hud');

        if (!IS_GM() || !CUR_ROOM()) {
            if (dock) dock.remove();
            return;
        }
        if (!dock) {
            dock = document.createElement('div');
            dock.id = 'cfp-gm-combat-hud';
            const mapPanel = centerCol.querySelector('.panel');
            if (mapPanel) mapPanel.appendChild(dock);
        }

        const st = GET_MAP_STATE();
        const tokens = st.tokens || [];
        const to = ENSURE_TURN_STATE(st);
        const preset = GET_ROOM_PRESET();
        const inCombat = !!(to.active && tokens.length > 0);

        if (!inCombat) {
            dock.innerHTML = `
                <div style="margin-top:10px; background:var(--ui-panel2,#161412); border:1px solid var(--ui-border,#3e372f); border-radius:10px; padding:9px 12px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; text-align:left;">
                    <span style="font-size:0.84rem; color:var(--ui-muted,#aaa);">
                        🕊️ Мирный режим • Правила комнаты: <b style="color:var(--ui-accent,#e6c88c);">${preset === 'bg3' ? '🔥 BG3 (иниц. 1к4)' : '📜 D&D 5e (иниц. 1к20)'}</b>
                    </span>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn-small btn-danger" onclick="CFP_START_COMBAT_WITH_INITIATIVE()">⚔️ Начать бой (Авто-инициатива)</button>
                        <button class="btn-small" onclick="CFP_TOGGLE_QUICK_CHECK()">🎯 Запрос проверки</button>
                    </div>
                </div>`;
            return;
        }

        const curIdx = (to.currentIdx || 0) % tokens.length;
        const curTok = tokens[curIdx];
        const isEnemyTurn = curTok && !curTok.isPlayer;
        const selTok = tokens[window._bg3SelectedTargetIdx];

        const alivePlayers = tokens
            .map((t, idx) => ({ t, idx }))
            .filter(x => x.t && x.t.isPlayer && (x.t.hp ?? 0) > 0);
        if (window._cfpState.gmTargetPlayerTokIdx === -1 || !tokens[window._cfpState.gmTargetPlayerTokIdx] || (tokens[window._cfpState.gmTargetPlayerTokIdx].hp ?? 0) <= 0) {
            window._cfpState.gmTargetPlayerTokIdx = alivePlayers.length ? alivePlayers[0].idx : -1;
        }

        const enemyActionBar = isEnemyTurn ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding-top:8px; margin-top:8px; border-top:1px dashed var(--ui-border,#3e372f);">
                <span style="font-size:0.8rem; color:#fca5a5; font-weight:700;">👹 Атака «${ESC(curTok.name)}» (${curTok.dmgFormula || '1к6+2'}):</span>
                ${alivePlayers.map(p => `
                    <button class="btn-small ${window._cfpState.gmTargetPlayerTokIdx === p.idx ? 'btn-danger' : ''}" style="padding:3px 8px; font-size:0.78rem;"
                        onclick="window._cfpState.gmTargetPlayerTokIdx=${p.idx}; RENDER_MAP_AREA();">
                        🎯 ${ESC(p.t.name)} (${p.t.hp}/${p.t.maxHp})
                    </button>`).join('') || '<small style="color:#888;">Нет живых целей</small>'}
                ${window._cfpState.gmTargetPlayerTokIdx >= 0 ? `<button class="btn-small btn-save" style="padding:4px 10px;" onclick="CFP_GM_ENEMY_ATTACK_TARGET(${window._cfpState.gmTargetPlayerTokIdx})">⚔️ Ударить выбранного</button>` : ''}
                <button class="btn-small" style="padding:4px 9px;" onclick="BG3_EXECUTE_ENEMY_AI_TURN()">🤖 Авто-ход ИИ</button>
            </div>` : '';

        const quickHpBar = selTok ? `
            <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; font-size:0.78rem; color:var(--ui-muted,#aaa); padding-top:7px; margin-top:7px; border-top:1px dashed var(--ui-border,#3e372f);">
                <span>Выбрана фишка: <b style="color:var(--ui-text,#fff);">${ESC(selTok.name)}</b> (❤️ ${selTok.hp}/${selTok.maxHp})</span>
                <button class="btn-small btn-danger" style="padding:2px 7px;" onclick="CFP_GM_ADJUST_SELECTED_HP(-10)">−10</button>
                <button class="btn-small btn-danger" style="padding:2px 7px;" onclick="CFP_GM_ADJUST_SELECTED_HP(-5)">−5</button>
                <button class="btn-small btn-danger" style="padding:2px 7px;" onclick="CFP_GM_ADJUST_SELECTED_HP(-1)">−1</button>
                <button class="btn-small btn-save" style="padding:2px 7px;" onclick="CFP_GM_ADJUST_SELECTED_HP(5)">+5</button>
                <button class="btn-small" style="padding:2px 8px; margin-left:auto;" onclick="CFP_GM_JUMP_TO_TURN(${window._bg3SelectedTargetIdx})">⏭️ Передать ход сюда</button>
            </div>` : '';

        dock.innerHTML = `
            <div style="margin-top:10px; background:var(--ui-panel2,#161412); border:2px solid ${isEnemyTurn ? '#ef4444' : 'var(--ui-accent,#d2b278)'}; border-radius:11px; padding:10px 13px; text-align:left;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <div style="font-size:0.9rem;">
                        <b style="color:${isEnemyTurn ? '#fca5a5' : '#86efac'};">${isEnemyTurn ? '👹 Ход врага:' : '🛡️ Ход игрока:'} ${ESC(curTok ? curTok.name : '—')}</b>
                        <small style="color:var(--ui-muted,#aaa); margin-left:6px;">Раунд ${to.round || 1} • ❤️ ${curTok?.hp ?? 0}/${curTok?.maxHp ?? 0} • КБ ${curTok?.ac || 12}</small>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button class="btn-small" onclick="CFP_TOGGLE_QUICK_CHECK()">🎯 Проверка</button>
                        <button class="btn-small btn-save" onclick="GM_NEXT_TURN()">⏭️ След. ход</button>
                        <button class="btn-small btn-danger" onclick="GM_END_ALL_COMBAT_IN_ROOM()">🕊️ Конец боя</button>
                    </div>
                </div>
                ${enemyActionBar}
                ${quickHpBar}
            </div>`;
    }

    // ================================================================
    // 5. СПАСБРОСКИ ОТ СМЕРТИ В БОЕВОМ HUD ИГРОКА (3/3, 2/2, НОКАУТ)
    // ================================================================
    window.CFP_ROLL_DEATH_SAVE = function() {
        const cs = GC(), c = cs[PI];
        if (!c || (c.hp ?? 1) > 0) return;
        const eng = GET_ROOM_ENGINE();
        const limit = eng.deathRule === 'hardcore' ? 2 : 3;

        if (!c.deathSaves || typeof c.deathSaves !== 'object') c.deathSaves = { ok: 0, fail: 0 };
        const d20 = Math.floor(Math.random() * 20) + 1;
        let msg = '';

        if (d20 === 20) {
            c.hp = 1;
            c.deathSaves = { ok: 0, fail: 0 };
            msg = `🌟 КРИТ (20)! ${c.name} приходит в себя с 1 ХП!`;
        } else if (d20 === 1) {
            c.deathSaves.fail = Math.min(limit, (c.deathSaves.fail || 0) + 2);
            msg = `💀 ПРОВАЛ (1)! +2 провала от смерти (${c.deathSaves.fail}/${limit}).`;
        } else if (d20 >= 10) {
            c.deathSaves.ok = Math.min(limit, (c.deathSaves.ok || 0) + 1);
            msg = `✅ Успех (${d20}): спасброски от смерти ${c.deathSaves.ok}/${limit}.`;
            if (c.deathSaves.ok >= limit) msg += ' 💚 Герой стабилизирован!';
        } else {
            c.deathSaves.fail = Math.min(limit, (c.deathSaves.fail || 0) + 1);
            msg = `❌ Провал (${d20}): провалы от смерти ${c.deathSaves.fail}/${limit}.`;
            if (c.deathSaves.fail >= limit) msg += ' ☠️ Критическое состояние!';
        }

        SC(cs);
        const st = GET_MAP_STATE();
        if (typeof SYNC_PLAYER_TOKENS_WITH_CHARS === 'function') SYNC_PLAYER_TOKENS_WITH_CHARS(st);
        SAVE_MAP_STATE(st);

        LOG_COMBAT_TO_CHAT(`💀 [Спасбросок от смерти] ${msg}`);
        RMC(); RENDER_MAP_AREA();
    };

    function ENHANCE_PLAYER_COMBAT_HUD() {
        const sess = (typeof GET_SESSION === 'function') ? GET_SESSION() : null;
        if (!sess || sess.role !== 'player') return;
        const hud = document.getElementById('bg3-player-combat-hud');
        if (!hud) return;
        const cs = GC(), c = cs[PI];
        if (!c || !c.inCombat) return;

        const st = GET_MAP_STATE();
        const to = ENSURE_TURN_STATE(st);
        const eng = GET_ROOM_ENGINE();

        // A) Если 0 ХП — показываем панель Спасбросков от смерти!
        if ((c.hp ?? 0) <= 0) {
            const limit = eng.deathRule === 'hardcore' ? 2 : 3;
            const ds = c.deathSaves || { ok: 0, fail: 0 };
            const dots = (cnt, max, sym, col) => Array.from({ length: max }, (_, i) => `<span style="color:${i < cnt ? col : '#555'}; font-size:1.05rem;">${i < cnt ? sym : '○'}</span>`).join(' ');

            hud.innerHTML = `
                <div style="margin-top:12px; background:linear-gradient(180deg,#2e1416,#190d0e); border:2px solid #ef4444; border-radius:12px; padding:14px; text-align:center;">
                    <div style="font-size:1.05rem; font-weight:800; color:#fecaca; margin-bottom:6px;">💀 Вы при смерти (0 ХП)</div>
                    ${eng.deathRule === 'knockout'
                        ? `<div style="font-size:0.86rem; color:#fde68a; margin-bottom:10px;">Режим комнаты: <b>Нокаут</b> — вы без сознания, но не умрёте. Дождитесь лечения союзников!</div>`
                        : `<div style="display:flex; justify-content:center; gap:18px; margin-bottom:10px; font-size:0.86rem;">
                               <span>Успехи: ${dots(ds.ok || 0, limit, '●', '#4ade80')}</span>
                               <span>Провалы: ${dots(ds.fail || 0, limit, '●', '#ef4444')}</span>
                           </div>
                           <button class="btn-danger" style="padding:9px 18px;" ${(ds.ok >= limit || ds.fail >= limit) ? 'disabled' : ''} onclick="CFP_ROLL_DEATH_SAVE()">🎲 Бросить спасбросок от смерти (1к20)</button>`}
                    <div style="margin-top:8px;"><button class="btn-small" onclick="GM_NEXT_TURN()">⏭️ Пропустить ход</button></div>
                </div>`;
            return;
        }

        // B) Кнопка «🔥 Сходить первым в связке (BG3)» если соседний союзник сейчас ходит
        if (CAN_SWITCH_TO_MY_TURN_BG3(st, to) && !hud.querySelector('#cfp-shared-turn-btn')) {
            const statusRow = hud.querySelector('span[style*="#eab308"]')?.parentElement;
            if (statusRow) {
                const btn = document.createElement('button');
                btn.id = 'cfp-shared-turn-btn';
                btn.className = 'btn-small btn-save';
                btn.style.cssText = 'margin-left:8px; padding:3px 9px; font-size:0.78rem;';
                btn.textContent = '🔥 Сходить сейчас (Связка BG3)';
                btn.onclick = () => window.CFP_BG3_TAKE_SHARED_TURN();
                statusRow.appendChild(btn);
            }
        }
    }

    // ================================================================
    // 6. ПРЯМАЯ СТЫКОВКА ЗАПРОСА ПРОВЕРКИ ОТ ГМ ↔ БРОСОК ИГРОКА
    // ================================================================
    window.CFP_TOGGLE_QUICK_CHECK = function() {
        window._cfpState.quickCheckOpen = !window._cfpState.quickCheckOpen;
        RENDER_QUICK_CHECK_DOCK();
    };

    window.CFP_SEND_QUICK_CHECK = function() {
        if (!IS_GM()) return;
        const checkName = document.getElementById('cfp-qc-skill')?.value || 'Восприятие';
        const dc = Math.max(1, Math.min(35, parseInt(document.getElementById('cfp-qc-dc')?.value, 10) || 14));
        const secretDC = !!document.getElementById('cfp-qc-secret')?.checked;
        const targetVal = document.getElementById('cfp-qc-target')?.value || 'all';
        const note = (document.getElementById('cfp-qc-note')?.value || '').trim();

        const req = {
            id: Date.now(),
            active: true,
            checkName,
            dc,
            secretDC,
            targetIdx: targetVal === 'all' ? 'all' : parseInt(targetVal, 10),
            note,
            rolledBy: {}
        };
        if (typeof SAVE_SKILL_CHECK_REQ === 'function') SAVE_SKILL_CHECK_REQ(req);
        else try { localStorage.setItem('dnd_gm_skill_check', JSON.stringify(req)); } catch (e) {}

        LOG_COMBAT_TO_CHAT(`🎯 Мастер запрашивает проверку: «${checkName}» (${secretDC ? 'Сл скрыта' : 'Сл ' + dc})${note ? ' — ' + note : ''}`);
        window._cfpState.quickCheckOpen = false;
        RENDER_QUICK_CHECK_DOCK();
        if (typeof CHECK_AND_RENDER_SKILL_ROLL_POPUP === 'function') CHECK_AND_RENDER_SKILL_ROLL_POPUP();
    };

    window.CFP_CLOSE_ACTIVE_CHECK = function() {
        if (!IS_GM()) return;
        if (typeof SAVE_SKILL_CHECK_REQ === 'function') SAVE_SKILL_CHECK_REQ(null);
        else localStorage.removeItem('dnd_gm_skill_check');
        RENDER_QUICK_CHECK_DOCK();
    };

    window.CFP_PLAYER_ROLL_GM_CHECK = function(modeOverride, useInspDnd5e) {
        const req = (typeof GET_SKILL_CHECK_REQ === 'function') ? GET_SKILL_CHECK_REQ() : null;
        const cs = GC(), c = cs[PI];
        if (!req || !c) return;

        let mode = modeOverride || window._cfpState.playerRollMode || 'normal';
        if (useInspDnd5e) {
            const cnt = (typeof GET_INSPIRATION_COUNT === 'function') ? GET_INSPIRATION_COUNT(c) : 0;
            if (cnt > 0) {
                c.inspiration = cnt - 1;
                SC(cs); RMC();
                mode = 'adv';
            }
        }

        const bonus = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, req.checkName) : 0;
        const r1 = Math.floor(Math.random() * 20) + 1;
        const r2 = (mode === 'adv' || mode === 'dis') ? (Math.floor(Math.random() * 20) + 1) : r1;
        const d20 = mode === 'adv' ? Math.max(r1, r2) : (mode === 'dis' ? Math.min(r1, r2) : r1);
        const total = d20 + bonus;
        const success = (d20 === 20) || (d20 !== 1 && total >= (req.dc || 12));

        if (!req.rolledBy) req.rolledBy = {};
        req.rolledBy[PI] = { d20, bonus, total, success, mode, rolls: mode === 'normal' ? [r1] : [r1, r2] };
        if (typeof SAVE_SKILL_CHECK_REQ === 'function') SAVE_SKILL_CHECK_REQ(req);

        // Записываем контекст для возможного переброса по правилам BG3
        window._bg3LastRollCtx = {
            type: 'gm_skill', reqId: req.id, playerIdx: PI,
            label: req.checkName, dc: req.dc, bonus, d20, total
        };

        const modeTxt = mode === 'adv' ? ` [Преим. ${r1},${r2}]` : (mode === 'dis' ? ` [Помеха ${r1},${r2}]` : '');
        const modStr = (typeof MS === 'function') ? MS(bonus) : ((bonus >= 0 ? '+' : '') + bonus);
        const dcPart = req.secretDC ? 'Сл скрыта' : `Сл ${req.dc}`;
        const verdict = req.secretDC
            ? 'отправлено Мастеру'
            : (d20 === 20 ? '🌟 КРИТ-УСПЕХ!' : (d20 === 1 ? '💀 КРИТ-ПРОВАЛ!' : (success ? '✅ УСПЕХ!' : '❌ ПРОВАЛ')));

        LOG_COMBAT_TO_CHAT(`🎯 Проверка «${req.checkName}» (${dcPart}): к20=${d20}${modeTxt}${modStr} = ${total} — ${verdict}`);

        const isBg3 = GET_ROOM_PRESET() === 'bg3';
        const remInsp = (typeof GET_INSPIRATION_COUNT === 'function') ? GET_INSPIRATION_COUNT(c) : 0;
        const rerollBtn = (isBg3 && remInsp > 0 && (!success || req.secretDC))
            ? `<div style="margin-top:10px;"><button class="btn-warn" style="width:100%;" onclick="EXECUTE_BG3_INSPIRATION_REROLL()">🔥 Перебросить за 1 Вдохновение (BG3 • есть ${remInsp})</button></div>`
            : '';

        if (typeof window.CFX_SHOW_DICE_ROLL === 'function') {
            window.CFX_SHOW_DICE_ROLL({
                actor: c.name, title: `🎯 ${req.checkName}`, total, rawDie: d20, sides: 20,
                rolls: mode === 'normal' ? [r1] : [r1, r2], mode,
                detail: `${dcPart} • к20=${d20}${modStr} = ${total}`,
                isCrit: d20 === 20, isFumble: d20 === 1
            });
        }

        showMessage(`🎯 ${req.checkName}`, `
            <div style="text-align:center; padding:8px 0;">
                <div style="font-size:2.3rem; font-weight:800; color:${req.secretDC ? 'var(--ui-accent,#e6c88c)' : (success ? '#6cb878' : '#ef4444')};">${total}</div>
                <div style="color:var(--ui-muted,#aaa); margin:4px 0;">к20 = <b>${d20}</b>${modeTxt} | Бонус: <b>${modStr}</b> | ${dcPart}</div>
                <div style="font-weight:700; font-size:1.05rem;">${verdict}</div>
                ${rerollBtn}
            </div>`);

        RENDER_QUICK_CHECK_DOCK();
    };

    function RENDER_QUICK_CHECK_DOCK() {
        const rightCol = document.getElementById('right-column');
        if (!rightCol || !CUR_ROOM()) return;

        let dock = document.getElementById('cfp-check-dock');
        if (!dock) {
            dock = document.createElement('div');
            dock.id = 'cfp-check-dock';
            rightCol.prepend(dock);
        }

        const req = (typeof GET_SKILL_CHECK_REQ === 'function') ? GET_SKILL_CHECK_REQ() : null;
        const isActiveReq = !!(req && req.active !== false && req.checkName);
        const cs = GC();
        const rc = CUR_ROOM();
        const partyIdxs = (typeof GET_ROOM_PARTY_INDICES === 'function') ? GET_ROOM_PARTY_INDICES(rc) : cs.map((_, i) => i);

        // --- ВИД ДЛЯ ГМ ---
        if (IS_GM()) {
            let html = '';
            if (window._cfpState.quickCheckOpen) {
                const skills = (gameData.allSkills || []).slice();
                const allOpts = [
                    ...skills.map(s => `<option value="${ESC(s)}">🎯 Навык: ${ESC(s)}</option>`),
                    ...STAT_KEYS.map(s => `<option value="Спасбросок: ${s.name}">🛡️ Спасбросок: ${s.name}</option>`),
                    ...STAT_KEYS.map(s => `<option value="${s.name}">💪 Характеристика: ${s.name}</option>`)
                ].join('');
                const targetOpts = `<option value="all">👥 Всему отряду</option>` +
                    partyIdxs.filter(i => cs[i]).map(i => `<option value="${i}">👤 ${ESC(cs[i].name)}</option>`).join('');

                html += `
                    <div class="panel" style="padding:11px 12px; margin-bottom:10px; border:1px solid var(--ui-accent,#d2b278); text-align:left; display:flex; flex-direction:column; gap:7px;">
                        <div style="display:flex; justify-content:space-between; align-items:center;">
                            <b style="color:var(--ui-accent,#e6c88c); font-size:0.9rem;">🎯 Быстрый запрос проверки</b>
                            <button class="btn-small" style="padding:2px 6px;" onclick="CFP_TOGGLE_QUICK_CHECK()">✕</button>
                        </div>
                        <select id="cfp-qc-skill" style="width:100%; padding:6px;">${allOpts}</select>
                        <div style="display:grid; grid-template-columns:80px 1fr; gap:6px;">
                            <input type="number" id="cfp-qc-dc" value="14" min="5" max="30" title="Сложность (Сл)" style="padding:6px;">
                            <select id="cfp-qc-target" style="padding:6px;">${targetOpts}</select>
                        </div>
                        <input type="text" id="cfp-qc-note" placeholder="Контекст (напр.: Заметить засаду в кустах)" style="width:100%; padding:6px 8px; text-align:left;">
                        <label style="display:flex; align-items:center; gap:6px; font-size:0.8rem; cursor:pointer; color:var(--ui-muted,#aaa);">
                            <input type="checkbox" id="cfp-qc-secret" style="width:auto;"> 🕵️ Скрытая Сл (игроки не видят порог сложности)
                        </label>
                        <button class="btn-save btn-small" onclick="CFP_SEND_QUICK_CHECK()">📣 Отправить игрокам</button>
                    </div>`;
            }

            if (isActiveReq) {
                const targetList = (req.targetIdx === 'all' || req.targetIdx === undefined)
                    ? partyIdxs.filter(i => cs[i])
                    : [req.targetIdx].filter(i => cs[i]);
                const rolled = req.rolledBy || {};

                const rows = targetList.map(i => {
                    const r = rolled[i];
                    const name = cs[i].name || `Игрок ${i + 1}`;
                    if (!r) return `<div style="display:flex; justify-content:space-between; font-size:0.8rem; color:var(--ui-muted,#aaa);"><span>⏳ ${ESC(name)}</span><span>ждём броска...</span></div>`;
                    return `<div style="display:flex; justify-content:space-between; font-size:0.82rem;">
                        <span>${r.success ? '✅' : '❌'} <b>${ESC(name)}</b></span>
                        <b style="color:${r.success ? '#86efac' : '#f87171'};">${r.total} <small style="font-weight:normal; color:#aaa;">(к20=${r.d20})</small></b>
                    </div>`;
                }).join('');

                html += `
                    <div class="panel" style="padding:10px 12px; margin-bottom:10px; border:1px solid #6cb878; text-align:left;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-bottom:6px;">
                            <b style="color:#86efac; font-size:0.86rem;">🎯 Идёт проверка: ${ESC(req.checkName)} (Сл ${req.dc}${req.secretDC ? ' 🕵️' : ''})</b>
                            <button class="btn-small" style="padding:2px 6px; font-size:0.74rem;" onclick="CFP_CLOSE_ACTIVE_CHECK()">✕ Закрыть</button>
                        </div>
                        <div style="display:flex; flex-direction:column; gap:4px;">${rows}</div>
                    </div>`;
            }
            dock.innerHTML = html;
            return;
        }

        // --- ВИД ДЛЯ ИГРОКА (ПРЯМАЯ СТЫКОВКА С БРОСКОМ В 1 КЛИК) ---
        if (!isActiveReq) { dock.innerHTML = ''; return; }
        const forMe = (req.targetIdx === 'all' || req.targetIdx === undefined || Number(req.targetIdx) === PI);
        const already = req.rolledBy && req.rolledBy[PI];
        if (!forMe || already) { dock.innerHTML = ''; return; }

        const c = cs[PI];
        if (!c) { dock.innerHTML = ''; return; }
        const bonus = (typeof GET_CHAR_CHECK_BONUS === 'function') ? GET_CHAR_CHECK_BONUS(c, req.checkName) : 0;
        const modStr = (typeof MS === 'function') ? MS(bonus) : ((bonus >= 0 ? '+' : '') + bonus);
        const m = window._cfpState.playerRollMode || 'normal';
        const isDnd5e = GET_ROOM_PRESET() !== 'bg3';
        const inspCnt = (typeof GET_INSPIRATION_COUNT === 'function') ? GET_INSPIRATION_COUNT(c) : 0;

        dock.innerHTML = `
            <div class="panel" style="padding:11px 13px; margin-bottom:10px; border:2px solid var(--ui-accent,#d2b278); background:var(--ui-panel2,#161412); text-align:left;">
                <div style="font-weight:800; color:var(--ui-accent,#e6c88c); font-size:0.94rem; margin-bottom:3px;">
                    🎯 Мастер просит проверку: ${ESC(req.checkName)}
                </div>
                <div style="font-size:0.8rem; color:var(--ui-muted,#ccc); margin-bottom:7px;">
                    Сложность: <b>${req.secretDC ? '🕵️ Скрыта' : 'Сл ' + req.dc}</b> • Ваш бонус: <b style="color:#86efac;">${modStr}</b>
                    ${req.note ? `<div style="margin-top:3px; color:var(--ui-text,#eee);">«${ESC(req.note)}»</div>` : ''}
                </div>
                <div style="display:flex; gap:4px; margin-bottom:7px;">
                    <button class="btn-small ${m === 'normal' ? 'btn-save' : ''}" style="flex:1; padding:4px; font-size:0.75rem;" onclick="window._cfpState.playerRollMode='normal'; RENDER_QUICK_CHECK_DOCK_PUB();">Обычный</button>
                    <button class="btn-small ${m === 'adv' ? 'btn-save' : ''}" style="flex:1; padding:4px; font-size:0.75rem;" onclick="window._cfpState.playerRollMode='adv'; RENDER_QUICK_CHECK_DOCK_PUB();">⬆️ Преим.</button>
                    <button class="btn-small ${m === 'dis' ? 'btn-danger' : ''}" style="flex:1; padding:4px; font-size:0.75rem;" onclick="window._cfpState.playerRollMode='dis'; RENDER_QUICK_CHECK_DOCK_PUB();">⬇️ Помеха</button>
                </div>
                <div style="display:flex; flex-direction:column; gap:5px;">
                    <button class="btn-save" style="width:100%; padding:8px;" onclick="CFP_PLAYER_ROLL_GM_CHECK()">🎲 Бросить ${ESC(req.checkName)} (${modStr})</button>
                    ${isDnd5e && inspCnt > 0 ? `<button class="btn-cast btn-small" style="width:100%; padding:6px;" onclick="CFP_PLAYER_ROLL_GM_CHECK('adv', true)">⭐ Потратить Вдохновение (2к20 • есть ${inspCnt})</button>` : ''}
                </div>
            </div>`;
    }
    window.RENDER_QUICK_CHECK_DOCK_PUB = RENDER_QUICK_CHECK_DOCK;

    // ================================================================
    // 7. ХУКИ В КАРТУ, БОЕВОЙ HUD И ПРОВЕРКИ
    // ================================================================
    const _ORIG_RENDER_MAP_CFP = window.RENDER_MAP_AREA;
    if (typeof _ORIG_RENDER_MAP_CFP === 'function') {
        window.RENDER_MAP_AREA = function() {
            _ORIG_RENDER_MAP_CFP();
            RENDER_GM_COMBAT_DOCK();
            ENHANCE_PLAYER_COMBAT_HUD();
        };
    }

    const _ORIG_HUD_CFP = window.RENDER_BG3_COMBAT_HUD;
    if (typeof _ORIG_HUD_CFP === 'function') {
        window.RENDER_BG3_COMBAT_HUD = function() {
            _ORIG_HUD_CFP();
            ENHANCE_PLAYER_COMBAT_HUD();
        };
    }

    const _ORIG_CHECK_POP_CFP = window.CHECK_AND_RENDER_SKILL_ROLL_POPUP;
    if (typeof _ORIG_CHECK_POP_CFP === 'function') {
        window.CHECK_AND_RENDER_SKILL_ROLL_POPUP = function() {
            _ORIG_CHECK_POP_CFP();
            RENDER_QUICK_CHECK_DOCK();
        };
    }

    const _ORIG_APPLY_CFP = window.APPLY_ROLE_VIEW;
    if (typeof _ORIG_APPLY_CFP === 'function') {
        window.APPLY_ROLE_VIEW = function() {
            const r = _ORIG_APPLY_CFP();
            RENDER_GM_COMBAT_DOCK();
            RENDER_QUICK_CHECK_DOCK();
            return r;
        };
    }

    setTimeout(() => {
        RENDER_GM_COMBAT_DOCK();
        RENDER_QUICK_CHECK_DOCK();
    }, 600);
})();
