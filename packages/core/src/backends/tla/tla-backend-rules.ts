/**
 * The decisions the TLA+ backend makes, kept apart from the files it reads and the programs it runs so that they are
 * proved with LemmaScript: which folders' configurations a unit's TLC check runs, and how the tlc and cfg tools read
 * their arguments. The pure functions below are the specification.
 *
 * The rules decide from what they are given: index.ts and tools.ts resolve paths, read and write files, and run TLC, and
 * act on each answer only as the rule says. Arguments and paths are compared as text: the proof counts Unicode characters
 * where Node counts UTF-16 code units. The two agree on every answer here, since each test compares with ASCII text: an
 * argument's end with `.tla`, its start with `--`, a path's start with a root and a slash, and the text before a path's
 * next slash. A text with an unpaired surrogate has no value in the proof, and is checked in Node only, by
 * `test/tla-backend-rules-domain.test.ts`.
 */

/** An option's value, and whether the arguments give one: `value` is empty when `given` is false. */
export type OptionValue = { given: boolean; value: string };

/** Whether `arg` names a TLA+ module: it ends in `.tla`. */
//@ pure
export function isTlaName(arg: string): boolean {
  // Note: the rule itself, which the spec rule's and the configuration rule's contracts name.
  //@ ensures \result <==> (arg.length >= 4 && arg.slice(arg.length - 4, arg.length) === ".tla")
  return arg.length >= 4 && arg.slice(arg.length - 4, arg.length) === ".tla";
}

/** Whether `arg` is an option: it starts with `--`. */
//@ pure
export function isOptionWord(arg: string): boolean {
  // Note: the rule itself, which the model rule's contract names.
  //@ ensures \result <==> arg.slice(0, 2) === "--"
  return arg.slice(0, 2) === "--";
}

/** Whether the argument at `k` of `args` is the option `name`, or the value right after one. */
//@ pure
export function isOptionOrValue(args: string[], name: string, k: number): boolean {
  //@ type k nat
  // Note: the rule itself, which the spec rule's and the options rule's contracts name.
  //@ requires k < args.length
  //@ ensures \result <==> (args[k] === name || (k > 0 && args[k - 1] === name))
  return args[k] === name || (k > 0 && args[k - 1] === name);
}

/** The arguments from index `i` that TLC gets: each but the option `name`, the value after one, and the spec, in order. */
//@ pure
export function optionsFrom(args: string[], name: string, spec: string, i: number): string[] {
  //@ type i nat
  //@ decreases args.length - i
  if (i >= args.length) return [];
  if (!isOptionOrValue(args, name, i) && args[i] !== spec) return [args[i]!].concat(optionsFrom(args, name, spec, i + 1));
  return optionsFrom(args, name, spec, i + 1);
}

/**
 * The folder right below `root` that `path` names: `root`, a slash and `path`'s first slash-delimited name after
 * `root` and a slash, or empty when `path` doesn't start with `root` and a slash or has no slash after that name. It
 * reads the text alone: it doesn't check that the folder exists, or that it holds a file at `path`. A path is written
 * with slashes; the caller turns a Windows path's backslashes into slashes first.
 */
//@ pure
export function configFolder(path: string, root: string): string {
  // Note: a call is the function itself, which the configuration rule's loop relies on.
  //@ ensures \result === configFolder(path, root)
  // Note: the rule itself, which the configuration rule's contract names.
  //@ ensures path.slice(0, root.length + 1) === root + "/" && path.slice(root.length + 1, path.length).indexOf("/") >= 0 ==> \result === root + "/" + path.slice(root.length + 1, path.length).slice(0, path.slice(root.length + 1, path.length).indexOf("/"))
  //@ ensures !(path.slice(0, root.length + 1) === root + "/" && path.slice(root.length + 1, path.length).indexOf("/") >= 0) ==> \result === ""
  const head = root + "/";
  if (path.slice(0, head.length) !== head) return "";
  const rest = path.slice(head.length, path.length);
  const slash = rest.indexOf("/");
  if (slash < 0) return "";
  return head + rest.slice(0, slash);
}

/**
 * The folders `acc` grows to from the path at `k` on: for each path, in order, its folder under `root` and then its
 * folder under `legacyRoot`, each added when it isn't empty and `acc` doesn't hold it yet.
 */
