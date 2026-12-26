// Headless smoke test: bots play full runs to check nothing crashes and battles end.
globalThis.AB = {};
['data', 'sim', 'game'].forEach((f) => require('./js/' + f + '.js'));
const AB = globalThis.AB;
console.assert(AB.UNITS.length === 25, 'need 25 units');
const names = new Set(AB.UNITS.map((u) => u.name));
console.assert(names.size === 25, 'unique names');
for (let c = 1; c <= 5; c++) console.assert(AB.UNITS.filter((u) => u.cost === c).length === 5, 'cost ' + c);

function bot() {
  const g = new AB.Game();
  while (g.phase === 'prep') {
    for (let i = 0; i < 5; i++) g.buy(i);
    while (g.gold >= 4 + 10 && g.level < 9) g.buyXp();
    // fill board with best units
    g.bench().sort((a, b) => b.def.cost * b.star - a.def.cost * a.star).forEach((u) => {
      for (let r = 4; r < 8 && u.zone === 'bench'; r++) for (let c = 0; c < 8 && u.zone === 'bench'; c++)
        if (!g.unitAt(r, c) && !g.boardFull()) g.moveTo(u.id, { zone: 'board', r: r + 0, c });
    });
    const b = new AB.Battle(g.buildPlayerUnits(), AB.generateWave(g.round));
    let n = 0;
    while (!b.over) { b.tick(0.1); n++; }
    console.assert(n <= 601, 'battle too long');
    g.finishBattle(b);
  }
  return g;
}
const res = { won: 0, lost: 0 }, rounds = [];
for (let i = 0; i < 30; i++) { const g = bot(); res[g.result]++; rounds.push(g.round); }
console.log(res, 'avg round reached', rounds.reduce((a, b) => a + b) / rounds.length);
