import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, isAbsolute, join } from "node:path";

import { shellLine } from "../../packages/core/src/backends/knowledge.ts";
import { registry } from "../../packages/core/src/backends/registry.ts";

/** The lines a step added to a GitHub Actions file after `offset`, the file's size in bytes before the step ran. */
export function added(file: string, offset: number): string[] {
  const text = readFileSync(file).subarray(offset).toString("utf8");
  const lines = text.split("\n").map(line => line.replace(/\r$/, ""));
  return lines.at(-1) === "" ? lines.slice(0, -1) : lines;
}

/**
 * The variables a step wrote to GITHUB_ENV: `NAME=value` lines, and `NAME<<DELIMITER` blocks that end at DELIMITER.
 * Throws on any other line that isn't blank, as GitHub Actions stops on one.
 */
export function environmentLines(lines: readonly string[]): Map<string, string> {
  const set = new Map<string, string>();
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    const block = /^([^=<]+)<<(.+)$/.exec(line);
    if (block) {
      const end = lines.indexOf(block[2]!, index + 1);
      if (end < 0) throw new Error(`GITHUB_ENV's block for ${block[1]} never ends with ${block[2]}`);
      set.set(block[1]!, lines.slice(index + 1, end).join("\n"));
      index = end;
    } else if (line !== "") {
      const equals = line.indexOf("=");
      if (equals <= 0) throw new Error(`GITHUB_ENV's line ${JSON.stringify(line)} is neither NAME=value nor NAME<<DELIMITER`);
      set.set(line.slice(0, equals), line.slice(equals + 1));
    }
  }
  return set;
}

/**
 * Whether GitHub Actions takes `name` from a step's GITHUB_ENV: a plain variable name, and none it refuses or keeps for
 * itself (NODE_OPTIONS, and the GITHUB_, RUNNER_ and ACTIONS_ variables the runner sets).
 */
export function acceptedName(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && name.toUpperCase() !== "NODE_OPTIONS" && !/^(GITHUB|RUNNER|ACTIONS)_/i.test(name);
}

/**
 * Whether a line a step added to GITHUB_PATH is one absolute folder on this system: absolute by this system's rule, on
 * one line, and without PATH's separator, which would split it into several entries.
 */
export function acceptedFolder(folder: string): boolean {
  return isAbsolute(folder) && !folder.includes(delimiter) && !/[\r\n\0]/.test(folder);
}

/**
 * Runs shell steps in order, as GitHub Actions runs a job's steps. Each step writes to GITHUB_PATH and GITHUB_ENV files
 * of this run's own. What it writes there that GitHub Actions would take is applied to the steps after it, and then
 * written once to `forward`'s files, the job's own, for the job's later steps; anything else stops the run. Returns the
 * first failing step's exit status, or 0.
 */
export function runSteps(steps: readonly { name: string; line: string }[], environment: NodeJS.ProcessEnv, forward?: { path: string; env: string }): number {
  const own = mkdtempSync(join(tmpdir(), "ci-steps-"));
  const githubPath = join(own, "path");
  const githubEnv = join(own, "env");
  for (const file of [githubPath, githubEnv]) appendFileSync(file, "");
  const env: NodeJS.ProcessEnv = { ...environment, GITHUB_PATH: githubPath, GITHUB_ENV: githubEnv };
  const folders: string[] = [];
  const variables = new Map<string, string>();
  try {
    for (const step of steps) {
      console.log(`::group::${step.name}`);
      const before = { path: statSync(githubPath).size, env: statSync(githubEnv).size };
      const run = spawnSync("/bin/sh", ["-c", step.line], { stdio: "inherit", env });
      console.log("::endgroup::");
      if (run.status !== 0) {
        console.error(`${step.name}: exited ${run.status ?? run.signal}`);
        return run.status ?? 1;
      }
      for (const folder of added(githubPath, before.path)) {
        if (folder === "") continue;
        if (!acceptedFolder(folder)) {
          console.error(`${step.name} added ${JSON.stringify(folder)} to GITHUB_PATH, which isn't one absolute folder on this system`);
          return 1;
        }
        env.PATH = env.PATH ? `${folder}${delimiter}${env.PATH}` : folder;
        folders.push(folder);
      }
      let set: Map<string, string>;
      try {
        set = environmentLines(added(githubEnv, before.env));
      } catch (error) {
        console.error(`${step.name}: ${(error as Error).message}`);
        return 1;
      }
      for (const [name, value] of set) {
        if (!acceptedName(name)) {
          console.error(`${step.name} set ${JSON.stringify(name)} in GITHUB_ENV, which GitHub Actions refuses or keeps for itself`);
          return 1;
        }
        env[name] = value;
        variables.set(name, value);
      }
    }
    if (forward) {
      appendFileSync(forward.path, folders.map(folder => `${folder}\n`).join(""));
      for (const [name, value] of variables) {
        const end = `END_${randomUUID().replaceAll("-", "")}`;
        appendFileSync(forward.env, `${name}<<${end}\n${value}\n${end}\n`);
      }
    }
    return 0;
  } finally {
    rmSync(own, { recursive: true, force: true });
  }
}

/** Runs a backend's CI install steps, the ones `pdd-kit tool <backend> knowledge` prints for a project's CI. */
function main(backendId: string | undefined): number {
  const backend = registry.find(entry => entry.id === backendId);
  if (!backend) {
    console.error(`usage: run-ci-steps.ts <backend>; backends: ${registry.map(entry => entry.id).join(", ")}`);
    return 2;
  }
  const forward = process.env.GITHUB_PATH && process.env.GITHUB_ENV ? { path: process.env.GITHUB_PATH, env: process.env.GITHUB_ENV } : undefined;
  return runSteps(backend.ci.install.map(step => ({ name: step.name, line: shellLine(step.run) })), process.env, forward);
}

if (import.meta.main) process.exitCode = main(process.argv[2]);
