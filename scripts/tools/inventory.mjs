#!/usr/bin/env node
// Prints, as JSON, the tool set a `tools` run must produce: every tool at the version the code pins, on every platform
// its family builds it for, and each platform served by another platform's archive (an x64 Windows build that runs on
// ARM64 Windows under emulation), and every upstream source archive the release carries, with its pinned SHA-256.
// manifest.mjs refuses a set that misses or adds an archive or a source archive. The platform lists here
// are the ones tools.yml's family jobs build and smoke-test on.
//
//   node scripts/tools/inventory.mjs <repository root>
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const root = process.argv[2] ?? process.cwd();
const load = path => import(pathToFileURL(join(root, "packages/core/src/backends", path)).href);
const { verusRelease, verusRust } = await load("verus/release.ts");
const { fstarPin, fstarDarwinLibraries } = await load("pulse-c/toolchain.ts");
const { palPin, palLlvmDarwinX64, palWindowsSources } = await load("pulse-c/pal.ts");
const { palcsNightly } = await load("pulse-csharp/nightly.ts");
const { palcsPin, dotnetRuntimePin, pins: palcsInstallerPins } = await load("pulse-csharp/setup.ts");
const palcsFStarVersion = process.argv[3] === "--installer"
  ? palcsInstallerPins.find(pin => pin.tool === "fstar").version
  : palcsNightly.commit;
const { javaRuntimePin } = await load("java-kit/pins.ts");
const { tlaToolsPin, apalachePin } = await load("tla/pins.ts");
const { gobraPin, gobraZ3Pin } = await load("gobra-kit/pins.ts");
const { leanToolchainPin } = await load("lean-kit/pins.ts");
const { lscPin } = await load("lemmascript/pins.ts");
const installerMode = process.argv[3] === "--installer";

const all = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64", "win32-arm64"];
const unixAndWindows = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"];
const unix = ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64"];
const onArmWindows = { "win32-arm64": "win32-x64" };

const tools = [
  { tool: "verus", version: verusRelease.version, platforms: all },
  { tool: "rust", version: verusRust.version, platforms: all },
  { tool: "fstar", version: fstarPin.version, platforms: unixAndWindows, aliases: onArmWindows },
  { tool: "fstar", version: palcsFStarVersion, platforms: unix },
  { tool: "tla2tools", version: tlaToolsPin.version, platforms: null },
  { tool: "apalache", version: apalachePin.version, platforms: null },
  { tool: "temurin-jre", version: javaRuntimePin.version, platforms: unixAndWindows, aliases: onArmWindows },
  { tool: "lean", version: leanToolchainPin.version, platforms: unixAndWindows, aliases: onArmWindows },
  { tool: "lemmascript", version: lscPin.version, platforms: unixAndWindows, aliases: onArmWindows },
  { tool: "lemmascript-lake", version: lscPin.commit, platforms: null },
  { tool: "pal", version: palPin.version, platforms: unixAndWindows },
  { tool: "pal-csharp", version: palcsPin.version, platforms: unix },
  { tool: "dotnet-runtime", version: dotnetRuntimePin.version, platforms: all },
  ...(installerMode ? [] : [
    { tool: "gobra", version: gobraPin.version, platforms: null },
    { tool: "gobra-z3", version: gobraZ3Pin.version, platforms: unixAndWindows, aliases: onArmWindows },
  ]),
];
// The upstream source archives a license asks the release to carry, unchanged: each name, and the SHA-256 the code pins.
const sources = [
  { file: `temurin-jre-${javaRuntimePin.version}-sources.tar.gz`, sha256: javaRuntimePin.sources.sha256 },
  ...[...palLlvmDarwinX64.sources, ...palWindowsSources].map(({ file, sha256 }) => ({ file, sha256 })),
  ...fstarDarwinLibraries.filter(({ name }) => name === "gmp").map(({ url, sha256 }) => ({ file: url.slice(url.lastIndexOf("/") + 1), sha256 })),
];
process.stdout.write(`${JSON.stringify({ tools, sources }, null, 2)}\n`);
