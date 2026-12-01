/* ============================================================
   数据流粒子
   - 沿每个“使用中”模型的干线往返流动，代表实时请求 / 响应
   - 粒子数量与速度由 RPM 决定；悬停的模型会加速
   - 与地面电路共用同一套坐标，不额外生成路径
   ============================================================ */

import * as THREE from 'three';
import { STATUS_STYLE } from '../data/catalog.js';

const MAX_BEADS = 420;
const BEAD_Y = 0.27;

function polylineLength(path) {
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
  }
  return total;
}

function pointAt(path, d) {
  let rest = d;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, az] = path[i];
    const [bx, bz] = path[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    if (rest <= len || i === path.length - 2) {
      const k = len < 1e-4 ? 0 : Math.min(1, rest / len);
      return [ax + (bx - ax) * k, az + (bz - az) * k];
    }
    rest -= len;
  }
  return path[path.length - 1];
}

export function createDataFlow(circuits, models) {
  const group = new THREE.Group();
  group.name = 'flow';

  const geo = new THREE.OctahedronGeometry(0.17, 0);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false
  });

  const mesh = new THREE.InstancedMesh(geo, mat, MAX_BEADS);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(mesh);

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let beads = [];
  let focusId = null;

  function build(list) {
    beads = [];
    list.forEach(m => {
      if (!m.connected || !(m.tokensToday > 0 || m.rpm > 0)) return;
      const e = circuits.entries.get(m.id);
      if (!e || !e.paths?.length) return;

      // 干线：机柜排 → 中庭环线
      const route = e.paths[e.paths.length - 1];
      if (!route || route.length < 2) return;
      const total = polylineLength(route);
      if (total < 1) return;

      const rpm = m.rpm || 0;
      const count = Math.max(2, Math.min(8, Math.round(2 + rpm / 380)));
      const speed = 6 + Math.min(11, rpm / 420);
      const tint = (STATUS_STYLE[m.status] || STATUS_STYLE.healthy).color;

      for (let i = 0; i < count; i++) {
        beads.push({
          id: m.id,
          route,
          total,
          dist: (i / count + (hash(m.id) % 100) / 700) * total,
          speed,
          dir: i % 3 === 0 ? -1 : 1,
          phase: (hash(m.id + i) % 628) / 100,
          color: tint
        });
      }
    });

    const n = Math.min(MAX_BEADS, beads.length);
    mesh.count = n;
    for (let i = 0; i < n; i++) {
      color.setHex(beads[i].color);
      mesh.setColorAt(i, color);
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  function sync(list = models) {
    build(list);
  }

  function setFocus(id) {
    focusId = id || null;
  }

  function update(t, dt) {
    if (!mesh.count) return;
    const used = Math.min(mesh.count, beads.length);
    for (let i = 0; i < used; i++) {
      const b = beads[i];
      const boost = b.id === focusId ? 2.2 : 1;
      b.dist = (b.dist + b.speed * boost * dt * b.dir + b.total) % b.total;
      const [x, z] = pointAt(b.route, b.dist);
      const s = 0.95 + Math.sin(t * 4 + b.phase) * 0.18 + (b.id === focusId ? 0.45 : 0);
      dummy.position.set(x, BEAD_Y, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, t * 1.6 + b.phase, 0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  build(models);

  return { group, mesh, sync, update, setFocus };
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100000;
  return h;
}
