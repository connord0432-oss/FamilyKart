import * as THREE from 'three';

/**
 * Everything that flies off, puffs up or ripples out during a race. All of it is made once,
 * before the start: particles live in a few instanced pools (one draw call each, nothing when
 * idle) and rings and blast domes are handed round, so a big pile-up builds nothing new.
 *
 * Effects on a kart are given the kart's speed, so they stay round it on screen. Left standing on
 * the road they would be a quarter of a second behind and in the driver's face.
 */
const WHITE = 0xffffff;
const TIER = [0xe0f2fe, 0x22b8ff, 0xff8a1f, 0xe23bff]; // the same colours as the drift sparks
const PALE = [0xffffff, 0xa5e8ff, 0xffe08a, 0xffc2ff];
const NEAR = 75; // no point in effects on karts further away than this

const _o = new THREE.Object3D();
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0); // never changed
const _n = new THREE.Vector3();
const rand = (a, b) => a + Math.random() * (b - a);

const N = 19; // numbers kept per particle
const [X, Y, Z, VX, VY, VZ, RX, RY, RZ, SX, SY, SZ, LIFE, MAX, S0, S1, GRAV, DRAG, CR] = Array.from({ length: N }, (_, i) => i);

/** A fixed number of particles of one shape. When it is full the oldest slot is reused. */
function createPool(parent, geometry, size, { additive = false, opacity = 1 } = {}) {
  const material = new THREE.MeshBasicMaterial({
    color: WHITE,
    transparent: true,
    opacity,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: false,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, size);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  _o.scale.setScalar(0.0001);
  _o.position.set(0, -500, 0);
  _o.updateMatrix();
  for (let i = 0; i < size; i++) {
    mesh.setMatrixAt(i, _o.matrix);
    mesh.setColorAt(i, _c.setHex(WHITE));
  }
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = false;
  mesh.renderOrder = 3;
  parent.add(mesh);

  const a = new Float32Array(size * N);
  const g = new Float32Array(size);
  const b = new Float32Array(size);
  let alive = 0;
  let next = 0;

  return {
    mesh,
    add(x, y, z, vx, vy, vz, color, life, s0, s1, gravity, drag, spin, still) {
      const i = alive < size ? alive++ : next++ % size;
      const j = i * N;
      a[j + X] = x; a[j + Y] = y; a[j + Z] = z;
      a[j + VX] = vx; a[j + VY] = vy; a[j + VZ] = vz;
      if (still) {
        a[j + RX] = still.x; a[j + RY] = still.y; a[j + RZ] = still.z;
      } else {
        a[j + RX] = Math.random() * 6; a[j + RY] = Math.random() * 6; a[j + RZ] = Math.random() * 6;
      }
      a[j + SX] = rand(-spin, spin); a[j + SY] = rand(-spin, spin); a[j + SZ] = rand(-spin, spin);
      a[j + LIFE] = life; a[j + MAX] = life;
      a[j + S0] = s0; a[j + S1] = s1;
      a[j + GRAV] = gravity; a[j + DRAG] = drag;
      _c.setHex(color);
      a[j + CR] = _c.r;
      g[i] = _c.g;
      b[i] = _c.b;
      mesh.visible = true;
    },
    update(dt) {
      if (!alive) return;
      for (let i = 0; i < alive; i++) {
        const j = i * N;
        a[j + LIFE] -= dt;
        if (a[j + LIFE] <= 0) {
          // Close the gap with the last one
          alive--;
          if (i < alive) {
            a.copyWithin(j, alive * N, alive * N + N);
            g[i] = g[alive];
            b[i] = b[alive];
          }
          i--;
          continue;
        }
        const damp = Math.max(0, 1 - a[j + DRAG] * dt);
        a[j + VX] *= damp;
        a[j + VZ] *= damp;
        a[j + VY] -= a[j + GRAV] * dt;
        const x = (a[j + X] += a[j + VX] * dt);
        const y = (a[j + Y] += a[j + VY] * dt);
        const z = (a[j + Z] += a[j + VZ] * dt);
        const u = 1 - a[j + LIFE] / a[j + MAX];
        // Solid ones shrink away at the end; glowing ones dim, which looks the same as fading
        const left = additive ? 1 : Math.min(1, (1 - u) * 3);
        _o.position.set(x, y, z);
        _o.rotation.set((a[j + RX] += a[j + SX] * dt), (a[j + RY] += a[j + SY] * dt), (a[j + RZ] += a[j + SZ] * dt));
        _o.scale.setScalar(Math.max(0.001, (a[j + S0] + (a[j + S1] - a[j + S0]) * u) * left));
        _o.updateMatrix();
        mesh.setMatrixAt(i, _o.matrix);
        const k = additive ? 1 - u * u : 1;
        mesh.instanceColor.setXYZ(i, a[j + CR] * k, g[i] * k, b[i] * k);
      }
      mesh.count = alive;
      mesh.visible = alive > 0;
      if (!alive) mesh.count = 1; // keeps it drawable for the warm-up
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      material.dispose();
    },
  };
}

let geos = null;
function shapes() {
  if (geos) return geos;
  const star = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 0.62 : 1.12;
    const t = (i / 16) * Math.PI * 2;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r, Math.sin(t) * r);
  }
  star.closePath();
  geos = {
    shard: new THREE.OctahedronGeometry(0.27, 0),
    paper: new THREE.BoxGeometry(0.34, 0.055, 0.24),
    ice: new THREE.OctahedronGeometry(0.36, 0).scale(0.68, 1.45, 0.68),
    spark: new THREE.OctahedronGeometry(0.18, 0),
    puff: new THREE.IcosahedronGeometry(0.38, 1),
    streak: new THREE.OctahedronGeometry(0.22, 0).scale(0.5, 0.42, 3.4),
    ring: new THREE.RingGeometry(0.78, 1.04, 32).rotateX(-Math.PI / 2),
    core: new THREE.RingGeometry(0.45, 0.68, 28).rotateX(-Math.PI / 2),
    burst: new THREE.ShapeGeometry(star).rotateX(-Math.PI / 2),
    dome: new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    pillar: new THREE.CylinderGeometry(0.2, 0.42, 3.6, 16, 1, true).translate(0, 1.8, 0),
  };
  return geos;
}

