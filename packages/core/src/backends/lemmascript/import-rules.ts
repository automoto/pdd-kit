import { insideFolder } from "../../mcp/protocol-rules.ts";

/**
 * The rules an import's specifier is resolved by, as functions of plain strings: where a tsconfig `paths` key or target
 * has its one `*`, which key an alias specifier matches and what its `*` captures, what path a target then names, which
 * way a specifier resolves, which module paths name a TypeScript file, and whether a path found from the project root
 * stays inside it and out of `node_modules`. The caller does the path algebra and the file probes.
 */

/** A `paths` key or target and its `*`s: `stars` is 0 with `head` the text itself, 1 with `head` and `tail` around the one `*`, or 2 for two or more. */
export type StarSplit = { stars: number; head: string; tail: string };

/** `text` split around its one `*`, the text itself when it has none, or marked as having two or more, which TypeScript rejects. */
export function splitAtStar(text: string): StarSplit {
  // The star rule splits a tsconfig paths key or target around its one star, keeps one without a star as written, and marks one with two or more stars
  //@ ensures \result.stars === 0 || \result.stars === 1 || \result.stars === 2
  //@ ensures \result.stars === 0 <==> text.indexOf("*") < 0
  //@ ensures \result.stars === 0 ==> \result.head === text
  //@ ensures \result.stars === 1 ==> (text === \result.head + "*" + \result.tail && \result.head.indexOf("*") < 0 && \result.tail.indexOf("*") < 0)
  //@ ensures forall(h: string, forall(t: string, text === h + "*" + t && h.indexOf("*") < 0 && t.indexOf("*") < 0 ==> \result.stars === 1))
  const star = text.indexOf("*");
  if (star < 0) return { stars: 0, head: text, tail: "" };
  const tail = text.slice(star + 1, text.length);
  if (tail.indexOf("*") >= 0) return { stars: 2, head: "", tail: "" };
  return { stars: 1, head: text.slice(0, star), tail };
}

/** Whether `specifier` starts with `head` and ends with `tail`, with the two not overlapping. */
export function encloses(specifier: string, head: string, tail: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given key.
  //@ ensures \result <==> (specifier.length >= head.length + tail.length && specifier.slice(0, head.length) === head && specifier.slice(specifier.length - tail.length, specifier.length) === tail)
  return specifier.length >= head.length + tail.length && specifier.length >= tail.length && specifier.slice(0, head.length) === head && specifier.slice(specifier.length - tail.length, specifier.length) === tail;
}

/** Which `paths` key an alias specifier matches, its position in `keys` or -1 for none, and the text its `*` captures. */
export type AliasChoice = { index: number; captured: string };

/**
 * The `paths` key `specifier` matches, as TypeScript matches them: a key with no `*` that is the specifier itself wins;
 * otherwise, of the keys with one `*` whose prefix and suffix around it enclose the specifier, the first one with the
 * longest prefix, with the text its `*` stands for. Keys with two or more `*`s never match.
 */
export function chooseAlias(keys: string[], specifier: string): AliasChoice {
  //@ type i nat
  // The alias rule picks the paths key that is the specifier itself, or else the first of the one-star keys around the specifier with the longest prefix, and captures what its star stands for
  //@ ensures \result.index >= 0 - 1 && \result.index < keys.length
  //@ ensures \result.index >= 0 ==> ((splitAtStar(keys[\result.index]).stars === 0 && keys[\result.index] === specifier && \result.captured === "") || (splitAtStar(keys[\result.index]).stars === 1 && encloses(specifier, splitAtStar(keys[\result.index]).head, splitAtStar(keys[\result.index]).tail) && \result.captured === specifier.slice(splitAtStar(keys[\result.index]).head.length, specifier.length - splitAtStar(keys[\result.index]).tail.length)))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 0 && keys[j] === specifier ==> (\result.index >= 0 && keys[\result.index] === specifier && splitAtStar(keys[\result.index]).stars === 0))
  //@ ensures forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> \result.index >= 0)
  //@ ensures \result.index >= 0 && splitAtStar(keys[\result.index]).stars === 1 ==> forall(j: nat, j < keys.length && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> (splitAtStar(keys[j]).head.length <= splitAtStar(keys[\result.index]).head.length && (j < \result.index ==> splitAtStar(keys[j]).head.length < splitAtStar(keys[\result.index]).head.length)))
  let index = -1;
  let exact = false;
  let longest = 0;
  let captured = "";
  let i = 0;
  while (i < keys.length) {
    //@ invariant i <= keys.length
    //@ invariant index >= 0 - 1 && index < i
    //@ invariant exact <==> exists(j: nat, j < i && splitAtStar(keys[j]).stars === 0 && keys[j] === specifier)
    //@ invariant exact ==> (index >= 0 && splitAtStar(keys[index]).stars === 0 && keys[index] === specifier && captured === "")
    //@ invariant !exact && index >= 0 ==> (splitAtStar(keys[index]).stars === 1 && encloses(specifier, splitAtStar(keys[index]).head, splitAtStar(keys[index]).tail) && captured === specifier.slice(splitAtStar(keys[index]).head.length, specifier.length - splitAtStar(keys[index]).tail.length) && longest === splitAtStar(keys[index]).head.length)
    //@ invariant index < 0 ==> forall(j: nat, j < i ==> !(splitAtStar(keys[j]).stars === 0 && keys[j] === specifier) && !(splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail)))
    //@ invariant !exact && index >= 0 ==> forall(j: nat, j < i && splitAtStar(keys[j]).stars === 1 && encloses(specifier, splitAtStar(keys[j]).head, splitAtStar(keys[j]).tail) ==> (splitAtStar(keys[j]).head.length <= longest && (j < index ==> splitAtStar(keys[j]).head.length < longest)))
    //@ decreases keys.length - i
    const key = splitAtStar(keys[i]!);
    if (key.stars === 0) {
      if (key.head === specifier) {
        index = i;
        exact = true;
        longest = 0;
        captured = "";
      }
    } else if (key.stars === 1 && !exact && encloses(specifier, key.head, key.tail) && specifier.length >= key.tail.length && (index < 0 || key.head.length > longest)) {
      index = i;
      longest = key.head.length;
      captured = specifier.slice(key.head.length, specifier.length - key.tail.length);
    }
    i = i + 1;
  }
  return { index, captured };
}

