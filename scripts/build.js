import { createHash } from "node:crypto";
import { build } from "esbuild";
import { mkdir, writeFile, copyFile, cp, readFile } from "node:fs/promises";
await mkdir("dist/.openai", { recursive: true });
await mkdir("dist/pages", { recursive: true });
await cp("drizzle", "dist/drizzle", { recursive: true });
await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
const base = {
  loader: { ".svg": "text" },
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "inline",
};
await build({
  ...base,
  entryPoints: ["scripts/collect.js"],
  outfile: "dist/collector.txt",
  platform: "node",
});
await writeFile(
  "dist/checksum.txt",
  createHash("sha256")
    .update(await readFile("dist/collector.txt"))
    .digest("hex"),
);
await copyFile("UPDATE.md", "dist/update.txt");
await build({
  ...base,
  entryPoints: ["src/client.js"],
  outfile: "dist/client.txt",
});
let license = "";
for (let name of [
  "lucide",
  "htmlparser2",
  "domutils",
  "css-select",
  "entities",
  "domhandler",
  "css-what",
  "domelementtype",
  "nth-check",
  "dom-serializer",
  "boolbase",
]) {
  for (let path of ["LICENSE", "LICENSE.md", "LICENSE.txt"])
    try {
      license +=
        name +
        "\n" +
        (await readFile("node_modules/" + name + "/" + path, "utf8")) +
        "\n";
      break;
    } catch {}
}
await writeFile("dist/license.txt", license);
await build({
  ...base,
  entryPoints: ["src/worker.js"],
  outfile: "dist/server/index.js",
  loader: { ".css": "text", ".html": "text", ".txt": "text" },
});

// Also emit standalone static GitHub Pages bundle (0-cost, 0-token hosting ready)
const indexHtml = (await readFile("src/index.html", "utf8"))
  .replace('href="/style.css"', 'href="./style.css"')
  .replace('src="/app.js"', 'src="./app.js"');
await writeFile("dist/pages/index.html", indexHtml);
await copyFile("dist/client.txt", "dist/pages/app.js");
await copyFile("src/style.css", "dist/pages/style.css");
await copyFile("src/initial.json", "dist/pages/events.json");
await copyFile("dist/license.txt", "dist/pages/licenses");
