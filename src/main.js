import { AudioEngine } from './audioEngine.js';
import { setUpInstall } from './install.js';
import { Visualizer } from './visualizer.js';

const $ = (id) => document.getElementById(id);
const badge = $('offline-badge');
const status = $('status');
const toggle = $('toggle');
const deviceSelect = $('device');
const refreshButton = $('refresh');
const volume = $('volume');
const volumeValue = $('volume-value');

const engine = new AudioEngine();
const visualizer = new Visualizer($('visualizer'));

const VIEW = {
  stopped: { button: 'Start Live Listening', status: 'Ready' },
  starting: { button: 'Starting…', status: 'Connecting to the microphone…' },
  running: { button: 'Stop Live Listening', status: 'Listening live' },
  suspended: { button: 'Resume Live Listening', status: 'Audio was paused by your device' },
};

function setStatus(text, tone = 'normal') {
  status.textContent = text;
  status.dataset.tone = tone;
}

function describeError(error) {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access is blocked. Allow it in your browser or device settings, then try again.';
    case 'NotFoundError':
      return 'No microphone found. Plug one in and try again.';
    case 'OverconstrainedError':
      return 'That microphone is not available. Choose another one.';
    case 'NotReadableError':
    case 'AbortError':
      return 'The microphone could not be opened. Close other apps using it and try again.';
    default:
      return `Could not start audio. ${error?.message ?? ''}`.trim();
  }
}

/** Runs an audio action and reports any failure in the status line. */
async function attempt(action) {
  try {
    await action();
  } catch (error) {
    console.error(error);
    setStatus(describeError(error), 'error');
  }
}

// --- Microphone list -------------------------------------------------------

const DEVICE_KEY = 'preferred-microphone';

// Storage can throw when the browser blocks site data.
function getPreferredDevice() {
  try {
    return localStorage.getItem(DEVICE_KEY) ?? '';
  } catch {
    return '';
  }
}

function setPreferredDevice(id) {
  try {
    localStorage.setItem(DEVICE_KEY, id);
  } catch {
    // The choice still applies to this session.
  }
}

// Browsers hide device ids and names until microphone access is granted.
let devicesKnown = false;

async function refreshDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const inputs = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
  devicesKnown = inputs.length > 0;

  deviceSelect.replaceChildren(
    new Option('Default microphone', ''),
    ...inputs.map((d, i) => new Option(d.label || `Microphone ${i + 1}`, d.deviceId)),
  );
  // While listening, show the microphone really in use.
  const wanted = engine.activeDeviceId || getPreferredDevice();
  deviceSelect.value = inputs.some((d) => d.deviceId === wanted) ? wanted : '';
}

async function startListening() {
  if (devicesKnown) {
    await engine.start(deviceSelect.value);
    return;
  }
  // Names are still hidden, so try the remembered microphone blind.
  const preferred = getPreferredDevice();
  try {
    await engine.start(preferred);
  } catch (error) {
    if (!preferred || !['OverconstrainedError', 'NotFoundError'].includes(error.name)) throw error;
    await engine.start();
  }
}

// --- Wiring ----------------------------------------------------------------

engine.onStateChange = (state) => {
  toggle.dataset.state = state;
  toggle.textContent = VIEW[state].button;
  toggle.disabled = state === 'starting';
  deviceSelect.disabled = refreshButton.disabled = state === 'starting';
  setStatus(VIEW[state].status);

  if (state === 'running') visualizer.start(engine.inputAnalyser, engine.outputAnalyser);
  else visualizer.stop();

  if (state !== 'starting') refreshDevices().catch(console.error);
};

engine.onInputLost = () => setStatus('The microphone was disconnected.', 'error');

volume.addEventListener('input', () => {
  volumeValue.textContent = `${volume.value}%`;
  engine.setVolume(volume.value / 100);
});

if (navigator.mediaDevices?.getUserMedia) {
  toggle.addEventListener('click', () =>
    attempt(async () => {
      if (engine.state === 'running') engine.stop();
      else if (engine.state === 'suspended') await engine.resume();
      else await startListening();
    }),
  );

  deviceSelect.addEventListener('change', () => {
    const id = deviceSelect.value;
    setPreferredDevice(id);
    if (engine.state !== 'stopped') attempt(() => engine.switchInput(id));
  });

  refreshButton.addEventListener('click', () =>
    attempt(async () => {
      await refreshDevices();
      if (devicesKnown || engine.state !== 'stopped') return;
      // Ask for access once so the browser reveals the microphone names.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      await refreshDevices();
    }),
  );

  navigator.mediaDevices.addEventListener('devicechange', () => {
    refreshDevices().catch(console.error);
  });
  refreshDevices().catch(console.error);
} else {
  toggle.disabled = refreshButton.disabled = deviceSelect.disabled = true;
  setStatus('Microphone access needs a secure (https://) address.', 'error');
}

setUpInstall({ button: $('install'), guide: $('install-guide') });

// --- Offline support -------------------------------------------------------

function setBadge(state, text) {
  badge.dataset.state = state;
  badge.textContent = text;
}

async function enableOffline() {
  if (!import.meta.env.PROD) {
    setBadge('pending', 'Dev mode');
    return;
  }
  if (!('serviceWorker' in navigator)) {
    setBadge('error', 'Offline unavailable');
    return;
  }
  // `ready` resolves only once a worker has installed, i.e. cached every asset.
  // It never rejects, so registration failures are handled separately. Offline
  // launches may fail the update check while an installed worker is serving.
  navigator.serviceWorker.ready.then(() => setBadge('ready', 'Offline Ready'));
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
  } catch (error) {
    console.error(error);
    if (!navigator.serviceWorker.controller) setBadge('error', 'Offline unavailable');
  }
}

enableOffline();
