import { test } from "node:test";
import assert from "node:assert/strict";

import { unzipLine } from "../src/backends/unzip-rules.ts";

// The unzip rules' proof reads a string as Lean's, a list of Unicode characters, which holds every well-formed string,
// astral characters included, and no lone surrogate. JavaScript's + joins UTF-16 code units, which agrees with Lean's ++
// on every well-formed string. These check unzipLine's contract in Node on strings the proof can't hold: lone and
// reversed surrogates, as well as astral characters, both spellings of é, quotes, `$`, newlines and the empty word.
const words = ["", '"$zip"', '"$work/.verus"', "a b", "\n", "$(x)", "'", "😀", "\uD83D", "\uDE00", "\uDE00\uD83D", "e\u0301", "\u00E9", "\u0000", "x".repeat(4096)];

const contract = (zip: string, into: string) =>
  "if [ -n \"$unzip_program\" ]; then \"$unzip_program\" -oq " + zip + " -d " + into + "; elif [ -n \"$unzip_tar\" ]; then system_run mkdir -p " + into + "; \"$unzip_tar\" -xf \"$(system_run cygpath -w " + zip + ")\" -C \"$(system_run cygpath -w " + into + ")\"; else case \"$system\" in MINGW* | MSYS*) echo \"there is no unzip in the system's folders, so nothing was installed: on Windows, Git for Windows 2.56.1(2) and later ship no unzip, and Windows 10 1803 and later have their own tar.exe in System32, which unpacks a zip\" ;; *) echo \"there is no unzip in the system's folders, so nothing was installed: install unzip with the system's package manager\" ;; esac >&2; exit 1; fi";

test("unzipLine keeps its contract in Node on every pair of edge words, lone surrogates included", () => {
    for (const zip of words) {
        for (const into of words) assert.equal(unzipLine(zip, into), contract(zip, into), JSON.stringify([zip, into]));
    }
});
