import { test } from "node:test";
import assert from "node:assert/strict";
import { auditLineKind, fieldFits, isAllowedAxiom, isAuditKind, isAuditRecord, isNativeAxiom, isStandardAxiom, isStatesPair, isUnmarked, passesGate, statedTheorem } from "./audit-rules.ts";

// pdd_spot: propext is one of Lean's three standard axioms.
//@ ensures \result === true
export function spotStandardPropext(): boolean {
  return isStandardAxiom("propext");
}

// pdd_refute: propext_not_standard
//@ skip
//@ ensures \result === false
export function refuteStandardPropext(): boolean {
  return isStandardAxiom("propext");
}

// pdd_spot: Lean.ofReduceBool, which native_decide brings in, trusts compiled code.
//@ ensures \result === true
export function spotNativeReduceBool(): boolean {
  return isNativeAxiom("Lean.ofReduceBool");
}

// pdd_refute: reduce_bool_not_native
//@ skip
//@ ensures \result === false
export function refuteNativeReduceBool(): boolean {
  return isNativeAxiom("Lean.ofReduceBool");
}

// pdd_spot: Classical.choice and Quot.sound are standard too, and sorryAx is not.
//@ ensures \result === true
export function spotStandardAll(): boolean {
  return isStandardAxiom("Classical.choice") && isStandardAxiom("Quot.sound") && !isStandardAxiom("sorryAx");
}

// pdd_refute: choice_or_quot_not_standard
//@ skip
//@ ensures \result === false
export function refuteStandardAll(): boolean {
  return isStandardAxiom("Classical.choice") && isStandardAxiom("Quot.sound") && !isStandardAxiom("sorryAx");
}

// pdd_spot: Lean.ofReduceNat, Lean.trustCompiler and any name holding native_decide trust compiled code, and propext does not.
//@ ensures \result === true
export function spotNativeAll(): boolean {
  return isNativeAxiom("Lean.ofReduceNat") && isNativeAxiom("Lean.trustCompiler") && isNativeAxiom("big._native.native_decide.ax_1_1") && !isNativeAxiom("propext");
}

// pdd_refute: other_native_names_trusted
//@ skip
//@ ensures \result === false
export function refuteNativeAll(): boolean {
  return isNativeAxiom("Lean.ofReduceNat") && isNativeAxiom("Lean.trustCompiler") && isNativeAxiom("big._native.native_decide.ax_1_1") && !isNativeAxiom("propext");
}

// pdd_spot: the axiom lsc wrote for an extern is one a proof may rest on.
//@ ensures \result === true
export function spotAllowedExtern(): boolean {
  return isAllowedAxiom("clamp_spec", ["clamp_spec"]);
}

// pdd_refute: extern_axiom_refused
//@ skip
//@ ensures \result === false
export function refuteAllowedExtern(): boolean {
  return isAllowedAxiom("clamp_spec", ["clamp_spec"]);
}

// pdd_spot: sorryAx is never allowed, even named among the extern axioms.
//@ ensures \result === false
export function spotAllowedSorry(): boolean {
  return isAllowedAxiom("sorryAx", ["sorryAx"]);
}

// pdd_refute: sorry_allowed
//@ skip
//@ ensures \result === true
export function refuteAllowedSorry(): boolean {
  return isAllowedAxiom("sorryAx", ["sorryAx"]);
}

// pdd_spot: a native-code axiom is never allowed, even named among the extern axioms.
//@ ensures \result === false
export function spotAllowedNative(): boolean {
  return isAllowedAxiom("Lean.ofReduceBool", ["Lean.ofReduceBool"]);
}

// pdd_refute: native_allowed
//@ skip
//@ ensures \result === true
export function refuteAllowedNative(): boolean {
  return isAllowedAxiom("Lean.ofReduceBool", ["Lean.ofReduceBool"]);
}

// pdd_spot: a theorem resting on standard axioms alone passes the gate.
//@ ensures \result === true
export function spotGateStandard(): boolean {
  return passesGate(["propext", "Quot.sound"], [], "theorem", false, false, false);
}

// pdd_refute: standard_theorem_fails
//@ skip
//@ ensures \result === false
export function refuteGateStandard(): boolean {
  return passesGate(["propext", "Quot.sound"], [], "theorem", false, false, false);
}

