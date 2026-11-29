// audio.js — synthesized sound effects with the Web Audio API.
// One job: every punch, spark and gong, made from oscillators and noise — no audio files.
(function (global) {
  'use strict';

  var ctx = null;
  var enabled = true;

  function audioCtx() {
    if (ctx) return ctx;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch (e) {
      ctx = null;
    }
    return ctx;
  }

  function unlock() {
    var c = audioCtx();
    if (c && c.state === 'suspended') c.resume();
  }

  function noiseBuffer(c, seconds) {
    var buf = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function tone(freq0, freq1, dur, type, gain) {
    var c = audioCtx();
    if (!c || !enabled) return;
    try {
      var o = c.createOscillator();
      var g = c.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq0, c.currentTime);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), c.currentTime + dur);
      g.gain.setValueAtTime(gain || 0.16, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      o.connect(g); g.connect(c.destination);
      o.start(); o.stop(c.currentTime + dur + 0.02);
    } catch (e) { /* headless or blocked: stay silent */ }
  }

  function noise(dur, filterFreq, gain, type) {
    var c = audioCtx();
    if (!c || !enabled) return;
    try {
      var src = c.createBufferSource();
      src.buffer = noiseBuffer(c, dur + 0.05);
      var f = c.createBiquadFilter();
      f.type = type || 'bandpass';
      f.frequency.value = filterFreq;
      f.Q.value = 0.9;
      var g = c.createGain();
      g.gain.setValueAtTime(gain || 0.22, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(); src.stop(c.currentTime + dur + 0.05);
    } catch (e) { /* stay silent */ }
  }

  function sfx(name) {
    if (!enabled) return;
    try {
      switch (name) {
        case 'jab':     noise(0.09, 900, 0.22); tone(190, 70, 0.09, 'square', 0.12); break;
        case 'heavy':   noise(0.16, 500, 0.3); tone(150, 45, 0.18, 'sawtooth', 0.16); break;
        case 'uppercut': tone(180, 720, 0.22, 'sawtooth', 0.14); noise(0.2, 1400, 0.16); break;
        case 'burst':   noise(0.45, 800, 0.34, 'lowpass'); tone(90, 40, 0.4, 'sawtooth', 0.18); break;
        case 'block':   tone(1200, 900, 0.05, 'square', 0.08); noise(0.05, 3200, 0.1); break;
        case 'toss':    noise(0.18, 700, 0.14); tone(320, 140, 0.16, 'sine', 0.1); break;
        case 'jump':    tone(260, 420, 0.1, 'sine', 0.06); break;
        case 'land':    noise(0.08, 300, 0.18, 'lowpass'); break;
        case 'gong':    tone(220, 218, 0.9, 'sine', 0.22); tone(331, 329, 0.7, 'sine', 0.12); break;
        case 'ko':      noise(0.5, 260, 0.4, 'lowpass'); tone(70, 30, 0.55, 'sawtooth', 0.22); break;
        case 'win':     tone(523, 523, 0.16, 'square', 0.1); tone(659, 659, 0.16, 'square', 0.1); tone(784, 784, 0.3, 'square', 0.12); break;
        case 'select':  tone(660, 660, 0.07, 'square', 0.09); break;
        case 'round':   tone(440, 440, 0.12, 'square', 0.1); tone(587, 587, 0.2, 'square', 0.1); break;
        default: break;
      }
    } catch (e) { /* stay silent */ }
  }

  global.EmberAudio = {
    sfx: sfx, unlock: unlock,
    setEnabled: function (v) { enabled = !!v; },
    isEnabled: function () { return enabled; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
