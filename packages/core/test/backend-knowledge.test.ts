import "./support/setup.ts";
import assert from "node:assert/strict";
import { test } from "node:test";

import { shellLine } from "../src/backends/knowledge.ts";

test("a command is shown as the one line an agent pastes into a shell, quoted where it needs it", () => {
    assert.equal(shellLine({ argv: ["lake", "build"], cwd: "src" }), "cd src && lake build");
    assert.equal(shellLine({ argv: ["sh", "-c", "echo 'a b'"] }), "sh -c 'echo '\\''a b'\\'''");
});
