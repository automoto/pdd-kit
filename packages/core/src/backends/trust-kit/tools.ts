import { resolve } from "node:path";

import { leanAuditProgram } from "../lean-kit/audit.ts";
import { UsageError, type ToolHelp } from "../tool-help.ts";
import type { BackendGate } from "../types.ts";
import { lscLockName } from "../lemmascript/lsc-lock.ts";
import { auditProgramFile, trustGateFile, trustGateFolder, trustGateFolderOf, writeTrustGate, type GateBackend } from "./file.ts";
import { trustGate } from "./main.ts";


/**
 * `pdd-kit tool <backend> trust`: the backend's trust gate, as its prove command runs it. A call the gate can't read is
 * told in this command's own usage, not the committed script's.
 */
export const trustTool = (backend: Exclude<GateBackend, "verus">, help: ToolHelp): BackendGate => ({
  describe: help.summary,
  help,
  run: async args => {
    const result = await trustGate([backend, ...args], leanAuditProgram);
    // The gate's own reason, said as this command's, then this command's usage.
    if (result.exitCode === 2) throw new UsageError(`${result.text.split("\n")[0]!.replace(/^trust-gate \S+/, `pdd-kit tool ${backend} trust`)} Usage: ${[help.usage].flat().join(" ")}`);
    return result;
  },
});

/** `pdd-kit tool <backend> trust-gate`: writes the trust gate the backend's CI step runs into the project. */
export const trustGateTool = (backend: GateBackend): BackendGate => {
  const audit = backend === "lemmascript";
  const files = audit ? `${trustGateFile}, ${auditProgramFile} and ${lscLockName}` : trustGateFile;
  // One line of 100 characters at most: with the audit program and lsc's lockfile, the files are the gate's whole name.
  const summary = audit ? `Writes CI's ${files}, adding ${backend}.` : `Writes CI's trust gate, ${files}, adding ${backend} to it.`;
  const help: ToolHelp = {
    summary,
    usage: `pdd-kit tool ${backend} trust-gate [--dir <folder>] [--check]`,
    details: [
      `Writes ${files} into the repository's ${trustGateFolder}/ (or --dir) so CI runs the same checks as \`pdd-kit tool ${backend} trust\` with Node.js 18 or later${audit ? `, and installs lsc from the lockfile ${lscLockName}` : ""}. One ${trustGateFile} serves every in-place backend the project uses: this keeps the backends it already serves and adds ${backend}, and it carries the code of only those backends. Commit ${audit ? "these files" : "it"} and write ${audit ? "them" : "it"} again whenever pdd-kit changes.`,
    ],
    options: [
      { term: "--dir <folder>", description: `The folder to write or check. Default: ${trustGateFolder} in the repository's top folder (the nearest folder at or above the current one with a .git), else in the current folder.` },
      { term: "--check", description: `If set, writes nothing and exits 1 unless the folder holds the gate this pdd-kit writes and it serves ${backend}.` },
    ],
    exitCodes: [
      { term: "0", description: `Wrote the gate, or --check confirmed it is current and serves ${backend}.` },
      { term: "1", description: `--check found the gate missing, outdated, or not serving ${backend}, the write failed, or a file it writes or checks is reached through a symbolic link.` },
      { term: "2", description: "An option wasn't recognized, or --dir is missing its value." },
    ],
    example: `pdd-kit tool ${backend} trust-gate --check`,
    expectedOutput: `${trustGateFolder}/${trustGateFile} is the current trust gate for ${backend}.`,
  };
  return {
    writesProject: true,
    describe: summary,
    help,
    run: async args => {
      const at = args.indexOf("--dir");
      return writeTrustGate(at >= 0 && args[at + 1] !== undefined ? resolve(args[at + 1]!) : trustGateFolderOf(process.cwd()), backend, args.includes("--check"));
    },
  };
};
