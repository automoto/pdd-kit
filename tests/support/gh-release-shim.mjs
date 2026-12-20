#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

if (args[0] === "curl") {
  const folder = process.env.PDD_KIT_RELEASE_TEST_ASSETS;
  if (!folder) fail("PDD_KIT_RELEASE_TEST_ASSETS names no folder of release files");
  const url = args.find(arg => arg.startsWith("https://"));
  const prefix = `https://github.com/githubnext/pdd-kit/releases/download/${process.env.PDD_KIT_RELEASE_TEST_TAG}/`;
  if (!url?.startsWith(prefix)) fail(`unexpected release URL: ${url}`);
  const name = url.slice(prefix.length);
  if (!readdirSync(folder).includes(name)) fail(`release file not found: ${name}`);
  const at = args.indexOf("-o");
  if (at < 0 || !args[at + 1]) fail("curl needs an output file");
  copyFileSync(join(folder, name), args[at + 1]);
} else {
  if (args[0] !== "attestation" || args[1] !== "verify" || !(args.includes("--help") || args.includes("--bundle"))) fail("unexpected gh command");
  const unattested = process.env.PDD_KIT_RELEASE_TEST_UNATTESTED === "1" && process.env.GITHUB_REF_TYPE !== "tag" && process.env.PDD_KIT_RELEASE_TEST_PUBLISHED !== "1";
  if (unattested) fail('unknown command "attestation" for "gh"');
  if (!process.env.PDD_KIT_GH_REAL) fail("PDD_KIT_GH_REAL names no gh to pass the command to");
  const real = spawnSync(process.env.PDD_KIT_GH_REAL, args, { stdio: "inherit" });
  if (real.error) fail(`the real gh didn't run: ${real.error.message}`);
  if (process.env.PDD_KIT_GH_LOG) appendFileSync(process.env.PDD_KIT_GH_LOG, `${JSON.stringify({ args, status: real.status })}\n`);
  process.exit(real.status ?? 1);
}
