import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ownerOnly, writeAtomically } from "./json-file.ts";
import { runProgram, type Ran } from "./programs.ts";
import { printedPath, printedTail } from "./printed-path.ts";

/** What `pdd-kit setup` remembers between runs, so it changes or removes only what it made. */
export interface SetupState {
  /**
   * The agents the person named with --agents in setup's last run, by id, so pdd-kit update sets up only these again;
   * absent after a run without --agents, which sets up every agent it finds.
   */
  agents?: string[];
  /** A fingerprint of every file of the Kiro CLI power setup installed: Kiro CLI keeps no record of a power's source. */
  kiroPower?: string;
  /**
   * Saved before setup or uninstall runs `kiro-cli powers install` or `kiro-cli powers uninstall`, and dropped once it
   * returns: a run stopped in between leaves a power no one can tell is setup's, which setup and uninstall leave as it is.
   */
  kiroPending?: boolean;
  /**
   * Whether setup added Amp's pldb MCP server, rather than finding one there already: set only once `amp mcp add`
   * succeeded. Uninstall removes only a server whose entry is exactly the one setup adds.
   */
  ampPldb?: boolean;
  /** As kiroPending, around `amp mcp add pldb` and `amp mcp remove pldb`. */
  ampPending?: boolean;
  /** Each agent's status line, by the agent's id: a no the person gave, or what setup changed to add PDD Kit's. */
  statusLine?: Record<string, StatusLineRecord>;
}

/**
 * A no the person gave to PDD Kit's status line in one agent, so setup doesn't ask again; or what setup changed to add
 * it, so uninstall can put back what was there.
 */
export type StatusLineRecord =
  | { declined: true }
  | {
      /** The settings file setup edited; through a link, setup edits the file the link names. */
      settings: string;
      /** Whether setup made the settings file, which had none. */
      created: boolean;
      /** The statusLine setting the file had before setup's edit; absent when it had none. */
      before?: unknown;
      /** The statusLine setting setup wrote. */
      wrote: Record<string, unknown>;
      /** The SHA-256 of the file's text as setup wrote it: no copy of the text, which can hold the person's secrets. */
      written: string;
      /**
       * The SHA-256 of the file setup wrote, in its own folder, with the command of the status line the agent had, which
       * PDD Kit's status line runs first; absent when the agent had none.
       */
      original?: string;
    };

/** The machine setup works on: where things go, and whether it changes them or only says what it would change. */
export interface Machine {
  readonly platform: NodeJS.Platform;
  readonly env: NodeJS.ProcessEnv;
  readonly home: string;
  /** XDG_CONFIG_HOME, else ~/.config: where OpenCode and Amp keep their settings on every platform. */
  readonly configHome: string;
  /** PDD Kit's own folder, which holds each agent's integration under apps/. */
  readonly app: string;
  /** The pdd-kit command the installer put on PATH. */
  readonly command: string;
  /** PDD Kit's data folder: proof toolchains, and setup's own record. */
  readonly dataHome: string;
  readonly dryRun: boolean;
  say(line: string, kind?: "notice"): void;
  /**
   * Saves setup's record now, for a step that must be on disk before the next command runs. Uninstall sets it to save only
   * while the record is the one it listed, and to throw when it can't; unset, the record is written as writeState writes
   * it.
   */
  save?: (state: SetupState) => void;
}

/** PDD Kit's folder: this package sits at packages/setup in it. */
export const pddKitFolder = resolve(fileURLToPath(new URL("../../..", import.meta.url)));

export function machineFor(options: { env: NodeJS.ProcessEnv; platform: NodeJS.Platform; dryRun: boolean; say: Machine["say"]; app?: string }): Machine {
  const { platform } = options;
  // Gemini CLI reads a relative GEMINI_CLI_HOME against the folder it runs in, and setup runs it in another folder, so
  // setup resolves it once and uses that one profile for its checks and for every Gemini CLI call.
  const env = options.env.GEMINI_CLI_HOME ? { ...options.env, GEMINI_CLI_HOME: resolve(options.env.GEMINI_CLI_HOME) } : options.env;
  const home = (platform === "win32" ? env.USERPROFILE : env.HOME) || homedir();
  const command = platform === "win32"
    ? join(env.LOCALAPPDATA || join(home, "AppData", "Local"), "pdd-kit", "bin", "pdd-kit.cmd")
    : join(home, ".local", "bin", "pdd-kit");
  return {
    platform,
    env,
    home,
    configHome: env.XDG_CONFIG_HOME || join(home, ".config"),
    app: options.app ?? pddKitFolder,
    command,
    dataHome: join(home, ".pdd-kit"),
    dryRun: options.dryRun,
    say: options.say,
  };
}

const statePath = (machine: Machine) => join(machine.dataHome, "setup.json");

export function readState(machine: Machine): SetupState {
  try {
    return JSON.parse(readFileSync(statePath(machine), "utf8")) as SetupState;
  } catch {
    return {};
  }
}

/** Saves setup's record mid-run, the way the command that runs saves it (see Machine.save). */
export function saveState(machine: Machine, state: SetupState): void {
  if (machine.dryRun) return;
  if (machine.save) machine.save(state);
  else writeState(machine, state);
}

/**
 * Saves setup's record, replacing the file in one step so a crash never leaves half of it. Only its owner reads it: it
 * holds the status line setting each agent had, whose command can hold a credential.
 */
export function writeState(machine: Machine, state: SetupState): void {
  if (machine.dryRun) return;
  writeAtomically(statePath(machine), `${JSON.stringify(state, null, 2)}\n`, ownerOnly);
}

export const sha256 = (text: string | Buffer) => createHash("sha256").update(text).digest("hex");

/** An agent's command-line program, found by its absolute path. */
export class AgentProgram {
  private readonly machine: Machine;
  readonly file: string;
  readonly name: string;

  constructor(machine: Machine, file: string, name: string) {
    this.machine = machine;
    this.file = file;
    this.name = name;
  }

  /** Runs a command that only reads, even in a dry run. */
  query(...args: string[]): Ran {
    return runProgram(this.file, args, { env: this.machine.env, platform: this.machine.platform });
  }

  /**
   * Runs a command that changes something, or says it would in a dry run; on failure, shows what the program said. A
   * failure whose output matches `nothingThere` (a removal that found nothing to remove) counts as done.
   */
  change(args: string[], options: { cwd?: string; nothingThere?: RegExp } = {}): boolean {
    const shown = [this.name, ...args].join(" ");
    if (this.machine.dryRun) {
      this.machine.say(`  would run${options.cwd ? `, in ${printedPath(options.cwd)}` : ""}: ${shown}`);
      return true;
    }
    this.machine.say(`  ${shown}`);
    const ran = runProgram(this.file, args, { cwd: options.cwd, env: this.machine.env, platform: this.machine.platform });
    const output = `${ran.stdout}${ran.stderr}`;
    if (ran.status === 0 || options.nothingThere?.test(output)) return true;
    for (const line of output.trim().split(/\r?\n/).filter(Boolean)) this.machine.say(`    ${printedTail(line)}`, "notice");
    return false;
  }
}
