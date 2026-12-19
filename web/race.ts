export const STEP = 1 / 120
export const FINISH = 2400
export type Mode = 'solo' | 'duel' | 'classic'
export type Input = { gas: boolean; brake: boolean; turn: number; nitro: boolean }
export type Cue = 'pickup' | 'hit'

export function course(seed: number, difficulty: number) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const items = []
  for (let d = 95; d < FINISH - 40; d += [108, 83, 65][difficulty]) {
    const lanes = [-6, -2, 2, 6]
    const lane = () => lanes.splice(Math.floor(random() * lanes.length), 1)[0]
    const count = random() < difficulty * 0.28 ? 2 : 1
    for (let i = 0; i < count; i++) {
      items.push({ x: lane(), d, speed: 17, kind: Math.floor(random() * 4) })
    }
    const x = lane()
    for (const offset of [0, 12]) items.push({ x, d: d + offset, speed: 0, kind: -1 })
  }
  return items
}

// Half extents in road coordinates: x across the lane, z along the road.
const HULL = { halfWidth: 0.91, halfLength: 2.1 }
const TRAFFIC = { halfWidth: 0.94, halfLength: 2.14 }
const PICKUP_RADIUS = 0.72

function overlaps(dx: number, dz: number, kind: number): boolean {
  if (kind < 0) {
    const ox = Math.max(0, Math.abs(dx) - HULL.halfWidth)
    const oz = Math.max(0, Math.abs(dz) - HULL.halfLength)
    return ox * ox + oz * oz < PICKUP_RADIUS * PICKUP_RADIUS
  }
  return (
    Math.abs(dx) < HULL.halfWidth + TRAFFIC.halfWidth &&
    Math.abs(dz) < HULL.halfLength + TRAFFIC.halfLength
  )
}

// Simulate in road coordinates so a bend doesn't change lane widths or collision timing.
export class Driver {
  objects: (ReturnType<typeof course>[number] & { position: number; gone: boolean })[]
  distance = 0
  x = -2
  speed = 0
  steer = 0
  boost = 100
  boosting = false
  braking = false
  exhausted = false
  impact = 0
  pickups = 0
  finish = Infinity

  constructor(items: ReturnType<typeof course>) {
    this.objects = items.map((item) => ({ ...item, position: item.d, gone: false }))
  }

  step(input: Input, time: number, cue: (name: Cue) => void) {
    const dt = STEP
    this.braking = input.brake
    this.impact = Math.max(0, this.impact - dt)
    const gas = input.gas && !input.brake && this.impact < 0.25
    if (this.boost > 22) this.exhausted = false
    this.boosting = gas && input.nitro && this.speed > 7 && !this.exhausted
    this.boost = Math.max(0, Math.min(100, this.boost + (this.boosting ? -29 : 4) * dt))
    if (!this.boost) this.exhausted = true
    const acceleration = input.brake ? -40 : !gas ? -11 : this.boosting ? 31 : this.speed > 62 ? -17 : 18
    this.speed = Math.max(0, Math.min(85, this.speed + acceleration * dt))
    this.steer += (input.turn - this.steer) * 9 * dt
    const lateral = this.steer * Math.min(12, this.speed * 0.65)
    const target = Math.max(-6.95, Math.min(6.95, this.x + lateral * dt))
    if (Math.abs(target) >= 6.95 && lateral * target > 0) this.speed = Math.max(0, this.speed - 25 * dt)
    const before = this.distance
    this.x = target
    this.distance += this.speed * dt
    for (const o of this.objects) {
      if (o.gone || !o.speed) continue
      o.position = o.d + o.speed * time
      if (o.position >= FINISH) o.gone = true
    }
    for (const o of this.objects) {
      if (
        o.gone ||
        Math.abs(o.position - this.distance) > 5 ||
        !overlaps(this.x - o.x, this.distance - o.position, o.kind)
      )
        continue
      o.gone = true
      if (o.kind < 0) {
        this.pickups++
        this.boost = Math.min(100, this.boost + 18)
        cue('pickup')
      } else if (!this.impact) {
        this.impact = 0.65
        this.speed *= 0.36
        this.boosting = false
        cue('hit')
      }
    }
    if (this.distance >= FINISH) {
      this.finish = time - dt + (dt * (FINISH - before)) / (this.distance - before)
      this.distance = FINISH
    }
  }
}
