import { test } from "node:test";
import assert from "node:assert/strict";
import { findUnzipLines, unzipLine } from "./unzip-rules.ts";

// pdd_spot: the finder is two lines.
//@ ensures \result === 2
export function spotFinderHasTwoLines(): number {
  return findUnzipLines().length;
}
test("spotFinderHasTwoLines", () => assert.equal(spotFinderHasTwoLines(), 2));

// pdd_spot: the finder takes the system's unzip from system_program, and looks for Windows' tar.exe only under Git for Windows or MSYS2 when there is no unzip.
//@ ensures \result.length === 2 && \result[0] === "unzip_program=\"$(system_program unzip)\" || unzip_program=" && \result[1] === "unzip_tar=; if [ -z \"$unzip_program\" ]; then case \"$system\" in MINGW* | MSYS*) unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; [ -x \"$unzip_tar\" ] || unzip_tar= ;; esac; fi"
export function spotFinderLines(): string[] {
  return findUnzipLines();
}
test("spotFinderLines", () => assert.deepEqual(spotFinderLines(), ["unzip_program=\"$(system_program unzip)\" || unzip_program=", "unzip_tar=; if [ -z \"$unzip_program\" ]; then case \"$system\" in MINGW* | MSYS*) unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; [ -x \"$unzip_tar\" ] || unzip_tar= ;; esac; fi"]));

// pdd_spot: the line the Verus install runs on its zip, word for word.
//@ ensures \result === "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq \"$zip\" -d \"$work/.verus\"; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p \"$work/.verus\"; \"$unzip_tar\" -xf \"$(system_run cygpath -w \"$zip\")\" -C \"$(system_run cygpath -w \"$work/.verus\")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"
export function spotVerusInstallLine(): string {
  return unzipLine("\"$zip\"", "\"$work/.verus\"");
}
test("spotVerusInstallLine", () => assert.equal(spotVerusInstallLine(), "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq \"$zip\" -d \"$work/.verus\"; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p \"$work/.verus\"; \"$unzip_tar\" -xf \"$(system_run cygpath -w \"$zip\")\" -C \"$(system_run cygpath -w \"$work/.verus\")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"));

// pdd_spot: the line Lean's install runs on its zip, word for word.
//@ ensures \result === "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq \"$work/$archive\" -d \"$work/lean\"; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p \"$work/lean\"; \"$unzip_tar\" -xf \"$(system_run cygpath -w \"$work/$archive\")\" -C \"$(system_run cygpath -w \"$work/lean\")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"
export function spotLeanInstallLine(): string {
  return unzipLine("\"$work/$archive\"", "\"$work/lean\"");
}
test("spotLeanInstallLine", () => assert.equal(spotLeanInstallLine(), "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq \"$work/$archive\" -d \"$work/lean\"; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p \"$work/lean\"; \"$unzip_tar\" -xf \"$(system_run cygpath -w \"$work/$archive\")\" -C \"$(system_run cygpath -w \"$work/lean\")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi"));

// pdd_refute: finder_is_three_lines
//@ skip
//@ ensures \result === 3
export function refuteFinderIsThreeLines(): number {
  return findUnzipLines().length;
}

// pdd_refute: unzip_found_by_command_p
//@ skip
//@ ensures \result.length === 2 && \result[0] === "unzip_program=\"$(command -p -v unzip)\" || unzip_program="
export function refuteUnzipFoundByCommandP(): string[] {
  return findUnzipLines();
}

// pdd_refute: tar_fallback_on_every_system
//@ skip
//@ ensures \result.length === 2 && \result[1] === "unzip_tar=; if [ -z \"$unzip_program\" ]; then unzip_tar=\"$(system_run cygpath -u -S)/tar.exe\"; fi"
export function refuteTarFallbackOnEverySystem(): string[] {
  return findUnzipLines();
}

// pdd_refute: zip_and_folder_swap
//@ skip
//@ ensures \result
export function refuteZipAndFolderSwap(): boolean {
  return unzipLine("Z", "I") === unzipLine("I", "Z");
}

// pdd_refute: line_is_empty
//@ skip
//@ ensures \result === ""
export function refuteLineIsEmpty(): string {
  return unzipLine("Z", "I");
}
