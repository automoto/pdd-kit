/**
 * PDD Kit's status line in an agent whose own settings take a status line command: Claude Code, Copilot CLI and Droid.
 * Setup adds it only after a yes, and uninstall puts back what was there.
 */
import { lstatSync, readdirSync, readFileSync, rmdirSync, rmSync } from "node:fs";
import { basename, dirname, join, win32 } from "node:path";

import { fromRelative } from "../../core/src/path-rules.ts";
import { sh } from "../../core/src/shell-lines.ts";
import { jsonLike, ownerOnly, writeAtomically } from "./json-file.ts";
import { type Machine, readState, saveState, type SetupState, sha256, type StatusLineRecord } from "./machine.ts";
import { danglingTarget, present, readRegularFile, realPath } from "./programs.ts";
import { printedPath } from "./printed-path.ts";

/** How one agent takes a status line command in its settings. */
export interface StatusLine {
  /** The agent's user settings file, which holds statusLine. */
  settings(machine: Machine): string;
  /** The shell the agent runs the command with on `platform`: sh, cmd.exe, or either Git Bash or PowerShell. */
  shell(platform: NodeJS.Platform): "sh" | "cmd" | "bash-or-powershell";
  /** The statusLine setting that runs `command`, beside `original`, the command status line the agent had, if any. */
  setting(command: string, original: Record<string, unknown> | undefined): Record<string, unknown>;
}

/** An agent setup can add PDD Kit's status line to. */
export interface StatusLineAgent {
  readonly id: string;
  readonly label: string;
  readonly statusLine: StatusLine;
}

/** The --status-line answer: given for the run, or undefined to ask. */
export type StatusLineChoice = "yes" | "no" | undefined;

/** What became of a status line: done, with what changed (undefined when setup couldn't ask), or failed, with why. */
type Offered = { ok: true; done: string | undefined; notice?: true } | { ok: false; why: string };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** `value` as JSON with each object's keys sorted, so two settings compare equal whatever order their keys are in. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value) ?? "undefined";
}

const same = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/**
 * The command PDD Kit's status line runs in `agent`: the pdd-kit command, quoted for the agent's shell, or undefined when
 * no one form of it reads the same in each shell the agent may use. A Windows path holds no `"`, so double quotes keep
 * it one word for cmd.exe; but cmd.exe reads a `%` as the start of a variable even inside them, so a path that holds one
 * has no such form. Git Bash and PowerShell read each other's quotes differently, so for them the path goes bare,
 * with forward slashes, which both read: from `~` when it is in the home folder, as Windows' usual LOCALAPPDATA is.
 */
function statusLineCommand(agent: StatusLineAgent, machine: Machine): string | undefined {
  const words = ` tool progress status-line ${agent.id}`;
  const shell = agent.statusLine.shell(machine.platform);
  if (shell === "cmd") return machine.command.includes("%") ? undefined : `"${machine.command}"${words}`;
  if (shell === "sh") return `${sh.path(machine.command)}${words}`;
  const fromHome = win32.relative(machine.home, machine.command);
  const inHome = fromRelative(fromHome, win32.isAbsolute(fromHome), "\\");
  const { root } = win32.parse(machine.command);
  const bare = inHome !== undefined && inHome !== "." ? `~/${inHome}` : `${root.slice(0, -1)}/${fromRelative(win32.relative(root, machine.command), false, "\\")}`;
  return /^(~|[A-Za-z]:)(\/[\w.-]+)+$/.test(bare) ? `${bare}${words}` : undefined;
}

/** Whether `setting` runs PDD Kit's status line for `agent`, from this pdd-kit command or another. */
const runsPddKit = (setting: unknown, agent: StatusLineAgent) =>
  isObject(setting) && typeof setting.command === "string" && setting.command.endsWith(` tool progress status-line ${agent.id}`);

/** Where setup keeps the command of the status line `agent` had, which PDD Kit's status line runs first. */
const originalFile = (machine: Machine, agent: { id: string }) => join(machine.dataHome, "statusline", `${agent.id}.json`);

