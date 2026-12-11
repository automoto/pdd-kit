#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, constants, cpSync, createReadStream, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, isAbsolute, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

import { unzip } from "./image-unpack.mjs";

// The rules are TypeScript, which Node won't load from under node_modules, where pdd-kit's installers run this. Node's
// warning that stripping types is experimental is held back while they load, as image-unpack.mjs holds it back.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
	const text = typeof warning === "string" ? warning : warning?.message ?? "";
	if (text.includes("stripTypeScriptTypes")) return;
	return emitWarning.call(process, warning, ...rest);
};
let rules;
try {
	await import("../register-typescript.mjs");
	rules = await import("../src/backends/artifact-rules.ts");
} finally {
	process.emitWarning = emitWarning;
}
const { moveStep, takesArguments, unpacks, wayStep } = rules;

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
 * With `github`, the URL is a file of a release on github.com that only the person's sign-in can read: it is downloaded
 * with gh's active account on github.com, `gh release download`, as pdd-kit's installer downloads pdd-kit itself. The gh
 * is the first runnable one a qualified folder on PATH holds, never one a relative, drive-less or empty entry names, and
 * every part of the URL is one a GitHub name or a tool set's file name can be.
 *
 *   node artifact-install.mjs <url> <sha256> <into> <folder> [github]
 */
const [url, sha256, into, folder, signIn] = process.argv.slice(2);
/**
 * The release of a github.com release file's URL: its owner, repository, tag and file, each spelled only as a GitHub
 * name, a tag and a tool set's file name can be, so none reads as an option, a pattern, a path or another host.
 */
const release = /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_][A-Za-z0-9._-]{0,99})\/releases\/download\/([A-Za-z0-9][A-Za-z0-9._+-]{0,199})\/([A-Za-z0-9][A-Za-z0-9._+-]{0,199})$/.exec(url ?? "");
// `into` is a folder inside `<folder>`: relative, with no `..` part (src/backends/artifact-rules.ts decides).
if (!takesArguments(url ?? "", sha256 ?? "", into ?? "", folder ?? "") || (signIn !== undefined && (signIn !== "github" || release === null))) {
	process.stderr.write("usage: node artifact-install.mjs <https: or file: url> <sha256> <into, a folder inside folder> <folder> [github, for a GitHub release's file]\n");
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
		const step = wayStep(found !== undefined, found?.isSymbolicLink() ?? false, found?.isDirectory() ?? false, make);
		if (step === "make") mkdirSync(path);
		else if (step !== "") return { problem: `${path} is ${step}, so nothing was unpacked through it and nothing was installed` };
	}
	return { path };
}
const before = destinationOf(false);
if ("problem" in before) {
	process.stderr.write(`${before.problem}\n`);
	process.exit(1);
}
/** Downloads `url` into `zip` with the system's curl; false, having said why, when it can't. */
function downloadWithCurl(zip) {
	const curlProgram = (process.platform === "win32" ? [join(process.env.SystemRoot || "C:\\Windows", "System32", "curl.exe")] : ["/usr/bin/curl", "/bin/curl"]).find(path => existsSync(path));
	if (curlProgram === undefined) {
		process.stderr.write(`there is no curl in the system's folders (${process.platform === "win32" ? "System32" : "/usr/bin, /bin"}), so nothing was installed\n`);
		return false;
	}
	const curl = spawnSync(curlProgram, ["--proto", "=https,file", "--tlsv1.2", "-sSfL", "-o", zip, url], { stdio: ["ignore", "inherit", "inherit"] });
	if (curl.error === undefined && curl.status === 0) return true;
	process.stderr.write(`curl couldn't download ${url}${curl.error === undefined ? ` (exit ${curl.status})` : `: ${curl.error.message}`}, so nothing was installed\n`);
	return false;
}

/**
 * Whether `folder` is a whole path no current folder resolves again: from `/` on POSIX; on Windows, naming its drive
 * (`C:\`) or its server and share (`\\server\share`), as src/backends/sh.ts reads one.
 */
const qualified = folder => process.platform === "win32"
	? /^[A-Za-z]:[\\/]/.test(folder) || /^[\\/]{2}[^\\/]+[\\/][^\\/]+/.test(folder)
	: isAbsolute(folder);

/**
 * The gh in the first qualified folder on PATH that holds one this process can run, never one a relative, drive-less
 * or empty entry names; undefined when none does.
 */
function ghProgram() {
	const name = process.platform === "win32" ? "gh.exe" : "gh";
	for (const folder of (process.env.PATH ?? "").split(delimiter)) {
		if (!qualified(folder)) continue;
		const path = join(folder, name);
		if (statSync(path, { throwIfNoEntry: false })?.isFile() && (process.platform === "win32" || canRun(path))) return path;
	}
	return undefined;
}

/** Whether this process may run the file `path`. */
const canRun = path => {
	try {
		accessSync(path, constants.X_OK);
		return true;
	} catch {
		return false;
	}
};

/** Downloads the release file `url` names into `zip` with gh signed in to github.com; false, having said why, when it can't. */
function downloadSignedIn(zip) {
	const [, owner, repository, tag, file] = release;
	const gh = ghProgram();
	const signedIn = gh === undefined ? undefined : spawnSync(gh, ["auth", "status", "--hostname", "github.com", "--active"], { stdio: "ignore" });
	if (signedIn === undefined || signedIn.error !== undefined || signedIn.status !== 0) {
		process.stderr.write(`${file} is in release ${tag} of ${owner}/${repository}, which needs your GitHub sign-in, and ${gh === undefined ? "there is no gh on PATH" : "gh isn't signed in to github.com here"}: sign in with gh auth login, then run this again\n`);
		return false;
	}
	const download = spawnSync(gh, ["release", "download", "-R", `github.com/${owner}/${repository}`, "-p", file, "-O", zip, "--", tag], { stdio: ["ignore", "inherit", "inherit"] });
	if (download.error === undefined && download.status === 0 && existsSync(zip)) return true;
	process.stderr.write(`gh couldn't download ${file} from release ${tag} of ${owner}/${repository}${download.error === undefined ? ` (exit ${download.status})` : `: ${download.error.message}`}, so nothing was installed: check that your GitHub account can read ${owner}/${repository}\n`);
	return false;
}

/**
 * Moves what `from` holds into `to`: a folder `to` holds already, such as another part of the same tool made, gets what
 * `from`'s holds, and anything else `to` holds already is a clash, which it names and stops at.
 */
function moveInto(from, to) {
	for (const entry of readdirSync(from)) {
		const there = lstatSync(join(to, entry), { throwIfNoEntry: false });
		// The archive's own entry is looked at only when a folder is there already.
		const step = moveStep(there !== undefined, there?.isDirectory() ?? false, there?.isDirectory() === true && lstatSync(join(from, entry)).isDirectory());
		if (step === "clash") return join(to, entry);
		if (step === "merge") {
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
	const downloaded = signIn === "github" ? downloadSignedIn(zip) : downloadWithCurl(zip);
	if (!downloaded) {
		process.exitCode = 1;
	} else {
		// Read as a stream: an archive can be gigabytes.
		const hash = createHash("sha256");
		await pipeline(createReadStream(zip), hash);
		const found = hash.digest("hex");
		if (!unpacks(found, sha256)) {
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
