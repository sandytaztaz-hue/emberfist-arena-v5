// main.js — the game loop and the screen flow.
// One job: run the match at 60 fps, route keys to the engine, and paint each frame.
// Flow: title -> (Enter) select -> (Enter) intro -> fight -> ko -> results.
// On results: Enter = next stage, R = rematch, S = save replay (all clickable too).
(function (global) {
  'use strict';

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var match = global.EmberEngine.newMatch('docks');
  var frame = 0;
  var last = 0;
  var acc = 0;
  var STEP = 1000 / 60;

  window.__emberfist = { match: match, version: 'emberfist-arena-v5' };

  function sfxFor(moveId) {
    switch (moveId) {
      case 'jab': return 'jab';
      case 'uppercut': return 'uppercut';
      case 'burst': return 'burst';
      case 'swing': return 'heavy';
      case 'slam': return 'heavy';
      case 'toss': return 'toss';
      case 'dive': return 'jump';
      case 'drop': return 'heavy';
      default: return 'jab';
    }
  }

  function step(intents) {
    var beforeAir = [match.fighters[0].onGround, match.fighters[1].onGround];
    if (match.phase === 'fight') {
      for (var i = 0; i < 2; i++) {
        var f = match.fighters[i];
        var it = intents[i];
        if (!f.onGround) {
          if (it.heavy) {
            var airMove = f.def.key === 'kara' ? 'dive' : 'drop';
            if (global.EmberEngine.tryAttack(match, i, airMove)) global.EmberAudio.sfx(sfxFor(airMove));
          }
        } else {
          if (it.jab) {
            var jabMove = f.def.key === 'kara' ? 'jab' : 'swing';
            if (global.EmberEngine.tryAttack(match, i, jabMove)) global.EmberAudio.sfx(sfxFor(jabMove));
          } else if (it.heavy) {
            var heavyMove = f.def.key === 'kara' ? 'uppercut' : 'slam';
            if (global.EmberEngine.tryAttack(match, i, heavyMove)) global.EmberAudio.sfx(sfxFor(heavyMove));
          } else if (it.special) {
            var spMove = f.def.key === 'kara' ? 'burst' : 'toss';
            if (global.EmberEngine.tryAttack(match, i, spMove)) global.EmberAudio.sfx(sfxFor(spMove));
          }
        }
        if (it.jump && f.onGround) global.EmberAudio.sfx('jump');
      }
    }
    global.EmberEngine.update(match, intents);
    for (var j = 0; j < 2; j++) {
      if (!beforeAir[j] && match.fighters[j].onGround) global.EmberAudio.sfx('land');
    }
    global.EmberInput.consumePressed();
  }

  function advance() {
    if (match.phase === 'title') {
      match.phase = 'select';
      match.phaseT = 0;
      global.EmberAudio.sfx('select');
    } else if (match.phase === 'select') {
      global.EmberEngine.startMatch(match);
      global.EmberAudio.sfx('round');
    } else if (match.phase === 'results') {
      nextStage();
    }
  }

  function nextStage() {
    match.stage = 'sunken';
    match.stageLabel = 'THE SUNKEN PIER';
    global.EmberEngine.startMatch(match);
    global.EmberAudio.sfx('round');
  }

  function rematch() {
    match.stage = 'docks';
    match.stageLabel = 'THE BURNING DOCKS';
    global.EmberEngine.startMatch(match);
    global.EmberAudio.sfx('round');
  }

  function saveReplay() {
    match._saved = true;
    global.EmberAudio.sfx('select');
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!last) last = ts;
    var dt = ts - last;
    last = ts;
    if (dt > 250) dt = 250;
    acc += dt;
    var steps = 0;
    while (acc >= STEP && steps < 4) {
      // Menu keys are edges: read them once per rendered frame, not per step.
      if (steps === 0) {
        if (global.EmberInput.wasPressed('Enter')) {
          global.EmberAudio.unlock();
          advance();
        } else if (match.phase === 'results') {
          if (global.EmberInput.wasPressed('KeyR')) rematch();
          else if (global.EmberInput.wasPressed('KeyS')) saveReplay();
        }
        if (global.EmberInput.wasPressed('KeyM')) {
          global.EmberAudio.setEnabled(!global.EmberAudio.isEnabled());
        }
      }
      var intents = global.EmberInput.readIntents();
      step(intents);
      frame++;
      acc -= STEP;
      steps++;
    }
    if (steps === 4) acc = 0;
    global.EmberRender.render(ctx, match, frame);
    // "REPLAY SAVED" toast on the results screen.
    if (match.phase === 'results' && match._saved) {
      global.EmberRenderHelpers.text3d(ctx, 'REPLAY SAVED', 640, 52,
        'bold 18px Arial, sans-serif', '#8fe0f2', 'center', '#1a0d05');
    }
  }

  // Mouse: click = Enter on the menus, buttons on the results screen.
  canvas.addEventListener('click', function (e) {
    global.EmberAudio.unlock();
    var rect = canvas.getBoundingClientRect();
    var x = (e.clientX - rect.left) * (canvas.width / rect.width);
    var y = (e.clientY - rect.top) * (canvas.height / rect.height);
    if (match.phase === 'results' && match._uiButtons) {
      for (var i = 0; i < match._uiButtons.length; i++) {
        var b = match._uiButtons[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          if (b.id === 'next') nextStage();
          else if (b.id === 'save') saveReplay();
          else if (b.id === 'rematch') rematch();
          return;
        }
      }
      advance();
      return;
    }
    if (match.phase === 'title' || match.phase === 'select') advance();
  });

  window.addEventListener('keydown', function () { global.EmberAudio.unlock(); });

  global.EmberInput.install();

  // Staged screenshot mode (?shot=1..4): freeze the match in the staged state.
  var shot = global.EmberShots.shotFromUrl();
  if (shot) global.EmberShots.stageShot(match, shot);

  requestAnimationFrame(loop);
})(typeof window !== 'undefined' ? window : globalThis);
