import assert from "node:assert/strict";
import { test } from "node:test";

import {
  type BackendFacts,
  beginsWith,
  type Claim,
  folderProblems,
  type FolderFacts,
  isBackendFolder,
  registryFaults,
  skillProblems,
  type SkillFacts,
  subjectNamed,
} from "../src/backends/registry-check-rules.ts";

// The proofs of registry-check-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units.
// The rule compares strings for equality, joins them, and asks whether one begins or ends with another, by slicing at the
// other's length. On well-formed strings a UTF-16 prefix or suffix is exactly a character prefix or suffix, so the two
// readings agree there, astral characters included. Lean has no character for an unpaired surrogate, so strings with lone
// surrogates or surrogates out of order are checked here against each contract restated in JavaScript, not against the
// proof. The registry check passes the rule no number: its only numbers are loop indices below an array's length.

const words = ["", "a", "-kit", "<crate>", "models/tla", "/", "\u{1D518}", "\uD835", "\uDD18", "\uD800\uDC00", "\uD800", "\uDC00", "\uDC00\uD800"];
const texts = words.flatMap(first => words.map(second => first + second));
const flags = [false, true];

/** Whether `start` is a prefix of `text`, character by character, as Lean reads both. */
const characterPrefix = (text: string, start: string) => {
  const [whole, part] = [[...text], [...start]];
  return part.length <= whole.length && part.every((character, at) => whole[at] === character);
};

/** Whether `end` is a suffix of `text`, character by character, as Lean reads both. */
const characterSuffix = (text: string, end: string) => characterPrefix([...text].reverse().join(""), [...end].reverse().join(""));

test("beginsWith is startsWith on every string, and on well-formed strings the character prefix the proof reads", () => {
  let checked = 0;
  for (const text of texts) {
    for (const start of texts) {
      const begins = beginsWith(text, start);
      assert.equal(begins, text.startsWith(start), JSON.stringify({ text, start }));
      if (text.isWellFormed() && start.isWellFormed()) assert.equal(begins, characterPrefix(text, start), JSON.stringify({ text, start }));
      checked++;
    }
  }
  assert.equal(checked, 28_561);
});

test("isBackendFolder is a directory that doesn't end with the suffix on every string, and on well-formed strings by characters", () => {
  let checked = 0;
  for (const name of texts) {
    for (const suffix of texts) {
      for (const isDirectory of flags) {
        const backend = isBackendFolder(name, isDirectory, suffix);
        assert.equal(backend, isDirectory && !name.endsWith(suffix), JSON.stringify({ name, suffix, isDirectory }));
        if (name.isWellFormed() && suffix.isWellFormed()) {
          assert.equal(backend, isDirectory && !characterSuffix(name, suffix), JSON.stringify({ name, suffix, isDirectory }));
        }
        checked++;
      }
    }
  }
  assert.equal(checked, 57_122);
});

test("subjectNamed gives the word only when it is one of the subjects, whole, on every string", () => {
  const lists = [[], ["\u{1D518}"], ["\uD835", "\uDD18"], ["\uD800\uDC00", "protocol"], words];
  let checked = 0;
  for (const word of texts) {
    for (const subjects of lists) {
      assert.equal(subjectNamed(word, subjects), subjects.includes(word) ? word : "", JSON.stringify({ word, subjects }));
      checked++;
    }
  }
  assert.equal(checked, 845);
  assert.equal(subjectNamed("\uD835", ["\u{1D518}"]), "");
  assert.equal(subjectNamed("\u{1D518}", ["\uD835", "\uDD18"]), "");
});

/** registryFaults' pass condition, as its first //@ ensures states it, with startsWith for beginsWith. */
const registryPasses = (backends: BackendFacts[], unitSource: string) =>
  backends.every((backend, at) => {
    const before = backends.slice(0, at);
    const layout = backend.inPlace
      ? backend.spec === unitSource && backend.places.every(place => place.startsWith(backend.root))
      : backend.root === backend.modelRoot && backend.spec.startsWith(`${backend.modelRoot}/`) && backend.places.every(place => place.startsWith(`${backend.modelRoot}/`));
    return before.every(other => other.id !== backend.id) && layout
      && backend.claims.every(claim => claim.normalizes && claim.key === claim.name && before.every(other => other.claims.every(earlier => earlier.name !== claim.name)));
  });

/** The messages registryFaults' other two //@ ensures say it reports: one for each place outside its backend's folder. */
const misplacedMessages = (backends: BackendFacts[]) =>
  backends.flatMap(backend => backend.inPlace
    ? backend.places.filter(place => !place.startsWith(backend.root)).map(place => `${backend.id} puts ${place} outside the unit's own ${backend.root}`)
    : backend.places.filter(place => !place.startsWith(`${backend.modelRoot}/`)).map(place => `${backend.id} puts ${place} outside ${backend.modelRoot}`));

