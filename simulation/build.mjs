import { build } from "esbuild";
import { mkdirSync, writeFileSync, copyFileSync } from "node:fs";
const root = process.env.DEMO_DIR || "dist";
mkdirSync(root, { recursive: true });
await build({
  entryPoints: ["simulation/index.tsx"],
  bundle: true,
  outfile: root + "/main.js",
  minify: true,
  target: "es2022",
  jsx: "automatic",
  loader: { ".woff2": "file", ".woff": "file" },
  define: { "process.env.NODE_ENV": '"production"' },
});
copyFileSync("public/profile.svg", root + "/profile.svg");
writeFileSync(
  root + "/index.html",
  '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Maison Valère • Simulation F80</title><link rel="stylesheet" href="./main.css"></head><body><div id="root"></div><script src="./main.js"></script></body></html>',
);
