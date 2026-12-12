import { createHash } from "node:crypto";
import { lstatSync, readdirSync, rmdirSync, rmSync } from "node:fs";
import { basename, join, parse, sep } from "node:path";
import { parseArgs } from "node:util";

import { agents, type Outcome } from "./agents.ts";
import { copyPlan, keptLines, recordFile, removeCopy, sizeOf } from "./installed-copy.ts";
import { AgentProgram, machineFor, readState, writeState, type Machine } from "./machine.ts";
import { findProgram, present, readRegularFile, realPathAsStored, runProgram } from "./programs.ts";
import { foldersBetween, isMarkFor, safeFolder } from "./removal-rules.ts";
import { printedPath } from "./printed-path.ts";
import { listedStatusLine, restoreStatusLine } from "./status-line.ts";

/** Where a command prints, and how it asks the person a question: undefined when no one is there to answer. */
export interface UninstallIo {
  out(text: string): void;
  err(text: string): void;
  ask?: (question: string) => Promise<string>;
}

export const uninstallHelp = [
  "Removes PDD Kit from each coding agent and from this machine.",
  ["Usage:", "  pdd-kit uninstall [--dry-run] [--purge] [--yes]"].join("\n"),
  [
    "Uninstall removes what PDD Kit's installer and `pdd-kit setup` put in place: each agent's PDD Kit integration, the",
    "pdd-kit command, and the files the installer put in ~/.pdd-kit/app. It never removes a plugin, file or setting they",
    "didn't put there, or a file that changed since; it names each one it keeps, and keeps the folders that hold them.",
    "Your plans stay in your projects. If uninstall stops after it removed the pdd-kit command, run PDD Kit's installer",
    "again, then pdd-kit uninstall, to finish.",
  ].join("\n"),
  [
    "With --purge it also removes setup's record, each proof toolchain PDD Kit installed in ~/.pdd-kit/tools, and the",
    "Verus account's build folders in ~/.pdd-kit/verus/targets when PDD Kit marked them as its own. It keeps a folder",
    "PDD Kit didn't mark as its own, and anything else in ~/.pdd-kit. Before it removes anything, uninstall lists what it",
    "removes, with sizes, and what it keeps.",
  ].join("\n"),
  [
    "Options:",
    "  --dry-run   Prints what uninstall would remove, and removes nothing.",
    "  --purge     Also removes setup's record, the proof toolchains PDD Kit installed and the Verus account's build",
    "              folders. You type purge to confirm.",
    "  --yes, -y   Removes without asking. Without a terminal to ask in, uninstall needs it.",
    "  -h, --help  Prints this help and exits.",
  ].join("\n"),
  ["Exit codes:", "  0  PDD Kit is removed, or the dry run printed its plan.", "  1  Removing something failed, or you didn't confirm; the output says what.", "  2  An option wasn't recognized."].join("\n"),
  ["Example:", "  pdd-kit uninstall --dry-run"].join("\n"),
].join("\n\n");

/** The marks PDD Kit's installers write into what they make, so nothing else is ever removed. */
const marks = {
  command: "# Installed by PDD Kit's installer.",
  windowsCommand: "@REM Installed by PDD Kit's installer.",
  windowsScript: "// Installed by PDD Kit's installer.",
};

/** Whether `path` is a regular file (never a link) that holds `mark`. */
function marked(path: string, mark: string): boolean {
  return readRegularFile(path)?.toString("utf8").includes(mark) === true;
}

/** The files and folders uninstall may remove on this machine, each only when the installer made it. */
function installed(machine: Machine): { files: string[]; app?: string; pathEntry?: string } {
  const files: string[] = [];
  let pathEntry: string | undefined;
  if (machine.platform === "win32") {
    const bin = join(machine.command, "..");
    if (marked(machine.command, marks.windowsCommand)) files.push(machine.command);
    if (marked(join(bin, "pdd-kit.mjs"), marks.windowsScript)) files.push(join(bin, "pdd-kit.mjs"));
    if (present(join(bin, "..", "added-to-path"))) pathEntry = bin;
  } else if (marked(machine.command, marks.command)) {
    files.push(machine.command);
  }
  // The installer's own copy of PDD Kit: a release it unpacked, or a clone it made; never a checkout someone runs from.
  const app = join(machine.dataHome, "app");
  // Only a folder in a data folder that is a folder itself: through a link, the copy would be somewhere else.
  const own = realFolder(machine.dataHome) && realFolder(app) && (present(join(app, ".pdd-kit-installer")) || present(join(app, ".git", "pdd-kit-installer")));
  return { files, pathEntry, ...(own ? { app } : {}) };
}

