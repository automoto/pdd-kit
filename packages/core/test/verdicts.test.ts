import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { isCited, type Evidence } from "../src/workflows/lib/verdicts.ts";

const run: Evidence = {
    check: "build", unit: "", claim: "The checker passes on the current files.", command: "lake build", exit_code: 0,
    output: "Build completed successfully.", artifact: "spec/Increment.lean",
};

test("evidence is cited only when it names the command, its output and the file it ran on", () => {
    assert.equal(isCited(run), true);
    assert.equal(isCited({ ...run, command: "" }), false);
});
