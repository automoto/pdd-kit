import assert from "node:assert/strict";
import { test } from "node:test";

import { camelFrom, keptKeywords, namesExpr } from "../src/backends/lemmascript/annotation-rules.ts";

// The annotation rules restate, without regular expressions, the camel-case rename and the Expr test the annotation
// reader used. These checks hold each rule to the expression it replaces on strings built from the pieces they read.

const pieces = ["_", "__", "a", "z", "A", "Z", "0", "9", "$", "-", "Expr", "expr", "Expression", "TExpr", "[]", "<", ">", " ", "|", "é", "\u{1F600}", "\uD83D", "done", "with", "s"];

/** A seeded generator, so a failure names a string that the next run makes again. */
function* strings(count: number): Generator<string> {
  let seed = 0x7a11_b0c3;
  const next = (bound: number) => {
    seed = (Math.imul(seed, 1_103_515_245) + 12_345) >>> 0;
    return (seed >>> 8) % bound;
  };
  for (let n = 0; n < count; n++) {
    let text = "";
    for (let k = next(6); k > 0; k--) text += pieces[next(pieces.length)];
    yield text;
  }
}

test("the camel-case rename and the Expr test answer as the regular expressions they replace", () => {
  for (const text of strings(20_000)) {
    const shown = JSON.stringify(text);
    assert.equal(camelFrom(text, 0), text.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase()), shown);
    assert.equal(namesExpr(text), /\bExpr\b/.test(text), shown);
  }
});

test("the kept keywords are the ones the reader's filter kept", () => {
  const camel = (keyword: string) => keyword.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase());
  const keywords = [...strings(200)];
  const expressions = [...keywords.flatMap((keyword, k) => k % 3 === 0 ? [camel(keyword)] : k % 3 === 1 ? [`${camel(keyword)}s`] : []), ...strings(50)];
  const kept = keptKeywords(keywords, expressions);
  assert.deepEqual(kept, keywords.filter(keyword => expressions.includes(camel(keyword)) || expressions.includes(`${camel(keyword)}s`)));
  assert.ok(kept.length > 0 && kept.length < keywords.length);
});
