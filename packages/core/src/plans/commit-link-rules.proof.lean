import «commit-link-rules.def»
import «commit-link-rules.spec»

set_option velvet.semantics.termination "total"

open CommitLinkRules

prove_correct inClass by
  velvet_vcgen [inClass] with finish

prove_correct asciiLower by
  velvet_vcgen [asciiLower] with finish

prove_correct sameIgnoringCase by
  velvet_vcgen [sameIgnoringCase] with finish

prove_correct runEndFrom by
  velvet_vcgen [runEndFrom] with finish

prove_correct runEnd by
  velvet_vcgen [runEnd] with (expose_names; try finish)
  all_goals first
    | (have hs : ¬ (i < s.length ∧ Pure.inClass (JSString.slice s i (i + 1)) kind = true) := by
         rw [← invariant_2]; exact h_done_with
       rw [invariant_3, runEndFrom_stop s i kind hs])
    | (have hg : i < s.length ∧ Pure.inClass (JSString.slice s i (i + 1)) kind = true := by
         rw [← invariant_2]; exact h_loop
       rw [invariant_3, runEndFrom_step s i kind hg.1 hg.2])

prove_correct isCommitName by
  velvet_vcgen [isCommitName] with finish

prove_correct startsWithScheme by
  velvet_vcgen [startsWithScheme] with finish

prove_correct hasScheme by
  velvet_vcgen [hasScheme] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.startsWithScheme])

prove_correct urlStartEnd by
  velvet_vcgen [urlStartEnd] with finish

prove_correct refKindEnd by
  velvet_vcgen [refKindEnd] with finish

prove_correct refFrom by
  velvet_vcgen [refFrom] with finish

prove_correct refAt by
  velvet_vcgen [refAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.refFrom])

prove_correct refAfterSlash by
  velvet_vcgen [refAfterSlash] with finish

prove_correct linkRef by
  velvet_vcgen [linkRef] with finish

prove_correct codeRef by
  velvet_vcgen [codeRef] with (expose_names; try finish)
  all_goals first
    | (intro _
       subst_vars
       rw [Pure.linkRef]
       try dsimp only
       split
       · rename_i h
         exfalso
         simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond
         apply if_cond
         rcases h with h | h | h
         · exact Or.inl (Or.inl h)
         · exact Or.inl (Or.inr h)
         · exact Or.inr h
       · rfl)
    | (have hf : found = "" := by simpa using if_cond_2
       have hs : ¬ (q < s.length ∧ Pure.inClass (JSString.slice s q (q + 1)) 4 = false) := by
         intro h; apply h_done_with; rw [invariant_2]; exact ⟨hf, h.1, by simp [h.2]⟩
       rw [← invariant_3 hf, refAfterSlash_stop s q _ hs]
       assumption)
    | (intro hr
       have hg : found = "" ∧ q < s.length ∧ ¬Pure.inClass (JSString.slice s q (q + 1)) 4 = true := by
         rw [← invariant_2]; exact h_loop
       rw [ensures_1_3] at hr ⊢
       rw [← invariant_3 hg.1, refAfterSlash_found s q _ hg.2.1 (by simpa using hg.2.2) if_cond_2 hr])
    | (intro hr
       have hg : found = "" ∧ q < s.length ∧ ¬Pure.inClass (JSString.slice s q (q + 1)) 4 = true := by
         rw [← invariant_2]; exact h_loop
       rw [ensures_1_3] at hr
       rw [← invariant_3 hg.1, refAfterSlash_skip s q _ hg.2.1 (by simpa using hg.2.2) (fun h => h.2 hr)])
    | (intro hf
       have hg : found = "" ∧ q < s.length ∧ ¬Pure.inClass (JSString.slice s q (q + 1)) 4 = true := by
         rw [← invariant_2]; exact h_loop
       rw [← invariant_3 hf, refAfterSlash_skip s q _ hg.2.1 (by simpa using hg.2.2) (fun h => if_cond_2 h.1)])
    | (subst_vars
       rw [Pure.linkRef]
       try dsimp only
       split
       · rfl
       · rename_i hn
         exfalso
         apply hn
         simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond
         rcases if_cond with (h | h) | h
         · exact Or.inl h
         · exact Or.inr (Or.inl h)
         · exact Or.inr (Or.inr h))

prove_correct azureGitLink by
  velvet_vcgen [azureGitLink] with finish

