#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createWriteStream, rmSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const [url, out, sha256, sha512] = process.argv.slice(2);
if (!url?.startsWith("https://") || !out || !/^[0-9a-f]{64}$/.test(sha256 ?? "") || (sha512 !== undefined && !/^[0-9a-f]{128}$/.test(sha512))) {
  process.stderr.write("usage: node fetch.mjs <https url> <out> <sha256> [sha512]\n");
  process.exit(2);
}
const response = await fetch(url, { redirect: "follow" });
if (!response.ok || !response.body) {
  process.stderr.write(`${url} answered ${response.status}\n`);
  process.exit(1);
}
const digests = { sha256: createHash("sha256"), sha512: createHash("sha512") };
const body = Readable.fromWeb(response.body);
body.on("data", chunk => { digests.sha256.update(chunk); digests.sha512.update(chunk); });
await pipeline(body, createWriteStream(out));
const found = { sha256: digests.sha256.digest("hex"), sha512: digests.sha512.digest("hex") };
const wrong = [["sha256", sha256], ["sha512", sha512]].filter(([name, want]) => want !== undefined && found[name] !== want);
if (wrong.length) {
  rmSync(out, { force: true });
  process.stderr.write(wrong.map(([name, want]) => `${url} has ${name.toUpperCase()} ${found[name]}, not the pinned ${want}\n`).join(""));
  process.exit(1);
}
process.stdout.write(`${JSON.stringify({ url, ...found })}\n`);
