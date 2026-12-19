/** The decisions behind a /pdd-status file link: whether a link is made, and whether it opens in the default app or in VS Code. */

/** Whether `extension`, lowercase and without its dot, names a type that a default app opens to read on every system. */
export function readableType(extension: string): boolean {
  // A file link never opens a script or a program, which a click could run
  //@ ensures \result ==> (extension !== "" && extension !== "js" && extension !== "mjs" && extension !== "cjs" && extension !== "py" && extension !== "sh" && extension !== "cmd" && extension !== "bat" && extension !== "ps1" && extension !== "vbs" && extension !== "exe")
  //@ ensures \result <==> (extension === "md" || extension === "markdown" || extension === "txt" || extension === "json" || extension === "jsonc" || extension === "yaml" || extension === "yml" || extension === "toml" || extension === "lean" || extension === "tla" || extension === "cfg" || extension === "rs" || extension === "c" || extension === "h" || extension === "cs" || extension === "fst" || extension === "fsti" || extension === "ts" || extension === "tsx" || extension === "mts" || extension === "cts")
  return extension === "md" || extension === "markdown" || extension === "txt" || extension === "json" || extension === "jsonc" || extension === "yaml" || extension === "yml" || extension === "toml" || extension === "lean" || extension === "tla" || extension === "cfg" || extension === "rs" || extension === "c" || extension === "h" || extension === "cs" || extension === "fst" || extension === "fsti" || extension === "ts" || extension === "tsx" || extension === "mts" || extension === "cts";
}

/**
 * How a link to a project path opens: "file" in the default app, "vscode" in VS Code, or "" for none, so the path shows
 * as plain text. `canOpen` says something here opens a clicked link: the terminal, or the TUI's own opener when it
 * handles the mouse. `mode` is `PDD_KIT_FILE_LINKS` read as "file", "vscode" or "off"; `remote` says the files are on
 * another machine than the terminal; `inside` that the path stays in the project; `plain` that it holds no control
 * character; `folder` that it names a folder; `readable` that its type is one `readableType` accepts.
 */
export function linkKind(mode: string, canOpen: boolean, remote: boolean, inside: boolean, plain: boolean, folder: boolean, readable: boolean): string {
  // A path is a link only when something here opens it, it stays in the project with no control character, links are on and the files are here
  //@ ensures \result !== "" ==> (canOpen && mode !== "off" && !remote && inside && plain)
  //@ ensures \result === "vscode" <==> (canOpen && mode === "vscode" && !remote && inside && plain && !folder)
  //@ ensures \result === "file" <==> (canOpen && mode !== "vscode" && mode !== "off" && !remote && inside && plain && (folder || readable))
  //@ ensures \result === "" || \result === "file" || \result === "vscode"
  if (!canOpen || mode === "off" || remote || !inside || !plain) return "";
  if (mode === "vscode") return folder ? "" : "vscode";
  return folder || readable ? "file" : "";
}
