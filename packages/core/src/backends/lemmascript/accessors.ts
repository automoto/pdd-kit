/**
 * Accessors, proxies and property definitions, which `lsc` 0.6.6's Lean doesn't model, and the check that keeps them
 * out of a unit.
 *
 * lsc models every object as plain data: a property read is a field read, the same value every time, and a write is a
 * field update. A getter or setter runs code on each read or write, a `Proxy` traps them all, and
 * `Object.defineProperty`, `Reflect` and `__defineGetter__` install either on any object. lsc accepts an object literal
 * or a class that defines a getter or setter without a word and drops it (`{ get n() { … } }` becomes `{ }`), so a
 * proof about reading the property holds while the TypeScript the unit runs reads something else. It refuses the
 * property-definition calls only where it translates them, not at module scope, in a test callback or behind another
 * name or a key computed at run time. So accessors.mjs doesn't list the ways to define a property: it refuses, anywhere
 * in the unit's files, every construct that could define or redefine one but a short list of forms it admits.
 *
 * A getter or proxy a caller outside the unit hands in is out of reach: LemmaScript proofs assume the values a unit
 * reads from its callers are plain data, and `report` says so.
 */
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";

import { shownPath } from "../../workflows/lib/repository-paths.ts";
import { accessorProblems, type AccessorProblem, type MathLoss } from "./accessors.mjs";
import { lscHome } from "./lsc-package.ts";
import { lscMorph, lscProgram } from "./mutations.ts";

/** The plain-data assumption, as `report` prints it. */
export const plainDataAssumption = "values the unit reads from its callers are plain data of the types they declare, with no getters, setters or proxies, and the JavaScript standard library is unchanged: the backend checks this only inside the unit, and of the rest of the program it refuses only a write that names Math and a hold on the global object, so outside the unit a key that may be any string, on an untyped value or a record, is assumed not to reach a built-in such as a Math member or constructor, and a module loaded by a computed name is assumed not to replace one";

/** How a unit keys an element read so the check admits it. */
const numberKey = "Index an array or a string only with a number built from number literals, arithmetic and `Math` calls, or a `let`, `const` or parameter that only ever holds one";

/** What a node that stops `Math`'s results counting as numbers does, and how to write it so the check can read it. */
const losses: Record<MathLoss, { does: string; fix: string }> = {
  "global-hold": {
    does: "takes hold of the global object, from where code could replace a `Math` member",
    fix: "Read a global by its own name, as `(globalThis as { name?: T }).name`, call `Reflect` and `Object` members directly with keys the check can read, and delegate an object's members by name rather than through a `Proxy` and `Reflect.get`",
  },
  "math-write": { does: "writes a member of `Math`", fix: "Leave `Math` as it is, and call a function of your own instead" },
  "math-value": { does: "uses `Math` other than to read a member by its name, so code it is handed to could change it", fix: "Read `Math`'s members by their names, as `Math.floor(x)`" },
  "math-reach": { does: "may reach `Math` as a member of another object", fix: "Name `Math` itself, and read other globals by their own names" },
  "math-handed": {
    does: "hands an object that may hold `Math`, the global object included, to a call that can read or change any of its members",
    fix: "Delegate an object's members by name rather than through a `Proxy` and `Reflect.get`, and hand `Reflect` and `Object` only objects whose type can't hold `Math`",
  },
};

/** Where the node `held` names is, from `base`, the folder of the unit's tsconfig.json, as a trust account shows a path. */
const heldAt = (held: NonNullable<AccessorProblem["held"]>, base: string) => `${shownPath(base, held.file)}:${held.line}`;

/** Why a key that would be a number isn't one: the node that stops Math's results counting, where it is, and how to write it instead. */
const heldBy = (held: NonNullable<AccessorProblem["held"]>, base: string) => `counts as a number only while nothing in the program can replace a \`Math\` member, and \`${heldAt(held, base)}\` (\`${held.text}\`) ${losses[held.reason].does}: the check reads every file of the tsconfig project, tests and helpers too. ${losses[held.reason].fix}`;

