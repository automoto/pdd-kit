import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { personal, setVariables, temporary } from "../../packages/core/test/support/hermetic.ts";

/**
 * Gives a real-Verus test a Cargo target directory of its own for its whole run, and puts CARGO_TARGET_DIR back after
 * it: a subdirectory, named for `name`, of the Cargo build folder the runner named (so a cache the runner keeps there
 * holds vstd's build per test across runs), or a scratch one removed after the test. Tests that shared one target
 * directory could see one test's `cargo clean -p` or build pull files from under another's.
 */
export async function ownTargetDir(t: TestContext, name: string): Promise<string> {
    let dir: string;
    if (personal.cargoTarget) dir = join(personal.cargoTarget, "tests", name);
    else {
        dir = temporary(`pdd-kit-target-${name}-`);
        t.after(() => rm(dir, { recursive: true, force: true }));
    }
    setVariables(t, { CARGO_TARGET_DIR: dir });
    return dir;
}
