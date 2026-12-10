import { test } from "node:test";
import assert from "node:assert/strict";
import { insideFolder } from "../../mcp/protocol-rules.ts";
import { chooseAlias, compiledSource, encloses, fillTarget, hasNodeModulesSegment, hasSuffix, isRelativeSpecifier, isTypeScriptPath, splitAtStar, staysInRoot } from "./import-rules.ts";

// pdd_spot: a key with its one star at the end splits into the prefix before it and an empty suffix.
//@ ensures \result === true
export function spotStarAtEnd(): boolean {
  const split = splitAtStar("@app/*");
  return split.stars === 1 && split.head === "@app/" && split.tail === "";
}

// pdd_spot: a target with its one star in the middle splits around it.
//@ ensures \result === true
export function spotStarInMiddle(): boolean {
  const split = splitAtStar("src/*.ts");
  return split.stars === 1 && split.head === "src/" && split.tail === ".ts";
}

// pdd_spot: a key with no star is kept as written.
//@ ensures \result === true
export function spotNoStar(): boolean {
  const split = splitAtStar("lib");
  return split.stars === 0 && split.head === "lib";
}

// pdd_spot: a key with two stars is marked, never split.
//@ ensures \result === true
export function spotTwoStars(): boolean {
  return splitAtStar("*/*").stars === 2;
}

// pdd_refute: two_stars_split_as_one
//@ skip
//@ ensures \result === true
export function refuteTwoStarsAsOne(): boolean {
  return splitAtStar("*/*").stars === 1;
}

// pdd_spot: a prefix and a suffix enclose a specifier that starts with one and ends with the other.
//@ ensures \result === true
export function spotEncloses(): boolean {
  return encloses("@app/x.ts", "@app/", ".ts");
}

// pdd_spot: a path ending in .ts has that suffix, and one ending in .tsx doesn't.
//@ ensures \result === true
export function spotHasSuffix(): boolean {
  return hasSuffix("a/b.ts", ".ts") && !hasSuffix("a/b.tsx", ".ts");
}

// pdd_spot: of two one-star keys that enclose the specifier, the one with the longer prefix wins and its star captures the rest.
//@ ensures \result === true
export function spotLongestPrefix(): boolean {
  const choice = chooseAlias(["@/*", "@app/*"], "@app/x");
  return choice.index === 1 && choice.captured === "x";
}

// pdd_refute: shorter_prefix_chosen
//@ skip
//@ ensures \result === true
export function refuteShorterPrefix(): boolean {
  return chooseAlias(["@/*", "@app/*"], "@app/x").index === 0;
}

// pdd_spot: a key with no star that is the specifier itself wins over a one-star key that also encloses it.
//@ ensures \result === true
export function spotExactWins(): boolean {
  const choice = chooseAlias(["*", "lib"], "lib");
  return choice.index === 1 && choice.captured === "";
}

// pdd_refute: star_key_beats_exact_key
//@ skip
//@ ensures \result === true
export function refuteStarBeatsExact(): boolean {
  return chooseAlias(["*", "lib"], "lib").index === 0;
}

// pdd_spot: of two keys with prefixes of the same length, the first one wins.
//@ ensures \result === true
export function spotFirstOfEqualPrefixes(): boolean {
  const choice = chooseAlias(["a/*", "a/*.ts"], "a/b.ts");
  return choice.index === 0 && choice.captured === "b.ts";
}

// pdd_spot: a specifier no key encloses matches nothing.
//@ ensures \result === true
export function spotNoKeyMatches(): boolean {
  return chooseAlias(["@/*"], "lodash").index === 0 - 1;
}

// pdd_spot: a key with two stars never matches.
//@ ensures \result === true
export function spotTwoStarKeyNeverMatches(): boolean {
  return chooseAlias(["*/*"], "a/b").index === 0 - 1;
}

// pdd_spot: a key's prefix and suffix must not overlap in the specifier.
//@ ensures \result === true
export function spotPrefixSuffixNoOverlap(): boolean {
  return chooseAlias(["ab*ba"], "aba").index === 0 - 1;
}

// pdd_spot: a target's one star is replaced by the captured text.
//@ ensures \result === true
export function spotFillStar(): boolean {
  const filled = fillTarget("src/*", "x");
  return filled.usable && filled.path === "src/x";
}

// pdd_spot: a target with no star names itself.
//@ ensures \result === true
export function spotFillNoStar(): boolean {
  const filled = fillTarget("vendor/lib.ts", "x");
  return filled.usable && filled.path === "vendor/lib.ts";
}

// pdd_spot: a target with two stars names nothing.
//@ ensures \result === false
export function spotFillTwoStars(): boolean {
  return fillTarget("*/*", "x").usable;
}

// pdd_refute: two_star_target_used
//@ skip
//@ ensures \result === true
export function refuteFillTwoStars(): boolean {
  return fillTarget("*/*", "x").usable;
}

