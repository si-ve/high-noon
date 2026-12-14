// The join address as a QR code (generator by Kazuhiko Arase, MIT licence, in vendor/qrcode.js).
import qrcode from './vendor/qrcode.js';

export function qrModules(text) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();          // 0: the smallest size that fits
  const size = qr.getModuleCount();
  return { size, dark: (x, y) => qr.isDark(y, x) };
}
// Black on white with the quiet zone a camera needs around it.
export function qrCanvas(text, scale = 6) {
  const { size, dark } = qrModules(text), quiet = 4, canvas = document.createElement('canvas');
  canvas.width = canvas.height = (size + quiet * 2) * scale;
  const g = canvas.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000000';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (dark(x, y)) g.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
  return canvas;
}
