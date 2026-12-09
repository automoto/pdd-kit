import { test } from "node:test";
import assert from "node:assert/strict";
import { afterAnswer, firstRoute, inPlaceFirst, languageApplies, subjectModel, type Action, type Next, type Route, type SubjectOrNone } from "./route-rules.ts";

// Note: lsc reads a type that only an imported function's parameters name as opaque, and writes a record's field types after the record, so the test module declares them.
//@ declare-type SubjectOrNone = "protocol" | "state-machine" | "pure-function" | "stateful-or-async" | "none"
//@ declare-type Via = "plan" | "unit-setting" | "subject-model" | "language-setting" | "language-default" | "no-language-model" | "none"
//@ declare-type Action = "accept" | "stop" | "trusted" | "repeat" | "model" | "fallback"

// pdd_spot: the plan's backend wins over the unit's setting, the protocol's model and the language's backends.
//@ ensures \result === "verus"
export function spotPlanWins(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(true, "verus", true, "lemmascript", subject, true, "pulse-c", true, "lemmascript").backend;
}
test("spotPlanWins", () => assert.equal(spotPlanWins(), "verus"));

// pdd_refute: unit_setting_beats_plan
//@ skip
//@ ensures \result === "lemmascript"
export function refutePlanWins(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(true, "verus", true, "lemmascript", subject, true, "pulse-c", true, "lemmascript").backend;
}

// pdd_spot: with no plan backend, the project's setting for the unit wins over the protocol's model.
//@ ensures \result === "lemmascript"
export function spotUnitSettingNext(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", true, "lemmascript", subject, true, "pulse-c", true, "verus").backend;
}
test("spotUnitSettingNext", () => assert.equal(spotUnitSettingNext(), "lemmascript"));

// pdd_refute: protocol_beats_unit_setting
//@ skip
//@ ensures \result === "tla"
export function refuteUnitSettingNext(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", true, "lemmascript", subject, true, "pulse-c", true, "verus").backend;
}

// pdd_spot: the project's setting for the unit refuses it, and resolution stops although a fallback is named.
//@ ensures \result === "stop"
export function spotExplicitRefusalStops(): Action {
  const route: Route = { backend: "lemmascript", via: "unit-setting", model: "" };
  return afterAnswer(route, false, true, true, "tla", ["lemmascript"]).action;
}
test("spotExplicitRefusalStops", () => assert.equal(spotExplicitRefusalStops(), "stop"));

// pdd_refute: explicit_refusal_falls_back
//@ skip
//@ ensures \result === "fallback"
export function refuteExplicitRefusalStops(): Action {
  const route: Route = { backend: "lemmascript", via: "unit-setting", model: "" };
  return afterAnswer(route, false, true, true, "tla", ["lemmascript"]).action;
}

// pdd_spot: a protocol goes to TLA+ although the project's setting for its language names LemmaScript.
//@ ensures \result === "tla"
export function spotProtocolGoesToTla(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", false, "", subject, true, "lemmascript", true, "lemmascript").backend;
}
test("spotProtocolGoesToTla", () => assert.equal(spotProtocolGoesToTla(), "tla"));

// pdd_refute: language_setting_beats_protocol
//@ skip
//@ ensures \result === "lemmascript"
export function refuteProtocolGoesToTla(): string {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", false, "", subject, true, "lemmascript", true, "lemmascript").backend;
}

// pdd_spot: a state machine in TypeScript goes to LemmaScript, its language's default, first.
//@ ensures \result === "lemmascript"
export function spotStateMachineLanguageFirst(): string {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", true, "lemmascript").backend;
}
test("spotStateMachineLanguageFirst", () => assert.equal(spotStateMachineLanguageFirst(), "lemmascript"));

// pdd_refute: state_machine_skips_its_language
//@ skip
//@ ensures \result === "tla"
export function refuteStateMachineLanguageFirst(): string {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", true, "lemmascript").backend;
}

// pdd_spot: the state machine's route keeps TLA+ as the model its subject names.
//@ ensures \result === "tla"
export function spotStateMachineKeepsModel(): string {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", true, "lemmascript").model;
}
test("spotStateMachineKeepsModel", () => assert.equal(spotStateMachineKeepsModel(), "tla"));

