import { Sound } from './audio'
import { Driver, FINISH, STEP, course, type Mode } from './race'
import { createView, colors } from './view'

const el = (id: string) => document.getElementById(id)!
const panel = el('panel') as HTMLDialogElement
const countMain = document.createElement('span')
const countHelp = document.createElement('small')
countHelp.hidden = true
let shownCount = ''

function buildHud(root: HTMLElement) {
  const small = document.createElement('small')
  const speed = document.createElement('b')
  const dist = document.createElement('span')
  const gap = document.createElement('span')
  const bar = document.createElement('progress')
  bar.max = FINISH
  const boost = document.createElement('span')
  const cells = document.createElement('span')
  const boostBar = document.createElement('progress')
  boostBar.max = 100
  root.append(
    small,
    document.createElement('br'),
    speed,
    ' km/h',
    document.createElement('br'),
    dist,
    gap,
    bar,
    document.createElement('br'),
    'BOOST ',
    boost,
    '% / ',
    cells,
    ' cells',
    boostBar,
  )
  const last = { small: '', speed: '', dist: '', gap: '', boost: '', cells: '', bar: -1, boostBar: -1 }
  const setText = (node: HTMLElement, key: 'small' | 'speed' | 'dist' | 'gap' | 'boost' | 'cells', text: string) => {
    if (last[key] !== text) {
      last[key] = text
      node.textContent = text
    }
  }
  return {
    update(
      smallText: string,
      speedText: string,
      distText: string,
      gapText: string,
      boostText: string,
      cellsText: string,
      barValue: number,
      boostValue: number,
    ) {
      setText(small, 'small', smallText)
      setText(speed, 'speed', speedText)
      setText(dist, 'dist', distText)
      setText(gap, 'gap', gapText)
      setText(boost, 'boost', boostText)
      setText(cells, 'cells', cellsText)
      if (last.bar !== barValue) {
        last.bar = barValue
        bar.value = barValue
      }
      if (last.boostBar !== boostValue) {
        last.boostBar = boostValue
        boostBar.value = boostValue
      }
    },
  }
}

const hudRefs = [buildHud(el('left')), buildHud(el('right'))]
const audio = new Sound()
const keys = new Set<string>()
const volume = el('volume') as HTMLInputElement
const difficulty = el('difficulty') as HTMLSelectElement
const quality = el('quality') as HTMLSelectElement
const shake = el('shake') as HTMLInputElement
const touch = matchMedia('(pointer:coarse)').matches
let state: 'menu' | 'race' | 'countdown' | 'finish' | 'paused' = 'menu'
let mode: Mode = 'solo'
let drivers: Driver[] = []
let view: ReturnType<typeof createView>
let seed = 0,
  time = 0,
  paint = 0,
  accumulator = 0,
  previous = 0,
  lastHud = 0,
  lastAudio = 0,
  lastDraw = 0
let hood = false

