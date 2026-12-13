import { lstatSync, readdirSync } from "node:fs";
import { join, posix } from "node:path";

import { resolveProgram, spawnProgramSync } from "../packages/core/src/program-launch.ts";
import { completeNulList } from "../packages/core/src/readers/changelog-changes.ts";
import { printedPath } from "../packages/core/src/workflows/lib/printed-path.ts";
import { changelogDirectories, readChangelogFile, SECTIONS } from "./build-release-notes.ts";

const unreleased = "## [Unreleased]";

interface Fragment {
  path: string;
  sections: Map<string, string[]>;
}

export function parseFragment(text: string, path: string): Fragment {
  const sections = new Map<string, string[]>();
  let entries: string[] | undefined;
  let continuing = false;
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const where = `${printedPath(path)}:${index + 1}`;
    if (line.includes("\r")) throw new Error(`${where}: a carriage return that doesn't end a line.`);
    if (line.startsWith("### ")) {
      const title = line.slice(4).trim();
      if (!SECTIONS.includes(title)) throw new Error(`${where}: "### ${title}" isn't a changelog section. Use one of: ${SECTIONS.join(", ")}.`);
      if (sections.has(title)) throw new Error(`${where}: "### ${title}" appears twice; put its entries under one heading.`);
      entries = [];
      sections.set(title, entries);
      continuing = false;
    } else if (line.startsWith("#")) {
      throw new Error(`${where}: a fragment holds only "### <Section>" headings and "- " entries, not "${line}".`);
    } else if (!line.trim()) {
      continuing = false;
    } else if (!entries) {
      throw new Error(`${where}: text before the first "### <Section>" heading.`);
    } else if (line.startsWith("- ")) {
      entries.push(line);
      continuing = true;
    } else if (continuing) {
      entries[entries.length - 1] += `\n${line}`;
    } else {
      throw new Error(`${where}: a line that isn't part of a "- " entry.`);
    }
  }
  if (!sections.size) throw new Error(`${printedPath(path)}: no "### <Section>" heading with entries.`);
  for (const [title, lines] of sections) {
    if (!lines.length) throw new Error(`${printedPath(path)}: "### ${title}" has no "- " entries.`);
  }
  return { path, sections };
}

export function addToUnreleased(changelog: string, fragments: readonly Fragment[]): string {
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  if (eol === "\r\n" && /(?<!\r)\n/.test(changelog)) throw new Error("the changelog mixes CRLF and LF line ends.");
  if (/\r(?!\n)/.test(changelog)) throw new Error("the changelog has a carriage return that doesn't end a line.");
  const lines = changelog.split(eol);
  const start = lines.indexOf(unreleased);
  if (start < 0) throw new Error(`the changelog has no "${unreleased}" heading.`);
  let end = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  if (end < 0) end = lines.length;

  const sections = new Map<string, string[]>();
  let current: string[] | undefined;
  for (const line of lines.slice(start + 1, end)) {
    if (line.startsWith("### ")) {
      const title = line.slice(4).trim();
      current = sections.get(title) ?? [];
      sections.set(title, current);
    } else if (line.trim()) {
      if (!current) throw new Error(`text under "${unreleased}" before its first "###" heading.`);
      if (line.startsWith("- ") || !current.length) current.push(line);
      else current[current.length - 1] += `${eol}${line}`;
    }
  }
  for (const fragment of fragments) {
    for (const [title, entries] of fragment.sections) {
      const block = sections.get(title) ?? [];
      for (const entry of entries) {
        const text = entry.replaceAll("\n", eol);
        if (!block.includes(text)) block.push(text);
      }
      sections.set(title, block);
    }
  }
  const body = [unreleased, ""];
  for (const title of new Set([...SECTIONS, ...sections.keys()])) {
    const entries = sections.get(title);
    if (entries) body.push(`### ${title}`, "", ...entries, "");
  }
  return [...lines.slice(0, start), ...body, ...lines.slice(end)].join(eol);
}

const message = (error: unknown) => error instanceof Error ? error.message : String(error);

