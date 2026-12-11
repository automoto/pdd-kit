import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { recordCopy } from "../src/installed-copy.ts";
import { apps, skip, world } from "./world.ts";

/**
 * A world where the installer left its command and its recorded copy of PDD Kit, the core installed a proof toolchain
 * and marked it, and setup set up every agent.
 */
async function installed() {
  const w = world();
  const command = join(w.home, ".local", "bin", "pdd-kit");
  writeFileSync(command, "#!/bin/sh\n# Installed by PDD Kit's installer.\nexec node /x/bin/pdd-kit.mjs \"$@\"\n");
  const copy = join(w.home, ".pdd-kit", "app");
  mkdirSync(join(copy, "bin"), { recursive: true });
  mkdirSync(join(copy, "node_modules", ".bin"), { recursive: true });
  writeFileSync(join(copy, "bin", "pdd-kit.mjs"), "console.log('pdd-kit');\n");
  writeFileSync(join(copy, "package.json"), "{}\n");
  symlinkSync("../../bin/pdd-kit.mjs", join(copy, "node_modules", ".bin", "pdd-kit"));
  recordCopy(copy);
  const verus = join(w.home, ".pdd-kit", "tools", "verus", "1.0");
  mkdirSync(join(verus, "bin"), { recursive: true });
  writeFileSync(join(verus, "bin", "verus"), "");
  writeFileSync(join(verus, ".pdd-kit-tool.json"), `${JSON.stringify({ tool: "verus", version: "1.0", id: "0a1b2c3d" })}\n`);
  assert.equal((await w.setup()).status, 0);
  return { ...w, command, copy, verus, tools: join(w.home, ".pdd-kit", "tools") };
}

test("removes each agent's integration, the command and the installer's copy, and keeps the proof toolchains", { skip }, async () => {
  const w = await installed();
  const before = w.calls().length;
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  const removals = w.calls().slice(before).filter(call => !/ list( --json)?$/.test(call));
  assert.deepEqual(removals, [
    `atomic remove ${apps("atomic-extension")}`,
    `pi remove ${apps("pi-extension")}`,
    "claude plugin uninstall pdd-kit@pdd-kit --scope user",
    "claude plugin marketplace remove pdd-kit",
    "codex plugin remove pdd-kit@pdd-kit",
    "codex plugin marketplace remove pdd-kit",
    "codex mcp remove pdd-kit",
    "copilot plugin uninstall pdd-kit",
    "copilot plugin marketplace remove pdd-kit --force",
    `droid plugin uninstall pdd-kit@${apps("x").split("/").at(-3)} --scope user`,
    `droid plugin marketplace remove ${apps("x").split("/").at(-3)}`,
    "gemini extensions uninstall pdd-kit",
    "kiro-cli powers uninstall pdd-kit",
    "amp mcp remove pldb",
  ]);
  assert.ok(!existsSync(w.command));
  assert.ok(!existsSync(w.copy));
  assert.ok(existsSync(w.tools));
  assert.ok(!existsSync(join(w.home, ".config", "amp", "plugins", "pdd-kit")));
  assert.deepEqual((JSON.parse(readFileSync(join(w.home, ".config", "opencode", "opencode.json"), "utf8")) as { plugin: string[] }).plugin, []);
  assert.match(out, /PDD Kit is removed\. The proof toolchains stay in/);
});

test("removes nothing without --yes when no one is there to ask", { skip }, async () => {
  const w = await installed();
  const before = w.calls().length;
  const { status, out } = await w.uninstall([]);
  assert.equal(status, 1);
  assert.match(out, /needs --yes when there is no terminal to ask in/);
  assert.ok(existsSync(w.command));
  assert.ok(w.calls().slice(before).every(call => / list( --json)?$/.test(call)), w.calls().slice(before).join("\n"));
});

test("asks first, and removes nothing unless the person types yes", { skip }, async () => {
  const w = await installed();
  const declined = await w.uninstall([], "y");
  assert.equal(declined.status, 1);
  assert.match(declined.out, /Nothing was removed/);
  assert.ok(existsSync(w.command));
  const agreed = await w.uninstall([], "yes");
  assert.equal(agreed.status, 0, agreed.out);
  assert.ok(!existsSync(w.command));
});

