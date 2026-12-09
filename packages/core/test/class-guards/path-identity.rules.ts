import { Node, SyntaxKind, type Project, type SourceFile, type Type } from "ts-morph";

import { hit, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * One file is one file however it is spelled: through a link, behind a linked temporary folder, in another case, or by
 * its Windows 8.3 short name. These rules keep the code that compares, collects or shows files on the one door that
 * names a file the same way every time: realPathAsStored and repositoryPath (src/workflows/lib/repository-paths.ts),
 * and containment through the folder rule (src/folder-rules.ts, src/leaves-folder.ts).
 */

/** The only files that may read a real path: the door, and the folder rule's real-path check. */
const realPathFiles = new Set(["src/workflows/lib/repository-paths.ts", "src/leaves-folder.ts"]);
/** The only files that may split, join or rewrite paths by separator: the door and the path rules. */
const separatorFiles = new Set(["src/workflows/lib/repository-paths.ts", "src/path-rules.ts"]);
/** The folder rule decides `..` itself. */
const folderRuleFiles = new Set(["src/folder-rules.ts", "src/path-rules.ts"]);
/** Where a set or map of files decides what a check counts, so it must be keyed by one spelling per file. */
const keyedAreas = /^src\/(backends|plans|workflows)\//;
/** A collection named for files: a name that ends in path, file, input or source, singular or plural. */
const pathName = /(?:^|[a-z_])(?:paths?|files?|inputs?|sources?)$/i;

const fsModules = ["node:fs", "fs"];
const fsPromisesModules = ["node:fs/promises", "fs/promises"];
const pathModules = ["node:path", "path"];

/**
 * A file's path from its package's root, with a leading packages/<name>/ dropped, so the rules read a repository that is
 * one package at its root and one that keeps its packages under packages/ alike.
 */
const fileOf = (file: SourceFile) => hit(file).file.replace(/^packages\/[^/]+\//, "");

/** The module `identifier` was imported from and the name it was exported as, when it is an import binding. */
function importedAs(identifier: Node): { module: string; name: string } | undefined {
  const declaration = identifier.getSymbol()?.getDeclarations()[0];
  if (!declaration) return undefined;
  const from = declaration.getFirstAncestorByKind(SyntaxKind.ImportDeclaration)?.getModuleSpecifierValue();
  if (from === undefined) return undefined;
  if (Node.isImportSpecifier(declaration)) return { module: from, name: declaration.getName() };
  if (Node.isNamespaceImport(declaration) || Node.isImportClause(declaration)) return { module: from, name: "*" };
  return undefined;
}

const inImport = (node: Node) => node.getFirstAncestorByKind(SyntaxKind.ImportDeclaration) !== undefined;
/** Whether `node` is followed by `.native`, as in `realpathSync.native(…)`. */
const followedByNative = (node: Node) => {
  const parent = node.getParent();
  return Node.isPropertyAccessExpression(parent) && parent.getExpression() === node && parent.getName() === "native";
};

/**
 * Each reference to one of Node's realpath functions in `file`, and whether it is the system's own lookup:
 * `realpathSync.native`, `realpath.native`, or node:fs/promises' realpath, which is libuv's realpath.
 */
function realpathReferences(file: SourceFile): Array<{ node: Node; native: boolean }> {
  const found: Array<{ node: Node; native: boolean }> = [];
  file.forEachDescendant(node => {
    if (inImport(node)) return;
    if (Node.isIdentifier(node)) {
      const parent = node.getParent();
      if (Node.isPropertyAccessExpression(parent) && parent.getNameNode() === node) return;
      const bound = importedAs(node);
      if (!bound) return;
      if (fsModules.includes(bound.module) && (bound.name === "realpath" || bound.name === "realpathSync")) found.push({ node, native: followedByNative(node) });
      if (fsPromisesModules.includes(bound.module) && bound.name === "realpath") found.push({ node, native: true });
    } else if (Node.isPropertyAccessExpression(node) && (node.getName() === "realpath" || node.getName() === "realpathSync")) {
      const target = node.getExpression();
      const bound = Node.isIdentifier(target) ? importedAs(target) : undefined;
      const viaPromises = Node.isPropertyAccessExpression(target) && target.getName() === "promises" && Node.isIdentifier(target.getExpression()) && fsModules.includes(importedAs(target.getExpression())?.module ?? "");
      if (bound && fsModules.includes(bound.module) && bound.name === "*") found.push({ node, native: followedByNative(node) });
      else if (bound && fsModules.includes(bound.module) && bound.name === "promises" && node.getName() === "realpath") found.push({ node, native: true });
      else if (bound && fsPromisesModules.includes(bound.module) && bound.name === "*" && node.getName() === "realpath") found.push({ node, native: true });
      else if (viaPromises && node.getName() === "realpath") found.push({ node, native: true });
    }
  });
  return found;
}

export const PI1: GuardRule = {
  id: "PI-1",
  why: "A real path is read only through realPathAsStored or realPathWithin, which use the system's own lookup, so every spelling of a file (a link, another case, an 8.3 name) gives the same path.",
  fix: "Use realPathAsStored or repositoryPath from src/workflows/lib/repository-paths.ts, or realPathWithin from src/leaves-folder.ts.",
  find(project: Project): Hit[] {
    const hits: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      const door = realPathFiles.has(fileOf(file));
      for (const { node, native } of realpathReferences(file)) {
        if (door && native) continue;
        hits.push(hit(node, door ? "not the system's own lookup" : undefined));
      }
    }
    return hits;
  },
};

/** Whether a string-like literal node starts with `..`, as `".."`, `"../"`, `"..\\"` or `` `..${sep}` `` do. */
function startsWithDotDot(node: Node | undefined): boolean {
  if (!node) return false;
  if (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) return node.getLiteralText().startsWith("..");
  if (Node.isTemplateExpression(node)) return node.getHead().getLiteralText().startsWith("..");
  return false;
}

const isDotDot = (node: Node) => (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) && node.getLiteralText() === "..";

/** `x.split(…)[0]`. */
function isFirstSegment(node: Node): boolean {
  if (!Node.isElementAccessExpression(node)) return false;
  if (node.getArgumentExpression()?.getText() !== "0") return false;
  const target = node.getExpression();
  if (!Node.isCallExpression(target)) return false;
  const callee = target.getExpression();
  return Node.isPropertyAccessExpression(callee) && callee.getName() === "split";
}

const equality = new Set([SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken, SyntaxKind.EqualsEqualsToken, SyntaxKind.ExclamationEqualsToken]);

export const PI2: GuardRule = {
  id: "PI-2",
  why: "Whether a path is inside a folder is decided only by the folder rule (insideFolder, leavesFolder, realPathWithin): a name like `..cache` is inside, and a test on the text's first characters gets it wrong.",
  fix: "Use leavesFolder(relative(folder, path)) or realPathWithin(folder, path) from src/leaves-folder.ts.",
  find(project: Project): Hit[] {
    const hits: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      if (folderRuleFiles.has(fileOf(file))) continue;
      file.forEachDescendant(node => {
        if (Node.isCallExpression(node)) {
          const callee = node.getExpression();
          if (!Node.isPropertyAccessExpression(callee)) return;
          const name = callee.getName();
          const [first] = node.getArguments();
          if ((name === "startsWith" || name === "indexOf") && startsWithDotDot(first)) hits.push(hit(node));
          else if (name === "includes" && first && (Node.isStringLiteral(first) || Node.isNoSubstitutionTemplateLiteral(first)) && first.getLiteralText().includes("..")) hits.push(hit(node));
        } else if (Node.isBinaryExpression(node) && equality.has(node.getOperatorToken().getKind())) {
          const [left, right] = [node.getLeft(), node.getRight()];
          if ((isDotDot(left) && isFirstSegment(right)) || (isDotDot(right) && isFirstSegment(left))) hits.push(hit(node));
        }
      });
    }
    return hits;
  },
};

