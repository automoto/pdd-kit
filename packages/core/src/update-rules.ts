export interface Release {
  major: bigint;
  minor: bigint;
  patch: bigint;
  stable: boolean;
}

export function compareRelease(a: Release, b: Release): number {
  //@ ensures a.major !== b.major ==> \result === (a.major < b.major ? -1 : 1)
  //@ ensures a.major === b.major && a.minor !== b.minor ==> \result === (a.minor < b.minor ? -1 : 1)
  //@ ensures a.major === b.major && a.minor === b.minor && a.patch !== b.patch ==> \result === (a.patch < b.patch ? -1 : 1)
  //@ ensures a.major === b.major && a.minor === b.minor && a.patch === b.patch ==> \result === (a.stable === b.stable ? 0 : a.stable ? 1 : -1)
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  if (a.stable === b.stable) return 0;
  return a.stable ? 1 : -1;
}

export function isSourceCheckout(installed: string, managed: boolean): boolean {
  //@ ensures \result <==> installed === "0.0.0" || !managed
  return !managed || installed === "0.0.0";
}

export function updateAction(stable: boolean, order: number): string {
  //@ ensures \result === "install" <==> stable && order === 1
  //@ ensures \result === "current" <==> stable && order === 0
  //@ ensures \result === "newer" <==> stable && order === -1
  //@ ensures \result === "invalid" <==> !stable || (order !== -1 && order !== 0 && order !== 1)
  if (!stable) return "invalid";
  if (order === 1) return "install";
  if (order === 0) return "current";
  if (order === -1) return "newer";
  return "invalid";
}

export interface NoticeDecision {
  lookup: boolean;
  show: boolean;
}

export function noticeDecision(installed: string, disabled: boolean, stable: boolean, order: number, sameRelease: boolean, checkedAt: number, shownAt: number, now: number): NoticeDecision {
  //@ ensures \result.lookup <==> installed !== "0.0.0" && !disabled && (checkedAt < 0 || now - checkedAt >= 86400000)
  //@ ensures \result.show <==> installed !== "0.0.0" && !disabled && stable && order === 1 && (!sameRelease || shownAt < 0 || now - shownAt >= 86400000)
  if (disabled || installed === "0.0.0") return { lookup: false, show: false };
  return {
    lookup: checkedAt < 0 || now - checkedAt >= 86_400_000,
    show: stable && order === 1 && (!sameRelease || shownAt < 0 || now - shownAt >= 86_400_000),
  };
}
