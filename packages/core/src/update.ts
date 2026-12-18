/** `pdd-kit update` runs the installed copy's own installer for a newer stable release. */
import { closeSync, constants, fstatSync, lstatSync, openSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import type { ToolHelp } from "./backends/tool-help.ts";
import { resolveProgram, spawnProgram } from "./program-launch.ts";
import { isAgent } from "./progress/chat-place.ts";
import { compareVersions, isStableRelease, latestStableRelease, pddKitFolder, pddKitVersion, runsFromCheckout } from "./update-check.ts";
import { updateAction } from "./update-rules.ts";
import { printedPath } from "./workflows/lib/printed-path.ts";

export const updateHelp: ToolHelp = {
  summary: "Updates PDD Kit to the latest stable release, keeping your choice of agents.",
  usage: "pdd-kit update",
  details: [
    "It asks GitHub for the latest stable release. If your version is as new or newer, it changes nothing. Otherwise your installer checks the download's SHA-256 and verifies build provenance when possible. It warns if it can't check provenance. A failed check stops the update.",
    "The installer repeats your last pdd-kit setup: only the agents you named with --agents, or all supported agents it finds if you named none. With no setup record, as after a fresh --minimal install, it skips setup. An invalid or unreadable record stops the update.",
    "Setup runs after replacement. If the installer stops, run pdd-kit --version. If setup failed, fix the error and run pdd-kit setup with your original agent selection.",
    "Update a source checkout with git instead. PDD_KIT_OFFLINE=1 blocks updates and notices. PDD_KIT_NO_UPDATE_CHECK=1 turns off only the background check and notice.",
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "PDD Kit is up to date, or the update succeeded." },
    { term: "1", description: "The update couldn't run, or the lookup, installer or setup failed." },
    { term: "2", description: "An argument or option wasn't recognized." },
  ],
  example: "pdd-kit update",
  expectedOutput: "Updating PDD Kit from 0.0.8 to 0.0.9.\nPDD Kit 0.0.9 installed for Claude Code.\n…\nUpdated PDD Kit from 0.0.8 to 0.0.9.",
};

type Io = { out(text: string): void; err(text: string): void };

export interface UpdateCall {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  /** This PDD Kit's version and folder: its own unless a test names others. */
  installed?: string;
  app?: string;
  latest?: () => Promise<string>;
  /** Runs the installer and resolves with its exit code; spawns it, with stdin from `stdin`, unless a test names another. */
  run?: (program: string, args: string[], options: { stdin?: string; env: NodeJS.ProcessEnv }) => Promise<number>;
}

type Setup = { minimal?: true; agents?: string };

/** A fresh --minimal install has no record. Setup without --agents writes one, even if it's just {}. */
function setupOptions(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): Setup | { problem: string } {
  const home = (platform === "win32" ? env.USERPROFILE : env.HOME) || homedir();
  const path = join(home, ".pdd-kit", "setup.json");
  const unreadable = { problem: `Couldn't read ${printedPath(path)}.` };
  const invalid = { problem: `Invalid setup record or agent selection in ${printedPath(path)}.` };
  let record: unknown;
  let fd: number | undefined;
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const opened = fstatSync(fd, { bigint: true });
    const named = lstatSync(path, { bigint: true });
    if (!opened.isFile() || !named.isFile() || opened.dev !== named.dev || opened.ino !== named.ino) return unreadable;
    record = JSON.parse(readFileSync(fd, "utf8"));
  } catch (error) {
    if (fd === undefined && (error as NodeJS.ErrnoException).code === "ENOENT") return { minimal: true };
    return error instanceof SyntaxError ? invalid : unreadable;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
  if (typeof record !== "object" || record === null || Array.isArray(record)) return invalid;
  if (!("agents" in record)) return {};
  const { agents } = record;
  if (!Array.isArray(agents) || agents.length === 0 || !agents.every(id => typeof id === "string" && isAgent(id))) return invalid;
  return { agents: agents.join(",") };
}

