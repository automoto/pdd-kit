import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { posix, relative, resolve, sep } from "node:path";
import { test } from "node:test";

import * as core from "../packages/core/src/index.ts";
import { registry } from "../packages/core/src/backends/registry.ts";
import { headingAnchors, markdownLinks } from "./support/skills.ts";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(resolve(root, file), "utf8");
const inventory = read("research/migration-coverage.md").split("## Public inventory")[1]!;
const operations = [...inventory.matchAll(/^\| \[`([^`]+)`\].*? \| `([^`]+)` \| \[Plan\]\(\.\.\/plans\/(.+?)\) \| \[Research\]\((.+?)\) \|$/gm)]
  .map(([, source, name, plan, research]) => ({ source: source!, name: name!, plan: plan!, research: research! }));
const paths = new Set(operations.map(op => op.plan));
const trees = { plans: "__plan__.md", research: "__research__.md" };
const modules = new Set(["."]);
for (const file of paths) {
  for (let dir = posix.dirname(file); dir !== "."; dir = posix.dirname(dir)) modules.add(dir);
}

function documents(tree: string) {
  return readdirSync(resolve(root, tree), { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(root, resolve(entry.parentPath, entry.name)).split(sep).join("/"));
}

const pages = new Map(Object.keys(trees).flatMap(documents).map(file => {
  const text = read(file);
  const links = markdownLinks(text).filter(link => !/^[a-z][a-z+.-]*:/i.test(link.target)).map(({ target, line }) => {
    const [path, anchor] = decodeURIComponent(target).split("#");
    return { file: path ? posix.join(posix.dirname(file), path) : file, anchor, line };
  });
  return [file, { text, links, headings: headingAnchors(text) }] as const;
}));

function destinations(file: string) {
  const page = pages.get(file);
  assert.ok(page, `Missing ${file}`);
  return page.links.map(link => link.file);
}

function requiresLink(file: string, target: string) {
  assert.ok(destinations(file).includes(target), `${file} needs a link to ${target}`);
}

test("the two trees cover the public inventory once, under the source owner", () => {
  assert.equal(operations.length, paths.size, "duplicate operation path");
  const owners = new Set<string>();
  for (const { source, name, plan, research } of operations) {
    assert.equal(plan, research);
    const owner = source.replace("/src/", "/").replace("/.plugin-root/", "/").replace(/\.[^.]+$/, "").replace(/\/index$/, "");
    const hostEntry = source.includes("/.plugin-root/") && !source.endsWith("/index.ts");
    const module = hostEntry || source.startsWith(".github/workflows/") || source.endsWith("/SKILL.md") ? posix.dirname(owner) : owner;
    assert.equal(posix.dirname(plan), module, source);
    const id = `${module}:${name}`;
    assert.ok(!owners.has(id), `Duplicate ${id}`);
    owners.add(id);
    const page = pages.get(`plans/${plan}`)!;
    assert.ok(page.text.includes(`# \`${name}\` Specification`), plan);
    assert.equal(page.text.match(/^## \d+\. /gm)?.length, 1, plan);
    assert.ok(pages.get(`research/${research}`)!.text.startsWith(`# \`${name}\`:`), research);
    assert.ok(page.links.some(link => link.file === `research/${research}` && link.anchor === "proof-strategy"), plan);
    requiresLink(`plans/${plan}`, source);
    requiresLink(`research/${research}`, source);
  }
  const names = new Set(operations.map(op => op.name));
  const aliases: Record<string, string> = { runAstGrep: "ast_grep", runSetup: "pdd-kit setup", runUninstall: "pdd-kit uninstall" };
  const expected = Object.entries(core).filter(([, value]) => typeof value === "function").map(([name]) => name);
  for (const file of ["packages/natives/index.d.ts", "packages/natives/binding.d.mts", "packages/setup/src/index.ts", "packages/setup/src/uninstall.ts"]) {
    for (const match of read(file).matchAll(/^export (?:declare |async )?function (\w+)/gm)) expected.push(match[1]!);
  }
  for (const name of expected) assert.ok(names.has(aliases[name] ?? name), `Missing ${name}`);
  for (const backend of registry) {
    for (const command of [...Object.keys(backend.tools), "knowledge", "ready"]) {
      const full = `pdd-kit tool ${backend.id} ${command}`;
      assert.notEqual(names.has(full), names.has(`pdd-kit tool <backend> ${command}`), `Expected one owner for ${full}`);
    }
  }
  const hosts = ["Claude Code", "Droid", "Gemini CLI", "Atomic", "Pi", "OpenCode", "OpenCode 2", "Copilot CLI"];
  for (const command of ["Amp pdd-status", "pdd-status", ...hosts.map(host => `${host} /pdd-status`)]) {
    assert.ok(names.has(command), `Missing ${command}`);
  }
  for (const command of ["record", "plans", "ref", "open", "show", "watch", "hook", "status-line"]) {
    assert.ok(names.has(`pdd-kit tool progress ${command}`), `Missing progress ${command}`);
  }
  for (const method of read("packages/core/src/mcp/server.ts").matchAll(/(?:case |message\.method === )"([^"]+)"/g)) {
    assert.ok(names.has(method[1]!), `Missing MCP ${method[1]}`);
  }
});

test("each index leads to its immediate children, local operations and shared references", () => {
  for (const [tree, index] of Object.entries(trees)) {
    const other = tree === "plans" ? "research" : "plans";
    for (const mod of modules) {
      const file = posix.join(tree, mod, index);
      requiresLink(file, posix.join(other, mod, trees[other]));
      if (mod !== ".") {
        const parent = posix.join(tree, posix.dirname(mod), index);
        requiresLink(file, parent);
        requiresLink(parent, file);
      }
      const local = destinations(file).filter(path => posix.dirname(path) === posix.dirname(file));
      const listed = local.map(path => path.slice(tree.length + 1)).filter(path => paths.has(path));
      assert.deepEqual(listed, [...paths].filter(path => posix.dirname(path) === mod), file);
      for (const path of listed) {
        requiresLink(`${tree}/${path}`, file);
        requiresLink(`${tree}/${path}`, `${other}/${path}`);
      }
    }
    const seen = new Set([`${tree}/${index}`]);
    for (const page of seen) {
      for (const next of destinations(page)) if (next.startsWith(`${tree}/`) && pages.has(next)) seen.add(next);
    }
    const shared = new Set<string>();
    for (const [file, { text }] of pages) {
      if (!file.startsWith(`${tree}/`)) continue;
      assert.ok(seen.has(file), `Orphan: ${file}`);
      const path = file.slice(tree.length + 1);
      assert.ok(file.endsWith(".md") && !["plan.md", "decisions.md", trees[other]].includes(posix.basename(file)), file);
      if (file.startsWith("research/packages/core/progress/agent-evidence/")) continue;
      assert.ok(modules.has(posix.dirname(path)), `Unexpected module: ${path}`);
      if (posix.basename(path) === index || paths.has(path)) continue;
      assert.doesNotMatch(text, /^Status:|^## Proof strategy$/m, `Unlisted operation: ${file}`);
      assert.ok(!shared.has(text), `Duplicate shared page: ${file}`);
      shared.add(text);
      requiresLink(posix.join(posix.dirname(file), index), file);
    }
  }
});

test("local links and headings resolve in both documentation trees", () => {
  const broken: string[] = [];
  for (const [page, { text, links }] of pages) {
    assert.doesNotMatch(text, /#LNone|\.pdd-kit\/plans\/|plan\.assets\//, page);
    for (const { file, anchor, line } of links) {
      if (!existsSync(resolve(root, file)) || (anchor && !pages.get(file)?.headings.has(anchor))) {
        broken.push(`${page}:${line} → ${file}${anchor ? `#${anchor}` : ""}`);
      }
    }
  }
  assert.deepEqual(broken, []);
});
