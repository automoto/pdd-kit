import { parse } from "@babel/parser";
import type { CallExpr, Node as ShNode, Word, WordPart } from "sh-syntax";
import { parse as parseShell } from "sh-syntax/sync";

/**
 * Static checks that stop raw POSIX process-group signals outside `src/process-group.ts` (JS/TS) and in shell scripts
 * (`*.sh`). Calling `process.kill(-pid, signal)` with `pid = 1` becomes `kill(-1)`, signalling every process the user
 * can signal; calling it with `0`, `NaN`, `undefined`, or `2 ** 32` becomes `kill(0)`, signalling the caller's own
 * process group.
 */

type Node = { type: string; loc?: { start: { line: number } } | null; [key: string]: unknown };

const processModules = new Set(["process", "node:process"]);
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";

function* nodes(node: unknown): Generator<Node> {
  if (Array.isArray(node)) {
    for (const item of node) yield* nodes(item);
    return;
  }
  if (typeof node !== "object" || node === null) return;
  if (isNode(node)) yield node;
  for (const [key, value] of Object.entries(node)) if (key !== "loc" && key !== "extra" && typeof value === "object") yield* nodes(value);
}

const stringOf = (node: unknown): string | undefined =>
  isNode(node) && node.type === "StringLiteral" ? node.value as string
    : isNode(node) && node.type === "TemplateLiteral" && (node.expressions as unknown[]).length === 0 ? (node.quasis as { value: { cooked: string } }[])[0]!.value.cooked
    : undefined;

const nameOf = (node: unknown): string | undefined => isNode(node) && node.type === "Identifier" ? node.name as string : undefined;
const memberName = (node: Node): string | undefined => node.computed ? stringOf(node.property) : nameOf(node.property);

const unwrap = (node: unknown): Node | undefined => {
  if (!isNode(node)) return undefined;
  if (node.type === "TSAsExpression" || node.type === "TSNonNullExpression" || node.type === "TSSatisfiesExpression" || node.type === "ParenthesizedExpression" || node.type === "TSTypeAssertion") {
    return unwrap(node.expression);
  }
  return node;
};

const loadedModule = (node: Node): string | undefined => {
  if (node.type === "ImportExpression") return stringOf(node.source);
  if (node.type !== "CallExpression") return undefined;
  const callee = unwrap(node.callee);
  if (callee && (callee.type === "Import" || nameOf(callee) === "require")) return stringOf((node.arguments as unknown[])[0]);
  return undefined;
};

/** Whether `node` evaluates to a literal number with value `<= 1`, `NaN`, `Infinity`, or `-Infinity`. */
const numericLiteral = (node: unknown): number | undefined => {
  const inner = unwrap(node);
  if (!inner) return undefined;
  if (inner.type === "NumericLiteral") return inner.value as number;
  if (inner.type === "UnaryExpression" && (inner.operator === "-" || inner.operator === "+")) {
    const operand = numericLiteral(inner.argument);
    if (operand !== undefined) return inner.operator === "-" ? -operand : operand;
  }
  return undefined;
};

const isUnsafePidExpr = (node: unknown, unsafeIds: ReadonlySet<string>): boolean => {
  const inner = unwrap(node);
  if (!inner) return false;
  if (inner.type === "UnaryExpression" && inner.operator === "-") return true;
  if (inner.type === "NullLiteral") return true;
  if (inner.type === "Identifier") {
    const name = inner.name as string;
    return name === "NaN" || name === "undefined" || name === "Infinity" || unsafeIds.has(name);
  }
  const literal = numericLiteral(inner);
  if (literal !== undefined) return !Number.isInteger(literal) || literal <= 1 || literal > 0x7fff_ffff;
  if (inner.type === "BinaryExpression") {
    const left = numericLiteral(inner.left);
    const right = numericLiteral(inner.right);
    if (inner.operator === "-" && left === 0) return true;
    if (inner.operator === "*" && ((left !== undefined && left <= 0) || (right !== undefined && right <= 0) || isUnsafePidExpr(inner.left, unsafeIds) || isUnsafePidExpr(inner.right, unsafeIds))) return true;
    if (left !== undefined && right !== undefined) {
      const value = inner.operator === "+" ? left + right
        : inner.operator === "-" ? left - right
        : inner.operator === "*" ? left * right
        : undefined;
      if (value !== undefined && (!Number.isInteger(value) || value <= 1 || value > 0x7fff_ffff)) return true;
    }
  }
  if (inner.type === "ConditionalExpression") {
    return isUnsafePidExpr(inner.consequent, unsafeIds) || isUnsafePidExpr(inner.alternate, unsafeIds);
  }
  return false;
};

/**
 * Finds raw process-group or invalid-PID `process.kill(...)` calls in a JS/TS file outside `src/process-group.ts`.
 * Returns `file:line: reason` entries.
 */
