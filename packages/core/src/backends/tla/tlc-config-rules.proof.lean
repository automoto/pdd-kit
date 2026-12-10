import «tlc-config-rules.def»
import «tlc-config-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isFormFeed by
  velvet_vcgen [isFormFeed] with finish [Pure.isFormFeed]

prove_correct isSpaceChar by
  velvet_vcgen [isSpaceChar] with finish [Pure.isSpaceChar]

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with finish [Pure.isWordChar]

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with finish [Pure.isNameStart]

prove_correct allWordChars by
  velvet_vcgen [allWordChars] with finish [Pure.isWordChar]

prove_correct allConstantChars by
  velvet_vcgen [allConstantChars] with finish [Pure.isWordChar]

prove_correct isOperatorName by
  velvet_vcgen [isOperatorName] with (expose_names; try finish)
  all_goals (simp only [Pure.isNameStart, Pure.isWordChar] at *; grind)

prove_correct isConstantName by
  velvet_vcgen [isConstantName] with (expose_names; try finish)
  all_goals (simp only [Pure.isNameStart, Pure.isWordChar] at *; grind)

prove_correct pairAt by
  velvet_vcgen [pairAt] with finish [Pure.pairAt]

prove_correct blockCommentEnd by
  velvet_vcgen [blockCommentEnd] with (expose_names; try finish)

prove_correct stringEnd by
  velvet_vcgen [stringEnd] with (expose_names; try finish)

prove_correct lineEnd by
  velvet_vcgen [lineEnd] with (expose_names; try finish)

prove_correct wordEnd by
  velvet_vcgen [wordEnd] with (expose_names; try finish)
  all_goals (simp only [Pure.isWordChar] at *; try grind)

prove_correct tlcConfigTokens by
  velvet_vcgen [tlcConfigTokens] with (expose_names; try finish)
  all_goals refine TlcConfigRules.forall_push tokens _ TlcConfigRules.tokenShape invariant_2 ?_
  -- A string literal, from its opening quote to just past its closing one.
  · obtain h0 | ⟨h1, h2, -⟩ := ensures_1_3
    · exact absurd h0 if_cond_4
    have hq := TlcConfigRules.quoted_token text «at» a_3 h1 h2 if_cond_3
    exact ⟨hq.1, Or.inr (Or.inl hq.2)⟩
  -- One character that is neither a space nor a word's.
  · refine ⟨by rw [TlcConfigRules.one_char_token text «at» h_loop], Or.inr (Or.inr ⟨TlcConfigRules.one_char_token text «at» h_loop, ?_⟩)⟩
    simp only [Pure.isSpaceChar]
    simp_all
  -- A word: a run of word characters.
  · have hw := TlcConfigRules.word_token text «at» a_3 (by omega) ensures_2 (fun c => Pure.isWordChar c = true) ensures_3
    exact ⟨hw.1, Or.inl hw.2⟩

prove_correct isConfigKeyword by
  velvet_vcgen [isConfigKeyword] with finish [Pure.isConfigKeyword]

prove_correct listOf by
  velvet_vcgen [listOf] with (expose_names; try finish)
  all_goals (simp only [Pure.listOf] at *; grind)

set_option maxHeartbeats 8000000 in
prove_correct readConfigTokens by
  velvet_vcgen [readConfigTokens]
  all_goals expose_names
  -- After the loop every token has been read.
  all_goals (try (have hat := Nat.le_antisymm invariant_1 (Nat.not_lt.mp h_done_with); subst hat))
  -- Each loop fact one token on, in terms of the same fact before it and of the token read.
  all_goals (try simp only [TlcConfigRules.invariantForce_succ, TlcConfigRules.propertyForce_succ,
    TlcConfigRules.invariantListed_succ, TlcConfigRules.propertyListed_succ, TlcConfigRules.symmetry_succ,
    TlcConfigRules.deadlock_succ])
  all_goals (try simp only [← invariant_2, ← invariant_3, ← invariant_4, ← invariant_5, ← invariant_6, ← invariant_7])
  all_goals (try (simp_all; done))
  all_goals (try simp only [Pure.isConfigKeyword, decide_eq_true_eq] at *)
  -- A value skipped after CHECK_DEADLOCK or SYMMETRY joins no list: the keyword before it starts none.
  all_goals (try (simp [if_cond_2]; done))
  all_goals (try (simp [if_cond_3]; done))
  all_goals (try (simp [if_cond_4]; done))
  all_goals (try grind)

prove_correct configGaps by
  velvet_vcgen [configGaps] with (expose_names; try finish)
  all_goals (simp [Pure.configGaps]; try grind)

namespace TlcConfigRules

/-! The examples below read fixed tokens; these say a list or symmetry is never read when no token could start it. -/

/-- No value is read into a list when no token starts that list. -/
theorem noListed (ks : Array String) (L : String → Prop) (h : ∀ k < ks.size, ¬L ks[k]!) :
    ¬∃ j < ks.size, ¬Pure.isConfigKeyword ks[j]! = true ∧
      ∃ k < j, L ks[k]! ∧ ∀ m : Nat, k < m → m < j → ¬Pure.isConfigKeyword ks[m]! = true := by
  rintro ⟨j, hj, -, k, hk, hl, -⟩
  exact h k (by omega) hl

