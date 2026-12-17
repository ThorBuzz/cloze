import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const scanRoots = [path.join(root, "src/app"), path.join(root, "src/components")];
const allowed = path.join(root, "src/styles/theme.css");
const offenders = [];

async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (/\.(css|tsx|jsx)$/.test(entry.name) && file !== allowed) offenders.push(file);
  }
}
for (const directory of scanRoots) await walk(directory);

const checks = [
  [/#[0-9a-f]{3,8}\b/i, "raw hex colour"],
  [/\b(?:rgb|hsl)a?\s*\([^)]*\)/i, "hard-coded rgb/hsl colour"],
  [/font-family\s*:\s*(?!\s*var\()[^;]+/i, "hard-coded font-family declaration"],
  [/border-radius\s*:\s*(?!var\()/i, "hard-coded border radius"],
  [/box-shadow\s*:\s*(?!var\()/i, "hard-coded box shadow"],
];

const failures = [];
for (const file of offenders) {
  const text = await readFile(file, "utf8");
  for (const [pattern, label] of checks) if (pattern.test(text)) failures.push(`${path.relative(root, file)}: ${label}`);
}
if (failures.length) {
  console.error("Token check failed:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("Token check passed.");