/** The spellings that name each file once: a RealPath's and a RepoPath's `pathIdentity`. */
const oneSpelling = new Set(["real", "repository"]);

/**
 * Whether `type` is a Set, ReadonlySet, Map or ReadonlyMap keyed by a string that may spell one file many ways: a plain
 * `string`, a LexicalPath, any other string type than RealPath and RepoPath, a union holding one, or a union of RealPath
 * and RepoPath, whose two spellings of one file are two keys. `at` is where the type is read.
 */
function keyedBySpelling(type: Type, at: Node): boolean {
  const name = type.getSymbol()?.getName() ?? type.getAliasSymbol()?.getName();
  if (!name || !["Set", "ReadonlySet", "Map", "ReadonlyMap"].includes(name)) return false;
  const [key] = type.getTypeArguments();
  if (key === undefined) return false;
  const kinds = (key.isUnion() ? key.getUnionTypes() : [key]).map(part => spellingOf(part, at));
  return kinds.includes("many") || new Set(kinds.filter(kind => kind !== "none")).size > 1;
}

/**
 * How a key of type `key` spells a file: by one of the spellings that name each file once (`real` or `repository`),
 * by one that may name it many ways (`many`), or not as a string (`none`).
 */
function spellingOf(key: Type, at: Node): string {
  if (!key.isIntersection()) return key.isString() ? "many" : "none";
  if (!key.getIntersectionTypes().some(part => part.isString())) return "none";
  const identity = key.getProperty("pathIdentity")?.getTypeAtLocation(at).getLiteralValue();
  return typeof identity === "string" && oneSpelling.has(identity) ? identity : "many";
}

