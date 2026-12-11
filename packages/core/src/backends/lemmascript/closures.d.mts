/** Types for closures.mjs, which closures.ts runs. */

/** A function with a body: an arrow, or a `function` expression or declaration. */
export interface FunctionLike {
  /** The compiler's node. */
  readonly node: unknown;
  /** Where its own words start, past `export`, `default` and `declare`. */
  readonly start: number;
  readonly line: number;
  readonly arrow: boolean;
  readonly name?: string;
}

/** What an import binds a name to: the module it names, the name that module exports (`default`, or `*` for the whole module), and whether it is a type only. */
export interface ImportOf {
  readonly specifier: string;
  readonly name: string;
  readonly typeOnly: boolean;
}

export type Kind = "let" | "var" | "const" | "parameter" | "function" | "class" | "enum" | "namespace" | "import" | "catch variable";

/** A name a declaration binds: where, in which function (none for module scope), for a `const` or a parameter whether it is primitive, for a `const` whether it is bound to a function and which, and for an import what it imports. */
export interface Binding {
  readonly name: string;
  readonly kind: Kind;
  readonly line: number;
  readonly start: number;
  readonly owner?: FunctionLike;
  readonly primitive: boolean;
  readonly callable?: boolean;
  readonly value?: FunctionLike;
  readonly from?: ImportOf;
  /** For `import x = require("…")`: the module it names. */
  readonly required?: string;
}

/** A closure over state it can't be trusted with, or a function that uses module-scope state, on its line, and the closure or function it is about. */
export interface Finding {
  readonly kind: "closure" | "module-state";
  readonly line: number;
  readonly detail: string;
  readonly at: FunctionLike;
}

/** How a module exports a name: a binding of its own, a function, a re-export from another module, or why the check can't follow it. */
export type Exported = { binding: Binding } | { fn: FunctionLike } | { reexport: { specifier: string; name: string } } | { why: string };

/** What reading a file finds, and what a file that imports from it asks. */
export interface Findings {
  readonly problems: readonly Finding[];
  /** Names lsc may tie to another binding: a block on its own that declares one, or a declaration that hides one of a scope around it, short of the module's. */
  readonly scoped: readonly { readonly kind: "scope"; readonly line: number; readonly detail: string }[];
  /** How the module exports `name`, and the modules its `export *` statements hand on, which may export it when none of its own does. */
  exportOf(name: string): { found?: Exported; stars: string[] };
  /** The function a module-scope binding names. */
  functionOf(binding: Binding): FunctionLike | undefined;
  /** Whether a `//@` annotation sits in `fn`, or in the comments right before the module statement that holds it. */
  annotated(fn: FunctionLike): boolean;
  /** The `//@ type <name> <type>` lines among `fn`'s annotations that name one of its parameters or its result (`\\result`). */
  typed(fn: FunctionLike): readonly { readonly name: string; readonly type: string; readonly line: number }[];
  /** The first problem in `fn` or a function inside it. */
  problemIn(fn: FunctionLike): Finding | undefined;
  problemsIn(fn: FunctionLike): Finding[];
}

/** The names a file states an extern contract for: each `//@ extern <name>` whose comment lines end at a function declaration. */
export function externContracts(source: string): Set<string>;

/** Reads `text`, the TypeScript of `file`, with `ts`, the TypeScript compiler API lsc carries; `importReason` says why a function may not use an import binding, or nothing when it may, given the member an `//@ extern` line names for the mention (`""` for the binding itself). */
export function fileFindings(ts: unknown, file: string, text: string, importReason: (binding: Binding, extern?: string) => Promise<string | undefined>): Promise<Findings | { unreadable: { line: number; reason: string; parse: boolean } }>;