function read(key: string, fallback: number) {
  try {
    const value = Number(localStorage.getItem('coast.' + key))
    return Number.isFinite(value) && value > 0 ? value : fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: number) {
  try {
    localStorage.setItem('coast.' + key, String(value))
  } catch {
    /* Storage may be disabled. */
  }
}
function recordKey() {
  return 'solo.' + difficulty.selectedIndex
}
function choose(next: Mode) {
  mode = next
  document
    .querySelectorAll<HTMLElement>('[data-mode]')
    .forEach((b) => b.classList.toggle('active', b.dataset.mode === mode))
  el('hint').textContent =
    mode === 'solo'
      ? 'Time trial  /  Collect energy. Dodge traffic.'
      : mode === 'duel'
        ? 'Two players  /  Split-screen chase cameras.'
        : 'Two players  /  Overhead split screen.'
  const record = read(recordKey(), 0)
  el('best').textContent =
    mode === 'solo' ? (record ? `Best  ${record.toFixed(2)} s` : 'Solo  /  1P') : 'Local  /  2P'
}
function selectPaint(index: number) {
  paint = index
  Array.from(el('paints').children).forEach((b, i) => b.classList.toggle('active', i === index))
  save('paint', paint + 1)
}
function dialog(title: string, details: string) {
  keys.clear()
  el('title').textContent = title
  el('details').textContent = details
  el('options').hidden = state !== 'menu'
  el('resume').hidden = state === 'finish'
  el('resume').textContent = state === 'menu' ? 'Done' : 'Resume'
  el('retry').hidden = el('back').hidden = state === 'menu'
  panel.showModal()
}
function pause() {
  if (state !== 'race' && state !== 'countdown') return
  state = 'paused'
  dialog('Paused', `R  Restart    /    Esc  Main menu\nH  Horn    /    C  Change chase camera`)
}
function resume() {
  panel.close()
  if (state === 'paused') state = time < 0 ? 'countdown' : 'race'
  previous = performance.now()
  lastHud = 0
}
function reset() {
  panel.close()
  drivers = []
  keys.clear()
  accumulator = 0
  hood = false
  countMain.textContent = ''
  countHelp.hidden = true
  shownCount = ''
}
function menu() {
  reset()
  state = 'menu'
  el('menu').hidden = false
  el('hud').hidden = el('touch').hidden = true
  choose(mode)
}
function start(retry = false) {
  reset()
  if (!retry) seed = Math.floor(Math.random() * 2 ** 32)
  const items = course(seed, difficulty.selectedIndex)
  drivers = [new Driver(items)]
  if (mode !== 'solo') drivers.push(new Driver(items))
  state = 'countdown'
  time = -3
  el('menu').hidden = true
  el('hud').hidden = false
  el('right').hidden = mode === 'solo'
  el('touch').hidden = !touch || mode !== 'solo'
  countHelp.textContent =
    mode === 'solo'
      ? touch
        ? 'Hold GAS to accelerate'
        : 'WASD or arrows  /  Shift boost  /  C camera'
      : 'P1  WASD + L Shift     /     P2  Arrows + R Shift'
  previous = performance.now()
  hud()
  lastHud = previous
  audio.cue('tick')
}
function finish() {
  state = 'finish'
  time = Math.min(...drivers.map((c) => c.finish))
  let title = 'Finish'
  if (drivers.length === 2) {
    const diff = drivers[0].finish - drivers[1].finish
    title = Math.abs(diff) < 0.0001 ? 'Draw' : diff < 0 ? 'P1 wins' : 'P2 wins'
  } else if (time < read(recordKey(), Infinity)) {
    save(recordKey(), time)
    title = 'New best'
  }
  audio.cue('finish')
  dialog(
    title,
    `${time.toFixed(2)} seconds\n` +
      drivers
        .map((car, i) => `P${i + 1}    ${Math.floor(car.distance)} m    /    ${car.pickups} pickups`)
        .join('\n'),
  )
}
function input(i: number) {
  const held = (a: string, b: string) =>
    (i === 0 && keys.has(a)) || ((i === 1 || mode === 'solo') && keys.has(b))
  return {
    gas: held('KeyW', 'ArrowUp'),
    brake: held('KeyS', 'ArrowDown'),
    nitro: held('ShiftLeft', 'ShiftRight'),
    turn: Number(held('KeyD', 'ArrowRight')) - Number(held('KeyA', 'ArrowLeft')),
  }
}
function step() {
  const old = time
  time += STEP
  if (state === 'countdown') {
    if (time >= -1e-7) {
      state = 'race'
      time = 0
      audio.cue('go')
    } else if (Math.ceil(old) !== Math.ceil(time)) audio.cue('tick')
    return
  }
  drivers.forEach((car, i) => car.step(input(i), time, (name) => audio.cue(name)))
  if (drivers.some((c) => Number.isFinite(c.finish))) finish()
}
function hud() {
  const main = time < 0 ? String(Math.ceil(-time)) : time < 0.65 ? 'GO' : ''
  if (main !== shownCount) {
    shownCount = main
    countMain.textContent = main
  }
  countHelp.hidden = !(time < 0)
  drivers.forEach((car, i) => {
    const gap =
      drivers.length === 1 ? '' : ` \u00b7 ${Math.round(car.distance - drivers[1 - i].distance)} m gap`
    hudRefs[i].update(
      `P${i + 1} \u00a0 ${Math.max(0, time).toFixed(2)} s`,
      String(Math.round(car.speed * 3.6)),
      `${Math.ceil(FINISH - car.distance)} m left`,
      gap,
      String(Math.round(car.boost)),
      String(car.pickups),
      Math.round(car.distance),
      Math.round(car.boost),
    )
  })
}
function frame(now: number) {
  const dt = Math.max(0, Math.min(0.1, (now - previous) / 1000))
  previous = now
  if (state === 'race' || state === 'countdown') {
    accumulator += dt
    while (accumulator >= STEP && !panel.open) {
      step()
      accumulator -= STEP
    }
    if (now - lastHud >= 50) {
      hud()
      lastHud = now
    }
  }
  const car = drivers[0]
  if (now - lastAudio >= 50) {
    audio.update(car?.speed ?? 0, !!car?.boosting, car?.steer ?? 0, state, volume.valueAsNumber / 100)
    lastAudio = now
  }
  if (state === 'menu') {
    if (now - lastDraw >= 33) {
      view.draw(drivers, mode, paint, now / 1000, shake.checked, hood)
      lastDraw = now
    }
  } else if (state !== 'paused') {
    view.draw(drivers, mode, paint, time, shake.checked, hood)
    lastDraw = now
  }
  requestAnimationFrame(frame)
}

async function init() {
  el('count').append(countMain, countHelp)
  view = createView(el('game') as HTMLCanvasElement)
  volume.value = String(read('volume', 46) - 1)
  difficulty.selectedIndex = Math.min(2, read('traffic', 2) - 1)
  quality.selectedIndex = read('graphics', touch ? 1 : 2) - 1
  shake.checked = read('shake', 2) === 2
  view.resize(quality.selectedIndex === 1)
  volume.oninput = () => save('volume', Number(volume.value) + 1)
  difficulty.onchange = () => {
    save('traffic', difficulty.selectedIndex + 1)
    choose(mode)
  }
  shake.onchange = () => save('shake', Number(shake.checked) + 1)
  quality.onchange = () => {
    save('graphics', quality.selectedIndex + 1)
    view.resize(quality.selectedIndex === 1)
  }
  el('fullscreen').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  colors.forEach((color, i) => {
    const button = document.createElement('button')
    button.style.background = color
    button.ariaLabel = ['Vermilion', 'Azure', 'Pearl', 'Lime', 'Indigo'][i]
    button.onclick = () => selectPaint(i)
    el('paints').append(button)
  })
  selectPaint((read('paint', 1) - 1) % colors.length)
  document
    .querySelectorAll<HTMLElement>('[data-mode]')
    .forEach((b) => (b.onclick = () => choose(b.dataset.mode as Mode)))
  el('start').onclick = () => start()
  el('settings').onclick = () => dialog('Settings', '')
  el('pause').onclick = pause
  el('resume').onclick = resume
  el('back').onclick = menu
  el('retry').onclick = () => start(true)
  panel.oncancel = (event) => {
    event.preventDefault()
    state === 'menu' ? resume() : menu()
  }
  window.addEventListener('pointerdown', () => audio.unlock())
  window.addEventListener('blur', () => {
    keys.clear()
    pause()
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return
    audio.unlock()
    if (state === 'menu') {
      if (!panel.open && e.code === 'Enter' && document.activeElement === document.body) start()
      return
    }
    if (e.code === 'Escape') {
      e.preventDefault()
      panel.open ? menu() : pause()
    } else if (e.code === 'KeyR') start(true)
    else if (e.code === 'KeyP') state === 'paused' ? resume() : pause()
    else if (!panel.open) {
      keys.add(e.code)
      if (e.code === 'KeyC') hood = !hood
      if (e.code === 'KeyH') audio.cue('horn')
    }
  })
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((button) => {
    button.onpointerdown = (e) => {
      button.setPointerCapture(e.pointerId)
      keys.add(button.dataset.key!)
    }
    button.onlostpointercapture = () => keys.delete(button.dataset.key!)
  })
  menu()
  frame(performance.now())
  el('loading').hidden = true
}
init().catch((error) => {
  console.error(error)
  el('loading').textContent =
    'Unable to start 3D. Enable WebGL 2 and hardware acceleration, then reload.'
})
