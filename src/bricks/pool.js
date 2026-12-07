// Instanced parts. One record per part, 20 floats; the whole drop-and-snap animation runs in the
// vertex shader from the record, so building a house costs one buffer upload and nothing per frame.
//
//   0-2 centre   3 drop height      4-7 rotation (quaternion)
//   8-10 size    11 emissive        12-14 colour (linear)   15 roughness
//   16 spawn time  17 hide time     18 drop duration        19 seed
import {
  InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Mesh, Sphere, Vector3,
} from 'three/webgpu';

export const STRIDE = 20;
export const NEVER = 1e9;

export class Pool {
  constructor(geometries, material, capacity, { center = new Vector3(), radius = 1e4, castShadow = true, receiveShadow = true, ring = false, name = '' } = {}) {
    this.capacity = Math.max(1, capacity);
    this.array = new Float32Array(this.capacity * STRIDE);
    this.buffer = new InstancedInterleavedBuffer(this.array, STRIDE);
    this.count = 0;
    this.head = 0;
    this.ring = ring;
    this.ranges = [];
    this.meshes = geometries.map((base) => {
      const g = new InstancedBufferGeometry();
      for (const key of ['position', 'normal', 'aSlice', 'aAO']) g.setAttribute(key, base.attributes[key]);
      g.setIndex(base.index);
      for (let i = 0; i < 5; i++) g.setAttribute(`a${i}`, new InterleavedBufferAttribute(this.buffer, 4, i * 4));
      g.instanceCount = 0;
      g.boundingSphere = new Sphere(center.clone(), radius);
      const mesh = new Mesh(g, material);
      mesh.name = name;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.frustumCulled = radius < 1e4;
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
  }

  addTo(parent) {
    for (const m of this.meshes) parent.add(m);
    return this;
  }

  // Copies n records in and shifts their spawn and hide times to start at t0.
  append(records, n, t0 = 0) {
    for (let i = 0; i < n; i++) {
      let at;
      if (this.ring) {
        at = this.head;
        this.head = (this.head + 1) % this.capacity;
        this.count = Math.min(this.capacity, this.count + 1);
      } else {
        if (this.count >= this.capacity) break;
        at = this.count++;
      }
      const o = at * STRIDE;
      for (let k = 0; k < STRIDE; k++) this.array[o + k] = records[i * STRIDE + k];
      this.array[o + 16] += t0;
      if (this.array[o + 17] < NEVER) this.array[o + 17] += t0;
      this.#dirty(at);
    }
  }

  #dirty(at) {
    const last = this.ranges[this.ranges.length - 1];
    if (last && at === last[1] + 1) last[1] = at;
    else this.ranges.push([at, at]);
  }

  flush() {
    if (this.ranges.length) {
      // many small ranges become one covering range (never drop ranges: an earlier flush may
      // still be waiting for its upload)
      const list = this.ranges.length > 8
        ? [this.ranges.reduce((m, r) => [Math.min(m[0], r[0]), Math.max(m[1], r[1])], [Infinity, -Infinity])]
        : this.ranges;
      for (const [a, b] of list) this.buffer.addUpdateRange(a * STRIDE, (b - a + 1) * STRIDE);
      this.buffer.needsUpdate = true;
      this.ranges.length = 0;
    }
    for (const m of this.meshes) m.geometry.instanceCount = this.count;
  }

  reset() {
    this.count = 0;
    this.head = 0;
    this.ranges.length = 0;
    for (const m of this.meshes) m.geometry.instanceCount = 0;
  }
}

// Writes one record into a plain array.
export function record(out, { x, y, z, drop = 0, q, sx = 1, sy = 1, sz = 1, emissive = 0, color, rough = 0.24, spawn = 0, hide = NEVER, dur = 0.5, seed = 0 }) {
  out.push(
    x, y, z, drop,
    q ? q[0] : 0, q ? q[1] : 0, q ? q[2] : 0, q ? q[3] : 1,
    sx, sy, sz, emissive,
    color.r, color.g, color.b, rough,
    spawn, hide, dur, seed,
  );
}
