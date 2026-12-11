import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { windowsToolPath } from "../src/backends/verus/account.ts";
import { windowsFolder } from "../src/backends/windows-folder.ts";

test("Windows' own folder is System32 in SystemRoot, in any spelling of its name, only when SystemRoot is an absolute folder on a drive letter", () => {
  assert.equal(windowsFolder({ SystemRoot: "C:\\Windows" }), "C:\\Windows\\System32");
  assert.equal(windowsFolder({ SYSTEMROOT: "D:\\WINNT\\" }), "D:\\WINNT\\System32");
  for (const [root, what] of [
    [undefined, "none"],
    ["", "an empty one"],
    ["\\\\server\\share\\Windows", "a UNC path"],
    ["\\\\?\\C:\\Windows", "a namespace path"],
    ["\\\\.\\C:\\Windows", "a device path"],
    ["Windows", "a relative path"],
    ["C:Windows", "a drive-relative path"],
    ["C:\\", "a drive's root alone"],
    ["\\Windows", "a path from the current drive's root"],
    ["C:\\Windows\\..\\Users\\me", "one with a .. part"],
    ["C:\\.\\Windows", "one with a . part"],
    ["C:\\Windows/../Users", "one with a /"],
    ["C:\\Windows;C:\\elsewhere", "one holding ;"],
    ["C:\\\"Windows\"", "one holding \""],
  ] as const) {
    assert.equal(windowsFolder(root === undefined ? {} : { SystemRoot: root }), undefined, what);
  }
});

test("Windows' own tool for the account is refused when SystemRoot isn't a drive folder, isn't the folder Windows loaded its own libraries from, or is inside the checkout or the account's folders", () => {
  const outside = ["D:\\work\\project", "C:\\Users\\me\\.pdd-kit\\verus\\targets"];
  const same = (path: string) => path;
  const problem = (found: { program: string } | { problem: string }) => "problem" in found ? found.problem : "";
  const system = "C:\\WINDOWS\\SYSTEM32";
  assert.deepEqual(windowsToolPath("whoami.exe", { SystemRoot: "C:\\Windows" }, outside, same, system), { program: "C:\\Windows\\System32\\whoami.exe" }, "Windows compares paths without case");
  assert.match(problem(windowsToolPath("whoami.exe", { SystemRoot: "\\\\server\\Windows" }, outside, same, system)), /SystemRoot isn't an absolute folder on a drive/);
  assert.match(problem(windowsToolPath("whoami.exe", { SystemRoot: "C:\\Temp\\evil" }, outside, same, system)), /SystemRoot's System32 is C:\\Temp\\evil\\System32, but Windows loaded its own libraries from C:\\WINDOWS\\SYSTEM32/, "a SystemRoot of another folder");
  const junction = (path: string) => path.replace("C:\\Windows", "C:\\Temp\\evil");
  assert.match(problem(windowsToolPath("whoami.exe", { SystemRoot: "C:\\Windows" }, outside, junction, system)), /System32 is C:\\Temp\\evil\\System32, but Windows loaded/, "a link on its way");
  assert.match(problem(windowsToolPath("whoami.exe", { SystemRoot: "C:\\Windows" }, outside, same, undefined)), /names no ntdll\.dll Windows loaded/, "no answer from the system");
  assert.match(problem(windowsToolPath("whoami.exe", { SystemRoot: "D:\\work\\project\\Windows" }, outside, same, "D:\\work\\project\\Windows\\System32")), /inside D:\\work\\project, which the checkout or the account's builds fill/);
  assert.match(problem(windowsToolPath("icacls.exe", { SystemRoot: "c:\\users\\ME\\.pdd-kit\\verus\\targets\\x" }, outside, same, "C:\\Users\\me\\.pdd-kit\\verus\\targets\\x\\System32")), /inside C:\\Users\\me\\\.pdd-kit\\verus\\targets/);
  assert.ok("program" in windowsToolPath("whoami.exe", { SystemRoot: "D:\\work\\project-other\\Windows" }, outside, same, "D:\\work\\project-other\\Windows\\System32"), "a folder beside the checkout, whose name only starts alike, isn't inside it");
});