//@ pure
export function foldersFrom(paths: string[], root: string, legacyRoot: string, k: number, acc: string[]): string[] {
  //@ type k nat
  //@ decreases paths.length - k
  if (k >= paths.length) return acc;
  const inRoot = configFolder(paths[k]!, root);
  const withRoot = inRoot !== "" && !acc.includes(inRoot) ? acc.concat([inRoot]) : acc;
  const inLegacy = configFolder(paths[k]!, legacyRoot);
  const withLegacy = inLegacy !== "" && !withRoot.includes(inLegacy) ? withRoot.concat([inLegacy]) : withRoot;
  return foldersFrom(paths, root, legacyRoot, k + 1, withLegacy);
}

/**
 * The folders whose configurations a unit's TLC check runs: each folder right below `root` or `legacyRoot` that one of
 * the unit's `paths` names, each once, in the order the paths first name them, a path's `root` folder before its
 * `legacyRoot` one; when no path names one, the unit's own folders, `unitFolder` and `legacyFolder`. A set keeps the
 * check of whether a folder is in the list to one lookup.
 */
export function configFolders(paths: string[], root: string, legacyRoot: string, unitFolder: string, legacyFolder: string): string[] {
  //@ type k nat
  // The TLC check runs the configurations of each folder right below models/tla or verified/tla that a unit's file path names, once each in the paths' order, and of the unit's own folders when none does
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result === foldersFrom(paths, root, legacyRoot, 0, [])
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(f: string, (f in \result) <==> exists(k: nat, k < paths.length && f !== "" && (f === configFolder(paths[k], root) || f === configFolder(paths[k], legacyRoot))))
  //@ ensures exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> forall(i: nat, forall(j: nat, i < j && j < \result.length ==> \result[i] !== \result[j]))
  //@ ensures !exists(k: nat, k < paths.length && (configFolder(paths[k], root) !== "" || configFolder(paths[k], legacyRoot) !== "")) ==> \result.length === 2 && \result[0] === unitFolder && \result[1] === legacyFolder
  const folders: string[] = [];
  const seen = new Set<string>();
  let k = 0;
  while (k < paths.length) {
    //@ invariant k <= paths.length
    //@ invariant forall(f: string, seen.has(f) <==> (f in folders))
    //@ invariant foldersFrom(paths, root, legacyRoot, k, folders) === foldersFrom(paths, root, legacyRoot, 0, [])
    //@ invariant forall(f: string, (f in folders) <==> exists(m: nat, m < k && f !== "" && (f === configFolder(paths[m], root) || f === configFolder(paths[m], legacyRoot))))
    //@ invariant forall(i: nat, forall(j: nat, i < j && j < folders.length ==> folders[i] !== folders[j]))
    //@ decreases paths.length - k
    const inRoot = configFolder(paths[k]!, root);
    if (inRoot !== "" && !seen.has(inRoot)) {
      seen.add(inRoot);
      folders.push(inRoot);
    }
    const inLegacy = configFolder(paths[k]!, legacyRoot);
    if (inLegacy !== "" && !seen.has(inLegacy)) {
      seen.add(inLegacy);
      folders.push(inLegacy);
    }
    k = k + 1;
  }
  if (folders.length === 0) return [unitFolder, legacyFolder];
  return folders;
}

/** The value of the option `name` in `args`: the argument right after its first occurrence. */
export function optionValue(args: string[], name: string): OptionValue {
  //@ type k nat
  // A TLA+ tool's option takes the argument right after its first occurrence, and has no value when that occurrence comes last or there is none
  //@ ensures \result.given <==> exists(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name))
  //@ ensures forall(k: nat, k + 1 < args.length && args[k] === name && forall(j: nat, j < k ==> args[j] !== name) ==> \result.value === args[k + 1])
  //@ ensures !\result.given ==> \result.value === ""
  let k = 0;
  while (k < args.length && args[k] !== name) {
    //@ invariant k <= args.length
    //@ invariant forall(j: nat, j < k ==> args[j] !== name)
    //@ decreases args.length - k
    k = k + 1;
  }
  if (k + 1 < args.length) return { given: true, value: args[k + 1]! };
  return { given: false, value: "" };
}

