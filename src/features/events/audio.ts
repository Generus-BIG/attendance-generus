let context: AudioContext | undefined
export function enableAudio() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  void context.resume()
}
export function effect(duration: number, frequency: number) {
  if (!context || context.state !== 'running') return
  const osc = context.createOscillator(),
    gain = context.createGain(),
    now = context.currentTime
  osc.type = 'triangle'
  osc.frequency.setValueAtTime(frequency, now)
  osc.frequency.exponentialRampToValueAtTime(frequency * 0.28, now + duration)
  gain.gain.setValueAtTime(0.1, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  osc.connect(gain).connect(context.destination)
  osc.start()
  osc.stop(now + duration)
}
