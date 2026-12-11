/**
 * The decisions plan-tests.ts relies on when it reads a plan's tests, as plain functions of text with no regular
 * expression, so each is proved as written: the scenarios a Gherkin block holds and the tags written above each, the
 * test names a scenario gives, and the files a stretch of Markdown links. plan-shape.ts finds the blocks and calls these.
 */

/** Whether `c` is one character JavaScript's `\s` matches: what `trim` cuts and `split(/\s+/)` splits at. */
//@ pure
export function isSpace(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isSpace(c)
  return c.length === 1 && " \t\n\u000b\u000c\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".indexOf(c) >= 0;
}

/** Whether `c` ends a line for a regular expression's `.`: a line feed, a carriage return, U+2028 or U+2029. */
//@ pure
export function isLineBreak(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isLineBreak(c)
  return c.length === 1 && "\r\n\u2028\u2029".indexOf(c) >= 0;
}

/** The first place from `from` up to `to` that isn't a space, or `to`: where a line trimmed starts. */
//@ pure
export function trimmedStart(text: string, from: number, to: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === trimmedStart(text, from, to)
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to - from
  if (from >= to || !isSpace(text.slice(from, from + 1))) return from;
  return trimmedStart(text, from + 1, to);
}

/** The place after the last character from `from` up to `to` that isn't a space, or `from`: where a line trimmed ends. */
//@ pure
export function trimmedEnd(text: string, from: number, to: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === trimmedEnd(text, from, to)
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to
  if (to <= from || !isSpace(text.slice(to - 1, to))) return to;
  return trimmedEnd(text, from, to - 1);
}

/** Whether `text` holds `word` at `at`. */
//@ pure
export function holdsAt(text: string, at: number, word: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === holdsAt(text, at, word)
  //@ type at nat
  return text.slice(at, at + word.length) === word;
}

/** Whether `text` holds `word` at `at`, ending by `end`: a line from `at` to `end` starts with `word`. */
//@ pure
export function holdsWithin(text: string, at: number, end: number, word: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === holdsWithin(text, at, end, word)
  //@ type at nat
  //@ type end nat
  return at + word.length <= end && holdsAt(text, at, word);
}

/** The first place from `from` up to `to` that holds a line break, or `to`. */
//@ pure
export function lineBreakAt(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type \result nat
  //@ decreases to - from
  if (from >= to || isLineBreak(text.slice(from, from + 1))) return from;
  return lineBreakAt(text, from + 1, to);
}

/**
 * The runtime readings of the rules above. `trimmedStart`, `trimmedEnd`, `lineBreakAt` and `targetEnd` state their rule
 * one character at a time, recursively, which a long line would take the call stack past its end to run; these loops
 * read the same places, as each one's contract says.
 */

/** Where the line `text[from, to)` trimmed starts, as `trimmedStart` says. */
export function trimStartAt(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === trimmedStart(text, from, to)
  let at = from;
  let more = true;
  while (more && at < to) {
    //@ invariant from <= at
    //@ invariant more ==> trimmedStart(text, from, to) === trimmedStart(text, at, to)
    //@ invariant !more ==> trimmedStart(text, from, to) === at
    //@ decreases to - at + (more ? 1 : 0)
    if (isSpace(text.slice(at, at + 1))) at = at + 1;
    else more = false;
  }
  return at;
}

/** Where the line `text[from, to)` trimmed ends, as `trimmedEnd` says. */
export function trimEndAt(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === trimmedEnd(text, from, to)
  let at = to;
  let more = true;
  while (more && at > from) {
    //@ invariant at <= to
    //@ invariant more ==> trimmedEnd(text, from, to) === trimmedEnd(text, from, at)
    //@ invariant !more ==> trimmedEnd(text, from, to) === at
    //@ decreases at + (more ? 1 : 0)
    if (isSpace(text.slice(at - 1, at))) at = at - 1;
    else more = false;
  }
  return at;
}