// pdd_spot: when LemmaScript refuses the state machine, TLA+ is asked next, although LemmaScript names no fallback.
//@ ensures \result === "tla"
export function spotRefusedStateMachineGoesToTla(): string {
  const route: Route = { backend: "lemmascript", via: "language-default", model: "tla" };
  return afterAnswer(route, false, true, false, "", ["lemmascript"]).backend;
}
test("spotRefusedStateMachineGoesToTla", () => assert.equal(spotRefusedStateMachineGoesToTla(), "tla"));

// pdd_refute: refused_state_machine_becomes_trusted
//@ skip
//@ ensures \result === ""
export function refuteRefusedStateMachineGoesToTla(): string {
  const route: Route = { backend: "lemmascript", via: "language-default", model: "tla" };
  return afterAnswer(route, false, true, false, "", ["lemmascript"]).backend;
}

// pdd_spot: a state machine in a language no backend verifies in place goes straight to TLA+.
//@ ensures \result === "tla"
export function spotStateMachineWithoutLanguage(): string {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", false, "").backend;
}
test("spotStateMachineWithoutLanguage", () => assert.equal(spotStateMachineWithoutLanguage(), "tla"));

// pdd_spot: stateful code in a language no backend verifies in place gets no backend: it stays a trusted boundary.
//@ ensures \result === ""
export function spotNoBackendStaysTrusted(): string {
  const subject: SubjectOrNone = "stateful-or-async";
  return firstRoute(false, "", false, "", subject, false, "", false, "").backend;
}
test("spotNoBackendStaysTrusted", () => assert.equal(spotNoBackendStaysTrusted(), ""));

// pdd_refute: stateful_code_goes_to_tla
//@ skip
//@ ensures \result === "tla"
export function refuteNoBackendStaysTrusted(): string {
  const subject: SubjectOrNone = "stateful-or-async";
  return firstRoute(false, "", false, "", subject, false, "", false, "").backend;
}

// pdd_spot: the language's default refuses stateful code and names no fallback, so the unit stays a trusted boundary.
//@ ensures \result === "trusted"
export function spotRefusalWithoutFallbackStaysTrusted(): Action {
  const route: Route = { backend: "lemmascript", via: "language-default", model: "" };
  return afterAnswer(route, false, true, false, "", ["lemmascript"]).action;
}
test("spotRefusalWithoutFallbackStaysTrusted", () => assert.equal(spotRefusalWithoutFallbackStaysTrusted(), "trusted"));

// pdd_refute: refusal_without_fallback_asks_another
//@ skip
//@ ensures \result === "fallback"
export function refuteRefusalWithoutFallbackStaysTrusted(): Action {
  const route: Route = { backend: "lemmascript", via: "language-default", model: "" };
  return afterAnswer(route, false, true, false, "", ["lemmascript"]).action;
}

// pdd_spot: a fallback that already refused the unit is named, not asked again.
//@ ensures \result === "repeat"
export function spotTriedFallbackRepeats(): Action {
  const route: Route = { backend: "verus", via: "language-default", model: "" };
  return afterAnswer(route, false, false, true, "verus", ["verus", "lemmascript"]).action;
}
test("spotTriedFallbackRepeats", () => assert.equal(spotTriedFallbackRepeats(), "repeat"));

// pdd_spot: on a later answer the repeated backend is the fallback, although the route's model was tried too.
//@ ensures \result === "lemmascript"
export function spotRepeatNamesTheFallback(): string {
  const route: Route = { backend: "verus", via: "language-default", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus", "tla", "lemmascript"]).backend;
}
test("spotRepeatNamesTheFallback", () => assert.equal(spotRepeatNamesTheFallback(), "lemmascript"));

// pdd_refute: repeat_names_the_model_on_a_later_answer
//@ skip
//@ ensures \result === "tla"
export function refuteRepeatNamesTheFallback(): string {
  const route: Route = { backend: "verus", via: "language-default", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus", "tla", "lemmascript"]).backend;
}

// pdd_spot: a backend that takes the unit is kept, even an explicit choice.
//@ ensures \result === "accept"
export function spotTakenIsKept(): Action {
  const route: Route = { backend: "verus", via: "plan", model: "" };
  return afterAnswer(route, true, true, false, "", ["verus"]).action;
}
test("spotTakenIsKept", () => assert.equal(spotTakenIsKept(), "accept"));

// The SPOTs below pin a rule's whole answer on the inputs where a changed clause of its contract would give another answer.

// pdd_spot: a route chosen by subject-model with no model, on its first answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the backend refuses, so the action is repeat naming lemmascript.
//@ ensures \result.action === "repeat" && \result.backend === "lemmascript"
export function spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "" };
  return afterAnswer(route, false, true, true, "lemmascript", ["verus","lemmascript"]);
}
test("spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript", () => assert.deepEqual(spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript(), {"action":"repeat","backend":"lemmascript"}));

