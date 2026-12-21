/**
 * Owns the microphone stream and the Web Audio graph:
 *
 *   source -> [effects] -> gain -> outputAnalyser -> destination
 *          \-> inputAnalyser (tap: raw mic level, unaffected by volume)
 *
 * To add DSP later, pass `createEffects`: a (possibly async) function that takes
 * the AudioContext and returns the AudioNodes to chain, in order.
 *
 * States: 'stopped' | 'starting' | 'running' | 'suspended'
 */
export class AudioEngine {
  onStateChange = () => {};
  /** Called when the microphone disappears while in use. */
  onInputLost = () => {};

  state = 'stopped';
  inputAnalyser = null;
  outputAnalyser = null;

  #createEffects;
  #context = null;
  #stream = null;
  #source = null;
  #effects = [];
  #gain = null;
  #volume = 1;
  // Bumped by every start/switch/stop so stale async work can detect it lost.
  #generation = 0;

  constructor({ createEffects = () => [] } = {}) {
    this.#createEffects = createEffects;
  }

  /** The id of the microphone actually in use, or '' when there is none. */
  get activeDeviceId() {
    return this.#stream?.getAudioTracks()[0]?.getSettings().deviceId ?? '';
  }

  /** Must be called directly from a tap/click (iOS requirement). */
  async start(deviceId = '') {
    this.stop();
    const generation = ++this.#generation;
    this.#setState('starting');

    try {
      const context = new AudioContext({ latencyHint: 'interactive' });
      this.#context = context;
      // Unlock inside the gesture, before anything is awaited.
      context.resume().catch(() => {});
      context.onstatechange = () => this.#syncState();

      const effects = await this.#createEffects(context);
      if (generation !== this.#generation) return;

      this.#effects = effects;
      this.#gain = new GainNode(context, { gain: this.#volume });
      this.outputAnalyser = new AnalyserNode(context, { fftSize: 1024 });
      this.inputAnalyser = new AnalyserNode(context, {
        fftSize: 1024,
        smoothingTimeConstant: 0.7,
      });

      const chain = [...effects, this.#gain, this.outputAnalyser, context.destination];
      for (let i = 1; i < chain.length; i++) chain[i - 1].connect(chain[i]);

      await this.#openInput(deviceId, generation);
    } catch (error) {
      if (generation !== this.#generation) return;
      this.stop();
      throw error;
    }
  }

  /** Swap microphones without rebuilding the rest of the graph. */
  async switchInput(deviceId) {
    if (!this.#context) return;
    const generation = ++this.#generation;
    // iOS allows one live capture at a time, so release the old one first.
    this.#closeInput();
    this.#setState('starting');
    try {
      await this.#openInput(deviceId, generation);
    } catch (error) {
      if (generation !== this.#generation) return;
      this.stop();
      throw error;
    }
  }

  /** One-tap recovery after iOS interrupts audio. Call from a tap/click. */
  async resume() {
    const context = this.#context;
    if (!context) return;
    const generation = this.#generation;
    const deviceId = this.activeDeviceId;

    // resume() can stay pending forever after an iOS interruption.
    await Promise.race([
      context.resume().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ]);
    if (generation !== this.#generation) return;

    const track = this.#stream?.getAudioTracks()[0];
    const healthy =
      context.state === 'running' && track?.readyState === 'live' && !track.muted;
    if (healthy) this.#syncState();
    else await this.start(deviceId);
  }

  stop() {
    this.#generation++;
    this.#closeInput();
    if (this.#context) {
      this.#context.onstatechange = null;
      this.#context.close().catch(() => {});
    }
    this.#context = null;
    this.#effects = [];
    this.#gain = null;
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.#setState('stopped');
  }

  /** @param {number} volume 0 to 2, where 1 is unity gain */
  setVolume(volume) {
    this.#volume = volume;
    // Short ramp avoids clicks while dragging the slider.
    this.#gain?.gain.setTargetAtTime(volume, this.#context.currentTime, 0.015);
  }

  async #openInput(deviceId, generation) {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    if (generation !== this.#generation) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    this.#stream = stream;
    this.#source = this.#context.createMediaStreamSource(stream);
    this.#source.connect(this.#effects[0] ?? this.#gain);
    this.#source.connect(this.inputAnalyser);

    // Fires on unplug or revoked permission, not on our own track.stop().
    stream.getAudioTracks()[0].onended = () => {
      if (this.#stream !== stream) return;
      this.stop();
      this.onInputLost();
    };
    this.#syncState();
  }

  #closeInput() {
    this.#source?.disconnect();
    this.#stream?.getTracks().forEach((track) => track.stop());
    this.#source = null;
    this.#stream = null;
  }

  #syncState() {
    if (!this.#context || !this.#source) return;
    // iOS reports 'interrupted' as well as 'suspended'.
    this.#setState(this.#context.state === 'running' ? 'running' : 'suspended');
  }

  #setState(state) {
    if (state === this.state) return;
    this.state = state;
    this.onStateChange(state);
  }
}
