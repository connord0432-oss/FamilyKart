import * as THREE from 'three';

/**
 * Drivers' faces, painted once per character and mood. `style.eyes` and `style.mouth` come
 * from cast.js, so nobody pulls quite the same face.
 */
const INK = '#0f172a';
const LIP = '#3b1d1e';
const W = 192;
const cache = new Map();

export function faceTexture(id, style, mood) {
  const key = `${id}|${mood}`;
  if (!cache.has(key)) cache.set(key, paint(style, mood));
  return cache.get(key);
}

function paint({ eyes, mouth }, mood) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = 160;
  const c = canvas.getContext('2d');
  c.lineCap = 'round';
  c.lineJoin = 'round';

  const oval = (x, y, rx, ry, fill, stroke, lw = 4) => {
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
  };
  const line = (pts, col, lw) => {
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    if (pts.length === 6) c.quadraticCurveTo(...pts.slice(2));
    else for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
  };

  oval(34, 98, 18, 11, 'rgba(251,113,133,0.85)');
  oval(158, 98, 18, 11, 'rgba(251,113,133,0.85)');

  const blink = mood.endsWith('Blink');
  const base = blink ? mood.slice(0, -5) : mood;
  const shut = (x, up) => line([x - 17, 64, x, up ? 40 : 82, x + 17, 64], INK, 8);
  const ball = (x, y, rx, ry, px, py, pr) => {
    oval(x, y, rx, ry, '#ffffff', INK, 4.5);
    oval(x + px, y + py, pr, pr * 1.1, INK);
    oval(x + px - pr * 0.35, y + py - pr * 0.4, pr * 0.34, pr * 0.34, '#ffffff');
  };

  // Eyes
  for (const s of [-1, 1]) {
    const x = 96 + s * 34;
    if (blink || (base === 'cheer' && eyes === 'sleepy')) { shut(x, base === 'cheer' || base === 'smile'); continue; }
    if (base === 'shock') { ball(x, 56, 27 + (s > 0 ? 3 : 0), 31, s * 3, 2, 6.5); continue; }
    if (base === 'sad') {
      ball(x, 64, 23, 24, 0, 9, 11);
      continue;
    }
    if (eyes === 'googly') ball(x, 58, s < 0 ? 28 : 22, s < 0 ? 30 : 24, s < 0 ? 9 : -5, s < 0 ? 8 : -7, 10);
    else if (eyes === 'cross') ball(x, 60, 24, 25, -s * 11, 3, 10);
    else if (eyes === 'tiny') ball(x, 58, 27, 28, s * 2, 0, 6);
    else if (eyes === 'sleepy') {
      ball(x, 62, 24, 23, s * 3, 5, 10);
      c.save();
      c.beginPath();
      c.ellipse(x, 62, 26, 25, 0, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = '#f0b48f';
      c.fillRect(x - 28, 34, 56, base === 'determined' ? 32 : 26);
      c.restore();
      line([x - 24, base === 'determined' ? 65 : 60, x + 24, base === 'determined' ? 65 : 60], INK, 5);
    } else if (eyes === 'wink' && s > 0 && base !== 'determined') shut(x, true);
    else {
      oval(x, 60, 17, 22, INK);
      oval(x - 6, 51, 7, 8, '#ffffff');
      oval(x + 6, 68, 3.5, 3.5, '#ffffff');
      if (eyes === 'wink') for (const l of [-1, 0, 1]) line([x + s * 14, 46 + l * 7, x + s * 25, 38 + l * 9], INK, 4.5);
    }
  }

  // Eyebrows do most of the acting
  const lift = { smile: 0, cheer: -7, determined: 6, shock: -8, sad: 0 }[base];
  const tilt = { smile: -4, cheer: -8, determined: 14, shock: -11, sad: -17 }[base];
  for (const s of [-1, 1]) {
    const odd = eyes === 'googly' && s > 0 && base === 'smile' ? -7 : 0;
    const y = 24 + lift + odd;
    line([96 + s * 18, y + tilt * 0.6, 96 + s * 52, y - tilt * 0.6], '#451a03', 9);
  }

  // Mouth
  const teethRow = (x, y, w, h, n) => {
    c.fillStyle = '#ffffff';
    c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(15,23,42,0.35)';
    c.lineWidth = 2;
    for (let i = 1; i < n; i++) { c.beginPath(); c.moveTo(x + (w * i) / n, y); c.lineTo(x + (w * i) / n, y + h); c.stroke(); }
  };
  const open = (rx, ry, cy = 116) => {
    const shape = () => {
      c.beginPath();
      c.moveTo(96 - rx, cy - ry * 0.7);
      c.quadraticCurveTo(96, cy - ry * 0.35, 96 + rx, cy - ry * 0.7);
      c.quadraticCurveTo(96 + rx * 0.85, cy + ry, 96, cy + ry);
      c.quadraticCurveTo(96 - rx * 0.85, cy + ry, 96 - rx, cy - ry * 0.7);
      c.closePath();
    };
    c.save();
    shape();
    c.fillStyle = '#7f1d1d';
    c.fill();
    c.clip();
    oval(96, cy + ry * 0.85, rx * 0.62, ry * 0.6, '#fb7185');
    if (mouth === 'gap') { c.fillStyle = '#fff'; c.fillRect(74, cy - ry, 16, ry * 0.95); c.fillRect(102, cy - ry, 16, ry * 0.95); }
    else teethRow(96 - rx, cy - ry, rx * 2, ry * 0.8, 7);
    c.restore();
    shape();
    c.strokeStyle = LIP;
    c.lineWidth = 4.5;
    c.stroke();
  };

  if (base === 'shock') {
    oval(96, 122, mouth === 'wobble' ? 26 : 20, 25, '#7f1d1d', LIP, 5);
    oval(96, 137, 12, 8, '#fb7185');
  } else if (base === 'sad') {
    c.strokeStyle = LIP;
    c.lineWidth = 7.5;
    c.beginPath();
    c.moveTo(68, 128);
    c.bezierCurveTo(78, 100, 114, 100, 124, 128);
    c.stroke();
    // One very dramatic tear
    c.fillStyle = '#7dd3fc';
    c.beginPath();
    c.moveTo(146, 84);
    c.quadraticCurveTo(160, 110, 146, 112);
    c.quadraticCurveTo(132, 110, 146, 84);
    c.fill();
  } else if (base === 'cheer') {
    open(38, 28);
  } else if (base === 'determined') {
    if (mouth === 'tongue' || mouth === 'wobble') {
      line([72, 112, 96, 106, 122, 112], LIP, 7);
      oval(118, 118, 9, 12, '#fb7185', LIP, 3.5);
    } else {
      c.save();
      c.beginPath();
      c.roundRect(64, 100, 64, 24, 11);
      c.clip();
      teethRow(64, 100, 64, 24, 6);
      line([64, 112, 128, 112], 'rgba(15,23,42,0.5)', 2.5);
      c.restore();
      c.strokeStyle = LIP;
      c.lineWidth = 5;
      c.beginPath();
      c.roundRect(64, 100, 64, 24, 11);
      c.stroke();
    }
  } else if (mouth === 'grin') {
    open(34, 17, 112);
  } else if (mouth === 'tongue') {
    oval(110, 126, 12, 17, '#fb7185', LIP, 4);
    line([110, 116, 110, 130], '#e11d48', 2.5);
    line([64, 104, 96, 130, 128, 104], LIP, 8);
  } else if (mouth === 'teeth') {
    line([62, 102, 96, 132, 130, 102], LIP, 8);
    c.fillStyle = '#fff';
    c.strokeStyle = LIP;
    c.lineWidth = 3;
    for (const x of [82, 97]) { c.beginPath(); c.roundRect(x, 114, 14, 19, 3); c.fill(); c.stroke(); }
  } else if (mouth === 'gap') {
    open(30, 18, 113);
  } else if (mouth === 'wobble') {
    c.strokeStyle = LIP;
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(62, 114);
    c.bezierCurveTo(74, 98, 84, 132, 98, 114);
    c.bezierCurveTo(110, 98, 118, 130, 132, 108);
    c.stroke();
  } else {
    line([60, 100, 96, 138, 132, 100], LIP, 8);
    line([54, 98, 64, 102], LIP, 6);
    line([138, 98, 128, 102], LIP, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.dispose = () => {}; // shared between races
  return tex;
}
