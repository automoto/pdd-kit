#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, createReadStream, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

import { unzip } from "./image-unpack.mjs";

/**
 * Installs one archive of a tool the way pdd-kit installs its tools (src/backends/install.ts), with only Node and curl.
 * Nothing of the archive lands where a program runs from before it is checked: the zip is downloaded into a folder of
 * its own that mkdtemp makes, outside every folder the trust account trusts; nothing is unpacked unless its SHA-256 is
 * the one pdd-kit pins; and only then is what it holds moved into `<into>` of `<folder>`. A folder there already, as
 * another part of the same tool makes, gets what the archive's folder of that name holds; a file two parts both hold
 * stops it. A link at `<folder>`, at `<into>` or at a folder on the way stops it before anything is moved, so nothing
 * lands where a link leads, so give `<folder>` with its links resolved: on macOS, /var and /tmp are links into
 * /private. `<folder>` is there already, or its parent is, which makes it. The curl it runs is the system's own
 * (/usr/bin, /bin, or Windows' System32), never one PATH names.
 *
 *   node artifact-install.mjs <url> <sha256> <into> <folder>
 */
const [url, sha256, into, folder] = process.argv.slice(2);
// `into` is a folder inside `<folder>`: relative, with no `..` part.
const inside = (path) => !/^[\\/]|^[A-Za-z]:|\\/.test(path) && path.split("/").every(part => part !== "" && part !== "..");
if (!/^(?:https|file):\/\//.test(url ?? "") || !/^[0-9a-f]{64}$/.test(sha256 ?? "") || !inside(into ?? "") || !folder) {
	process.stderr.write("usage: node artifact-install.mjs <https: or file: url> <sha256> <into, a folder inside folder> <folder>\n");
	process.exit(2);
}
const name = basename(new URL(url).pathname);

/**
 * `<into>` of `<folder>`, each folder on the way made where it is missing when `make` is set; or, when one of them is a
 * link or isn't a folder, why nothing is unpacked there: nothing is unpacked through a link.
 */
function destinationOf(make) {
	let path = resolve(folder);
	for (const part of ["", ...into.split("/").filter(part => part !== ".")]) {
		path = join(path, part);
		const found = lstatSync(path, { throwIfNoEntry: false });
		if (found === undefined && make) mkdirSync(path);
		else if (found !== undefined && (found.isSymbolicLink() || !found.isDirectory())) {
			return { problem: `${path} is ${found.isSymbolicLink() ? "a link" : "not a folder"}, so nothing was unpacked through it and nothing was installed` };
		}
	}
	return { path };
}
const before = destinationOf(false);
if ("problem" in before) {
	process.stderr.write(`${before.problem}\n`);
	process.exit(1);
}
const curlProgram = (process.platform === "win32" ? [join(process.env.SystemRoot || "C:\\Windows", "System32", "curl.exe")] : ["/usr/bin/curl", "/bin/curl"]).find(path => existsSync(path));
if (curlProgram === undefined) {
	process.stderr.write(`there is no curl in the system's folders (${process.platform === "win32" ? "System32" : "/usr/bin, /bin"}), so nothing was installed\n`);
	process.exit(1);
}
/** Downloads `url` into `zip` with the system's curl; false, having said why, when it can't. */
function downloadWithCurl(zip) {
	const curl = spawnSync(curlProgram, ["--proto", "=https,file", "--tlsv1.2", "-sSfL", "-o", zip, url], { stdio: ["ignore", "inherit", "inherit"] });
	if (curl.error === undefined && curl.status === 0) return true;
	process.stderr.write(`curl couldn't download ${url}${curl.error === undefined ? ` (exit ${curl.status})` : `: ${curl.error.message}`}, so nothing was installed\n`);
	return false;
}

/**
 * Moves what `from` holds into `to`: a folder `to` holds already, such as another part of the same tool made, gets what
 * `from`'s holds, and anything else `to` holds already is a clash, which it names and stops at.
 */
function moveInto(from, to) {
	for (const entry of readdirSync(from)) {
		const there = lstatSync(join(to, entry), { throwIfNoEntry: false });
		if (there !== undefined) {
			if (!there.isDirectory() || !lstatSync(join(from, entry)).isDirectory()) return join(to, entry);
			const clash = moveInto(join(from, entry), join(to, entry));
			if (clash !== undefined) return clash;
			continue;
		}
		try {
			renameSync(join(from, entry), join(to, entry));
		} catch {
			// Another filesystem than the temporary folder's: copied, then the copy here is removed below.
			cpSync(join(from, entry), join(to, entry), { recursive: true, verbatimSymlinks: true });
		}
	}
	return undefined;
}

const work = mkdtempSync(join(tmpdir(), "pdd-kit-artifact-"));
try {
	const zip = join(work, "artifact.zip");
	const downloaded = downloadWithCurl(zip);
	if (!downloaded) {
		process.exitCode = 1;
	} else {
		// Read as a stream: an archive can be gigabytes.
		const hash = createHash("sha256");
		await pipeline(createReadStream(zip), hash);
		const found = hash.digest("hex");
		if (found !== sha256) {
			process.stderr.write(`${name} has SHA-256 ${found}, not the ${sha256} pdd-kit pins, so nothing was installed\n`);
			process.exitCode = 1;
		} else {
			const unpacked = join(work, "unpacked");
			await unzip(zip, unpacked);
			const destination = destinationOf(true);
			if ("problem" in destination) {
				process.stderr.write(`${destination.problem}\n`);
				process.exitCode = 1;
			} else {
				const clash = moveInto(unpacked, destination.path);
				if (clash !== undefined) {
					process.stderr.write(`${clash} is in two of the tool's archives, so nothing was installed\n`);
					process.exitCode = 1;
				}
			}
		}
	}
} finally {
	rmSync(work, { recursive: true, force: true });
}