type Settings = { path: string; text: string | null; config: Record<string, unknown> } | { problem: string };

/** The settings file at `path`, read through a link to the file it names: its text (null when there is none) and settings. */
function readSettings(file: string): Settings {
  const path = realPath(file);
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return { problem: `couldn't read ${printedPath(file)}: ${(error as Error).message}` };
    // A link whose target is gone isn't a missing file: writing one would replace the person's link.
    const target = danglingTarget(file);
    if (target !== undefined) return { problem: `${printedPath(file)} is a link to ${printedPath(target)}, which isn't there; fix or remove the link, then run setup again` };
    return { path, text: null, config: {} };
  }
  if (text.trim() === "") return { path, text, config: {} };
  try {
    const config = JSON.parse(text) as unknown;
    return isObject(config) ? { path, text, config } : { problem: `${printedPath(file)} doesn't hold a JSON object` };
  } catch {
    return { problem: `${printedPath(file)} isn't valid JSON; fix it, then run setup again` };
  }
}

/** Resolve the existing part of the settings path even on first use, when the file or its folder may not exist yet. */
function profilePath(file: string): string {
  const parent = dirname(file);
  return parent === file || present(file) ? realPath(file) : join(profilePath(parent), basename(file));
}

/** The question setup asks before it adds the status line. */
const question = (agent: StatusLineAgent, settings: string, wraps: boolean) =>
  `  Show PDD Kit's verification progress in ${agent.label}'s status line? Setup sets statusLine in ${printedPath(settings)}` +
  `${wraps ? ", and your status line keeps showing above PDD Kit's" : ""}. [y/N] `;

/** The edit that adds PDD Kit's status line to `agent`'s settings as they are now, or why there is none to make. */
type Edit =
  | { set: true }
  | { keep: string }
  | { problem: string }
  | { path: string; created: boolean; before: unknown; after: string; setting: Record<string, unknown>; kept?: string; renews?: Recorded };

/** Why setup writes no status line command for `agent` here: no one form of the pdd-kit command reads the same in its shell. */
const noCommand = (agent: StatusLineAgent, machine: Machine) =>
  agent.statusLine.shell(machine.platform) === "cmd"
    ? `kept things as they are: the pdd-kit command's path holds a %, which cmd.exe reads as a variable even inside quotes`
    : `kept things as they are: PDD Kit can't write a command for ${agent.label} here that both Git Bash and PowerShell read`;

/**
 * The edit for `agent`'s settings in `file`. When the statusLine there is still the one setup wrote, as `record` says,
 * from a pdd-kit command at another path, the edit renews it: the earlier record's `created`, `before` and saved command
 * carry over, so uninstall still puts back what the person had, not PDD Kit's own earlier setting.
 */
function editFor(agent: StatusLineAgent, machine: Machine, file: string, record?: StatusLineRecord): Edit {
  const command = statusLineCommand(agent, machine);
  if (command === undefined) return { keep: noCommand(agent, machine) };
  const settings = readSettings(file);
  if ("problem" in settings) return settings;
  const current = settings.config.statusLine;
  if (isObject(current) && current.command === command) return { set: true };
  const earlier = record !== undefined && !("declined" in record) && realPath(record.settings) === settings.path && same(current, record.wrote) ? record : undefined;
  if (earlier !== undefined) {
    const setting = agent.statusLine.setting(command, earlier.original === undefined || !isObject(earlier.before) ? undefined : earlier.before);
    return { path: settings.path, created: earlier.created, before: earlier.before, after: jsonLike(settings.text ?? "", { ...settings.config, statusLine: setting }), setting, renews: earlier };
  }
  const wrapped = current !== undefined && !runsPddKit(current, agent);
  // PDD Kit's status line runs the agent's own command through bash, which it starts only off Windows.
  if (wrapped && machine.platform === "win32") return { keep: "kept your status line: PDD Kit can't run it beside its own on Windows" };
  if (wrapped && (!isObject(current) || (current.type !== undefined && current.type !== "command") || typeof current.command !== "string")) {
    return { problem: `the statusLine in ${printedPath(file)} isn't a command, so PDD Kit's status line can't show it too` };
  }
  const original = wrapped ? (current as Record<string, unknown>) : undefined;
  const setting = agent.statusLine.setting(command, original);
  return {
    path: settings.path,
    created: settings.text === null,
    before: current,
    after: jsonLike(settings.text ?? "", { ...settings.config, statusLine: setting }),
    setting,
    ...(original ? { kept: `${JSON.stringify({ command: original.command })}\n` } : {}),
  };
}

