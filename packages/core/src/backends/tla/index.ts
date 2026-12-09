import type { LanguageKey, ProjectLayout, ProofBackend, ToolPin } from "../types.ts";
import { apalachePin, ensureTlaTools, tlaToolsPin } from "./pins.ts";
import { tlaSupports } from "./support.ts";
import { tlaTerms } from "./terms.ts";
import { installTlaTools, tlaReady, tlcOverConfigs } from "./tlc.ts";
import { tlaTools } from "./tools.ts";
import { tlaLegacyRoot, tlaModuleName, tlaRoot, tlaUnitFolder } from "./unit.ts";
import { specQualityTools } from "../spec-quality-tools.ts";
import { sourceTool } from "../source.ts";
import { tlaSources } from "./sources.ts";

export const tlaLayout = {
  root: tlaRoot,
  model: `${tlaRoot}/<Unit>/<Unit>.tla`,
  spec: `${tlaRoot}/<Unit>/<Unit>Spec.tla`,
  spots: `${tlaRoot}/<Unit>/<Unit>Spots.tla`,
  clients: `${tlaRoot}/<Unit>/<Unit>Clients.tla`,
  crosscheck: `${tlaRoot}/<Unit>/crosscheck`,
} as const satisfies ProjectLayout;

const pins: readonly ToolPin[] = [
  { tool: "tla2tools.jar", version: tlaToolsPin.version, source: tlaToolsPin.url, sha256: tlaToolsPin.sha256 },
  { tool: "apalache", version: apalachePin.version, source: `${apalachePin.url}, installed the first time a unit asks for Apalache`, sha256: apalachePin.sha256 },
  { tool: "java", version: `${tlaToolsPin.javaRelease} or later for TLC, ${apalachePin.javaRelease} or later for Apalache`, source: "the system's Java runtime, which pdd-kit doesn't install" },
];

/** TLA+ is the default for no language: a unit reaches it by its subject, a project setting or the plan's choice. */
const defaultForNoLanguage: readonly LanguageKey[] = [];

/** Every unit's configurations, wherever its folder is under models/tla, or under verified/tla of the earlier layout. */
const everyConfig = `${tlaRoot}/*/*.cfg ${tlaLegacyRoot}/*/*.cfg`;
const unitConfigs = (unit: Parameters<typeof tlaUnitFolder>[0]) => `${tlaUnitFolder(unit)}/*.cfg ${tlaLegacyRoot}/${tlaModuleName(unit.name)}/*.cfg`;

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
  ensureTool: async (_cwd, signal) => { await ensureTlaTools(signal); },
  setup: { pins, layout: tlaLayout, install: [installTlaTools], ready: tlaReady },
  translators: [],
  commands: { check: unit => tlcOverConfigs(unitConfigs(unit), false), prove: unit => tlcOverConfigs(unitConfigs(unit), true) },
  ci: {
    install: [{ name: `Install tla2tools.jar ${tlaToolsPin.version}, checking its SHA-256`, run: installTlaTools, cacheKey: [tlaToolsPin.version, tlaToolsPin.sha256] }],
    steps: [{ name: `Run TLC on every configuration in ${tlaRoot}, failing on a violation, an error or a result TLC left unchecked`, run: tlcOverConfigs(everyConfig, true) }],
  },
  skills: ["tla"],
  tools: { ...tlaTools, ...specQualityTools("model", pins), source: sourceTool("tla", tlaSources) },
  terms: tlaTerms,
} satisfies ProofBackend;