/** The path a `paths` target names for the text a key's `*` captured: `usable` is false for a target with two or more `*`s, which is skipped. */
export type FilledTarget = { usable: boolean; path: string };

/** `target` with its one `*` replaced by `captured`, the target as written when it has none, or unusable when it has more. */
export function fillTarget(target: string, captured: string): FilledTarget {
  // A paths target with one star names the captured text in its place, one without a star names itself, and one with two or more stars names nothing
  //@ ensures \result.usable <==> splitAtStar(target).stars !== 2
  //@ ensures splitAtStar(target).stars === 0 ==> \result.path === target
  //@ ensures splitAtStar(target).stars === 1 ==> \result.path === splitAtStar(target).head + captured + splitAtStar(target).tail
  const split = splitAtStar(target);
  if (split.stars === 2) return { usable: false, path: "" };
  if (split.stars === 0) return { usable: true, path: target };
  return { usable: true, path: split.head + captured + split.tail };
}

/** Whether `specifier` is a relative one, `./…` or `../…`, resolved from the importing file's folder rather than through the aliases. */
export function isRelativeSpecifier(specifier: string): boolean {
  // An import resolves from the importing file's folder exactly when its specifier starts with ./ or ../, and through the tsconfig aliases otherwise
  //@ ensures \result <==> (specifier.slice(0, 2) === "./" || specifier.slice(0, 3) === "../")
  return specifier.slice(0, 2) === "./" || specifier.slice(0, 3) === "../";
}

/** Whether `text` ends with `suffix`. */
export function hasSuffix(text: string, suffix: string): boolean {
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> (text.length >= suffix.length && text.slice(text.length - suffix.length, text.length) === suffix)
  return text.length >= suffix.length && text.slice(text.length - suffix.length, text.length) === suffix;
}

/** Whether a module path names a TypeScript file as written: it ends in `.ts`, `.mts` or `.cts`. */
export function isTypeScriptPath(path: string): boolean {
  // A module path names a TypeScript file as written exactly when it ends in .ts, .mts or .cts
  //@ ensures \result <==> (hasSuffix(path, ".ts") || hasSuffix(path, ".mts") || hasSuffix(path, ".cts"))
  return hasSuffix(path, ".ts") || hasSuffix(path, ".mts") || hasSuffix(path, ".cts");
}

/** The TypeScript file a compiled module path is built from: `found` when it ends in `.js`, `.mjs` or `.cjs`, with `source` the same path ending in `.ts`, `.mts` or `.cts`. */
export type CompiledSource = { found: boolean; source: string };

/** The TypeScript source of a `.js`, `.mjs` or `.cjs` module path. */
export function compiledSource(path: string): CompiledSource {
  // A module path ending in .js, .mjs or .cjs names the TypeScript file it is compiled from, the same path with its final js written as ts
  //@ ensures \result.found <==> (hasSuffix(path, ".js") || hasSuffix(path, ".mjs") || hasSuffix(path, ".cjs"))
  //@ ensures \result.found ==> \result.source === path.slice(0, path.length - 2) + "ts"
  if (path.length >= 2 && (hasSuffix(path, ".js") || hasSuffix(path, ".mjs") || hasSuffix(path, ".cjs"))) return { found: true, source: path.slice(0, path.length - 2) + "ts" };
  return { found: false, source: "" };
}

/** Whether `path`, split at `separator`, has a segment named `node_modules`. */
export function hasNodeModulesSegment(path: string, separator: string): boolean {
  //@ requires separator === "/" || separator === "\\"
  // Note: the rule itself, so a proof that imports this file can apply it to a given path.
  //@ ensures \result <==> exists(before: string, exists(after: string, separator + path + separator === before + separator + "node_modules" + separator + after))
  return (separator + path + separator).indexOf(separator + "node_modules" + separator) >= 0;
}

/**
 * Whether a file found from the project root counts as inside it, read from `within`, its path relative to the root
 * (what `path.relative(root, file)` gives), whether that is absolute, and the system's separator: not the root itself,
 * inside by the folder rule (relative, with no first segment of `..`), and in no `node_modules` folder.
 */
export function staysInRoot(within: string, isAbsolute: boolean, separator: string): boolean {
  //@ requires separator === "/" || separator === "\\"
  // An import counts only a file whose path from the project root is not empty, is relative, has no first segment of .., and passes through no node_modules folder
  //@ ensures \result <==> (within !== "" && !isAbsolute && within !== ".." && within.indexOf("../") !== 0 && within.indexOf("..\\") !== 0 && !hasNodeModulesSegment(within, separator))
  return within !== "" && insideFolder(within, isAbsolute) && !hasNodeModulesSegment(within, separator);
}
