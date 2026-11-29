// fighters.js — fighter data: stats, palettes, and the four moves each hero owns.
// One job: describe WHO fights and WHAT their moves do. The engine reads this;
// nothing here draws or updates anything.
(function (global) {
  'use strict';

  // A move: damage, reach in px, frame timings, knockback, meter, and special flags.
  // startup = frames before the hit lands, active = frames the hitbox lives,
  // recovery = frames after the hit before the fighter can act again.
  var MOVES = {
    kara: {
      jab: {
        id: 'jab', name: 'Ember Jab', kind: 'strike',
        desc: 'A fast straight punch wreathed in cinders.',
        damage: 5, range: 78, startup: 4, active: 3, recovery: 8,
        knockback: 3, launch: 0, meterGain: 6, meterCost: 0, hitstop: 4, chip: 1
      },
      uppercut: {
        id: 'uppercut', name: 'Ember Uppercut', kind: 'strike',
        desc: 'A rising fist that launches the foe sky-high.',
        damage: 12, range: 66, startup: 9, active: 4, recovery: 17,
        knockback: 4, launch: 13, meterGain: 11, meterCost: 0, hitstop: 9, chip: 2
      },
      burst: {
        id: 'burst', name: 'Ember Burst', kind: 'burst',
        desc: 'A flame explosion. Costs 25 super meter.',
        damage: 14, range: 118, startup: 12, active: 6, recovery: 21,
        knockback: 9, launch: 6, meterGain: 0, meterCost: 25, hitstop: 10, chip: 3
      },
      dive: {
        id: 'dive', name: 'Cinder Dive', kind: 'air',
        desc: 'A diving kick from the air, boots first.',
        damage: 9, range: 62, startup: 5, active: 99, recovery: 11,
        knockback: 6, launch: 0, meterGain: 8, meterCost: 0, hitstop: 6, chip: 2
      }
    },
    bryn: {
      swing: {
        id: 'swing', name: 'Hammer Swing', kind: 'strike',
        desc: 'A wide arc of the tide hammer. Long reach.',
        damage: 8, range: 112, startup: 8, active: 4, recovery: 15,
        knockback: 7, launch: 0, meterGain: 7, meterCost: 0, hitstop: 5, chip: 1
      },
      slam: {
        id: 'slam', name: 'Tide Slam', kind: 'strike',
        desc: 'An overhead slam that crushes guards.',
        damage: 13, range: 84, startup: 14, active: 4, recovery: 21,
        knockback: 10, launch: 5, meterGain: 10, meterCost: 0, hitstop: 8, chip: 7, crushGuard: true
      },
      toss: {
        id: 'toss', name: 'Anchor Toss', kind: 'projectile',
        desc: 'Hurls a chained anchor across the dock.',
        damage: 7, range: 999, startup: 12, active: 2, recovery: 19,
        knockback: 6, launch: 0, meterGain: 7, meterCost: 0, hitstop: 5, chip: 1
      },
      drop: {
        id: 'drop', name: 'Anchor Drop', kind: 'air',
        desc: 'A falling hammer from the air. Shakes the pier.',
        damage: 12, range: 70, startup: 6, active: 99, recovery: 15,
        knockback: 9, launch: 0, meterGain: 9, meterCost: 0, hitstop: 8, chip: 3
      }
    }
  };

  var FIGHTERS = [
    {
      key: 'kara',
      name: 'KARA',
      title: 'The Ember Brawler',
      flavour: 'Fast fists, burning temper — the docks are hers.',
      height: 228, width: 56, walkSpeed: 3.4, jumpVel: -13.2,
      weight: 1.0, // launch multiplier: lighter bodies fly further
      stats: { speed: 9, power: 6, range: 5, guard: 6 },
      moves: ['jab', 'uppercut', 'burst', 'dive'],
      palette: {
        skin: '#e8a06a', skinLight: '#f7c491', skinDark: '#a8663a',
        hair: '#3a1f10', hairLight: '#6b3a1c',
        headband: '#d42a1e', headbandLight: '#ff6a4d',
        top: '#c85a1e', topLight: '#f08a3c', topDark: '#7a2f08',
        pants: '#5a3a22', pantsLight: '#8a5f38', pantsDark: '#2e1c0e',
        wrap: '#f2e3c8', wrapLight: '#fff6dd', wrapDark: '#b39b6e',
        boots: '#4a2c14', bootsLight: '#7a4a26',
        flame: '#ff7a1a', flameCore: '#ffd23e', ember: '#ff4d00'
      }
    },
    {
      key: 'bryn',
      name: 'BRYN',
      title: 'The Tide Knight',
      flavour: 'Slow, heavy, impossible to move — the sea obeys him.',
      height: 262, width: 72, walkSpeed: 2.2, jumpVel: -11.6,
      weight: 0.62,
      stats: { speed: 4, power: 9, range: 8, guard: 9 },
      moves: ['swing', 'slam', 'toss', 'drop'],
      palette: {
        skin: '#d9a06f', skinLight: '#f0c193', skinDark: '#8f5a34',
        hair: '#8a7a5a', hairLight: '#b3a37e',
        armour: '#7d8ea3', armourLight: '#b9c9dc', armourDark: '#43536a',
        armourTrim: '#c9a227', armourTrimLight: '#f2d060',
        cloth: '#2e4a66', clothLight: '#4d7396', clothDark: '#16283c',
        hammer: '#5a6675', hammerLight: '#9fb0c2', hammerDark: '#2c3542',
        hammerHead: '#8fa3b8', hammerHeadLight: '#d5e2ef',
        tide: '#3fa7c9', tideLight: '#8fe0f2'
      }
    }
  ];

  function moveOf(fighterKey, moveId) {
    return MOVES[fighterKey][moveId];
  }

  function fighterDef(index) {
    return FIGHTERS[index];
  }

  global.EmberFighters = { FIGHTERS: FIGHTERS, MOVES: MOVES, moveOf: moveOf, fighterDef: fighterDef };
})(typeof window !== 'undefined' ? window : globalThis);
