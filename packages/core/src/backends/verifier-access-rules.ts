export function installAction(usable: boolean, offline: boolean): string {
  // The installer reuses a usable tool even offline and starts a fresh install only for an online miss
  //@ ensures \result === "reuse" <==> usable
  //@ ensures \result === "offline" <==> (!usable && offline)
  //@ ensures \result === "install" <==> (!usable && !offline)
  if (usable) return "reuse";
  return offline ? "offline" : "install";
}

export function archiveRoute(requestedTools: boolean, pinnedSource: boolean): string {
  // A tool set download requires both the tools selector and the pinned source; neither alone permits an independent download
  //@ ensures \result === "pinned" <==> (requestedTools && pinnedSource)
  //@ ensures \result === "independent" <==> (!requestedTools && !pinnedSource)
  //@ ensures \result === "invalid" <==> (requestedTools !== pinnedSource)
  if (requestedTools !== pinnedSource) return "invalid";
  return requestedTools ? "pinned" : "independent";
}

export function verifierRequest(route: string, curlAvailable: boolean): boolean {
  // The installer requests a verifier archive exactly when the route is pinned and system curl is available
  //@ ensures \result <==> (route === "pinned" && curlAvailable)
  return route === "pinned" && curlAvailable;
}

export function verifierTransfer(requested: boolean, archiveWritten: boolean, exitZero: boolean): boolean {
  // A download succeeds exactly when requested and curl writes the archive and exits with status zero
  //@ ensures \result <==> (requested && archiveWritten && exitZero)
  return requested && archiveWritten && exitZero;
}

export function archiveAction(downloaded: boolean, digestMatches: boolean): string {
  // The installer unpacks an archive exactly when the download succeeded and the SHA-256 matches its pin
  //@ ensures \result === "unpack" <==> (downloaded && digestMatches)
  //@ ensures \result === "mismatch" <==> (downloaded && !digestMatches)
  //@ ensures \result === "stop" <==> !downloaded
  if (!downloaded) return "stop";
  return digestMatches ? "unpack" : "mismatch";
}

export function publishInstall(needsArchive: boolean, expectedParts: number, completedParts: number, ready: boolean): boolean {
  // A fresh installation requires readiness and completion of every archive part, with at least one part for a tool set
  //@ ensures \result <==> (ready && completedParts === expectedParts && (expectedParts > 0 || (!needsArchive && expectedParts === 0)))
  return ready && completedParts === expectedParts && (expectedParts > 0 || (!needsArchive && expectedParts === 0));
}
