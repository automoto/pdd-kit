// The decisions behind the registry check: which places a backend's layout names that don't start with its root, which
// ids and language claims collide, which backend folders and registered backends don't match, which skills are missing,
// and which word names a unit's subject. registry-rules.ts reads the folders, imports each folder's index.ts and looks
// for each skill's file; this file only decides, so LemmaScript proves it (registry-check-rules.proof.lean). A place is
// compared as the layout writes it, character by character: nothing here normalizes or resolves a path.

/** A language a backend claims: its name, whether it normalizes to a language key, and that key. */
export interface Claim {
  name: string;
  normalizes: boolean;
  key: string;
}

/**
 * One registered backend as the check reads it: its id; whether it proves code in place, its layout's root being a
 * unit's own crate or package; its layout's root; the folder a model backend keeps its files in; its spec's place; the
 * other places its layout names, in order; and the languages it claims, each once.
 */
export interface BackendFacts {
  id: string;
  inPlace: boolean;
  root: string;
  modelRoot: string;
  spec: string;
  places: string[];
  claims: Claim[];
}

/**
 * One folder under src/backends/ that isn't a kit, as the check found it: its name; the export its index.ts must name
 * the backend by; whether it has an index.ts; when it has, whether that export is a backend; when it is, the backend's
 * id and whether the registry lists it.
 */
export interface FolderFacts {
  name: string;
  exportName: string;
  hasIndex: boolean;
  exportsBackend: boolean;
  exportedId: string;
  listed: boolean;
}

/** A skill a backend names, and whether its SKILL.md exists. */
export interface SkillFacts {
  backend: string;
  skill: string;
  present: boolean;
}

/** Whether `text` begins with `start`. */
//@ pure
export function beginsWith(text: string, start: string): boolean {
  //@ ensures \result <==> text.slice(0, start.length) === start
  return text.slice(0, start.length) === start;
}

/** What the check reports for each of `places` that doesn't begin with `start`, in order: `id` puts it outside `shown`. */
export function misplaced(id: string, places: string[], start: string, shown: string): string[] {
  //@ ensures \result.length === 0 <==> forall(i: nat, i < places.length ==> beginsWith(places[i], start))
  //@ ensures forall(i: nat, i < places.length && !beginsWith(places[i], start) ==> exists(k: nat, k < \result.length && \result[k] === id + " puts " + places[i] + " outside " + shown))
  //@ ensures forall(k: nat, k < \result.length ==> exists(i: nat, i < places.length && !beginsWith(places[i], start) && \result[k] === id + " puts " + places[i] + " outside " + shown))
  //@ type i nat
  const problems: string[] = [];
  for (let i = 0; i < places.length; i++) {
    //@ invariant i <= places.length
    //@ invariant problems.length === 0 <==> forall(j: nat, j < i ==> beginsWith(places[j], start))
    //@ invariant forall(j: nat, j < i && !beginsWith(places[j], start) ==> exists(k: nat, k < problems.length && problems[k] === id + " puts " + places[j] + " outside " + shown))
    //@ invariant forall(k: nat, k < problems.length ==> exists(j: nat, j < i && !beginsWith(places[j], start) && problems[k] === id + " puts " + places[j] + " outside " + shown))
    //@ decreases places.length - i
    const place = places[i]!;
    if (!beginsWith(place, start)) problems.push(id + " puts " + place + " outside " + shown);
  }
  return problems;
}

/**
 * What is wrong with one backend's layout. An in-place backend puts its spec on the unit's own source, which the check
 * names `unitSource`, and starts every other place with the unit's own root; a model backend's root is its model folder,
 * and every place, its spec's included, starts with that folder and a slash.
 */
