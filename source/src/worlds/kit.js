import * as THREE from 'three';
import { makeCanvas, finalizeTexture } from './parts.js';

const CELL = 260;
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const _white = new THREE.Color(0xffffff);

export function rgb(hex) {
  return new THREE.Color(hex);
}

/** Position / Euler / scale matrix; angles in radians, applied yaw first. */
export function mat(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    new THREE.Vector3(sx, sy, sz)
  );
}

/**
 * Sculpting kit: every shape is painted with vertex colours and poured into a handful of
 * merged meshes, so a world can hold thousands of pieces for a few draw calls.
 *   matte: lit by the scene          glow: full-bright, for lamps, lava and neon
 * Shapes are darkened towards their base, which seats them on the ground without shadow maps.
 */
export class Kit {
  constructor(cellSize = CELL) {
    this.cellSize = cellSize;
    this.cells = new Map();
    this.stack = [new THREE.Matrix4()];
  }

  /** Run `fn` with every shape inside it placed relative to `m`. */
  at(m, fn) {
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn(this);
    this.stack.pop();
    return this;
  }

  geo(source, color, m = null, { glow = false, ao = 0.34, tint = null } = {}) {
    const g = source.index ? source.toNonIndexed() : source;
    if (!g.attributes.normal) g.computeVertexNormals();
    const src = g.attributes.position;
    const nrm = g.attributes.normal;
    const world = this.stack[this.stack.length - 1].clone();
    if (m) world.multiply(m);
    const nm = new THREE.Matrix3().getNormalMatrix(world);
    const flip = world.determinant() < 0;

    g.computeBoundingBox();
    const y0 = g.boundingBox.min.y;
    const span = Math.max(1e-4, g.boundingBox.max.y - y0);
    g.boundingBox.getCenter(_v).applyMatrix4(world);
    const key = `${glow ? 'g' : 'm'}|${Math.floor(_v.x / this.cellSize)}|${Math.floor(_v.z / this.cellSize)}`;
    let cell = this.cells.get(key);
    if (!cell) this.cells.set(key, (cell = { glow, pos: [], nor: [], col: [] }));

    const base = typeof color === 'number' || typeof color === 'string' ? _c.set(color).clone() : color;
    for (let i = 0; i < src.count; i++) {
      const k = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      const ly = src.getY(k);
      const shade = glow ? 1 : 1 - ao * Math.max(0, 1 - ((ly - y0) / span) * 1.7);
      const c = tint ? tint(src.getX(k), ly, src.getZ(k), base) : base;
      cell.col.push(c.r * shade, c.g * shade, c.b * shade);
      _v.set(src.getX(k), ly, src.getZ(k)).applyMatrix4(world);
      cell.pos.push(_v.x, _v.y, _v.z);
      _v.set(nrm.getX(k), nrm.getY(k), nrm.getZ(k)).applyMatrix3(nm).normalize();
      cell.nor.push(_v.x, _v.y, _v.z);
    }
    if (g !== source) g.dispose();
    source.dispose();
    return this;
  }

