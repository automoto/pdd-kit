import { test } from "node:test";
import assert from "node:assert/strict";

import { planCall, toolStep, type ToolStep } from "./dispatch-rules.ts";

// pdd_spot: a known backend's known tool runs, with the words after it.
//@ ensures \result === "tool"
export function spotKnownToolRuns(): ToolStep {
  return toolStep(true, "verus", true, "report", ["--crate", "kernel"], ["lean", "verus"], ["report", "trust"]);
}
test("spotKnownToolRuns", () => assert.equal(spotKnownToolRuns(), "tool"));

// pdd_refute: unknown_tool_runs
//@ skip
//@ ensures \result === "tool"
export function refuteUnknownToolRuns(): ToolStep {
  return toolStep(true, "verus", true, "reprot", ["--crate", "kernel"], ["lean", "verus"], ["report", "trust"]);
}

// pdd_spot: a tool named like an Object property is a tool the backend doesn't have.
//@ ensures \result === "unknown-tool"
export function spotObjectPropertyToolRefused(): ToolStep {
  return toolStep(true, "verus", true, "constructor", [], ["lean", "verus"], ["report", "trust"]);
}
test("spotObjectPropertyToolRefused", () => assert.equal(spotObjectPropertyToolRefused(), "unknown-tool"));

// pdd_spot: -h after a tool the backend doesn't have is refused with the tool, not answered with help.
//@ ensures \result === "unknown-tool"
export function spotUnknownToolBeforeHelp(): ToolStep {
  return toolStep(true, "verus", true, "reprot", ["-h"], ["lean", "verus"], ["report", "trust"]);
}
test("spotUnknownToolBeforeHelp", () => assert.equal(spotUnknownToolBeforeHelp(), "unknown-tool"));

// pdd_refute: help_after_unknown_tool_prints_help
//@ skip
//@ ensures \result === "tool-help"
export function refuteHelpAfterUnknownToolPrintsHelp(): ToolStep {
  return toolStep(true, "verus", true, "reprot", ["-h"], ["lean", "verus"], ["report", "trust"]);
}

// pdd_spot: a backend it doesn't know is refused, though --help follows it.
//@ ensures \result === "unknown-backend"
export function spotUnknownBackendBeforeHelp(): ToolStep {
  return toolStep(true, "veruss", true, "--help", [], ["lean", "verus"], []);
}
test("spotUnknownBackendBeforeHelp", () => assert.equal(spotUnknownBackendBeforeHelp(), "unknown-backend"));

// pdd_refute: unknown_backend_lists_tools
//@ skip
//@ ensures \result === "backend-tools"
export function refuteUnknownBackendListsTools(): ToolStep {
  return toolStep(true, "veruss", true, "--help", [], ["lean", "verus"], []);
}

// pdd_spot: an unknown word with a dash in place of the backend is refused as an option.
//@ ensures \result === "no-option"
export function spotDashWordIsOption(): ToolStep {
  return toolStep(true, "--json", false, "", [], ["lean", "verus"], []);
}
test("spotDashWordIsOption", () => assert.equal(spotDashWordIsOption(), "no-option"));

// pdd_refute: dash_word_is_a_backend_name
//@ skip
//@ ensures \result === "unknown-backend"
export function refuteDashWordIsBackendName(): ToolStep {
  return toolStep(true, "--json", false, "", [], ["lean", "verus"], []);
}

// pdd_spot: --help anywhere after a known tool prints its help, even as an option's would-be value.
//@ ensures \result === "tool-help"
export function spotHelpAfterKnownTool(): ToolStep {
  return toolStep(true, "verus", true, "report", ["--crate", "--help"], ["lean", "verus"], ["report", "trust"]);
}
test("spotHelpAfterKnownTool", () => assert.equal(spotHelpAfterKnownTool(), "tool-help"));

// pdd_refute: help_after_known_tool_runs_it
//@ skip
//@ ensures \result === "tool"
export function refuteHelpAfterKnownToolRunsIt(): ToolStep {
  return toolStep(true, "verus", true, "report", ["--crate", "--help"], ["lean", "verus"], ["report", "trust"]);
}

