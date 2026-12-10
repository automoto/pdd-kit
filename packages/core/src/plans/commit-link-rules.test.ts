import { test } from "node:test";
import assert from "node:assert/strict";

import {
  spotAzureBranch,
  spotAzureCommit,
  spotAzureGbHex,
  spotAzureGcBranch,
  spotAzureLowerGc,
  spotAzureNoGit,
  spotAzureNoVersion,
  spotBitbucketBlobRefPart,
  spotBitbucketRefPart,
  spotBranchLink,
  spotEarlyDashRefPart,
  spotFullCommit,
  spotGitHubRawRefPart,
  spotGitHubRefPart,
  spotGitHubTreeRefPart,
  spotGitHubTreeRoot,
  spotGitLabBranchLink,
  spotGitLabPermalink,
  spotGitLabRefPart,
  spotLaterRef,
  spotLongBranchLink,
  spotLongHex,
  spotNoCodeLinks,
  spotNotAzureHost,
  spotOtherHostRefPart,
  spotPageLink,
  spotPermalink,
  spotProtocolRelative,
  spotRawPermalink,
  spotRelativePath,
  spotShortHex,
  spotSrcBranchLink,
  spotTreeBranchLink,
} from "./commit-link-rules.ts";

// The spot functions sit in commit-link-rules.ts, beside the readers their contracts name. Each refuted spot below
// claims a wrong answer from a spot function's proved contract, and must not prove.

// pdd_refute: branch_link_pins_a_commit
//@ skip
//@ ensures \result === true
export function refuteBranchLinkPinned(): boolean {
  return spotBranchLink();
}

// pdd_refute: relative_path_pins_a_commit
//@ skip
//@ ensures \result === true
export function refuteRelativePathPinned(): boolean {
  return spotRelativePath();
}

// pdd_refute: two_slashes_read_as_root_path
//@ skip
//@ ensures \result === true
export function refuteProtocolRelativePinned(): boolean {
  return spotProtocolRelative();
}

// pdd_refute: first_ref_wins
//@ skip
//@ ensures \result === true
export function refuteLaterRefPinned(): boolean {
  return spotLaterRef();
}

// pdd_refute: six_hex_digits_name_a_commit
//@ skip
//@ ensures \result === true
export function refuteShortHexPinned(): boolean {
  return spotShortHex();
}

// pdd_refute: azure_branch_pins_a_commit
//@ skip
//@ ensures \result === true
export function refuteAzureBranchPinned(): boolean {
  return spotAzureBranch();
}

// pdd_refute: tree_root_has_a_ref_part
//@ skip
//@ ensures \result === 4
export function refuteGitHubTreeRootRefPart(): number {
  return spotGitHubTreeRoot();
}

// pdd_refute: gitlab_ref_part_is_the_word
//@ skip
//@ ensures \result === 4
export function refuteGitLabRefPartWord(): number {
  return spotGitLabRefPart();
}

test("spotPermalink", () => assert.equal(spotPermalink(), true));
test("spotBranchLink", () => assert.equal(spotBranchLink(), false));
test("spotRelativePath", () => assert.equal(spotRelativePath(), false));
test("spotProtocolRelative", () => assert.equal(spotProtocolRelative(), false));
test("spotNoCodeLinks", () => assert.equal(spotNoCodeLinks(), true));
test("spotPageLink", () => assert.equal(spotPageLink(), true));
test("spotGitLabPermalink", () => assert.equal(spotGitLabPermalink(), true));
test("spotLaterRef", () => assert.equal(spotLaterRef(), false));
test("spotShortHex", () => assert.equal(spotShortHex(), false));
test("spotAzureCommit", () => assert.equal(spotAzureCommit(), true));
test("spotAzureBranch", () => assert.equal(spotAzureBranch(), false));
test("spotAzureNoVersion", () => assert.equal(spotAzureNoVersion(), false));
test("spotGitHubRefPart", () => assert.equal(spotGitHubRefPart(), 4));
test("spotGitHubTreeRoot", () => assert.equal(spotGitHubTreeRoot(), -1));
test("spotBitbucketRefPart", () => assert.equal(spotBitbucketRefPart(), 4));
test("spotGitLabRefPart", () => assert.equal(spotGitLabRefPart(), 5));
test("spotOtherHostRefPart", () => assert.equal(spotOtherHostRefPart(), -1));
test("spotLongBranchLink", () => assert.equal(spotLongBranchLink(), false));
test("spotLongHex", () => assert.equal(spotLongHex(), false));
test("spotAzureGcBranch", () => assert.equal(spotAzureGcBranch(), false));
test("spotEarlyDashRefPart", () => assert.equal(spotEarlyDashRefPart(), -1));
test("spotBitbucketBlobRefPart", () => assert.equal(spotBitbucketBlobRefPart(), -1));
test("spotAzureGbHex", () => assert.equal(spotAzureGbHex(), false));
test("spotAzureLowerGc", () => assert.equal(spotAzureLowerGc(), true));
test("spotNotAzureHost", () => assert.equal(spotNotAzureHost(), true));
test("spotAzureNoGit", () => assert.equal(spotAzureNoGit(), true));
test("spotTreeBranchLink", () => assert.equal(spotTreeBranchLink(), false));
test("spotRawPermalink", () => assert.equal(spotRawPermalink(), true));
test("spotSrcBranchLink", () => assert.equal(spotSrcBranchLink(), false));
test("spotGitLabBranchLink", () => assert.equal(spotGitLabBranchLink(), false));
test("spotFullCommit", () => assert.equal(spotFullCommit(), true));
test("spotGitHubRawRefPart", () => assert.equal(spotGitHubRawRefPart(), 4));
test("spotGitHubTreeRefPart", () => assert.equal(spotGitHubTreeRefPart(), 4));
