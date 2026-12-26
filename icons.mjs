// Draws the app icon (a split square with a tick) as PNG files, with no image library.
import { deflateSync, crc32 } from 'node:zlib';
const chunk = (type, body) => { const t = Buffer.concat([Buffer.from(type), body]), b = Buffer.alloc(8); b.writeUInt32BE(body.length, 0); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(t)); return Buffer.concat([b.subarray(0, 4), t, c]); };
const seg = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
function png(n) {
  const raw = Buffer.alloc(n * (n * 3 + 1));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let r = 0, g = 0, b = 0;
    for (const [ox, oy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const u = (x + ox) / n, v = (y + oy) / n;
      const tick = Math.min(seg(u, v, [0.3, 0.52], [0.44, 0.66]), seg(u, v, [0.44, 0.66], [0.72, 0.35])) < 0.055;
      const c = tick ? [242, 251, 248] : u + v * 0.35 < 0.68 ? [12, 90, 80] : [122, 37, 96];
      r += c[0] / 4; g += c[1] / 4; b += c[2] / 4;
    }
    raw.set([r, g, b], y * (n * 3 + 1) + 1 + x * 3);
  }
  const head = Buffer.alloc(13); head.writeUInt32BE(n, 0); head.writeUInt32BE(n, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
export const icons = (sizes) => Object.fromEntries(sizes.map((s) => [`icon-${s}.png`, png(s)]));
