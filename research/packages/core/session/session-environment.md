# `sessionEnvironment`: evidence and limits

[Module](__research__.md) · [Plan](../../../../plans/packages/core/session/session-environment.md) · [Invariants](../../../../plans/packages/core/session/session-environment.md#invariants)

[Current implementation](../../../../packages/core/src/session.ts) · [`formatSessionEnvironment` at the reference revision](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L240-L250)

## Evidence

Every agent session, with an extension or a session hook, gets its PATH from the one sessionEnvironment.

## Proof strategy

Compare shell evaluation with the ordered folders returned by the API. Try spaces, a relative entry, missing pins and changed links. Quoting a value cannot make a colon cease to delimit PATH entries. Compare the session-start and shell-hook environments.

Check the [quoted contracts](../../../../plans/packages/core/session/session-environment.md#formal-spec) against their linked definitions. The contracts cover the named rules, not every caller or system dependency.

**Trust boundary:** Resolve the caller’s environment and tool locations without installing tools. Do not put a project directory first on PATH. All adapters use the same folder order.

[PDD Kit scope and limits](../../../verification-scope.md) · [PDD Kit terms](../../../../plans/glossary.md)

Related operations: [`pdd-kit tool env`](env.md), [`pdd-kit-atomic`](../../../apps/atomic-extension/pdd-kit.md).

## Source revisions

- [`formatSessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L240-L250) in `packages/core/src/session.ts`
- [`sessionEnvironment`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session.ts#L216-L229) in `packages/core/src/session.ts`
- [`shQuote`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L156-L174) in `packages/core/src/shell-words.ts`
- [`powershellQuote`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L177-L195) in `packages/core/src/shell-words.ts`
- [`shPathLine`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L198-L214) in `packages/core/src/shell-words.ts`
- [`powershellPathLine`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-words.ts#L217-L232) in `packages/core/src/shell-words.ts`
- [`windowsAbsoluteFolders`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L197-L203) in `packages/core/src/backends/path-folders.ts`
- [`windowsPathText`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/backends/path-folders.ts#L240-L246) in `packages/core/src/backends/path-folders.ts`
- [`absolutePathText`](https://github.com/githubnext/pdd-kit/blob/69b6d656e4b6c2372831b2c76b9467473e846fa4/packages/core/src/backends/path-folders.ts#L276-L285) in `packages/core/src/backends/path-folders.ts`
- [`sessionFolders`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L7-L17) in `packages/core/src/session-rules.ts`
- [`verusZ3Setting`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/session-rules.ts#L23-L29) in `packages/core/src/session-rules.ts`
- [`shellQuoteWord`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L89-L97) in `packages/core/src/shell-line-rules.ts`
- [`isPlainWord`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L69-L83) in `packages/core/src/shell-line-rules.ts`
- [`commandAction`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L110-L128) in `packages/core/src/shell-line-rules.ts`
- [`continuationRefused`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L134-L138) in `packages/core/src/shell-line-rules.ts`
- [`insertionVerdict`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L147-L155) in `packages/core/src/shell-line-rules.ts`
- [`optionsEndAfter`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L161-L166) in `packages/core/src/shell-line-rules.ts`
- [`parameterLength`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L203-L222) in `packages/core/src/shell-line-rules.ts`
- [`pathOperand`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/packages/core/src/shell-line-rules.ts#L225-L231) in `packages/core/src/shell-line-rules.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/atomic-extension/index.ts#L40-L93) in `apps/atomic-extension/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/pi-extension/index.ts#L40-L95) in `apps/pi-extension/index.ts`
- [`pddKit`](https://github.com/githubnext/pdd-kit/blob/426f1f5c98e97019bd36a7620485ecef6ea79239/apps/opencode-plugin/index.ts#L17-L38) in `apps/opencode-plugin/index.ts`
