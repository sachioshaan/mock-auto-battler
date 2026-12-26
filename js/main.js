// UI layer.
(function () {
  const AB = globalThis.AB;
  const { CFG, CLASSES, ORIGINS } = AB;
  const CELL = () => document.querySelector('.cell').offsetWidth;
  const $ = (id) => document.getElementById(id);

  let game, battle = null, timer = null, speed = 1, selected = null, msgTimer = null;
  const els = new Map(); // key -> element on the board

  // ---- helpers -----------------------------------------------------------
  function say(text) {
    $('msg').textContent = text || '';
    clearTimeout(msgTimer);
    if (text) msgTimer = setTimeout(() => ($('msg').textContent = ''), 2500);
  }
  const stars = (n) => '★'.repeat(n);
  const traitText = (d) => `${CLASSES[d.cls].icon}${d.cls} ${ORIGINS[d.origin].icon}${d.origin}`;

  function buildBoard() {
    const b = $('board');
    for (let r = 0; r < CFG.rows; r++) for (let c = 0; c < CFG.cols; c++) {
      const d = document.createElement('div');
      const mine = r >= CFG.rows / 2;
      d.className = `cell ${mine ? 'player target' : 'enemy'}${(r + c) % 2 ? ' alt' : ''}${r === CFG.rows / 2 ? ' mid' : ''}`;
      d.style.left = `calc(var(--cell) * ${c})`;
      d.style.top = `calc(var(--cell) * ${r})`;
      b.appendChild(d);
    }
    b.addEventListener('click', (e) => {
      if (game.phase !== 'prep') return;
      const rect = b.getBoundingClientRect(), cs = rect.width / CFG.cols;
      const c = Math.floor((e.clientX - rect.left) / cs), r = Math.floor((e.clientY - rect.top) / cs);
      onBoardCell(r, c);
    });
  }

  // ---- selection and moving ---------------------------------------------
  function onBoardCell(r, c) {
    const u = game.unitAt(r, c);
    if (selected && (!u || u.id !== selected)) {
      if (!game.isPlayerCell(r, c)) { select(u ? u.id : null); return; }
      const err = game.moveTo(selected, { zone: 'board', r, c });
      if (err) say(err);
      select(null);
    } else select(u ? u.id : null);
    refresh();
  }
  function onBenchSlot(s) {
    const u = game.unitInSlot(s);
    if (game.phase !== 'prep') return;
    if (selected && (!u || u.id !== selected)) {
      const err = game.moveTo(selected, { zone: 'bench', slot: s });
      if (err) say(err);
      select(null);
    } else select(u ? u.id : null);
    refresh();
  }
  function select(id) { selected = selected === id ? null : id; }

  // ---- rendering ---------------------------------------------------------
  function viewUnits() {
    if (battle) {
      return battle.units.map((u) => ({
        key: 'c' + u.uid, def: u.def, star: u.star, r: u.r, c: u.c, team: u.team, boss: u.boss,
        hp: u.hp, maxhp: u.maxhp, shield: u.shield, mana: u.mana, maxMana: u.maxMana, dead: u.dead,
      }));
    }
    return game.board().map((u) => ({
      key: 'p' + u.id, def: u.def, star: u.star, r: u.r, c: u.c, team: 'player', sel: u.id === selected,
      hp: 1, maxhp: 1, shield: 0, mana: 0, maxMana: 1,
    }));
  }

  function unitHtml(v, bars) {
    return `<div class="stars">${stars(v.star)}</div><div class="token">${v.def.emoji}</div>` +
      (bars ? `<div class="bars"><div class="bar hp"><i></i><b class="shieldbar"></b></div><div class="bar mana"><i></i></div></div>` : '');
  }

  function renderBoard() {
    const list = viewUnits();
    const keys = new Set(list.map((v) => v.key));
    for (const [k, el] of els) if (!keys.has(k)) { el.remove(); els.delete(k); }
    const cs = $('board').getBoundingClientRect().width / CFG.cols;
    for (const v of list) {
      let el = els.get(v.key);
      if (!el) {
        el = document.createElement('div');
        el.innerHTML = unitHtml(v, !!battle);
        el.style.setProperty('--cc', AB.COST_COLORS[v.def.cost]);
        $('board').appendChild(el);
        els.set(v.key, el);
        // place without animating on first paint
        el.style.transition = 'none';
        el.style.left = v.c * cs + 'px'; el.style.top = v.r * cs + 'px';
        void el.offsetWidth; el.style.transition = '';
      }
      el.className = `unit ${v.team}${v.boss ? ' boss' : ''}${v.sel ? ' selected' : ''}${v.dead ? ' dead' : ''}` +
        (el.classList.contains('hit') ? ' hit' : '') + (el.classList.contains('casting') ? ' casting' : '');
      el.style.left = v.c * cs + 'px'; el.style.top = v.r * cs + 'px';
      if (battle) {
        el.querySelector('.hp i').style.width = (100 * v.hp / v.maxhp) + '%';
        const sb = el.querySelector('.shieldbar');
        sb.style.width = Math.min(100, 100 * v.shield / v.maxhp) + '%';
        el.querySelector('.mana i').style.width = (100 * v.mana / v.maxMana) + '%';
      }
    }
  }

  function renderBench() {
    const b = $('bench');
    b.innerHTML = '';
    for (let s = 0; s < CFG.benchSize; s++) {
      const u = game.unitInSlot(s);
      const d = document.createElement('div');
      d.className = 'slot' + (u && u.id === selected ? ' selected' : '');
      if (u) {
        d.style.setProperty('--cc', AB.COST_COLORS[u.def.cost]);
        d.innerHTML = `<div class="stars">${stars(u.star)}</div><div class="token">${u.def.emoji}</div>`;
        d.title = `${u.def.name} (${traitText(u.def)})`;
      }
      d.onclick = () => onBenchSlot(s);
      b.appendChild(d);
    }
  }

  function renderShop() {
    const s = $('shop');
    s.innerHTML = '';
    game.shop.forEach((d, i) => {
      const c = document.createElement('div');
      if (!d) { c.className = 'card sold'; s.appendChild(c); return; }
      c.className = 'card';
      c.style.setProperty('--cc', AB.COST_COLORS[d.cost]);
      c.innerHTML = `<div class="em">${d.emoji}</div><div class="nm">${d.name}</div>` +
        `<div class="tr">${CLASSES[d.cls].icon}${ORIGINS[d.origin].icon}</div><div class="co">${d.cost}g</div>`;
      c.title = `${d.name}\n${traitText(d)}\n${CLASSES[d.cls].skill}: ${CLASSES[d.cls].desc}`;
      c.onclick = () => { const err = game.buy(i); if (err) say(err); refresh(); };
      s.appendChild(c);
    });
  }

  function renderSynergies() {
    const syn = game.synergies();
    const all = [...Object.keys(CLASSES), ...Object.keys(ORIGINS)];
    const rows = all.map((k) => {
      const info = CLASSES[k] || ORIGINS[k];
      const s = syn[k] || { count: 0, tier: 0 };
      return { k, info, s };
    }).filter((x) => x.s.count > 0).sort((a, b) => b.s.tier - a.s.tier || b.s.count - a.s.count);
    $('synergies').innerHTML = rows.length ? rows.map(({ k, info, s }) =>
      `<div class="syn ${s.tier ? 'on' : ''}"><span>${info.icon} ${k} <small>${s.tier ? info.bonus[s.tier] : 'Next: ' + info.bonus[2] + ' at 2'}</small></span><b>${s.count}</b></div>`).join('')
      : '<div class="syn">Place different characters on the board to activate synergies (2 or 4 of a trait).</div>';
  }

  function renderInfo() {
    const u = selected && game.roster.find((x) => x.id === selected);
    if (!u) { $('info').textContent = 'Click a unit to inspect it. Three copies merge into a stronger star unit.'; return; }
    const c = CLASSES[u.def.cls], m = (1 + 0.25 * (u.def.cost - 1)) * AB.STAR_MULT[u.star];
    $('info').innerHTML = `<b>${u.def.emoji} ${u.def.name}</b> ${stars(u.star)} (${u.def.cost}g)<br>${traitText(u.def)}<br>` +
      `HP ${Math.round(c.hp * m)} · ATK ${Math.round(c.atk * m)} · Range ${c.range} · Speed ${c.aspd}<br>` +
      `<b>${c.skill}</b>: ${c.desc}<br>Sell value: ${u.def.cost * (u.star === 1 ? 1 : u.star === 2 ? 3 : 9)}g`;
  }

  function renderStats() {
    const need = game.level >= CFG.maxLevel ? 'MAX' : `${game.xp}/${AB.xpNeeded(game.level)}`;
    $('stats').innerHTML =
      `<span>Round <b>${game.round}</b>/${CFG.totalRounds}${AB.isBossRound(game.round) ? ' 👹 Boss' : ''}</span>` +
      `<span>❤️ ${game.hp}</span><span>💰 ${game.gold} <small>(+${game.projectedIncome()})</small></span>` +
      `<span>Lv ${game.level} <small>XP ${need}</small></span>` +
      `<span>Board ${game.board().length}/${game.level}</span>`;
  }

  function refresh() {
    renderStats(); renderBoard(); renderBench(); renderShop(); renderSynergies(); renderInfo();
    const prep = game.phase === 'prep';
    $('btn-start').disabled = !prep;
    $('btn-sell').disabled = !prep || !selected;
    $('btn-reroll').disabled = !prep || game.gold < CFG.rerollCost;
    $('btn-xp').disabled = !prep || game.gold < CFG.xpCost || game.level >= CFG.maxLevel;
    $('banner').textContent = battle ? 'Battle in progress...' :
      prep ? (AB.isBossRound(game.round) ? '👹 Boss round! Prepare your team.' : 'Preparation: buy and arrange your team.') : '';
  }

  // ---- combat ------------------------------------------------------------
  function popAt(u, text, kind) {
    const cs = $('board').getBoundingClientRect().width / CFG.cols;
    const p = document.createElement('div');
    p.className = 'pop ' + kind;
    p.textContent = text;
    p.style.left = u.c * cs + 'px';
    p.style.top = u.r * cs + 'px';
    $('board').appendChild(p);
    setTimeout(() => p.remove(), 800);
  }
  const flash = (u, cls, ms) => {
    const el = els.get('c' + u.uid);
    if (!el) return;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  };
  const events = {
    popup: (u, t, kind) => popAt(u, t, kind),
    hit: (u) => flash(u, 'hit', 120),
    cast: (u, name) => { flash(u, 'casting', 400); popAt(u, name, 'skill'); },
  };

  function startBattle() {
    if (game.phase !== 'prep') return;
    if (!game.board().length) { say('Place at least one unit on the board.'); return; }
    selected = null;
    // clear prep tokens so combat tokens are created fresh
    els.forEach((el) => el.remove()); els.clear();
    battle = new AB.Battle(game.buildPlayerUnits(), AB.generateWave(game.round), events);
    game.phase = 'combat';
    refresh();
    timer = setInterval(() => {
      for (let i = 0; i < speed && !battle.over; i++) battle.tick(0.1);
      renderBoard();
      if (battle.over) endBattle();
    }, 100);
  }

  function endBattle() {
    clearInterval(timer);
    const b = battle;
    const sum = game.finishBattle(b);
    const box = $('overlay-box');
    const title = b.winner === 'player' ? 'Victory!' : b.winner === 'draw' ? 'Draw (time out)' : 'Defeat';
    let html = `<h2>${title}</h2>`;
    html += sum.won ? '<p>You cleared the wave.</p>' : `<p>You lost ${sum.dmg} HP.</p>`;
    html += `<p>Income: +${sum.income} gold</p>`;
    let btn = 'Next round';
    if (game.phase === 'over') {
      html = game.result === 'won'
        ? '<h2>🏆 You won the run!</h2><p>All 20 rounds cleared.</p>'
        : `<h2>💀 Run over</h2><p>You reached round ${sum.round} of ${CFG.totalRounds}.</p>`;
      btn = 'New run';
    }
    box.innerHTML = html + `<button class="primary" id="btn-next">${btn}</button>`;
    $('overlay').classList.remove('hidden');
    $('btn-next').onclick = () => {
      $('overlay').classList.add('hidden');
      battle = null;
      els.forEach((el) => el.remove()); els.clear();
      if (game.phase === 'over') newGame();
      refresh();
    };
    renderStats();
  }

  function newGame() { game = new AB.Game(); selected = null; battle = null; }

  // ---- init --------------------------------------------------------------
  buildBoard();
  newGame();
  $('btn-start').onclick = startBattle;
  $('btn-sell').onclick = () => { if (selected) { const e = game.sell(selected); if (e) say(e); selected = null; refresh(); } };
  $('btn-reroll').onclick = () => { const e = game.reroll(); if (e) say(e); refresh(); };
  $('btn-xp').onclick = () => { const e = game.buyXp(); if (e) say(e); refresh(); };
  $('btn-speed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('btn-speed').textContent = `Speed: ${speed}x`; };
  refresh();
})();