/** Whether `path` is a folder itself, not a link to one (or a junction, on Windows). */
const realFolder = (path: string) => lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === true;

/**
 * Whether removing `folder` is safe: it is a real folder, not a link, and it is neither a filesystem root nor the home
 * folder nor one of their ancestors.
 */
function safeToRemove(folder: string, machine: Machine): boolean {
  const stat = lstatSync(folder, { throwIfNoEntry: false });
  if (stat === undefined || !stat.isDirectory() || stat.isSymbolicLink()) return false;
  // Each as the file system names it, so the home in another case, or by its 8.3 short name, is still the home; a path
  // that can't be resolved throws, and nothing is removed.
  const target = realPathAsStored(folder);
  return safeFolder(target, realPathAsStored(machine.home), parse(target).root, separator(machine));
}

/** The separator of the paths `machine`'s file system names. */
const separator = (machine: Machine) => (machine.platform === "win32" ? "\\" : "/");

/**
 * Whether `folder` is a proof toolchain's folder that PDD Kit marked as its own install of `tool` at `version`: its
 * `.pdd-kit-tool.json` is, byte for byte, the one line an install writes, `{"tool":…,"version":…,"id":…}` and a newline,
 * under an id of lowercase hex and dashes. The same record laid out otherwise, with more in it, or inside other text
 * isn't PDD Kit's, as the installs that repair a folder under its mark read it too. The proved rule decides on the mark
 * read as latin1, one character per byte, so the text is the line exactly when the bytes are. A tool or version that
 * isn't printable ASCII without `"` or `\` is never PDD Kit's: its installs refuse such a tool, so none has a mark.
 */
function markedTool(folder: string, tool: string, version: string): boolean {
  const file = join(folder, ".pdd-kit-tool.json");
  try {
    if (!lstatSync(folder).isDirectory()) return false;
    const bytes = readRegularFile(file);
    if (bytes === undefined) return false;
    return isMarkFor(bytes.toString("latin1"), tool, version);
  } catch {
    return false;
  }
}

/** The entries of `folder`, each typed by lstat: Windows' directory listing calls a junction a folder, and it isn't one. */
const entries = (folder: string) =>
  readdirSync(folder).map(name => {
    const stat = lstatSync(join(folder, name));
    return { name, isFile: () => stat.isFile(), isDirectory: () => stat.isDirectory() };
  });

/**
 * What tells the `path` uninstall listed from one put in its place while uninstall asked: the folder or file itself,
 * and the SHA-256 of `file`, the regular file that names it as PDD Kit's (an install record or a tool mark, each with
 * an id of its own install, or setup's record). Undefined when `file` is gone or isn't a regular file.
 */
function identity(path: string, file: string): string | undefined {
  try {
    const stat = lstatSync(path);
    const bytes = readRegularFile(file);
    if (bytes === undefined) return undefined;
    return `${stat.dev}:${stat.ino}:${createHash("sha256").update(bytes).digest("hex")}`;
  } catch {
    return undefined;
  }
}

/** The tools folder's folder of PDD Kit's own records of its installs: their locks (see the core's install.ts). */
const installRecords = ".pdd-kit";

/** The folder in PDD Kit's data folder where the Verus account builds, one private folder per checkout (see the core's account.ts). */
const verusTargets = join("verus", "targets");

/** The mark the core's account.ts writes in the folder of the Verus account's builds it made (`accountTargetsMark`). */
const verusTargetsMark = { name: ".pdd-kit-verus-targets", text: "PDD Kit's Verus trust account builds here.\n" };

