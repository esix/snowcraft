// Keep the same headroom at 100% as when the mixer had a fixed output level.
const MAX_GAIN = 0.6;

async function loadClip(context, src) {
  const response = await fetch(src);
  if (!response.ok) throw new Error(`Sound request failed (${response.status})`);
  return context.decodeAudioData(await response.arrayBuffer());
}

export class SoundMixer {
  #level = 100;
  #muted = false;
  clips = new Map();
  active = new Map();

  get volume() {
    return this.#muted ? 0 : this.#level;
  }

  set volume(percent) {
    if (!Number.isFinite(percent)) return;
    const level = Math.min(100, Math.max(0, Math.round(percent)));
    // Moving the slider to zero keeps the last audible setting for unmute.
    if (level > 0) this.#level = level;
    this.muted = level === 0;
  }

  get muted() {
    return this.#muted;
  }

  set muted(value) {
    this.#muted = Boolean(value);
    // Smooth the change to avoid clicks, including during an active sound.
    this.master?.gain.setTargetAtTime(MAX_GAIN * this.volume / 100, this.context.currentTime, 0.005);
  }

  init() {
    if (this.context || !globalThis.AudioContext) return;
    const context = new AudioContext();
    this.context = context;

    // Several effects already peak at full scale on their own.
    this.output = context.createDynamicsCompressor();
    this.output.threshold.value = -8;
    this.output.knee.value = 8;
    this.master = context.createGain();
    this.master.gain.value = MAX_GAIN * this.volume / 100;
    this.output.connect(this.master).connect(context.destination);
  }

  unlock() {
    if (this.muted) return;
    this.init();
    if (this.context && this.context.state !== "running") {
      this.context.resume().catch(() => {}); // Retry on the next gesture.
    }
  }

  async play(src) {
    if (this.muted || !src) return;
    this.init();
    const context = this.context;
    // Don't queue old sounds for the first user gesture.
    if (context?.state !== "running") return;

    // Share the decode even for simultaneous requests. Each play has its own timeline.
    let clip = this.clips.get(src);
    if (!clip) {
      clip = loadClip(context, src);
      this.clips.set(src, clip);
    }
    const source = context.createBufferSource();
    this.active.set(source, src);
    try {
      const buffer = await clip;
      // The game may have stopped while this clip was loading.
      if (!this.active.has(source) || context.state !== "running") {
        this.active.delete(source);
        return;
      }
      source.buffer = buffer;
      source.connect(this.output);
      source.onended = () => this.active.delete(source);
      source.start();
    } catch {
      this.active.delete(source);
      this.clips.delete(src);
    }
  }

  isPlaying(src) {
    return this.context?.state === "running" && [...this.active.values()].includes(src);
  }

  stop() {
    for (const source of this.active.keys()) {
      if (source.buffer) source.stop();
    }
    this.active.clear();
    this.context?.close();
    this.context = null;
    this.output = null;
    this.master = null;
  }
}
