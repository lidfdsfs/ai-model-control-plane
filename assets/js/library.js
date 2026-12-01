import * as THREE from 'three';

/* ============================================================
   智算节点 A —— 程序化数字孪生机房
   · 3 层环形体量 + 中庭网关核心
   · 模型货架（InstancedMesh，单 draw call，共 234 组 / 36 个可用槽位）
   · 网关节点点位 / 空间标注 / 货架槽位导出
   ============================================================ */

const CFG = {
  X: 42,          // 建筑外轮廓半宽
  Z: 32,          // 建筑外轮廓半深
  AX: 19,         // 中庭半宽
  AZ: 12,         // 中庭半深
  FLOORS: 3,
  FLOOR_H: 5.2,
  BASE_Y: 0.7,    // 首层楼板顶标高
  SLAB: 0.5
};

/* 机柜模块配色：深石墨 + 冷灰，避免出现“书架彩色书脊”的图书馆观感 */
const BOOK_PALETTE = [
  '#101b23', '#0d1720', '#16232d', '#1a2a35',
  '#122029', '#1d2e39', '#0f1a22', '#152530'
];

export function buildLibrary() {
  const building = new THREE.Group();
  building.name = 'building';
  const shelves = new THREE.Group();
  shelves.name = 'shelves';
  const devices = new THREE.Group();
  devices.name = 'devices';
  const labels = new THREE.Group();
  labels.name = 'labels';

  const animated = [];
  const materials = [];
  const pickables = [];

  /* ---------- 材质 ---------- */
  const concrete = new THREE.MeshStandardMaterial({
    color: 0xc3d3dd, roughness: .78, metalness: .1,
    emissive: 0x123a44, emissiveIntensity: .22,
    transparent: true, opacity: .82, depthWrite: false
  });
  materials.push(concrete);

  const glass = new THREE.MeshStandardMaterial({
    color: 0xd6f4fa, roughness: .18, metalness: .3,
    transparent: true, opacity: .085, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x1f5f6a, emissiveIntensity: .3
  });
  materials.push(glass);

  const glow = new THREE.MeshStandardMaterial({
    color: 0x0d3a40, roughness: .4, metalness: .3,
    emissive: 0x2fe3cf, emissiveIntensity: 1.1
  });
  materials.push(glow);

  const metal = new THREE.MeshStandardMaterial({
    color: 0x2b3a45, roughness: .42, metalness: .65,
    emissive: 0x0a2027, emissiveIntensity: .35
  });
  materials.push(metal);

  const shelfMat = new THREE.MeshStandardMaterial({
    color: 0x16222a, roughness: .50, metalness: .55,
    emissive: 0x07191f, emissiveIntensity: .12
  });
  materials.push(shelfMat);

  const bookMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: .64, metalness: .18
  });
  materials.push(bookMat);

  const ledMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });

  const glassRoof = new THREE.MeshStandardMaterial({
    color: 0x9fe4f0, roughness: .06, metalness: .3,
    transparent: true, opacity: .1, depthWrite: false,
    side: THREE.DoubleSide,
    emissive: 0x2c7f8c, emissiveIntensity: .4
  });
  materials.push(glassRoof);

  /* ---------- 楼板（带中庭洞口） ---------- */
  function ringSlabGeometry(ox, oz, ix, iz, depth) {
    const shape = new THREE.Shape();
    shape.moveTo(-ox, -oz);
    shape.lineTo(ox, -oz);
    shape.lineTo(ox, oz);
    shape.lineTo(-ox, oz);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-ix, -iz);
    hole.lineTo(-ix, iz);
    hole.lineTo(ix, iz);
    hole.lineTo(ix, -iz);
    hole.closePath();
    shape.holes.push(hole);

    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: false, curveSegments: 1
    });
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }

  const floorMeta = [
    { label: '1F', name: '首层 · 旗舰模型区', area: '5,040 ㎡' },
    { label: '2F', name: '二层 · 通用模型区', area: '4,960 ㎡' },
    { label: '3F', name: '三层 · 轻量模型区', area: '5,120 ㎡' }
  ];

  const slabGeo = ringSlabGeometry(CFG.X, CFG.Z, CFG.AX, CFG.AZ, CFG.SLAB);

  /* 楼层铺装纹理（细石地面 + 分格线） */
  const floorCanvas = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#e8eff4';
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(146,172,188,.42)';
    g.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
    }
    g.fillStyle = 'rgba(47,227,207,.10)';
    g.fillRect(0, 118, 256, 20);
    return c;
  })();

  function addFloorFinish(w, d, x, z, y) {
    const tex = new THREE.CanvasTexture(floorCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 8, d / 8);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshStandardMaterial({
        map: tex, roughness: .88, metalness: .05,
        color: 0xb0c2ce,
        transparent: true, opacity: .82, depthWrite: false
      })
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y + .02, z);
    m.receiveShadow = true;
    building.add(m);
  }

  for (let i = 0; i < CFG.FLOORS; i++) {
    const topY = CFG.BASE_Y + i * CFG.FLOOR_H;

    const slab = new THREE.Mesh(slabGeo, concrete);
    slab.position.y = topY - CFG.SLAB;
    slab.castShadow = true;
    slab.receiveShadow = true;
    slab.userData.meta = {
      id: `SL-${i + 1}F`,
      name: `${floorMeta[i].label} 结构楼板`,
      code: `ST-CON-${i + 1}F-001`,
      disc: '结构',
      floor: floorMeta[i].label,
      area: floorMeta[i].area,
      status: '健康',
      mat: 'C40 清水混凝土',
      time: '2026-11-28 09:20',
      type: 'slab'
    };
    building.add(slab);
    pickables.push(slab);
  }

  // 屋面环梁
  const roofY = CFG.BASE_Y + CFG.FLOORS * CFG.FLOOR_H;
  [[CFG.X * 2 + 1, .22, 1.2, 0, roofY + .5, CFG.Z],
   [CFG.X * 2 + 1, .22, 1.2, 0, roofY + .5, -CFG.Z],
   [1.2, .22, CFG.Z * 2 + 1, CFG.X, roofY + .5, 0],
   [1.2, .22, CFG.Z * 2 + 1, -CFG.X, roofY + .5, 0]
  ].forEach(([w, h, d, x, y, z]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), metal);
    beam.position.set(x, y, z);
    beam.castShadow = true;
    building.add(beam);
  });

  /* ---------- 幕墙 + 楼层光带 ---------- */
  for (let i = 0; i < CFG.FLOORS; i++) {
    const topY = CFG.BASE_Y + i * CFG.FLOOR_H;
    const wallH = CFG.FLOOR_H - .7;
    const cy = topY + wallH / 2 + .35;

    const walls = [
      [CFG.X * 2, wallH, .25, 0, cy, CFG.Z],
      [CFG.X * 2, wallH, .25, 0, cy, -CFG.Z],
      [.25, wallH, CFG.Z * 2, CFG.X, cy, 0],
      [.25, wallH, CFG.Z * 2, -CFG.X, cy, 0]
    ];
    walls.forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass);
      m.position.set(x, y, z);
      building.add(m);
    });

    // 楼板边沿发光带（外圈 + 中庭圈）
    const t = .09;
    const edges = [
      [CFG.X * 2, .055, t, 0, topY + .03, CFG.Z],
      [CFG.X * 2, .055, t, 0, topY + .03, -CFG.Z],
      [t, .055, CFG.Z * 2, CFG.X, topY + .03, 0],
      [t, .055, CFG.Z * 2, -CFG.X, topY + .03, 0],
      [CFG.AX * 2, .04, t, 0, topY + .03, CFG.AZ],
      [CFG.AX * 2, .04, t, 0, topY + .03, -CFG.AZ],
      [t, .04, CFG.AZ * 2, CFG.AX, topY + .03, 0],
      [t, .04, CFG.AZ * 2, -CFG.AX, topY + .03, 0]
    ];
    edges.forEach(([w, h, d, x, y, z]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glow);
      m.position.set(x, y, z);
      building.add(m);
    });

    // 楼层铺装
    addFloorFinish(23, 64, -30.5, 0, topY);
    addFloorFinish(23, 64, 30.5, 0, topY);
    addFloorFinish(38, 19, 0, 22, topY);
    addFloorFinish(38, 19, 0, -22, topY);

    // 中庭玻璃护栏
    [[0, CFG.AZ, CFG.AX * 2, .06],
     [0, -CFG.AZ, CFG.AX * 2, .06],
     [CFG.AX, 0, .06, CFG.AZ * 2],
     [-CFG.AX, 0, .06, CFG.AZ * 2]
    ].forEach(([x, z, w, d]) => {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, 1.02, d), glass);
      panel.position.set(x, topY + .51, z);
      building.add(panel);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(w + .08, .04, d + .08), glow);
      rail.position.set(x, topY + 1.03, z);
      building.add(rail);
    });
  }

  /* ---------- 幕墙竖梃（Instanced） ---------- */
  {
    const list = [];
    for (let i = 0; i < CFG.FLOORS; i++) {
      const topY = CFG.BASE_Y + i * CFG.FLOOR_H;
      for (let x = -CFG.X; x <= CFG.X; x += 6) {
        list.push([x, topY + 2.6, CFG.Z, .1, 4.3, .1]);
        list.push([x, topY + 2.6, -CFG.Z, .1, 4.3, .1]);
      }
      for (let z = -CFG.Z; z <= CFG.Z; z += 7) {
        list.push([CFG.X, topY + 2.6, z, .1, 4.3, .1]);
        list.push([-CFG.X, topY + 2.6, z, .1, 4.3, .1]);
      }
    }
    const inst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1), metal, list.length
    );
    const dummy = new THREE.Object3D();
    list.forEach(([x, y, z, w, h, d], idx) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(w, h, d);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    building.add(inst);
  }

  /* ---------- 机柜（全部实例化） ---------- */
  const parts = [];   // 柜体框架
  const books = [];   // 服务器模块
  const leds = [];    // 状态指示灯

  const dummyQ = new THREE.Quaternion();
  const YAXIS = new THREE.Vector3(0, 1, 0);
  const tmpV = new THREE.Vector3();

  function addPart(unitPos, quat, lx, ly, lz, sx, sy, sz, arr) {
    tmpV.set(lx, ly, lz).applyQuaternion(quat);
    arr.push({
      x: unitPos.x + tmpV.x,
      y: unitPos.y + tmpV.y,
      z: unitPos.z + tmpV.z,
      qx: quat.x, qy: quat.y, qz: quat.z, qw: quat.w,
      sx, sy, sz
    });
  }

  let bookSeed = 987654321;
  const rnd = () => {
    bookSeed = (bookSeed * 48271) % 2147483647;
    return bookSeed / 2147483647;
  };

  function buildShelfUnit(unitPos, rotY) {
    const L = 4.2, D = .95, H = 2.8;
    const q = dummyQ.setFromAxisAngle(YAXIS, rotY);

    // 侧板
    addPart(unitPos, q, -(L / 2 - .05), H / 2, 0, .09, H, D, parts);
    addPart(unitPos, q, (L / 2 - .05), H / 2, 0, .09, H, D, parts);
    // 背板
    addPart(unitPos, q, 0, H / 2, -D / 2 + .03, L, H, .05, parts);
    // 顶板
    addPart(unitPos, q, 0, H - .03, 0, L, .06, D, parts);
    // 底部踢脚
    addPart(unitPos, q, 0, .07, 0, L - .1, .14, D - .02, parts);
    // 前门框：左右立柱 + 上下横梁
    addPart(unitPos, q, -(L / 2 - .03), H / 2, D / 2 - .03, .05, H - .08, .05, parts);
    addPart(unitPos, q, (L / 2 - .03), H / 2, D / 2 - .03, .05, H - .08, .05, parts);
    addPart(unitPos, q, 0, H - .07, D / 2 - .03, L - .1, .05, .05, parts);
    addPart(unitPos, q, 0, .13, D / 2 - .03, L - .1, .05, .05, parts);
    // 前脸通风栅：底部进风、顶部排风
    for (let i = 0; i < 7; i++) {
      addPart(unitPos, q, 0, .24 + i * .05, D / 2 - .015, L - .36, .018, .026, parts);
    }
    for (let i = 0; i < 4; i++) {
      addPart(unitPos, q, 0, 2.47 + i * .06, D / 2 - .015, L - .36, .016, .026, parts);
    }
    // 门把手（右侧竖条）
    addPart(unitPos, q, L / 2 - .17, 1.42, D / 2 + .01, .028, .36, .028, parts);
    // 柜顶走线槽
    addPart(unitPos, q, 0, H + .055, 0, L - .2, .07, D + .02, parts);
    // 层板
    const levels = [.55, 1.15, 1.75, 2.35];
    levels.forEach(ly => addPart(unitPos, q, 0, ly, 0, L - .2, .05, D - .08, parts));

    // 服务器模块 + 状态指示灯
    levels.forEach(ly => {
      let x = -L / 2 + .24;
      while (x < L / 2 - .3) {
        const bw = .12 + rnd() * .13;
        const bh = .26 + rnd() * .14;
        const gap = rnd() > .85 ? .1 : .015;
        if (rnd() > .06) {
          const color = BOOK_PALETTE[(rnd() * BOOK_PALETTE.length) | 0];
          addPart(unitPos, q, x + bw / 2, ly + .035 + bh / 2, .04,
            bw, bh, D - .28, books);
          books[books.length - 1].color = color;
        }
        x += bw + gap;
      }

      // 每个模块前脸的 LED 点（青 / 琥珀，少量红色告警）
      for (let lx = -L / 2 + .5; lx < L / 2 - .42; lx += .62) {
        const t = rnd();
        const ledColor = t > .965 ? '#ff6f7d' : t > .86 ? '#f5b25c' : '#3fe6cc';
        addPart(unitPos, q, lx, ly + .1, D / 2 - .07, .075, .022, .022, leds);
        leds[leds.length - 1].color = ledColor;
      }
    });
  }

  const rows = [
    // 西翼 —— 豆包 / OpenAI / DeepSeek
    { wing: 'W', rowIdx: 0, axis: 'z', fixed: -37.5, span: 26 },
    { wing: 'W', rowIdx: 1, axis: 'z', fixed: -31.5, span: 26 },
    { wing: 'W', rowIdx: 2, axis: 'z', fixed: -25.5, span: 26 },
    // 东翼 —— Anthropic / Gemini / 通义
    { wing: 'E', rowIdx: 0, axis: 'z', fixed: 37.5, span: 26 },
    { wing: 'E', rowIdx: 1, axis: 'z', fixed: 31.5, span: 26 },
    { wing: 'E', rowIdx: 2, axis: 'z', fixed: 25.5, span: 26 },
    // 北翼 —— Kimi / 智谱 / MiniMax
    { wing: 'N', rowIdx: 0, axis: 'x', fixed: 28.5, span: 13 },
    { wing: 'N', rowIdx: 1, axis: 'x', fixed: 23.0, span: 13 },
    { wing: 'N', rowIdx: 2, axis: 'x', fixed: 17.5, span: 13 },
    // 南翼 —— 自建微调 / 私有化 / 企业 RAG
    { wing: 'S', rowIdx: 0, axis: 'x', fixed: -28.5, span: 13 },
    { wing: 'S', rowIdx: 1, axis: 'x', fixed: -23.0, span: 13 },
    { wing: 'S', rowIdx: 2, axis: 'x', fixed: -17.5, span: 13 }
  ];

  const slots = [];
  let unitCount = 0;
  for (let f = 0; f < CFG.FLOORS; f++) {
    const topY = CFG.BASE_Y + f * CFG.FLOOR_H;
    rows.forEach(row => {
      const unitLen = 4.2, gap = 1.6, pitch = unitLen + gap;
      const count = Math.floor((row.span * 2 + gap) / pitch);
      const total = count * pitch - gap;
      const start = -total / 2;
      for (let i = 0; i < count; i++) {
        const c = start + i * pitch + unitLen / 2;
        const pos = row.axis === 'z'
          ? new THREE.Vector3(row.fixed, topY, c)
          : new THREE.Vector3(c, topY, row.fixed);
        const rot = row.axis === 'z' ? Math.PI / 2 : 0;
        buildShelfUnit(pos, rot);
        slots.push({
          floor: f, wing: row.wing, rowIdx: row.rowIdx, unit: i, count,
          pos: { x: pos.x, y: pos.y, z: pos.z }, rot
        });
        unitCount++;
      }
    });
  }

  // 书架框架
  const frameInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), shelfMat, parts.length
  );
  {
    const d = new THREE.Object3D();
    parts.forEach((p, i) => {
      d.position.set(p.x, p.y, p.z);
      d.quaternion.set(p.qx, p.qy, p.qz, p.qw);
      d.scale.set(p.sx, p.sy, p.sz);
      d.updateMatrix();
      frameInst.setMatrixAt(i, d.matrix);
    });
    frameInst.instanceMatrix.needsUpdate = true;
    frameInst.castShadow = true;
    frameInst.receiveShadow = true;
    shelves.add(frameInst);
  }

  // 书
  const bookInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), bookMat, books.length
  );
  {
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    books.forEach((b, i) => {
      d.position.set(b.x, b.y, b.z);
      d.quaternion.set(b.qx, b.qy, b.qz, b.qw);
      d.scale.set(b.sx, b.sy, b.sz);
      d.updateMatrix();
      bookInst.setMatrixAt(i, d.matrix);
      c.setStyle(b.color);
      bookInst.setColorAt(i, c);
    });
    bookInst.instanceMatrix.needsUpdate = true;
    if (bookInst.instanceColor) bookInst.instanceColor.needsUpdate = true;
    shelves.add(bookInst);
  }

  // 服务器模块前脸的 LED 指示灯（实例化，开 bloom 后呈点状描边光）
  const ledInst = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1), ledMat, leds.length
  );
  {
    const d = new THREE.Object3D();
    const c = new THREE.Color();
    leds.forEach((l, i) => {
      d.position.set(l.x, l.y, l.z);
      d.quaternion.set(l.qx, l.qy, l.qz, l.qw);
      d.scale.set(l.sx, l.sy, l.sz);
      d.updateMatrix();
      ledInst.setMatrixAt(i, d.matrix);
      c.setStyle(l.color);
      ledInst.setColorAt(i, c);
    });
    ledInst.instanceMatrix.needsUpdate = true;
    if (ledInst.instanceColor) ledInst.instanceColor.needsUpdate = true;
    shelves.add(ledInst);
  }

  const louverMat = new THREE.MeshStandardMaterial({
    color: 0xd3e0e8, roughness: .55, metalness: .2,
    emissive: 0x14343c, emissiveIntensity: .18
  });
  materials.push(louverMat);

  /* ---------- 屋面百叶（半透遮阳，保留内部可读性） ---------- */
  {
    const bars = [];
    for (let z = -CFG.Z + 1.5; z <= CFG.Z - 1.5; z += 3.6) {
      bars.push([-30.5, roofY + .62, z, 23, .26, .2]);
      bars.push([30.5, roofY + .62, z, 23, .26, .2]);
    }
    for (let x = -CFG.AX + 1.5; x <= CFG.AX - 1.5; x += 3.6) {
      bars.push([x, roofY + .62, 22, .2, .26, 19]);
      bars.push([x, roofY + .62, -22, .2, .26, 19]);
    }
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), louverMat, bars.length);
    const d = new THREE.Object3D();
    bars.forEach(([x, y, z, w, h, dd], i) => {
      d.position.set(x, y, z);
      d.scale.set(w, h, dd);
      d.rotation.set(0, 0, 0);
      d.updateMatrix();
      inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = true;
    building.add(inst);
  }

  /* ---------- 中庭：采光天窗 + 阅读区 + 数字核心 ---------- */
  const roofGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(CFG.AX * 2, CFG.AZ * 2),
    glassRoof
  );
  roofGlass.rotation.x = -Math.PI / 2;
  roofGlass.position.y = roofY + .6;
  building.add(roofGlass);

  // 天窗分格
  {
    const bars = [];
    for (let x = -CFG.AX; x <= CFG.AX; x += 9.5) bars.push([x, roofY + .62, 0, .08, .1, CFG.AZ * 2]);
    for (let z = -CFG.AZ; z <= CFG.AZ; z += 8) bars.push([0, roofY + .62, z, CFG.AX * 2, .1, .08]);
    const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), metal, bars.length);
    const d = new THREE.Object3D();
    bars.forEach(([x, y, z, w, h, dd], i) => {
      d.position.set(x, y, z); d.scale.set(w, h, dd); d.rotation.set(0, 0, 0);
      d.updateMatrix(); inst.setMatrixAt(i, d.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    building.add(inst);
  }

  // 中庭地面阅读区
  const plate = new THREE.Mesh(
    new THREE.CylinderGeometry(11.5, 11.5, .34, 64),
    new THREE.MeshStandardMaterial({
      color: 0x1b2d36, roughness: .6, metalness: .3,
      emissive: 0x0f3b42, emissiveIntensity: .35
    })
  );
  plate.position.y = CFG.BASE_Y + .17;
  plate.receiveShadow = true;
  building.add(plate);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(11.2, .1, 8, 96),
    glow
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = CFG.BASE_Y + .38;
  building.add(ring);

  // 桌椅
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x8d7a63, roughness: .62, metalness: .1
  });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + .2;
    const r = 7.4;
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, .12, 1.15), woodMat);
    table.position.set(Math.cos(a) * r, CFG.BASE_Y + .78, Math.sin(a) * r);
    table.rotation.y = -a + Math.PI / 2;
    table.castShadow = true;
    building.add(table);

    const legGeo = new THREE.BoxGeometry(.08, .72, .08);
    [[-1.15, -.45], [1.15, -.45], [-1.15, .45], [1.15, .45]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, metal);
      leg.position.set(lx, -0.36, lz);
      table.add(leg);
    });

    for (const s of [-1.05, 1.05]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(.62, .06, .62), woodMat);
      chair.position.set(0, -.1, s * 1.15);
      chair.castShadow = true;
      table.add(chair);
      const back = new THREE.Mesh(new THREE.BoxGeometry(.62, .5, .06), woodMat);
      back.position.set(0, .22, s * 1.45);
      table.add(back);
    }
  }

  // 数字核心（全息体）
  const core = new THREE.Group();
  core.position.set(0, CFG.BASE_Y + 8.2, 0);
  core.scale.setScalar(0.74);

  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(3.4, 1),
    new THREE.MeshBasicMaterial({
      color: 0x2fe3cf, wireframe: true, transparent: true, opacity: .58
    })
  );
  core.add(shell);

  const inner = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 24, 18),
    new THREE.MeshBasicMaterial({
      color: 0x0d4b52, transparent: true, opacity: .55
    })
  );
  core.add(inner);

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 32, 24),
    new THREE.MeshBasicMaterial({
      color: 0x2fe3cf, transparent: true, opacity: .03,
      side: THREE.BackSide
    })
  );
  core.add(halo);

  const ringA = new THREE.Mesh(new THREE.TorusGeometry(5.6, .06, 6, 96), glow);
  ringA.rotation.x = Math.PI / 2.3;
  core.add(ringA);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(6.3, .04, 6, 96), glow);
  ringB.rotation.x = Math.PI / 1.7;
  ringB.rotation.y = .4;
  core.add(ringB);

  building.add(core);
  animated.push({
    obj: core,
    update(t) { core.rotation.y = t * .18; ringA.rotation.z = t * .35; ringB.rotation.z = -t * .22; }
  });

  /* ---------- IoT 设备点位 ---------- */
  const devGeo = new THREE.SphereGeometry(.24, 12, 10);
  const devMat = new THREE.MeshStandardMaterial({
    color: 0x0d2a2e, emissive: 0x2fe3cf, emissiveIntensity: 1.6, roughness: .4
  });
  const devRingGeo = new THREE.TorusGeometry(.72, .025, 6, 32);

  const deviceSpots = [];
  for (let f = 0; f < CFG.FLOORS; f++) {
    const y = CFG.BASE_Y + f * CFG.FLOOR_H + 2.4;
    [
      [-31, -18], [-31, 18], [31, -18], [31, 18],
      [0, 24], [0, -24]
    ].forEach(([x, z]) => deviceSpots.push([x, y, z, f]));
  }

  deviceSpots.forEach(([x, y, z, f], i) => {
    const node = new THREE.Group();
    node.position.set(x, y, z);

    const bulb = new THREE.Mesh(devGeo, devMat);
    node.add(bulb);

    const ringMesh = new THREE.Mesh(devRingGeo, glow);
    ringMesh.rotation.x = -Math.PI / 2;
    node.add(ringMesh);

    node.userData.meta = {
      id: `IoT-${String(i + 1).padStart(3, '0')}`,
      name: `网关监控节点 ${String(i + 1).padStart(2, '0')}`,
      code: `GW-NODE-${f + 1}F-${String(i + 1).padStart(3, '0')}`,
      disc: '网关',
      floor: `${f + 1}F`,
      area: '覆盖半径 12 m',
      status: '在线',
      mat: '吞吐 / 延迟 / 错误率 / 并发',
      time: '2026-11-30 14:22',
      type: 'device'
    };
    node.userData.phase = i * .7;
    devices.add(node);
    pickables.push(node);
    animated.push({
      obj: node,
      update(t) {
        const p = (t + node.userData.phase) % 2.4;
        ringMesh.scale.setScalar(.9 + p * .55);
        ringMesh.material = glow;
        ringMesh.material.emissiveIntensity = 1.1;
        bulb.scale.setScalar(1 + Math.sin(t * 2 + node.userData.phase) * .12);
      }
    });
  });

  /* ---------- 空间标注 ---------- */
  function makeLabel(text, sub) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 160;
    const g = c.getContext('2d');

    g.font = '600 52px "PingFang SC","Microsoft YaHei",sans-serif';
    const tw = g.measureText(text).width;
    const boxW = Math.min(480, tw + 90);
    const bx = (512 - boxW) / 2, by = 34;

    g.fillStyle = 'rgba(6,14,18,.82)';
    g.fillRect(bx, by, boxW, 84);
    g.strokeStyle = 'rgba(47,227,207,.55)';
    g.lineWidth = 2;
    g.strokeRect(bx, by, boxW, 84);
    g.fillStyle = 'rgba(47,227,207,.9)';
    g.fillRect(bx, by, 4, 84);

    g.fillStyle = '#e6f5f8';
    g.textAlign = 'center';
    g.fillText(text, 256, by + 54);

    g.fillStyle = 'rgba(120,170,185,.75)';
    g.font = '400 22px "Cascadia Mono",monospace';
    g.fillText(sub, 256, by + 104);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthWrite: false, depthTest: false
    }));
    spr.scale.set(9.6, 3, 1);
    spr.renderOrder = 20;
    return spr;
  }

  [
    ['1F 旗舰模型区', 'FLAGSHIP MODELS', -35, 3.9, 21],
    ['2F 通用模型区', 'GENERAL MODELS', 35, 9.2, -21],
    ['3F 轻量模型区', 'LITE MODELS', 0, 14.6, 29],
    ['AI 网关调度核心', 'GATEWAY CORE', 0, 12.6, 0]
  ].forEach(([t, s, x, y, z]) => {
    const sp = makeLabel(t, s);
    sp.position.set(x, y, z);
    labels.add(sp);
  });

  // 标注保持“屏幕尺寸恒定”，避免近景变成巨幅广告牌
  animated.push({
    obj: labels,
    update(t, cam) {
      if (!cam) return;
      labels.children.forEach(sp => {
        const d = cam.position.distanceTo(sp.position);
        const k = Math.min(3.4, Math.max(0.075, d / 150));
        sp.scale.set(9.6 * k, 3 * k, 1);
      });
    }
  });

  /* ---------- 拾取代理（翼区 / 中庭 / 天窗） ---------- */
  const proxyMat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, depthWrite: false, colorWrite: false
  });
  const zones = [
    { key: 'W', name: '西翼', x: -30.5, z: 0, w: 21, d: 62 },
    { key: 'E', name: '东翼', x: 30.5, z: 0, w: 21, d: 62 },
    { key: 'N', name: '北翼', x: 0, z: 22.5, w: 36, d: 17 },
    { key: 'S', name: '南翼', x: 0, z: -22.5, w: 36, d: 17 }
  ];

  for (let f = 0; f < CFG.FLOORS; f++) {
    const topY = CFG.BASE_Y + f * CFG.FLOOR_H;
    zones.forEach(zn => {
      const h = CFG.FLOOR_H - .3;
      const box = new THREE.Mesh(new THREE.BoxGeometry(zn.w, h, zn.d), proxyMat);
      box.position.set(zn.x, topY + h / 2 + .2, zn.z);
      box.userData.meta = {
        id: `${zn.key}-${f + 1}F`,
        name: `${f + 1}F ${zn.name}机柜区`,
        code: `RACK-${String(f + 1).padStart(2, '0')}-${zn.key}`,
        disc: '空间',
        floor: `${f + 1}F`,
        area: `${Math.round(zn.w * zn.d * 0.62).toLocaleString('en-US')} ㎡`,
        status: '运行中',
        mat: '机柜 / 液冷通道 / 玻璃幕墙',
        time: '2026-11-30 14:20',
        type: 'zone'
      };
      building.add(box);
    });
  }

  // 中庭
  const atriumProxy = new THREE.Mesh(
    new THREE.BoxGeometry(CFG.AX * 2, CFG.FLOORS * CFG.FLOOR_H - 1, CFG.AZ * 2),
    proxyMat
  );
  atriumProxy.position.y = CFG.BASE_Y + (CFG.FLOORS * CFG.FLOOR_H) / 2;
  atriumProxy.userData.meta = {
    id: 'ATRIUM-01', name: '调度中庭 · 网关核心', code: 'GW-CORE-001',
    disc: '空间', floor: '1F-3F', area: '1,320 ㎡', status: '运行中',
    mat: '液冷通道 / 光模块 / 全息沙盘', time: '2026-11-30 14:20', type: 'atrium'
  };
  building.add(atriumProxy);
  pickables.push(atriumProxy);

  return {
    building, shelves, devices, labels,
    animated, materials, pickables, slots, unitCount,
    meta: { floors: CFG.FLOORS, height: CFG.FLOORS * CFG.FLOOR_H }
  };
}


