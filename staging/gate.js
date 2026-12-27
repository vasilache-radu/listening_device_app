// Password screen for the staging build, injected by vite.config.js.
// It only keeps casual visitors out: the site is static and the repository is public.
import { existsSync, readFileSync } from 'node:fs';

const FILE = new URL('./password.json', import.meta.url);

function gate(secret) {
  const KEY = 'staging-unlock';
  const dialog = document.createElement('dialog');
  dialog.style.cssText =
    'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;' +
    'background:#0d0f12;color:#e8eaed;font:16px system-ui,sans-serif;display:grid;place-content:center';
  dialog.innerHTML =
    '<form style="display:grid;gap:12px;width:min(280px,80vw)"><label for="staging-password">Staging password</label>' +
    '<input id="staging-password" type="password" autocomplete="current-password" required ' +
    'style="font:inherit;padding:10px"><button style="font:inherit;padding:10px">Open</button>' +
    '<p role="alert" style="margin:0;min-height:1.2em"></p></form>';
  const [form, input, message] = ['form', 'input', 'p'].map((tag) => dialog.querySelector(tag));

  if (secret && localStorage.getItem(KEY) === secret.hash) return;

  let open = false;
  // Escape must not dismiss the screen.
  dialog.addEventListener('cancel', (event) => event.preventDefault());
  dialog.addEventListener('close', () => open || dialog.showModal());
  document.body.append(dialog);
  dialog.showModal();
  if (!secret) message.textContent = 'No staging password is set yet.';

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!secret) return;
    const bytes = (hex) => Uint8Array.from(hex.match(/../g), (pair) => parseInt(pair, 16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(input.value), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: bytes(secret.salt), iterations: secret.iterations },
      key,
      256,
    );
    const hex = Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== secret.hash) {
      message.textContent = 'Wrong password.';
      return;
    }
    localStorage.setItem(KEY, hex);
    open = true;
    dialog.close();
    dialog.remove();
  });
}

export function stagingGate() {
  return {
    name: 'staging-gate',
    transformIndexHtml() {
      const secret = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : null;
      return [{ tag: 'script', children: `(${gate})(${JSON.stringify(secret)});`, injectTo: 'body' }];
    },
  };
}
