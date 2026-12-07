// Brick shapes. Every geometry carries:
//   aSlice : direction each vertex moves when an instance is larger than the 1-unit base
//            (nine-slice: bevels keep their size whatever the brick's size)
//   aAO    : baked ambient occlusion (stud bases, undersides)
import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three/webgpu';

class Builder {
  constructor() {
    this.p = []; this.n = []; this.s = []; this.ao = []; this.i = [];
  }
  vert(x, y, z, nx, ny, nz, sx = 0, sy = 0, sz = 0, ao = 1) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.s.push(sx, sy, sz);
    this.ao.push(ao);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // winding is fixed up against the vertex normals so shapes can be described loosely
  build() {
    const p = this.p, n = this.n, idx = this.i;
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), m = new Vector3(), face = new Vector3();
    const out = [];
    for (let k = 0; k < idx.length; k += 3) {
      const [i0, i1, i2] = [idx[k], idx[k + 1], idx[k + 2]];
      a.fromArray(p, i0 * 3); b.fromArray(p, i1 * 3); c.fromArray(p, i2 * 3);
      face.subVectors(b, a).cross(m.subVectors(c, a));
      if (face.lengthSq() < 1e-12) continue;
      m.set(
        n[i0 * 3] + n[i1 * 3] + n[i2 * 3],
        n[i0 * 3 + 1] + n[i1 * 3 + 1] + n[i2 * 3 + 1],
        n[i0 * 3 + 2] + n[i1 * 3 + 2] + n[i2 * 3 + 2],
      );
      if (face.dot(m) >= 0) out.push(i0, i1, i2);
      else out.push(i0, i2, i1);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new Float32BufferAttribute(n, 3));
    g.setAttribute('aSlice', new Float32BufferAttribute(this.s, 3));
    g.setAttribute('aAO', new Float32BufferAttribute(this.ao, 1));
    g.setIndex(out);
    return g;
  }
}

// Unit box with rounded edges and corners. segments = steps per 45 degrees of rounding.
export function roundedBox(bevel = 0.05, segments = 1, { bottom = true } = {}) {
  const b = new Builder();
  const inner = 0.5 - bevel;
  const line = [];
  for (let k = segments; k >= 0; k--) line.push(-(inner + bevel * Math.tan((Math.PI / 4) * (k / segments))));
  for (let k = 0; k <= segments; k++) line.push(inner + bevel * Math.tan((Math.PI / 4) * (k / segments)));
  const v = new Vector3(), q = new Vector3(), n = new Vector3();
  const faces = [
    [0, 1, 2, 1], [0, 1, 2, -1], // axis, u, w, sign
    [1, 2, 0, 1], [1, 2, 0, -1],
    [2, 0, 1, 1], [2, 0, 1, -1],
  ];
  for (const [axis, u, w, sign] of faces) {
    if (!bottom && axis === 1 && sign < 0) continue;
    const ids = [];
    for (let i = 0; i < line.length; i++) {
      for (let j = 0; j < line.length; j++) {
        const c = [0, 0, 0];
        c[axis] = 0.5 * sign;
        c[u] = line[i];
        c[w] = line[j];
        v.set(c[0], c[1], c[2]);
        q.set(
          Math.max(-inner, Math.min(inner, v.x)),
          Math.max(-inner, Math.min(inner, v.y)),
          Math.max(-inner, Math.min(inner, v.z)),
        );
        n.subVectors(v, q).normalize();
        const x = q.x + n.x * bevel, y = q.y + n.y * bevel, z = q.z + n.z * bevel;
        // a touch of darkening on the lower edge grounds each brick in its seam
        const ao = y < -inner ? 0.72 : 1;
        ids.push(b.vert(x, y, z, n.x, n.y, n.z, Math.sign(x), Math.sign(y), Math.sign(z), ao));
      }
    }
    const L = line.length;
    for (let i = 0; i < L - 1; i++) {
      for (let j = 0; j < L - 1; j++) {
        b.quad(ids[i * L + j], ids[(i + 1) * L + j], ids[(i + 1) * L + j + 1], ids[i * L + j + 1]);
      }
    }
  }
  return b.build();
}

// Surface of revolution from a profile of [radius, y, normalR, normalY, ao] points.
// slice: whether rim points move outwards with the instance size.
function lathe(builder, profile, segments, { slice = false, yOffset = 0 } = {}) {
  const rings = profile.map(([r, y, nr, ny, ao = 1]) => {
    const ring = [];
    const len = Math.hypot(nr, ny) || 1;
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const sy = slice ? Math.sign(y) : 0;
      const sx = slice && r > 0 ? c : 0;
      const sz = slice && r > 0 ? s : 0;
      ring.push(builder.vert(c * r, y + yOffset, s * r, (c * nr) / len, ny / len, (s * nr) / len, sx, sy, sz, ao));
    }
    return ring;
  });
  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < segments; i++) {
      builder.quad(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], rings[k + 1][i]);
    }
  }
}

export const STUD_R = 0.3;
export const STUD_H = 0.21;

// A blank stud (no logo). Origin at the centre of its base.
export function studGeometry(segments = 20, rounded = true) {
  const b = new Builder();
  const r = STUD_R, h = STUD_H, e = rounded ? 0.045 : 0.03;
  const profile = [
    [r, 0, 1, 0, 0.45],
    [r, h * 0.42, 1, 0, 0.9],
    [r, h - e, 1, 0, 1],
  ];
  if (rounded) {
    profile.push([r - e * 0.29, h - e * 0.29, 1, 1], [r - e, h, 0, 1]);
  } else {
    profile.push([r - e, h, 0.25, 1]);
  }
  profile.push([0, h, 0, 1]);
  lathe(b, profile, segments);
  return b.build();
}