// pdd_spot: a call with no backend prints the overview.
//@ ensures \result === "overview"
export function spotNoBackendOverview(): ToolStep {
  return toolStep(false, "", false, "", [], ["lean", "verus"], []);
}
test("spotNoBackendOverview", () => assert.equal(spotNoBackendOverview(), "overview"));

// pdd_spot: -h in place of the backend prints the overview.
//@ ensures \result === "overview"
export function spotHelpForBackendOverview(): ToolStep {
  return toolStep(true, "-h", false, "", [], ["lean", "verus"], []);
}
test("spotHelpForBackendOverview", () => assert.equal(spotHelpForBackendOverview(), "overview"));

// pdd_spot: a known backend named alone lists its tools.
//@ ensures \result === "backend-tools"
export function spotBackendAloneListsTools(): ToolStep {
  return toolStep(true, "lean", false, "", [], ["lean", "verus"], ["axioms"]);
}
test("spotBackendAloneListsTools", () => assert.equal(spotBackendAloneListsTools(), "backend-tools"));

// pdd_spot: --help in place of a known backend's tool lists its tools.
//@ ensures \result === "backend-tools"
export function spotHelpForToolListsTools(): ToolStep {
  return toolStep(true, "lean", true, "--help", ["axioms"], ["lean", "verus"], ["axioms"]);
}
test("spotHelpForToolListsTools", () => assert.equal(spotHelpForToolListsTools(), "backend-tools"));

// pdd_spot: every known backend has the knowledge tool, whatever tools it lists.
//@ ensures \result === "knowledge"
export function spotKnowledgeRuns(): ToolStep {
  return toolStep(true, "lean", true, "knowledge", ["src/unit.lean"], ["lean", "verus"], ["axioms"]);
}
test("spotKnowledgeRuns", () => assert.equal(spotKnowledgeRuns(), "knowledge"));

// pdd_refute: knowledge_is_unknown_tool
//@ skip
//@ ensures \result === "unknown-tool"
export function refuteKnowledgeIsUnknownTool(): ToolStep {
  return toolStep(true, "lean", true, "knowledge", ["src/unit.lean"], ["lean", "verus"], ["axioms"]);
}

// pdd_spot: --help after knowledge prints its help.
//@ ensures \result === "knowledge-help"
export function spotKnowledgeHelp(): ToolStep {
  return toolStep(true, "lean", true, "knowledge", ["--help"], ["lean", "verus"], ["axioms"]);
}
test("spotKnowledgeHelp", () => assert.equal(spotKnowledgeHelp(), "knowledge-help"));

// pdd_spot: env named alone goes to env, which prints the session's lines.
//@ ensures \result === "env"
export function spotEnvAlone(): ToolStep {
  return toolStep(true, "env", false, "", [], ["lean", "verus"], []);
}
test("spotEnvAlone", () => assert.equal(spotEnvAlone(), "env"));

// pdd_spot: the words after env go to env, which reads its own options.
//@ ensures \result === "env"
export function spotEnvReadsItsWords(): ToolStep {
  return toolStep(true, "env", true, "--shell", ["powershell"], ["lean", "verus"], []);
}
test("spotEnvReadsItsWords", () => assert.equal(spotEnvReadsItsWords(), "env"));

// pdd_refute: env_is_an_unknown_backend
//@ skip
//@ ensures \result === "unknown-backend"
export function refuteEnvIsUnknownBackend(): ToolStep {
  return toolStep(true, "env", true, "--shell", ["powershell"], ["lean", "verus"], []);
}

// pdd_spot: --help after env goes to env, which prints its own help.
//@ ensures \result === "env"
export function spotEnvHelp(): ToolStep {
  return toolStep(true, "env", true, "--unexpected", ["--help"], ["lean", "verus"], []);
}
test("spotEnvHelp", () => assert.equal(spotEnvHelp(), "env"));

// pdd_spot: plan check with a plan goes on to read the plan check's words.
//@ ensures \result === "plan-check"
export function spotPlanCheck(): ToolStep {
  return toolStep(true, "plan", true, "check", ["plan.md"], ["lean", "verus"], []);
}
test("spotPlanCheck", () => assert.equal(spotPlanCheck(), "plan-check"));