/** The first place from `from` up to `to` that holds a line break, or `to`, as `lineBreakAt` says. */
export function breakAt(text: string, from: number, to: number): number {
  //@ type from nat
  //@ type to nat
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === lineBreakAt(text, from, to)
  let at = from;
  let more = true;
  while (more && at < to) {
    //@ invariant from <= at
    //@ invariant more ==> lineBreakAt(text, from, to) === lineBreakAt(text, at, to)
    //@ invariant !more ==> lineBreakAt(text, from, to) === at
    //@ decreases to - at + (more ? 1 : 0)
    if (isLineBreak(text.slice(at, at + 1))) more = false;
    else at = at + 1;
  }
  return at;
}

/** The length of the scenario keyword and its colon the trimmed line `text[start, end)` opens with, or 0 for none. */
//@ pure
export function scenarioKeyword(text: string, start: number, end: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === scenarioKeyword(text, start, end)
  //@ type start nat
  //@ type end nat
  //@ type \result nat
  if (holdsWithin(text, start, end, "Scenario:")) return 9;
  if (holdsWithin(text, start, end, "Scenario Outline:")) return 17;
  if (holdsWithin(text, start, end, "Scenario Template:")) return 18;
  if (holdsWithin(text, start, end, "Example:")) return 8;
  return 0;
}

/**
 * How the trimmed line `text[start, end)` of a Gherkin block reads, `other` when it is empty: `comment` (it starts with `#`), `tags` (with `@`),
 * `feature` (with `Feature:`), `scenario` (with `Scenario:`, `Scenario Outline:`, `Scenario Template:` or `Example:`, and
 * no line break after the keyword's spaces), or `other`.
 */
//@ pure
export function lineKind(text: string, start: number, end: number): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === lineKind(text, start, end)
  //@ ensures \result === "comment" || \result === "tags" || \result === "feature" || \result === "scenario" || \result === "other"
  // A Gherkin line is a comment when it starts with #, a tag line with @, a Feature with Feature:, and a scenario with its keyword and no line break after it.
  //@ ensures \result === "comment" <==> start < end && text.slice(start, start + 1) === "#"
  //@ ensures \result === "tags" <==> start < end && text.slice(start, start + 1) === "@"
  //@ ensures \result === "feature" <==> holdsWithin(text, start, end, "Feature:")
  //@ ensures \result === "scenario" <==> !holdsWithin(text, start, end, "Feature:") && scenarioKeyword(text, start, end) > 0 && lineBreakAt(text, trimmedStart(text, start + scenarioKeyword(text, start, end), end), end) === end
  if (start >= end) return "other";
  const first = text.slice(start, start + 1);
  if (first === "#") return "comment";
  if (first === "@") return "tags";
  if (holdsWithin(text, start, end, "Feature:")) return "feature";
  const keyword = scenarioKeyword(text, start, end);
  if (keyword === 0 || lineBreakAt(text, trimmedStart(text, start + keyword, end), end) < end) return "other";
  return "scenario";
}

/** A scenario's title on its trimmed line `text[start, end)`: what follows its keyword, its leading spaces left out. */
//@ pure
export function titleOf(text: string, start: number, end: number): string {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === titleOf(text, start, end)
  //@ type start nat
  //@ type end nat
  return text.slice(trimmedStart(text, start + scenarioKeyword(text, start, end), end), end);
}

/** How the trimmed line `text[start, end)` reads, as `lineKind` says, read with the loops above. */
export function readLineKind(text: string, start: number, end: number): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === lineKind(text, start, end)
  if (start >= end) return "other";
  const first = text.slice(start, start + 1);
  if (first === "#") return "comment";
  if (first === "@") return "tags";
  if (holdsWithin(text, start, end, "Feature:")) return "feature";
  const keyword = scenarioKeyword(text, start, end);
  if (keyword === 0 || breakAt(text, trimStartAt(text, start + keyword, end), end) < end) return "other";
  return "scenario";
}

/** A scenario's title on its trimmed line `text[start, end)`, as `titleOf` says, read with the loops above. */
export function readTitle(text: string, start: number, end: number): string {
  //@ type start nat
  //@ type end nat
  //@ ensures \result === titleOf(text, start, end)
  return text.slice(trimStartAt(text, start + scenarioKeyword(text, start, end), end), end);
}

