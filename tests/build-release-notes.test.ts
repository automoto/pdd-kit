import assert from "node:assert/strict";
import { test } from "node:test";

import { buildReleaseNotes } from "../scripts/build-release-notes.ts";

test("release notes lead with the root summary and merge the chosen version's package entries in changelog order", () => {
  const root = `# Changelog

## [Unreleased]

### Fixed

- Not released yet.

## [1.0.10]

A later release.

## [1.0.1] - 2026-12-01

Search is faster.

- **Index.** Searches reuse the index.

### Fixed

- Results keep their order.

## [1.0.1-alpha.1]

### Added

- Earlier wording.
`;
  const workspace = `## [1.0.1]

### Fixed

- The index stays current
  after an edit. ([#1](https://example.test/1) by [@alex](https://github.com/alex))

### Added

- Searches reuse the index.
`;
  assert.equal(buildReleaseNotes("1.0.1", [root.replaceAll("\n", "\r\n"), workspace]), `Search is faster.

- **Index.** Searches reuse the index.

<details>
<summary>Full changelog</summary>

### Added

- Searches reuse the index.

### Fixed

- Results keep their order.
- The index stays current
  after an edit. ([#1](https://example.test/1) by [alex](https://github.com/alex))

</details>`);
});

test("without a summary, a prerelease lists each full entry once per section, not once per package", () => {
  const root = "## [1.0.1-alpha.1]\n\n### Fixed\n\n- A shared fix.\n- Other fix.\n";
  const workspace = "## [1.0.1-alpha.1]\n\n### Fixed\n\n- A shared\n  fix.\n- Other fix.\n  On Windows.\n\n### Security\n\n- Restricted access.\n";
  assert.equal(buildReleaseNotes("1.0.1-alpha.1", [root, workspace]), `### Fixed

- A shared fix.
- Other fix.
- Other fix.
  On Windows.

### Security

- Restricted access.`);
});

test("release prose and entries credit contributors without pinging them or changing code and URLs", () => {
  const main = `## [2.0.0]

Thanks [@dev-1](https://github.com/dev-1) and @reviewer. See [the package](https://example.test/@scope/pkg).

\`\`\`sh
npm install @scope/pkg
\`\`\`

Use \`@scope/pkg\`, not @other/tool. Contact dev@example.test.`;
  const workspace = "## [2.0.0]\n\n### Fixed\n\n- @person fixed `@decorator` with [@alex](https://github.com/alex).";
  assert.equal(buildReleaseNotes("2.0.0", [main, workspace]), `Thanks [dev-1](https://github.com/dev-1) and \`@reviewer\`. See [the package](https://example.test/@scope/pkg).

\`\`\`sh
npm install @scope/pkg
\`\`\`

Use \`@scope/pkg\`, not \`@other/tool\`. Contact dev@example.test.

<details>
<summary>Full changelog</summary>

### Fixed

- \`@person\` fixed \`@decorator\` with [alex](https://github.com/alex).

</details>`);
});

test("only contributor profiles lose their at sign; versioned package names and code samples stay literal", () => {
  const summary = `See [@directive](/reference/@directive) in @scope/tool@1.2.0.

    npm install @scope/tool@1.2.0

~~~ts
@decorator
~~~`;
  assert.equal(buildReleaseNotes("2.0.0", [`## [2.0.0]\n\n${summary}`]), `See [\`@directive\`](/reference/@directive) in \`@scope/tool@1.2.0\`.

    npm install @scope/tool@1.2.0

~~~ts
@decorator
~~~`);
});

test("a summary can stand alone, and a missing or empty release has no curated notes", () => {
  const main = "## [Unreleased]\n\n### Changed\n\n- Future work.\n\n## [2.0.0]\n\nA summary.\n\n## [2.0.0-beta.1]\n\n### Added\n";
  assert.equal(buildReleaseNotes("2.0.0", [main]), "A summary.");
  assert.equal(buildReleaseNotes("2.0.0-beta.1", [main]), "");
  assert.equal(buildReleaseNotes("2.0.1", [main]), "");
  assert.equal(buildReleaseNotes("2.0.1", ["", "## [2.0.1]\n\n### Fixed\n\n- A package fix."]), "### Fixed\n\n- A package fix.");
});
