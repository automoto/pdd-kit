import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";

import {
  agentOnlyFrontmatterFields, brokenLinks, findings, frontmatterFields, headingAnchor, listSkills, matchingLines, parseSkillFrontmatter,
  singleAgentTerms, skillFiles, skillsRoot, type Finding,
} from "./support/skills.ts";

/** The workflow every agent gets: these skills are the core's doors, so each must be there. */
const workflowSkills = ["create-plan-artifact", "pdd-kit-manual", "pdd-plan", "pdd-prove", "pdd-setup", "pdd-ship", "pdd-voice", "pl-research"];

test("every skill's frontmatter follows the Agent Skills format, so every agent loads it", async () => {
  const skills = await listSkills();
  assert.ok(skills.length > 0, "apps/skills holds no skill");
  const problems: string[] = [];
  for (const { name, skillPath, frontmatter, body } of skills) {
    const where = skillPath.slice(skillsRoot.length + 1);
    const allowed = (key: string) => frontmatterFields.has(key) || (where.split(/[\\/]/)[0] === ".agent-only" && agentOnlyFrontmatterFields.has(key));
    for (const key of Object.keys(frontmatter)) if (!allowed(key)) problems.push(`${where}: unknown frontmatter field "${key}"`);
    if (frontmatter.name !== name) problems.push(`${where}: name "${String(frontmatter.name)}" isn't its folder's name "${name}"`);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 64) problems.push(`${where}: "${name}" isn't 1-64 lowercase letters, digits and single hyphens`);
    const description = frontmatter.description;
    if (typeof description !== "string" || !description.trim()) problems.push(`${where}: description is missing or not a string`);
    else if (description.length > 1024) problems.push(`${where}: description has ${description.length} characters, over 1024`);
    if (frontmatter.license !== undefined && typeof frontmatter.license !== "string") problems.push(`${where}: license is not a string`);
    if (frontmatter.compatibility !== undefined && (typeof frontmatter.compatibility !== "string" || frontmatter.compatibility.length > 500)) problems.push(`${where}: compatibility isn't a string of at most 500 characters`);
    const metadata = frontmatter.metadata;
    if (metadata !== undefined && (metadata === null || typeof metadata !== "object" || Array.isArray(metadata) || Object.values(metadata).some(value => typeof value !== "string"))) {
      problems.push(`${where}: metadata isn't a map of strings`);
    }
    if (!body.trim()) problems.push(`${where}: has no instructions after its frontmatter`);
    const lines = body.split("\n").length;
    if (lines > 500) problems.push(`${where}: ${lines} lines, over the 500 the format recommends; move detail into references/`);
  }
  assert.deepEqual(problems, []);
});

test("the workflow skills are all there", async () => {
  const names = new Set((await listSkills()).map(skill => skill.name));
  assert.deepEqual(workflowSkills.filter(name => !names.has(name)), []);
});

test("no skill uses one agent's tool names or syntax", async () => {
  const hits: string[] = [];
  for (const file of await skillFiles()) {
    for (const { line, text } of matchingLines(await readFile(join(skillsRoot, file), "utf8"), singleAgentTerms)) hits.push(`${file}:${line}: ${text}`);
  }
  assert.deepEqual(hits, []);
});

/**
 * Findings that stay, each with its reason. A file and a fragment of the finding's text name one; an entry that matches
 * nothing fails, so the list shrinks as the lines go.
 */
const allowed: readonly { file: string; text: string; reason: string }[] = [];

test("no skill states what a formal tool supports at some version, only how to check the installed one", async () => {
  const all: Finding[] = [];
  for (const file of await skillFiles()) all.push(...findings(file, await readFile(join(skillsRoot, file), "utf8")));
  const unexplained = all.filter(found => !allowed.some(entry => found.file === entry.file && found.text.includes(entry.text)));
  assert.deepEqual(unexplained.map(found => `${found.file}:${found.line} (${found.rule}): ${found.text}`), []);
  for (const entry of allowed) {
    assert.ok(all.some(found => found.file === entry.file && found.text.includes(entry.text)), `the allowlist entry for ${entry.file} ("${entry.text}") matches nothing: remove it`);
  }
});

