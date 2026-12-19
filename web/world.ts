import * as THREE from 'three'
import { createNoise2D } from 'simplex-noise'

// The sum of the two maximum slopes is less than 0.126.
export function center(d: number): number {
  return 16 * Math.sin(d / 210) - 4.5 * Math.sin(d / 92)
}

function canvasMap(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function asphalt(random: () => number) {
  const size = 512
  const map = canvasMap(size, size, (c) => {
    const pixels = c.createImageData(size, size)
    for (let x = 0; x < size; x++) {
      const lane = ((x * 2) % 256) - 128
      const wear = Math.exp(-(((Math.abs(lane) - 54) / 23) ** 2))
      const stripe = 78 - wear * 11 + random() * 4 + 2 * Math.sin(x * 0.42)
      for (let y = 0; y < size; y++) {
        const i = 4 * (size * y + x)
        const v =
          stripe +
          (random() + random() - 1) * 39 +
          3 * Math.sin(x * 0.12 + Math.cos((y * Math.PI) / 256))
        pixels.data[i] = v
        pixels.data[i + 1] = v + 4
        pixels.data[i + 2] = v + 9
        pixels.data[i + 3] = 255
      }
    }
    c.putImageData(pixels, 0, 0)
    c.fillStyle = '#faf7e9'
    for (const x of [7, 505]) c.fillRect(x - 3, 0, 6, size)
    for (const x of [128, 256, 384]) {
      for (const y of [0, 256]) c.fillRect(x - 2.5, y + 48, 5, 104)
    }
    c.fillStyle = 'rgba(48,43,39,.25)'
    for (let i = 0; i < 5500; i++) c.fillRect(random() * size, random() * size, 1, 1.5)
  })
  map.wrapT = THREE.RepeatWrapping
  return new THREE.MeshStandardMaterial({ map, roughness: 0.86 })
}

// Indexed rows run toward -Z, columns toward +X.
function grid(rows: number, cols: number, sample: (r: number, col: number) => number[]) {
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const [x, y, z, u, v, red, green, blue] = sample(r, col)
      positions.push(x, y, z)
      uv.push(u, v)
      if (red !== undefined) colors.push(red, green, blue)
      const i = r * cols + col
      if (r && col) indices.push(i - cols - 1, i - cols, i, i - cols - 1, i, i - 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  if (colors.length) g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

function palmCrown(random: () => number) {
  const p: number[] = [],
    colors: number[] = []
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.4,
      length = 2.8 + random() * 1.5,
      lift = i / 18
    const base = new THREE.Color(0x397532).lerp(new THREE.Color(0xb5cf46), lift * 0.8)
    const point = (t: number, side: number) => {
      const r = length * t * (1 - lift * 0.48)
      const w = side * Math.sin(Math.PI * t) * 0.54
      p.push(
        r * Math.cos(angle) - w * Math.sin(angle),
        length * t * (0.84 + lift - 1.31 * t) - Math.abs(w) * 0.58,
        r * Math.sin(angle) + w * Math.cos(angle),
      )
      const shade = side === 1 ? 0.73 : 1
      colors.push(base.r * shade, base.g * shade, base.b * shade)
    }
    for (let j = 0; j < 10; j++) {
      const t = j / 10
      for (const side of [-1, 1]) {
        point(t, 0)
        point(t + 0.1, 0)
        point(t + 0.14, side)
        point(t, 0)
        point(t + 0.14, side)
        point(t + 0.06, side)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  return g
}

export function buildWorld(scene: THREE.Scene): void {
  let seed = 42719
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const noise = createNoise2D(random)
  const road = asphalt(random)
  const stone = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
  })
  const solid = new THREE.MeshStandardMaterial({ roughness: 0.76 })
  const leaves = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })
  const box = new THREE.BoxGeometry(),
    trunk = new THREE.CylinderGeometry(0.68, 1, 1, 8)
  const rock = new THREE.IcosahedronGeometry(1, 0),
    crown = palmCrown(random)
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(g, m)
    mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }

  // Two scales of ripples with bright crests; retain Three's lighting and fog.
  const sea = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.12 })
  sea.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec2 coast;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncoast = position.xz;',
      )
    shader.fragmentShader =
      'varying vec2 coast;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec2 q = coast * vec2(1.6, 6.0);
      float swell = sin(q.x * .43 + sin(q.y * .16)) + sin(q.y * .73 + q.x * .24);
      float glitter = sin(q.y + swell * 2.3) * sin(q.x + sin(q.y * .41)) * sin(q.y * 1.73);
      diffuseColor.rgb *= 1.0 + .075 * swell;
      diffuseColor.rgb += vec3(2.4) * smoothstep(.78, .99, glitter) * (1.0 - smoothstep(50., 240., length(vViewPosition)));
    `,
      )
  }
  const waterX = [9, 20, 38, 75, 160, 360, 1500]
  const blues = [0x74efe0, 0x32dccc, 0x09c5c9, 0x079fc5, 0x087caa, 0x126393, 0x477fa5].map(
    (v) => new THREE.Color(v),
  )
  add(
    grid(461, waterX.length, (r, j) => {
      const d = r * 10 - 900,
        x = waterX[j]
      return [
        center(d) + x,
        -5,
        -d,
        0,
        0,
        ...blues[j]
          .clone()
          .multiplyScalar(1 + 0.09 * noise(x, d / 50))
          .toArray(),
      ]
    }),
    sea,
  )

  const sand = new THREE.Color(0xe6bc88),
    cliff = new THREE.Color(0xb9825f)
  const scrub = new THREE.Color(0x738745),
    far = new THREE.Color(0x728592)
  const slopes = [
    480, 365, 285, 220, 175, 137, 104, 82, 65, 52, 42, 34, 28, 23, 19, 16, 14, 12, 10, 8, -8, -10, -12,
    -15, -19, -26,
  ]
  add(
    grid(721, slopes.length, (r, j) => {
      const d = r * 5 - 350,
        s = slopes[j]
      let y = -0.035
      const color = sand.clone()
      if (s > 12) {
        const n = noise(s / 56, d / 94),
          fine = noise(s / 13, d / 18)
        const height = Math.min(s - 12, 185) * (0.69 + 0.34 * n + 0.29 * noise(s / 158, d / 202))
        y += height + Math.min(5, (s - 12) * 0.19) * fine
        color.lerp(cliff, 0.48 + 0.42 * fine)
        if (n + fine * 0.6 < -0.27) color.lerp(scrub, 0.82)
        color.lerp(far, Math.min(0.85, s / 350))
      } else if (s < -11) {
        y -= (-s - 11) * (0.8 + 0.34 * noise(s / 21, d / 46))
      } else color.set(Math.abs(s) <= 8 ? 0x777674 : 0xc7b293)
      return [center(d) - s, y, -d, 0, 0, ...color.multiplyScalar(0.94 + random() * 0.12).toArray()]
    }),
    stone,
  )
  add(
    grid(1451, 2, (r, j) => {
      const d = -150 + r * 2
      return [center(d) + (j ? 8 : -8), 0, -d, j, d / 16]
    }),
    road,
  )

  const sign = (d: number, x: number, y: number, width: number, height: number, text: string) => {
    const finish = text === 'FINISH'
    const map = canvasMap(1024, 192, (c) => {
      c.fillStyle = finish ? '#10203b' : '#006968'
      c.fillRect(0, 0, 1024, 192)
      c.strokeStyle = c.fillStyle = 'white'
      c.lineWidth = 6
      c.strokeRect(9, 9, 1006, 174)
      c.font = 'bold 112px Arial, sans-serif'
      c.textAlign = 'center'
      c.fillText(text, 512, 135, 920)
      if (finish)
        for (const offset of [16, 816]) {
          for (let i = 0; i < 6; i++)
            for (let j = 0; j < 5; j++) {
              if ((i + j) % 2) c.fillRect(offset + i * 32, 16 + j * 32, 32, 32)
            }
        }
    })
    const panel = add(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map }))
    panel.position.set(center(d) + x, y, -d + 0.22)
  }

  // Each stretch shares geometry and materials but has its own culling bounds.
  const transform = new THREE.Object3D()
  for (let start = -150; start < 2750; start += 300) {
    const end = Math.min(start + 300, 2750)
    const batches = new Map<THREE.BufferGeometry, { matrix: THREE.Matrix4; color: number }[]>()
    const put = (
      g: THREE.BufferGeometry,
      color: number,
      x: number,
      y: number,
      d: number,
      w: number,
      h: number,
      depth: number,
      yaw = 0,
      tilt = 0,
    ) => {
      transform.position.set(x, y, -d)
      transform.rotation.set(0, yaw, tilt)
      transform.scale.set(w, h, depth)
      transform.updateMatrix()
      if (!batches.has(g)) batches.set(g, [])
      batches.get(g)!.push({ matrix: transform.matrix.clone(), color })
    }
    for (let d = start; d < end; d += 5) {
      const a = center(d),
        b = center(d + 5),
        angle = -Math.atan((b - a) / 5)
      for (const side of [-1, 1]) {
        const x = a + side * 8.55
        put(box, 0x69757c, x, 0.43, d, 0.14, 0.92, 0.14)
        for (const y of [0.42, 0.73]) {
          put(
            box,
            0xc6cfd0,
            (a + b) / 2 + side * 8.42,
            y,
            d + 2.5,
            0.12,
            0.18,
            Math.hypot(b - a, 5) + 0.02,
            angle,
          )
        }
        if (d % 10 === 0)
          put(box, side > 0 ? 0xff5424 : 0xffcc48, x - side * 0.14, 0.91, d, 0.19, 0.14, 0.08)
        if (d % 50 === 0 && d !== 2400 && d !== 0) {
          put(trunk, 0x536570, x + side, 4.3, d, 0.13, 8.6, 0.13)
          put(box, 0x536570, x, 8.76, d, 2.3, 0.13, 0.14, 0, -side * 0.22)
          put(box, 0xe4e4ce, x - side * 1.5, 9, d, 1.25, 0.16, 0.45)
        }
        if (random() < (side < 0 ? 0.35 : 0.17) || (d === 5 && side < 0)) {
          const px = x + side * (1.6 + random() * 0.75),
            h = 5 + random() * 5
          const lean = side * (0.04 + random() * 0.13),
            scale = 0.75 + random() * 0.45
          put(
            trunk,
            0x906043,
            px - (h * Math.sin(lean)) / 2,
            (h * Math.cos(lean)) / 2,
            d,
            0.28,
            h,
            0.28,
            0,
            lean,
          )
          put(
            crown,
            0xffffff,
            px - h * Math.sin(lean),
            h * Math.cos(lean),
            d,
            scale,
            scale,
            scale,
            random() * 6,
          )
        }
        if (random() < 0.55)
          put(
            rock,
            random() < 0.5 ? 0x527631 : 0x84993c,
            x + side * 2.3,
            0.15,
            d + 2,
            1.15,
            0.45 + random() * 1.1,
            1.8,
            random(),
          )
      }
      put(rock, random() < 0.6 ? 0xc79972 : 0xe1ba91, a - 16, 1, d, 3.5, 2 + random() * 5, 4, random())
      if (random() < 0.23)
        put(rock, 0xd5ac87, a + 19 + random() * 11, -5, d, 4, random() * 4 + 1, 5, random())
      if (d === 2400) {
        for (const side of [-1, 1]) put(box, 0xf44b27, a + side * 9, 4, d, 0.75, 8, 0.8)
        put(box, 0x152539, a, 7.3, d, 19, 3, 0.4)
        sign(d, 0, 7.3, 19, 3, 'FINISH')
        for (let i = 0; i < 32; i++)
          for (let j = 0; j < 3; j++) {
            put(
              box,
              (i + j) % 2 ? 0x151923 : 0xffffff,
              a - 7.75 + i * 0.5,
              0.006,
              d + (j - 1) * 0.5,
              0.5,
              0.01,
              0.5,
            )
          }
      } else if (d >= 0 && d < 2400 && d % 600 === 100) {
        put(box, 0x60696e, a + 9, 3.6, d, 0.28, 7.2, 0.28)
        put(box, 0x60696e, a + 4.5, 7, d, 9.5, 0.3, 0.3)
        sign(d, 4, 7, 8, 1.65, `↑  RIVIERA   ${2400 - d} m`)
      }
    }
    // Headlands carry clusters of waterfront towers across the bays.
    if ([150, 1050, 1950, 2550].includes(start)) {
      const d = start + 230
      put(rock, 0x788c77, 201, -12, d, 142, 22, 127)
      for (let i = 0; i < 65; i++) {
        const x = 115 + random() * 150,
          z = d + random() * 125 - 62
        const h = 16 + random() ** 3 * 59,
          w = 7 + random() * 10
        const color = [0xf6e5c8, 0xffffff, 0x94bdcc, 0xd3d9d9][i % 4]
        put(box, color, x, h / 2 - 5, z, w, h, w)
        put(box, 0x6996ad, x, h - 7, z, w + 0.3, 1.6, w + 0.3)
        if (h > 45) put(box, 0x65899c, x, h / 2, z, w * 0.55, h - 4, w + 0.2)
      }
    }
    for (const [g, instances] of batches) {
      const mesh = new THREE.InstancedMesh(g, g === crown ? leaves : solid, instances.length)
      instances.forEach(({ matrix, color }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new THREE.Color(color))
      })
      mesh.castShadow = mesh.receiveShadow = true
      scene.add(mesh)
    }
  }
}
