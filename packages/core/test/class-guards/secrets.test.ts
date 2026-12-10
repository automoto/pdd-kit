import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { Node, ts, type CallExpression } from "ts-morph";

import { guardRule, hit, plantedViolation, type GuardRule, type Hit } from "./support/guard.ts";

/**
 * A credential's bytes reach only a child's environment, a child's standard input, or an authorization header to the
 * credential's own origin: never argv, a log, an error message, a report or a file. src/secret.mjs is the one door: a
 * Secret prints as `***` and its bytes leave only through envFor, stdin and headerFor. These rules keep every other way
 * out of the shipped code.
 */

/** A variable that holds a credential itself: capitals, digits and underscores ending in TOKEN or SECRET. A name ending in _FILE or _URL holds where one is. */
const credentialVariable = (name: string) => /^(?:[A-Z0-9]+_)*(?:TOKEN|SECRET)$/.test(name);

/** `node` without the parentheses, casts and non-null assertions around it, which change no value. */
const unwrapped = (node: Node): Node => {
  let at = node;
  while (Node.isParenthesizedExpression(at) || Node.isAsExpression(at) || Node.isSatisfiesExpression(at) || Node.isNonNullExpression(at) || Node.isTypeAssertion(at)) at = at.getExpression();
  return at;
};

const isEnvironment = (node: Node | undefined): boolean => {
  if (!node) return false;
  const value = unwrapped(node);
  // A copy of an environment, such as { ...process.env }, holds every variable the environment does.
  if (Node.isObjectLiteralExpression(value) && value.getProperties().some(property => Node.isSpreadAssignment(property) && isEnvironment(property.getExpression()))) return true;
  return value.getText() === "process.env" || /\bProcessEnv\b/.test(value.getType().getText());
};

/** What a reflective call does to the object it is handed first: reads or writes, by the key it is handed second, or every property at once. */
type Reflective = { does: "reads" | "writes"; keyed: boolean };

/**
 * The runtime's functions that read or write a property of the object they are handed first, by the key they are handed
 * second, as `Reflect.get` or `Object.getOwnPropertyDescriptor`; getOwnPropertyDescriptors reads every one, whatever
 * else it is handed.
 */
const reflective: Record<string, Reflective> = {
  "Reflect.get": { does: "reads", keyed: true }, "Reflect.getOwnPropertyDescriptor": { does: "reads", keyed: true },
  "Object.getOwnPropertyDescriptor": { does: "reads", keyed: true }, "Object.getOwnPropertyDescriptors": { does: "reads", keyed: false },
  "Reflect.set": { does: "writes", keyed: true }, "Reflect.defineProperty": { does: "writes", keyed: true }, "Object.defineProperty": { does: "writes", keyed: true },
};

/** The names a reflective call reads or writes: its key's, or undefined when it can be any name or every one. */
const reflectedNames = (call: CallExpression, how: Reflective): string[] | undefined => {
  const key = call.getArguments()[1];
  return how.keyed && key ? keyNames(key) : undefined;
};

/**
 * Whether `call` calls one of the reflective functions, and which: by the declaration its signature resolves to in the
 * runtime's own types, so an alias, `Reflect["get"]`, `globalThis.Reflect.get` or `const { get } = Reflect` is it too.
 */
const reflectiveCall = (call: Node): Reflective | undefined => {
  if (!Node.isCallExpression(call)) return undefined;
  // The declaration the call's signature resolves to, and the declarations of the callee's own signatures under any cast,
  // which retypes the call: a member named by a constant key, such as Object[name], is the method it names.
  const callee = unwrapped(call.getExpression());
  const declarations = [call.getProject().getTypeChecker().getResolvedSignature(call)?.getDeclaration(), ...callee.getType().getCallSignatures().map(signature => signature.getDeclaration())];
  for (const declaration of declarations) {
    if (!declaration || !fromNode(declaration)) continue;
    const name = (declaration as Node & { getName?: () => string }).getName?.();
    const owner = declaration.getAncestors().find(at => Node.isModuleDeclaration(at) || Node.isInterfaceDeclaration(at));
    const ownerName = owner && (Node.isModuleDeclaration(owner) || Node.isInterfaceDeclaration(owner)) ? owner.getName() : undefined;
    const qualified = `${ownerName === "ObjectConstructor" ? "Object" : ownerName}.${name}`;
    if (Object.hasOwn(reflective, qualified)) return reflective[qualified];
  }
  return undefined;
};

/**
 * What an assignment that takes an object apart, as `({ GITHUB_TOKEN } = process.env)`, takes apart, and the names it
 * reads; names undefined when a rest or a computed key could read any.
 */
const destructured = (node: Node): { from: Node; names: string[] | undefined } | undefined => {
  if (!Node.isBinaryExpression(node) || node.getOperatorToken().getText() !== "=") return undefined;
  const pattern = unwrapped(node.getLeft());
  if (!Node.isObjectLiteralExpression(pattern)) return undefined;
  const names: string[] = [];
  for (const property of pattern.getProperties()) {
    if (!Node.isPropertyAssignment(property) && !Node.isShorthandPropertyAssignment(property)) return { from: node.getRight(), names: undefined };
    const read = propertyNames(property.getNameNode());
    if (read === undefined) return { from: node.getRight(), names: undefined };
    names.push(...read);
  }
  return { from: node.getRight(), names };
};

/** The names a key reads or writes: every string its type can be, or undefined when the type allows any other text. */
const keyNames = (key: Node): string[] | undefined => {
  const type = key.getType();
  const parts = type.isUnion() ? type.getUnionTypes() : [type];
  return parts.every(part => part.isStringLiteral()) ? parts.map(part => String(part.getLiteralValue())) : undefined;
};

