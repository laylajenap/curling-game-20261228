// Loch Frost Curling — synthesized sound, WebAudio only.
// No audio files: a slide rumble pitched by speed, a collision click,
// brush noise while sweeping, and a short chime when an end is scored.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideGain = null;
    this.slideSource = null;
    this.brushGain = null;
    this.brushSource = null;
  }

  /** Create the context on first user gesture (browsers require it). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.buildLoops();
  }

  /** A reusable looped noise buffer for rumble and brush sounds. */
  noiseBuffer(seconds) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  buildLoops() {
    const ctx = this.ctx;
    // Slide rumble: brown-ish noise through a lowpass, gain follows speed.
    this.slideSource = ctx.createBufferSource();
    this.slideSource.buffer = this.noiseBuffer(2);
    this.slideSource.loop = true;
    const slideFilter = ctx.createBiquadFilter();
    slideFilter.type = 'lowpass';
    slideFilter.frequency.value = 320;
    this.slideGain = ctx.createGain();
    this.slideGain.gain.value = 0;
    this.slideSource.connect(slideFilter);
    slideFilter.connect(this.slideGain);
    this.slideGain.connect(ctx.destination);
    this.slideSource.start();
    // Brush noise: brighter band-passed noise while sweeping.
    this.brushSource = ctx.createBufferSource();
    this.brushSource.buffer = this.noiseBuffer(1);
    this.brushSource.loop = true;
    this.brushSource.playbackRate.value = 1.7;
    const brushFilter = ctx.createBiquadFilter();
    brushFilter.type = 'bandpass';
    brushFilter.frequency.value = 2400;
    brushFilter.Q.value = 0.8;
    this.brushGain = ctx.createGain();
    this.brushGain.gain.value = 0;
    this.brushSource.connect(brushFilter);
    brushFilter.connect(this.brushGain);
    this.brushGain.connect(ctx.destination);
    this.brushSource.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.ctx) {
      this.slide(0);
      this.brush(false);
    }
  }

  /** Slide rumble volume follows the fastest moving stone (0 = silent). */
  slide(speed) {
    if (!this.ctx || !this.slideGain) return;
    const target = this.muted ? 0 : Math.min(0.16, speed / 3200);
    this.slideGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
  }

  /** Brush noise on/off while sweeping. */
  brush(on) {
    if (!this.ctx || !this.brushGain) return;
    const target = on && !this.muted ? 0.12 : 0;
    this.brushGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
  }

  /** Short click when two stones collide; intensity 0..1. */
  collide(intensity) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1900, t);
    osc.frequency.exponentialRampToValueAtTime(700, t + 0.05);
    const g = ctx.createGain();
    const vol = 0.12 + 0.25 * Math.min(1, intensity);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /** A soft wooden knock when a stone is delivered. */
  knock() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  /** Rising chime when an end is scored. */
  chime() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }
}
