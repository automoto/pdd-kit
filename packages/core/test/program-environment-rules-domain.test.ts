import assert from "node:assert/strict";
import { test } from "node:test";

import { absolutePathText, posixAbsoluteFolders, posixPathFolders, posixPathText, windowsAbsoluteFolders, windowsPathFolders, windowsPathText } from "../src/backends/path-folders.ts";
import { pathName } from "../src/backends/path-program.ts";
import { windowsFolder } from "../src/backends/windows-folder.ts";
import { isLineEnd, pathIndex, shellState } from "../src/program-environment-rules.ts";
import { childEnv, programEnvironment } from "../src/program-launch.ts";
import { seeded } from "./support/seeded.ts";

// program-environment-rules.ts decides what program-launch.ts and path-program.ts decided inline: which variable is a
// shell's startup state, which of PATH's spellings a program gets, and which variables it keeps; path-folders.ts's
// absolutePathText writes the PATH it gets. This test holds them, and the environments built on them, to the code they
// replace, kept whole below, on every code unit where a character decides and on inputs from a fixed seed.

/** program-launch.ts's shellState before program-environment-rules.ts. */
const oldShellState = (name: string) => name === "BASH_ENV" || name === "SHELLOPTS" || name === "BASHOPTS" || /^BASH_FUNC_.+(%%|\(\))$/.test(name);

/** path-program.ts's pathName before. */
const oldPathName = (env: NodeJS.ProcessEnv, platform: NodeJS.Platform) =>
  Object.keys(env).filter(name => platform === "win32" ? name.toUpperCase() === "PATH" : name === "PATH").sort()[0];

/** path-program.ts's absolutePathFolders, on the old pathName. */
function oldAbsolutePathFolders(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  if (platform !== "win32") return posixAbsoluteFolders(env.PATH ?? "");
  const key = oldPathName(env, platform);
  return windowsAbsoluteFolders(key === undefined ? "" : env[key] ?? "");
}

/** program-launch.ts's childEnv before. */
function oldChildEnv(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  if (platform !== "win32") return env;
  const path = Object.keys(env).filter(name => name.toUpperCase() === "PATH").sort()[0] ?? "Path";
  const others = Object.entries(env).filter(([name]) => !["PATH", "NODEFAULTCURRENTDIRECTORYINEXEPATH"].includes(name.toUpperCase()));
  const folders = oldAbsolutePathFolders({ [path]: env[path] }, platform);
  return { ...Object.fromEntries(others), [path]: folders.length ? windowsPathText(folders) : windowsFolder(env) ?? "C:\\Windows\\System32", NoDefaultCurrentDirectoryInExePath: "1" };
}

/** program-launch.ts's programEnvironment before. */
function oldProgramEnvironment(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  const spelled = (name: string) => platform === "win32" ? name.toUpperCase() : name;
  const kept = Object.fromEntries(Object.entries(env).filter(([name]) => spelled(name) !== "PATH" && !oldShellState(spelled(name))));
  const path = oldPathName(env, platform);
  if (path === undefined) return oldChildEnv(kept, platform);
  const folders = oldAbsolutePathFolders({ [path]: env[path] }, platform);
  if (folders.length > 0) kept[path] = platform === "win32" ? windowsPathText(folders) : posixPathText(folders);
  return oldChildEnv(kept, platform);
}

/** Every UTF-16 code unit, lone surrogates included. */
const codeUnits = Array.from({ length: 0x10000 }, (_, unit) => String.fromCharCode(unit));

test("isLineEnd is exactly where a regular expression's . stops, on every code unit", () => {
  for (const unit of codeUnits) assert.equal(isLineEnd(unit), !/^.$/.test(unit), JSON.stringify(unit));
  assert.equal(isLineEnd(""), false);
});

test("shellState decides what the regular expression and the three names did, on every code unit in each place and on names from a fixed seed", () => {
  for (const unit of codeUnits) {
    for (const name of [unit, `BASH_FUNC_${unit}%%`, `BASH_FUNC_${unit}()`, `BASH_FUNC_a${unit}b%%`, `BASH_FUNC_${unit}`, `BASH_FUNC_x%${unit}`, `BASH_FUNC_x(${unit}`, `${unit}ASH_FUNC_x%%`, `BASH_ENV${unit}`]) {
      assert.equal(shellState(name), oldShellState(name), JSON.stringify(name));
    }
  }
  const draw = seeded(20261211);
  const pieces = ["BASH_FUNC_", "BASH_ENV", "SHELLOPTS", "BASHOPTS", "%%", "()", "%", "(", ")", "\n", "\r", "\u2028", "\u2029", "x", "git", "é", "😀", "\ud800", "", "_", "BASH_FUNC"];
  let state = 0;
  for (let k = 0; k < 100_000; k++) {
    const name = Array.from({ length: draw(5) }, () => pieces[draw(pieces.length)]!).join("");
    const old = oldShellState(name);
    assert.equal(shellState(name), old, JSON.stringify(name));
    if (old) state++;
  }
  assert.ok(state > 2_000, `only ${state} names were a shell's state`);
});

