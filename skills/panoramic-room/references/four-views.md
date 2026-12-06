# 四向输入与画质检查

## 判断四张图能否对齐

1. 把正面、右侧、背面、左侧放进同一个方位表，每张记录偏航、俯仰、相机视场和共有物件。理想输入来自同一站位，相机只转方向，邻图之间有可用的重叠区域。例如每 90° 一张、水平视场约 105° 时，几何上有约 15° 的重叠。
2. 首先对齐墙角、门框和窗框，再检查床单、椅子、灯和篮球是否出现在同一射线上。不同机位造成的视差、独立重绘造成的物件位置变化及光照变化，可能让单一透视变换无法对齐全部区域。
3. 四张只能近似对齐时，先用固定方向间的短过渡验证交互。如果用户要求自然连续且重叠区穿过床、柜门或百叶窗，按确认后的布局画一张连续全景或从同一场景和站位重新渲染。避免用加宽叠淡掩盖双影，避免把独立图像的边缘像素拉长来补低头时露出的地板。
4. 仅在相邻画面真实对准、共有物件的位置和色温一致时，才使用重叠区配准来出连续全景。先把各图重投影到同一球面坐标再拼。循环处的小色差可在一段空墙上局部校正，不宜穿过实物轮廓。

## 从参考图做全景

先确定俯视布局和固定站位。需要美术稿时，可先用简单几何做一张展开的投影参考，再基于它在同一张图里画完整的家具和光影。保留原参考图的画风与身份特征，统一整圈光源、颜色和地面。确认成品是否确实覆盖完整水平 360°，并从产出依据读取垂直覆盖范围与水平起始角。

- 水平每屏角度为实际取景视场时，可用「全景宽度 × 视场角 ÷ 360」估算每屏拿到的源像素。例：4096 像素的全景在 90° 视角里只提供约 1024 个横向源像素。高分屏、裁切、偏航和俯仰会改变采样密度。
- 清晰度优先检查原生素材细节、浏览器画布缓冲区与实际显示尺寸，再考虑超分。用同一角度与尺寸对照，避免把放大本身当成恢复了细节。在大画布下，放宽房间尺度、把视点离家具拉远也会改善取景，但这是构图变更。
- 纵向截取的等距圆柱全景仍可水平完整绕回。例如 360° × 120° 常见于 3:1 源图。采用这类图片时，将纵向视场与最大俯仰一起限制在覆盖范围内，留出余量。先用平视和最低角度确认底部素材充足，不让渲染器反复取最后一行像素。

## 使用附带的 Three.js 渲染器

将两个 TypeScript 文件放进已有项目。容器需有明确的宽高，canvas 用 CSS 铺满该容器。代码使用 WebGL2。遇到返回空值或上下文中断，页面可显示预先选好的静态画面。

```ts
import { mountPanorama } from './panorama'
import { projectPanoramaSpot } from './panorama-math'

const layout = { startYaw: -90, verticalSpan: 120, maxPitch: 7, wrapFeather: 0.024 }
const viewer = await mountPanorama(container, imageUrl, layout, setCanvasAvailable)
viewer?.draw(yaw, pitch)

const aspect = container.clientWidth / container.clientHeight
const screen = projectPanoramaSpot(30.4, 56.2, yaw, pitch, aspect, layout)
// screen is { left, top } in container percentages, or null if outside the viewport.
// Use coordinates measured from the actual image, in percentages from its top left.
```

用户拖动期间更新角度，容器尺寸变化时同步重新计算热点坐标。离开页面时调用 `viewer.dispose()`。只在展开图的左右边缘确实处于同一片低纹理区域、但光色略有差别时，才开启 `wrapFeather`。位置和摄影视场要匹配当前用户的素材。
