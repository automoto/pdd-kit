import { join, resolve } from "node:path";
import { execProgramSync, thisNode } from "../../../../packages/core/src/program-launch.ts";
import { lineCoverage, makeRunFolder, readReports, removeRunFolder } from "../../McpRoots/crosscheck/coverage.mjs";

const root = resolve(import.meta.dirname, "../../../..", "packages/core");
const measured = {
  "src/backends/install.ts": ["function artifactInstall(", "export async function pinnedToolHome(", "async function moveInto("],
  "src/backends/verifier-archives.ts": ["function archiveParts(", "export function verifierArtifacts(", "export async function verifierBuild(", "export function verifierTool("],
  "scripts/artifact-install.mjs": ["function downloadSignedIn(", "function destinationOf(", "function moveInto(", "const work = mkdtempSync("],
};
const run = makeRunFolder();
try {
  execProgramSync(thisNode, [join(import.meta.dirname, "replay.mjs")], { env: { ...process.env, NODE_V8_COVERAGE: run.folder } });
  const reports = readReports(run);
  let lines = 0;
  let misses = 0;
  for (const [file, functions] of Object.entries(measured)) for (const head of functions) {
    const result = lineCoverage(reports, join(root, file), head);
    lines += result.lines;
    misses += result.missed.length;
    console.log(`${file}:${result.start} missed ${result.missed.length} of ${result.lines}`);
  }
  console.log(`${(100 * (lines - misses) / lines).toFixed(1)}%`);
} finally {
  removeRunFolder(run);
}