/-- Symmetry is never declared when every SYMMETRY is followed by a keyword or by nothing. -/
theorem noSymmetry (ks : Array String) (h : ∀ k < ks.size, k + 1 < ks.size → ks[k]! = "SYMMETRY" → Pure.isConfigKeyword ks[k + 1]! = true) :
    ¬∃ k, k + 1 < ks.size ∧ ks[k]! = "SYMMETRY" ∧ ¬Pure.isConfigKeyword ks[k + 1]! = true := by
  rintro ⟨k, hk, hs, hv⟩
  exact hv (h k (by omega) hk hs)

end TlcConfigRules

prove_correct spotInvariantRead by
  velvet_vcgen [spotInvariantRead] with (expose_names; try finish)
  · rw [ensures_1]
    exact ⟨5, by decide, by decide, 4, by decide, by decide, fun m h1 h2 => by omega⟩
  · rw [← Nat.le_zero, ← Nat.not_lt, ensures_2]
    exact TlcConfigRules.noListed _ (fun t => t = "PROPERTY" ∨ t = "PROPERTIES") (by decide)
  · rw [ensures_3]
    exact TlcConfigRules.noSymmetry _ (by decide)

prove_correct spotPropertyAndSymmetry by
  velvet_vcgen [spotPropertyAndSymmetry] with (expose_names; try finish)
  · rw [ensures_2]
    exact ⟨3, by decide, by decide, 2, by decide, by decide, fun m h1 h2 => by omega⟩
  · rw [ensures_3]
    exact ⟨4, by decide, by decide, by decide⟩

prove_correct spotDeadlockOff by
  velvet_vcgen [spotDeadlockOff] with (expose_names; try finish)
  · rw [ensures_4]
    exact ⟨4, by decide, by decide, by decide, fun m h1 h2 h3 => by simp at h2; omega⟩
  · rw [← Nat.le_zero, ← Nat.not_lt, ensures_1]
    exact TlcConfigRules.noListed _ (fun t => t = "INVARIANT" ∨ t = "INVARIANTS") (by decide)
  · rw [← Nat.le_zero, ← Nat.not_lt, ensures_2]
    exact TlcConfigRules.noListed _ (fun t => t = "PROPERTY" ∨ t = "PROPERTIES") (by decide)
  · rw [ensures_3]
    exact TlcConfigRules.noSymmetry _ (by decide)

prove_correct spotLastDeadlockWins by
  velvet_vcgen [spotLastDeadlockWins] with (expose_names; try finish)
  · have h := ensures_4
    by_contra hc
    obtain ⟨k, hk, hcd, hf, hall⟩ := h.mp hc
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hk
    rcases (by omega : k = 0 ∨ k = 1 ∨ k = 2) with rfl | rfl | rfl
    · have := hall 2 (by omega) (by decide) (by decide)
      revert this; decide
    · revert hcd; decide
    · revert hf; decide

prove_correct spotDeadlockWithoutValue by
  velvet_vcgen [spotDeadlockWithoutValue] with (expose_names; try finish)
  · rw [ensures_4]
    refine ⟨0, by decide, by decide, by decide, fun m h1 h2 h3 => ?_⟩
    simp only [List.size_toArray, List.length_cons, List.length_nil] at h2
    rcases (by omega : m = 1 ∨ m = 2 ∨ m = 3) with rfl | rfl | rfl
    · revert h3; decide
    · decide
    · revert h3; decide

prove_correct spotKeywordEndsList by
  velvet_vcgen [spotKeywordEndsList] with (expose_names; try finish)
  · rw [← Nat.le_zero, ← Nat.not_lt, ensures_1]
    rintro ⟨j, hj, hv, k, hk, hl, hm⟩
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hj
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2) with rfl | rfl | rfl
    · omega
    · revert hv; decide
    · rcases (by omega : k = 0 ∨ k = 1) with rfl | rfl
      · exact hm 1 (by omega) (by omega) (by decide)
      · revert hl; decide
  · rw [ensures_2]
    exact ⟨2, by decide, by decide, 1, by decide, by decide, fun m h1 h2 => by omega⟩

prove_correct spotKeywordIsNoValue by
  velvet_vcgen [spotKeywordIsNoValue] with (expose_names; try finish)
  · rw [ensures_3]
    exact TlcConfigRules.noSymmetry _ (by decide)
  · rw [ensures_2]
    exact ⟨2, by decide, by decide, 1, by decide, by decide, fun m h1 h2 => by omega⟩

prove_correct spotLineEndsAtOnce by
  velvet_vcgen [spotLineEndsAtOnce] with (expose_names; try finish)
  all_goals
    have hz : a = 0 := by
      by_contra hne
      exact ensures_4 0 (by omega) (by omega) (by decide)
    simp [hz]

prove_correct spotNames by
  velvet_vcgen [spotNames] with (expose_names; try finish)
  all_goals (simp_all (config := {decide := true}))

prove_correct spotExpressionIsNoName by
  velvet_vcgen [spotExpressionIsNoName] with (expose_names; try finish)
  exact Bool.eq_false_iff.mpr fun h => absurd (ensures_1.mp h) (by decide)
