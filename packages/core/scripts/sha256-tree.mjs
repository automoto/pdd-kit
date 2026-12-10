#!/usr/bin/env node
import { createHash } from "node:crypto";
import { realpathSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Whether Node runs this file as its script, by whatever path, link or letter case its command line names it. */
const runAsScript = () => {
	const real = path => realpathSync.native(path)[process.platform === "win32" ? "toLowerCase" : "toString"]();
	try {
		return Boolean(process.argv[1]) && real(process.argv[1]) === real(fileURLToPath(import.meta.url));
	} catch {
		return false;
	}
};

const asScript = runAsScript();

// As a script, its one line of output is the digest: Node's warning that stripping types is experimental isn't for its reader.
if (asScript) {
	const emitWarning = process.emitWarning;
	process.emitWarning = (warning, ...rest) => {
		const text = typeof warning === "string" ? warning : warning?.message ?? "";
		if (text.includes("stripTypeScriptTypes")) return;
		return emitWarning.call(process, warning, ...rest);
	};
}

// The rules are TypeScript, which Node won't load from under node_modules, where this script runs as a child.
await import("../register-typescript.mjs");
const { treeText } = await import("../src/tree-digest-rules.ts");

// ignoreBOM keeps a name's leading U+FEFF, which the decoder would otherwise drop, reading the name as another one.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/**
 * A file name as the text it is, refusing one that isn't UTF-8: Node would read it as U+FFFD, the name of another file.
 * On Windows, Node gives a name that isn't well-formed UTF-16 as WTF-8, which isn't UTF-8 either, so it is refused too.
 * A name with an LF (`\n`) is refused as well, whatever it names, so no name the walk meets can read as two lines.
 */
const nameOf = (bytes, folder) => {
	let name;
	try {
		name = utf8.decode(bytes);
	} catch {
		throw new Error(`sha256-tree: a name in ${JSON.stringify(folder)} isn't UTF-8, so the digest can't tell it apart from another name`);
	}
	if (name.includes("\n")) throw new Error(`sha256-tree: ${JSON.stringify(`${folder}/${name}`)} holds an LF (\\n), so the digest can't tell it apart from two entries`);
	return name;
};

/**
 * One SHA-256 over a folder's files: a `<sha256>  ./<path>` line for each regular file and a `not a file  ./<path>` line
 * for any other entry but a folder, in bytewise path order (src/tree-digest-rules.ts decides the text). So it stands for
 * the entries it records: each one's path, whether it is a regular file, and a regular file's bytes. A folder, an empty
 * one included, is not recorded, nor is the kind or the contents of an entry that isn't a regular file. A folder holding
 * a name, at any depth, that isn't UTF-8 or that holds an LF (`\n`) is refused, since its lines could read as another
 * folder's. It is computed here rather than with sha256sum, whose lines on Windows' Git Bash read `<sha256> *./<path>`,
 * so the folder hashes the same everywhere. For a folder of only folders and regular files, with no backslash or carriage return in
 * a name, it is what `find . -type f -print0 | LC_ALL=C sort -z | xargs -0r sha256sum | sha256sum` writes on Linux:
 * sha256sum escapes a name with a backslash, and some versions one with a carriage return, and find leaves out the rest.
 *
 *   node sha256-tree.mjs <folder>
 */
export async function sha256Tree(folder) {
	const entries = [];
	const walk = async relative => {
		for (const entry of await readdir(join(folder, relative), { withFileTypes: true, encoding: "buffer" })) {
			const path = `${relative}/${nameOf(entry.name, relative)}`;
			if (entry.isDirectory()) await walk(path);
			else if (entry.isFile()) entries.push({ path, isFile: true, digest: createHash("sha256").update(await readFile(join(folder, path))).digest("hex") });
			else entries.push({ path, isFile: false, digest: "" });
		}
	};
	await walk(".");
	const tree = treeText(entries.sort((left, right) => Buffer.compare(Buffer.from(left.path), Buffer.from(right.path))));
	if (!tree.ok) throw new Error(`sha256-tree: an entry of ${JSON.stringify(folder)} can't be written so that the digest tells it apart from others`);
	return createHash("sha256").update(tree.text).digest("hex");
}

if (asScript) {
	if (!process.argv[2]) {
		console.error("usage: node sha256-tree.mjs <folder>");
		process.exit(2);
	}
	console.log(await sha256Tree(process.argv[2]));
}
