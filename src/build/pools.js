// One pool per (chunk, shape), sized exactly from the compiled town, plus a ring for temporary studs.
import { Vector3 } from 'three/webgpu';
import { Pool, STRIDE } from '../bricks/pool.js';
import { roundedBox, roundGeometry, coneGeometry, slopeGeometry, studGeometry } from '../bricks/geometry.js';
import { plasticMaterial, waterMaterial } from '../render/materials.js';
import { CHUNK, CHUNKS_X } from '../world/town.js';
import { TABLE } from '../world/layout.js';

// studs live on their own layer so the lake's blurry mirror can skip them
export const STUD_LAYER = 1;

export function createPools(scene, town, loose, quality) {
  const geometry = {
    box: [roundedBox(0.055, 1)],
    round: [roundGeometry(24, 0.055)],
    cone: [coneGeometry(18)],
    slope: [slopeGeometry()],
    stud: [studGeometry(quality.studSegments, true), studGeometry(6, false)],
    water: [roundedBox(0.07, 1)],
  };
  const plastic = plasticMaterial();
  const studPlastic = plasticMaterial({ stud: true });
  const water = waterMaterial();
  const lakeWater = waterMaterial({ mirror: quality.mirror && quality.mirrorOn !== false });
  if (lakeWater.userData.mirrorTarget) scene.add(lakeWater.userData.mirrorTarget);
  const material = { box: plastic, round: plastic, cone: plastic, slope: plastic, stud: studPlastic, water };

  const capacity = new Map();
  const count = (lists) => {
    for (const [key, data] of lists) capacity.set(key, (capacity.get(key) ?? 0) + data.length / STRIDE);
  };
  for (const s of town.structures) count(s.lists);
  count(loose.lists);

  const pools = new Map();
  const studPools = [];
  for (const [key, n] of capacity) {
    const [chunkId, shape] = key.split('|');
    const i = Number(chunkId) % CHUNKS_X, j = Math.floor(Number(chunkId) / CHUNKS_X);
    const centre = new Vector3(TABLE.x0 + (i + 0.5) * CHUNK, 8, TABLE.z0 + (j + 0.5) * CHUNK);
    const pool = new Pool(geometry[shape], shape === 'water' ? lakeWater : material[shape], n, {
      center: centre,
      radius: CHUNK * 0.75 + 16,
      castShadow: shape !== 'water',
      name: key,
    }).addTo(scene);
    if (shape === 'water') pool.meshes[0].renderOrder = 2;
    if (shape === 'stud') {
      studPools.push({ pool, centre });
      for (const mesh of pool.meshes) mesh.layers.set(STUD_LAYER);
      pool.meshes[1].castShadow = false;
    }
    pools.set(key, pool);
  }
  const ring = new Pool([geometry.stud[1]], studPlastic, 7000, { ring: true, name: 'ring', castShadow: false }).addTo(scene);
  ring.meshes[0].layers.set(STUD_LAYER);

  // far chunks draw studs with a fraction of the triangles
  function updateLOD(camera) {
    for (const { pool, centre } of studPools) {
      const near = Math.hypot(camera.position.x - centre.x, camera.position.z - centre.z) < quality.studNear;
      pool.meshes[0].visible = near;
      pool.meshes[1].visible = !near;
    }
  }

  const dirty = new Set();
  function add(lists, t0) {
    for (const [key, data] of lists) {
      const pool = pools.get(key);
      pool.append(data, data.length / STRIDE, t0);
      dirty.add(pool);
    }
  }
  function addTemp(data, t0) {
    if (!data.length) return;
    ring.append(data, data.length / STRIDE, t0);
    dirty.add(ring);
  }
  function flush() {
    for (const p of dirty) p.flush();
    dirty.clear();
  }
  function reset() {
    for (const p of pools.values()) p.reset();
    ring.reset();
    dirty.clear();
  }

  return { add, addTemp, flush, reset, updateLOD, pools, geometry, material, mirror: lakeWater.userData.mirror ?? null };
}
