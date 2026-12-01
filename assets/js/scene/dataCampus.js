/* ============================================================
   数据枢纽与算力枢纽
   - 主楼西侧：DATA CENTER（数据中心）
   - 主楼东侧：COMPUTE CENTER（算力中心）
   - 三者之间：数据大道 + 随机路径数据卡车 + 跨楼无人机
   - 建筑、卡车、无人机均走实例化/共享材质，保持低 Draw Call
   ============================================================ */

import * as THREE from 'three';

export function createDataCampus() {
  const group = new THREE.Group();
  group.name = 'dataCampus';

  let seed = 20261202;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const dummy = new THREE.Object3D();
  const tmpMat = new THREE.Matrix4();
  const tmpMat2 = new THREE.Matrix4();
  const tmpEuler = new THREE.Euler();
  const yAxis = new THREE.Vector3(0, 1, 0);

  /* ---------- 共享材质 ---------- */
  const steel = new THREE.MeshStandardMaterial({
    color: 0x294852, roughness: .55, metalness: .5,
    emissive: 0x0d3038, emissiveIntensity: .3
  });
  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x152a33, roughness: .7, metalness: .35
  });
  const dataShell = new THREE.MeshStandardMaterial({
    color: 0x2f5d6b, roughness: .48, metalness: .45,
    emissive: 0x0f4550, emissiveIntensity: .5
  });
  const computeShell = new THREE.MeshStandardMaterial({
    color: 0x4a5a65, roughness: .4, metalness: .5,
    emissive: 0x33230f, emissiveIntensity: .58
  });
  const cyan = new THREE.MeshBasicMaterial({
    color: 0x55f0dc, transparent: true, opacity: .7,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const cyanSoft = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .25,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const amber = new THREE.MeshBasicMaterial({
    color: 0xffb164, transparent: true, opacity: .65,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });
  const amberSoft = new THREE.MeshBasicMaterial({
    color: 0xffa04a, transparent: true, opacity: .22,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });

  /* ---------- 标牌 ---------- */
  function signTexture(title, sub, accent) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(5,16,20,.92)';
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = accent;
    g.lineWidth = 3;
    g.strokeRect(7, 7, 498, 146);
    g.fillStyle = accent;
    g.font = 'bold 48px "Microsoft YaHei",sans-serif';
    g.fillText(title, 24, 72);
    g.fillStyle = 'rgba(224,252,248,.9)';
    g.font = '22px "Microsoft YaHei",sans-serif';
    g.fillText(sub, 24, 108);
    g.fillStyle = accent;
    for (let i = 0; i < 22; i++) g.fillRect(24 + i * 14, 126, i % 3 ? 6 : 10, 7);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }

  function addSign(parent, x, z, title, sub, accent, rotY = 0) {
    const tex = signTexture(title, sub, accent);
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, side: THREE.DoubleSide,
      toneMapped: false, depthWrite: false
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(17, 5.3), mat);
    sign.position.set(x, 9.2, z);
    sign.rotation.y = rotY;
    sign.scale.y = 1 / (parent.scale.y || 1);
    parent.add(sign);
  }

  /* ---------- 数据大道 ---------- */
  const avenue = new THREE.Mesh(
    new THREE.BoxGeometry(114, .06, 10),
    new THREE.MeshStandardMaterial({
      color: 0x142832, roughness: .9, metalness: .1,
      emissive: 0x0a2c34, emissiveIntensity: .26
    })
  );
  avenue.position.set(0, .08, 40);
  avenue.receiveShadow = true;
  group.add(avenue);

  // 两条青色边线
  [-4.9, 4.9].forEach(z => {
    const line = new THREE.Mesh(new THREE.BoxGeometry(114, .025, .12), cyanSoft);
    line.position.set(0, .13, 40 + z);
    group.add(line);
  });

  // 车道虚线
  const avenueDashes = [];
  for (let x = -50; x <= 50; x += 9) avenueDashes.push(x);
  const dashMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(3.6, .025, .14),
    new THREE.MeshBasicMaterial({
      color: 0xbfeff0, transparent: true, opacity: .3,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
    }),
    avenueDashes.length
  );
  avenueDashes.forEach((x, i) => {
    dummy.position.set(x, .145, 40);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashMesh.setMatrixAt(i, dummy.matrix);
  });
  dashMesh.instanceMatrix.needsUpdate = true;
  group.add(dashMesh);

  // 数据大道与主楼之间保留净空，不再设置门架，避免遮挡两侧枢纽立面

  /* ---------- 数据中心 ---------- */
  const data = new THREE.Group();
  data.scale.y = 1.22;
  const dataPlot = new THREE.Mesh(
    new THREE.BoxGeometry(40, .12, 42),
    new THREE.MeshStandardMaterial({ color: 0x152b36, roughness: .85, metalness: .2 })
  );
  dataPlot.position.set(-140, .04, 40);
  dataPlot.receiveShadow = true;
  data.add(dataPlot);

  const dataBody = new THREE.Mesh(new THREE.BoxGeometry(36, 16, 30), dataShell);
  dataBody.position.set(-140, 8, 40);
  dataBody.castShadow = true;
  dataBody.receiveShadow = true;
  data.add(dataBody);

  // 南立面竖向肋条
  const ribGeo = new THREE.BoxGeometry(.22, 13.2, .15);
  const ribCount = 15;
  const dataRibs = new THREE.InstancedMesh(ribGeo, cyanSoft, ribCount);
  for (let i = 0; i < ribCount; i++) {
    dummy.position.set(-156 + i * 2.3, 8.4, 55.08);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dataRibs.setMatrixAt(i, dummy.matrix);
  }
  dataRibs.instanceMatrix.needsUpdate = true;
  data.add(dataRibs);

  // 屋顶
  const dataRoof = new THREE.Mesh(new THREE.BoxGeometry(38, .35, 32), steelDark);
  dataRoof.position.set(-140, 16.2, 40);
  data.add(dataRoof);

  // 上层机房体量，形成阶梯式轮廓
  const dataTier = new THREE.Mesh(new THREE.BoxGeometry(24, 4, 20), dataShell);
  dataTier.position.set(-140, 18.2, 40);
  data.add(dataTier);
  const dataTierCap = new THREE.Mesh(new THREE.BoxGeometry(25, .16, 21), steelDark);
  dataTierCap.position.set(-140, 20.24, 40);
  data.add(dataTierCap);

  // 顶层只保留一圈青色描边，避免大面积发光盖板
  const dataCapEdges = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .08, .08), cyan, 4);
  let capIdx = 0;
  [[-140, 29.55, 25], [-140, 50.45, 25], [-152.55, 40, 21], [-127.45, 40, 21]].forEach(([x, z, len], k) => {
    dummy.position.set(x, 20.36, z);
    dummy.rotation.set(0, k > 1 ? Math.PI / 2 : 0, 0);
    dummy.scale.set(len, 1, 1);
    dummy.updateMatrix();
    dataCapEdges.setMatrixAt(capIdx++, dummy.matrix);
  });
  dataCapEdges.instanceMatrix.needsUpdate = true;
  data.add(dataCapEdges);

  const dataHvacMat = new THREE.MeshStandardMaterial({ color: 0x1d3742, roughness: .6, metalness: .4 });
  [[-149, 36], [-135, 34], [-147, 46], [-132, 47]].forEach(([x, z]) => {
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.4, 3), dataHvacMat);
    hvac.position.set(x, 21.1, z);
    data.add(hvac);
  });
  const dataAntenna = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, 5, 6), steel);
  dataAntenna.position.set(-151, 24, 47);
  data.add(dataAntenna);
  const dataBeacon = new THREE.Mesh(new THREE.SphereGeometry(.28, 8, 6), cyan);
  dataBeacon.position.set(-151, 26.6, 47);
  data.add(dataBeacon);

  // 东侧装卸口 + 雨棚
  const dataDock = new THREE.Mesh(new THREE.BoxGeometry(.12, 5.4, 8.4), cyanSoft);
  dataDock.position.set(-121.94, 3.2, 40);
  data.add(dataDock);
  const dataCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, .22, 10), steelDark);
  dataCanopy.position.set(-120.6, 5.8, 40);
  data.add(dataCanopy);

  addSign(data, -140, 55.2, 'DATA CENTER', '数据中心 · DATA VAULT', '#55f0dc');

  // 数据中心水平装饰灯带（四面环绕）
  const dataTrim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .14, .14), cyanSoft, 12);
  let trimIdx = 0;
  [4.4, 10.9, 15.95].forEach(y => {
    [[-140, 40 - 15.06, 36], [-140, 40 + 15.06, 36], [-140 - 18.06, 40, 30], [-140 + 18.06, 40, 30]].forEach(([x, z, len], k) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, k > 1 ? Math.PI / 2 : 0, 0);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      dataTrim.setMatrixAt(trimIdx++, dummy.matrix);
    });
  });
  dataTrim.instanceMatrix.needsUpdate = true;
  data.add(dataTrim);

  /* ---------- 算力中心 ---------- */
  const compute = new THREE.Group();
  compute.scale.y = 1.26;
  const computePlot = new THREE.Mesh(
    new THREE.BoxGeometry(40, .12, 42),
    new THREE.MeshStandardMaterial({ color: 0x172b34, roughness: .85, metalness: .2 })
  );
  computePlot.position.set(140, .04, 40);
  computePlot.receiveShadow = true;
  compute.add(computePlot);

  const computeBody = new THREE.Mesh(new THREE.BoxGeometry(38, 18, 30), computeShell);
  computeBody.position.set(140, 9, 40);
  computeBody.castShadow = true;
  computeBody.receiveShadow = true;
  compute.add(computeBody);

  // 南立面横向暖色灯带
  [4.2, 9.2, 14.1].forEach(y => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(36.2, .16, .14), amberSoft);
    band.position.set(140, y, 55.08);
    compute.add(band);
  });

  // 南立面竖向暖色鳍片
  const computeFins = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, 13.6, .16), amberSoft, 9);
  for (let i = 0; i < 9; i++) {
    dummy.position.set(124 + i * 4, 9.2, 55.08);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    computeFins.setMatrixAt(i, dummy.matrix);
  }
  computeFins.instanceMatrix.needsUpdate = true;
  compute.add(computeFins);

  // 东西立面竖向灯条，避免侧立面过空
  const computeSideFins = new THREE.InstancedMesh(new THREE.BoxGeometry(.16, 13.6, .16), amberSoft, 6);
  let sideIdx = 0;
  [120.94, 159.06].forEach(x => {
    [32, 40, 48].forEach(z => {
      dummy.position.set(x, 9.2, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      computeSideFins.setMatrixAt(sideIdx++, dummy.matrix);
    });
  });
  computeSideFins.instanceMatrix.needsUpdate = true;
  compute.add(computeSideFins);

  const computeRoof = new THREE.Mesh(new THREE.BoxGeometry(40, .35, 32), steelDark);
  computeRoof.position.set(140, 18.2, 40);
  compute.add(computeRoof);

  // 冷却塔
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x354a55, roughness: .45, metalness: .55,
    emissive: 0x16323c, emissiveIntensity: .4
  });
  [128, 140, 152].forEach(x => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 3.1, 4.6, 12), towerMat);
    tower.position.set(x, 20.8, 36);
    compute.add(tower);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, .07, 6, 24), amberSoft);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(x, 22.9, 36);
    compute.add(ring);
    const exhaust = new THREE.Mesh(new THREE.CircleGeometry(2.7, 24), amberSoft);
    exhaust.rotation.x = -Math.PI / 2;
    exhaust.position.set(x, 23.16, 36);
    compute.add(exhaust);
  });
  const computeBeacon = new THREE.Mesh(new THREE.SphereGeometry(.3, 8, 6), amber);
  computeBeacon.position.set(140, 23.2, 40);
  compute.add(computeBeacon);

  // 西侧装卸口
  const computeDock = new THREE.Mesh(new THREE.BoxGeometry(.12, 5.4, 8.4), amberSoft);
  computeDock.position.set(121.94, 3.2, 40);
  compute.add(computeDock);
  const computeCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.6, .22, 10), steelDark);
  computeCanopy.position.set(119.4, 5.8, 40);
  compute.add(computeCanopy);

  addSign(compute, 140, 55.2, 'COMPUTE CENTER', '算力中心 · GPU CLUSTER', '#ffb164');

  // 算力中心暖色水平灯带
  const computeTrim = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .14, .14), amberSoft, 12);
  let computeIdx = 0;
  [5.2, 11.6, 17.9].forEach(y => {
    [[140, 40 - 15.06, 38], [140, 40 + 15.06, 38], [140 - 19.06, 40, 30], [140 + 19.06, 40, 30]].forEach(([x, z, len], k) => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, k > 1 ? Math.PI / 2 : 0, 0);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      computeTrim.setMatrixAt(computeIdx++, dummy.matrix);
    });
  });
  computeTrim.instanceMatrix.needsUpdate = true;
  compute.add(computeTrim);

  // 两座算力/数据楼贴近主楼，形成清晰的三枢纽构图
  data.position.x = 65;
  compute.position.x = -65;
  group.add(data, compute);

  // 透明拾取代理：点数据中心 / 算力中心打开对应接入面板
  const pickMat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, colorWrite: false
  });
  const dataPick = new THREE.Mesh(new THREE.BoxGeometry(44, 30, 36), pickMat);
  dataPick.position.set(-140, 12, 40);
  dataPick.userData.meta = {
    type: 'hub', hub: 'storage', name: '数据中心',
    subtitle: '网盘 / 对象存储接入', accent: '#55f0dc'
  };
  data.add(dataPick);

  const computePick = new THREE.Mesh(new THREE.BoxGeometry(44, 32, 36), pickMat);
  computePick.position.set(140, 13, 40);
  computePick.userData.meta = {
    type: 'hub', hub: 'compute', name: '算力中心',
    subtitle: '服务器 / GPU 集群接入', accent: '#ffb164'
  };
  compute.add(computePick);

  /* ---------- 枢纽标记 ---------- */
  const hubPositions = [
    { x: -52, z: 40, name: 'DATA' },
    { x: 0, z: 40, name: 'CORE' },
    { x: 52, z: 40, name: 'COMPUTE' }
  ];
  const hubRingGeo = new THREE.TorusGeometry(5.2, .12, 6, 36);
  const rings = hubPositions.map((h, i) => {
    const ring = new THREE.Mesh(hubRingGeo, i === 1 ? amber : cyanSoft);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(h.x, .16, h.z);
    group.add(ring);
    const post = new THREE.Mesh(new THREE.BoxGeometry(.16, 2.2, .16), steel);
    post.position.set(h.x, 1.2, h.z);
    group.add(post);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(.35, 0), i === 1 ? amber : cyan);
    cap.position.set(h.x, 2.5, h.z);
    group.add(cap);
    return ring;
  });

  /* ---------- 数据卡车 ---------- */
  const truckTex = (() => {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#0c232b';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = 'rgba(255,177,100,.55)';
    g.lineWidth = 3;
    g.strokeRect(8, 8, 240, 112);
    g.fillStyle = '#8ff7e8';
    g.font = 'bold 44px "Microsoft YaHei",sans-serif';
    g.fillText('DATA', 18, 66);
    g.fillStyle = 'rgba(255,196,130,.9)';
    g.font = '17px "Microsoft YaHei",sans-serif';
    g.fillText('LINK // 枢纽搬运', 18, 94);
    g.fillStyle = 'rgba(85,240,220,.6)';
    for (let i = 0; i < 16; i++) g.fillRect(18 + i * 13, 106, i % 3 ? 5 : 9, 7);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const truckCount = 6;
  const cabMat = new THREE.MeshStandardMaterial({
    color: 0x2c4b56, roughness: .42, metalness: .5,
    emissive: 0x123d45, emissiveIntensity: .5
  });
  const boxMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: truckTex, emissive: 0x9ff5e8,
    emissiveMap: truckTex, emissiveIntensity: .4,
    roughness: .5, metalness: .3
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x121c21, roughness: .9 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff0cf, toneMapped: false });
  const cargoGlowMat = new THREE.MeshBasicMaterial({
    color: 0x2fe3cf, transparent: true, opacity: .08,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });

  const baked = (geo, x, y, z) => { geo.translate(x, y, z); return geo; };
  const cabGeo = baked(new THREE.BoxGeometry(2.4, 2.0, 2.4), 0, 1.45, 2.45);
  const boxGeo = baked(new THREE.BoxGeometry(2.5, 2.7, 5.1), 0, 1.9, -1.3);
  const chassisGeo = baked(new THREE.BoxGeometry(2.1, .32, 8.2), 0, .66, -.2);
  const headGeo = baked(new THREE.BoxGeometry(2.0, .12, .12), 0, 1.0, 3.66);
  const roofGeo = baked(new THREE.BoxGeometry(2.0, .07, .3), 0, 2.5, 2.6);
  const glowGeo = baked(new THREE.BoxGeometry(3.0, 3.2, 5.7), 0, 1.9, -1.3);

  const bodies = [
    new THREE.InstancedMesh(cabGeo, cabMat, truckCount),
    new THREE.InstancedMesh(boxGeo, boxMat, truckCount),
    new THREE.InstancedMesh(chassisGeo, tireMat, truckCount),
    new THREE.InstancedMesh(headGeo, lampMat, truckCount),
    new THREE.InstancedMesh(roofGeo, lampMat, truckCount),
    new THREE.InstancedMesh(glowGeo, cargoGlowMat, truckCount)
  ];
  bodies.forEach(m => { m.frustumCulled = false; group.add(m); });

  const wheelGeo = new THREE.CylinderGeometry(.52, .52, .48, 10);
  const wheels = new THREE.InstancedMesh(wheelGeo, tireMat, truckCount * 6);
  wheels.frustumCulled = false;
  group.add(wheels);
  const wheelLocal = [];
  [[-1.18, 2.4], [1.18, 2.4], [-1.18, -1.2], [1.18, -1.2], [-1.18, -3.35], [1.18, -3.35]].forEach(([x, z]) => {
    wheelLocal.push(
      new THREE.Matrix4().makeTranslation(x, .54, z)
        .multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))
    );
  });

  const trucks = [];
  const pickHub = exclude => {
    let i = Math.floor(rnd() * 3);
    if (i === exclude) i = (i + 1 + Math.floor(rnd() * 2)) % 3;
    return i;
  };

  // 三枢纽之间的随机路径：数据楼 ↔ 核心 ↔ 算力楼
  const rawPaths = [
    [[-52, 40], [0, 40]],
    [[0, 40], [-52, 40]],
    [[0, 40], [52, 40]],
    [[52, 40], [0, 40]],
    [[-52, 40], [52, 40]],
    [[52, 40], [-52, 40]]
  ];
  const pathIndex = (a, b) => {
    if (a === 0 && b === 1) return 0;
    if (a === 1 && b === 0) return 1;
    if (a === 1 && b === 2) return 2;
    if (a === 2 && b === 1) return 3;
    if (a === 0 && b === 2) return 4;
    return 5;
  };
  const makePath = (a, b) => {
    const pts = rawPaths[pathIndex(a, b)];
    let total = 0;
    const segs = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const dx = q[0] - p[0], dz = q[1] - p[1];
      const len = Math.hypot(dx, dz);
      segs.push({ x: p[0], z: p[1], dx: dx / len, dz: dz / len, len, start: total });
      total += len;
    }
    return { segs, total };
  };
  const samplePath = (path, s) => {
    let seg = path.segs[path.segs.length - 1];
    for (const sg of path.segs) {
      if (s >= sg.start && s < sg.start + sg.len) { seg = sg; break; }
    }
    const along = s - seg.start;
    return { x: seg.x + seg.dx * along, z: seg.z + seg.dz * along, dx: seg.dx, dz: seg.dz };
  };

  for (let i = 0; i < truckCount; i++) {
    const from = Math.floor(rnd() * 3);
    const to = pickHub(from);
    const path = makePath(from, to);
    trucks.push({
      from, to, path, s: rnd() * path.total,
      speed: 5.5 + rnd() * 4.5,
      lane: 1.7 + rnd() * .7, yaw: 0
    });
  }

  /* ---------- 数据无人机 ---------- */
  const droneCount = 10;
  const droneBodyMat = new THREE.MeshStandardMaterial({
    color: 0x223a43, roughness: .4, metalness: .55,
    emissive: 0x0d3a42, emissiveIntensity: .55
  });
  const droneArmMat = new THREE.MeshStandardMaterial({ color: 0x2d4650, roughness: .5, metalness: .45 });
  const bladeMat = new THREE.MeshBasicMaterial({
    color: 0xa8fbf0, transparent: true, opacity: .62,
    side: THREE.DoubleSide, depthWrite: false, toneMapped: false
  });
  const payloadMat = new THREE.MeshBasicMaterial({
    color: 0x8ff7e8, transparent: true, opacity: .9,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false
  });

  const droneBodyGeo = new THREE.BoxGeometry(2.5, .5, 2.5);
  const droneArmGeo = new THREE.BoxGeometry(4.6, .1, .16);
  const bladeGeo = new THREE.BoxGeometry(1.2, .035, .12);
  const payloadGeo = baked(new THREE.BoxGeometry(1.1, .8, 1.1), 0, -1.55, 0);

  const droneBody = new THREE.InstancedMesh(droneBodyGeo, droneBodyMat, droneCount);
  const droneArm = new THREE.InstancedMesh(droneArmGeo, droneArmMat, droneCount * 2);
  const droneBlade = new THREE.InstancedMesh(bladeGeo, bladeMat, droneCount * 8);
  const dronePayload = new THREE.InstancedMesh(payloadGeo, payloadMat, droneCount);
  [droneBody, droneArm, droneBlade, dronePayload].forEach(m => {
    m.frustumCulled = false;
    group.add(m);
  });

  const droneHub = [
    { x: -75, z: 40, y: 25.2 },
    { x: 0, z: 0, y: 16.6 },
    { x: 75, z: 40, y: 32.0 }
  ];
  const drones = [];
  for (let i = 0; i < droneCount; i++) {
    const a = Math.floor(rnd() * 3);
    let b = Math.floor(rnd() * 3);
    if (b === a) b = (b + 1) % 3;
    const dx = droneHub[b].x - droneHub[a].x;
    const dz = droneHub[b].z - droneHub[a].z;
    drones.push({
      a, b, t: rnd(), speed: 9 + rnd() * 6,
      dist: Math.hypot(dx, dz),
      arc: 11 + rnd() * 12,
      phase: rnd() * Math.PI * 2,
      lane: (rnd() - .5) * 6,
      yaw: 0
    });
  }

  /* ---------- 动画 ---------- */
  function update(t, dt) {
    // 卡车：三枢纽之间随机往返，到达后重新随机下一站
    trucks.forEach((tr, i) => {
      tr.s += tr.speed * dt;
      if (tr.s >= tr.path.total) {
        tr.from = tr.to;
        tr.to = pickHub(tr.from);
        tr.path = makePath(tr.from, tr.to);
        tr.s = 0;
        tr.speed = 5.2 + rnd() * 4.5;
        tr.lane = 1.7 + rnd() * .7;
      }
      const p = samplePath(tr.path, tr.s);
      const x = p.x + p.dz * tr.lane;
      const z = p.z - p.dx * tr.lane;
      const targetYaw = Math.atan2(p.dx, p.dz);
      const diff = Math.atan2(Math.sin(targetYaw - tr.yaw), Math.cos(targetYaw - tr.yaw));
      tr.yaw += diff * Math.min(1, dt * 7);

      dummy.position.set(x, .1, z);
      dummy.quaternion.setFromAxisAngle(yAxis, tr.yaw);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();

      bodies.forEach(m => m.setMatrixAt(i, dummy.matrix));
      for (let w = 0; w < 6; w++) {
        tmpMat.multiplyMatrices(dummy.matrix, wheelLocal[w]);
        wheels.setMatrixAt(i * 6 + w, tmpMat);
      }
    });
    bodies.forEach(m => { m.instanceMatrix.needsUpdate = true; });
    wheels.instanceMatrix.needsUpdate = true;
    cargoGlowMat.opacity = .07 + Math.sin(t * 2.2) * .025;

    // 无人机：楼顶之间直飞，抛物线弧高 + 到站随机换目标
    drones.forEach((dr, i) => {
      const a = droneHub[dr.a], b = droneHub[dr.b];
      dr.t += (dr.speed / (dr.dist || 1)) * dt;
      if (dr.t >= 1) {
        dr.a = dr.b;
        let nb = Math.floor(rnd() * 3);
        if (nb === dr.a) nb = (nb + 1) % 3;
        dr.b = nb;
        dr.t = 0;
        const dx = droneHub[dr.b].x - droneHub[dr.a].x;
        const dz = droneHub[dr.b].z - droneHub[dr.a].z;
        dr.dist = Math.hypot(dx, dz);
        dr.speed = 9 + rnd() * 6;
        dr.arc = 11 + rnd() * 12;
        dr.lane = (rnd() - .5) * 6;
      }
      const px = a.x + (b.x - a.x) * dr.t + Math.sin(dr.t * Math.PI) * dr.lane;
      const pz = a.z + (b.z - a.z) * dr.t;
      const py = Math.max(a.y, b.y) + 4.5 +
        Math.sin(dr.t * Math.PI) * dr.arc +
        Math.sin(t * 2.4 + dr.phase) * .55;
      const targetYaw = Math.atan2(b.x - a.x, b.z - a.z);
      const diff = Math.atan2(Math.sin(targetYaw - dr.yaw), Math.cos(targetYaw - dr.yaw));
      dr.yaw += diff * Math.min(1, dt * 4);

      dummy.position.set(px, py, pz);
      dummy.quaternion.setFromEuler(tmpEuler.set(.08, dr.yaw, 0));
      dummy.scale.set(1.75, 1.75, 1.75);
      dummy.updateMatrix();
      droneBody.setMatrixAt(i, dummy.matrix);
      dronePayload.setMatrixAt(i, dummy.matrix);

      // 两条交叉机臂
      [-1, 1].forEach((s, ai) => {
        tmpMat2.makeTranslation(0, 0, 0).multiply(new THREE.Matrix4().makeRotationY(s * Math.PI / 4));
        tmpMat.multiplyMatrices(dummy.matrix, tmpMat2);
        droneArm.setMatrixAt(i * 2 + ai, tmpMat);
      });

      // 4 个旋翼，每个 2 片桨叶
      const rotorPos = [[-1.55, -1.55], [1.55, -1.55], [-1.55, 1.55], [1.55, 1.55]];
      rotorPos.forEach(([rx, rz], ri) => {
        for (let bl = 0; bl < 2; bl++) {
          const spin = t * 16 + dr.phase + bl * Math.PI / 2 + ri * 1.1;
          const bladeLocal = new THREE.Matrix4()
            .makeRotationY(spin)
            .premultiply(new THREE.Matrix4().makeTranslation(rx, .32, rz));
          tmpMat.multiplyMatrices(dummy.matrix, bladeLocal);
          droneBlade.setMatrixAt(i * 8 + ri * 2 + bl, tmpMat);
        }
      });
    });
    droneBody.instanceMatrix.needsUpdate = true;
    dronePayload.instanceMatrix.needsUpdate = true;
    droneArm.instanceMatrix.needsUpdate = true;
    droneBlade.instanceMatrix.needsUpdate = true;
    payloadMat.opacity = .7 + Math.sin(t * 4) * .18;

    // 枢纽环缓慢呼吸
    rings.forEach((ring, i) => {
      ring.scale.setScalar(1 + Math.sin(t * 1.4 + i) * .04);
      ring.material.opacity = (i === 1 ? .55 : .3) + Math.sin(t * 1.4 + i) * .08;
    });
  }

  return {
    group, update, hubs: hubPositions, trucks, drones,
    picks: [dataPick, computePick],
    stats: { trucks: truckCount, drones: droneCount, hubs: 3 }
  };
}
