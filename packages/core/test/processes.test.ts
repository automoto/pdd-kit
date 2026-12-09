import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { processFailure, runProcess } from "../src/workflows/lib/processes.ts";

// A check or a proof has no wall-clock limit, so the backend tools that run one give runProcess no timeout.
test("a command run with no timeout runs until it ends, and an abort still stops it", { skip: process.platform === "win32" ? "uses sh" : false }, async () => {
    const ended = await runProcess(["sh", "-c", "sleep 0.3; echo done"], { cwd: process.cwd(), signal: AbortSignal.timeout(30_000) });
    assert.deepEqual({ exit: ended.exit_code, timedOut: ended.timed_out, out: ended.stdout.trim() }, { exit: 0, timedOut: false, out: "done" });
    assert.equal(processFailure(ended), undefined);
    const stop = new AbortController();
    const running = runProcess(["sh", "-c", "sleep 30"], { cwd: process.cwd(), signal: stop.signal });
    setTimeout(() => stop.abort(new Error("stopped by the test")), 100);
    await assert.rejects(running, /stopped by the test/);
});
