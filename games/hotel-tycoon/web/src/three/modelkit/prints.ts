import * as THREE from "three";
import type { HotelId } from "@hotel-tycoon/game-data";

// Pixel coordinates on original photographs, clockwise from the upper left.
// Keeping the unmodified photographs as texture atlases preserves printed details.
type Quad = [number, number, number, number, number, number, number, number];
const deeds: Record<HotelId, [Quad, Quad]> = {
  driftwood_inn: [
    [212, 59, 448, 59, 402, 355, 139, 350],
    [226, 841, 467, 839, 429, 1144, 157, 1141],
  ],
  mango_grove: [
    [458, 59, 702, 58, 693, 356, 417, 353],
    [477, 838, 734, 837, 728, 1146, 442, 1144],
  ],
  shell_palace: [
    [714, 58, 960, 60, 985, 358, 707, 356],
    [746, 837, 1002, 836, 1026, 1146, 741, 1146],
  ],
  coral_terraces: [
    [971, 60, 1211, 65, 1269, 360, 999, 360],
    [1016, 842, 1262, 846, 1323, 1151, 1038, 1146],
  ],
  harbour_heights: [
    [137, 365, 400, 369, 344, 742, 56, 738],
    [151, 1154, 425, 1158, 383, 1552, 76, 1538],
  ],
  lagoon_huts: [
    [413, 369, 692, 370, 674, 756, 368, 750],
    [440, 1158, 727, 1160, 719, 1561, 397, 1554],
  ],
  ember_lodge: [
    [706, 370, 987, 371, 1015, 758, 690, 756],
    [742, 1162, 1033, 1162, 1059, 1565, 735, 1563],
  ],
  lighthouse: [
    [999, 370, 1271, 370, 1335, 745, 1029, 747],
    [1048, 1163, 1326, 1167, 1396, 1561, 1076, 1562],
  ],
};
const notes: Record<number, Quad> = {
  5000: [335, 59, 794, 51, 792, 257, 303, 263],
  1000: [829, 41, 1295, 53, 1322, 257, 825, 252],
  500: [294, 295, 791, 288, 788, 532, 261, 530],
  100: [828, 284, 1333, 287, 1363, 529, 827, 532],
  50: [522, 564, 1067, 572, 1076, 846, 502, 841],
};
const sourcePixels = new Map<string, Promise<ImageData>>();
function source(url: string) {
  let ready = sourcePixels.get(url);
  if (!ready) {
    ready = new Promise<ImageData>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const c = document.createElement("canvas");
        c.width = image.naturalWidth;
        c.height = image.naturalHeight;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(image, 0, 0);
        resolve(ctx.getImageData(0, 0, c.width, c.height));
      };
      image.onerror = reject;
      image.src = url;
    });
    sourcePixels.set(url, ready);
  }
  return ready;
}
// Bilinear UV sampling. Each destination pixel samples the original at its
// interpolated coordinate, compensating for perspective and rotated pieces.
async function sample(c: HTMLCanvasElement, url: string, q: Quad, w: number, h: number) {
  const src = await source(url);
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  const ctx = c.getContext("2d")!;
  const out = ctx.createImageData(w, h),
    data = src.data,
    stride = src.width * 4;
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1),
      lx = q[0] + v * (q[6] - q[0]),
      ly = q[1] + v * (q[7] - q[1]);
    const dx = (q[2] + v * (q[4] - q[2]) - lx) / (w - 1),
      dy = (q[3] + v * (q[5] - q[3]) - ly) / (w - 1);
    for (let x = 0; x < w; x++) {
      const u = lx + x * dx,
        t = ly + x * dy,
        i = Math.floor(t) * stride + 4 * Math.floor(u),
        j = (y * w + x) * 4;
      const a = u % 1,
        b = t % 1;
      for (let k = 0; k < 3; k++)
        out.data[j + k] =
          (1 - b) * ((1 - a) * data[i + k] + a * data[i + k + 4]) +
          b * ((1 - a) * data[i + k + stride] + a * data[i + k + stride + 4]);
      out.data[j + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
}
export function paintDeed(c: HTMLCanvasElement, id: HotelId, side: "cost" | "tariff") {
  return sample(c, new URL(import.meta.env.BASE_URL + "edition/textures/P03.jpg", document.baseURI).href, deeds[id][side === "cost" ? 0 : 1], 512, 676);
}
export function paintNote(c: HTMLCanvasElement, value: number) {
  return sample(c, new URL(import.meta.env.BASE_URL + "edition/textures/P06.jpg", document.baseURI).href, notes[value] ?? notes[50], 512, 240);
}

const cache = new Map<string, THREE.Texture>();
export function printTexture(key: string, paint: (c: HTMLCanvasElement) => Promise<void>): THREE.Texture {
  const old = cache.get(key);
  if (old) return old;
  if (typeof document === "undefined")
    return new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const c = document.createElement("canvas");
  const [width, height] = key.startsWith("note-")
    ? [512, 240]
    : key.startsWith("wrap-")
      ? [160, 256]
      : [512, 676];
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f6e9d1";
  ctx.fillRect(0, 0, width, height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  cache.set(key, tex);
  void paint(c)
    .then(() => {
      tex.needsUpdate = true;
    })
    .catch(() => cache.delete(key));
  return tex;
}

const wraps = {
  lagoon_huts: [new URL(import.meta.env.BASE_URL + "edition/textures/H01.jpg", document.baseURI), [223, 192, 334, 212, 337, 359, 229, 337]],
  mango_grove: [new URL(import.meta.env.BASE_URL + "edition/textures/H02.jpg", document.baseURI), [439, 101, 551, 91, 549, 175, 445, 184]],
  ember_lodge: [new URL(import.meta.env.BASE_URL + "edition/textures/H03.jpg", document.baseURI), [340, 72, 405, 75, 401, 255, 346, 254]],
  driftwood_inn: [new URL(import.meta.env.BASE_URL + "edition/textures/H04.jpg", document.baseURI), [317, 104, 363, 99, 363, 181, 317, 194]],
  harbour_heights: [new URL(import.meta.env.BASE_URL + "edition/textures/H06.jpg", document.baseURI), [313, 91, 363, 89, 364, 272, 318, 282]],
  coral_terraces: [new URL(import.meta.env.BASE_URL + "edition/textures/H07.jpg", document.baseURI), [143, 221, 218, 214, 218, 247, 144, 252]],
  shell_palace: [new URL(import.meta.env.BASE_URL + "edition/textures/H08.jpg", document.baseURI), [274, 177, 394, 153, 397, 260, 279, 288]],
  tower: [new URL(import.meta.env.BASE_URL + "edition/textures/P28.jpg", document.baseURI), [458, 195, 539, 204, 531, 378, 448, 363]],
} satisfies Record<string, [URL, Quad]>;
export function wrapTexture(id: keyof typeof wraps) {
  const [url, q] = wraps[id];
  return printTexture("wrap-" + id, (c) => sample(c, url.href, q, 160, 256));
}