// pdd_spot: a theorem resting on a native-code axiom fails the gate.
//@ ensures \result === false
export function spotGateNative(): boolean {
  return passesGate(["propext", "Lean.ofReduceBool"], [], "theorem", false, false, false);
}

// pdd_refute: native_theorem_passes
//@ skip
//@ ensures \result === true
export function refuteGateNative(): boolean {
  return passesGate(["propext", "Lean.ofReduceBool"], [], "theorem", false, false, false);
}

// pdd_spot: the axiom lsc wrote for an extern passes the gate.
//@ ensures \result === true
export function spotGateExternAxiom(): boolean {
  return passesGate(["clamp_spec"], ["clamp_spec"], "axiom", true, false, false);
}

// pdd_refute: extern_axiom_fails
//@ skip
//@ ensures \result === false
export function refuteGateExternAxiom(): boolean {
  return passesGate(["clamp_spec"], ["clamp_spec"], "axiom", true, false, false);
}

// pdd_spot: an axiom named as an extern's, but not one lsc wrote, fails the gate.
//@ ensures \result === false
export function spotGateOtherAxiom(): boolean {
  return passesGate(["clamp_spec"], ["clamp_spec"], "axiom", false, false, false);
}

// pdd_refute: other_axiom_passes
//@ skip
//@ ensures \result === true
export function refuteGateOtherAxiom(): boolean {
  return passesGate(["clamp_spec"], ["clamp_spec"], "axiom", false, false, false);
}

// pdd_spot: a def carrying @[extern] fails the gate.
//@ ensures \result === false
export function spotGateExtern(): boolean {
  return passesGate(["propext"], [], "def", false, true, false);
}

// pdd_refute: extern_def_passes
//@ skip
//@ ensures \result === true
export function refuteGateExtern(): boolean {
  return passesGate(["propext"], [], "def", false, true, false);
}

// pdd_spot: a def carrying @[implemented_by] fails the gate.
//@ ensures \result === false
export function spotGateImplementedBy(): boolean {
  return passesGate(["propext"], [], "def", false, false, true);
}

// pdd_refute: implemented_by_def_passes
//@ skip
//@ ensures \result === true
export function refuteGateImplementedBy(): boolean {
  return passesGate(["propext"], [], "def", false, false, true);
}

// pdd_spot: the report leaves a theorem resting on the three standard axioms unmarked.
//@ ensures \result === true
export function spotUnmarkedStandard(): boolean {
  return isUnmarked(["propext", "Classical.choice", "Quot.sound"], "theorem", true, false, false);
}

// pdd_refute: standard_theorem_marked
//@ skip
//@ ensures \result === false
export function refuteUnmarkedStandard(): boolean {
  return isUnmarked(["propext", "Classical.choice", "Quot.sound"], "theorem", true, false, false);
}

// pdd_spot: the report marks a declared opaque.
//@ ensures \result === false
export function spotUnmarkedOpaque(): boolean {
  return isUnmarked([], "opaque", true, false, false);
}

// pdd_refute: opaque_unmarked
//@ skip
//@ ensures \result === true
export function refuteUnmarkedOpaque(): boolean {
  return isUnmarked([], "opaque", true, false, false);
}

// pdd_spot: the report marks a theorem resting on an extern's axiom, which the gate accepts.
//@ ensures \result === false
export function spotUnmarkedExternAxiom(): boolean {
  return isUnmarked(["clamp_spec"], "theorem", true, false, false);
}

// pdd_refute: extern_axiom_unmarked
//@ skip
//@ ensures \result === true
export function refuteUnmarkedExternAxiom(): boolean {
  return isUnmarked(["clamp_spec"], "theorem", true, false, false);
}

// pdd_spot: the report marks a declared axiom, an @[extern] and an @[implemented_by], and not an axiom it didn't declare.
//@ ensures \result === true
export function spotUnmarkedMarks(): boolean {
  return !isUnmarked([], "axiom", true, false, false) && isUnmarked([], "axiom", false, false, false) && !isUnmarked(["propext"], "def", true, true, false) && !isUnmarked(["propext"], "def", true, false, true);
}

// pdd_refute: extern_or_axiom_unmarked
//@ skip
//@ ensures \result === false
export function refuteUnmarkedMarks(): boolean {
  return !isUnmarked([], "axiom", true, false, false) && isUnmarked([], "axiom", false, false, false) && !isUnmarked(["propext"], "def", true, true, false) && !isUnmarked(["propext"], "def", true, false, true);
}

