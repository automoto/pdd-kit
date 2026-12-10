import assert from "node:assert/strict";
import { test } from "node:test";

import { committedUnits } from "../.github/scripts/unit-backends.ts";

test("each committed unit is checked apart: its source, its test, and the units it imports in turn, never an unrelated unit", () => {
  const files: Record<string, string> = {
    "packages/core/src/folder-rules.ts": `export const inside = 1;\n`,
    "packages/core/src/folder-rules.def.lean": "",
    "packages/core/src/folder-rules.test.ts": `import { inside } from "./folder-rules.ts";\n`,
    "packages/core/src/folder-rules.test.def.lean": "",
    "packages/core/src/path-rules.ts": `import { inside } from "./folder-rules.ts";\nexport const path = inside;\n`,
    "packages/core/src/path-rules.def.lean": "",
    "packages/core/src/path-rules.test.ts": `import { path } from "./path-rules.ts";\n`,
    "packages/core/src/path-rules.test.def.lean": "",
    "packages/core/src/slug-rules.ts": `export const slug = 1;\n`,
    "packages/core/src/slug-rules.def.lean": "",
    // A unit whose test isn't proved, a module that is no unit, and generated Lean with no TypeScript beside it.
    "packages/core/src/name-rules.ts": `import { plain } from "./plain.ts";\nexport const named = plain;\n`,
    "packages/core/src/name-rules.def.lean": "",
    "packages/core/src/name-rules.test.ts": `import { named } from "./name-rules.ts";\n`,
    "packages/core/src/plain.ts": `import { slug } from "./slug-rules.ts";\nexport const plain = slug;\n`,
    "models/orphan.def.lean": "",
  };
  const units = committedUnits({ files: Object.keys(files), read: path => files[path] ?? "" });
  assert.deepEqual(units.map(unit => ({ name: unit.name, files: [...unit.files].sort() })), [
    { name: "folder-rules", files: ["packages/core/src/folder-rules.test.ts", "packages/core/src/folder-rules.ts"] },
    { name: "path-rules", files: ["packages/core/src/folder-rules.ts", "packages/core/src/path-rules.test.ts", "packages/core/src/path-rules.ts"] },
    { name: "slug-rules", files: ["packages/core/src/slug-rules.ts"] },
    { name: "name-rules", files: ["packages/core/src/name-rules.ts"] },
  ]);
  assert.deepEqual(committedUnits({ files: [], read: () => "" }), [], "an index with no units checks none");
});