/** Where the spec the tlc tool checks is in `args`, its option being `name`: an index, or -1 when there is none. */
export function specIndex(args: string[], name: string): number {
  //@ type k nat
  // The TLC tool checks the first argument ending in .tla that is neither --config nor the value after one
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> isTlaName(args[\result]) && args[\result] !== name && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> !(isTlaName(args[j]) && !isOptionOrValue(args, name, j)))
  let k = 0;
  // Note: the condition is isTlaName and isOptionOrValue written out, since lsc calls no function in a loop condition.
  while (k < args.length && !(args[k]!.length >= 4 && args[k]!.slice(args[k]!.length - 4, args[k]!.length) === ".tla" && !(args[k] === name || (k > 0 && args[k - 1] === name)))) {
    //@ invariant k <= args.length
    //@ invariant forall(j: nat, j < k ==> !(isTlaName(args[j]) && !isOptionOrValue(args, name, j)))
    //@ decreases args.length - k
    k = k + 1;
  }
  if (k < args.length) return k;
  return 0 - 1;
}

/** The arguments the tlc tool hands TLC: every argument but the option `name`, the value after one, and the spec. */
export function tlcOptions(args: string[], name: string, spec: string): string[] {
  //@ type k nat
  // The TLC tool hands TLC every other argument, in order, all but --config, the value after one, and the spec
  //@ ensures \result === optionsFrom(args, name, spec, 0)
  const kept: string[] = [];
  let k = 0;
  while (k < args.length) {
    //@ invariant k <= args.length
    //@ invariant kept.concat(optionsFrom(args, name, spec, k)) === optionsFrom(args, name, spec, 0)
    //@ decreases args.length - k
    if (!isOptionOrValue(args, name, k) && args[k] !== spec) kept.push(args[k]!);
    k = k + 1;
  }
  return kept;
}

/** The configuration the tlc tool reads beside the spec at `specPath` when no --config names one. */
export function configFileOf(specPath: string): string {
  // The TLC tool reads the configuration beside the spec when --config names none, the spec's path with .cfg in place of its .tla
  //@ ensures isTlaName(specPath) ==> \result === specPath.slice(0, specPath.length - 4) + ".cfg"
  //@ ensures !isTlaName(specPath) ==> \result === specPath
  if (isTlaName(specPath)) return specPath.slice(0, specPath.length - 4) + ".cfg";
  return specPath;
}

/** Where the model the cfg tool reads is in `args`, its output option being `name`: an index, or -1 when there is none. */
export function modelIndex(args: string[], name: string): number {
  //@ type k nat
  // The cfg tool reads the model from the first argument that is not an option and not the value after --out
  //@ ensures \result >= 0 - 1 && \result < args.length
  //@ ensures \result >= 0 ==> !isOptionWord(args[\result]) && !(\result > 0 && args[\result - 1] === name)
  //@ ensures forall(j: nat, j < args.length && (\result < 0 || j < \result) ==> isOptionWord(args[j]) || (j > 0 && args[j - 1] === name))
  let k = 0;
  // Note: the condition is isOptionWord written out, since lsc calls no function in a loop condition.
  while (k < args.length && (args[k]!.slice(0, 2) === "--" || (k > 0 && args[k - 1] === name))) {
    //@ invariant k <= args.length
    //@ invariant forall(j: nat, j < k ==> isOptionWord(args[j]) || (j > 0 && args[j - 1] === name))
    //@ decreases args.length - k
    k = k + 1;
  }
  if (k < args.length) return k;
  return 0 - 1;
}

// The SPOTs sit here, beside the pure functions the rules' contracts name; tla-backend-rules.test.ts runs each one, and
// its refuted SPOTs claim wrong answers from these SPOTs' contracts.

// pdd_spot: a unit's files name the folders whose configurations TLC checks, one in each place.
//@ ensures "models/tla/Handshake" in \result
//@ ensures "verified/tla/Old" in \result
//@ ensures !("models/tla" in \result)
//@ ensures !("models/tla/Handshake/MCHandshake.cfg" in \result)
export function spotFoldersOfUnitFiles(): string[] {
  const paths = ["models/tla/Handshake/Handshake.tla", "models/tla/Handshake/MCHandshake.cfg", "verified/tla/Old/Old.tla", "README.md"];
  let folders = configFolders(paths, "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit");
  return folders;
}

