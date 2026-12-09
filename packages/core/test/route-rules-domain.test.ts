import assert from "node:assert/strict";
import { test } from "node:test";

import {
  afterAnswer,
  firstRoute,
  inPlaceFirst,
  languageApplies,
  type Next,
  type Route,
  subjectModel,
  type SubjectOrNone,
  type Via,
} from "../src/backends/route-rules.ts";

// The proofs of route-rules.ts read strings as Unicode characters, and Node reads them as UTF-16 code units. The rule
// returns backend ids unchanged and compares them only for equality, never by length, index or order, and it uses no
// numbers, so the two readings agree on every well-formed id, an astral character or a surrogate pair included. Lean has
// no character for an unpaired surrogate, so ids with lone surrogates or surrogates out of order are checked here
// directly against each contract restated in JavaScript, not compared with the proof.

const ids = ["", "tla", "verus", "\u{1D518}", "\uD800\uDC00", "\uD800", "\uDC00", "a\uD800", "\uDC00b", "\uDC00\uD800"];
const subjects: SubjectOrNone[] = ["protocol", "state-machine", "pure-function", "stateful-or-async", "none"];
const vias: Via[] = ["plan", "unit-setting", "subject-model", "language-setting", "language-default", "no-language-model", "none"];
const flags = [false, true];
const implies = (premise: boolean, conclusion: boolean) => !premise || conclusion;
const languageRoute = (via: Via) => via === "language-setting" || via === "language-default";

/** firstRoute's contract, clause by clause, as its //@ ensures state it. */
function firstRouteClauses(
  [hasPlan, plan, hasUnitSetting, unitSetting, subject, hasLanguageSetting, languageSetting, hasLanguageDefault, languageDefault]:
    [boolean, string, boolean, string, SubjectOrNone, boolean, string, boolean, string],
  route: Route,
): boolean[] {
  const none = !hasPlan && !hasUnitSetting;
  return [
    (route.via === "plan") === hasPlan,
    implies(route.via === "plan", route.backend === plan),
    (route.via === "unit-setting") === (!hasPlan && hasUnitSetting),
    implies(route.via === "unit-setting", route.backend === unitSetting),
    (route.via === "subject-model") === (none && subject === "protocol"),
    implies(route.via === "subject-model", route.backend === "tla"),
    (route.via === "language-setting") === (none && subject !== "protocol" && hasLanguageSetting),
    implies(route.via === "language-setting", route.backend === languageSetting),
    (route.via === "language-default") === (none && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault),
    implies(route.via === "language-default", route.backend === languageDefault),
    implies(languageRoute(route.via) && subject === "state-machine", route.model === "tla"),
    implies(route.model !== "", languageRoute(route.via) && subject === "state-machine"),
    (route.via === "no-language-model") === (none && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault),
    implies(route.via === "no-language-model", route.backend === "tla"),
    (route.via === "none") === (none && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault),
    implies(route.via === "none", route.backend === "" && route.model === ""),
  ];
}

/** afterAnswer's contract, clause by clause, as its //@ ensures state it. */
function afterAnswerClauses(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[], next: Next): boolean[] {
  const open = !ok && route.via !== "plan" && route.via !== "unit-setting";
  const noModel = !first || route.model === "";
  return [
    (next.action === "accept") === ok,
    (next.action === "model") === (open && first && route.model !== "" && !tried.includes(route.model)),
    implies(next.action === "model", next.backend === route.model),
    (next.action === "stop") === (!ok && (route.via === "plan" || route.via === "unit-setting")),
    (next.action === "trusted") === (open && noModel && !hasFallback),
    (next.action === "fallback") === (open && noModel && hasFallback && !tried.includes(fallback)),
    implies(next.action === "fallback", next.backend === fallback),
    (next.action === "repeat") === (open && ((first && route.model !== "" && tried.includes(route.model)) || (noModel && hasFallback && tried.includes(fallback)))),
    implies(next.action === "repeat" && first && route.model !== "", next.backend === route.model),
    implies(next.action === "repeat" && noModel, next.backend === fallback),
    implies(next.action === "repeat", tried.includes(next.backend)),
    implies(next.action === "model" || next.action === "fallback", !tried.includes(next.backend)),
    implies(next.action === "accept" || next.action === "stop" || next.action === "trusted", next.backend === ""),
  ];
}

