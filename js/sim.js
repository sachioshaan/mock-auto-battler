// Pure battle logic (no DOM). Used by the UI and by the headless test.
(function (g) {
  const AB = g.AB;
  const { CFG } = AB;
  const cheb = (a, b) => Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c));
  const rnd = (n) => Math.floor(Math.random() * n);

  // ---- Synergies -------------------------------------------------------
  // units: array of {def}. Counts distinct characters per trait.
  AB.computeSynergies = function (units) {
    const seen = new Set();
    const counts = {};
    units.forEach((u) => {
      if (seen.has(u.def.id)) return;
      seen.add(u.def.id);
      counts[u.def.cls] = (counts[u.def.cls] || 0) + 1;
      counts[u.def.origin] = (counts[u.def.origin] || 0) + 1;
    });
    const tiers = {};
    Object.keys(counts).forEach((k) => {
      tiers[k] = { count: counts[k], tier: counts[k] >= 4 ? 4 : counts[k] >= 2 ? 2 : 0 };
    });
    return tiers;
  };

  // ---- Combat unit creation -------------------------------------------
  let uidSeq = 1;
  AB.makeCombatUnit = function (def, star, team, r, c, opts) {
    opts = opts || {};
    const base = AB.CLASSES[def.cls];
    const m = (1 + 0.25 * (def.cost - 1)) * AB.STAR_MULT[star] * (opts.statMult || 1);
    const u = {
      uid: uidSeq++, def, star, team, r, c, boss: !!opts.boss,
      maxhp: base.hp * m * (opts.hpMult || 1), atk: base.atk * m * (opts.atkMult || 1),
      range: base.range, aspd: base.aspd, maxMana: base.mana, mana: 0,
      dr: 0, crit: 0, lifesteal: 0, regen: 0, slowOnHit: 0, spell: 1,
      shield: 0, slowT: 0, slowAmt: 0, cd: 0.3, moveT: 0, target: null, dead: false,
    };
    const syn = opts.synergies;
    if (syn) {
      const t = (k) => (syn[k] ? syn[k].tier : 0);
      const pick = (tier, a, b) => (tier === 4 ? b : tier === 2 ? a : 0);
      const ct = t(def.cls), ot = t(def.origin);
      if (def.cls === 'Warrior') u.lifesteal = pick(ct, 0.15, 0.35);
      if (def.cls === 'Guardian') u.maxhp *= 1 + pick(ct, 0.25, 0.6);
      if (def.cls === 'Mage') u.spell += pick(ct, 0.3, 0.8);
      if (def.cls === 'Ranger') u.aspd *= 1 + pick(ct, 0.25, 0.6);
      if (def.cls === 'Assassin') u.mana = u.maxMana * pick(ct, 0.5, 1);
      if (def.origin === 'Fire') u.atk *= 1 + pick(ot, 0.15, 0.35);
      if (def.origin === 'Frost') u.slowOnHit = pick(ot, 0.3, 0.5);
      if (def.origin === 'Forest') u.regen = pick(ot, 0.03, 0.06);
      if (def.origin === 'Shadow') u.crit = pick(ot, 0.2, 0.4);
      if (def.origin === 'Holy') u.dr = pick(ot, 0.1, 0.25);
    }
    u.hp = u.maxhp;
    return u;
  };

  // ---- Enemy waves (PVE) ------------------------------------------------
  AB.isBossRound = (round) => round % 5 === 0;
  AB.generateWave = function (round) {
    const maxCost = Math.min(5, 1 + Math.floor((round - 1) / 3));
    const star = 1 + (round >= 7 ? 1 : 0) + (round >= 15 ? 1 : 0);
    const statMult = 1 + 0.035 * round;
    const boss = AB.isBossRound(round);
    const count = Math.min(10, 2 + Math.floor(round * 0.55)) - (boss ? 1 : 0);
    const units = [];
    const used = new Set();
    const free = (r, c) => !used.has(r * 10 + c);
    const place = (def, opts, s) => {
      const melee = AB.CLASSES[def.cls].range <= 1;
      const rows = melee ? [3, 2] : [1, 0];
      let r, c, tries = 0;
      do { r = rows[rnd(2)]; c = rnd(CFG.cols); tries++; if (tries > 30) r = rnd(4); } while (!free(r, c));
      used.add(r * 10 + c);
      units.push(AB.makeCombatUnit(def, s, 'enemy', r, c, opts));
    };
    if (boss) {
      const pool = AB.UNITS.filter((d) => d.cost >= Math.min(5, maxCost + 1));
      const def = pool[rnd(pool.length)];
      const u = AB.makeCombatUnit(def, Math.min(3, star + 1), 'enemy', 1, 3 + rnd(2),
        { statMult, boss: true, hpMult: 2.2, atkMult: 1.3 });
      used.add(u.r * 10 + u.c);
      units.push(u);
    }
    for (let i = 0; i < count; i++) {
      const pool = AB.UNITS.filter((d) => d.cost <= maxCost && d.cost >= Math.max(1, maxCost - 2));
      place(pool[rnd(pool.length)], { statMult }, star);
    }
    return units;
  };

  // ---- Battle simulation --------------------------------------------------
  // events: optional {popup(unit,text,kind), hit(unit), cast(unit,name)}
  AB.Battle = function (playerUnits, enemyUnits, events) {
    this.units = playerUnits.concat(enemyUnits);
    this.time = 0;
    this.ev = events || {};
    this.over = false;
    this.winner = null;
  };

  const P = AB.Battle.prototype;
  P.alive = function (team) { return this.units.filter((u) => !u.dead && (team ? u.team === team : true)); };
  P.at = function (r, c) { return this.units.find((u) => !u.dead && u.r === r && u.c === c); };
  P.inBounds = (r, c) => r >= 0 && c >= 0 && r < CFG.rows && c < CFG.cols;
  P.enemiesOf = function (u) { return this.units.filter((x) => !x.dead && x.team !== u.team); };
  P.alliesOf = function (u) { return this.units.filter((x) => !x.dead && x.team === u.team); };

  P.nearest = function (u) {
    let best = null, bd = 1e9;
    for (const e of this.enemiesOf(u)) {
      const d = cheb(u, e) * 100 + Math.hypot(u.r - e.r, u.c - e.c);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };

  P.damage = function (target, amount, src, kind) {
    if (target.dead) return 0;
    amount *= 1 - target.dr;
    if (target.shield > 0) {
      const ab = Math.min(target.shield, amount);
      target.shield -= ab;
      amount -= ab;
    }
    target.hp -= amount;
    target.mana = Math.min(target.maxMana, target.mana + 5);
    if (this.ev.popup) this.ev.popup(target, Math.round(amount), kind || 'dmg');
    if (this.ev.hit) this.ev.hit(target);
    if (src && src.lifesteal && amount > 0) this.heal(src, amount * src.lifesteal, true);
    if (target.hp <= 0) { target.dead = true; target.hp = 0; }
    return amount;
  };

  P.heal = function (u, amount, quiet) {
    if (u.dead) return;
    const before = u.hp;
    u.hp = Math.min(u.maxhp, u.hp + amount);
    if (!quiet && this.ev.popup && u.hp > before) this.ev.popup(u, Math.round(u.hp - before), 'heal');
  };

  P.attack = function (u, t) {
    let dmg = u.atk;
    let kind = 'dmg';
    if (u.crit && Math.random() < u.crit) { dmg *= 1.5; kind = 'crit'; }
    this.damage(t, dmg, u, kind);
    if (u.slowOnHit && !t.dead) { t.slowT = 2; t.slowAmt = Math.max(t.slowAmt, u.slowOnHit); }
    u.mana = Math.min(u.maxMana, u.mana + 10);
    if (this.ev.attack) this.ev.attack(u, t);
  };

  P.cast = function (u, t) {
    u.mana = 0;
    const sp = u.spell * 1;
    const name = AB.CLASSES[u.def.cls].skill;
    if (this.ev.cast) this.ev.cast(u, name);
    switch (u.def.cls) {
      case 'Warrior': {
        const d = this.damage(t, u.atk * 2.5, u, 'skill');
        this.heal(u, d * 0.3);
        break;
      }
      case 'Guardian': {
        const amt = u.maxhp * 0.25;
        this.alliesOf(u).filter((a) => cheb(a, u) <= 1).forEach((a) => {
          a.shield += amt;
          if (this.ev.popup) this.ev.popup(a, Math.round(amt), 'shield');
        });
        break;
      }
      case 'Mage': {
        this.enemiesOf(u).filter((e) => cheb(e, t) <= 1).forEach((e) => this.damage(e, u.atk * 2.2 * sp, u, 'skill'));
        break;
      }
      case 'Ranger': {
        const ts = this.enemiesOf(u).sort((a, b) => cheb(u, a) - cheb(u, b)).slice(0, 3);
        ts.forEach((e) => this.damage(e, u.atk * 1.3, u, 'skill'));
        break;
      }
      case 'Assassin': {
        const foes = this.enemiesOf(u).sort((a, b) => a.hp - b.hp);
        const v = foes[0];
        if (!v) break;
        if (cheb(u, v) > 1) {
          const spots = [];
          for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
            const r = v.r + dr, c = v.c + dc;
            if ((dr || dc) && this.inBounds(r, c) && !this.at(r, c)) spots.push({ r, c });
          }
          if (spots.length) { const s = spots[rnd(spots.length)]; u.r = s.r; u.c = s.c; }
        }
        if (cheb(u, v) <= 1) this.damage(v, u.atk * 3, u, 'skill');
        u.target = v;
        break;
      }
    }
  };

  P.step = function (u) {
    const dirs = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if (dr || dc) dirs.push([dr, dc]);
    const t = u.target;
    const cur = cheb(u, t) * 100 + Math.hypot(u.r - t.r, u.c - t.c);
    let best = null, bd = cur;
    for (const [dr, dc] of dirs) {
      const r = u.r + dr, c = u.c + dc;
      if (!this.inBounds(r, c) || this.at(r, c)) continue;
      const d = cheb({ r, c }, t) * 100 + Math.hypot(r - t.r, c - t.c);
      if (d < bd) { bd = d; best = { r, c }; }
    }
    if (best) { u.r = best.r; u.c = best.c; }
  };

  P.tick = function (dt) {
    if (this.over) return;
    this.time += dt;
    const order = this.units.filter((u) => !u.dead).sort(() => Math.random() - 0.5);
    for (const u of order) {
      if (u.dead) continue;
      if (u.regen) this.heal(u, u.maxhp * u.regen * dt, true);
      if (u.slowT > 0) { u.slowT -= dt; if (u.slowT <= 0) u.slowAmt = 0; }
      const slow = 1 - u.slowAmt;
      if (!u.target || u.target.dead) u.target = this.nearest(u);
      const t = u.target;
      if (!t) continue;
      if (cheb(u, t) <= u.range) {
        u.cd -= dt;
        if (u.cd <= 0) {
          if (u.mana >= u.maxMana) this.cast(u, t); else this.attack(u, t);
          u.cd = 1 / (u.aspd * slow);
        }
      } else {
        u.moveT -= dt;
        if (u.moveT <= 0) {
          this.step(u);
          u.moveT = 0.45 / slow;
          // retarget to the closest enemy after moving
          u.target = this.nearest(u);
        }
      }
    }
    const p = this.alive('player').length, e = this.alive('enemy').length;
    if (!p || !e || this.time >= 60) {
      this.over = true;
      this.winner = !e && p ? 'player' : !p && e ? 'enemy' : p && !e ? 'player' : 'draw';
    }
  };
})(globalThis);
