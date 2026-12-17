import type { LanguageKey, ProjectLayout, ProofBackend, ToolPin, Unit } from "../types.ts";
import { verifierHost, verifierInstall, verifierInstallCommand } from "../verifier-archives.ts";
import { apalachePin, ensureTlaTools, javaRuntimePin, tlaToolsPin } from "./pins.ts";
import { tlaSupports } from "./support.ts";
import { tlaTerms } from "./terms.ts";
import { tlaReady, tlcOverConfigs } from "./tlc.ts";
import { tlaTools } from "./tools.ts";
import { tlaUnitFolders } from "./unit.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { sourceTool } from "../source.ts";
import { tlaSources } from "./sources.ts";
import { modelRoot } from "../layout.ts";
import { sh } from "../../shell-lines.ts";

export const tlaLayout = {
  root: modelRoot,
  model: `${modelRoot}/<Unit>.tla`,
  spec: `${modelRoot}/<Unit>Spec.tla`,
  spots: `${modelRoot}/<Unit>Spots.tla`,
  clients: `${modelRoot}/<Unit>Clients.tla`,
  crosscheck: `${modelRoot}/crosscheck`,
} as const satisfies ProjectLayout;

const install = verifierInstallCommand("tla");
const ensureTool = async (_cwd: string, signal: AbortSignal) => { await ensureTlaTools(signal); };

const pins: readonly ToolPin[] = [
  { tool: "tla2tools.jar", version: tlaToolsPin.version, source: verifierHost, sha256: tlaToolsPin.sha256 },
  { tool: "apalache", version: apalachePin.version, source: `${verifierHost}, installed on first use`, sha256: apalachePin.sha256 },
  { tool: javaRuntimePin.tool, version: javaRuntimePin.version, source: verifierHost },
];

/** TLA+ is the default for no language: a unit reaches it by its subject, a project setting or the plan's choice. */
const defaultForNoLanguage: readonly LanguageKey[] = [];

const unitConfigs = (unit: Unit) =>
  tlaUnitFolders(unit)
    .map(folder => sh`${sh.path(folder)}/*.cfg`.text)
    .join(" ");

/**
 * TLA+: a model of a protocol between several actors, or of one program's state machine its language's own backend can't
 * verify in place, in whatever language implements it, checked by TLC on small constants and tied to the code by
 * replaying its traces into TLC. It is the backend for every unit whose subject is a protocol, the model for a state
 * machine, and the default for no language.
 */
export const tla = {
  id: "tla",
  title: "TLA+ model checked by TLC, with trace replay against the code",
  languages: defaultForNoLanguage,
  supports: unit => tlaSupports(unit),
  ensureTool,
  setup: { pins, layout: tlaLayout, install: [install], ready: tlaReady },
  translators: [],
  commands: { check: unit => tlcOverConfigs(unitConfigs(unit), false), prove: unit => tlcOverConfigs(unitConfigs(unit), true) },
  ci: {
    install: [{ name: `Install tla2tools.jar ${tlaToolsPin.version}, checking its SHA-256`, run: install, cacheKey: [tlaToolsPin.version, tlaToolsPin.sha256, javaRuntimePin.version] }],
    steps: [{ name: "Run TLC on every model configuration, failing on a violation, an error or a result TLC left unchecked", run: tlcOverConfigs(undefined, true) }],
  },
  skills: ["tla"],
  tools: { ...tlaTools, ...specQualityTools("model", pins), install: verifierInstall("tla", ensureTool), source: sourceTool("tla", tlaSources) },
  terms: tlaTerms,
} satisfies ProofBackend;