export function placeProblems(backend: BackendFacts, unitSource: string): string[] {
  // The registry check passes a layout only when, in place, its spec is the unit's source and its places start with its root, and as a model, its root is models/<id> and its places start with models/<id>/
  //@ ensures backend.inPlace ==> (\result.length === 0 <==> backend.spec === unitSource && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.root)))
  //@ ensures !backend.inPlace ==> (\result.length === 0 <==> backend.root === backend.modelRoot && beginsWith(backend.spec, backend.modelRoot + "/") && forall(i: nat, i < backend.places.length ==> beginsWith(backend.places[i], backend.modelRoot + "/")))
  //@ ensures backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.root) ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside the unit's own " + backend.root))
  //@ ensures !backend.inPlace ==> forall(i: nat, i < backend.places.length && !beginsWith(backend.places[i], backend.modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backend.id + " puts " + backend.places[i] + " outside " + backend.modelRoot))
  if (backend.inPlace) {
    const spec = backend.spec === unitSource ? [] : [backend.id + " proves code in place but puts its spec in " + backend.spec + ", not on the unit's own source"];
    return spec.concat(misplaced(backend.id, backend.places, backend.root, "the unit's own " + backend.root));
  }
  const root = backend.root === backend.modelRoot ? [] : [backend.id + " keeps its files in " + backend.root + ", not " + backend.modelRoot];
  return root.concat(misplaced(backend.id, [backend.spec].concat(backend.places), backend.modelRoot + "/", backend.modelRoot));
}

/** Whether a backend before the one at `before` in `backends` has the id `id`. */
export function idUsedBefore(backends: BackendFacts[], before: number, id: string): boolean {
  //@ requires before <= backends.length
  //@ ensures \result <==> exists(j: nat, j < before && backends[j].id === id)
  //@ type before nat
  //@ type j nat
  let used = false;
  for (let j = 0; j < before; j++) {
    //@ invariant j <= before
    //@ invariant used <==> exists(m: nat, m < j && backends[m].id === id)
    //@ decreases before - j
    if (backends[j]!.id === id) used = true;
  }
  return used;
}

/** Whether one of `claims` names `language`. */
export function claimsLanguage(claims: Claim[], language: string): boolean {
  //@ ensures \result <==> exists(d: nat, d < claims.length && claims[d].name === language)
  //@ type d nat
  let claimed = false;
  for (let d = 0; d < claims.length; d++) {
    //@ invariant d <= claims.length
    //@ invariant claimed <==> exists(m: nat, m < d && claims[m].name === language)
    //@ decreases claims.length - d
    if (claims[d]!.name === language) claimed = true;
  }
  return claimed;
}

/** The id of a backend before the one at `before` that claims `language`, or none when no backend before it does. */
export interface Claimant {
  found: boolean;
  id: string;
}

/** The first backend before the one at `before` in `backends` that claims `language`. */
export function firstClaimant(backends: BackendFacts[], before: number, language: string): Claimant {
  //@ requires before <= backends.length
  //@ ensures \result.found <==> exists(j: nat, j < before && exists(d: nat, d < backends[j].claims.length && backends[j].claims[d].name === language))
  //@ ensures \result.found ==> exists(j: nat, j < before && backends[j].id === \result.id && exists(d: nat, d < backends[j].claims.length && backends[j].claims[d].name === language))
  //@ type before nat
  //@ type j nat
  let found = false;
  let id = "";
  for (let j = 0; j < before; j++) {
    //@ invariant j <= before
    //@ invariant found <==> exists(m: nat, m < j && exists(d: nat, d < backends[m].claims.length && backends[m].claims[d].name === language))
    //@ invariant found ==> exists(m: nat, m < j && backends[m].id === id && exists(d: nat, d < backends[m].claims.length && backends[m].claims[d].name === language))
    //@ decreases before - j
    const backend = backends[j]!;
    if (!found && claimsLanguage(backend.claims, language)) {
      found = true;
      id = backend.id;
    }
  }
  return { found, id };
}

/**
 * What is wrong with the languages the backend at `at` in `backends` claims: a claim that is no language key, with the
 * key it normalizes to, and a language a backend before it already claims, with that backend's id.
 */
