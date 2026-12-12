/** `git rev-parse --show-toplevel` prints one path. On Unix even a final CR or LF can be part of its name. */
export function readGitRoot(output: string): string | undefined {
  return output.replace(process.platform === "win32" ? /\r?\n$/ : /\n$/, "") || undefined;
}
