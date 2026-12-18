import «update-rules.def»

set_option velvet.semantics.termination "total"

prove_correct compareRelease by
  velvet_vcgen [compareRelease] with finish [Pure.compareRelease]

prove_correct isSourceCheckout by
  velvet_vcgen [isSourceCheckout] with finish [Pure.isSourceCheckout]

prove_correct updateAction by
  velvet_vcgen [updateAction] with finish [Pure.updateAction]

prove_correct noticeDecision by
  velvet_vcgen [noticeDecision] with finish [Pure.noticeDecision]

namespace UpdateRules

theorem reverseOrder (a b : Release) : Pure.compareRelease a b = -Pure.compareRelease b a := by
  rcases a with ⟨_, _, _, aStable⟩
  rcases b with ⟨_, _, _, bStable⟩
  simp only [Pure.compareRelease]
  split_ifs <;> first | omega | (cases aStable <;> cases bStable <;> simp_all)

theorem installOnlyNewer (latest installed : Release)
    (install : Pure.updateAction latest.stable (Pure.compareRelease latest installed) = "install") :
    latest.stable = true ∧ Pure.compareRelease installed latest = -1 := by
  rw [reverseOrder installed latest]
  grind [Pure.updateAction]

theorem noRepeatWithinDay (installed : String) (disabled stable : Bool) (order claimed now : Int)
    (valid : 0 ≤ claimed) (recent : now < claimed + 86400000) :
    Pure.noticeDecision installed disabled stable order true claimed claimed now = ⟨false, false⟩ := by
  simp [Pure.noticeDecision, show ¬claimed < 0 by omega, show ¬now - claimed ≥ 86400000 by omega]

end UpdateRules