prove_correct linkPinsCommit by
  velvet_vcgen [linkPinsCommit] with finish

prove_correct isWord by
  velvet_vcgen [isWord] with finish

prove_correct treeWord by
  velvet_vcgen [treeWord] with finish

prove_correct dashFrom by
  velvet_vcgen [dashFrom] with finish

prove_correct commitPart by
  velvet_vcgen [commitPart] with (expose_names; try finish)
  all_goals first
    | (have hg : g < parts.size ∧ parts[g]! ≠ "-" := by rw [← invariant_2]; exact h_loop
       rw [invariant_1, dashFrom_step parts g hg.1 hg.2])
    | (have hs : ¬ (g < parts.size ∧ parts[g]! ≠ "-") := by rw [← invariant_2]; exact h_done_with
       have hd : Pure.dashFrom parts 0 = g := by rw [invariant_1, dashFrom_stop parts g hs]
       rw [hd]
       clear hd invariant_1 invariant_2
       subst_vars
       intros
       simp_all)

prove_correct spotPermalink by
  velvet_vcgen [spotPermalink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotBranchLink by
  velvet_vcgen [spotBranchLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotRelativePath by
  velvet_vcgen [spotRelativePath] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotProtocolRelative by
  velvet_vcgen [spotProtocolRelative] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, JSString.slice])

prove_correct spotNoCodeLinks by
  velvet_vcgen [spotNoCodeLinks] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotPageLink by
  velvet_vcgen [spotPageLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotGitLabPermalink by
  velvet_vcgen [spotGitLabPermalink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotLaterRef by
  velvet_vcgen [spotLaterRef] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotShortHex by
  velvet_vcgen [spotShortHex] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotAzureCommit by
  velvet_vcgen [spotAzureCommit] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotAzureBranch by
  velvet_vcgen [spotAzureBranch] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotAzureNoVersion by
  velvet_vcgen [spotAzureNoVersion] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotGitHubRefPart by
  velvet_vcgen [spotGitHubRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])

prove_correct spotGitHubTreeRoot by
  velvet_vcgen [spotGitHubTreeRoot] with finish

prove_correct spotBitbucketRefPart by
  velvet_vcgen [spotBitbucketRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])

prove_correct spotGitLabRefPart by
  velvet_vcgen [spotGitLabRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])

prove_correct spotOtherHostRefPart by
  velvet_vcgen [spotOtherHostRefPart] with finish

prove_correct spotLongBranchLink by
  velvet_vcgen [spotLongBranchLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotLongHex by
  velvet_vcgen [spotLongHex] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotAzureGcBranch by
  velvet_vcgen [spotAzureGcBranch] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotEarlyDashRefPart by
  velvet_vcgen [spotEarlyDashRefPart] with finish

prove_correct spotBitbucketBlobRefPart by
  velvet_vcgen [spotBitbucketBlobRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])

prove_correct spotAzureGbHex by
  velvet_vcgen [spotAzureGbHex] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotAzureLowerGc by
  velvet_vcgen [spotAzureLowerGc] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotNotAzureHost by
  velvet_vcgen [spotNotAzureHost] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotAzureNoGit by
  velvet_vcgen [spotAzureNoGit] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotTreeBranchLink by
  velvet_vcgen [spotTreeBranchLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotRawPermalink by
  velvet_vcgen [spotRawPermalink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotSrcBranchLink by
  velvet_vcgen [spotSrcBranchLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, Pure.azureGitLink, JSString.slice])

prove_correct spotGitLabBranchLink by
  velvet_vcgen [spotGitLabBranchLink] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotFullCommit by
  velvet_vcgen [spotFullCommit] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.linkRef, Pure.urlStartEnd, Pure.runEndFrom, Pure.refAfterSlash, Pure.refFrom, Pure.refKindEnd, Pure.sameIgnoringCase, Pure.isCommitName, Pure.startsWithScheme, JSString.slice])

prove_correct spotGitHubRawRefPart by
  velvet_vcgen [spotGitHubRawRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])

prove_correct spotGitHubTreeRefPart by
  velvet_vcgen [spotGitHubTreeRefPart] with (expose_names; try finish)
  all_goals (simp_all (config := { decide := true }) [Pure.sameIgnoringCase, Pure.isWord, Pure.treeWord, Pure.dashFrom])