// pdd_spot: plan named alone prints the plan check's help.
//@ ensures \result === "plan-help"
export function spotPlanAloneHelp(): ToolStep {
  return toolStep(true, "plan", false, "", [], ["lean", "verus"], []);
}
test("spotPlanAloneHelp", () => assert.equal(spotPlanAloneHelp(), "plan-help"));

// pdd_spot: plan answers only check.
//@ ensures \result === "plan-unknown"
export function spotPlanOtherCommand(): ToolStep {
  return toolStep(true, "plan", true, "lint", ["plan.md"], ["lean", "verus"], []);
}
test("spotPlanOtherCommand", () => assert.equal(spotPlanOtherCommand(), "plan-unknown"));

// pdd_refute: plan_other_command_checks
//@ skip
//@ ensures \result === "plan-check"
export function refutePlanOtherCommandChecks(): ToolStep {
  return toolStep(true, "plan", true, "lint", ["plan.md"], ["lean", "verus"], []);
}

// pdd_spot: --help after plan's command prints the plan check's help, whatever the command.
//@ ensures \result === "plan-help"
export function spotPlanHelpFirst(): ToolStep {
  return toolStep(true, "plan", true, "nope", ["--help", "--unknown"], ["lean", "verus"], []);
}
test("spotPlanHelpFirst", () => assert.equal(spotPlanHelpFirst(), "plan-help"));

// pdd_spot: a backend named plan doesn't take the plan command.
//@ ensures \result === "plan-check"
export function spotCommandBeforeBackend(): ToolStep {
  return toolStep(true, "plan", true, "check", ["plan.md"], ["plan"], ["check"]);
}
test("spotCommandBeforeBackend", () => assert.equal(spotCommandBeforeBackend(), "plan-check"));

// pdd_refute: backend_named_plan_runs_its_tool
//@ skip
//@ ensures \result === "tool"
export function refuteBackendNamedPlanRunsItsTool(): ToolStep {
  return toolStep(true, "plan", true, "check", ["plan.md"], ["plan"], ["check"]);
}

// pdd_spot: backend's call goes to the backend rule, its file included.
//@ ensures \result === "which"
export function spotBackendCommand(): ToolStep {
  return toolStep(true, "backend", true, "src/parser.rs::parse", [], ["lean", "verus"], []);
}
test("spotBackendCommand", () => assert.equal(spotBackendCommand(), "which"));

// pdd_spot: -h after backend prints the backend rule's help.
//@ ensures \result === "which-help"
export function spotBackendCommandHelp(): ToolStep {
  return toolStep(true, "backend", true, "src/parser.rs::parse", ["-h"], ["lean", "verus"], []);
}
test("spotBackendCommandHelp", () => assert.equal(spotBackendCommandHelp(), "which-help"));

// pdd_spot: --help in place of the backend prints the overview too.
//@ ensures \result === "overview"
export function spotLongHelpForBackendOverview(): ToolStep {
  return toolStep(true, "--help", false, "", [], ["lean", "verus"], []);
}
test("spotLongHelpForBackendOverview", () => assert.equal(spotLongHelpForBackendOverview(), "overview"));

// pdd_refute: long_help_for_backend_is_an_option
//@ skip
//@ ensures \result === "no-option"
export function refuteLongHelpIsOption(): ToolStep {
  return toolStep(true, "--help", false, "", [], ["lean", "verus"], []);
}

// pdd_spot: backend named alone goes to the backend rule, which names what it needs.
//@ ensures \result === "which"
export function spotBackendCommandAlone(): ToolStep {
  return toolStep(true, "backend", false, "", [], ["lean", "verus"], []);
}
test("spotBackendCommandAlone", () => assert.equal(spotBackendCommandAlone(), "which"));

// pdd_spot: words after env go to env even when none stands in the tool's place.
//@ ensures \result === "env"
export function spotEnvWordsWithoutName(): ToolStep {
  return toolStep(true, "env", false, "", ["extra"], ["lean", "verus"], []);
}
test("spotEnvWordsWithoutName", () => assert.equal(spotEnvWordsWithoutName(), "env"));