/**
 * The tags of a tag line from its character `at` up to `end`, after the ones `found` holds: each run of characters that
 * aren't spaces, less one leading `@`. `open` says whether a run is open at `at`, and `tag` holds what it has read.
 */
//@ pure
export function tagsFrom(text: string, at: number, end: number, tag: string, open: boolean, found: string[]): string[] {
  //@ type at nat
  //@ type end nat
  //@ decreases end - at
  if (at >= end) return open ? [...found, tag] : found;
  const c = text.slice(at, at + 1);
  if (isSpace(c)) return tagsFrom(text, at + 1, end, "", false, open ? [...found, tag] : found);
  if (!open && c === "@") return tagsFrom(text, at + 1, end, "", true, found);
  return tagsFrom(text, at + 1, end, tag + c, true, found);
}

/** The tags of the tag line `text[start, end)`, as `tagsFrom` reads them. */
export function lineTags(text: string, start: number, end: number): string[] {
  //@ type start nat
  //@ type end nat
  //@ type at nat
  //@ requires start <= end && end <= text.length
  // A tag line's tags are its runs of characters between spaces, in order, each less one leading @.
  //@ ensures \result === tagsFrom(text, start, end, "", false, [])
  const tags: string[] = [];
  let tag = "";
  let open = false;
  let at = start;
  while (at < end) {
    //@ invariant start <= at && at <= end
    //@ invariant tagsFrom(text, at, end, tag, open, tags) === tagsFrom(text, start, end, "", false, [])
    //@ invariant !open ==> tag === ""
    //@ decreases end - at
    const c = text.slice(at, at + 1);
    if (isSpace(c)) {
      if (open) tags.push(tag);
      tag = "";
      open = false;
    } else if (!open && c === "@") open = true;
    else {
      tag = tag + c;
      open = true;
    }
    at = at + 1;
  }
  if (open) tags.push(tag);
  return tags;
}

/**
 * The scenarios of a Gherkin block, in order: each one's title, all its tags (its Feature's, then its own), and its own
 * tags, the ones written above it since the last line that wasn't blank, a comment or a tag line.
 */
export interface GherkinScenarios {
  titles: string[];
  tags: string[][];
  own: string[][];
}

/** No scenario. */
//@ pure
export function noScenarios(): GherkinScenarios {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === noScenarios()
  return { titles: [], tags: [], own: [] };
}

/**
 * The scenarios of `text` from its character `at` on, in the line that started at `lineStart`, after the ones `found`
 * holds. A line ends at each line feed and at the text's end, and is read trimmed. `feature` holds the tags of the last
 * Feature line, and `pending` the tags written since the last line that wasn't blank, a comment or a tag line.
 */
//@ pure
export function scenariosFrom(text: string, at: number, lineStart: number, feature: string[], pending: string[], found: GherkinScenarios): GherkinScenarios {
  //@ type at nat
  //@ type lineStart nat
  //@ decreases text.length + 1 - at
  if (at > text.length) return found;
  if (at < text.length && text.slice(at, at + 1) !== "\n") return scenariosFrom(text, at + 1, lineStart, feature, pending, found);
  const start = trimmedStart(text, lineStart, at);
  const stop = trimmedEnd(text, start, at);
  if (start >= stop) return scenariosFrom(text, at + 1, at + 1, feature, pending, found);
  const kind = lineKind(text, start, stop);
  if (kind === "comment") return scenariosFrom(text, at + 1, at + 1, feature, pending, found);
  if (kind === "tags") return scenariosFrom(text, at + 1, at + 1, feature, [...pending, ...tagsFrom(text, start, stop, "", false, [])], found);
  if (kind === "feature") return scenariosFrom(text, at + 1, at + 1, pending, [], found);
  if (kind === "scenario") {
    const read: GherkinScenarios = {
      titles: [...found.titles, titleOf(text, start, stop)],
      tags: [...found.tags, [...feature, ...pending]],
      own: [...found.own, pending],
    };
    return scenariosFrom(text, at + 1, at + 1, feature, [], read);
  }
  return scenariosFrom(text, at + 1, at + 1, feature, [], found);
}

