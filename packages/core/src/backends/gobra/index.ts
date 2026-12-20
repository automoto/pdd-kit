import { unitSource } from "../layout.ts";
import { sourceTool } from "../source.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { trustGateFile, trustGateFolder } from "../trust-kit/file.ts";
import type { ProjectLayout, ProofBackend, ToolPin, Unit } from "../types.ts";
import { verifierHost, verifierInstall, verifierInstallCommand } from "../verifier-archives.ts";
import { gobraCommand, gobraReady } from "./gobra-run.ts";
import { ensureGobra, gobraPin, gobraZ3Pin, javaRuntimePin } from "./pins.ts";
import { gobraSources } from "./sources.ts";
import { gobraSupports } from "./support.ts";
import { gobraTerms } from "./terms.ts";
import { gobraTools } from "./tools.ts";
import { gobraUnitFiles } from "./unit.ts";

/**
 * Gobra proves Go in place: `//@` and `/*@ ... @*\/` contracts sit directly on functions and methods in `.go` files,
 * so stock `go build` and `go test` compile the same code unchanged. Shared lemmas and external package stubs live in
 * `<module>/gobra_specs.gobra`, `// pdd_spot` functions live in `*_spots_test.go`, and refuted SPOTs sit behind
 * `//go:build pdd_refute_<name>`.
 */
export const gobraLayout = {
  root: "<module>",
  spec: unitSource,
  specModule: "<module>/gobra_specs.gobra",
  spots: "<module>'s own *_spots_test.go files (// pdd_spot functions verified by Gobra and called by *_test.go)",
  clients: "<module>'s own *_test.go tests, calling the SPOTs",
  trust: "<module>'s // TRUSTED: <why> comments directly above each //@ trusted item, bodyless declaration, or axiom",
  crosscheck: "<module>'s own *_test.go tests",
} as const satisfies ProjectLayout;

const install = verifierInstallCommand("gobra");
const ensureTool = async (_cwd: string, signal: AbortSignal) => {
  await ensureGobra(signal);
};

const pins: readonly ToolPin[] = [
  { tool: gobraPin.tool, version: gobraPin.version, source: verifierHost },
  { tool: gobraZ3Pin.tool, version: gobraZ3Pin.version, source: verifierHost },
  { tool: javaRuntimePin.tool, version: javaRuntimePin.version, source: verifierHost },
];

const unitFilesFor = (unit: Unit) => {
  const files = gobraUnitFiles(unit);
  return files.length ? files : [unit.source.split("::")[0]!];
};

/**
 * Gobra: modular separation-logic verifier for Go built on Viper (Silicon + Z3). Verifies Go files in place with
 * `--overflow` and `--noassumeInjectivityOnInhale`.
 */
export const gobra = {
  id: "gobra",
  title: "Go verified in place with Gobra (Viper + Z3)",
  languages: ["go"],
  supports: (unit, signal, cwd) => gobraSupports(unit, signal, cwd),
  ensureTool,
  setup: {
    pins,
    layout: gobraLayout,
    install: [install],
    ready: gobraReady,
  },
  translators: [],
  commands: {
    check: (unit: Unit, project?: string) => gobraCommand(unitFilesFor(unit), false, project),
    prove: (unit: Unit, project?: string) => gobraCommand(unitFilesFor(unit), true, project),
    checksTogether: true,
  },
  ci: {
    install: [
      {
        name: `Install Gobra ${gobraPin.version.slice(0, 12)}, Z3 ${gobraZ3Pin.version}, and Temurin JRE ${javaRuntimePin.version}`,
        run: install,
        cacheKey: [gobraPin.version, gobraZ3Pin.version, javaRuntimePin.version],
      },
    ],
    files: [
      {
        path: `${trustGateFolder}/${trustGateFile}`,
        write: { argv: ["pdd-kit", "tool", "gobra", "trust-gate"] },
        describe: "the trust gate `pdd-kit tool gobra trust` runs, as one script that runs with Node.js 18 or later: refuses Gobra soundness hazards (##(...), outline(...), backend[...], float32/float64, cgo, unsafe, assume, inhale), requires `// TRUSTED: <why>` directly above each `//@ trusted` item, bodyless declaration, and domain axiom, checks Gobra's stats.json, checks go list and go build parity, and checks positive and refuted SPOTs. Write it again whenever pdd-kit changes",
      },
    ],
    steps: [
      {
        name: `Verify Go sources with Gobra (--overflow, --noassumeInjectivityOnInhale, --checkConsistency) and run ${trustGateFolder}/${trustGateFile}`,
        run: gobraCommand([], true, undefined, true),
      },
    ],
  },
  skills: ["gobra"],
  tools: {
    ...gobraTools,
    ...specQualityTools("in-place", pins),
    install: verifierInstall("gobra", ensureTool),
    source: sourceTool("gobra", gobraSources),
  },
  terms: gobraTerms,
} satisfies ProofBackend;