/** The name a collection is stored under: its variable, property, parameter or assignment target. */
function storedName(node: Node): string | undefined {
  let at: Node = node;
  while (Node.isAsExpression(at.getParent()) || Node.isParenthesizedExpression(at.getParent()) || Node.isSatisfiesExpression(at.getParent())) at = at.getParentOrThrow();
  const holder = at.getParent();
  if (Node.isVariableDeclaration(holder) || Node.isPropertyDeclaration(holder) || Node.isPropertyAssignment(holder) || Node.isParameterDeclaration(holder)) return holder.getName();
  if (Node.isBinaryExpression(holder) && holder.getOperatorToken().getKind() === SyntaxKind.EqualsToken) return holder.getLeft().getText();
  return undefined;
}

export const PI3: GuardRule = {
  id: "PI-3",
  why: "A set or map of files that decides what a check counts is keyed by one spelling per file, RepoPath or RealPath, so one file reached two ways is counted once and none is dropped.",
  fix: "Key the collection by RepoPath (repositoryPath) or RealPath (realPathAsStored), and type it so: Set<RepoPath>, Map<RepoPath, …>.",
  find(project: Project): Hit[] {
    const hits: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      if (!keyedAreas.test(fileOf(file))) continue;
      file.forEachDescendant(node => {
        if (Node.isNewExpression(node) && ["Set", "Map"].includes(node.getExpression().getText())) {
          if (pathName.test(storedName(node) ?? "") && keyedBySpelling(node.getType(), node)) hits.push(hit(node));
        } else if ((Node.isParameterDeclaration(node) || Node.isPropertyDeclaration(node) || Node.isPropertySignature(node)) && node.getTypeNode() !== undefined) {
          if (pathName.test(node.getName()) && keyedBySpelling(node.getType(), node)) hits.push(hit(node, `${node.getName()}: ${node.getTypeNode()!.getText()}`));
        }
      });
    }
    return hits;
  },
};

/** Whether `node` names Node's platform separator: node:path's `sep`, `path.sep`, or win32's; never posix's `/`. */
function isPlatformSeparator(node: Node | undefined): boolean {
  if (!node) return false;
  if (Node.isIdentifier(node)) {
    const bound = importedAs(node);
    return bound !== undefined && pathModules.includes(bound.module) && bound.name === "sep";
  }
  if (!Node.isPropertyAccessExpression(node) || node.getName() !== "sep") return false;
  const target = node.getExpression();
  if (Node.isIdentifier(target)) {
    const bound = importedAs(target);
    return bound !== undefined && pathModules.includes(bound.module) && (bound.name === "*" || bound.name === "win32");
  }
  return Node.isPropertyAccessExpression(target) && target.getName() === "win32";
}

/** A regular expression or string that matches a backslash, as `/\\/g`, `/[\\/]/` or `"\\"` do. */
function matchesBackslash(node: Node | undefined): boolean {
  if (!node) return false;
  if (Node.isRegularExpressionLiteral(node)) return node.getLiteralText().includes("\\\\");
  if (Node.isStringLiteral(node)) return node.getLiteralText() === "\\";
  return false;
}

const isSlash = (node: Node | undefined) => !!node && (Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node)) && node.getLiteralText() === "/";

export const PI4: GuardRule = {
  id: "PI-4",
  why: "A path is shown and keyed with `/` between names only by repositoryPath, pathFrom or fromRelative, so Windows and POSIX name a file alike and nothing else rewrites separators by hand.",
  fix: "Use repositoryPath, pathFrom or shownPath from src/workflows/lib/repository-paths.ts.",
  find(project: Project): Hit[] {
    const hits: Hit[] = [];
    for (const file of project.getSourceFiles()) {
      if (separatorFiles.has(fileOf(file))) continue;
      file.forEachDescendant(node => {
        if (!Node.isCallExpression(node)) return;
        const callee = node.getExpression();
        if (!Node.isPropertyAccessExpression(callee)) return;
        const name = callee.getName();
        const [first, second] = node.getArguments();
        if ((name === "split" || name === "join") && (isPlatformSeparator(first) || (name === "split" && matchesBackslash(first)))) hits.push(hit(node));
        else if ((name === "replace" || name === "replaceAll") && matchesBackslash(first) && isSlash(second)) hits.push(hit(node));
      });
    }
    return hits;
  },
};

/** Every path-identity rule, in order. */
export const pathIdentityRules = [PI1, PI2, PI3, PI4];
