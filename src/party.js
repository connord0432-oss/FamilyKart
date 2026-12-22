import * as THREE from 'three';

const MAX = 420;
const COLORS = [0xff2e63, 0xfacc15, 0x22c55e, 0x38bdf8, 0xe879f9, 0xffffff].map((c) => new THREE.Color(c));
const HIDDEN = -9999;

/** Confetti and fireworks for the whole game, in one draw call that costs nothing when idle. */
export function createParty(scene) {
  const pos = new Float32Array(MAX * 3).fill(HIDDEN);
  const col = new Float32Array(MAX * 3);
  const bits = Array.from({ length: MAX }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), g: 0, drag: 0, c: COLORS[0], paper: false }));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.55, vertexColors: true, fog: false, transparent: true, depthWrite: false }));
  points.frustumCulled = false;
  points.visible = false;
  scene.add(points);

  let next = 0;
  let alive = 0;
  let shells = [];

  function bit(p, v, c, life, g, drag, paper) {
    const i = next++ % MAX;
    const b = bits[i];
    if (b.life <= 0) alive++;
    b.v.copy(v);
    Object.assign(b, { life, max: life, g, drag, c, paper });
    pos.set([p.x, p.y, p.z], i * 3);
    points.visible = true;
  }

  const _v = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const rand = (a) => (Math.random() - 0.5) * 2 * a;

  /** Paper everywhere, tumbling down around `at`. */
  function confetti(at, n = 90, spread = 5) {
    for (let i = 0; i < n; i++) {
      _p.set(at.x + rand(spread), at.y + rand(1.5), at.z + rand(spread));
      _v.set(rand(5), 5 + Math.random() * 8, rand(5));
      bit(_p, _v, COLORS[i % COLORS.length], 2.2 + Math.random() * 1.4, 7, 1.5, true);
    }
  }

  function burst(at, power) {
    const c = COLORS[Math.floor(Math.random() * COLORS.length)];
    const c2 = COLORS[Math.floor(Math.random() * COLORS.length)];
    for (let i = 0; i < 46; i++) {
      _v.randomDirection().multiplyScalar(power * (0.75 + Math.random() * 0.35));
      bit(at, _v, i % 3 ? c : c2, 1.1 + Math.random() * 0.5, 6, 1.1, false);
    }
  }

  /** Let off a few rockets around `at`, one after another. */
  function fireworks(at, n = 5, { spread = 26, height = 26, power = 22, gap = 0.32 } = {}) {
    for (let i = 0; i < n; i++) {
      shells.push({ wait: i * gap, power, at: new THREE.Vector3(at.x + rand(spread), at.y + height + rand(6), at.z + rand(spread)) });
    }
  }

  function update(dt, onBang) {
    if (shells.length) {
      shells = shells.filter((s) => {
        s.wait -= dt;
        if (s.wait > 0) return true;
        burst(s.at, s.power);
        onBang?.(s.at);
        return false;
      });
    }
    if (!alive) return;
    alive = 0;
    for (let i = 0; i < MAX; i++) {
      const b = bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      const j = i * 3;
      if (b.life <= 0) {
        pos[j + 1] = HIDDEN;
        continue;
      }
      alive++;
      b.v.y -= b.g * dt;
      b.v.multiplyScalar(Math.max(0, 1 - b.drag * dt));
      const flutter = b.paper ? Math.sin(b.life * 9 + i) * 1.6 : 0;
      pos[j] += (b.v.x + flutter) * dt;
      pos[j + 1] += b.v.y * dt;
      pos[j + 2] += b.v.z * dt;
      // Paper flickers as it turns over; sparks burn out
      const k = b.paper ? 0.65 + 0.35 * Math.sin(b.life * 14 + i) : Math.min(1, (b.life / b.max) * 1.6);
      col[j] = b.c.r * k;
      col[j + 1] = b.c.g * k;
      col[j + 2] = b.c.b * k;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
    if (!alive) points.visible = false;
  }

  function clear() {
    shells = [];
    for (const b of bits) b.life = 0;
    pos.fill(HIDDEN);
    alive = 0;
    points.visible = false;
  }

  return { confetti, fireworks, update, clear };
}
