import «backend-rules.def»
import «backend-rules.spec»

set_option velvet.semantics.termination "total"

open VerusBackendRules

prove_correct isRustName by
  velvet_vcgen [isRustName] with finish

prove_correct isSkippedName by
  velvet_vcgen [isSkippedName] with finish

prove_correct rustFrom by
  velvet_vcgen [rustFrom] with finish

prove_correct channelOf by
  velvet_vcgen [channelOf] with finish [Pure.channelOf]

prove_correct rustFiles by
  velvet_vcgen [rustFiles] with expose_names
  all_goals first
    | omega
    | exact h_loop
    | exact invariant_2
    | simp only [show ({ toList := [] } : Array String) = #[] from rfl, Array.empty_append]
    | (rw [rustFrom_end files k (by omega), Array.append_empty] at invariant_2; exact invariant_2)
    | (subst ensures_1
       rw [Array.push_eq_append, Array.append_assoc, ← rustFrom_keep files k h_loop if_cond]; exact invariant_2)
    | (subst ensures_1
       have hf : Pure.isRustName files[k]! = false := by simpa using if_cond
       rw [← rustFrom_skip files k h_loop hf]; exact invariant_2)

prove_correct entryStep by
  velvet_vcgen [entryStep] with finish [Pure.entryStep]

prove_correct linkStep by
  velvet_vcgen [linkStep] with finish [Pure.linkStep]

prove_correct stepVerdict by
  velvet_vcgen [stepVerdict] with finish [Pure.stepVerdict]

prove_correct trustLine by
  velvet_vcgen [trustLine] with expose_names
  all_goals (cases hasFiles <;> intro h <;> simp at h; unfold Pure.trustLine; simp only [ite_true, Bool.false_eq_true, ite_false, String.reduceAppend])

prove_correct spotPinnedChannel by
  velvet_vcgen [spotPinnedChannel] with expose_names
  all_goals
    have h : JSString.indexOf "1.100.0-x86_64-unknown-linux-gnu" "-" = 7 := by rfl
    rw [h] at ensures_2
    rw [ensures_2 (by omega)]
    rfl

prove_correct spotChannelWithoutDash by
  velvet_vcgen [spotChannelWithoutDash] with expose_names
  all_goals
    have h : JSString.indexOf "nightly" "-" = -1 := by rfl
    rw [h] at ensures_1
    exact ensures_1 (by omega)

prove_correct spotRustFilesInOrder by
  velvet_vcgen [spotRustFilesInOrder] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.rustFrom])

prove_correct spotNoRustFiles by
  velvet_vcgen [spotNoRustFiles] with expose_names
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.rustFrom])

prove_correct spotSkipped by
  velvet_vcgen [spotSkipped] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotWalkedAndRead by
  velvet_vcgen [spotWalkedAndRead] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotLinksStatted by
  velvet_vcgen [spotLinksStatted] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotLinkSteps by
  velvet_vcgen [spotLinkSteps] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotOtherEntries by
  velvet_vcgen [spotOtherEntries] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotUnreadableFails by
  velvet_vcgen [spotUnreadableFails] with expose_names
  all_goals (simp (config := { decide := true }) at *; simp_all)

prove_correct spotNoRefutedTestPasses by
  velvet_vcgen [spotNoRefutedTestPasses] with expose_names
  all_goals (simp (config := { decide := true }) at *; simp_all)

prove_correct spotNoPackageUnjudged by
  velvet_vcgen [spotNoPackageUnjudged] with expose_names
  all_goals (simp (config := { decide := true }) at *; simp_all)

prove_correct spotOutcomes by
  velvet_vcgen [spotOutcomes] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotTrustLines by
  velvet_vcgen [spotTrustLines] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)
