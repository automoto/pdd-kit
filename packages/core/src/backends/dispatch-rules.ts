/**
 * What `pdd-kit tool` does with a call before it reads a tool's options: which command it names, when it prints help,
 * which backend's tool it runs, and which plans `pdd-kit tool plan check` checks. tool-cli.ts prints the messages and
 * runs what these rules choose. The rules compare whole words and test a word's first unit against `-`, so the proof,
 * which reads a string as Unicode characters, and Node, which reads UTF-16 code units, agree on every word a shell can
 * hand them: dispatch-rules-domain.test.ts holds them to that on a lone surrogate, an astral character and the empty
 * word.
 */

/**
 * What `pdd-kit tool` does with a call: print its overview, answer the env, plan and backend commands, refuse an option
 * or a backend it doesn't know, list a backend's tools, or print the help of a backend's tool, refuse it, or run it.
 */
export type ToolStep =
  | "overview"
  | "env"
  | "plan-help"
  | "plan-unknown"
  | "plan-check"
  | "which-help"
  | "which"
  | "no-option"
  | "unknown-backend"
  | "backend-tools"
  | "knowledge-help"
  | "knowledge"
  | "unknown-tool"
  | "tool-help"
  | "tool";

/**
 * The step for `pdd-kit tool <backend> <name> <args…>`. `hasBackend` and `hasName` say whether the call has those words,
 * `backendIds` are the known backends and `toolNames` the tools of the backend `backendId` names (none when it names
 * none). Every backend also has the knowledge tool, and env, plan and backend are commands, not backends.
 */
export function toolStep(
  hasBackend: boolean,
  backendId: string,
  hasName: boolean,
  name: string,
  args: string[],
  backendIds: string[],
  toolNames: string[],
): ToolStep {
  // The tool command runs a backend's tool only when it knows the backend and the tool by name and no word after them asks for help
  //@ ensures \result === "tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "knowledge" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && !("-h" in args) && !("--help" in args))
  // The tool command hands every word after env to env, which reads its own options and help
  //@ ensures \result === "env" <==> (hasBackend && backendId === "env")
  // The tool command refuses a backend or a tool it doesn't know, whatever words follow it, and runs nothing
  //@ ensures \result === "no-option" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && !(backendId in backendIds) && backendId.slice(0, 1) === "-")
  //@ ensures \result === "unknown-backend" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && !(backendId in backendIds) && backendId.slice(0, 1) !== "-")
  //@ ensures \result === "unknown-tool" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && !(name in toolNames))
  // The tool command prints help and runs nothing when a call names nothing, only plan or a known backend, -h or --help as its backend or a known backend's tool, or either after a command or a known tool
  //@ ensures \result === "overview" <==> (!hasBackend || backendId === "-h" || backendId === "--help")
  //@ ensures \result === "which-help" <==> (hasBackend && backendId === "backend" && ((hasName && (name === "-h" || name === "--help")) || "-h" in args || "--help" in args))
  //@ ensures \result === "backend-tools" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && (!hasName || name === "-h" || name === "--help"))
  //@ ensures \result === "knowledge-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name === "knowledge" && ("-h" in args || "--help" in args))
  //@ ensures \result === "tool-help" <==> (hasBackend && backendId !== "env" && backendId !== "plan" && backendId !== "backend" && backendId !== "-h" && backendId !== "--help" && backendId in backendIds && hasName && name !== "-h" && name !== "--help" && name !== "knowledge" && name in toolNames && ("-h" in args || "--help" in args))
  //@ ensures \result === "plan-help" <==> (hasBackend && backendId === "plan" && (!hasName || name === "-h" || name === "--help" || "-h" in args || "--help" in args))
  // The tool command hands a plan check's words to the plan check and the backend command's to the backend rule, and refuses any other plan command
  //@ ensures \result === "plan-unknown" <==> (hasBackend && backendId === "plan" && hasName && name !== "-h" && name !== "--help" && name !== "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "plan-check" <==> (hasBackend && backendId === "plan" && hasName && name === "check" && !("-h" in args) && !("--help" in args))
  //@ ensures \result === "which" <==> (hasBackend && backendId === "backend" && !(hasName && (name === "-h" || name === "--help")) && !("-h" in args) && !("--help" in args))
  const nameAsksForHelp = hasName && (name === "-h" || name === "--help");
  const argsAskForHelp = args.includes("-h") || args.includes("--help");
  if (hasBackend && backendId === "env") return "env";
  if (hasBackend && backendId === "plan") {
    if (!hasName || nameAsksForHelp || argsAskForHelp) return "plan-help";
    if (name !== "check") return "plan-unknown";
    return "plan-check";
  }
  if (hasBackend && backendId === "backend") {
    if (nameAsksForHelp || argsAskForHelp) return "which-help";
    return "which";
  }
  if (!hasBackend || backendId === "-h" || backendId === "--help") return "overview";
  if (!backendIds.includes(backendId)) {
    if (backendId.slice(0, 1) === "-") return "no-option";
    return "unknown-backend";
  }
  if (!hasName || name === "-h" || name === "--help") return "backend-tools";
  if (name === "knowledge") {
    if (argsAskForHelp) return "knowledge-help";
    return "knowledge";
  }
  if (!toolNames.includes(name)) return "unknown-tool";
  if (argsAskForHelp) return "tool-help";
  return "tool";
}

