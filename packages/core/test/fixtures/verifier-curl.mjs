import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { basename, join } from "node:path";

const systemCurl = process.platform === "win32"
  ? [join(process.env.SystemRoot || "C:\\Windows", "System32", "curl.exe")]
  : ["/usr/bin/curl", "/bin/curl"];
const { existsSync } = fs;
fs.existsSync = path => systemCurl.includes(path) ? process.env.PDD_TEST_CURL_MISSING !== "1" : existsSync(path);

const { spawnSync } = childProcess;
childProcess.spawnSync = (program, args, options) => {
  const name = basename(program).toLowerCase().replace(/\.exe$/, "");
  assert.notEqual(name, "gh", "public verifier archives must not use gh");
  if (name !== "curl") return spawnSync(program, args, options);
  assert.ok(systemCurl.includes(program), `expected the system's curl, got ${program}`);
  assert.deepEqual(args.slice(0, -2), ["-q", "--proto", "=https", "--proto-redir", "=https", "--tlsv1.2", "-fsSL", "--retry", "3", "-o"]);
  assert.ok(!Object.keys(options.env ?? process.env).some(key => /^(GH|GITHUB)_TOKEN$/i.test(key)), "curl received a GitHub token");
  const [zip, url] = args.slice(-2);
  assert.match(url, /^https:\/\/github\.com\/githubnext\/pdd-kit\/releases\/download\/tools-[\d.]+\/[\w.+-]+$/);
  if (process.env.PDD_TEST_CURL_LOG) fs.appendFileSync(process.env.PDD_TEST_CURL_LOG, `${url}\n`);
  if (process.env.PDD_TEST_CURL_FILE) fs.copyFileSync(process.env.PDD_TEST_CURL_FILE, zip);
  return { status: Number(process.env.PDD_TEST_CURL_STATUS ?? 7) };
};
syncBuiltinESMExports();
