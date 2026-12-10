/**
 * A reader of the AST clang prints with `-Xclang -ast-dump=json` (LLVM 20's JSONNodeDumper): every function declaration
 * it holds, with where clang places it, its earlier declaration, its storage class, its body and its annotate
 * attributes. It reads the AST whole: a declaration it can't read is unread, for the caller to refuse on, never left out.
 *
 * clang prints a place's file only when it differs from the place printed before it, and its line only when the file or
 * the line does, so each place is read in the order clang printed it, from the places before it. A place a macro made
 * holds two: where its text is spelled and where the macro was expanded.
 */

/** A place in a file as clang names it: the file as clang opened it, the 1-based line, and the byte offset in the file. */
export type AstPlace = { file: string; line: number; offset: number };

/** An annotate attribute: where its first token is spelled, how many arguments it has, and whether clang copied it from an earlier declaration. */
export type AstAnnotation = { spelled: AstPlace | undefined; args: number; inherited: boolean };

/** One function declaration of the AST. */
export type AstFunction = {
  /** clang's id of the declaration, which its later declarations name as their earlier one. */
  id: string;
  name: string;
  /** The id of the declaration before it, when there is one. */
  previous: string | undefined;
  /** Where the declaration starts, its first token's macros expanded: the place PAL keys the declaration by. */
  start: AstPlace;
  /** Its type as clang prints it, `void (void)` for a function of no arguments that returns nothing. */
  type: string;
  /** Whether this declaration says `static`. */
  static: boolean;
  /** Its body, when this declaration has one: whether the body holds nothing. */
  body: { empty: boolean } | undefined;
  annotations: AstAnnotation[];
};

/** The function declarations of an AST read whole, and each one that can't be read. */
export type ClangAst = { records: AstFunction[]; unread: string[] };

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

/** Whether `value` is a place as clang prints one: a byte offset, a column and a token's length. */
const isPlace = (value: JsonObject) => typeof value.offset === "number" && typeof value.col === "number" && typeof value.tokLen === "number";

/** The place a source location stands for: the expanded one of a place a macro made, or the spelled one. */
function located(places: Map<JsonObject, AstPlace | undefined>, location: Json | undefined, which: "expansionLoc" | "spellingLoc"): AstPlace | undefined {
  if (!isObject(location)) return undefined;
  const place = isObject(location[which]) ? location[which] : location;
  return places.get(place);
}

/**
 * The function declarations of clang's JSON AST, `json`: each `FunctionDecl` at any depth, but the ones clang made up
 * itself (a builtin it declares). One clang wrote without an id, a name, a start in a file, or an earlier declaration
 * that names one, is unread.
 */
export function readClangAst(json: string): ClangAst {
  let root: Json;
  try {
    root = JSON.parse(json) as Json;
  } catch (error) {
    return { records: [], unread: [`it isn't JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  if (!isObject(root) || root.kind !== "TranslationUnitDecl") return { records: [], unread: ["it isn't a translation unit's AST"] };
  // clang prints the list of a translation unit's declarations even when it holds none: a tree without it is cut short.
  if (!Array.isArray(root.inner)) return { records: [], unread: ["its translation unit holds no list of declarations"] };

  // Every place, read in the order clang printed it, from the file and line of the place before it. A declaration is a
  // node of a tree, in an `inner` list; one an expression refers to (`referencedDecl`) is only its name.
  const places = new Map<JsonObject, AstPlace | undefined>();
  const functions: JsonObject[] = [];
  const unread: string[] = [];
  let file: string | undefined;
  let line: number | undefined;
  const stack: { value: Json; node: boolean }[] = [{ value: root, node: true }];
  while (stack.length) {
    const { value, node } = stack.pop()!;
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index--) stack.push({ value: value[index]!, node });
      continue;
    }
    if (node && !isObject(value)) {
      unread.push(`a node of its tree is ${JSON.stringify(value)?.slice(0, 80)}, not a declaration, statement or attribute`);
      continue;
    }
    if (!isObject(value)) continue;
    if (isPlace(value)) {
      if (typeof value.file === "string") file = value.file;
      if (typeof value.line === "number") line = value.line;
      places.set(value, file === undefined || line === undefined ? undefined : { file, line, offset: value.offset as number });
    }
    if (node && value.kind === "FunctionDecl") functions.push(value);
    if (node && value.inner !== undefined && !Array.isArray(value.inner)) unread.push(`a ${String(value.kind)} node's children aren't a list`);
    const children = Object.entries(value);
    for (let index = children.length - 1; index >= 0; index--) stack.push({ value: children[index]![1], node: children[index]![0] === "inner" && Array.isArray(children[index]![1]) });
  }

  const records: AstFunction[] = [];
  for (const node of functions) {
    if (node.isImplicit === true) continue;
    const id = node.id;
    const name = node.name;
    const shown = typeof name === "string" ? name : "a function";
    if (typeof id !== "string" || typeof name !== "string") { unread.push(`${shown} has no id or name`); continue; }
    if (node.previousDecl !== undefined && typeof node.previousDecl !== "string") { unread.push(`${name} names its earlier declaration in no way clang does`); continue; }
    const start = isObject(node.range) ? located(places, node.range.begin, "expansionLoc") : undefined;
    if (start === undefined) { unread.push(`${name} (${id}) starts at no place in a file`); continue; }
    const inner = Array.isArray(node.inner) ? node.inner.filter(isObject) : [];
    const body = inner.find(child => child.kind === "CompoundStmt");
    records.push({
      id, name, previous: node.previousDecl, start,
      type: isObject(node.type) && typeof node.type.qualType === "string" ? node.type.qualType : "",
      static: node.storageClass === "static",
      body: body === undefined ? undefined : { empty: !Array.isArray(body.inner) || body.inner.length === 0 },
      annotations: inner.filter(child => child.kind === "AnnotateAttr").map(attribute => ({
        spelled: isObject(attribute.range) ? located(places, attribute.range.begin, "spellingLoc") : undefined,
        args: Array.isArray(attribute.inner) ? attribute.inner.length : 0,
        inherited: attribute.inherited === true,
      })),
    });
  }
  return { records, unread };
}
