/*
    Neon Bastion — tower defense for the phone (JOHN-427). Original code by John Andrés Trujillo, MIT.

    Enemies walk a path that is new every day (the same for everyone) from the top of the screen to your core at the
    bottom. Tap a free cell to preview a tower, tap it again to build. Tap a tower to upgrade or sell it.

    Like Neon Command, the simulation runs on a fixed 120 Hz step and only player actions change it (act()), so a
    recorded game can be replayed anywhere and gives the same score (replay()). Everything that uses Math.random or the
    wall clock here is drawing only.
*/
(function () {
    'use strict';

    var W = 400, H = 640, TOP = 44, BAR = 104, FIELD_B = H - BAR;
    var STEP = 1 / 120;
    var CELL = 40, COLS = 10, ROWS = 12, GY = TOP + 6;        // 10 x 12 cells of 40 px under the HUD
    var TOTAL_WAVES = 12, BREAK = 6, FIRST_WAIT = 25, OFFER_FOR = 20;      // Nul's offer before the last sector waits up to 20 s
    //  Iris, the hero: goes where you tap on the path, cuts what is near and has one big blast (Nova) on a cooldown.
    var HERO = { speed: 130, range: 46, dmg: 16, rate: 0.4, grow: 0.12, novaR: 82, novaDmg: 90, stun: 1.3,
                 //  One power meter for her three skills: it fills by itself, and every skill has a clear price.
                 max: 100, regen: 4, start: 60, cost: { push: 35, nova: 60, gate: 80 },
                 pushR: 64, pushBack: 120, gateBack: 240, gateFor: 5 };      // push = 3 cells back, detour = 6 cells back for 5 s
    var MODES = ['first', 'last', 'strong', 'group'];         // what a tower shoots at: tap its Target button to change

    var TOWERS = {
        pulse:  { cost: 50,  range: 92,  dmg: 10, rate: 0.30, color: '#00f0ff' },
        cannon: { cost: 90,  range: 112, dmg: 42, rate: 1.40, splash: 36, pierce: true, color: '#ff9c3c' },
        frost:  { cost: 70,  range: 78,  dmg: 5,  rate: 1.10, slow: [0.55, 0.47, 0.40], slowFor: 1.5, color: '#9cd8ff' },
        arc:    { cost: 110, range: 100, dmg: 24, rate: 0.95, jumps: 3, jumpR: 62, falloff: 0.7, color: '#c88cff' }
    };
    var ORDER = ['pulse', 'cannon', 'frost', 'arc'];
    //  Nul reads you: from sector 9 its Erased take 40 % less from the kind of tower that has done the most damage so far.
    //  Iris breaks the read by improvising: whoever her Push or Detour moves forgets it.
    var READ_FROM = 9, READ_RES = 0.6;
    //  The saga (LORE.md v0.3): each sector keeps one kind of memory, and the first life lost there gets Nul's line for it
    //  (n1..n11). Sector 12, the Threshold, has none: there Nul makes its offer. Drawing only.
    var SECTOR_LINE = [1, 2, 3, 7, 5, 4, 8, 6, 9, 10, 11, 0];
    var LVL_DMG = [1, 1.6, 2.4], LVL_RANGE = [1, 1.08, 1.16], MAX_LVL = 3, SELL = 0.6;
    var ENEMIES = {
        grunt:  { hp: 34,   speed: 38, armor: 0, reward: 3,  r: 9,  cost: 3, gap: 0.42, lives: 1 },
        runner: { hp: 16,   speed: 62, armor: 0, reward: 2,  r: 7,  cost: 2, gap: 0.30, lives: 1 },
        swarm:  { hp: 8,    speed: 50, armor: 0, reward: 1,  r: 5,  cost: 1, gap: 0.17, lives: 1 },
        tank:   { hp: 130,  speed: 24, armor: 3, reward: 7,  r: 12, cost: 8, gap: 1.00, lives: 2 },
        boss:   { hp: 1400, speed: 18, armor: 3, reward: 80, r: 17, cost: 0, gap: 0,    lives: 5 },
        nul:    { hp: 1700, speed: 14, armor: 4, reward: 200, r: 21, cost: 0, gap: 0,   lives: 99 }
    };
    var UNLOCK = { grunt: 1, runner: 2, swarm: 3, tank: 4 };
    function eff(w) { return 1 + (w - 1) * 19 / (TOTAL_WAVES - 1); }      // 12 waves cover the ramp of 20
    var LEVELS = {
        easy:   { hp: 0.80, energy: 200, lives: 25, mult: 0.6 },
        normal: { hp: 1.00, energy: 170, lives: 20, mult: 1.0 },
        hard:   { hp: 1.25, energy: 150, lives: 15, mult: 1.4 }
    };
    var LEVEL_KEYS = ['easy', 'normal', 'hard'];
    var CYAN = '#00f0ff', MAGENTA = '#ff00c8', GOLD = '#ffdc3c', GREEN = '#00ff9c';
    var FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

    var VERSION = 'v1.0';
    //  Story portraits (painted art). Only the story cards use them; if one has not loaded, the card draws its old symbol.
    var PORTRAIT = {};
    if (typeof Image !== 'undefined') { ['nul', 'iris'].forEach(function (k) { PORTRAIT[k] = new Image(); PORTRAIT[k].src = 'img/' + k + '.webp?v=0.9'; }); }
    function portraitReady(k) { var im = PORTRAIT[k]; return !!(im && im.complete && im.naturalWidth); }
    var HUD_E = { x: 30, y: 33 };          // where the energy counter is: rewards fly there
    var I = window.NeonI18n, D = window.NeonDaily;

    var TEXT = {
        es: { xPush: 'Empuje: {n} enemigos, 3 casillas atrás', xNova: 'Nova: -{d} a {n} enemigos', xGate: 'Desvío abierto: 5 s, 6 casillas atrás', xNone: 'Nadie cerca de Iris', back: '⇤ {n}', lvl: 'Nivel {n}', sector: 'SECTOR {n}', bossIn: '⚠ JEFE', nulIn: '⚠ NUL EN PERSONA', foes: '{n} enemigos',
              pulse: 'Pulso', cannon: 'Cañón', frost: 'Hielo', arc: 'Arco', wave: 'Sector {n}/{t}', call: 'Llamar oleada {n}', callIn: 'Oleada {n} · {s} s · +{b}',
              inWave: 'Oleada {n}…', up: 'Mejorar', max: 'Nivel máximo', sell: 'Vender', noEnergy: 'Falta energía', boss: '¡Jefe!',
              clear: 'Sector {n} a salvo +{b}', win: '¡Lumen recuerda!', lose: 'Nul borró Lumen', nova: 'Nova', g5: 'Toca el camino: Iris va allí',
              push: 'Empuje', gate: 'Desvío', first: 'Primero', last: 'Último', strong: 'Fuerte', group: 'Grupo', aim: 'Objetivo', area: 'Área', dmgW: 'Daño', dealt: 'daño', kills: 'bajas',
              noPower: 'Falta poder', onPath: 'Iris debe estar en el camino', waveBtn: '▶ Oleada {n}', waveIn: '{s} s · +{b}',
              tag: 'Nul quiere borrar la ciudad. Tú eres Iris.', skip: 'toca para seguir',
              s1: 'Lumen es una ciudad hecha de luz. Todo lo que su gente vivió se guarda en el Núcleo.',
              s2: 'Nul era el limpiador de Lumen: borraba los recuerdos que dolían, y cada uno se quedaba en él. Ahora carga con todo el dolor de la ciudad y quiere ahorrárselo a todos. Nunca lastima a nadie: solo apaga lo que recuerdan.',
              s3: 'Tú eres Iris, la última centinela. Levanta balizas, corre a donde haga falta y salva los 12 sectores. Si el Núcleo cae, nadie recordará que Lumen existió.',
              b4: 'Nul: «Perdón por la molestia. Solo vengo por lo que duele.»', b8: 'Nul: «Te estuve mirando, Iris. Ya sé cómo peleas.»', b12: 'Nul: «Puedo borrar que estás sola. ¿No quieres descansar?»',
              v12: 'Iris: «Mi soledad también es Lumen. No te la doy.»', v9: 'Iris: «Si me lee, improviso: Empuje y Desvío.»', read: 'Nul te leyó: {t} −40 %',
              n1: 'Nul: «Ese sector guardaba cumpleaños. Ya no duelen.»', n2: 'Nul: «Perdón. Ya terminé con esa calle.»', n3: 'Nul: «Una canción menos. Nadie la va a extrañar.»',
              n4: 'Nul: «¿Ves? Nadie gritó. Olvidar no duele.»', n5: 'Nul: «Ahí vivía una despedida. Ya no pesa.»', n6: 'Nul: «Gracias por dejarme pasar, centinela.»',
              n7: 'Nul: «Me llevé ese invierno. Era muy largo.»', n8: 'Nul: «Disculpa. Sé que esa era tuya.»', n9: 'Nul: «Cada luz que apago descansa.»', n10: 'Nul: «Un recuerdo menos que cargar. De nada.»',
              nWin: 'Nul: «Entonces recuerden… también por mí.»', nLose: 'Nul: «Listo. Ya nadie sufre. Ni siquiera tú.»',
              vWin: 'Iris: «Lo haremos, Nul. También por ti.»', b12b: 'Nul: «Como quieras. Lo haré despacio.»',
              oYes: 'Aceptar', oNo: 'Rechazar', oHint: 'Si no eliges en {s} s, Iris rechaza', oAsk: '¿Qué responde Iris?',
              nRest: 'Nul: «Gracias, Iris. Descansa. Yo me quedo con eso.»', vRest: 'Iris: «…¿Por qué estaba peleando?»', rest: 'Iris descansa',
              sec1: 'Los Cumpleaños', sec2: 'La Calle Larga', sec3: 'Las Canciones', sec4: 'Los Inviernos', sec5: 'Las Despedidas', sec6: 'Las Primeras Veces',
              sec7: 'Los Nombres', sec8: 'La Escuela de Centinelas', sec9: 'Los Espejos', sec10: 'Las Cartas', sec11: 'Las Casas', sec12: 'El Umbral',
              boss4: '⚠ EL ECO DEL INVIERNO', boss8: '⚠ EL ECO DE ÁMBAR', subOf: '{s} · {t}',
              v4k: 'Iris: «Era un invierno de todos. Que vuelva.»', v8k: 'Iris: «Ámbar me enseñó esto. Ahora lo recuerdo yo.»', memBack: '✦ Vuelve un recuerdo',
              n11: 'Nul: «Todas las casas se parecen cuando nadie las recuerda.»', nAgain: 'Nul: «Otra vez aquí. No te acuerdas de mí, ¿verdad? Yo sí.»',
              v1: 'Iris: «Mientras yo siga en pie, Lumen recuerda.»', g1: 'Toca una casilla junto al camino',
              g2: 'Toca otra vez para construir', g3: 'Llama la primera oleada', g4: 'Toca una torre para mejorarla', daily: 'Reto del día #{n} · {date}',
              start: 'Toca para empezar en {l}', paused: 'Pausa', resume: 'Toca para seguir', giveUp: 'Rendirse', leak: '-{n}', sub: 'Salva los 12 sectores de Lumen.' },
        en: { xPush: 'Push: {n} enemies, 3 cells back', xNova: 'Nova: -{d} to {n} enemies', xGate: 'Detour open: 5 s, 6 cells back', xNone: 'Nobody near Iris', back: '⇤ {n}', lvl: 'Level {n}', sector: 'SECTOR {n}', bossIn: '⚠ BOSS', nulIn: '⚠ NUL ITSELF', foes: '{n} enemies',
              pulse: 'Pulse', cannon: 'Cannon', frost: 'Frost', arc: 'Arc', wave: 'Sector {n}/{t}', call: 'Call wave {n}', callIn: 'Wave {n} · {s} s · +{b}',
              inWave: 'Wave {n}…', up: 'Upgrade', max: 'Max level', sell: 'Sell', noEnergy: 'Not enough energy', boss: 'Boss!',
              clear: 'Sector {n} safe +{b}', win: 'Lumen remembers!', lose: 'Nul erased Lumen', nova: 'Nova', g5: 'Tap the path: Iris goes there',
              push: 'Push', gate: 'Detour', first: 'First', last: 'Last', strong: 'Strong', group: 'Group', aim: 'Target', area: 'Area', dmgW: 'Damage', dealt: 'damage', kills: 'kills',
              noPower: 'Not enough power', onPath: 'Iris must be on the path', waveBtn: '▶ Wave {n}', waveIn: '{s} s · +{b}',
              tag: 'Nul wants to erase the city. You are Iris.', skip: 'tap to continue',
              s1: 'Lumen is a city made of light. Everything its people lived is kept in the Core.',
              s2: 'Nul was the cleaner of Lumen: it erased the memories that hurt, and each one stayed inside it. Now it carries all the pain of the city and wants to spare everyone. It never hurts anyone: it only switches off what they remember.',
              s3: 'You are Iris, the last sentinel. Raise beacons, run where you are needed and save all 12 sectors. If the Core falls, nobody will remember Lumen existed.',
              b4: 'Nul: "Sorry to intrude. I only came for what hurts."', b8: 'Nul: "I have been watching you, Iris. I know how you fight."', b12: 'Nul: "I can erase that you are alone. Wouldn\'t you rest?"',
              v12: 'Iris: "My loneliness is Lumen too. You can\'t have it."', v9: 'Iris: "If it reads me, I improvise: Push and Detour."', read: 'Nul read you: {t} −40%',
              n1: 'Nul: "That sector kept birthdays. They don\'t hurt now."', n2: 'Nul: "Sorry. I am done with that street."', n3: 'Nul: "One song less. Nobody will miss it."',
              n4: 'Nul: "See? Nobody screamed. Forgetting doesn\'t hurt."', n5: 'Nul: "A goodbye lived there. It weighs nothing now."', n6: 'Nul: "Thank you for letting me through, sentinel."',
              n7: 'Nul: "I took that winter. It was too long."', n8: 'Nul: "Forgive me. I know that one was yours."', n9: 'Nul: "Every light I switch off gets to rest."', n10: 'Nul: "One memory less to carry. You are welcome."',
              nWin: 'Nul: "Then remember... for me too."', nLose: 'Nul: "Done. Nobody suffers now. Not even you."',
              vWin: 'Iris: "We will, Nul. For you too."', b12b: 'Nul: "As you wish. I will go gently."',
              oYes: 'Accept', oNo: 'Refuse', oHint: 'No choice in {s} s and Iris refuses', oAsk: 'What does Iris answer?',
              nRest: 'Nul: "Thank you, Iris. Rest. I will keep it for you."', vRest: 'Iris: "...What was I fighting for?"', rest: 'Iris rests',
              sec1: 'The Birthdays', sec2: 'The Long Street', sec3: 'The Songs', sec4: 'The Winters', sec5: 'The Goodbyes', sec6: 'The First Times',
              sec7: 'The Names', sec8: 'The Sentinel School', sec9: 'The Mirrors', sec10: 'The Letters', sec11: 'The Houses', sec12: 'The Threshold',
              boss4: '⚠ THE ECHO OF WINTER', boss8: '⚠ THE ECHO OF AMBER', subOf: '{s} · {t}',
              v4k: 'Iris: "That winter was everyone\'s. Let it come back."', v8k: 'Iris: "Amber taught me this. Now I remember it."', memBack: '✦ A memory comes back',
              n11: 'Nul: "Every house looks the same when nobody remembers it."', nAgain: 'Nul: "Here again. You don\'t remember me, do you? I do."',
              v1: 'Iris: "While I stand, Lumen remembers."', g1: 'Tap a cell next to the path',
              g2: 'Tap again to build', g3: 'Call the first wave', g4: 'Tap a tower to upgrade it', daily: 'Daily challenge #{n} · {date}',
              start: 'Tap to start on {l}', paused: 'Paused', resume: 'Tap to continue', giveUp: 'Give up', leak: '-{n}', sub: 'Save the 12 sectors of Lumen.' }
    };
    function tr(key, vars) {
        var s = (TEXT[I && I.lang === 'es' ? 'es' : 'en'] || TEXT.en)[key] || key;
        if (vars) { for (var k in vars) { s = s.replace('{' + k + '}', vars[k]); } }
        return s;
    }
    function num(n) { return I ? I.number(n) : String(n); }
    function calm() { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
    function mulberry(seed) {
        var a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            var t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }
    function cx(c) { return c * CELL + CELL / 2; }
    function cy(r) { return GY + r * CELL + CELL / 2; }

    // ---------------------------------------------------------------- the day's map and waves

    //  The path snakes down: two rows down, then across to a column at least three cells away, five times.
    function dayPlan(seed) {
        var rng = seed != null ? mulberry(seed) : (D ? D.rng('bastion') : mulberry(4242));
        var col = 1 + Math.floor(rng() * 8), pts = [{ c: col, r: -1 }], cells = {}, r, c;
        function mark(c0, r0) { if (r0 >= 0) { cells[c0 + ',' + r0] = true; } }
        var row = -1;
        for (var turn = 0; turn < 5; turn++) {
            var to = row + 2;
            for (r = row; r <= to; r++) { mark(col, r); }
            row = to; pts.push({ c: col, r: row });
            var next;
            do { next = Math.floor(rng() * COLS); } while (Math.abs(next - col) < 3);
            var s = next > col ? 1 : -1;
            for (c = col; c !== next + s; c += s) { mark(c, row); }
            col = next; pts.push({ c: col, r: row });
        }
        for (r = row; r <= ROWS - 1; r++) { mark(col, r); }
        pts.push({ c: col, r: ROWS - 1 });
        var way = pts.map(function (p) { return { x: cx(p.c), y: cy(p.r) }; }), acc = [0];
        for (var i = 1; i < way.length; i++) { acc.push(acc[i - 1] + Math.abs(way[i].x - way[i - 1].x) + Math.abs(way[i].y - way[i - 1].y)); }
        var waves = [];
        for (var w = 1; w <= TOTAL_WAVES; w++) { waves.push(makeWave(rng, w)); }
        return { way: way, acc: acc, length: acc[acc.length - 1], cells: cells, core: { c: col, r: ROWS - 1 }, waves: waves };
    }
    function makeWave(rng, w) {
        var q = eff(w), budget = Math.round(8 + q * 5 + q * q * 0.35), list = [], t = 0, boss = w % 4 === 0;
        if (boss) { list.push({ t: 2, kind: w === TOTAL_WAVES ? 'nul' : 'boss' }); budget = Math.floor(budget * 0.6); t = 4; }
        var kinds = Object.keys(UNLOCK).filter(function (k) { return UNLOCK[k] <= w; });
        var guard = 0;
        while (budget > 0 && guard++ < 12) {
            var kind = kinds[Math.floor(rng() * kinds.length)], e = ENEMIES[kind];
            var part = Math.min(budget, 6 + Math.floor(rng() * budget * 0.6));
            var n = Math.max(2, Math.round(part / e.cost * 1.8));          // hordes: many enemies that fall fast
            for (var i = 0; i < n; i++) { list.push({ t: t + i * e.gap, kind: kind }); }
            t += n * e.gap + 1.2; budget -= n * e.cost;
        }
        list.sort(function (a, b) { return a.t - b.t; });
        return { list: list, boss: boss };
    }
    function hpMult(w, level) { var q = eff(w) - 1; return (1 + 0.22 * q + 0.02 * q * q) * LEVELS[level].hp; }

    // ---------------------------------------------------------------- sound

    function Sound() {
        this.mute = false;
        try { this.mute = window.localStorage.getItem('nb.mute') === '1'; } catch (err) { /* no storage */ }
        try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (err2) { this.ctx = null; }
        this.last = {};
    }
    Sound.prototype.tone = function (freq, seconds, type, volume, slideTo, key) {
        if (!this.ctx || this.mute) { return; }
        var t = this.ctx.currentTime;
        if (key) { if (this.last[key] && t - this.last[key] < 0.05) { return; } this.last[key] = t; }      // no machine-gun stacking
        try {
            var o = this.ctx.createOscillator(), g = this.ctx.createGain();
            o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
            if (slideTo) { o.frequency.exponentialRampToValueAtTime(slideTo, t + seconds); }
            g.gain.setValueAtTime(volume || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
            o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + seconds + 0.02);
        } catch (err) { /* sound must never break the game */ }
    };
    Sound.prototype.toggle = function () {
        this.mute = !this.mute;
        try { window.localStorage.setItem('nb.mute', this.mute ? '1' : '0'); } catch (err) { /* no storage */ }
    };
    Sound.prototype.unlock = function () { if (this.ctx && this.ctx.state === 'suspended') { this.ctx.resume(); } };

    // ---------------------------------------------------------------- the game

    function Game(canvas, seed) {
        this.canvas = canvas;
        this.ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
        this.sound = new Sound();
        this.events = [];
        this.state = 'title';
        this.paused = false;
        this.time = 0;
        this.speed = 1;
        this.fx = { shake: 0, mag: 0, flash: 0, flashColor: '#ffffff' };
        this.best = D ? D.todayProgress().best : 0;
        this.streak = D ? D.currentStreak() : 0;
        this.plan = dayPlan(seed);
        this.level = 'easy';
        try { var saved = window.localStorage.getItem('nb.level'); if (LEVELS[saved]) { this.level = saved; } } catch (err) { /* no storage */ }
        this.kind = 'pulse';
        this.resetRun();
        if (this.ctx) { this.resize(); }
    }

    Game.prototype.setLevel = function (key) {
        if (!LEVELS[key]) { return; }
        this.level = key;
        try { window.localStorage.setItem('nb.level', key); } catch (err) { /* no storage */ }
    };
    Game.prototype.log = function (name, extra) {
        var e = { ev: name, at: Date.now(), t: Math.round(this.time * 1000) / 1000, score: this.score };
        if (extra) { for (var k in extra) { e[k] = extra[k]; } }
        this.events.push(e);
        if (window.NeonStage) { window.NeonStage.event(name, e); }
        if (this.events.length > 2000) { this.events.shift(); }
    };

    Game.prototype.resetRun = function () {
        var L = LEVELS[this.level];
        this.battle = 0; this.tick = 0; this.inputs = [];
        this.score = 0; this.won = false;
        this.energy = L.energy; this.lives = L.lives; this.maxLives = L.lives;
        this.towers = []; this.grid = {};                 // grid['c,r'] = tower
        this.enemies = []; this.shells = [];
        this.waveNo = 0; this.wave = null; this.count = FIRST_WAIT;      // seconds until the next wave starts by itself
        this.stats = { kills: 0, built: 0, crystals: 0, lost: 0, upgrades: 0 };
        this.dealtBy = { pulse: 0, cannon: 0, frost: 0, arc: 0 }; this.read = null;      // what Nul learns about you
        this.offer = null; this.choice = null; this.ending = null;      // Nul's offer before sector 12, and how the run ended
        this.nextId = 1;
        this.sel = null; this.ghost = null;
        this.beams = []; this.rings = []; this.bolts = []; this.particles = []; this.texts = []; this.deaths = []; this.say = null;
        var core = this.plan.core;
        this.hero = { x: cx(core.c), y: cy(core.r) - 44, tx: cx(core.c), ty: cy(core.r) - 44, cool: 0, swing: 0, ang: -Math.PI / 2, power: HERO.start, moving: false, dealt: 0, kills: 0, isHero: true };
        this.streaks = []; this.banner = null;
        //  Drawing only: none of these lists is read by the simulation.
        this.motes = []; this.decals = []; this.ghosts = []; this.later = []; this.cuts = []; this.wrecks = []; this.smoke = [];
        this.press = null; this.intro = null; this.pGhost = null; this.eDelta = null; this.lDelta = null;
        this.ePop = -9; this.eDeny = -9; this.pDeny = -9; this.lHit = -9; this.coreHit = -9; this.portalAt = -9; this.selAt = -9; this.ghostAt = -9;
        this.seenE = null; this.lastE = null; this.lastL = null; this.seenS = 0;
        this.sayQ = []; this.leakN = 0; this.nulSaid = -9; this.nulAt = -9; this.secSaid = 0;      // Nul's voice and entrance (drawing only)
        this.gate = null;
        this.endFor = 0; this.reported = -1;
        this.guide = null;
    };

    Game.prototype.clock = function () {
        var s = Math.floor(this.battle), m = Math.floor(s / 60);
        return m + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
    };

    Game.prototype.startRun = function () {
        this.resetRun();
        if (D) { D.onRunStart(); }
        this.log('run', { level: this.level });
        this.state = 'play';
        if (this.metBefore || this.runsHere > 0) { this.say = { line: tr('nAgain'), life: 3.6, color: MAGENTA, keep: true }; }
        this.runsHere = (this.runsHere || 0) + 1;
        var guided = false;
        try { guided = window.localStorage.getItem('nb.guided') === '1'; } catch (err) { /* no storage */ }
        if (!guided) { this.guide = { step: 'cell', cell: this.bestCell() }; }
        this.announce();
    };
    //  The first time, three short cards tell who you are, who Nul is and what is at stake.
    Game.prototype.begin = function () {
        var seen = false;
        try { seen = window.localStorage.getItem('nb.story') === '1'; } catch (err) { /* no storage */ }
        this.metBefore = seen;
        if (seen) { this.startRun(); } else { this.state = 'story'; this.page = 1; this.announce(); }
    };
    Game.prototype.storySeen = function () { try { window.localStorage.setItem('nb.story', '1'); } catch (err) { /* no storage */ } };
    Game.prototype.restart = function () { if (this.state === 'over') { this.startRun(); } };

    //  The free cell that covers the most path with a Pulse tower: where the guide points first.
    Game.prototype.bestCell = function () {
        var best = null, bestN = -1, R2 = TOWERS.pulse.range * TOWERS.pulse.range;
        for (var r = 1; r < 7; r++) {
            for (var c = 0; c < COLS; c++) {
                if (this.plan.cells[c + ',' + r]) { continue; }
                var n = 0;
                for (var k in this.plan.cells) {
                    var p = k.split(','), dx = cx(+p[0]) - cx(c), dy = cy(+p[1]) - cy(r);
                    if (dx * dx + dy * dy <= R2) { n++; }
                }
                if (n > bestN) { bestN = n; best = { c: c, r: r }; }
            }
        }
        return best;
    };

    // ---------------------------------------------------------------- player actions (recorded for the replay)

    Game.prototype.act = function (a) {
        if (this.state !== 'play' || (this.paused && a.a !== 'x')) { return false; }
        if (this.inputs.length < 20000) { this.inputs.push([this.tick, a.a, a.u || 0, a.c == null ? -1 : a.c, a.r == null ? -1 : a.r]); }
        return this.apply(a);
    };
    Game.prototype.apply = function (a) {
        if (a.a === 'b') { return this.build(a.u, a.c, a.r); }
        if (a.a === 'u') { return this.upgrade(a.c, a.r); }
        if (a.a === 's') { return this.sell(a.c, a.r); }
        if (a.a === 'n') { return this.callWave(); }
        if (a.a === 'h') { return this.heroTo(a.c, a.r); }
        if (a.a === 'q') { return this.nova(); }
        if (a.a === 'p') { return this.push(); }
        if (a.a === 'g') { return this.detour(); }
        if (a.a === 'm') { var tm = this.grid[a.c + ',' + a.r]; if (!tm) { return false; } tm.mode = (tm.mode + 1) % MODES.length; tm.aimAt = this.time; this.texts.push({ x: tm.x, y: tm.y - 26, text: '◎ ' + tr(MODES[tm.mode]), life: 0.9, max: 0.9, color: TOWERS[tm.kind].color, small: true }); return true; }
        if (a.a === 'o') { if (!this.offer) { return false; } if (a.u === 'yes') { this.accept(); } else { this.refuse(); } return true; }
        if (a.a === 'x') { this.log('surrender'); this.finish(false); return true; }
        return false;
    };
    //  Replays a recorded game with no screen (server verifier and tests).
    Game.prototype.replay = function (level, inputs, maxSteps) {
        this.frame = function () {}; this.draw = function () {};
        this.setLevel(level); this.startRun(); this.guide = null;
        var i = 0, n = 0, lim = maxSteps || 120 * 3600;
        while (this.state !== 'over' && n < lim) {
            while (i < inputs.length && inputs[i][0] <= this.tick) {
                var q = inputs[i++];
                if (this.state === 'play') { this.apply({ a: q[1], u: q[2] || null, c: q[3], r: q[4] }); }
            }
            this.update(STEP); n++;
        }
        return { state: this.state, won: !!this.won, ending: this.ending, score: this.score, battle_s: Math.round(this.battle), tick: this.tick, wave: this.waveNo, lives: this.lives };
    };

    Game.prototype.heroTo = function (x, y) {
        var h = this.hero;
        h.tx = x < 10 ? 10 : (x > W - 10 ? W - 10 : x); h.ty = y < GY + 6 ? GY + 6 : (y > FIELD_B - 10 ? FIELD_B - 10 : y);
        return true;
    };
    Game.prototype.nova = function () {
        var h = this.hero;
        if (h.power < HERO.cost.nova) { return false; }
        this.cast('nova'); h.power -= HERO.cost.nova;
        var R2 = HERO.novaR * HERO.novaR, dmg = HERO.novaDmg * (1 + HERO.grow * 2 * Math.max(0, this.waveNo - 1)), hitN = 0;
        for (var i = 0; i < this.enemies.length; i++) {
            var e = this.enemies[i], dx = e.x - h.x, dy = e.y - h.y;
            if (e.dead || dx * dx + dy * dy > R2) { continue; }
            var big = e.kind === 'boss' || e.kind === 'nul';
            e.slow = HERO.stun * (big ? 0.5 : 1); e.slowF = big ? 0.4 : 0.05;
            e.stunAt = this.time; this.hurt(e, dmg, true, h); hitN += 1;
            this.streaks.push({ x0: h.x, y0: h.y, x1: e.x, y1: e.y, life: 0.3, max: 0.3, color: CYAN });
        }
        this.banner = { line: hitN ? tr('xNova', { d: Math.round(dmg), n: hitN }) : tr('xNone'), life: 2, color: CYAN };
        this.rings.push({ x: h.x, y: h.y, r0: 10, r1: HERO.novaR, life: 0.5, max: 0.5, color: CYAN, fill: true });
        this.rings.push({ x: h.x, y: h.y, r0: 4, r1: HERO.novaR * 0.6, life: 0.35, max: 0.35, color: '#ffffff' });
        this.burst(h.x, h.y, CYAN, 30); this.impact(4, 0.25, CYAN, [30]);
        this.sound.tone(200, 0.4, 'sawtooth', 0.08, 900);
        this.log('nova');
        return true;
    };
    //  Push: Iris throws the enemies around her three cells back along the path (bosses only one).
    Game.prototype.push = function () {
        var h = this.hero;
        if (h.power < HERO.cost.push) { return false; }
        this.cast('push'); h.power -= HERO.cost.push;
        var R2 = HERO.pushR * HERO.pushR, pushed = 0;
        for (var i = 0; i < this.enemies.length; i++) {
            var e = this.enemies[i], dx = e.x - h.x, dy = e.y - h.y;
            if (e.dead || dx * dx + dy * dy > R2) { continue; }
            var big = e.kind === 'boss' || e.kind === 'nul';
            e.d -= big ? HERO.pushBack / 3 : HERO.pushBack; if (e.d < 0) { e.d = 0; }
            var ox = e.x, oy = e.y;
            e.seg = 0; e.slow = 0.5; e.slowF = 0.2; e.hitT = 0.12;
            this.place(e); pushed += 1; e.slAt = this.time; e.sx = ox; e.sy = oy; this.confuse(e);
            this.streaks.push({ x0: ox, y0: oy, x1: e.x, y1: e.y, life: 0.5, max: 0.5, color: GOLD, arrow: true });
            if (this.texts.length < 40) { this.texts.push({ x: e.x, y: e.y - e.r - 6, text: tr('back', { n: big ? 1 : 3 }), life: 0.8, max: 0.8, color: GOLD, small: true }); }
        }
        this.rings.push({ x: h.x, y: h.y, r0: 8, r1: HERO.pushR, life: 0.35, max: 0.35, color: GOLD, fill: true });
        for (var wl = 0; wl < 10; wl++) { var wa = wl * Math.PI / 5; this.streaks.push({ x0: h.x + Math.cos(wa) * 14, y0: h.y + Math.sin(wa) * 14, x1: h.x + Math.cos(wa) * HERO.pushR, y1: h.y + Math.sin(wa) * HERO.pushR, life: 0.3, max: 0.3, color: GOLD, fly: true }); }
        this.impact(2, 0.15, null, [20]);
        this.banner = { line: pushed ? tr('xPush', { n: pushed }) : tr('xNone'), life: 2, color: GOLD };
        this.sound.tone(500, 0.2, 'square', 0.06, 120);
        this.log('push');
        return true;
    };
    //  The nearest point of the path to (x, y): how far along it is, and how far away.
    Game.prototype.onPath = function (x, y) {
        var way = this.plan.way, acc = this.plan.acc, best = null;
        for (var i = 0; i < way.length - 1; i++) {
            var a = way[i], b = way[i + 1];
            var px = Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), x)), py = Math.max(Math.min(a.y, b.y), Math.min(Math.max(a.y, b.y), y));
            var dist = Math.sqrt((px - x) * (px - x) + (py - y) * (py - y));
            if (!best || dist < best.dist) { best = { dist: dist, x: px, y: py, d: acc[i] + Math.abs(px - a.x) + Math.abs(py - a.y) }; }
        }
        return best;
    };
    //  Detour: where Iris stands on the path, a gate sends each enemy that crosses it six cells back, for five seconds.
    //  Every enemy takes the detour once; bosses walk through it.
    Game.prototype.detour = function () {
        var h = this.hero, pr = this.onPath(h.x, h.y);
        if (h.power < HERO.cost.gate || !pr || pr.dist > 26 || pr.d < 40) { return false; }
        this.cast('gate'); h.power -= HERO.cost.gate; this.burst(pr.x, pr.y, GREEN, 14);
        var out = { d: Math.max(0, pr.d - HERO.gateBack), seg: 0 };
        this.place(out);
        this.gate = { id: this.nextId++, d: pr.d, back: out.d, x: pr.x, y: pr.y, bx: out.x, by: out.y, life: HERO.gateFor };
        this.rings.push({ x: pr.x, y: pr.y, r0: 6, r1: 34, life: 0.4, max: 0.4, color: GREEN });
        this.streaks.push({ x0: pr.x, y0: pr.y, x1: out.x, y1: out.y, life: 0.8, max: 0.8, color: GREEN, arrow: true });
        this.banner = { line: tr('xGate'), life: 2.2, color: GREEN };
        this.sound.tone(300, 0.3, 'sine', 0.07, 900);
        this.log('gate');
        return true;
    };
    Game.prototype.heroTick = function (dt) {
        var h = this.hero, dx = h.tx - h.x, dy = h.ty - h.y, dist = Math.sqrt(dx * dx + dy * dy), move = HERO.speed * dt;
        h.moving = dist > 0.5;
        if (h.moving) {          // afterimages while she runs, dust where she stops (drawing only)
            h.gh = (h.gh || 0) + dt;
            if (h.gh > 0.045 && this.ghosts.length < 10) { h.gh = 0; this.ghosts.push({ x: h.x, y: h.y, life: 0.22, max: 0.22 }); }
            if (dist <= move) { this.rings.push({ x: h.tx, y: h.ty + 8, r0: 3, r1: 16, life: 0.25, max: 0.25, color: CYAN }); }
        }
        if (dist <= move) { h.x = h.tx; h.y = h.ty; } else { h.x += dx / dist * move; h.y += dy / dist * move; }
        if (h.power < HERO.max) { h.power += HERO.regen * dt; if (h.power > HERO.max) { h.power = HERO.max; } }
        if (this.gate && (this.gate.life -= dt) <= 0) { this.gate = null; }
        if (h.swing > 0) { h.swing -= dt; }
        h.cool -= dt;
        if (h.cool <= 0) {
            var t = this.target(h, HERO.range);
            if (t) {
                h.ang = Math.atan2(t.y - h.y, t.x - h.x); h.swing = 0.16; h.cool = HERO.rate;
                this.hurt(t, HERO.dmg * (1 + HERO.grow * Math.max(0, this.waveNo - 1)), false, h);
                this.sound.tone(880, 0.05, 'triangle', 0.03, 1500, 'slash');
            } else { h.cool = 0.05; }
        }
    };

    Game.prototype.free = function (c, r) {
        return c >= 0 && c < COLS && r >= 0 && r < ROWS && !this.plan.cells[c + ',' + r] && !this.grid[c + ',' + r];
    };
    Game.prototype.build = function (kind, c, r) {
        var T = TOWERS[kind];
        if (!T || !this.free(c, r) || this.energy < T.cost) { return false; }
        this.energy -= T.cost;
        var tw = { id: this.nextId++, kind: kind, c: c, r: r, x: cx(c), y: cy(r), lvl: 1, cool: 0.2, spent: T.cost, ang: Math.PI / 2, recoil: 0, flash: 0, born: 0, bornAt: this.time, mode: 0, dealt: 0, kills: 0 };
        this.towers.push(tw); this.grid[c + ',' + r] = tw;
        this.stats.built += 1;
        this.log('build', { kind: kind });
        this.rings.push({ x: tw.x, y: tw.y, r0: 4, r1: 30, life: 0.35, max: 0.35, color: T.color });
        this.mote(HUD_E.x, HUD_E.y, tw.x, tw.y, GOLD, 4); this.burst(tw.x, tw.y, T.color, 10);
        this.sound.tone(520, 0.08, 'square', 0.05, 780);
        return true;
    };
    Game.prototype.upCost = function (tw) { return Math.round(TOWERS[tw.kind].cost * 0.9 * tw.lvl); };
    Game.prototype.upgrade = function (c, r) {
        var tw = this.grid[c + ',' + r];
        if (!tw || tw.lvl >= MAX_LVL) { return false; }
        var cost = this.upCost(tw);
        if (this.energy < cost) { return false; }
        this.energy -= cost; tw.spent += cost; tw.lvl += 1; tw.born = 0.35;
        this.stats.upgrades += 1;
        this.log('upgrade', { kind: tw.kind, lvl: tw.lvl });
        this.rings.push({ x: tw.x, y: tw.y, r0: 6, r1: 36, life: 0.4, max: 0.4, color: GOLD });
        tw.upAt = this.time; this.rise(tw.x, tw.y + 8, GOLD, 12); this.mote(HUD_E.x, HUD_E.y, tw.x, tw.y, GOLD, 3);
        this.texts.push({ x: tw.x, y: tw.y - 26, text: tr('lvl', { n: tw.lvl }) + ' ★', life: 1, max: 1, color: GOLD });
        this.sound.tone(660, 0.1, 'triangle', 0.07, 1100);
        return true;
    };
    Game.prototype.sell = function (c, r) {
        var tw = this.grid[c + ',' + r];
        if (!tw) { return false; }
        var back = Math.floor(tw.spent * SELL);
        this.energy += back;
        delete this.grid[c + ',' + r];
        this.towers.splice(this.towers.indexOf(tw), 1);
        this.texts.push({ x: tw.x, y: tw.y - 10, text: '+' + back, life: 0.9, max: 0.9, color: GOLD });
        this.burst(tw.x, tw.y, TOWERS[tw.kind].color, 14);
        this.wrecks.push({ kind: tw.kind, x: tw.x, y: tw.y, lvl: tw.lvl, ang: tw.ang, life: 0.35, max: 0.35 }); this.mote(tw.x, tw.y, HUD_E.x, HUD_E.y, GOLD, 6);
        this.sound.tone(400, 0.12, 'triangle', 0.05, 200);
        return true;
    };
    Game.prototype.callBonus = function () { return this.waveNo > 0 && this.count > 0 ? Math.floor(this.count) * 2 : 0; };
    Game.prototype.callWave = function () {
        if (this.wave || this.waveNo >= TOTAL_WAVES) { return false; }
        var bonus = this.callBonus();
        if (bonus > 0) { this.energy += bonus; this.score += bonus * 5; this.texts.push({ x: W / 2, y: FIELD_B - 30, text: '+' + bonus + ' ⚡', life: 1, max: 1, color: GOLD }); this.mote(58, FIELD_B + 81, HUD_E.x, HUD_E.y, GOLD, 5); }
        this.startWave();
        return true;
    };
    Game.prototype.startWave = function () {
        if (this.offer) { this.refuse(); }
        this.waveNo += 1; this.count = 0;
        var w = this.plan.waves[this.waveNo - 1];
        this.wave = { t: 0, i: 0, list: w.list, boss: w.boss };
        this.log('wave', { n: this.waveNo, boss: w.boss });
        this.portalAt = this.time;
        var what = w.boss ? (this.waveNo >= TOTAL_WAVES ? tr('nulIn') : (TEXT.es['boss' + this.waveNo] ? tr('boss' + this.waveNo) : tr('bossIn'))) : tr('foes', { n: w.list.length });
        this.intro = { line: tr('sector', { n: this.waveNo }), sub: tr('subOf', { s: tr('sec' + this.waveNo), t: what }), boss: !!w.boss, life: 1.9, max: 1.9 };
        if (w.boss) { this.impact(3, 0.3, MAGENTA, [30, 20, 30]); }
        if (w.boss) { this.say = { line: tr('b' + this.waveNo), life: 4.5, color: MAGENTA }; this.sound.tone(110, 0.7, 'sawtooth', 0.08, 55); }
        else { this.sound.tone(330, 0.12, 'square', 0.05, 440); }
        if (this.waveNo === 1) { this.say = { line: tr('v1'), life: 3.5, color: CYAN }; }
        if (w.boss) { this.say.keep = true; }
        if (w.boss && this.waveNo >= TOTAL_WAVES) { this.say = { line: tr('b12b'), life: 3.5, color: MAGENTA, keep: true }; this.sayQ = []; }
        if (this.waveNo >= READ_FROM) { this.readYou(); }
        if (this.guide && this.guide.step === 'wave') { this.guide = { step: 'hero', t: 7 }; }
    };
    //  Before sector 12 Nul offers to erase Iris's loneliness. Accept: he leaves, and so does what she fought for (the rest ending).
    //  Refuse (or let the time run out, or call the wave): the last sector, as always.
    Game.prototype.openOffer = function () {
        this.offer = { t: 0 }; this.log('offer');
        this.say = { line: tr('b12'), life: OFFER_FOR, color: MAGENTA, keep: true }; this.sayQ = [];
        this.sound.tone(784, 0.5, 'sine', 0.04); this.sound.tone(523, 0.9, 'sine', 0.035);
    };
    Game.prototype.refuse = function () {
        this.offer = null; this.choice = 'no'; this.log('choice', { v: 'no' });
        this.say = { line: tr('v12'), life: 3.2, color: CYAN, keep: true };
        this.rings.push({ x: this.hero.x, y: this.hero.y, r0: 8, r1: 120, life: 0.6, max: 0.6, color: CYAN });
        this.sound.tone(440, 0.15, 'square', 0.05, 660);
    };
    Game.prototype.accept = function () {
        this.offer = null; this.choice = 'yes'; this.log('choice', { v: 'yes' });
        this.won = false; this.ending = 'rest'; this.stats.crystals = this.waveNo;
        this.score += this.lives * 20; this.score = Math.round(this.score * LEVELS[this.level].mult);
        this.log('rest', { wave: this.waveNo, level: this.level });
        this.texts.push({ x: W / 2, y: (TOP + FIELD_B) / 2, text: tr('rest'), life: 4.6, max: 4.6, big: true, color: '#c9b8ff' });
        this.say = { line: tr('nRest'), life: 2.4, color: MAGENTA, keep: true }; this.sayQ = [{ line: tr('vRest'), life: 2.4, color: CYAN, keep: true }];
        this.restAt = this.time; this.count = 0;
        [523, 440, 349].forEach(function (f, i) { var s = this; setTimeout(function () { s.sound.tone(f, 0.5, 'sine', 0.05); }, i * 260); }, this);
        this.state = 'ending'; this.endFor = 4.8; this.sel = null; this.ghost = null;
        this.announce();
    };
    //  Nul reads you: the tower kind with the most damage so far does 40 % less to this wave (ties go to the cheaper kind).
    Game.prototype.readYou = function () {
        var best = null;
        for (var i = 0; i < ORDER.length; i++) { var k = ORDER[i]; if (this.dealtBy[k] > 0 && (!best || this.dealtBy[k] > this.dealtBy[best])) { best = k; } }
        this.read = best;
        if (!best) { return; }
        this.log('read', { kind: best });
        this.banner = { line: tr('read', { t: tr(best) }), life: 3.5, color: MAGENTA };
        if (this.waveNo === READ_FROM) { this.say = { line: tr('v9'), life: 4.5, color: CYAN, keep: true }; }
    };
    //  Push and Detour break the read on whoever they move: a short "?" and the ring of the read tower falls off.
    Game.prototype.confuse = function (e) {
        if (!e.read) { return; }
        e.read = null; e.confAt = this.time;
        if (this.texts.length < 40) { this.texts.push({ x: e.x + 8, y: e.y - e.r - 14, text: '?', life: 0.8, max: 0.8, color: '#ffffff' }); }
    };
    Game.prototype.guideDone = function () {
        this.guide = null;
        try { window.localStorage.setItem('nb.guided', '1'); } catch (err) { /* no storage */ }
    };

    // ---------------------------------------------------------------- simulation

    Game.prototype.place = function (e) {
        var acc = this.plan.acc, way = this.plan.way, i = e.seg;
        while (i < acc.length - 2 && e.d > acc[i + 1]) { i++; }
        e.seg = i;
        var a = way[i], b = way[i + 1], len = acc[i + 1] - acc[i], f = len > 0 ? (e.d - acc[i]) / len : 0;
        if (f > 1) { f = 1; }
        e.x = a.x + (b.x - a.x) * f; e.y = a.y + (b.y - a.y) * f;
        e.hx = b.x === a.x ? 0 : (b.x > a.x ? 1 : -1); e.hy = b.y === a.y ? 0 : 1;
    };
    Game.prototype.spawn = function (kind) {
        var E = ENEMIES[kind], hp = Math.round(E.hp * hpMult(this.waveNo, this.level));
        var e = { id: this.nextId++, kind: kind, hp: hp, max: hp, d: 0, seg: 0, speed: E.speed, armor: E.armor, r: E.r, slow: 0, slowF: 1, hitT: 0, dead: false, x: 0, y: 0, hx: 0, hy: 1, t0: this.time, read: this.read };
        if (kind === 'nul') { this.nulEnters(); }
        this.place(e);
        this.rings.push({ x: e.x, y: GY + 4, r0: 3, r1: 16, life: 0.25, max: 0.25, color: MAGENTA });
        this.enemies.push(e);
    };
    //  Nul in person: the world loses its colour, the HUD flickers, and instead of a roar three polite, soft notes.
    Game.prototype.nulEnters = function () {
        this.nulAt = this.time;
        var s = this.sound;
        s.tone(55, 1.8, 'sine', 0.07, 41);
        [784, 659, 523].forEach(function (f, i) { setTimeout(function () { s.tone(f, 0.5, 'sine', 0.035); }, 350 + i * 260); });
    };
    Game.prototype.hurt = function (e, dmg, pierce, src) {
        if (e.dead) { return; }
        var d = pierce ? dmg : Math.max(1, dmg - e.armor);
        if (e.read && src && src.kind === e.read) { d *= READ_RES; e.shAt = this.time; }          // Nul saw this tower coming
        if (src && src.kind && this.dealtBy[src.kind] != null) { this.dealtBy[src.kind] += d < e.hp ? d : e.hp; }
        if (src) {
            src.dealt += d < e.hp ? d : e.hp; if (d >= e.hp) { src.kills += 1; }
            if ((src.isHero || src.kind === 'cannon') && this.texts.length < 40) {          // how much that hit took off
                this.texts.push({ x: e.x + (e.id % 5 - 2) * 4, y: e.y - e.r - 6, text: '-' + Math.round(d), life: 0.6, max: 0.6, color: src.isHero ? '#ffffff' : '#ffd9a8', small: true });
            }
        }
        e.hp -= d; e.hitT = 0.12;
        if (src) {          // how the hit looks depends on who landed it (drawing only)
            e.kAt = this.time; e.kA = Math.atan2(e.y - src.y, e.x - src.x);
            if (src.kind === 'arc') { e.zapAt = this.time; }
            else if (src.isHero && this.cuts.length < 24) { this.cuts.push({ x: e.x, y: e.y, a: e.kA + 0.9, r: e.r + 6, life: 0.2, max: 0.2 }); }
            else if (src.kind === 'pulse' && this.particles.length < 180) { this.burst(e.x, e.y, '#ffffff', 2); }
        }
        if (e.hp <= 0) {
            e.dead = true;
            var E = ENEMIES[e.kind];
            this.energy += E.reward; this.score += E.reward * 5; this.stats.kills += 1;
            var big = e.kind === 'boss' || e.kind === 'nul';
            this.burst(e.x, e.y, MAGENTA, big ? 50 : 6 + E.r);
            if (this.deaths.length < 60) { this.deaths.push({ kind: e.kind, x: e.x, y: e.y, r: e.r, id: e.id, life: big ? 0.9 : 0.45, max: big ? 0.9 : 0.45 }); }
            this.rings.push({ x: e.x, y: e.y, r0: E.r, r1: E.r * 2.6, life: 0.3, max: 0.3, color: MAGENTA });
            this.texts.push({ x: e.x, y: e.y - E.r, text: '+' + E.reward, life: 0.7, max: 0.7, color: GOLD, small: true });
            if (this.motes.length < 28) { this.mote(e.x, e.y, HUD_E.x, HUD_E.y, GOLD, big ? 8 : 1); }          // the reward flies to the counter
            if (e.kind === 'tank' || big) { this.scorch(e.x, e.y, E.r * 1.5); this.puff(e.x, e.y, big ? 8 : 4); }
            if (e.kind === 'runner') { this.streaks.push({ x0: e.x, y0: e.y, x1: e.x + e.hx * 24, y1: e.y + e.hy * 24, life: 0.25, max: 0.25, color: MAGENTA }); }
            if (big) { for (var bi = 1; bi <= 5; bi++) { this.later.push({ life: bi * 0.13, x: e.x + (Math.random() - 0.5) * 50, y: e.y + (Math.random() - 0.5) * 50, r: 22 + bi * 4, color: bi % 2 ? MAGENTA : GOLD }); } }
            this.sound.tone(big ? 90 : 220, big ? 0.5 : 0.07, 'sawtooth', 0.04, 60, 'kill');
            if (big) { this.impact(5, 0.35, MAGENTA, [40, 30, 40]); }
            if (e.kind === 'boss') { this.echoFreed(e); }
        }
    };
    //  The Echoes (sectors 4 and 8) are memories so big they took shape inside Nul. When one falls, it comes back. Drawing only.
    Game.prototype.echoFreed = function (e) {
        var key = 'v' + this.waveNo + 'k';
        if (this.texts.length < 40) { this.texts.push({ x: W / 2, y: TOP + 110, text: tr('memBack'), life: 2.2, max: 2.2, color: GOLD }); }
        for (var gi = 0; gi < 7; gi++) { this.rise(e.x + (Math.random() - 0.5) * 120, e.y + (Math.random() - 0.5) * 60, GOLD, 8); }
        var s = this.sound; [523, 659, 880].forEach(function (f, i) { setTimeout(function () { s.tone(f, 0.35, 'sine', 0.04); }, 300 + i * 200); });
        if (!TEXT.es[key]) { return; }
        var line = { line: tr(key), life: 3.4, color: CYAN };
        if (this.say && this.say.keep) { this.sayQ.push(line); } else { this.say = line; }
    };
    //  Who to shoot, among the enemies in range: the first (closest to the core), the last, the one with most life,
    //  or the one in the middle of the largest group (most neighbours within a cell).
    Game.prototype.target = function (tw, range, mode) {
        var best = null, bestV = 0, R2 = range * range, m = MODES[mode || 0];
        for (var i = 0; i < this.enemies.length; i++) {
            var e = this.enemies[i];
            if (e.dead) { continue; }
            var dx = e.x - tw.x, dy = e.y - tw.y;
            if (dx * dx + dy * dy > R2) { continue; }
            var v;
            if (m === 'last') { v = -e.d; }
            else if (m === 'strong') { v = e.hp; }
            else if (m === 'group') {
                v = 0;
                for (var j = 0; j < this.enemies.length; j++) { var o = this.enemies[j], ox = o.x - e.x, oy = o.y - e.y; if (!o.dead && ox * ox + oy * oy <= 1600) { v += 1; } }
                v = v * 100000 + e.d;
            } else { v = e.d; }
            if (!best || v > bestV) { best = e; bestV = v; }
        }
        return best;
    };
    Game.prototype.fire = function (tw) {
        var T = TOWERS[tw.kind], range = T.range * LVL_RANGE[tw.lvl - 1], dmg = T.dmg * LVL_DMG[tw.lvl - 1], i, e;
        if (tw.kind === 'frost') {
            var any = false, R2 = range * range, f = T.slow[tw.lvl - 1];
            for (i = 0; i < this.enemies.length; i++) {
                e = this.enemies[i];
                if (e.dead) { continue; }
                var dx = e.x - tw.x, dy = e.y - tw.y;
                if (dx * dx + dy * dy <= R2) {
                    any = true;
                    var ff = e.kind === 'boss' || e.kind === 'nul' ? 1 - (1 - f) * 0.5 : f;
                    e.slow = T.slowFor; if (ff < e.slowF || e.slowF === 1) { e.slowF = ff; }
                    this.hurt(e, dmg, false, tw);
                }
            }
            if (!any) { return false; }
            this.rings.push({ x: tw.x, y: tw.y, r0: 8, r1: range, life: 0.45, max: 0.45, color: T.color, fill: true });
            tw.shotAt = this.time; this.burst(tw.x, tw.y, '#e6f6ff', 6);
            this.sound.tone(900, 0.18, 'sine', 0.04, 300, 'frost');
            return true;
        }
        var t = this.target(tw, range, tw.mode);
        if (!t) { return false; }
        tw.ang = Math.atan2(t.y - tw.y, t.x - tw.x); tw.flash = 0.08; tw.shotAt = this.time;
        if (tw.kind === 'pulse') {
            //  The beam does not stop at the first enemy: it goes on to the end of its range and burns everything
            //  on the line (full damage to the first, 70 % to the second, half to the rest).
            var bl = Math.sqrt((t.x - tw.x) * (t.x - tw.x) + (t.y - tw.y) * (t.y - tw.y)) || 1, ux = (t.x - tw.x) / bl, uy = (t.y - tw.y) / bl, line = [];
            for (i = 0; i < this.enemies.length; i++) {
                e = this.enemies[i];
                if (e.dead) { continue; }
                var along = (e.x - tw.x) * ux + (e.y - tw.y) * uy, side = (e.x - tw.x) * uy - (e.y - tw.y) * ux;
                if (along >= 0 && along <= range && side <= e.r + 4 && side >= -e.r - 4) { line.push({ e: e, t: along }); }
            }
            line.sort(function (a, b) { return a.t - b.t || a.e.id - b.e.id; });
            for (i = 0; i < line.length; i++) { this.hurt(line[i].e, dmg * (i === 0 ? 1 : (i === 1 ? 0.7 : 0.5)), false, tw); }
            this.beams.push({ x0: tw.x, y0: tw.y, x1: tw.x + ux * range, y1: tw.y + uy * range, life: 0.11, max: 0.11, color: T.color, w: 2 + tw.lvl + Math.min(3, line.length) });
            this.sound.tone(1200, 0.04, 'square', 0.015, 800, 'pulse');
        } else if (tw.kind === 'cannon') {
            tw.recoil = 1; this.puff(tw.x + Math.cos(tw.ang) * 20, tw.y + Math.sin(tw.ang) * 20, 2);
            this.shells.push({ x: tw.x, y: tw.y, tx: t.x, ty: t.y, dmg: dmg, splash: T.splash + (tw.lvl - 1) * 5, spd: 280, src: tw, hit: [] });
            this.sound.tone(140, 0.16, 'sawtooth', 0.06, 50, 'cannon');
        } else {
            var hit = [t], cur = t, pts = [{ x: tw.x, y: tw.y }, { x: t.x, y: t.y }], d = dmg, J2 = T.jumpR * T.jumpR;
            this.hurt(t, d, false, tw);
            for (var j = 0; j < T.jumps + tw.lvl - 1; j++) {
                var nx = null, nd = J2;
                for (i = 0; i < this.enemies.length; i++) {
                    e = this.enemies[i];
                    if (e.dead || hit.indexOf(e) >= 0) { continue; }
                    var ex = e.x - cur.x, ey = e.y - cur.y, dd = ex * ex + ey * ey;
                    if (dd <= nd) { nd = dd; nx = e; }
                }
                if (!nx) { break; }
                d *= T.falloff; hit.push(nx); pts.push({ x: nx.x, y: nx.y }); cur = nx;
                this.hurt(nx, d, false, tw);
            }
            this.bolts.push({ pts: pts, life: 0.16, max: 0.16, color: T.color });
            this.sound.tone(1600, 0.09, 'sawtooth', 0.025, 400, 'arc');
        }
        return true;
    };

    Game.prototype.update = function (dt) {
        this.time += dt;
        if (this.state === 'ending') {
            this.endFor -= dt; this.updateEffects(dt);
            if (this.endFor <= 0) { this.gameOver(); }
            return;
        }
        if (this.state !== 'play') { this.updateEffects(dt); return; }
        this.tick += 1; this.battle += dt;
        var i, e;
        //  Waves: spawn from the list; when the field is empty the wave is cleared and the next one counts down.
        if (this.wave) {
            var wv = this.wave;
            while (wv.i < wv.list.length && wv.list[wv.i].t <= wv.t) { this.spawn(wv.list[wv.i++].kind); }
            wv.t += dt;
            if (wv.i >= wv.list.length && this.enemies.length === 0) {
                var bonus = 20 + this.waveNo * 2;
                this.energy += bonus; this.score += 50 * this.waveNo; this.stats.crystals = this.waveNo;
                this.texts.push({ x: W / 2, y: TOP + 80, text: tr('clear', { n: this.waveNo, b: bonus }), life: 1.6, max: 1.6, color: GREEN });
                var wc = this.plan.core; this.rings.push({ x: cx(wc.c), y: cy(wc.r), r0: 12, r1: 560, life: 0.9, max: 0.9, color: GREEN }); this.mote(W / 2, TOP + 80, HUD_E.x, HUD_E.y, GREEN, 6);
                this.log('clear', { n: this.waveNo });
                this.wave = null;
                if (this.waveNo >= TOTAL_WAVES) { this.finish(true); return; }
                this.count = BREAK;
                if (this.waveNo === TOTAL_WAVES - 1) { this.openOffer(); }
            }
        } else if (this.offer) {          // the countdown waits while Iris thinks; after OFFER_FOR seconds she refuses
            this.offer.t += dt;
            if (this.offer.t >= OFFER_FOR) { this.refuse(); }
        } else if (this.count > 0) {
            this.count -= dt;
            if (this.count <= 0) { this.startWave(); }
        }
        //  Enemies walk the path; one that reaches the core costs lives.
        for (i = 0; i < this.enemies.length; i++) {
            e = this.enemies[i];
            if (e.slow > 0) { e.slow -= dt; if (e.slow <= 0) { e.slowF = 1; } }
            if (e.hitT > 0) { e.hitT -= dt; }
            var d0 = e.d, gt = this.gate;
            e.d += e.speed * (e.slow > 0 ? e.slowF : 1) * dt;
            if (gt && e.gate !== gt.id && d0 < gt.d && e.d >= gt.d && e.kind !== 'boss' && e.kind !== 'nul') {
                e.gate = gt.id; e.d = gt.back; e.seg = 0;
                this.streaks.push({ x0: gt.x, y0: gt.y, x1: gt.bx, y1: gt.by, life: 0.35, max: 0.35, color: GREEN, arrow: true });
                if (this.texts.length < 40) { this.texts.push({ x: gt.bx, y: gt.by - 14, text: '↺', life: 0.6, max: 0.6, color: GREEN, small: true }); }
                e.warpAt = this.time; this.confuse(e);
                this.rings.push({ x: gt.x, y: gt.y, r0: 20, r1: 3, life: 0.25, max: 0.25, color: GREEN });
                this.rings.push({ x: gt.bx, y: gt.by, r0: 3, r1: 20, life: 0.3, max: 0.3, color: GREEN, fill: true });
            }
            if (e.d >= this.plan.length) {
                e.dead = true;
                var cost = ENEMIES[e.kind].lives;
                this.lives -= cost; this.stats.lost += cost;
                this.log('leak', { kind: e.kind, lives: this.lives });
                this.texts.push({ x: e.x, y: FIELD_B - 60, text: tr('leak', { n: cost }) + ' ♥', life: 1, max: 1, color: MAGENTA });
                this.impact(4, 0.25, MAGENTA, [50]);
                var kc = this.plan.core; this.coreHit = this.time; this.lHit = this.time; this.burst(cx(kc.c), cy(kc.r), MAGENTA, 14);
                this.streaks.push({ x0: e.x, y0: e.y - 30, x1: cx(kc.c), y1: cy(kc.r), life: 0.3, max: 0.3, color: MAGENTA });
                this.rings.push({ x: cx(kc.c), y: cy(kc.r), r0: 10, r1: 46, life: 0.4, max: 0.4, color: MAGENTA, fill: true });
                this.sound.tone(180, 0.25, 'sawtooth', 0.07, 70);
                if (this.lives > 0 && this.time - this.nulSaid > 6 && !(this.say && this.say.keep)) {          // every loss, a calm word from Nul
                    var sl = SECTOR_LINE[this.waveNo - 1], nk;
                    if (sl && this.secSaid !== this.waveNo) { nk = 'n' + sl; this.secSaid = this.waveNo; } else { nk = 'n' + (this.leakN % 10 + 1); this.leakN += 1; }
                    this.say = { line: tr(nk), life: 3.6, color: MAGENTA }; this.nulSaid = this.time;
                }
                if (this.lives <= 0) { this.lives = 0; this.finish(false); return; }
            } else { this.place(e); }
        }
        this.heroTick(dt);
        //  Towers.
        for (i = 0; i < this.towers.length; i++) {
            var tw = this.towers[i];
            if (tw.recoil > 0) { tw.recoil -= dt * 4; }
            if (tw.flash > 0) { tw.flash -= dt; }
            if (tw.born > 0) { tw.born -= dt; }
            tw.cool -= dt;
            if (tw.cool <= 0) { tw.cool = this.fire(tw) ? TOWERS[tw.kind].rate : 0.05; }
        }
        //  Cannon shells fly to where the target was and burst.
        for (i = this.shells.length - 1; i >= 0; i--) {
            var s = this.shells[i], dx = s.tx - s.x, dy = s.ty - s.y, dist = Math.sqrt(dx * dx + dy * dy), move = s.spd * dt;
            for (var k = 0; k < this.enemies.length; k++) {          // on its way the ball hits each enemy once, for half
                e = this.enemies[k];
                if (e.dead || s.hit.indexOf(e.id) >= 0) { continue; }
                var fx = e.x - s.x, fy = e.y - s.y;
                if (fx * fx + fy * fy <= (e.r + 5) * (e.r + 5)) { s.hit.push(e.id); this.hurt(e, s.dmg * 0.5, true, s.src); }
            }
            if (dist <= move) {
                for (var j = 0; j < this.enemies.length; j++) {
                    e = this.enemies[j];
                    if (e.dead) { continue; }
                    var ex = e.x - s.tx, ey = e.y - s.ty, dd = Math.sqrt(ex * ex + ey * ey);
                    if (dd <= s.splash + e.r) { this.hurt(e, s.dmg * (dd < s.splash * 0.5 ? 1 : 0.6), true, s.src); }
                }
                this.boom(s.tx, s.ty, s.splash, '#ff9c3c'); this.scorch(s.tx, s.ty, s.splash * 0.55); this.puff(s.tx, s.ty, 3);
                this.shells.splice(i, 1);
            } else { s.x += dx / dist * move; s.y += dy / dist * move; }
        }
        for (i = this.enemies.length - 1; i >= 0; i--) { if (this.enemies[i].dead) { this.enemies.splice(i, 1); } }
        this.updateEffects(dt);
        if (window.PortalSDK && window.PortalSDK.reportScore && this.score !== this.reported) { this.reported = this.score; window.PortalSDK.reportScore(this.score); }
    };

    Game.prototype.finish = function (won) {
        this.won = won; this.stats.crystals = won ? TOTAL_WAVES : Math.max(0, this.waveNo - 1);
        if (won) { this.score += 1000 + this.lives * 40; }
        this.score = Math.round(this.score * LEVELS[this.level].mult);
        this.log(won ? 'win' : 'lose', { wave: this.waveNo, level: this.level });
        this.texts.push({ x: W / 2, y: (TOP + FIELD_B) / 2, text: tr(won ? 'win' : 'lose'), life: 2.8, max: 2.8, big: true, color: won ? GREEN : MAGENTA });
        this.say = { line: tr(won ? 'nWin' : 'nLose'), life: 2.8, color: MAGENTA, keep: true }; this.sayQ = [];
        this.ending = won ? 'win' : 'lose';
        if (won) { this.say.life = 2.2; this.sayQ = [{ line: tr('vWin'), life: 2.2, color: CYAN, keep: true }]; this.endFor = 4.4; }
        this.impact(6, 0.4, won ? GREEN : MAGENTA, [60, 40, 60]);
        var core = this.plan.core;
        this.burst(cx(core.c), cy(core.r), won ? GREEN : MAGENTA, 60);
        if (won) { for (var fw = 0; fw < 9; fw++) { this.later.push({ life: 0.15 + fw * 0.2, x: 40 + Math.random() * (W - 80), y: GY + 60 + Math.random() * 300, r: 30 + Math.random() * 20, color: [GREEN, CYAN, GOLD][fw % 3] }); } }
        else {
            this.coreHit = this.time; this.deaths.push({ kind: 'boss', x: cx(core.c), y: cy(core.r), r: 17, id: 1, life: 1.2, max: 1.2 }); this.scorch(cx(core.c), cy(core.r), 30);
            for (var lf = 1; lf < 5; lf++) { this.later.push({ life: lf * 0.22, x: cx(core.c) + (Math.random() - 0.5) * 70, y: cy(core.r) + (Math.random() - 0.5) * 50, r: 26, color: MAGENTA }); }
        }
        if (won) { [523, 659, 784, 1047].forEach(function (f, i) { var s = this; setTimeout(function () { s.sound.tone(f, 0.18, 'square', 0.07); }, i * 120); }, this); }
        else { this.sound.tone(300, 0.6, 'sawtooth', 0.08, 60); }
        this.state = 'ending'; this.endFor = won ? 4.4 : 2.8; this.sel = null; this.ghost = null;
        this.announce();
    };
    Game.prototype.gameOver = function () {
        this.state = 'over';
        this.log('over', { won: this.won });
        this.announce();
        var share = null, last = null;
        if (D) {
            D.onGameOver(this); share = D.shareMessage(); last = D.lastResult();
            this.best = D.todayProgress().best; this.streak = D.currentStreak();
        }
        if (window.NeonSaga) { window.NeonSaga.gameOver(this.ending); }          // the saga's last chapter: Iris's last word and the link to the whole saga
        if (window.PortalSDK && window.PortalSDK.gameOver) {
            var args = [this.score, { level: this.won ? 1 : 0, share: share, outcome: last && last.outcome, headline: last && last.headline, joke: last && last.joke }];
            setTimeout(function () { window.PortalSDK.gameOver.apply(window.PortalSDK, args); }, window.NeonFx ? window.NeonFx.portalDelay() : 0);
        }
    };

    // ---------------------------------------------------------------- pause and input

    Game.prototype.announce = function () {
        try { document.body.setAttribute('data-state', this.paused ? 'paused' : this.state); } catch (err) { /* no page */ }
    };
    Game.prototype.pause = function () {
        if (this.paused || this.state !== 'play') { return false; }
        this.paused = true; this.log('pause'); this.announce(); return true;
    };
    Game.prototype.resume = function () {
        if (!this.paused) { return false; }
        this.paused = false; this.last = null; this.log('resume'); this.announce(); return true;
    };
    Game.prototype.requestPause = function (paused) {
        var sdk = window.PortalSDK;
        if (sdk && sdk.pause && sdk.resume) { if (paused) { sdk.pause(); } else { sdk.resume(); } }
        return paused ? this.pause() : this.resume();
    };
    Game.prototype.toggleSound = function () {
        this.sound.toggle();
        if (this.onSound) { this.onSound(); }
    };
    function overlayShown() { var o = document.getElementById('gameover'); return !!(o && !o.hidden); }
    function inside(b, x, y) { return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h; }

    Game.prototype.offerButtons = function () {
        var y = (TOP + FIELD_B) / 2 + 20;
        return [{ id: 'yes', x: 46, y: y, w: 140, h: 46 }, { id: 'no', x: W - 186, y: y, w: 140, h: 46 }];
    };
    Game.prototype.drawOffer = function (ctx) {
        if (!this.offer || this.state !== 'play' || this.paused) { return; }
        var y0 = (TOP + FIELD_B) / 2 - 40, k = Math.min(1, this.offer.t / 0.6);
        ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#06081a'; ctx.fillRect(0, y0 - 40, W, 170); ctx.globalAlpha = k;
        text(ctx, tr('oAsk'), W / 2, y0, 18, '#ffffff', 'center', true);
        var bs = this.offerButtons(), pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
        for (var i = 0; i < bs.length; i++) {
            var b = bs[i], col = b.id === 'yes' ? MAGENTA : CYAN;
            roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fillStyle = b.id === 'no' ? 'rgba(0,240,255,' + (0.14 + 0.08 * pulse) + ')' : 'rgba(255,0,200,0.10)'; ctx.fill();
            ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
            text(ctx, tr(b.id === 'yes' ? 'oYes' : 'oNo'), b.x + b.w / 2, b.y + b.h / 2, 17, col, 'center', true);
        }
        text(ctx, tr('oHint', { s: Math.max(0, Math.ceil(OFFER_FOR - this.offer.t)) }), W / 2, bs[0].y + 70, 11.5, '#b0b0c0');
        ctx.globalAlpha = 1;
    };
    Game.prototype.levelButtons = function () {
        return LEVEL_KEYS.map(function (k, i) { return { key: k, x: 40 + i * 110, y: 420, w: 100, h: 40 }; });
    };
    //  The bottom bar: four towers (or Upgrade / Sell for the selected tower), then the wave button and the speed.
    Game.prototype.barButtons = function () {
        var out = [], self = this, y = FIELD_B + 6;
        if (this.sel) {
            out.push({ id: 'up', x: 6, y: y, w: 126, h: 52 }, { id: 'aim', x: 137, y: y, w: 126, h: 52 }, { id: 'sell', x: 268, y: y, w: 126, h: 52 });
        } else {
            ORDER.forEach(function (k, i) { out.push({ id: 'kind', kind: k, x: 6 + i * 98, y: y, w: 92, h: 52, on: self.kind === k }); });
        }
        out.push({ id: 'wave', x: 6, y: y + 58, w: 104, h: 34 }, { id: 'push', x: 116, y: y + 58, w: 66, h: 34 }, { id: 'nova', x: 186, y: y + 58, w: 66, h: 34 },
                 { id: 'gate', x: 256, y: y + 58, w: 66, h: 34 }, { id: 'speed', x: 328, y: y + 58, w: 66, h: 34 });
        return out;
    };
    Game.prototype.setKind = function (k) {
        this.kind = k; this.sel = null;
    };
    Game.prototype.tryBuild = function () {
        var g = this.ghost;
        if (!g) { return; }
        if (this.energy < TOWERS[this.kind].cost) { this.deny(cx(g.c), cy(g.r)); return; }
        if (this.act({ a: 'b', u: this.kind, c: g.c, r: g.r })) {
            this.ghost = null;
            if (this.guide && (this.guide.step === 'cell' || this.guide.step === 'confirm')) { this.guide.step = 'wave'; }
        }
    };
    Game.prototype.deny = function (x, y) {
        this.texts.push({ x: x, y: y - 24, text: tr('noEnergy'), life: 0.9, max: 0.9, color: MAGENTA, small: true });
        this.eDeny = this.time; if (this.press) { this.press.bad = true; }
        this.sound.tone(160, 0.1, 'square', 0.05, 110);
    };
    Game.prototype.tap = function (x, y) {
        this.sound.unlock();
        if (window.NeonStage && window.NeonStage.unlock) { window.NeonStage.unlock(); }
        if (this.state === 'title') {
            var lb = this.levelButtons();
            for (var i = 0; i < lb.length; i++) { if (inside(lb[i], x, y)) { this.setLevel(lb[i].key); return; } }
            this.begin(); return;
        }
        if (this.state === 'story') { this.page += 1; if (this.page > 3) { this.storySeen(); this.startRun(); } return; }
        if (this.state === 'over') { if (!(D && D.locked && D.locked()) && !overlayShown()) { this.startRun(); } return; }
        if (this.state !== 'play') { return; }
        if (this.paused) {
            if (inside({ x: 130, y: 400, w: 140, h: 40 }, x, y)) { this.act({ a: 'x' }); this.paused = false; this.announce(); return; }
            this.requestPause(false); return;
        }
        if (this.offer && y < FIELD_B) {          // Nul's offer: Accept or Refuse; a tap elsewhere on the field does nothing
            var ob = this.offerButtons();
            for (var oi = 0; oi < ob.length; oi++) { if (inside(ob[oi], x, y)) { this.act({ a: 'o', u: ob[oi].id }); } }
            return;
        }
        if (y >= FIELD_B) {
            var bs = this.barButtons();
            for (var j = 0; j < bs.length; j++) {
                var b = bs[j];
                if (!inside(b, x, y)) { continue; }
                this.press = { id: b.id + (b.kind || ''), at: this.time, bad: false };
                if (b.id === 'kind') { this.setKind(b.kind); }
                else if (b.id === 'up') { var tw = this.grid[this.sel.c + ',' + this.sel.r]; if (tw && tw.lvl < MAX_LVL) { if (!this.act({ a: 'u', c: tw.c, r: tw.r })) { this.deny(tw.x, tw.y); } else if (this.guide && this.guide.step === 'upgrade') { this.guideDone(); } } }
                else if (b.id === 'sell') { this.act({ a: 's', c: this.sel.c, r: this.sel.r }); this.sel = null; }
                else if (b.id === 'wave') { this.act({ a: 'n' }); }
                else if (b.id === 'aim') { if (this.grid[this.sel.c + ',' + this.sel.r].kind !== 'frost') { this.act({ a: 'm', c: this.sel.c, r: this.sel.r }); this.sound.tone(700, 0.03, 'sine', 0.03); } }
                else if (b.id === 'nova' || b.id === 'push' || b.id === 'gate') {
                    if (!this.act({ a: b.id === 'nova' ? 'q' : (b.id === 'push' ? 'p' : 'g') })) {
                        this.texts.push({ x: this.hero.x, y: this.hero.y - 26, text: tr(this.hero.power < HERO.cost[b.id] ? 'noPower' : 'onPath'), life: 1.1, max: 1.1, color: MAGENTA, small: true });
                        this.press.bad = true; this.pDeny = this.time;
                        this.sound.tone(160, 0.1, 'square', 0.05, 110);
                    }
                }
                else if (b.id === 'speed') { this.speed = this.speed === 1 ? 2 : 1; }
                return;
            }
            return;
        }
        if (y < GY) { return; }
        var c = Math.floor(x / CELL), r = Math.floor((y - GY) / CELL), key = c + ',' + r;
        if (this.grid[key]) { this.sel = { c: c, r: r }; this.ghost = null; this.selAt = this.time; this.sound.tone(600, 0.04, 'sine', 0.03, 900); return; }
        this.sel = null;
        if (!this.free(c, r)) {
            this.ghost = null;
            if (this.act({ a: 'h', c: Math.round(x), r: Math.round(y) })) { this.mark = { x: x, y: y, life: 0.5 }; if (this.guide && this.guide.step === 'hero') { this.guideDone(); } }
            return;
        }
        if (this.ghost && this.ghost.c === c && this.ghost.r === r) { this.tryBuild(); return; }
        this.ghost = { c: c, r: r }; this.ghostAt = this.time;
        if (this.guide && this.guide.step === 'cell') { this.guide.step = 'confirm'; this.guide.cell = { c: c, r: r }; }
        this.sound.tone(700, 0.03, 'sine', 0.03);
    };
    Game.prototype.keyDown = function (code) {
        this.sound.unlock();
        if (code === 77) { this.toggleSound(); return; }
        if (code === 27 || code === 80) { if (this.state === 'play') { this.requestPause(!this.paused); } return; }
        if (code === 32 || code === 13) {
            if (this.state === 'title') { this.begin(); }
            else if (this.state === 'story') { this.tap(0, 0); }
            else if (this.state === 'over' && !(D && D.locked && D.locked())) { this.startRun(); }
            else if (this.state === 'play' && !this.paused) { if (this.ghost) { this.tryBuild(); } else { this.act({ a: 'n' }); } }
            return;
        }
        if (this.state !== 'play' || this.paused) { return; }
        if (this.offer && (code === 65 || code === 82)) { this.act({ a: 'o', u: code === 65 ? 'yes' : 'no' }); return; }      // A accept, R refuse
        if (code >= 49 && code <= 52) { this.setKind(ORDER[code - 49]); }
        else if (code === 81) { this.act({ a: 'q' }); }
        else if (code === 87) { this.act({ a: 'p' }); }
        else if (code === 69) { this.act({ a: 'g' }); }
        else if (code === 84 && this.sel) { this.act({ a: 'm', c: this.sel.c, r: this.sel.r }); }
        else if (code === 70) { this.speed = this.speed === 1 ? 2 : 1; }
        else if (code === 85 && this.sel) { this.act({ a: 'u', c: this.sel.c, r: this.sel.r }); }
        else if (code === 88 && this.sel) { this.act({ a: 's', c: this.sel.c, r: this.sel.r }); this.sel = null; }
    };
    Game.prototype.keyUp = function () {};
    Game.prototype.fieldPoint = function (clientX, clientY) {
        var r = this.canvas.getBoundingClientRect();
        return { x: (clientX - r.left) * W / r.width, y: (clientY - r.top) * H / r.height };
    };

    // ---------------------------------------------------------------- effects (drawing only)

    Game.prototype.impact = function (magnitude, seconds, flashColor, vibrate) {
        if (!calm()) { this.fx.shake = seconds; this.fx.mag = magnitude; if (flashColor) { this.fx.flash = 0.2; this.fx.flashColor = flashColor; } }
        try { if (vibrate && navigator.vibrate) { navigator.vibrate(vibrate); } } catch (err) { /* not allowed */ }
    };
    Game.prototype.burst = function (x, y, color, count) {
        for (var i = 0; i < count && this.particles.length < 260; i++) {
            var a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 130;
            this.particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.3 + Math.random() * 0.3, color: color });
        }
    };
    function ease(f) { f = f < 0 ? 0 : (f > 1 ? 1 : f); return 1 - (1 - f) * (1 - f) * (1 - f); }
    function spring(f) { f = f < 0 ? 0 : (f > 1 ? 1 : f); return 1 + 2.70158 * Math.pow(f - 1, 3) + 1.70158 * Math.pow(f - 1, 2); }          // overshoots, then settles
    //  Small lights that fly from one place to another: energy from the counter to a new tower, a reward to the counter.
    Game.prototype.mote = function (x0, y0, x1, y1, color, n) {
        for (var i = 0; i < n && this.motes.length < 40; i++) {
            var a = Math.random() * Math.PI * 2, k = 18 + Math.random() * 30;
            this.motes.push({ x0: x0, y0: y0, x1: x1, y1: y1, mx: x0 + Math.cos(a) * k, my: y0 + Math.sin(a) * k, delay: i * 0.04, life: 0.5, max: 0.5, color: color });
        }
    };
    Game.prototype.rise = function (x, y, color, n) {
        for (var i = 0; i < n && this.particles.length < 260; i++) { this.particles.push({ x: x + (Math.random() - 0.5) * 22, y: y, vx: (Math.random() - 0.5) * 40, vy: -160 - Math.random() * 260, life: 0.4 + Math.random() * 0.4, color: color }); }
    };
    Game.prototype.puff = function (x, y, n) {
        for (var i = 0; i < n && this.smoke.length < 40; i++) { var l = 0.5 + Math.random() * 0.4; this.smoke.push({ x: x, y: y, vx: (Math.random() - 0.5) * 26, vy: -8 - Math.random() * 16, r: 3 + Math.random() * 3, life: l, max: l }); }
    };
    Game.prototype.scorch = function (x, y, r) {
        if (this.decals.length >= 14) { this.decals.shift(); }
        this.decals.push({ x: x, y: y, r: r, life: 3, max: 3 });
    };
    Game.prototype.boom = function (x, y, r, color) {
        this.rings.push({ x: x, y: y, r0: 4, r1: r, life: 0.32, max: 0.32, color: color, fill: true, star: true });
        this.rings.push({ x: x, y: y, r0: 2, r1: r * 0.55, life: 0.2, max: 0.2, color: '#ffffff' });
        this.burst(x, y, color, 10);
    };
    Game.prototype.cast = function (kind) { var h = this.hero; h.castAt = this.time; h.cast = kind; this.pGhost = { from: h.power, at: this.time }; };
    function decay(list, dt) { for (var i = list.length - 1; i >= 0; i--) { list[i].life -= dt; if (list[i].life <= 0) { list.splice(i, 1); } } }
    Game.prototype.updateEffects = function (dt) {
        decay(this.beams, dt); decay(this.rings, dt); decay(this.bolts, dt); decay(this.deaths, dt); decay(this.streaks, dt);
        decay(this.decals, dt); decay(this.ghosts, dt); decay(this.cuts, dt); decay(this.wrecks, dt);
        if (this.intro && (this.intro.life -= dt) <= 0) { this.intro = null; }
        for (var m1 = this.smoke.length - 1; m1 >= 0; m1--) { var sm = this.smoke[m1]; sm.x += sm.vx * dt; sm.y += sm.vy * dt; sm.r += 9 * dt; sm.life -= dt; if (sm.life <= 0) { this.smoke.splice(m1, 1); } }
        for (var m2 = this.motes.length - 1; m2 >= 0; m2--) {
            var mo = this.motes[m2];
            if (mo.delay > 0) { mo.delay -= dt; continue; }
            mo.life -= dt;
            if (mo.life <= 0) { if (mo.y1 < TOP) { this.ePop = this.time; } this.motes.splice(m2, 1); }
        }
        for (var m3 = this.later.length - 1; m3 >= 0; m3--) { var la = this.later[m3]; la.life -= dt; if (la.life <= 0) { this.later.splice(m3, 1); this.boom(la.x, la.y, la.r, la.color); this.sound.tone(120 + Math.random() * 80, 0.12, 'sawtooth', 0.04, 50, 'boom'); } }
        if (this.banner && (this.banner.life -= dt) <= 0) { this.banner = null; }
        if (this.say && (this.say.life -= dt) <= 0) { this.say = this.sayQ && this.sayQ.length ? this.sayQ.shift() : null; }
        if (this.guide && this.guide.step === 'hero' && (this.guide.t -= dt) <= 0) { this.guideDone(); }
        if (this.fx.shake > 0) { this.fx.shake -= dt; }
        if (this.fx.flash > 0) { this.fx.flash -= dt; }
        for (var i = this.particles.length - 1; i >= 0; i--) {
            var q = this.particles[i]; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.96; q.vy *= 0.96; q.life -= dt;
            if (q.life <= 0) { this.particles.splice(i, 1); }
        }
        for (var j = this.texts.length - 1; j >= 0; j--) {
            var tx = this.texts[j]; tx.life -= dt; if (!tx.big) { tx.y -= 26 * dt; }
            if (tx.life <= 0) { this.texts.splice(j, 1); }
        }
    };

    // ---------------------------------------------------------------- drawing

    Game.prototype.resize = function () {
        var dpr = Math.min(window.devicePixelRatio || 1, 2), r = this.canvas.getBoundingClientRect(), cssW = r.width || W;
        this.canvas.width = Math.round(cssW * dpr); this.canvas.height = Math.round(cssW * H / W * dpr);
        this.ratio = this.canvas.width / W;
    };
    function roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    }
    function poly(ctx, x, y, r, n, rot) {
        ctx.beginPath();
        for (var i = 0; i < n; i++) { var a = rot + i * Math.PI * 2 / n; ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); }
        ctx.closePath();
    }
    function text(ctx, s, x, y, size, color, align, glow) {
        ctx.font = 'bold ' + size + 'px ' + FONT; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
        if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 10; }
        ctx.fillStyle = color; ctx.fillText(s, x, y); ctx.shadowBlur = 0;
    }

    Game.prototype.drawPath = function (ctx) {
        var way = this.plan.way, i;
        function trace() { ctx.beginPath(); ctx.moveTo(way[0].x, way[0].y); for (i = 1; i < way.length; i++) { ctx.lineTo(way[i].x, way[i].y); } }
        ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
        trace(); ctx.strokeStyle = 'rgba(255,0,200,0.45)'; ctx.lineWidth = 34; ctx.shadowColor = MAGENTA; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
        trace(); ctx.strokeStyle = '#120a26'; ctx.lineWidth = 30; ctx.stroke();
        //  Chevrons that flow toward the core: the direction is readable at a glance.
        trace(); ctx.strokeStyle = 'rgba(255,0,200,0.5)'; ctx.lineWidth = 3; ctx.setLineDash([5, 19]); ctx.lineDashOffset = calm() ? 0 : -this.time * 34; ctx.stroke(); ctx.setLineDash([]);
    };
    //  The stage: motes of memory drifting up, and the skyline of Lumen. Its windows go dark as the Core loses lives.
    Game.prototype.drawBackdrop = function (ctx) {
        var t = this.time, f = this.lives / this.maxLives, base = GY + ROWS * CELL, hit = t - this.coreHit < 0.5, i;
        ctx.fillStyle = CYAN;
        for (i = 0; i < 22; i++) {
            ctx.globalAlpha = 0.10 + 0.08 * Math.sin(t * 1.5 + i);
            ctx.fillRect(i * 97 % W, base - ((i * 53 + t * (5 + i % 5 * 3)) % (ROWS * CELL)), 2, 2);
        }
        for (i = 0; i < 20; i++) {
            var bh = 12 + (i * 37 % 5) * 5, bx = i * 20, by = base - bh;
            ctx.globalAlpha = 0.6; ctx.fillStyle = '#0a1230'; ctx.fillRect(bx + 1, by, 18, bh);
            ctx.globalAlpha = 0.3; ctx.strokeStyle = CYAN; ctx.lineWidth = 1; ctx.strokeRect(bx + 1.5, by + 0.5, 17, bh);
            for (var wy = 0; wy < Math.floor((bh - 4) / 6); wy++) {
                for (var wx = 0; wx < 2; wx++) {
                    var hs = ((i * 7 + wy * 13 + wx * 29) * 37 % 100) / 100, lit = hs < f && !(hit && Math.random() < 0.5);
                    ctx.globalAlpha = lit ? 0.5 + 0.2 * Math.sin(t * 2 + hs * 20) : 0.12; ctx.fillStyle = lit ? (hs < 0.3 ? GOLD : CYAN) : '#445';
                    ctx.fillRect(bx + 5 + wx * 7, by + 4 + wy * 6, 3, 3);
                }
            }
        }
        ctx.globalAlpha = 1;
    };
    //  Where the Erased come in: a vortex that opens wide while a wave is still arriving.
    Game.prototype.drawPortal = function (ctx) {
        var x = this.plan.way[0].x, t = this.time, on = !!(this.wave && this.wave.i < this.wave.list.length);
        var open = on ? 0.6 + 0.4 * ease((t - this.portalAt) / 0.5) : 0.45, sp = on ? 5 : 1.2;
        ctx.save(); ctx.translate(x, GY + 3); ctx.scale(1, 0.55);
        ctx.beginPath(); ctx.arc(0, 0, 21 * open, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill();
        ctx.strokeStyle = MAGENTA; ctx.shadowColor = MAGENTA; ctx.shadowBlur = on ? 14 : 5; ctx.lineWidth = 3; ctx.globalAlpha = on ? 1 : 0.5;
        for (var n = 0; n < 3; n++) { var a = t * sp * (n % 2 ? -1 : 1) + n * 2; ctx.beginPath(); ctx.arc(0, 0, (23 - n * 6) * open, a, a + 2.2); ctx.stroke(); }
        ctx.restore(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    };
    function corners(ctx, x, y, d, len) {
        for (var i = 0; i < 4; i++) { var sx = i % 2 ? 1 : -1, sy = i < 2 ? -1 : 1; ctx.beginPath(); ctx.moveTo(x + sx * d, y + sy * (d - len)); ctx.lineTo(x + sx * d, y + sy * d); ctx.lineTo(x + sx * (d - len), y + sy * d); ctx.stroke(); }
    }
    Game.prototype.drawCore = function (ctx) {
        var c = this.plan.core, x = cx(c.c), y = cy(c.r), f = this.lives / this.maxLives, t = this.time, hitA = t - this.coreHit;
        var beat = (1 + Math.sin(t * (f <= 0.35 ? 9 : 4)) * 0.05) * (hitA < 0.3 ? 0.75 + 0.25 * hitA / 0.3 : 1), s;
        //  The shield: twelve plates, one goes dark for each part of the lives lost. With few lives left, an alarm ring.
        ctx.lineWidth = 2.5;
        for (s = 0; s < 12; s++) {
            var a0 = t * 0.5 + s * Math.PI / 6 + 0.07, lit = s < Math.ceil(12 * f);
            ctx.globalAlpha = lit ? 0.85 : 0.3; ctx.strokeStyle = hitA < 0.3 ? MAGENTA : (lit ? CYAN : '#445');
            ctx.beginPath(); ctx.arc(x, y, 25, a0, a0 + Math.PI / 6 - 0.14); ctx.stroke();
        }
        if (f <= 0.35 && this.state === 'play') { var al = (t * 1.4) % 1; ctx.globalAlpha = (1 - al) * 0.7; ctx.strokeStyle = MAGENTA; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 26 + al * 26, 0, Math.PI * 2); ctx.stroke(); }
        ctx.globalAlpha = 1;
        ctx.save(); ctx.shadowColor = hitA < 0.3 ? MAGENTA : CYAN; ctx.shadowBlur = 18;
        poly(ctx, x, y, 17 * beat, 6, Math.PI / 6); ctx.fillStyle = '#06202c'; ctx.fill(); ctx.strokeStyle = CYAN; ctx.lineWidth = 2.5; ctx.stroke();
        poly(ctx, x, y, 9 * beat * (0.4 + 0.6 * f), 6, -this.time); ctx.fillStyle = f > 0.35 ? CYAN : MAGENTA; ctx.fill();
        ctx.restore();
    };
    Game.prototype.drawTower = function (ctx, tw, alpha) {
        var T = TOWERS[tw.kind], x = tw.x, y = tw.y, t = this.time, age = tw.bornAt != null ? t - tw.bornAt : 9;
        var pop = age < 0.4 ? Math.max(0.05, spring(age / 0.4)) : (tw.born > 0 ? 1 + tw.born * 0.8 : 1), live = !!tw.id, idle = live ? t - (tw.shotAt == null ? -9 : tw.shotAt) : 0, ang = tw.ang;
        if (live && (tw.kind === 'pulse' || tw.kind === 'cannon')) {          // the turret turns to its target; with nobody near, it scans
            if (idle > 1.2) { ang += Math.sin(t * 1.3 + tw.id) * 0.6 * Math.min(1, idle - 1.2); }
            if (tw.da == null) { tw.da = ang; }
            var df = ang - tw.da; while (df > Math.PI) { df -= Math.PI * 2; } while (df < -Math.PI) { df += Math.PI * 2; }
            tw.da += df * 0.3; ang = tw.da;
        }
        ctx.save(); ctx.globalAlpha = alpha || 1; ctx.translate(x, y); ctx.scale(pop, pop);
        //  The base: a dark plate with the tower's colour on the rim, and one pip per level.
        poly(ctx, 0, 0, 16, 8, Math.PI / 8); ctx.fillStyle = '#0d1226'; ctx.fill(); ctx.strokeStyle = T.color; ctx.lineWidth = 1.6; ctx.globalAlpha = (alpha || 1) * 0.9; ctx.stroke();
        ctx.globalAlpha = alpha || 1;
        for (var p = 0; p < tw.lvl; p++) { ctx.fillStyle = GOLD; ctx.fillRect(-9 + p * 7, 12, 4, 3); }
        ctx.shadowColor = T.color; ctx.shadowBlur = tw.flash > 0 ? 16 : 8;
        if (tw.kind === 'pulse') {
            ctx.rotate(ang);
            ctx.fillStyle = '#1a3a48'; ctx.fillRect(-4, -4, 8, 8);
            ctx.fillStyle = T.color; ctx.fillRect(0, -2, 15, 4);
            if (live && idle < 1) { var ch = 1 - Math.max(0, tw.cool) / T.rate; ctx.beginPath(); ctx.arc(15, 0, 1 + ch * 2.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.6 * ch; ctx.fill(); ctx.globalAlpha = alpha || 1; }
            if (tw.flash > 0) { ctx.beginPath(); ctx.arc(16, 0, 5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); }
        } else if (tw.kind === 'cannon') {
            ctx.rotate(ang);
            var back = Math.max(0, tw.recoil) * 5;
            ctx.fillStyle = '#4a2c10'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = T.color; ctx.fillRect(-2 - back, -4.5, 18, 9);
            ctx.fillStyle = '#ffd9a8'; ctx.fillRect(13 - back, -4.5, 3, 9);
            if (tw.flash > 0) { ctx.beginPath(); ctx.arc(20 - back, 0, 7, 0, Math.PI * 2); ctx.fillStyle = '#fff3d0'; ctx.fill(); }
        } else if (tw.kind === 'frost') {
            ctx.rotate(calm() ? 0 : t * 0.9);
            ctx.strokeStyle = T.color; ctx.lineWidth = 2.5;
            for (var a = 0; a < 3; a++) { ctx.rotate(Math.PI / 3); ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.stroke(); }
            ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        } else {
            ctx.strokeStyle = T.color; ctx.lineWidth = 2.5;
            var spin = calm() ? 0 : t * 3;
            ctx.beginPath(); ctx.arc(0, 0, 10, spin, spin + Math.PI * 1.2); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, 6, -spin, -spin + Math.PI * 1.2); ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, tw.flash > 0 ? 4.5 : 3, 0, Math.PI * 2); ctx.fillStyle = tw.flash > 0 ? '#ffffff' : T.color; ctx.fill();
        }
        ctx.restore();
        if (live) { this.towerFx(ctx, tw, T, age, idle); }
    };
    //  What a tower shows around itself: being built, levelling up, reloading, breathing, and taking a new target.
    Game.prototype.towerFx = function (ctx, tw, T, age, idle) {
        var t = this.time, x = tw.x, y = tw.y, q, i;
        if (age < 0.45) { ctx.globalAlpha = 1 - age / 0.45; ctx.strokeStyle = T.color; ctx.lineWidth = 2; corners(ctx, x, y, 36 - 17 * ease(age / 0.3), 8); ctx.globalAlpha = 1; }
        if (tw.upAt != null && (q = (t - tw.upAt) / 0.7) < 1) {          // a column of gold light, and a ring that climbs
            var hgt = 70 * ease(q / 0.5), gr = ctx.createLinearGradient(0, y + 14, 0, y + 14 - hgt);
            gr.addColorStop(0, 'rgba(255,220,60,' + (0.55 * (1 - q)).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(255,220,60,0)');
            ctx.fillStyle = gr; ctx.fillRect(x - 13, y + 14 - hgt, 26, hgt);
            ctx.globalAlpha = 1 - q; ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 12 - 34 * q, 17, 6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        }
        if (tw.kind === 'cannon' && tw.cool > 0.05 && idle < 3) {          // the cannon reloads: a ring that closes
            ctx.globalAlpha = 0.6; ctx.strokeStyle = T.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + (1 - tw.cool / T.rate) * Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
        } else if (tw.kind === 'frost') {
            ctx.strokeStyle = 'rgba(156,216,255,0.28)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, y, 16 + Math.sin(t * 2 + tw.id) * 2.5, 0, Math.PI * 2); ctx.stroke();
        } else if (tw.kind === 'arc' && Math.random() < 0.1) {
            var sa = Math.random() * Math.PI * 2; ctx.strokeStyle = '#e8d0ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(sa) * 8 + 3, y + Math.sin(sa) * 8 - 3); ctx.lineTo(x + Math.cos(sa) * 15, y + Math.sin(sa) * 15); ctx.stroke();
        }
        if (tw.aimAt != null && tw.kind !== 'frost' && (q = (t - tw.aimAt) / 0.8) < 1) {          // new target rule: a sight closes on who it picks now
            var tg = this.target(tw, T.range * LVL_RANGE[tw.lvl - 1], tw.mode), ax = tg ? tg.x : x, ay = tg ? tg.y : y, rr = 24 - 12 * ease(q / 0.35);
            ctx.globalAlpha = 1 - q * q; ctx.strokeStyle = T.color; ctx.lineWidth = 2;
            if (tg) { ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ax, ay); ctx.stroke(); ctx.setLineDash([]); }
            ctx.beginPath(); ctx.arc(ax, ay, rr, 0, Math.PI * 2); ctx.stroke();
            for (i = 0; i < 4; i++) { var ra = i * Math.PI / 2 + t * 3; ctx.beginPath(); ctx.moveTo(ax + Math.cos(ra) * (rr - 4), ay + Math.sin(ra) * (rr - 4)); ctx.lineTo(ax + Math.cos(ra) * (rr + 5), ay + Math.sin(ra) * (rr + 5)); ctx.stroke(); }
            ctx.globalAlpha = 1;
        }
    };
    Game.prototype.drawEnemy = function (ctx, e) {
        var E = ENEMIES[e.kind], t = this.time, r = e.r, ang = Math.atan2(e.hy, e.hx), x = e.x, y = e.y, sc = 1, q, big = e.kind === 'boss' || e.kind === 'nul';
        //  Where it is drawn: it slides when pushed, flinches when hit, grows out of the portal or the detour, and sways as it walks.
        if (e.slAt != null && (q = (t - e.slAt) / 0.28) < 1) { var k1 = 1 - ease(q); x += (e.sx - e.x) * k1; y += (e.sy - e.y) * k1; }
        if (e.kAt != null && !big && (q = (t - e.kAt) / 0.14) < 1) { x += Math.cos(e.kA) * 3.5 * (1 - q); y += Math.sin(e.kA) * 3.5 * (1 - q); }
        if (e.t0 != null && t - e.t0 < 0.3) { sc = Math.max(0.05, spring((t - e.t0) / 0.3)); }
        if (e.warpAt != null && (q = (t - e.warpAt) / 0.3) < 1) { sc = Math.max(0.05, spring(q)); }
        if (!big && !calm()) { var sw = Math.sin(t * 7 + e.id * 1.7) * 1.4; x += -e.hy * sw; y += e.hx * sw; }
        ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
        var col = e.hitT > 0 ? '#ffffff' : MAGENTA;
        ctx.shadowColor = MAGENTA; ctx.shadowBlur = 8;
        ctx.save(); ctx.rotate(ang);
        if (e.kind === 'runner') {            // an arrowhead that leans into its run, with a short trail
            ctx.fillStyle = 'rgba(255,0,200,0.25)'; ctx.fillRect(-r * 2.2, -1.5, r * 1.4, 3);
            ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r * 0.8, -r * 0.75); ctx.lineTo(-r * 0.3, 0); ctx.lineTo(-r * 0.8, r * 0.75); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        } else if (e.kind === 'swarm') {      // small darts that wiggle
            ctx.rotate(Math.sin(t * 14 + e.id) * 0.35);
            ctx.beginPath(); ctx.moveTo(r, 0); ctx.lineTo(-r, -r * 0.8); ctx.lineTo(-r, r * 0.8); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
        } else if (e.kind === 'tank') {       // a heavy block whose tracks move
            ctx.fillStyle = '#3a0030'; ctx.fillRect(-r, -r, r * 2, r * 2);
            ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(-r, -r, r * 2, r * 2);
            ctx.fillStyle = col; var off = (t * 18 + e.id) % 6;
            for (var k = -r + off - 6; k < r; k += 6) { if (k >= -r) { ctx.fillRect(k, -r - 2.5, 3, 2.5); ctx.fillRect(k, r, 3, 2.5); } }
            ctx.fillRect(-3, -3, 6, 6);
        } else if (e.kind === 'nul') {        // Nul: a black hole with a broken ring, it eats the light around it
            ctx.rotate(-ang);
            ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill();
            ctx.strokeStyle = col; ctx.lineWidth = 3.5;
            for (var n = 0; n < 3; n++) { ctx.beginPath(); ctx.arc(0, 0, r + 2, t * 1.4 + n * 2.1, t * 1.4 + n * 2.1 + 1.3); ctx.stroke(); }
            ctx.fillStyle = e.hitT > 0 ? '#ffffff' : MAGENTA; ctx.fillRect(-7, -3, 5, 3); ctx.fillRect(2, -3, 5, 3);
        } else if (e.kind === 'boss') {       // a ring of plates that turns around a core
            ctx.rotate(-ang + t * 0.8);
            poly(ctx, 0, 0, r, 6, 0); ctx.fillStyle = '#3a0030'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
            poly(ctx, 0, 0, r * 0.5, 3, -t * 2.4); ctx.fillStyle = e.hitT > 0 ? '#ffffff' : GOLD; ctx.fill();
        } else {                              // grunt: a diamond with a core that beats
            var sq = calm() ? 0 : Math.sin(t * 9 + e.id) * 0.1; ctx.scale(1 + sq, 1 - sq);
            poly(ctx, 0, 0, r, 4, 0); ctx.fillStyle = '#3a0030'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
            ctx.beginPath(); ctx.arc(0, 0, r * (0.3 + 0.1 * Math.sin(t * 8 + e.id)), 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
        }
        ctx.restore(); ctx.shadowBlur = 0;
        if (e.read) {              // read by Nul: a dashed ring in the colour of the tower it learned to resist
            ctx.strokeStyle = TOWERS[e.read].color; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.75; ctx.setLineDash([3, 3]);
            ctx.beginPath(); ctx.arc(0, 0, r + 5, t * 1.5, t * 1.5 + Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
            if (e.shAt != null && (q = (t - e.shAt) / 0.18) < 1) { poly(ctx, 0, 0, r + 7, 6, 0); ctx.globalAlpha = (1 - q) * 0.8; ctx.stroke(); ctx.globalAlpha = 1; }
        }
        if (e.confAt != null && (q = (t - e.confAt) / 0.4) < 1) {          // the read breaks: its ring flies apart
            ctx.strokeStyle = '#ffffff'; ctx.globalAlpha = 1 - q; ctx.lineWidth = 1.5;
            for (var cf = 0; cf < 6; cf++) { var ca = cf * Math.PI / 3 + q; ctx.beginPath(); ctx.arc(0, 0, r + 5 + q * 12, ca, ca + 0.5); ctx.stroke(); }
            ctx.globalAlpha = 1;
        }
        if (e.slow > 0) {          // slowed: a shell of ice with spikes
            ctx.beginPath(); ctx.arc(0, 0, r + 3, 0, Math.PI * 2); ctx.fillStyle = 'rgba(156,216,255,0.22)'; ctx.fill(); ctx.strokeStyle = 'rgba(156,216,255,0.85)'; ctx.lineWidth = 1.5; ctx.stroke();
            for (var ic = 0; ic < 6; ic++) { var ia = ic * Math.PI / 3 + e.id; ctx.beginPath(); ctx.moveTo(Math.cos(ia) * (r + 2), Math.sin(ia) * (r + 2)); ctx.lineTo(Math.cos(ia) * (r + 6), Math.sin(ia) * (r + 6)); ctx.stroke(); }
        }
        if (e.stunAt != null && t - e.stunAt < HERO.stun * 0.8) { for (var st = 0; st < 3; st++) { var sa = t * 6 + st * 2.1; text(ctx, '✦', Math.cos(sa) * (r + 2), -r - 14 + Math.sin(sa) * 3, 9, GOLD); } }          // stunned by Nova
        if (e.zapAt != null && t - e.zapAt < 0.25) {          // the Arc leaves it crackling
            ctx.strokeStyle = '#e8d0ff'; ctx.lineWidth = 1.5;
            for (var zz = 0; zz < 3; zz++) { var za = Math.random() * 6.28; ctx.beginPath(); ctx.moveTo(Math.cos(za) * r * 0.4, Math.sin(za) * r * 0.4); ctx.lineTo(Math.cos(za + 0.5) * (r + 4), Math.sin(za + 0.5) * (r + 4)); ctx.lineTo(Math.cos(za + 0.2) * (r + 9), Math.sin(za + 0.2) * (r + 9)); ctx.stroke(); }
        }
        if (e.hp < e.max) {
            var w = Math.max(14, r * 2), f = Math.max(0, e.hp / e.max);
            ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-w / 2, -r - 8, w, 3);
            if (e.hs == null) { e.hs = 1; } if (e.hs < f) { e.hs = f; } e.hs += (f - e.hs) * 0.1;          // the white part is what the last hits took
            ctx.fillStyle = '#ffffff'; ctx.fillRect(-w / 2, -r - 8, w * e.hs, 3);
            ctx.fillStyle = f > 0.5 ? GREEN : (f > 0.25 ? GOLD : MAGENTA); ctx.fillRect(-w / 2, -r - 8, w * f, 3);
        }
        ctx.restore(); void E;
    };
    //  A destroyed enemy does not just vanish: it flashes white, breaks in pieces that spin away, and fades.
    Game.prototype.drawDeath = function (ctx, d) {
        var f = 1 - d.life / d.max, n = d.kind === 'boss' || d.kind === 'nul' ? 9 : (d.kind === 'tank' ? 6 : 4), r = d.r;
        ctx.save(); ctx.translate(d.x, d.y);
        if (f < 0.25) { ctx.globalAlpha = 1 - f * 4; ctx.beginPath(); ctx.arc(0, 0, r * (1 + f * 3), 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); }
        for (var i = 0; i < n; i++) {
            var a = i * Math.PI * 2 / n + d.id, out = r * 0.4 + f * (r * 2.2 + 10), sz = r * 0.75 * (1 - f * 0.6);
            ctx.save(); ctx.translate(Math.cos(a) * out, Math.sin(a) * out); ctx.rotate(a + f * 7 * (i % 2 ? 1 : -1));
            ctx.globalAlpha = 1 - f; ctx.beginPath(); ctx.moveTo(sz, 0); ctx.lineTo(-sz * 0.6, -sz * 0.6); ctx.lineTo(-sz * 0.6, sz * 0.6); ctx.closePath();
            ctx.fillStyle = '#3a0030'; ctx.fill(); ctx.strokeStyle = f < 0.3 ? '#ffffff' : MAGENTA; ctx.lineWidth = 1.5; ctx.stroke();
            ctx.restore();
        }
        ctx.restore(); ctx.globalAlpha = 1;
    };
    //  Iris: a cyan sentinel with a cape of light. She leans where she runs and her blade draws an arc when she cuts.
    Game.prototype.drawHero = function (ctx) {
        var h = this.hero, t = this.time, bob = calm() ? 0 : Math.sin(t * 5) * 1.2, gi;
        var cA = t - (h.castAt == null ? -9 : h.castAt), casting = cA < 0.45 && this.state !== 'story', cc = h.cast === 'nova' ? CYAN : (h.cast === 'push' ? GOLD : GREEN);
        for (gi = 0; gi < this.ghosts.length; gi++) {          // afterimages of her run
            var gh = this.ghosts[gi]; ctx.globalAlpha = gh.life / gh.max * 0.35; ctx.fillStyle = CYAN;
            ctx.beginPath(); ctx.moveTo(gh.x, gh.y - 3); ctx.lineTo(gh.x + 6, gh.y + 2); ctx.lineTo(gh.x, gh.y + 9); ctx.lineTo(gh.x - 6, gh.y + 2); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.arc(gh.x, gh.y - 8, 4.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
        if (this.mark && (this.mark.life -= 1 / 60) > 0) {
            ctx.globalAlpha = this.mark.life * 2; ctx.beginPath(); ctx.arc(this.mark.x, this.mark.y, 14 * (1.5 - this.mark.life), 0, Math.PI * 2); ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
        }
        if (h.moving) { ctx.setLineDash([3, 6]); ctx.strokeStyle = 'rgba(0,240,255,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.tx, h.ty); ctx.stroke(); ctx.setLineDash([]); }
        ctx.save(); ctx.translate(h.x, h.y);
        ctx.beginPath(); ctx.ellipse(0, 9, 11, 4, 0, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,240,255,0.22)'; ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, HERO.range, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(0,240,255,0.10)'; ctx.lineWidth = 1; ctx.stroke();
        if (h.swing > 0) {          // the cut: a bright arc toward the enemy
            var k = h.swing / 0.16;
            ctx.beginPath(); ctx.arc(0, 0, 20, h.ang - 1.1 + (1 - k) * 1.4, h.ang - 0.3 + (1 - k) * 1.4); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4 * k + 1; ctx.shadowColor = CYAN; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
        }
        if (casting) {          // she raises her blade and the colour of the skill gathers around her
            var ck = 1 - cA / 0.45; ctx.globalAlpha = ck; ctx.strokeStyle = cc; ctx.lineWidth = 3; ctx.shadowColor = cc; ctx.shadowBlur = 12;
            ctx.beginPath(); ctx.arc(0, 0, 13 + 16 * (1 - ck), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
            ctx.scale(1 + 0.25 * ck, 1 + 0.25 * ck);
        }
        if (h.swing > 0) { var lk = h.swing / 0.16; ctx.translate(Math.cos(h.ang) * 5 * lk, Math.sin(h.ang) * 5 * lk); }          // she lunges into the cut
        ctx.translate(0, bob);
        var lean = h.moving ? (h.tx > h.x ? 0.2 : -0.2) : 0; ctx.rotate(lean);
        ctx.shadowColor = CYAN; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(-9 - Math.sin(t * 6) * 2, 11); ctx.lineTo(0, 7); ctx.lineTo(9 + Math.sin(t * 6 + 1) * 2, 11); ctx.lineTo(6, -4); ctx.closePath(); ctx.fillStyle = 'rgba(0,240,255,0.35)'; ctx.fill();      // cape
        ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(6, 2); ctx.lineTo(0, 9); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fillStyle = '#06202c'; ctx.fill(); ctx.strokeStyle = CYAN; ctx.lineWidth = 2; ctx.stroke();      // body
        ctx.beginPath(); ctx.arc(0, -8, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#06202c'; ctx.fill(); ctx.stroke();      // head
        ctx.fillStyle = '#ffffff'; ctx.fillRect(-3, -9, 6, 2);      // visor
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath();      // her blade: at her side, or raised while she casts
        if (casting) { ctx.shadowColor = cc; ctx.moveTo(0, -13); ctx.lineTo(0, -13 - 15 * Math.min(1, cA / 0.1)); } else { ctx.moveTo(7, 3); ctx.lineTo(12, -9); }
        ctx.stroke();
        ctx.restore(); ctx.shadowBlur = 0;
    };
    function wrap(ctx, s, x, y, maxW, size, color) {
        ctx.font = 'bold ' + size + 'px ' + FONT;
        var words = s.split(' '), line = '', lines = [];
        words.forEach(function (w) { var test = line ? line + ' ' + w : w; if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else { line = test; } });
        lines.push(line);
        lines.forEach(function (l, i) { text(ctx, l, x, y + i * size * 1.45, size, color); });
        return lines.length;
    }
    Game.prototype.drawStory = function (ctx) {
        ctx.fillStyle = 'rgba(6,8,22,0.9)'; ctx.fillRect(0, 0, W, H);
        var p = this.page, t = this.time;
        ctx.save(); ctx.translate(W / 2, 190);
        if (p === 1) {             // the Core, and the city's lights around it
            for (var i = 0; i < 12; i++) { var a = i * Math.PI / 6 + t * 0.2; ctx.fillStyle = i % 3 ? CYAN : GOLD; ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + i); ctx.fillRect(Math.cos(a) * 70 - 3, Math.sin(a) * 70 - 3, 6, 6); }
            ctx.globalAlpha = 1; ctx.shadowColor = CYAN; ctx.shadowBlur = 20; poly(ctx, 0, 0, 34, 6, Math.PI / 6); ctx.fillStyle = '#06202c'; ctx.fill(); ctx.strokeStyle = CYAN; ctx.lineWidth = 3; ctx.stroke(); poly(ctx, 0, 0, 16, 6, -t); ctx.fillStyle = CYAN; ctx.fill();
        } else if (p === 2 && portraitReady('nul')) {      // Nul's portrait in a round frame, and the magenta arcs that turn around it
            var R = 84;
            ctx.translate(0, -8); ctx.shadowColor = MAGENTA; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(0, 0, R, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill(); ctx.shadowBlur = 0;
            ctx.save(); ctx.clip(); ctx.drawImage(PORTRAIT.nul, -R, -R, R * 2, R * 2);
            ctx.fillStyle = 'rgba(6,8,22,' + (0.06 + 0.06 * Math.sin(t * 1.3)) + ')'; ctx.fillRect(-R, -R, R * 2, R * 2); ctx.restore();      // it breathes, slowly
            ctx.strokeStyle = MAGENTA; ctx.lineWidth = 4; ctx.shadowColor = MAGENTA; ctx.shadowBlur = 12;
            for (var n = 0; n < 3; n++) { ctx.beginPath(); ctx.arc(0, 0, R + 6, t * 0.8 + n * 2.1, t * 0.8 + n * 2.1 + 1.3); ctx.stroke(); }
        } else if (p === 2) {      // Nul, before its portrait has loaded
            ctx.shadowColor = MAGENTA; ctx.shadowBlur = 22; ctx.beginPath(); ctx.arc(0, 0, 42, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill();
            ctx.strokeStyle = MAGENTA; ctx.lineWidth = 5; for (var n2 = 0; n2 < 3; n2++) { ctx.beginPath(); ctx.arc(0, 0, 47, t * 1.2 + n2 * 2.1, t * 1.2 + n2 * 2.1 + 1.3); ctx.stroke(); }
            ctx.fillStyle = MAGENTA; ctx.fillRect(-15, -6, 10, 6); ctx.fillRect(5, -6, 10, 6);
        } else if (portraitReady('iris')) {      // Iris's portrait, in a cyan frame with a ring of light that turns the other way
            var RI = 84;
            ctx.translate(0, -8); ctx.shadowColor = CYAN; ctx.shadowBlur = 26; ctx.beginPath(); ctx.arc(0, 0, RI, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill(); ctx.shadowBlur = 0;
            ctx.save(); ctx.clip(); ctx.drawImage(PORTRAIT.iris, -RI, -RI, RI * 2, RI * 2); ctx.restore();
            ctx.strokeStyle = CYAN; ctx.lineWidth = 3; ctx.shadowColor = CYAN; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(0, 0, RI + 5, 0, Math.PI * 2); ctx.stroke();
            ctx.fillStyle = GOLD; for (var q = 0; q < 6; q++) { var qa = -t * 0.6 + q * Math.PI / 3; ctx.fillRect(Math.cos(qa) * (RI + 5) - 3, Math.sin(qa) * (RI + 5) - 3, 6, 6); }
        } else {                   // Iris, before her portrait has loaded
            ctx.scale(3.4, 3.4); ctx.translate(-this.hero.x, -this.hero.y + 2); this.hero.moving = false; this.drawHero(ctx);
        }
        ctx.restore(); ctx.shadowBlur = 0;
        text(ctx, p === 1 ? 'LUMEN' : (p === 2 ? 'NUL' : 'IRIS'), W / 2, 300, 28, p === 2 ? MAGENTA : CYAN, 'center', true);
        wrap(ctx, tr('s' + p), W / 2, 346, 330, 15, '#ffffff');
        text(ctx, p + '/3 · ' + tr('skip'), W / 2, 560, 13, '#b0b0c0');
    };
    Game.prototype.drawEffects = function (ctx) {
        var i, k;
        for (i = 0; i < this.rings.length; i++) {
            var g = this.rings[i], f = 1 - g.life / g.max, rr = g.r0 + (g.r1 - g.r0) * f;
            ctx.globalAlpha = (1 - f) * 0.9; ctx.beginPath(); ctx.arc(g.x, g.y, rr, 0, Math.PI * 2);
            if (g.fill) { ctx.fillStyle = g.color; ctx.globalAlpha = (1 - f) * 0.18; ctx.fill(); ctx.globalAlpha = (1 - f) * 0.9; }
            ctx.strokeStyle = g.color; ctx.lineWidth = 2; ctx.stroke();
            if (g.star) { for (k = 0; k < 8; k++) { var sr = k * Math.PI / 4 + g.x; ctx.beginPath(); ctx.moveTo(g.x + Math.cos(sr) * rr * 0.55, g.y + Math.sin(sr) * rr * 0.55); ctx.lineTo(g.x + Math.cos(sr) * rr * 1.2, g.y + Math.sin(sr) * rr * 1.2); ctx.stroke(); } }
        }
        ctx.globalAlpha = 1;
        for (i = 0; i < this.beams.length; i++) {
            var b = this.beams[i];
            ctx.globalAlpha = b.life / b.max; ctx.strokeStyle = b.color; ctx.lineWidth = b.w; ctx.shadowColor = b.color; ctx.shadowBlur = 8;
            ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, b.w * 0.35); ctx.stroke();
            ctx.beginPath(); ctx.arc(b.x1, b.y1, 3 + b.w, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill();
        }
        for (i = 0; i < this.bolts.length; i++) {
            var z = this.bolts[i];
            ctx.globalAlpha = z.life / z.max; ctx.strokeStyle = z.color; ctx.lineWidth = 2; ctx.shadowColor = z.color; ctx.shadowBlur = 10;
            ctx.beginPath(); ctx.moveTo(z.pts[0].x, z.pts[0].y);
            for (k = 1; k < z.pts.length; k++) {
                var a = z.pts[k - 1], c = z.pts[k];
                for (var s = 1; s <= 3; s++) {          // a jagged line: the kink changes every frame, so it crackles
                    var q = s / 3, j = s < 3 ? 7 : 0;
                    ctx.lineTo(a.x + (c.x - a.x) * q + (Math.random() - 0.5) * j, a.y + (c.y - a.y) * q + (Math.random() - 0.5) * j);
                }
            }
            ctx.stroke();
            for (k = 1; k < z.pts.length; k++) { ctx.beginPath(); ctx.arc(z.pts[k].x, z.pts[k].y, 4, 0, Math.PI * 2); ctx.fillStyle = '#ffffff'; ctx.fill(); }
        }
        ctx.globalAlpha = 1; ctx.shadowBlur = 0;
        for (i = 0; i < this.shells.length; i++) {
            var sh = this.shells[i], sd = Math.atan2(sh.ty - sh.y, sh.tx - sh.x);
            ctx.strokeStyle = 'rgba(255,156,60,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x - Math.cos(sd) * 16, sh.y - Math.sin(sd) * 16); ctx.stroke();
            ctx.beginPath(); ctx.arc(sh.x, sh.y, 3.5, 0, Math.PI * 2); ctx.fillStyle = '#ffd9a8'; ctx.shadowColor = '#ff9c3c'; ctx.shadowBlur = 8; ctx.fill();
        }
        ctx.shadowBlur = 0;
        for (i = 0; i < this.particles.length; i++) {
            var p = this.particles[i];
            ctx.globalAlpha = Math.min(1, p.life * 3); ctx.fillStyle = p.color; ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
        ctx.globalAlpha = 1;
    };
    Game.prototype.drawDecals = function (ctx) {          // scorch marks where something big blew up
        for (var i = 0; i < this.decals.length; i++) {
            var d = this.decals[i], a = Math.min(1, d.life / d.max * 2);
            ctx.globalAlpha = a * 0.55; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fillStyle = '#000000'; ctx.fill();
            ctx.globalAlpha = a * 0.35; ctx.strokeStyle = '#ff9c3c'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
    };
    Game.prototype.drawJuice = function (ctx) {
        var i, a;
        for (i = 0; i < this.smoke.length; i++) { var s = this.smoke[i]; ctx.globalAlpha = s.life / s.max * 0.35; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fillStyle = '#8a8fa8'; ctx.fill(); }
        ctx.strokeStyle = '#ffffff'; ctx.shadowColor = CYAN; ctx.shadowBlur = 8;
        for (i = 0; i < this.cuts.length; i++) {          // the mark Iris's blade leaves across an enemy
            var c = this.cuts[i]; a = c.life / c.max; var len = c.r * (1.5 - a * 0.5);
            ctx.globalAlpha = a; ctx.lineWidth = 3 * a + 0.5; ctx.beginPath(); ctx.moveTo(c.x - Math.cos(c.a) * len, c.y - Math.sin(c.a) * len); ctx.lineTo(c.x + Math.cos(c.a) * len, c.y + Math.sin(c.a) * len); ctx.stroke();
        }
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
        for (i = 0; i < this.wrecks.length; i++) {          // a sold tower folds up
            var w = this.wrecks[i], f = 1 - w.life / w.max;
            ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(f * 3); ctx.scale(1 - f * 0.9, 1 - f * 0.9);
            this.drawTower(ctx, { kind: w.kind, x: 0, y: 0, lvl: w.lvl, ang: w.ang, recoil: 0, flash: 0, born: 0 }, Math.max(0.05, 1 - f)); ctx.restore();
        }
    };
    Game.prototype.drawMotes = function (ctx) {
        for (var i = 0; i < this.motes.length; i++) {
            var m = this.motes[i];
            if (m.delay > 0) { continue; }
            var q = 1 - m.life / m.max, f = q * q, u = 1 - f, x = u * u * m.x0 + 2 * u * f * m.mx + f * f * m.x1, y = u * u * m.y0 + 2 * u * f * m.my + f * f * m.y1;
            var q2 = Math.max(0, q - 0.1), f2 = q2 * q2, u2 = 1 - f2;
            ctx.strokeStyle = m.color; ctx.globalAlpha = 0.5; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(u2 * u2 * m.x0 + 2 * u2 * f2 * m.mx + f2 * f2 * m.x1, u2 * u2 * m.y0 + 2 * u2 * f2 * m.my + f2 * f2 * m.y1); ctx.lineTo(x, y); ctx.stroke();
            ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff'; ctx.shadowColor = m.color; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        }
    };
    //  A wave arrives: a band slides across the field with the sector and what is coming.
    Game.prototype.drawIntro = function (ctx) {
        var it = this.intro;
        if (!it) { return; }
        var f = 1 - it.life / it.max, inn = ease(f / 0.18), out = f > 0.8 ? (f - 0.8) / 0.2 : 0, y = TOP + 150, col = it.boss ? MAGENTA : CYAN;
        var x = W / 2 - (1 - inn) * W + out * out * W, hh = 24 * inn;
        ctx.globalAlpha = (1 - out) * 0.8; ctx.fillStyle = '#060816'; ctx.fillRect(0, y - hh, W, hh * 2);
        ctx.globalAlpha = 1 - out; ctx.fillStyle = col; ctx.fillRect(0, y - hh, W, 2); ctx.fillRect(0, y + hh - 2, W, 2);
        if (it.boss) { for (var s = -1; s < 11; s++) { var sx = s * 40 + (this.time * 60) % 40; ctx.fillRect(sx, y - hh - 5, 20, 4); ctx.fillRect(W - sx - 20, y + hh + 1, 20, 4); } }
        text(ctx, it.line, x, y - 7, 24, col, 'center', true);
        text(ctx, it.sub, x, y + 13, 12, '#ffffff');
        ctx.globalAlpha = 1;
    };
    Game.prototype.rangeRing = function (ctx, x, y, range, color, ok) {
        ctx.beginPath(); ctx.arc(x, y, range, 0, Math.PI * 2);
        ctx.fillStyle = ok ? 'rgba(0,240,255,0.07)' : 'rgba(255,0,200,0.07)'; ctx.fill();
        ctx.strokeStyle = color; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.lineDashOffset = -this.time * 12; ctx.stroke();
        ctx.setLineDash([]); ctx.globalAlpha = 1;
    };
    Game.prototype.plate = function (ctx, s, x, y, size, color) {
        ctx.font = 'bold ' + size + 'px ' + FONT;
        var w = ctx.measureText(s).width + 20;
        if (w > W - 110) {         // too wide (it would run under the corner buttons): two lines, split near the middle
            var mid = s.length / 2, cut = -1;
            for (var i = 0; i < s.length; i++) { if (s[i] === ' ' && (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid))) { cut = i; } }
            if (cut > 0) {
                var a = s.slice(0, cut), b = s.slice(cut + 1), w2 = Math.max(ctx.measureText(a).width, ctx.measureText(b).width) + 20;
                x = Math.max(w2 / 2 + 4, Math.min(W - w2 / 2 - 4, x));
                roundRect(ctx, x - w2 / 2, y - size * 1.7, w2, size * 3.4, 8); ctx.fillStyle = 'rgba(6,8,22,0.86)'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
                text(ctx, a, x, y - size * 0.62, size, color); text(ctx, b, x, y + size * 0.78, size, color);
                return;
            }
        }
        x = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x));
        roundRect(ctx, x - w / 2, y - size, w, size * 2, 8); ctx.fillStyle = 'rgba(6,8,22,0.86)'; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
        text(ctx, s, x, y + 1, size, color);
    };
    //  While Nul is on the field it eats the colour of the city: strong when it arrives, then a lasting grey.
    //  Nul itself is drawn again on top, so its magenta is the only colour left on the board besides Iris.
    Game.prototype.drawGrey = function (ctx) {
        if (this.ending === 'rest') {          // Iris rests: Lumen loses its colour, slowly
            var rk = Math.min(0.92, (this.time - this.restAt) / 2.5);
            ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = rk; ctx.fillStyle = '#808080';
            ctx.fillRect(-12, TOP - 12, W + 24, FIELD_B - TOP + 24); ctx.restore(); this.greyOn = false; return;
        }
        var nul = null;
        for (var i = 0; i < this.enemies.length; i++) { if (this.enemies[i].kind === 'nul' && !this.enemies[i].dead) { nul = this.enemies[i]; } }
        this.greyOn = !!nul;
        if (!nul) { return; }
        var a = this.time - this.nulAt, k = a < 0.5 ? a / 0.5 * 0.9 : (a < 2 ? 0.9 - (a - 0.5) / 1.5 * 0.35 : 0.55);
        ctx.save(); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = k; ctx.fillStyle = '#808080';
        ctx.fillRect(-12, TOP - 12, W + 24, FIELD_B - TOP + 24); ctx.restore();
        this.drawEnemy(ctx, nul);
    };
    Game.prototype.drawGuide = function (ctx) {
        var g = this.guide;
        if (!g || this.paused) { return; }
        var pulse = 1 + Math.sin(this.time * 6) * 0.12, x, y, label;
        if (g.step === 'cell' || g.step === 'confirm') { x = cx(g.cell.c); y = cy(g.cell.r); label = tr(g.step === 'cell' ? 'g1' : 'g2'); }
        else if (g.step === 'wave') { x = 58; y = FIELD_B + 81; label = tr('g3'); }
        else if (g.step === 'hero') { x = this.plan.way[2].x; y = this.plan.way[2].y; label = tr('g5'); }
        else { var tw = this.towers[0]; if (!tw) { return; } x = tw.x; y = tw.y; label = tr('g4'); }
        ctx.beginPath(); ctx.arc(x, y, 24 * pulse, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.shadowColor = GOLD; ctx.shadowBlur = 12; ctx.stroke(); ctx.shadowBlur = 0;
        var py = y - 46 < GY + 14 || (this.say && y - 46 < TOP + 70) ? y + 46 : y - 46;
        this.plate(ctx, label, x, py, 14, GOLD);
    };
    Game.prototype.drawHud = function (ctx) {
        ctx.fillStyle = 'rgba(6,8,22,0.92)'; ctx.fillRect(0, 0, W, TOP);
        ctx.fillStyle = 'rgba(0,240,255,0.35)'; ctx.fillRect(0, TOP - 1, W, 1);
        var pad = this.hudPad || 96, t = this.time, q, e = Math.floor(this.energy);
        //  The counters move: they run up or down to the real value, jump when energy lands and show what just changed.
        if (this.seenE == null) { this.seenE = e; this.seenS = this.score; }
        if (e !== this.lastE) {
            var de = this.lastE == null ? 0 : e - this.lastE;
            if (de) { this.eDelta = { v: (this.eDelta && t - this.eDelta.at < 0.5 && (this.eDelta.v > 0) === (de > 0) ? this.eDelta.v : 0) + de, at: t }; }
            this.lastE = e;
        }
        if (this.lives !== this.lastL) { if (this.lastL != null && this.lives < this.lastL) { this.lDelta = { v: this.lives - this.lastL, at: t }; } this.lastL = this.lives; }
        this.seenE += (e - this.seenE) * 0.25; if (Math.abs(e - this.seenE) < 0.6) { this.seenE = e; }
        this.seenS += (this.score - this.seenS) * 0.2; if (Math.abs(this.score - this.seenS) < 1) { this.seenS = this.score; }
        var lh = t - this.lHit, lx = lh < 0.4 ? Math.sin(lh * 60) * 3 * (1 - lh / 0.4) : 0;
        text(ctx, '♥ ' + this.lives, 10 + lx, 15, lh < 0.4 ? 18 : 15, lh < 0.4 || this.lives <= this.maxLives * 0.35 ? MAGENTA : GREEN, 'left');
        if (this.lDelta && (q = (t - this.lDelta.at) / 0.9) < 1) { ctx.globalAlpha = 1 - q; text(ctx, String(this.lDelta.v), 58, 15 + q * 5, 13, MAGENTA, 'left'); ctx.globalAlpha = 1; }
        var ed = t - this.eDeny, ex = ed < 0.35 ? Math.sin(ed * 70) * 3 * (1 - ed / 0.35) : 0, es = '⚡ ' + num(Math.round(this.seenE));
        text(ctx, es, 10 + ex, 33, t - this.ePop < 0.16 ? 17.5 : 15, ed < 0.35 ? MAGENTA : GOLD, 'left', true);
        var ew = ctx.measureText(es).width;
        if (this.eDelta && (q = (t - this.eDelta.at) / 0.9) < 1) { ctx.globalAlpha = 1 - q * q; text(ctx, (this.eDelta.v > 0 ? '+' : '') + this.eDelta.v, 16 + ew, 33 + (this.eDelta.v > 0 ? -q * 5 : q * 5), 12, this.eDelta.v > 0 ? GREEN : '#ff8ad8', 'left'); ctx.globalAlpha = 1; }
        text(ctx, tr('wave', { n: Math.max(1, this.waveNo), t: TOTAL_WAVES }), (W - pad) / 2 + 20, 15, 13, '#ffffff');
        text(ctx, num(Math.round(this.seenS)), (W - pad) / 2 + 20, 33, 15, CYAN);
    };
    Game.prototype.drawBar = function (ctx) {
        ctx.fillStyle = 'rgba(6,8,22,0.95)'; ctx.fillRect(0, FIELD_B, W, BAR);
        ctx.fillStyle = 'rgba(0,240,255,0.35)'; ctx.fillRect(0, FIELD_B, W, 1);
        var bs = this.barButtons(), self = this;
        var one = function (b) {
            var color = CYAN, dim = false, l1 = '', l2 = '';
            if (b.id === 'kind') {
                var T = TOWERS[b.kind]; color = T.color; dim = self.energy < T.cost;
                roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fillStyle = b.on ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.03)'; ctx.fill();
                ctx.strokeStyle = color; ctx.lineWidth = b.on ? 2.5 : 1; ctx.globalAlpha = dim ? 0.4 : 1; ctx.stroke();
                self.drawTower(ctx, { kind: b.kind, x: b.x + 22, y: b.y + 24, lvl: 0, ang: -Math.PI / 2, recoil: 0, flash: 0, born: 0 }, dim ? 0.4 : 1);
                ctx.globalAlpha = dim ? 0.5 : 1;
                text(ctx, tr(b.kind), b.x + 64, b.y + 17, 12, '#ffffff');
                text(ctx, '⚡' + T.cost, b.x + 64, b.y + 36, 13, GOLD);
                ctx.globalAlpha = 1; return;
            }
            if (b.id === 'up') {
                var tw = self.grid[self.sel.c + ',' + self.sel.r];
                if (!tw) { return; }
                var dNow = Math.round(TOWERS[tw.kind].dmg * LVL_DMG[tw.lvl - 1]);
                if (tw.lvl >= MAX_LVL) { l1 = tr('max'); l2 = tr('dmgW') + ' ' + dNow; dim = true; }
                else { var uc = self.upCost(tw); l1 = tr('up') + ' ⚡' + uc; l2 = tr('dmgW') + ' ' + dNow + ' → ' + Math.round(TOWERS[tw.kind].dmg * LVL_DMG[tw.lvl]); dim = self.energy < uc; }
                color = GOLD;
            } else if (b.id === 'aim') {
                var ta = self.grid[self.sel.c + ',' + self.sel.r];
                if (!ta) { return; }
                color = TOWERS[ta.kind].color; l2 = tr('aim');
                if (ta.kind === 'frost') { l1 = tr('area'); dim = true; } else { l1 = '◎ ' + tr(MODES[ta.mode]); }
            } else if (b.id === 'sell') {
                var ts = self.grid[self.sel.c + ',' + self.sel.r];
                if (!ts) { return; }
                l1 = tr('sell') + ' +' + Math.floor(ts.spent * SELL); color = MAGENTA;
                l2 = num(Math.round(ts.dealt)) + ' ' + tr('dealt') + ' · ' + ts.kills + ' ' + tr('kills');
            } else if (b.id === 'wave') {
                color = GREEN;
                if (self.wave || self.waveNo >= TOTAL_WAVES) { l1 = tr('inWave', { n: Math.min(self.waveNo, TOTAL_WAVES) }); dim = true; }
                else if (self.waveNo === 0) { l1 = tr('waveBtn', { n: 1 }); }
                else { l1 = tr('waveBtn', { n: self.waveNo + 1 }); l2 = tr('waveIn', { s: Math.ceil(self.count), b: self.callBonus() }); }
            } else if (b.id === 'nova' || b.id === 'push' || b.id === 'gate') {
                color = b.id === 'nova' ? CYAN : (b.id === 'push' ? GOLD : GREEN); dim = self.hero.power < HERO.cost[b.id];
                l1 = (b.id === 'nova' ? '✦ ' : (b.id === 'push' ? '⇤ ' : '↺ ')) + tr(b.id); l2 = String(HERO.cost[b.id]);
            } else { l1 = '▶▶ x' + self.speed; color = self.speed === 2 ? GOLD : '#b0b0c0'; }
            ctx.globalAlpha = dim ? 0.45 : 1;
            var skill = b.id === 'nova' || b.id === 'push' || b.id === 'gate', hot = !dim && (skill || (b.id === 'wave' && !self.wave));
            roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill();
            if (skill && dim) {          // a skill that is not ready fills up as the power comes back
                var fr = Math.min(1, self.hero.power / HERO.cost[b.id]); ctx.fillStyle = color; ctx.globalAlpha = 0.2; ctx.fillRect(b.x + 2, b.y + b.h - 2 - (b.h - 4) * fr, b.w - 4, (b.h - 4) * fr);
                ctx.globalAlpha = 0.45; roundRect(ctx, b.x, b.y, b.w, b.h, 8);
            }
            if (hot) { ctx.shadowColor = color; ctx.shadowBlur = 7 + 5 * Math.sin(self.time * 4 + b.x); }          // ready: it glows
            ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke(); ctx.shadowBlur = 0;
            var low = b.h < 40;
            text(ctx, l1, b.x + b.w / 2, b.y + (l2 ? b.h / 2 - (low ? 6 : 9) : b.h / 2 + 1), low ? 11.5 : 13, color);
            if (l2) { text(ctx, l2, b.x + b.w / 2, b.y + b.h / 2 + (low ? 8 : 11), low ? 10 : 11, '#b0b0c0'); }
            ctx.globalAlpha = 1;
        };
        bs.forEach(function (b) {          // a pressed button sinks and flashes; one that cannot be used shakes in red
            var pq = self.press && self.press.id === b.id + (b.kind || '') ? (self.time - self.press.at) / 0.25 : 1;
            ctx.save();
            if (pq < 1) { var ps = 1 - 0.08 * (1 - pq), px = self.press.bad ? Math.sin(pq * 25) * 4 * (1 - pq) : 0; ctx.translate(b.x + b.w / 2 + px, b.y + b.h / 2); ctx.scale(ps, ps); ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2); }
            one(b);
            if (pq < 1) { ctx.globalAlpha = 0.32 * (1 - pq); roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fillStyle = self.press.bad ? MAGENTA : '#ffffff'; ctx.fill(); }
            ctx.restore();
        });
        //  Iris's power: one meter over her three skills, with a notch at each price. What a skill just spent fades in white.
        var pw = this.hero.power / HERO.max, py = FIELD_B + 59.5, pt = this.time, pq2;
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(116, py, 206, 3);
        if (this.pGhost && (pq2 = (pt - this.pGhost.at) / 0.6) < 1 && this.pGhost.from / HERO.max > pw) { ctx.globalAlpha = 1 - pq2; ctx.fillStyle = '#ffffff'; ctx.fillRect(116 + 206 * pw, py - 1, 206 * (this.pGhost.from / HERO.max - pw), 5); ctx.globalAlpha = 1; }
        ctx.fillStyle = pt - this.pDeny < 0.3 ? MAGENTA : CYAN; ctx.fillRect(116, py, 206 * pw, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        [HERO.cost.push, HERO.cost.nova, HERO.cost.gate].forEach(function (c) { ctx.fillRect(116 + 206 * c / HERO.max - 0.5, py - 1.5, 1.5, 6); });
    };
    Game.prototype.drawTitle = function (ctx) {
        if (!(window.NeonStage && window.NeonStage.cover && window.NeonStage.cover(ctx, 0, TOP, W, FIELD_B - TOP, 0.5))) {
            ctx.fillStyle = 'rgba(6,8,22,0.72)'; ctx.fillRect(0, 0, W, H);
        }
        text(ctx, 'NEON', W / 2, 150, 50, MAGENTA, 'center', true);
        text(ctx, 'BASTION', W / 2, 202, 50, CYAN, 'center', true);
        text(ctx, tr('tag'), W / 2, 246, 14, '#ffffff');
        text(ctx, VERSION, W - 8, FIELD_B - 10, 10, '#667', 'right');
        text(ctx, tr('sub'), W / 2, 266, 13, '#b0b0c0');
        if (D && I) { text(ctx, tr('daily', { n: D.challengeNumber(), date: I.shortDate(D.today()) }), W / 2, 292, 13, GOLD); }
        //  A small live demo: one of each tower.
        var self = this;
        ORDER.forEach(function (k, i) { self.drawTower(ctx, { kind: k, x: 95 + i * 70, y: 345, lvl: 1, ang: -Math.PI / 2 + Math.sin(self.time * 1.5 + i) * 0.6, recoil: 0, flash: 0, born: 0 }); text(ctx, tr(k), 95 + i * 70, 376, 11, '#b0b0c0'); });
        this.levelButtons().forEach(function (b) {
            var on = b.key === self.level;
            roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fillStyle = on ? 'rgba(0,240,255,0.18)' : 'rgba(255,255,255,0.04)'; ctx.fill();
            ctx.strokeStyle = on ? CYAN : '#556'; ctx.lineWidth = on ? 2 : 1; ctx.stroke();
            text(ctx, I ? I.t('level.' + b.key) : b.key, b.x + b.w / 2, b.y + b.h / 2 + 1, 14, on ? '#ffffff' : '#b0b0c0');
        });
        ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(this.time * 3));
        text(ctx, tr('start', { l: I ? I.t('level.' + this.level) : this.level }), W / 2, 500, 16, '#ffffff');
        ctx.globalAlpha = 1;
    };
    Game.prototype.draw = function () {
        var ctx = this.ctx, i;
        if (!ctx) { return; }
        ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
        ctx.fillStyle = '#070918'; ctx.fillRect(0, 0, W, H);
        ctx.save();
        if (this.fx.shake > 0) { ctx.translate((Math.random() - 0.5) * this.fx.mag, (Math.random() - 0.5) * this.fx.mag); }
        //  The floor: a faint grid; free cells get a small corner mark so the board reads as "tappable".
        ctx.strokeStyle = 'rgba(0,240,255,0.07)'; ctx.lineWidth = 1; ctx.beginPath();
        for (i = 0; i <= COLS; i++) { ctx.moveTo(i * CELL + 0.5, GY); ctx.lineTo(i * CELL + 0.5, GY + ROWS * CELL); }
        for (i = 0; i <= ROWS; i++) { ctx.moveTo(0, GY + i * CELL + 0.5); ctx.lineTo(W, GY + i * CELL + 0.5); }
        ctx.stroke();
        this.drawBackdrop(ctx);
        this.drawPath(ctx);
        this.drawPortal(ctx);
        this.drawDecals(ctx);
        this.drawCore(ctx);
        if (this.state !== 'title' && this.state !== 'story') {
            //  Selected tower: its range. Ghost: where the chosen tower would go, and what it would cover.
            if (this.sel && this.grid[this.sel.c + ',' + this.sel.r]) {
                var st = this.grid[this.sel.c + ',' + this.sel.r];
                this.rangeRing(ctx, st.x, st.y, TOWERS[st.kind].range * LVL_RANGE[st.lvl - 1] * ease((this.time - this.selAt) / 0.22), TOWERS[st.kind].color, true);
                ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; corners(ctx, st.x, st.y, 20 + Math.sin(this.time * 6) * 1.5, 7);
            }
            if (this.ghost) {
                var gx = cx(this.ghost.c), gy = cy(this.ghost.r), ok = this.energy >= TOWERS[this.kind].cost;
                this.rangeRing(ctx, gx, gy, TOWERS[this.kind].range * ease((this.time - this.ghostAt) / 0.22), ok ? TOWERS[this.kind].color : MAGENTA, ok);
                roundRect(ctx, gx - 18, gy - 18, 36, 36, 6); ctx.strokeStyle = ok ? GREEN : MAGENTA; ctx.lineWidth = 2; ctx.stroke();
                this.drawTower(ctx, { kind: this.kind, x: gx, y: gy, lvl: 0, ang: -Math.PI / 2, recoil: 0, flash: 0, born: 0 }, 0.5 + 0.15 * Math.sin(this.time * 6));
            }
            for (i = 0; i < this.towers.length; i++) { this.drawTower(ctx, this.towers[i]); }
            if (this.gate) {          // the detour: a green gate on the path and where it lets them out
                var gt = this.gate, sp = this.time * 4;
                ctx.strokeStyle = GREEN; ctx.shadowColor = GREEN; ctx.shadowBlur = 12; ctx.lineWidth = 3;
                ctx.beginPath(); ctx.arc(gt.x, gt.y, 15, sp, sp + Math.PI * 1.5); ctx.stroke();
                ctx.beginPath(); ctx.arc(gt.x, gt.y, 15, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gt.life / HERO.gateFor); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6; ctx.arc(gt.x, gt.y, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * gt.life / HERO.gateFor); ctx.stroke(); ctx.globalAlpha = 1;
                ctx.shadowBlur = 0; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.5; ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.moveTo(gt.x, gt.y); ctx.lineTo(gt.bx, gt.by); ctx.stroke(); ctx.setLineDash([]);
                ctx.beginPath(); ctx.arc(gt.bx, gt.by, 9, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
            }
            for (i = 0; i < this.deaths.length; i++) { this.drawDeath(ctx, this.deaths[i]); }
            for (i = 0; i < this.enemies.length; i++) { this.drawEnemy(ctx, this.enemies[i]); }
            this.drawGrey(ctx);
            this.drawHero(ctx);
            this.drawEffects(ctx);
            this.drawJuice(ctx);
            for (i = 0; i < this.streaks.length; i++) {          // where a skill moved or hit something
                var sk = this.streaks[i], sa = sk.life / sk.max;
                ctx.globalAlpha = sa; ctx.strokeStyle = sk.color; ctx.lineWidth = 2.5; ctx.shadowColor = sk.color; ctx.shadowBlur = 8;
                var f0 = sk.fly ? (1 - sa) * 0.7 : 0, f1 = sk.fly ? Math.min(1, f0 + 0.4) : 1;          // wind lines travel outward
                ctx.beginPath(); ctx.moveTo(sk.x0 + (sk.x1 - sk.x0) * f0, sk.y0 + (sk.y1 - sk.y0) * f0); ctx.lineTo(sk.x0 + (sk.x1 - sk.x0) * f1, sk.y0 + (sk.y1 - sk.y0) * f1); ctx.stroke();
                if (sk.arrow) { var an = Math.atan2(sk.y1 - sk.y0, sk.x1 - sk.x0); ctx.beginPath(); ctx.moveTo(sk.x1, sk.y1); ctx.lineTo(sk.x1 - Math.cos(an - 0.5) * 9, sk.y1 - Math.sin(an - 0.5) * 9); ctx.moveTo(sk.x1, sk.y1); ctx.lineTo(sk.x1 - Math.cos(an + 0.5) * 9, sk.y1 - Math.sin(an + 0.5) * 9); ctx.stroke(); }
            }
            ctx.globalAlpha = 1; ctx.shadowBlur = 0;
            if (this.banner) { ctx.globalAlpha = Math.min(1, this.banner.life * 2); this.plate(ctx, this.banner.line, W / 2, TOP + (this.say ? 66 : 56), 12.5, this.banner.color); ctx.globalAlpha = 1; }
            for (i = 0; i < this.texts.length; i++) {
                var tx = this.texts[i];
                ctx.globalAlpha = Math.min(1, tx.life / tx.max * 2);
                if (tx.big) { text(ctx, tx.text, tx.x, tx.y, 30, tx.color, 'center', true); } else { text(ctx, tx.text, tx.x, tx.y, tx.small ? 11 : 14, tx.color); }
            }
            ctx.globalAlpha = 1;
            if (this.say) { ctx.globalAlpha = Math.min(1, this.say.life * 2); this.plate(ctx, this.say.line, W / 2, TOP + 26, 12.5, this.say.color); ctx.globalAlpha = 1; }
            this.drawIntro(ctx);
            this.drawGuide(ctx);
            this.drawOffer(ctx);
        }
        ctx.restore();
        if (this.state === 'play' && this.lives <= this.maxLives * 0.35) {          // few lives left: the edges of the field pulse
            var vy = (TOP + FIELD_B) / 2, vg = ctx.createRadialGradient(W / 2, vy, 150, W / 2, vy, 370);
            vg.addColorStop(0, 'rgba(255,0,200,0)'); vg.addColorStop(1, 'rgba(255,0,200,' + (0.16 + 0.08 * Math.sin(this.time * 5)).toFixed(3) + ')');
            ctx.fillStyle = vg; ctx.fillRect(0, TOP, W, FIELD_B - TOP);
        }
        if (this.fx.flash > 0) { ctx.globalAlpha = this.fx.flash * 1.2; ctx.fillStyle = this.fx.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
        if (this.state === 'title') { this.drawTitle(ctx); return; }
        if (this.state === 'story') { this.drawStory(ctx); return; }
        this.drawHud(ctx); this.drawBar(ctx); this.drawMotes(ctx);
        var nf = this.time - this.nulAt;
        if (nf < 1.6 && this.greyOn && !calm()) {          // the HUD flickers as Nul comes in
            if (Math.random() < 0.45) { ctx.fillStyle = 'rgba(6,8,22,0.82)'; ctx.fillRect(0, 0, W, TOP); }
            ctx.fillStyle = MAGENTA; ctx.globalAlpha = 0.6; ctx.fillRect(0, Math.random() * TOP, W, 2); ctx.fillRect(0, FIELD_B + Math.random() * BAR, W, 1.5); ctx.globalAlpha = 1;
        }
        if (this.paused) {
            ctx.fillStyle = 'rgba(6,8,22,0.8)'; ctx.fillRect(0, 0, W, H);
            text(ctx, tr('paused'), W / 2, 260, 34, CYAN, 'center', true);
            text(ctx, tr('resume'), W / 2, 310, 16, '#ffffff');
            roundRect(ctx, 130, 400, 140, 40, 8); ctx.strokeStyle = MAGENTA; ctx.lineWidth = 1.5; ctx.stroke();
            text(ctx, tr('giveUp'), W / 2, 421, 14, MAGENTA);
        }
    };

    Game.prototype.frame = function (now) {
        var self = this;
        if (this.last == null) { this.last = now; }
        var elapsed = Math.min((now - this.last) / 1000, 0.1);
        this.last = now;
        if (!this.paused) {
            this.acc = (this.acc || 0) + elapsed * (this.state === 'play' ? this.speed : 1);
            while (this.acc >= STEP) { this.update(STEP); this.acc -= STEP; }
            //  A later hint, once: when the first upgrade is affordable.
            if (!this.guide && this.state === 'play' && this.waveNo >= 2 && this.towers.length && !this.stats.upgrades && !this.hinted && this.energy >= this.upCost(this.towers[0])) {
                this.hinted = true; this.guide = { step: 'upgrade' };
                var g = this; setTimeout(function () { if (g.guide && g.guide.step === 'upgrade') { g.guide = null; } }, 6000);
            }
        } else { this.time += elapsed; }
        this.draw();
        window.requestAnimationFrame(function (n) { self.frame(n); });
    };
    Game.prototype.start = function () {
        var self = this;
        if (window.PortalSDK && window.PortalSDK.on) {
            window.PortalSDK.on('PAUSE', function () { self.pause(); });
            window.PortalSDK.on('RESUME', function () { self.resume(); });
        }
        this.announce();
        window.requestAnimationFrame(function (n) { self.frame(n); });
    };

    window.NeonBastion = { Game: Game, dayPlan: dayPlan, TOWERS: TOWERS, ENEMIES: ENEMIES, LEVELS: LEVELS, W: W, H: H, CELL: CELL, COLS: COLS, ROWS: ROWS, GY: GY, STEP: STEP, TOTAL_WAVES: TOTAL_WAVES, cx: cx, cy: cy };
})();
