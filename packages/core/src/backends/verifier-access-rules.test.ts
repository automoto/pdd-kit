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

// pdd_spot: Both the source and selector must match to send a signed request.
//@ ensures \result === "authenticated"
export function spotSignedSource(): string {
  return archiveRoute(true, true);
}
test("spotSignedSource", () => assert.equal(spotSignedSource(), "authenticated"));

// pdd_spot: An independent installer with neither a tool set URL nor a selector still works.
//@ ensures \result === "independent"
export function spotIndependentSource(): string {
  return archiveRoute(false, false);
}
test("spotIndependentSource", () => assert.equal(spotIndependentSource(), "independent"));

// pdd_spot: A sign-in cannot select another source.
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

// pdd_refute: unsigned_fallback
//@ skip
//@ ensures \result === "independent"
export function refuteUnsignedFallback(): string {
  return archiveRoute(false, true);
}

// pdd_spot: Without a sign-in the installer does not request the archive.
//@ ensures \result === false
export function spotMissingSignIn(): boolean {
  return verifierRequest("authenticated", false);
}
test("spotMissingSignIn", () => assert.equal(spotMissingSignIn(), false));

// pdd_spot: A successful signed transfer with the server's approval counts.
//@ ensures \result === true
export function spotAdmittedTransfer(): boolean {
  return verifierTransfer(verifierRequest(archiveRoute(true, true), true), true, true);
}
test("spotAdmittedTransfer", () => assert.equal(spotAdmittedTransfer(), true));

// pdd_spot: An independent download is not an authorized verifier transfer.
//@ ensures \result === false
export function spotIndependentTransfer(): boolean {
  return verifierTransfer(verifierRequest(archiveRoute(false, false), true), true, true);
}
test("spotIndependentTransfer", () => assert.equal(spotIndependentTransfer(), false));

// pdd_spot: The server refused an authenticated request despite a successful transfer.
//@ ensures \result === false
export function spotDeniedTransfer(): boolean {
  return verifierTransfer(true, true, false);
}
test("spotDeniedTransfer", () => assert.equal(spotDeniedTransfer(), false));

// pdd_spot: An interrupted transfer cannot count even with approval.
//@ ensures \result === false
export function spotInterruptedTransfer(): boolean {
  return verifierTransfer(true, false, true);
}
test("spotInterruptedTransfer", () => assert.equal(spotInterruptedTransfer(), false));

// pdd_refute: sign_in_alone_is_access
//@ skip
//@ ensures \result === true
export function refuteDeniedTransfer(): boolean {
  return verifierTransfer(true, true, false);
}

// pdd_spot: The installer unpacks the approved archive with the matching digest.
//@ ensures \result === "unpack"
export function spotApprovedArchive(): string {
  return archiveAction(verifierTransfer(true, true, true), true);
}
test("spotApprovedArchive", () => assert.equal(spotApprovedArchive(), "unpack"));

// pdd_spot: The pinned bytes alone do not suffice after a refusal.
//@ ensures \result === "stop"
export function spotRefusedArchive(): string {
  return archiveAction(verifierTransfer(true, true, false), true);
}
test("spotRefusedArchive", () => assert.equal(spotRefusedArchive(), "stop"));

// pdd_spot: Approval cannot compensate for a wrong digest.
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