export function rawProcessGroupKills(file: string, text: string): string[] {
  if (!/\bkill\b/.test(text)) return [];
  const program = parse(text, { sourceType: "module", plugins: ["typescript"] }).program as unknown as Node;

  const processNames = new Set<string>(["process"]);
  const killNames = new Set<string>();
  const unsafePidIds = new Set<string>();

  const isProcess = (node: unknown): boolean => {
    const inner = unwrap(node);
    if (!inner) return false;
    if (inner.type === "Identifier") return processNames.has(inner.name as string);
    if (inner.type === "AwaitExpression") return isProcess(inner.argument);
    if (inner.type === "MemberExpression" || inner.type === "OptionalMemberExpression") {
      const obj = unwrap(inner.object);
      if (obj && obj.type === "Identifier" && obj.name === "globalThis" && memberName(inner) === "process") return true;
    }
    return processModules.has(loadedModule(inner) ?? "");
  };

  const isKillRef = (node: unknown): boolean => {
    const inner = unwrap(node);
    if (!inner) return false;
    if (inner.type === "Identifier") return killNames.has(inner.name as string);
    if (inner.type === "MemberExpression" || inner.type === "OptionalMemberExpression") {
      return memberName(inner) === "kill" && isProcess(inner.object);
    }
    if (inner.type === "CallExpression" || inner.type === "OptionalCallExpression") {
      const callee = unwrap(inner.callee);
      if (callee && (callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") && memberName(callee) === "bind" && isKillRef(callee.object)) {
        return true;
      }
    }
    return false;
  };

  // Resolve aliases to `process`, `process.kill`, and identifiers initialized to unsafe/negated PIDs to a fixed point.
  for (let size = -1; size !== processNames.size + killNames.size + unsafePidIds.size;) {
    size = processNames.size + killNames.size + unsafePidIds.size;
    for (const node of nodes(program)) {
      if (node.type === "ImportDeclaration" && processModules.has(stringOf(node.source) ?? "")) {
        for (const specifier of node.specifiers as Node[]) {
          const local = nameOf(specifier.local);
          if (!local) continue;
          if (specifier.type !== "ImportSpecifier") processNames.add(local);
          else {
            const imported = nameOf(specifier.imported) ?? stringOf(specifier.imported) ?? "";
            if (imported === "kill") killNames.add(local);
            if (imported === "default") processNames.add(local);
          }
        }
      }
      if (node.type !== "VariableDeclarator" && node.type !== "AssignmentExpression") continue;
      const [target, value] = node.type === "VariableDeclarator" ? [node.id as Node, node.init as Node | null] : [node.left as Node, node.right as Node];
      if (!value) continue;
      if (target.type === "Identifier") {
        const name = target.name as string;
        if (isProcess(value)) processNames.add(name);
        if (isKillRef(value)) killNames.add(name);
        if (isUnsafePidExpr(value, unsafePidIds)) unsafePidIds.add(name);
      }
      if (target.type === "ObjectPattern" && isProcess(value)) {
        for (const prop of target.properties as Node[]) {
          if (prop.type !== "ObjectProperty") continue;
          const key = (prop.computed ? stringOf(prop.key) : nameOf(prop.key) ?? stringOf(prop.key)) ?? "";
          if (key !== "kill") continue;
          const bound = prop.value as Node;
          const name = nameOf(bound.type === "AssignmentPattern" ? bound.left : bound);
          if (name) killNames.add(name);
        }
      }
    }
  }

  const found: string[] = [];
  for (const node of nodes(program)) {
    if (node.type !== "CallExpression" && node.type !== "OptionalCallExpression") continue;
    const args = node.arguments as Node[];
    const callee = unwrap(node.callee);
    if (!callee) continue;

    let pidArg: Node | undefined;
    if (isKillRef(callee)) {
      pidArg = args[0];
    } else if ((callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") && isKillRef(callee.object)) {
      const method = memberName(callee);
      if (method === "call") pidArg = args[1];
      else if (method === "apply" && args[1]?.type === "ArrayExpression") pidArg = (args[1].elements as (Node | null)[])[0] ?? undefined;
    } else if ((callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") && nameOf(callee.object) === "Reflect" && memberName(callee) === "apply" && isKillRef(args[0])) {
      if (args[2]?.type === "ArrayExpression") pidArg = (args[2].elements as (Node | null)[])[0] ?? undefined;
    } else {
      continue;
    }

    if (pidArg && isUnsafePidExpr(pidArg, unsafePidIds)) {
      found.push(`${file}:${node.loc?.start.line ?? 0}: raw process.kill with negated or unsafe pid; route through src/process-group.ts`);
    }
  }
  return found;
}

const wordLead = (word: Word): string => {
  const first = word.parts[0];
  if (!first) return "";
  if (first.type === "Lit") return first.value;
  if (first.type === "SglQuoted") return first.value;
  if (first.type === "DblQuoted") {
    const inner = first.parts[0];
    return inner?.type === "Lit" ? inner.value : "";
  }
  return "";
};

const exactWord = (word: Word): string | undefined => {
  let out = "";
  for (const part of word.parts as readonly WordPart[]) {
    if (part.type === "Lit") out += part.value;
    else if (part.type === "SglQuoted") out += part.value;
    else if (part.type === "DblQuoted") {
      for (const inner of part.parts) {
        if (inner.type !== "Lit") return undefined;
        out += inner.value;
      }
    } else return undefined;
  }
  return out;
};

function* walkSh(node: unknown): Generator<ShNode> {
  if (Array.isArray(node)) {
    for (const item of node) yield* walkSh(item);
    return;
  }
  if (typeof node !== "object" || node === null) return;
  if (typeof (node as { type?: unknown }).type === "string") yield node as ShNode;
  for (const value of Object.values(node)) if (typeof value === "object" && value !== null) yield* walkSh(value);
}

const lineAt = (text: string, byteOffset: number): number => Buffer.from(text).subarray(0, byteOffset).toString("utf8").split("\n").length;

const killWrapperValueFlags: Record<string, string> = {
  builtin: "",
  command: "",
  env: "uCS",
  exec: "a",
  sudo: "ughpUCDrtT",
};

/**
 * Finds unguarded shell `kill` calls targeting process groups (`kill -- -...`, `kill -SIG -...`) or literal PIDs
 * `0`, `1`, `-0`, `-1`.
 */
export function rawShellGroupKills(file: string, text: string): string[] {
  if (!/\bkill\b/.test(text)) return [];
  const ast = parseShell(text, { filepath: file });
  const found: string[] = [];
  for (const node of walkSh(ast)) {
    if (node.type !== "CallExpr") continue;
    const call = node as CallExpr;
    if (!call.args.length) continue;

    let cmdIdx = 0;
    while (cmdIdx < call.args.length) {
      const w = exactWord(call.args[cmdIdx]!);
      if (!w || killWrapperValueFlags[w] === undefined) break;
      const valueFlags = killWrapperValueFlags[w]!;
      cmdIdx++;
      while (cmdIdx < call.args.length) {
        const opt = exactWord(call.args[cmdIdx]!);
        const optLead = wordLead(call.args[cmdIdx]!);
        if (opt === "--") { cmdIdx++; break; }
        if (opt && opt.startsWith("-") && opt.length > 1) {
          cmdIdx++;
          if (opt.length === 2 && valueFlags.includes(opt[1]!)) cmdIdx++;
          continue;
        }
        if (w === "env" && /^[A-Za-z_][A-Za-z0-9_]*=/.test(optLead)) {
          cmdIdx++;
          continue;
        }
        break;
      }
    }
    if (cmdIdx >= call.args.length) continue;
    const cmd = exactWord(call.args[cmdIdx]!);
    if (cmd !== "kill" && cmd !== "/bin/kill" && cmd !== "/usr/bin/kill") continue;

    const rest = call.args.slice(cmdIdx + 1);
    let idx = 0;
    let sawEndOfOptions = false;
    // Skip kill's signal option(s) before targets: `-s SIG`, `-n NUM`, `--signal=SIG`, `-SIG`, or `--`.
    while (idx < rest.length) {
      const val = exactWord(rest[idx]!);
      if (val === "--") {
        sawEndOfOptions = true;
        idx++;
        break;
      }
      if (val === "-s" || val === "-n" || val === "--signal") {
        idx += 2;
        continue;
      }
      if (val && val.startsWith("--signal=")) {
        idx++;
        continue;
      }
      if (val === "-l" || val === "-L") {
        idx = rest.length;
        break;
      }
      // First `-...` before any target is kill's signal specifier (e.g. `-TERM`, `-9`, `-0`), EXCEPT `-1` with no more args.
      if (idx === 0 && val && /^-(?:[A-Za-z0-9]+)$/.test(val) && rest.length > 1) {
        idx++;
        continue;
      }
      break;
    }

    for (let t = idx; t < rest.length; t++) {
      const target = rest[t]!;
      const exact = exactWord(target);
      const lead = wordLead(target);
      const line = lineAt(text, call.args[cmdIdx]!.start);
      if (sawEndOfOptions && lead.startsWith("-")) {
        found.push(`${file}:${line}: shell kill targets a process group via -- -...`);
        break;
      }
      if (lead.startsWith("-")) {
        found.push(`${file}:${line}: shell kill targets a negative pid/process group`);
        break;
      }
      if (exact === "0" || exact === "1") {
        found.push(`${file}:${line}: shell kill targets literal pid ${exact}`);
        break;
      }
    }
  }
  return found;
}
