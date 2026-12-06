import {
  Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  SRGBColorSpace, TextureLoader, WebGLRenderer,
} from 'three'
import { clampPitch, defaultPanoramaLayout, roomFieldOfView, type PanoramaLayout } from './panorama-math'

const vertexShader = /* glsl */ `
  varying vec2 viewportUv;

  void main() {
    viewportUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform sampler2D roomMap;
  uniform float texelWidth;
  uniform float wrapFeather;
  uniform float yaw;
  uniform float pitch;
  uniform float startYaw;
  uniform float verticalSpan;
  uniform float viewHalfWidth;
  uniform float viewHalfHeight;
  varying vec2 viewportUv;

  vec3 samplePanorama(vec2 uv) {
    // Longitude wraps once per turn. Unwrap the derivatives to avoid a blurred column there.
    vec2 dx = dFdx(uv);
    vec2 dy = dFdy(uv);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    float u = fract(uv.x);
    float inset = texelWidth * 0.5;
    vec3 color = textureGrad(roomMap, vec2(clamp(u, inset, 1.0 - inset), uv.y), dx, dy).rgb;
    float distance = min(u, 1.0 - u);
    if (distance < wrapFeather) {
      // The only join is above unadorned plaster and carpet. Match their edge colors locally.
      vec3 start = textureGrad(roomMap, vec2(inset, uv.y), dx, dy).rgb;
      vec3 end = textureGrad(roomMap, vec2(1.0 - inset, uv.y), dx, dy).rgb;
      vec3 correction = (u < 0.5 ? end - start : start - end) * 0.5;
      color += correction * (1.0 - smoothstep(0.0, wrapFeather, distance));
    }
    return clamp(color, 0.0, 1.0);
  }

  void main() {
    vec2 plane = (viewportUv * 2.0 - 1.0) * vec2(viewHalfWidth, viewHalfHeight);
    float height = sin(pitch) + plane.y * cos(pitch);
    float forward = cos(pitch) - plane.y * sin(pitch);
    float x = sin(yaw) * forward + plane.x * cos(yaw);
    float z = cos(yaw) * forward - plane.x * sin(yaw);
    float azimuth = degrees(atan(x, z));
    float elevation = degrees(atan(height, length(vec2(x, z))));
    vec2 uv = vec2((azimuth - startYaw) / 360.0, 0.5 + elevation / verticalSpan);
    gl_FragColor = vec4(samplePanorama(uv), 1.0);
    #include <colorspace_fragment>
  }
`

export interface PanoramaViewer {
  draw: (yaw: number, pitch: number) => void
  dispose: () => void
}

export async function mountPanorama(
  host: HTMLDivElement,
  image: string,
  layout: PanoramaLayout = defaultPanoramaLayout,
  onAvailability: (available: boolean) => void = () => {},
): Promise<PanoramaViewer | null> {
  if (layout.maxPitch < 0 || layout.verticalSpan > 180 || layout.verticalSpan <= 2 * (layout.maxPitch + 1)) {
    throw new RangeError('Panorama vertical coverage must leave room for the requested pitch')
  }
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false })
  if (!context) return null

  const renderer = new WebGLRenderer({ canvas, context })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))

  const texture = await new TextureLoader().loadAsync(image).catch(() => null)
  if (!texture) {
    renderer.dispose()
    return null
  }
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const scene = new Scene()
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const geometry = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    uniforms: {
      roomMap: { value: texture }, texelWidth: { value: 1 / texture.image.width },
      yaw: { value: 0 }, pitch: { value: 0 },
      startYaw: { value: layout.startYaw }, verticalSpan: { value: layout.verticalSpan }, wrapFeather: { value: layout.wrapFeather ?? 0 },
      viewHalfWidth: { value: 1 }, viewHalfHeight: { value: 0.66 },
    },
    vertexShader,
    fragmentShader,
    depthTest: false,
    depthWrite: false,
  })
  const plane = new Mesh(geometry, material)
  plane.frustumCulled = false
  scene.add(plane)

  const draw = (yaw: number, pitch: number) => {
    material.uniforms.yaw.value = yaw * Math.PI / 180
    material.uniforms.pitch.value = clampPitch(pitch, layout) * Math.PI / 180
    renderer.render(scene, camera)
  }
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host
    if (!width || !height) return
    const field = roomFieldOfView(width / height, layout)
    material.uniforms.viewHalfWidth.value = field.halfWidth
    material.uniforms.viewHalfHeight.value = field.halfHeight
    renderer.setSize(width, height, false)
    renderer.render(scene, camera)
  }
  const lost = () => onAvailability(false)
  const restored = () => {
    resize()
    onAvailability(true)
  }

  host.append(canvas)
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  resize()

  return {
    draw,
    dispose: () => {
      observer.disconnect()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      canvas.remove()
      material.dispose()
      geometry.dispose()
      texture.dispose()
      renderer.dispose()
    },
  }
}
