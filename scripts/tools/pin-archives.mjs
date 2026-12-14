import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { isCommit, isToolsTag } from "../../packages/core/src/tool-manifest-rules.ts";

const [file, expected] = process.argv.slice(2);
if (!file || !expected) throw new Error("usage: node scripts/tools/pin-archives.mjs tools-manifest.json SHA256");
const bytes = readFileSync(file);
const sha256 = createHash("sha256").update(bytes).digest("hex");
if (sha256 !== expected) throw new Error(`Manifest SHA-256 ${sha256} does not match ${expected}`);
const { tag, commit, tools } = JSON.parse(bytes);
if (!isToolsTag(tag ?? "") || !isCommit(commit ?? "") || !Array.isArray(tools) || !tools.length) throw new Error("Invalid verifier release");
const pins = tools.map(({ tool, version, platform, alias, file, sha256, glibc, part, parts }) => {
  const target = alias ?? platform;
  const name = `${tool}-${version}${target ? `-${target}` : ""}${part ? `.part${part}` : ""}.zip`;
  if (name !== file || !/^[a-zA-Z0-9][a-zA-Z0-9._+-]{0,199}$/.test(file) || !/^[a-f0-9]{64}$/.test(sha256)) throw new Error(`Invalid archive ${file}`);
  return { tool, version, platform, alias, file, sha256, glibc, part, parts };
});
process.stdout.write(`import type { Platform } from "./install.ts";

export const verifierRelease = ${JSON.stringify({ tag, commit, sha256 })} as const;

export type VerifierPin = {
  tool: string;
  version: string;
  platform: Platform | null;
  alias?: Platform;
  file: string;
  sha256: string;
  glibc?: Partial<Record<Platform, string>>;
  part?: number;
  parts?: number;
};

export const verifierPins: readonly VerifierPin[] = [
${pins.map(pin => `  ${JSON.stringify(pin)},`).join("\n")}
];
`);
