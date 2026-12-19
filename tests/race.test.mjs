import test from 'node:test'
import assert from 'node:assert/strict'
import { course, Driver, STEP, FINISH } from '../web/race.ts'

const gas = { gas: true, brake: false, nitro: true, turn: 0 }

test('same seed produces a fair course and identical finish times', () => {
  const items = course(1234, 2)
  assert.deepEqual(items, course(1234, 2))
  const drivers = [new Driver(items), new Driver(items)]
  for (let tick = 1; tick < 15000 && !Number.isFinite(drivers[0].finish); tick++) {
    for (const driver of drivers) driver.step(gas, tick * STEP, () => {})
  }
  assert.equal(drivers[0].distance, FINISH)
  assert.equal(drivers[0].finish, drivers[1].finish)
})

test('collision and pickup fire once and only for the moving player', () => {
  const items = [
    { d: 10, x: -2, speed: 0, kind: -1 },
    { d: 25, x: -2, speed: 17, kind: 1 },
  ]
  const a = new Driver(items),
    b = new Driver(items)
  const events = []
  for (let i = 1; i <= 550; i++) a.step(gas, i * STEP, (name) => events.push(name))
  assert.deepEqual(events, ['pickup', 'hit'])
  assert.equal(a.pickups, 1)
  assert.ok(b.objects.every((o) => !o.gone))
  assert.equal(b.pickups, 0)
})

test('edge constraint and braking at speed', () => {
  const driver = new Driver([])
  for (let i = 1; i <= 400; i++) driver.step({ ...gas, turn: 1 }, i * STEP, () => {})
  assert.ok(Math.abs(driver.x - 6.95) < 0.001)
  for (let i = 401; i <= 750; i++) driver.step({ ...gas, brake: true }, i * STEP, () => {})
  assert.equal(driver.speed, 0)
  assert.equal(driver.boosting, false)
})
