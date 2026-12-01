import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildLibrary } from './library.js';
import { buildBasemap } from './basemap.js';
import { createCityContext } from './scene/cityContext.js';
import { createDataCampus } from './scene/dataCampus.js';
import { createModels } from './scene/modelLayer.js';
import { createCircuitLayer } from './scene/circuits.js';
import { createDataFlow } from './scene/dataFlow.js';
import { createCoreLayer } from './scene/coreLayer.js';

/* WebGIS 锚点（重庆 · 滨江片区） */
const ORIGIN = { lon: 106.5516, lat: 29.5630, alt: 268.0 };
const DEG_PER_M_LON = 1 / (111320 * Math.cos(ORIGIN.lat * Math.PI / 180));
const DEG_PER_M_LAT = 1 / 110540;

const PRESETS = {
  persp: { pos: [120, 100, 260], target: [0, 6, 20] },
  campus: { pos: [0, 118, 320], target: [0, 6, 40] },
  top: { pos: [0, 210, 36], target: [0, 0, 0] },
  section: { pos: [0, 16, 132], target: [0, 8, 0] },
  atrium: { pos: [17, 5.5, 10], target: [-2, 8, -3] }
};

export class Viewer {
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;

    this.hour = 14;
    this.selected = null;
    this.frame = 0;
    this.stats = { fps: 0, tri: 0, dc: 0 };

