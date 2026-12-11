import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesPin, pinnedInstallLines, verifiedDownloadLines } from "./pinned-download-rules.ts";

// pdd_spot: a file whose SHA-256 was read and is the pinned one is the pinned file.
//@ ensures \result
export function spotPinRead(): boolean {
  return matchesPin(true, "ab", "ab");
}
test("spotPinRead", () => assert.equal(spotPinRead(), true));

// pdd_spot: a file whose SHA-256 couldn't be read is never the pinned one, even beside an empty pin.
//@ ensures !\result
export function spotUnreadNeverPin(): boolean {
  return matchesPin(false, "", "");
}
test("spotUnreadNeverPin", () => assert.equal(spotUnreadNeverPin(), false));

// pdd_spot: another SHA-256 is not the pinned one, nor is one that starts with it.
//@ ensures !\result
export function spotOtherSum(): boolean {
  return matchesPin(true, "ac", "ab") || matchesPin(true, "abc", "ab");
}
test("spotOtherSum", () => assert.equal(spotOtherSum(), false));

// pdd_spot: the SHA-256 is compared exactly, so the same digits in upper case are not the pinned one.
//@ ensures !\result
export function spotCaseCounts(): boolean {
  return matchesPin(true, "AB", "ab");
}
test("spotCaseCounts", () => assert.equal(spotCaseCounts(), false));

// pdd_spot: the TLA+ tools jar's download, word for word.
//@ ensures \result.length === 4
//@ ensures \result[0] === "curl -sSfL --retry 3 -o tla2tools.jar.part https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar"
//@ ensures \result[1] === "sum=$( (sha256sum tla2tools.jar.part 2>/dev/null || shasum -a 256 tla2tools.jar.part) | cut -d' ' -f1)"
//@ ensures \result[2] === "if [ \"$sum\" != 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88 ]; then echo tla2tools.jar\" from \"https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar\" has sha256 $sum, not the pinned 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88\" >&2; rm -f tla2tools.jar.part; exit 1; fi"
//@ ensures \result[3] === "mv tla2tools.jar.part tla2tools.jar"
export function spotJarDownload(): string[] {
  return verifiedDownloadLines("tla2tools.jar.part", "tla2tools.jar", "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar", "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88");
}
test("spotJarDownload", () => assert.deepEqual(spotJarDownload(), [
  "curl -sSfL --retry 3 -o tla2tools.jar.part https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar",
  "sum=$( (sha256sum tla2tools.jar.part 2>/dev/null || shasum -a 256 tla2tools.jar.part) | cut -d' ' -f1)",
  "if [ \"$sum\" != 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88 ]; then echo tla2tools.jar\" from \"https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar\" has sha256 $sum, not the pinned 936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88\" >&2; rm -f tla2tools.jar.part; exit 1; fi",
  "mv tla2tools.jar.part tla2tools.jar",
]));

// pdd_spot: quoted words stay as the caller spelled them, in the download, the message, the removal and the move.
//@ ensures \result[0] === "curl -sSfL --retry 3 -o 'a b.part' 'file:///x y'"
//@ ensures \result[2] === "if [ \"$sum\" != 00 ]; then echo 'a b'\" from \"'file:///x y'\" has sha256 $sum, not the pinned 00\" >&2; rm -f 'a b.part'; exit 1; fi"
//@ ensures \result[3] === "mv 'a b.part' 'a b'"
export function spotQuotedWords(): string[] {
  return verifiedDownloadLines("'a b.part'", "'a b'", "'file:///x y'", "00");
}
test("spotQuotedWords", () => assert.deepEqual([spotQuotedWords()[0], spotQuotedWords()[2], spotQuotedWords()[3]], [
  "curl -sSfL --retry 3 -o 'a b.part' 'file:///x y'",
  "if [ \"$sum\" != 00 ]; then echo 'a b'\" from \"'file:///x y'\" has sha256 $sum, not the pinned 00\" >&2; rm -f 'a b.part'; exit 1; fi",
  "mv 'a b.part' 'a b'",
]));

