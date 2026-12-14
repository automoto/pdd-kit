export type ArchivePin = {
  tool: string;
  version: string;
  platform: string;
  aliasPlatform: string;
  file: string;
  sha256: string;
  part: number;
  parts: number;
  glibc?: string;
};

export function selectVerifierPins(pins: readonly ArchivePin[], tool: string, version: string, platform: string, platforms: readonly string[]): ArchivePin[] {
  // Only supported targets receive the requested tool and version, with each matching native or portable pin's exact filename and SHA-256.
  //@ ensures \result.length <= pins.length
  //@ ensures forall(k: nat, k < \result.length ==> platform in platforms && \result[k].tool === tool && \result[k].version === version && (\result[k].platform === platform || \result[k].platform === "") && \result[k] in pins)
  //@ ensures forall(k: nat, k < pins.length && platform in platforms && pins[k].tool === tool && pins[k].version === version && (pins[k].platform === platform || pins[k].platform === "") ==> pins[k] in \result)
  if (!platforms.includes(platform)) return [];
  return pins.filter(pin => pin.tool === tool && pin.version === version && (pin.platform === platform || pin.platform === ""));
}

export function completeVerifierParts(pins: readonly ArchivePin[]): boolean {
  //@ type i nat
  // One unnumbered archive or every part from one through the declared count must share one target and alias.
  //@ ensures \result <==> (pins.length > 0 && (pins[0].platform !== "" || pins[0].aliasPlatform === "") && forall(k: nat, k < pins.length ==> pins[k].platform === pins[0].platform && pins[k].aliasPlatform === pins[0].aliasPlatform && ((pins[k].part === k + 1 && pins[k].parts === pins.length) || (pins.length === 1 && pins[k].part === 0 && pins[k].parts === 0))))
  if (pins.length === 0) return false;
  const first = pins[0]!;
  if (first.platform === "" && first.aliasPlatform !== "") return false;
  let ok = true;
  let i = 0;
  while (ok && i < pins.length) {
    //@ invariant i <= pins.length
    //@ invariant ok <==> forall(k: nat, k < i ==> pins[k].platform === first.platform && pins[k].aliasPlatform === first.aliasPlatform && ((pins[k].part === k + 1 && pins[k].parts === pins.length) || (pins.length === 1 && pins[k].part === 0 && pins[k].parts === 0)))
    //@ decreases pins.length - i
    const pin = pins[i]!;
    ok = pin.platform === first.platform && pin.aliasPlatform === first.aliasPlatform
      && ((pin.part === i + 1 && pin.parts === pins.length) || (pins.length === 1 && pin.part === 0 && pin.parts === 0));
    i++;
  }
  return ok;
}

export type ArchiveBuild = { tool: string; version: string; platform: string; part: number; parts: number };

export function matchingVerifierBuilds(pins: readonly ArchivePin[], builds: readonly ArchiveBuild[]): boolean {
  //@ type i nat
  // Every selected archive needs its own build record with the exact tool, version, build platform and part numbers.
  //@ ensures \result <==> (pins.length > 0 && builds.length === pins.length && forall(k: nat, k < pins.length && k < builds.length ==> builds[k].tool === pins[k].tool && builds[k].version === pins[k].version && builds[k].platform === (pins[k].aliasPlatform === "" ? pins[k].platform : pins[k].aliasPlatform) && builds[k].part === pins[k].part && builds[k].parts === pins[k].parts))
  if (pins.length === 0 || pins.length !== builds.length) return false;
  let ok = true;
  let i = 0;
  while (ok && i < pins.length) {
    //@ invariant i <= pins.length
    //@ invariant ok <==> forall(k: nat, k < i && k < builds.length ==> builds[k].tool === pins[k].tool && builds[k].version === pins[k].version && builds[k].platform === (pins[k].aliasPlatform === "" ? pins[k].platform : pins[k].aliasPlatform) && builds[k].part === pins[k].part && builds[k].parts === pins[k].parts)
    //@ decreases pins.length - i
    const pin = pins[i]!;
    const build = builds[i]!;
    const platform = pin.aliasPlatform === "" ? pin.platform : pin.aliasPlatform;
    ok = build.tool === pin.tool && build.version === pin.version && build.platform === platform
      && build.part === pin.part && build.parts === pin.parts;
    i++;
  }
  return ok;
}

export type ArchiveFile = { file: string; sha256: string; into: string; glibc?: string };

export function verifierFiles(pins: readonly ArchivePin[], into: string): ArchiveFile[] {
  // Each pin keeps its position, filename, SHA-256 and glibc requirement in the list for the requested destination.
  //@ ensures \result.length === pins.length
  //@ ensures forall(k: nat, k < pins.length && k < \result.length ==> \result[k].file === pins[k].file && \result[k].sha256 === pins[k].sha256 && \result[k].into === into && \result[k].glibc === pins[k].glibc)
  return pins.map(pin => ({ file: pin.file, sha256: pin.sha256, into, glibc: pin.glibc }));
}
