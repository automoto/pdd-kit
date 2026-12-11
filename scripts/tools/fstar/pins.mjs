#!/usr/bin/env node
// Prints, as shell assignments for the F* build and smoke scripts to eval, what pdd-kit's code pins about one F* row on
// one platform, so no digest is written in a script.
//
//   node pins.mjs release <platform>   F*'s own release (pulse-c's F*)
//   node pins.mjs source <platform>    pal-csharp's source build of F*
//   node pins.mjs sources              the upstream sources the release carries beside the family's archives
import { fstarDarwinLibraries, fstarLicenseInputs, fstarPin, fstarReleases, karamelPin } from "../../../packages/core/src/backends/pulse-c/toolchain.ts";
import { palcsFStar, palcsFStarBuild } from "../../../packages/core/src/backends/pulse-csharp/setup.ts";

const [row, platform] = process.argv.slice(2);
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const lines = [];
const set = (name, value) => lines.push(`${name}=${quote(value)}`);

if (row === "sources") {
	// GMP's, which the Windows and macOS archives bundle (and PAL's, which carry F*), and whose LGPL asks for its source
	// beside them: one "file url sha256 mirror" a line.
	const gmp = fstarDarwinLibraries.find(library => library.name === "gmp");
	set("sources", `${gmp.url.slice(gmp.url.lastIndexOf("/") + 1)} ${gmp.url} ${gmp.sha256} ${gmp.mirror}`);
	process.stdout.write(`${lines.join("\n")}\n`);
	process.exit(0);
}
if (row !== "release" && row !== "source") {
	process.stderr.write("usage: node pins.mjs release|source <platform>, or node pins.mjs sources\n");
	process.exit(2);
}
const release = fstarReleases[platform];
if (release === undefined) {
	process.stderr.write(`F* ${fstarPin.version} ships no archive for ${platform}: it has ${Object.keys(fstarReleases).join(", ")}\n`);
	process.exit(1);
}
set("tool", "fstar");
set("z3", fstarPin.z3);
set("karamel", karamelPin.version);
set("release_version", fstarPin.version);
set("release_commit", fstarPin.commit);
set("release_asset", release.asset);
set("release_url", `https://github.com/FStarLang/FStar/releases/download/v${fstarPin.version}/${release.asset}`);
set("release_archive_sha256", release.checksums.archive);
set("release_fstar_sha256", release.checksums["fstar.exe"]);
set("release_krml_sha256", release.checksums.krml);
set("release_krmllib_sha256", release.checksums.krmllib);
set("release_z3_sha256", release.checksums.z3);
set("license_inputs", fstarLicenseInputs.map(input => `${input.name} ${input.url} ${input.sha256}`).join("\n"));
set("darwin_libraries", fstarDarwinLibraries.map(library => `${library.name} ${library.version} ${library.url} ${library.sha256} ${library.dylib}`).join("\n"));
// The mirror each library's source is fetched from when its own server doesn't answer: one "name mirror" a line.
set("library_mirrors", fstarDarwinLibraries.flatMap(library => "mirror" in library ? [`${library.name} ${library.mirror}`] : []).join("\n"));
if (row === "release") {
	set("version", fstarPin.version);
	set("commit", fstarPin.commit);
} else {
	if (palcsFStar.z3 !== fstarPin.z3) {
		process.stderr.write(`pal-csharp's F* is handed Z3 ${palcsFStar.z3}, and the release pdd-kit takes Z3 from carries ${fstarPin.z3}\n`);
		process.exit(1);
	}
	const opam = palcsFStarBuild.opam.sha256[platform];
	if (opam === undefined) {
		process.stderr.write(`pdd-kit pins no opam ${palcsFStarBuild.opam.version} for ${platform}\n`);
		process.exit(1);
	}
	const opamAsset = { "linux-x64": "x86_64-linux", "linux-arm64": "arm64-linux", "darwin-arm64": "arm64-macos", "darwin-x64": "x86_64-macos", "win32-x64": "x86_64-windows.exe" }[platform];
	set("version", palcsFStar.commit);
	set("commit", palcsFStar.commit);
	set("head", palcsFStar.head);
	set("merged", palcsFStar.merged);
	set("fstar_repository", "https://github.com/FStarLang/FStar.git");
	set("opam_version", palcsFStarBuild.opam.version);
	set("opam_url", `https://github.com/ocaml/opam/releases/download/${palcsFStarBuild.opam.version}/opam-${palcsFStarBuild.opam.version}-${opamAsset}`);
	set("opam_sha256", opam);
	set("opam_repository", palcsFStarBuild.opamRepository.url);
	set("opam_repository_commit", palcsFStarBuild.opamRepository.commit);
	set("ocaml", palcsFStarBuild.ocaml);
}
process.stdout.write(`${lines.join("\n")}\n`);