// pdd_spot: folders come once each, in the order the paths first name them, a path's models/tla folder before its verified/tla one.
//@ ensures \result.length === 3
//@ ensures \result[0] === "verified/tla/Old"
//@ ensures \result[1] === "models/tla/B"
//@ ensures \result[2] === "models/tla/A"
export function spotFoldersInOrder(): string[] {
  const paths = ["verified/tla/Old/Old.tla", "models/tla/B/B.tla", "verified/tla/Old/MC.cfg", "models/tla/A/A.tla", "models/tla/B/MC.cfg"];
  let folders = configFolders(paths, "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit");
  return folders;
}

// pdd_spot: a unit with no file in a folder under either place checks its own two folders.
//@ ensures \result.length === 2
//@ ensures \result[0] === "models/tla/Unit"
//@ ensures \result[1] === "verified/tla/Unit"
export function spotOwnFolders(): string[] {
  const paths = ["models/tla/Spec.tla", "specs/Unit/Unit.tla", "models/tlax/Unit/Unit.tla"];
  let folders = configFolders(paths, "models/tla", "verified/tla", "models/tla/Unit", "verified/tla/Unit");
  return folders;
}

// pdd_spot: --config's value is the argument after it.
//@ ensures \result.given
//@ ensures \result.value === "MC.cfg"
export function spotConfigValue(): OptionValue {
  const args = ["Spec.tla", "--config", "MC.cfg", "-workers", "4"];
  let value = optionValue(args, "--config");
  return value;
}

// pdd_spot: the first --config gives the value, whatever comes later.
//@ ensures \result.given
//@ ensures \result.value === "a.cfg"
export function spotFirstConfig(): OptionValue {
  const args = ["--config", "a.cfg", "--config", "b.cfg"];
  let value = optionValue(args, "--config");
  return value;
}

// pdd_spot: a --config that comes last gives no value.
//@ ensures !\result.given
//@ ensures \result.value === ""
export function spotConfigLast(): OptionValue {
  const args = ["Spec.tla", "--config"];
  let value = optionValue(args, "--config");
  return value;
}

// pdd_spot: the spec is the first .tla argument that isn't --config's value.
//@ ensures \result === 2
export function spotSpecAfterConfig(): number {
  const args = ["--config", "Model.tla", "Spec.tla", "Other.tla"];
  let at = specIndex(args, "--config");
  return at;
}

// pdd_spot: arguments with no .tla name no spec.
//@ ensures \result === 0 - 1
export function spotNoSpec(): number {
  const args = ["-workers", "4", "Spec.tlax", ".tl"];
  let at = specIndex(args, "--config");
  return at;
}

// pdd_spot: TLC gets the other arguments, in order, without --config, its value or the spec.
//@ ensures \result.length === 3
//@ ensures \result[0] === "-workers"
//@ ensures \result[1] === "4"
//@ ensures \result[2] === "-deadlock"
export function spotOptionsKept(): string[] {
  const args = ["-workers", "4", "--config", "MC.cfg", "Spec.tla", "-deadlock"];
  let options = tlcOptions(args, "--config", "Spec.tla");
  return options;
}

// pdd_spot: every argument the same as the spec is left out, not only the first.
//@ ensures \result.length === 1
//@ ensures \result[0] === "-deadlock"
export function spotSpecRepeated(): string[] {
  const args = ["Spec.tla", "-deadlock", "Spec.tla"];
  let options = tlcOptions(args, "--config", "Spec.tla");
  return options;
}

// pdd_spot: the configuration beside a spec has its name with .cfg for .tla.
//@ ensures \result === "/w/models/tla/A/MCA.cfg"
export function spotConfigBeside(): string {
  let path = configFileOf("/w/models/tla/A/MCA.tla");
  return path;
}

// pdd_spot: a path that doesn't end in .tla is kept as it is.
//@ ensures \result === "/w/MCA.tla.bak"
export function spotOtherPathKept(): string {
  let path = configFileOf("/w/MCA.tla.bak");
  return path;
}

// pdd_spot: the model is the first argument that is neither an option nor --out's value.
//@ ensures \result === 2
export function spotModelAfterOut(): number {
  const args = ["--out", "MC.cfg", "model.json", "other.json"];
  let at = modelIndex(args, "--out");
  return at;
}

// pdd_spot: options and --out's value name no model.
//@ ensures \result === 0 - 1
export function spotNoModel(): number {
  const args = ["--verbose", "--out", "model.json"];
  let at = modelIndex(args, "--out");
  return at;
}
