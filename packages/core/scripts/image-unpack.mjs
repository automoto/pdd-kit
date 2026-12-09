#!/usr/bin/env node
import { spawn } from "node:child_process";
import { chmodSync, closeSync, createReadStream, fstatSync, mkdirSync, openSync, readSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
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
 * Unpacks a whole zip archive into `folder`, reading one entry at a time: folders, files with the Unix mode the archive
 * records (so executables stay executable) and symbolic links. Each file's size and CRC-32 must be what the archive's
 * directory says. Only stored and deflated entries are read, and no ZIP64 archive, which nothing pdd-kit unpacks is.
 */
export function unzip(archive, folder) {
	const fd = openSync(archive, "r");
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
			const path = join(folder, ...relative.split("/"));
			if (name.endsWith("/")) {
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
				if (posix.isAbsolute(target) || posix.normalize(posix.join(posix.dirname(relative), target)).startsWith("..")) throw new Error(`the zip entry ${name} links outside the folder`);
				symlinkSync(target, path);
				continue;
			}
			writeFileSync(path, content);
			chmodSync(path, mode & 0o777 || 0o644);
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