// pdd_spot: a kind the audit prints fits the kind field, and one it doesn't print doesn't.
//@ ensures \result === true
export function spotFieldKind(): boolean {
  return isAuditKind("quot") && fieldFits("kind", "string", "recursor") && !fieldFits("kind", "string", "lemma");
}

// pdd_refute: lemma_fits_kind
//@ skip
//@ ensures \result === true
export function refuteFieldKind(): boolean {
  return fieldFits("kind", "string", "lemma");
}

// pdd_spot: each of the eight kinds the audit prints is a kind, and lemma is not.
//@ ensures \result === true
export function spotAuditKinds(): boolean {
  return isAuditKind("theorem") && isAuditKind("def") && isAuditKind("axiom") && isAuditKind("opaque") && isAuditKind("inductive") && isAuditKind("constructor") && isAuditKind("recursor") && isAuditKind("quot") && !isAuditKind("lemma");
}

// pdd_refute: a_printed_kind_refused
//@ skip
//@ ensures \result === false
export function refuteAuditKinds(): boolean {
  return isAuditKind("theorem") && isAuditKind("def") && isAuditKind("axiom") && isAuditKind("opaque") && isAuditKind("inductive") && isAuditKind("constructor") && isAuditKind("recursor") && isAuditKind("quot") && !isAuditKind("lemma");
}

// pdd_spot: each field takes the shapes the audit prints it in: a value or implemented_by as text, an empty type, and never an empty name, a declared flag as text, axioms of other values, or an unknown field.
//@ ensures \result === true
export function spotFieldShapes(): boolean {
  return fieldFits("implemented_by", "string", "P.f.impl") && fieldFits("value", "string", "") && fieldFits("type", "string", "") && fieldFits("levels", "strings", "") && fieldFits("user_name", "string", "f") && fieldFits("module", "string", "P") && fieldFits("extern", "boolean", "") && !fieldFits("name", "string", "") && !fieldFits("declared", "string", "true") && !fieldFits("axioms", "array", "") && !fieldFits("why", "string", "x");
}

// pdd_refute: implemented_by_text_refused
//@ skip
//@ ensures \result === false
export function refuteFieldShapes(): boolean {
  return fieldFits("implemented_by", "string", "P.f.impl") && fieldFits("value", "string", "") && fieldFits("type", "string", "") && fieldFits("levels", "strings", "") && fieldFits("user_name", "string", "f") && fieldFits("module", "string", "P") && fieldFits("extern", "boolean", "") && !fieldFits("name", "string", "") && !fieldFits("declared", "string", "true") && !fieldFits("axioms", "array", "") && !fieldFits("why", "string", "x");
}

