import { constants } from "node:fs";
import { open, readFile, readdir, stat } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { load } from "js-yaml";

/** Where the skills live: `core` is installed for every agent, `extra` only on request. */
export const skillsRoot = fileURLToPath(new URL("../../apps/skills", import.meta.url));

/** The Agent Skills frontmatter fields (agentskills.io/specification); an agent may refuse any other. */
export const frontmatterFields = new Set(["name", "description", "license", "compatibility", "metadata", "allowed-tools"]);

/**
 * Fields an agent-only skill (apps/skills/.agent-only) may add to the Agent Skills format: Copilot CLI and Claude Code
 * read `disable-model-invocation`, which keeps the model from starting a command the person types, and the agents the
 * skill ships to ignore what they don't read.
 */
export const agentOnlyFrontmatterFields = new Set(["disable-model-invocation"]);

export interface Skill {
  /** The skill's folder name, which its `name` must equal. */
  name: string;
  dir: string;
  skillPath: string;
  frontmatter: Record<string, unknown>;
  body: string;
}

/** A SKILL.md's frontmatter, parsed as YAML the way an agent parses it, and the Markdown after it. */
export function parseSkillFrontmatter(text: string): { frontmatter: Record<string, unknown>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!match) throw new Error("SKILL.md does not open with a --- frontmatter block");
  const parsed = load(match[1]!);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("the frontmatter is not a YAML mapping");
  return { frontmatter: parsed as Record<string, unknown>, body: text.slice(match[0].length) };
}

/** Every skill folder under apps/skills/<set>/, in name order. */
export async function listSkills(root = skillsRoot): Promise<Skill[]> {
  const skills: Skill[] = [];
  for (const set of (await readdir(root, { withFileTypes: true })).filter(entry => entry.isDirectory()).map(entry => entry.name).sort()) {
    for (const entry of (await readdir(join(root, set), { withFileTypes: true })).filter(entry => entry.isDirectory()).sort((a, b) => a.name.localeCompare(b.name))) {
      const dir = join(root, set, entry.name);
      const skillPath = join(dir, "SKILL.md");
      const { frontmatter, body } = parseSkillFrontmatter(await readFile(skillPath, "utf8"));
      skills.push({ name: entry.name, dir, skillPath, frontmatter, body });
    }
  }
  return skills;
}

/** Every Markdown and JSON file of the skills, relative to `root`, except the licenses vendored skills carry. */
export async function skillFiles(root = skillsRoot): Promise<string[]> {
  return (await readdir(root, { recursive: true }))
    .filter(entry => /\.(md|json)$/.test(entry) && !/(?:^|\/)LICENSE\.md$/.test(entry))
    .sort();
}

/**
 * Tool names, syntax and markup that one coding agent has and the others don't. A skill says what to do in words every
 * agent follows ("ask the person", "start an independent reviewer"); `ast_grep` and `pdd-kit tool` stay, since every
 * agent gets them.
 */
