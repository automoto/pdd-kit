import { createHash } from "node:crypto";

import { isFolderName, type ToolSource } from "../source.ts";
import { leanToolchainPin } from "./pins.ts";

const officialLean = "leanprover/lean4";

/**
 * The folder a Lean source checked out by its tag goes to, a fork's or Lean's own at a tag pdd-kit doesn't pin: the tag
 * cut to 64 characters with each `-` written `_`, for a reader, then `+` and the SHA-256 of the exact
 * `<owner>/<name>:<tag>`. Two toolchains share it only if their SHA-256s do, letter case included, so a case-insensitive
 * volume keeps them apart too. It holds no `-`, so it is never a folder that a fork's `<owner>-<name>-<tag>` named
 * before; the SHA-256 keeps it apart from the pinned toolchain's folder, its tag; and it is at most 129 characters.
 */
const taggedFolder = (repository: string, tag: string) =>
  `${tag.replaceAll("-", "_").slice(0, 64)}+${createHash("sha256").update(`${repository}:${tag}`).digest("hex")}`;

/**
 * A toolchain as a lean-toolchain file or elan names it, as the repository and tag it checks out: `leanprover/lean4:v4.34.0`,
 * a fork's `<owner>/<repo>:<tag>`, or a bare `v4.34.0` (or `4.34.0`, alone or after the repository) that elan reads as that
 * release's tag. A channel (`stable`, `nightly`, `beta`) names no version until elan resolves it, so it is undefined, like
 * an owner, repository or tag that isn't one safe folder name.
 */
export function parseToolchain(toolchain: string): { repository: string; tag: string } | undefined {
  const text = toolchain.trim();
  const [repository, version] = text.includes(":") ? text.split(/:(.*)/s) as [string, string] : [officialLean, text];
  const parts = repository.split("/");
  if (parts.length !== 2 || !parts.every(isFolderName)) return undefined;
  // elan reads a bare release number, with or without the repository before it, as that release's tag.
  const release = /^v?(\d+\.\d+\.\d+(?:-rc\d+)?)$/.exec(version);
  const tag = release ? `v${release[1]}` : version;
  if (!isFolderName(tag) || /^(?:stable|nightly|beta)$/.test(tag)) return undefined;
  return { repository, tag };
}

/**
 * Lean's own source for a toolchain (see `parseToolchain`), at the commit pdd-kit pins when it is the pinned toolchain.
 * Any other toolchain is checked out by its tag into a folder of its own (`taggedFolder`), so neither a fork nor another
 * tag can stand in for it.
 */
export function leanToolchainSource(toolchain: string): ToolSource | undefined {
  const parsed = parseToolchain(toolchain);
  if (parsed === undefined) return undefined;
  const { repository, tag } = parsed;
  const pinned = repository === officialLean && tag === parseToolchain(leanToolchainPin.toolchain)!.tag;
  return {
    name: "lean",
    title: repository === officialLean ? "Lean" : `Lean (${repository})`,
    repository: `https://github.com/${repository}`,
    version: tag,
    ...pinned ? { commit: leanToolchainPin.commit } : { key: taggedFolder(repository, tag), tag },
    skip: ["stage0"],
    places: [
      { path: "src/Lean/Elab", holds: "the elaborator: how Lean reads each command, term and tactic, and the errors it throws for what it refuses" },
      { path: "src/Init", holds: "the core library every file imports, with its definitions and lemmas" },
      { path: "src/Std", holds: "the standard library: data structures and their lemmas" },
      { path: "src/lake", holds: "Lake, the build tool" },
      { path: "tests/elab", holds: "files Lean elaborates, each feature exercised with the output it gives" },
      { path: "tests/elab_fail", holds: "files Lean rejects, with the exact error each one gets" },
      { path: "tests/lean", holds: "more tests, each with its expected output" },
      { path: "doc", holds: "the manual's sources at this version, a reference that the tests and the code outrank" },
    ],
    refusals: "git grep -n -E 'throwError|throwUnsupportedSyntax' -- src/Lean/Elab",
  };
}
