import { closeSync, constants, fstatSync, lstatSync, openSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const SECTIONS: readonly string[] = ["Breaking Changes", "Added", "Changed", "Fixed", "Removed", "Security"];

export function readChangelogFile(path: string): string | undefined {
  let fd;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  } catch (error) {
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return undefined;
    throw error;
  }
  try {
    const opened = fstatSync(fd, { bigint: true });
    // Windows has no O_NOFOLLOW. Check the name against the open file before reading its descriptor.
    const named = lstatSync(path, { bigint: true, throwIfNoEntry: false });
    if (!opened.isFile() || !named?.isFile() || opened.dev !== named.dev || opened.ino !== named.ino) return undefined;
    return readFileSync(fd, "utf8");
  } finally {
    closeSync(fd);
  }
}

export function changelogDirectories(root: string): string[] {
  const directories = [""];
  for (const group of ["packages", "apps"]) {
    const parent = join(root, group);
    if (!lstatSync(parent, { throwIfNoEntry: false })?.isDirectory()) continue;
    for (const name of readdirSync(parent).sort()) {
      if (lstatSync(join(parent, name)).isDirectory()) directories.push(`${group}/${name}`);
    }
  }
  return directories;
}

/** GitHub notifies users mentioned in release prose. Keep profile links and quote literal handles as code. */
export function releaseMarkdown(text: string): string {
  let fence = "";
  let indented = false;
  return text.split("\n").map((line, index, lines) => {
    const marker = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && marker === line.trim()) fence = "";
      return line;
    }
    indented = /^(?: {4}|\t)/.test(line) && (indented || !lines[index - 1]?.trim());
    if (indented) return line;
    if (marker) {
      fence = marker;
      return line;
    }
    const tokens = /(`+)(?!`).*?\1(?!`)|(?<=\])\([^\s)]*\)|https?:\/\/[^\s<>]+|\[@([\w-]+)\](?=\(https:\/\/github\.com\/\2\/?\))|(?<![\w@])@[\w-]+(?:\/[\w.-]*\w(?:@[\w.^~+-]*\w)?)?/gi;
    return line.replace(tokens, (token, _ticks, credit) => {
      if (credit) return `[${credit}]`;
      return token.startsWith("@") ? `\`${token}\`` : token;
    });
  }).join("\n");
}

/** The root changelog supplies the summary. Each package contributes its entries for this exact version. */
export function buildReleaseNotes(version: string, changelogs: readonly string[]): string {
  let summary = "";
  const sections = new Map<string, Map<string, string>>();
  for (const [index, changelog] of changelogs.entries()) {
    const release = changelog.replaceAll("\r\n", "\n").split(/^## /m).slice(1).find(block => block.startsWith(`[${version}]`));
    if (!release) continue;
    const [intro = "", ...blocks] = release.split("\n").slice(1).join("\n").split(/^### /m);
    if (index === 0) summary = intro.trim();
    for (const block of blocks) {
      const [heading = "", ...lines] = block.split("\n");
      const title = heading.trim();
      const entries = lines.join("\n").trim();
      if (!entries) continue;
      const current = sections.get(title) ?? new Map<string, string>();
      for (const entry of entries.split(/\n(?=[*-] )/)) {
        const key = entry.replace(/\s+/g, " ").trim();
        if (!current.has(key)) current.set(key, entry);
      }
      sections.set(title, current);
    }
  }
  const ordered = [...new Set([...SECTIONS, ...sections.keys()])];
  const details = ordered.flatMap(title => {
    const entries = sections.get(title);
    return entries ? [`### ${title}\n\n${[...entries.values()].join("\n")}`] : [];
  }).join("\n\n");
  if (!summary || !details) return releaseMarkdown(summary || details);
  return releaseMarkdown(`${summary}\n\n<details>\n<summary>Full changelog</summary>\n\n${details}\n\n</details>`);
}