// pdd_refute: next_subject_model_refused_first_fallback_tried_verus_lemmascript_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "" };
  return afterAnswer(route, false, true, true, "lemmascript", ["verus","lemmascript"]);
}

// pdd_spot: no plan backend, no setting for the unit, the subject is state-machine, no language setting, no language default: the route is no-language-model, tla.
//@ ensures \result.via === "no-language-model" && \result.backend === "tla" && \result.model === ""
export function spotRouteStateMachine(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", false, "");
}
test("spotRouteStateMachine", () => assert.deepEqual(spotRouteStateMachine(), {"backend":"tla","via":"no-language-model","model":""}));

// pdd_refute: route_state_machine_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRouteStateMachine(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", false, "");
}

// pdd_spot: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, tla tried: the backend refuses, so the action is fallback naming lemmascript.
//@ ensures \result.action === "fallback" && \result.backend === "lemmascript"
export function spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus","tla"]);
}
test("spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla", () => assert.deepEqual(spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla(), {"action":"fallback","backend":"lemmascript"}));

// pdd_refute: next_subject_model_with_model_refused_later_fallback_tried_verus_tla_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus","tla"]);
}

// pdd_spot: no plan backend, no setting for the unit, the subject is state-machine, no language setting, the language default is pulse-csharp: the route is language-default, pulse-csharp, model tla.
//@ ensures \result.via === "language-default" && \result.backend === "pulse-csharp" && \result.model === "tla"
export function spotRouteStateMachineLanguageDefault(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", true, "pulse-csharp");
}
test("spotRouteStateMachineLanguageDefault", () => assert.deepEqual(spotRouteStateMachineLanguageDefault(), {"backend":"pulse-csharp","via":"language-default","model":"tla"}));

// pdd_refute: route_state_machine_language_default_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRouteStateMachineLanguageDefault(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, false, "", true, "pulse-csharp");
}

// pdd_spot: no plan backend, no setting for the unit, the subject is pure-function, no language setting, no language default: the route is none, no backend.
//@ ensures \result.via === "none" && \result.backend === "" && \result.model === ""
export function spotRoutePureFunction(): Route {
  const subject: SubjectOrNone = "pure-function";
  return firstRoute(false, "", false, "", subject, false, "", false, "");
}
test("spotRoutePureFunction", () => assert.deepEqual(spotRoutePureFunction(), {"backend":"","via":"none","model":""}));

// pdd_refute: route_pure_function_is_plan
//@ skip
//@ ensures \result.via === "plan"
export function refuteRoutePureFunction(): Route {
  const subject: SubjectOrNone = "pure-function";
  return firstRoute(false, "", false, "", subject, false, "", false, "");
}

// pdd_spot: a route chosen by subject-model with model tla, on its first answer, no fallback named, and verus, tla tried: the backend refuses, so the action is repeat naming tla.
//@ ensures \result.action === "repeat" && \result.backend === "tla"
export function spotNextSubjectModelWithModelRefusedFirstTriedVerusTla(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, true, false, "", ["verus","tla"]);
}
test("spotNextSubjectModelWithModelRefusedFirstTriedVerusTla", () => assert.deepEqual(spotNextSubjectModelWithModelRefusedFirstTriedVerusTla(), {"action":"repeat","backend":"tla"}));

// pdd_refute: next_subject_model_with_model_refused_first_tried_verus_tla_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextSubjectModelWithModelRefusedFirstTriedVerusTla(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, true, false, "", ["verus","tla"]);
}

// pdd_spot: a route chosen by plan with no model, on a later answer, no fallback named, and verus tried: the backend refuses, so the action is stop.
//@ ensures \result.action === "stop" && \result.backend === ""
export function spotNextPlanRefusedLaterTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "plan", model: "" };
  return afterAnswer(route, false, false, false, "", ["verus"]);
}
test("spotNextPlanRefusedLaterTriedVerus", () => assert.deepEqual(spotNextPlanRefusedLaterTriedVerus(), {"action":"stop","backend":""}));

// pdd_refute: next_plan_refused_later_tried_verus_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextPlanRefusedLaterTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "plan", model: "" };
  return afterAnswer(route, false, false, false, "", ["verus"]);
}

