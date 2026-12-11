import «launch-args-rules.def»

set_option velvet.semantics.termination "total"

prove_correct scriptViaVariable by
  velvet_vcgen [scriptViaVariable] with finish [Pure.scriptViaVariable]

prove_correct argsAfterScript by
  velvet_vcgen [argsAfterScript] with (expose_names; try finish)

prove_correct spotScriptViaVariable by
  velvet_vcgen [spotScriptViaVariable] with finish [Pure.spotScriptViaVariable, Pure.scriptViaVariable]

prove_correct spotKeptOffWindows by
  velvet_vcgen [spotKeptOffWindows] with finish [Pure.spotKeptOffWindows, Pure.scriptViaVariable]

prove_correct spotKeptForAnotherProgram by
  velvet_vcgen [spotKeptForAnotherProgram] with finish [Pure.spotKeptForAnotherProgram, Pure.scriptViaVariable]

prove_correct spotKeptWithoutScript by
  velvet_vcgen [spotKeptWithoutScript] with finish [Pure.spotKeptWithoutScript, Pure.scriptViaVariable]

prove_correct spotPathStaysParameter by
  velvet_vcgen [spotPathStaysParameter] with (expose_names; try finish)
  -- The path is the third argument handed in, which argsAfterScript keeps at its place.
  all_goals
    have hs : 2 < a.size := by simp [ensures_1]
    simp only [hs, ↓reduceIte]
    rw [ensures_4 2 (by decide) (by simp)]
    rfl

prove_correct spotOwnScriptOnly by
  velvet_vcgen [spotOwnScriptOnly] with (expose_names; try finish)
  -- argsAfterScript puts scriptFromVariable second, and that is the text the contract names.
  all_goals
    have hs : 1 < a.size := by simp [ensures_1]
    simp only [hs, ↓reduceIte]
    rw [ensures_3]
    rfl
