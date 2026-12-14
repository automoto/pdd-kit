export function installAction(usable: boolean, offline: boolean): string {
  // The installer reuses a usable tool even offline and starts a fresh install only for an online miss
  //@ ensures \result === "reuse" <==> usable
  //@ ensures \result === "offline" <==> (!usable && offline)
  //@ ensures \result === "install" <==> (!usable && !offline)
  if (usable) return "reuse";
  return offline ? "offline" : "install";
}

export function archiveRoute(requestedSignIn: boolean, pinnedSource: boolean): string {
  // A tool set download requires both the sign-in selector and the pinned source, and neither can fall back to an unsigned download
  //@ ensures \result === "authenticated" <==> (requestedSignIn && pinnedSource)
  //@ ensures \result === "independent" <==> (!requestedSignIn && !pinnedSource)
  //@ ensures \result === "invalid" <==> (requestedSignIn !== pinnedSource)
  if (requestedSignIn !== pinnedSource) return "invalid";
  return requestedSignIn ? "authenticated" : "independent";
}

export function verifierRequest(route: string, canSignIn: boolean): boolean {
  // The installer requests a verifier archive only through the authenticated route with a sign-in
  //@ ensures \result <==> (route === "authenticated" && canSignIn)
  return route === "authenticated" && canSignIn;
}

export function verifierTransfer(requested: boolean, completed: boolean, admitted: boolean): boolean {
  // A verifier download succeeds only when the authenticated transfer completes and the source grants access
  //@ ensures \result <==> (requested && completed && admitted)
  return requested && completed && admitted;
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