/**
 * Adds PDD Kit's status line to `agent` after a yes: `choice`, else the person's answer to `ask`, else none. A no the
 * person gave is saved in `state`, so a later run doesn't ask again. A status line the agent had keeps showing: setup
 * writes its command where PDD Kit's status line runs it first. Setup records the statusLine setting it found and the one
 * it wrote, and a hash of the file it wrote, never the file's text, so uninstall can put back what was there.
 */
export async function offerStatusLine(
  agent: StatusLineAgent,
  machine: Machine,
  state: SetupState,
  choice: StatusLineChoice,
  ask: ((question: string) => Promise<string>) | undefined,
): Promise<Offered> {
  const file = agent.statusLine.settings(machine);
  const record = state.statusLine?.[agent.id];
  let edit = editFor(agent, machine, file, record);
  if ("set" in edit) return { ok: true, done: "status line already set" };
  if ("keep" in edit) return { ok: true, notice: true, done: edit.keep };
  // The person agreed when setup first wrote it: renewing setup's own setting for this pdd-kit asks nothing again.
  if (!("problem" in edit) && edit.renews !== undefined && choice !== "no") return renewStatusLine(agent, machine, state, file, edit, edit.renews);
  if (choice === "no" || (choice === undefined && record !== undefined && "declined" in record)) return { ok: true, done: "no status line, as you chose" };
  if (choice === undefined && ask === undefined) return { ok: true, done: undefined };
  if ("problem" in edit) return { ok: false, why: edit.problem };
  // Setup keeps one record and one saved command for each agent, so it adds no status line that would replace either:
  // checked before it asks, so a no can't replace a record uninstall still needs.
  if (record !== undefined && "settings" in record && realPath(record.settings) !== realPath(file)) {
    return { ok: true, notice: true, done: `kept your status line: setup already manages ${printedPath(record.settings)} for ${agent.label}` };
  }
  const saved = originalFile(machine, agent);
  const keepSaved = `kept your status line: setup won't reuse or replace the saved command in ${printedPath(saved)}`;
  if (present(saved)) return { ok: true, notice: true, done: keepSaved };
  if (machine.dryRun) {
    if (edit.kept) machine.say(`  would save your status line's command in ${printedPath(saved)}, for PDD Kit's status line to run first`);
    machine.say(`  ${choice === "yes" ? "would set" : "after a yes, would set"} statusLine in ${printedPath(file)} to ${JSON.stringify(edit.setting)}`);
    return { ok: true, done: choice === "yes" ? "status line would be added" : "would ask about the status line" };
  }
  if (choice === undefined) {
    const location = profilePath(file);
    const owner = canonical(record);
    const previous = readState(machine).statusLine;
    const answer = await ask!(question(agent, file, edit.kept !== undefined));
    // runSetup saves state again at the end, even if we decline this edit.
    const latest = readState(machine).statusLine;
    if (!same(previous, latest)) {
      if (latest === undefined) delete state.statusLine;
      else state.statusLine = latest;
    }
    if (owner !== canonical(state.statusLine?.[agent.id]) || (record !== undefined && "settings" in record && profilePath(record.settings) !== location)) {
      return { ok: true, notice: true, done: `kept your status line: setup's record for ${agent.label} changed while setup asked` };
    }
    if (present(saved)) return { ok: true, notice: true, done: keepSaved };
    if (file !== agent.statusLine.settings(machine) || location !== profilePath(file)) {
      return { ok: true, notice: true, done: `kept your status line: the settings file for ${agent.label} changed while setup asked` };
    }
    if (!/^y(es)?$/i.test(answer.trim())) {
      // A no is remembered only in place of no record: a record of what setup changed stays for uninstall.
      if (record === undefined) {
        state.statusLine = { ...state.statusLine, [agent.id]: { declined: true } };
        saveState(machine, state);
      }
      return { ok: true, done: "no status line, as you chose" };
    }
    const offered = edit;
    edit = editFor(agent, machine, file);
    if ("set" in edit) return { ok: true, done: "status line already set" };
    if ("keep" in edit) return { ok: true, notice: true, done: edit.keep };
    if ("problem" in edit) return { ok: false, why: edit.problem };
    if (!same(offered.before, edit.before)) {
      return { ok: true, notice: true, done: `kept your status line: statusLine in ${printedPath(file)} changed while setup asked` };
    }
  }
  if (edit.kept) {
    machine.say(`  saving your status line's command in ${printedPath(saved)}, for PDD Kit's status line to run first`);
    writeAtomically(saved, edit.kept, ownerOnly);
  }
  // The record goes first: a run stopped before the edit leaves a record whose settings uninstall finds as they were.
  state.statusLine = {
    ...state.statusLine,
    [agent.id]: {
      settings: file,
      created: edit.created,
      ...(edit.before === undefined ? {} : { before: edit.before }),
      wrote: edit.setting,
      written: sha256(edit.after),
      ...(edit.kept ? { original: sha256(edit.kept) } : {}),
    },
  };
  saveState(machine, state);
  machine.say(`  setting statusLine in ${printedPath(file)} to ${JSON.stringify(edit.setting)}`);
  writeAtomically(edit.path, edit.after);
  return { ok: true, done: "status line added" };
}

