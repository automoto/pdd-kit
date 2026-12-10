#!/usr/bin/env node
// Prints the source files of PAL's Pulse library, one per line, in an order that checks each after the library's own
// modules it depends on. It reads the dependency rules that F*'s `--dep full` writes, the .depend that pulse/Makefile
// includes, so the order is the one make would follow. Before ordering, it stops unless the .depend holds exactly one
// rule for each .fst and .fsti file in its folder, no other rule, and no dependency on a module without a rule: so no
// module ships without its .checked file, and none is checked before a module it depends on.
//
//   node check-order.mjs <.depend>
import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const depend = process.argv[2];
const rules = readFileSync(depend, "utf8").replace(/\\\r?\n/g, " ").split(/\r?\n/);
const checked = /^_cache[\\/](\S+)\.checked:(.*)$/;
const dependsOn = new Map();
const twice = [];
for (const rule of rules) {
  const match = checked.exec(rule);
  if (!match) continue;
  if (dependsOn.has(match[1])) twice.push(match[1]);
  dependsOn.set(match[1], [...match[2].matchAll(/(?:^|\s)_cache[\\/](\S+)\.checked(?=\s|$)/g)].map(found => found[1]));
}
const sources = readdirSync(dirname(resolve(depend))).filter(name => /\.fsti?$/.test(name));
const missing = sources.filter(name => !dependsOn.has(name));
const unknown = [...dependsOn.keys()].filter(name => !sources.includes(name));
const unruled = [...new Set([...dependsOn.values()].flat().filter(name => !dependsOn.has(name)))];
if (sources.length === 0 || twice.length > 0 || missing.length > 0 || unknown.length > 0 || unruled.length > 0) {
  throw new Error(`${depend} doesn't hold exactly one rule for each of the library's ${sources.length} source files: ` +
    `more than one rule for ${twice.join(", ") || "none"}; no rule for ${missing.join(", ") || "none"}; ` +
    `a rule for a file not in the folder ${unknown.join(", ") || "none"}; a dependency with no rule ${unruled.join(", ") || "none"}`);
}
const order = [];
const state = new Map();
const visit = name => {
  if (state.get(name) === "done") return;
  if (state.get(name) === "visiting") throw new Error(`the library's modules depend on each other in a cycle through ${name}`);
  state.set(name, "visiting");
  for (const dependency of dependsOn.get(name)) visit(dependency);
  state.set(name, "done");
  order.push(name);
};
for (const name of [...dependsOn.keys()].sort()) visit(name);
process.stdout.write(`${order.join("\n")}\n`);