// pdd_spot: a specifier starting with ./ is relative.
//@ ensures \result === true
export function spotRelativeDot(): boolean {
  return isRelativeSpecifier("./a");
}

// pdd_spot: a specifier starting with ../ is relative.
//@ ensures \result === true
export function spotRelativeDotDot(): boolean {
  return isRelativeSpecifier("../a");
}

// pdd_spot: a specifier naming a folder that starts with two dots goes through the aliases.
//@ ensures \result === false
export function spotDotDotNameNotRelative(): boolean {
  return isRelativeSpecifier("..x/a");
}

// pdd_refute: dot_dot_name_relative
//@ skip
//@ ensures \result === true
export function refuteDotDotNameRelative(): boolean {
  return isRelativeSpecifier("..x/a");
}

// pdd_spot: a package specifier goes through the aliases.
//@ ensures \result === false
export function spotPackageNotRelative(): boolean {
  return isRelativeSpecifier("lodash");
}

// pdd_spot: a module path ending in .ts names a TypeScript file.
//@ ensures \result === true
export function spotTsIsTypeScript(): boolean {
  return isTypeScriptPath("a/b.ts");
}

// pdd_spot: a module path ending in .cts names a TypeScript file.
//@ ensures \result === true
export function spotCtsIsTypeScript(): boolean {
  return isTypeScriptPath("a/b.cts");
}

// pdd_spot: a module path ending in .mts names a TypeScript file.
//@ ensures \result === true
export function spotMtsIsTypeScript(): boolean {
  return isTypeScriptPath("a/b.mts");
}

// pdd_spot: a module path ending in .js doesn't name a TypeScript file as written.
//@ ensures \result === false
export function spotJsNotTypeScript(): boolean {
  return isTypeScriptPath("a/b.js");
}

// pdd_spot: a .mjs module path is compiled from the .mts file beside it.
//@ ensures \result === true
export function spotMjsSource(): boolean {
  const compiled = compiledSource("a/b.mjs");
  return compiled.found && compiled.source === "a/b.mts";
}

// pdd_spot: a .js module path is compiled from the .ts file beside it.
//@ ensures \result === true
export function spotJsSource(): boolean {
  const compiled = compiledSource("a/b.js");
  return compiled.found && compiled.source === "a/b.ts";
}

// pdd_spot: a .cjs module path is compiled from the .cts file beside it.
//@ ensures \result === true
export function spotCjsSource(): boolean {
  const compiled = compiledSource("a/b.cjs");
  return compiled.found && compiled.source === "a/b.cts";
}

// pdd_spot: a .json path is no compiled module.
//@ ensures \result === false
export function spotJsonNotCompiled(): boolean {
  return compiledSource("a/b.json").found;
}

// pdd_refute: json_compiled
//@ skip
//@ ensures \result === true
export function refuteJsonCompiled(): boolean {
  return compiledSource("a/b.json").found;
}

// pdd_spot: a path through a node_modules folder has that segment.
//@ ensures \result === true
export function spotNodeModulesInside(): boolean {
  return hasNodeModulesSegment("a/node_modules/b.ts", "/");
}

// pdd_spot: a path that is the node_modules folder itself has that segment.
//@ ensures \result === true
export function spotNodeModulesWhole(): boolean {
  return hasNodeModulesSegment("node_modules", "/");
}

// pdd_spot: a folder whose name only starts with node_modules is another folder.
//@ ensures \result === false
export function spotNodeModulesLonger(): boolean {
  return hasNodeModulesSegment("a/node_modules_x/b.ts", "/");
}

// pdd_refute: longer_name_is_node_modules
//@ skip
//@ ensures \result === true
export function refuteNodeModulesLonger(): boolean {
  return hasNodeModulesSegment("a/node_modules_x/b.ts", "/");
}

// pdd_spot: on Windows a backslash ends the segment.
//@ ensures \result === true
export function spotNodeModulesBackslash(): boolean {
  return hasNodeModulesSegment("a\\node_modules\\b.ts", "\\");
}

// pdd_spot: the project root itself is no file inside it.
//@ ensures \result === false
export function spotRootItself(): boolean {
  return staysInRoot("", false, "/");
}

// pdd_refute: root_itself_inside
//@ skip
//@ ensures \result === true
export function refuteRootItself(): boolean {
  return staysInRoot("", false, "/");
}

// pdd_spot: the folder rule keeps the root itself and a path through node_modules inside, and the import rule counts neither.
//@ ensures \result === true
export function spotStricterThanFolderRule(): boolean {
  return insideFolder("", false) && !staysInRoot("", false, "/") && insideFolder("node_modules/x/a.ts", false) && !staysInRoot("node_modules/x/a.ts", false, "/");
}

// pdd_spot: a file in a folder of the root stays inside.
//@ ensures \result === true
export function spotFileInside(): boolean {
  return staysInRoot("src/a.ts", false, "/");
}

// pdd_spot: a folder named with two leading dots is still inside.
//@ ensures \result === true
export function spotDotDotNamedFolderInside(): boolean {
  return staysInRoot("..cache/a.ts", false, "/");
}