/** Why one problem is refused; `base` is the folder a node elsewhere in the program is named from. */
function detail(problem: AccessorProblem, base: string): string {
  const plain = "lsc's Lean reads every object as plain data, a field the same on each read, so a proof can hold what the TypeScript falsifies";
  switch (problem.kind) {
    case "getter":
    case "setter":
    case "auto-accessor":
      return `defines the accessor \`${problem.text}\`, which runs code on each ${problem.kind === "setter" ? "write" : "read"}: lsc drops it (\`{ get n() { … } }\` becomes \`{ }\`), and ${plain}. Keep the value in a plain field, and compute it in a function`;
    case "global":
      return `uses \`${problem.text}\`, which can define or redefine a property, make a proxy or run new code: only \`Object.keys\`, \`values\`, \`entries\`, \`fromEntries\`, \`is\`, \`hasOwn\`, \`getOwnPropertyNames\`, \`freeze\` and \`isFrozen\`, called directly, are admitted, and ${plain}`;
    case "module-this":
      return `uses \`this\` at module scope, the module's own object, and ${plain}`;
    case "name":
      return `names \`${problem.text}\`, which defines or redefines a property, its accessors or an object's prototype, or reaches \`Object\` and \`Function\` from any object, and ${plain}`;
    case "computed-call":
      return `calls \`${problem.text}\`, a member named at run time, which can be \`__defineGetter__\` or another that defines a property, and ${plain}. Call members by their names`;
    case "dynamic-key":
      if (problem.held) return `reads \`${problem.text}\` with a key that ${heldBy(problem.held, base)}`;
      return `reads \`${problem.text}\` with a key computed at run time, which can name \`__defineGetter__\`, \`constructor\` or \`__proto__\` on any object, and ${plain}. ${numberKey}, read a field by its name, or use a \`Map\``;
    case "key-argument":
      if (problem.held) return `calls \`${problem.text}\`, giving a parameter the function reads an element with a value that ${heldBy(problem.held, base)}`;
      return `calls \`${problem.text}\`, giving a parameter the function reads an element with a value that isn't a number by how it is built, so it can name \`__defineGetter__\`, \`constructor\` or \`__proto__\`, and ${plain}. ${numberKey}`;
    case "key-function":
      return `uses \`${problem.text}\` other than by calling it directly, so the values its callers give a parameter it reads an element with can't be checked, and ${plain}. Call the function by its name`;
  }
}

/**
 * Everything in `file` that could define or redefine a property on an object, each with its line and the reason; one
 * problem with no line when the check can't run (the TypeScript compiler of the pinned lsc can't be loaded, or the file
 * can't be read). `unit` is the unit's files, read beside it so the calls each makes count.
 */
export function accessorProblemsIn(file: string, unit: readonly string[] = [file], folder = lscHome()): { line?: number; detail: string }[] {
  const morph = lscMorph(folder);
  if (typeof morph === "string") return [{ detail: `can't be read for accessors and proxies, since the TypeScript compiler of the pinned lsc can't be loaded: ${morph}` }];
  const path = resolve(file);
  if (!existsSync(path)) return [{ detail: "can't be read for accessors and proxies" }];
  try {
    const others = unit.map(other => resolve(other)).filter(other => other !== path && existsSync(other));
    const program = lscProgram(morph, path, others);
    const source = program.getSourceFile(path);
    if (source === undefined) return [{ detail: "can't be read for accessors and proxies" }];
    // The unit's own files, with what they import: lsc's program holds the whole tsconfig project besides.
    const files = [source, ...others.map(other => program.getSourceFile(other))].filter(file => file !== undefined);
    // A node elsewhere in the program is named from the folder of the tsconfig.json lsc reads the project by.
    const config = morph.ts.findConfigFile(dirname(path), other => morph.ts.sys.fileExists(other));
    const base = config === undefined ? dirname(path) : dirname(resolve(config));
    return accessorProblems(morph.ts, program, source, files).map(problem => ({ line: problem.line, detail: detail(problem, base) }));
  } catch (error) {
    return [{ detail: `can't be read for accessors and proxies: ${error instanceof Error ? error.message : String(error)}` }];
  }
}
