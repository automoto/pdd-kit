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

const invocation = (installed, args, options) => {
  const base = { cwd: projectDir, env: childEnv(), windowsHide: true, ...options };
  const entry = installed.endsWith(".mjs") ? installed : join(dirname(installed), "pdd-kit.mjs");
  if (isFile(entry)) return [process.execPath, [entry, ...args], base];
  if (windows && /\.(cmd|bat)$/i.test(installed)) return [`"${installed}" ${args.join(" ")}`, undefined, { ...base, shell: true }];
  return [installed, args, base];
};

export const spawnPddKit = (installed, args, options) => {
  const [file, fileArgs, spawnOptions] = invocation(installed, args, options);
  return fileArgs ? spawn(file, fileArgs, spawnOptions) : spawn(file, spawnOptions);
};

export const runPddKit = (installed, args, options) => {
  const [file, fileArgs, spawnOptions] = invocation(installed, args, options);
  return fileArgs ? spawnSync(file, fileArgs, spawnOptions) : spawnSync(file, spawnOptions);
};