type Recorded = Exclude<StatusLineRecord, { declined: true }>;

/**
 * Points setup's own earlier status line in `file` at this pdd-kit command: `edit` carries the earlier record's
 * `created`, `before` and saved command forward, and only `wrote` and `written` change. A saved command that changed
 * since setup wrote it is left as it is, and so is the setting.
 */
function renewStatusLine(agent: StatusLineAgent, machine: Machine, state: SetupState, file: string, edit: Extract<Edit, { path: string }>, earlier: Recorded): Offered {
  const saved = originalFile(machine, agent);
  if (earlier.original === undefined && present(saved)) {
    return { ok: true, notice: true, done: `kept your status line: setup won't reuse or replace the saved command in ${printedPath(saved)}` };
  }
  if (earlier.original !== undefined) {
    const bytes = readRegularFile(saved);
    if (bytes === undefined || sha256(bytes) !== earlier.original) return { ok: true, notice: true, done: `kept your status line: the saved command in ${printedPath(saved)} changed since setup wrote it` };
  }
  if (machine.dryRun) {
    machine.say(`  would update statusLine in ${printedPath(file)} to ${JSON.stringify(edit.setting)}, for this pdd-kit`);
    return { ok: true, done: "status line would be updated" };
  }
  // The record goes first, as when setup first wrote it.
  state.statusLine = { ...state.statusLine, [agent.id]: { ...earlier, wrote: edit.setting, written: sha256(edit.after) } };
  saveState(machine, state);
  machine.say(`  updating statusLine in ${printedPath(file)} to ${JSON.stringify(edit.setting)}, for this pdd-kit`);
  writeAtomically(edit.path, edit.after);
  return { ok: true, done: "status line updated for this pdd-kit" };
}

/** What setup recorded of the status line it added to `agent`, if it added one. */
function recorded(agent: { id: string }, state: SetupState): Recorded | undefined {
  const record = state.statusLine?.[agent.id];
  return record === undefined || "declined" in record ? undefined : record;
}

/** The record and the settings file it names, as the file system resolves it now: what uninstall's removal is bound to. */
const bindingOf = (record: Recorded) => `${JSON.stringify(record)}\n${realPath(record.settings)}`;

