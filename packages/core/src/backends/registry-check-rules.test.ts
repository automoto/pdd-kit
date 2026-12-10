import { test } from "node:test";
import assert from "node:assert/strict";
import { beginsWith, folderProblems, isBackendFolder, registryFaults, skillProblems, subjectNamed, type BackendFacts, type FolderFacts, type SkillFacts } from "./registry-check-rules.ts";

// Note: lsc writes a record's field types after the record in a test module, so the test module declares them.
//@ declare-type Claim { name: string, normalizes: boolean, key: string }
//@ declare-type BackendFacts { id: string, inPlace: boolean, root: string, modelRoot: string, spec: string, places: string[], claims: Claim[] }
//@ declare-type FolderFacts { name: string, exportName: string, hasIndex: boolean, exportsBackend: boolean, exportedId: string, listed: boolean }
//@ declare-type SkillFacts { backend: string, skill: string, present: boolean }

// pdd_spot: a place in a folder beside models/<id>, whose name only begins the same, doesn't start with models/<id>/.
//@ ensures \result === false
export function spotSiblingFolderOutside(): boolean {
  return beginsWith("models/tla-other/a.tla", "models/tla/");
}
test("spotSiblingFolderOutside", () => assert.equal(spotSiblingFolderOutside(), false));

// pdd_refute: sibling_folder_inside
//@ skip
//@ ensures \result === true
export function refuteSiblingFolderOutside(): boolean {
  return beginsWith("models/tla-other/a.tla", "models/tla/");
}

// pdd_spot: an in-place backend whose layout names a place outside its crate is reported, with the place.
//@ ensures exists(k: nat, k < \result.length && \result[k] === "verus puts verification/verus outside the unit's own <crate>")
export function spotInPlaceOutsideReported(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: ["verification/verus"], claims: [] };
  return registryFaults([verus], "<source>");
}
test("spotInPlaceOutsideReported", () => assert.deepEqual(spotInPlaceOutsideReported(), ["verus puts verification/verus outside the unit's own <crate>"]));

// pdd_refute: in_place_reported_as_model
//@ skip
//@ ensures exists(k: nat, k < \result.length && \result[k] === "verus puts verification/verus outside <crate>")
export function refuteInPlaceOutsideReported(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: ["verification/verus"], claims: [] };
  return registryFaults([verus], "<source>");
}

// pdd_spot: a model backend whose layout names a place outside models/<id> is reported, with the place.
//@ ensures exists(k: nat, k < \result.length && \result[k] === "tla puts src/a.trace.ts outside models/tla")
export function spotModelOutsideReported(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg", "src/a.trace.ts"], claims: [] };
  return registryFaults([tla], "<source>");
}
test("spotModelOutsideReported", () => assert.deepEqual(spotModelOutsideReported(), ["tla puts src/a.trace.ts outside models/tla"]));

// pdd_refute: model_outside_passes
//@ skip
//@ ensures \result.length === 0
export function refuteModelOutsideReported(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg", "src/a.trace.ts"], claims: [] };
  return registryFaults([tla], "<source>");
}

// pdd_spot: an in-place backend and a model backend that each keep their places, with one claim each at most, pass.
//@ ensures \result.length === 0
export function spotCleanRegistryPasses(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: ["<crate>/src/specs.rs", "<crate>/tests"], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([verus, tla], "<source>");
}
test("spotCleanRegistryPasses", () => assert.deepEqual(spotCleanRegistryPasses(), []));

// pdd_refute: clean_registry_fails
//@ skip
//@ ensures \result.length > 0
export function refuteCleanRegistryPasses(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: ["<crate>/src/specs.rs", "<crate>/tests"], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([verus, tla], "<source>");
}

// pdd_spot: two backends with one id fail, though each keeps its places.
//@ ensures \result.length > 0
export function spotSharedIdFails(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([tla, tla], "<source>");
}
test("spotSharedIdFails", () => assert.deepEqual(spotSharedIdFails(), ["two backends use the id tla"]));

// pdd_refute: shared_id_passes
//@ skip
//@ ensures \result.length === 0
export function refuteSharedIdFails(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "models/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([tla, tla], "<source>");
}

