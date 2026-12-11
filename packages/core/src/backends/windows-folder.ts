/**
 * Where Windows' own programs are. It imports only Node's own modules, since the committed Verus gate carries it.
 */
import { win32 } from "node:path";

/**
 * Windows' own programs' folder, `System32` in SystemRoot as `env` names it, in any spelling of its name; undefined
 * when SystemRoot isn't an absolute folder on a drive letter, `X:\…`: a UNC path (`\\server\share`), a device or
 * namespace path (`\\?\`, `\\.\`), a relative one, one with a `.` or `..` part or a `/`, and one holding `;` or `"`,
 * which PATH would read as more than one folder, are never it. pdd-kit takes it from the caller's own environment, as
 * it takes PATH: whoever can set it already runs programs as the caller. Every pdd-kit start of a Windows program finds
 * the folder here.
 */
export function windowsFolder(env: NodeJS.ProcessEnv): string | undefined {
  const name = Object.keys(env).filter(key => key.toUpperCase() === "SYSTEMROOT").sort()[0];
  const root = name === undefined ? undefined : env[name];
  if (root === undefined || !/^[A-Za-z]:\\[^\\]/.test(root) || /[;"/]/.test(root)) return undefined;
  // Windows' own reading of the path takes out each `.` and `..` part and each doubled `\`: one it changes had them.
  if (win32.normalize(root) !== root) return undefined;
  return win32.join(root, "System32");
}
