import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { readdir } from "node:fs/promises";
import { join, resolve } from "node:path";

import { realPathAsStored, repositoryPath } from "../workflows/lib/repository-paths.ts";
import { linkOnTheWay, repositoryTop } from "./contained.ts";
import { containedFolder, containedWrites, NativeModuleMissing } from "./contained-writes.ts";
import { platformOf, toolsHome, ToolInstallStop, type Artifact, type ArtifactTable, type PinnedTool, type Platform } from "./install.ts";
import { UsageError } from "./tool-help.ts";
import type { BackendTool, Command } from "./types.ts";
import { verifierPins, verifierRelease } from "./verifier-pins.ts";
import { completeVerifierParts, matchingVerifierBuilds, selectVerifierPins, verifierFiles, type ArchiveBuild, type ArchivePin } from "./verifier-selection-rules.ts";

export const verifierHost = "github.com";
const verifierHosts = [verifierHost, "release-assets.githubusercontent.com"];
const platforms: readonly Platform[] = [...new Set(verifierPins.flatMap(pin => pin.platform === null ? [] : [pin.platform]))];

function partNumber(value: unknown): number {
  if (value === undefined) return 0;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : -1;
}

function archiveParts(tool: string, version: string, platform: string): ArchivePin[] {
  const pins = verifierPins.map(pin => ({
    tool: pin.tool, version: pin.version, platform: pin.platform ?? "", aliasPlatform: pin.alias ?? "",
    part: partNumber(pin.part), parts: partNumber(pin.parts),
    file: pin.file, sha256: pin.sha256, glibc: pin.glibc?.[platform as Platform],
  }));
  return selectVerifierPins(pins, tool, version, platform, platforms);
}

export function verifierArtifacts(tool: string, version: string): ArtifactTable {
  const files: Partial<Record<Platform, Artifact | Artifact[]>> = {};
  for (const platform of platforms) {
    const parts = archiveParts(tool, version, platform);
    if (!parts.length) continue;
    if (!completeVerifierParts(parts)) {
      throw new ToolInstallStop(tool, version, `${verifierRelease.tag} has inconsistent archive parts for ${tool} ${version} on ${platform}.`);
    }
    const archives = verifierFiles(parts, ".");
    files[platform] = archives.length === 1 ? archives[0]! : archives;
  }
  if (!Object.keys(files).length) throw new ToolInstallStop(tool, version, `${verifierRelease.tag} on ${verifierHost} has no archive for ${tool} ${version}.`);
  return { base: `https://${verifierHost}/githubnext/pdd-kit/releases/download/${verifierRelease.tag}/`, source: "github", files };
}

/** The SHA-256 of a file, or undefined when it can't be read. */
export async function fileSha256(path: string): Promise<string | undefined> {
  const hash = createHash("sha256");
  try {
    for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  } catch {
    return undefined;
  }
  return hash.digest("hex");
}

export async function verifierText(dir: string, name: string): Promise<string> {
  const folder = await containedFolder(dir);
  try {
    return (await folder.read(join(dir, name)))?.text ?? "";
  } finally {
    folder.close();
  }
}

async function buildRecordNames(dir: string, legacyTool?: string): Promise<Set<string> | undefined> {
  const records = (names: string[]) => new Set(names.filter(name => /^pdd-kit-build(?:\.part\d+)?\.json$/i.test(name)));
  try {
    const root = realPathAsStored(resolve(dir), true);
    const folder = await containedWrites(root);
    try {
      const entries = await folder.list(root);
      return entries && records(entries.map(entry => entry.name));
    } finally {
      folder.close();
    }
  } catch (error) {
    if (legacyTool !== "lemmascript" || !(error instanceof NativeModuleMissing)) return undefined;
    try {
      const home = realPathAsStored(resolve(dir));
      if (await repositoryTop(dir) || await repositoryTop(home) || await linkOnTheWay(toolsHome(), dir)
        || repositoryPath(process.cwd(), home) !== undefined) return undefined;
      return records(await readdir(home));
    } catch {
      return undefined;
    }
  }
}

export async function verifierBuild(dir: string, tool: string, version: string): Promise<boolean> {
  const parts = archiveParts(tool, version, platformOf());
  if (!completeVerifierParts(parts)) return false;
  const records = await buildRecordNames(dir);
  if (records?.size !== parts.length) return false;
  const builds: ArchiveBuild[] = [];
  for (const pin of parts) {
    const record = pin.part > 1 ? `pdd-kit-build.part${pin.part}.json` : "pdd-kit-build.json";
    try {
      if (!records.has(record)) return false;
      const build = JSON.parse(await verifierText(dir, record));
      if (typeof build.tool !== "string" || typeof build.version !== "string"
        || (build.platform != null && (typeof build.platform !== "string" || !build.platform))) return false;
      builds.push({
        tool: build.tool, version: build.version, platform: build.platform ?? "",
        part: partNumber(build.part), parts: partNumber(build.parts),
      });
    } catch {
      return false;
    }
  }
  return matchingVerifierBuilds(parts, builds);
}

export function verifierTool(tool: string, version: string, installed: PinnedTool["installed"], legacy?: PinnedTool["installed"]): PinnedTool {
  return {
    tool, version, relocatable: true, hosts: verifierHosts,
    artifacts: () => verifierArtifacts(tool, version),
    install: () => [],
    async installed(dir, signal) {
      if (legacy && dir === join(toolsHome(), tool, version)) {
        if ((await buildRecordNames(dir, tool))?.size === 0) return legacy(dir, signal);
      }
      return await verifierBuild(dir, tool, version) && installed(dir, signal);
    },
  };
}

export const verifierInstallCommand = (id: string): Command => ({ argv: ["pdd-kit", "tool", id, "install"] });

export function verifierInstall(id: string, install: (cwd: string, signal: AbortSignal) => Promise<void>): BackendTool {
  const command = verifierInstallCommand(id).argv.join(" ");
  const summary = `Installs the pinned tools for ${id}.`;
  const success = `The pinned tools for ${id} are installed.`;
  return {
    describe: summary, writesProject: true,
    help: {
      summary, usage: command,
      details: [
        "PDD Kit reuses installed tools. It downloads missing archives from public GitHub releases and checks each pinned SHA-256 before unpacking.",
        `Run pdd-kit tool ${id} ready to check the installation.`,
      ],
      options: [],
      exitCodes: [
        { term: "0", description: "The tools are installed." },
        { term: "1", description: "PDD Kit could not install the tools." },
        { term: "2", description: "The command does not accept arguments or options." },
      ],
      example: command, expectedOutput: success,
    },
    async run(args, signal) {
      if (args.length) throw new UsageError(`${command} takes no arguments.`);
      await install(process.cwd(), signal);
      return success;
    },
  };
}