/** Whether `folder` is the Verus account's build folder that PDD Kit made: a folder, never a link, holding its mark exactly. */
function markedTargets(folder: string): boolean {
  if (!realFolder(folder)) return false;
  return readRegularFile(join(folder, verusTargetsMark.name))?.toString("utf8") === verusTargetsMark.text;
}

/** The identity of a path --purge removes: setup's record, or a tool's folder or the Verus account's build folder by its mark. */
function purgedIdentity(path: string): string | undefined {
  if (path.endsWith(`${sep}${verusTargets}`)) return identity(path, join(path, verusTargetsMark.name));
  return identity(path, basename(path) === "setup.json" ? path : join(path, ".pdd-kit-tool.json"));
}

/**
 * What --purge removes from PDD Kit's data folder `data` besides the installer's copy: setup's record, and each
 * tools/<tool>/<version> folder that PDD Kit marked as its own install. Everything else there stays, by path: a copy in
 * app that the installer didn't make, toolchain folders without the mark, and anything someone put there. The tools
 * folder's `.pdd-kit`, PDD Kit's own records of its installs (their locks), is no toolchain: it is neither listed nor
 * kept, and goes once no toolchain is left beside it.
 */
function purgePlan(data: string, ownApp: boolean): { remove: string[]; keep: string[] } {
  const remove: string[] = [];
  const keep: string[] = [];
  for (const entry of entries(data)) {
    const path = join(data, entry.name);
    if (entry.name === "app" && ownApp) continue;
    if (entry.name === "setup.json" && entry.isFile()) {
      remove.push(path);
    } else if (entry.name === "verus" && entry.isDirectory()) {
      // The Verus account's build folders go whole when PDD Kit marked them as its own; anything else in verus stays.
      for (const inner of entries(path)) (inner.name === "targets" && markedTargets(join(path, inner.name)) ? remove : keep).push(join(path, inner.name));
    } else if (entry.name === "tools" && entry.isDirectory()) {
      for (const tool of entries(path)) {
        if (tool.name === installRecords) continue;
        const toolPath = join(path, tool.name);
        if (!tool.isDirectory()) keep.push(toolPath);
        else for (const version of entries(toolPath)) (version.isDirectory() && markedTool(join(toolPath, version.name), tool.name, version.name) ? remove : keep).push(join(toolPath, version.name));
      }
    } else {
      keep.push(path);
    }
  }
  return { remove, keep };
}

const sized = (bytes: number) =>
  bytes < 1024 ** 2 ? `${Math.ceil(bytes / 1024)} KB` : bytes < 1024 ** 3 ? `${Math.round(bytes / 1024 ** 2)} MB` : `${(bytes / 1024 ** 3).toFixed(1)} GB`;

/** Removes `folder` when it is an empty folder itself: never through a link or a junction, which rmdir would remove. */
function removeIfEmpty(folder: string): void {
  if (!realFolder(folder)) return;
  try {
    if (readdirSync(folder).length === 0) rmdirSync(folder);
  } catch {
    return;
  }
}

/** Takes the pdd-kit command's folder off the user's PATH on Windows, as the installer stored it in the registry. */
function removePathEntry(machine: Machine, folder: string): boolean {
  const script = [
    "$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)",
    "if ($null -eq $key -or $null -eq $key.GetValue('Path')) { exit 0 }",
    "$kind = $key.GetValueKind('Path')",
    "$text = [string]$key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)",
    "$kept = @($text -split ';' | Where-Object { [Environment]::ExpandEnvironmentVariables($_).TrimEnd('\\') -ne $env:PDD_KIT_BIN.TrimEnd('\\') })",
    "if ($kept.Count -gt 0 -and ($kept -join '')) { $key.SetValue('Path', ($kept -join ';'), $kind) } else { $key.DeleteValue('Path', $false) }",
    "$key.Close()",
    "[Environment]::SetEnvironmentVariable('PDD_KIT_INSTALLER', '1', 'User')",
    "[Environment]::SetEnvironmentVariable('PDD_KIT_INSTALLER', $null, 'User')",
  ].join("\n");
  const powershell = join(machine.env.SystemRoot ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const ran = runProgram(powershell, ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")], {
    env: { ...machine.env, PDD_KIT_BIN: folder },
    platform: machine.platform,
  });
  if (ran.status !== 0) return false;
  rmSync(join(folder, "..", "added-to-path"), { force: true });
  return true;
}

