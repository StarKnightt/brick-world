// Closed and open ground paths made of straight lines and arcs, sampled by distance.
import { TAU } from '../core/math.js';

export class Path {
  constructor(segments, closed = true) {
    this.segments = segments;
    this.closed = closed;
    let s = 0;
    for (const seg of segments) {
      seg.start = s;
      seg.length = seg.type === 'line'
        ? Math.hypot(seg.b[0] - seg.a[0], seg.b[1] - seg.a[1])
        : Math.abs(seg.a1 - seg.a0) * seg.r;
      s += seg.length;
    }
    this.length = s;
  }

  // position and unit tangent at distance s. Returns [x, z, tx, tz].
  at(s, out = [0, 0, 0, 0]) {
    if (this.closed) s = ((s % this.length) + this.length) % this.length;
    else s = Math.max(0, Math.min(this.length, s));
    let seg = this.segments[this.segments.length - 1];
    for (const candidate of this.segments) {
      if (s < candidate.start + candidate.length) { seg = candidate; break; }
    }
    const u = seg.length ? (s - seg.start) / seg.length : 0;
    if (seg.type === 'line') {
      const dx = seg.b[0] - seg.a[0], dz = seg.b[1] - seg.a[1];
      const len = seg.length || 1;
      out[0] = seg.a[0] + dx * u; out[1] = seg.a[1] + dz * u;
      out[2] = dx / len; out[3] = dz / len;
    } else {
      const a = seg.a0 + (seg.a1 - seg.a0) * u;
      const dir = Math.sign(seg.a1 - seg.a0);
      out[0] = seg.c[0] + Math.cos(a) * seg.r; out[1] = seg.c[1] + Math.sin(a) * seg.r;
      out[2] = -Math.sin(a) * dir; out[3] = Math.cos(a) * dir;
    }
    return out;
  }

  // nearest distance from a point to the path (sampled, good to a fraction of a stud)
  distance(x, z) {
    let best = Infinity;
    for (const seg of this.segments) {
      let d;
      if (seg.type === 'line') {
        const dx = seg.b[0] - seg.a[0], dz = seg.b[1] - seg.a[1];
        const u = Math.max(0, Math.min(1, ((x - seg.a[0]) * dx + (z - seg.a[1]) * dz) / (dx * dx + dz * dz || 1)));
        d = Math.hypot(x - seg.a[0] - dx * u, z - seg.a[1] - dz * u);
      } else {
        let a = Math.atan2(z - seg.c[1], x - seg.c[0]);
        const lo = Math.min(seg.a0, seg.a1), hi = Math.max(seg.a0, seg.a1);
        while (a < lo) a += TAU;
        while (a >= lo + TAU) a -= TAU;
        if (a <= hi) d = Math.abs(Math.hypot(x - seg.c[0], z - seg.c[1]) - seg.r);
        else {
          d = Math.min(
            Math.hypot(x - seg.c[0] - Math.cos(lo) * seg.r, z - seg.c[1] - Math.sin(lo) * seg.r),
            Math.hypot(x - seg.c[0] - Math.cos(hi) * seg.r, z - seg.c[1] - Math.sin(hi) * seg.r),
          );
        }
      }
      if (d < best) best = d;
    }
    return best;
  }
}

// Rounded rectangle, running north up its west side (-z), east along the north, and so on.
export function roundedRect(x0, z0, x1, z1, r) {
  const H = Math.PI / 2;
  return new Path([
    { type: 'line', a: [x0, z1 - r], b: [x0, z0 + r] },
    { type: 'arc', c: [x0 + r, z0 + r], r, a0: Math.PI, a1: Math.PI + H },
    { type: 'line', a: [x0 + r, z0], b: [x1 - r, z0] },
    { type: 'arc', c: [x1 - r, z0 + r], r, a0: Math.PI + H, a1: TAU },
    { type: 'line', a: [x1, z0 + r], b: [x1, z1 - r] },
    { type: 'arc', c: [x1 - r, z1 - r], r, a0: 0, a1: H },
    { type: 'line', a: [x1 - r, z1], b: [x0 + r, z1] },
    { type: 'arc', c: [x0 + r, z1 - r], r, a0: H, a1: Math.PI },
  ]);
}

export const line = (a, b) => new Path([{ type: 'line', a, b }], false);