// pdd_spot: a record with the audit's thirteen fields, each in the audit's shape, is an audit record.
//@ ensures \result === true
export function spotRecordWhole(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_refute: whole_record_refused
//@ skip
//@ ensures \result === false
export function refuteRecordWhole(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_spot: a record of thirteen fields that names one field twice, and so lacks another, isn't an audit record, whichever field it lacks.
//@ ensures \result === true
export function spotRecordEachField(): boolean {
  return !isAuditRecord(["type", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "type", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "type", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "type", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "type", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "string", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "type", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "string", "string", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "value", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "null", "null", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "type", "type_uses", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "string", "strings", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type", "value_uses", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "string", "strings", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "type", "extern", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "string", "boolean", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "type", "implemented_by", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "string", "null", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "type", "axioms"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "string", "strings"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]) &&
    !isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "type"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "string"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_refute: record_lacking_axioms_taken
//@ skip
//@ ensures \result === true
export function refuteRecordEachField(): boolean {
  return isAuditRecord(["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "type"], ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "string"], ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_spot: a record whose axioms field is missing is not an audit record.
//@ ensures \result === false
export function spotRecordMissingAxioms(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", ""]);
}

// pdd_refute: record_without_axioms_taken
//@ skip
//@ ensures \result === true
export function refuteRecordMissingAxioms(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", ""]);
}

// pdd_spot: a record whose axioms field holds something other than strings is not an audit record.
//@ ensures \result === false
export function spotRecordAxiomsNotStrings(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "array"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_refute: axioms_of_numbers_taken
//@ skip
//@ ensures \result === true
export function refuteRecordAxiomsNotStrings(): boolean {
  return isAuditRecord(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "array"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""]);
}

// pdd_spot: a states pair names its theorem by its theorem key, in either order.
//@ ensures \result === true
export function spotStatesPairOrder(): boolean {
  return isStatesPair(["def", "theorem"], ["string", "string"], ["P.f.spec_triple", "P.f.spec"]) && statedTheorem(["def", "theorem"], ["P.f.spec_triple", "P.f.spec"]) === "P.f.spec";
}

// pdd_refute: def_named_as_theorem
//@ skip
//@ ensures \result === "P.f.spec_triple"
export function refuteStatesPairOrder(): string {
  return statedTheorem(["def", "theorem"], ["P.f.spec_triple", "P.f.spec"]);
}

// pdd_spot: a states object with either text empty, either value not text, or either key another is no pair.
//@ ensures \result === true
export function spotStatesPairRejects(): boolean {
  return !isStatesPair(["theorem", "def"], ["string", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "string"], ["P.f.spec", ""]) &&
    !isStatesPair(["theorem", "def"], ["null", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "null"], ["P.f.spec", ""]) &&
    !isStatesPair(["theorem", "why"], ["string", "string"], ["P.f.spec", "x"]) && !isStatesPair(["why", "def"], ["string", "string"], ["x", "P.f.spec_triple"]);
}

// pdd_refute: empty_theorem_a_pair
//@ skip
//@ ensures \result === false
export function refuteStatesPairRejects(): boolean {
  return !isStatesPair(["theorem", "def"], ["string", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "string"], ["P.f.spec", ""]) &&
    !isStatesPair(["theorem", "def"], ["null", "string"], ["", "P.f.spec_triple"]) && !isStatesPair(["theorem", "def"], ["string", "null"], ["P.f.spec", ""]) &&
    !isStatesPair(["theorem", "why"], ["string", "string"], ["P.f.spec", "x"]) && !isStatesPair(["why", "def"], ["string", "string"], ["x", "P.f.spec_triple"]);
}

// pdd_spot: an object that isn't a pair names no theorem: the empty text.
//@ ensures \result === ""
export function spotStatedTheoremNoPair(): string {
  return statedTheorem(["theorem"], ["P.f.spec"]);
}

// pdd_refute: one_key_names_its_theorem
//@ skip
//@ ensures \result === "P.f.spec"
export function refuteStatedTheoremNoPair(): string {
  return statedTheorem(["theorem"], ["P.f.spec"]);
}

// pdd_spot: two keys with one text, or one key with two texts, name no theorem.
//@ ensures \result === true
export function spotStatedTheoremLengths(): boolean {
  return statedTheorem(["theorem", "def"], ["P.f.spec"]) === "" && statedTheorem(["theorem"], ["P.f.spec", "P.f.spec_triple"]) === "";
}

// pdd_refute: mismatched_lengths_name_a_theorem
//@ skip
//@ ensures \result === false
export function refuteStatedTheoremLengths(): boolean {
  return statedTheorem(["theorem", "def"], ["P.f.spec"]) === "" && statedTheorem(["theorem"], ["P.f.spec", "P.f.spec_triple"]) === "";
}

// pdd_spot: a line naming one module is a module line.
//@ ensures \result === "module"
export function spotLineModule(): string {
  return auditLineKind(["module"], ["string"], ["P"], [], [], [], false, false);
}

// pdd_refute: module_line_a_problem
//@ skip
//@ ensures \result === "problem"
export function refuteLineModule(): string {
  return auditLineKind(["module"], ["string"], ["P"], [], [], [], false, false);
}

// pdd_spot: the first closing count is the count.
//@ ensures \result === "count"
export function spotLineFirstCount(): string {
  return auditLineKind(["constants"], ["integer"], [""], [], [], [], false, false);
}

// pdd_refute: first_count_a_problem
//@ skip
//@ ensures \result === "problem"
export function refuteLineFirstCount(): string {
  return auditLineKind(["constants"], ["integer"], [""], [], [], [], false, false);
}

// pdd_spot: a states line for a theorem the reader holds no pair for is a states line.
//@ ensures \result === "states"
export function spotLineStates(): string {
  return auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, false);
}

// pdd_refute: new_states_a_problem
//@ skip
//@ ensures \result === "problem"
export function refuteLineStates(): string {
  return auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, false);
}

// pdd_spot: a line with the thirteen fields in the audit's shapes is a constant.
//@ ensures \result === "constant"
export function spotLineConstant(): string {
  return auditLineKind(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""], [], [], [], true, false);
}

// pdd_refute: whole_record_a_problem
//@ skip
//@ ensures \result === "problem"
export function refuteLineConstant(): string {
  return auditLineKind(
    ["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"],
    ["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"],
    ["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""], [], [], [], true, false);
}

// pdd_spot: a module that isn't text, or a count that isn't a whole number, is a problem.
//@ ensures \result === true
export function spotLineShapes(): boolean {
  return auditLineKind(["module"], ["integer"], [""], [], [], [], false, false) === "problem" && auditLineKind(["constants"], ["number"], [""], [], [], [], false, false) === "problem";
}

// pdd_refute: fraction_read_as_count
//@ skip
//@ ensures \result === false
export function refuteLineShapes(): boolean {
  return auditLineKind(["module"], ["integer"], [""], [], [], [], false, false) === "problem" && auditLineKind(["constants"], ["number"], [""], [], [], [], false, false) === "problem";
}

// pdd_spot: a second closing count is a problem.
//@ ensures \result === "problem"
export function spotLineSecondCount(): string {
  return auditLineKind(["constants"], ["integer"], [""], [], [], [], true, false);
}

// pdd_refute: second_count_read
//@ skip
//@ ensures \result === "count"
export function refuteLineSecondCount(): string {
  return auditLineKind(["constants"], ["integer"], [""], [], [], [], true, false);
}

// pdd_spot: a states line for a theorem the reader already holds a pair for is a problem.
//@ ensures \result === "problem"
export function spotLineStatedTwice(): string {
  return auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, true);
}

// pdd_refute: stated_twice_read
//@ skip
//@ ensures \result === "states"
export function refuteLineStatedTwice(): string {
  return auditLineKind(["states"], ["object"], [""], ["theorem", "def"], ["string", "string"], ["P.f.spec", "P.f.spec_triple"], true, true);
}

test("spotStandardPropext", () => assert.equal(spotStandardPropext(), true));
test("spotNativeReduceBool", () => assert.equal(spotNativeReduceBool(), true));
test("spotAllowedExtern", () => assert.equal(spotAllowedExtern(), true));
test("spotAllowedSorry", () => assert.equal(spotAllowedSorry(), false));
test("spotAllowedNative", () => assert.equal(spotAllowedNative(), false));
test("spotGateStandard", () => assert.equal(spotGateStandard(), true));
test("spotGateNative", () => assert.equal(spotGateNative(), false));
test("spotGateExternAxiom", () => assert.equal(spotGateExternAxiom(), true));
test("spotGateOtherAxiom", () => assert.equal(spotGateOtherAxiom(), false));
test("spotGateExtern", () => assert.equal(spotGateExtern(), false));
test("spotGateImplementedBy", () => assert.equal(spotGateImplementedBy(), false));
test("spotUnmarkedStandard", () => assert.equal(spotUnmarkedStandard(), true));
test("spotUnmarkedOpaque", () => assert.equal(spotUnmarkedOpaque(), false));
test("spotUnmarkedExternAxiom", () => assert.equal(spotUnmarkedExternAxiom(), false));
test("spotFieldKind", () => assert.equal(spotFieldKind(), true));
test("spotRecordWhole", () => assert.equal(spotRecordWhole(), true));
test("spotRecordMissingAxioms", () => assert.equal(spotRecordMissingAxioms(), false));
test("spotRecordAxiomsNotStrings", () => assert.equal(spotRecordAxiomsNotStrings(), false));
test("spotStatesPairOrder", () => assert.equal(spotStatesPairOrder(), true));
test("spotStatedTheoremNoPair", () => assert.equal(spotStatedTheoremNoPair(), ""));
test("spotLineModule", () => assert.equal(spotLineModule(), "module"));
test("spotLineSecondCount", () => assert.equal(spotLineSecondCount(), "problem"));
test("spotLineStatedTwice", () => assert.equal(spotLineStatedTwice(), "problem"));
test("refuteStandardPropext is true in node", () => assert.equal(refuteStandardPropext(), true));
test("refuteNativeReduceBool is true in node", () => assert.equal(refuteNativeReduceBool(), true));
test("refuteAllowedExtern is true in node", () => assert.equal(refuteAllowedExtern(), true));
test("refuteAllowedSorry is false in node", () => assert.equal(refuteAllowedSorry(), false));
test("refuteAllowedNative is false in node", () => assert.equal(refuteAllowedNative(), false));
test("refuteGateStandard is true in node", () => assert.equal(refuteGateStandard(), true));
test("refuteGateNative is false in node", () => assert.equal(refuteGateNative(), false));
test("refuteGateExternAxiom is true in node", () => assert.equal(refuteGateExternAxiom(), true));
test("refuteGateOtherAxiom is false in node", () => assert.equal(refuteGateOtherAxiom(), false));
test("refuteGateExtern is false in node", () => assert.equal(refuteGateExtern(), false));
test("refuteGateImplementedBy is false in node", () => assert.equal(refuteGateImplementedBy(), false));
test("refuteUnmarkedStandard is true in node", () => assert.equal(refuteUnmarkedStandard(), true));
test("refuteUnmarkedOpaque is false in node", () => assert.equal(refuteUnmarkedOpaque(), false));
test("refuteUnmarkedExternAxiom is false in node", () => assert.equal(refuteUnmarkedExternAxiom(), false));
test("refuteFieldKind is false in node", () => assert.equal(refuteFieldKind(), false));
test("refuteRecordWhole is true in node", () => assert.equal(refuteRecordWhole(), true));
test("refuteRecordMissingAxioms is false in node", () => assert.equal(refuteRecordMissingAxioms(), false));
test("refuteRecordAxiomsNotStrings is false in node", () => assert.equal(refuteRecordAxiomsNotStrings(), false));
test("refuteStatesPairOrder is P.f.spec in node", () => assert.equal(refuteStatesPairOrder(), "P.f.spec"));
test("refuteLineModule is module in node", () => assert.equal(refuteLineModule(), "module"));
test("refuteLineSecondCount is problem in node", () => assert.equal(refuteLineSecondCount(), "problem"));
test("refuteLineStatedTwice is problem in node", () => assert.equal(refuteLineStatedTwice(), "problem"));
test("refuteStatedTheoremNoPair is empty in node", () => assert.equal(refuteStatedTheoremNoPair(), ""));
test("spotStandardAll", () => assert.equal(spotStandardAll(), true));
test("spotNativeAll", () => assert.equal(spotNativeAll(), true));
test("spotUnmarkedMarks", () => assert.equal(spotUnmarkedMarks(), true));
test("spotAuditKinds", () => assert.equal(spotAuditKinds(), true));
test("spotFieldShapes", () => assert.equal(spotFieldShapes(), true));
test("spotStatesPairRejects", () => assert.equal(spotStatesPairRejects(), true));
test("spotLineFirstCount", () => assert.equal(spotLineFirstCount(), "count"));
test("spotLineStates", () => assert.equal(spotLineStates(), "states"));
test("spotLineConstant", () => assert.equal(spotLineConstant(), "constant"));
test("refuteStandardAll is true in node", () => assert.equal(refuteStandardAll(), true));
test("refuteNativeAll is true in node", () => assert.equal(refuteNativeAll(), true));
test("refuteUnmarkedMarks is true in node", () => assert.equal(refuteUnmarkedMarks(), true));
test("refuteAuditKinds is true in node", () => assert.equal(refuteAuditKinds(), true));
test("refuteFieldShapes is true in node", () => assert.equal(refuteFieldShapes(), true));
test("refuteStatesPairRejects is true in node", () => assert.equal(refuteStatesPairRejects(), true));
test("refuteLineFirstCount is count in node", () => assert.equal(refuteLineFirstCount(), "count"));
test("refuteLineStates is states in node", () => assert.equal(refuteLineStates(), "states"));
test("refuteLineConstant is constant in node", () => assert.equal(refuteLineConstant(), "constant"));
test("spotRecordEachField", () => assert.equal(spotRecordEachField(), true));
test("spotStatedTheoremLengths", () => assert.equal(spotStatedTheoremLengths(), true));
test("spotLineShapes", () => assert.equal(spotLineShapes(), true));
test("refuteRecordEachField is false in node", () => assert.equal(refuteRecordEachField(), false));
test("refuteStatedTheoremLengths is true in node", () => assert.equal(refuteStatedTheoremLengths(), true));
test("refuteLineShapes is true in node", () => assert.equal(refuteLineShapes(), true));
