// All wheels of all vehicles in one instanced mesh.
import {
  InstancedMesh, LatheGeometry, CylinderGeometry, Vector2, BufferAttribute, Matrix4, Quaternion, Vector3, Euler,
  MeshStandardNodeMaterial, Color,
} from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function paint(g, hex) {
  const c = new Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

function wheelGeometry() {
  const profile = (pts) => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), 28);
  // tyre with rounded shoulders and one centre groove; unit radius
  const tyre = profile([[0.6, -0.42], [0.88, -0.42], [0.97, -0.36], [1.0, -0.26], [1.0, -0.07], [0.93, -0.04], [0.93, 0.04], [1.0, 0.07], [1.0, 0.26], [0.97, 0.36], [0.88, 0.42], [0.6, 0.42]]);
  const hub = profile([[0.0, -0.36], [0.54, -0.36], [0.62, -0.3], [0.62, 0.3], [0.54, 0.36], [0.0, 0.36]]);
  const caps = [];
  for (const side of [-1, 1]) {
    const cap = new CylinderGeometry(0.22, 0.22, 0.16, 14);
    cap.translate(0, side * 0.42, 0);
    caps.push(paint(cap.toNonIndexed(), 0x9ea2a2));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const bolt = new CylinderGeometry(0.07, 0.07, 0.1, 8);
      bolt.translate(Math.cos(a) * 0.4, side * 0.39, Math.sin(a) * 0.4);
      caps.push(paint(bolt.toNonIndexed(), 0x56595b));
    }
  }
  const g = mergeGeometries([paint(tyre.toNonIndexed(), 0x1b1c1e), paint(hub.toNonIndexed(), 0xd9d8d2), ...caps]);
  g.rotateZ(Math.PI / 2); // axle along x
  return g;
}

export function createWheels(scene, capacity = 80) {
  const material = new MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.34, metalness: 0 });
  const mesh = new InstancedMesh(wheelGeometry(), material, capacity);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const zero = new Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < capacity; i++) mesh.setMatrixAt(i, zero);
  scene.add(mesh);

  let used = 0;
  const local = new Matrix4(), q = new Quaternion(), e = new Euler(0, 0, 0, 'YXZ'), p = new Vector3(), s = new Vector3();

  // returns a handle that places this vehicle's wheels each frame
  function attach(group, layout, radius) {
    const first = used;
    used += layout.length;
    return {
      set(spin, steer = 0, visible = true) {
        group.updateMatrixWorld();
        layout.forEach(([x, y, z, steers], i) => {
          if (!visible) { mesh.setMatrixAt(first + i, zero); return; }
          e.set(spin, steers ? steer : 0, 0);
          q.setFromEuler(e);
          local.compose(p.set(x, y, z), q, s.setScalar(radius));
          local.premultiply(group.matrixWorld);
          mesh.setMatrixAt(first + i, local);
        });
        mesh.instanceMatrix.needsUpdate = true;
      },
    };
  }
  return { attach, mesh };
}
