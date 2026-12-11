import assert from "node:assert/strict";
import { test } from "node:test";

import { folderVerdict } from "../src/backends/verus/account-folder-rules.ts";
import { seeded } from "./support/seeded.ts";

// verus/account-folder-rules.ts decides what account.ts's folderProblem decided inline, on what lstat and getuid say.
// This test holds folderVerdict to the code it replaced, kept below with its bit masks, on every mode, every kind of
// file, every owner and user that tells them apart, and on uids and full modes drawn from a fixed seed.

type Found = { link: boolean; directory: boolean; uid: number; mode: number } | undefined;

/** folderProblem's decisions before account-folder-rules.ts, each refusal as the number folderVerdict gives it. */
function oldVerdict(found: Found, uid: number | undefined, own: boolean): number {
  if (found === undefined || found.link || !found.directory) return 1;
  if (uid === undefined) return 0;
  const mode = found.mode & 0o7777;
  if (own) {
    if (found.uid !== uid) return 2;
    if ((mode & 0o777) !== 0o700) return 3;
    return 0;
  }
  if (found.uid !== uid && found.uid !== 0) return 4;
  if ((mode & 0o022) !== 0 && (mode & 0o1000) === 0) return 5;
  return 0;
}

/** folderVerdict on what folderProblem passes it now. */
const newVerdict = (found: Found, uid: number | undefined, own: boolean) =>
  folderVerdict(found !== undefined, found?.link ?? false, found?.directory ?? false, found?.uid ?? 0, uid !== undefined, uid ?? 0, found === undefined ? 0 : found.mode & 0o7777, own);

test("the mode's bits read with % are the bits the masks read, on every mode", () => {
  for (let mode = 0; mode <= 0o7777; mode++) {
    assert.equal(mode % 512 === 448, (mode & 0o777) === 0o700, mode.toString(8));
    assert.equal(mode % 32 >= 16 || mode % 4 >= 2, (mode & 0o022) !== 0, mode.toString(8));
    assert.equal(mode % 1024 >= 512, (mode & 0o1000) !== 0, mode.toString(8));
  }
});

test("folderVerdict decides as folderProblem did, on every mode, kind of file, owner and user", () => {
  const kinds: Array<(uid: number, mode: number) => Found> = [
    () => undefined,
    (uid, mode) => ({ link: true, directory: false, uid, mode: 0o120000 | mode }),
    (uid, mode) => ({ link: false, directory: false, uid, mode: 0o100000 | mode }),
    (uid, mode) => ({ link: false, directory: true, uid, mode: 0o40000 | mode }),
  ];
  let refused = 0;
  for (let mode = 0; mode <= 0o7777; mode++) {
    for (const kind of kinds) {
      for (const folderUid of [0, 1000, 65534]) {
        for (const uid of [0, 1000, undefined]) {
          for (const own of [true, false]) {
            const found = kind(folderUid, mode);
            const old = oldVerdict(found, uid, own);
            assert.equal(newVerdict(found, uid, own), old, JSON.stringify({ found, uid, own }));
            if (old !== 0) refused++;
          }
        }
      }
    }
  }
  assert.ok(refused > 100_000, `only ${refused} refusals`);
});

test("folderVerdict decides as folderProblem did on uids and full modes from a fixed seed", () => {
  const draw = seeded(105);
  const outcomes = new Set<number>();
  for (let k = 0; k < 100_000; k++) {
    const uid = draw(3) === 0 ? undefined : [0, 1000, 501, 65534, 2 ** 31 - 1][draw(5)]!;
    const found: Found = draw(8) === 0 ? undefined : { link: draw(6) === 0, directory: draw(6) !== 0, uid: [0, 1000, 501, 65534, 2 ** 31 - 1][draw(5)]!, mode: draw(0o200000) };
    const own = draw(2) === 0;
    const old = oldVerdict(found, uid, own);
    assert.equal(newVerdict(found, uid, own), old, JSON.stringify({ found, uid, own }));
    outcomes.add(old);
  }
  assert.deepEqual([...outcomes].sort(), [0, 1, 2, 3, 4, 5]);
});
