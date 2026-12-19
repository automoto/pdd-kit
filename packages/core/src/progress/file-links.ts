/**
 * Links to a project's files that a terminal can open on a click, for the /pdd-status panel: `file://` URLs that open a
 * file in the person's default app, or `vscode://` URLs that open it in VS Code at a line.
 */
import { lstatSync } from "node:fs";
import { join, posix, win32 } from "node:path";
import { pathToFileURL } from "node:url";

import { leavesFolder } from "../leaves-folder.ts";
import { resolveProgram } from "../program-launch.ts";
import { repositoryPath } from "../workflows/lib/repository-paths.ts";
import { linkKind, readableType } from "./file-link-rules.ts";
import { headingLines } from "./file-view.ts";

/** The URL that opens the project file `path` (from the project's top, `/` between folders) at `line`, or undefined when it shouldn't be linked. */
export type FileLink = (path: string, line?: number) => string | undefined;

/** How links open: in the default app for the file's type, in VS Code at the line, or not at all. Set by `PDD_KIT_FILE_LINKS`. */
export type FileLinkMode = "file" | "vscode" | "off";

const controls = /[\u0000-\u001f\u007f-\u009f]/;

function fileLinkMode(env: NodeJS.ProcessEnv): FileLinkMode {
  const mode = env.PDD_KIT_FILE_LINKS?.trim().toLowerCase();
  return mode === "vscode" || mode === "off" ? mode : "file";
}

/** Whether the files are on another machine than the terminal that shows them: over SSH, in a Codespace or a dev container. */
const elsewhere = (env: NodeJS.ProcessEnv) => [env.SSH_CONNECTION, env.SSH_TTY, env.CODESPACES, env.REMOTE_CONTAINERS].some(value => value !== undefined && value !== "");

/**
 * Whether a TUI that handles the mouse itself can open a clicked link, as Atomic's and Pi's fullscreen modes do with the
 * system's opener: `open` on macOS and `rundll32` on Windows are always there, and on Linux, WSL included, it takes an
 * `xdg-open` on PATH.
 */
export function tuiOpensLinks(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): boolean {
  return platform === "darwin" || platform === "win32" || resolveProgram("xdg-open", env, platform) !== undefined;
}

/**
 * Links for the project at `root`. Whether a path gets a link, and which kind, is `linkKind`'s proved decision: none
 * when nothing here opens a clicked link (`canOpen`), `PDD_KIT_FILE_LINKS=off` or the files are on another machine,
 * never for a path that leaves the project or holds a control character, and in `file` mode never for a type a click
 * could run. A path without a link shows as plain text. In WSL, a `file` link goes through `wsl.localhost`, so a Windows
 * terminal can open it.
 */
export function fileLinker(root: string, canOpen: boolean, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): FileLink {
  const mode = fileLinkMode(env);
  const remote = elsewhere(env);
  const paths = platform === "win32" ? win32 : posix;
  const top = paths.resolve(root);
  const distro = platform === "linux" ? env.WSL_DISTRO_NAME?.trim() || undefined : undefined;
  return (path, line) => {
    const plain = path !== "" && !controls.test(top) && !controls.test(path) && !paths.isAbsolute(path) && !(platform === "win32" && path.includes(":"));
    const name = paths.basename(path);
    const folder = path.endsWith("/") || path.endsWith(paths.sep) || name === "." || name === "..";
    const absolute = paths.resolve(top, path);
    const inside = paths.relative(top, absolute);
    const within = !leavesFolder(inside) && !paths.isAbsolute(inside);
    const extension = paths.extname(absolute).slice(1).toLowerCase();
    const kind = linkKind(mode, canOpen, remote, within, plain, folder, readableType(extension));
    if (kind === "") return undefined;
    const url = pathToFileURL(folder && absolute !== top ? `${absolute}${paths.sep}` : absolute, { windows: platform === "win32" });
    if (kind === "vscode") {
      const at = `:${Math.max(1, Math.trunc(line ?? 1))}`;
      const location = url.host === "" ? url.pathname : `//${url.host}${url.pathname}`;
      return distro === undefined ? `vscode://file${location}${at}` : `vscode://vscode-remote/wsl+${encodeURIComponent(distro)}${location}${at}`;
    }
    const viaWindows = distro !== undefined && env.TERM_PROGRAM !== "vscode";
    return viaWindows ? `file://wsl.localhost/${encodeURIComponent(distro)}${url.pathname}` : url.href;
  };
}

export function projectTargets(root: string, link: FileLink | undefined): FileLink {
  return (path, line) => {
    if (link === undefined) return undefined;
    const requested = link(path, line);
    if (requested === undefined && link(`${path}/`) === undefined) return undefined;
    const target = repositoryPath(root, join(root, path));
    if (target === undefined) return undefined;
    try {
      const found = lstatSync(join(root, target));
      if (found.isDirectory()) return link(`${target}/`, line);
      if (!found.isFile() || requested === undefined || path.endsWith("/")) return undefined;
    } catch {
      return undefined;
    }
    return target === path ? requested : link(target, line);
  };
}

const inlineCodeOrLink = /`+[^`]*`+|(!?)\[((?:[^\]\\]|\\.)*)\]\(\s*(<[^<>]+>|(?:[^()\s<>]|\([^()\s<>]*\))+)(\s+(?:"[^"]*"|'[^']*'|\([^()]*\)))?\s*\)/g;

/**
 * Markdown `text` from the project file `from`, with each link to another place in the project pointing at the URL
 * `link` gives it, so a click opens it; a link `link` refuses keeps its words but loses the link. A path that starts
 * with `/` starts at the project's top, as on GitHub. Web links, images and code are left as they are. A link to a
 * heading of `text` opens at that heading's line, which `vscode` links use; `firstLine` is the line `text` starts on.
 */
export function linkedMarkdown(text: string, from: string, link: FileLink, firstLine = 1): string {
  const here = new Map(headingLines(text).map(heading => [heading.anchor, heading.line + firstLine]));
  const target = (href: string): string | undefined => {
    if (/^(?:file|vscode|[a-z]):/i.test(href)) return undefined;
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith("//")) return href;
    const [file = "", anchor] = href.split("#", 2);
    const named = decodeURIComponentSafe(file);
    if (controls.test(named)) return undefined;
    const path = file === "" ? from : named.startsWith("/") ? posix.normalize(named.slice(1)) : posix.normalize(posix.join(posix.dirname(from), named));
    const line = file === "" && anchor !== undefined ? here.get(anchor) : undefined;
    return link(path, line);
  };
  let fence: string | undefined;
  return text.split("\n").map(line => {
    const marks = /^\s*(`{3,}|~{3,})/.exec(line)?.[1];
    if (marks !== undefined) {
      if (fence === undefined) fence = marks;
      else if (marks[0] === fence[0] && marks.length >= fence.length) fence = undefined;
      return line;
    }
    if (fence !== undefined) return line;
    return line.replace(inlineCodeOrLink, (whole, image: string | undefined, words: string, destination: string, title = "") => {
      if (image !== "") return whole;
      const href = destination.startsWith("<") ? destination.slice(1, -1) : destination;
      const url = target(href);
      if (url === href) return whole;
      return url === undefined ? words : `[${words}](<${url}>${title})`;
    });
  }).join("\n");
}

function decodeURIComponentSafe(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
