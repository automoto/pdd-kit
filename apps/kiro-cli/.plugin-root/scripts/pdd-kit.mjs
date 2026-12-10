import { spawn, spawnSync } from "node:child_process";
import { realpathSync, statSync } from "node:fs";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { projectDirVariables } from "./agent-variables.mjs";

export const windows = process.platform === "win32";
export const projectDir = projectDirVariables.map((name) => process.env[name]).find(Boolean) || process.cwd();

const trustedDirs = (process.env.PATH ?? "").split(delimiter).filter((dir) => isAbsolute(dir));

const childEnv = () => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PATH"));
  env.PATH = [...new Set([dirname(process.execPath), ...trustedDirs])].join(delimiter);
  if (windows) env.NoDefaultCurrentDirectoryInExePath = "1";
  return env;
};

const isFile = (path) => {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
};

export const installedPddKit = () => {
  const names = windows ? ["pdd-kit.cmd", "pdd-kit.exe"] : ["pdd-kit"];
  for (const dir of trustedDirs) {
    for (const name of names) {
      if (isFile(join(dir, name))) return realpathSync(join(dir, name));
    }
  }
  return undefined;
};

/** Windows' command interpreter by an absolute path: ComSpec when it names a drive, else cmd.exe in SystemRoot's System32. */
const commandInterpreter = () => {
  const drive = (path) => /^[A-Za-z]:[\\/]/.test(path ?? "");
  return drive(process.env.ComSpec) ? process.env.ComSpec : join(drive(process.env.SystemRoot) ? process.env.SystemRoot : "C:\\Windows", "System32", "cmd.exe");
};

/**
 * What starts pdd-kit with `args`: Node on pdd-kit.mjs when it sits beside the command, else the command itself. A .cmd
 * file runs only through cmd.exe, which reads its own command line, so it gets one as is, each word in quotes unless it
 * is plainly one word, and a word cmd could read as more than a word is refused rather than escaped.
 */
const invocation = (installed, args, options) => {
  const base = { cwd: projectDir, env: childEnv(), windowsHide: true, ...options };
  const entry = installed.endsWith(".mjs") ? installed : join(dirname(installed), "pdd-kit.mjs");
  if (isFile(entry)) return [process.execPath, [entry, ...args], base];
  if (windows && /\.(cmd|bat)[. ]*$/i.test(installed)) {
    const words = [installed, ...args];
    const unsafe = words.find((word) => /["%!^&|<>\r\n]|\\$/.test(word));
    if (unsafe !== undefined) throw new Error(`cmd.exe could read ${JSON.stringify(unsafe)} as more than one word, so ${installed} wasn't started`);
    const word = (text) => (/^[\w.\-+@#$~:/\\]+$/.test(text) ? text : `"${text}"`);
    return [commandInterpreter(), ["/d", "/v:off", "/s", "/c", `"${words.map(word).join(" ")}"`], { ...base, windowsVerbatimArguments: true }];
  }
  return [installed, args, base];
};

export const spawnPddKit = (installed, args, options) => spawn(...invocation(installed, args, options));

export const runPddKit = (installed, args, options) => spawnSync(...invocation(installed, args, options));
