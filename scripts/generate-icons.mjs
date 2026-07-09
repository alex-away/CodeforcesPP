import sharp from "sharp";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = path.join(__dirname, "../assets/cf++ logo.svg");
const destDir = path.join(__dirname, "../assets/icons");

fs.mkdirSync(destDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  await sharp(src)
    .resize(size, size)
    .png()
    .toFile(path.join(destDir, `${size}x${size}.png`));
  console.log(`generated ${size}x${size}.png`);
}
