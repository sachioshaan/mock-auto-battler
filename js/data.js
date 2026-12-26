// Static game data: 5 classes x 5 origins = 25 unique characters.
(function (g) {
  const AB = (g.AB = g.AB || {});

  AB.CLASSES = {
    Warrior:  { icon: '⚔️', hp: 600, atk: 55, range: 1, aspd: 0.8, mana: 60, skill: 'Power Strike',
                desc: 'Skill: 2.5x damage to target, heals 30% of it.',
                bonus: { 2: 'Lifesteal 15%', 4: 'Lifesteal 35%' } },
    Guardian: { icon: '🛡️', hp: 800, atk: 35, range: 1, aspd: 0.6, mana: 70, skill: 'Bulwark',
                desc: 'Skill: shields self and allies within 1 tile.',
                bonus: { 2: '+25% max HP', 4: '+60% max HP' } },
    Mage:     { icon: '🔮', hp: 450, atk: 40, range: 3, aspd: 0.7, mana: 50, skill: 'Arcane Burst',
                desc: 'Skill: damages all enemies within 1 tile of target.',
                bonus: { 2: '+30% skill power', 4: '+80% skill power' } },
    Ranger:   { icon: '🏹', hp: 480, atk: 50, range: 4, aspd: 0.9, mana: 60, skill: 'Volley',
                desc: 'Skill: fires at 3 enemies for 1.3x damage each.',
                bonus: { 2: '+25% attack speed', 4: '+60% attack speed' } },
    Assassin: { icon: '🗡️', hp: 500, atk: 60, range: 1, aspd: 1.0, mana: 50, skill: 'Shadow Strike',
                desc: 'Skill: leaps to the weakest enemy and deals 3x damage.',
                bonus: { 2: 'Start with 50% mana', 4: 'Start with full mana' } },
  };

  AB.ORIGINS = {
    Fire:   { icon: '🔥', bonus: { 2: '+15% attack', 4: '+35% attack' } },
    Frost:  { icon: '❄️', bonus: { 2: 'Hits slow target 30%', 4: 'Hits slow target 50%' } },
    Forest: { icon: '🌿', bonus: { 2: 'Regen 3% HP/s', 4: 'Regen 6% HP/s' } },
    Shadow: { icon: '🌑', bonus: { 2: '20% crit chance', 4: '40% crit chance' } },
    Holy:   { icon: '✨', bonus: { 2: '10% damage reduction', 4: '25% damage reduction' } },
  };

  const CLASS_ORDER = ['Warrior', 'Guardian', 'Mage', 'Ranger', 'Assassin'];
  const ORIGIN_ORDER = ['Fire', 'Frost', 'Forest', 'Shadow', 'Holy'];

  // [class][origin] => [name, emoji]. Cost = ((classIdx + originIdx) % 5) + 1, so 5 units per cost tier.
  const NAMES = {
    Warrior:  [['Emberblade', '🦁'], ['Frostbreaker', '🐻‍❄️'], ['Thornfist', '🐗'], ['Nightcleaver', '🐺'], ['Sunlancer', '🦅']],
    Guardian: [['Magma Bulwark', '🦏'], ['Glacier Warden', '🐧'], ['Oak Sentinel', '🌳'], ['Dusk Aegis', '🦇'], ['Dawn Paladin', '🦄']],
    Mage:     [['Pyra', '🧙‍♀️'], ['Crystalla', '🧊'], ['Sylvara', '🧝‍♀️'], ['Umbra', '🧛'], ['Lumina', '👼']],
    Ranger:   [['Cinder Archer', '🦊'], ['Frost Sniper', '🦉'], ['Wildshot', '🐒'], ['Night Hawk', '🦤'], ['Star Piercer', '🕊️']],
    Assassin: [['Flame Fang', '🐍'], ['Ice Viper', '🦎'], ['Thicket Stalker', '🐆'], ['Void Reaper', '💀'], ['Halo Blade', '🐇']],
  };

  AB.UNITS = [];
  CLASS_ORDER.forEach((cls, ci) => ORIGIN_ORDER.forEach((org, oi) => {
    const [name, emoji] = NAMES[cls][oi];
    AB.UNITS.push({ id: AB.UNITS.length, name, emoji, cls, origin: org, cost: ((ci + oi) % 5) + 1 });
  }));

  AB.COST_COLORS = { 1: '#9aa4b2', 2: '#4cc26a', 3: '#4c9be8', 4: '#b266e8', 5: '#f0b429' };

  // Chance (%) of each cost tier in the shop, indexed by player level.
  AB.SHOP_ODDS = {
    3: [70, 25, 5, 0, 0], 4: [55, 30, 14, 1, 0], 5: [40, 33, 22, 5, 0], 6: [28, 32, 28, 11, 1],
    7: [18, 27, 32, 20, 3], 8: [10, 20, 32, 28, 10], 9: [6, 14, 28, 34, 18],
  };

  AB.CFG = {
    cols: 8, rows: 8, maxLevel: 9, startLevel: 3, startGold: 10, startHp: 40,
    rerollCost: 2, xpCost: 4, xpAmount: 4, benchSize: 9, shopSize: 5, totalRounds: 20,
    baseIncome: 5, maxInterest: 5,
  };
  AB.STAR_MULT = [0, 1, 1.8, 3.2];
  AB.xpNeeded = (level) => level * 2 + 2;
})(globalThis);
