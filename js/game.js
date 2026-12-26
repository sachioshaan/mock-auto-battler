// Run state: economy, shop, roster, merging. No DOM.
(function (g) {
  const AB = g.AB;
  const { CFG } = AB;
  const rnd = (n) => Math.floor(Math.random() * n);

  AB.Game = function () {
    this.round = 1;
    this.gold = CFG.startGold;
    this.hp = CFG.startHp;
    this.level = CFG.startLevel;
    this.xp = 0;
    this.nextId = 1;
    this.roster = []; // {id, def, star, zone:'board'|'bench', r, c, slot}
    this.shop = [];
    this.phase = 'prep'; // prep | combat | over
    this.result = null; // 'won' | 'lost'
    this.rollShop();
  };
  const G = AB.Game.prototype;

  G.board = function () { return this.roster.filter((u) => u.zone === 'board'); };
  G.bench = function () { return this.roster.filter((u) => u.zone === 'bench'); };
  G.unitAt = function (r, c) { return this.roster.find((u) => u.zone === 'board' && u.r === r && u.c === c); };
  G.unitInSlot = function (s) { return this.roster.find((u) => u.zone === 'bench' && u.slot === s); };
  G.freeSlot = function () {
    for (let s = 0; s < CFG.benchSize; s++) if (!this.unitInSlot(s)) return s;
    return -1;
  };
  G.boardFull = function () { return this.board().length >= this.level; };
  G.isPlayerCell = (r, c) => r >= CFG.rows / 2 && r < CFG.rows && c >= 0 && c < CFG.cols;

  G.rollShop = function () {
    const odds = AB.SHOP_ODDS[this.level];
    this.shop = [];
    for (let i = 0; i < CFG.shopSize; i++) {
      let x = rnd(100), cost = 1;
      for (let k = 0; k < 5; k++) { if (x < odds[k]) { cost = k + 1; break; } x -= odds[k]; }
      const pool = AB.UNITS.filter((d) => d.cost === cost);
      this.shop.push(pool[rnd(pool.length)]);
    }
  };

  G.reroll = function () {
    if (this.phase !== 'prep') return 'Not now.';
    if (this.gold < CFG.rerollCost) return 'Not enough gold.';
    this.gold -= CFG.rerollCost;
    this.rollShop();
    return null;
  };

  G.buy = function (i) {
    if (this.phase !== 'prep') return 'Not now.';
    const def = this.shop[i];
    if (!def) return null;
    if (this.gold < def.cost) return 'Not enough gold.';
    const slot = this.freeSlot();
    if (slot < 0) return 'Bench is full.';
    this.gold -= def.cost;
    this.shop[i] = null;
    this.roster.push({ id: this.nextId++, def, star: 1, zone: 'bench', slot });
    this.mergeAll();
    return null;
  };

  G.sell = function (id) {
    if (this.phase !== 'prep') return 'Not now.';
    const u = this.roster.find((x) => x.id === id);
    if (!u) return null;
    this.gold += u.def.cost * (u.star === 1 ? 1 : u.star === 2 ? 3 : 9);
    this.roster = this.roster.filter((x) => x !== u);
    return null;
  };

  G.buyXp = function () {
    if (this.phase !== 'prep') return 'Not now.';
    if (this.level >= CFG.maxLevel) return 'Max level.';
    if (this.gold < CFG.xpCost) return 'Not enough gold.';
    this.gold -= CFG.xpCost;
    this.addXp(CFG.xpAmount);
    return null;
  };

  G.addXp = function (n) {
    this.xp += n;
    while (this.level < CFG.maxLevel && this.xp >= AB.xpNeeded(this.level)) {
      this.xp -= AB.xpNeeded(this.level);
      this.level++;
    }
    if (this.level >= CFG.maxLevel) this.xp = 0;
  };

  // Combine three identical units of the same star into one of the next star.
  G.mergeAll = function () {
    let merged = true;
    while (merged) {
      merged = false;
      for (const def of AB.UNITS) {
        for (let star = 1; star < 3; star++) {
          const group = this.roster.filter((u) => u.def === def && u.star === star);
          if (group.length >= 3) {
            // keep the one on the board if any, else lowest id
            group.sort((a, b) => (b.zone === 'board') - (a.zone === 'board') || a.id - b.id);
            const keep = group[0];
            const drop = group.slice(1, 3);
            this.roster = this.roster.filter((u) => !drop.includes(u));
            keep.star++;
            merged = true;
            break;
          }
        }
        if (merged) break;
      }
    }
  };

  // Move/swap a unit to a board cell or bench slot. Returns an error string or null.
  G.moveTo = function (id, target) {
    if (this.phase !== 'prep') return 'Not now.';
    const u = this.roster.find((x) => x.id === id);
    if (!u) return null;
    let other;
    if (target.zone === 'board') {
      if (!this.isPlayerCell(target.r, target.c)) return 'Place units on your half.';
      other = this.unitAt(target.r, target.c);
      if (u.zone === 'bench' && !other && this.boardFull()) return `Board limit is ${this.level}. Level up for more.`;
    } else {
      other = this.unitInSlot(target.slot);
    }
    if (other === u) return null;
    const from = { zone: u.zone, r: u.r, c: u.c, slot: u.slot };
    Object.assign(u, { zone: target.zone, r: target.r, c: target.c, slot: target.slot });
    if (other) Object.assign(other, from);
    return null;
  };

  G.synergies = function () { return AB.computeSynergies(this.board()); };

  G.projectedIncome = function () {
    return CFG.baseIncome + Math.min(CFG.maxInterest, Math.floor(this.gold / 10));
  };

  G.buildPlayerUnits = function () {
    const syn = this.synergies();
    return this.board().map((u) => AB.makeCombatUnit(u.def, u.star, 'player', u.r, u.c, { synergies: syn }));
  };

  // Called when a battle ends. Returns a summary.
  G.finishBattle = function (battle) {
    const survivors = battle.alive('enemy').length;
    const won = battle.winner === 'player';
    let dmg = 0;
    if (!won) {
      dmg = 2 + survivors + Math.floor(this.round / 3);
      this.hp -= dmg;
    }
    const interest = Math.min(CFG.maxInterest, Math.floor(this.gold / 10));
    const income = CFG.baseIncome + interest + (won ? 1 : 0);
    this.gold += income;
    this.addXp(2);
    const summary = { won, dmg, income, round: this.round };
    if (this.hp <= 0) { this.hp = 0; this.phase = 'over'; this.result = 'lost'; }
    else if (this.round >= CFG.totalRounds) { this.phase = 'over'; this.result = 'won'; }
    else { this.round++; this.phase = 'prep'; this.rollShop(); }
    return summary;
  };
})(globalThis);
