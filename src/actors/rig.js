// A moving brick build: the same parts and the same drop-and-snap shader as the town, inside a group.
import { Group, Vector3 } from 'three/webgpu';
import { compile } from '../bricks/model.js';
import { Pool, STRIDE } from '../bricks/pool.js';

const PAST = -1000;

export function createRig(model, kit, { duration = 1.4, seed = 3, scene } = {}) {
  const data = compile(model, { x: 0, y: 0, z: 0 }, { duration, fall: [2.5, 5], fallTime: [0.3, 0.42] }, seed, () => 0);
  const temp = data.temp;
  const group = new Group();
  const { min, max } = data.bounds;
  const centre = new Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  const radius = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2 + 6;

  const pools = new Map();
  for (const [key, list] of data.lists) {
    const shape = key.split('|')[1];
    const extra = shape === 'stud' ? temp.length / STRIDE : 0;
    const geometry = shape === 'stud' ? [kit.geometry.stud[0]] : kit.geometry[shape];
    const pool = new Pool(geometry, kit.material[shape], list.length / STRIDE + extra, { center: centre, radius, name: `rig-${shape}` }).addTo(group);
    pools.set(shape, { pool, list: new Float32Array(list) });
  }
  scene?.add(group);

  let built = false;
  function build(time) {
    for (const [shape, { pool, list }] of pools) {
      pool.reset();
      pool.append(list, list.length / STRIDE, time ?? PAST);
      if (shape === 'stud' && temp.length && time !== undefined) pool.append(temp, temp.length / STRIDE, time);
      pool.flush();
    }
    built = true;
    group.visible = true;
  }
  function clear() {
    for (const { pool } of pools.values()) pool.reset();
    built = false;
    group.visible = false;
  }
  group.visible = false;

  return {
    group, build, clear, lands: data.lands, end: data.end, duration,
    get built() { return built; },
  };
}