/**
 * Runs `pdd-kit uninstall` with `args`; resolves with the exit code. It asks before it removes anything, unless --yes
 * says the person already agreed; with nobody to ask and no --yes, it removes nothing.
 */
export async function runUninstall(args: readonly string[], io: UninstallIo, env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform): Promise<number> {
  let values;
  try {
    ({ values } = parseArgs({ args: [...args], strict: true, options: { "dry-run": { type: "boolean" }, purge: { type: "boolean" }, yes: { type: "boolean", short: "y" }, help: { type: "boolean", short: "h" } } }));
  } catch (error) {
    io.err(`${(error as Error).message}\nRun pdd-kit uninstall --help for its options.\n`);
    return 2;
  }
  if (values.help) {
    io.out(`${uninstallHelp}\n`);
    return 0;
  }
  const dryRun = values["dry-run"] === true;
  const purge = values.purge === true;
  const machine = machineFor({ env, platform, dryRun, say: line => io.out(`${line}\n`) });
  const found = agents.filter(agent => (agent.platforms ?? [platform]).includes(platform)).map(agent => ({ agent, file: findProgram(agent.program, env, platform) }));
  const mine = installed(machine);
  const data = machine.dataHome;

  const copy = mine.app === undefined ? undefined : copyPlan(mine.app);
  const shownCopy = copy === undefined ? undefined : identity(mine.app!, recordFile(mine.app!));
  const purged = purge && safeToRemove(data, machine) ? purgePlan(data, mine.app !== undefined) : { remove: [], keep: [] };
  const shownPurge = new Map(purged.remove.map(path => [path, purgedIdentity(path)]));
  const listedState = readState(machine);
  // Each status line uninstall lists, bound to setup's record of it and the settings file it names, as they are now.
  const listedStatusLines = new Map(agents.flatMap(agent => {
    const listed = listedStatusLine(agent, listedState);
    return listed === undefined ? [] : [[agent.id, listed] as const];
  }));
  io.out("Uninstall removes:\n");
  for (const { agent, file } of found) if (file) io.out(`  PDD Kit's ${agent.label} integration, if setup made it\n`);
  for (const listed of listedStatusLines.values()) io.out(`  ${listed.line}\n`);
  for (const file of mine.files) io.out(`  ${file}\n`);
  if (mine.pathEntry) io.out(`  ${mine.pathEntry} from your PATH\n`);
  if (copy) io.out(`  the files PDD Kit's installer put in ${mine.app} (${sized(copy.bytes)})\n`);
  for (const path of purged.remove) io.out(`  ${path} (${sized(sizeOf(path))})\n`);
  // Through a ~/.pdd-kit that is a link, everything would be somewhere else: uninstall removes nothing in it.
  const linkedData = present(data) && !realFolder(data) ? `  ${data}: it is a link, or not a folder, so uninstall removes nothing in it. Replace it with a folder, or remove what you don't need in it yourself\n` : undefined;
  const keeps = [
    ...(linkedData ? [linkedData] : []),
    ...(mine.app !== undefined && copy === undefined ? [`  ${mine.app}: the installer that made it kept no record of the files it put there\n`] : []),
    ...(copy?.keep.length ? [keptLines(mine.app!, copy.keep)] : []),
    ...(purged.keep.length ? [keptLines(data, purged.keep.map(path => path.slice(data.length + 1)))] : []),
  ];
  if (keeps.length) io.out(`It keeps what PDD Kit didn't put there, or what changed since:\n${keeps.join("")}`);
  if (!purge && present(join(data, "tools"))) io.out(`It keeps the proof toolchains in ${join(data, "tools")}; pass --purge to remove the ones PDD Kit installed.\n`);
  if (!purge && present(join(data, verusTargets))) io.out(`It keeps the Verus account's build folders in ${join(data, verusTargets)}; pass --purge to remove them.\n`);
  if (dryRun) {
    io.out("\n");
    for (const { agent, file } of found) {
      if (file === undefined) continue;
      io.out(`${agent.label}:\n`);
      agent.uninstall(new AgentProgram(machine, file, agent.program), machine, listedState);
    }
    for (const agent of agents) {
      if (!listedStatusLines.has(agent.id)) continue;
      io.out(`${agent.label}'s status line:\n`);
      restoreStatusLine(agent, machine, listedState, listedStatusLines.get(agent.id)?.binding);
    }
    io.out("\nDry run: nothing changed.\n");
    return 0;
  }

  if (!values.yes) {
    if (io.ask === undefined) {
      io.err("Uninstall needs --yes when there is no terminal to ask in. Nothing was removed.\n");
      return 1;
    }
    const word = purge ? "purge" : "yes";
    const answer = await io.ask(purge ? "\nThe proof toolchains take a new download to bring back. Type purge to remove what's listed: " : "\nRemove PDD Kit? Type yes to go on: ");
    if (answer.trim() !== word) {
      io.out("Nothing was removed.\n");
      return 1;
    }
  }

  const state = readState(machine);
  const problems: string[] = [];
  // Setup's record is rewritten only while it is the one --purge listed, if it listed one: one put in its place while
  // uninstall asked stays as it is, and --purge keeps it. It is saved after each agent, so a run stopped at a later agent
  // keeps what the earlier agents' removal changed in it.
  const record = join(data, "setup.json");
  const save = () => {
    // With no record, uninstall has nothing to note in one: it writes none, so --purge leaves none.
    if (!present(record) && Object.keys(state).length === 0) return true;
    const listedRecord = shownPurge.get(record);
    if (!((!present(data) || realFolder(data)) && (!shownPurge.has(record) || (listedRecord !== undefined && purgedIdentity(record) === listedRecord)))) return false;
    writeState(machine, state);
    if (shownPurge.has(record)) shownPurge.set(record, purgedIdentity(record));
    return true;
  };
  // An agent that saves the record before its command runs saves it the same way, and its command doesn't run when the
  // record can't be saved: the record that is there would still name what the command removes.
  machine.save = () => {
    if (save()) return;
    if (present(data) && !realFolder(data)) throw new Error(`${data} is a link, or not a folder, so uninstall can't save setup's record in it, and changed nothing here`);
    throw new Error(`setup's record ${printedPath(record)} was replaced while uninstall asked, so uninstall changed nothing here`);
  };
  for (const { agent, file } of found) {
    if (file === undefined) continue;
    io.out(`Removing PDD Kit from ${agent.label}\n`);
    let outcome: Outcome;
    try {
      outcome = agent.uninstall(new AgentProgram(machine, file, agent.program), machine, state);
    } catch (error) {
      outcome = { ok: false, why: (error as Error).message };
    }
    if (outcome.ok) io.out(`  ${outcome.done}\n`);
    else problems.push(`${agent.label}: ${outcome.why}`);
    save();
  }
  save();
  // The status lines setup added are put back after the integrations, whether or not each agent's command is still here.
  for (const agent of agents) {
    if (listedStatusLine(agent, state) === undefined) continue;
    io.out(`Putting back ${agent.label}'s status line\n`);
    let outcome: Outcome;
    try {
      outcome = restoreStatusLine(agent, machine, state, listedStatusLines.get(agent.id)?.binding)!;
    } catch (error) {
      outcome = { ok: false, why: (error as Error).message };
    }
    if (outcome.ok) io.out(`  ${outcome.done}\n`);
    else problems.push(`${agent.label}: ${outcome.why}`);
    save();
  }
  // A command or folder stays when an agent still holds PDD Kit, so the person can run uninstall again after fixing it.
  if (problems.length) {
    io.err(`\nUninstall stopped before removing the pdd-kit command:\n${problems.map(problem => `  ${problem}`).join("\n")}\nFix these, then run pdd-kit uninstall again.\n`);
    return 1;
  }
  // What the installer made, read again now: the person may have changed something while uninstall asked, and the
  // agents' removal ran in between.
  const now = installed(machine);
  // The PATH entry comes off first: if that fails, the command stays where PATH finds it, to run uninstall again.
  if (now.pathEntry && !removePathEntry(machine, now.pathEntry)) {
    io.err(`Uninstall couldn't take ${now.pathEntry} off your PATH, so it kept the pdd-kit command. Run pdd-kit uninstall again, or remove that folder from your PATH in Settings > Environment variables.\n`);
    return 1;
  }
  try {
    for (const file of now.files) rmSync(file, { force: true });
  } catch (error) {
    // On Windows the command is two files, the launcher first: once it is gone, only the installer's command is left.
    const next = present(machine.command) ? "Fix that, then run pdd-kit uninstall again." : "Run PDD Kit's installer again, then pdd-kit uninstall, to finish.";
    io.err(`\nUninstall couldn't remove all of the pdd-kit command: ${(error as Error).message}\n${next}\n`);
    return 1;
  }
  // From here on the pdd-kit command is gone, so a run that stops can only be finished with the installer's command again.
  try {
    if (platform === "win32") for (const folder of [join(machine.command, ".."), join(machine.command, "..", "..")]) removeIfEmpty(folder);
    // What was kept, by path: the installer's copy and the data folder are read again, as the command was.
    const kept: string[] = linkedData && !purge ? [linkedData] : [];
    // Only the copy the list showed goes: one that another install put there while uninstall asked stays.
    if (now.app !== undefined) {
      if (mine.app === undefined) kept.push(`  ${now.app}: another install put it there while uninstall asked\n`);
      else if (shownCopy === undefined) kept.push(`  ${now.app}: the installer that made it kept no record of the files it put there\n`);
      else if (identity(now.app, recordFile(now.app)) !== shownCopy || !safeToRemove(now.app, machine)) kept.push(`  ${now.app}: another install replaced it while uninstall asked\n`);
      else kept.push(keptLines(now.app, removeCopy(now.app).kept));
    }
    if (purge && present(data)) {
      if (safeToRemove(data, machine)) {
        // Only what the list showed goes, and only while it still is what the list said: anything that became PDD Kit's
        // while uninstall asked stays.
        const plan = purgePlan(data, now.app !== undefined);
        // Checked just before each one goes: the folders on its way are folders, not links, and it is the one listed. Each
        // path is the data folder and names joined by this host's path.join, so its folders are split at this host's separator.
        const listed = (path: string) =>
          [data, ...foldersBetween(data, path, sep)].every(realFolder) && shownPurge.get(path) !== undefined && shownPurge.get(path) === purgedIdentity(path);
        const left = [...plan.keep];
        for (const path of plan.remove) {
          if (listed(path)) rmSync(path, { recursive: true, force: true });
          else left.push(path);
        }
        if (left.length) kept.push(keptLines(data, left.map(path => path.slice(data.length + 1))));
        const tools = join(data, "tools");
        if (present(tools) && safeToRemove(tools, machine)) {
          for (const inner of entries(tools)) if (inner.isDirectory() && inner.name !== installRecords) removeIfEmpty(join(tools, inner.name));
          const records = join(tools, installRecords);
          if (entries(tools).every(inner => inner.name === installRecords) && present(records) && safeToRemove(records, machine)) rmSync(records, { recursive: true, force: true });
        }
        for (const folder of [tools, join(data, "verus"), data]) removeIfEmpty(folder);
      } else {
        problems.push(`kept ${data}: it is a link, or not a folder, so uninstall removes nothing in it. Replace it with a folder, or remove what you don't need in it yourself.`);
      }
    }
    if (kept.join("")) {
      const remove = platform === "win32" ? "Remove-Item -Recurse -Force <path>" : "rm -rf <path>";
      io.out(`\nKept what PDD Kit didn't put there, or what changed since. Remove what you don't need with ${remove}:\n${kept.join("")}`);
    }
    if (problems.length) {
      io.err(`${problems.map(problem => `  ${problem}`).join("\n")}\n`);
      return 1;
    }
    io.out(`\nPDD Kit is removed.${purge ? "" : present(join(data, "tools")) ? ` The proof toolchains stay in ${join(data, "tools")}.` : ""}\n`);
    return 0;
  } catch (error) {
    io.err(`\nUninstall stopped after it removed the pdd-kit command: ${(error as Error).message}\nRun PDD Kit's installer again, then pdd-kit uninstall, to finish.\n`);
    return 1;
  }
}

