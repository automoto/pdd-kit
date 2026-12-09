/** A unit's subject, as a plan names it. */
export type Subject = "protocol" | "state-machine" | "pure-function" | "stateful-or-async";

/** A unit's subject, or "none" when the plan names none. */
export type SubjectOrNone = "protocol" | "state-machine" | "pure-function" | "stateful-or-async" | "none";

/** The rule that chose a unit's first backend, or "none" when no rule chose one. */
export type Via = "plan" | "unit-setting" | "subject-model" | "language-setting" | "language-default" | "no-language-model" | "none";

/**
 * A unit's first backend (empty when `via` is "none"), the rule that chose it, and the model its subject names when its
 * language's backend goes first (empty when there is none).
 */
export type Route = { backend: string; via: Via; model: string };

/** What resolution does after a backend answers: keep it, stop, report no backend, or ask the next backend. */
export type Action = "accept" | "stop" | "trusted" | "repeat" | "model" | "fallback";

/** The action, and the backend it names: the next one to ask, or the one that already refused (empty for none). */
export type Next = { action: Action; backend: string };

/** The model a subject names: TLA+ for a protocol and for a state machine, none (empty) for any other subject. */
export function subjectModel(subject: SubjectOrNone): string {
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures subject === "protocol" ==> \result === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures subject === "state-machine" ==> \result === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures subject !== "protocol" && subject !== "state-machine" ==> \result === ""
  if (subject === "protocol" || subject === "state-machine") return "tla";
  return "";
}

/** Whether a subject's language's own backend goes ahead of its model: only a state machine's does. */
export function inPlaceFirst(subject: SubjectOrNone): boolean {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result <==> subject === "state-machine"
  return subject === "state-machine";
}

/** Whether the project's setting for the unit's language, and its language's default, can decide its first backend. */
export function languageApplies(hasPlan: boolean, hasUnitSetting: boolean, subject: SubjectOrNone): boolean {
  // Note: the caller reads the language setting and the default only when this holds, as the code before the rule did.
  //@ ensures \result <==> (!hasPlan && !hasUnitSetting && subject !== "protocol")
  return !hasPlan && !hasUnitSetting && subject !== "protocol";
}

/**
 * A unit's first backend: the plan's, then the project's setting for the unit, then the model a protocol names, then
 * the project's setting for its language, then its language's default, then the model a state machine names. Each
 * `has…` says whether that choice exists, and the string beside it is the backend it names.
 */
export function firstRoute(
  hasPlan: boolean,
  plan: string,
  hasUnitSetting: boolean,
  unitSetting: string,
  subject: SubjectOrNone,
  hasLanguageSetting: boolean,
  languageSetting: string,
  hasLanguageDefault: boolean,
  languageDefault: string,
): Route {
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.via === "plan" <==> hasPlan
  //@ ensures \result.via === "plan" ==> \result.backend === plan
  //@ ensures \result.via === "unit-setting" <==> (!hasPlan && hasUnitSetting)
  //@ ensures \result.via === "unit-setting" ==> \result.backend === unitSetting
  // The routing rule sends a protocol to TLA+ unless the plan or the project names its backend
  //@ ensures \result.via === "subject-model" <==> (!hasPlan && !hasUnitSetting && subject === "protocol")
  //@ ensures \result.via === "subject-model" ==> \result.backend === "tla"
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.via === "language-setting" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && hasLanguageSetting)
  //@ ensures \result.via === "language-setting" ==> \result.backend === languageSetting
  //@ ensures \result.via === "language-default" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && !hasLanguageSetting && hasLanguageDefault)
  //@ ensures \result.via === "language-default" ==> \result.backend === languageDefault
  //@ ensures (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine" ==> \result.model === "tla"
  //@ ensures \result.model !== "" ==> (\result.via === "language-setting" || \result.via === "language-default") && subject === "state-machine"
  //@ ensures \result.via === "no-language-model" <==> (!hasPlan && !hasUnitSetting && subject === "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "no-language-model" ==> \result.backend === "tla"
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.via === "none" <==> (!hasPlan && !hasUnitSetting && subject !== "protocol" && subject !== "state-machine" && !hasLanguageSetting && !hasLanguageDefault)
  //@ ensures \result.via === "none" ==> \result.backend === "" && \result.model === ""
  if (hasPlan) return { backend: plan, via: "plan", model: "" };
  if (hasUnitSetting) return { backend: unitSetting, via: "unit-setting", model: "" };
  const model = subjectModel(subject);
  if (model !== "" && !inPlaceFirst(subject)) return { backend: model, via: "subject-model", model: "" };
  if (hasLanguageSetting) return { backend: languageSetting, via: "language-setting", model: model };
  if (hasLanguageDefault) return { backend: languageDefault, via: "language-default", model: model };
  if (model !== "") return { backend: model, via: "no-language-model", model: "" };
  return { backend: "", via: "none", model: "" };
}

/**
 * What resolution does after the backend it asked answers: `ok` is whether that backend takes the unit, `first` whether
 * it is the route's own backend, `hasFallback` whether its refusal names a fallback and `fallback` that backend, and
 * `tried` every backend already asked.
 */
export function afterAnswer(route: Route, ok: boolean, first: boolean, hasFallback: boolean, fallback: string, tried: string[]): Next {
  // The routing rule sends a state machine to its language's backend when that backend takes it, and to TLA+ otherwise
  //@ ensures \result.action === "accept" <==> ok
  //@ ensures \result.action === "model" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && first && route.model !== "" && !(route.model in tried))
  //@ ensures \result.action === "model" ==> \result.backend === route.model
  // The routing rule takes the plan's backend for a unit first, then the project's setting for the unit, and stops instead of choosing another backend when that one refuses it
  //@ ensures \result.action === "stop" <==> (!ok && (route.via === "plan" || route.via === "unit-setting"))
  // The routing rule reports no backend for a unit that no backend takes and whose subject names no model, and asks for tests instead
  //@ ensures \result.action === "trusted" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && !hasFallback)
  //@ ensures \result.action === "fallback" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && (!first || route.model === "") && hasFallback && !(fallback in tried))
  //@ ensures \result.action === "fallback" ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" <==> (!ok && route.via !== "plan" && route.via !== "unit-setting" && ((first && route.model !== "" && route.model in tried) || ((!first || route.model === "") && hasFallback && fallback in tried)))
  //@ ensures \result.action === "repeat" && first && route.model !== "" ==> \result.backend === route.model
  //@ ensures \result.action === "repeat" && (!first || route.model === "") ==> \result.backend === fallback
  //@ ensures \result.action === "repeat" ==> \result.backend in tried
  //@ ensures (\result.action === "model" || \result.action === "fallback") ==> !(\result.backend in tried)
  //@ ensures (\result.action === "accept" || \result.action === "stop" || \result.action === "trusted") ==> \result.backend === ""
  if (ok) return { action: "accept", backend: "" };
  if (route.via === "plan" || route.via === "unit-setting") return { action: "stop", backend: "" };
  if (first && route.model !== "") {
    if (tried.includes(route.model)) return { action: "repeat", backend: route.model };
    return { action: "model", backend: route.model };
  }
  if (!hasFallback) return { action: "trusted", backend: "" };
  if (tried.includes(fallback)) return { action: "repeat", backend: fallback };
  return { action: "fallback", backend: fallback };
}