/**
 * What uninstall lists for `agent`'s status line, and what it binds the removal the person agrees to: setup's record and
 * the settings file it names, as they were then. Undefined when setup added no status line there.
 */
export function listedStatusLine(agent: { id: string; label: string }, state: SetupState): { line: string; binding: string } | undefined {
  const record = recorded(agent, state);
  if (record === undefined) return undefined;
  return { line: `PDD Kit's status line in ${printedPath(record.settings)}, putting back what ${agent.label} had`, binding: bindingOf(record) };
}

/**
 * Puts back the status line setting setup found in `agent`'s settings, while the file's statusLine is still the one setup
 * wrote: the setting as it was, or no setting; and no file, when setup made it and it is still byte for byte what setup
 * wrote. A setting someone changed since stays, and is named; so does the original command's file in PDD Kit's folder,
 * unless it is still what setup wrote. Only the record and settings file uninstall listed, as `listed` binds them, are
 * touched: when either changed since, everything stays as it is. Undefined when setup changed nothing there.
 */
export function restoreStatusLine(agent: { id: string; label: string }, machine: Machine, state: SetupState, listed: string | undefined): { ok: true; done: string } | { ok: false; why: string } | undefined {
  const record = recorded(agent, state);
  if (record === undefined) return undefined;
  if (listed !== bindingOf(record)) return { ok: true, done: `kept ${printedPath(record.settings)} as it is: setup's record of it, or the file it names, changed after uninstall listed it` };
  const { settings: path, created, before, wrote, written, original } = record;
  const verb = (doing: string, would: string) => (machine.dryRun ? would : doing);
  const now = readSettings(path);
  if ("problem" in now) return { ok: false, why: `couldn't put back ${agent.label}'s status line: ${now.problem}` };
  let done: string;
  const onlyStatusLine = Object.keys(now.config).length === 1 && Object.hasOwn(now.config, "statusLine");
  if (same(now.config.statusLine, wrote) && created && onlyStatusLine && now.text !== null && sha256(now.text) === written) {
    machine.say(`  ${verb("removing", "would remove")} ${printedPath(path)}, which setup made`);
    if (!machine.dryRun) rmSync(now.path, { force: true });
    done = "removed the settings file setup made";
  } else if (same(now.config.statusLine, wrote)) {
    machine.say(`  ${verb("putting back", "would put back")} the statusLine setting in ${printedPath(path)} as it was before setup`);
    if (!machine.dryRun) {
      const { statusLine: _, ...rest } = now.config;
      writeAtomically(now.path, jsonLike(now.text ?? "", before === undefined ? rest : { ...now.config, statusLine: before }));
    }
    done = "put back the status line setting as it was";
  } else if (same(now.config.statusLine, before)) {
    done = "the status line setting is as it was before setup";
  } else {
    done = `kept the statusLine setting in ${printedPath(path)}: it changed since setup set it`;
  }
  const saved = originalFile(machine, agent);
  if (original !== undefined && present(saved)) {
    const folder = dirname(saved);
    // Through a ~/.pdd-kit that is a link, the file would be somewhere else: uninstall removes nothing there.
    const ownFolders = [machine.dataHome, folder].every(path => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true);
    const bytes = ownFolders ? readRegularFile(saved) : undefined;
    if (!ownFolders) {
      done += `; kept ${printedPath(saved)}: its folder is a link`;
    } else if (bytes !== undefined && sha256(bytes) === original) {
      machine.say(`  ${verb("removing", "would remove")} ${printedPath(saved)}`);
      if (!machine.dryRun) {
        rmSync(saved, { force: true });
        if (readdirSync(folder).length === 0) rmdirSync(folder);
      }
    } else {
      done += `; kept ${printedPath(saved)}: it changed since setup wrote it`;
    }
  }

  if (!machine.dryRun) {
    const others = Object.fromEntries(Object.entries(state.statusLine ?? {}).filter(([id]) => id !== agent.id));
    if (Object.keys(others).length) state.statusLine = others;
    else delete state.statusLine;
  }
  return { ok: true, done };
}
