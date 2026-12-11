import { test } from "node:test";
import assert from "node:assert/strict";
import { isLowerHexDigit } from "./artifact-rules.ts";
import { fetchTakesArguments, isPinnedSha512, matchesPin, pinnedInstallLines, verifiedDownloadLines, wrongDigests } from "./pinned-download-rules.ts";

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

// pdd_spot: a pin's digits are lowercase: f is a hex digit, F is not.
// Note: lsc 0.6.19 declares a function the SPOTs import after the first contract that reads it, unless a SPOT calls it
// first. This SPOT comes before those of isPinnedSha512 and fetchTakesArguments, whose contracts read isLowerHexDigit.
//@ ensures \result === true
export function spotLowerHexDigit(): boolean {
  return isLowerHexDigit("f") && !isLowerHexDigit("F");
}
test("spotLowerHexDigit", () => assert.equal(spotLowerHexDigit(), true));

// pdd_spot: 128 lowercase hex digits, the .NET runtime's pinned SHA-512, are a SHA-512 pin.
//@ ensures \result === true
export function spotSha512Pin(): boolean {
  return isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d");
}
test("spotSha512Pin", () => assert.equal(spotSha512Pin(), true));

// pdd_spot: a SHA-512 with a capital hex digit, or with 129 digits, is not a pin.
//@ ensures \result === false
export function spotSha512Shape(): boolean {
  return isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265D") || isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d0");
}
test("spotSha512Shape", () => assert.equal(spotSha512Shape(), false));

// pdd_spot: the .NET runtime's download, as palcs's build passes it, is fetched.
//@ ensures \result === true
export function spotRuntimeFetched(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotRuntimeFetched", () => assert.equal(spotRuntimeFetched(), true));

// pdd_spot: the SHA-512 is optional: with none given, the URL, the file and the SHA-256 are enough.
//@ ensures \result === true
export function spotNoSha512Fetched(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", false);
}
test("spotNoSha512Fetched", () => assert.equal(spotNoSha512Fetched(), true));

// pdd_spot: a plain http URL, or HTTPS in capitals, is not fetched, even with every other argument right.
//@ ensures \result === false
export function spotHttpNotFetched(): boolean {
  return fetchTakesArguments("http://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true)
    || fetchTakesArguments("HTTPS://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotHttpNotFetched", () => assert.equal(spotHttpNotFetched(), false));

// pdd_spot: with no file to write, nothing is fetched.
//@ ensures \result === false
export function spotNoFileNotFetched(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotNoFileNotFetched", () => assert.equal(spotNoFileNotFetched(), false));

// pdd_spot: a SHA-256 of 63 digits, or in capitals, is not fetched against.
//@ ensures \result === false
export function spotBadSha256NotFetched(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f12", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true) || fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44EBA45968AB7C657BB4EED34DE8833C0E682703AB86D0748BB837F0E349F123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotBadSha256NotFetched", () => assert.equal(spotBadSha256NotFetched(), false));

// pdd_spot: a SHA-512 given that is a SHA-256's 64 digits, or empty, is not fetched against.
//@ ensures \result === false
export function spotBadSha512NotFetched(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", true) || fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", true);
}
test("spotBadSha512NotFetched", () => assert.equal(spotBadSha512NotFetched(), false));

// pdd_spot: a download whose SHA-256 and SHA-512 are both the pinned ones has no wrong digest.
//@ ensures \result.length === 0
export function spotBothDigestsPinned(): string[] {
  return wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotBothDigestsPinned", () => assert.deepEqual(spotBothDigestsPinned(), []));

// pdd_spot: a wrong SHA-256 is named, even when the SHA-512 is the pinned one.
//@ ensures \result.length === 1
//@ ensures \result[0] === "sha256"
export function spotWrongSha256(): string[] {
  return wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotWrongSha256", () => assert.deepEqual(spotWrongSha256(), ["sha256"]));

// pdd_spot: a wrong SHA-512 is named when one is pinned, even when the SHA-256 is the pinned one.
//@ ensures \result.length === 1
//@ ensures \result[0] === "sha512"
export function spotWrongSha512(): string[] {
  return wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotWrongSha512", () => assert.deepEqual(spotWrongSha512(), ["sha512"]));

// pdd_spot: both wrong are both named, the SHA-256 first.
//@ ensures \result.length === 2
//@ ensures \result[0] === "sha256"
//@ ensures \result[1] === "sha512"
export function spotBothWrong(): string[] {
  return wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
test("spotBothWrong", () => assert.deepEqual(spotBothWrong(), ["sha256", "sha512"]));

// pdd_spot: with no SHA-512 pinned, the SHA-512 found is never wrong.
//@ ensures \result.length === 0
export function spotUnpinnedSha512(): string[] {
  return wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "", false);
}
test("spotUnpinnedSha512", () => assert.deepEqual(spotUnpinnedSha512(), []));

// pdd_spot: a digest is compared exactly, so the pinned SHA-256 in capitals is wrong.
//@ ensures \result.length === 1
//@ ensures \result[0] === "sha256"
export function spotDigestCaseCounts(): string[] {
  return wrongDigests("44EBA45968AB7C657BB4EED34DE8833C0E682703AB86D0748BB837F0E349F123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "", "", false);
}
test("spotDigestCaseCounts", () => assert.deepEqual(spotDigestCaseCounts(), ["sha256"]));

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

// pdd_refute: sha512_of_capitals_pinned
//@ skip
//@ ensures \result === true
export function refuteCapitalSha512(): boolean {
  return isPinnedSha512("b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265D");
}

// pdd_refute: http_url_fetched
//@ skip
//@ ensures \result === true
export function refuteHttpFetched(): boolean {
  return fetchTakesArguments("http://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}

// pdd_refute: sha256_given_as_sha512_fetched
//@ skip
//@ ensures \result === true
export function refuteSha256AsSha512(): boolean {
  return fetchTakesArguments("https://builds.dotnet.microsoft.com/dotnet/Runtime/10.0.16/dotnet-runtime-10.0.16-linux-x64.tar.gz", "dotnet-runtime-10.0.16-linux-x64.tar.gz", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", true);
}

// pdd_refute: wrong_sha512_kept
//@ skip
//@ ensures \result.length === 0
export function refuteWrongSha512Kept(): string[] {
  return wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}

// pdd_refute: unpinned_sha512_wrong
//@ skip
//@ ensures \result.length === 1
export function refuteUnpinnedSha512Wrong(): string[] {
  return wrongDigests("44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "", false);
}

// pdd_refute: sha512_named_first
//@ skip
//@ ensures \result[0] === "sha512"
export function refuteSha512First(): string[] {
  return wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "00", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}

// pdd_refute: wrong_sha256_named_twice
//@ skip
//@ ensures \result.length === 2
export function refuteSha256Twice(): string[] {
  return wrongDigests("00", "44eba45968ab7c657bb4eed34de8833c0e682703ab86d0748bb837f0e349f123", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", "b4cd850a1a2e35254220372ee825feca202df3f51d869c14e7b98ea348ee125c3bbc4f6fa41270f73041d3a167cac2010f148aa2e3070c7791eeb75ad706265d", true);
}