// Round brick / plate / disc. Base is 1 unit across and 1 unit high; size is applied per instance.
export function roundGeometry(segments = 20, bevel = 0.06) {
  const b = new Builder();
  const e = bevel;
  lathe(b, [
    [0, -0.5, 0, -1, 0.7],
    [0.5 - e, -0.5, 0, -1, 0.7],
    [0.5 - e * 0.29, -0.5 + e * 0.29, 1, -1, 0.75],
    [0.5, -0.5 + e, 1, 0, 0.85],
    [0.5, 0.5 - e, 1, 0, 1],
    [0.5 - e * 0.29, 0.5 - e * 0.29, 1, 1],
    [0.5 - e, 0.5, 0, 1],
    [0, 0.5, 0, 1],
  ], segments, { slice: true });
  return b.build();
}

// 1x1 cone, 1.2 high (fir trees, finials, boat details).
export function coneGeometry(segments = 18) {
  const b = new Builder();
  lathe(b, [
    [0, -0.6, 0, -1, 0.7],
    [0.46, -0.6, 0, -1, 0.7],
    [0.49, -0.56, 1, -0.4, 0.8],
    [0.49, -0.38, 1, 0.1],
    [0.49, -0.38, 1, 0.38],
    [0.31, 0.56, 1, 0.38],
    [0.28, 0.6, 0.3, 1],
    [0, 0.6, 0, 1],
  ], segments);
  return b.build();
}

// Extruded polygon with chamfered edges, extruded along x from -0.5 to 0.5 (nine-sliced in x).
// pts: [z, y] pairs, counter-clockwise when looking down +x.
export function bevelledPrism(pts, bevel = 0.045, { sliceX = true } = {}) {
  const b = new Builder();
  const n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % n];
    area += z0 * y1 - z1 * y0;
  }
  const ccw = area > 0 ? 1 : -1;
  const normals = [];
  for (let i = 0; i < n; i++) {
    const [z0, y0] = pts[i], [z1, y1] = pts[(i + 1) % n];
    const len = Math.hypot(z1 - z0, y1 - y0);
    normals.push([(ccw * (y1 - y0)) / len, (-ccw * (z1 - z0)) / len]); // [nz, ny]
  }
  // chamfered outline: two points per corner, each with its own edge normal
  const outline = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n], cur = pts[i], next = pts[(i + 1) % n];
    const toward = (a, c, d) => {
      const len = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const k = Math.min(d, len * 0.45) / len;
      return [c[0] + (a[0] - c[0]) * k, c[1] + (a[1] - c[1]) * k];
    };
    outline.push({ p: toward(prev, cur, bevel), n: normals[(i + n - 1) % n] });
    outline.push({ p: toward(next, cur, bevel), n: normals[i] });
  }
  const m = outline.length;
  let cz = 0, cy = 0;
  for (const o of outline) { cz += o.p[0] / m; cy += o.p[1] / m; }
  const sl = (x) => (sliceX ? Math.sign(x) : 0);
  const xi = 0.5 - bevel;
  // sides
  for (let i = 0; i < m; i++) {
    const a = outline[i], c = outline[(i + 1) % m];
    const ids = [
      b.vert(-xi, a.p[1], a.p[0], 0, a.n[1], a.n[0], sl(-1), 0, 0, a.p[1] < -0.45 ? 0.75 : 1),
      b.vert(xi, a.p[1], a.p[0], 0, a.n[1], a.n[0], sl(1), 0, 0, a.p[1] < -0.45 ? 0.75 : 1),
      b.vert(xi, c.p[1], c.p[0], 0, c.n[1], c.n[0], sl(1), 0, 0, c.p[1] < -0.45 ? 0.75 : 1),
      b.vert(-xi, c.p[1], c.p[0], 0, c.n[1], c.n[0], sl(-1), 0, 0, c.p[1] < -0.45 ? 0.75 : 1),
    ];
    b.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  // end caps and their chamfers
  for (const s of [-1, 1]) {
    const inset = outline.map(({ p }) => {
      const dz = cz - p[0], dy = cy - p[1];
      const len = Math.hypot(dz, dy);
      return [p[0] + (dz / len) * bevel, p[1] + (dy / len) * bevel];
    });
    const centre = b.vert(0.5 * s, cy, cz, s, 0, 0, sl(s), 0, 0);
    const cap = inset.map((p) => b.vert(0.5 * s, p[1], p[0], s, 0, 0, sl(s), 0, 0));
    const rim = outline.map((o) => b.vert(xi * s, o.p[1], o.p[0], 0, o.n[1], o.n[0], sl(s), 0, 0));
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      b.tri(centre, cap[i], cap[j]);
      b.quad(cap[i], rim[i], rim[j], cap[j]);
    }
  }
  return b.build();
}

// 45 degree roof slope, two studs deep and one brick high. High side at -z (with a stud row),
// sloping down towards +z. Nine-sliced along x.
export function slopeGeometry() {
  return bevelledPrism([
    [-1, -0.6], [0.985, -0.6], [0.985, -0.42], [0, 0.6], [-1, 0.6],
  ]);
}

// Merge several builder geometries (used for fixed little composites such as wheels).
export function mergeGeometries(list) {
  const b = new Builder();
  for (const { geometry, matrix, ao = 1 } of list) {
    const g = geometry.clone();
    if (matrix) g.applyMatrix4(matrix);
    const base = b.p.length / 3;
    const p = g.attributes.position.array, n = g.attributes.normal.array, a = g.attributes.aAO.array;
    for (let i = 0; i < p.length / 3; i++) {
      b.vert(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2], 0, 0, 0, a[i] * ao);
    }
    for (const index of g.index.array) b.i.push(index + base);
  }
  return b.build();
}

export { Builder, lathe };
