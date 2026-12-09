import { copyFile, mkdir } from "node:fs/promises";

await mkdir("www", { recursive: true });

for (const file of ["index.html", "style.css", "script.js"]) {
  await copyFile(file, `www/${file}`);
}