const failing = (clauses: boolean[]) => clauses.flatMap((holds, at) => (holds ? [] : [at + 1]));

test("subjectModel, inPlaceFirst and languageApplies keep their contracts for every subject", () => {
  for (const subject of subjects) {
    const model = subjectModel(subject);
    assert.equal(model, subject === "protocol" || subject === "state-machine" ? "tla" : "", subject);
    assert.equal(inPlaceFirst(subject), subject === "state-machine", subject);
    for (const hasPlan of flags) {
      for (const hasUnitSetting of flags) {
        assert.equal(languageApplies(hasPlan, hasUnitSetting, subject), !hasPlan && !hasUnitSetting && subject !== "protocol", subject);
      }
    }
  }
});

test("firstRoute keeps every clause of its contract on astral characters and lone surrogates as backend ids", () => {
  let checked = 0;
  for (const subject of subjects) {
    for (const hasPlan of flags) for (const hasUnitSetting of flags) for (const hasLanguageSetting of flags) for (const hasLanguageDefault of flags) {
      for (let at = 0; at < ids.length; at++) {
        for (const step of [1, 3]) {
          const input: [boolean, string, boolean, string, SubjectOrNone, boolean, string, boolean, string] = [
            hasPlan, ids[at]!, hasUnitSetting, ids[(at + step) % ids.length]!, subject,
            hasLanguageSetting, ids[(at + 2 * step) % ids.length]!, hasLanguageDefault, ids[(at + 3 * step) % ids.length]!,
          ];
          const route = firstRoute(...input);
          assert.deepEqual(failing(firstRouteClauses(input, route)), [], JSON.stringify({ input, route }));
          checked++;
        }
      }
    }
  }
  assert.equal(checked, 1600);
});

test("afterAnswer keeps every clause of its contract on astral characters and lone surrogates as models, fallbacks and tried ids", () => {
  let checked = 0;
  for (const via of vias) for (const ok of flags) for (const first of flags) for (const hasFallback of flags) {
    for (let at = 0; at < ids.length; at++) {
      const model = ids[at]!;
      const fallback = ids[(at + 3) % ids.length]!;
      for (const tried of [[], [model], [fallback], [model, fallback], ["\uD800\uDC00"], ["\uD800", "\uDC00"], ["\uD800"], ["\uDC00"]]) {
        const route: Route = { backend: "verus", via, model };
        const next = afterAnswer(route, ok, first, hasFallback, fallback, tried);
        assert.deepEqual(failing(afterAnswerClauses(route, ok, first, hasFallback, fallback, tried, next)), [], JSON.stringify({ route, ok, first, hasFallback, fallback, tried, next }));
        checked++;
      }
    }
  }
  assert.equal(checked, 4480);
});

test("a lone surrogate, the pair it is half of, and the other lone surrogate stay three different backend ids", () => {
  const route: Route = { backend: "verus", via: "language-default", model: "" };
  assert.deepEqual(afterAnswer(route, false, false, true, "\uD800", ["\uDC00"]), { action: "fallback", backend: "\uD800" });
  assert.deepEqual(afterAnswer(route, false, false, true, "\uDC00", ["\uD800"]), { action: "fallback", backend: "\uDC00" });
  assert.deepEqual(afterAnswer({ ...route, model: "\uD800" }, false, true, false, "", ["\uDC00"]), { action: "model", backend: "\uD800" });
  assert.deepEqual(afterAnswer({ ...route, model: "\uDC00" }, false, true, false, "", ["\uD800"]), { action: "model", backend: "\uDC00" });
  assert.deepEqual(afterAnswer(route, false, false, true, "\uD800", ["\uD800\uDC00"]), { action: "fallback", backend: "\uD800" });
  assert.deepEqual(afterAnswer(route, false, false, true, "\uD800\uDC00", ["\uD800\uDC00"]), { action: "repeat", backend: "\uD800\uDC00" });
  assert.deepEqual(afterAnswer({ ...route, model: "\uDC00" }, false, true, false, "", ["\uD800\uDC00"]), { action: "model", backend: "\uDC00" });
  assert.deepEqual(firstRoute(true, "\uD800", false, "", "none", false, "", false, ""), { backend: "\uD800", via: "plan", model: "" });
  assert.deepEqual(firstRoute(false, "", true, "\u{1D518}", "protocol", false, "", false, ""), { backend: "\u{1D518}", via: "unit-setting", model: "" });
});
