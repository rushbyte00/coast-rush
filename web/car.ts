import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
type Material = THREE.MeshStandardMaterial

export function makeCar(color: number, detailed = true) {
  const model = new THREE.Group()
  const wheels: THREE.Group[] = []
  const finish = (color: number, roughness: number, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  const paint = detailed
    ? new THREE.MeshPhysicalMaterial({
        color,
        metalness: 0.48,
        roughness: 0.26,
        clearcoat: 1,
        clearcoatRoughness: 0.13,
      })
    : finish(color, 0.32, 0.32)
  const trim = finish(0x141820, 0.41, 0.24)
  const black = detailed ? finish(0x06080d, 0.55) : trim
  const glass = detailed ? finish(0x142433, 0.13, 0.42) : trim
  const alloy = detailed ? finish(0xafb8c4, 0.24, 0.8) : trim
  const rubber = finish(detailed ? 0x151519 : 0xffffff, 0.84)
  rubber.vertexColors = !detailed
  const brake = finish(0xb40717, 0.22)
  brake.emissive.setHex(0xff0815)
  brake.emissiveIntensity = 1.5
  const led = finish(0xeaffff, 0.18)
  led.emissive.setHex(0xbceaff)
  led.emissiveIntensity = 2.1

  // Bake transforms into the geometry, batching the shell and each rotating hub separately.
  const batches = new Map<Material, THREE.BufferGeometry[]>()
  function add(mat: Material, geo: THREE.BufferGeometry, at: Point = [0, 0, 0]) {
    const g = geo.index ? geo.toNonIndexed() : geo
    g.deleteAttribute('uv')
    g.translate(...at)
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat)!.push(g)
  }
  function flush(parent: THREE.Group) {
    for (const [mat, parts] of batches) {
      const mesh = new THREE.Mesh(mergeGeometries(parts), mat)
      mesh.castShadow = detailed
      mesh.receiveShadow = detailed
      parent.add(mesh)
    }
    batches.clear()
  }
  function box(mat: Material, size: Point, at: Point, rz = 0, ry = 0) {
    add(mat, new THREE.BoxGeometry(...size).rotateZ(rz).rotateY(ry), at)
  }
  function line(mat: Material, radius: number, points: Point[]) {
    const path = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    add(
      mat,
      new THREE.TubeGeometry(path, (points.length - 1) * (detailed ? 5 : 2), radius, detailed ? 8 : 5),
    )
  }
  // Each row runs across the surface. Reverse winding on mirrored panels.
  function loft(mat: Material, rows: Point[][], reverse = false) {
    const g = new THREE.BufferGeometry()
    const indices: number[] = []
    const n = rows[0].length
    for (let j = 1; j < rows.length; j++) {
      for (let i = 1; i < n; i++) {
        const a = (j - 1) * n + i - 1,
          b = a + n
        indices.push(a, b, a + 1, a + 1, b, b + 1)
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3))
    g.setIndex(reverse ? indices.reverse() : indices)
    g.computeVertexNormals()
    add(mat, g)
  }
  const samples = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n)
  const sides = [-1, 1]
  const axles = [-1.37, 1.34]
  const bell = (x: number) => Math.exp(-x * x)
  const width = (z: number) =>
    0.922 + 0.069 * bell((z - 1.34) / 0.76) + 0.052 * bell((z + 1.37) / 0.65) - 0.077 * (z / 2.22) ** 8
  const height = (z: number) =>
    0.814 + 0.05 * z - 0.125 * Math.max(0, -z - 1.28) ** 2 - 0.054 * Math.max(0, z - 1.52) ** 2
  const deck = (u: number, z: number): Point => {
    const ridge = bell((Math.abs(u) - 0.91) / 0.17)
    const swell = 0.145 * bell((z + 1.37) / 0.72) + 0.076 * bell((z - 1.34) / 0.65)
    return [u * width(z) * 0.963, height(z) + ridge * swell - 0.024 * u ** 2, z]
  }
  const zs = new Set(samples(detailed ? 56 : 22).map((t) => 4.4 * t - 2.2))
  const arch = 0.397
  for (const axle of axles) {
    for (const t of samples(detailed ? 26 : 12)) zs.add(axle + arch * Math.cos(t * Math.PI))
    for (const s of sides) zs.add(axle + s * (arch + 0.014))
  }
  const stations = [...zs].sort((a, b) => a - b)
  const across = samples(detailed ? 32 : 14).map((t) => 2 * t - 1)
  loft(
    paint,
    stations.map((z) => across.map((u) => deck(u, z))),
  )
  for (const s of sides) {
    const panels = stations.map((z): Point[] => {
      const d = Math.min(...axles.map((a) => Math.abs(z - a)))
      const bottom = d <= arch + 1e-6 ? 0.35 + Math.sqrt(Math.max(0, arch ** 2 - d ** 2)) : 0.145
      const edge = deck(s, z),
        x = s * width(z),
        h = edge[1] - bottom
      return [
        edge,
        [x * 0.993, bottom + h * 0.94, z],
        [x, bottom + h * 0.81, z],
        [x * 0.996, bottom + h * 0.69, z],
        [x * 0.969, bottom + h * 0.26, z],
        [x * 0.986, bottom, z],
        [x * 0.76, bottom, z],
      ]
    })
    loft(paint, panels, s < 0)
    for (const axle of axles) {
      const lip = samples(detailed ? 24 : 10).map((t): Point => {
        const z = axle + arch * Math.cos(t * Math.PI)
        return [s * width(z) * 0.987, 0.35 + arch * Math.sin(t * Math.PI), z]
      })
      loft(
        black,
        lip.map(([x, y, z]): Point[] => [
          [x, y, z],
          [s * 0.69, y, z],
        ]),
        s > 0,
      )
      if (detailed) line(trim, 0.012, lip)
    }
    box(trim, [0.16, 0.087, 1.88], [s * 0.876, 0.146, -0.015])
    if (detailed) {
      line(paint, 0.017, [
        [s * 0.95, 0.17, -0.92],
        [s * 0.94, 0.18, 0.45],
        [s * 0.97, 0.255, 0.91],
      ])
      line(trim, 0.006, [
        [s * 0.93, 0.766, -0.72],
        [s * 0.934, 0.46, -0.76],
        [s * 0.91, 0.248, -0.64],
        [s * 0.912, 0.25, 0.43],
        [s * 0.946, 0.47, 0.63],
        [s * 0.96, 0.85, 0.73],
      ])
      box(trim, [0.028, 0.026, 0.17], [s * 0.945, 0.748, 0.44])
      line(trim, 0.008, [
        [s * 0.44, 0.597, -2.09],
        [s * 0.56, 0.731, -1.62],
        [s * 0.62, 0.78, -0.92],
      ])
    }
  }
  box(black, [1.53, 0.23, 4.28], [0, 0.253, 0])
  for (const end of sides) {
    const z = end * 2.2
    loft(
      paint,
      [
        across.map((u) => deck(u, z)),
        ...[0.05, 0.23, 0.76, 1].map((t) =>
          across.map((u): Point => [
            u * width(z) * (t < 0.7 ? 1 : 0.986),
            THREE.MathUtils.lerp(deck(u, z)[1], 0.145, t),
            z,
          ]),
        ),
      ],
      end < 0,
    )
  }

  // Fastback greenhouse: curved glass crown, inset side lights and tapering sail panels.
  const cabin = new THREE.CatmullRomCurve3(
    [
      [-1.06, 0.745, 0.824],
      [-0.84, 0.884, 0.801],
      [-0.29, 1.232, 0.675],
      [-0.11, 1.287, 0.649],
      [0.45, 1.298, 0.644],
      [0.76, 1.24, 0.666],
      [1.32, 1.005, 0.775],
      [1.64, 0.881, 0.826],
    ].map((p) => new THREE.Vector3(...p)),
  )
  function crown(t: number, u: number): Point {
    const { x: z, y, z: w } = cabin.getPoint(t)
    return [w * u, y - 0.057 * u ** 2, z]
  }
  for (const [start, stop, mat] of [
    [0, 0.35, glass],
    [0.35, 0.69, paint],
    [0.69, 1, glass],
  ] as const) {
    loft(
      mat,
      samples(detailed ? 14 : 5).map((f) => across.map((u) => crown(start + f * (stop - start), u))),
    )
  }
  for (const s of sides) {
    const rail = samples(detailed ? 36 : 14).map((t) => crown(t, s))
    const sill = (z: number): Point => [s * (0.847 + 0.028 * z), height(z) - 0.012, z]
    const side = (t: number): Point[] => {
      const top = crown(t, s)
      return [top, sill(top[2])]
    }
    loft(
      glass,
      samples(detailed ? 28 : 10).map((t) => side(t * 0.71)),
      s < 0,
    )
    loft(
      paint,
      samples(detailed ? 12 : 5).map((t) => side(0.71 + t * 0.29)),
      s < 0,
    )
    line(paint, 0.031, rail)
    if (detailed) {
      line(
        trim,
        0.016,
        rail.slice(2, 27).map(([, , z]) => sill(z)),
      )
      line(black, 0.025, side(0.563))
      line(paint, 0.034, side(0.71))
      line(trim, 0.026, [
        [s * 0.817, 0.837, -0.615],
        [s * 0.898, 0.87, -0.62],
        [s * 0.938, 0.905, -0.61],
      ])
      add(paint, new THREE.SphereGeometry(1, 18, 10).scale(0.098, 0.057, 0.084), [
        s * 0.941,
        0.927,
        -0.616,
      ])
      add(glass, new THREE.SphereGeometry(1, 16, 8).scale(0.081, 0.043, 0.021), [
        s * 0.941,
        0.925,
        -0.55,
      ])
    }
  }

  // Recessed rear mask, floating light blades and a kicked-up deck lip.
  function fascia(mat: Material, z: number, w: number, low: number, high: number, lift: number) {
    loft(
      mat,
      [0, 1].map((v) =>
        across.map((u): Point => [
          u * w,
          THREE.MathUtils.lerp(low + lift * u ** 4, high - 0.025 * u ** 6, v),
          z,
        ]),
      ),
      z > 0,
    )
  }
  fascia(black, 2.207, 0.842, 0.553, 0.824, 0.115)
  fascia(trim, 2.211, 0.842, 0.123, 0.409, 0.045)
  fascia(black, -2.207, 0.81, 0.145, 0.397, 0.032)
  box(trim, [1.78, 0.052, 0.29], [0, 0.127, -2.106])
  box(trim, [1.74, 0.046, 0.26], [0, 0.134, 2.109])
  line(brake, 0.012, [
    [-0.79, 0.757, 2.221],
    [-0.44, 0.727, 2.221],
    [0, 0.719, 2.221],
    [0.44, 0.727, 2.221],
    [0.79, 0.757, 2.221],
  ])
  for (const s of sides) {
    line(brake, 0.021, [
      [s * 0.345, 0.675, 2.226],
      [s * 0.676, 0.691, 2.226],
      [s * 0.802, 0.754, 2.226],
    ])
    line(black, 0.052, [
      [s * 0.418, 0.472, -2.193],
      [s * 0.684, 0.496, -2.193],
      [s * 0.781, 0.496, -2.193],
    ])
    line(led, 0.016, [
      [s * 0.408, 0.484, -2.242],
      [s * 0.679, 0.516, -2.242],
      [s * 0.794, 0.511, -2.234],
    ])
    if (!detailed) continue
    for (let i = 0; i < 5; i++) {
      box(brake, [0.016, 0.043, 0.012], [s * (0.451 + 0.051 * i), 0.623 + i * 0.005, 2.22], -s * 0.52)
    }
    for (const x of [0.55, 0.65, 0.75]) box(led, [0.045, 0.024, 0.015], [s * x, 0.476, -2.244])
    for (const x of [0.135, 0.322, 0.49]) box(black, [0.024, 0.155, 0.37], [s * x, 0.171, 2.065])
    for (const x of [0.622, 0.752]) {
      add(alloy, new THREE.TorusGeometry(0.057, 0.009, 8, 24), [s * x, 0.273, 2.243])
      add(black, new THREE.CylinderGeometry(0.056, 0.056, 0.036, 24).rotateX(Math.PI / 2), [
        s * x,
        0.273,
        2.225,
      ])
    }
    box(trim, [0.044, 0.093, 0.112], [s * 0.538, 0.934, 2.058])
  }
  if (detailed) {
    for (const y of [0.216, 0.263, 0.31, 0.357]) box(trim, [1.52, 0.012, 0.022], [0, y, -2.212])
    box(black, [0.77, 0.092, 0.012], [0, 0.339, 2.221])
    for (let i = -11; i <= 11; i++) box(trim, [0.011, 0.085, 0.014], [i * 0.032, 0.339, 2.233], -0.31)
    box(alloy, [0.06, 0.06, 0.012], [0, 0.64, 2.218], Math.PI / 4)
    box(black, [0.032, 0.032, 0.014], [0, 0.64, 2.224], Math.PI / 4)
    loft(
      trim,
      across.map((u): Point[] => {
        const x = 0.89 * u,
          y = 0.988 + 0.036 * u ** 4,
          z = 2.115 - 0.086 * u ** 2
        return [
          [x, y - 0.032, z - 0.136],
          [x, y, z - 0.076],
          [x, y + 0.017, z + 0.07],
          [x, y - 0.012, z + 0.066],
          [x, y - 0.032, z - 0.136],
        ]
      }),
      true,
    )
    line(
      paint,
      0.012,
      across.map((u): Point => [0.89 * u, 1.005 + 0.036 * u ** 4, 2.185 - 0.086 * u ** 2]),
    )
  }
  flush(model)

  const rotor = detailed ? finish(0x505761, 0.42, 0.68) : trim
  for (const z of axles)
    for (const s of sides) {
      const wheel = new THREE.Group()
      wheel.position.set(s * (z > 0 ? 0.845 : 0.829), 0.35, z)
      wheels.push(wheel)
      model.add(wheel)
      const segments = detailed ? 48 : 16
      const disc = (mat: Material, r: number, depth: number, x: number) =>
        add(mat, new THREE.CylinderGeometry(r, r, depth, segments).rotateZ(Math.PI / 2), [s * x, 0, 0])
      if (detailed) {
        const profile = [
          [0.249, -0.134],
          [0.318, -0.133],
          [0.344, -0.113],
          [0.35, -0.092],
          [0.35, 0.092],
          [0.344, 0.113],
          [0.318, 0.133],
          [0.27, 0.138],
          [0.249, 0.132],
          [0.249, -0.134],
        ]
        add(
          rubber,
          new THREE.LatheGeometry(
            profile.map(([r, x]) => new THREE.Vector2(r, x)),
            segments,
          ).rotateZ(-Math.PI / 2),
        )
        disc(black, 0.253, 0.19, 0)
        disc(rotor, 0.213, 0.012, 0.102)
        for (const r of [0.252, 0.235, 0.063]) {
          add(alloy, new THREE.TorusGeometry(r, 0.007, 8, segments).rotateY(Math.PI / 2), [
            s * 0.133,
            0,
            0,
          ])
        }
        for (let i = 0; i < 10; i++) {
          const a = (Math.PI * i) / 5
          const spoke = new THREE.BoxGeometry(0.024, 0.218, 0.026)
            .rotateX(i % 2 ? 0.21 : -0.21)
            .translate(s * 0.126, 0.143, 0)
            .rotateX(a)
          add(alloy, spoke)
          for (const angle of [a, a + 0.28])
            add(black, new THREE.CylinderGeometry(0.007, 0.008, 0.006, 6).rotateZ(Math.PI / 2), [
              s * 0.11,
              0.185 * Math.cos(angle),
              0.185 * Math.sin(angle),
            ])
        }
        disc(trim, 0.061, 0.038, 0.127)
        disc(alloy, 0.03, 0.01, 0.147)
      } else {
        for (const [r, depth, x, tint] of [
          [0.35, 0.26, 0, 0x151519],
          [0.23, 0.012, 0.131, 0x929ba6],
          [0.185, 0.012, 0.138, 0x292e37],
        ]) {
          const g = new THREE.CylinderGeometry(r, r, depth, segments).rotateZ(Math.PI / 2)
          const rgb = new THREE.Color(tint)
          const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
          for (let i = 0; i < colors.count; i++) colors.setXYZ(i, rgb.r, rgb.g, rgb.b)
          g.setAttribute('color', colors)
          add(rubber, g, [s * x, 0, 0])
        }
      }
      flush(wheel)
    }
  return { model, wheels, brake }
}