/** The scenarios of the Gherkin block `text`, as `GherkinScenarios` says. */
export function readScenarios(text: string): GherkinScenarios {
  //@ type at nat
  //@ type lineStart nat
  // Every scenario of a Gherkin block is read with the tags written above it and above its Feature, and no other.
  //@ ensures \result === scenariosFrom(text, 0, 0, [], [], noScenarios())
  //@ ensures \result.tags.length === \result.titles.length && \result.own.length === \result.titles.length
  let feature: string[] = [];
  let pending: string[] = [];
  let found = noScenarios();
  let lineStart = 0;
  let at = 0;
  while (at <= text.length) {
    //@ invariant lineStart <= at && at <= text.length + 1
    //@ invariant found.tags.length === found.titles.length && found.own.length === found.titles.length
    //@ invariant scenariosFrom(text, at, lineStart, feature, pending, found) === scenariosFrom(text, 0, 0, [], [], noScenarios())
    //@ decreases text.length + 1 - at
    if (at < text.length && text.slice(at, at + 1) !== "\n") at = at + 1;
    else {
      const start = trimStartAt(text, lineStart, at);
      const stop = trimEndAt(text, start, at);
      if (start < stop) {
        const kind = readLineKind(text, start, stop);
        if (kind === "tags") pending = [...pending, ...lineTags(text, start, stop)];
        else if (kind === "feature") {
          feature = pending;
          pending = [];
        } else if (kind === "scenario") {
          found = {
            titles: [...found.titles, readTitle(text, start, stop)],
            tags: [...found.tags, [...feature, ...pending]],
            own: [...found.own, pending],
          };
          pending = [];
        } else if (kind !== "comment") pending = [];
      }
      at = at + 1;
      lineStart = at;
    }
  }
  return found;
}

/** Whether `tag` is one a scenario's evidence is written with: `test`, a status, an empirical test's kind, or a computer use test's tool. */
//@ pure
export function isEvidenceTag(tag: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === isEvidenceTag(tag)
  return tag === "test" || tag === "proved" || tag === "checked" || tag === "refuted" || tag === "planned" || tag === "passed" || tag === "failed"
    || tag === "unit" || tag === "integration" || tag === "property" || tag === "differential"
    || tag === "agent-browser" || tag === "agent-desktop" || tag === "herdr" || tag === "tmux";
}

/** The names a scenario's own tags give its test: each tag other than an evidence tag, in order. */
export function testNamesOf(own: string[]): string[] {
  //@ type k nat
  // A scenario's test names are its own tags other than its evidence tags, in order, each once as written.
  //@ ensures forall(i: nat, i < \result.length ==> !isEvidenceTag(\result[i]))
  //@ ensures \result === namesFrom(own, 0, [])
  const names: string[] = [];
  let k = 0;
  while (k < own.length) {
    //@ invariant k <= own.length
    //@ invariant forall(i: nat, i < names.length ==> !isEvidenceTag(names[i]))
    //@ invariant namesFrom(own, k, names) === namesFrom(own, 0, [])
    //@ decreases own.length - k
    if (!isEvidenceTag(own[k]!)) names.push(own[k]!);
    k = k + 1;
  }
  return names;
}

/** The tags of `own` from its `k`th on that aren't evidence tags, after `found`. */
//@ pure
export function namesFrom(own: string[], k: number, found: string[]): string[] {
  //@ type k nat
  //@ decreases own.length - k
  if (k >= own.length) return found;
  if (isEvidenceTag(own[k]!)) return namesFrom(own, k + 1, found);
  return namesFrom(own, k + 1, [...found, own[k]!]);
}

/** Whether `c` ends a link's target as plan-tests.ts reads one: a `)`, a `#` or a space. */
//@ pure
export function endsTarget(c: string): boolean {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === endsTarget(c)
  return c === ")" || c === "#" || isSpace(c);
}

