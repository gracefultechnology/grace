import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import sharp from "sharp";

const site = fileURLToPath(new URL("..", import.meta.url));
const pub = (name) => `${site}public/${name}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(`${site}og/og-image.html`).href, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() => document.fonts.check("800 62px Figtree"));
  if (!fonts) throw new Error("Figtree did not load; refusing to render the card in a fallback font.");
  const png = await page.screenshot({ type: "png" });
  await sharp(png).png({ compressionLevel: 9, palette: false }).toFile(pub("og-image.png"));
} finally {
  await browser.close();
}

const svg = await readFile(pub("favicon.svg"));
const icon = (size) => sharp(svg, { density: Math.ceil((72 * size) / 112) * 2 }).resize(size, size);

await icon(180).flatten({ background: "#FAF8F3" }).png().toFile(pub("apple-touch-icon.png"));
await icon(192).png().toFile(pub("icon-192.png"));
await icon(512).png().toFile(pub("icon-512.png"));

const ico32 = await icon(32).png().toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(32, 6);
header.writeUInt8(32, 7);
header.writeUInt8(0, 8);
header.writeUInt8(0, 9);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(ico32.length, 14);
header.writeUInt32LE(22, 18);
await writeFile(pub("favicon.ico"), Buffer.concat([header, ico32]));

process.stdout.write("Rendered og-image.png, favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png\n");
