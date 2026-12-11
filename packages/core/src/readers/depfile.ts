import { resolve } from "node:path";

import { ruleNames, unescapeName } from "./depfile-names.ts";
import { printedText } from "../workflows/lib/printed-path.ts";

/** A dependency file read whole: the files its rule names, and each line it holds that can't be read as Make rules. */
export type Depfile = { records: string[]; unread: string[] };

/** Where a line's targets end: the first colon no backslash escapes with a blank or the line's end after it, so a drive letter's (`C:\`) never ends them. */
const separator = /(?<!\\):(?:\s|$)/;

/**
 * The files a compiler opened, from the dependency file `-MD -MF` had it write: every prerequisite of its rule, read
 * from `cwd`, Make's escapes undone; and each line that isn't what GCC or clang write. A `#line` directive or line marker
 * renames lines, never what the compiler opened.
 *
 * GCC and clang write one rule with prerequisites, the file they compiled first, and with -MP an empty rule for each
 * header after it ("header.h:"), which names no prerequisite. A line that isn't a rule, a rule with no target, a first
 * rule that names nothing, a second rule with prerequisites, a backslash that escapes nothing, a `$` that isn't Make's
 * `$$` escape, and a file with no rule at all are unread, so what the compiler opened can't be told from it. The first
 * rule's names are split and unescaped by depfile-names.ts.
 */
export function readDepfile(dependencies: string, cwd: string): Depfile {
  const unread: string[] = [];
  const lines = dependencies.replace(/\\\r?\n/g, " ").split(/\r?\n/).filter(line => line.trim());
  const rules = lines.filter(line => separator.test(line));
  unread.push(...lines.filter(line => !separator.test(line)).map(line => `"${printedText(line.trim())}" isn't a rule`));
  unread.push(...rules.filter(line => !line.slice(0, line.search(separator)).trim()).map(line => `"${printedText(line.trim())}" names no target`));
  const [first, ...rest] = rules.map(line => line.slice(line.search(separator) + 1));
  if (first === undefined) unread.push("it holds no rule");
  unread.push(...rest.filter(rule => rule.trim()).map(rule => `a second rule names "${printedText(rule.trim())}"`));
  const files: string[] = [];
  const named = ruleNames(first ?? "");
  // GCC and clang name the file they compiled first, so a first rule that names nothing isn't one they wrote.
  if (first !== undefined && !named.names.length) unread.push("its first rule names no prerequisite");
  if (named.dangling) unread.push(`its first rule holds "\\", a backslash that escapes nothing`);
  for (const name of named.names) {
    if (/\$(?!\$)/.test(name.replace(/\$\$/g, ""))) unread.push(`"${printedText(name)}" holds a $ that isn't Make's $$ escape`);
    else files.push(resolve(cwd, unescapeName(name)));
  }
  return { records: files, unread };
}