test("--purge removes setup's record and the toolchains PDD Kit installed only after the person types purge, or with --yes", { skip }, async () => {
  const w = await installed();
  assert.equal((await w.uninstall(["--purge"], "yes")).status, 1);
  assert.ok(existsSync(w.verus));
  const { status, out } = await w.uninstall(["--purge"], "purge");
  assert.equal(status, 0, out);
  assert.match(out, new RegExp(`^  ${w.verus} \\(1 KB\\)$`, "m"));
  assert.ok(!existsSync(join(w.home, ".pdd-kit")));
  assert.doesNotMatch(out, /^Kept /m);

  const scripted = await installed();
  assert.equal((await scripted.uninstall(["--purge", "--yes"])).status, 0);
  assert.ok(!existsSync(join(scripted.home, ".pdd-kit")));
});

test("--purge lists and removes the Verus account's build folders in ~/.pdd-kit/verus/targets, and plain uninstall says it keeps them", { skip }, async () => {
  const w = await installed();
  const targets = join(w.home, ".pdd-kit", "verus", "targets");
  mkdirSync(join(targets, "0123abcd", "debug"), { recursive: true, mode: 0o700 });
  writeFileSync(join(targets, "0123abcd", "debug", "built"), "");
  writeFileSync(join(targets, ".pdd-kit-verus-targets"), "PDD Kit's Verus trust account builds here.\n");
  const kept = await w.uninstall(["--dry-run"]);
  assert.equal(kept.status, 0, kept.out);
  assert.match(kept.out, new RegExp(`It keeps the Verus account's build folders in ${targets.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}; pass --purge to remove them`));
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 0, out);
  assert.match(out, new RegExp(`^  ${targets.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\(`, "m"));
  assert.ok(!existsSync(targets));
  assert.ok(!existsSync(join(w.home, ".pdd-kit")), "nothing of PDD Kit's is left in its data folder");
});

test("--purge keeps a verus/targets folder PDD Kit didn't mark as its own, whatever is in it", { skip }, async () => {
  const w = await installed();
  const targets = join(w.home, ".pdd-kit", "verus", "targets");
  mkdirSync(join(targets, "someone's"), { recursive: true });
  writeFileSync(join(targets, "someone's", "work"), "");
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(targets, "someone's", "work")), "an unmarked folder stays");
  assert.match(out, /^Kept /m);
});

test("writes no setup record when there was none, so --purge leaves none", { skip }, async () => {
  for (const args of [["--yes"], ["--purge", "--yes"]]) {
    const w = world(["kiro-cli", "amp"]);
    const { status, out } = await w.uninstall(args);
    assert.equal(status, 0, out);
    assert.ok(!existsSync(join(w.home, ".pdd-kit", "setup.json")), args.join(" "));
  }
});

test("--purge neither lists nor keeps the tools folder's records of PDD Kit's installs, and removes them once no toolchain is left", { skip }, async () => {
    const w = await installed();
    const records = join(w.tools, ".pdd-kit", "verus");
    mkdirSync(records, { recursive: true });
    writeFileSync(join(records, "1.0.lock"), "");
    const { status, out } = await w.uninstall(["--purge", "--yes"]);
    assert.equal(status, 0, out);
    assert.doesNotMatch(out, /\.pdd-kit[\\/]verus|tools[\\/]\.pdd-kit/, "it isn't listed, removed or kept, as a toolchain");
    assert.ok(!existsSync(join(w.home, ".pdd-kit")), "and it goes with the last toolchain");

    const kept = await installed();
    const someones = join(kept.tools, "mine", "1");
    mkdirSync(someones, { recursive: true });
    mkdirSync(join(kept.tools, ".pdd-kit", "mine"), { recursive: true });
    writeFileSync(join(kept.tools, ".pdd-kit", "mine", "1.lock"), "");
    const second = await kept.uninstall(["--purge", "--yes"]);
    assert.equal(second.status, 0, second.out);
    assert.ok(existsSync(someones) && existsSync(join(kept.tools, ".pdd-kit", "mine", "1.lock")), "beside a toolchain PDD Kit keeps, its records stay");
    assert.doesNotMatch(second.out, /\.pdd-kit[\\/]mine/);
});

