/**
 * The rules system.ts applies to name a machine's platform and to choose a pinned tool's build for it, apart from asking
 * the machine, which Node's report and the sh lines in system.ts do: the name a platform gets, the one of a pin's builds
 * that runs here, the `case` patterns a platform's row of an install's sh guard takes, and how a person reads a
 * platform's name. It lives in verus/ because the Verus part of trust-gate.mjs is built from that folder's modules
 * alone, and both system.ts and verus/system.ts call it.
 */

/** A platform as pdd-kit names it: Node's `<platform>-<arch>`, with `-musl` after it when the C library is musl. */
export function platformName(platform: string, arch: string, musl: boolean): string {
  // The platform rule names a machine by its os and arch, with -musl after them exactly when its C library is musl
  //@ ensures musl ==> \result === platform + "-" + arch + "-musl"
  //@ ensures !musl ==> \result === platform + "-" + arch
  if (musl) return platform + "-" + arch + "-musl";
  return platform + "-" + arch;
}

/** The build {@link buildFor} picks, and whether there is one: `build` is empty when `found` is false. */
export type Pick = { found: boolean; build: string };

/**
 * The one of `platforms`, a pin's builds, whose build runs on `here`: `here` itself, else, on Windows on ARM64,
 * win32-x64, whose build it runs emulated.
 */
export function buildFor(platforms: string[], here: string): Pick {
  // The build rule takes a pin's build only when it is named exactly for this machine, or win32-x64 for an ARM64 Windows, which runs it emulated, so a musl machine never gets a glibc build
  //@ ensures \result.found <==> ((here in platforms) || (here === "win32-arm64" && ("win32-x64" in platforms)))
  //@ ensures (here in platforms) ==> \result.build === here
  //@ ensures \result.found ==> (\result.build === here || (here === "win32-arm64" && \result.build === "win32-x64"))
  //@ ensures \result.found ==> (\result.build in platforms)
  //@ ensures !\result.found ==> \result.build === ""
  if (platforms.includes(here)) return { found: true, build: here };
  if (here === "win32-arm64" && platforms.includes("win32-x64")) return { found: true, build: "win32-x64" };
  return { found: false, build: "" };
}

/** A platform's row of an install's sh guard, and whether the row is there: `patterns` is empty when `listed` is false. */
export type Row = { listed: boolean; patterns: string };

/**
 * The row of `platform`, whose machines' `$system` matches `patterns`, among the rows of `platforms`, a pin's builds:
 * there only when `platforms` has `platform`, and win32-x64's takes an ARM64 Windows too, by `arm64Patterns`, when
 * `platforms` has no win32-arm64 build, as {@link buildFor} takes win32-x64's build for it.
 */
export function rowFor(platform: string, patterns: string, arm64Patterns: string, platforms: string[]): Row {
  // The install's machine check has a platform's row only when the pin has that platform's build, and an ARM64 Windows joins the win32-x64 row only when the pin has no win32-arm64 build
  //@ ensures \result.listed <==> (platform in platforms)
  //@ ensures !\result.listed ==> \result.patterns === ""
  //@ ensures (platform in platforms) && platform === "win32-x64" && !("win32-arm64" in platforms) ==> \result.patterns === arm64Patterns + " | " + patterns
  //@ ensures (platform in platforms) && (platform !== "win32-x64" || ("win32-arm64" in platforms)) ==> \result.patterns === patterns
  if (!platforms.includes(platform)) return { listed: false, patterns: "" };
  if (platform === "win32-x64" && !platforms.includes("win32-arm64")) return { listed: true, patterns: arm64Patterns + " | " + patterns };
  return { listed: true, patterns: patterns };
}

/** `platform` as a person reads it: a Linux platform named without `-musl`, `linux-<arch>`, is named a glibc one. */
export function platformLabel(platform: string): string {
  // A Linux platform named with no C library reads as a glibc one, and every other platform reads as its own name
  //@ ensures platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0 ==> \result === platform + " with glibc"
  //@ ensures !(platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0) ==> \result === platform
  if (platform.slice(0, 6) === "linux-" && platform.length > 6 && platform.slice(6, platform.length).indexOf("-") < 0) return platform + " with glibc";
  return platform;
}
