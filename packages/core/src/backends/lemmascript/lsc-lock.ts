// Where pdd-kit keeps the lockfile it installs the pinned lsc from (pins.ts holds its SHA-256), and what it writes it as.
import { fileURLToPath } from "node:url";

import { lscLockLimit, lscLockReader } from "./lsc-package.ts";
import { lscLock, lscPin } from "./pins.ts";

/** npm's lockfile for the pinned lemmascript package and every package it pulls in, as pdd-kit ships it. */
export const lscLockFile = fileURLToPath(new URL("./lsc-lock.json", import.meta.url));

/** Its name in a project's trust gate folder (.github/pdd-kit/), beside the trust gate, where CI checks it against the pin. */
export const lscLockName = "lemmascript-lock.json";

/** The package.json the lockfile belongs to: lemmascript at the pin, and nothing else. */
export const lscRootPackage = `${JSON.stringify({ name: "pdd-kit-lsc", private: true, dependencies: { lemmascript: lscPin.version } })}\n`;

/**
 * A script for `node -e <script> -- <lockfile> <folder>`: it checks the lockfile's SHA-256, with CRLF line ends read as
 * LF as Git on Windows may check it out, against the pin (`lscLock`)
 * and writes it, as package-lock.json, with the package.json it belongs to (`lscRootPackage`) into the folder, which it
 * makes, so `npm ci` there installs exactly that tree. It exits 1, naming the file, when the hash differs or the file
 * can't be read.
 */
export const lscLockCheck = [
  'const { createHash } = require("node:crypto");',
  'const { mkdirSync, writeFileSync } = require("node:fs");',
  'const { join } = require("node:path");',
  "const [lock, folder] = process.argv.slice(1);",
  'const again = "; writing the trust gate again with PDD Kit writes the copy beside it again";',
  "let text;",
  lscLockReader,
  "const bytes = readLock(lock);",
  `if (typeof bytes === "string") { process.stderr.write(lock + (bytes === "missing" ? " can't be read" : " isn't a file of at most ${lscLockLimit} bytes it can read") + ", so lemmascript ${lscPin.version} wasn't installed" + again + "\\n"); process.exit(1); }`,
  'text = bytes.toString("utf8").replace(/\\r\\n/g, "\\n");',
  'const sha = createHash("sha256").update(text).digest("hex");',
  `if (sha !== ${JSON.stringify(lscLock.sha256)}) { process.stderr.write(lock + " has SHA-256 " + sha + ", not ${lscLock.sha256}, the lockfile pdd-kit pins for lemmascript ${lscPin.version}, so nothing was installed" + again + "\\n"); process.exit(1); }`,
].join("\n");

export const lscLockScript = [
  lscLockCheck,
  "mkdirSync(folder, { recursive: true });",
  'writeFileSync(join(folder, "package-lock.json"), text);',
  `writeFileSync(join(folder, "package.json"), ${JSON.stringify(lscRootPackage)});`,
].join("\n");