export function claimProblems(backends: BackendFacts[], at: number): string[] {
  //@ requires at < backends.length
  // The registry check passes a backend's claims only when each is a language key that no backend before it claims
  //@ ensures \result.length === 0 <==> forall(c: nat, c < backends[at].claims.length ==> backends[at].claims[c].normalizes && backends[at].claims[c].key === backends[at].claims[c].name && forall(j: nat, j < at ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[at].claims[c].name)))
  //@ type at nat
  //@ type c nat
  const backend = backends[at]!;
  const problems: string[] = [];
  for (let c = 0; c < backend.claims.length; c++) {
    //@ invariant c <= backend.claims.length
    //@ invariant problems.length === 0 <==> forall(m: nat, m < c ==> backend.claims[m].normalizes && backend.claims[m].key === backend.claims[m].name && forall(j: nat, j < at ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backend.claims[m].name)))
    //@ decreases backend.claims.length - c
    const claim = backend.claims[c]!;
    if (!(claim.normalizes && claim.key === claim.name)) {
      problems.push(backend.id + " claims " + claim.name + ", which is not a language key" + (claim.normalizes ? "; it normalizes to " + claim.key : ""));
    }
    const owner = firstClaimant(backends, at, claim.name);
    if (owner.found) problems.push(owner.id + " and " + backend.id + " both claim " + claim.name);
  }
  return problems;
}

/**
 * What is wrong with the backend at `at` in `backends`: an id a backend before it already uses, a place its layout names
 * that doesn't start with its root (or models/<id>/ for a model backend), and a language it claims that is no language
 * key or that a backend before it claims.
 */
export function backendProblems(backends: BackendFacts[], at: number, unitSource: string): string[] {
  //@ type at nat
  //@ requires at < backends.length
  //@ ensures \result.length === 0 <==> forall(j: nat, j < at ==> backends[j].id !== backends[at].id) && (backends[at].inPlace ==> backends[at].spec === unitSource && forall(p: nat, p < backends[at].places.length ==> beginsWith(backends[at].places[p], backends[at].root))) && (!backends[at].inPlace ==> backends[at].root === backends[at].modelRoot && beginsWith(backends[at].spec, backends[at].modelRoot + "/") && forall(p: nat, p < backends[at].places.length ==> beginsWith(backends[at].places[p], backends[at].modelRoot + "/"))) && forall(c: nat, c < backends[at].claims.length ==> backends[at].claims[c].normalizes && backends[at].claims[c].key === backends[at].claims[c].name && forall(j: nat, j < at ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[at].claims[c].name)))
  //@ ensures backends[at].inPlace ==> forall(p: nat, p < backends[at].places.length && !beginsWith(backends[at].places[p], backends[at].root) ==> exists(k: nat, k < \result.length && \result[k] === backends[at].id + " puts " + backends[at].places[p] + " outside the unit's own " + backends[at].root))
  //@ ensures !backends[at].inPlace ==> forall(p: nat, p < backends[at].places.length && !beginsWith(backends[at].places[p], backends[at].modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backends[at].id + " puts " + backends[at].places[p] + " outside " + backends[at].modelRoot))
  const backend = backends[at]!;
  const repeated = idUsedBefore(backends, at, backend.id) ? ["two backends use the id " + backend.id] : [];
  return repeated.concat(placeProblems(backend, unitSource)).concat(claimProblems(backends, at));
}

/**
 * What is wrong with a list of backends, each in turn: an id a backend before it already uses, a place its layout names
 * that doesn't start with its root (or models/<id>/ for a model backend), and a language it claims that is no language
 * key or that a backend before it claims.
 */