    /* ---------- 基础三件套 ---------- */
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x0b1a23, 0.0030);
    this.scene.background = new THREE.Color(0x0e202b);

    this.camera = new THREE.PerspectiveCamera(
      42, container.clientWidth / container.clientHeight, 0.1, 1600
    );
    this.camera.position.set(...PRESETS.persp.pos);

    this.renderer = new THREE.WebGLRenderer({
      canvas: document.getElementById('scene'),
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.info.autoReset = false;

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...PRESETS.persp.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.rotateSpeed = 0.55;
    this.controls.zoomSpeed = 0.8;
    this.controls.minDistance = 10;
    this.controls.maxDistance = 420;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.update();

    this._buildEnvironment();

    /* ---------- 灯光 ---------- */
    this.hemi = new THREE.HemisphereLight(0xbfeaf4, 0x163039, 0.95);
    this.scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0x334d5a, 0.85);
    this.scene.add(this.ambient);

    this.key = new THREE.DirectionalLight(0xe2f2ff, 2.2);
    this.key.position.set(90, 130, 70);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.camera.left = -140;
    this.key.shadow.camera.right = 140;
    this.key.shadow.camera.top = 140;
    this.key.shadow.camera.bottom = -140;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 480;
    this.key.shadow.bias = -0.0006;
    this.scene.add(this.key);
    this.scene.add(this.key.target);

    this.atriumLight = new THREE.PointLight(0x2fe3cf, 160, 90, 2);
    this.atriumLight.position.set(0, 9, 0);
    this.scene.add(this.atriumLight);

    this.rimLight = new THREE.PointLight(0x31c6ff, 90, 120, 2);
    this.rimLight.position.set(-60, 22, 60);
    this.scene.add(this.rimLight);

    /* ---------- 场景内容 ---------- */
    const base = buildBasemap();
    this.basemapGroup = base.group;
    this.scene.add(this.basemapGroup);

    /* 园区/城市环境：街区、绿化、水系、停车与配套 */
    this.cityContext = createCityContext();
    this.scene.add(this.cityContext.group);

    /* 数据枢纽：数据中心 / 算力中心 / 随机卡车与无人机 */
    this.dataCampus = createDataCampus();
    this.scene.add(this.dataCampus.group);

    const lib = buildLibrary();
    this.library = lib;
    this.groups = {
      basemap: base.group,
      context: this.cityContext.group,
      logistics: this.dataCampus.group,
      building: lib.building,
      shelves: lib.shelves,
      devices: lib.devices,
      labels: lib.labels
    };
    this.scene.add(lib.building, lib.shelves, lib.devices, lib.labels);

    /* 模型层：每个模型 = 一排货架 + 顶部状态灯带 */
    this.modelsLayer = createModels(lib.slots);
    this.groups.models = this.modelsLayer.group;
    this.scene.add(this.modelsLayer.group);
    this.library.pickables.push(...this.modelsLayer.picks);
    if (this.dataCampus?.picks) this.library.pickables.push(...this.dataCampus.picks);

    /* 地面电路：模型使用中时对应支路点亮 */
    this.circuits = createCircuitLayer(this.modelsLayer.models);
    this.groups.circuits = this.circuits.group;
    this.scene.add(this.circuits.group);

    /* 数据流粒子：沿使用中模型的干线往返 */
    this.flow = createDataFlow(this.circuits, this.modelsLayer.models);
    this.groups.flow = this.flow.group;
    this.scene.add(this.flow.group);

    /* 数字核心增强层：外圈芯片、刻度环、光柱与波纹 */
    this.coreLayer = createCoreLayer(this.modelsLayer.models);
    this.groups.core = this.coreLayer.group;
    this.scene.add(this.coreLayer.group);

    /* ---------- 选中高亮 ---------- */
    this.boxHelper = new THREE.Box3Helper(new THREE.Box3(), 0x2fe3cf);
    this.boxHelper.visible = false;
    this.boxHelper.material.depthTest = false;
    this.boxHelper.material.transparent = true;
    this.boxHelper.material.opacity = 0.9;
    this.boxHelper.renderOrder = 30;
    this.scene.add(this.boxHelper);

    this.selFill = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({
        color: 0x2fe3cf, transparent: true, opacity: .07,
        depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    );
    this.selFill.visible = false;
    this.selFill.renderOrder = 25;
    this.scene.add(this.selFill);

    /* ---------- 剖面 ---------- */
    this.clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    this.clipEnabled = false;
    this.clipRatio = 0.48;

    /* ---------- 后处理 ---------- */
    const size = new THREE.Vector2(container.clientWidth, container.clientHeight);
    this.composer = new EffectComposer(this.renderer);
    this.composer.setSize(size.x, size.y);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(size, 0.58, 0.85, 0.68);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    /* ---------- 交互 ---------- */
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._downXY = null;

    this._bindEvents();
    this.setHour(14);
    this.resize();
    this._loop();
  }

  /* ================= 环境贴图 ================= */
  _buildEnvironment() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#16323d');
    grad.addColorStop(.45, '#0a1a22');
    grad.addColorStop(.55, '#08131a');
    grad.addColorStop(1, '#050c11');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(47,227,207,.10)';
    g.fillRect(150, 96, 210, 48);

    const tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    this.scene.environment = pmrem.fromEquirectangular(tex).texture;
    this.scene.environmentIntensity = 0.8;
    tex.dispose();
    pmrem.dispose();
  }

  /* ================= 事件 ================= */
  _bindEvents() {
    const el = this.renderer.domElement;

    el.addEventListener('pointerdown', e => {
      this._downXY = [e.clientX, e.clientY];
    });

    el.addEventListener('pointerup', e => {
      if (!this._downXY) return;
      const dx = e.clientX - this._downXY[0];
      const dy = e.clientY - this._downXY[1];
      this._downXY = null;
      if (Math.hypot(dx, dy) > 5) return;    // 拖拽旋转不算点选
      this._pick(e);
    });

    el.addEventListener('pointermove', e => {
      const rect = el.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this._hoverCoord(e, rect);
      this._hoverModel(e, rect);
    });

    // 双击机柜：选中并飞近
    el.addEventListener('dblclick', e => {
      this._pick(e);
      const meta = this.selected?.userData?.meta;
      if (meta && meta.type === 'model') this.focusSelected();
    });

    // 小地图点击跳转
    const map = document.getElementById('minimap');
    if (map) {
      map.style.cursor = 'crosshair';
      map.title = '点击跳转到对应区域';
      map.addEventListener('click', e => this._jumpFromMinimap(e));
    }

    window.addEventListener('resize', () => this.resize());
  }

  _pick(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // 模型优先：即使被楼板遮挡，也能选中“看起来在这里”的货架
    const modelHits = this.raycaster.intersectObjects(this.modelsLayer.picks, false);
    if (modelHits.length && this.groups.models.visible) {
      let obj = modelHits[0].object;
      while (obj && !obj.userData.meta) obj = obj.parent;
      if (obj) return this.select(obj);
    }

    const hits = this.raycaster.intersectObjects(this.library.pickables, true);

    if (!hits.length) {
      this.select(null);
      return;
    }
    // 向上找到带 meta 的节点
    let obj = hits[0].object;
    while (obj && !obj.userData.meta) obj = obj.parent;
    this.select(obj || null);
  }

  _hoverCoord(e, rect) {
    if (this.frame % 3 !== 0) return;
    const p = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(p, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.opts.onCoord && this.opts.onCoord({
        lon: ORIGIN.lon + hit.x * DEG_PER_M_LON,
        lat: ORIGIN.lat - hit.z * DEG_PER_M_LAT,
        alt: ORIGIN.alt
      });
    }
  }

  /* 悬停模型：弹出轻量信息卡 */
  _hoverModel(e, rect) {
    const now = performance.now();
    if (this._hoverAt && now - this._hoverAt < 32) return;
    this._hoverAt = now;
    const p = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(p, this.camera);
    const hits = this.raycaster.intersectObjects(this.modelsLayer.picks, false);
    let meta = null;
    if (hits.length) {
      // 多条机柜排在同一视线方向时会同时命中代理：取“灯带投影离鼠标最近”的模型，
      // 保证悬停到哪一排就显示哪一排的参数。
      let bestD = Infinity;
      const v = new THREE.Vector3();
      const seen = new Set();
      hits.slice(0, 24).forEach(h => {
        let o = h.object;
        while (o && !o.userData.meta) o = o.parent;
        const m = o && o.userData.meta;
        if (!m || seen.has(m) || !m.bands || !m.bands.length) return;
        seen.add(m);
        m.bands[0].getWorldPosition(v).project(this.camera);
        const px = (v.x + 1) / 2 * rect.width + rect.left;
        const py = (1 - v.y) / 2 * rect.height + rect.top;
        const d = Math.hypot(px - e.clientX, py - e.clientY);
        if (d < bestD) { bestD = d; meta = m; }
      });
    }
    this.hoverMeta = meta;
    this.circuits?.setFocus(meta ? meta.id : null);
    this.flow?.setFocus(meta ? meta.id : null);
    this.opts.onHover && this.opts.onHover(meta, e.clientX, e.clientY);
  }

  /* ================= 对外能力 ================= */
  select(obj) {
    this.selected = obj;

    if (!obj) {
      this.boxHelper.visible = false;
      this.selFill.visible = false;
      this.opts.onSelect && this.opts.onSelect(null);
      return;
    }

    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) {
      this.boxHelper.visible = false;
      this.selFill.visible = false;
    } else {
      const pad = 0.35;
      box.expandByScalar(pad);
      this.boxHelper.box.copy(box);
      this.boxHelper.visible = true;

      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      this.selFill.position.copy(center);
      this.selFill.scale.set(size.x, size.y, size.z);
      this.selFill.visible = true;
    }

    this.opts.onSelect && this.opts.onSelect(obj.userData.meta || null, obj);
  }

  focusSelected() {
    if (!this.selected) return;
    const box = new THREE.Box3().setFromObject(this.selected);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const dist = Math.max(radius * 2.4, 26);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    const pos = center.clone().add(dir.multiplyScalar(dist)).setY(Math.max(center.y + dist * 0.55, 12));
    this._tweenTo(pos, center.clone().setY(center.y * 0.9));
  }

  _tweenTo(pos, target, dur = 1.25) {
    this.tween = {
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...pos),
      fromTarget: this.controls.target.clone(),
      toTarget: new THREE.Vector3(...target),
      t: 0, dur
    };
    this.controls.enabled = false;
  }

  setPreset(name) {
    const p = PRESETS[name];
    if (!p) return;
    this._tweenTo(p.pos, p.target, 1.4);
    this.preset = name;
  }

  setHour(h) {
    this.hour = h;
    const t = (h - 12) / 6;                      // -1(06:00) ~ 0(12:00) ~ 1(18:00)
    const el = Math.cos(t * Math.PI / 2);         // 太阳高度因子
    const day = Math.max(0, Math.min(1, (el - 0.04) / 0.9));

    this.key.position.set(
      Math.sin(t * Math.PI / 2) * 150,
      Math.max(el, 0.02) * 150 + 8,
      64
    );
    this.key.intensity = 0.28 + day * 2.0;
    this.hemi.intensity = 0.34 + day * 0.7;
    this.ambient.intensity = 0.42 + day * 0.4;

    const warm = new THREE.Color(0xffb173);
    const cool = new THREE.Color(0xe2f2ff);
    this.key.color.copy(warm).lerp(cool, Math.min(1, Math.max(0, (el - 0.05) * 2.2)));

    const nightBg = new THREE.Color(0x0a1923);
    const dayBg = new THREE.Color(0x102c38);
    const bg = nightBg.clone().lerp(dayBg, day);
    this.scene.background.copy(bg);
    this.scene.fog.color.copy(bg);

    this.renderer.toneMappingExposure = 0.98 + day * 0.22;
    this.opts.onHour && this.opts.onHour(h);
  }

  setLayer(name, visible) {
    const g = this.groups[name];
    if (g) g.visible = visible;
  }

  setClip(enabled, ratio) {
    this.clipEnabled = enabled;
    this.clipRatio = ratio;
    if (enabled) {
      const x = -42 + ratio * 84;
      this.clipPlane.constant = x;
      this.library.materials.forEach(m => {
        m.clippingPlanes = [this.clipPlane];
        m.needsUpdate = true;
      });
    } else {
      this.library.materials.forEach(m => {
        m.clippingPlanes = [];
        m.needsUpdate = true;
      });
    }
  }

  setWireframe(on) {
    this.library.materials.forEach(m => {
      if ('wireframe' in m) {
        m.wireframe = on;
        m.needsUpdate = true;
      }
    });
  }

  screenshot() {
    this.composer.render();
    return this.renderer.domElement.toDataURL('image/png');
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloom.setSize(w, h);
  }

  /* ================= 主循环 ================= */
  _loop() {
    const clock = new THREE.Clock();
    let acc = 0, frames = 0;

    const tick = () => {
      this.frame++;
      requestAnimationFrame(tick);

      const dt = Math.min(clock.getDelta(), 0.05);
      const time = clock.elapsedTime;

      if (this.tween) {
        const tw = this.tween;
        tw.t += dt;
        const k = Math.min(1, tw.t / tw.dur);
        const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        this.camera.position.lerpVectors(tw.fromPos, tw.toPos, e);
        this.controls.target.lerpVectors(tw.fromTarget, tw.toTarget, e);
        this.camera.lookAt(this.controls.target);
        if (k >= 1) {
          this.tween = null;
          this.controls.enabled = true;
          this.controls.update();
        }
      } else {
        this.controls.update();
      }

      this.library.animated.forEach(a => a.update(time, this.camera));
      this.cityContext?.update(time, dt);
      this.dataCampus?.update(time, dt);
      this.modelsLayer.update(time);
      this.circuits?.update(time);
      this.flow?.update(time, dt);
      this.coreLayer?.update(time);

      this.renderer.info.reset();
      this.composer.render();

      // 性能统计
      acc += dt; frames++;
      if (acc >= 0.5) {
        this.stats.fps = Math.round(frames / acc);
        this.stats.tri = this.renderer.info.render.triangles;
        this.stats.dc = this.renderer.info.render.calls;
        this.opts.onStats && this.opts.onStats(this.stats);
        acc = 0; frames = 0;
      }

      if (this.frame % 2 === 0) this._drawMinimap();
    };
    tick();
  }

  /* ================= 小地图 ================= */
  _jumpFromMinimap(e) {
    const cvs = document.getElementById('minimap');
    if (!cvs) return;
    const rect = cvs.getBoundingClientRect();
    const W = cvs.width, H = cvs.height;
    const scale = W / 340;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;

    const x = Math.max(-150, Math.min(150, (px - W / 2) / scale));
    const z = Math.max(-120, Math.min(120, (py - H / 2) / scale));
    const target = new THREE.Vector3(x, Math.max(1.2, this.controls.target.y), z);
    const offset = this.camera.position.clone().sub(this.controls.target);
    this._tweenTo(target.clone().add(offset), target, 0.9);
  }

  _drawMinimap() {
    const cvs = document.getElementById('minimap');
    if (!cvs) return;
    const g = cvs.getContext('2d');
    const W = cvs.width, H = cvs.height;
    const scale = W / 340;
    const cx = W / 2, cy = H / 2;

    g.clearRect(0, 0, W, H);
    g.fillStyle = '#060f14';
    g.fillRect(0, 0, W, H);

    // 路网
    g.strokeStyle = 'rgba(70,120,140,.18)';
    g.lineWidth = 6;
    for (let i = -2; i <= 2; i++) {
      g.beginPath(); g.moveTo(cx + i * 60 * scale * .8, 0); g.lineTo(cx + i * 60 * scale * .8, H); g.stroke();
      g.beginPath(); g.moveTo(0, cy + i * 60 * scale * .8); g.lineTo(W, cy + i * 60 * scale * .8); g.stroke();
    }

    // 园区边界
    g.strokeStyle = 'rgba(47,227,207,.16)';
    g.setLineDash([]);
    g.lineWidth = 1;
    g.strokeRect(cx - 110 * scale, cy - 85 * scale, 220 * scale, 170 * scale);

    // 场地
    g.strokeStyle = 'rgba(47,227,207,.28)';
    g.setLineDash([5, 4]);
    g.lineWidth = 1.2;
    g.strokeRect(cx - 102 * scale, cy - 72 * scale, 204 * scale, 144 * scale);
    g.setLineDash([]);

    // 建筑（环形体量）
    g.fillStyle = 'rgba(47,227,207,.12)';
    g.strokeStyle = 'rgba(47,227,207,.7)';
    g.lineWidth = 1.4;
    g.fillRect(cx - 42 * scale, cy - 32 * scale, 84 * scale, 64 * scale);
    g.strokeRect(cx - 42 * scale, cy - 32 * scale, 84 * scale, 64 * scale);
    g.fillStyle = '#060f14';
    g.fillRect(cx - 19 * scale, cy - 12 * scale, 38 * scale, 24 * scale);
    g.strokeRect(cx - 19 * scale, cy - 12 * scale, 38 * scale, 24 * scale);

    // 相机位置与视锥（超界时贴边显示）
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    const rawX = cx + this.camera.position.x * scale;
    const rawY = cy + this.camera.position.z * scale;
    const px = clamp(rawX, 16, W - 16);
    const py = clamp(rawY, 16, H - 16);
    const ang = Math.atan2(
      this.controls.target.z - this.camera.position.z,
      this.controls.target.x - this.camera.position.x
    );
    const fov = Math.PI / 5;
    g.beginPath();
    g.moveTo(px, py);
    g.arc(px, py, 34, ang - fov, ang + fov);
    g.closePath();
    const grad = g.createRadialGradient(px, py, 2, px, py, 34);
    grad.addColorStop(0, 'rgba(49,198,255,.34)');
    grad.addColorStop(1, 'rgba(49,198,255,0)');
    g.fillStyle = grad;
    g.fill();

    g.beginPath();
    g.arc(px, py, 4, 0, Math.PI * 2);
    g.fillStyle = '#31c6ff';
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.7)';
    g.lineWidth = 1;
    g.stroke();
  }
}


