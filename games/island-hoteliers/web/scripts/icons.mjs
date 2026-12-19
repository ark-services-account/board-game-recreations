// Renders web/public/hotel.svg to the PNG app icons with headless Chrome.
// Usage: node web/scripts/icons.mjs [path-to-chrome]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const chrome = process.argv[2] || process.env.CHROME || "google-chrome";
const pub = join(dirname(fileURLToPath(import.meta.url)), "../public");
const svg = readFileSync(join(pub, "hotel.svg"), "utf8");
const dir = mkdtempSync(join(tmpdir(), "icons-"));
for (const size of [180, 192, 512]) {
  const html = join(dir, `${size}.html`);
  writeFileSync(html, `<!doctype html><style>html,body{margin:0;overflow:hidden}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", `--window-size=${size},${size}`, `--screenshot=${join(pub, `hotel-${size}.png`)}`, `file://${html}`], { stdio: "ignore" });
  console.log(`hotel-${size}.png`);
}
