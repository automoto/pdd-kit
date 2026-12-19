/**
 * A step's file opened inside the /pdd-status panel: its text from the section the step points into, as Markdown the
 * host renders or as numbered lines, and the way out to the person's editor at that line.
 */
import { existsSync } from "node:fs";
import { join, win32 } from "node:path";

import { programAt, resolveProgram, spawnProgram, type ResolvedProgram } from "../program-launch.ts";
import { printedText } from "../workflows/lib/printed-path.ts";
import { columnsOf, splitColumns } from "./columns.ts";
import { readProjectFile } from "./progress-record.ts";
import type { StepFile } from "./step-files.ts";

/** The anchor GitHub gives a heading: lowercase, punctuation dropped, spaces as dashes. */
export const headingAnchor = (heading: string) => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").replace(/\s/g, "-");

/** The anchors of a Markdown file's headings, outside its code fences. */
export const headingAnchors = (markdown: string): Set<string> => new Set(headingLines(markdown).map(heading => heading.anchor));

/** Each heading of a Markdown file outside its code fences: its anchor and the line it is on, from 0. */
export function headingLines(markdown: string): { anchor: string; line: number }[] {
  const headings: { anchor: string; line: number }[] = [];
  let fence: string | undefined;
  markdown.split(/\r?\n/).forEach((line, at) => {
    const marks = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marks !== undefined) {
      if (fence === undefined) fence = marks;
      else if (marks[0] === fence[0] && marks.length >= fence.length) fence = undefined;
      return;
    }
    if (fence !== undefined) return;
    const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line)?.[1];
    if (heading !== undefined) headings.push({ anchor: headingAnchor(heading), line: at });
  });
  return headings;
}

/** A file read for the panel: from the line its anchor's heading is on (1 when it has none), to its end. */
export interface FileView { path: string; anchor?: string; text: string; firstLine: number }

const largest = 1 << 20;

export const isMarkdown = (path: string) => /\.(md|markdown)$/i.test(path);

/** `file` read from the project, from its anchor's heading on; undefined when it isn't there or can't be read. */
export async function readFileView(root: string, file: StepFile): Promise<FileView | undefined> {
  const text = await readProjectFile(root, join(root, file.path)).catch(() => undefined);
  if (text === undefined) return undefined;
  const whole = text.length > largest ? text.slice(0, largest) : text;
  const at = file.anchor === undefined || !isMarkdown(file.path) ? undefined : headingLines(whole).find(heading => heading.anchor === file.anchor)?.line;
  const shown = at === undefined ? whole : whole.split(/\r?\n/).slice(at).join("\n");
  return { path: file.path, ...file.anchor === undefined ? {} : { anchor: file.anchor }, text: shown, firstLine: (at ?? 0) + 1 };
}

/** How a file view is laid out: the host's Markdown renderer, and how many columns a piece of text takes on its screen. */
export interface FileLayout { renderMarkdown?: (text: string, width: number) => readonly string[]; measure?: (text: string) => number }

/**
 * A file view as lines `width` columns wide: Markdown through the host's renderer when it has one, any other text with
 * its line numbers, each line cut to the columns left beside them. Every control character but the line break is shown
 * as text first, Markdown included, so a file can't drive the terminal.
 */
export function fileViewLines(view: FileView, width: number, layout: FileLayout = {}): readonly string[] {
  const lines = view.text.replace(/\n$/, "").split(/\r?\n/).map(line => printedText(line.replaceAll("\t", "  ")));
  if (layout.renderMarkdown !== undefined && isMarkdown(view.path)) return layout.renderMarkdown(lines.join("\n"), width);
  const gutter = String(view.firstLine + lines.length - 1).length;
  const measure = layout.measure ?? columnsOf;
  return lines.flatMap((line, index) => {
    if (width < gutter + 4) return splitColumns(line, width, measure);
    const [first = "", ...rest] = splitColumns(line, width - gutter - 2, measure);
    return [[String(view.firstLine + index).padStart(gutter), first].join("  "), ...rest.map(more => [" ".repeat(gutter), more].join("  "))];
  });
}

export { splitColumns as cut };

/** VS Code's command on `platform`: on Windows, the `code.cmd` launcher its installer puts on PATH, by its absolute path. */
function codeCommand(env: NodeJS.ProcessEnv, platform: NodeJS.Platform, exists: (path: string) => boolean): ResolvedProgram | undefined {
  if (platform !== "win32") return resolveProgram("code", env, platform);
  const path = Object.entries(env).find(([name]) => name.toUpperCase() === "PATH")?.[1] ?? "";
  const launcher = path.split(";").filter(folder => /^[A-Za-z]:[\\/]/.test(folder)).map(folder => win32.join(folder, "code.cmd")).find(exists);
  return launcher === undefined ? resolveProgram("code", env, platform) : programAt(launcher, platform);
}

/** Opens `path` at `line` in VS Code when its `code` command is on PATH, or undefined when it isn't. */
export function vsCodeOpener(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, exists: (path: string) => boolean = existsSync): ((path: string, line: number) => void) | undefined {
  const code = codeCommand(env, platform, exists);
  if (code === undefined) return undefined;
  return (path, line) => {
    try {
      const child = spawnProgram(code, ["--goto", `${path}:${line}`], { detached: true, stdio: "ignore" });
      child.on("error", () => undefined);
      child.unref();
    } catch {
      return;
    }
  };
}
