#!/usr/bin/env node
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * One SHA-256 over a folder's files: a `<sha256>  ./<path>` line for each, in bytewise path order, what
 * `find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum` writes on Linux. It is computed here rather
 * than with sha256sum, whose lines on Windows' Git Bash read `<sha256> *./<path>`, so the folder hashes the same everywhere.
 *
 *   node sha256-tree.mjs <folder>
 */
export async function sha256Tree(folder) {
	const entries = [];
	const walk = async relative => {
		for (const entry of await readdir(join(folder, relative), { withFileTypes: true })) {
			const path = `${relative}/${entry.name}`;
			if (entry.isDirectory()) await walk(path);
			else if (entry.isFile()) entries.push({ path, line: `${createHash("sha256").update(await readFile(join(folder, path))).digest("hex")}  ${path}\n` });
			else entries.push({ path, line: `not a file  ${path}\n` });
		}
	};
	await walk(".");
	return createHash("sha256").update(entries.sort((left, right) => Buffer.compare(Buffer.from(left.path), Buffer.from(right.path))).map(entry => entry.line).join("")).digest("hex");
}

/** Whether Node runs this file as its script, by whatever path, link or letter case its command line names it. */
const runAsScript = () => {
	const real = path => realpathSync.native(path)[process.platform === "win32" ? "toLowerCase" : "toString"]();
	try {
		return Boolean(process.argv[1]) && real(process.argv[1]) === real(fileURLToPath(import.meta.url));
	} catch {
		return false;
	}
};

if (runAsScript()) {
	if (!process.argv[2]) {
		console.error("usage: node sha256-tree.mjs <folder>");
		process.exit(2);
	}
	console.log(await sha256Tree(process.argv[2]));
}