const glowing = (color, opacity) => new THREE.MeshBasicMaterial({
  color, transparent: true, opacity, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
});

export function createVfx(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const geo = shapes();

  const pools = {
    shard: createPool(group, geo.shard, 80),
    paper: createPool(group, geo.paper, 72),
    ice: createPool(group, geo.ice, 80),
    puff: createPool(group, geo.puff, 72, { opacity: 0.75 }),
    spark: createPool(group, geo.spark, 200, { additive: true }),
    streak: createPool(group, geo.streak, 140, { additive: true }),
  };
  const poolList = Object.values(pools);

  // --- Rings -------------------------------------------------------------------------------
  const rings = Array.from({ length: 12 }, () => {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(geo.ring, glowing(WHITE, 0));
    const inner = new THREE.Mesh(geo.core, glowing(WHITE, 0));
    inner.position.y = 0.04;
    g.add(outer, inner);
    g.visible = false;
    group.add(g);
    return { g, outer, inner, life: 0, max: 1, s0: 1, s1: 4, alpha: 1, spin: 0, rise: 0, v: new THREE.Vector3(), drag: 0, up: new THREE.Vector3(0, 1, 0) };
  });
  let nextRing = 0;

  /** @param carry velocity to travel with, such as a kart's */
  function ring(at, up, { color = 0xfacc15, innerColor = 0xfef9c3, startScale = 0.6, endScale = 4.8, duration = 0.45, opacity = 0.92, spinSpeed = 2.2, riseSpeed = 0.5, starburst = false, carry = null } = {}) {
    const r = rings[nextRing++ % rings.length];
    r.outer.geometry = starburst ? geo.burst : geo.ring;
    r.outer.material.color.setHex(color);
    r.inner.material.color.setHex(innerColor);
    r.life = r.max = duration;
    r.s0 = startScale;
    r.s1 = endScale;
    r.alpha = opacity;
    r.spin = spinSpeed;
    r.rise = riseSpeed;
    r.up.copy(up || _up);
    if (carry) r.v.copy(carry);
    else r.v.set(0, 0, 0);
    r.g.position.copy(at);
    r.g.quaternion.setFromUnitVectors(_up, r.up);
    r.g.scale.setScalar(startScale);
    r.g.visible = true;
  }

  // --- The bell going off --------------------------------------------------------------------
  const domes = Array.from({ length: 2 }, () => {
    const g = new THREE.Group();
    const parts = [
      [geo.dome, 0x2563eb, 0.72, 1, 1],
      [geo.dome, 0x38bdf8, 0.82, 0.78, 1.15],
      [geo.dome, 0xfef9c3, 0.92, 0.52, 1.55],
      [geo.pillar, 0x38bdf8, 0.76, 1.5, 1],
      [geo.pillar, 0xfef08a, 0.92, 0.7, 1.3],
    ].map(([shape, color, opacity, scale, haste]) => {
      const mesh = new THREE.Mesh(shape, glowing(color, 0));
      mesh.scale.set(scale, shape === geo.pillar ? 1 : scale, scale);
      g.add(mesh);
      return { mesh, opacity, haste, pillar: shape === geo.pillar, scale };
    });
    g.visible = false;
    group.add(g);
    return { g, parts, life: 0 };
  });
  let nextDome = 0;
  const DOME_LIFE = 0.92;

  function dome(at, up) {
    const d = domes[nextDome++ % domes.length];
    d.life = DOME_LIFE;
    d.g.position.copy(at);
    d.g.quaternion.setFromUnitVectors(_up, up || _up);
    d.g.scale.setScalar(0.65);
    d.g.visible = true;
  }

  /** A handful of bits thrown outwards. `carry` as for rings. */
  function burst(at, color, count = 10, { shape = 'shard', palette = null, minSpeed = 6, maxSpeed = 13, minVy = 4, maxVy = 11, gravity = 19, duration = 0.58, scaleMin = 0.75, scaleMax = 1.25, drag = 0, carry = null } = {}) {
    const pool = pools[shape] || pools.shard;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.22, 0.22);
      const v = rand(minSpeed, maxSpeed);
      const s = rand(scaleMin, scaleMax);
      pool.add(at.x, at.y, at.z, Math.cos(a) * v + (carry ? carry.x : 0), rand(minVy, maxVy) + (carry ? carry.y : 0), Math.sin(a) * v + (carry ? carry.z : 0),
        palette ? palette[i % palette.length] : color, duration * rand(0.8, 1.15), s, s * 0.35, gravity, drag, 9);
    }
  }

  /** One drifting particle: 'puff', 'spark' or 'streak' (which can be laid along the road). */
  function mote(at, v, color, { kind = 'spark', startScale = 0.8, endScale = 0.08, life = 0.42, gravity = 0, drag = 1.5, spin = 6.5, still = null } = {}) {
    (pools[kind] || pools.spark).add(at.x, at.y, at.z, v.x, v.y, v.z, color, life, startScale, endScale, gravity, drag, still ? 0 : spin, still);
  }

  // --- What the karts do to the world ------------------------------------------------------------
  const seen = new Map();

  const kartV = (racer) => seen.get(racer.id)?.v || _q.set(0, 0, 0);

  function puffs(at, n, v, colors, { spread = 1.1, up = 2.4, size = 0.8, life = 0.5 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      pools.puff.add(at.x + Math.cos(a) * spread, at.y + 0.2, at.z + Math.sin(a) * spread,
        Math.cos(a) * 4.5 + v.x, rand(0.6, up), Math.sin(a) * 4.5 + v.z, colors[i % colors.length], life * rand(0.8, 1.2), size * 0.5, size * rand(1, 1.5), -0.5, 1.8, 2);
    }
  }

  const DUST = [0xffffff, 0xe6edf7, 0xcdd9ea];
  const STEAM = [0xfff7ed, 0xfde0b0];

  /** Look at each kart near the camera and mark whatever just happened to it. */
  function watch(racers, eye, dt) {
    for (const r of racers) {
      let k = seen.get(r.id);
      if (!k) seen.set(r.id, (k = { at: r.worldPos.clone(), v: new THREE.Vector3(), boost: 0, tier: 0, drift: 0, air: 0, trail: 0, heading: new THREE.Euler() }));
      if (dt > 0) {
        _v.copy(r.worldPos).sub(k.at).divideScalar(dt);
        if (_v.lengthSq() > 200 * 200) _v.set(0, 0, 0); // put back on the road, not driven there
        k.v.lerp(_v, 0.5);
      }
      k.at.copy(r.worldPos);
      const boost = r.falling ? 0 : r.boostTimer || 0;
      const tier = Math.min(3, Math.max(1, r.boostTier || 1));
      const drift = r.drifting ? r.driftTier || 0 : 0;
      const air = r.airY || 0;
      if (eye && r.worldPos.distanceToSquared(eye) < NEAR * NEAR) {
        const up = _n.set(0, 1, 0).applyQuaternion(r.worldQuat);
        if (boost > k.boost + 0.2) {
          _p.copy(r.worldPos).addScaledVector(up, 0.5 + air);
          _q.copy(k.v).multiplyScalar(0.93);
          ring(_p, up, { color: TIER[tier], innerColor: PALE[tier], startScale: 0.9, endScale: 2.6 + tier * 0.9, duration: 0.3 + tier * 0.06, opacity: 0.85, spinSpeed: 4, riseSpeed: 0.4, carry: _q });
          burst(_p, TIER[tier], 6 + tier * 4, { shape: 'spark', palette: [TIER[tier], PALE[tier], WHITE], minSpeed: 4, maxSpeed: 9 + tier * 2, minVy: 1.5, maxVy: 6 + tier, gravity: 9, duration: 0.4, scaleMin: 0.9, scaleMax: 1.4 + tier * 0.2, drag: 1.2, carry: _q });
        }
        if (drift > k.drift) {
          // The sparks have changed colour: say so where the wheels meet the road
          _v.set(-(r.driftDir || 0) * 0.2, 0.3, 1.2).applyQuaternion(r.worldQuat);
          _p.copy(r.worldPos).add(_v);
          _q.copy(k.v).multiplyScalar(0.96);
          ring(_p, up, { color: TIER[drift], innerColor: WHITE, startScale: 0.4, endScale: 1.6 + drift * 0.6, duration: 0.26, opacity: 1, spinSpeed: 6, starburst: true, carry: _q });
          burst(_p, TIER[drift], 6 + drift * 3, { shape: 'spark', palette: [TIER[drift], WHITE], minSpeed: 3, maxSpeed: 8, minVy: 3, maxVy: 8, gravity: 16, duration: 0.36, scaleMin: 1, scaleMax: 1.7, carry: _q });
        }
        if (air < 0.05 && k.air > 0.9 && !r.falling && !(r.respawnTimer > 0)) {
          const weight = Math.min(1, k.air / 4);
          _p.copy(r.worldPos).addScaledVector(up, 0.15);
          _q.copy(k.v).multiplyScalar(0.8);
          puffs(_p, 7 + Math.round(weight * 7), _q, DUST, { size: 0.95 + weight * 0.7, up: 3 });
          ring(_p, up, { color: 0x8195b3, innerColor: 0x44506a, startScale: 1, endScale: 2.4 + weight * 1.6, duration: 0.26, opacity: 0.5, riseSpeed: 0, carry: _q });
        }
        // Slipstream of light behind anybody going faster than they should
        if (boost > 0 || r.starTimer > 0 || r.sleighTimer > 0) {
          k.trail += dt;
          if (k.trail > 0.028) {
            k.trail = 0;
            k.heading.setFromQuaternion(r.worldQuat);
            const c = r.starTimer > 0 ? _c.setHSL((k.at.x * 0.03 + performance.now() * 0.001) % 1, 1, 0.6).getHex() : TIER[tier];
            for (const side of [-1, 1]) {
              _v.set(side * rand(0.4, 1.15), rand(0.35, 1.0) + air, 1.7).applyQuaternion(r.worldQuat);
              pools.streak.add(k.at.x + _v.x, k.at.y + _v.y, k.at.z + _v.z, k.v.x * 0.8, k.v.y * 0.8, k.v.z * 0.8, Math.random() < 0.3 ? PALE[tier] : c, 0.34, 1.1 + tier * 0.25, 0.25, 0, 1, 0, k.heading);
            }
          }
        }
      }
      k.boost = boost;
      k.drift = drift;
      k.air = air < 0.05 ? 0 : Math.max(k.air, air);
    }
  }

  return {
    group,
    ring,
    burst,
    mote,
    dome,

    /** Two hard things met. `other` is the kart it met, if it was a kart. */
    bump(racer, other = null) {
      const v = kartV(racer);
      if (other) _p.addVectors(racer.worldPos, other.worldPos).multiplyScalar(0.5);
      else _p.copy(racer.worldPos).add(_v.set(Math.sign(racer.lat || 1) * 1.1, 0, -0.6).applyQuaternion(racer.worldQuat));
      // High and a little behind, or the karts themselves hide it
      _p.add(_v.set(0, 1.1, 1).applyQuaternion(racer.worldQuat));
      _q.copy(v).multiplyScalar(0.95);
      burst(_p, 0xffd46b, 12, { shape: 'spark', palette: [0xffd46b, WHITE, 0xff9a3c], minSpeed: 3, maxSpeed: 9, minVy: 1, maxVy: 7, gravity: 18, duration: 0.36, scaleMin: 1.2, scaleMax: 2.2, carry: _q });
    },
    /** You got somebody: big and tall enough to see from behind them. */
    strike(victim) {
      _p.copy(victim.worldPos);
      _p.y += 1.2;
      _q.copy(kartV(victim)).multiplyScalar(0.5);
      ring(_p, null, { color: 0xff3d6e, innerColor: WHITE, startScale: 1.2, endScale: 5.5, duration: 0.5, opacity: 1, starburst: true, riseSpeed: 3, carry: _q });
      burst(_p, 0xffd21f, 18, { palette: [0xff2459, 0xffc400, 0x35d0ff], minSpeed: 2, maxSpeed: 6, minVy: 9, maxVy: 21, gravity: 19, duration: 0.95, scaleMin: 1.8, scaleMax: 3, carry: _q });
    },
    /** Up a place; more of it for taking the lead. */
    cheer(racer, lead) {
      _p.copy(racer.worldPos);
      _p.y += 0.9 + (racer.airY || 0);
      _q.copy(kartV(racer)).multiplyScalar(0.96);
      const gold = [0xffd21f, 0xfff3b0, WHITE];
      ring(_p, null, { color: 0xffc21a, innerColor: 0xfff3b0, startScale: 0.8, endScale: lead ? 4.6 : 2.8, duration: lead ? 0.6 : 0.36, opacity: 0.8, riseSpeed: lead ? 3 : 1.8, starburst: lead, carry: _q });
      burst(_p, 0xffd21f, lead ? 18 : 8, { shape: 'spark', palette: gold, minSpeed: 1.5, maxSpeed: lead ? 6 : 3.5, minVy: 5, maxVy: lead ? 12 : 8, gravity: 11, duration: lead ? 0.8 : 0.5, scaleMin: 0.9, scaleMax: 1.8, carry: _q });
      if (lead) burst(_p, 0xffd21f, 16, { shape: 'paper', palette: [0xffd21f, 0xff2e63, 0x38bdf8, 0x4ade80, WHITE], minSpeed: 3, maxSpeed: 8, minVy: 6, maxVy: 12, gravity: 12, duration: 0.95, drag: 0.8, scaleMin: 0.7, scaleMax: 1.1, carry: _q });
    },
    /** A coin, straight into the purse. */
    coin(at, racer) {
      const v = racer ? _q.copy(kartV(racer)).multiplyScalar(0.97) : null;
      burst(racer ? _p.copy(racer.worldPos).lerp(at, 0.4).setY(at.y + 0.2) : at, 0xffd21f, 7, { shape: 'spark', palette: [0xffd21f, 0xfff3b0, 0xffa51f], minSpeed: 1.2, maxSpeed: 3.6, minVy: 4, maxVy: 8, gravity: 13, duration: 0.42, scaleMin: 1, scaleMax: 1.7, carry: v });
    },
    /** Something soft and steamy off the back, for cocoa. */
    steam(racer) {
      _p.copy(racer.worldPos).add(_v.set(0, 0.9 + (racer.airY || 0), 1.6).applyQuaternion(racer.worldQuat));
      puffs(_p, 7, _q.copy(kartV(racer)).multiplyScalar(0.72), STEAM, { spread: 0.5, up: 4, size: 0.62, life: 0.42 });
    },
    velocity: kartV,
    update(dt, racers, eye) {
      if (racers) watch(racers, eye, dt);
      for (const p of poolList) p.update(dt);
      for (const r of rings) {
        if (r.life <= 0) continue;
        r.life -= dt;
        if (r.life <= 0) {
          r.g.visible = false;
          continue;
        }
        const u = 1 - r.life / r.max;
        r.g.scale.setScalar(r.s0 + (r.s1 - r.s0) * (1 - (1 - u) ** 2.4));
        r.g.rotateY(r.spin * dt);
        r.g.position.addScaledVector(r.up, r.rise * dt).addScaledVector(r.v, dt);
        r.outer.material.opacity = r.alpha * (1 - u * u);
        r.inner.material.opacity = r.alpha * 0.85 * Math.max(0, 1 - u * 1.35);
      }
      for (const d of domes) {
        if (d.life <= 0) continue;
        d.life -= dt;
        if (d.life <= 0) {
          d.g.visible = false;
          continue;
        }
        const u = 1 - d.life / DOME_LIFE;
        d.g.scale.setScalar(0.7 + (1 - (1 - u) ** 2.5) * 9.5);
        for (const p of d.parts) {
          p.mesh.material.opacity = p.opacity * Math.max(0, 1 - (u * p.haste) ** 2);
          if (p.pillar) p.mesh.scale.set(p.scale * (1 - u * 0.65), 0.55 + Math.sin(Math.min(1, u * 1.45) * 1.57) * 1.35, p.scale * (1 - u * 0.65));
        }
      }
    },
    dispose() {
      for (const p of poolList) p.dispose();
      for (const r of rings) for (const m of [r.outer, r.inner]) m.material.dispose();
      for (const d of domes) for (const p of d.parts) p.mesh.material.dispose();
      seen.clear();
      scene.remove(group);
    },
  };
}
