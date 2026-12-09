import { nativeAxioms, runLeanAudit, standardAxioms } from "./audit.ts";

/**
 * Lean's own account of what the built modules of the Lake project at `dir` depend on, as lines to read: the audit
 * program loads the compiled modules as data, without running any project command, replays every constant through the
 * kernel, and lists each constant's axioms (`collectAxioms`, `sorryAx` included). Build the project first. This prints
 * what it finds and decides nothing: a `sorry`, a declared axiom, an `opaque`, an `@[extern]`, an `@[implemented_by]`
 * or a `native_decide` is a thing to read about, and the reader says what it means for the claim. With `list`, every
 * other declared constant is listed too, which shows a declaration a macro wrote that no source line spells.
 */
export async function describeAxioms(dir: string, modules: readonly string[], signal: AbortSignal, options: { allPackages?: boolean; list?: boolean; lake?: string } = {}): Promise<string[]> {
  const audit = await runLeanAudit(dir, { signal, modules, allPackages: options.allPackages, lake: options.lake });
  const lines = [`$ ${audit.command}`, `exit ${audit.exit_code ?? "none"}${audit.timed_out ? ", timed out" : ""}`];
  for (const problem of audit.problems) lines.push(`PROBLEM ${problem}`);
  if (audit.problems.length) lines.push("The audit's output can't be read whole, so what follows may be partial.");
  lines.push(`${audit.constants.length} constant(s) in ${audit.modules.join(", ") || "no module"}`);
  let standard = 0;
  for (const constant of [...audit.constants].sort((left, right) => left.module.localeCompare(right.module) || left.user_name.localeCompare(right.user_name))) {
    const marks: string[] = [];
    if (constant.axioms.includes("sorryAx")) marks.push("SORRY: it depends on sorryAx");
    const isNative = (axiom: string) => nativeAxioms.includes(axiom) || axiom.includes("native_decide");
    const native = constant.axioms.filter(isNative);
    if (native.length) marks.push(`native_decide trusts the compiler: ${native.join(", ")}`);
    const other = constant.axioms.filter(axiom => axiom !== "sorryAx" && !standardAxioms.includes(axiom) && !isNative(axiom));
    if (other.length) marks.push(`non-standard axiom(s): ${other.join(", ")}`);
    if (constant.kind === "axiom" && constant.declared) marks.push("declares an axiom");
    if (constant.kind === "opaque" && constant.declared) marks.push("opaque: its value is hidden from proofs");
    if (constant.extern) marks.push("@[extern]: compiled code runs foreign code in its place");
    if (constant.implemented_by !== null) marks.push(`@[implemented_by ${constant.implemented_by}]`);
    if (marks.length) lines.push(`${constant.module} ${constant.kind} ${constant.user_name}: ${marks.join("; ")}`);
    else {
      if (constant.kind === "theorem") standard++;
      if (options.list && constant.declared) lines.push(`${constant.module} ${constant.kind} ${constant.user_name}`);
    }
  }
  lines.push(`${standard} theorem(s) depend on no axiom beyond ${standardAxioms.join(", ")}.`);
  return lines;
}
