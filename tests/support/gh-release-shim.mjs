#!/usr/bin/env node
// Stands in for gh while tests/release-install.test.ts installs a release the release workflow built but hasn't
// published: the installers then run unchanged, with gh's answers coming from that build.
//
// - `gh release download TAG …` serves the files from PDD_KIT_RELEASE_TEST_ASSETS, only for PDD_KIT_RELEASE_TEST_TAG,
//   and fails as gh does when a pattern matches no file.
// - `gh attestation …` answers as a gh too old to check build provenance only when PDD_KIT_RELEASE_TEST_UNATTESTED=1,
//   and never on a tag's run (GITHUB_REF_TYPE=tag), where the real attestation of these bytes exists and is checked.
// - Every other command goes to the real gh, PDD_KIT_GH_REAL. With PDD_KIT_GH_LOG, each `gh attestation …` it passes on
//   is written there with the real gh's exit code, one JSON line each, so a test can tell provenance was checked.
import { spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, matchesGlob } from "node:path";

const args = process.argv.slice(2);

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function serve([tag, ...options]) {
  if (!process.env.PDD_KIT_RELEASE_TEST_ASSETS) fail("PDD_KIT_RELEASE_TEST_ASSETS names no folder of release files");
  if (tag !== process.env.PDD_KIT_RELEASE_TEST_TAG) fail(`release not found: ${tag}`);
  const patterns = [];
  let into = ".";
  for (let index = 0; index < options.length; index++) {
    const option = options[index];
    if (option === "-p" || option === "--pattern") patterns.push(options[++index]);
    else if (option === "-D" || option === "--dir") into = options[++index];
    else if (option === "-R" || option === "--repo") index++;
    else if (option !== "--clobber") fail(`the release test's gh serves no option ${option}`);
  }
  const files = readdirSync(process.env.PDD_KIT_RELEASE_TEST_ASSETS);
  mkdirSync(into, { recursive: true });
  for (const pattern of patterns) {
    const matched = files.filter(file => matchesGlob(file, pattern));
    if (matched.length === 0) fail(`no assets match the file pattern ${pattern}`);
    for (const file of matched) copyFileSync(join(process.env.PDD_KIT_RELEASE_TEST_ASSETS, file), join(into, file));
  }
}

const unattested = process.env.PDD_KIT_RELEASE_TEST_UNATTESTED === "1" && process.env.GITHUB_REF_TYPE !== "tag";

if (args[0] === "release" && args[1] === "download") {
  serve(args.slice(2));
} else if (args[0] === "attestation" && unattested) {
  fail('unknown command "attestation" for "gh"');
} else {
  if (!process.env.PDD_KIT_GH_REAL) fail("PDD_KIT_GH_REAL names no gh to pass the command to");
  const real = spawnSync(process.env.PDD_KIT_GH_REAL, args, { stdio: "inherit" });
  if (real.error) fail(`the real gh didn't run: ${real.error.message}`);
  if (args[0] === "attestation" && process.env.PDD_KIT_GH_LOG) appendFileSync(process.env.PDD_KIT_GH_LOG, `${JSON.stringify({ args, status: real.status })}\n`);
  process.exit(real.status ?? 1);
}