export function checkFragments(root: string) {
  const problems: string[] = [];
  const collected: { file: string; text: string; paths: string[] }[] = [];
  for (const directory of changelogDirectories(root)) {
    const folder = posix.join(directory, "changelog.d");
    const stat = lstatSync(join(root, folder), { throwIfNoEntry: false });
    if (!stat) continue;
    if (!stat.isDirectory()) {
      problems.push(`${printedPath(folder)}: expected a directory, not a file or link.`);
      continue;
    }
    const paths = readdirSync(join(root, folder)).filter(name => name.endsWith(".md") && !name.startsWith("."))
      .sort().map(name => `${folder}/${name}`);
    if (!paths.length) continue;
    const file = posix.join(directory, "CHANGELOG.md");
    let changelog;
    try {
      changelog = readChangelogFile(join(root, file));
    } catch (error) {
      problems.push(`${printedPath(file)}: ${message(error)}`);
      continue;
    }
    if (changelog === undefined) {
      problems.push(`${printedPath(folder)}: this package has no CHANGELOG.md file to collect into.`);
      continue;
    }
    const fragments: Fragment[] = [];
    for (const path of paths) {
      try {
        const text = readChangelogFile(join(root, path));
        if (text === undefined) throw new Error(`${printedPath(path)}: expected a file, not a directory or link.`);
        fragments.push(parseFragment(text, path));
      } catch (error) {
        problems.push(message(error));
      }
    }
    if (fragments.length !== paths.length) continue;
    try {
      const text = addToUnreleased(changelog, fragments);
      collected.push({ file, text, paths });
    } catch (error) {
      problems.push(`${printedPath(file)}: ${message(error)}`);
    }
  }
  return { problems, collected };
}

export async function collectFragments(root: string): Promise<string[]> {
  const { collected, problems } = checkFragments(root);
  if (problems.length) throw new Error(problems.join("\n"));
  if (!collected.length) return [];
  const { containedFolder } = await import("../packages/core/src/backends/contained-writes.ts");
  const checkout = await containedFolder(root);
  try {
    for (const { file, text, paths } of collected) {
      await checkout.replace(join(root, file), Buffer.from(text));
      for (const path of paths) await checkout.remove(join(root, path));
    }
    return collected.flatMap(batch => batch.paths);
  } finally {
    checkout.close();
  }
}

export function packagesMissingFragments(changed: readonly string[]): string[] {
  const touched = new Set<string>();
  const noted = new Set<string>();
  for (const path of changed) {
    const workspace = /^(?:packages|apps)\/[^/]+(?=\/)/.exec(path)?.[0] ?? "";
    const rest = workspace ? path.slice(workspace.length + 1) : path;
    if (rest === "CHANGELOG.md" || /^changelog\.d\/[^.][^/]*\.md$/.test(rest)) noted.add(workspace);
    if (/^(src|bin)\//.test(rest) || (!workspace && /^scripts\/install\./.test(rest)) ||
        (workspace === "apps/skills" && rest.startsWith("core/")) ||
        (workspace.startsWith("apps/") && /^(?:[^/]+\.tsx?$|\.plugin-root\/(?!skills\/))/.test(rest))) {
      touched.add(workspace);
    }
  }
  return [...touched].filter(workspace => !noted.has(workspace)).sort();
}

function remind(root: string, base: string) {
  const git = resolveProgram("git");
  const result = git && spawnProgramSync(git, ["diff", "--name-only", "-z", "--no-renames", "--end-of-options", base, "HEAD", "--"], {
    cwd: root, env: { ...process.env, LC_ALL: "C" },
  });
  if (result?.status !== 0) {
    console.warn("::warning title=Changelog::Couldn't compare the base with HEAD. Check whether your changes need a changelog fragment.");
    return;
  }
  const changed = completeNulList(result.stdout);
  if ("problems" in changed) {
    for (const problem of changed.problems) console.warn(`::warning title=Changelog::Couldn't read git diff: ${problem}.`);
    return;
  }
  for (const workspace of packagesMissingFragments(changed.records)) {
    const folder = posix.join(workspace, "changelog.d");
    console.log(`::warning title=Changelog::If users can notice this change, add ${printedPath(folder)}/<name>.md (see AGENTS.md, Changelog).`);
  }
}

async function main(args: string[]) {
  const root = join(import.meta.dirname, "..");
  const [command, option, base] = args;
  if (command === "check" && args.length === 1) {
    const { collected, problems } = checkFragments(root);
    if (problems.length) throw new Error(problems.join("\n"));
    console.log(`${collected.flatMap(batch => batch.paths).length} changelog fragment(s) can be collected.`);
  } else if (command === "collect" && args.length === 1) {
    const moved = await collectFragments(root);
    console.log(moved.length ? `Collected ${moved.length} fragment(s):` : "No changelog fragments to collect.");
    for (const path of moved) console.log(`  ${printedPath(path)}`);
  } else if (command === "remind" && args.length === 3 && option === "--base" && base) {
    remind(root, base);
  } else {
    console.error("Usage: node scripts/changelog-fragments.ts check | collect | remind --base <ref>");
    process.exitCode = 2;
  }
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(message(error));
    process.exitCode = 1;
  }
}
