# 2026-11-30 · 地面电路与线路点亮

## 本轮目标

1. 在机房地面加入电路/走线纹理，让数字孪生不只是一栋玻璃盒子。
2. 每个模型对应一条独立线路：模型在使用中时该线路保持点亮，待接入/无流量时保持暗态。

## 实现

新增 `assets/js/scene/circuits.js`，由 `viewer.js` 在模型层之后创建，登记为 `groups.circuits`，因此左栏「场景图层」可以直接开关。

### 几何

- **底图**：横向主干 `z = ±22 / ±13.5`、纵向主干 `x = ±30 / ±20`、中庭椭圆环线（`RX 12.6 / RZ 8.6`），铺在场地基准面 `y = 0.105`。
- **每个模型一条树状支路**：
  - 机柜脚点 → 向走廊偏移 2.4m 的汇流线；
  - 汇流线覆盖整排机柜长度；
  - 从汇流线中点接一条主干到中庭环线。
- **接点**：234 个机柜各放一个 0.9m 方形接点，用 `InstancedMesh` 一次画完，和线路同步变色。
- 所有折线用自定义 `ribbonGeometry()` 合并成**每个模型一张 BufferGeometry**（36 个 draw call），接点 1 个 draw call，底图 1 个 draw call。

### 状态口径

```js
isActive = connected && (tokensToday > 0 || rpm > 0)
```

- 使用中：线路为强调色 `#35e2c8`，透明度约 0.3，叠加轻微正弦呼吸；悬停该模型时提到 0.95。
- 待接入 / 零流量：`#1b4048`，透明度 0.08，保持暗线。
- `dashboard.refresh()` 每次聚合后调用 `circuits.sync(list)`；接入新模型后线路立即点亮，不需要刷新页面。
- `viewer._hoverModel()` 把命中的模型 id 传给 `circuits.setFocus()`，移出后恢复。

### 渲染位置的一个坑

最初把电路放在每层楼板顶面（`rowInfo.y + 0.06`），结果完全看不见。排查后确认不是坐标错误，而是：

- 楼板 `concrete` 与地面铺装是 `transparent` 材质但 `depthWrite: true`，先写入深度，后画的线路被深度测试挡掉；
- 楼层本身就是半透明“剖面”效果，上层楼板会遮住下层地面。

处理：

1. `library.js` 的楼板与楼层铺装改为 `depthWrite: false`，透明面不再写入深度，视觉上更干净，也不会挡住内部线路。
2. 线路统一铺在**场地基准面**（广场铺装之上），用 `depthTest: false` 作为“数字孪生电路叠加层”，从鸟瞰视角能透过楼板看到线路；近景则像地面蚀刻电路。
3. 底面三角形绕序问题也修了一轮：带状几何默认单面，早期从上方看不见；材质加 `side: THREE.DoubleSide` 后正常。

## 验证

headless Edge 实测：

- `entries = 36`，`padMesh.count = 234`，`active = 28`，暗线 `8`（与 28 已接入 / 8 待接入一致）。
- 场景图层新增「地面电路」，关闭后 `groups.circuits.visible === false`。
- `setFocus('doubao-seed-1-6')` 后该模型材质透明度到 `0.95`。
- 近景截图可见主干网格、机柜接点、汇流线与主干；悬停时单条线路明显提亮。
- `pageerror` 与 `console.error` 为空。
- 性能：近景 Draw Call 约 879–883（新增约 38），三角面 43.3 万，SwiftShader 下 80–130 FPS。

## 改动文件

- 新增 `assets/js/scene/circuits.js`
- `assets/js/viewer.js`：导入并创建 `circuits`，动画帧调用 `circuits.update(time)`，悬停时 `setFocus`
- `assets/js/ui/dashboard.js`：刷新时 `circuits.sync(list)`
- `assets/js/library.js`：楼板 / 楼层铺装 `depthWrite: false`
- `index.html`：场景图层新增「地面电路」开关
- `README.md`、`docs/PROJECT-STRUCTURE.md`：补充电路模块、状态口径与调试入口

## 已知边界

- 线路是示意拓扑，按机柜排中心生成，不是真实综合布线；接真实拓扑时替换 `modelPaths()` 的取点即可。
- 悬停高亮只对“使用中”的线路生效，待接入模型保持暗线，避免误导为已运行。
- 电路是叠加层，会透过幕墙和楼板显示；如果后续做严格物理剖切，需要把 `depthTest` 改回 `true` 并按楼层单独建面。