// pdd_spot: -h right after env goes to env, never to the overview.
//@ ensures \result === "env"
export function spotEnvNamedHelp(): ToolStep {
  return toolStep(true, "env", true, "-h", [], ["lean", "verus"], []);
}
test("spotEnvNamedHelp", () => assert.equal(spotEnvNamedHelp(), "env"));

// pdd_spot: --help right after plan prints the plan check's help.
//@ ensures \result === "plan-help"
export function spotPlanNamedLongHelp(): ToolStep {
  return toolStep(true, "plan", true, "--help", [], ["lean", "verus"], []);
}
test("spotPlanNamedLongHelp", () => assert.equal(spotPlanNamedLongHelp(), "plan-help"));

// pdd_spot: --help right after backend prints the backend rule's help.
//@ ensures \result === "which-help"
export function spotBackendCommandNamedLongHelp(): ToolStep {
  return toolStep(true, "backend", true, "--help", [], ["lean", "verus"], []);
}
test("spotBackendCommandNamedLongHelp", () => assert.equal(spotBackendCommandNamedLongHelp(), "which-help"));

// pdd_spot: -h after knowledge prints its help.
//@ ensures \result === "knowledge-help"
export function spotKnowledgeShortHelp(): ToolStep {
  return toolStep(true, "lean", true, "knowledge", ["-h"], ["lean", "verus"], ["axioms"]);
}
test("spotKnowledgeShortHelp", () => assert.equal(spotKnowledgeShortHelp(), "knowledge-help"));

// pdd_spot: -h in place of a known backend's tool lists its tools.
//@ ensures \result === "backend-tools"
export function spotShortHelpForToolListsTools(): ToolStep {
  return toolStep(true, "lean", true, "-h", [], ["lean", "verus"], ["axioms"]);
}
test("spotShortHelpForToolListsTools", () => assert.equal(spotShortHelpForToolListsTools(), "backend-tools"));

// pdd_spot: the folder after --repo is the plan check's folder, and it isn't a plan.
//@ ensures \result === "repo"
export function spotRepoFolder(): string {
  return planCall(["a.md", "--repo", "repo", "b.md"]).repo;
}
test("spotRepoFolder", () => assert.equal(spotRepoFolder(), "repo"));

// pdd_spot: the words around --repo and its folder are the plans, in order.
//@ ensures \result.length === 2 && \result[0] === "a.md" && \result[1] === "b.md"
export function spotPlansAroundRepo(): string[] {
  return planCall(["a.md", "--repo", "repo", "b.md"]).files;
}
test("spotPlansAroundRepo", () => assert.deepEqual(spotPlansAroundRepo(), ["a.md", "b.md"]));

// pdd_refute: repo_folder_is_a_plan
//@ skip
//@ ensures \result.length === 3
export function refuteRepoFolderIsAPlan(): string[] {
  return planCall(["a.md", "--repo", "repo", "b.md"]).files;
}

// pdd_spot: a call with plans and its folder is checked.
//@ ensures \result === true
export function spotPlansChecked(): boolean {
  return planCall(["--repo", "repo", "a.md"]).ok;
}
test("spotPlansChecked", () => assert.equal(spotPlansChecked(), true));

// pdd_spot: without --repo, the call names no folder, and every word is a plan.
//@ ensures \result === false
export function spotNoRepoNoFolder(): boolean {
  return planCall(["a.md", "-"]).hasRepo;
}
test("spotNoRepoNoFolder", () => assert.equal(spotNoRepoNoFolder(), false));

// pdd_spot: a lone - is a plan, not an option.
//@ ensures \result === true
export function spotLoneDashIsPlan(): boolean {
  return planCall(["-"]).ok;
}
test("spotLoneDashIsPlan", () => assert.equal(spotLoneDashIsPlan(), true));

// pdd_spot: a call that names a folder and no plan is refused.
//@ ensures \result === false
export function spotNoPlanRefused(): boolean {
  return planCall(["--repo", "repo"]).ok;
}
test("spotNoPlanRefused", () => assert.equal(spotNoPlanRefused(), false));

// pdd_refute: no_plan_checked
//@ skip
//@ ensures \result === true
export function refuteNoPlanChecked(): boolean {
  return planCall(["--repo", "repo"]).ok;
}