test("--dry-run prints what it would remove, and removes nothing", { skip }, async () => {
  const w = await installed();
  const before = w.calls().length;
  const { status, out } = await w.uninstall(["--dry-run", "--purge"]);
  assert.equal(status, 0, out);
  assert.match(out, /would run: claude plugin uninstall pdd-kit@pdd-kit --scope user/);
  assert.match(out, /Dry run: nothing changed/);
  assert.ok(w.calls().slice(before).every(call => / list( --json)?$/.test(call)), w.calls().slice(before).join("\n"));
  assert.ok(existsSync(w.command) && existsSync(w.copy) && existsSync(w.tools));
});

test("keeps a pdd-kit command and a copy of PDD Kit the installer didn't make", { skip }, async () => {
  const w = world([]);
  const command = join(w.home, ".local", "bin", "pdd-kit");
  writeFileSync(command, "#!/bin/sh\necho mine\n");
  const checkout = join(w.home, ".pdd-kit", "app");
  mkdirSync(checkout, { recursive: true });
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  assert.equal(readFileSync(command, "utf8"), "#!/bin/sh\necho mine\n");
  assert.ok(existsSync(checkout));
});

test("keeps a pdd-kit command that is a link, even to a file with the installer's mark", { skip }, async () => {
  const w = world([]);
  const command = join(w.home, ".local", "bin", "pdd-kit");
  const target = join(w.root, "marked-pdd-kit");
  writeFileSync(target, "#!/bin/sh\n# Installed by PDD Kit's installer.\nexec node /x/bin/pdd-kit.mjs \"$@\"\n");
  rmSync(command, { force: true });
  symlinkSync(target, command);
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  assert.equal(readlinkSync(command), target);
  assert.ok(existsSync(target));
});

test("--purge keeps a toolchain folder whose mark is a link, even to a mark PDD Kit wrote", { skip }, async () => {
  const w = await installed();
  const linked = join(w.tools, "verus", "2.0");
  mkdirSync(join(linked, "bin"), { recursive: true });
  writeFileSync(join(linked, "bin", "verus"), "");
  const mark = join(w.root, "verus-2.0-mark.json");
  writeFileSync(mark, `${JSON.stringify({ tool: "verus", version: "2.0", id: "0a1b2c3e" })}\n`);
  symlinkSync(mark, join(linked, ".pdd-kit-tool.json"));
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 0, out);
  assert.ok(!existsSync(w.verus));
  assert.ok(existsSync(join(linked, "bin", "verus")));
  assert.equal(readlinkSync(join(linked, ".pdd-kit-tool.json")), mark);
  assert.match(out, new RegExp(`^  ${linked.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
});

test("--purge keeps a toolchain whose name or version is outside the mark rule's names, whatever its mark says, since PDD Kit never installs one", { skip }, async () => {
  const w = await installed();
  const outside: [string, string][] = [["vérus", "1.0"], ["ve\trus", "1.0"], ["ve\"rus", "1.0"], ["a\\b", "1.0"], ["verus", "1.0\t2"]];
  for (const [tool, version] of outside) {
    mkdirSync(join(w.tools, tool, version), { recursive: true });
    writeFileSync(join(w.tools, tool, version, ".pdd-kit-tool.json"), `${JSON.stringify({ tool, version, id: "0a1b2c3f" })}\n`);
  }
  const listed = await w.uninstall(["--purge", "--dry-run"]);
  assert.equal(listed.status, 0, listed.out);
  const [removes, keeps] = listed.out.split("It keeps what PDD Kit didn't put there");
  for (const [tool, version] of outside) {
    assert.ok(!removes!.includes(join(w.tools, tool, version)), `${JSON.stringify(tool)} ${JSON.stringify(version)} isn't among what it removes:\n${listed.out}`);
    assert.ok(keeps!.includes(join(w.tools, tool, version)), `${JSON.stringify(tool)} ${JSON.stringify(version)} is among what it keeps`);
  }
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 0, out);
  assert.ok(!existsSync(w.verus));
  for (const [tool, version] of outside) assert.ok(existsSync(join(w.tools, tool, version, ".pdd-kit-tool.json")), `${JSON.stringify(tool)} ${JSON.stringify(version)} stays`);
});

