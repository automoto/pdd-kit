#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { unzip } from "./image-unpack.mjs";

/**
 * Installs a Verus release bundle the way pdd-kit installs it for itself (src/backends/verus/bundle.ts), with only Node and
 * curl. Nothing of the bundle lands where a program runs from before it is checked: the
 * zip is downloaded into a folder of its own that mkdtemp makes, outside every folder the trust account trusts; nothing is
 * unpacked unless its SHA-256 is the one pdd-kit pins; and only the unpacked `.verus` is moved into `<folder>`. The curl
 * it runs is the system's own (/usr/bin, /bin, or Windows' System32), never one PATH names.
 * VERUS_RELEASES_URL names a mirror in GitHub's layout, which the checksum holds to as well.
 *
 *   node verus-install.mjs <version> <bundle: x86-linux or x86-win> <sha256> <folder>
 */
const [version, bundle, sha256, folder] = process.argv.slice(2);
if (!version || !/^x86-(?:linux|win)$/.test(bundle ?? "") || !/^[0-9a-f]{64}$/.test(sha256 ?? "") || !folder) {
	process.stderr.write("usage: node verus-install.mjs <version> <x86-linux|x86-win> <sha256> <folder>\n");
	process.exit(2);
}
const name = `verus-${version}-${bundle}.zip`;
const url = `${process.env.VERUS_RELEASES_URL || "https://github.com/verus-lang/verus/releases/download"}/release/${version}/${name}`;
const curlProgram = (process.platform === "win32" ? [join(process.env.SystemRoot || "C:\\Windows", "System32", "curl.exe")] : ["/usr/bin/curl", "/bin/curl"]).find(path => existsSync(path));
if (curlProgram === undefined) {
	process.stderr.write(`there is no curl in the system's folders (${process.platform === "win32" ? "System32" : "/usr/bin, /bin"}), so nothing was installed\n`);
	process.exit(1);
}
const work = mkdtempSync(join(tmpdir(), "pdd-kit-verus-"));
try {
	const zip = join(work, "verus.zip");
	const curl = spawnSync(curlProgram, ["--proto", "=https,file", "--tlsv1.2", "-sSfL", "-o", zip, url], { stdio: ["ignore", "inherit", "inherit"] });
	if (curl.error !== undefined || curl.status !== 0) {
		process.stderr.write(`curl couldn't download ${url}${curl.error === undefined ? ` (exit ${curl.status})` : `: ${curl.error.message}`}, so nothing was installed\n`);
		process.exitCode = 1;
	} else {
		const found = createHash("sha256").update(readFileSync(zip)).digest("hex");
		if (found !== sha256) {
			process.stderr.write(`${name} has SHA-256 ${found}, not the ${sha256} pdd-kit pins, so nothing was installed\n`);
			process.exitCode = 1;
		} else {
			unzip(zip, join(work, ".verus"));
			const destination = resolve(folder);
			mkdirSync(destination, { recursive: true });
			rmSync(join(destination, ".verus"), { recursive: true, force: true });
			try {
				renameSync(join(work, ".verus"), join(destination, ".verus"));
			} catch {
				// Another filesystem than the temporary folder's: copied, then the copy here is removed below.
				cpSync(join(work, ".verus"), join(destination, ".verus"), { recursive: true, verbatimSymlinks: true });
			}
		}
	}
} finally {
	rmSync(work, { recursive: true, force: true });
}
