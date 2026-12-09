import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { userPinnedVerus } from "./backends/verus/bundle.ts";

/**
 * The folder of the `pdd-kit` command: `pdd-kit` for sh and Git Bash, `pdd-kit.ps1` for PowerShell, `pdd-kit.cmd` for
 * cmd, each running `pdd-kit.mjs` beside it. An agent puts it first on its shell's PATH so the skills' `pdd-kit tool …`
 * commands run this PDD Kit.
 */
export const pddKitBinDirectory = fileURLToPath(new URL("../bin", import.meta.url));

/** What an agent's shell needs to run PDD Kit's commands: folders to put first on its PATH, in order, and variables to set. */
export interface SessionEnvironment {
  pathPrepend: string[];
  env: Record<string, string>;
}

export interface SessionEnvironmentOptions {
  /** The session's folder. Nothing of it goes on PATH: a repository can hold programs under any name. */
  cwd: string;
  env?: NodeJS.ProcessEnv;
  home?: string;
}

/**
 * The environment an agent session gives its shell: the pinned Verus first when it is installed where only the person
 * writes (pdd-kit's tools folder or `~/.local/verus`; its release bundle holds `verus`, `cargo-verus` and Z3, and the
 * skills run `cargo verus verify` and `verus` directly), with its Z3 named in VERUS_Z3_PATH unless that is set already,
 * so a crate nothing changed in stays fresh between runs; then the `pdd-kit` command. It only looks: it installs nothing
 * (pdd-setup does), and never takes a program from the session's folder.
 */
export async function sessionEnvironment({ env = process.env, home = homedir() }: SessionEnvironmentOptions): Promise<SessionEnvironment> {
  const pathPrepend: string[] = [];
  const variables: Record<string, string> = {};
  const verus = userPinnedVerus(env, home);
  if (verus !== undefined) {
    pathPrepend.push(verus);
    const z3 = join(verus, process.platform === "win32" ? "z3.exe" : "z3");
    if (!env.VERUS_Z3_PATH && existsSync(z3)) variables.VERUS_Z3_PATH = z3;
  }
  pathPrepend.push(pddKitBinDirectory);
  return { pathPrepend, env: variables };
}

/** The shells `pdd-kit tool env` writes for. */
export const environmentShells = ["sh", "powershell"] as const;
export type EnvironmentShell = (typeof environmentShells)[number];

const shQuote = (text: string) => `'${text.replaceAll("'", `'\\''`)}'`;
/** PowerShell reads ‘ ’ ‚ ‛ as single quotes too, so each of them doubles inside a quoted value, as `'` does. */
const powershellQuote = (text: string) => `'${text.replace(/['\u2018\u2019\u201A\u201B]/g, quote => quote + quote)}'`;

/**
 * `environment` as lines `shell` runs to set it: for sh, `export` lines a POSIX shell, bash or zsh sources (and an
 * agent's session-start environment file takes); for PowerShell, `$env:` assignments. Every value is quoted, so a path
 * with spaces or quotes stays one value, and PATH keeps what it had after the new folders.
 */
export function formatSessionEnvironment({ pathPrepend, env }: SessionEnvironment, shell: EnvironmentShell): string {
  const lines: string[] = [];
  if (shell === "sh") {
    if (pathPrepend.length) lines.push(`export PATH=${pathPrepend.map(shQuote).join(":")}:"$PATH"`);
    for (const [name, value] of Object.entries(env)) lines.push(`export ${name}=${shQuote(value)}`);
  } else {
    if (pathPrepend.length) lines.push(`$env:PATH = ${[...pathPrepend.map(powershellQuote), "$env:PATH"].join(" + [IO.Path]::PathSeparator + ")}`);
    for (const [name, value] of Object.entries(env)) lines.push(`$env:${name} = ${powershellQuote(value)}`);
  }
  return lines.map(line => `${line}\n`).join("");
}

/** The read-only MCP server of programming-language research papers the skills search (titles, abstracts, citations). */
export const pldbServer = {
  name: "pldb",
  url: "https://pldb.kirancodes.me/mcp",
  description: "Search titles, abstracts and citations of programming-languages research papers (POPL, PLDI, ICFP, OOPSLA, CAV, ITP, CPP and more, 1973 to today); read-only, no sign-in",
} as const;
