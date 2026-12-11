#!/usr/bin/env node
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, createReadStream, createWriteStream, linkSync, lstatSync, mkdirSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { dirname, join, posix, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { crc32, createInflateRaw, createZstdDecompress, inflateRawSync, zstdDecompressSync } from "node:zlib";

// The rules are TypeScript, which Node won't load from under node_modules, where pdd-kit's installers run this. Node
// warns that stripping types is experimental as they load: that is pdd-kit's own business, never its reader's, so the
// warning is held back while they load, whoever runs this.
const emitWarning = process.emitWarning;
process.emitWarning = (warning, ...rest) => {
	const text = typeof warning === "string" ? warning : warning?.message ?? "";
	if (text.includes("stripTypeScriptTypes")) return;
	return emitWarning.call(process, warning, ...rest);
};
let rules;
let paths;
try {
	await import("../register-typescript.mjs");
	rules = await import("../src/unpack-rules.ts");
	paths = await import("../src/workflows/lib/repository-paths.ts");
} finally {
	process.emitWarning = emitWarning;
}
const { directoryFits, entryPath, linkFits, readsWhole, zip64Sizes } = rules;

/**
 * Whether Node runs this file as its script, by whatever link or spelling its command line names it. A first argument
 * that names no file, as `node -e` gives when it imports this, is not this file.
 */
const runsAsScript = () => {
	try {
		return process.argv[1] !== undefined && paths.realPathAsStored(process.argv[1]) === paths.realPathAsStored(fileURLToPath(import.meta.url));
	} catch {
		return false;
	}
};
const run = runsAsScript();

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

/**
 * The path the zip entry `name` gives inside the folder, `/` between its parts: a name that isn't relative, holds a
 * backslash or has a `..` part is refused (src/unpack-rules.ts decides it). That the file lands there, past links and
 * what is in the folder already, is for the checks below as each entry is written.
 */
function safeName(name) {
	const path = entryPath(name);
	if (!path.ok) throw new Error(`the zip entry ${name} would land outside the folder`);
	return path.parts.join("/");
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
 * The errors of a hard link that a volume without them gives: EPERM (Linux's FAT), ENOTSUP and EOPNOTSUPP, ENOSYS,
 * EXDEV, and EISDIR, which Node reports for Windows' ERROR_INVALID_FUNCTION (FAT and exFAT).
 */
const noHardLink = new Set(["EPERM", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EXDEV", "EISDIR"]);

/** The size, in bytes, of each read of a big entry as it streams. */
const streamChunk = 1024 * 1024;

/**
 * The values of an entry's ZIP64 field in its extra field, in the order they stand there: up to three of 8 bytes each,
 * as many as the field's length holds and the extra field has room for. src/unpack-rules.ts decides which is which.
 */
function zip64Values(name, extra) {
	for (let at = 0; at + 4 <= extra.length;) {
		const id = extra.readUInt16LE(at);
		const length = extra.readUInt16LE(at + 2);
		if (id === 1) {
			const room = Math.min(length, extra.length - at - 4);
			return Array.from({ length: Math.min(3, Math.floor(room / 8)) }, (_, index) => Number(extra.readBigUInt64LE(at + 4 + 8 * index)));
		}
		at += 4 + length;
	}
	throw new Error(`the zip entry ${name} has no ZIP64 field`);
}

/**
 * Unpacks a whole zip archive into `folder`, one entry at a time, each streamed from the archive to its file, so no file
 * is ever held in memory whole: folders, files with the Unix mode the archive records (so executables stay executable)
 * and symbolic links. Each file's size and CRC-32 must be what the archive's directory says. An entry is stored,
 * deflated or zstd's, and the archive may be written the ZIP64 way, as one with more than 65,535 entries or over 4 GiB
 * is. Nothing is unpacked through a link the archive made, and each link must lead, once every entry is unpacked, to a
 * file or folder inside `folder` without leaving it on the way: an archive that breaks either rule stops it.
 *
 * Each file is written first under a random name in a folder of the unpacker's own inside `folder`, then given its name
 * with a hard link, which makes a new name or fails, never following or replacing what has that name: a file made
 * exclusively in its place, as Linux and macOS make one, would on Windows be made where a dangling link of its name
 * leads. So `folder`'s volume must support hard links, as NTFS, ext4, APFS, tmpfs and overlayfs do; on one that doesn't,
 * the unpacker stops. Its own folder is removed at the end, on an error too.
 */
export async function unzip(archive, folder) {
	const file = await open(archive, "r");
	let staging;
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
		const size = (await file.stat()).size;
		/** Stops unless the bytes from `offset`, `length` of them, are inside the archive: never past its end. */
		const within = (offset, length) => {
			if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset + length > size) throw new Error(`${archive} names bytes past its end`);
		};
		const read = async (offset, length) => {
			within(offset, length);
			const bytes = Buffer.alloc(length);
			let done = 0;
			while (done < length) {
				const { bytesRead } = await file.read(bytes, done, length - done, offset + done);
				if (bytesRead === 0) throw new Error(`${archive} ends early`);
				done += bytesRead;
			}
			return bytes;
		};
		/** The bytes from `offset`, `length` of them, a chunk at a time, read from the archive already open. */
		const chunks = async function* (offset, length) {
			within(offset, length);
			for (let at = 0; at < length; at += streamChunk) yield await read(offset + at, Math.min(streamChunk, length - at));
		};
		const tailLength = Math.min(size, 22 + 0xffff);
		const tailStart = size - tailLength;
		const tail = await read(tailStart, tailLength);
		let end = -1;
		for (let at = tail.length - 22; at >= 0; at--) {
			if (tail.readUInt32LE(at) === 0x06054b50) { end = at; break; }
		}
		if (end === -1) throw new Error(`${archive} is not a zip file`);
		let count = tail.readUInt16LE(end + 10);
		let directorySize = tail.readUInt32LE(end + 12);
		let directoryOffset = tail.readUInt32LE(end + 16);
		// A ZIP64 archive puts its counts in the ZIP64 end record, which the locator just before the end record names.
		const locator = tailStart + end - 20;
		const located = locator >= 0 ? await read(locator, 20) : undefined;
		if (located?.readUInt32LE(0) === 0x07064b50) {
			const record = await read(Number(located.readBigUInt64LE(8)), 56);
			if (record.readUInt32LE(0) !== 0x06064b50) throw new Error(`the ZIP64 end record of ${archive} is damaged`);
			count = Number(record.readBigUInt64LE(32));
			directorySize = Number(record.readBigUInt64LE(40));
			directoryOffset = Number(record.readBigUInt64LE(48));
		} else if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
			throw new Error(`${archive} says it is a ZIP64 archive, but has no ZIP64 end record`);
		}
		// The central directory is read whole, so it is capped before anything is allocated for it: 64 MiB, or what `count`
		// headers at their longest can take, whichever is smaller.
		if (!Number.isSafeInteger(directorySize) || !directoryFits(directorySize, count)) throw new Error(`the central directory of ${archive} is ${directorySize} bytes, over the ${Math.min(64 * 1024 * 1024, count * (46 + 3 * 0xffff))} bytes pdd-kit reads`);
		const directory = await read(directoryOffset, directorySize);
		mkdirSync(folder, { recursive: true });
		// The folder is the unpacker's own only once its exclusive mkdir has made it: a name already taken is never removed.
		const candidate = join(folder, `.unzip-${randomBytes(16).toString("hex")}`);
		mkdirSync(candidate, { mode: 0o700 });
		staging = candidate;
		let staged = 0;
		let entry = 0;
		for (let index = 0; index < count; index++) {
			if (entry + 46 > directory.length || directory.readUInt32LE(entry) !== 0x02014b50) throw new Error(`the directory of ${archive} is damaged`);
			const madeBy = directory.readUInt16LE(entry + 4) >> 8;
			const method = directory.readUInt16LE(entry + 10);
			const crc = directory.readUInt32LE(entry + 16);
			let compressedSize = directory.readUInt32LE(entry + 20);
			let fileSize = directory.readUInt32LE(entry + 24);
			const nameLength = directory.readUInt16LE(entry + 28);
			const extraLength = directory.readUInt16LE(entry + 30);
			const commentLength = directory.readUInt16LE(entry + 32);
			const attributes = directory.readUInt32LE(entry + 38);
			let local = directory.readUInt32LE(entry + 42);
			const name = directory.toString("utf8", entry + 46, entry + 46 + nameLength);
			const extra = directory.subarray(entry + 46 + nameLength, entry + 46 + nameLength + extraLength);
			entry += 46 + nameLength + extraLength + commentLength;
			// Each value too big for its field is 0xffffffff there, and stands in the ZIP64 field instead.
			if (fileSize === 0xffffffff || compressedSize === 0xffffffff || local === 0xffffffff) {
				const sizes = zip64Sizes(fileSize, compressedSize, local, zip64Values(name, extra));
				if (!sizes.ok) throw new Error(`the zip entry ${name} has a short ZIP64 field`);
				({ fileSize, compressedSize, offset: local } = sizes);
			}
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
			if (method !== 0 && method !== 8 && method !== 93) throw new Error(`the zip entry ${name} uses compression method ${method}`);
			const header = await read(local, 30);
			if (header.readUInt32LE(0) !== 0x04034b50) throw new Error(`the zip entry ${name} is damaged`);
			const start = local + 30 + header.readUInt16LE(26) + header.readUInt16LE(28);
			const mode = madeBy === 3 ? attributes >>> 16 : 0;
			mkdirSync(dirname(path), { recursive: true });
			const link = (mode & 0o170000) === 0o120000;
			// A link's target is short: it is always read whole, and checked, never streamed to a file.
			if (link && !linkFits(fileSize, compressedSize)) throw new Error(`the zip entry ${name} is a link to a target longer than any path`);
			// A file or link is only ever made, never written over: a link of its name, made by an earlier entry, would be followed.
			const made = error => error?.code === "EEXIST" ? new Error(`the zip entry ${name} would be written over what the archive already unpacked there`) : error;
			// The file as written under its own name in `staging`, which is then linked into its place and removed.
			const temporary = join(staging, String(staged++));
			const place = () => {
				try {
					linkSync(temporary, path);
				} catch (error) {
					if (noHardLink.has(error?.code)) throw new Error(`the zip entry ${name} can't be unpacked into ${folder}: its volume must support hard links, which the unpacker makes each file with (${error.code})`);
					throw made(error);
				} finally {
					rmSync(temporary, { force: true });
				}
			};
			if (readsWhole(link, fileSize, compressedSize)) {
				// Most entries are small: each is read and unpacked whole, which is quicker than a stream of its own. What it
				// unpacks to is never let past the size its archive records, whatever the compressed bytes say.
				const stored = await read(start, compressedSize);
				const limit = { maxOutputLength: fileSize + 1 };
				const content = method === 0 ? stored : method === 8 ? inflateRawSync(stored, limit) : zstdDecompressSync(stored, limit);
				if (content.length !== fileSize || crc32(content) !== crc) throw new Error(`the zip entry ${name} doesn't unpack to what the archive says`);
				if (link) {
					const target = content.toString("utf8");
					const lands = posix.normalize(posix.join(posix.dirname(relative), target));
					if (!posixRelative(target) || lands === ".." || lands.startsWith("../")) throw new Error(`the zip entry ${name} links outside the folder`);
					try {
						symlinkSync(target, path);
					} catch (error) {
						throw made(error);
					}
					links.push({ name, relative });
					continue;
				}
				writeFileSync(temporary, content, { flag: "wx" });
			} else {
				// A big entry streams from the archive to its file, counted and checked as it goes by.
				let unpacked = 0;
				let sum = 0;
				const check = new Transform({
					transform(chunk, _encoding, done) {
						unpacked += chunk.length;
						sum = crc32(chunk, sum);
						done(unpacked > fileSize ? new Error(`the zip entry ${name} doesn't unpack to what the archive says`) : null, chunk);
					},
				});
				await pipeline([Readable.from(chunks(start, compressedSize)), ...method === 0 ? [] : [method === 8 ? createInflateRaw() : createZstdDecompress()], check, createWriteStream(temporary, { flags: "wx" })]);
				if (unpacked !== fileSize || sum !== crc) throw new Error(`the zip entry ${name} doesn't unpack to what the archive says`);
			}
			chmodSync(temporary, mode & 0o777 || 0o644);
			place();
		}
		// A link's target is read inside the folder on its own, but it can lead out of it through another link, even to come
		// back in by the folder's own name, which leads elsewhere once the folder moves into place: each is followed here, a
		// part at a time, with the folder as the top.
		for (const { name, relative } of links) {
			const problem = linkProblem(folder, relative);
			if (problem !== undefined) throw new Error(`the zip entry ${name} ${problem}`);
		}
	} finally {
		try {
			if (staging !== undefined) rmSync(staging, { recursive: true, force: true });
		} finally {
			await file.close();
		}
	}
}

const [command, archive, folder, strip] = process.argv.slice(2);
if (run && command === "untar-zstd" && archive && folder) {
	await untarZstd(archive, folder, Number(strip ?? 0));
} else if (run && command === "unzip" && archive && folder) {
	await unzip(archive, folder);
} else if (run) {
	process.stderr.write("usage: node image-unpack.mjs untar-zstd <archive.tar.zst> <folder> [<strip>] | unzip <archive.zip> <folder>\n");
	process.exitCode = 2;
}