test("--purge keeps a toolchain whose tool folder became a link while it asked, and names the link", { skip }, async () => {
  const w = await installed();
  const moved = join(w.root, "moved-verus");
  const { status, out } = await w.uninstall(["--purge"], () => {
    renameSync(join(w.tools, "verus"), moved);
    symlinkSync(moved, join(w.tools, "verus"));
    return "purge";
  });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(moved, "1.0", "bin", "verus")));
  assert.match(out, new RegExp(`^  ${join(w.tools, "verus").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
});

test("keeps the command when an agent still holds PDD Kit, so uninstall can run again", { skip }, async () => {
  const w = await installed();
  writeFileSync(join(w.bin, "codex"), `#!/bin/sh\ncase "$*" in "plugin marketplace list") echo "MARKETPLACE  ROOT"; echo "pdd-kit      $HOME/elsewhere" ;; "mcp list --json") echo "not json" ;; esac\n`);
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 1);
  assert.match(out, /Uninstall stopped before removing the pdd-kit command:\n  Codex: /);
  assert.ok(existsSync(w.command));
});

test("keeps every file someone put in PDD Kit's folders, and a toolchain folder PDD Kit didn't mark, also with --purge", { skip }, async () => {
  for (const purge of [false, true]) {
    const w = await installed();
    const data = join(w.home, ".pdd-kit");
    const theirs = [
      join(w.copy, "notes.md"),
      join(w.copy, "bin", "mine.mjs"),
      join(w.copy, ".git", "refs", "stash"),
      join(data, "notes.md"),
      join(w.tools, "notes.md"),
      join(w.tools, "lean", "4.0", "lean"),
      join(w.verus, "..", "0.9", "verus"),
    ];
    for (const file of theirs) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, "mine\n");
    }
    writeFileSync(join(w.copy, "package.json"), "{ \"changed\": true }\n");
    const { status, out } = await w.uninstall(purge ? ["--purge", "--yes"] : ["--yes"]);
    assert.equal(status, 0, out);
    for (const file of theirs) assert.equal(readFileSync(file, "utf8"), "mine\n", file);
    assert.equal(readFileSync(join(w.copy, "package.json"), "utf8"), "{ \"changed\": true }\n");
    assert.ok(!existsSync(join(w.copy, "bin", "pdd-kit.mjs")) && lstatSync(join(w.copy, "node_modules"), { throwIfNoEntry: false }) === undefined);
    assert.equal(existsSync(w.verus), !purge);
    assert.equal(existsSync(join(data, "setup.json")), !purge);
    assert.match(out, /Kept what PDD Kit didn't put there, or what changed since\. Remove what you don't need with rm -rf <path>:/);
    for (const kept of [join(w.copy, "notes.md"), join(w.copy, "package.json"), ...(purge ? [join(data, "notes.md"), join(w.tools, "lean", "4.0"), join(w.tools, "verus", "0.9")] : [])]) {
      assert.match(out, new RegExp(`^  ${kept.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
    }
  }
});

test("--purge keeps a ~/.pdd-kit that is a link", { skip }, async () => {
  const w = world([]);
  const elsewhere = join(w.root, "elsewhere");
  mkdirSync(join(elsewhere, "tools"), { recursive: true });
  symlinkSync(elsewhere, join(w.home, ".pdd-kit"));
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 1);
  assert.match(out, /kept .*\.pdd-kit: it is a link/);
  assert.ok(existsSync(join(elsewhere, "tools")));
});

test("removes a Gemini CLI extension and an Amp plugin linked to an older folder of this PDD Kit", { skip }, async () => {
  const w = world(["gemini", "amp"]);
  const extension = join(w.home, ".gemini", "extensions", "pdd-kit");
  mkdirSync(extension, { recursive: true });
  writeFileSync(join(extension, ".gemini-extension-install.json"), JSON.stringify({ source: apps("gemini"), type: "link" }));
  const ampLink = join(w.home, ".config", "amp", "plugins", "pdd-kit");
  mkdirSync(dirname(ampLink), { recursive: true });
  symlinkSync(apps("amp-plugin"), ampLink);
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  assert.ok(w.calls().includes("gemini extensions uninstall pdd-kit"), w.calls().join("\n"));
  assert.ok(!existsSync(extension));
  assert.ok(lstatSync(ampLink, { throwIfNoEntry: false }) === undefined);
  assert.ok(existsSync(apps("amp-plugin")));
});

test("reads what the installer made again after the person answers, and keeps what changed meanwhile", { skip }, async () => {
  const w = await installed();
  const { status, out } = await w.uninstall([], () => {
    writeFileSync(w.command, "#!/bin/sh\necho mine now\n");
    return "yes";
  });
  assert.equal(status, 0, out);
  assert.equal(readFileSync(w.command, "utf8"), "#!/bin/sh\necho mine now\n");
});

test("--purge removes only the toolchains its list showed: one marked while it asked stays, and it names it", { skip }, async () => {
  const w = await installed();
  const late = join(w.tools, "tla", "1.8");
  const { status, out } = await w.uninstall(["--purge"], () => {
    mkdirSync(late, { recursive: true });
    writeFileSync(join(late, ".pdd-kit-tool.json"), `${JSON.stringify({ tool: "tla", version: "1.8", id: "4e5f6a7b" })}\n`);
    return "purge";
  });
  assert.equal(status, 0, out);
  assert.ok(!existsSync(w.verus));
  assert.ok(existsSync(join(late, ".pdd-kit-tool.json")));
  assert.match(out, new RegExp(`^Kept what PDD Kit didn't put there.*\\n  ${late.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "ms"));
});

test("keeps all of a .git in the installer's copy, also what was there when the installer recorded the copy", { skip }, async () => {
  const w = world([]);
  const copy = join(w.home, ".pdd-kit", "app");
  for (const file of [join(copy, "bin", "pdd-kit.mjs"), join(copy, ".git", "HEAD"), join(copy, ".git", "objects", "ab", "cdef")]) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, "x\n");
  }
  recordCopy(copy);
  mkdirSync(join(copy, ".git", "refs"), { recursive: true });
  writeFileSync(join(copy, ".git", "refs", "stash"), "abcdef\n");
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  for (const file of ["HEAD", join("objects", "ab", "cdef"), join("refs", "stash")]) assert.ok(existsSync(join(copy, ".git", file)), file);
  assert.ok(!existsSync(join(copy, "bin")));
  assert.ok(out.includes(`Remove what you don't need with rm -rf <path>:\n  ${join(copy, ".git")}: a git repository that no longer matches the installed files; keep any commit or stash you need first\n`), out);
});

