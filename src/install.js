/**
 * The "Install app" button.
 *
 * Chrome and Edge let a page open the system install dialog. Other browsers do
 * not, so there the button opens the guide at the steps for this device.
 */

/** Matches the data-platform values in index.html. */
export function detectPlatform({ userAgent, maxTouchPoints }) {
  // iPads identify as Macs, but no Mac has a touch screen.
  if (/iPhone|iPad|iPod/.test(userAgent)) return 'ios';
  if (/Macintosh/.test(userAgent) && maxTouchPoints > 1) return 'ios';
  if (/Android/.test(userAgent)) return 'android';
  if (/Edg\//.test(userAgent)) return 'edge';
  if (/Chrome\//.test(userAgent)) return 'chrome';
  if (/Macintosh/.test(userAgent) && /Safari\//.test(userAgent)) return 'safari';
  return 'other';
}

export function setUpInstall({ button, guide }) {
  const standalone = matchMedia('(display-mode: standalone)');
  let installPrompt = null;

  const updateVisibility = () => {
    button.hidden = standalone.matches || navigator.standalone === true;
  };
  updateVisibility();
  standalone.addEventListener('change', updateVisibility);

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });

  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    button.hidden = true;
  });

  const showSteps = () => {
    const platform = detectPlatform(navigator);
    guide.open = true;
    for (const item of guide.querySelectorAll('[data-platform]')) {
      const current = item.dataset.platform === platform;
      item.classList.toggle('current', current);
      if (current) item.scrollIntoView({ block: 'center' });
    }
  };

  button.addEventListener('click', async () => {
    if (!installPrompt) {
      showSteps();
      return;
    }
    // The browser accepts each prompt only once.
    const prompt = installPrompt;
    installPrompt = null;
    try {
      await prompt.prompt();
    } catch (error) {
      console.error(error);
      showSteps();
    }
  });
}