export function registryFaults(backends: BackendFacts[], unitSource: string): string[] {
  // The registry check passes only when ids are unique, each place a layout names starts with its root (models/<id>/ for a model backend), and each claimed language is a key no other backend claims
  //@ ensures \result.length === 0 <==> forall(i: nat, i < backends.length ==> forall(j: nat, j < i ==> backends[j].id !== backends[i].id) && (backends[i].inPlace ==> backends[i].spec === unitSource && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].root))) && (!backends[i].inPlace ==> backends[i].root === backends[i].modelRoot && beginsWith(backends[i].spec, backends[i].modelRoot + "/") && forall(p: nat, p < backends[i].places.length ==> beginsWith(backends[i].places[p], backends[i].modelRoot + "/"))) && forall(c: nat, c < backends[i].claims.length ==> backends[i].claims[c].normalizes && backends[i].claims[c].key === backends[i].claims[c].name && forall(j: nat, j < i ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[i].claims[c].name))))
  // The registry check reports each entry of an in-place backend's places list that doesn't start with its root, and each entry of a model backend's places list that doesn't start with models/<id>/
  //@ ensures forall(i: nat, i < backends.length && backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].root) ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside the unit's own " + backends[i].root)))
  //@ ensures forall(i: nat, i < backends.length && !backends[i].inPlace ==> forall(p: nat, p < backends[i].places.length && !beginsWith(backends[i].places[p], backends[i].modelRoot + "/") ==> exists(k: nat, k < \result.length && \result[k] === backends[i].id + " puts " + backends[i].places[p] + " outside " + backends[i].modelRoot)))
  //@ type i nat
  let problems: string[] = [];
  for (let i = 0; i < backends.length; i++) {
    //@ invariant i <= backends.length
    //@ invariant problems.length === 0 <==> forall(m: nat, m < i ==> forall(j: nat, j < m ==> backends[j].id !== backends[m].id) && (backends[m].inPlace ==> backends[m].spec === unitSource && forall(p: nat, p < backends[m].places.length ==> beginsWith(backends[m].places[p], backends[m].root))) && (!backends[m].inPlace ==> backends[m].root === backends[m].modelRoot && beginsWith(backends[m].spec, backends[m].modelRoot + "/") && forall(p: nat, p < backends[m].places.length ==> beginsWith(backends[m].places[p], backends[m].modelRoot + "/"))) && forall(c: nat, c < backends[m].claims.length ==> backends[m].claims[c].normalizes && backends[m].claims[c].key === backends[m].claims[c].name && forall(j: nat, j < m ==> forall(d: nat, d < backends[j].claims.length ==> backends[j].claims[d].name !== backends[m].claims[c].name))))
    //@ invariant forall(m: nat, m < i && backends[m].inPlace ==> forall(p: nat, p < backends[m].places.length && !beginsWith(backends[m].places[p], backends[m].root) ==> exists(k: nat, k < problems.length && problems[k] === backends[m].id + " puts " + backends[m].places[p] + " outside the unit's own " + backends[m].root)))
    //@ invariant forall(m: nat, m < i && !backends[m].inPlace ==> forall(p: nat, p < backends[m].places.length && !beginsWith(backends[m].places[p], backends[m].modelRoot + "/") ==> exists(k: nat, k < problems.length && problems[k] === backends[m].id + " puts " + backends[m].places[p] + " outside " + backends[m].modelRoot)))
    //@ decreases backends.length - i
    problems = problems.concat(backendProblems(backends, i, unitSource));
  }
  return problems;
}

/** Whether a folder under src/backends/ holds a backend: a folder whose name doesn't end in `kitSuffix`, which marks code backends share. */
export function isBackendFolder(name: string, isDirectory: boolean, kitSuffix: string): boolean {
  //@ ensures \result <==> isDirectory && !(name.length >= kitSuffix.length && name.slice(name.length - kitSuffix.length, name.length) === kitSuffix)
  return isDirectory && !(name.length >= kitSuffix.length && name.slice(name.length - kitSuffix.length, name.length) === kitSuffix);
}

/** Whether one of `folders` has the name `name`. */
export function hasFolder(folders: FolderFacts[], name: string): boolean {
  //@ ensures \result <==> exists(f: nat, f < folders.length && folders[f].name === name)
  //@ type f nat
  let has = false;
  for (let f = 0; f < folders.length; f++) {
    //@ invariant f <= folders.length
    //@ invariant has <==> exists(m: nat, m < f && folders[m].name === name)
    //@ decreases folders.length - f
    if (folders[f]!.name === name) has = true;
  }
  return has;
}

/**
 * What is wrong between the backend folders and the registry, whose backends' ids are `registered`: a folder with no
 * index.ts, an index.ts that doesn't export a backend under the folder's export name, a backend whose id isn't the
 * folder's name, a backend the registry doesn't list, and a registered backend with no folder of its own.
 */