test("removes nothing through a ~/.pdd-kit/app that is a link, even to a copy the installer made", { skip }, async () => {
  const w = await installed();
  const moved = join(w.root, "moved-app");
  renameSync(w.copy, moved);
  symlinkSync(moved, w.copy);
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(moved, "bin", "pdd-kit.mjs")) && existsSync(join(moved, ".pdd-kit-installer")));
  assert.doesNotMatch(out, /the files PDD Kit's installer put in/);
});

test("removes only the copy its list showed: one another install put there while it asked stays, and it names it", { skip }, async () => {
  const w = await installed();
  const { status, out } = await w.uninstall([], () => {
    rmSync(w.copy, { recursive: true });
    mkdirSync(join(w.copy, "lib"), { recursive: true });
    writeFileSync(join(w.copy, "lib", "new.mjs"), "export {};\n");
    recordCopy(w.copy);
    return "yes";
  });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(w.copy, "lib", "new.mjs")));
  assert.match(out, new RegExp(`^  ${w.copy.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}: another install replaced it while uninstall asked$`, "m"));
});

test("keeps a copy another install put there while it asked, even one with the same files as the copy it listed", { skip }, async () => {
  const w = await installed();
  const { status, out } = await w.uninstall([], () => {
    const files = readFileSync(join(w.copy, "bin", "pdd-kit.mjs"));
    rmSync(w.copy, { recursive: true });
    mkdirSync(join(w.copy, "bin"), { recursive: true });
    mkdirSync(join(w.copy, "node_modules", ".bin"), { recursive: true });
    writeFileSync(join(w.copy, "bin", "pdd-kit.mjs"), files);
    writeFileSync(join(w.copy, "package.json"), "{}\n");
    symlinkSync("../../bin/pdd-kit.mjs", join(w.copy, "node_modules", ".bin", "pdd-kit"));
    recordCopy(w.copy);
    return "yes";
  });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(w.copy, "bin", "pdd-kit.mjs")));
  assert.match(out, /another install replaced it while uninstall asked/);
});

