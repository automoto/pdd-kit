import assert from "node:assert/strict";
import { test } from "node:test";

import { planCall, toolStep, type ToolStep } from "../src/backends/dispatch-rules.ts";

// The dispatch rules' contracts, restated in plain JavaScript over the words a shell hands `pdd-kit tool`. The proof
// reads a string as Unicode characters and Node as UTF-16 code units; the rules only compare whole words and test a
// word's first unit against "-", so the two agree on every string, a lone surrogate, an astral character and the empty
// word among them, which these words cover with Object's own property names.
const words = ["", "-", "-h", "--help", "--json", "env", "plan", "backend", "check", "knowledge", "lean", "verus", "report", "constructor", "__proto__", "\uD83D", "\u{1F600}", "é"];
const backendIds = ["lean", "verus", "\u{1F600}"];
const toolNames = ["report", "\u{1F600}"];

const asks = (word: string) => word === "-h" || word === "--help";
const commands = ["env", "plan", "backend"];

/** The one step whose clause of toolStep's contract holds for the call. */
function contractStep(hasBackend: boolean, backendId: string, hasName: boolean, name: string, args: string[], tools: string[]): ToolStep[] {
  const help = args.includes("-h") || args.includes("--help");
  const nameHelp = hasName && asks(name);
  const known = hasBackend && !commands.includes(backendId) && !asks(backendId) && backendIds.includes(backendId);
  const holds: [ToolStep, boolean][] = [
    ["tool", known && hasName && !asks(name) && name !== "knowledge" && tools.includes(name) && !help],
    ["knowledge", known && hasName && name === "knowledge" && !help],
    ["env", hasBackend && backendId === "env"],
    ["no-option", hasBackend && !commands.includes(backendId) && !asks(backendId) && !backendIds.includes(backendId) && backendId.slice(0, 1) === "-"],
    ["unknown-backend", hasBackend && !commands.includes(backendId) && !backendIds.includes(backendId) && backendId.slice(0, 1) !== "-"],
    ["unknown-tool", known && hasName && !asks(name) && name !== "knowledge" && !tools.includes(name)],
    ["overview", !hasBackend || asks(backendId)],
    ["which-help", hasBackend && backendId === "backend" && (nameHelp || help)],
    ["backend-tools", known && (!hasName || asks(name))],
    ["knowledge-help", known && hasName && name === "knowledge" && help],
    ["tool-help", known && hasName && !asks(name) && name !== "knowledge" && tools.includes(name) && help],
    ["plan-help", hasBackend && backendId === "plan" && (!hasName || nameHelp || help)],
    ["plan-unknown", hasBackend && backendId === "plan" && hasName && !asks(name) && name !== "check" && !help],
    ["plan-check", hasBackend && backendId === "plan" && hasName && name === "check" && !help],
    ["which", hasBackend && backendId === "backend" && !nameHelp && !help],
  ];
  return holds.filter(([, held]) => held).map(([step]) => step);
}

test("toolStep answers the one step its contract's clauses name, for every pair of words, a lone surrogate, an astral character and Object's property names among them", () => {
  const argLists = [[], ["-h"], ["--help"], ["x"], ["\uD83D"], ["--json", "--help"]];
  for (const hasBackend of [false, true]) for (const backendId of hasBackend ? words : [""]) for (const hasName of [false, true]) for (const name of hasName ? words : [""]) for (const args of argLists) {
    const tools = backendIds.includes(backendId) ? toolNames : [];
    const call = JSON.stringify([hasBackend, backendId, hasName, name, args]);
    const steps = contractStep(hasBackend, backendId, hasName, name, args, tools);
    assert.equal(steps.length, 1, `${call} matches ${steps.join(", ") || "no step"}`);
    assert.equal(toolStep(hasBackend, backendId, hasName, name, args, backendIds, tools), steps[0], call);
  }
});

test("planCall answers what its contract says, for words that are plans, --repo, its folder, -- words and the empty word", () => {
  const pool = ["a.md", "--repo", "dir", "--x", "", "\uD83D"];
  const lists: string[][] = [[]];
  for (let length = 1; length <= 4; length++) for (let code = 0; code < pool.length ** length; code++) {
    const list: string[] = [];
    for (let k = 0, rest = code; k < length; k++, rest = Math.floor(rest / pool.length)) list.push(pool[rest % pool.length]!);
    lists.push(list);
  }
  for (const words of lists) {
    const call = planCall(words);
    const at = words.indexOf("--repo");
    const files = at < 0 ? words : words.slice(0, at).concat(words.slice(at + 2));
    const hasRepo = at >= 0 && at + 1 < words.length;
    assert.deepEqual(call.files, files, JSON.stringify(words));
    assert.equal(call.hasRepo, hasRepo, JSON.stringify(words));
    assert.equal(call.repo, hasRepo ? words[at + 1] : "", JSON.stringify(words));
    assert.equal(call.ok, files.length > 0 && files.every(file => file.slice(0, 2) !== "--") && (at < 0 || (hasRepo && call.repo.slice(0, 2) !== "--")), JSON.stringify(words));
  }
});
