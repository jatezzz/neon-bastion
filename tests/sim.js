// Headless balance and determinism check: a simple greedy bot plays the day's map on each level, then the recorded
// inputs are replayed and must give the same score. Usage: node tests/sim.js [seed...]
global.window = { localStorage: { getItem: function () { return null; }, setItem: function () {} } };
global.document = { body: { setAttribute: function () {} }, getElementById: function () { return null; } };
global.navigator = {};
require('../js/bastion.js');
var B = window.NeonBastion, STEP = B.STEP;
function bot(seed, level, skill) {
    var g = new B.Game(null, seed); g.setLevel(level); g.startRun(); g.guide = null;
    var cells = [];
    for (var r = 0; r < B.ROWS; r++) { for (var c = 0; c < B.COLS; c++) {
        if (g.plan.cells[c + ',' + r]) { continue; }
        var n = 0; for (var k in g.plan.cells) { var p = k.split(','), dx = (p[0] - c) * 40, dy = (p[1] - r) * 40; if (dx * dx + dy * dy <= 92 * 92) { n++; } }
        cells.push({ c: c, r: r, n: n });
    } }
    cells.sort(function (a, b) { return b.n - a.n; });
    var plan = skill === 'good' ? ['pulse', 'pulse', 'frost', 'cannon', 'pulse', 'arc', 'cannon', 'arc', 'frost', 'cannon', 'arc', 'arc'] : ['pulse', 'pulse', 'pulse', 'pulse', 'cannon', 'pulse', 'pulse', 'cannon'];
    var built = 0, steps = 0, waves = {};
    while (g.state !== 'over' && steps < 120 * 3600) {
        if (HERO && steps % 240 === 0 && g.state === 'play' && g.enemies.length) { var lead = g.enemies.reduce(function (a, b) { return b.d > a.d ? b : a; }); g.act({ a: 'h', c: Math.round(lead.x), r: Math.round(lead.y) }); if (lead.d > g.plan.length * 0.6) { g.act({ a: g.hero.power >= 80 && steps % 480 === 0 ? 'g' : (steps % 720 === 0 ? 'p' : 'q') }); } }
        if (steps % 60 === 0 && g.state === 'play') {
            if (built < plan.length) { if (g.energy >= B.TOWERS[plan[built]].cost && g.act({ a: 'b', u: plan[built], c: cells[built].c, r: cells[built].r })) { built++; } }
            else if (skill === 'good') { for (var i = 0; i < g.towers.length; i++) { var t = g.towers[i]; if (t.lvl < 3 && g.energy >= g.upCost(t)) { g.act({ a: 'u', c: t.c, r: t.r }); break; } } }
            if (!g.wave && built >= 2 && skill === 'good') { g.act({ a: 'n' }); }
        }
        if (g.offer && process.env.CHOICE) { g.act({ a: 'o', u: process.env.CHOICE }); }      // CHOICE=yes|no answers Nul's offer at once
        g.update(STEP); steps++;
        if (!waves[g.waveNo]) { waves[g.waveNo] = g.lives; }
    }
    var out = { won: g.won, ending: g.ending, score: g.score, wave: g.waveNo, lives: g.lives, min: Math.round(g.battle / 6) / 10, inputs: g.inputs.length };
    var g2 = new B.Game(null, seed), rep = g2.replay(level, g.inputs);
    out.replay = rep.score === g.score && rep.won === g.won && rep.ending === g.ending ? 'same' : 'DIFFERENT ' + rep.score;
    return out;
}
var HERO = process.env.NOHERO ? 0 : 1;
var seeds = process.argv.slice(2).map(Number); if (!seeds.length) { seeds = [1, 2, 3, 4, 5]; }
seeds.forEach(function (s) { ['easy', 'normal', 'hard'].forEach(function (l) { ['weak', 'good'].forEach(function (k) {
    console.log(s, l, k, JSON.stringify(bot(s, l, k)));
}); }); });
