/**
 * Default parameters. TypeScript evaluates `n = a.push(9)` whenever a caller leaves `n` out, so the default is code
 * that runs, with whatever effects it has. `lsc` reads the default into its report (`tsParams[].defaults`) and drops it
 * from the Lean: in LemmaScript, tools/src/extract.ts keeps the default only in `tsParams`, "for
 * TS-targeting consumers", and the `params` the Lean is generated from carry each
 * name and type and no default, so the generated method has `n` as an ordinary parameter, and a proof about it says
 * nothing about the default's evaluation. A literal default is harmless, since the theorem is about every value of the parameter, the
 * default included. Any other default (a call, an operator, a name, an object) keeps the unit off LemmaScript. The
 * text compared is the one `lsc extract` reports, which is the TypeScript compiler's own text for the initializer.
 */
import type { LscReport } from "./lsc.ts";

/** The default values that are one token: a number, a bigint, a string with no `${}`, `true`, `false`, `null` and `undefined`. */
const literalDefault = [
  /^[-+]?(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d+)?)n?$/,
  /^(?:true|false|null|undefined)$/,
  /^"(?:[^"\\\n]|\\.)*"$/,
  /^'(?:[^'\\\n]|\\.)*'$/,
  /^`(?:[^`\\$]|\\[\s\S]|\$(?!\{))*`$/,
];

/** One line for each parameter, of each function `lsc` reports, whose default isn't a primitive literal. */
export function defaultProblems(report: LscReport): { line: number; detail: string }[] {
  return report.functions.flatMap(entry => (entry.tsParams ?? []).flatMap(param => Object.entries(param.defaults ?? {})
    .filter(([, text]) => !literalDefault.some(literal => literal.test(text.trim())))
    .map(([name, text]) => ({
      line: entry.line,
      detail: `${entry.name}'s parameter ${name} defaults to \`${text}\`. TypeScript evaluates that whenever the caller leaves ${name} out, with whatever it does to the arguments and the state around it, and lsc drops it: the generated method takes ${name} as an ordinary parameter, so a proof says nothing about the default. Compute the value in the body.`,
    }))));
}
