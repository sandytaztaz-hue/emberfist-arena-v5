// input.js — keyboard and mouse input for both players.
// One job: turn raw key events into per-player intents the engine consumes.
// P1 Kara: A/D move, W jump, S block, J jab, K uppercut (air: dive), L burst.
// P2 Bryn: arrows move, Up jump, Down block, Comma swing, Period slam, Slash toss (air: drop).
(function (global) {
  'use strict';

  var held = {};     // code -> true while the key is down
  var pressed = {};  // code -> true only on the frame it went down

  var P1 = {
    left: 'KeyA', right: 'KeyD', jump: 'KeyW', block: 'KeyS',
    jab: 'KeyJ', heavy: 'KeyK', special: 'KeyL'
  };
  var P2 = {
    left: 'ArrowLeft', right: 'ArrowRight', jump: 'ArrowUp', block: 'ArrowDown',
    jab: 'Comma', heavy: 'Period', special: 'Slash'
  };

  var GAME_KEYS = [
    'KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL',
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Comma', 'Period', 'Slash',
    'Enter', 'Space', 'KeyR', 'KeyM'
  ];

  function install() {
    window.addEventListener('keydown', function (e) {
      if (GAME_KEYS.indexOf(e.code) !== -1) e.preventDefault();
      if (!held[e.code]) pressed[e.code] = true;
      held[e.code] = true;
    });
    window.addEventListener('keyup', function (e) {
      held[e.code] = false;
    });
    window.addEventListener('blur', function () {
      held = {};
    });
  }

  function intent(map) {
    var move = 0;
    if (held[map.left]) move -= 1;
    if (held[map.right]) move += 1;
    return {
      move: move,
      jump: !!pressed[map.jump],
      block: !!held[map.block],
      jab: !!pressed[map.jab],
      heavy: !!pressed[map.heavy],
      special: !!pressed[map.special]
    };
  }

  function readIntents() {
    var out = [intent(P1), intent(P2)];
    return out;
  }

  function consumePressed() {
    pressed = {};
  }

  function wasPressed(code) {
    return !!pressed[code];
  }

  function isHeld(code) {
    return !!held[code];
  }

  global.EmberInput = {
    install: install, readIntents: readIntents, consumePressed: consumePressed,
    wasPressed: wasPressed, isHeld: isHeld
  };
})(typeof window !== 'undefined' ? window : globalThis);
