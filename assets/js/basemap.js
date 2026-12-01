import * as THREE from 'three';

/**
 * WebGIS 场地底图：程序化生成一张“影像底图”纹理
 *  - 路网 / 街区 / 水系 / 绿地 / 场地红线 / 瓦片接缝
 *  - 所有元素都在 1024² 画布上绘制，实时投影到 520×520 的地面
 */
export function buildBasemap() {
  const group = new THREE.Group();
  group.name = 'basemap';

  const SIZE = 1024;
  const SPAN = 520;                      // 世界单位：1 单位 ≈ 1 m
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d');

  // —— 确定性随机 ——
  let seed = 20261130;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  // 1. 底色
  const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE);
  bg.addColorStop(0, '#16242f');
  bg.addColorStop(.5, '#182833');
  bg.addColorStop(1, '#14232e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SIZE, SIZE);

  // 2. 街区色块
  const roadGap = 118;
  for (let gx = 0; gx < SIZE; gx += roadGap) {
    for (let gy = 0; gy < SIZE; gy += roadGap) {
      if (rnd() < .18) continue;
      const pad = 14 + rnd() * 8;
      ctx.fillStyle = rnd() > .82 ? '#21343f' : '#1b2c37';
      ctx.fillRect(gx + pad, gy + pad, roadGap - pad * 2, roadGap - pad * 2);
    }
  }

  // 3. 水系（左下斜向河道）
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-40, 860);
  ctx.bezierCurveTo(250, 760, 420, 900, 700, 830);
  ctx.bezierCurveTo(880, 790, 980, 860, 1070, 830);
  ctx.lineTo(1070, 1080);
  ctx.lineTo(-40, 1080);
  ctx.closePath();
  const water = ctx.createLinearGradient(0, 780, 0, 1070);
  water.addColorStop(0, '#15505c');
  water.addColorStop(1, '#0d3541');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,170,190,.22)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 4. 绿地
  const greens = [
    [90, 120, 190, 150], [700, 250, 210, 180],
    [560, 640, 170, 130], [180, 640, 150, 120]
  ];
  greens.forEach(([x, y, w, h]) => {
    ctx.fillStyle = '#123026';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(60,140,110,.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y, w, h);
  });

  // 5. 路网
  ctx.lineCap = 'round';
  for (let x = 0; x <= SIZE; x += roadGap) {
    ctx.strokeStyle = '#304a56';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SIZE); ctx.stroke();

    ctx.strokeStyle = 'rgba(80,150,175,.14)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([16, 22]);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, SIZE); ctx.stroke();
    ctx.setLineDash([]);
  }
  for (let y = 0; y <= SIZE; y += roadGap) {
    ctx.strokeStyle = '#304a56';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke();

    ctx.strokeStyle = 'rgba(80,150,175,.14)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([16, 22]);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(SIZE, y); ctx.stroke();
    ctx.setLineDash([]);
  }

  // 6. 园区红线：222×170 米
  const cx = SIZE / 2, cy = SIZE / 2;
  const pxPerUnit = SIZE / SPAN;
  const halfX = 111 * pxPerUnit, halfY = 85 * pxPerUnit;

  ctx.fillStyle = 'rgba(47,227,207,.035)';
  ctx.fillRect(cx - halfX, cy - halfY, halfX * 2, halfY * 2);

  ctx.strokeStyle = 'rgba(47,227,207,.5)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(cx - halfX, cy - halfY, halfX * 2, halfY * 2);
  ctx.setLineDash([]);

  // 场地内部铺装纹理
  ctx.strokeStyle = 'rgba(126,186,206,.07)';
  ctx.lineWidth = 1;
  for (let i = -halfX; i <= halfX; i += 26) {
    ctx.beginPath(); ctx.moveTo(cx + i, cy - halfY); ctx.lineTo(cx + i, cy + halfY); ctx.stroke();
  }
  for (let i = -halfY; i <= halfY; i += 26) {
    ctx.beginPath(); ctx.moveTo(cx - halfX, cy + i); ctx.lineTo(cx + halfX, cy + i); ctx.stroke();
  }

  // 7. 瓦片接缝（模拟 WebGIS 切片）
  ctx.strokeStyle = 'rgba(126,186,206,.055)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= SIZE; i += 256) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, SIZE); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(SIZE, i); ctx.stroke();
  }

  // 8. 文字标注
  ctx.fillStyle = 'rgba(140,170,185,.42)';
  ctx.font = '11px "PingFang SC","Microsoft YaHei",sans-serif';
  const labels = [
    ['滨江路', 300, 690], ['文华路', 690, 360], ['中央绿地', 780, 330],
    ['嘉陵江', 420, 960], ['轨道 6 号线', 60, 540], ['滨江图书馆', 512, 512]
  ];
  labels.forEach(([t, x, y]) => ctx.fillText(t, x, y));
  ctx.fillStyle = 'rgba(47,227,207,.5)';
  ctx.font = '10px "PingFang SC",sans-serif';
  ctx.fillText('SITE', cx - halfX + 6, cy - halfY - 7);

  // —— 纹理与地面 ——
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(SPAN, SPAN),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: .94,
      metalness: .04,
      color: 0xffffff
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.06;
  ground.receiveShadow = true;
  group.add(ground);

  // 场地铺装（扩为园区尺度，比底图略亮一层，形成“数字底座”）
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(224, .16, 172),
    new THREE.MeshStandardMaterial({
      color: 0x152b36, roughness: .78, metalness: .25,
      emissive: 0x0d3a42, emissiveIntensity: .27
    })
  );
  plaza.position.y = -0.02;
  plaza.receiveShadow = true;
  group.add(plaza);

  // 测绘网格
  const grid = new THREE.GridHelper(224, 44, 0x2fe3cf, 0x1d3a44);
  grid.position.y = 0.075;
  grid.material.transparent = true;
  grid.material.opacity = .22;
  group.add(grid);

  // 红线立体光带
  const redline = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({
    color: 0x14343a, emissive: 0x2fe3cf, emissiveIntensity: .5,
    roughness: .6, metalness: .2, transparent: true, opacity: .75
  });
  const edgeW = .28;
  
  const north = new THREE.Mesh(new THREE.BoxGeometry(222, .12, edgeW), redMat);
  north.position.set(0, .12, -85); redline.add(north);
  const south = north.clone(); south.position.z = 85; redline.add(south);
  const east = new THREE.Mesh(new THREE.BoxGeometry(edgeW, .12, 170), redMat);
  east.position.set(111, .12, 0); redline.add(east);
  const west = east.clone(); west.position.x = -111; redline.add(west);

  [[-111, -85], [111, -85], [-111, 85], [111, 85]].forEach(([x, z]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, 1.6, 8), redMat);
    post.position.set(x, .8, z);
    redline.add(post);
  });
  group.add(redline);

  return { group, ground, plaza };
}


