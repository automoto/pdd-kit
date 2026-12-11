import «prove-correct-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isSpace by
  velvet_vcgen [isSpace] with finish

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with finish [Pure.isNameChar]

prove_correct nameAt by
  velvet_vcgen [nameAt] with finish

prove_correct spacedNameFrom by
  velvet_vcgen [spacedNameFrom] with finish

prove_correct proveCorrectFrom by
  velvet_vcgen [proveCorrectFrom] with finish

/-! hasProveCorrect's loops: one step of each reader, and where each stops. -/

theorem sp_step (t n : String) (s : Nat) (h : s < t.length) (hs : Pure.isSpace (JSString.slice t (↑s) (↑s + 1)) = true) :
    Pure.spacedNameFrom t s n = true ↔ (Pure.nameAt t (s + 1) n = true ∨ Pure.spacedNameFrom t (s + 1) n = true) := by
  rw [Pure.spacedNameFrom]; simp [show ¬ (s ≥ t.length) by omega, hs]

theorem sp_stop (t n : String) (s : Nat) (h : ¬(s < t.length ∧ Pure.isSpace (JSString.slice t (↑s) (↑s + 1)) = true)) :
    Pure.spacedNameFrom t s n = false := by
  rw [Pure.spacedNameFrom]
  by_cases hl : s < t.length
  · have hs : ¬ Pure.isSpace (JSString.slice t (↑s) (↑s + 1)) = true := fun hs => h ⟨hl, hs⟩
    simp [show ¬ (s ≥ t.length) by omega, hs]
  · simp [show s ≥ t.length by omega]

theorem pc_step (t n : String) (a : Nat) (h : a < t.length) :
    Pure.proveCorrectFrom t a n = true ↔
      ((JSString.slice t (↑a) (↑a + 13) = "prove_correct" ∧ Pure.spacedNameFrom t (a + 13) n = true) ∨ Pure.proveCorrectFrom t (a + 1) n = true) := by
  rw [Pure.proveCorrectFrom]; simp [show ¬ (a ≥ t.length) by omega]

theorem pc_stop (t n : String) (a : Nat) (h : ¬ a < t.length) : Pure.proveCorrectFrom t a n = false := by
  rw [Pure.proveCorrectFrom]; simp [show a ≥ t.length by omega]

set_option maxHeartbeats 2000000 in
prove_correct hasProveCorrect by
  velvet_vcgen [hasProveCorrect, nameAt] with (expose_names; try finish)
  all_goals first
    -- The loop is done: what it found is the reader's answer.
    | (by_cases hf : found = true
       · rw [hf]; exact (invariant_2 hf).symm
       · have hl : ¬ «at» < proof.length := by simp_all
         have h0 := pc_stop proof name «at» hl
         rw [invariant_3 hf] at h0
         simp_all)
    -- A name found after the spaces: the folder before it reads it too.
    | (intro hn
       have hsp : spaced = true := by simp_all
       have hnf : found = false := by simp_all
       obtain ⟨hlt, hs⟩ := invariant_5.mp hsp
       rw [← invariant_7 (by simp [hnf])]
       exact (sp_step proof name space hlt hs).mpr (Or.inl hn))
    -- No name after this space: the reader goes on past it.
    | (intro hn
       have hsp : spaced = true := by simp_all
       have hnf : found = false := by simp_all
       obtain ⟨hlt, hs⟩ := invariant_5.mp hsp
       rw [← invariant_7 (by simp [hnf])]
       apply Bool.eq_iff_iff.mpr
       rw [sp_step proof name space hlt hs]
       simp [hn])
    -- prove_correct, spaces and the name: the reader from here, so from the start, says so.
    | (intro hf
       have hf1 : found_1 = false := by simp_all
       have hl : «at» < proof.length := by simp_all
       rw [← invariant_3 (by simp [hf1])]
       exact (pc_step proof name «at» hl).mpr (Or.inl ⟨if_cond, invariant_6 hf⟩))
    -- prove_correct here without the name after its spaces: the reader goes on past it.
    | (intro hf
       have hf1 : found_1 = false := by simp_all
       have hl : «at» < proof.length := by simp_all
       rw [← invariant_3 (by simp [hf1])]
       have hns : ¬(space < proof.length ∧ Pure.isSpace (JSString.slice proof (↑space) (↑space + 1)) = true) := by
         intro h; have := invariant_5.mpr h; simp_all
       have h0 : Pure.spacedNameFrom proof («at» + 13) name = false := by
         rw [← invariant_7 hf]; exact sp_stop _ _ _ hns
       apply Bool.eq_iff_iff.mpr
       rw [pc_step proof name «at» hl]
       simp [h0])
    -- No prove_correct here: the reader goes on past it.
    | (intro hf
       have hl : «at» < proof.length := by simp_all
       rw [← invariant_3 hf]
       apply Bool.eq_iff_iff.mpr
       rw [pc_step proof name «at» hl]
       simp [if_cond])

prove_correct spotStated by
  velvet_vcgen [spotStated] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotLongerName by
  velvet_vcgen [spotLongerName] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotDotLiteral by
  velvet_vcgen [spotDotLiteral] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotDollarAfter by
  velvet_vcgen [spotDollarAfter] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotMarksInName by
  velvet_vcgen [spotMarksInName] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotLineEndSpace by
  velvet_vcgen [spotLineEndSpace] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotNoSpace by
  velvet_vcgen [spotNoSpace] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)

prove_correct spotInsideWord by
  velvet_vcgen [spotInsideWord] with (expose_names; try finish)
  all_goals (rw [ensures_1]; decide +kernel)
