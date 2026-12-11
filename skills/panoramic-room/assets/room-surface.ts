import { Matrix4, Vector3, type Object3D } from 'three'
import type { CSS3DObject } from 'three/examples/jsm/renderers/CSS3DRenderer.js'

/** Local XY plane, origin at the centre, front facing +Z. Dimensions precede world scaling. */
export interface RoomSurface {
  face: Object3D
  width: number
  height: number
}

/** The caller owns the CSS3DObject. Use a dedicated object with an independently styled child. */
export function bindRoomSurface(surface: RoomSurface, panel: CSS3DObject, pixelsPerUnit = 1000) {
  const { face, width, height } = surface
  if (![width, height, pixelsPerUnit].every(value => Number.isFinite(value) && value > 0)) {
    throw new RangeError('Surface dimensions and pixelsPerUnit must be positive and finite')
  }
  panel.element.style.width = `${width * pixelsPerUnit}px`
  panel.element.style.height = `${height * pixelsPerUnit}px`
  panel.element.style.boxSizing = 'border-box'
  panel.matrixAutoUpdate = false
  const unit = 1 / pixelsPerUnit
  const pixelScale = new Matrix4().makeScale(unit, unit, unit)

  function sync() {
    face.updateWorldMatrix(true, false)
    // A CSS scene may have a transformed parent. Preserve shear in the matrix.
    if (panel.parent) {
      panel.parent.updateWorldMatrix(true, false)
      panel.matrix.copy(panel.parent.matrixWorld).invert().multiply(face.matrixWorld)
    } else {
      panel.matrix.copy(face.matrixWorld)
    }
    panel.matrix.multiply(pixelScale)
    panel.matrixWorldNeedsUpdate = true
  }

  sync()
  return sync
}

/** Degrees, looking down -Z at yaw 0, positive yaw towards +X and pitch upwards. */
export function directionToSurface(eye: Vector3, face: Object3D) {
  const offset = face.getWorldPosition(new Vector3()).sub(eye)
  const horizontal = Math.hypot(offset.x, offset.z)
  if (horizontal === 0) throw new RangeError('The surface needs a horizontal bearing from the eye')
  return {
    yaw: Math.atan2(offset.x, -offset.z) * 180 / Math.PI,
    pitch: Math.atan2(offset.y, horizontal) * 180 / Math.PI,
  }
}