test("every relative link in a skill reaches a file and heading inside apps/skills", async () => {
  const broken: string[] = [];
  for (const file of await skillFiles()) if (file.endsWith(".md")) broken.push(...await brokenLinks(skillsRoot, file));
  assert.deepEqual(broken, []);
});

test("the claim guard catches each kind of claim and lets the method through", () => {
  const flagged = (text: string) => findings("x/SKILL.md", text).map(found => found.rule);
  for (const claim of [
    "Verus refuses a second spec of one type anywhere in the crate.",
    "`lsc` drops a default, effect and all.",
    "The installed F* has no `--codegen krml`.",
    "Verus does not yet support closures.",
    "On recent Lean, `bv_decide` is also a `grind` command.",
    "This page covers Lean 4.12.",
    "Passing C structs by value is not supported by Lean.",
    "When compiling async code, Verus does not support closures.",
    "PAL exits 0 even when it reports errors.",
    "Read the output: palcs does not support async.",
    "Read the output: Lean 4.12 does not support this feature.",
    "**Output (v0.17+):** returns structured goals.",
    "Add a clause (the pre-4.6 form is rejected).",
    "`json%` does not support antiquotation in key position.",
    "`lsc` emits an opaque function for it.",
    "A break that would skip a release is untranslatable.",
    "A file that uses another assembly doesn't translate.",
    "Lean's tools (for example the linter) changed. Since v4.9 the linter warns.",
    "`lean_file_contents` (DEPRECATED)",
  ]) assert.deepEqual(flagged(claim), ["capability claim"], claim);
  assert.deepEqual(flagged("Check the output. palcs does not support async. lsc drops defaults."), ["capability claim", "capability claim"], "each sentence is judged alone, a lowercase tool's too");
  assert.deepEqual(flagged("Check whether it builds. palcs does not support async."), ["capability claim"], "a check in one sentence excuses no claim in the next");
  assert.deepEqual(flagged("| tool | Check whether it builds. palcs does not support async. |"), ["capability claim"], "a table cell's sentences are judged one by one");
  assert.deepEqual(findings("x/evals/evals.json", '{\n  "expected_output": "Verus does not support async fns."\n}').map(found => found.rule), ["capability claim"], "an eval's strings are prose");
  for (const method of [
    "Whether the installed Verus refuses a second one, a probe crate that declares two shows.",
    "If your probe shows `lsc` drops the default, give a parameter no default but a literal.",
    "Ask `fstar.exe --help` which `--codegen` options the installed F* has.",
    "Read its source at the installed version: `lsc` makes an imported function opaque.",
    "Read the Lean `lsc gen` writes: where `lsc` drops the default, give the parameter a literal.",
    "Before you rely on it, check whether the installed palcs translates a file that uses another assembly.",
    "```rust\n// Verus refuses this\n```",
  ]) assert.deepEqual(flagged(method), [], method);
});

test("the term guard catches one agent's tools and passes the shared ones", () => {
  const agent = (text: string) => matchingLines(text, singleAgentTerms).length;
  for (const line of ["Ask with `ask_user_question`.", "Use a codemode script.", "Draw it with plan_image.", "Read history://sessions.", "Run `/skill:pdd-setup`.", "Run !`pdd-kit tool backend src/a.rs`.", "<keepContext>", "In Atomic, use a script."]) assert.equal(agent(line), 1, line);
  for (const line of ["Ask the person.", "Search with `ast_grep` first.", "Run `pdd-kit tool backend src/a.rs`.", "Each call is atomic.", "Plan the change before you build it."]) {
    assert.equal(agent(line), 0, line);
  }
});

test("frontmatter parses as YAML and the link checker reads GitHub's anchors", () => {
  assert.deepEqual(parseSkillFrontmatter("---\nname: a-b\ndescription: >\n  One\n  line.\n---\nBody\n").frontmatter, { name: "a-b", description: "One line.\n" });
  assert.throws(() => parseSkillFrontmatter("name: a\n"), /frontmatter/);
  assert.throws(() => parseSkillFrontmatter("---\nname: [a\n---\n"));
  assert.equal(headingAnchor("Words from inside the tools"), "words-from-inside-the-tools");
  assert.equal(headingAnchor("1. Set up a backend (`/x:pdd-setup`)"), "1-set-up-a-backend-xpdd-setup");
});
