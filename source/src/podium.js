import * as THREE from 'three';
import { LIGHT, shiny } from './quality.js';
import { skyDome, board, fitText, lightCone, mat } from './worlds/kit.js';
import { makeRng, paintGeoColor, mergeGeoList, makeInstancedFromMatrices, makePedestalPlaqueTexture, makeSnowflakeTexture, buildAuroraRibbons } from './worlds/parts.js';
import { teddy, miner, alien, pine, many, single, scenery, bulbPlaces, saucer, sugarLump, biscuit, spoon, coil, BLOCK_SIZES, BULB_COLORS } from './podiumparts.js';

/**
 * The set for the prize-giving. ceremony.js decides what happens and when; everything here just
 * does as it is told: who drives out, who lands on which block, and what falls in the tea.
 */
const KART_BACK = Math.PI; // karts are built facing away from the camera
const CUP_Y = 7.3; // where the trophy floats, above the champion
const BEAM_FROM = 5;

function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.34);
  s.bezierCurveTo(-0.62, 0.02, -0.36, 0.46, 0, 0.17);
  s.bezierCurveTo(0.36, 0.46, 0.62, 0.02, 0, -0.34);
  return s;
}

/** Seconds from `arrive` until each of the top three is actually there. */
export const ARRIVE = { 1: 1.5, 2: 0.3, 3: 1.05 };

/** Where the camera wants to be. `half` is how much of the stage has to fit across the picture. */
const SHOTS = {
  far: { x: 0, y: 7.5, z: -2, half: 20, up: 0.24, sway: 0.5, lift: 0.1 },
  wide: { x: 0, y: 7.2, z: 0, half: 15.5, up: 0.16, sway: 0.3, lift: 0.1 },
  spoon: { x: 0.8, y: 2.5, z: 9.4, half: 6.6, up: 0.2, sway: 0.16, lift: 0.26 },
  mark: { x: 0, y: 1.5, z: 9.4, half: 5.4, up: 0.2, sway: 0.16, lift: 0.3 },
  podium: { x: 0, y: 4.6, z: 0, half: 9.6, up: 0.18, sway: 0.13, lift: 0.22 },
  champion: { x: 0, y: 7.1, z: 0, half: 10.8, up: 0.1, sway: 0.16, lift: 0.27 },
  tea: { x: 0, y: 9.6, z: 0, half: 6.6, up: 0.34, sway: 0.2, lift: 0.17 },
  end: { x: 0, y: 5.5, z: 0, half: 7.3, up: 0.09, sway: 0.12, lift: 0, columns: true },
  photo: { x: 0, y: 5.6, z: 0, half: 15, up: 0.13, sway: 0, lift: 0.14 },
};

