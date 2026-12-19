type State = 'menu' | 'race' | 'paused' | 'finish' | 'countdown'
type Cue = 'hit' | 'pickup' | 'tick' | 'go' | 'finish' | 'horn' | 'select'

// Four bars at 120 BPM. Each voice fades out inside its subdivision.
function menuLoop(ctx: AudioContext): AudioBuffer {
  const rate = 24000
  const buffer = ctx.createBuffer(1, rate * 8, rate)
  const samples = buffer.getChannelData(0)
  const tau = 2 * Math.PI
  const roots = [110, 87.307, 130.813, 98]
  const notes = [0, 7, 12, 7, 15, 12, 7, 19]
  for (let step = 0; step < 32; step++) {
    const root = roots[step >> 3]!
    const offset = notes[step % 8]!
    const arp = root * 2 ** (1 + (offset === 15 && step >= 8 ? 16 : offset) / 12)
    for (let i = 0; i < rate / 4; i++) {
      const t = i / rate
      const beat = t + (step % 2) * 0.25
      const pluck = Math.sin(tau * arp * t) + 0.25 * Math.sin(2 * tau * arp * t)
      const kick = Math.sin(tau * (48 * beat + 2.5 * (1 - Math.exp(-35 * beat))))
      const bass = Math.sin((tau * root * beat) / 2)
      const hat = step % 2 ? (Math.random() - 0.5) * Math.exp(-65 * t) : 0
      samples[(step * rate) / 4 + i] =
        (0.23 * pluck * Math.exp(-13 * t) + 0.22 * hat) * Math.min(1, t * 250, (0.25 - t) * 100) +
        (0.46 * kick * Math.exp(-19 * beat) + 0.3 * bass * (1 - Math.exp(-12 * beat))) *
          Math.min(1, (0.5 - beat) * 10)
    }
  }
  return buffer
}

function createAudio(ctx: AudioContext) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)

  function channel(source: AudioNode) {
    const gain = ctx.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(master)
    return gain.gain
  }

  function loop(buffer: AudioBuffer) {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.start()
    return source
  }

  const music = channel(loop(menuLoop(ctx)))
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const air = loop(noise)

  function filter(type: BiquadFilterType, hz: number, q: number) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    return node
  }

  const exhaust = filter('lowpass', 300, 0)
  const engine = channel(exhaust)
  const motor = ctx.createOscillator()
  motor.type = 'sawtooth'
  const firing = ctx.createOscillator()
  firing.type = 'triangle'
  for (const voice of [motor, firing]) {
    voice.connect(exhaust)
    voice.start()
  }

  const wind = channel(air.connect(filter('lowpass', 850, 0)))
  const tires = filter('bandpass', 1300, 15)
  const squeal = channel(air.connect(tires))
  const boost = channel(air.connect(filter('bandpass', 2200, 0.9)))
  return { ctx, master, noise, music, engine, motor, firing, exhaust, wind, tires, squeal, boost }
}

export class Sound {
  private audio?: ReturnType<typeof createAudio>
  private volume = 0.5

  unlock(): void {
    if (typeof AudioContext === 'undefined') return
    const audio = (this.audio ??= createAudio(new AudioContext()))
    audio.master.gain.setTargetAtTime(this.volume, audio.ctx.currentTime, 0.015)
    if (audio.ctx.state !== 'running') void audio.ctx.resume().catch(() => {})
  }

  update(speed: number, boost: boolean, steering: number, state: State, volume: number): void {
    this.volume = volume
    const a = this.audio
    if (!a) return
    const now = a.ctx.currentTime
    const racing = state === 'race'
    const velocity = speed / 85
    // Drop revs on upshifts, then hold the final gear through top speed.
    const gear = Math.min(5, Math.floor(speed / 15))
    const hz = 36 + speed * 3.4 - gear * 31 + (boost ? 18 : 0)
    const slip = Math.max(0, Math.abs(steering) * velocity - 0.24)
    a.master.gain.setTargetAtTime(volume, now, 0.015)
    a.music.setTargetAtTime(state === 'menu' ? 0.17 : 0, now, 0.08)
    a.motor.frequency.setTargetAtTime(hz, now, 0.055)
    a.firing.frequency.setTargetAtTime(hz * 2.013, now, 0.045)
    a.exhaust.frequency.setTargetAtTime(hz * 5, now, 0.06)
    a.engine.setTargetAtTime(racing || state === 'countdown' ? 0.047 + velocity * 0.032 : 0, now, 0.035)
    a.wind.setTargetAtTime(racing ? velocity ** 2 * 0.09 : 0, now, 0.12)
    a.tires.frequency.setTargetAtTime(1050 + slip * 850, now, 0.04)
    a.squeal.setTargetAtTime(racing ? slip * 0.31 : 0, now, 0.04)
    a.boost.setTargetAtTime(racing && boost ? 0.105 : 0, now, 0.045)
  }

  cue(name: Cue): void {
    const a = this.audio
    if (!a || !this.volume) return
    const { ctx, master, noise } = a
    const now = ctx.currentTime
    function play(source: AudioScheduledSourceNode, delay: number, duration: number, level: number) {
      const start = now + delay
      const gain = ctx.createGain()
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(level, start + 0.005)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      source.connect(gain).connect(master)
      source.start(start)
      source.stop(start + duration)
    }
    function tone(hz: number, delay: number, duration: number, end = hz) {
      const voice = ctx.createOscillator()
      voice.type = 'triangle'
      voice.frequency.setValueAtTime(hz, now + delay)
      voice.frequency.exponentialRampToValueAtTime(end, now + delay + duration)
      play(voice, delay, duration, 0.14)
    }
    switch (name) {
      case 'hit': {
        const crash = ctx.createBufferSource()
        crash.buffer = noise
        play(crash, 0, 0.24, 0.115)
        tone(135, 0, 0.32, 32)
        break
      }
      case 'pickup':
        tone(740, 0, 0.18)
        tone(1109, 0.07, 0.26)
        break
      case 'tick':
        tone(660, 0, 0.19)
        break
      case 'go':
        tone(1320, 0, 0.55)
        tone(990, 0, 0.45)
        break
      case 'finish':
        ;[523, 659, 784, 1047].forEach((hz, i) => tone(hz, i * 0.13, 0.62))
        break
      case 'horn':
        tone(370, 0, 0.55)
        tone(466, 0, 0.55)
        break
      case 'select':
        tone(480, 0, 0.13, 860)
        break
    }
  }
}