/** The plans a `pdd-kit tool plan check` call names, and the folder its `--repo` names, once its options are read. */
export interface PlanCall {
  /** Whether the call names a plan, and no plan or folder it names starts with `--`. */
  ok: boolean;
  files: string[];
  /** Whether a word follows the call's first `--repo`, and `repo` is that word ("" when none does). */
  hasRepo: boolean;
  repo: string;
}

/**
 * The plans and the folder in `words`, a plan check's words as its option reader gives them back: the word after the
 * first `--repo` is the folder, and every other word but that `--repo` is a plan.
 */
export function planCall(words: string[]): PlanCall {
  // The plan check checks only the plans a call names, in the folder --repo names when it names one, and refuses a call that names no plan or whose plan or folder starts with --
  //@ ensures !("--repo" in words) ==> \result.files === words && !\result.hasRepo
  //@ ensures forall(p: nat, p < words.length && words[p] === "--repo" && forall(k: nat, k < p ==> words[k] !== "--repo") ==> \result.files === words.slice(0, p).concat(words.slice(p + 2)) && (\result.hasRepo <==> p + 1 < words.length) && (\result.hasRepo ==> \result.repo === words[p + 1]))
  //@ ensures !\result.hasRepo ==> \result.repo === ""
  //@ ensures \result.ok <==> (\result.files.length > 0 && forall(k: nat, k < \result.files.length ==> \result.files[k].slice(0, 2) !== "--") && (("--repo" in words) ==> (\result.hasRepo && \result.repo.slice(0, 2) !== "--")))
  //@ type at nat
  //@ type i nat
  let found = false;
  let at = 0;
  let i = 0;
  while (i < words.length) {
    //@ invariant i <= words.length
    //@ invariant found ==> at < i && words[at] === "--repo" && forall(k: nat, k < at ==> words[k] !== "--repo")
    //@ invariant !found ==> forall(k: nat, k < i ==> words[k] !== "--repo")
    //@ decreases words.length - i
    if (!found && words[i] === "--repo") {
      found = true;
      at = i;
    }
    i = i + 1;
  }
  const hasRepo = found && at + 1 < words.length;
  const repo = found && at + 1 < words.length ? words[at + 1]! : "";
  const files = found ? words.slice(0, at).concat(words.slice(at + 2)) : words;
  const ok = files.length > 0 && files.every(file => file.slice(0, 2) !== "--") && (!found || (hasRepo && repo.slice(0, 2) !== "--"));
  return { ok: ok, files: files, hasRepo: hasRepo, repo: repo };
}
