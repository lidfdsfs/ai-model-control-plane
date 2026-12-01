/* ============================================================
   园区与城市环境
   - 520m 场地内的 3D 城市街区、城市道路、绿化、水系、停车与配套建筑
   - 数据卡车沿园区环线与城市干道循环，车身货柜标注 DATA / AI TRANSIT
   - 建筑/树/路灯/车辆/卡车部件全部实例化，控制 draw call
   - 能源站风扇、水面纹理、卡车转向与呼吸灯动画
   ============================================================ */

import * as THREE from 'three';

export function createCityContext() {
  const group = new THREE.Group();
  group.name = 'context';

  let seed = 20261201;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  /* ---------- 城市街区 ---------- */
  const windowsTex = (() => {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#10202a';
    g.fillRect(0, 0, 64, 128);
    for (let y = 8; y < 122; y += 7) {
      for (let x = 5; x < 60; x += 9) {
        if (rnd() < .42) continue;
        const warm = rnd() < .16;
        g.fillStyle = warm ? 'rgba(255,206,148,.75)' : 'rgba(142,226,240,.72)';
        g.fillRect(x, y, 4.2, 3);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const cityMat = new THREE.MeshStandardMaterial({
    color: 0x2c4652,
    roughness: .72,
    metalness: .22,
    map: windowsTex,
    emissive: 0x8fefff,
    emissiveMap: windowsTex,
    emissiveIntensity: .42
  });

  const blocks = [];
  for (let gx = -252; gx <= 252; gx += 56) {
    for (let gz = -252; gz <= 252; gz += 56) {
      // 避开园区、河道
      if (Math.abs(gx) < 132 && Math.abs(gz) < 102) continue;
      if (gz > 132) continue;
      // 园区东南角留空，避免“园区视角”把镜头埋进高楼
      if (gx > 168 && gz > 168) continue;
      const n = 1 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        // 收窄体块，给城市道路留出车道与退界
        const w = 10 + rnd() * 8;
        const d = 9 + rnd() * 9;
        const h = 8 + Math.pow(rnd(), 1.6) * 30;
        blocks.push({
          x: gx + (rnd() - .5) * 12,
          z: gz + (rnd() - .5) * 12,
          w, d, h,
          tone: .72 + rnd() * .35
        });
      }
    }
  }

  const city = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    cityMat,
    blocks.length
  );
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  blocks.forEach((b, i) => {
    dummy.position.set(b.x, b.h / 2, b.z);
    dummy.scale.set(b.w, b.h, b.d);
    dummy.rotation.y = 0;
    dummy.updateMatrix();
    city.setMatrixAt(i, dummy.matrix);
    tint.setRGB(b.tone, b.tone, b.tone);
    city.setColorAt(i, tint);
  });
  city.instanceMatrix.needsUpdate = true;
  if (city.instanceColor) city.instanceColor.needsUpdate = true;
  city.frustumCulled = false;
  group.add(city);

  /* ---------- 城市道路 ---------- */
  const cityRoadMat = new THREE.MeshStandardMaterial({
    color: 0x142832, roughness: .9, metalness: .1,
    emissive: 0x0b2e38, emissiveIntensity: .28
  });

  // [宽, 长, x, z]：南向进场大道、东西干道、两条南北干道、滨水横向道路
  const cityRoads = [
    [18, 182, 0, -173],
    [520, 16, 0, -168],
    [16, 382, -168, -61],
    [16, 382, 168, -61],
    [520, 16, 0, 112]
  ];
  cityRoads.forEach(([w, d, x, z]) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, .06, d), cityRoadMat);
    road.position.set(x, .055, z);
    road.receiveShadow = true;
    group.add(road);
  });

  // 道路边线：低亮度青线，夜里给车道勾边
  const cityEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .28,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const cityEdgeGeo = new THREE.BoxGeometry(1, .025, 1);
  const cityEdge = new THREE.InstancedMesh(cityEdgeGeo, cityEdgeMat, cityRoads.length * 2);
  let edgeIdx = 0;
  cityRoads.forEach(([w, d, x, z]) => {
    if (d > w) {
      [-1, 1].forEach(s => {
        dummy.position.set(x + s * (w / 2 - .7), .09, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(.1, 1, d);
        dummy.updateMatrix();
        cityEdge.setMatrixAt(edgeIdx++, dummy.matrix);
      });
    } else {
      [-1, 1].forEach(s => {
        dummy.position.set(x, .09, z + s * (d / 2 - .7));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(w, 1, .1);
        dummy.updateMatrix();
        cityEdge.setMatrixAt(edgeIdx++, dummy.matrix);
      });
    }
  });
  cityEdge.instanceMatrix.needsUpdate = true;
  group.add(cityEdge);

  // 车道分隔虚线
  const cityDashMat = new THREE.MeshBasicMaterial({
    color: 0xc9f5ed, transparent: true, opacity: .22,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const dashSpots = [];
  cityRoads.forEach(([w, d, x, z]) => {
    if (d > w) {
      for (let zz = z - d / 2 + 8; zz <= z + d / 2 - 8; zz += 10) dashSpots.push([x, zz, Math.PI / 2]);
    } else {
      for (let xx = x - w / 2 + 8; xx <= x + w / 2 - 8; xx += 10) dashSpots.push([xx, z, 0]);
    }
  });
  const cityDashes = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, .025, .14), cityDashMat, dashSpots.length
  );
  dashSpots.forEach(([x, z, rot], i) => {
    dummy.position.set(x, .095, z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cityDashes.setMatrixAt(i, dummy.matrix);
  });
  cityDashes.instanceMatrix.needsUpdate = true;
  group.add(cityDashes);

  /* ---------- 数据卡车 ---------- */
  const cargoTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#0c232b';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(47,227,207,.5)';
    g.lineWidth = 3;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#7df5e4';
    g.font = 'bold 48px "Microsoft YaHei",sans-serif';
    g.fillText('DATA', 18, 70);
    g.fillStyle = 'rgba(160,240,230,.8)';
    g.font = '16px "Microsoft YaHei",sans-serif';
    g.fillText('AI TRANSIT // 数据搬运', 18, 96);
    g.fillStyle = 'rgba(47,227,207,.7)';
    for (let i = 0; i < 18; i++) g.fillRect(18 + i * 12, 106, i % 3 ? 5 : 9, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const truckCount = 18;
  const truckMat = new THREE.MeshStandardMaterial({ color: 0x2a4a57, roughness: .45, metalness: .5, emissive: 0x103741, emissiveIntensity: .55 });
  const cargoMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: cargoTex, emissive: 0x9ff5e8, emissiveMap: cargoTex,
    emissiveIntensity: .45, roughness: .5, metalness: .3
  });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x10181c, roughness: .9, metalness: .1 });
  const lightMat = new THREE.MeshBasicMaterial({ color: 0xd8fff9, toneMapped: false });
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .1,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0x9dfff0, transparent: true, opacity: .85,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });

  const baked = (geo, x, y, z) => { geo.translate(x, y, z); return geo; };
  const cabGeo = baked(new THREE.BoxGeometry(2.6, 2.2, 2.6), 0, 1.6, 2.7);
  const cargoGeo = baked(new THREE.BoxGeometry(2.7, 3.0, 5.6), 0, 2.05, -1.35);
  const chassisGeo = baked(new THREE.BoxGeometry(2.3, .34, 8.8), 0, .7, -.2);
  const glowGeo = baked(new THREE.BoxGeometry(3.2, 3.5, 6.2), 0, 2.05, -1.35);
  const beaconGeo = baked(new THREE.OctahedronGeometry(.55, 0), 0, 4.15, -1.35);
  const headGeo = baked(new THREE.BoxGeometry(2.2, .13, .13), 0, 1.02, 4.02);
  const roofGeo = baked(new THREE.BoxGeometry(2.2, .08, .34), 0, 2.72, 2.85);

  const truckParts = [
    new THREE.InstancedMesh(cabGeo, truckMat, truckCount),
    new THREE.InstancedMesh(cargoGeo, cargoMat, truckCount),
    new THREE.InstancedMesh(chassisGeo, wheelMat, truckCount),
    new THREE.InstancedMesh(headGeo, lightMat, truckCount)
  ];
  const truckGlow = new THREE.InstancedMesh(glowGeo, glowMat, truckCount);
  const truckBeacon = new THREE.InstancedMesh(beaconGeo, beaconMat, truckCount);
  const truckRoof = new THREE.InstancedMesh(roofGeo, lightMat, truckCount);
  [...truckParts, truckGlow, truckBeacon, truckRoof].forEach(m => {
    m.frustumCulled = false;
    group.add(m);
  });

  // 车轮：一个实例网格承载 14×6 个轮子
  const wheelGeo = new THREE.CylinderGeometry(.55, .55, .52, 10);
  const truckWheels = new THREE.InstancedMesh(wheelGeo, wheelMat, truckCount * 6);
  truckWheels.frustumCulled = false;
  group.add(truckWheels);

  const wheelLocal = [];
  const wheelOffsets = [[-1.28, 2.6], [1.28, 2.6], [-1.28, -1.0], [1.28, -1.0], [-1.28, -3.55], [1.28, -3.55]];
  wheelOffsets.forEach(([x, z]) => {
    const m = new THREE.Matrix4().makeTranslation(x, .57, z)
      .multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2));
    wheelLocal.push(m);
  });

  const route = pts => {
    const segs = [];
    let total = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      segs.push({ x: a[0], z: a[1], dx: dx / len, dz: dz / len, len, start: total });
      total += len;
    }
    return { segs, total };
  };
  const campusRoute = route([[-100, -78], [100, -78], [100, 78], [-100, 78]]);
  const cityRoute = route([[0, -250], [0, -168], [168, -168], [168, 112], [-168, 112], [-168, -168], [0, -168]]);

  const trucks = [];
  for (let i = 0; i < truckCount; i++) {
    const onRing = i % 2 === 0;
    const r = onRing ? campusRoute : cityRoute;
    trucks.push({
      route: r,
      s: (r.total / truckCount) * i * 2 % r.total,
      speed: onRing ? 4.6 + rnd() * 1.6 : 8 + rnd() * 4,
      lane: onRing ? 0 : 3.2,
      yaw: 0
    });
  }

  const sampleRoute = (r, s) => {
    const dist = ((s % r.total) + r.total) % r.total;
    let seg = r.segs[r.segs.length - 1];
    for (const sg of r.segs) {
      if (dist >= sg.start && dist < sg.start + sg.len) { seg = sg; break; }
    }
    const along = dist - seg.start;
    return { x: seg.x + seg.dx * along, z: seg.z + seg.dz * along, dx: seg.dx, dz: seg.dz };
  };

  const tmpMat = new THREE.Matrix4();
  const tmpQuat = new THREE.Quaternion();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const tmpScale = new THREE.Vector3(1, 1, 1);

  /* ---------- 园区环道 ---------- */
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x152a33, roughness: .88, metalness: .12,     emissive: 0x09232b, emissiveIntensity: .3
  });
  const strip = (w, d, x, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, .07, d), roadMat);
    m.position.set(x, .09, z);
    m.receiveShadow = true;
    group.add(m);
  };
  strip(204, 14, 0, 78);
  strip(204, 14, 0, -78);
  strip(14, 144, -102, 0);
  strip(14, 144, 102, 0);

  // 环道外沿光标线
  const edgeMat = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .3,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  [[0, 85, 204, .1], [0, -85, 204, .1], [-109, 0, .1, 144], [109, 0, .1, 144]].forEach(([x, z, w, d]) => {
    const e = new THREE.Mesh(new THREE.BoxGeometry(w, .04, d), edgeMat);
    e.position.set(x, .12, z);
    group.add(e);
  });

  // 环道内侧斑马线/车位感：短划线阵列
  const dashMat = new THREE.MeshBasicMaterial({
    color: 0x9fe9df, transparent: true, opacity: .24,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const dashes = [];
  for (let x = -92; x <= 92; x += 10) {
    dashes.push([x, 78], [x, -78]);
  }
  const dashMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, .035, .16), dashMat, dashes.length
  );
  dashes.forEach(([x, z], i) => {
    dummy.position.set(x, .14, z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  });
  dashMesh.instanceMatrix.needsUpdate = true;
  group.add(dashMesh);

  /* ---------- 绿化 ---------- */
  const trees = [];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    trees.push({ x: Math.cos(a) * 116, z: Math.sin(a) * 92, s: .9 + rnd() * .45 });
  }
  // 环道与建筑之间的绿化带（避开能源站、运维中心）
  for (let i = 0; i < 30; i++) {
    const x = (rnd() < .5 ? -1 : 1) * (54 + rnd() * 38);
    const z = (rnd() - .5) * 128;
    if (Math.abs(x - 86) < 24 && Math.abs(z + 18) < 30) continue;
    if (Math.abs(x + 86) < 18 && Math.abs(z + 6) < 28) continue;
    if (Math.abs(z - 40) < 10) continue;   // 数据大道
    if (Math.abs(x) > 50 && Math.abs(z - 40) < 22) continue; // 数据中心 / 算力中心
    trees.push({ x, z, s: .7 + rnd() * .6 });
  }

  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.16, .24, 2.6, 5),
    new THREE.MeshStandardMaterial({ color: 0x3a2a1d, roughness: .9 }),
    trees.length
  );
  const leaf = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.9, 0),
    new THREE.MeshStandardMaterial({
      color: 0x2b5a44, roughness: .8, emissive: 0x103426, emissiveIntensity: .33
    }),
    trees.length
  );
  trees.forEach((tr, i) => {
    dummy.position.set(tr.x, 1.3 * tr.s, tr.z);
    dummy.scale.set(tr.s, tr.s, tr.s);
    dummy.rotation.y = rnd() * 3;
    dummy.updateMatrix();
    trunk.setMatrixAt(i, dummy.matrix);

    dummy.position.set(tr.x, 3.1 * tr.s, tr.z);
    dummy.scale.set(tr.s, tr.s * (0.85 + rnd() * .3), tr.s);
    dummy.rotation.set(rnd() * .4, rnd() * 3, rnd() * .4);
    dummy.updateMatrix();
    leaf.setMatrixAt(i, dummy.matrix);
  });
  trunk.instanceMatrix.needsUpdate = true;
  leaf.instanceMatrix.needsUpdate = true;
  trunk.frustumCulled = false;
  leaf.frustumCulled = false;
  group.add(trunk, leaf);

  /* ---------- 水系 ---------- */
  const waterTex = (() => {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#0a1c26';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(120,220,235,.18)';
    for (let y = 10; y < 128; y += 16) {
      g.beginPath();
      for (let x = 0; x <= 128; x += 16) {
        g.lineTo(x, y + Math.sin(x / 18) * 2.4);
      }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(5, 2);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(520, 132),
    new THREE.MeshStandardMaterial({
      map: waterTex, color: 0x15505c, roughness: .3, metalness: .5,
      transparent: true, opacity: .9, emissive: 0x0e343f, emissiveIntensity: .3
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, .02, 196);
  group.add(water);

  const shore = new THREE.Mesh(
    new THREE.BoxGeometry(520, .06, .18),
    new THREE.MeshBasicMaterial({
      color: 0x35e2c8, transparent: true, opacity: .32,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  );
  shore.position.set(0, .08, 130);
  group.add(shore);

  /* ---------- 停车区 ---------- */
  const lot = new THREE.Mesh(
    new THREE.BoxGeometry(48, .12, 20),
    new THREE.MeshStandardMaterial({ color: 0x1b303a, roughness: .8, metalness: .18 })
  );
  lot.position.set(0, .06, 62);
  lot.receiveShadow = true;
  group.add(lot);

  const carColors = [0x3c6574, 0x4a5560, 0x2c737c, 0x6a5142, 0x345062];
  const cars = new THREE.InstancedMesh(
    new THREE.BoxGeometry(4.2, 1.4, 1.9),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .45, metalness: .5 }),
    12
  );
  const cc = new THREE.Color();
  for (let i = 0; i < 12; i++) {
    const row = i % 2;
    dummy.position.set(-18 + (i % 6) * 7.2, .85, 56 + row * 11);
    dummy.rotation.y = row ? Math.PI / 2 : 0;
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    cars.setMatrixAt(i, dummy.matrix);
    cc.setHex(carColors[i % carColors.length]);
    cars.setColorAt(i, cc);
  }
  cars.instanceMatrix.needsUpdate = true;
  if (cars.instanceColor) cars.instanceColor.needsUpdate = true;
  group.add(cars);

  /* ---------- 能源站 ---------- */
  const station = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(24, 9, 13),
    new THREE.MeshStandardMaterial({
      color: 0x27414d, roughness: .58, metalness: .45,
      emissive: 0x0d3a44, emissiveIntensity: .35
    })
  );
  body.position.set(86, 4.5, -18);
  station.add(body);

  const ventMat = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .35,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  for (let i = 0; i < 3; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(14, .12, .18), ventMat);
    v.position.set(86, 2.6 + i * 1.9, -24.5);
    station.add(v);
  }

  const fans = [];
  for (let i = 0; i < 4; i++) {
    const fg = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.3, .2, 16),
      new THREE.MeshStandardMaterial({ color: 0x0d1a21, roughness: .6, metalness: .5 })
    );
    fg.add(ring);
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, .06, .42),
        new THREE.MeshStandardMaterial({ color: 0x2c414d, roughness: .55, metalness: .4 })
      );
      blade.rotation.y = (b / 4) * Math.PI;
      fg.add(blade);
    }
    fg.position.set(78 + (i % 2) * 16, 9.2, -22 + Math.floor(i / 2) * 8);
    station.add(fg);
    fans.push(fg);
  }
  group.add(station);

  /* ---------- 运维中心 ---------- */
  const ops = new THREE.Group();
  const opsBody = new THREE.Mesh(
    new THREE.BoxGeometry(20, 12, 14),
    new THREE.MeshStandardMaterial({
      color: 0x243b47, roughness: .58, metalness: .4,
      emissive: 0x10414b, emissiveIntensity: .3
    })
  );
  opsBody.position.set(-86, 6, -6);
  ops.add(opsBody);
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(21, .3, 15),
    new THREE.MeshStandardMaterial({ color: 0x263841, roughness: .5, metalness: .5 })
  );
  roof.position.set(-86, 12.2, -6);
  ops.add(roof);
  const opsGlow = new THREE.Mesh(
    new THREE.BoxGeometry(18, .16, .2),
    new THREE.MeshBasicMaterial({ color: 0x6fe6ff, transparent: true, opacity: .5, toneMapped: false })
  );
  opsGlow.position.set(-86, 10.6, 1.15);
  ops.add(opsGlow);
  group.add(ops);

  /* ---------- 入口门架 ---------- */
  const gate = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x35515c, roughness: .5, metalness: .55 });
  [-1, 1].forEach(s => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(.7, 8, .7), postMat);
    p.position.set(s * 7, 4, -82);
    gate.add(p);
  });
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(16, .4, 3.4),
    new THREE.MeshStandardMaterial({
      color: 0x27434f, roughness: .45, metalness: .5,
      emissive: 0x123f47, emissiveIntensity: .3
    })
  );
  canopy.position.set(0, 8.2, -82);
  gate.add(canopy);
  const gateLight = new THREE.Mesh(
    new THREE.BoxGeometry(14, .08, .16),
    new THREE.MeshBasicMaterial({ color: 0x35e2c8, transparent: true, opacity: .45, toneMapped: false })
  );
  gateLight.position.set(0, 7.95, -80.3);
  gate.add(gateLight);
  group.add(gate);

  /* ---------- 园区路灯 ---------- */
  const lampPos = [];
  for (let x = -96; x <= 96; x += 24) {
    lampPos.push([x, -84], [x, 84]);
  }
  for (let z = -60; z <= 60; z += 24) {
    lampPos.push([-108, z], [108, z]);
  }
  const pole = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.1, .14, 4.4, 5),
    new THREE.MeshStandardMaterial({ color: 0x3b525c, roughness: .6, metalness: .4 }),
    lampPos.length
  );
  const head = new THREE.InstancedMesh(
    new THREE.SphereGeometry(.28, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xd8fff9, toneMapped: false }),
    lampPos.length
  );
  lampPos.forEach(([x, z], i) => {
    dummy.position.set(x, 2.2, z);
    dummy.scale.set(1, 1, 1);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    pole.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 4.5, z);
    dummy.updateMatrix();
    head.setMatrixAt(i, dummy.matrix);
  });
  pole.instanceMatrix.needsUpdate = true;
  head.instanceMatrix.needsUpdate = true;
  group.add(pole, head);

  /* ---------- 动画 ---------- */
  function update(t, dt) {
    fans.forEach((f, i) => { f.rotation.y = t * (1.1 + i * .06); });
    waterTex.offset.y = (t * .012) % 1;

    // 数据卡车：沿路线循环，右车道偏移，转弯处平滑转向
    trucks.forEach((tr, i) => {
      tr.s = (tr.s + tr.speed * dt) % tr.route.total;
      const p = sampleRoute(tr.route, tr.s);
      const x = p.x + p.dz * tr.lane;
      const z = p.z - p.dx * tr.lane;
      const targetYaw = Math.atan2(p.dx, p.dz);
      const diff = Math.atan2(Math.sin(targetYaw - tr.yaw), Math.cos(targetYaw - tr.yaw));
      tr.yaw += diff * Math.min(1, dt * 4);

      dummy.position.set(x, .1, z);
      dummy.quaternion.setFromAxisAngle(yAxis, tr.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      truckParts[0].setMatrixAt(i, dummy.matrix);
      truckParts[1].setMatrixAt(i, dummy.matrix);
      truckParts[2].setMatrixAt(i, dummy.matrix);
      truckParts[3].setMatrixAt(i, dummy.matrix);
      truckGlow.setMatrixAt(i, dummy.matrix);
      truckBeacon.setMatrixAt(i, dummy.matrix);
      truckRoof.setMatrixAt(i, dummy.matrix);

      for (let w = 0; w < 6; w++) {
        tmpMat.multiplyMatrices(dummy.matrix, wheelLocal[w]);
        truckWheels.setMatrixAt(i * 6 + w, tmpMat);
      }
    });
    truckParts.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    truckGlow.instanceMatrix.needsUpdate = true;
    truckBeacon.instanceMatrix.needsUpdate = true;
    truckRoof.instanceMatrix.needsUpdate = true;
    truckWheels.instanceMatrix.needsUpdate = true;

    truckGlow.material.opacity = .08 + Math.sin(t * 2.4) * .03;
    truckBeacon.material.opacity = .65 + Math.sin(t * 5.2) * .2;
  }

  return {
    group, update,
    stats: { blocks: blocks.length, trees: trees.length, lamps: lampPos.length, roads: cityRoads.length + 4, trucks: truckCount }
  };
}