export function folderProblems(folders: FolderFacts[], registered: string[]): string[] {
  // The registry check passes only when each backend folder exports, under its camelCase name, a listed backend whose id is the folder's name, and each registered backend has a folder
  //@ ensures \result.length === 0 <==> forall(f: nat, f < folders.length ==> folders[f].hasIndex && folders[f].exportsBackend && folders[f].exportedId === folders[f].name && folders[f].listed) && forall(r: nat, r < registered.length ==> exists(f: nat, f < folders.length && folders[f].name === registered[r]))
  //@ type f nat
  //@ type r nat
  const problems: string[] = [];
  for (let f = 0; f < folders.length; f++) {
    //@ invariant f <= folders.length
    //@ invariant problems.length === 0 <==> forall(m: nat, m < f ==> folders[m].hasIndex && folders[m].exportsBackend && folders[m].exportedId === folders[m].name && folders[m].listed)
    //@ decreases folders.length - f
    const folder = folders[f]!;
    if (!folder.hasIndex) {
      problems.push(folder.name + "/ has no index.ts");
    } else if (!folder.exportsBackend) {
      problems.push(folder.name + "/index.ts doesn't export a ProofBackend named " + folder.exportName);
    } else {
      if (folder.exportedId !== folder.name) problems.push(folder.name + "/index.ts exports " + folder.exportName + " with the id " + folder.exportedId + ", not " + folder.name);
      if (!folder.listed) problems.push("the registry doesn't list " + folder.exportName + " from " + folder.name + "/index.ts");
    }
  }
  for (let r = 0; r < registered.length; r++) {
    //@ invariant r <= registered.length
    //@ invariant problems.length === 0 <==> forall(m: nat, m < folders.length ==> folders[m].hasIndex && folders[m].exportsBackend && folders[m].exportedId === folders[m].name && folders[m].listed) && forall(m: nat, m < r ==> exists(g: nat, g < folders.length && folders[g].name === registered[m]))
    //@ decreases registered.length - r
    const id = registered[r]!;
    if (!hasFolder(folders, id)) problems.push("the registry lists " + id + ", which has no folder of its own");
  }
  return problems;
}

/** What the check reports for each of `skills` whose SKILL.md doesn't exist, in order. */
export function skillProblems(skills: SkillFacts[]): string[] {
  // The registry check reports every skill a backend names whose SKILL.md doesn't exist, and nothing for a skill whose file exists
  //@ ensures \result.length === 0 <==> forall(s: nat, s < skills.length ==> skills[s].present)
  //@ ensures forall(s: nat, s < skills.length && !skills[s].present ==> exists(k: nat, k < \result.length && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
  //@ ensures forall(k: nat, k < \result.length ==> exists(s: nat, s < skills.length && !skills[s].present && \result[k] === skills[s].backend + " names the skill " + skills[s].skill + ", and " + skills[s].skill + "/SKILL.md doesn't exist"))
  //@ type s nat
  const problems: string[] = [];
  for (let s = 0; s < skills.length; s++) {
    //@ invariant s <= skills.length
    //@ invariant problems.length === 0 <==> forall(m: nat, m < s ==> skills[m].present)
    //@ invariant forall(m: nat, m < s && !skills[m].present ==> exists(k: nat, k < problems.length && problems[k] === skills[m].backend + " names the skill " + skills[m].skill + ", and " + skills[m].skill + "/SKILL.md doesn't exist"))
    //@ invariant forall(k: nat, k < problems.length ==> exists(m: nat, m < s && !skills[m].present && problems[k] === skills[m].backend + " names the skill " + skills[m].skill + ", and " + skills[m].skill + "/SKILL.md doesn't exist"))
    //@ decreases skills.length - s
    const skill = skills[s]!;
    if (!skill.present) problems.push(skill.backend + " names the skill " + skill.skill + ", and " + skill.skill + "/SKILL.md doesn't exist");
  }
  return problems;
}

/** The subject `word` names when it is one of `subjects`, or none (empty). */
export function subjectNamed(word: string, subjects: string[]): string {
  // The subject rule returns the word when the given subjects list contains it, and empty otherwise
  //@ ensures subjects.includes(word) ==> \result === word
  //@ ensures !subjects.includes(word) ==> \result === ""
  return subjects.includes(word) ? word : "";
}
