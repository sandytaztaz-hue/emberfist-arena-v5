// engine.js — the fight itself: physics, hitboxes, rounds, timer, meter, combos.
// One job: advance the match one frame at a time and resolve what hits what.
// It knows nothing about drawing or keys.
(function (global) {
  'use strict';

  var GRAVITY = 0.7;
  var GROUND_Y = 600;          // dock surface, canvas px
  var FLOOR_LEFT = 70;         // fighters may not walk off the pier
  var FLOOR_RIGHT = 1210;
  var ROUND_TIME = 60 * 60;    // 60 seconds at 60 fps
  var MAX_HP = 100;
  var MAX_METER = 100;
  var COMBO_WINDOW = 100;      // frames a combo stays alive
  var INTRO_FRAMES = 95;       // "ROUND 1 — FIGHT!" banner time
  var KO_FRAMES = 170;         // K.O. pose holds before the next round

  function newFighter(index, x, facing) {
    var def = global.EmberFighters.fighterDef(index);
    return {
      index: index, def: def, x: x, y: 0, vx: 0, vy: 0,
      facing: facing, onGround: true,
      hp: MAX_HP, ghostHp: MAX_HP, meter: 0, wins: 0,
      state: 'idle', stateT: 0,
      attack: null, attackT: 0, attackHasHit: false,
      blocking: false, blockstun: 0, hitstun: 0,
      combo: 0, comboT: 0,
      walkCycle: 0, guardFlash: 0, launchSpin: 0
    };
  }

  function newMatch(stage) {
    return {
      stage: stage || 'docks',
      phase: 'title',           // title | select | intro | fight | ko | results
      phaseT: 0,
      round: 1, winsNeeded: 2,
      timer: ROUND_TIME,
      fighters: [newFighter(0, 430, 1), newFighter(1, 850, -1)],
      hitstop: 0, shake: 0,
      banner: null, bannerT: 0, // { text, sub, color }
      floats: [],               // floating damage text { x, y, text, color, t, big }
      sparks: [],               // impact particles { x, y, vx, vy, t, life, color, size }
      projectiles: [],          // { x, y, vx, owner, t }
      koWinner: -1, roundWinner: -1,
      stats: {
        damage: [0, 0], hits: [0, 0], bestCombo: [0, 0],
        blocks: [0, 0], supers: [0, 0]
      },
      frozen: false,            // staged screenshot mode: render only, never advance
      stageLabel: 'THE BURNING DOCKS',
      resultStageName: 'The Sunken Pier'
    };
  }

  function resetRound(match) {
    match.fighters[0] = newFighter(0, 430, 1);
    match.fighters[1] = newFighter(1, 850, -1);
    match.fighters[0].wins = match._wins0 || 0;
    match.fighters[1].wins = match._wins1 || 0;
    match.timer = ROUND_TIME;
    match.hitstop = 0; match.shake = 0;
    match.floats = []; match.sparks = []; match.projectiles = [];
    match.koWinner = -1; match.roundWinner = -1;
    match.banner = null; match.bannerT = 0;
  }

  function rememberWins(match) {
    match._wins0 = match.fighters[0].wins;
    match._wins1 = match.fighters[1].wins;
  }

  function startMatch(match) {
    match._wins0 = 0; match._wins1 = 0;
    match.round = 1;
    resetRound(match);
    match.phase = 'intro';
    match.phaseT = 0;
    match.banner = { text: 'ROUND 1', sub: 'FIGHT!', color: '#ffd23e' };
    match.bannerT = 0;
  }

  function startRound(match, n) {
    rememberWins(match);
    match.round = n;
    resetRound(match);
    match.phase = 'intro';
    match.phaseT = 0;
    match.banner = { text: 'ROUND ' + n, sub: 'FIGHT!', color: '#ffd23e' };
    match.bannerT = 0;
  }

  function bodyBox(f) {
    // Hurtbox: centred on x, from feet up to head height.
    var h = f.def.height;
    return { x: f.x - f.def.width / 2, y: GROUND_Y - f.y - h, w: f.def.width, h: h };
  }

  function attackBox(f, move) {
    var reach = move.range;
    var front = f.x + (f.facing > 0 ? f.def.width / 2 : -f.def.width / 2);
    var x = f.facing > 0 ? front : front - reach;
    var top = GROUND_Y - f.y - f.def.height + 26;
    var h = move.id === 'uppercut' ? 150 : 92;
    if (move.kind === 'burst') { top = GROUND_Y - f.y - f.def.height - 10; h = f.def.height + 40; }
    return { x: x, y: top, w: reach, h: h };
  }

  function boxesOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function addFloat(match, x, y, text, color, big) {
    match.floats.push({ x: x, y: y, text: text, color: color || '#ffffff', t: 0, big: !!big });
    if (match.floats.length > 14) match.floats.shift();
  }

  function addSparks(match, x, y, color, n, speed) {
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + 0.35;
      var s = (speed || 5) * (0.5 + ((i * 37) % 10) / 14);
      match.sparks.push({
        x: x, y: y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5,
        t: 0, life: 22 + ((i * 13) % 14), color: color, size: 2 + ((i * 7) % 4)
      });
    }
    if (match.sparks.length > 220) match.sparks.splice(0, match.sparks.length - 220);
  }

  function addFlames(match, x, y, n) {
    for (var i = 0; i < n; i++) {
      match.sparks.push({
        x: x + (((i * 53) % 90) - 45), y: y + (((i * 29) % 30) - 10),
        vx: (((i * 17) % 5) - 2) * 0.4, vy: -2 - ((i * 11) % 3),
        t: 0, life: 26 + ((i * 19) % 18),
        color: i % 3 === 0 ? '#ffd23e' : (i % 3 === 1 ? '#ff7a1a' : '#ff4d00'),
        size: 4 + ((i * 7) % 6), flame: true
      });
    }
  }

  function canAct(f) {
    return f.state === 'idle' || f.state === 'walk' || f.state === 'block' || f.state === 'crouch';
  }

  function tryAttack(match, fi, moveId) {
    var f = match.fighters[fi];
    var move = global.EmberFighters.moveOf(f.def.key, moveId);
    if (!move) return false;
    if (move.meterCost > 0 && f.meter < move.meterCost) return false;
    if (move.kind === 'air' && f.onGround) return false;
    if (move.kind !== 'air' && !f.onGround) return false;
    if (match.phase !== 'fight') return false;
    if (match.hitstop > 0) return false;
    if (!canAct(f) && f.state !== 'jump') return false;
    if (move.meterCost > 0) {
      f.meter -= move.meterCost;
      match.stats.supers[fi]++;
    }
    f.attack = move;
    f.attackT = 0;
    f.attackHasHit = false;
    f.state = 'attack';
    f.stateT = 0;
    if (move.kind === 'air') {
      // Dive / drop: slam downward, keep the horizontal drift.
      f.vy = 3.5;
      f.vx = f.facing * (f.def.key === 'kara' ? 4.2 : 2.6);
    } else {
      f.vx = 0;
    }
    return true;
  }

  function applyHit(match, attacker, defender, move, blocked) {
    var ai = attacker.index, di = defender.index;
    var dmg = blocked ? (move.crushGuard ? Math.ceil(move.damage * 0.5) : move.chip) : move.damage;
    defender.hp = Math.max(0, defender.hp - dmg);
    match.stats.damage[ai] += dmg;
    if (blocked) {
      match.stats.blocks[di]++;
      defender.blockstun = move.crushGuard ? 26 : 12;
      defender.guardFlash = 10;
      addSparks(match, defender.x - defender.facing * defender.def.width * 0.6,
        GROUND_Y - defender.y - defender.def.height * 0.62, '#9fd8ff', 7, 4);
    } else {
      match.stats.hits[ai]++;
      attacker.combo++;
      attacker.comboT = COMBO_WINDOW;
      if (attacker.combo > match.stats.bestCombo[ai]) match.stats.bestCombo[ai] = attacker.combo;
      attacker.meter = Math.min(MAX_METER, attacker.meter + move.meterGain);
      defender.meter = Math.min(MAX_METER, defender.meter + Math.round(move.damage * 0.4));
      var hitX = defender.x - defender.facing * defender.def.width * 0.4;
      var hitY = GROUND_Y - defender.y - defender.def.height * 0.66;
      addSparks(match, hitX, hitY, attacker.def.key === 'kara' ? '#ff7a1a' : '#8fe0f2',
        move.damage >= 12 ? 16 : 10, 6);
      if (move.id === 'burst') addFlames(match, hitX, hitY + 30, 18);
      addFloat(match, hitX, hitY - 26, '-' + dmg, '#ffe9a8', move.damage >= 12);
      if (attacker.combo >= 2) {
        addFloat(match, attacker.x, GROUND_Y - attacker.y - attacker.def.height - 34,
          attacker.combo + ' HITS!', '#ffd23e', true);
      }
      if (move.launch > 0) {
        defender.vy = -move.launch * defender.def.weight * 1.35;
        defender.vx = attacker.facing * move.knockback * 0.9;
        defender.onGround = false;
        defender.state = 'launched';
        defender.stateT = 0;
        defender.launchSpin = attacker.facing;
      } else {
        defender.vx = attacker.facing * move.knockback;
        defender.hitstun = 10 + move.damage;
        if (defender.onGround) { defender.state = 'hit'; defender.stateT = 0; }
      }
      match.shake = move.damage >= 12 ? 7 : 4;
    }
    match.hitstop = move.hitstop;
    if (defender.hp <= 0) {
      endRound(match, ai);
    }
  }

  function resolveAttackHit(match, f, move) {
    if (f.attackHasHit) return;
    var foe = match.fighters[1 - f.index];
    if (foe.state === 'ko') return;
    var box = attackBox(f, move);
    if (move.kind === 'burst') {
      // Flame explosion: hits anyone inside the wide box, even through the air.
      if (boxesOverlap(box, bodyBox(foe))) {
        f.attackHasHit = true;
        applyHit(match, f, foe, move, foe.blocking && foe.onGround);
      }
      return;
    }
    if (!boxesOverlap(box, bodyBox(foe))) return;
    // A launched foe can still be juggled; a blocking foe only blocks on the ground.
    var blocked = foe.blocking && foe.onGround && foe.state !== 'launched';
    // Blocking only works when the foe faces the attacker.
    if (blocked && foe.facing !== -f.facing) blocked = false;
    f.attackHasHit = true;
    applyHit(match, f, foe, move, blocked);
  }

  function fireProjectile(match, f) {
    var px = f.x + f.facing * (f.def.width / 2 + 26);
    match.projectiles.push({
      x: px, y: GROUND_Y - f.y - f.def.height * 0.6,
      vx: f.facing * 7.5, owner: f.index, t: 0
    });
    global.EmberAudio.sfx('toss');
  }

  function endRound(match, winnerIndex) {
    if (match.phase !== 'fight') return;
    match.phase = 'ko';
    match.phaseT = 0;
    match.roundWinner = winnerIndex;
    match.koWinner = winnerIndex;
    var loser = match.fighters[1 - winnerIndex];
    var winner = match.fighters[winnerIndex];
    match.fighters[winnerIndex].wins++;
    rememberWins(match);
    loser.state = 'ko'; loser.stateT = 0;
    loser.hp = 0; loser.ghostHp = 0;
    loser.vx = 0; loser.vy = 0; loser.y = 0;
    winner.state = 'win'; winner.stateT = 0;
    winner.attack = null;
    match.banner = { text: 'K.O.', sub: winner.def.name + ' WINS — THE DOCKS ARE HERS!'.replace('THE DOCKS ARE HERS!', winner.def.key === 'kara' ? 'THE DOCKS ARE HERS!' : 'THE TIDE PREVAILS!'), color: '#ff5340' };
    match.bannerT = 0;
    match.shake = 10;
    global.EmberAudio.sfx('ko');
  }

  function decideTimeout(match) {
    var a = match.fighters[0], b = match.fighters[1];
    if (a.hp === b.hp) {
      // Draw: replay the round, no win awarded.
      match.phase = 'intro'; match.phaseT = 0;
      match.banner = { text: 'DRAW', sub: 'ROUND ' + match.round + ' AGAIN', color: '#ffd23e' };
      match.bannerT = 0;
      resetRound(match);
      match.phase = 'intro'; match.phaseT = 0;
      return;
    }
    endRound(match, a.hp > b.hp ? 0 : 1);
  }

  function stepFighter(match, f, foe, input) {
    f.stateT++;
    if (f.state === 'ko' || f.state === 'win') return;

    // Hitstop freezes everyone; handled by the caller.
    if (f.blockstun > 0) f.blockstun--;
    if (f.hitstun > 0) f.hitstun--;
    if (f.guardFlash > 0) f.guardFlash--;
    if (f.comboT > 0) {
      f.comboT--;
      if (f.comboT === 0) f.combo = 0;
    }
    // Ghost (damage-lag) health bar drains toward real hp.
    if (f.ghostHp > f.hp) f.ghostHp = Math.max(f.hp, f.ghostHp - 0.35);

    var move = f.attack;
    if (f.state === 'attack' && move) {
      f.attackT++;
      var t = f.attackT;
      if (t >= move.startup && t < move.startup + move.active) {
        if (move.kind === 'projectile' && !f.attackHasHit) {
          f.attackHasHit = true;
          fireProjectile(match, f);
        } else if (move.kind !== 'projectile') {
          resolveAttackHit(match, f, move);
        }
      }
      var total = move.startup + move.active + move.recovery;
      if (f.onGround && t >= total) {
        f.attack = null; f.state = 'idle'; f.stateT = 0;
      } else if (!f.onGround && move.kind === 'air' && t >= move.startup + 4) {
        // Air attack stays live until landing; the pose holds.
      }
      if (!f.onGround && move.kind !== 'air') {
        // Attacking in the air without an air move is impossible; keep falling.
      }
    } else if (f.state === 'hit' && f.hitstun <= 0) {
      f.state = 'idle'; f.stateT = 0;
    } else if (f.state === 'launched') {
      f.launchSpin += 0.0; // tilt is drawn from vy; spin kept for the pose
      if (f.onGround) { f.state = 'hit'; f.stateT = 0; f.hitstun = 14; }
    }

    // Steering: only when free on the ground.
    var free = canAct(f) && f.state !== 'attack';
    if (free && f.onGround && f.blockstun <= 0 && f.hitstun <= 0) {
      // Face the foe while idle on the ground.
      f.facing = foe.x >= f.x ? 1 : -1;
      f.blocking = !!input.block;
      if (input.block) {
        f.state = 'block';
      } else if (input.move !== 0) {
        f.state = 'walk';
        f.walkCycle += 1;
        f.x += input.move * f.def.walkSpeed;
        f.facing = input.move > 0 ? 1 : -1;
        if (Math.abs(foe.x - f.x) < (f.def.width + foe.def.width) / 2 + 6) {
          // Bodies push apart; nobody walks through the foe.
          f.x = foe.x + Math.sign(f.x - foe.x || 1) * ((f.def.width + foe.def.width) / 2 + 6);
        }
      } else {
        f.state = 'idle';
      }
      if (input.jump) {
        f.vy = f.def.jumpVel;
        f.onGround = false;
        f.state = 'jump';
        f.stateT = 0;
        f.blocking = false;
      }
    } else if (!f.onGround && (f.state === 'jump' || f.state === 'attack')) {
      // Air drift.
      if (input.move !== 0 && f.state === 'jump') f.x += input.move * f.def.walkSpeed * 0.7;
    }

    // Vertical physics.
    if (!f.onGround) {
      f.vy += GRAVITY;
      f.y -= f.vy; // y is height above the dock; vy negative = rising
      if (f.state === 'attack' && f.attack && f.attack.kind === 'air') {
        f.vy = Math.max(f.vy, 3.2); // dive / drop keeps falling fast
      }
      if (f.y <= 0) {
        f.y = 0; f.vy = 0; f.onGround = true;
        if (f.state === 'attack' && f.attack && f.attack.kind === 'air') {
          // Landing an air attack: shockwave + recovery.
          addSparks(match, f.x, GROUND_Y - 6, '#c9a227', 10, 4);
          match.shake = Math.max(match.shake, 4);
          if (f.attack.id === 'drop') {
            // Anchor Drop shakes the pier and hits a grounded foe standing close.
            var foeBox = bodyBox(foe);
            if (foe.onGround && Math.abs(foe.x - f.x) < 120) {
              var mv = global.EmberFighters.moveOf(f.def.key, 'drop');
              if (!f.attackHasHit) { f.attackHasHit = true; applyHit(match, f, foe, mv, foe.blocking); }
            }
          }
          f.attack = null; f.state = 'idle'; f.stateT = 0;
        } else if (f.state === 'jump' || f.state === 'launched') {
          if (f.state === 'launched') { f.state = 'hit'; f.stateT = 0; f.hitstun = 14; }
          else { f.state = 'idle'; f.stateT = 0; }
        }
      }
    }

    // Stay on the pier.
    f.x = Math.max(FLOOR_LEFT, Math.min(FLOOR_RIGHT, f.x));
  }

  function stepProjectiles(match) {
    for (var i = match.projectiles.length - 1; i >= 0; i--) {
      var p = match.projectiles[i];
      p.x += p.vx; p.t++;
      var foe = match.fighters[1 - p.owner];
      var owner = match.fighters[p.owner];
      var box = { x: p.x - 22, y: p.y - 16, w: 44, h: 32 };
      if (boxesOverlap(box, bodyBox(foe))) {
        var mv = global.EmberFighters.moveOf(owner.def.key, 'toss');
        var blocked = foe.blocking && foe.onGround;
        applyHit(match, owner, foe, mv, blocked);
        match.projectiles.splice(i, 1);
        continue;
      }
      if (p.x < 30 || p.x > 1250 || p.t > 200) match.projectiles.splice(i, 1);
    }
  }

  function stepParticles(match) {
    for (var i = match.sparks.length - 1; i >= 0; i--) {
      var s = match.sparks[i];
      s.t++;
      s.x += s.vx; s.y += s.vy;
      s.vy += s.flame ? -0.05 : 0.22;
      if (s.t >= s.life) match.sparks.splice(i, 1);
    }
    for (var j = match.floats.length - 1; j >= 0; j--) {
      var fl = match.floats[j];
      fl.t++;
      fl.y -= 0.9;
      if (fl.t > 55) match.floats.splice(j, 1);
    }
  }

  function update(match, inputs) {
    if (match.frozen) return;
    match.phaseT++;
    if (match.bannerT < 9999) match.bannerT++;
    if (match.shake > 0) match.shake--;

    if (match.phase === 'intro') {
      if (match.phaseT === 30) {
        match.banner = { text: 'FIGHT!', sub: '', color: '#ff5340' };
        match.bannerT = 0;
        global.EmberAudio.sfx('gong');
      }
      if (match.phaseT >= INTRO_FRAMES) {
        match.phase = 'fight';
        match.phaseT = 0;
        match.banner = null;
      }
      return;
    }

    if (match.phase === 'ko') {
      stepParticles(match);
      if (match.phaseT >= KO_FRAMES) {
        var w = match.fighters[match.koWinner];
        if (w.wins >= match.winsNeeded) {
          match.phase = 'results';
          match.phaseT = 0;
          match.banner = null;
          global.EmberAudio.sfx('win');
        } else {
          startRound(match, match.round + 1);
        }
      }
      return;
    }

    if (match.phase !== 'fight') return;

    // Timer counts down during the fight.
    match.timer--;
    if (match.timer <= 0) {
      match.timer = 0;
      decideTimeout(match);
      return;
    }

    if (match.hitstop > 0) {
      match.hitstop--;
      stepParticles(match);
      return;
    }

    var a = match.fighters[0], b = match.fighters[1];
    stepFighter(match, a, b, inputs[0]);
    stepFighter(match, b, a, inputs[1]);
    stepProjectiles(match);
    stepParticles(match);
  }

  global.EmberEngine = {
    GROUND_Y: GROUND_Y, ROUND_TIME: ROUND_TIME, MAX_HP: MAX_HP, MAX_METER: MAX_METER,
    newMatch: newMatch, startMatch: startMatch, startRound: startRound,
    tryAttack: tryAttack, update: update, bodyBox: bodyBox, attackBox: attackBox
  };
})(typeof window !== 'undefined' ? window : globalThis);