// pdd_spot: two backends that claim one language fail.
//@ ensures \result.length > 0
export function spotSharedClaimFails(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: [], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  const other: BackendFacts = { id: "rust-two", inPlace: true, root: "<crate>", modelRoot: "models/rust-two", spec: "<source>", places: [], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  return registryFaults([verus, other], "<source>");
}
test("spotSharedClaimFails", () => assert.deepEqual(spotSharedClaimFails(), ["verus and rust-two both claim rust"]));

// pdd_refute: shared_claim_passes
//@ skip
//@ ensures \result.length === 0
export function refuteSharedClaimFails(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<source>", places: [], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  const other: BackendFacts = { id: "rust-two", inPlace: true, root: "<crate>", modelRoot: "models/rust-two", spec: "<source>", places: [], claims: [{ name: "rust", normalizes: true, key: "rust" }] };
  return registryFaults([verus, other], "<source>");
}

// pdd_spot: a claim that only normalizes to a language key fails.
//@ ensures \result.length > 0
export function spotNonKeyClaimFails(): string[] {
  const lemmascript: BackendFacts = { id: "lemmascript", inPlace: true, root: "<package>", modelRoot: "models/lemmascript", spec: "<source>", places: [], claims: [{ name: "TypeScript", normalizes: true, key: "typescript" }] };
  return registryFaults([lemmascript], "<source>");
}
test("spotNonKeyClaimFails", () => assert.deepEqual(spotNonKeyClaimFails(), ["lemmascript claims TypeScript, which is not a language key; it normalizes to typescript"]));

// pdd_refute: non_key_claim_passes
//@ skip
//@ ensures \result.length === 0
export function refuteNonKeyClaimFails(): string[] {
  const lemmascript: BackendFacts = { id: "lemmascript", inPlace: true, root: "<package>", modelRoot: "models/lemmascript", spec: "<source>", places: [], claims: [{ name: "TypeScript", normalizes: true, key: "typescript" }] };
  return registryFaults([lemmascript], "<source>");
}

// pdd_spot: an in-place backend whose spec isn't on the unit's own source fails.
//@ ensures \result.length > 0
export function spotInPlaceSpecElsewhereFails(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<crate>/src/core.rs", places: [], claims: [] };
  return registryFaults([verus], "<source>");
}
test("spotInPlaceSpecElsewhereFails", () => assert.deepEqual(spotInPlaceSpecElsewhereFails(), ["verus proves code in place but puts its spec in <crate>/src/core.rs, not on the unit's own source"]));

// pdd_refute: in_place_spec_elsewhere_passes
//@ skip
//@ ensures \result.length === 0
export function refuteInPlaceSpecElsewhereFails(): string[] {
  const verus: BackendFacts = { id: "verus", inPlace: true, root: "<crate>", modelRoot: "models/verus", spec: "<crate>/src/core.rs", places: [], claims: [] };
  return registryFaults([verus], "<source>");
}

// pdd_spot: a model backend whose root isn't models/<id> fails, though its places are inside models/<id>.
//@ ensures \result.length > 0
export function spotModelRootElsewhereFails(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "verification/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([tla], "<source>");
}
test("spotModelRootElsewhereFails", () => assert.deepEqual(spotModelRootElsewhereFails(), ["tla keeps its files in verification/tla, not models/tla"]));

// pdd_refute: model_root_elsewhere_passes
//@ skip
//@ ensures \result.length === 0
export function refuteModelRootElsewhereFails(): string[] {
  const tla: BackendFacts = { id: "tla", inPlace: false, root: "verification/tla", modelRoot: "models/tla", spec: "models/tla/a.tla", places: ["models/tla/a.cfg"], claims: [] };
  return registryFaults([tla], "<source>");
}

// pdd_spot: backend folders that each export their listed backend, and a registry with a folder for each, pass.
//@ ensures \result.length === 0
export function spotFoldersMatchPass(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus", listed: true }, { name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: true, exportedId: "pulse-c", listed: true }];
  return folderProblems(folders, ["verus", "pulse-c"]);
}
test("spotFoldersMatchPass", () => assert.deepEqual(spotFoldersMatchPass(), []));

// pdd_refute: matching_folders_fail
//@ skip
//@ ensures \result.length > 0
export function refuteFoldersMatchPass(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus", listed: true }, { name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: true, exportedId: "pulse-c", listed: true }];
  return folderProblems(folders, ["verus", "pulse-c"]);
}

// pdd_spot: a backend folder the registry doesn't list fails.
//@ ensures \result.length > 0
export function spotUnlistedFolderFails(): string[] {
  const folders: FolderFacts[] = [{ name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: true, exportedId: "pulse-c", listed: false }];
  return folderProblems(folders, []);
}
test("spotUnlistedFolderFails", () => assert.deepEqual(spotUnlistedFolderFails(), ["the registry doesn't list pulseC from pulse-c/index.ts"]));

// pdd_refute: unlisted_folder_passes
//@ skip
//@ ensures \result.length === 0
export function refuteUnlistedFolderFails(): string[] {
  const folders: FolderFacts[] = [{ name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: true, exportedId: "pulse-c", listed: false }];
  return folderProblems(folders, []);
}

// pdd_spot: a backend folder whose index.ts exports no backend under its camelCase name fails.
//@ ensures \result.length > 0
export function spotFolderWithoutBackendFails(): string[] {
  const folders: FolderFacts[] = [{ name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: false, exportedId: "", listed: false }];
  return folderProblems(folders, []);
}
test("spotFolderWithoutBackendFails", () => assert.deepEqual(spotFolderWithoutBackendFails(), ["pulse-c/index.ts doesn't export a ProofBackend named pulseC"]));

// pdd_refute: folder_without_backend_passes
//@ skip
//@ ensures \result.length === 0
export function refuteFolderWithoutBackendFails(): string[] {
  const folders: FolderFacts[] = [{ name: "pulse-c", exportName: "pulseC", hasIndex: true, exportsBackend: false, exportedId: "", listed: false }];
  return folderProblems(folders, []);
}

// pdd_spot: a backend folder with no index.ts fails.
//@ ensures \result.length > 0
export function spotFolderWithoutIndexFails(): string[] {
  const folders: FolderFacts[] = [{ name: "pulse-c", exportName: "pulseC", hasIndex: false, exportsBackend: false, exportedId: "", listed: false }];
  return folderProblems(folders, []);
}
test("spotFolderWithoutIndexFails", () => assert.deepEqual(spotFolderWithoutIndexFails(), ["pulse-c/ has no index.ts"]));

// pdd_spot: a backend whose id isn't its folder's name fails, though the registry lists it.
//@ ensures \result.length > 0
export function spotWrongIdFails(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus-two", listed: true }];
  return folderProblems(folders, ["verus-two"]);
}
test("spotWrongIdFails", () => assert.deepEqual(spotWrongIdFails(), ["verus/index.ts exports verus with the id verus-two, not verus", "the registry lists verus-two, which has no folder of its own"]));

// pdd_refute: wrong_id_passes
//@ skip
//@ ensures \result.length === 0
export function refuteWrongIdFails(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus-two", listed: true }];
  return folderProblems(folders, ["verus-two"]);
}

// pdd_spot: a registered backend with no folder of its own fails.
//@ ensures \result.length > 0
export function spotRegisteredWithoutFolderFails(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus", listed: true }];
  return folderProblems(folders, ["verus", "pulse-c"]);
}
test("spotRegisteredWithoutFolderFails", () => assert.deepEqual(spotRegisteredWithoutFolderFails(), ["the registry lists pulse-c, which has no folder of its own"]));

// pdd_refute: registered_without_folder_passes
//@ skip
//@ ensures \result.length === 0
export function refuteRegisteredWithoutFolderFails(): string[] {
  const folders: FolderFacts[] = [{ name: "verus", exportName: "verus", hasIndex: true, exportsBackend: true, exportedId: "verus", listed: true }];
  return folderProblems(folders, ["verus", "pulse-c"]);
}

// pdd_spot: a skill whose SKILL.md is missing is reported, and a skill whose file exists isn't.
//@ ensures exists(k: nat, k < \result.length && \result[k] === "tla names the skill tla-spec, and tla-spec/SKILL.md doesn't exist")
//@ ensures forall(k: nat, k < \result.length ==> \result[k] === "tla names the skill tla-spec, and tla-spec/SKILL.md doesn't exist")
export function spotMissingSkillReported(): string[] {
  const skills: SkillFacts[] = [{ backend: "verus", skill: "verus", present: true }, { backend: "tla", skill: "tla-spec", present: false }];
  return skillProblems(skills);
}
test("spotMissingSkillReported", () => assert.deepEqual(spotMissingSkillReported(), ["tla names the skill tla-spec, and tla-spec/SKILL.md doesn't exist"]));

// pdd_refute: missing_skill_passes
//@ skip
//@ ensures \result.length === 0
export function refuteMissingSkillReported(): string[] {
  const skills: SkillFacts[] = [{ backend: "verus", skill: "verus", present: true }, { backend: "tla", skill: "tla-spec", present: false }];
  return skillProblems(skills);
}

// pdd_spot: skills whose SKILL.md files all exist pass.
//@ ensures \result.length === 0
export function spotPresentSkillsPass(): string[] {
  const skills: SkillFacts[] = [{ backend: "verus", skill: "verus", present: true }, { backend: "tla", skill: "tla-spec", present: true }];
  return skillProblems(skills);
}
test("spotPresentSkillsPass", () => assert.deepEqual(spotPresentSkillsPass(), []));

// pdd_refute: present_skills_fail
//@ skip
//@ ensures \result.length > 0
export function refutePresentSkillsPass(): string[] {
  const skills: SkillFacts[] = [{ backend: "verus", skill: "verus", present: true }, { backend: "tla", skill: "tla-spec", present: true }];
  return skillProblems(skills);
}

// pdd_spot: a word that is one of the subjects is that subject.
//@ ensures \result === "state-machine"
export function spotSubjectNamed(): string {
  return subjectNamed("state-machine", ["protocol", "state-machine", "pure-function", "stateful-or-async"]);
}
test("spotSubjectNamed", () => assert.equal(spotSubjectNamed(), "state-machine"));

// pdd_refute: subject_word_is_none
//@ skip
//@ ensures \result === ""
export function refuteSubjectNamed(): string {
  return subjectNamed("state-machine", ["protocol", "state-machine", "pure-function", "stateful-or-async"]);
}

// pdd_spot: a word that is none of the subjects names no subject.
//@ ensures \result === ""
export function spotUnknownWordNoSubject(): string {
  return subjectNamed("klingon", ["protocol", "state-machine", "pure-function", "stateful-or-async"]);
}
test("spotUnknownWordNoSubject", () => assert.equal(spotUnknownWordNoSubject(), ""));

// pdd_refute: unknown_word_is_subject
//@ skip
//@ ensures \result === "klingon"
export function refuteUnknownWordNoSubject(): string {
  return subjectNamed("klingon", ["protocol", "state-machine", "pure-function", "stateful-or-async"]);
}

// pdd_spot: a folder whose name ends in -kit holds shared code, not a backend.
//@ ensures \result === false
export function spotKitFolderSkipped(): boolean {
  return isBackendFolder("lean-kit", true, "-kit");
}
test("spotKitFolderSkipped", () => assert.equal(spotKitFolderSkipped(), false));

// pdd_refute: kit_folder_is_backend
//@ skip
//@ ensures \result === true
export function refuteKitFolderSkipped(): boolean {
  return isBackendFolder("lean-kit", true, "-kit");
}

// pdd_spot: any other folder holds a backend, a dash in its name included.
//@ ensures \result === true
export function spotBackendFolder(): boolean {
  return isBackendFolder("pulse-c", true, "-kit");
}
test("spotBackendFolder", () => assert.equal(spotBackendFolder(), true));

// pdd_refute: dashed_folder_skipped
//@ skip
//@ ensures \result === false
export function refuteBackendFolder(): boolean {
  return isBackendFolder("pulse-c", true, "-kit");
}

// pdd_spot: a folder whose name is shorter than -kit holds a backend, though -kit ends with it.
//@ ensures \result === true
export function spotShortNameIsBackend(): boolean {
  return isBackendFolder("kit", true, "-kit");
}
test("spotShortNameIsBackend", () => assert.equal(spotShortNameIsBackend(), true));

// pdd_refute: short_name_skipped
//@ skip
//@ ensures \result === false
export function refuteShortNameIsBackend(): boolean {
  return isBackendFolder("kit", true, "-kit");
}

// pdd_spot: a file under src/backends/ is no backend folder.
//@ ensures \result === false
export function spotFileNotBackend(): boolean {
  return isBackendFolder("registry.ts", false, "-kit");
}
test("spotFileNotBackend", () => assert.equal(spotFileNotBackend(), false));

// pdd_refute: file_is_backend
//@ skip
//@ ensures \result === true
export function refuteFileNotBackend(): boolean {
  return isBackendFolder("registry.ts", false, "-kit");
}