test("only ASCII names spell PATH in upper case, so ordering them by code units or by characters agrees", () => {
  for (let point = 0; point <= 0x10ffff; point++) {
    if (point >= 0xd800 && point <= 0xdfff) continue;
    const upper = String.fromCodePoint(point).toUpperCase();
    if ("PATH".includes(upper)) assert.ok("PpAaTtHh".includes(String.fromCodePoint(point)), `U+${point.toString(16)} upper-cases to ${upper}`);
  }
});

/** Environment names drawn from a pool with PATH's spellings, a shell's state in any case, Windows' own names and others. */
const names = ["PATH", "Path", "path", "pATH", "PaTh", "PATHS", "PATĤ", "HOME", "BASH_ENV", "bash_env", "baſh_env", "SHELLOPTS", "Bashopts", "BASH_FUNC_x%%", "bash_func_y()", "BASH_FUNC_%%",
  "BASH_FUNC_a\nb%%", "NoDefaultCurrentDirectoryInExePath", "NODEFAULTCURRENTDIRECTORYINEXEPATH", "SystemRoot", "SYSTEMROOT", "ComSpec", "é", "😀", "PDD_KIT_SH_SCRIPT"];
const folders = ["C:\\a", "\"D:\\x;y\"", "tools", "", ".", "/usr/bin", "\\\\server\\share\\bin", "C:tools", " C:\\b ", "/opt/a b", "\\tools", "rel"];

/** A PATH's text drawn from `draw`: folders joined by `;` or `:`. */
const pathText = (draw: (below: number) => number) => Array.from({ length: draw(5) }, () => folders[draw(folders.length)]!).join(draw(2) === 0 ? ";" : ":");

test("pathName names the PATH the filter and sort named before, on environments from a fixed seed", () => {
  const draw = seeded(1211);
  for (let k = 0; k < 20_000; k++) {
    const env = Object.fromEntries(Array.from({ length: draw(6) }, () => [names[draw(names.length)]!, "x"]));
    for (const platform of ["win32", "linux"] as const) {
      assert.equal(pathName(env, platform), oldPathName(env, platform), JSON.stringify({ env, platform }));
      const keys = Object.keys(env);
      const at = pathIndex(keys, keys.map(name => platform === "win32" ? name.toUpperCase() : name));
      assert.equal(at < 0 ? undefined : keys[at], oldPathName(env, platform));
    }
  }
});

test("absolutePathText writes what the writers wrote of the absolute folders before, and it reads back as exactly those folders", () => {
  const draw = seeded(126);
  for (let k = 0; k < 50_000; k++) {
    const text = pathText(draw);
    const windows = windowsAbsoluteFolders(text);
    const posix = posixAbsoluteFolders(text);
    assert.equal(absolutePathText(text, true), windows.length ? windowsPathText(windows) : "", text);
    assert.equal(absolutePathText(text, false), posix.length ? posixPathText(posix) : "", text);
    assert.deepEqual(windowsPathFolders(absolutePathText(text, true)), windows, text);
    if (posix.length > 0) assert.deepEqual(posixPathFolders(absolutePathText(text, false)), posix, text);
  }
});

test("programEnvironment and childEnv give what they gave before, entry for entry and in order, on environments from a fixed seed", () => {
  const draw = seeded(104);
  for (let k = 0; k < 20_000; k++) {
    const env: NodeJS.ProcessEnv = Object.fromEntries(Array.from({ length: draw(8) }, () => {
      const name = names[draw(names.length)]!;
      const value = draw(10) === 0 ? undefined : name.toUpperCase() === "PATH" ? pathText(draw) : name.toUpperCase() === "SYSTEMROOT" ? ["C:\\Windows", "D:\\Win", "Windows", "C:\\Win;x"][draw(4)]! : "v";
      return [name, value];
    }));
    for (const platform of ["win32", "linux"] as const) {
      const shown = JSON.stringify({ env, platform });
      assert.deepEqual(Object.entries(programEnvironment(env, platform)), Object.entries(oldProgramEnvironment(env, platform)), shown);
      assert.deepEqual(Object.entries(childEnv(env, platform)), Object.entries(oldChildEnv(env, platform)), shown);
    }
  }
});