// pdd_spot: the subject pure-function: subjectModel gives "".
//@ ensures \result === ""
export function spotModelPureFunction(): string {
  const subject: SubjectOrNone = "pure-function";
  return subjectModel(subject);
}
test("spotModelPureFunction", () => assert.equal(spotModelPureFunction(), ""));

// pdd_refute: subject_model_of_pure_function_is_tla
//@ skip
//@ ensures \result === "tla"
export function refuteModelPureFunction(): string {
  const subject: SubjectOrNone = "pure-function";
  return subjectModel(subject);
}

// pdd_spot: a route chosen by subject-model with model tla, on its first answer, the refusal naming lemmascript as its fallback, and verus tried: the backend refuses, so the action is model naming tla.
//@ ensures \result.action === "model" && \result.backend === "tla"
export function spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, true, true, "lemmascript", ["verus"]);
}
test("spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus", () => assert.deepEqual(spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus(), {"action":"model","backend":"tla"}));

// pdd_refute: next_subject_model_with_model_refused_first_fallback_tried_verus_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextSubjectModelWithModelRefusedFirstFallbackTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, true, true, "lemmascript", ["verus"]);
}

// pdd_spot: no plan backend, no setting for the unit, the subject is protocol, the language setting names pulse-c, no language default: the route is subject-model, tla.
//@ ensures \result.via === "subject-model" && \result.backend === "tla" && \result.model === ""
export function spotRouteProtocolLanguageSetting(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", false, "", subject, true, "pulse-c", false, "");
}
test("spotRouteProtocolLanguageSetting", () => assert.deepEqual(spotRouteProtocolLanguageSetting(), {"backend":"tla","via":"subject-model","model":""}));

// pdd_refute: route_protocol_language_setting_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRouteProtocolLanguageSetting(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", false, "", subject, true, "pulse-c", false, "");
}

// pdd_spot: no plan backend, no setting for the unit and the subject state-machine: languageApplies gives true.
//@ ensures \result === true
export function spotLanguageAppliesStateMachine(): boolean {
  const subject: SubjectOrNone = "state-machine";
  return languageApplies(false, false, subject);
}
test("spotLanguageAppliesStateMachine", () => assert.equal(spotLanguageAppliesStateMachine(), true));

// pdd_refute: language_applies_of_state_machine_is_false
//@ skip
//@ ensures \result === false
export function refuteLanguageAppliesStateMachine(): boolean {
  const subject: SubjectOrNone = "state-machine";
  return languageApplies(false, false, subject);
}

// pdd_spot: no plan backend, no setting for the unit, the subject is state-machine, the language setting names pulse-c, no language default: the route is language-setting, pulse-c, model tla.
//@ ensures \result.via === "language-setting" && \result.backend === "pulse-c" && \result.model === "tla"
export function spotRouteStateMachineLanguageSetting(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, true, "pulse-c", false, "");
}
test("spotRouteStateMachineLanguageSetting", () => assert.deepEqual(spotRouteStateMachineLanguageSetting(), {"backend":"pulse-c","via":"language-setting","model":"tla"}));

// pdd_refute: route_state_machine_language_setting_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRouteStateMachineLanguageSetting(): Route {
  const subject: SubjectOrNone = "state-machine";
  return firstRoute(false, "", false, "", subject, true, "pulse-c", false, "");
}

// pdd_spot: a route chosen by subject-model with no model, on its first answer, no fallback named, and verus tried: the backend refuses, so the action is trusted.
//@ ensures \result.action === "trusted" && \result.backend === ""
export function spotNextSubjectModelRefusedFirstTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "" };
  return afterAnswer(route, false, true, false, "", ["verus"]);
}
test("spotNextSubjectModelRefusedFirstTriedVerus", () => assert.deepEqual(spotNextSubjectModelRefusedFirstTriedVerus(), {"action":"trusted","backend":""}));

// pdd_refute: next_subject_model_refused_first_tried_verus_is_fallback
//@ skip
//@ ensures \result.action === "fallback"
export function refuteNextSubjectModelRefusedFirstTriedVerus(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "" };
  return afterAnswer(route, false, true, false, "", ["verus"]);
}

// pdd_spot: the subject protocol: subjectModel gives "tla".
//@ ensures \result === "tla"
export function spotModelProtocol(): string {
  const subject: SubjectOrNone = "protocol";
  return subjectModel(subject);
}
test("spotModelProtocol", () => assert.equal(spotModelProtocol(), "tla"));