export function buildPodiumScene(standings, createKartVisual) {
  const group = new THREE.Group();
  const rng = makeRng(2512);
  const top = standings.slice(0, 3);
  const others = standings.slice(3, 8);

  // --- Night sky and light ---
  const sky = skyDome((ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    g.addColorStop(0, '#060a2a');
    g.addColorStop(0.6, '#1b2f7c');
    g.addColorStop(1, '#7a6fc8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.3 + (i % 6) * 0.11})`;
      ctx.fillRect((i * 379) % w, (i * 83) % (h * 0.5), 2.5, 2.5);
    }
  });
  sky.scale.setScalar(0.24);
  const aurora = buildAuroraRibbons(0, -10, 145, 54);
  const key = new THREE.DirectionalLight(0xfff0d0, 1.7);
  key.position.set(14, 28, 22);
  group.add(sky, aurora.group, new THREE.HemisphereLight(0xdbe6ff, 0x4a4468, 1.15), key, scenery());

  const trees = [[], []];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI + (i / 25 - 0.5) * Math.PI * 1.25;
    const r = 25 + (i % 3) * 5.5 + rng() * 2;
    trees[i % 2].push(mat(Math.sin(a) * r, -3, Math.cos(a) * r, rng() * 6, 0, 0, 0.6 + rng() * 0.28));
  }
  group.add(many(pine(0x1f8a56), trees[0]), many(pine(0x2f9c78), trees[1]));

  const sign = board(15, 3, (c, w, h) => {
    c.fillStyle = '#b3172d';
    c.beginPath();
    c.roundRect(5, 5, w - 10, h - 10, 34);
    c.fill();
    c.strokeStyle = '#ffc93c';
    c.lineWidth = 9;
    c.stroke();
    c.fillStyle = '#fff6e0';
    fitText(c, 'THE WEST LOTHIAN CUP', w / 2, h * 0.55, w - 60, 66);
  }, { px: 44 });
  sign.position.set(0, 13.9, -6.6);
  group.add(sign);

  // --- The guests ---
  // Toys, miners and aliens, mixed up round the back of the stage and each bouncing in their own time
  const kinds = [teddy(0xb9713a, 0xe0243a), miner(0xd3222a), alien(0x6fe08a, 0x3b4fd0), teddy(0xe6b980, 0x2a7de1), miner(0x1f7ae0), alien(0xa6e06a, 0xd3222a)];
  const seats = kinds.map(() => []);
  const GUESTS = LIGHT ? 54 : 78;
  for (let i = 0; i < GUESTS; i++) {
    const row = i % 3;
    const n = Math.floor(i / 3);
    const a = Math.PI + ((n + row * 0.33) / (GUESTS / 3) - 0.5) * Math.PI * 1.2;
    const r = 15.9 + row * 1.9;
    seats[(n + row * 2) % kinds.length].push({ a, x: Math.sin(a) * r, y: [-1.2, -0.7, 0.3][row], z: Math.cos(a) * r, phase: rng() * 6, eager: 0.7 + rng() * 0.6, s: 0.9 + rng() * 0.2 });
  }
  const guests = kinds.map((kind, i) => {
    const mesh = many(kind, seats[i].map((g) => mat(g.x, g.y, g.z, g.a + Math.PI, 0, 0, g.s)));
    group.add(mesh);
    return { shapes: mesh.children, seats: seats[i] };
  });
  let mood = 0.6;
  let spirit = 0.6; // what they settle back to; 0 holds its breath
  let jig = 0;
  function moveGuests(dt) {
    mood += (spirit - mood) * Math.min(1, dt * (spirit === 0 ? 7 : 0.9));
    jig += dt * (3.6 + mood * 1.5);
    for (const g of guests) {
      for (let i = 0; i < g.seats.length; i++) {
        const s = g.seats[i];
        const y = s.y + Math.abs(Math.sin(jig * s.eager + s.phase)) * mood * 1.05;
        for (const shape of g.shapes) shape.instanceMatrix.array[i * 16 + 13] = y;
      }
      for (const shape of g.shapes) shape.instanceMatrix.needsUpdate = true;
    }
  }

  // --- Lights that dance ---
  const places = bulbPlaces();
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 7, 5), new THREE.MeshBasicMaterial(), places.length);
  bulbs.frustumCulled = false;
  places.forEach((p, i) => (bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(p)), bulbs.setColorAt(i, BULB_COLORS[i % 6])));
  group.add(bulbs);
  const lit = BULB_COLORS.map((c) => c.clone().multiplyScalar(1.6));
  const dim = BULB_COLORS.map((c) => c.clone().multiplyScalar(0.3));
  let bulbTick = -1;
  const beams = [-1, 1].map((s) => {
    const cone = lightCone(0.3, 3.4, 26, s < 0 ? 0xffd9f2 : 0xcfe6ff, 0.13);
    cone.position.set(s * 13, 19, -9);
    group.add(cone);
    return cone;
  });

  // --- Racers ---
  const karts = standings.slice(0, 8).map((racer, i) => {
    const visual = createKartVisual(racer, false);
    group.add(visual.root);
    return { visual, glum: i > 2 };
  });
  const stars = {};
  top.forEach((_, i) => {
    const b = BLOCK_SIZES[i];
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.7, Math.min(2.4, b.h * 0.86)), new THREE.MeshBasicMaterial({
      map: makePedestalPlaqueTexture(['1ST', '2ND', '3RD'][i], ['#ca8a04', '#5b6f92', '#9a3412'][i], ['#fef08a', '#f8fafc', '#fdba74'][i], i === 0),
    }));
    plaque.position.set(b.x, b.h * 0.47, 2.34);
    group.add(plaque);
    const { root } = karts[i].visual;
    root.visible = false;
    root.rotation.y = KART_BACK;
    stars[i + 1] = { root, x: b.x, y: b.h + 0.2, t: -1 };
  });
  const spring = coil();
  spring.visible = false;
  spring.position.set(stars[2]?.x ?? 0, stars[2]?.y ?? 0, 0);
  group.add(spring);

  // The rest wait at the sides. When the tea is made, last place gets the best seat in the house.
  const last = others.length ? 3 + others.length - 1 : -1;
  const SIDES = [[-8.7, 1.4], [8.7, 1.4], [-10.4, 5.4], [10.4, 5.4]];
  const walkers = others.map((_, i) => {
    const [x, z] = i + 3 === last ? [-12.3, 1] : SIDES[i];
    const { root } = karts[i + 3].visual;
    root.position.set(x, 0.05, z);
    root.rotation.y = KART_BACK - x * 0.045;
    root.scale.setScalar(0.92);
    return { root, home: { x, z }, to: { x, z }, face: -x * 0.045, turn: 0 };
  });
  const walker = (rank) => walkers[rank - 4];
  function moveWalkers(dt) {
    for (const w of walkers) {
      const p = w.root.position;
      const dx = w.to.x - p.x;
      const dz = w.to.z - p.z;
      const away = Math.hypot(dx, dz);
      const go = Math.min(1, dt * 4.4);
      p.x += dx * go;
      p.z += dz * go;
      // Nose into the drive, then round to face the family
      const want = away > 1.1 ? Math.atan2(-dx, -dz) : KART_BACK + w.face;
      let turn = (want - w.root.rotation.y) % (Math.PI * 2);
      if (turn > Math.PI) turn -= Math.PI * 2;
      else if (turn < -Math.PI) turn += Math.PI * 2;
      w.root.rotation.y += turn * Math.min(1, dt * 8);
    }
  }

  // --- The cup, which is of course a cup of tea ---
  const gold = (geo, c = 0xfacc15) => paintGeoColor(geo, c);
  const lathe = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 26);
  const cup = new THREE.Group();
  cup.add(new THREE.Mesh(
    mergeGeoList([
      gold(lathe([[0, 0], [1.5, 0.1], [1.75, 0.3], [1.68, 0.34], [1.4, 0.2], [0, 0.16]]), 0xfde68a),
      gold(lathe([[0, 0.18], [0.5, 0.2], [0.55, 0.36], [0.95, 0.7], [1.16, 1.25], [1.22, 1.75], [1.14, 1.75], [1.05, 1.25], [0.8, 0.78], [0, 0.6]])),
      gold(new THREE.TorusGeometry(0.44, 0.12, 8, 16).translate(1.42, 1.18, 0)),
      gold(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 22).translate(0, 1.5, 0), 0x9a5a22),
      gold(new THREE.ExtrudeGeometry(heart(), { depth: 0.1, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1 }).rotateX(-0.2).translate(0, 1.1, 1.06), 0xff2e63),
    ]),
    shiny({ vertexColors: true, emissive: 0x9a5b06, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.22, side: THREE.DoubleSide })
  ));
  cup.visible = false;
  group.add(cup);
  let cupDrop = 0;
  let cupSize = 1;
  let cupGrow = 1;
  let cupKick = 0;

  // What everyone else brings to the table
  const lump = single(sugarLump, { emissive: 0x55555f });
  const whole = single(biscuit(0));
  const topHalf = single(biscuit(1));
  const soggyHalf = single(biscuit(-1));
  const stick = single(spoon);
  for (const o of [lump, whole, topHalf, soggyHalf, stick]) {
    o.visible = false;
    group.add(o);
  }
  const clock = { lump: -1, dunk: -1, stir: -1, stick: -1 };
  let spoonMode = '';

  const DROPS = 46;
  const drops = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0 }));
  const dropMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.15, 1), new THREE.MeshBasicMaterial({ color: 0xa8662a }), DROPS);
  dropMesh.frustumCulled = false;
  dropMesh.visible = false;
  group.add(dropMesh);
  let nextDrop = 0;
  const steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.2, 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false }), 6);
  steam.frustumCulled = false;
  steam.visible = false;
  group.add(steam);

  const ship = single(saucer);
  const tractor = lightCone(1.2, 3, 7.4, 0x7dffb8, 0.3);
  tractor.visible = false;
  group.add(ship, tractor);
  const shipAt = new THREE.Vector3(19, 17, -18);
  ship.position.copy(shipAt);
  let shipCalled = false;

  // --- Weather ---
  const PAPER = 90;
  const paper = Array.from({ length: PAPER }, () => ({ x: (rng() - 0.5) * 34, y: rng() * 18, z: -11 + rng() * 14, fall: 1.6 + rng() * 2.2, sway: 0.7 + rng() * 1.4, phase: rng() * 6 }));
  const paperMesh = makeInstancedFromMatrices(new THREE.OctahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial(), paper.map((c) => mat(c.x, c.y, c.z)), paper.map((_, i) => BULB_COLORS[i % 6]));
  paperMesh.frustumCulled = false;
  group.add(paperMesh);
  const FLAKES = 200;
  const flakes = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) flakes.set([(rng() - 0.5) * 60, rng() * 26 - 2, -34 + rng() * 46], i * 3);
  const flakeGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakes, 3));
  const snow = new THREE.Points(flakeGeo, new THREE.PointsMaterial({ map: makeSnowflakeTexture(), size: 0.34, transparent: true, opacity: 0.8, depthWrite: false }));
  snow.frustumCulled = false;
  group.add(snow);

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const flat = new THREE.Vector3(1, 0.3, 1);

  const ease = (u) => u * u * (3 - 2 * u);
  const clamp01 = (u) => Math.max(0, Math.min(1, u));

  function placeStars(dt) {
    for (const rank of [1, 2, 3]) {
      const s = stars[rank];
      if (!s || s.t < 0) continue;
      s.t += dt;
      const { root } = s;
      const since = s.t - ARRIVE[rank];
      root.visible = true;
      let y = s.y;
      let x = s.x;
      let z = 0;
      let spin = 0;
      if (rank === 3) {
        // Shot out of the middle Sister
        const u = clamp01(s.t / ARRIVE[3]);
        x = -14 + (s.x + 14) * u;
        z = -46 * (1 - u);
        y = 8 + (s.y - 8) * u + Math.sin(u * Math.PI) * 13;
        spin = (1 - u) * -11;
        if (since > 0) y = s.y + Math.abs(Math.sin(since * 7)) * 1.3 * Math.exp(-since * 3);
      } else if (rank === 2) {
        // Jack-in-the-box, and still on the spring afterwards
        const long = 0.75 - 4.9 * Math.exp(-1.5 * s.t) * Math.cos(8.4 * s.t) + (since > 2 ? Math.sin(s.t * 6) * 0.18 : 0);
        const reach = s.t > 0.2 ? Math.max(0.15, long) : long;
        y = s.y + reach;
        spring.visible = reach > 0.1;
        spring.scale.y = Math.max(0.05, reach + 0.1);
        root.rotation.z = Math.sin(s.t * 5) * 0.14 * Math.min(1, reach);
      } else {
        // Beamed down
        const u = ease(clamp01(s.t / ARRIVE[1]));
        y = s.y + (1 - u) * BEAM_FROM;
        root.rotation.y = KART_BACK + (1 - u) * 9;
        root.scale.setScalar(0.15 + 0.85 * clamp01(s.t * 2));
      }
      root.position.set(x, y, z);
      if (rank === 3) root.rotation.x = spin;
    }
  }

  function moveShip(dt, time) {
    const over = shipCalled && (stars[1]?.t ?? -1) < ARRIVE[1] + 0.5;
    if (over) shipAt.set(0, 12, 0);
    else shipAt.set(Math.sin(time * 0.35) * 21, 17 + Math.sin(time * 0.9), -20);
    ship.position.lerp(shipAt, Math.min(1, dt * (over ? 3.4 : 1.2)));
    ship.rotation.set(Math.sin(time * 1.3) * 0.1, time * 0.9, Math.cos(time * 1.1) * 0.1);
    tractor.visible = over && Math.abs(ship.position.x) < 1.2;
    if (tractor.visible) {
      tractor.position.copy(ship.position).y -= 0.8;
      tractor.scale.set(1 + Math.sin(time * 18) * 0.06, 1, 1);
    }
  }

  function moveCup(dt, time) {
    if (!cup.visible) return;
    cupDrop += (1 - cupDrop) * Math.min(1, dt * 2.6);
    cupSize += (cupGrow - cupSize) * Math.min(1, dt * 3);
    cupKick *= Math.exp(-2.4 * dt);
    const y = CUP_Y + (cupGrow > 1 ? 0.7 : 0) + (1 - cupDrop) * 14 + Math.sin(time * 2.2) * 0.14;
    const stirring = spoonMode === 'stir';
    cup.position.set(stirring ? Math.sin(time * 11) * 0.13 : 0, y, stirring ? Math.cos(time * 11) * 0.13 : 0);
    cup.rotation.set(Math.sin(time * 15) * cupKick, cupGrow > 1 ? Math.sin(time * 0.7) * 0.35 - 0.5 : time * 1.1, Math.cos(time * 13) * cupKick);
    cup.scale.setScalar(cupSize);
    for (let i = 0; i < 6; i++) {
      const u = (time * 0.45 + i / 6) % 1;
      const s = (0.5 + u * 1.6) * cupSize;
      m4.makeScale(s, s, s).setPosition(Math.sin(u * 5 + i) * 0.4 * cupSize, y + (1.7 + u * 2.1) * cupSize, Math.cos(u * 4 + i) * 0.25);
      steam.setMatrixAt(i, m4);
    }
    steam.instanceMatrix.needsUpdate = true;
  }
  const teaTop = () => cup.position.y + 1.5 * cupSize;

  function splash(n, power) {
    dropMesh.visible = true;
    for (let i = 0; i < n; i++) {
      const d = drops[nextDrop++ % DROPS];
      const a = Math.random() * Math.PI * 2;
      d.p.set(Math.cos(a) * 1.2, teaTop(), Math.sin(a) * 1.2);
      d.v.set(Math.cos(a) * (1.5 + Math.random() * 3), power * (0.6 + Math.random() * 0.6), Math.sin(a) * (1.5 + Math.random() * 3));
      d.life = 1.7;
    }
    cupKick = Math.max(cupKick, power * 0.011);
  }

  function moveTreats(dt, time) {
    for (const k of Object.keys(clock)) if (clock[k] >= 0) clock[k] += dt;
    const floatY = Math.sin(time * 2.4) * 0.18;

    // Sugar: hovers over third place, then in it goes
    if (lump.visible) {
      const home = v.set(stars[3].x, stars[3].y + 4.7 + floatY, 0);
      const u = clock.lump < 0 ? 0 : clamp01(clock.lump / 0.95);
      lump.position.set(home.x * (1 - u), home.y + (teaTop() - 1 - home.y) * u + Math.sin(u * Math.PI) * 5, 0);
      lump.rotation.set(time * 1.3 + u * 9, time, 0);
      if (u >= 1) {
        lump.visible = false;
        splash(16, 10);
        scene.onPlop?.('sugar');
      }
    }

    // The biscuit: a confident dunk, a pause, and then the thing that always happens
    if (whole.visible || topHalf.visible) {
      const b = topHalf.visible ? topHalf : whole;
      const hx = stars[2].x;
      const hy = stars[2].y + 6 + floatY;
      const t = clock.dunk;
      const rim = teaTop();
      if (t < 0) {
        b.position.set(hx, hy, 0);
        b.rotation.set(0, topHalf.visible ? Math.sin(time * 2) * 0.4 : time * 1.6, 0);
      } else {
        const over = ease(clamp01(t / 0.8));
        const down = ease(clamp01((t - 0.9) / 0.35));
        const up = ease(clamp01((t - 2.6) / 0.6));
        const back = ease(clamp01((t - 4.2) / 0.8)); // home, to be thought about
        const hold = over * (1 - back);
        b.position.set(hx * (1 - hold), hy + (rim + 2.6 - down * 2.9 * (1 - up) + up * 1.2 - hy) * hold, 0);
        b.rotation.set(0, (1 - over) * 3, down * (1 - up) * Math.sin(time * 5) * 0.08);
        if (down >= 1 && !soggyHalf.visible) {
          // Under the surface, nobody has noticed yet
          splash(12, 7);
          scene.onPlop?.('dunk');
          soggyHalf.visible = true;
          whole.visible = false;
          topHalf.visible = true;
        }
      }
    }
    if (soggyHalf.visible) {
      const bob = clock.dunk > 2.6 || clock.dunk < 0 ? 1 : 0;
      soggyHalf.position.set(-0.6, teaTop() + (bob ? 0.95 + Math.sin(time * 3) * 0.12 : -0.3), 0.3);
      soggyHalf.rotation.set(0.35, 0.5 + Math.sin(time) * 0.3, 0.5 + Math.sin(time * 2.3) * 0.12);
    }

    // The spoon falls out of the sky, twangs, and later finds its true purpose
    if (stick.visible) {
      const owner = walkers[walkers.length - 1].root.position;
      const rest = v.set(owner.x + 2.7 - 4.6 * clamp01(-owner.x / 8), 0, owner.z); // on whichever side has room
      if (spoonMode === 'stuck') {
        const t = clock.stick;
        const y = Math.max(0, 15 - t * t * 46);
        const twang = y > 0 ? 0 : Math.sin(t * 30) * 0.45 * Math.exp(-(t - 0.57) * 2.4);
        stick.position.set(rest.x, y - 0.5, rest.z);
        stick.rotation.set(0, -0.2, -0.13 + twang);
      } else {
        const t = clock.stir;
        const u = ease(clamp01(t / 1));
        const r = 0.75;
        const spin = t * 10;
        stick.position.set(rest.x * (1 - u) + Math.cos(spin) * r * u, (teaTop() - 1.4) * u + Math.sin(u * Math.PI) * 5, rest.z * (1 - u) + Math.sin(spin) * r * u);
        stick.rotation.set(Math.sin(spin) * 0.2 * u, -0.2, -Math.cos(spin) * 0.26 * u + Math.sin(u * Math.PI) * 5);
        if (spoonMode === 'done') {
          stick.position.set(0.8, teaTop() - 1.3, -0.1);
          stick.rotation.set(0, -0.2, -0.42 + Math.sin(time * 1.7) * 0.03);
        } else if (u >= 1 && Math.floor(t * 5) !== Math.floor((t - dt) * 5)) splash(4, 6 + t * 1.6);
      }
    }

    if (!dropMesh.visible) return;
    let wet = false;
    for (let i = 0; i < DROPS; i++) {
      const d = drops[i];
      if (d.life > 0) {
        d.life -= dt;
        d.v.y -= 22 * dt;
        d.p.addScaledVector(d.v, dt);
        wet = true;
      }
      const s = d.life > 0 ? Math.min(1, d.life * 2) : 0;
      m4.makeScale(s, s * 1.3, s).setPosition(d.p);
      dropMesh.setMatrixAt(i, m4);
    }
    dropMesh.instanceMatrix.needsUpdate = true;
    dropMesh.visible = wet;
  }

  function moveWeather(dt, time) {
    for (let i = 0; i < PAPER; i++) {
      const c = paper[i];
      c.y -= c.fall * dt;
      if (c.y < 0) c.y = 18;
      e.set(time * 2.2 + c.phase, time * 1.8, c.phase);
      m4.compose(v.set(c.x + Math.sin(time * c.sway + c.phase) * 1.1, c.y, c.z), q.setFromEuler(e), flat);
      paperMesh.setMatrixAt(i, m4);
    }
    paperMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < FLAKES; i++) {
      flakes[i * 3 + 1] -= dt * (1.6 + (i % 5) * 0.3);
      flakes[i * 3] += Math.sin(time * 0.9 + i) * dt * 0.5;
      if (flakes[i * 3 + 1] < -3) flakes[i * 3 + 1] = 24;
    }
    flakeGeo.attributes.position.needsUpdate = true;
  }

  function moveLights(time) {
    beams.forEach((b, i) => b.rotation.set(-0.5 + Math.sin(time * 0.8 + i * 2) * 0.16, 0, (i ? -1 : 1) * (0.42 + Math.sin(time * 1.1 + i) * 0.22)));
    const n = Math.floor(time * (spirit === 0 ? 14 : 4));
    if (n === bulbTick) return;
    bulbTick = n;
    for (let i = 0; i < places.length; i++) bulbs.setColorAt(i, ((i + n) % 3 ? lit : dim)[i % 6]);
    bulbs.instanceColor.needsUpdate = true;
  }

  const scene = {
    group,
    shot: SHOTS.far,
    cut: true, // jump straight to the shot instead of gliding there
    onPlop: null,
    look(name, cut = false) {
      scene.shot = SHOTS[name];
      sign.visible = name === 'wide' || name === 'photo'; // too close to fit in the rest
      scene.cut = cut;
    },
    /** `level` is a burst of bouncing; `rest` is what they settle to. 0 has them holding their breath. */
    cheer(level, rest = spirit) {
      mood = Math.max(level, rest);
      spirit = rest;
    },
    hush() {
      spirit = 0;
    },
    /** Send whoever came `rank` out to the front, and the one before them home. */
    call(rank) {
      for (const w of walkers) Object.assign(w.to, w.home);
      const w = walker(rank);
      if (w) Object.assign(w.to, { x: 0, z: 9.4 });
    },
    /** Their award is in: no more moping. */
    happy(rank) {
      if (karts[rank - 1]) karts[rank - 1].glum = false;
    },
    dropSpoon(quietly = false) {
      if (last < 0) return;
      stick.visible = true;
      spoonMode = 'stuck';
      clock.stick = quietly ? 5 : 0;
    },
    callShip() {
      shipCalled = true;
    },
    arrive(rank, quietly = false) {
      if (stars[rank]) stars[rank].t = quietly ? 9 : 0;
    },
    /** The prize that goes with each place. */
    prize(rank) {
      if (rank === 1) {
        cup.visible = true;
        steam.visible = true;
      } else if (stars[rank]) (rank === 2 ? whole : lump).visible = true;
    },
    // Making the tea
    bigCup() {
      cupGrow = 1.75;
    },
    addSugar() {
      if (lump.visible) clock.lump = 0;
    },
    dunk() {
      if (whole.visible) clock.dunk = 0;
    },
    stir() {
      if (!stick.visible) return;
      clock.stir = 0;
      spoonMode = 'stir';
    },
    serve() {
      if (stick.visible) spoonMode = 'done';
      splash(DROPS, 15);
    },
    /** Whoever made it possible, out in front of everybody. */
    frontRow() {
      const w = walker(last + 1);
      if (!w) return;
      Object.assign(w.home, { x: 0, z: 5.9 });
      Object.assign(w.to, w.home);
      w.face = 0;
    },
    /** Straight to how it looks when the tea is made. */
    served() {
      scene.frontRow();
      cup.visible = true;
      steam.visible = true;
      cupGrow = 1.45;
      if (cupDrop < 0.5) cupDrop = 1;
      lump.visible = false;
      whole.visible = false;
      if (stars[2]) {
        topHalf.visible = true;
        soggyHalf.visible = true;
        clock.dunk = -1;
      }
      if (last > 0) {
        stick.visible = true;
        spoonMode = 'done';
      }
      dropMesh.visible = drops.some((d) => d.life > 0);
    },
    spot: (rank) => new THREE.Vector3(stars[rank]?.x ?? 0, (stars[rank]?.y ?? 2) + 2, 1),
    mark: new THREE.Vector3(0, 2.5, 9.4),
    cupSpot: () => new THREE.Vector3(0, teaTop(), 0),
    update(dt, time) {
      aurora.update(dt, time);
      moveGuests(dt);
      moveWalkers(dt);
      placeStars(dt);
      moveShip(dt, time);
      moveCup(dt, time);
      moveTreats(dt, time);
      moveWeather(dt, time);
      moveLights(time);
      karts.forEach(({ visual, glum }, i) => {
        if (visual.root.visible) visual.celebrate(time, i, glum);
      });
    },
  };
  return scene;
}
