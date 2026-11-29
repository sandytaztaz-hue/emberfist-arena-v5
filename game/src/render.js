// render.js — everything the eye sees: the burning docks, the fighters, the HUD.
// One job: draw the current match state onto the canvas. It never changes state.
// 3D volume rule: every solid gets a lit edge, a base, and a shadow side, plus a
// thick dark outline and a soft drop shadow on the dock.
(function (global) {
  'use strict';

  var W = 1280, H = 720;
  var GROUND_Y = 600;

  // ---------- tiny drawing helpers ----------

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function vGrad(ctx, x, y, w, h, light, base, dark) {
    var g = ctx.createLinearGradient(x, y, x + w * 0.7, y + h);
    g.addColorStop(0, light);
    g.addColorStop(0.45, base);
    g.addColorStop(1, dark);
    return g;
  }

  // Beveled panel: dark outline, glossy top, drop shadow. The HUD's 3D language.
  function bevelPanel(ctx, x, y, w, h, r, fill) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 4;
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
    ctx.save();
    rr(ctx, x, y, w, h, r);
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    // Top inner highlight, bottom inner shadow: the bevel.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y + 2.5);
    ctx.lineTo(x + w - r, y + 2.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + r, y + h - 2.5);
    ctx.lineTo(x + w - r, y + h - 2.5);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  function text3d(ctx, str, x, y, font, fill, align, outline) {
    ctx.save();
    ctx.font = font;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = outline || '#1a0d05';
    ctx.lineWidth = 6;
    ctx.strokeText(str, x, y + 3);
    ctx.fillStyle = fill;
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  // A limb as a shaded capsule: dark outline, gradient across its width
  // (lit on the sunset side), and a thin highlight along the lit edge.
  function capsule(ctx, x1, y1, x2, y2, w, base, dark, light) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var px = -dy / len, py = dx / len; // perpendicular (lit side: +x side of the limb)
    ctx.save();
    ctx.lineCap = 'round';
    // Outline.
    ctx.strokeStyle = '#241407';
    ctx.lineWidth = w + 3.5;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Shaded body.
    var g = ctx.createLinearGradient(
      x1 - px * w / 2, y1 - py * w / 2, x1 + px * w / 2, y1 + py * w / 2);
    g.addColorStop(0, light);
    g.addColorStop(0.5, base);
    g.addColorStop(1, dark);
    ctx.strokeStyle = g;
    ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Highlight on the lit edge.
    ctx.strokeStyle = light;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 + px * (w / 2 - 2.5), y1 + py * (w / 2 - 2.5));
    ctx.lineTo(x2 + px * (w / 2 - 2.5), y2 + py * (w / 2 - 2.5));
    ctx.stroke();
    ctx.restore();
  }

  function ball(ctx, x, y, r, base, dark, light) {
    var g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, light);
    g.addColorStop(0.55, base);
    g.addColorStop(1, dark);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#241407';
    ctx.stroke();
  }

  // An armour plate: its own gradient, a bright top edge, a dark gap underneath.
  function plate(ctx, x, y, w, h, r, base, dark, light, trim) {
    ctx.save();
    rr(ctx, x, y + 3, w, h, r);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fill();
    var g = vGrad(ctx, x, y, w, h, light, base, dark);
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1d2733';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + r, y + 2);
    ctx.lineTo(x + w - r, y + 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (trim) {
      rr(ctx, x + 4, y + h - 8, w - 8, 4, 2);
      ctx.fillStyle = trim;
      ctx.fill();
    }
    ctx.restore();
  }

  // ---------- the stage ----------

  function drawStage(ctx, match, frame) {
    var sunken = match.stage === 'sunken';
    // Sunset sky.
    var sky = ctx.createLinearGradient(0, 0, 0, 430);
    if (sunken) {
      sky.addColorStop(0, '#1d2b4d'); sky.addColorStop(0.55, '#4d3a6e'); sky.addColorStop(1, '#c96a4a');
    } else {
      sky.addColorStop(0, '#ff9a3c'); sky.addColorStop(0.55, '#ff6a3d'); sky.addColorStop(1, '#8a3a5e');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, 430);
    // Low sun, half-sunk into the sea.
    var sunX = sunken ? 300 : 990, sunY = 330;
    var sg = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    sg.addColorStop(0, 'rgba(255,236,170,0.95)');
    sg.addColorStop(0.35, 'rgba(255,190,90,0.75)');
    sg.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
    // Ships on the horizon.
    ctx.fillStyle = 'rgba(60,20,35,0.85)';
    drawShip(ctx, 180, 398, 1.15);
    drawShip(ctx, 640, 408, 0.8);
    drawShip(ctx, 1120, 400, 0.95);
    // Sea.
    var sea = ctx.createLinearGradient(0, 400, 0, 470);
    sea.addColorStop(0, sunken ? '#2a4a66' : '#c65a4a');
    sea.addColorStop(1, sunken ? '#16283c' : '#7a3247');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 400, W, 70);
    ctx.strokeStyle = 'rgba(255,220,150,0.35)';
    ctx.lineWidth = 2;
    for (var i = 0; i < 7; i++) {
      var yy = 412 + i * 8;
      var off = ((frame * 0.6 + i * 97) % 130);
      ctx.beginPath();
      ctx.moveTo(60 + off, yy);
      ctx.lineTo(220 + off, yy);
      ctx.stroke();
    }
    // Dock planks.
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(0, 470, W, 250);
    for (var p = 0; p < 9; p++) {
      var py = 470 + p * 28;
      var pg = ctx.createLinearGradient(0, py, 0, py + 26);
      pg.addColorStop(0, '#8a5a30');
      pg.addColorStop(0.5, '#6b4423');
      pg.addColorStop(1, '#4a2c14');
      ctx.fillStyle = pg;
      ctx.fillRect(0, py + 1, W, 26);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(0, py + 26, W, 2);
      // Plank nails.
      ctx.fillStyle = '#2e1c0e';
      for (var nx = 40; nx < W; nx += 160) {
        ctx.beginPath(); ctx.arc(nx + (p % 2) * 70, py + 13, 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Pier posts + ropes at the water line.
    ctx.fillStyle = '#4a2c14';
    ctx.fillRect(120, 430, 18, 80);
    ctx.fillRect(1140, 430, 18, 80);
    ctx.strokeStyle = '#d9c08a';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(129, 445); ctx.quadraticCurveTo(640, 492, 1149, 445); ctx.stroke();
    // Crates, left and right.
    drawCrate(ctx, 92, 470, 64);
    drawCrate(ctx, 108, 406, 52);
    drawCrate(ctx, 1124, 470, 64);
    // Lantern posts with warm glow.
    drawLantern(ctx, 240, 470, frame);
    drawLantern(ctx, 1040, 470, frame);
    // Campfire, centre-back, behind the fighters.
    drawCampfire(ctx, 640, 470, frame);
    // Sunken-pier variant: broken planks and more water over the dock.
    if (sunken) {
      ctx.fillStyle = 'rgba(22,40,60,0.55)';
      ctx.fillRect(0, 470, W, 250);
      ctx.save();
      ctx.translate(980, 540);
      ctx.rotate(0.35);
      ctx.fillStyle = '#5a3a1e';
      ctx.fillRect(-90, -10, 180, 20);
      ctx.restore();
    }
  }

  function drawShip(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.lineTo(44, 16); ctx.lineTo(-44, 16); ctx.closePath();
    ctx.fill();
    ctx.fillRect(-3, -52, 6, 52);
    ctx.beginPath();
    ctx.moveTo(0, -50); ctx.lineTo(34, -14); ctx.lineTo(0, -14); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-2, -46); ctx.lineTo(-30, -12); ctx.lineTo(-2, -12); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCrate(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    var g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#a87a44'); g.addColorStop(0.5, '#7a5426'); g.addColorStop(1, '#4a2c14');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#2e1c0e';
    ctx.lineWidth = 3;
    ctx.strokeRect(1.5, 1.5, s - 3, s - 3);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(s, s);
    ctx.moveTo(s, 0); ctx.lineTo(0, s);
    ctx.stroke();
    ctx.restore();
  }

  function drawLantern(ctx, x, y, frame) {
    var flick = 0.75 + 0.25 * Math.sin(frame * 0.09 + x);
    ctx.save();
    ctx.fillStyle = '#3a2410';
    ctx.fillRect(x - 4, y - 96, 8, 96);
    var glow = ctx.createRadialGradient(x, y - 104, 4, x, y - 104, 42);
    glow.addColorStop(0, 'rgba(255,200,90,' + (0.55 * flick) + ')');
    glow.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 44, y - 148, 88, 88);
    rr(ctx, x - 12, y - 118, 24, 30, 5);
    ctx.fillStyle = '#ffb347';
    ctx.fill();
    ctx.strokeStyle = '#241407';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#7a1e10';
    ctx.fillRect(x - 14, y - 122, 28, 6);
    ctx.restore();
  }

  function drawCampfire(ctx, x, y, frame) {
    ctx.save();
    ctx.translate(x, y);
    // Stones.
    ctx.fillStyle = '#5a5a5a';
    for (var i = 0; i < 6; i++) {
      var a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 26, Math.sin(a) * 7, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.save();
    ctx.rotate(0.5); ctx.fillStyle = '#4a2c14'; ctx.fillRect(-22, -5, 44, 10); ctx.restore();
    ctx.save();
    ctx.rotate(-0.5); ctx.fillStyle = '#5a3a1e'; ctx.fillRect(-22, -5, 44, 10); ctx.restore();
    // Flames, flickering with the frame.
    var f1 = Math.sin(frame * 0.22) * 4, f2 = Math.cos(frame * 0.17) * 3;
    ctx.fillStyle = '#ff4d00';
    ctx.beginPath();
    ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-18 + f1, -26, -2 + f2, -40);
    ctx.quadraticCurveTo(10 + f1, -26, 14, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-9, 0); ctx.quadraticCurveTo(-11 + f2, -18, 0 + f1, -28);
    ctx.quadraticCurveTo(8 + f2, -18, 9, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(-5, 0); ctx.quadraticCurveTo(-6, -10, 1, -16);
    ctx.quadraticCurveTo(6, -10, 5, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  global.EmberRenderStage = { drawStage: drawStage };
  global.EmberRenderHelpers = {
    rr: rr, vGrad: vGrad, bevelPanel: bevelPanel, text3d: text3d,
    capsule: capsule, ball: ball, plate: plate
  };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- the fighters (3D volume: lit edge, base, shadow side, outline) ----------

(function (global) {
  'use strict';
  var H = global.EmberRenderHelpers;
  var GROUND_Y = 600;

  function lerp(a, b, t) { return a + (b - a) * t; }

  // Attack extension: 0 at wind-up, 1 while the hit is live, easing back after.
  function attackExt(f) {
    var m = f.attack;
    if (!m) return 0;
    var t = f.attackT;
    if (t < m.startup) return 0.3 * (t / Math.max(1, m.startup));
    if (t < m.startup + m.active) return 1;
    var r = (t - m.startup - m.active) / Math.max(1, m.recovery);
    return Math.max(0.15, 1 - r * 0.85);
  }

  // Pose: joint positions in local space (origin at the feet, +x forward, +y down).
  function poseFor(f) {
    var kara = f.def.key === 'kara';
    var s = kara ? 1 : 1.14; // Bryn is bigger
    var P = {};
    P.hip = [0, -108 * s];
    P.shoulder = [0, -190 * s];
    P.head = [4, -212 * s];
    P.headR = kara ? 17 : 20;
    P.lean = 0;
    P.flameFist = false;
    P.hammer = null; // { grip:[x,y], angle, len }
    P.bob = 0;
    var st = f.state;
    var wob = Math.sin(f.stateT * 0.08) * 2;

    if (st === 'walk') {
      var ph = Math.sin(f.walkCycle * 0.55);
      P.fLeg = [[12 + 12 * ph, -58 * s], [22 + 26 * ph, -2]];
      P.bLeg = [[-14 - 12 * ph, -58 * s], [-24 - 26 * ph, -2]];
      P.fArm = [[24, -170 * s], [16, -150 * s]];
      P.bArm = [[-20, -168 * s], [-8, -148 * s]];
      P.bob = Math.abs(Math.cos(f.walkCycle * 0.55)) * 2;
    } else if (st === 'jump') {
      P.fLeg = [[18, -70 * s], [28, -42 * s]];
      P.bLeg = [[-12, -72 * s], [-20, -46 * s]];
      P.fArm = [[30, -176 * s], [46, -190 * s]];
      P.bArm = [[-28, -178 * s], [-42, -192 * s]];
    } else if (st === 'block') {
      P.hip = [0, -96 * s]; P.shoulder = [0, -176 * s]; P.head = [4, -196 * s];
      P.fLeg = [[14, -52 * s], [22, -2]];
      P.bLeg = [[-16, -52 * s], [-26, -2]];
      P.fArm = [[20, -158 * s], [28, -188 * s]];
      P.bArm = [[12, -146 * s], [20, -170 * s]];
    } else if (st === 'hit') {
      P.lean = -0.2;
      P.fLeg = [[14, -58 * s], [28, -2]];
      P.bLeg = [[-16, -58 * s], [-32, -2]];
      P.fArm = [[10, -180 * s], [-8, -200 * s]];
      P.bArm = [[-16, -180 * s], [-32, -196 * s]];
    } else if (st === 'launched') {
      P.lean = -0.55;
      P.fLeg = [[20, -60 * s], [36, -28 * s]];
      P.bLeg = [[-18, -70 * s], [-36, -42 * s]];
      // Arms thrown up and clear of the face — never crossing the eyes.
      P.fArm = [[34, -238 * s], [54, -262 * s]];
      P.bArm = [[-30, -232 * s], [-50, -254 * s]];
    } else if (st === 'win') {
      P.bob = -Math.abs(Math.sin(f.stateT * 0.18)) * 5;
      P.fLeg = [[12, -58 * s], [18, -2]];
      P.bLeg = [[-14, -58 * s], [-22, -2]];
      P.fArm = [[18, -210 * s], [26, -252 * s]]; // fist pumped sky-high
      P.bArm = [[-16, -160 * s], [-4, -128 * s]]; // other hand on the hip
    } else if (st === 'attack' && f.attack) {
      var m = f.attack, ext = attackExt(f);
      if (m.id === 'jab') {
        P.fArm = [[40, -176 * s], [lerp(16, 80, ext), -176 * s]];
        P.bArm = [[-20, -168 * s], [-8, -148 * s]];
        P.fLeg = [[14, -58 * s], [24, -2]];
        P.bLeg = [[-16, -58 * s], [-26, -2]];
        P.lean = 0.08 * ext;
      } else if (m.id === 'uppercut') {
        var uy = lerp(-150, -256, ext);
        P.fArm = [[30, -210 * s], [34, uy * s]];
        P.bArm = [[-14, -176 * s], [-2, -198 * s]]; // rear hand guards the chin
        P.hip = [0, -100 * s];
        P.fLeg = [[16, -54 * s], [26, -2]];
        P.bLeg = [[-14, -54 * s], [-28, -2]];
        P.flameFist = ext > 0.6;
      } else if (m.id === 'burst') {
        P.fArm = [[30, -180 * s], [58, -196 * s]];
        P.bArm = [[-30, -180 * s], [-54, -196 * s]];
        P.fLeg = [[14, -58 * s], [24, -2]];
        P.bLeg = [[-16, -58 * s], [-26, -2]];
        P.flameFist = true;
      } else if (m.id === 'dive') {
        P.lean = 0.55;
        P.fLeg = [[30, -60 * s], [54, -16 * s]];
        P.bLeg = [[-6, -66 * s], [-14, -40 * s]];
        P.fArm = [[-10, -180 * s], [-26, -168 * s]];
        P.bArm = [[-20, -188 * s], [-38, -176 * s]];
      } else if (m.id === 'swing') {
        var ang = lerp(-1.9, 0.95, ext);
        P.hammer = { grip: [38, -168 * s], angle: ang, len: 96 };
        P.fArm = [[34, -176 * s], [38, -168 * s]];
        P.bArm = [[10, -176 * s], [34, -168 * s]];
        P.fLeg = [[14, -58 * s], [26, -2]];
        P.bLeg = [[-16, -58 * s], [-30, -2]];
        P.lean = 0.12 * ext;
      } else if (m.id === 'slam') {
        var sang = lerp(-1.57, 1.25, ext);
        P.hammer = { grip: [26, -196 * s], angle: sang, len: 96 };
        P.fArm = [[24, -200 * s], [26, -196 * s]];
        P.bArm = [[-8, -196 * s], [22, -196 * s]];
        P.fLeg = [[16, -58 * s], [28, -2]];
        P.bLeg = [[-16, -58 * s], [-28, -2]];
      } else if (m.id === 'toss') {
        var tang = lerp(-2.2, 0.6, ext);
        P.hammer = { grip: [lerp(-20, 52, ext), -182 * s], angle: tang, len: 96 };
        P.fArm = [[26, -178 * s], [lerp(-16, 48, ext), -182 * s]];
        P.bArm = [[-20, -168 * s], [-8, -148 * s]];
        P.fLeg = [[14, -58 * s], [24, -2]];
        P.bLeg = [[-16, -58 * s], [-26, -2]];
      } else if (m.id === 'drop') {
        P.lean = 0.15;
        P.hammer = { grip: [10, -168 * s], angle: 1.57, len: 96 };
        P.fArm = [[16, -176 * s], [10, -168 * s]];
        P.bArm = [[-12, -176 * s], [8, -168 * s]];
        P.fLeg = [[16, -62 * s], [24, -36 * s]];
        P.bLeg = [[-12, -64 * s], [-18, -38 * s]];
      }
    } else {
      // idle guard, breathing
      P.fLeg = [[12, -58 * s], [16, -2]];
      P.bLeg = [[-14, -58 * s], [-20, -2]];
      P.fArm = [[24, -170 * s], [14, -150 * s]];
      P.bArm = [[-20, -168 * s], [-8, -148 * s]];
      P.bob = wob;
    }
    if (!P.fLeg) { P.fLeg = [[12, -58 * s], [16, -2]]; P.bLeg = [[-14, -58 * s], [-20, -2]]; }
    if (!P.fArm) { P.fArm = [[24, -170 * s], [14, -150 * s]]; P.bArm = [[-20, -168 * s], [-8, -148 * s]]; }
    // Bryn rests his hammer on the dock when he is not swinging it.
    if (!kara && !P.hammer && (st === 'idle' || st === 'walk' || st === 'hit' || st === 'block')) {
      P.hammer = { grip: [34, -158 * s], angle: st === 'block' ? 1.35 : -0.25, len: 96 };
    }
    if (!kara && !P.hammer && st === 'launched') {
      P.hammer = { grip: [-46, -248 * s], angle: 2.4, len: 96 }; // flung loose behind him
    }
    return P;
  }

  function drawFlame(ctx, x, y, r, frame) {
    var wob = Math.sin(frame * 0.3 + x) * r * 0.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ff4d00';
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.quadraticCurveTo(-r * 1.1 + wob, -r * 1.4, wob, -r * 2.1);
    ctx.quadraticCurveTo(r * 1.1, -r * 1.4, r, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff7a1a';
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, 0);
    ctx.quadraticCurveTo(-r * 0.7, -r, 0, -r * 1.5);
    ctx.quadraticCurveTo(r * 0.7, -r, r * 0.6, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(-r * 0.3, 0);
    ctx.quadraticCurveTo(-r * 0.35, -r * 0.5, 0, -r * 0.9);
    ctx.quadraticCurveTo(r * 0.35, -r * 0.5, r * 0.3, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawHammer(ctx, grip, angle, len, pal, frame) {
    var hx = grip[0] + Math.cos(angle) * len;
    var hy = grip[1] + Math.sin(angle) * len;
    ctx.save();
    // Handle.
    H.capsule(ctx, grip[0], grip[1], hx, hy, 11, '#6b5a44', '#3a2c1c', '#a8855c');
    // Head.
    ctx.translate(hx, hy);
    ctx.rotate(angle + Math.PI / 2);
    var g = H.vGrad(ctx, -22, -26, 44, 52, pal.hammerHeadLight, pal.hammerHead, pal.hammerDark);
    H.rr(ctx, -22, -26, 44, 52, 7);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#1d2733'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-16, -20); ctx.lineTo(16, -20);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = pal.armourTrim;
    ctx.fillRect(-22, -4, 44, 5);
    // Tide rune on the head.
    ctx.strokeStyle = pal.tideLight;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-10, 8); ctx.quadraticCurveTo(0, 18, 10, 8); ctx.stroke();
    ctx.restore();
  }

  function drawHead(ctx, f, P, frame) {
    var pal = f.def.palette;
    var kara = f.def.key === 'kara';
    var hx = P.head[0], hy = P.head[1] + P.bob, r = P.headR;
    var bruised = f.state === 'launched' || f.state === 'ko';
    var limp = f.state === 'launched';
    ctx.save();
    ctx.translate(hx, hy);
    if (f.state === 'launched') ctx.rotate(0.35); // head lolls back
    // Face.
    var g = ctx.createRadialGradient(r * 0.3, -r * 0.35, r * 0.15, 0, 0, r);
    g.addColorStop(0, pal.skinLight);
    g.addColorStop(0.55, pal.skin);
    g.addColorStop(1, pal.skinDark);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#241407'; ctx.stroke();
    if (kara) {
      // Hair: a full spiky mass swept back over the crown and nape.
      ctx.fillStyle = pal.hair;
      ctx.beginPath();
      ctx.moveTo(-r - 2, 2);
      ctx.quadraticCurveTo(-r - 8, -r - 4, -r * 0.4, -r - 5);
      ctx.lineTo(-r * 0.1, -r - 12);
      ctx.lineTo(r * 0.35, -r - 7);
      ctx.lineTo(r * 0.8, -r - 10);
      ctx.lineTo(r * 0.95, -r * 0.4);
      ctx.lineTo(r * 0.55, -r * 0.75);
      ctx.lineTo(0, -r - 2);
      ctx.lineTo(-r * 0.6, -r - 1);
      ctx.closePath(); ctx.fill();
      // Headband high on the forehead, above the eyes, + flowing tails.
      ctx.fillStyle = pal.headband;
      ctx.fillRect(-r + 2, -r * 0.82, r * 2 - 2, 6);
      ctx.strokeStyle = '#7a1408'; ctx.lineWidth = 1.5; ctx.strokeRect(-r + 2, -r * 0.82, r * 2 - 2, 6);
      var wave = Math.sin(frame * 0.25) * 3;
      ctx.beginPath();
      ctx.moveTo(-r + 2, -r * 0.62);
      ctx.quadraticCurveTo(-r - 16, -r * 0.5 + wave, -r - 24, -r * 0.4 + wave);
      ctx.lineTo(-r - 20, -r * 0.4 + wave + 5);
      ctx.quadraticCurveTo(-r - 10, -r * 0.4, -r + 2, -r * 0.5);
      ctx.closePath(); ctx.fill();
    } else {
      // Horned helm: steel dome + curving horns + nose guard.
      ctx.fillStyle = pal.armour;
      ctx.beginPath();
      ctx.arc(0, -2, r + 1, Math.PI, Math.PI * 2);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1d2733'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.7);
      ctx.quadraticCurveTo(-r * 1.5, -r * 1.9, -r * 0.9, -r * 2.4);
      ctx.quadraticCurveTo(-r * 0.9, -r * 1.5, -r * 0.2, -r * 0.9);
      ctx.closePath();
      ctx.fillStyle = pal.armourLight; ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.4, -r * 0.7);
      ctx.quadraticCurveTo(r * 1.5, -r * 1.9, r * 0.9, -r * 2.4);
      ctx.quadraticCurveTo(r * 0.9, -r * 1.5, r * 0.2, -r * 0.9);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = pal.armourTrim;
      ctx.fillRect(-r - 1, -r * 0.42, r * 2 + 2, 3);
      // Nose guard.
      ctx.fillStyle = pal.armourDark;
      ctx.fillRect(r * 0.3 - 2, -r * 0.2, 4, r * 0.6);
      // Beard.
      ctx.fillStyle = pal.hair;
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, r * 0.35);
      ctx.quadraticCurveTo(0, r * 1.5, r * 0.8, r * 0.3);
      ctx.quadraticCurveTo(r * 0.4, r * 0.75, 0, r * 0.7);
      ctx.quadraticCurveTo(-r * 0.4, r * 0.75, -r * 0.7, r * 0.35);
      ctx.closePath(); ctx.fill();
    }
    // Eyes: forward, toward the foe. Bruised when launched / KO'd.
    var ex = r * 0.42, ey = -r * 0.08;
    if (limp) {
      // Limp: eyes squeezed shut, slack downturned mouth.
      ctx.strokeStyle = '#241407'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(ex - 4, ey - 2); ctx.quadraticCurveTo(ex, ey + 2, ex + 4, ey - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.55); ctx.quadraticCurveTo(r * 0.45, r * 0.4, r * 0.7, r * 0.55); ctx.stroke();
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex, ey, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a0d05';
      ctx.beginPath(); ctx.arc(ex + 1.8, ey, 2.6, 0, Math.PI * 2); ctx.fill();
      // Fierce brow, angled down toward the foe.
      ctx.strokeStyle = '#241407'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(ex - 5, ey - 10); ctx.lineTo(ex + 6, ey - 7); ctx.stroke();
      if (bruised) {
        // Swollen red cheek + downturned grimace.
        ctx.fillStyle = 'rgba(200,40,30,0.5)';
        ctx.beginPath(); ctx.ellipse(r * 0.35, r * 0.42, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#5a1408'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(r * 0.15, r * 0.62); ctx.quadraticCurveTo(r * 0.45, r * 0.48, r * 0.75, r * 0.62); ctx.stroke();
      } else if (f.state === 'attack' && f.attack && (f.attack.id === 'uppercut' || f.attack.id === 'burst')) {
        // Shouting with the strike: open mouth.
        ctx.fillStyle = '#5a1408';
        ctx.beginPath(); ctx.ellipse(r * 0.45, r * 0.6, 4.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#5a1408'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(r * 0.2, r * 0.55); ctx.quadraticCurveTo(r * 0.45, r * 0.68, r * 0.7, r * 0.55); ctx.stroke();
      }
    }
    if (bruised) {
      // Black eye.
      ctx.fillStyle = 'rgba(30,16,40,0.85)';
      ctx.beginPath(); ctx.ellipse(ex, ey, 6.5, 7.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a0d05';
      ctx.beginPath(); ctx.arc(ex + 1, ey, 2, 0, Math.PI * 2); ctx.fill();
    }
    // Nose bump, forward.
    ctx.strokeStyle = '#8f5a34'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(r * 0.72, -r * 0.05); ctx.quadraticCurveTo(r * 1.02, r * 0.12, r * 0.7, r * 0.22); ctx.stroke();
    ctx.restore();
  }

  function drawFighter(ctx, f, frame, opts) {
    opts = opts || {};
    var pal = f.def.palette;
    var kara = f.def.key === 'kara';
    var P = poseFor(f);
    var scale = opts.scale || 1;
    ctx.save();
    ctx.translate(f.x, GROUND_Y - f.y);
    // Soft drop shadow on the dock.
    var shScale = Math.max(0.45, 1 - f.y / 700);
    ctx.save();
    ctx.translate(0, 4);
    ctx.scale(shScale, shScale * 0.32);
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.beginPath(); ctx.ellipse(0, 0, 78 * scale, 30, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.scale(f.facing * scale, scale);
    if (P.lean) ctx.rotate(P.lean);
    ctx.translate(0, P.bob);
    var s = kara ? 1 : 1.14;
    // Motion streaks while launched.
    if (f.state === 'launched') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 4;
      for (var mi = 0; mi < 3; mi++) {
        ctx.beginPath();
        ctx.moveTo(-30 - mi * 22, -60 - mi * 46);
        ctx.lineTo(-90 - mi * 22, -30 - mi * 46);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Back limbs (darker).
    H.capsule(ctx, P.hip[0] - 6, P.hip[1], P.bLeg[0][0], P.bLeg[0][1], 17,
      kara ? pal.pantsDark : pal.armourDark, '#1d1206', kara ? pal.pants : pal.armour);
    H.capsule(ctx, P.bLeg[0][0], P.bLeg[0][1], P.bLeg[1][0], P.bLeg[1][1], 14,
      kara ? pal.pantsDark : pal.armourDark, '#1d1206', kara ? pal.pants : pal.armour);
    H.capsule(ctx, P.shoulder[0] - 4, P.shoulder[1], P.bArm[0][0], P.bArm[0][1], 15,
      pal.skinDark, '#6b3416', pal.skin);
    H.capsule(ctx, P.bArm[0][0], P.bArm[0][1], P.bArm[1][0], P.bArm[1][1], 13,
      pal.skinDark, '#6b3416', pal.skin);
    // Torso with shaded muscle / armour.
    if (kara) {
      var tg = H.vGrad(ctx, -32, -196 * s, 66, 92 * s, pal.topLight, pal.top, pal.topDark);
      H.rr(ctx, -32, -196 * s, 66, 92 * s, 16);
      ctx.fillStyle = tg; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#241407'; ctx.stroke();
      // Abdominal shading: three ridges catching the light.
      ctx.strokeStyle = 'rgba(60,20,0,0.55)';
      ctx.lineWidth = 2;
      for (var ab = 0; ab < 3; ab++) {
        var ay = -158 * s + ab * 14;
        ctx.beginPath(); ctx.moveTo(-20, ay); ctx.quadraticCurveTo(0, ay + 4, 22, ay); ctx.stroke();
      }
      // Pectoral shading: two curved plates over the chest.
      ctx.strokeStyle = 'rgba(60,20,0,0.5)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(-26, -176 * s); ctx.quadraticCurveTo(-6, -164 * s, 2, -178 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(28, -176 * s); ctx.quadraticCurveTo(8, -164 * s, 0, -178 * s); ctx.stroke();
      // Chest highlight.
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-24, -188 * s); ctx.lineTo(26, -188 * s); ctx.stroke();
      // Cloth wrap at the waist with folds.
      var wg = H.vGrad(ctx, -30, -112 * s, 62, 18, pal.wrapLight, pal.wrap, pal.wrapDark);
      H.rr(ctx, -30, -112 * s, 62, 18, 6);
      ctx.fillStyle = wg; ctx.fill();
      ctx.strokeStyle = '#241407'; ctx.lineWidth = 2; ctx.stroke();
      ctx.strokeStyle = 'rgba(90,60,20,0.6)';
      ctx.beginPath(); ctx.moveTo(-12, -112 * s); ctx.lineTo(-10, -94 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -112 * s); ctx.lineTo(10, -94 * s); ctx.stroke();
      // Deltoid caps (muscle shading on the shoulders).
      H.ball(ctx, 4, -188 * s, 13, pal.skin, '#8f4a20', pal.skinLight);
    } else {
      // Bryn: layered armour plates, each with its own highlight edge + shadow gap.
      H.plate(ctx, -40, -222 * s, 82, 52 * s, 10, pal.armour, pal.armourDark, pal.armourLight, pal.armourTrim);
      H.plate(ctx, -38, -172 * s, 78, 46 * s, 9, pal.armour, pal.armourDark, pal.armourLight, null);
      H.plate(ctx, -36, -128 * s, 74, 22, 8, pal.cloth, pal.clothDark, pal.clothLight, null);
      // Pauldrons: big rounded shoulder plates.
      H.ball(ctx, -6, -206 * s, 24, pal.armour, pal.armourDark, pal.armourLight);
      H.ball(ctx, 10, -204 * s, 22, pal.armour, pal.armourDark, pal.armourLight);
      ctx.strokeStyle = pal.armourTrim; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(-6, -206 * s, 18, 0.6, 2.4); ctx.stroke();
      // Greaves on the shins.
      H.plate(ctx, P.fLeg[0][0] - 12, P.fLeg[0][1] - 4, 24, 34, 7, pal.armour, pal.armourDark, pal.armourLight, null);
      H.plate(ctx, P.bLeg[0][0] - 12, P.bLeg[0][1] - 4, 24, 34, 7, pal.armour, pal.armourDark, pal.armourLight, null);
    }
    // Front leg.
    H.capsule(ctx, P.hip[0] + 4, P.hip[1], P.fLeg[0][0], P.fLeg[0][1], 18,
      kara ? pal.pants : pal.armour, kara ? pal.pantsDark : pal.armourDark, kara ? pal.pantsLight : pal.armourLight);
    H.capsule(ctx, P.fLeg[0][0], P.fLeg[0][1], P.fLeg[1][0], P.fLeg[1][1], 15,
      kara ? pal.pants : pal.armour, kara ? pal.pantsDark : pal.armourDark, kara ? pal.pantsLight : pal.armourLight);
    // Boots.
    ctx.fillStyle = kara ? pal.boots : pal.armourDark;
    H.rr(ctx, P.fLeg[1][0] - 4, P.fLeg[1][1] - 8, 30, 12, 5);
    ctx.fill();
    ctx.strokeStyle = '#241407'; ctx.lineWidth = 2; ctx.stroke();
    H.rr(ctx, P.bLeg[1][0] - 4, P.bLeg[1][1] - 8, 26, 12, 5);
    ctx.fill();
    ctx.stroke();
    // Front arm + fist.
    H.capsule(ctx, P.shoulder[0] + 2, P.shoulder[1], P.fArm[0][0], P.fArm[0][1], 16,
      pal.skin, pal.skinDark, pal.skinLight);
    H.capsule(ctx, P.fArm[0][0], P.fArm[0][1], P.fArm[1][0], P.fArm[1][1], 14,
      pal.skin, pal.skinDark, pal.skinLight);
    H.ball(ctx, P.fArm[1][0], P.fArm[1][1], 10, pal.skin, pal.skinDark, pal.skinLight);
    H.ball(ctx, P.bArm[1][0], P.bArm[1][1], 9, pal.skin, pal.skinDark, pal.skinLight);
    // Flame on the striking fist.
    if (P.flameFist) drawFlame(ctx, P.fArm[1][0], P.fArm[1][1] - 6, 13, frame);
    if (f.state === 'attack' && f.attack && f.attack.id === 'burst') {
      ctx.save();
      ctx.globalAlpha = 0.5;
      drawFlame(ctx, -30, -60, 22, frame);
      drawFlame(ctx, 44, -40, 20, frame + 9);
      ctx.restore();
    }
    // Hammer (Bryn).
    if (P.hammer) drawHammer(ctx, P.hammer.grip, P.hammer.angle, P.hammer.len, pal, frame);
    // Head last, on top.
    drawHead(ctx, f, P, frame);
    // Guard flash when a block eats a hit.
    if (f.guardFlash > 0) {
      ctx.save();
      ctx.globalAlpha = f.guardFlash / 14;
      ctx.strokeStyle = '#9fd8ff';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(30, -140 * s, 44, -1.2, 1.2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // A fallen fighter with REAL proportions: about 7 head-lengths long in total,
  // torso ~3 heads and WIDE with armour bulk, legs ~3.5 heads, knees slightly bent.
  function drawLying(ctx, f, frame) {
    var pal = f.def.palette;
    var kara = f.def.key === 'kara';
    var headR = kara ? 17 : 20;
    var headLen = headR * 2;
    // Laying along the dock: head at the left, feet to the right.
    var cx = f.x, gy = GROUND_Y;
    ctx.save();
    ctx.translate(cx - 118, gy);
    // Drop shadow under the whole body.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(118, 2, 128, 12, 0, 0, Math.PI * 2); ctx.fill();
    // Legs: ~3.5 head-lengths, knees clearly bent so the body reads compact,
    // thick like a real man's legs — never thin sticks.
    var legLen = headLen * 3.5;
    var hipX = 118, hipY = -26;
    var kneeX = hipX + legLen * 0.48, kneeY = -46;
    var footX = hipX + legLen * 0.86, footY = -10;
    H.capsule(ctx, hipX, hipY, kneeX, kneeY, 24, kara ? pal.pants : pal.armour,
      kara ? pal.pantsDark : pal.armourDark, kara ? pal.pantsLight : pal.armourLight);
    H.capsule(ctx, kneeX, kneeY, footX, footY, 20, kara ? pal.pants : pal.armour,
      kara ? pal.pantsDark : pal.armourDark, kara ? pal.pantsLight : pal.armourLight);
    // Second leg, slightly behind and lower.
    H.capsule(ctx, hipX - 4, hipY + 8, kneeX - 10, kneeY + 10, 22, kara ? pal.pantsDark : pal.armourDark,
      '#1d1206', kara ? pal.pants : pal.armour);
    H.capsule(ctx, kneeX - 10, kneeY + 10, footX - 12, footY + 14, 18, kara ? pal.pantsDark : pal.armourDark,
      '#1d1206', kara ? pal.pants : pal.armour);
    // Boots, big enough to read.
    ctx.fillStyle = kara ? pal.boots : pal.armourDark;
    H.rr(ctx, footX - 6, footY - 16, 32, 14, 5); ctx.fill();
    ctx.strokeStyle = '#241407'; ctx.lineWidth = 2; ctx.stroke();
    H.rr(ctx, footX - 18, footY + 2, 30, 13, 5); ctx.fill(); ctx.stroke();
    // Torso: ~3 head-lengths long, WIDE (armour bulk), lying flat.
    var torsoLen = headLen * 3;
    var torsoX = hipX - torsoLen;
    if (kara) {
      var tg = H.vGrad(ctx, torsoX, -52, torsoLen, 52, pal.topLight, pal.top, pal.topDark);
      H.rr(ctx, torsoX, -52, torsoLen, 52, 14);
      ctx.fillStyle = tg; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#241407'; ctx.stroke();
    } else {
      H.plate(ctx, torsoX, -56, torsoLen * 0.55, 56, 10, pal.armour, pal.armourDark, pal.armourLight, pal.armourTrim);
      H.plate(ctx, torsoX + torsoLen * 0.5, -52, torsoLen * 0.5, 52, 10, pal.armour, pal.armourDark, pal.armourLight, null);
      H.ball(ctx, torsoX + 34, -38, 15, pal.armour, pal.armourDark, pal.armourLight);
    }
    // Arms at his sides, alongside the torso, hands near the hips.
    H.capsule(ctx, torsoX + 16, -22, torsoX + 92, -2, 14, pal.skin, pal.skinDark, pal.skinLight);
    H.capsule(ctx, torsoX + 24, -10, torsoX + 88, 10, 13, pal.skin, pal.skinDark, pal.skinLight);
    // Head: bruised, eyes shut, downturned grimace — NOT smiling.
    var hx = torsoX - headR - 2, hy = -26;
    var g = ctx.createRadialGradient(hx - 6, hy - 8, 3, hx, hy, headR);
    g.addColorStop(0, pal.skinLight); g.addColorStop(0.6, pal.skin); g.addColorStop(1, pal.skinDark);
    ctx.beginPath(); ctx.arc(hx, hy, headR, 0, Math.PI * 2);
    ctx.fillStyle = g; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#241407'; ctx.stroke();
    if (!kara) {
      ctx.fillStyle = pal.armour;
      ctx.beginPath(); ctx.arc(hx, hy - 3, headR + 1, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1d2733'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx - headR * 0.5, hy - headR * 0.8);
      ctx.quadraticCurveTo(hx - headR * 1.6, hy - headR * 2, hx - headR, hy - headR * 2.3);
      ctx.quadraticCurveTo(hx - headR * 0.9, hy - headR * 1.4, hx - headR * 0.3, hy - headR);
      ctx.closePath(); ctx.fillStyle = pal.armourLight; ctx.fill(); ctx.stroke();
    }
    // Black eye + swollen red cheek + grimace.
    ctx.fillStyle = 'rgba(30,16,40,0.9)';
    ctx.beginPath(); ctx.ellipse(hx + 6, hy - 4, 6, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(200,40,30,0.55)';
    ctx.beginPath(); ctx.ellipse(hx + 8, hy + 6, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5a1408'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(hx + 2, hy + 10); ctx.quadraticCurveTo(hx + 8, hy + 7, hx + 14, hy + 10); ctx.stroke();
    // Dizzy stars circling above the head.
    for (var i = 0; i < 4; i++) {
      var a = frame * 0.05 + (i * Math.PI) / 2;
      var sx = hx + Math.cos(a) * 34, sy = hy - 30 + Math.sin(a) * 10;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(a);
      ctx.fillStyle = '#ffd23e';
      ctx.strokeStyle = '#7a4a00';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (var k = 0; k < 5; k++) {
        var aa = (k / 5) * Math.PI * 2 - Math.PI / 2;
        var rr2 = k === 0 ? 0 : 7;
        ctx.lineTo(Math.cos(aa) * rr2, Math.sin(aa) * rr2);
        var aa2 = aa + Math.PI / 5;
        ctx.lineTo(Math.cos(aa2) * 3, Math.sin(aa2) * 3);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // Hammer dropped beside him.
    if (!kara) {
      ctx.save();
      ctx.translate(hipX + 30, -4);
      ctx.rotate(0.5);
      drawHammer(ctx, [0, 0], 0.15, 60, pal, frame);
      ctx.restore();
    }
    ctx.restore();
  }

  global.EmberRenderFighters = { drawFighter: drawFighter, drawLying: drawLying, drawFlame: drawFlame };
})(typeof window !== 'undefined' ? window : globalThis);

// ---------- HUD and screens ----------

(function (global) {
  'use strict';
  var H = global.EmberRenderHelpers;
  var RF = global.EmberRenderFighters;
  var GROUND_Y = 600;

  function bar(ctx, x, y, w, h, frac, ghostFrac, fillA, fillB, label) {
    // Beveled health bar: dark shell, ghost (damage-lag) bar, glossy gradient fill,
    // top highlight line, bottom shadow line, outer drop shadow.
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 3;
    H.rr(ctx, x, y, w, h, 6);
    ctx.fillStyle = '#160d06';
    ctx.fill();
    ctx.restore();
    H.rr(ctx, x + 3, y + 3, w - 6, h - 6, 4);
    ctx.fillStyle = '#2a1a0c';
    ctx.fill();
    var gw = Math.max(0, (w - 6) * ghostFrac);
    if (gw > 0) {
      H.rr(ctx, x + 3, y + 3, gw, h - 6, 4);
      ctx.fillStyle = '#fff3b0';
      ctx.fill();
    }
    var fw = Math.max(0, (w - 6) * frac);
    if (fw > 0) {
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, fillA);
      g.addColorStop(0.55, fillB);
      g.addColorStop(1, fillB);
      H.rr(ctx, x + 3, y + 3, fw, h - 6, 4);
      ctx.fillStyle = g;
      ctx.fill();
      // Gloss stripe.
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(x + 5, y + 4, Math.max(0, fw - 4), 4);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 2.5;
    H.rr(ctx, x, y, w, h, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 6, y + 1.5);
    ctx.lineTo(x + w - 6, y + 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (label) {
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(label, x + 8, y + h / 2);
    }
  }

  function meterBar(ctx, x, y, w, h, frac, fillA, fillB) {
    bar(ctx, x, y, w, h, frac, 0, fillA, fillB, null);
    // 25-meter tick: one Ember Burst costs exactly this much.
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, y - 2);
    ctx.lineTo(x + w * 0.25, y + h + 2);
    ctx.stroke();
  }

  function drawPips(ctx, x, y, wins, needed, color) {
    for (var i = 0; i < needed; i++) {
      ctx.beginPath();
      ctx.arc(x + i * 22, y, 8, 0, Math.PI * 2);
      if (i < wins) {
        var g = ctx.createRadialGradient(x + i * 22 - 3, y - 3, 1, x + i * 22, y, 8);
        g.addColorStop(0, '#fff6c8');
        g.addColorStop(0.5, color);
        g.addColorStop(1, '#7a4a00');
        ctx.fillStyle = g;
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.fill();
      }
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.stroke();
    }
  }

  function drawHUD(ctx, match) {
    var a = match.fighters[0], b = match.fighters[1];
    // Name plates with CLEAR padding: box sized from the measured text.
    ctx.font = 'bold 20px Arial, sans-serif';
    var aName = 'KARA — THE EMBER BRAWLER';
    var bName = 'BRYN — THE TIDE KNIGHT';
    var aw = ctx.measureText(aName).width;
    var bw = ctx.measureText(bName).width;
    H.bevelPanel(ctx, 36, 14, aw + 36, 32, 8, 'rgba(20,10,4,0.72)');
    H.text3d(ctx, aName, 54, 31, 'bold 20px Arial, sans-serif', '#ffb02e', 'left', '#1a0d05');
    H.bevelPanel(ctx, 1244 - bw - 36, 14, bw + 36, 32, 8, 'rgba(20,10,4,0.72)');
    H.text3d(ctx, bName, 1226 - bw, 31, 'bold 20px Arial, sans-serif', '#8fe0f2', 'left', '#1a0d05');
    // Health bars.
    bar(ctx, 36, 52, 480, 26, a.hp / 100, a.ghostHp / 100, '#ffd23e', '#ff5e1a', null);
    bar(ctx, 764, 52, 480, 26, b.hp / 100, b.ghostHp / 100, '#8fe0f2', '#2f7fc9', null);
    // HP numbers, big and readable.
    H.text3d(ctx, String(Math.ceil(a.hp)), 528, 65, 'bold 24px Arial, sans-serif', '#ffffff', 'left', '#1a0d05');
    H.text3d(ctx, String(Math.ceil(b.hp)), 752, 65, 'bold 24px Arial, sans-serif', '#ffffff', 'right', '#1a0d05');
    // Super meters.
    meterBar(ctx, 36, 84, 480, 14, a.meter / 100, '#ff9a3c', '#ff4d00');
    meterBar(ctx, 764, 84, 480, 14, b.meter / 100, '#6fd3f2', '#2f7fc9');
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd9a8';
    ctx.fillText('SUPER  ' + Math.floor(a.meter) + '  ·  L = BURST (25)', 36, 110);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c8e8f8';
    ctx.fillText('SUPER  ' + Math.floor(b.meter), 1244, 110);
    // Round pips.
    drawPips(ctx, 40, 128, a.wins, match.winsNeeded, '#ffb02e');
    drawPips(ctx, 1240 - 22, 128, b.wins, match.winsNeeded, '#8fe0f2');
    // Timer medallion: raised circle, rim light, drop shadow.
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 5;
    var mg = ctx.createRadialGradient(632, 56, 6, 640, 64, 40);
    mg.addColorStop(0, '#fff3c8');
    mg.addColorStop(0.45, '#e8b64a');
    mg.addColorStop(1, '#8a5f14');
    ctx.beginPath(); ctx.arc(640, 64, 38, 0, Math.PI * 2);
    ctx.fillStyle = mg; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(640, 64, 38, 0, Math.PI * 2);
    ctx.lineWidth = 3; ctx.strokeStyle = '#3a2408'; ctx.stroke();
    ctx.beginPath(); ctx.arc(640, 64, 33, Math.PI * 1.05, Math.PI * 1.75);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3; ctx.stroke();
    var secs = Math.max(0, Math.ceil(match.timer / 60));
    H.text3d(ctx, String(secs), 640, 65, 'bold 30px Arial, sans-serif', '#2a1602', 'center', 'rgba(255,255,255,0.4)');
    // Round line sits under the medallion — hidden while a banner owns that space.
    if (!match.banner) {
      H.text3d(ctx, 'ROUND ' + match.round, 640, 118, 'bold 16px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
      H.text3d(ctx, 'FIRST TO ' + match.winsNeeded + ' WINS', 640, 138, 'bold 12px Arial, sans-serif', '#ffd9a8', 'center', '#1a0d05');
    }
    // Stage label, bottom-left above the controls bar.
    H.text3d(ctx, 'STAGE: ' + match.stageLabel, 40, 648, 'bold 13px Arial, sans-serif', '#ffe9c8', 'left', '#1a0d05');
    // Controls bar.
    H.bevelPanel(ctx, 24, 664, 1232, 44, 10, 'rgba(16,9,4,0.82)');
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd9a8';
    ctx.fillText('P1 KARA:  A/D MOVE  ·  W JUMP  ·  S BLOCK  ·  J JAB  ·  K UPPERCUT  ·  L BURST (25)  ·  K IN AIR: CINDER DIVE', 640, 678);
    ctx.fillStyle = '#c8e8f8';
    ctx.fillText('P2 BRYN:  ←/→ MOVE  ·  ↑ JUMP  ·  ↓ BLOCK  ·  , SWING  ·  . SLAM  ·  / TOSS  ·  / IN AIR: ANCHOR DROP', 640, 698);
  }

  function drawBanner(ctx, match) {
    if (!match.banner) return;
    var b = match.banner;
    var pop = match.bannerT < 8 ? 0.7 + match.bannerT * 0.045 : 1;
    ctx.save();
    ctx.translate(640, 0);
    ctx.scale(pop, pop);
    ctx.translate(-640, 0);
    // Banner sits HIGH so it never covers a fighter's head.
    var grad = ctx.createLinearGradient(0, 108, 0, 176);
    grad.addColorStop(0, '#fff3c8');
    grad.addColorStop(0.5, b.color);
    grad.addColorStop(1, '#8a1e08');
    H.text3d(ctx, b.text, 640, 142, 'bold 64px Arial, sans-serif', grad, 'center', '#1a0d05');
    if (b.sub) {
      H.text3d(ctx, b.sub, 640, 190, 'bold 22px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    } else {
      // No sub-line: the round line lives under the banner instead of behind it.
      H.text3d(ctx, 'ROUND ' + match.round + '  ·  FIRST TO ' + match.winsNeeded + ' WINS',
        640, 196, 'bold 15px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    }
    ctx.restore();
  }

  function drawFloats(ctx, match) {
    for (var i = 0; i < match.floats.length; i++) {
      var fl = match.floats[i];
      var alpha = fl.t > 40 ? 1 - (fl.t - 40) / 15 : 1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      H.text3d(ctx, fl.text, fl.x, fl.y, fl.big ? 'bold 30px Arial, sans-serif' : 'bold 22px Arial, sans-serif',
        fl.color, 'center', '#1a0d05');
      ctx.restore();
    }
  }

  function drawSparks(ctx, match) {
    for (var i = 0; i < match.sparks.length; i++) {
      var s = match.sparks[i];
      var a = 1 - s.t / s.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = s.color;
      if (s.flame) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + s.size, s.y - s.size * 1.6, s.x, s.y - s.size * 2.2);
        ctx.quadraticCurveTo(s.x - s.size, s.y - s.size * 1.6, s.x, s.y);
        ctx.fill();
      } else {
        ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
      }
      ctx.restore();
    }
  }

  function drawProjectiles(ctx, match) {
    for (var i = 0; i < match.projectiles.length; i++) {
      var p = match.projectiles[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      // Chained anchor: flukes + shank + chain links trailing behind.
      ctx.strokeStyle = '#8a7a5a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      for (var l = 0; l < 4; l++) {
        ctx.lineTo(-22 - l * 10, Math.sin(p.t * 0.3 + l) * 4);
      }
      ctx.stroke();
      ctx.rotate(0.4);
      var g = ctx.createLinearGradient(-14, -14, 14, 14);
      g.addColorStop(0, '#d5e2ef'); g.addColorStop(0.5, '#8fa3b8'); g.addColorStop(1, '#2c3542');
      ctx.fillStyle = g;
      ctx.fillRect(-5, -16, 10, 32);
      ctx.beginPath(); ctx.moveTo(-16, 12); ctx.lineTo(16, 12); ctx.lineTo(10, 22); ctx.lineTo(-10, 22); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#1d2733'; ctx.lineWidth = 2; ctx.strokeRect(-5, -16, 10, 32);
      ctx.restore();
    }
  }

  // ---------- screens ----------

  function statBar(ctx, x, y, w, label, value) {
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffe9c8';
    ctx.fillText(label, x, y);
    var bx = x + 74;
    H.rr(ctx, bx, y - 7, w, 14, 7);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fill();
    var fw = Math.max(6, w * value / 10);
    var g = ctx.createLinearGradient(bx, y - 7, bx + fw, y + 7);
    g.addColorStop(0, '#ffd23e'); g.addColorStop(1, '#ff5e1a');
    H.rr(ctx, bx, y - 7, fw, 14, 7);
    ctx.fillStyle = g; ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText(String(value), bx + w + 24, y);
  }

  function drawSelect(ctx, match, frame) {
    ctx.fillStyle = 'rgba(10,5,2,0.55)';
    ctx.fillRect(0, 0, 1280, 720);
    H.text3d(ctx, 'PILIH HERO & LAWAN', 640, 58, 'bold 52px Arial, sans-serif', '#ffd23e', 'center', '#1a0d05');
    H.text3d(ctx, 'CHOOSE YOUR FIGHTER — BEST OF 3 ROUNDS · FIRST TO 2 WINS', 640, 100,
      'bold 15px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    var defs = global.EmberFighters.FIGHTERS;
    // Kara card (left, P1 · YOU), Bryn card (right, P2 · RIVAL), VS badge between.
    var cards = [
      { def: defs[0], x: 90, tag: 'P1 · YOU', tagColor: '#ff7a1a', facing: 1 },
      { def: defs[1], x: 770, tag: 'P2 · RIVAL', tagColor: '#3fa7c9', facing: -1 }
    ];
    for (var c = 0; c < 2; c++) {
      var card = cards[c];
      var d = card.def;
      H.bevelPanel(ctx, card.x, 128, 420, 470, 14, 'rgba(24,12,5,0.88)');
      // Tag ribbon.
      H.bevelPanel(ctx, card.x + 16, 142, 110, 28, 7, card.tagColor);
      ctx.font = 'bold 15px Arial, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(card.tag, card.x + 71, 157);
      // Fighter portrait: Kara faces RIGHT toward Bryn, Bryn faces LEFT toward Kara.
      // Their eyes and gaze meet across the VS badge. Portraits sit high so the
      // name box below never touches their feet.
      var ghost = {
        def: d, x: card.x + 210, y: 0, facing: card.facing,
        state: 'idle', stateT: frame, walkCycle: 0,
        hp: 100, ghostHp: 100, meter: 0, wins: 0, attack: null, attackT: 0,
        guardFlash: 0, onGround: true, vy: 0, vx: 0
      };
      ctx.save();
      ctx.translate(0, -240);
      RF.drawFighter(ctx, ghost, frame, { scale: c === 0 ? 0.9 : 0.75 });
      ctx.restore();
      // Name box with CLEAR padding on all sides (measured, never crowded).
      ctx.font = 'bold 30px Arial, sans-serif';
      var nw = ctx.measureText(d.name).width;
      var nbx = card.x + 210 - (nw + 44) / 2;
      H.bevelPanel(ctx, nbx, 396, nw + 44, 48, 9, c === 0 ? '#7a2f08' : '#16283c');
      H.text3d(ctx, d.name, card.x + 210, 421, 'bold 30px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
      ctx.font = 'italic bold 15px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd9a8';
      ctx.fillText(d.title, card.x + 210, 462);
      // Stat bars.
      statBar(ctx, card.x + 30, 488, 200, 'SPEED', d.stats.speed);
      statBar(ctx, card.x + 30, 512, 200, 'POWER', d.stats.power);
      statBar(ctx, card.x + 30, 536, 200, 'RANGE', d.stats.range);
      statBar(ctx, card.x + 30, 560, 200, 'GUARD', d.stats.guard);
      ctx.font = 'italic 13px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe9c8';
      ctx.fillText('“' + d.flavour + '”', card.x + 210, 586);
    }
    // Move lists under the cards.
    for (var m = 0; m < 2; m++) {
      var cd = cards[m];
      var d2 = cd.def;
      ctx.textAlign = 'left';
      ctx.font = 'bold 13px Arial, sans-serif';
      ctx.fillStyle = '#ffd23e';
      ctx.fillText('MOVES', cd.x + 16, 622);
      ctx.font = '13px Arial, sans-serif';
      ctx.fillStyle = '#ffffff';
      var lines = d2.moves.map(function (mid) {
        var mv = global.EmberFighters.moveOf(d2.key, mid);
        return mv.name + ' — ' + mv.desc;
      });
      for (var li = 0; li < lines.length; li++) {
        ctx.fillText('· ' + lines[li], cd.x + 16, 644 + li * 18);
      }
    }
    // VS badge in the middle.
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowOffsetY = 5; ctx.shadowBlur = 0;
    var vg = ctx.createRadialGradient(632, 300, 6, 640, 308, 52);
    vg.addColorStop(0, '#fff3c8'); vg.addColorStop(0.5, '#ff5340'); vg.addColorStop(1, '#8a1e08');
    ctx.beginPath(); ctx.arc(640, 308, 50, 0, Math.PI * 2);
    ctx.fillStyle = vg; ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(640, 308, 50, 0, Math.PI * 2);
    ctx.lineWidth = 4; ctx.strokeStyle = '#3a1408'; ctx.stroke();
    H.text3d(ctx, 'VS', 640, 310, 'bold 44px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    H.text3d(ctx, 'ENTER — START THE FIGHT', 640, 692, 'bold 20px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
  }

  function drawTitle(ctx, match, frame) {
    ctx.fillStyle = 'rgba(10,5,2,0.35)';
    ctx.fillRect(0, 0, 1280, 720);
    H.text3d(ctx, 'EMBERFIST', 640, 150, 'bold 96px Arial, sans-serif', '#ffd23e', 'center', '#1a0d05');
    H.text3d(ctx, 'ARENA', 640, 240, 'bold 96px Arial, sans-serif', '#ff5340', 'center', '#1a0d05');
    H.text3d(ctx, 'KARA “THE EMBER BRAWLER”  vs  BRYN “THE TIDE KNIGHT”', 640, 312,
      'bold 20px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    H.text3d(ctx, 'TWO-PLAYER FIGHTING ON THE BURNING DOCKS · BEST OF 3 · FIRST TO 2 WINS', 640, 344,
      'bold 16px Arial, sans-serif', '#ffd9a8', 'center', '#1a0d05');
    var pulse = 0.75 + 0.25 * Math.sin(frame * 0.08);
    ctx.save();
    ctx.globalAlpha = pulse;
    H.text3d(ctx, 'PRESS ENTER', 640, 420, 'bold 30px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    ctx.restore();
    H.bevelPanel(ctx, 340, 470, 600, 96, 12, 'rgba(16,9,4,0.82)');
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd9a8';
    ctx.fillText('P1 KARA:  A/D MOVE · W JUMP · S BLOCK · J JAB · K UPPERCUT · L BURST (25)', 640, 492);
    ctx.fillStyle = '#c8e8f8';
    ctx.fillText('P2 BRYN:  ←/→ MOVE · ↑ JUMP · ↓ BLOCK · , SWING · . SLAM · / TOSS', 640, 516);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SUPER METER BUILDS AS YOU FIGHT · BLOCK CHIPS · UPPERCUT LAUNCHES', 640, 542);
  }

  function drawResults(ctx, match) {
    ctx.fillStyle = 'rgba(10,5,2,0.6)';
    ctx.fillRect(0, 0, 1280, 720);
    H.bevelPanel(ctx, 290, 60, 700, 600, 16, 'rgba(24,12,5,0.94)');
    H.text3d(ctx, 'MATCH RESULTS', 640, 108, 'bold 44px Arial, sans-serif', '#ffd23e', 'center', '#1a0d05');
    var w = match.fighters[match.koWinner >= 0 ? match.koWinner : 0];
    var lw = match.fighters[match.koWinner >= 0 ? 1 - match.koWinner : 1];
    var scoreLine = w.def.name + ' WINS THE MATCH ' + w.wins + '—' + lw.wins;
    H.text3d(ctx, scoreLine, 640, 160, 'bold 26px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    var st = match.stats;
    var rows = [
      ['DAMAGE DEALT', st.damage[0], st.damage[1]],
      ['HITS LANDED', st.hits[0], st.hits[1]],
      ['BEST COMBO', st.bestCombo[0], st.bestCombo[1]],
      ['BLOCKS', st.blocks[0], st.blocks[1]],
      ['SUPER MOVES USED', st.supers[0], st.supers[1]]
    ];
    // Table header.
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd9a8';
    ctx.fillText('STAT', 350, 210);
    ctx.textAlign = 'center';
    ctx.fillText('KARA', 640, 210);
    ctx.fillText('BRYN', 830, 210);
    ctx.strokeStyle = 'rgba(255,210,62,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(340, 226); ctx.lineTo(940, 226); ctx.stroke();
    for (var i = 0; i < rows.length; i++) {
      var y = 258 + i * 40;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.15)';
      ctx.fillRect(340, y - 19, 600, 38);
      ctx.font = 'bold 17px Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffe9c8';
      ctx.fillText(rows[i][0], 350, y);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffb02e';
      ctx.fillText(String(rows[i][1]), 640, y);
      ctx.fillStyle = '#8fe0f2';
      ctx.fillText(String(rows[i][2]), 830, y);
    }
    H.text3d(ctx, 'ROUNDS WON:  KARA ' + match.fighters[0].wins + '  —  BRYN ' + match.fighters[1].wins,
      640, 486, 'bold 18px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
    // Buttons.
    var buttons = [
      { id: 'next', label: 'NEXT STAGE', sub: 'The Sunken Pier', x: 330, y: 520, w: 200, h: 64 },
      { id: 'save', label: 'SAVE', sub: 'save replay', x: 540, y: 520, w: 200, h: 64 },
      { id: 'rematch', label: 'REMATCH', sub: 'same stage', x: 750, y: 520, w: 200, h: 64 }
    ];
    match._uiButtons = buttons;
    for (var b = 0; b < buttons.length; b++) {
      var btn = buttons[b];
      H.bevelPanel(ctx, btn.x, btn.y, btn.w, btn.h, 10, b === 0 ? '#7a2f08' : 'rgba(60,40,20,0.9)');
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(btn.label, btn.x + btn.w / 2, btn.y + 26);
      ctx.font = '13px Arial, sans-serif';
      ctx.fillStyle = '#ffd9a8';
      ctx.fillText(btn.sub, btn.x + btn.w / 2, btn.y + 48);
    }
    H.text3d(ctx, 'ENTER — NEXT STAGE   ·   R — REMATCH   ·   S — SAVE REPLAY', 640, 622,
      'bold 15px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
  }

  // ---------- main render ----------

  function render(ctx, match, frame) {
    ctx.save();
    if (match.shake > 0) {
      var sx = Math.sin(frame * 1.7) * match.shake * 0.6;
      var sy = Math.cos(frame * 2.3) * match.shake * 0.4;
      ctx.translate(sx, sy);
    }
    global.EmberRenderStage.drawStage(ctx, match, frame);
    drawProjectiles(ctx, match);
    var a = match.fighters[0], b = match.fighters[1];
    if (match.phase === 'ko' || match.phase === 'results') {
      var loser = match.fighters[1 - match.koWinner];
      var winner = match.fighters[match.koWinner];
      if (loser) RF.drawLying(ctx, loser, frame);
      if (winner) RF.drawFighter(ctx, winner, frame);
    } else if (match.phase === 'title') {
      // Posed fighters on the dock behind the title overlay.
      var ga = { def: a.def, x: 430, y: 0, facing: 1, state: 'idle', stateT: frame, walkCycle: 0, hp: 100, ghostHp: 100, meter: 0, wins: 0, attack: null, attackT: 0, guardFlash: 0, onGround: true, vy: 0, vx: 0 };
      var gb = { def: b.def, x: 850, y: 0, facing: -1, state: 'idle', stateT: frame, walkCycle: 0, hp: 100, ghostHp: 100, meter: 0, wins: 0, attack: null, attackT: 0, guardFlash: 0, onGround: true, vy: 0, vx: 0 };
      RF.drawFighter(ctx, ga, frame);
      RF.drawFighter(ctx, gb, frame);
    } else if (match.phase === 'select') {
      // No background fighters: the select cards carry the portraits, and the
      // posed pair would ghost through the dim overlay and clutter the cards.
    } else {
      RF.drawFighter(ctx, a, frame);
      RF.drawFighter(ctx, b, frame);
    }
    drawSparks(ctx, match);
    drawFloats(ctx, match);
    ctx.restore();

    if (match.phase === 'title') {
      drawTitle(ctx, match, frame);
      return;
    }
    if (match.phase === 'select') {
      drawSelect(ctx, match, frame);
      return;
    }
    if (match.phase === 'results') {
      drawHUD(ctx, match);
      drawResults(ctx, match);
      return;
    }
    drawHUD(ctx, match);
    if (match.phase !== 'ko') drawBanner(ctx, match);
    if (match.phase === 'ko' && match.banner) {
      // K.O. banner + winner line, high and clear of the fallen fighter.
      H.text3d(ctx, 'K.O.', 640, 150, 'bold 96px Arial, sans-serif', '#ff5340', 'center', '#1a0d05');
      H.text3d(ctx, match.banner.sub, 640, 214, 'bold 24px Arial, sans-serif', '#ffffff', 'center', '#1a0d05');
      H.text3d(ctx, 'ROUND ' + match.round + '  ·  FIRST TO ' + match.winsNeeded + ' WINS',
        640, 252, 'bold 15px Arial, sans-serif', '#ffd9a8', 'center', '#1a0d05');
    }
    // Combo counter, side of the screen.
    for (var f = 0; f < 2; f++) {
      var cf = match.fighters[f];
      if (cf.combo >= 2 && match.phase === 'fight') {
        var cxp = f === 0 ? 120 : 1160;
        H.text3d(ctx, cf.combo + ' HITS!', cxp, 220, 'bold 30px Arial, sans-serif', '#ffd23e', 'center', '#1a0d05');
      }
    }
  }

  global.EmberRender = {
    render: render, drawHUD: drawHUD, drawSelect: drawSelect,
    drawTitle: drawTitle, drawResults: drawResults, drawFighter: RF.drawFighter
  };
})(typeof window !== 'undefined' ? window : globalThis);