function spawnInstaller(program: string, args: string[], options: { stdin?: string; env: NodeJS.ProcessEnv }): Promise<number> {
  const resolved = resolveProgram(program, options.env);
  if (resolved === undefined) return Promise.reject(new Error(`${program} isn't in any absolute folder of PATH`));
  const input = options.stdin === undefined ? "ignore" : openSync(options.stdin, "r");
  return new Promise((done, fail) => {
    const child = spawnProgram(resolved, args, { stdio: [input, "inherit", "inherit"], env: options.env });
    if (typeof input === "number") closeSync(input);
    child.on("error", fail);
    child.on("close", code => done(code ?? 1));
  });
}

/** Updates PDD Kit as updateHelp says; resolves with the exit code. */
export async function runUpdate(io: Io, call: UpdateCall = {}): Promise<number> {
  const env = call.env ?? process.env;
  const platform = call.platform ?? process.platform;
  const installed = call.installed ?? pddKitVersion;
  const app = call.app ?? pddKitFolder;
  if (runsFromCheckout(installed, app)) {
    io.err(`This PDD Kit runs from a source checkout in ${printedPath(app)}, which pdd-kit update doesn't replace. To update it, run git pull in that folder, then run the installer there again.\n`);
    return 1;
  }
  if (env.PDD_KIT_OFFLINE && env.PDD_KIT_OFFLINE !== "0") {
    io.err("PDD_KIT_OFFLINE is set. Unset it to let pdd-kit update look up and download a release.\n");
    return 1;
  }
  let latest: string;
  try {
    latest = call.latest ? await call.latest() : await latestStableRelease(undefined, env);
  } catch (error) {
    io.err(`Couldn't look up PDD Kit's latest release, so nothing changed: ${(error as Error).message}\n`);
    return 1;
  }
  const order = compareVersions(latest, installed);
  const decision = order !== undefined && Number.isSafeInteger(order) ? updateAction(isStableRelease(latest), order) : "invalid";
  if (decision === "current") {
    io.out(`PDD Kit ${installed} is the latest stable release. Nothing to update.\n`);
    return 0;
  }
  if (decision === "newer") {
    io.out(`PDD Kit ${installed} is newer than the latest stable release, ${latest}, so nothing changed.\n`);
    return 0;
  }
  if (decision !== "install") {
    io.err(`Couldn't compare PDD Kit ${installed} with a valid stable release, so nothing changed.\n`);
    return 1;
  }
  const setup = setupOptions(env, platform);
  if ("problem" in setup) {
    io.err(`${setup.problem} Fix the record and run pdd-kit update again. Nothing was installed.\n`);
    return 1;
  }
  const { minimal, agents } = setup;
  io.out(`Updating PDD Kit from ${installed} to ${latest}.\n`);
  const run = call.run ?? spawnInstaller;
  let failure: string | undefined;
  try {
    let status: number;
    if (platform === "win32") {
      // Like the downloaded installer, a script block has no checkout root. Keep all values out of command text.
      const script = "& ([scriptblock]::Create([IO.File]::ReadAllText($env:PDD_KIT_INSTALLER))) -Version $env:PDD_KIT_UPDATE_TAG";
      const options = minimal ? " -Minimal" : agents ? " -Agents $env:PDD_KIT_UPDATE_AGENTS" : "";
      status = await run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script + options], {
        env: { ...env, PDD_KIT_INSTALLER: join(app, "scripts", "install.ps1"), PDD_KIT_UPDATE_TAG: latest, PDD_KIT_UPDATE_AGENTS: agents },
      });
    } else {
      // On stdin, as `curl … | bash` runs it: run as a file from the app's folder, install.sh would take that folder for a
      // checkout and install it in place.
      const options = minimal ? ["--minimal"] : agents ? ["--agents", agents] : [];
      status = await run("bash", ["--norc", "--noprofile", "-s", "--", "--version", latest, ...options], { stdin: join(app, "scripts", "install.sh"), env });
    }
    if (status !== 0) failure = `PDD Kit's installer stopped (exit code ${status}). See the output above.`;
  } catch (error) {
    failure = `Couldn't run PDD Kit's installer: ${(error as Error).message}`;
  }
  if (failure) {
    const retry = minimal ? "" : ` If setup failed, fix the error and run pdd-kit setup${agents ? ` --agents ${agents}` : ""}.`;
    io.err(`${failure}\nRun pdd-kit --version to check which version is installed.${retry}\n`);
    return 1;
  }
  io.out(`Updated PDD Kit from ${installed} to ${latest}.\n`);
  return 0;
}
