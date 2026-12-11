import { functionVerdict, nodeVerdict, readPlaces, rootVerdict, type PrintedPlace } from "./clang-ast-rules.ts";
import { printedText } from "../workflows/lib/printed-path.ts";

/**
 * A reader of the AST clang prints with `-Xclang -ast-dump=json` (LLVM 20's JSONNodeDumper): every function declaration
 * it holds, with where clang places it, its earlier declaration, its storage class, its body and its annotate
 * attributes. It reads the AST whole: a declaration it can't read is unread, for the caller to refuse on, never left out.
 *
 * clang prints a place's file only when it differs from the place printed before it, and its line only when the file or
 * the line does, so each place is read in the order clang printed it, from the places before it. A place a macro made
 * holds two: where its text is spelled and where the macro was expanded.
 *
 * Which file and line each place is in, whether the root and each node can be read, and whether a function declaration
 * is a record, left out or unread are the proved rules of clang-ast-rules.ts; JSON.parse, the walk, the shape checks and
 * the words of each unread line stay here.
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
    return { records: [], unread: [`it isn't JSON: ${printedText(error instanceof Error ? error.message : String(error))}`] };
  }
  const rooted = rootVerdict(isObject(root) && root.kind === "TranslationUnitDecl", isObject(root) && Array.isArray(root.inner));
  if (rooted === "not-a-translation-unit") return { records: [], unread: ["it isn't a translation unit's AST"] };
  // clang prints the list of a translation unit's declarations even when it holds none: a tree without it is cut short.
  if (rooted === "no-declarations") return { records: [], unread: ["its translation unit holds no list of declarations"] };

  // Every place, in the order clang printed it, to be read from the file and line of the places before it. A declaration
  // is a node of a tree, in an `inner` list; one an expression refers to (`referencedDecl`) is only its name.
  const placeObjects: JsonObject[] = [];
  const printed: PrintedPlace[] = [];
  const functions: JsonObject[] = [];
  const unread: string[] = [];
  const stack: { value: Json; node: boolean }[] = [{ value: root, node: true }];
  while (stack.length) {
    const { value, node } = stack.pop()!;
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index--) stack.push({ value: value[index]!, node });
      continue;
    }
    const verdict = node ? nodeVerdict(isObject(value), isObject(value) && value.inner !== undefined, isObject(value) && Array.isArray(value.inner)) : "read";
    if (verdict === "not-a-node") {
      unread.push(`a node of its tree is ${printedText(String(JSON.stringify(value)?.slice(0, 80)))}, not a declaration, statement or attribute`);
      continue;
    }
    if (!isObject(value)) continue;
    if (isPlace(value)) {
      placeObjects.push(value);
      printed.push({
        fileGiven: typeof value.file === "string", file: typeof value.file === "string" ? value.file : "",
        lineGiven: typeof value.line === "number", line: typeof value.line === "number" ? value.line : 0, offset: value.offset as number,
      });
    }
    if (node && value.kind === "FunctionDecl") functions.push(value);
    if (verdict === "children-not-listed") unread.push(`a ${printedText(String(value.kind))} node's children aren't a list`);
    const children = Object.entries(value);
    for (let index = children.length - 1; index >= 0; index--) stack.push({ value: children[index]![1], node: children[index]![0] === "inner" && Array.isArray(children[index]![1]) });
  }

  const read = readPlaces(printed);
  const places = new Map<JsonObject, AstPlace | undefined>(placeObjects.map((object, k) => {
    const place = read[k]!;
    return [object, place.known ? { file: place.file, line: place.line, offset: place.offset } : undefined];
  }));

  const records: AstFunction[] = [];
  for (const node of functions) {
    const id = typeof node.id === "string" ? node.id : undefined;
    const name = typeof node.name === "string" ? node.name : undefined;
    const earlier = typeof node.previousDecl === "string" ? node.previousDecl : undefined;
    const shown = name ?? "a function";
    const start = isObject(node.range) ? located(places, node.range.begin, "expansionLoc") : undefined;
    const verdict = functionVerdict(node.isImplicit === true, id !== undefined, name !== undefined, node.previousDecl !== undefined, earlier !== undefined, start !== undefined);
    if (verdict === "left-out") continue;
    if (verdict === "no-id-or-name") { unread.push(`${printedText(shown)} has no id or name`); continue; }
    if (verdict === "bad-earlier") { unread.push(`${printedText(name!)} names its earlier declaration in no way clang does`); continue; }
    if (verdict === "no-start") { unread.push(`${printedText(name!)} (${printedText(id!)}) starts at no place in a file`); continue; }
    // functionVerdict gives "record" only to a declaration with an id, a name and a start: its proved contract.
    const inner = Array.isArray(node.inner) ? node.inner.filter(isObject) : [];
    const body = inner.find(child => child.kind === "CompoundStmt");
    records.push({
      id: id!, name: name!, previous: earlier, start: start!,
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