/** The first place from `from` on that ends a link's target, or the text's end. */
//@ pure
export function targetEnd(text: string, from: number): number {
  // Note: the rule itself, so a caller's proof can apply it to the value it calls it with.
  //@ ensures \result === targetEnd(text, from)
  //@ type from nat
  //@ type \result nat
  //@ decreases text.length - from
  if (from >= text.length || endsTarget(text.slice(from, from + 1))) return from;
  return targetEnd(text, from + 1);
}

/** The first place from `from` on that ends a link's target, or the text's end, as `targetEnd` says. */
export function targetStop(text: string, from: number): number {
  //@ type from nat
  //@ type at nat
  //@ type \result nat
  //@ ensures \result === targetEnd(text, from)
  let at = from;
  let more = true;
  while (more && at < text.length) {
    //@ invariant from <= at
    //@ invariant more ==> targetEnd(text, from) === targetEnd(text, at)
    //@ invariant !more ==> targetEnd(text, from) === at
    //@ decreases text.length - at + (more ? 1 : 0)
    if (endsTarget(text.slice(at, at + 1))) more = false;
    else at = at + 1;
  }
  return at;
}

/** The link targets of `text` from `at` on, after `found`: after each `](`, the characters up to the first `)`, `#` or space, when there is one. */
//@ pure
export function targetsFrom(text: string, at: number, found: string[]): string[] {
  //@ type at nat
  //@ decreases text.length - at
  if (at >= text.length) return found;
  if (holdsAt(text, at, "](") && targetEnd(text, at + 2) > at + 2) {
    return targetsFrom(text, targetEnd(text, at + 2), [...found, text.slice(at + 2, targetEnd(text, at + 2))]);
  }
  return targetsFrom(text, at + 1, found);
}

/** The link targets of the Markdown `text`, as `targetsFrom` reads them. */
export function linkTargetsOf(text: string): string[] {
  //@ type at nat
  // A link's target is read as written: the characters after the ] and ( that open it, up to the first ), # or space, and a link with none is no target.
  //@ ensures \result === targetsFrom(text, 0, [])
  //@ ensures forall(i: nat, i < \result.length ==> \result[i] !== "")
  const targets: string[] = [];
  let at = 0;
  while (at < text.length) {
    //@ invariant at <= text.length
    //@ invariant targetsFrom(text, at, targets) === targetsFrom(text, 0, [])
    //@ invariant forall(i: nat, i < targets.length ==> targets[i] !== "")
    //@ decreases text.length - at
    if (holdsAt(text, at, "](")) {
      const stop = targetStop(text, at + 2);
      if (stop > at + 2) {
        targets.push(text.slice(at + 2, stop));
        at = stop;
      } else at = at + 1;
    } else at = at + 1;
  }
  return targets;
}

// The spot functions: exact answers, each proved from the contracts above alone, and each run by scenario-rules.test.ts.
// They sit here, beside the rules their contracts name, as vir-rules.ts's do.

// pdd_spot: a scenario carries its Feature's tags and its own, and a blank line or a comment between them breaks nothing.
//@ ensures \result.titles.length === 2 && \result.titles[0] === "keeps" && \result.titles[1] === "two"
//@ ensures \result.tags.length === 2 && \result.tags[0].length === 3 && \result.tags[0][0] === "f" && \result.tags[0][1] === "a" && \result.tags[0][2] === "test"
//@ ensures \result.own.length === 2 && \result.own[0].length === 2 && \result.own[0][0] === "a" && \result.own[0][1] === "test"
//@ ensures \result.tags[1].length === 2 && \result.tags[1][0] === "f" && \result.tags[1][1] === "b" && \result.own[1].length === 1 && \result.own[1][0] === "b"
export function spotScenarioTags(): GherkinScenarios {
  return readScenarios("@f\nFeature: x\n@a @test\n# note\n\n  Scenario:  keeps  \n@b\nExample: two");
}

// pdd_spot: a line that isn't blank, a comment or a tag line drops the tags written above it: a step, or Scenario with no colon.
//@ ensures \result.titles.length === 1 && \result.tags.length === 1 && \result.tags[0].length === 1 && \result.tags[0][0] === "f"
export function spotStepDropsTags(): GherkinScenarios {
  return readScenarios("@f\nFeature: x\n@a\nGiven a step\n@b\nScenario x\nScenario: s");
}

