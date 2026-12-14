// What the /check page makes of its three measurements: a line for each, and whether the device is ready.
const MIN_FPS = 30, MAX_PING = 80;

export function judge({ webgl2, fps, ping }) {
  const lines = [
    { ok: webgl2, text: webgl2 ? 'This browser can draw 3D' : 'This browser cannot draw 3D. Use a current Chrome, Edge, Firefox or Safari.' },
    fps === null ? { ok: false, text: 'The frame rate could not be measured. Keep this page in front and reload it.' }
      : fps >= MIN_FPS ? { ok: true, text: `${fps} frames a second` }
        : { ok: false, text: `Only ${fps} frames a second. Plug in the charger and close other tabs; in the game choose Graphics: Low.` },
    ping === null ? { ok: false, text: 'The host does not answer. Are you on the same Wi-Fi?' }
      : ping <= MAX_PING ? { ok: true, text: `The host answers in ${ping} ms` }
        : { ok: false, text: `The host answers slowly (${ping} ms). Move closer to the Wi-Fi router.` },
  ];
  return { ready: lines.every(l => l.ok), lines };
}