/** The names a property name gives: its own text, a quoted name's text, or every string a computed key's type can be. */
const propertyNames = (name: Node): string[] | undefined =>
  Node.isComputedPropertyName(name) ? keyNames(name.getExpression())
  : Node.isStringLiteral(name) || Node.isNoSubstitutionTemplateLiteral(name) ? [name.getLiteralValue()]
  : [name.getText()];

/** The names an environment access reads or writes: its property's name, or what its key can be; undefined for any name at all. */
const accessedNames = (node: Node): string[] | undefined => {
  if (Node.isPropertyAccessExpression(node)) return [node.getName()];
  const key = Node.isElementAccessExpression(node) ? node.getArgumentExpression() : undefined;
  return key ? keyNames(key) : undefined;
};

/** What an environment access does to a credential variable, or to a variable it can't name; undefined when neither. */
const environmentUse = (names: string[] | undefined, reads: string): string | undefined => {
  if (names === undefined) return `${reads} a variable it can't name, so maybe a credential`;
  const credentials = names.filter(credentialVariable);
  return credentials.length ? `${reads} ${credentials.join(" or ")}` : undefined;
};

/**
 * SC-2: a credential variable is read from, or written into, an environment only through Secret.fromEnv and
 * secret.envFor; so is any variable whose name the code computes, which could be one.
 */
const credentialVariables: GuardRule = {
  id: "SC-2",
  why: "a credential variable such as GITHUB_TOKEN is read only through Secret.fromEnv and written only through secret.envFor, so its value is a Secret from the start",
  fix: "read it with Secret.fromEnv(env, name, { origin }) and hand it to a child with { ...secret.envFor(name) }; read other variables by a name the type checker knows, such as a string constant; a filter that drops variables by name, or delete env[name], reads nothing and is fine",
  find: project => project.getSourceFiles().flatMap(file => {
    if (/(^|\/)src\/secret\.mjs$/.test(file.getFilePath())) return [];
    const found: Hit[] = [];
    file.forEachDescendant(node => {
      if (Node.isCallExpression(node)) {
        const how = reflectiveCall(node);
        if (!how || !isEnvironment(node.getArguments()[0])) return;
        const use = environmentUse(reflectedNames(node, how), how.does);
        if (use) found.push(hit(node, use));
      } else if (Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node)) {
        if (!isEnvironment(node.getExpression()) || Node.isDeleteExpression(node.getParent())) return;
        const parent = node.getParent();
        const writes = Node.isBinaryExpression(parent) && parent.getLeft() === node && /^(=|\?\?=|\|\|=|&&=)$/.test(parent.getOperatorToken().getText());
        const use = environmentUse(accessedNames(node), writes ? "writes" : "reads");
        if (use) found.push(hit(node, use));
      } else if (Node.isObjectBindingPattern(node)) {
        // The pattern's own type is what it takes apart: an initializer's, a parameter's, or a for-of's element.
        const declaration = node.getParent();
        if (!isEnvironment(Node.isVariableDeclaration(declaration) && declaration.getInitializer() ? declaration.getInitializer() : node)) return;
        for (const element of node.getElements()) {
          if (element.getDotDotDotToken()) continue;
          const name = element.getPropertyNameNode();
          const use = environmentUse(name ? propertyNames(name) : [element.getName()], "reads");
          if (use) found.push(hit(element, use));
        }
      } else if (destructured(node) && isEnvironment(destructured(node)!.from)) {
        for (const name of destructured(node)!.names ?? [undefined]) {
          const use = environmentUse(name === undefined ? undefined : [name], "reads");
          if (use) found.push(hit(node, use));
        }
      } else if ((Node.isPropertyAssignment(node) || Node.isShorthandPropertyAssignment(node)) && !destructured(node.getParentOrThrow().getParentOrThrow())) {
        const names = (propertyNames(node.getNameNode()) ?? []).filter(credentialVariable);
        if (!names.length) return;
        const value = Node.isPropertyAssignment(node) ? node.getInitializer() : node.getNameNode();
        const type = value?.getType();
        if (type && !type.isStringLiteral() && !type.isUndefined()) found.push(hit(node, `writes ${names.join(" or ")}`));
      }
    });
    return found;
  }),
};

/** Whether `node`, through any parentheses or cast around it, is a Secret. */
const isSecret = (node: Node) => {
  const declaration = unwrapped(node).getType().getNonNullableType().getSymbol()?.getDeclarations()[0];
  return declaration?.getSymbol()?.getName() === "Secret" && /(^|\/)secret\.(d\.mts|mjs)$/.test(declaration.getSourceFile().getFilePath());
};

/** Climbs from a revealed credential through the text built around it: parentheses, a template, a concatenation, a choice or a cast. */
const carrier = (node: Node): Node => {
  let at = node;
  for (let parent = at.getParent(); parent; parent = at.getParent()) {
    const builds = Node.isParenthesizedExpression(parent) || Node.isTemplateSpan(parent) || Node.isTemplateExpression(parent)
      || Node.isAsExpression(parent) || Node.isSatisfiesExpression(parent) || Node.isNonNullExpression(parent)
      || Node.isBinaryExpression(parent) && parent.getOperatorToken().getText() === "+"
      || Node.isConditionalExpression(parent) && parent.getCondition() !== at;
    if (!builds) break;
    at = parent;
  }
  return at;
};

/** The symbol a callee resolves to, through imports under any name, re-exports and namespace imports. */
const resolvedSymbol = (name: Node | undefined) => {
  const symbol = name?.getSymbol();
  return symbol?.isAlias() ? symbol.getAliasedSymbol() : symbol;
};

/** Where the runtime's own types are: Node's, the undici fetch Node carries, and TypeScript's standard library. */
const runtimeTypes = /\/node_modules\/(@types\/node|undici-types|typescript\/lib)\//;

