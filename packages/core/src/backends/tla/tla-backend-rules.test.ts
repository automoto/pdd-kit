import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotConfigBeside,
  spotConfigLast,
  spotConfigValue,
  spotFirstConfig,
  spotFoldersInOrder,
  spotFoldersOfUnitFiles,
  spotModelAfterOut,
  spotNoModel,
  spotNoSpec,
  spotOptionsKept,
  spotOtherPathKept,
  spotOwnFolders,
  spotSpecAfterConfig,
  spotSpecRepeated,
} from "./tla-backend-rules.ts";
import type { OptionValue } from "./tla-backend-rules.ts";

// The spot functions sit in tla-backend-rules.ts, beside the pure functions their rules' contracts name. Each runs here,
// and each refuted spot below claims a wrong answer from a spot function's proved contract, and must not prove.

test("spotFoldersOfUnitFiles", () => assert.deepEqual(spotFoldersOfUnitFiles(), ["models/tla/Handshake", "verified/tla/Old"]));
test("spotFoldersInOrder", () => assert.deepEqual(spotFoldersInOrder(), ["verified/tla/Old", "models/tla/B", "models/tla/A"]));
test("spotOwnFolders", () => assert.deepEqual(spotOwnFolders(), ["models/tla/Unit", "verified/tla/Unit"]));
test("spotConfigValue", () => assert.deepEqual(spotConfigValue(), { given: true, value: "MC.cfg" }));
test("spotFirstConfig", () => assert.deepEqual(spotFirstConfig(), { given: true, value: "a.cfg" }));
test("spotConfigLast", () => assert.deepEqual(spotConfigLast(), { given: false, value: "" }));
test("spotSpecAfterConfig", () => assert.equal(spotSpecAfterConfig(), 2));
test("spotNoSpec", () => assert.equal(spotNoSpec(), -1));
test("spotOptionsKept", () => assert.deepEqual(spotOptionsKept(), ["-workers", "4", "-deadlock"]));
test("spotSpecRepeated", () => assert.deepEqual(spotSpecRepeated(), ["-deadlock"]));
test("spotConfigBeside", () => assert.equal(spotConfigBeside(), "/w/models/tla/A/MCA.cfg"));
test("spotOtherPathKept", () => assert.equal(spotOtherPathKept(), "/w/MCA.tla.bak"));
test("spotModelAfterOut", () => assert.equal(spotModelAfterOut(), 2));
test("spotNoModel", () => assert.equal(spotNoModel(), -1));

// pdd_refute: a_file_taken_for_a_folder
//@ skip
//@ ensures "models/tla/Handshake/MCHandshake.cfg" in \result
export function refuteFileTakenForAFolder(): string[] {
  return spotFoldersOfUnitFiles();
}

// pdd_refute: legacy_folder_left_out
//@ skip
//@ ensures !("verified/tla/Old" in \result)
export function refuteLegacyFolderLeftOut(): string[] {
  return spotFoldersOfUnitFiles();
}

// pdd_refute: folders_reordered
//@ skip
//@ ensures \result[0] === "models/tla/B"
export function refuteFoldersReordered(): string[] {
  return spotFoldersInOrder();
}

// pdd_refute: repeated_folder_kept_twice
//@ skip
//@ ensures \result.length === 4
export function refuteRepeatedFolderKeptTwice(): string[] {
  return spotFoldersInOrder();
}

// pdd_refute: own_folders_dropped
//@ skip
//@ ensures \result.length === 0
export function refuteOwnFoldersDropped(): string[] {
  return spotOwnFolders();
}

// pdd_refute: config_value_is_the_option
//@ skip
//@ ensures \result.value === "--config"
export function refuteConfigValueIsTheOption(): OptionValue {
  return spotConfigValue();
}

// pdd_refute: last_config_wins
//@ skip
//@ ensures \result.value === "b.cfg"
export function refuteLastConfigWins(): OptionValue {
  return spotFirstConfig();
}

// pdd_refute: trailing_config_given
//@ skip
//@ ensures \result.given
export function refuteTrailingConfigGiven(): OptionValue {
  return spotConfigLast();
}

// pdd_refute: config_value_taken_for_the_spec
//@ skip
//@ ensures \result === 1
export function refuteConfigValueTakenForTheSpec(): number {
  return spotSpecAfterConfig();
}

// pdd_refute: tlax_taken_for_a_spec
//@ skip
//@ ensures \result === 2
export function refuteTlaxTakenForASpec(): number {
  return spotNoSpec();
}

// pdd_refute: config_handed_to_tlc
//@ skip
//@ ensures \result.length === 5
export function refuteConfigHandedToTlc(): string[] {
  return spotOptionsKept();
}

// pdd_refute: options_reordered
//@ skip
//@ ensures \result[0] === "4"
export function refuteOptionsReordered(): string[] {
  return spotOptionsKept();
}

// pdd_refute: repeated_spec_handed_to_tlc
//@ skip
//@ ensures \result.length === 2
export function refuteRepeatedSpecHandedToTlc(): string[] {
  return spotSpecRepeated();
}

// pdd_refute: config_keeps_tla
//@ skip
//@ ensures \result === "/w/models/tla/A/MCA.tla"
export function refuteConfigKeepsTla(): string {
  return spotConfigBeside();
}

// pdd_refute: inner_tla_replaced
//@ skip
//@ ensures \result === "/w/MCA.cfg.bak"
export function refuteInnerTlaReplaced(): string {
  return spotOtherPathKept();
}

// pdd_refute: out_value_taken_for_the_model
//@ skip
//@ ensures \result === 1
export function refuteOutValueTakenForTheModel(): number {
  return spotModelAfterOut();
}

// pdd_refute: option_taken_for_the_model
//@ skip
//@ ensures \result === 0
export function refuteOptionTakenForTheModel(): number {
  return spotNoModel();
}