  // Each primitive stands on its own base (y = 0 is the bottom) unless `mid` is set.
  box(w, h, d, color, m, o = {}) {
    return this.geo(new THREE.BoxGeometry(w, h, d).translate(0, o.mid ? 0 : h / 2, 0), color, m, o);
  }
  cyl(r0, r1, h, color, m, o = {}) {
    return this.geo(new THREE.CylinderGeometry(r1, r0, h, o.seg || (this.far ? 7 : 12), 1, Boolean(o.open)).translate(0, o.mid ? 0 : h / 2, 0), color, m, o);
  }
  cone(r, h, color, m, o = {}) {
    return this.geo(new THREE.ConeGeometry(r, h, o.seg || 10).translate(0, o.mid ? 0 : h / 2, 0), color, m, o);
  }
  ball(r, color, m, o = {}) {
    return this.geo(new THREE.SphereGeometry(r, o.seg || (this.far ? 8 : 14), o.rows || (this.far ? 6 : 10)), color, m, o);
  }
  dome(r, color, m, o = {}) {
    return this.geo(new THREE.SphereGeometry(r, o.seg || 16, o.rows || 8, 0, Math.PI * 2, 0, Math.PI / 2), color, m, o);
  }
  rock(r, color, m, o = {}) {
    return this.geo(new THREE.IcosahedronGeometry(r, o.detail ?? 0), color, m, o);
  }
  ring(r, tube, color, m, o = {}) {
    return this.geo(new THREE.TorusGeometry(r, tube, o.tubeSeg || 8, o.seg || 28, o.arc || Math.PI * 2), color, m, o);
  }
  lathe(profile, color, m, o = {}) {
    return this.geo(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), o.seg || 24), color, m, o);
  }
  /** Rod between two points. */
  rod(a, b, r, color, o = {}) {
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const m = new THREE.Matrix4().compose(a, q, new THREE.Vector3(1, 1, 1));
    return this.geo(new THREE.CylinderGeometry(r, r, len, o.seg || 6).translate(0, len / 2, 0), color, m, { ao: 0, ...o });
  }
  /** Raw triangles: `tris` is a flat list of Vector3; `colors` one Color per vertex. */
  tris(tris, colors, o = {}) {
    const g = new THREE.BufferGeometry().setFromPoints(tris);
    g.computeVertexNormals();
    let i = 0;
    return this.geo(g, _white, null, { ao: 0, ...o, tint: () => colors[i++] });
  }

  /** Turn everything added so far into meshes. */
  build({ side = THREE.FrontSide, emissive = 0x000000 } = {}) {
    const group = new THREE.Group();
    const mats = {
      m: new THREE.MeshLambertMaterial({ vertexColors: true, side, emissive }),
      g: new THREE.MeshBasicMaterial({ vertexColors: true, side }),
    };
    for (const cell of this.cells.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(cell.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(cell.nor, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cell.col, 3));
      group.add(new THREE.Mesh(g, cell.glow ? mats.g : mats.m));
    }
    this.cells.clear();
    return group;
  }
}

/** Build a small free-standing model (for things that move). */
export function model(fn, opts) {
  const k = new Kit(Infinity); // one small thing: never worth cutting into cells
  fn(k);
  return k.build(opts);
}

export function canvasTexture(w, h, draw, opts) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  const tex = finalizeTexture(c, opts);
  tex.anisotropy = 4;
  return tex;
}

/** Flat painted board. Returns a mesh, centred, facing +z (towards oncoming karts). */
export function board(w, h, draw, { px = 32, glow = true } = {}) {
  const map = canvasTexture(Math.min(1024, Math.round(w * px)), Math.min(1024, Math.round(h * px)), draw, {
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
  });
  const M = glow ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new M({ map, transparent: true, side: THREE.DoubleSide }));
}

/** Text that shrinks to fit the width it is given. */
export function fitText(ctx, text, x, y, maxW, size, font = 'system-ui, sans-serif', weight = 900) {
  let s = size;
  do {
    ctx.font = `${weight} ${s}px ${font}`;
    s -= 2;
  } while (ctx.measureText(text).width > maxW && s > 8);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

let glowTex = null;
function softDisc() {
  if (!glowTex) {
    glowTex = canvasTexture(64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });
    // Shared by every world, so scene clean-up must leave it alone.
    glowTex.dispose = () => {};
  }
  return glowTex;
}

/** Halos around lamps and lava: one draw call of soft additive points. */
export function halos(list) {
  const pos = [];
  const col = [];
  const size = [];
  for (const [p, hex, s] of list) {
    pos.push(p.x, p.y, p.z);
    _c.set(hex);
    col.push(_c.r, _c.g, _c.b);
    size.push(s);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  // They dim close to, where the road would cut a big one in half (and it would cost the most)
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: softDisc() }, power: { value: 1 }, scale: { value: 620 } },
    vertexShader: `attribute float size; varying vec3 vC; uniform float scale;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vC=color*smoothstep(5.0,20.0,-mv.z);
      gl_PointSize=min(420.0,size*scale/max(1.0,-mv.z)); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform float power; varying vec3 vC;
      void main(){ gl_FragColor=vec4(vC*power,texture2D(map,gl_PointCoord).a*0.6); }`,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Points(g, m);
}

/** Vertical fade cone for light beams. */
export function lightCone(r0, r1, h, color, opacity = 0.35) {
  const g = new THREE.CylinderGeometry(r0, r1, h, 28, 1, true).translate(0, -h / 2, 0);
  const m = new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, o: { value: opacity } },
    vertexShader: 'varying float v; void main(){ v=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 c; uniform float o; varying float v; void main(){ gl_FragColor=vec4(c,o*(0.25+0.75*v)); }',
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  return new THREE.Mesh(g, m);
}

/** Sky dome painted by the world. */
export function skyDome(draw) {
  const map = canvasTexture(2048, 1024, draw, { wrapT: THREE.ClampToEdgeWrapping });
  return new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }));
}
