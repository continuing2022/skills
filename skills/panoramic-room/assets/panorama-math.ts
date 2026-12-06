const radiansPerDegree = Math.PI / 180

export interface PanoramaLayout {
  startYaw: number
  verticalSpan: number
  maxPitch: number
  wrapFeather?: number
}

export const defaultPanoramaLayout: PanoramaLayout = {
  startYaw: -180,
  verticalSpan: 180,
  maxPitch: 8,
}

export function roomFieldOfView(aspect: number, layout: PanoramaLayout) {
  // Leave room for the largest allowed tilt, even on a tall phone.
  const safeAngle = Math.min(60, layout.verticalSpan / 2 - layout.maxPitch - 1)
  const halfHeight = Math.min(Math.tan(safeAngle * radiansPerDegree), 1.2, 1.75 / aspect, Math.max(0.66, 0.52 / aspect))
  return { halfWidth: halfHeight * aspect, halfHeight }
}

export function clampPitch(degrees: number, layout: PanoramaLayout = defaultPanoramaLayout) {
  return Math.max(-layout.maxPitch, Math.min(layout.maxPitch, degrees))
}

export function wrapAngle(degrees: number) {
  return ((degrees % 360) + 360) % 360
}

export function turnDistance(from: number, to: number) {
  return wrapAngle(to - from + 180) - 180
}

export function projectPanoramaSpot(
  x: number, y: number, yaw: number, pitch: number, aspect: number,
  layout: PanoramaLayout = defaultPanoramaLayout,
) {
  const angle = (layout.startYaw + x * 3.6 - yaw) * radiansPerDegree
  const elevation = (0.5 - y / 100) * layout.verticalSpan * radiansPerDegree
  const inclination = clampPitch(pitch, layout) * radiansPerDegree
  const levelDepth = Math.cos(angle) * Math.cos(elevation)
  const height = Math.sin(elevation)
  const depth = levelDepth * Math.cos(inclination) + height * Math.sin(inclination)
  if (depth <= 0) return null

  const horizontal = Math.sin(angle) * Math.cos(elevation)
  const vertical = height * Math.cos(inclination) - levelDepth * Math.sin(inclination)
  const { halfWidth, halfHeight } = roomFieldOfView(aspect, layout)
  const left = 50 + 50 * horizontal / (halfWidth * depth)
  const top = 50 - 50 * vertical / (halfHeight * depth)
  return left >= 0 && left <= 100 && top >= 0 && top <= 100 ? { left, top } : null
}
