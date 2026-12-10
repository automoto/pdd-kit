#!/usr/bin/env node
// Prints the SHA-256 of a file, or of a folder the way pdd-kit pins krmllib (packages/core/scripts/sha256-tree.mjs).
// Node computes both, so the hashes are the same under Git Bash, macOS and Linux.
//
//   node sha256.mjs file <path>
//   node sha256.mjs tree <folder>
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";

import { sha256Tree } from "../../../packages/core/scripts/sha256-tree.mjs";

const [kind, path] = process.argv.slice(2);
if (kind === "tree") {
	process.stdout.write(`${await sha256Tree(path)}\n`);
} else if (kind === "file") {
	const hash = createHash("sha256");
	await pipeline(createReadStream(path), hash);
	process.stdout.write(`${hash.digest("hex")}\n`);
} else {
	process.stderr.write("usage: node sha256.mjs file <path> | tree <folder>\n");
	process.exit(2);
}
