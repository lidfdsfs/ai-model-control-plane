/* 模型机柜层：每排机柜顶部灯带、数据光柱、待接入空槽环、拾取代理 */

import * as THREE from 'three';
import { STATUS_STYLE } from '../data/catalog.js';
import { bindSlots, buildModels } from '../data/registry.js';

export function createModelLayer(models) {
  const group = new THREE.Group();
  group.name = 'models';
  const picks = [];
  const plates = [];

  const liveColor = new THREE.Color(0x0b1a1f);
  const emptyColor = new THREE.Color(0x0a1218);

  models.forEach(m => {
    const slot = m.slot;
    if (!slot) return;

    const info = m.rowInfo || { x: slot.pos.x, z: slot.pos.z, y: slot.pos.y, len: 3.86, rot: slot.rot, units: [slot] };
    const units = info.units && info.units.length ? info.units : [{ x: info.x, z: info.z, y: info.y, rot: info.rot }];

    const style = STATUS_STYLE[m.status];
    const isLive = m.connected;

    const root = new THREE.Group();
    root.userData.meta = m;
    group.add(root);
    m.rowRoot = root;
    m.plate = root;

    // 每个机柜顶部一条状态灯带，同一排共享同一模型状态
    m.bands = units.map(u => {
      const mat = new THREE.MeshStandardMaterial({
        color: isLive ? liveColor : emptyColor,
        emissive: style.color,
        emissiveIntensity: isLive ? (m.status === 'critical' ? 1.6 : 1.1) : .1,
        roughness: .38,
        metalness: .45,
        transparent: true,
        opacity: isLive ? 1 : .8
      });
      const band = new THREE.Mesh(new THREE.BoxGeometry(3.86, .1, .82), mat);
      band.position.set(u.x, u.y + 2.84, u.z);
      band.rotation.y = u.rot;
      band.userData.meta = m;
      root.add(band);
      plates.push(band);
      return band;
    });

    // 数据光柱（已接入才有）
    const beamMat = new THREE.MeshBasicMaterial({
      color: style.color, transparent: true, opacity: .75,
      depthWrite: false, blending: THREE.AdditiveBlending
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, 2.1, 6), beamMat);
    beam.position.set(info.x, info.y + 4.0, info.z);
    beam.visible = isLive;
    root.add(beam);
    m.beam = beam;

    // 待接入的空槽标记
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x8aa4b2, transparent: true, opacity: .26, depthWrite: false
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.42, 1.46, 40), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(info.x, info.y + 2.9, info.z);
    ring.visible = !isLive;
    root.add(ring);
    m.ring = ring;

    // 拾取代理：每个机柜一个，避免跨楼层整排代理互相遮挡、悬停串模型
    const proxyMat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, colorWrite: false
    });
    units.forEach(u => {
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(3.3, 3.6, 1.0), proxyMat);
      proxy.position.set(u.x, u.y + 1.5, u.z);
      proxy.rotation.y = u.rot;
      proxy.userData.meta = m;
      root.add(proxy);
      picks.push(proxy);
    });
  });

  /* 关键模型呼吸灯 */
  function update(t) {
    plates.forEach((p, i) => {
      const m = p.userData.meta;
      if (!m.connected) return;
      if (m.status === 'critical') {
        const v = 1.1 + Math.abs(Math.sin(t * 2.2 + i)) * 1.0;
        p.material.emissiveIntensity = v;
        if (m.beam) m.beam.material.opacity = .45 + Math.abs(Math.sin(t * 2.2 + i)) * .45;
      } else if (m.status === 'warning') {
        p.material.emissiveIntensity = .95 + Math.abs(Math.sin(t * 1.1 + i)) * .35;
      }
    });
  }

  /* 接入后刷新这一排的外观 */
  function refresh(m) {
    const style = STATUS_STYLE[m.status];
    const live = m.connected;
    (m.bands || []).forEach(b => {
      b.material.emissive.setHex(style.color);
      b.material.emissiveIntensity = live ? 1.1 : .1;
      b.material.opacity = live ? 1 : .8;
    });
    if (m.beam) {
      m.beam.material.color.setHex(style.color);
      m.beam.visible = live;
    }
    if (m.ring) m.ring.visible = !live;
  }

  return { group, picks, models, update, refresh };
}

/** 便捷入口：生成数据 + 绑定槽位 + 建设 3D 层 */
export function createModels(slots) {
  const models = bindSlots(buildModels(), slots);
  return createModelLayer(models);
}
