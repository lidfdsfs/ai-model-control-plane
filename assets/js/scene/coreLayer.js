/* ============================================================
   数字核心增强层
   - 外层线框壳 + 两个倾斜数据环
   - 36 格模型刻度环
   - 使用中的模型芯片围绕核心公转
   - 垂直光柱 + 地面扩散波纹 + 悬浮粒子
   ============================================================ */

import * as THREE from 'three';
import { STATUS_STYLE } from '../data/catalog.js';

const CENTER_Y = 8.9;

export function createCoreLayer(models) {
  const group = new THREE.Group();
  group.name = 'core';
  group.position.set(0, CENTER_Y, 0);

  const accent = 0x35e2c8;

  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(4.35, 1),
    new THREE.MeshBasicMaterial({
      color: accent, wireframe: true, transparent: true, opacity: .16,
      depthWrite: false
    })
  );
  group.add(shell);

  const shell2 = new THREE.Mesh(
    new THREE.DodecahedronGeometry(5.15, 0),
    new THREE.MeshBasicMaterial({
      color: 0x7fe6ff, wireframe: true, transparent: true, opacity: .08,
      depthWrite: false
    })
  );
  group.add(shell2);

  const ringMat = new THREE.MeshBasicMaterial({
    color: accent, transparent: true, opacity: .24,
    blending: THREE.AdditiveBlending, depthWrite: false
  });

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(7.05, .035, 6, 128), ringMat);
  ringA.rotation.set(Math.PI / 2.25, 0, .2);
  group.add(ringA);

  const ringB = new THREE.Mesh(new THREE.TorusGeometry(7.85, .025, 6, 128), ringMat.clone());
  ringB.material.opacity = .18;
  ringB.rotation.set(Math.PI / 1.72, .35, 0);
  group.add(ringB);

  /* 36 格刻度环 */
  const tickGeo = new THREE.BoxGeometry(.06, .28, .06);
  const tickMat = new THREE.MeshBasicMaterial({
    color: 0x5fb9c7, transparent: true, opacity: .33,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const ticks = new THREE.InstancedMesh(tickGeo, tickMat, 36);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = 8.7;
    dummy.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    ticks.setMatrixAt(i, dummy.matrix);
  }
  ticks.instanceMatrix.needsUpdate = true;
  ticks.frustumCulled = false;
  group.add(ticks);

  /* 使用中模型芯片 */
  const chipGeo = new THREE.OctahedronGeometry(.26, 0);
  const chipMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: .55,
    depthWrite: false, side: THREE.DoubleSide
  });
  const chips = new THREE.InstancedMesh(chipGeo, chipMat, 36);
  chips.count = 0;
  chips.frustumCulled = false;
  group.add(chips);

  /* 垂直光柱 */
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(.5, .9, 15, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color: accent, transparent: true, opacity: .045,
      depthWrite: false, side: THREE.DoubleSide
    })
  );
  group.add(beam);

  /* 地面扩散波纹 */
  const ripples = [];
  for (let i = 0; i < 3; i++) {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(.96, 1.0, 72),
      new THREE.MeshBasicMaterial({
        color: accent, transparent: true, opacity: .18,
        depthWrite: false, side: THREE.DoubleSide
      })
    );
    r.rotation.x = -Math.PI / 2;
    r.position.y = -7.9;
    r.userData.phase = i / 3;
    group.add(r);
    ripples.push(r);
  }

  /* 悬浮粒子 */
  const COUNT = 180;
  const positions = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    const r = 4 + Math.random() * 4.2;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    positions[i * 3 + 1] = Math.cos(ph) * r * .7;
    positions[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const points = new THREE.Points(pGeo, new THREE.PointsMaterial({
    color: 0x9ffff0, size: .055, transparent: true, opacity: .5,
    blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true
  }));
  group.add(points);

  /* 芯片轨道参数 */
  let orbit = [];
  const color = new THREE.Color();

  function sync(list = models) {
    orbit = [];
    list.forEach((m, i) => {
      if (!m.connected || !(m.tokensToday > 0 || m.rpm > 0)) return;
      orbit.push({
        id: m.id,
        r: 6.5 + (i % 3) * .72,
        phase: (i * 0.87) % (Math.PI * 2),
        speed: .08 + (i % 5) * .012,
        tilt: ((i % 7) - 3) * .16,
        color: (STATUS_STYLE[m.status] || STATUS_STYLE.healthy).color
      });
    });

    chips.count = orbit.length;
    orbit.forEach((o, i) => {
      color.setHex(o.color);
      chips.setColorAt(i, color);
    });
    if (chips.instanceColor) chips.instanceColor.needsUpdate = true;
  }

  function update(t) {
    shell.rotation.y = t * .12;
    shell.rotation.x = Math.sin(t * .18) * .18;
    shell2.rotation.y = -t * .08;
    shell2.rotation.z = t * .05;
    ringA.rotation.z = t * .16;
    ringB.rotation.z = -t * .11;
    ticks.rotation.y = t * .03;
    beam.material.opacity = .035 + (Math.sin(t * .9) + 1) * .012;
    points.rotation.y = t * .035;

    ripples.forEach((r, i) => {
      const k = (t * .22 + r.userData.phase) % 1;
      const s = 1 + k * 11;
      r.scale.setScalar(s);
      r.material.opacity = (1 - k) * .16 * (i === 0 ? 1 : .8);
    });

    if (!orbit.length) return;
    for (let i = 0; i < orbit.length; i++) {
      const o = orbit[i];
      const a = o.phase + t * o.speed;
      const rr = o.r + Math.sin(t * .6 + o.phase) * .18;
      dummy.position.set(
        Math.cos(a) * rr,
        Math.sin(a * 1.3 + o.phase) * .9 + o.tilt,
        Math.sin(a) * rr
      );
      dummy.lookAt(0, 0, 0);
      dummy.scale.set(1, .68 + Math.sin(t * 2 + o.phase) * .06, 1);
      dummy.updateMatrix();
      chips.setMatrixAt(i, dummy.matrix);
    }
    chips.instanceMatrix.needsUpdate = true;
  }

  sync(models);

  return { group, sync, update };
}