test("--purge keeps, as it is, a setup record put in place of the one it listed", { skip }, async () => {
  const w = await installed();
  const record = join(w.home, ".pdd-kit", "setup.json");
  const { status, out } = await w.uninstall(["--purge"], () => {
    rmSync(record);
    writeFileSync(record, "{ \"mine\": true }\n");
    return "purge";
  });
  assert.equal(status, 0, out);
  assert.equal(readFileSync(record, "utf8"), "{ \"mine\": true }\n");
  assert.match(out, new RegExp(`^  ${record.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
  assert.ok(!existsSync(w.verus));
});

test("--purge keeps a toolchain folder another install put in place of the one it listed", { skip }, async () => {
  const w = await installed();
  const { status, out } = await w.uninstall(["--purge"], () => {
    rmSync(w.verus, { recursive: true });
    mkdirSync(join(w.verus, "bin"), { recursive: true });
    writeFileSync(join(w.verus, "bin", "verus"), "");
    writeFileSync(join(w.verus, ".pdd-kit-tool.json"), `${JSON.stringify({ tool: "verus", version: "1.0", id: "9e8d7c6b" })}\n`);
    return "purge";
  });
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(w.verus, "bin", "verus")));
  assert.match(out, new RegExp(`^  ${w.verus.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
});

const pattern = (path: string) => new RegExp(`^  ${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m");

test("keeps a recorded file that changed, or one that a link took the folder of, while it asked", { skip }, async () => {
  const w = await installed();
  const elsewhere = join(w.root, "elsewhere-bin");
  const { status, out } = await w.uninstall([], () => {
    writeFileSync(join(w.copy, "package.json"), "{ \"changed\": true }\n");
    renameSync(join(w.copy, "bin"), elsewhere);
    symlinkSync(elsewhere, join(w.copy, "bin"));
    return "yes";
  });
  assert.equal(status, 0, out);
  assert.equal(readFileSync(join(w.copy, "package.json"), "utf8"), "{ \"changed\": true }\n");
  assert.ok(existsSync(join(elsewhere, "pdd-kit.mjs")));
  assert.equal(readlinkSync(join(w.copy, "bin")), elsewhere);
});

test("--purge removes nothing through a ~/.pdd-kit/tools that is a link, and names it", { skip }, async () => {
  const w = await installed();
  const elsewhere = join(w.root, "elsewhere-tools");
  renameSync(w.tools, elsewhere);
  symlinkSync(elsewhere, w.tools);
  const { status, out } = await w.uninstall(["--purge", "--yes"]);
  assert.equal(status, 0, out);
  assert.ok(existsSync(join(elsewhere, "verus", "1.0", "bin", "verus")));
  assert.match(out, new RegExp(`^  ${w.tools.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
});

test("removes nothing in a ~/.pdd-kit that is a link: neither the installer's copy in it, nor an integration whose removal setup's record there must note first, nor, with --purge, the rest", { skip }, async () => {
  for (const purge of [false, true]) {
    const w = await installed();
    const data = join(w.home, ".pdd-kit");
    const moved = join(w.root, "moved-data");
    renameSync(data, moved);
    symlinkSync(moved, data);
    const { status, out } = await w.uninstall(purge ? ["--purge", "--yes"] : ["--yes"]);
    assert.equal(status, 1, out);
    assert.match(out, /Kiro CLI: \S+\.pdd-kit is a link, or not a folder, so uninstall can't save setup's record in it, and changed nothing here/);
    assert.ok(!w.calls().includes("kiro-cli powers uninstall pdd-kit"), w.calls().join("\n"));
    assert.ok(existsSync(join(moved, "app", "bin", "pdd-kit.mjs")) && existsSync(join(moved, "tools", "verus", "1.0")));
    assert.doesNotMatch(out, /the files PDD Kit's installer put in/);
    assert.match(out, /\.pdd-kit: it is a link, or not a folder, so uninstall removes nothing in it\. Replace it with a folder, or remove what you don't need in it yourself/);
  }
});

test("keeps a pipe someone made in the installer's copy, and never waits to read it", { skip }, async () => {
  const w = await installed();
  const pipe = join(w.copy, "bin", "pipe");
  assert.equal(spawnSync("mkfifo", [pipe]).status, 0);
  const { status, out } = await w.uninstall(["--yes"]);
  assert.equal(status, 0, out);
  assert.ok(lstatSync(pipe).isFIFO());
  assert.ok(!existsSync(join(w.copy, "bin", "pdd-kit.mjs")));
  assert.match(out, new RegExp(`^  ${pipe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "m"));
});
