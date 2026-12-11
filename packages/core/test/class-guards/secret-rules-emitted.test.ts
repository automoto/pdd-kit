import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { emittedSecretRules, secretRulesModule } from "../../scripts/secret-rules.ts";

/**
 * secret.mjs runs the rules secret-rules.ts proves from secret-rules.mjs, which only scripts/secret-rules.ts writes: the
 * committed file is what TypeScript's compiler emits from secret-rules.ts, so the rules that run are the ones proved.
 */
test("secret-rules.mjs is what the compiler emits from the proved secret-rules.ts", async () => {
  assert.equal(readFileSync(secretRulesModule, "utf8"), await emittedSecretRules(), "run node scripts/secret-rules.ts in packages/core, and commit src/secret-rules.mjs");
});