// pdd_refute: subject_model_of_protocol_is_empty
//@ skip
//@ ensures \result === ""
export function refuteModelProtocol(): string {
  const subject: SubjectOrNone = "protocol";
  return subjectModel(subject);
}

// pdd_spot: a plan backend, no setting for the unit and the subject state-machine: languageApplies gives false.
//@ ensures \result === false
export function spotLanguageAppliesPlanStateMachine(): boolean {
  const subject: SubjectOrNone = "state-machine";
  return languageApplies(true, false, subject);
}
test("spotLanguageAppliesPlanStateMachine", () => assert.equal(spotLanguageAppliesPlanStateMachine(), false));

// pdd_refute: language_applies_of_state_machine_is_true
//@ skip
//@ ensures \result === true
export function refuteLanguageAppliesPlanStateMachine(): boolean {
  const subject: SubjectOrNone = "state-machine";
  return languageApplies(true, false, subject);
}

// pdd_spot: no plan backend, the unit's setting names lemmascript, the subject is protocol, no language setting, no language default: the route is unit-setting, lemmascript.
//@ ensures \result.via === "unit-setting" && \result.backend === "lemmascript" && \result.model === ""
export function spotRouteUnitSettingProtocol(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", true, "lemmascript", subject, false, "", false, "");
}
test("spotRouteUnitSettingProtocol", () => assert.deepEqual(spotRouteUnitSettingProtocol(), {"backend":"lemmascript","via":"unit-setting","model":""}));

// pdd_refute: route_unit_setting_protocol_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRouteUnitSettingProtocol(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(false, "", true, "lemmascript", subject, false, "", false, "");
}

// pdd_spot: the subject state-machine: subjectModel gives "tla".
//@ ensures \result === "tla"
export function spotModelStateMachine(): string {
  const subject: SubjectOrNone = "state-machine";
  return subjectModel(subject);
}
test("spotModelStateMachine", () => assert.equal(spotModelStateMachine(), "tla"));

// pdd_refute: subject_model_of_state_machine_is_empty
//@ skip
//@ ensures \result === ""
export function refuteModelStateMachine(): string {
  const subject: SubjectOrNone = "state-machine";
  return subjectModel(subject);
}

// pdd_spot: the subject protocol: inPlaceFirst gives false.
//@ ensures \result === false
export function spotInPlaceFirstProtocol(): boolean {
  const subject: SubjectOrNone = "protocol";
  return inPlaceFirst(subject);
}
test("spotInPlaceFirstProtocol", () => assert.equal(spotInPlaceFirstProtocol(), false));

// pdd_refute: in_place_first_of_protocol_is_true
//@ skip
//@ ensures \result === true
export function refuteInPlaceFirstProtocol(): boolean {
  const subject: SubjectOrNone = "protocol";
  return inPlaceFirst(subject);
}

// pdd_spot: the plan names verus, no setting for the unit, the subject is protocol, no language setting, no language default: the route is plan, verus.
//@ ensures \result.via === "plan" && \result.backend === "verus" && \result.model === ""
export function spotRoutePlanProtocol(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(true, "verus", false, "", subject, false, "", false, "");
}
test("spotRoutePlanProtocol", () => assert.deepEqual(spotRoutePlanProtocol(), {"backend":"verus","via":"plan","model":""}));

// pdd_refute: route_plan_protocol_is_none
//@ skip
//@ ensures \result.via === "none"
export function refuteRoutePlanProtocol(): Route {
  const subject: SubjectOrNone = "protocol";
  return firstRoute(true, "verus", false, "", subject, false, "", false, "");
}

// pdd_spot: a route chosen by subject-model with model tla, on a later answer, the refusal naming lemmascript as its fallback, and verus, lemmascript tried: the backend refuses, so the action is repeat naming lemmascript.
//@ ensures \result.action === "repeat" && \result.backend === "lemmascript"
export function spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus","lemmascript"]);
}
test("spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript", () => assert.deepEqual(spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript(), {"action":"repeat","backend":"lemmascript"}));

// pdd_refute: next_subject_model_with_model_refused_later_fallback_tried_verus_lemmascript_is_trusted
//@ skip
//@ ensures \result.action === "trusted"
export function refuteNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript(): Next {
  const route: Route = { backend: "verus", via: "subject-model", model: "tla" };
  return afterAnswer(route, false, false, true, "lemmascript", ["verus","lemmascript"]);
}