// pdd_spot: --repo with no word after it is refused.
//@ ensures \result === false
export function spotRepoWithoutFolderRefused(): boolean {
  return planCall(["a.md", "--repo"]).ok;
}
test("spotRepoWithoutFolderRefused", () => assert.equal(spotRepoWithoutFolderRefused(), false));

// pdd_spot: a second --repo is left among the plans, so the call is refused.
//@ ensures \result === false
export function spotSecondRepoRefused(): boolean {
  return planCall(["--repo", "one", "--repo", "two", "a.md"]).ok;
}
test("spotSecondRepoRefused", () => assert.equal(spotSecondRepoRefused(), false));

// pdd_refute: second_repo_checked
//@ skip
//@ ensures \result === true
export function refuteSecondRepoChecked(): boolean {
  return planCall(["--repo", "one", "--repo", "two", "a.md"]).ok;
}

// pdd_spot: a folder that starts with -- is refused.
//@ ensures \result === false
export function spotDashedFolderRefused(): boolean {
  return planCall(["--repo", "--5", "a.md"]).ok;
}
test("spotDashedFolderRefused", () => assert.equal(spotDashedFolderRefused(), false));

// pdd_spot: a plan that starts with -- is refused.
//@ ensures \result === false
export function spotDashedPlanRefused(): boolean {
  return planCall(["a.md", "---x"]).ok;
}
test("spotDashedPlanRefused", () => assert.equal(spotDashedPlanRefused(), false));

// pdd_spot: without --repo, every word is a plan, in order.
//@ ensures \result.length === 2 && \result[0] === "a.md" && \result[1] === "b.md"
export function spotPlansWithoutRepo(): string[] {
  return planCall(["a.md", "b.md"]).files;
}
test("spotPlansWithoutRepo", () => assert.deepEqual(spotPlansWithoutRepo(), ["a.md", "b.md"]));

// pdd_spot: without --repo, the folder is empty.
//@ ensures \result === ""
export function spotNoRepoEmptyFolder(): string {
  return planCall(["a.md", "b.md"]).repo;
}
test("spotNoRepoEmptyFolder", () => assert.equal(spotNoRepoEmptyFolder(), ""));

// pdd_spot: a call that names nothing is refused.
//@ ensures \result === false
export function spotNoWordsRefused(): boolean {
  return planCall([]).ok;
}
test("spotNoWordsRefused", () => assert.equal(spotNoWordsRefused(), false));

// pdd_refute: no_words_checked
//@ skip
//@ ensures \result === true
export function refuteNoWordsChecked(): boolean {
  return planCall([]).ok;
}

// The proofs read a text as Unicode characters, and JavaScript as UTF-16 code units. These rules compare whole words
// with each other and look for - or -- at a word's start, and - is one code unit that is no surrogate, so they answer the
// same either way, lone surrogates included, which no Lean string can hold: Node checks those here.
test("the rules read characters outside the BMP and lone surrogates as the proofs do", () => {
  const words = ["\u{1F600}", "\uD800", "\uDFFF", "-\uD800", "--\uD800", "-\u{1F600}", "\uD83D-", "a\uDC00\uD800b"];
  for (const word of words) {
    const dashed = word.length > 0 && word[0] === "-";
    assert.equal(toolStep(true, word, false, "", [], ["lean"], []), dashed ? "no-option" : "unknown-backend", word);
    assert.equal(toolStep(true, word, true, "x", [], [word], ["x"]), "tool", word);
    assert.equal(toolStep(true, "lean", true, word, [], ["lean"], [word]), "tool", word);
    assert.equal(toolStep(true, "lean", true, word, [], ["lean"], ["\uD800\uDC00"]), "unknown-tool", word);
    const call = planCall(["--repo", word, word]);
    const dashes = word.length > 1 && word[0] === "-" && word[1] === "-";
    assert.deepEqual(call, { ok: !dashes, files: [word], hasRepo: true, repo: word }, word);
  }
  assert.equal(toolStep(true, "lean", true, "\uD83D", [], ["lean"], ["\uD83D\uDE00"]), "unknown-tool");
});