// pdd_spot: each scenario keyword with its colon opens a scenario, whose title is empty when nothing follows, and Examples: doesn't.
//@ ensures \result.titles.length === 4 && \result.titles[0] === "" && \result.titles[1] === "o" && \result.titles[2] === "t" && \result.titles[3] === "e"
export function spotKeywordLines(): GherkinScenarios {
  return readScenarios("Scenario:\nScenario Outline: o\nScenario Template: t\nExample: e\nExamples: y");
}

// pdd_spot: a scenario's line with a line break after its keyword, which a regular expression's . doesn't cross, names no scenario.
//@ ensures \result.titles.length === 0
export function spotLineBreakInTitle(): GherkinScenarios {
  return readScenarios("Scenario: a\rb");
}

// pdd_spot: Scenario Outline: and Scenario Template: open a scenario too.
//@ ensures \result.titles.length === 2 && \result.titles[0] === "o" && \result.titles[1] === "t"
export function spotOutline(): GherkinScenarios {
  return readScenarios("Scenario Outline: o\nScenario Template:t");
}

// pdd_spot: a tag line's tags are its runs between spaces, each less one leading @, and a lone @ is an empty tag.
//@ ensures \result.length === 4 && \result[0] === "x" && \result[1] === "@b" && \result[2] === "" && \result[3] === "c"
export function spotTagLine(): string[] {
  return lineTags("x\t@@b @ c", 0, 9);
}

// pdd_spot: a scenario's test names are its own tags but its evidence tags: test, each status, each empirical test's kind and each computer use test's tool.
//@ ensures \result.length === 2 && \result[0] === "spot_x" && \result[1] === "other"
export function spotTestNames(): string[] {
  return testNamesOf(["test", "proved", "checked", "refuted", "planned", "spot_x", "passed", "failed", "unit", "integration", "property", "differential", "agent-browser", "agent-desktop", "other", "herdr", "tmux"]);
}

// pdd_spot: a later Feature line with no tags above it clears the earlier Feature's tags.
//@ ensures \result.titles.length === 1 && \result.tags.length === 1 && \result.tags[0].length === 1 && \result.tags[0][0] === "a"
export function spotSecondFeature(): GherkinScenarios {
  return readScenarios("@f\nFeature: x\nFeature: y\n@a\nScenario: s");
}

// pdd_spot: Feature: needs no space after its colon, and Feature with no colon is another line, which drops the tags above it.
//@ ensures \result.titles.length === 1 && \result.tags.length === 1 && \result.tags[0].length === 2 && \result.tags[0][0] === "a" && \result.tags[0][1] === "c"
export function spotFeatureColon(): GherkinScenarios {
  return readScenarios("@a\nFeature:x\n@b\nFeature\n@c\nScenario: s");
}

// pdd_spot: an empty line is another line, never a comment, whatever the text holds there.
//@ ensures \result === "other"
export function spotEmptyLine(): string {
  return lineKind("#x", 0, 0);
}

// pdd_spot: a keyword needs its colon inside the line: a line that ends before it is another line.
//@ ensures \result === "other"
export function spotKeywordBounds(): string {
  return lineKind("Example:", 0, 7);
}

// pdd_spot: a link's target stops at its first ), # or space, and a link with no target before one is none.
//@ ensures \result.length === 2 && \result[0] === "x.ts" && \result[1] === "y"
export function spotLinkTargets(): string[] {
  return linkTargetsOf("[a](x.ts#L1) [b](y z) ](#z) ]()");
}

// pdd_spot: a target holds a ]( inside it whole, stops at a tab, and closes at its ).
//@ ensures \result.length === 3 && \result[0] === "x](y" && \result[1] === "x" && \result[2] === "z.ts"
export function spotLinkTargetEdges(): string[] {
  return linkTargetsOf("[a](x](y)) [a](x\ty) [c](z.ts)");
}
