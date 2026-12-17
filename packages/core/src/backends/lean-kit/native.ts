import { runProcess } from "../../workflows/lib/processes.ts";
import { runUnderInstallLock, sessionOffline } from "../install.ts";
import { posixSh } from "../sh.ts";
import type { ToolHelp } from "../tool-help.ts";
import { elanInstallLines, elanLeanInstalled, leanToolchainInstallLines } from "./elan.ts";
import { elanPin, nativeLeanPin } from "./pins.ts";

export const nativeLeanHelp: ToolHelp = {
  summary: "Installs the pinned Lean toolchain for new native Lean projects.",
  usage: "pdd-kit tool lean install",
  details: [
    `Installs Lean ${nativeLeanPin.version} and Lake in the Elan home. Reuses Elan on PATH or installs Elan ${elanPin.version}. Checks downloads against their SHA-256 pins. Does not change the default toolchain or a project's lean-toolchain file.`,
    "For TypeScript, use pdd-kit tool lemmascript install instead. LemmaScript requires its own Lean version.",
  ],
  options: [],
  exitCodes: [
    { term: "0", description: "Lean matches the pinned commit and Lake starts." },
    { term: "1", description: "Installation or the toolchain check failed." },
    { term: "2", description: "The subcommand or arguments weren't recognized." },
  ],
  example: "pdd-kit tool lean install",
  expectedOutput: `Native Lean toolchain: ${nativeLeanPin.toolchain}`,
};

export async function installNativeLean(signal: AbortSignal): Promise<string> {
  const locate = () => elanLeanInstalled(process.env, process.platform, nativeLeanPin);
  let installed = await locate();
  if ("missing" in installed) {
    if (sessionOffline(process.env)) throw new Error(`Lean ${nativeLeanPin.version} is missing and this session is offline.`);
    for (const [name, pin, lines] of [
      ["elan", elanPin, elanInstallLines(nativeLeanPin)],
      ["lean", nativeLeanPin, leanToolchainInstallLines(nativeLeanPin)],
    ] as const) {
      const code = await runUnderInstallLock(name, pin.version, [posixSh, "-c", lines.join("\n")], signal);
      if (code !== 0) throw new Error(`${name} ${pin.version} install exited ${code}. Download host: github.com/leanprover.`);
    }
    installed = await locate();
  }
  if ("problem" in installed) throw new Error(installed.problem);
  const options = { cwd: process.cwd(), env: installed.env, timeoutMs: 60_000, signal };
  const lean = await runProcess([installed.lean, "--githash"], options);
  if (lean.exit_code !== 0 || lean.stdout.trim() !== nativeLeanPin.commit) {
    throw new Error(`Lean did not report the expected commit for ${nativeLeanPin.toolchain}.`);
  }
  const lake = await runProcess([installed.lake, "--version"], options);
  if (lake.exit_code !== 0) throw new Error(`Lake failed to start for ${nativeLeanPin.toolchain}.`);
  return nativeLeanPin.toolchain;
}
