/**
 * The file a program reads as empty, and the one to name wherever pdd-kit hands git or another tool a file to read
 * nothing from or write nothing to: Windows' NUL device by that name, and /dev/null elsewhere. Never Node's
 * `os.devNull`, which on Windows is `\\.\nul`: Git for Windows refuses that path ("unable to access '\\.\nul':
 * Invalid argument") as a configuration or grafts file, which ended every git command a Windows session ran. `platform`
 * is Node's `process.platform` or one like it.
 */
export function nullFile(platform: string): string {
  // The empty file pdd-kit names is NUL on Windows and /dev/null on every other platform
  //@ ensures platform === "win32" ==> \result === "NUL"
  //@ ensures platform !== "win32" ==> \result === "/dev/null"
  if (platform === "win32") return "NUL";
  return "/dev/null";
}
