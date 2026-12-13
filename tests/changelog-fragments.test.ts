import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";

import { spawnProgramSync, thisNode } from "../packages/core/src/program-launch.ts";
import { temporary } from "../packages/core/test/support/hermetic.ts";
import { needsLinks } from "../packages/core/test/support/links.ts";
import { writeStandIn } from "../packages/core/test/support/stand-in.ts";
import { checkFragments, collectFragments, packagesMissingFragments, parseFragment } from "../scripts/changelog-fragments.ts";

test("a fragment holds attributed entries with continuation lines under standard headings", () => {
  const fragment = parseFragment("### Added\r\n\r\n- A flag\r\n  for setup ([#2](u) by [@dev](v))\r\n\r\n### Fixed\r\n- A fix\r\n", "flag.md");
  assert.deepEqual([...fragment.sections], [
    ["Added", ["- A flag\n  for setup ([#2](u) by [@dev](v))"]],
    ["Fixed", ["- A fix"]],
  ]);
});

test("rejects fragments that cannot be collected, naming the file and offending line", () => {
  const cases: [string, RegExp][] = [
    ["", /x\.md: no "### <Section>"/],
    ["- entry", /x\.md:1: text before/],
    ["## [1.0.0]\n- entry", /x\.md:1: a fragment holds only/],
    ["### Misc\n- entry", /x\.md:1: "### Misc" isn't a changelog section/],
    ["### Fixed\n", /x\.md: "### Fixed" has no/],
    ["### Fixed\n- first\n### Fixed\n- second", /x\.md:3: "### Fixed" appears twice/],
    ["### Fixed\n\nloose text", /x\.md:3: a line that isn't part/],
    ["### Fixed\n- entry\n\nloose text", /x\.md:4: a line that isn't part/],
    ["### Fixed\n- entry\r## [1.0.0]", /x\.md:2: a carriage return/],
  ];
  for (const [text, message] of cases) assert.throws(() => parseFragment(text, "x.md"), message);
});

function put(root: string, file: string, text: string) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

const header = "# Changelog\n\n## [Unreleased]\n\n";
const released = "## [1.0.0] - 2026-11-30\n\nStable summary.\n\n### Added\n\n- Shipped\n\n## [1.0.0-rc.1] - 2026-11-29\n\n### Added\n\n- Shipped";

test("collect appends by filename under ordered headings in the right changelog and leaves every release intact", async () => {
  const root = temporary();
  const windows = (text: string) => text.replaceAll("\n", "\r\n");
  put(root, "CHANGELOG.md", header + released);
  put(root, "changelog.d/install.md", "### Changed\n- Install\n");
  put(root, "packages/core/CHANGELOG.md", windows(header + "### Fixed\n\n- Old\n\n" + released));
  put(root, "packages/core/changelog.d/b.md", "### Security\n- Safer\n### Fixed\n- B\n### Removed\n- Gone");
  put(root, "packages/core/changelog.d/a.md", "### Fixed\n- A\n  continued\n### Changed\n- Different\n### Added\n- New\n### Breaking Changes\n- Migrate");
  put(root, "apps/skills/CHANGELOG.md", header + released);
  put(root, "apps/skills/changelog.d/run.md", "### Added\n- Workflow\n");
  put(root, "apps/skills/changelog.d/.draft.md", "ignored");
  put(root, "apps/skills/changelog.d/notes.txt", "ignored");

  assert.deepEqual(checkFragments(root).problems, []);
  assert.equal(readFileSync(join(root, "CHANGELOG.md"), "utf8"), header + released);
  const moved = await collectFragments(root);
  assert.deepEqual(moved, ["changelog.d/install.md", "packages/core/changelog.d/a.md", "packages/core/changelog.d/b.md", "apps/skills/changelog.d/run.md"]);
  for (const file of moved) assert.equal(existsSync(join(root, file)), false);
  assert.ok(existsSync(join(root, "apps/skills/changelog.d/.draft.md")));
  assert.equal(readFileSync(join(root, "CHANGELOG.md"), "utf8"), header + "### Changed\n\n- Install\n\n" + released);
  assert.equal(readFileSync(join(root, "apps/skills/CHANGELOG.md"), "utf8"), header + "### Added\n\n- Workflow\n\n" + released);
  assert.equal(readFileSync(join(root, "packages/core/CHANGELOG.md"), "utf8"), windows(header + [
    "### Breaking Changes\n\n- Migrate",
    "### Added\n\n- New",
    "### Changed\n\n- Different",
    "### Fixed\n\n- Old\n- A\n  continued\n- B",
    "### Removed\n\n- Gone",
    "### Security\n\n- Safer",
    released,
  ].join("\n\n")));
  assert.deepEqual(await collectFragments(root), []);
});

test("retrying after a changelog was replaced but its fragments remain adds each complete entry only once", async () => {
  const root = temporary();
  const first = "### Fixed\n\n- Repair setup\n  on Windows.\n";
  const file = join(root, "CHANGELOG.md");
  put(root, "CHANGELOG.md", header + first + "\n" + released);
  put(root, "changelog.d/first.md", first);
  put(root, "changelog.d/second.md", "### Fixed\n- Repair setup\n");
  assert.deepEqual(await collectFragments(root), ["changelog.d/first.md", "changelog.d/second.md"]);
  const once = header + first + "- Repair setup\n\n" + released;
  assert.equal(readFileSync(file, "utf8"), once);
  put(root, "changelog.d/first.md", first);
  assert.deepEqual(await collectFragments(root), ["changelog.d/first.md"]);
  assert.equal(readFileSync(file, "utf8"), once);
});

test("check reports all invalid fragments and unsafe destinations before collect writes or removes anything", async () => {
  const root = temporary();
  put(root, "CHANGELOG.md", header + released);
  put(root, "changelog.d/valid.md", "### Fixed\n- Good\n");
  put(root, "packages/a/CHANGELOG.md", header);
  put(root, "packages/a/changelog.d/x.md", "### Misc\n- Unknown\n");
  put(root, "packages/a/changelog.d/y.md", "- Missing heading\n");
  const bad: [string, string | undefined, RegExp][] = [
    ["b", undefined, /has no CHANGELOG\.md/],
    ["c", released, /no "## \[Unreleased\]"/],
    ["d", header + "Summary\n\n" + released, /text under "## \[Unreleased\]"/],
    ["e", header.replaceAll("\n", "\r\n") + released, /mixes CRLF and LF/],
    ["f", header + "\r" + released, /carriage return/],
  ];
  for (const [name, content] of bad) {
    put(root, `packages/${name}/changelog.d/valid.md`, "### Fixed\n- Good\n");
    if (content) put(root, `packages/${name}/CHANGELOG.md`, content);
  }
  const { problems } = checkFragments(root);
  assert.equal(problems.length, 7);
  assert.match(problems[0]!, /packages\/a\/changelog\.d\/x\.md:1:/);
  assert.match(problems[1]!, /packages\/a\/changelog\.d\/y\.md:1:/);
  for (const [index, [, , problem]] of bad.entries()) assert.match(problems[index + 2]!, problem);
  await assert.rejects(collectFragments(root), /x\.md:1:/);
  assert.equal(readFileSync(join(root, "CHANGELOG.md"), "utf8"), header + released);
  assert.ok(existsSync(join(root, "changelog.d/valid.md")));
  for (const [name, text] of bad) {
    if (text) assert.equal(readFileSync(join(root, `packages/${name}/CHANGELOG.md`), "utf8"), text);
    assert.ok(existsSync(join(root, `packages/${name}/changelog.d/valid.md`)));
  }
});

test("check rejects both a linked fragment and a linked destination", { skip: needsLinks }, () => {
  const root = temporary();
  put(root, "CHANGELOG.md", header);
  put(root, "packages/a/changelog.d/valid.md", "### Fixed\n- A fix\n");
  mkdirSync(join(root, "changelog.d"));
  symlinkSync(join(root, "packages/a/changelog.d/valid.md"), join(root, "changelog.d/link.md"), "file");
  symlinkSync(join(root, "CHANGELOG.md"), join(root, "packages/a/CHANGELOG.md"), "file");
  const { collected, problems } = checkFragments(root);
  assert.deepEqual(collected, []);
  assert.equal(problems.length, 2);
  assert.match(problems[0]!, /changelog\.d\/link\.md: expected a file/);
  assert.match(problems[1]!, /packages\/a\/changelog\.d: this package has no CHANGELOG\.md/);
});

test("reminders match each changed workspace to its own changelog or fragment", () => {
  assert.deepEqual(packagesMissingFragments([
    "scripts/install.sh", "packages/core/src/a.ts", "packages/core/src/b.ts",
    "packages/natives/src/lib.rs", "packages/natives/CHANGELOG.md",
    "apps/skills/core/plan/SKILL.md", "apps/codex/.plugin-root/skills/plan/SKILL.md",
    "apps/atomic-extension/index.ts", "apps/atomic-extension/changelog.d/fix.md",
    "apps/amp-plugin/.plugin-root/index.ts", "packages/setup/test/example.ts", "scripts/release-notes.mjs",
  ]), ["", "apps/amp-plugin", "apps/skills", "packages/core"]);
  assert.deepEqual(packagesMissingFragments(["bin/pdd-kit.mjs", "changelog.d/fix.md"]), []);
});

test("remind warns about every unread git entry without recommending fragments from a partial diff", () => {
  const bin = temporary();
  writeStandIn(join(bin, "git"), "#!/bin/sh\nprintf 'packages/core/src/main.ts\\000\\000\\000cut'\n");
  const script = join(import.meta.dirname, "../scripts/changelog-fragments.ts");
  const result = spawnProgramSync(thisNode, [script, "remind", "--base", "HEAD^1"], {
    encoding: "utf8", env: { ...process.env, PATH: bin },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^::warning title=Changelog::.*"cut" ends the listing without a NUL/m);
  assert.match(result.stderr, /^::warning title=Changelog::.*entry 2 is empty/m);
  assert.match(result.stderr, /^::warning title=Changelog::.*entry 3 is empty/m);
});
