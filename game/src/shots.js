// shots.js — staged screenshot states (?shot=1..4).
// One job: put the live match into the exact state a screenshot needs, through the
// same fields real play produces, then freeze updates so the frame holds still.
// The render pipeline draws these states exactly as it draws real play.
(function (global) {
  'use strict';

  function stageShot(match, n) {
    var E = global.EmberEngine;
    var a = match.fighters[0], b = match.fighters[1];
    match.frozen = true;
    if (n === 1) {
      // FIGHT (cover): Kara lands the Ember Uppercut. Bryn is LAUNCHED INTO THE AIR.
      match.phase = 'fight';
      match.round = 2;
      a.wins = 1; b.wins = 0;
      match.timer = 41 * 60;
      a.hp = 78; a.ghostHp = 78; a.meter = 55;
      b.hp = 43; b.ghostHp = 43; b.meter = 30;
      a.x = 690; a.y = 0; a.facing = 1;
      a.state = 'attack';
      a.attack = global.EmberFighters.moveOf('kara', 'uppercut');
      a.attackT = 10; // inside the active window: fist up, flame on
      a.attackHasHit = true;
      b.x = 800; b.y = 150; b.vy = -6; b.onGround = false;
      b.facing = -1; b.state = 'launched'; b.stateT = 6;
      b.attack = null;
      match.banner = { text: 'EMBER UPPERCUT!', sub: '', color: '#ff7a1a' };
      match.bannerT = 5;
      match.floats = [
        { x: 880, y: 192, text: '-12', color: '#ffe9a8', t: 10, big: true },
        { x: 690, y: 268, text: '2 HITS!', color: '#ffd23e', t: 8, big: true }
      ];
      match.sparks = [];
      for (var i = 0; i < 14; i++) {
        match.sparks.push({
          x: 892 + ((i * 37) % 30) - 15, y: 244 + ((i * 23) % 24) - 12,
          vx: ((i * 13) % 7) - 3, vy: -2 - ((i * 7) % 3),
          t: 6, life: 26, color: i % 2 ? '#ffd23e' : '#ff7a1a', size: 3 + (i % 3)
        });
      }
      match.projectiles = [];
    } else if (n === 2) {
      // CHARACTER SELECT: Kara left facing RIGHT, Bryn right facing LEFT.
      match.phase = 'select';
      match.round = 1;
      a.hp = 100; a.ghostHp = 100; b.hp = 100; b.ghostHp = 100;
      a.wins = 0; b.wins = 0;
      match.timer = 60 * 60;
    } else if (n === 3) {
      // K.O.: Bryn flat on the dock with real proportions, Kara fist-pumping.
      match.phase = 'ko';
      match.phaseT = 40;
      match.round = 2;
      a.wins = 1; b.wins = 0;
      match.timer = 23 * 60;
      a.hp = 64; a.ghostHp = 64; a.meter = 70;
      b.hp = 0; b.ghostHp = 0; b.meter = 15;
      match.koWinner = 0; match.roundWinner = 0;
      a.x = 520; a.y = 0; a.facing = 1;
      a.state = 'win'; a.stateT = 30; a.attack = null;
      b.x = 830; b.y = 0; b.facing = -1;
      b.state = 'ko'; b.stateT = 40; b.attack = null;
      match.banner = { text: 'K.O.', sub: 'KARA WINS — THE DOCKS ARE HERS!', color: '#ff5340' };
      match.bannerT = 20;
      match.floats = [];
      match.sparks = [];
      match.projectiles = [];
    } else if (n === 4) {
      // RESULTS: Kara wins the match 2—1 with the full stat table.
      match.phase = 'results';
      match.phaseT = 10;
      match.round = 3;
      a.wins = 2; b.wins = 1;
      match.timer = 12 * 60;
      a.hp = 64; a.ghostHp = 64; a.meter = 40;
      b.hp = 0; b.ghostHp = 0; b.meter = 10;
      match.koWinner = 0; match.roundWinner = 0;
      a.x = 520; a.y = 0; a.state = 'win'; a.stateT = 30; a.attack = null;
      b.x = 830; b.y = 0; b.state = 'ko'; b.stateT = 40; b.attack = null;
      match.stats = {
        damage: [312, 198], hits: [27, 18], bestCombo: [6, 4],
        blocks: [9, 12], supers: [3, 1]
      };
      match.banner = null;
      match.floats = [];
      match.sparks = [];
      match.projectiles = [];
    }
    return match;
  }

  function shotFromUrl() {
    try {
      var q = new URLSearchParams(window.location.search);
      var n = parseInt(q.get('shot') || '', 10);
      return (n >= 1 && n <= 4) ? n : 0;
    } catch (e) {
      return 0;
    }
  }

  global.EmberShots = { stageShot: stageShot, shotFromUrl: shotFromUrl };
})(typeof window !== 'undefined' ? window : globalThis);