// pdd_spot: Apalache's install runs under set -eu, downloads and checks the archive, moves it into place, and only then unpacks it.
//@ ensures \result.length === 7
//@ ensures \result[0] === "set -eu"
//@ ensures \result[1] === "curl -sSfL --retry 3 -o apalache.tgz.part https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz"
//@ ensures \result[4] === "mv apalache.tgz.part apalache.tgz"
//@ ensures \result[5] === "tar xzf apalache.tgz"
//@ ensures \result[6] === "rm apalache.tgz"
export function spotApalacheInstall(): string[] {
  return pinnedInstallLines("apalache.tgz.part", "apalache.tgz", "https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz", "a756e96af249bf33cd7629667a49472cb26ac8227c48583da139b414834d59df", ["tar xzf apalache.tgz", "rm apalache.tgz"]);
}
test("spotApalacheInstall", () => {
  const lines = spotApalacheInstall();
  assert.deepEqual([lines.length, lines[0], lines[1], lines[4], lines[5], lines[6]], [7, "set -eu", "curl -sSfL --retry 3 -o apalache.tgz.part https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz", "mv apalache.tgz.part apalache.tgz", "tar xzf apalache.tgz", "rm apalache.tgz"]);
});

// pdd_spot: the jar's install ends with the move: nothing runs after the download.
//@ ensures \result.length === 5
//@ ensures \result[4] === "mv tla2tools.jar.part tla2tools.jar"
export function spotJarInstall(): string[] {
  return pinnedInstallLines("tla2tools.jar.part", "tla2tools.jar", "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar", "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88", []);
}
test("spotJarInstall", () => assert.deepEqual([spotJarInstall().length, spotJarInstall()[4]], [5, "mv tla2tools.jar.part tla2tools.jar"]));

// pdd_refute: unread_file_matches
//@ skip
//@ ensures \result
export function refuteUnreadMatches(): boolean {
  return matchesPin(false, "ab", "ab");
}

// pdd_refute: prefix_of_pin_matches
//@ skip
//@ ensures \result
export function refutePrefixMatches(): boolean {
  return matchesPin(true, "a", "ab");
}

// pdd_refute: download_written_straight_to_its_destination
//@ skip
//@ ensures \result[0] === "curl -sSfL --retry 3 -o tla2tools.jar https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar"
export function refuteStraightToFile(): string[] {
  return verifiedDownloadLines("tla2tools.jar.part", "tla2tools.jar", "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar", "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88");
}

// pdd_refute: moved_before_the_check
//@ skip
//@ ensures \result[2] === "mv tla2tools.jar.part tla2tools.jar"
export function refuteMoveBeforeCheck(): string[] {
  return verifiedDownloadLines("tla2tools.jar.part", "tla2tools.jar", "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar", "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88");
}

// pdd_refute: check_without_a_line_of_its_own
//@ skip
//@ ensures \result.length === 3
export function refuteThreeLines(): string[] {
  return verifiedDownloadLines("tla2tools.jar.part", "tla2tools.jar", "https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar", "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88");
}

// pdd_refute: unpacked_before_the_download
//@ skip
//@ ensures \result[1] === "tar xzf apalache.tgz"
export function refuteUnpackFirst(): string[] {
  return pinnedInstallLines("apalache.tgz.part", "apalache.tgz", "https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz", "a756e96af249bf33cd7629667a49472cb26ac8227c48583da139b414834d59df", ["tar xzf apalache.tgz", "rm apalache.tgz"]);
}

// pdd_refute: install_goes_on_after_a_failure
//@ skip
//@ ensures \result[0] === "set -u"
export function refuteNoErrexit(): string[] {
  return pinnedInstallLines("apalache.tgz.part", "apalache.tgz", "https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz", "a756e96af249bf33cd7629667a49472cb26ac8227c48583da139b414834d59df", ["tar xzf apalache.tgz", "rm apalache.tgz"]);
}

// pdd_refute: unpack_line_dropped
//@ skip
//@ ensures \result[5] === "rm apalache.tgz"
export function refuteUnpackDropped(): string[] {
  return pinnedInstallLines("apalache.tgz.part", "apalache.tgz", "https://github.com/apalache-mc/apalache/releases/download/v0.63.0/apalache-0.63.0.tgz", "a756e96af249bf33cd7629667a49472cb26ac8227c48583da139b414834d59df", ["tar xzf apalache.tgz", "rm apalache.tgz"]);
}