const roots = ["<crate>", "\u{1D518}", "\uD835", "\uD800", "\uDC00\uD800"];
const claimLists: Claim[][] = [
  [],
  [{ name: "rust", normalizes: true, key: "rust" }],
  [{ name: "\uD800", normalizes: true, key: "\uD800" }],
  [{ name: "\uD800\uDC00", normalizes: true, key: "\uD800" }],
  [{ name: "\uDC00", normalizes: false, key: "" }],
];

/** Backends whose ids, roots, places and claims hold astral characters, lone surrogates and surrogates out of order. */
const backendsOf = (id: string): BackendFacts[] => roots.flatMap((root, at) => {
  const other = roots[(at + 1) % roots.length]!;
  const inPlace: BackendFacts[] = [[], [`${root}/a`], [`${root}/a`, `${other}/b`], [root.slice(0, 1)]].map((places, index) => ({
    id, inPlace: true, root, modelRoot: `models/${id}`, spec: index === 3 ? other : "<source>", places, claims: claimLists[index % claimLists.length]!,
  }));
  const model: BackendFacts[] = [[`${root}/a`], [`${root}/a`, `${other}/b`], [root]].map((places, index) => ({
    id, inPlace: false, root: index === 2 ? other : root, modelRoot: root, spec: `${root}/spec`, places, claims: claimLists[(index + 1) % claimLists.length]!,
  }));
  return [...inPlace, ...model];
});

test("registryFaults keeps its contract on ids, folders, places and claims with astral characters and lone surrogates", () => {
  const singles = ["tla", "\uD800", "\uD800\uDC00"].flatMap(backendsOf);
  let checked = 0;
  for (const first of singles) {
    for (const second of [undefined, ...singles.filter((_, at) => at % 5 === 0)]) {
      const backends = second === undefined ? [first] : [first, second];
      const problems = registryFaults(backends, "<source>");
      assert.equal(problems.length === 0, registryPasses(backends, "<source>"), JSON.stringify({ backends, problems }));
      for (const message of misplacedMessages(backends)) assert.ok(problems.includes(message), JSON.stringify({ backends, message }));
      checked++;
    }
  }
  assert.equal(checked, 2_310);
});

test("a lone surrogate begins the pair it is half of in Node, as startsWith says, and the other lone surrogate doesn't", () => {
  assert.equal(beginsWith("\uD800\uDC00/a", "\uD800"), true);
  assert.equal(beginsWith("\uDC00/a", "\uD800"), false);
  const backend = (place: string): BackendFacts => ({ id: "verus", inPlace: true, root: "\uD800", modelRoot: "models/verus", spec: "<source>", places: [place], claims: [] });
  assert.deepEqual(registryFaults([backend("\uD800\uDC00/a")], "<source>"), []);
  assert.deepEqual(registryFaults([backend("\uDC00/a")], "<source>"), ["verus puts \uDC00/a outside the unit's own \uD800"]);
  assert.equal(isBackendFolder("a\uD800\uDC00", true, "\uDC00"), false);
  assert.equal(isBackendFolder("a\uD800", true, "\uDC00"), true);
});

test("folderProblems and skillProblems keep their contracts on folder, backend and skill names with lone surrogates", () => {
  const names = ["verus", "\u{1D518}", "\uD835", "\uDD18", "\uD800"];
  let checked = 0;
  for (const name of names) {
    for (const [hasIndex, exportsBackend, listed] of [[true, true, true], [true, true, false], [true, false, false], [false, false, false]] as const) {
      for (const exportedId of [name, "\uD835\uDD18"]) {
        for (const registered of [[], [name], ["\u{1D518}"], [name, "\uD800\uDC00"]]) {
          const folders: FolderFacts[] = [{ name, exportName: name, hasIndex, exportsBackend, exportedId: exportsBackend ? exportedId : "", listed }];
          const passes = folders.every(folder => folder.hasIndex && folder.exportsBackend && folder.exportedId === folder.name && folder.listed)
            && registered.every(id => folders.some(folder => folder.name === id));
          assert.equal(folderProblems(folders, registered).length === 0, passes, JSON.stringify({ folders, registered }));
          checked++;
        }
      }
    }
    for (const present of flags) {
      const skills: SkillFacts[] = [{ backend: name, skill: `${name}-skill`, present }, { backend: "tla", skill: name, present: !present }];
      const problems = skillProblems(skills);
      const missing = skills.filter(skill => !skill.present).map(skill => `${skill.backend} names the skill ${skill.skill}, and ${skill.skill}/SKILL.md doesn't exist`);
      assert.deepEqual(problems, missing, JSON.stringify(skills));
      checked++;
    }
  }
  assert.equal(checked, 170);
});
