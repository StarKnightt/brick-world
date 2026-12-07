// Decides what to assemble next: whatever is ahead of the car and camera, ground first.
import { TRACK, BOUNDS } from '../world/layout.js';

export const IDLE = 0;
export const BUILDING = 1;
export const DONE = 2;

const PAST = -1000;

export class Builder {
  constructor(town, pools, loose) {
    this.town = town;
    this.pools = pools;
    this.loose = loose;
    this.listeners = { start: [], land: [], done: [] };
    this.colliders = [];
    this.events = [];       // landing events waiting for their time
    this.active = new Set();
    this.rate = 1;          // how many big builds may run at once, scaled by the director
    this.total = town.structures.reduce((n, s) => n + s.lands.length, 0);
    this.landed = 0;
    this.enabled = true;
    this.reset();
  }

  on(name, fn) { this.listeners[name].push(fn); }
  emit(name, arg) { for (const fn of this.listeners[name]) fn(arg); }

  reset() {
    this.pools.reset();
    this.pools.add(this.loose.lists, PAST);
    this.pools.flush();
    this.colliders = this.loose.boxColliders.map((c) => c.slice());
    this.events.length = 0;
    this.active.clear();
    this.landed = 0;
    for (const s of this.town.structures) s.state = IDLE;
  }

  // place something already finished
  prebuild(s) {
    if (s.state !== IDLE) return;
    for (const i of s.tiles) this.prebuild(this.town.structures[i]);
    this.pools.add(s.lists, PAST);
    s.state = DONE;
    s.start = PAST;
    this.landed += s.lands.length;
    this.colliders.push(...s.colliders);
    this.emit('done', s);
  }

  prebuildWhere(test) {
    for (const s of this.town.structures) if (test(s)) this.prebuild(s);
    this.pools.flush();
  }

  start(s, time) {
    if (s.state !== IDLE) return;
    for (const i of s.tiles) {
      const tile = this.town.structures[i];
      if (tile.state === IDLE) this.start(tile, time);
    }
    this.pools.add(s.lists, time);
    this.pools.addTemp(s.temp, time);
    s.state = BUILDING;
    s.start = time;
    this.active.add(s);
    let k = 0;
    for (const land of s.lands) {
      this.events.push({ t: time + land.t, s, land, index: k++, last: k === s.lands.length });
    }
    this.sorted = false;
    this.emit('start', s);
  }

  // is the ground under this build ready to take it?
  grounded(s, time) {
    for (const i of s.tiles) {
      const tile = this.town.structures[i];
      if (tile.state === IDLE) return false;
      if (tile.state === BUILDING && time - tile.start < tile.end * 0.8) return false;
    }
    return true;
  }

  // focuses: [{ x, z, scale }]  view: { x, z, dx, dz }  avoid: [{ x, z }]
  update(time, focuses, view, avoid = []) {
    // finish
    for (const s of this.active) {
      if (time - s.start >= s.end + 0.12) {
        s.state = DONE;
        this.active.delete(s);
        this.colliders.push(...s.colliders);
        this.emit('done', s);
      }
    }
    // landings
    if (!this.sorted) {
      this.events.sort((a, b) => b.t - a.t);
      this.sorted = true;
    }
    while (this.events.length && this.events[this.events.length - 1].t <= time) {
      const e = this.events.pop();
      this.landed++;
      this.emit('land', e);
    }
    if (!this.enabled) { this.pools.flush(); return; }

    let busy = 0;
    for (const s of this.active) if (s.slots && time - s.start < s.end * 0.7) busy++;

    const wanted = [];
    for (const s of this.town.structures) {
      if (s.state !== IDLE) continue;
      const b = s.bounds;
      let best = Infinity;
      for (const f of focuses) {
        const d = Math.hypot(b.x - f.x, b.z - f.z) - b.r * 0.7;
        const reach = s.radius * (f.scale ?? 1);
        if (d < reach) best = Math.min(best, d / (f.scale ?? 1));
      }
      if (best === Infinity) continue;
      if (view) {
        // what nobody can see can wait, so it assembles when you look its way
        const vx = b.x - view.x, vz = b.z - view.z;
        const dist = Math.hypot(vx, vz);
        const facing = (vx * view.dx + vz * view.dz) / (dist || 1);
        if (dist > b.r + 17 && facing < 0.45) continue;
        best -= facing * 6;
      }
      wanted.push([best, s]);
    }
    wanted.sort((a, b) => a[0] - b[0]);

    let ground = 2, small = 1;
    for (const [, s] of wanted) {
      if (s.state !== IDLE) continue;
      if (s.kind === 'ground') {
        if (ground > 0) { this.start(s, time); ground--; }
        continue;
      }
      const missing = s.tiles.find((i) => this.town.structures[i].state === IDLE);
      if (missing !== undefined) {
        if (ground > 0) { this.start(this.town.structures[missing], time); ground--; }
        continue;
      }
      if (!this.grounded(s, time)) continue;
      if (s.slots) {
        if (busy >= 2 * this.rate) continue;
        if (avoid.some((a) => s.colliders.some((c) => a.x > c[0] - 3 && a.x < c[2] + 3 && a.z > c[1] - 3 && a.z < c[3] + 3))) continue;
        this.start(s, time);
        busy++;
      } else if (small > 0) {
        if (avoid.some((a) => s.colliders.some((c) => a.x > c[0] - 2 && a.x < c[2] + 2 && a.z > c[1] - 2 && a.z < c[3] + 2))) continue;
        this.start(s, time);
        small--;
      }
    }
    this.pools.flush();
  }

  // rails (and the ground under them) already down at this distance along the loop
  prebuildTrack(distance) {
    const L = TRACK.length;
    const d = ((distance % L) + L) % L;
    const piece = this.town.structures.find((s) => s.trackS && d >= s.trackS[0] && d < s.trackS[1]);
    if (piece) this.prebuild(piece);
  }

  // true once the rails under distance s along the loop are down
  trackReady(distance) {
    const L = TRACK.length;
    const d = ((distance % L) + L) % L;
    for (const s of this.town.structures) {
      if (s.trackS && d >= s.trackS[0] && d < s.trackS[1]) return s.state !== IDLE;
    }
    return true;
  }

  requestTrack(distance, time) {
    const L = TRACK.length;
    const d = ((distance % L) + L) % L;
    for (const s of this.town.structures) {
      if (s.trackS && d >= s.trackS[0] && d < s.trackS[1] && s.state === IDLE) {
        this.start(s, time);
        return;
      }
    }
  }

  get progress() {
    return Math.min(1, this.landed / this.total);
  }

  structureAt(name) {
    return this.town.byName.get(name);
  }

  static inside(x, z) {
    return x >= BOUNDS.x0 && x < BOUNDS.x1 && z >= BOUNDS.z0 && z < BOUNDS.z1;
  }
}