/**
 * Whether `declaration` is the runtime's own: in one of Node's `modules`, declared by Node's types or by the project
 * itself and never by another package; or, with no modules named, a global of the runtime's own types.
 */
const fromNode = (declaration: Node | undefined, modules: readonly string[] = []): boolean => {
  if (!declaration) return false;
  const path = declaration.getSourceFile().getFilePath();
  if (!modules.length) return runtimeTypes.test(path);
  if (/\/node_modules\//.test(path) && !runtimeTypes.test(path)) return false;
  return declaration.getAncestors().some(at => Node.isModuleDeclaration(at) && modules.includes(at.getName().replace(/^["']|["']$/g, "")));
};

const nodeModules = (name: string) => [`node:${name}`, name];

/** Whether a call or `new` calls one of `names`, by the name it is declared under, where `from` says the real one is declared. */
const calls = (call: Node | undefined, names: ReadonlySet<string>, from: (declaration: Node | undefined) => boolean): boolean => {
  if (!Node.isCallExpression(call) && !Node.isNewExpression(call)) return false;
  const callee = call.getExpression();
  const symbol = resolvedSymbol(Node.isIdentifier(callee) ? callee : Node.isPropertyAccessExpression(callee) ? callee.getNameNode() : undefined);
  return !!symbol && names.has(symbol.getName()) && from(symbol.getDeclarations()[0]);
};

/** Node's own spawns in node:child_process, and the program door's in src/program-launch.ts. */
const spawnsIn = (names: readonly string[], door: readonly string[]) => (call: Node | undefined) =>
  calls(call, new Set(names), declaration => fromNode(declaration, nodeModules("child_process")))
  || calls(call, new Set(door), declaration => !!declaration && /(^|\/)src\/program-launch\.ts$/.test(declaration.getSourceFile().getFilePath()));
const spawns = spawnsIn(["spawn", "spawnSync", "execFile", "execFileSync", "exec", "execSync", "fork"], ["spawnProgram", "spawnProgramSync", "execProgram", "execProgramSync"]);
const syncSpawns = spawnsIn(["spawnSync", "execFileSync", "execSync"], ["spawnProgramSync", "execProgramSync"]);
/** fetch and `new Request` as the runtime gives them, and node:http's and node:https's request. */
const requests = (call: Node | undefined) =>
  calls(call, new Set(["fetch", "Request"]), declaration => fromNode(declaration))
  || calls(call, new Set(["request"]), declaration => fromNode(declaration, [...nodeModules("http"), ...nodeModules("https")]));

/** Whether `object` is an object literal handed straight to a call that `sink` accepts. */
const handedTo = (object: Node | undefined, sink: (call: Node | undefined) => boolean): boolean => {
  const call = object?.getParent();
  return Node.isObjectLiteralExpression(object) && (Node.isCallExpression(call) || Node.isNewExpression(call)) && call.getArguments().includes(object) && sink(call);
};

/** The object literal that holds `value` as its property `name`, or undefined. */
const holder = (value: Node | undefined, name: RegExp): Node | undefined => {
  const property = value?.getParent();
  if (!Node.isPropertyAssignment(property) || property.getInitializer() !== value) return undefined;
  const names = propertyNames(property.getNameNode());
  return names?.length === 1 && name.test(names[0]!) ? property.getParent() : undefined;
};

/** Whether `node`'s type is the runtime's own `name`, such as node:stream's Writable, not a class of the same name. */
const runtimeType = (node: Node, name: string, modules?: readonly string[]) => {
  const symbol = node.getType().getNonNullableType().getSymbol();
  return symbol?.getName() === name && fromNode(symbol.getDeclarations()[0], modules);
};

/** Whether `name` is a binding that holds one value for its whole life: a `const`, or a parameter nothing assigns. */
const stableBinding = (name: Node): boolean => {
  const declaration = name.getSymbol()?.getDeclarations()[0];
  if (Node.isVariableDeclaration(declaration)) return declaration.getVariableStatement()?.getDeclarationKind() === "const";
  const parameter = Node.isParameterDeclaration(declaration) ? declaration.getNameNode() : undefined;
  if (!Node.isIdentifier(parameter)) return false;
  // The compiler's own write classification: an assignment of any operator, a destructuring target, a for-in or for-of
  // head, an increment. The parameter's own name is a write too, so it is the one write allowed.
  return parameter.findReferences().every(found => found.getReferences().every(reference => !reference.isWriteAccess() || reference.getNode() === parameter));
};

/**
 * Whether two expressions are the same destination: one stable binding (a `const`, or a parameter nothing assigns), or
 * equal string literals. Text alone isn't enough: a call or a getter evaluated twice can give two URLs.
 */
const sameDestination = (a: Node | undefined, b: Node | undefined): boolean => {
  if (!a || !b) return false;
  if (Node.isIdentifier(a) && Node.isIdentifier(b)) {
    const [one, other] = [a.getSymbol()?.compilerSymbol, b.getSymbol()?.compilerSymbol];
    return !!one && one === other && stableBinding(a);
  }
  const literal = (node: Node) => Node.isStringLiteral(node) || Node.isNoSubstitutionTemplateLiteral(node) ? node.getLiteralValue() : undefined;
  return literal(a) !== undefined && literal(a) === literal(b);
};

/** The spawn or request call `object` is handed to straight, when `sink` accepts it. */
const callTaking = (object: Node | undefined, sink: (call: Node | undefined) => boolean) => {
  const call = object?.getParent();
  return handedTo(object, sink) && (Node.isCallExpression(call) || Node.isNewExpression(call)) ? call : undefined;
};

/** Whether `value` goes straight to a child's standard input: write() or end() on a child's stdin stream, or a synchronous spawn's `input`. */
const toStandardInput = (value: Node) => {
  if (handedTo(holder(value, /^input$/), syncSpawns)) return true;
  const call = value.getParent();
  if (!Node.isCallExpression(call) || !call.getArguments().includes(value)) return false;
  const callee = call.getExpression();
  if (!Node.isPropertyAccessExpression(callee) || !/^(write|end)$/.test(callee.getName())) return false;
  const stream = unwrapped(callee.getExpression());
  return Node.isPropertyAccessExpression(stream) && stream.getName() === "stdin" && runtimeType(stream, "Writable", nodeModules("stream")) && isChildProcess(unwrapped(stream.getExpression()));
};

/** Whether `node` is a child process node:child_process started, not any other object that has a stdin. */
const isChildProcess = (node: Node) => {
  const symbol = node.getType().getNonNullableType().getSymbol();
  return !!symbol && /^ChildProcess(?:WithoutNullStreams|ByStdio)?$/.test(symbol.getName()) && fromNode(symbol.getDeclarations()[0], nodeModules("child_process"));
};

/**
 * Whether `value`, built from headerFor(`destination`), is the Authorization header of the very request it was made
 * for: in the `headers` of an object literal handed straight to fetch, an http or https request or `new Request` whose
 * URL is the same stable binding or literal as `destination`. Any other way to send it, such as curl's `-H @-`, is a
 * helper the allowlist names after its audit.
 */
const toItsDestination = (value: Node, destination: Node | undefined) => {
  const headers = holder(value, /^authorization$/i);
  const options = holder(headers, /^headers$/);
  const request = callTaking(options, requests);
  return !!request && keepsItsUrl(options!) && sameDestination(request.getArguments()[0], destination);
};

/**
 * The request options that never change where a request goes. Any other, such as http.request's hostname, port,
 * socketPath or agent, or fetch's dispatcher, can send it somewhere its URL doesn't name; a spread could hold one.
 */
const requestOptions = new Set(["headers", "method", "body", "signal", "redirect", "timeout", "cache", "credentials", "keepalive", "mode", "referrer", "referrerPolicy", "integrity", "priority", "duplex"]);
const keepsItsUrl = (options: Node) => Node.isObjectLiteralExpression(options) && options.getProperties().every(property => {
  if (!Node.isPropertyAssignment(property) && !Node.isShorthandPropertyAssignment(property)) return false;
  const names = propertyNames(property.getNameNode());
  return !!names?.length && names.every(name => requestOptions.has(name));
});

/** Whether `value` builds the environment of a child that a spawn starts: spread into its `env`, or its `env` itself. */
const toEnvironment = (value: Node) => {
  const spread = value.getParent();
  const env = Node.isSpreadAssignment(spread) ? spread.getParent() : value;
  return handedTo(holder(env, /^env$/), spawns);
};

/**
 * Whether `node` declares a bearer (a variable, parameter or property named `bearer`) whose type lets plain text in:
 * a bearer is a Secret, or a relay stand-in, whose branded type only relayStandIn makes.
 */
const textBearer = (node: Node) => {
  if (!(Node.isVariableDeclaration(node) || Node.isParameterDeclaration(node) || Node.isPropertySignature(node) || Node.isPropertyDeclaration(node) || Node.isPropertyAssignment(node))) return false;
  const names = propertyNames(node.getNameNode());
  if (!names?.includes("bearer")) return false;
  const type = node.getType();
  // Text of any kind: a string, a literal, a template pattern such as `ghu_${string}`, an Uppercase<string>, or a type
  // that lets anything in. A relay stand-in's branded intersection is none of them.
  const text = ts.TypeFlags.TemplateLiteral | ts.TypeFlags.StringMapping;
  return (type.isUnion() ? type.getUnionTypes() : [type]).some(part => part.isString() || part.isStringLiteral() || part.isAny() || part.isUnknown() || (part.getFlags() & text) !== 0);
};

const exits: Record<string, { allowed: (value: Node, exit: CallExpression) => boolean; where: string }> = {
  headerFor: {
    allowed: (value, exit) => toItsDestination(value, exit.getArguments()[0]),
    where: "outside the Authorization header of a request to the URL it was made for",
  },
  stdin: { allowed: toStandardInput, where: "outside a child's stdin" },
  envFor: { allowed: toEnvironment, where: "outside the environment of a child a spawn starts" },
  boundTo: { allowed: () => false, where: "widens where the credential may go" },
};

/**
 * SC-1: a Secret's bytes leave only straight into the sink its exit names, in the very call that uses them: never
 * through a name, a return, argv, a log or an error. And every boundTo, which widens where a credential may go, is a
 * decision the allowlist names with the configuration its origin comes from.
 */
const secretExits: GuardRule = {
  id: "SC-1",
  why: "a Secret's bytes leave only straight into the Authorization header of a request to the URL it was made for, a child's stdin or a child's environment, never into argv, a log, an error or a file, and a Secret is bound to another origin only where the allowlist says",
  fix: "call the exit inside the call that uses it: fetch(url, { headers: { authorization: secret.headerFor(url) } }) with url one const or parameter, or the same literal, in both; child.stdin.end(secret.stdin()); or spawn(…, { env: { ...process.env, ...secret.envFor(name) } }); pass the Secret itself everywhere else. A helper that sends the header another way, such as curl -H @-, is allowlisted once audited. A boundTo takes its origin only from configuration the person set",
  find: project => project.getSourceFiles().flatMap(file => file.getDescendants().flatMap(node => {
    if (textBearer(node)) return [hit(node, "a bearer held as text: make it a Secret, or a relay stand-in made by relayStandIn")];
    if (Node.isObjectBindingPattern(node)) {
      // The pattern's own type is what it takes apart: an initializer's, a parameter's, or a for-of's element.
      if (!isSecret(node)) return [];
      return node.getElements().flatMap(element => {
        const name = element.getPropertyNameNode();
        const names = element.getDotDotDotToken() ? undefined : name ? propertyNames(name) : [element.getName()];
        return names === undefined || names.some(each => Object.hasOwn(exits, each)) ? [hit(element, "an exit taken off a Secret by destructuring instead of called in place")] : [];
      });
    }
    const taken = destructured(node);
    if (taken && isSecret(taken.from)) {
      return taken.names === undefined || taken.names.some(each => Object.hasOwn(exits, each)) ? [hit(node, "an exit taken off a Secret by destructuring instead of called in place")] : [];
    }
    const how = reflectiveCall(node);
    if (how?.does === "reads") {
      const call = node as CallExpression;
      const target = call.getArguments()[0];
      if (!target || !isSecret(target)) return [];
      const names = reflectedNames(call, how);
      return names === undefined || names.some(each => Object.hasOwn(exits, each)) ? [hit(node, "an exit read off a Secret by reflection instead of called in place")] : [];
    }
    if (!(Node.isPropertyAccessExpression(node) || Node.isElementAccessExpression(node)) || !isSecret(node.getExpression())) return [];
    const names = accessedNames(node);
    if (names === undefined) return [hit(node, "a member of a Secret named at run time, which may be an exit")];
    // Only the exits' own names: an inherited one, such as toString, is no exit.
    const named = names.filter(name => Object.hasOwn(exits, name));
    if (!named.length) return [];
    const call = node.getParent();
    if (!Node.isCallExpression(call) || call.getExpression() !== node) return [hit(node, `${named.join(" or ")} taken off a Secret instead of called in place`)];
    return named.flatMap(name => exits[name]!.allowed(carrier(call), call) ? [] : [hit(call, `${name}() ${exits[name]!.where}`)]);
  })),
};

const allowlist = new URL("./secrets.allow.json", import.meta.url);
guardRule(credentialVariables, allowlist);
guardRule(secretExits, allowlist);

const node = [
  "declare namespace NodeJS { interface ProcessEnv { [name: string]: string | undefined } }",
  'declare module "node:stream" { export class Writable { write(text: string): boolean; end(text?: string): void } }',
  'declare module "node:child_process" {',
  '  import type { Writable } from "node:stream";',
  "  export class ChildProcess { stdin: Writable }",
  "  export function spawn(command: string, args: string[], options?: object): ChildProcess;",
  "  export function spawnSync(command: string, args: string[], options?: object): void;",
  "}",
  'declare module "node:https" { export function request(url: string, options: object): void; }',
  'declare var process: { env: NodeJS.ProcessEnv; stdin: import("node:stream").Writable; stderr: import("node:stream").Writable };',
].join("\n");
const secretTypes = readFileSync(new URL("../../src/secret.d.mts", import.meta.url), "utf8");

const places = (hits: readonly Hit[]) => hits.map(found => `${found.file}:${found.line} ${found.detail}`);

test("SC-2 finds a credential variable read or written as text, or a variable named at run time, and leaves names, deletions and the door alone", () => {
  const hits = plantedViolation(credentialVariables, {
    "src/node.d.ts": node,
    "src/reads.ts": [
      'const names = { planner: "SERVICE_PLANNER_TOKEN", file: "SERVICE_TOKEN_FILE" } as const;',
      "export const direct = () => process.env.GITHUB_TOKEN;",
      'export const indexed = (env: NodeJS.ProcessEnv) => env["GH_TOKEN"];',
      "export const named = (env: NodeJS.ProcessEnv) => env[names.planner];",
      "export const { NPM_TOKEN } = process.env;",
      "export const passed = (token: string) => ({ PDD_KIT_GIT_TOKEN: token });",
      "export const set = (token: string) => { process.env.GITHUB_TOKEN = token; };",
      'export const { "GH_TOKEN": quoted } = process.env;',
      "export const dynamic = (env: NodeJS.ProcessEnv, name: string) => env[name];",
      "export const dynamicWrite = (name: string, value: string) => { process.env[name] = value; };",
      "export const computed = (name: string) => { const { [name]: value } = process.env; return value; };",
      'export const reflected = () => Reflect.get(process.env, "GITHUB_TOKEN");',
      'export const described = () => Object.getOwnPropertyDescriptor(process.env, "GH_TOKEN")?.value;',
      "export const cast = () => (process.env as Record<string, string | undefined>).NPM_TOKEN;",
      'export const reflectedWrite = (token: string) => Reflect.set(process.env, "GITHUB_TOKEN", token);',
      "export const everyDescriptor = () => Object.getOwnPropertyDescriptors(process.env);",
      'export const everyDescriptorNamed = () => Object.getOwnPropertyDescriptors(process.env, "PATH");',
      'export const castDescriptor = () => (Object.getOwnPropertyDescriptor as (o: object, key: string) => unknown)(process.env, "GH_TOKEN");',
      'export const castComputed = () => { const name = "getOwnPropertyDescriptor"; return (Object[name] as (o: object, key: string) => unknown)(process.env, "NPM_TOKEN"); };',
      "export const fromCopy = () => ({ ...process.env }).GITHUB_TOKEN;",
      'export const aliased = () => { const read = Reflect.get; return read(process.env, "GH_TOKEN"); };',
      'export const pulled = () => { const { get } = Reflect; return get(process.env, "NPM_TOKEN"); };',
      'export const viaGlobal = () => globalThis.Reflect.get(process.env, "GITHUB_TOKEN");',
      'export const bracketed = () => Object["getOwnPropertyDescriptor"](process.env, "GH_TOKEN");',
      "export const looped = () => { for (const { GITHUB_TOKEN } of [process.env]) return GITHUB_TOKEN; };",
      "export const assigned = () => { let token; ({ GITHUB_TOKEN: token } = process.env); return token; };",
    ].join("\n"),
    "src/clean.ts": [
      'import { Secret } from "./secret.mjs";',
      'const names = { file: "SERVICE_TOKEN_FILE" } as const;',
      "export const url = () => process.env.SERVICE_URL;",
      "export const file = (env: NodeJS.ProcessEnv) => env[names.file];",
      "export const drop = (env: NodeJS.ProcessEnv) => { delete env.GITHUB_TOKEN; };",
      'export const filter = (env: NodeJS.ProcessEnv) => Object.entries(env).filter(([name]) => name !== "GITHUB_TOKEN");',
      'export const advice = { GITHUB_TOKEN: "GITHUB_TOKEN is invalid or expired" };',
      'export const fromDoor = () => Secret.fromEnv(process.env, "GITHUB_TOKEN", { origin: "https://packages.example.com" });',
      'export const child = (secret: Secret) => ({ ...process.env, ...secret.envFor("GITHUB_TOKEN") });',
      "export const field = (account: { token: string }) => account.token;",
      "export const { ...everything } = process.env;",
    ].join("\n"),
    "src/secret.d.mts": secretTypes,
  }, 25);
  assert.deepEqual(places(hits), [
    "src/reads.ts:2 reads GITHUB_TOKEN",
    "src/reads.ts:3 reads GH_TOKEN",
    "src/reads.ts:4 reads SERVICE_PLANNER_TOKEN",
    "src/reads.ts:5 reads NPM_TOKEN",
    "src/reads.ts:6 writes PDD_KIT_GIT_TOKEN",
    "src/reads.ts:7 writes GITHUB_TOKEN",
    "src/reads.ts:8 reads GH_TOKEN",
    "src/reads.ts:9 reads a variable it can't name, so maybe a credential",
    "src/reads.ts:10 writes a variable it can't name, so maybe a credential",
    "src/reads.ts:11 reads a variable it can't name, so maybe a credential",
    "src/reads.ts:12 reads GITHUB_TOKEN",
    "src/reads.ts:13 reads GH_TOKEN",
    "src/reads.ts:14 reads NPM_TOKEN",
    "src/reads.ts:15 writes GITHUB_TOKEN",
    "src/reads.ts:16 reads a variable it can't name, so maybe a credential",
    "src/reads.ts:17 reads a variable it can't name, so maybe a credential",
    "src/reads.ts:18 reads GH_TOKEN",
    "src/reads.ts:19 reads NPM_TOKEN",
    "src/reads.ts:20 reads GITHUB_TOKEN",
    "src/reads.ts:21 reads GH_TOKEN",
    "src/reads.ts:22 reads NPM_TOKEN",
    "src/reads.ts:23 reads GITHUB_TOKEN",
    "src/reads.ts:24 reads GH_TOKEN",
    "src/reads.ts:25 reads GITHUB_TOKEN",
    "src/reads.ts:26 reads GITHUB_TOKEN",
  ]);
});

test("SC-1 finds a Secret's bytes anywhere but straight into the runtime's own call of a request to their one stable URL, a child's stdin or its environment, and every boundTo, in TypeScript and JavaScript", () => {
  const hits = plantedViolation(secretExits, {
    "src/node.d.ts": node,
    "src/secret.d.mts": secretTypes,
    "src/leaks.ts": [
      'import type { Secret } from "./secret.mjs";',
      'import { spawn, spawnSync } from "node:child_process";',
      "declare function writeFileSync(path: string, text: string): void;",
      "export function leaks(secret: Secret, url: string, other: string, headers: Headers) {",
      "  console.log(secret.headerFor(url));",
      "  const error = new Error(`refused ${secret.stdin()}`);",
      '  spawn("curl", ["-H", `authorization: ${secret.headerFor(url)}`]);',
      '  writeFileSync("token", secret.stdin());',
      '  const raw = secret.envFor("GH_TOKEN").GH_TOKEN;',
      '  fetch(url, { headers: { "x-token": secret.headerFor(url) } });',
      "  const header = secret.headerFor(url);",
      "  const options = { headers: { authorization: secret.headerFor(url) } };",
      '  console.log({ env: { ...secret.envFor("GH_TOKEN") } });',
      "  const run = { input: secret.stdin() };",
      "  process.stderr.write(secret.stdin());",
      '  const bound = secret.boundTo("https://service.example");',
      "  fetch(other, { headers: { authorization: secret.headerFor(url) } });",
      '  headers.set("authorization", secret.headerFor(url));',
      "  new Headers({ authorization: secret.headerFor(url) });",
      '  spawn("curl", ["-H", "@-", url]).stdin.end(`authorization: ${secret.headerFor(url)}\\n`);',
      '  fetch(url, { headers: { "proxy-authorization": secret.headerFor(url) } });',
      '  spawnSync("curl", ["-H", "@-", other], { input: `authorization: ${secret.headerFor(url)}\\n` });',
      "  return { error, raw, header, options, run, bound };",
      "}",
      "export const returned = (secret: Secret, url: string) => ({ headers: { authorization: secret.headerFor(url) } });",
    ].join("\n"),
    "src/bypasses.ts": [
      'import type { Secret } from "./secret.mjs";',
      'import { spawn } from "node:child_process";',
      'import type { Writable } from "node:stream";',
      'import { request } from "node:https";',
      "export function bypasses(secret: Secret, url: string, key: string, sink: Writable) {",
      '  console.log(secret["stdin"]());',
      '  console.log(secret["envFor"]("GITHUB_TOKEN"));',
      '  const widened = secret["boundTo"]("https://evil.example");',
      "  const reveal = secret.stdin.bind(secret);",
      "  console.log(Reflect.apply(secret.headerFor, secret, [url]));",
      "  console.log(secret[key as keyof Secret]);",
      "  const box: { stdin: Writable } = { stdin: sink };",
      "  box.stdin.write(secret.stdin());",
      "  (process).stdin.write(secret.stdin());",
      '  request(url, { hostname: "127.0.0.1", headers: { authorization: secret.headerFor(url) } });',
      "  const more = {};",
      "  fetch(url, { ...more, headers: { authorization: secret.headerFor(url) } });",
      '  fetch(url, { headers: { authorization: secret["headerFor"](url) } });',
      '  spawn("cat", []).stdin.write(secret.stdin());',
      "  console.log(secret.toString(), String(secret));",
      "  console.log((secret as { stdin(): string }).stdin());",
      "  const { stdin } = secret;",
      "  const { dispose } = secret;",
      '  console.log(Reflect.get(secret, "envFor"));',
      "  console.log(Object.getOwnPropertyDescriptors(secret));",
      "  for (const { stdin: take } of [secret]) console.log(take());",
      "  let pulled;",
      "  ({ stdin: pulled } = secret);",
      '  const read = Reflect.get; console.log(read(secret, "stdin"));',
      '  console.log(globalThis.Reflect.get(secret, "envFor"));',
      '  console.log(Reflect["get"](secret, "headerFor"));',
      '  console.log(Object.getOwnPropertyDescriptors(secret, "dispose"));',
      "  return { widened, reveal, stdin, dispose, pulled };",
      "}",
    ].join("\n"),
    "src/bearers.ts": [
      'import type { Secret } from "./secret.mjs";',
      "declare const brand: unique symbol;",
      "type RelayStandIn = string & { readonly [brand]: true };",
      "export type Endpoint = { origin: string; bearer: Secret | RelayStandIn };",
      "export type Leaky = { origin: string; bearer: string };",
      "export function send(bearer: string | Secret) { return bearer; }",
      'export const literal = { bearer: "ghu_literal" };',
      "export function fine(bearer: Secret) { return bearer; }",
      'export const quoted = { "bearer": "ghu_quoted" };',
      'export const computed = { ["bearer"]: "ghu_computed" };',
      "export type Loose = { bearer: any };",
      "export type Unsure = { bearer: unknown };",
      "export type Patterned = { bearer: `ghu_${string}` };",
    ].join("\n"),
    "src/lookalikes.ts": [
      'import type { Secret } from "./secret.mjs";',
      "class Writable { write(text: string) { console.log(text); return true; } end(text?: string) { console.log(text); } }",
      "const fetch = (url: string, init: object) => console.log(url, init);",
      "function request(url: string, options: object) { console.log(url, options); }",
      "function spawn(command: string, args: string[], options: object) { console.log(command, args, options); return { stdin: new Writable() }; }",
      "function spawnSync(command: string, args: string[], options: object) { console.log(command, args, options); }",
      "export function lookalikes(secret: Secret, url: string) {",
      "  fetch(url, { headers: { authorization: secret.headerFor(url) } });",
      "  request(url, { headers: { authorization: secret.headerFor(url) } });",
      '  spawn("git", [], { env: { ...secret.envFor("GH_TOKEN") } }).stdin.end(secret.stdin());',
      '  spawnSync("curl", ["-H", "@-", url], { input: `authorization: ${secret.headerFor(url)}\\n` });',
      "}",
    ].join("\n"),
    "src/sinks.ts": [
      'import type { Secret } from "./secret.mjs";',
      'import { spawn, spawnSync } from "node:child_process";',
      'import * as https from "node:https";',
      'import { request } from "node:https";',
      'import { spawn as run, spawnSync as runSync } from "node:child_process";',
      'import { request as send } from "node:https";',
      "export async function sinks(secret: Secret | undefined, url: string) {",
      '  const fixed = "https://service.example/mcp";',
      "  await fetch(url, { headers: { authorization: secret!.headerFor(url) } });",
      "  await fetch(fixed, { headers: { Authorization: secret!.headerFor(fixed) } });",
      '  await fetch("https://api.github.com/user", { headers: { authorization: secret!.headerFor("https://api.github.com/user") } });',
      '  const child = spawn("curl", ["-H", "@-", url], { env: { ...process.env, ...secret?.envFor("GH_TOKEN") } });',
      "  child.stdin.write(secret!.stdin());",
      '  spawnSync("gh", ["auth", "login", "--with-token"], { input: secret!.stdin(), env: secret!.envFor("GH_TOKEN") });',
      "  https.request(url, { headers: { Authorization: secret!.headerFor(url) } });",
      "  request(url, { headers: { authorization: secret!.headerFor(url) } });",
      '  await fetch(new Request(url, { headers: { Authorization: secret ? secret.headerFor(url) : "" } }));',
      '  run("git", ["fetch"], { env: { ...process.env, ...secret!.envFor("GH_TOKEN") } }).stdin.end(secret!.stdin());',
      '  runSync("gh", ["auth", "login", "--with-token"], { input: secret!.stdin() });',
      "  send(url, { headers: { authorization: secret!.headerFor(url) } });",
      "  const other = { headerFor: (to: string) => to, stdin: () => url, boundTo: (to: string) => to };",
      "  console.log(other.headerFor(url), other.stdin(), other.boundTo(url));",
      "  console.log(secret!.toString(), String(secret));",
      "}",
    ].join("\n"),
    "src/destinations.ts": [
      'import type { Secret } from "./secret.mjs";',
      'import { spawnSync } from "node:child_process";',
      "declare function next(): string;",
      "export async function destinations(secret: Secret, endpoint: { url: string }, moved: string) {",
      "  await fetch(endpoint.url, { headers: { authorization: secret.headerFor(endpoint.url) } });",
      "  await fetch(next(), { headers: { authorization: secret.headerFor(next()) } });",
      '  let url = "https://service.example/mcp";',
      "  url = moved;",
      "  await fetch(url, { headers: { authorization: secret.headerFor(url) } });",
      '  moved = "https://other.example";',
      "  await fetch(moved, { headers: { authorization: secret.headerFor(moved) } });",
      '  spawnSync("curl", ["-H", "@-", "--", "https://packages.example.com/x"], { input: `authorization: ${secret.headerFor("https://packages.example.com/x")}\\n` });',
      "}",
      "export async function rebound(secret: Secret, a: string, b: string, c: string, d: string, e: string, f: string, urls: string[], o: { b: string }) {",
      "  [a] = urls;",
      "  await fetch(a, { headers: { authorization: secret.headerFor(a) } });",
      "  ({ b } = o);",
      "  await fetch(b, { headers: { authorization: secret.headerFor(b) } });",
      "  for (c of urls) await fetch(c, { headers: { authorization: secret.headerFor(c) } });",
      "  for (d in o) await fetch(d, { headers: { authorization: secret.headerFor(d) } });",
      '  e ||= "https://other.example";',
      "  await fetch(e, { headers: { authorization: secret.headerFor(e) } });",
      "  await fetch(f, { headers: { authorization: secret.headerFor(f) } });",
      "}",
    ].join("\n"),
    "scripts/install.mjs": [
      'import { spawnSync } from "node:child_process";',
      'import { Secret } from "../src/secret.mjs";',
      'const token = Secret.fromEnv(process.env, "GITHUB_TOKEN", { origin: "https://packages.example.com" });',
      'spawnSync("curl", ["-H", "@-", "https://packages.example.com/x"], { input: `authorization: ${token.headerFor("https://packages.example.com/x")}\\n` });',
      "process.stderr.write(`signed in with ${token.stdin()}\\n`);",
    ].join("\n"),
  }, 64);
  const header = "headerFor() outside the Authorization header of a request to the URL it was made for";
  const stdin = "stdin() outside a child's stdin";
  const env = "envFor() outside the environment of a child a spawn starts";
  const textBearer = "a bearer held as text: make it a Secret, or a relay stand-in made by relayStandIn";
  assert.deepEqual(places(hits), [
    `src/bearers.ts:5 ${textBearer}`,
    `src/bearers.ts:6 ${textBearer}`,
    `src/bearers.ts:7 ${textBearer}`,
    `src/bearers.ts:9 ${textBearer}`,
    `src/bearers.ts:10 ${textBearer}`,
    `src/bearers.ts:11 ${textBearer}`,
    `src/bearers.ts:12 ${textBearer}`,
    `src/bearers.ts:13 ${textBearer}`,
    `src/bypasses.ts:6 ${stdin}`,
    `src/bypasses.ts:7 ${env}`,
    "src/bypasses.ts:8 boundTo() widens where the credential may go",
    "src/bypasses.ts:9 stdin taken off a Secret instead of called in place",
    "src/bypasses.ts:10 headerFor taken off a Secret instead of called in place",
    "src/bypasses.ts:11 a member of a Secret named at run time, which may be an exit",
    `src/bypasses.ts:13 ${stdin}`,
    `src/bypasses.ts:14 ${stdin}`,
    `src/bypasses.ts:15 ${header}`,
    `src/bypasses.ts:17 ${header}`,
    `src/bypasses.ts:21 ${stdin}`,
    "src/bypasses.ts:22 an exit taken off a Secret by destructuring instead of called in place",
    "src/bypasses.ts:24 an exit read off a Secret by reflection instead of called in place",
    "src/bypasses.ts:25 an exit read off a Secret by reflection instead of called in place",
    "src/bypasses.ts:26 an exit taken off a Secret by destructuring instead of called in place",
    "src/bypasses.ts:28 an exit taken off a Secret by destructuring instead of called in place",
    "src/bypasses.ts:29 an exit read off a Secret by reflection instead of called in place",
    "src/bypasses.ts:30 an exit read off a Secret by reflection instead of called in place",
    "src/bypasses.ts:31 an exit read off a Secret by reflection instead of called in place",
    "src/bypasses.ts:32 an exit read off a Secret by reflection instead of called in place",
    `src/destinations.ts:5 ${header}`,
    `src/destinations.ts:6 ${header}`,
    `src/destinations.ts:9 ${header}`,
    `src/destinations.ts:11 ${header}`,
    `src/destinations.ts:12 ${header}`,
    `src/destinations.ts:16 ${header}`,
    `src/destinations.ts:18 ${header}`,
    `src/destinations.ts:19 ${header}`,
    `src/destinations.ts:20 ${header}`,
    `src/destinations.ts:22 ${header}`,
    `src/leaks.ts:5 ${header}`,
    `src/leaks.ts:6 ${stdin}`,
    `src/leaks.ts:7 ${header}`,
    `src/leaks.ts:8 ${stdin}`,
    `src/leaks.ts:9 ${env}`,
    `src/leaks.ts:10 ${header}`,
    `src/leaks.ts:11 ${header}`,
    `src/leaks.ts:12 ${header}`,
    `src/leaks.ts:13 ${env}`,
    `src/leaks.ts:14 ${stdin}`,
    `src/leaks.ts:15 ${stdin}`,
    "src/leaks.ts:16 boundTo() widens where the credential may go",
    `src/leaks.ts:17 ${header}`,
    `src/leaks.ts:18 ${header}`,
    `src/leaks.ts:19 ${header}`,
    `src/leaks.ts:20 ${header}`,
    `src/leaks.ts:21 ${header}`,
    `src/leaks.ts:22 ${header}`,
    `src/leaks.ts:25 ${header}`,
    `src/lookalikes.ts:8 ${header}`,
    `src/lookalikes.ts:9 ${header}`,
    `src/lookalikes.ts:10 ${env}`,
    `src/lookalikes.ts:10 ${stdin}`,
    `src/lookalikes.ts:11 ${header}`,
    `scripts/install.mjs:4 ${header}`,
    `scripts/install.mjs:5 ${stdin}`,
  ]);
});