// pdd_spot: a path that starts by leaving the root is outside.
//@ ensures \result === false
export function spotParentOutside(): boolean {
  return staysInRoot("../x/a.ts", false, "/");
}

// pdd_spot: a file in the root's node_modules doesn't count.
//@ ensures \result === false
export function spotNodeModulesOutside(): boolean {
  return staysInRoot("node_modules/x/a.ts", false, "/");
}

// pdd_spot: an absolute path from the root is outside.
//@ ensures \result === false
export function spotAbsoluteOutside(): boolean {
  return staysInRoot("/a.ts", true, "/");
}

// pdd_spot: the root's parent itself is outside.
//@ ensures \result === false
export function spotParentItselfOutside(): boolean {
  return staysInRoot("..", false, "/");
}

// pdd_spot: on Windows a path that starts by leaving the root through a backslash is outside.
//@ ensures \result === false
export function spotBackslashParentOutside(): boolean {
  return staysInRoot("..\\x", false, "\\");
}

// pdd_spot: on Windows a file in a node_modules folder doesn't count.
//@ ensures \result === false
export function spotBackslashNodeModulesOutside(): boolean {
  return staysInRoot("a\\node_modules\\b.ts", false, "\\");
}

test("spotStarAtEnd", () => assert.equal(spotStarAtEnd(), true));
test("spotStarInMiddle", () => assert.equal(spotStarInMiddle(), true));
test("spotNoStar", () => assert.equal(spotNoStar(), true));
test("spotTwoStars", () => assert.equal(spotTwoStars(), true));
test("spotEncloses", () => assert.equal(spotEncloses(), true));
test("spotHasSuffix", () => assert.equal(spotHasSuffix(), true));
test("spotLongestPrefix", () => assert.equal(spotLongestPrefix(), true));
test("spotExactWins", () => assert.equal(spotExactWins(), true));
test("spotFirstOfEqualPrefixes", () => assert.equal(spotFirstOfEqualPrefixes(), true));
test("spotNoKeyMatches", () => assert.equal(spotNoKeyMatches(), true));
test("spotTwoStarKeyNeverMatches", () => assert.equal(spotTwoStarKeyNeverMatches(), true));
test("spotPrefixSuffixNoOverlap", () => assert.equal(spotPrefixSuffixNoOverlap(), true));
test("spotFillStar", () => assert.equal(spotFillStar(), true));
test("spotFillNoStar", () => assert.equal(spotFillNoStar(), true));
test("spotFillTwoStars", () => assert.equal(spotFillTwoStars(), false));
test("spotRelativeDot", () => assert.equal(spotRelativeDot(), true));
test("spotRelativeDotDot", () => assert.equal(spotRelativeDotDot(), true));
test("spotDotDotNameNotRelative", () => assert.equal(spotDotDotNameNotRelative(), false));
test("spotPackageNotRelative", () => assert.equal(spotPackageNotRelative(), false));
test("spotTsIsTypeScript", () => assert.equal(spotTsIsTypeScript(), true));
test("spotCtsIsTypeScript", () => assert.equal(spotCtsIsTypeScript(), true));
test("spotMtsIsTypeScript", () => assert.equal(spotMtsIsTypeScript(), true));
test("spotJsNotTypeScript", () => assert.equal(spotJsNotTypeScript(), false));
test("spotMjsSource", () => assert.equal(spotMjsSource(), true));
test("spotJsSource", () => assert.equal(spotJsSource(), true));
test("spotCjsSource", () => assert.equal(spotCjsSource(), true));
test("spotJsonNotCompiled", () => assert.equal(spotJsonNotCompiled(), false));
test("spotNodeModulesInside", () => assert.equal(spotNodeModulesInside(), true));
test("spotNodeModulesWhole", () => assert.equal(spotNodeModulesWhole(), true));
test("spotNodeModulesLonger", () => assert.equal(spotNodeModulesLonger(), false));
test("spotNodeModulesBackslash", () => assert.equal(spotNodeModulesBackslash(), true));
test("spotRootItself", () => assert.equal(spotRootItself(), false));
test("spotStricterThanFolderRule", () => assert.equal(spotStricterThanFolderRule(), true));
test("spotFileInside", () => assert.equal(spotFileInside(), true));
test("spotDotDotNamedFolderInside", () => assert.equal(spotDotDotNamedFolderInside(), true));
test("spotParentOutside", () => assert.equal(spotParentOutside(), false));
test("spotNodeModulesOutside", () => assert.equal(spotNodeModulesOutside(), false));
test("spotAbsoluteOutside", () => assert.equal(spotAbsoluteOutside(), false));
test("spotParentItselfOutside", () => assert.equal(spotParentItselfOutside(), false));
test("spotBackslashParentOutside", () => assert.equal(spotBackslashParentOutside(), false));
test("spotBackslashNodeModulesOutside", () => assert.equal(spotBackslashNodeModulesOutside(), false));
