/* ============================================================
   地面电路层
   - 每层机房地面铺一层暗色电路主干（环 + 走廊总线）
   - 每个模型的机柜排从地面引出一条“支路—汇流线—主干”，
     模型在使用中（已接入且有流量）时整条线路点亮，待接入保持暗色
   ============================================================ */

import * as THREE from 'three';

const RING_RX = 12.6;
const RING_RZ = 8.6;
const WIRE_W = 0.34;
const OFF_COLOR = 0x1b4048;
const FLOOR_OFFSET = 0.105;   // 场地基准面标高（位于广场铺装之上，透过楼板可见）

/* 把若干条平面折线合并成一条带状网格（XZ 平面，固定高度） */
function ribbonGeometry(paths, width, y) {
  const verts = [];
  const h = width / 2;

  paths.forEach(path => {
    for (let i = 0; i < path.length - 1; i++) {
      const [ax, az] = path[i];
      const [bx, bz] = path[i + 1];
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      const nx = (-dz / len) * h;
      const nz = (dx / len) * h;

      const a1 = [ax + nx, y, az + nz];
      const a2 = [ax - nx, y, az - nz];
      const b1 = [bx + nx, y, bz + nz];
      const b2 = [bx - nx, y, bz - nz];

      verts.push(...a1, ...a2, ...b1, ...a2, ...b2, ...b1);
    }
  });

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeBoundingSphere();
  return geo;
}

function ellipse(rx, rz, segments = 96) {
  const out = [];
  for (let i = 0; i <= segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    out.push([Math.cos(a) * rx, Math.sin(a) * rz]);
  }
  return out;
}

/* 生成一层地面的静态电路主干 */
function baseCircuit(y) {
  const paths = [];
  // 横向主干
  [-22, -13.5, 13.5, 22].forEach(z => paths.push([[-40, z], [40, z]]));
  // 纵向主干
  [-30, -20, 20, 30].forEach(x => paths.push([[x, -28], [x, 28]]));
  // 中庭环线
  paths.push(ellipse(RING_RX, RING_RZ));
  return paths;
}

/* 单个模型的支路：机柜 → 汇流线 → 环线 */
function modelPaths(m) {
  const info = m.rowInfo;
  if (!info || !info.units?.length) return null;

  const y = FLOOR_OFFSET;
  const paths = [];
  const units = info.units;

  const alongZ = Math.abs(units[0].rot - Math.PI / 2) < .01;
  let collector;
  let trunk;

  if (alongZ) {
    const x0 = units[0].x;
    const cx = x0 + (x0 < 0 ? 2.4 : -2.4);
    const zs = units.map(u => u.z);

    units.forEach(u => paths.push([[u.x, u.z], [cx, u.z]]));
    collector = [[cx, Math.min(...zs) - 1.4], [cx, Math.max(...zs) + 1.4]];
    paths.push(collector);

    const end = [Math.sign(x0) * RING_RX, 0];
    trunk = [[cx, 0], end];
  } else {
    const z0 = units[0].z;
    const cz = z0 + (z0 < 0 ? 2.4 : -2.4);
    const xs = units.map(u => u.x);

    units.forEach(u => paths.push([[u.x, u.z], [u.x, cz]]));
    collector = [[Math.min(...xs) - 1.4, cz], [Math.max(...xs) + 1.4, cz]];
    paths.push(collector);

    const end = [0, Math.sign(z0) * RING_RZ];
    trunk = [[0, cz], end];
  }

  paths.push(trunk);
  return { paths, y, ids: units.length };
}

export function createCircuitLayer(models) {
  const group = new THREE.Group();
  group.name = 'circuits';

  const entries = new Map();   // model.id -> { mesh, mat, pads:[idx], phase, base }
  const padPositions = [];
  const padOwner = [];

  /* ---------- 静态主干（整块场地一张电路底图） ---------- */
  const geo = ribbonGeometry(baseCircuit(FLOOR_OFFSET - 0.02), 0.16, FLOOR_OFFSET - 0.02);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x2a7078, transparent: true, opacity: 0.22,
    depthWrite: false, depthTest: false, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 4;
  group.add(mesh);

  /* ---------- 每个模型的支路 ---------- */
  models.forEach(m => {
    const built = modelPaths(m);
    if (!built) return;

    const geo = ribbonGeometry(built.paths, WIRE_W, built.y);
    const active = isActive(m);

    const mat = new THREE.MeshBasicMaterial({
      color: active ? 0x35e2c8 : OFF_COLOR,
      transparent: true,
      opacity: active ? 0.3 : 0.08,
      depthWrite: false, depthTest: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 5;
    mesh.userData.meta = m;
    group.add(mesh);

    // 每个机柜脚下的接点
    const pads = [];
    m.rowInfo.units.forEach(u => {
      pads.push(padPositions.length);
      padPositions.push([u.x, built.y + 0.004, u.z]);
      padOwner.push({ id: m.id, status: m.status, active });
    });

    entries.set(m.id, {
      mesh,
      mat,
      pads,
      paths: built.paths,
      y: built.y,
      phase: hash(m.id) % 628 / 100,
      base: active ? 0.3 : 0.08,
      active
    });
  });

  /* ---------- 接点（实例化） ---------- */
  const padMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, side: THREE.DoubleSide
  });
  const padMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.55, 0.55),
    padMat,
    padPositions.length
  );
  padMesh.renderOrder = 6;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  padPositions.forEach((p, i) => {
    dummy.position.set(p[0], p[1], p[2]);
    dummy.rotation.set(-Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    padMesh.setMatrixAt(i, dummy.matrix);

    const owner = padOwner[i];
    color.setHex(owner.active ? 0x35e2c8 : 0x1b3c44);
    padMesh.setColorAt(i, color);
  });
  padMesh.instanceMatrix.needsUpdate = true;
  if (padMesh.instanceColor) padMesh.instanceColor.needsUpdate = true;
  group.add(padMesh);

  function sync(list = models) {
    list.forEach(m => {
      const e = entries.get(m.id);
      if (!e) return;

      const active = isActive(m);
      e.active = active;
      e.mat.color.setHex(active ? 0x35e2c8 : OFF_COLOR);
      e.mat.opacity = active ? 0.3 : 0.08;
      e.base = active ? 0.3 : 0.08;

      e.pads.forEach(i => {
        color.setHex(active ? 0x35e2c8 : 0x1b3c44);
        padMesh.setColorAt(i, color);
      });
    });
    if (padMesh.instanceColor) padMesh.instanceColor.needsUpdate = true;
  }

  let focusId = null;

  function setFocus(id) {
    focusId = id || null;
  }

  function update(t) {
    entries.forEach(e => {
      if (!e.active) return;
      if (e.mesh.userData.meta?.id === focusId) {
        e.mat.opacity = 0.95;
        return;
      }
      const s = Math.sin(t * 1.25 + e.phase);
      e.mat.opacity = e.base + s * 0.1;
    });
  }

  return { group, entries, padMesh, sync, update, setFocus };
}

/* 使用中 = 已接入且有实际流量；待接入或零流量保持暗线 */
function isActive(m) {
  return !!(m.connected && (m.tokensToday > 0 || m.rpm > 0));
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100000;
  return h;
}
