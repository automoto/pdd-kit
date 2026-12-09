#!/usr/bin/env node
import { spawn } from "node:child_process";
import { chmodSync, closeSync, createReadStream, fstatSync, lstatSync, mkdirSync, openSync, readlinkSync, readSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, posix, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { pipeline } from "node:stream/promises";
import { crc32, createZstdDecompress, inflateRawSync } from "node:zlib";

/**
 * Unpacks toolchain archives with Node alone (tar and gzip, but no zstd and no unzip). Each archive is checked against
 * the SHA-256 pdd-kit pins before it gets here.
 *
 *   node image-unpack.mjs untar-zstd <archive.tar.zst> <folder> [<leading folders to strip>]
 *   node image-unpack.mjs unzip <archive.zip> <folder>
 */

/**
 * Unpacks a zstd-compressed tar archive into `folder` with the system's tar, stripping `strip` leading folders. tar stops
 * reading at the archive's end-of-archive blocks, and a release archive can hold more after them, so the stream into tar
 * may be cut short when tar is done: tar's exit, not the stream, says whether everything was unpacked. A stream that
 * breaks off before then leaves tar short of its end, which tar fails on.
 */
export async function untarZstd(archive, folder, strip = 0) {
	mkdirSync(folder, { recursive: true });
	const tar = spawn("tar", ["-x", "-C", folder, ...strip ? [`--strip-components=${strip}`] : []], { stdio: ["pipe", "inherit", "inherit"] });
	const exited = new Promise((resolve, reject) => {
		tar.once("error", reject);
		tar.once("close", resolve);
	});
	const fed = pipeline(createReadStream(archive), createZstdDecompress(), tar.stdin).then(() => undefined, error => error);
	const [code, feeding] = await Promise.all([exited, fed]);
	if (code !== 0) throw new Error(`tar exited with ${code} unpacking ${archive}${feeding ? ` (${feeding.message})` : ""}`);
}

/** A path inside a zip archive that stays inside the folder it is unpacked into: relative, with no `..` part. */
function safeName(name) {
	const parts = name.split("/");
	if (name.startsWith("/") || name.includes("\\") || parts.some(part => part === "..")) throw new Error(`the zip entry ${name} would land outside the folder`);
	return parts.filter(part => part && part !== ".").join("/");
}

/**
 * Whether a link's target is a relative path spelled the POSIX way: no leading slash, drive or backslash, each of which
 * Windows reads as another path. Node writes a link's `/` as `\` on Windows, so there a link of more than one part reads
 * back with a backslash and is refused: no tool archive for Windows holds links.
 */
const posixRelative = target => target !== "" && !target.startsWith("/") && !target.includes("\\") && !/^[A-Za-z]:/.test(target);

/**
 * Why the link at `relative` in `folder` doesn't lead to a file or folder inside `folder`, or nothing when it does. It is
 * followed a part at a time, each link on the way too, with `folder` as the top: a `..` above it leaves it, even when the
 * rest would come back in. A part after a file leads to nothing, as the system reads it, and so does a chain of more
 * than 40 links in all. Then the system's own realpath must agree that the link leads inside `folder`.
 */
function linkProblem(folder, relative) {
	let hops = 0;
	const walk = (start, target) => {
		if (++hops > 40) return "links to nothing in the folder";
		if (!posixRelative(target)) return "links outside the folder";
		const parts = [...start];
		const pieces = target.split("/");
		for (let index = 0; index < pieces.length; index++) {
			const part = pieces[index];
			const more = index < pieces.length - 1;
			if (part === "" || part === ".") continue;
			if (part === "..") {
				if (parts.length === 0) return "links outside the folder";
				parts.pop();
				continue;
			}
			const found = lstatSync(join(folder, ...parts, part), { throwIfNoEntry: false });
			if (found === undefined) return "links to nothing in the folder";
			if (found.isSymbolicLink()) {
				const next = walk(parts, readlinkSync(join(folder, ...parts, part)));
				if (typeof next === "string") return next;
				parts.splice(0, parts.length, ...next);
				if (more && !lstatSync(join(folder, ...parts)).isDirectory()) return "links to nothing in the folder";
				continue;
			}
			if (more && !found.isDirectory()) return "links to nothing in the folder";
			parts.push(part);
		}
		return parts;
	};
	const parts = relative.split("/");
	const found = walk(parts.slice(0, -1), readlinkSync(join(folder, ...parts)));
	if (typeof found === "string") return found;
	let real;
	try {
		real = realpathSync.native(join(folder, ...parts));
	} catch {
		return "links to nothing in the folder";
	}
	const root = realpathSync.native(folder);
	return real === root || real.startsWith(`${root}${sep}`) ? undefined : "links outside the folder";
}

/**
 * Unpacks a whole zip archive into `folder`, reading one entry at a time: folders, files with the Unix mode the archive
 * records (so executables stay executable) and symbolic links. Each file's size and CRC-32 must be what the archive's
 * directory says. Only stored and deflated entries are read, and no ZIP64 archive, which nothing pdd-kit unpacks is.
 * Nothing is unpacked through a link the archive made, and each link must lead, once every entry is unpacked, to a file
 * or folder inside `folder` without leaving it on the way: an archive that breaks either rule stops it.
 */
export function unzip(archive, folder) {
	const fd = openSync(archive, "r");
	// The folders inside `folder` known to be folders and not links, and each link the archive made, by its entry.
	const folders = new Set([""]);
	const links = [];
	/** Stops unless each folder `relative` is in, inside `folder`, is a folder of its own or not there yet. */
	const noLinkAbove = (name, relative) => {
		const parts = relative.split("/").slice(0, -1);
		for (let at = 1; at <= parts.length; at++) {
			const above = parts.slice(0, at).join("/");
			if (folders.has(above)) continue;
			const found = lstatSync(join(folder, ...parts.slice(0, at)), { throwIfNoEntry: false });
			if (found?.isSymbolicLink()) throw new Error(`the zip entry ${name} would be unpacked through the link ${above}`);
			if (found?.isDirectory()) folders.add(above);
		}
	};
	try {
		const read = (offset, length) => {
			const bytes = Buffer.alloc(length);
			let done = 0;
			while (done < length) {
				const got = readSync(fd, bytes, done, length - done, offset + done);
				if (got === 0) throw new Error(`${archive} ends early`);
				done += got;
			}
			return bytes;
		};
		const size = fstatSync(fd).size;
		const tailLength = Math.min(size, 22 + 0xffff);
		const tail = read(size - tailLength, tailLength);
		let end = -1;
		for (let at = tail.length - 22; at >= 0; at--) {
			if (tail.readUInt32LE(at) === 0x06054b50) { end = at; break; }
		}
		if (end === -1) throw new Error(`${archive} is not a zip file`);
		const count = tail.readUInt16LE(end + 10);
		const directorySize = tail.readUInt32LE(end + 12);
		const directoryOffset = tail.readUInt32LE(end + 16);
		if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) throw new Error(`${archive} is a ZIP64 archive`);
		const directory = read(directoryOffset, directorySize);
		mkdirSync(folder, { recursive: true });
		let entry = 0;
		for (let index = 0; index < count; index++) {
			if (entry + 46 > directory.length || directory.readUInt32LE(entry) !== 0x02014b50) throw new Error(`the directory of ${archive} is damaged`);
			const madeBy = directory.readUInt16LE(entry + 4) >> 8;
			const method = directory.readUInt16LE(entry + 10);
			const crc = directory.readUInt32LE(entry + 16);
			const compressedSize = directory.readUInt32LE(entry + 20);
			const fileSize = directory.readUInt32LE(entry + 24);
			const nameLength = directory.readUInt16LE(entry + 28);
			const extraLength = directory.readUInt16LE(entry + 30);
			const commentLength = directory.readUInt16LE(entry + 32);
			const attributes = directory.readUInt32LE(entry + 38);
			const local = directory.readUInt32LE(entry + 42);
			const name = directory.toString("utf8", entry + 46, entry + 46 + nameLength);
			entry += 46 + nameLength + extraLength + commentLength;
			const relative = safeName(name);
			if (!relative) continue;
			noLinkAbove(name, relative);
			const path = join(folder, ...relative.split("/"));
			if (name.endsWith("/")) {
				// A folder entry over what an earlier entry made is refused as a file's is: a link there would be followed.
				const found = lstatSync(path, { throwIfNoEntry: false });
				if (found?.isSymbolicLink()) throw new Error(`the zip entry ${name} would be unpacked through the link ${relative}`);
				if (found !== undefined && !found.isDirectory()) throw new Error(`the zip entry ${name} would be written over what the archive already unpacked there`);
				mkdirSync(path, { recursive: true });
				continue;
			}
			if (compressedSize === 0xffffffff || fileSize === 0xffffffff || local === 0xffffffff) throw new Error(`the zip entry ${name} is a ZIP64 entry`);
			const header = read(local, 30);
			if (header.readUInt32LE(0) !== 0x04034b50) throw new Error(`the zip entry ${name} is damaged`);
			const stored = read(local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28), compressedSize);
			const content = method === 0 ? stored : method === 8 ? inflateRawSync(stored) : undefined;
			if (!content) throw new Error(`the zip entry ${name} uses compression method ${method}`);
			if (content.length !== fileSize || crc32(content) !== crc) throw new Error(`the zip entry ${name} doesn't unpack to what the archive says`);
			const mode = madeBy === 3 ? attributes >>> 16 : 0;
			mkdirSync(dirname(path), { recursive: true });
			if ((mode & 0o170000) === 0o120000) {
				const target = content.toString("utf8");
				if (!posixRelative(target) || posix.normalize(posix.join(posix.dirname(relative), target)).startsWith("..")) throw new Error(`the zip entry ${name} links outside the folder`);
				symlinkSync(target, path);
				links.push({ name, relative });
				continue;
			}
			// A file is only ever made, never written over: a link of its name, made by an earlier entry, would be followed.
			try {
				writeFileSync(path, content, { flag: "wx" });
			} catch (error) {
				if (error?.code === "EEXIST") throw new Error(`the zip entry ${name} would be written over what the archive already unpacked there`);
				throw error;
			}
			chmodSync(path, mode & 0o777 || 0o644);
		}
		// A link's target is read inside the folder on its own, but it can lead out of it through another link, even to come
		// back in by the folder's own name, which leads elsewhere once the folder moves into place: each is followed here, a
		// part at a time, with the folder as the top.
		for (const { name, relative } of links) {
			const problem = linkProblem(folder, relative);
			if (problem !== undefined) throw new Error(`the zip entry ${name} ${problem}`);
		}
	} finally {
		closeSync(fd);
	}
}

const run = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
const [command, archive, folder, strip] = process.argv.slice(2);
if (run && command === "untar-zstd" && archive && folder) {
	await untarZstd(archive, folder, Number(strip ?? 0));
} else if (run && command === "unzip" && archive && folder) {
	unzip(archive, folder);
} else if (run) {
	process.stderr.write("usage: node image-unpack.mjs untar-zstd <archive.tar.zst> <folder> [<strip>] | unzip <archive.zip> <folder>\n");
	process.exitCode = 2;
}
