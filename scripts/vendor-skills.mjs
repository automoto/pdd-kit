#!/usr/bin/env node
import { cpSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const apps = realpathSync(fileURLToPath(new URL("../apps", import.meta.url)));
const source = join(apps, "skills", "core");
const app = realpathSync(process.cwd());

if (dirname(app) !== apps || basename(app) === "skills" || !existsSync(join(app, "package.json"))) {
  console.error("Run scripts/vendor-skills.mjs from an agent package in apps/, as its prepack script does: it copies apps/skills/core into that package's skills folder.");
  process.exit(2);
}

const target = join(app, "skills");
rmSync(target, { recursive: true, force: true });
mkdirSync(target);
const skills = readdirSync(source, { withFileTypes: true })
  .filter(entry => entry.isDirectory() && existsSync(join(source, entry.name, "SKILL.md")))
  .map(entry => entry.name);
for (const name of skills) cpSync(join(source, name), join(target, name), { recursive: true });
console.log(`Copied ${skills.length} skills into ${target}.`);
