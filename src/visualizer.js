const TAU = Math.PI * 2;
const ACCENT = '255, 180, 84';
const RING_COUNT = 4;
const SPOKE_COUNT = 72;

/**
 * Draws the sound reception animation.
 * Rings and spokes follow the raw microphone level; the waveform in the centre
 * shows what is being sent to the headphones.
 */
export class Visualizer {
  #canvas;
  #ctx;
  #size = 0;
  #frame = 0;
  #level = 0;
  #input = null;
  #output = null;
  #inputWave;
  #inputSpectrum;
  #outputWave;

  constructor(canvas) {
    this.#canvas = canvas;
    this.#ctx = canvas.getContext('2d');
    new ResizeObserver(() => this.#resize()).observe(canvas);
    this.#resize();
  }

  start(inputAnalyser, outputAnalyser) {
    this.stop();
    this.#input = inputAnalyser;
    this.#output = outputAnalyser;
    this.#inputWave = new Uint8Array(inputAnalyser.fftSize);
    this.#inputSpectrum = new Uint8Array(inputAnalyser.frequencyBinCount);
    this.#outputWave = new Uint8Array(outputAnalyser.fftSize);
    this.#canvas.classList.remove('resting');
    this.#frame = requestAnimationFrame(this.#tick);
  }

  /** Cancels the frame loop and leaves one resting frame, pulsed by CSS. */
  stop() {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#input = this.#output = null;
    this.#level = 0;
    this.#canvas.classList.add('resting');
    this.#draw();
  }

  #tick = () => {
    this.#input.getByteTimeDomainData(this.#inputWave);
    this.#input.getByteFrequencyData(this.#inputSpectrum);
    this.#output.getByteTimeDomainData(this.#outputWave);

    let sum = 0;
    for (const sample of this.#inputWave) sum += ((sample - 128) / 128) ** 2;
    const rms = Math.sqrt(sum / this.#inputWave.length);
    // Square root lifts quiet sounds so they are still visible.
    const target = Math.min(1, Math.sqrt(rms) * 1.4);
    // Rise fast, fall slowly.
    this.#level += (target - this.#level) * (target > this.#level ? 0.5 : 0.12);

    this.#draw();
    this.#frame = requestAnimationFrame(this.#tick);
  };

  #resize() {
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    this.#size = this.#canvas.clientWidth;
    this.#canvas.width = this.#canvas.height = Math.round(this.#size * scale);
    this.#ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.#draw();
  }

  #draw() {
    const ctx = this.#ctx;
    const size = this.#size;
    const half = size / 2;
    const level = this.#level;
    const core = size * 0.17;

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(half, half);

    const glowRadius = half * (0.6 + 0.4 * level);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, glowRadius);
    glow.addColorStop(0, `rgba(${ACCENT}, ${0.12 + 0.4 * level})`);
    glow.addColorStop(1, `rgba(${ACCENT}, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowRadius, 0, TAU);
    ctx.fill();

    for (let i = 0; i < RING_COUNT; i++) {
      const radius = core + size * i * (0.035 + 0.045 * level);
      const fade = 1 - i / RING_COUNT;
      ctx.lineWidth = 1.5 + 3 * level * fade;
      ctx.strokeStyle = `rgba(${ACCENT}, ${(0.3 + 0.6 * level) * fade})`;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.stroke();
    }

    if (this.#input) {
      this.#drawSpokes(core);
      this.#drawWaveform(core);
    }
    ctx.restore();
  }

  #drawSpokes(core) {
    const ctx = this.#ctx;
    const maxLength = this.#size / 2 - core - 6;
    // The lower third of the spectrum holds nearly all everyday sound.
    const bins = Math.floor(this.#inputSpectrum.length / 3);

    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(${ACCENT}, 0.55)`;
    ctx.beginPath();
    for (let i = 0; i < SPOKE_COUNT; i++) {
      // Mirror left/right: low frequencies at the top, high at the bottom.
      const position = Math.min(i, SPOKE_COUNT - i) / (SPOKE_COUNT / 2);
      const value = this.#inputSpectrum[Math.floor(position * (bins - 1))] / 255;
      const length = value * value * maxLength;
      if (length < 1) continue;
      const angle = (i / SPOKE_COUNT) * TAU - Math.PI / 2;
      const x = Math.cos(angle);
      const y = Math.sin(angle);
      ctx.moveTo(x * (core + 4), y * (core + 4));
      ctx.lineTo(x * (core + 4 + length), y * (core + 4 + length));
    }
    ctx.stroke();
  }

  #drawWaveform(core) {
    const ctx = this.#ctx;
    const wave = this.#outputWave;
    const width = core * 1.7;
    const points = 96;

    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff3e0';
    ctx.beginPath();
    for (let i = 0; i <= points; i++) {
      const t = i / points;
      const sample = (wave[Math.floor(t * (wave.length - 1))] - 128) / 128;
      // Taper towards the ends so the line stays inside the core ring.
      const y = sample * core * 0.85 * Math.sin(t * Math.PI);
      ctx.lineTo((t - 0.5) * width, y);
    }
    ctx.stroke();
  }
}
