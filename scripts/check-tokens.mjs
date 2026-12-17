import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const styleRoot = path.join(root, "src/styles");
const roots = ["src/components", "src/pages", "src/styles"].map((directory) => path.join(root, directory));
const failures = [];
const files = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else files.push(file);
  }
}

for (const directory of roots) await walk(directory);

const mainStyle = path.join(styleRoot, "main.scss");
const tokens = path.join(styleRoot, "_tokens.scss");
const sourceFiles = files.filter((file) => /\.(js|jsx|ts|tsx)$/.test(file));
const styleFiles = files.filter((file) => /\.(css|scss|sass)$/.test(file));

if (!files.includes(mainStyle)) failures.push("src/styles/main.scss is missing.");
if (!files.includes(tokens)) failures.push("src/styles/_tokens.scss is missing.");
if (styleFiles.some((file) => path.extname(file) !== ".scss")) failures.push("All app styles must use SCSS.");

for (const file of sourceFiles) {
  const text = await readFile(file, "utf8");
  if (/\bstyle\s*=\s*\{\s*\{/.test(text)) failures.push(`${path.relative(root, file)}: use the shared SCSS stylesheet instead of inline styles.`);
}

const entry = await readFile(path.join(root, "src/main.jsx"), "utf8");
if (!entry.includes('@/styles/main.scss')) failures.push("src/main.jsx must import the main SCSS entry.");

if (failures.length) {
  console.error("Style structure check failed:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("SCSS entry and style structure checks passed.");
