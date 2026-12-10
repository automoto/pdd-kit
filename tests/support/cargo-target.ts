import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { temporary } from "../../packages/core/test/support/hermetic.ts";

/**
 * Gives a real-Verus test a Cargo target directory of its own for its whole run, and puts CARGO_TARGET_DIR back after
 * it: a subdirectory, named for `name`, of the CARGO_TARGET_DIR the suite was started with (so a cache the caller set
 * keeps vstd's build per test across runs), or a scratch one removed after the test. Tests that shared one target
 * directory could see one test's `cargo clean -p` or build pull files from under another's.
 */
export async function ownTargetDir(t: TestContext, name: string): Promise<string> {
    const saved = process.env.CARGO_TARGET_DIR;
    let dir: string;
    if (saved) dir = join(saved, "tests", name);
    else {
        dir = temporary(`pdd-kit-target-${name}-`);
        t.after(() => rm(dir, { recursive: true, force: true }));
    }
    process.env.CARGO_TARGET_DIR = dir;
    t.after(() => {
        if (saved === undefined) delete process.env.CARGO_TARGET_DIR;
        else process.env.CARGO_TARGET_DIR = saved;
    });
    return dir;
}
