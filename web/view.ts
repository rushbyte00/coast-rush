import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing'
import { makeCar } from './car'
import { buildWorld, center } from './world'
import type { Driver, Mode } from './race'

export const colors = ['#ff471a', '#1bb6ee', '#eceee8', '#d8fa37', '#343452']
const tangent = (d: number) => center(d + 0.5) - center(d - 0.5)

function sky() {
  return new T.Mesh(
    new T.SphereGeometry(540, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `varying vec3 dir;
      void main(){
        vec3 n=normalize(dir);
        float h=pow(clamp(n.y*1.45,0.,1.),.48);
        vec3 col=mix(vec3(.79,.9,.96),vec3(.032,.28,.62),h);
        float sun=max(0.,dot(n,normalize(vec3(.7,.42,-.55))));
        col+=vec3(1.,.85,.61)*(.32*pow(sun,18.)+4.*pow(sun,900.));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
    }),
  )
}

function pickup() {
  const group = new T.Group()
  const gold = new T.MeshStandardMaterial({
    color: 0xffcc15,
    emissive: 0xff8900,
    emissiveIntensity: 0.65,
  })
  group.add(new T.Mesh(new T.TorusGeometry(0.63, 0.065, 8, 32), gold))
  const bolt = new T.Shape()
  bolt.moveTo(0.15, 0.5)
  bolt.lineTo(-0.29, -0.06)
  bolt.lineTo(-0.04, -0.06)
  bolt.lineTo(-0.15, -0.5)
  bolt.lineTo(0.29, 0.06)
  bolt.lineTo(0.04, 0.06)
  bolt.closePath()
  group.add(new T.Mesh(new T.ExtrudeGeometry(bolt, { depth: 0.06, bevelEnabled: false }), gold))
  return group
}

export function createView(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene()
  scene.fog = new T.FogExp2(0xd2e6ee, 0.0047)
  const camera = new T.PerspectiveCamera(60, 1, 0.08, 650)
  const dome = sky()
  const sun = new T.DirectionalLight(0xfff1d7, 2.45)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 135 })
  sun.shadow.normalBias = 0.023
  sun.shadow.bias = -0.00025
  scene.add(dome, sun, sun.target, new T.HemisphereLight(0xcdeaff, 0x938474, 1.5))
  const generator = new T.PMREMGenerator(renderer)
  const studio = new RoomEnvironment()
  scene.environment = generator.fromScene(studio, 0.04).texture
  scene.environmentIntensity = 0.73
  studio.dispose()
  generator.dispose()
  buildWorld(scene)
  const composer = new EffectComposer(renderer, {
    multisampling: Math.min(2, renderer.capabilities.maxSamples),
  })
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(
    new EffectPass(
      camera,
      new BloomEffect({ intensity: 0.22, luminanceThreshold: 0.91, mipmapBlur: true }),
    ),
  )
  let high = true
  let menu = true
  function applyShadows() {
    const enabled = high && !menu
    if (renderer.shadowMap.enabled === enabled) return
    renderer.shadowMap.enabled = enabled
    scene.traverse((object) => {
      const material = (object as T.Mesh).material
      if (Array.isArray(material)) material.forEach((m) => (m.needsUpdate = true))
      else if (material) material.needsUpdate = true
    })
  }
  function resize(quality = high) {
    high = quality
    renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 1.25 : 1))
    renderer.setSize(innerWidth, innerHeight, false)
    composer.setSize(innerWidth, innerHeight, false)
    applyShadows()
  }
  window.addEventListener('resize', () => resize())

  const cars: (ReturnType<typeof makeCar> | undefined)[] = []
  function carFor(index: number) {
    let entry = cars[index]
    if (!entry) {
      entry = makeCar(parseInt(colors[index].slice(1), 16))
      scene.add(entry.model)
      const shade = document.createElement('canvas')
      shade.width = shade.height = 128
      const ctx = shade.getContext('2d')!
      const gradient = ctx.createRadialGradient(64, 64, 20, 64, 64, 64)
      gradient.addColorStop(0, '#000c')
      gradient.addColorStop(1, '#0000')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 128, 128)
      const shadow = new T.Mesh(
        new T.PlaneGeometry(3.4, 6.8),
        new T.MeshBasicMaterial({ map: new T.CanvasTexture(shade), transparent: true, depthWrite: false }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = 0.028
      entry.model.add(shadow)
      cars[index] = entry
    }
    return entry
  }
  const templates = [
    pickup(),
    ...[0xffbd23, 0x156b86, 0xe9e9de, 0x792239].map((c) => makeCar(c, false).model),
  ]
  const pools: T.Group[][] = templates.map(() => [])
  const counts = templates.map(() => 0)
  function traffic(car: Driver | undefined, time: number) {
    counts.fill(0)
    if (car)
      for (const o of car.objects) {
        const z = o.position - car.distance
        if (o.gone || z < -12 || z > 370) continue
        const kind = o.kind + 1,
          i = counts[kind]++
        if (!pools[kind][i]) {
          const copy = templates[kind].clone()
          pools[kind].push(copy)
          scene.add(copy)
        }
        const item = pools[kind][i]
        item.visible = true
        item.position.set(
          center(o.position) + o.x,
          kind ? 0 : 1.15 + 0.12 * Math.sin(time * 4),
          -o.position,
        )
        item.rotation.y = kind ? -Math.atan(tangent(o.position)) : 0.6 * Math.sin(time * 3)
      }
    pools.forEach((pool, k) => {
      for (let i = counts[k]; i < pool.length; i++) pool[i].visible = false
    })
  }
  function draw(
    drivers: Driver[],
    mode: Mode,
    paint: number,
    time: number,
    shake: boolean,
    hood: boolean,
  ) {
    const split = drivers.length === 2
    menu = drivers.length === 0
    applyShadows()
    const vertical = split && innerWidth < innerHeight
    const w = innerWidth / (split && !vertical ? 2 : 1),
      h = innerHeight / (vertical ? 2 : 1)
    renderer.setScissorTest(split)
    for (let i = 0; i < (split ? 2 : 1); i++) {
      const car = drivers[i],
        d = car?.distance ?? 0
      const x = center(d) + (car?.x ?? -2)
      const active = carFor(i ? (paint === 1 ? 0 : 1) : paint)
      for (const entry of cars) if (entry) entry.model.visible = entry === active
      active.model.visible = true
      active.model.position.set(x, 0, -d)
      active.model.rotation.y = -Math.atan(tangent(d)) - (car?.steer ?? 0) * 0.12
      active.wheels.forEach((wheel) => (wheel.rotation.x = -d / 0.34))
      active.brake.emissiveIntensity = car?.impact || car?.braking ? 3 : 0.65
      traffic(car, time)
      camera.clearViewOffset()
      camera.aspect = w / h
      if (!car) {
        const narrow = w / h < 1
        camera.fov = narrow ? 59 : 36
        const angle = -0.68 + 0.11 * Math.sin(time * 0.24)
        const radius = narrow ? 5.6 / (w / h) : Math.max(7.3, 12.3 / (w / h))
        camera.position.set(x + radius * Math.sin(angle), 2.05, -d + radius * Math.cos(angle))
        camera.lookAt(x, 0.79, -d)
        camera.setViewOffset(w, h, narrow ? 0 : -w * 0.18, narrow ? h * 0.22 : -h * 0.045, w, h)
      } else if (mode === 'classic') {
        camera.fov = 55
        const height = Math.max(51 + car.speed * 0.42, (19 * h) / w)
        camera.position.set(center(d), height, -d - height * 0.09)
        camera.lookAt(center(d), 0, -d - height * 0.36)
      } else {
        camera.fov = 55 + car.speed * 0.135 + (car.boosting ? 5 : 0)
        const jolt = shake ? car.impact * 0.13 * Math.sin(time * 97) : 0
        const trail = hood ? -0.65 : 8.3 + Math.max(0, h / w - 1) * 1.8
        camera.position.set(
          x - trail * tangent(d) - car.steer * 0.34,
          (hood ? 1.45 : 3.1) + jolt,
          -d + trail,
        )
        camera.lookAt(center(d + 22) + car.x * 0.83, hood ? 1 : -0.62, -d - 22)
      }
      camera.updateProjectionMatrix()
      dome.position.copy(camera.position)
      sun.target.position.set(x, 0, -d - 10)
      sun.position.set(x + 38, 52, -d + 17)
      const vx = vertical ? 0 : i * w,
        vy = vertical ? (1 - i) * h : 0
      renderer.setViewport(vx, vy, w, h)
      renderer.setScissor(vx, vy, w, h)
      if (!split && high && !menu) composer.render()
      else renderer.render(scene, camera)
    }
  }
  return { draw, resize }
}