export const singleAgentTerms: readonly RegExp[] = [
  /\bask_user_question\b/,
  /\bsubagent\(/,
  /\bthe subagent tool\b/i,
  /\bcodemode\b/i,
  /\bsearchTools\b/,
  /\bplan_image\b/,
  /\bhistory:\/\//,
  /\bskill:\/\//,
  /\/skill:/,
  /\bintercom\b/i,
  /\bcontact_supervisor\b/,
  /\btodo tool\b/i,
  /<\/?keepContext>/,
  /\bpdd_kit_check\b/,
  /\bpublish_plan_files\b/,
  /\bset_plan_state\b/,
  /\bread_investigation\b/,
  /\b[Ii]n Atomic\b/,
  /\bAtomic's\b/,
  /^\s*!\s*`?pdd-kit\b/m,
  /(?:^|\s)!`[^`]+`/,
];

/** Each line of `text` that matches one of `patterns`, with its 1-based number. */
export function matchingLines(text: string, patterns: readonly RegExp[]): { line: number; text: string }[] {
  const found: { line: number; text: string }[] = [];
  text.split("\n").forEach((line, index) => {
    if (patterns.some(pattern => new RegExp(pattern.source, pattern.flags.replace("m", "")).test(line))) found.push({ line: index + 1, text: line.trim() });
  });
  return found;
}

/** The formal languages and tools pdd-kit installs or teaches, as a skill names them. */
const tool = String.raw`(?:Verus|vstd|cargo[ -]verus|Lean|Lake|Mathlib|elan|F\\?\*|FStar|Pulse|PAL|palcs|pal-csharp|KaRaMeL|krml|Custard|LemmaScript|lsc|Velvet|Dafny|TLA\+|TLC|SANY|Apalache|rustc|Z3|lean-lsp-mcp|json%|the verifier|the translator)`;

/**
 * Where a tool can start a clause as its subject: the start of a sentence, after punctuation, or after a conjunction,
 * with an article and an adjective such as "installed" before it.
 */
const clause = String.raw`(?:^|[.;:!?(]\s+|,\s+|\b(?:and|but|or|so|because|since|then|that|while|unless)\s+)(?:the\s+|a\s+)?(?:(?:installed|pinned|current|bundled)\s+)?`;

/** A claim tied to a version or an era of a tool. No framing excuses one: a skill names no version at all. */
const versionClaims: readonly RegExp[] = [
  new RegExp(String.raw`\b${tool}\s+v?\d+\.\d+`, "i"),
  /(?:^|[\s(])v\d+\.\d+(?:\.\d+)?\+?(?=[\s),.;:]|$)/i,
  /\b(?:pre|post)-v?\d+(?:\.\d+)+/i,
  new RegExp(String.raw`\b(?:recent|newer|older|modern|latest|current)\s+${tool}`, "i"),
  new RegExp(String.raw`\b(?:as of\s+(?:${tool}|version|release|v?\d)|since\s+(?:version|release|v?\d+\.\d+))`, "i"),
  /\bDEPRECATED\b/,
];

/** A claim about what a tool supports, accepts, emits or lacks; a sentence framed as the check (below) may make one. */
const capabilityClaims: readonly RegExp[] = [
  new RegExp(String.raw`${clause}${tool}\s+(?:does not|doesn't|cannot|can't|won't|no longer|never)\s+(?:yet\s+)?(?:support|accept|take|handle|translate|compile|verify|allow|emit|lower|carry)`, "i"),
  new RegExp(String.raw`${clause}${tool}\s+(?:now\s+)?(?:supports|accepts|refuses|rejects|drops|emits|lowers|silently|stops with|exits 0|has no|lacks)\b`, "i"),
  new RegExp(String.raw`\b${tool}[^.;:]{0,60}?\b(?:un|not\s+(?:yet\s+|currently\s+)?)supported\b|\b(?:un|not\s+(?:yet\s+|currently\s+)?)supported\s+(?:by|in)\s+${tool}`, "i"),
  /\b(?:does not|doesn't)\s+(?:yet\s+)?support\b/i,
  /\b(?:does not|doesn't|won't|cannot|can't)\s+translate\b|\buntranslatable\b/i,
];

/**
 * What frames a sentence as the check itself rather than its answer: a probe, a question to the installed tool, or
 * reading its source or its output.
 */
const method = new RegExp([
  String.raw`\bprob(?:e|es|ed|ing)\b`,
  String.raw`\bwhether\b`,
  String.raw`\bbefore you\b`,
  String.raw`\bcheck(?:s|ed)?\s+(?:whether|what|which|how|that|it|with|the installed)\b`,
  String.raw`\bread\b[^.;]{0,80}\b(?:source|generated|\.types\.lean|the Lean it writes)\b`,
  String.raw`--help`,
  String.raw`\bchecked against the installed\b`,
  String.raw`\bif (?:your|the|a|its) (?:probe|run|output)\b`,
  String.raw`\bwhere (?:the installed|it|its)\b`,
  String.raw`\bwhere ${tool}\b`,
].join("|"), "i");

export interface Finding {
  file: string;
  line: number;
  text: string;
  rule: "capability claim";
}

const fenceOpen = /^\s*(`{3,}|~{3,})/;

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

/** An inline code span or a tool's name: an identifier, which can start a sentence in lowercase (`lsc`, palcs). */
const identifier = new RegExp(String.raw`\`[^\`\n]*\`|\b${tool}`, "gi");

/**
 * A paragraph's sentences, with their backticks taken out after the split. Intl.Segmenter splits them, and it never ends
 * a sentence before a lowercase word, which would glue "… the output. `palcs` does not …" into one: so each code span and
 * tool name stands in as a capitalised token while it segments, and is put back after.
 */
function sentences(text: string): string[] {
  const held: string[] = [];
  const masked = text.replace(identifier, found => `Ξ${held.push(found) - 1}Ξ`);
  return [...segmenter.segment(masked)]
    .map(({ segment }) => segment.replace(/Ξ(\d+)Ξ/g, (_, index: string) => held[Number(index)]!).replace(/`/g, "").trim())
    .filter(Boolean);
}

/**
 * A Markdown file's blocks with the line each starts on: the runs of lines between blank lines, except that a fenced
 * block at the top level is one block, blank lines and all.
 */
function markdownBlocks(text: string): { line: number; text: string }[] {
  const blocks: { line: number; text: string }[] = [];
  let current: { line: number; lines: string[] } | undefined;
  let fence: string | undefined;
  text.split("\n").forEach((raw, index) => {
    if (fence !== undefined) {
      current!.lines.push(raw);
      if (new RegExp(`^\\s*\\${fence[0]}{${fence.length},}\\s*$`).test(raw)) fence = undefined;
      return;
    }
    if (!raw.trim()) {
      if (current) blocks.push({ line: current.line, text: current.lines.join("\n") });
      current = undefined;
      return;
    }
    current ??= { line: index + 1, lines: [] };
    current.lines.push(raw);
    fence = raw.match(fenceOpen)?.[1];
  });
  if (current) blocks.push({ line: current.line, text: current.lines.join("\n") });
  return blocks;
}

/**
 * The prose of a Markdown file, one sentence, heading or table row at a time with the line it starts on. A fenced code
 * or math block is code, and so is a fence nested in a list item. Inline code stays, without its backticks, since it
 * names the tools. Frontmatter is prose.
 */
export function proseUnits(text: string): { line: number; text: string }[] {
  const units: { line: number; text: string }[] = [];
  for (const block of markdownBlocks(text)) {
    if (/^(?:`{3,}|~{3,}|\$\$)/.test(block.text)) continue;
    let fence: string | undefined;
    let paragraph: { line: number; text: string } | undefined;
    const flush = () => {
      if (!paragraph) return;
      for (const sentence of sentences(paragraph.text)) units.push({ line: paragraph.line, text: sentence });
      paragraph = undefined;
    };
    block.text.split("\n").forEach((raw, index) => {
      const line = block.line + index;
      if (fence !== undefined) {
        if (new RegExp(`^\\s*\\${fence[0]}{${fence.length},}\\s*$`).test(raw)) fence = undefined;
        return;
      }
      const opened = raw.match(fenceOpen)?.[1];
      if (opened) {
        flush();
        fence = opened;
        return;
      }
      const plain = raw.trim();
      if (/^\s*\|/.test(raw)) {
        flush();
        for (const cell of plain.split(/(?<!\\)\|/)) for (const sentence of sentences(cell)) units.push({ line, text: sentence });
        return;
      }
      if (!plain || /^\s*(?:#|<|---\s*$)/.test(raw)) {
        flush();
        if (plain) units.push({ line, text: plain.replace(/`/g, "") });
        return;
      }
      if (/^\s*(?:[-*+]|\d+[.)])\s/.test(raw)) flush();
      paragraph = paragraph ? { line: paragraph.line, text: `${paragraph.text} ${plain}` } : { line, text: plain };
    });
    flush();
  }
  return units;
}

/** The sentences of every string in a JSON file (an eval's prompt and expected output), each with the line it is on. */
function jsonProse(text: string): { line: number; text: string }[] {
  const units: { line: number; text: string }[] = [];
  text.split("\n").forEach((raw, index) => {
    for (const match of raw.matchAll(/"((?:[^"\\]|\\.)*)"/g)) {
      for (const sentence of sentences(JSON.parse(`"${match[1]}"`) as string)) units.push({ line: index + 1, text: sentence });
    }
  });
  return units;
}

/**
 * Every claim in one skill file about what a formal language or tool supports at its current or pinned version: a skill
 * says how to check the installed one instead.
 */
export function findings(file: string, text: string): Finding[] {
  const found: Finding[] = [];
  const units = file.endsWith(".json") ? jsonProse(text) : proseUnits(text);
  for (const unit of units) {
    const version = versionClaims.some(claim => claim.test(unit.text));
    const capability = capabilityClaims.some(claim => claim.test(unit.text)) && !method.test(unit.text);
    if (version || capability) found.push({ file, line: unit.line, text: unit.text, rule: "capability claim" });
  }
  return found;
}

/** A heading's anchor as GitHub writes it: lower case, punctuation dropped, each space a hyphen. */
export function headingAnchor(heading: string): string {
  return heading
    .trim()
    .replace(/`/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/** The anchors a Markdown file's headings give, a repeated heading numbered as GitHub numbers it. */
export function headingAnchors(text: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fence: string | undefined;
  for (const raw of text.split("\n")) {
    if (fence !== undefined) {
      if (new RegExp(`^\\s*\\${fence[0]}{${fence.length},}\\s*$`).test(raw)) fence = undefined;
      continue;
    }
    fence = raw.match(fenceOpen)?.[1];
    if (fence) continue;
    const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(raw)?.[1];
    if (heading === undefined) continue;
    const base = headingAnchor(heading);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  for (const match of text.matchAll(/<a\s+id="([^"]+)"/g)) anchors.add(match[1]!);
  return anchors;
}

/** The links of a Markdown file outside its code, each with its line: `[text](target)` and `![alt](target)`. */
export function markdownLinks(text: string): { line: number; target: string }[] {
  const links: { line: number; target: string }[] = [];
  let fence: string | undefined;
  text.split("\n").forEach((raw, index) => {
    if (fence !== undefined) {
      if (new RegExp(`^\\s*\\${fence[0]}{${fence.length},}\\s*$`).test(raw)) fence = undefined;
      return;
    }
    fence = raw.match(fenceOpen)?.[1];
    if (fence) return;
    const outsideCode = raw.replace(/(`+)(?:(?!\1).)*?\1/g, "");
    for (const match of outsideCode.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) links.push({ line: index + 1, target: match[1]! });
  });
  return links;
}

/** The text of the regular file at `path`, read through the one file it opens; undefined for anything else, or nothing. */
async function regularText(path: string): Promise<string | undefined> {
  const handle = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0)).catch((error: NodeJS.ErrnoException) =>
    ["ENOENT", "ENOTDIR", "EISDIR"].includes(error.code ?? "") ? undefined : Promise.reject(error));
  if (handle === undefined) return undefined;
  try {
    return (await handle.stat()).isFile() ? await handle.readFile("utf8") : undefined;
  } finally {
    await handle.close();
  }
}

/**
 * Each relative link in a skill file that points at nothing: a file or folder that doesn't exist, or a heading anchor
 * the target doesn't have. A link may not leave the skills folder, since each agent gets the skills folder alone.
 */
export async function brokenLinks(root: string, file: string): Promise<string[]> {
  const path = join(root, file);
  const text = await readFile(path, "utf8");
  const broken: string[] = [];
  for (const { line, target } of markdownLinks(text)) {
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(target) || /[…<>]/.test(target)) continue;
    const [pathPart, anchor] = target.split("#", 2) as [string, string | undefined];
    const resolved = pathPart ? resolve(dirname(path), decodeURIComponent(pathPart)) : path;
    const where = `${file}:${line} (${target})`;
    if (relative(root, resolved).startsWith("..")) {
      broken.push(`${where}: leaves apps/skills`);
      continue;
    }
    const markdown = anchor && resolved.endsWith(".md") ? await regularText(resolved) : undefined;
    if (markdown === undefined && !await stat(resolved).then(() => true, () => false)) {
      broken.push(`${where}: no such file`);
      continue;
    }
    if (markdown !== undefined && !headingAnchors(markdown).has(anchor!)) {
      broken.push(`${where}: no heading #${anchor}`);
    }
  }
  return broken;
}
