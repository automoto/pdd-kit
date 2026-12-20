import assert from "node:assert/strict";
import { test } from "node:test";
import { archiveAction, archiveRoute, installAction, publishInstall, verifierRequest, verifierTransfer } from "./verifier-access-rules.ts";

// pdd_spot: An offline session can reuse a verified installation.
//@ ensures \result === "reuse"
export function spotOfflineReuse(): string {
  return installAction(true, true);
}
test("spotOfflineReuse", () => assert.equal(spotOfflineReuse(), "reuse"));

// pdd_spot: An offline miss does not contact a server.
//@ ensures \result === "offline"
export function spotOfflineMiss(): string {
  return installAction(false, true);
}
test("spotOfflineMiss", () => assert.equal(spotOfflineMiss(), "offline"));

// pdd_spot: An online miss starts installation.
//@ ensures \result === "install"
export function spotOnlineMiss(): string {
  return installAction(false, false);
}
test("spotOnlineMiss", () => assert.equal(spotOnlineMiss(), "install"));

// pdd_refute: offline_download
//@ skip
//@ ensures \result === "install"
export function refuteOfflineDownload(): string {
  return installAction(false, true);
}

// pdd_spot: The tools selector and the pinned source together select the verifier route.
//@ ensures \result === "pinned"
export function spotPinnedSource(): string {
  return archiveRoute(true, true);
}
test("spotPinnedSource", () => assert.equal(spotPinnedSource(), "pinned"));

// pdd_spot: An independent installer with neither a tool set URL nor a selector still works.
//@ ensures \result === "independent"
export function spotIndependentSource(): string {
  return archiveRoute(false, false);
}
test("spotIndependentSource", () => assert.equal(spotIndependentSource(), "independent"));

// pdd_spot: The tools selector cannot select another source.
//@ ensures \result === "invalid"
export function spotOtherSource(): string {
  return archiveRoute(true, false);
}
test("spotOtherSource", () => assert.equal(spotOtherSource(), "invalid"));

// pdd_spot: A missing selector cannot downgrade a tool set request.
//@ ensures \result === "invalid"
export function spotMissingSelector(): string {
  return archiveRoute(false, true);
}
test("spotMissingSelector", () => assert.equal(spotMissingSelector(), "invalid"));

// pdd_refute: independent_fallback
//@ skip
//@ ensures \result === "independent"
export function refuteIndependentFallback(): string {
  return archiveRoute(false, true);
}

// pdd_spot: No verifier request can start without system curl.
//@ ensures \result === false
export function spotMissingCurl(): boolean {
  return verifierRequest("pinned", false);
}
test("spotMissingCurl", () => assert.equal(spotMissingCurl(), false));

// pdd_spot: Having curl cannot make a mismatched source valid.
//@ ensures \result === false
export function spotInvalidRequest(): boolean {
  return verifierRequest(archiveRoute(true, false), true);
}
test("spotInvalidRequest", () => assert.equal(spotInvalidRequest(), false));

// pdd_refute: pinned_source_needs_no_curl
//@ skip
//@ ensures \result === true
export function refuteMissingCurl(): boolean {
  return verifierRequest("pinned", false);
}

// pdd_spot: A pinned request succeeds when curl writes the archive and exits with status zero.
//@ ensures \result === true
export function spotPinnedTransfer(): boolean {
  return verifierTransfer(verifierRequest(archiveRoute(true, true), true), true, true);
}
test("spotPinnedTransfer", () => assert.equal(spotPinnedTransfer(), true));

// pdd_spot: An independent download cannot count as a verifier transfer.
//@ ensures \result === false
export function spotIndependentTransfer(): boolean {
  return verifierTransfer(verifierRequest(archiveRoute(false, false), true), true, true);
}
test("spotIndependentTransfer", () => assert.equal(spotIndependentTransfer(), false));

// pdd_spot: A file left behind after curl fails does not count as a download.
//@ ensures \result === false
export function spotCurlFailure(): boolean {
  return verifierTransfer(true, true, false);
}
test("spotCurlFailure", () => assert.equal(spotCurlFailure(), false));

// pdd_spot: A zero exit status without an output file is not a download.
//@ ensures \result === false
export function spotMissingOutput(): boolean {
  return verifierTransfer(true, false, true);
}
test("spotMissingOutput", () => assert.equal(spotMissingOutput(), false));

// pdd_refute: file_alone_proves_success
//@ skip
//@ ensures \result === true
export function refuteCurlFailure(): boolean {
  return verifierTransfer(true, true, false);
}

// pdd_spot: The installer unpacks a successful download with the matching digest.
//@ ensures \result === "unpack"
export function spotMatchingArchive(): string {
  return archiveAction(verifierTransfer(true, true, true), true);
}
test("spotMatchingArchive", () => assert.equal(spotMatchingArchive(), "unpack"));

// pdd_spot: The pinned bytes alone do not suffice after curl fails.
//@ ensures \result === "stop"
export function spotFailedArchive(): string {
  return archiveAction(verifierTransfer(true, true, false), true);
}
test("spotFailedArchive", () => assert.equal(spotFailedArchive(), "stop"));

// pdd_spot: A successful download cannot compensate for a wrong digest.
//@ ensures \result === "mismatch"
export function spotWrongDigest(): string {
  return archiveAction(verifierTransfer(true, true, true), false);
}
test("spotWrongDigest", () => assert.equal(spotWrongDigest(), "mismatch"));

// pdd_refute: unpack_wrong_digest
//@ skip
//@ ensures \result === "unpack"
export function refuteWrongDigest(): string {
  return archiveAction(verifierTransfer(true, true, true), false);
}

// pdd_spot: A ready installation with both required parts can be published.
//@ ensures \result === true
export function spotCompleteInstall(): boolean {
  return publishInstall(true, 2, 2, true);
}
test("spotCompleteInstall", () => assert.equal(spotCompleteInstall(), true));

// pdd_spot: Readiness cannot compensate for a missing part.
//@ ensures \result === false
export function spotMissingPart(): boolean {
  return publishInstall(true, 2, 1, true);
}
test("spotMissingPart", () => assert.equal(spotMissingPart(), false));

// pdd_spot: A tool set with no archives cannot produce an installation.
//@ ensures \result === false
export function spotNoArchives(): boolean {
  return publishInstall(true, 0, 0, true);
}
test("spotNoArchives", () => assert.equal(spotNoArchives(), false));

// pdd_spot: A ready non-archive installation needs no download.
//@ ensures \result === true
export function spotIndependentInstall(): boolean {
  return publishInstall(false, 0, 0, true);
}
test("spotIndependentInstall", () => assert.equal(spotIndependentInstall(), true));

// pdd_spot: All the parts are present but the installed tool is not ready.
//@ ensures \result === false
export function spotNotReady(): boolean {
  return publishInstall(true, 1, 1, false);
}
test("spotNotReady", () => assert.equal(spotNotReady(), false));

// pdd_refute: publish_incomplete
//@ skip
//@ ensures \result === true
export function refuteMissingPart(): boolean {
  return publishInstall(true, 2, 1, true);
}
