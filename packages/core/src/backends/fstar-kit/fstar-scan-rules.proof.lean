import «fstar-scan-rules.def»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false
set_option linter.deprecated false

namespace FStarScanRules

/-! What `slice` reads: a one-character slice holds a character only inside the text. -/

theorem toList_slice (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬a < 0 by omega, show ¬b < 0 by omega, ↓reduceIte]
  have hl : s.toList.length = s.length := String.length_toList
  by_cases h : a ≤ s.length
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega, List.take_eq_take_iff, List.length_drop]
    omega
  · rw [List.drop_of_length_le (l := s.toList) (by omega), List.drop_of_length_le (l := s.toList) (by omega)]
    simp

theorem lt_of_slice_one (s : String) (a b : Int) (ha : 0 ≤ a) (hb : b = a + 1) (h : (JSString.slice s a b).length = 1) :
    a < s.length := by
  have hl : (JSString.slice s a b).toList.length = 1 := by rw [String.length_toList]; exact h
  rw [toList_slice _ _ _ ha (by omega), List.length_take, List.length_drop, String.length_toList] at hl
  omega

theorem lt_of_isWordChar (s : String) (a b : Int) (ha : 0 ≤ a) (hb : b = a + 1) (h : Pure.isWordChar (JSString.slice s a b) = true) :
    a < s.length := by
  unfold Pure.isWordChar at h
  simp only [Bool.decide_and, Bool.and_eq_true, decide_eq_true_eq] at h
  exact lt_of_slice_one s a b ha hb h.1

/-! How each reader advances: at its end it gives what it gathered, and before its end it reads one more character. -/

theorem optionsFrom_end (text : String) (k : Nat) (names : Array String) (start : Nat) (inWord : Bool) (h : ¬k < text.length) :
    Pure.optionsFrom text k names start inWord = if inWord = true then names ++ #[JSString.slice text start text.length] else names := by
  rw [Pure.optionsFrom]
  split
  · rfl
  · omega

theorem optionsFrom_word (text : String) (k : Nat) (names : Array String) (start : Nat) (h : k < text.length)
    (hc : Pure.isWordChar (JSString.slice text k (k + 1)) = true) :
    Pure.optionsFrom text k names start true = Pure.optionsFrom text (k + 1) names start true := by
  rw [Pure.optionsFrom]
  simp [Nat.not_le.mpr h, hc]

theorem optionsFrom_new (text : String) (k : Nat) (names : Array String) (start : Nat) (inWord : Bool) (h : k < text.length)
    (hn : inWord = false ∨ Pure.isWordChar (JSString.slice text k (k + 1)) = false) :
    Pure.optionsFrom text k names start inWord =
      if JSString.slice text k (k + 2) = "--" ∧ Pure.isWordChar (JSString.slice text (k + 2) (k + 3)) = true
      then Pure.optionsFrom text (k + 3) (if inWord = true then names ++ #[JSString.slice text start k] else names) (k + 2) true
      else Pure.optionsFrom text (k + 1) (if inWord = true then names ++ #[JSString.slice text start k] else names) start false := by
  rw [Pure.optionsFrom]
  rcases hn with hn | hn <;> simp [Nat.not_le.mpr h, hn]

theorem spacesEnd_stop (line : String) (k : Nat) (h : ¬(k < line.length ∧ Pure.isSpace (JSString.slice line k (k + 1)) = true)) :
    Pure.spacesEnd line k = k := by
  rw [Pure.spacesEnd]
  split
  · rename_i hs; exact absurd hs h
  · rfl

theorem spacesEnd_step (line : String) (k : Nat) (h1 : k < line.length) (h2 : Pure.isSpace (JSString.slice line k (k + 1)) = true) :
    Pure.spacesEnd line k = Pure.spacesEnd line (k + 1) := by
  rw [Pure.spacesEnd]
  simp [h1, h2]

theorem mid_facts (lo hi : Int) (h0 : 0 ≤ lo) (h : lo < hi) :
    0 ≤ (lo + hi) / 2 ∧ lo ≤ (lo + hi) / 2 ∧ (lo + hi) / 2 < hi := by
  omega

end FStarScanRules

prove_correct isEscapeName by
  velvet_vcgen [isEscapeName] with (expose_names; try finish)
  all_goals (unfold Pure.isEscapeName at *; simp_all)

prove_correct isSolverOverride by
  velvet_vcgen [isSolverOverride] with (expose_names; try finish)
  all_goals (unfold Pure.isSolverOverride at *; simp_all)

prove_correct isHarmlessOption by
  velvet_vcgen [isHarmlessOption] with (expose_names; try finish)
  all_goals (unfold Pure.isHarmlessOption at *; simp_all)

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with finish

prove_correct isSpace by
  velvet_vcgen [isSpace] with finish

prove_correct isHiddenChar by
  velvet_vcgen [isHiddenChar] with finish

prove_correct optionsFrom by
  velvet_vcgen [optionsFrom] with finish

prove_correct optionNames by
  velvet_vcgen [optionNames] with (expose_names; try finish)
  all_goals first
    | (rw [← invariant_2, FStarScanRules.optionsFrom_end _ _ _ _ _ h_done_with, if_pos if_cond, Array.push_eq_append])
    | (rw [← invariant_2, FStarScanRules.optionsFrom_end _ _ _ _ _ h_done_with, if_neg if_cond])
    | skip
  · rw [← invariant_2, if_cond, FStarScanRules.optionsFrom_word _ _ _ _ h_loop (ensures_1 ▸ if_cond_1)]
  · have := FStarScanRules.lt_of_isWordChar text (↑k + 2) (↑k + 3) (by omega) (by omega) (ensures_1_1 ▸ if_cond_4)
    omega
  · have hw : Pure.isWordChar (JSString.slice text (↑k) (↑k + 1)) = false := ensures_1 ▸ Bool.eq_false_iff.mpr if_cond_1
    rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inr hw), if_pos ⟨of_decide_eq_true if_cond_3, ensures_1_1 ▸ if_cond_4⟩, if_pos if_cond,
      Array.push_eq_append]
  · have hw : Pure.isWordChar (JSString.slice text (↑k) (↑k + 1)) = false := ensures_1 ▸ Bool.eq_false_iff.mpr if_cond_1
    rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inr hw), if_neg (fun h => if_cond_4 (ensures_1_1 ▸ h.2)), if_pos if_cond,
      Array.push_eq_append]
  · have hw : Pure.isWordChar (JSString.slice text (↑k) (↑k + 1)) = false := ensures_1 ▸ Bool.eq_false_iff.mpr if_cond_1
    rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inr hw), if_neg (fun h => if_cond_3 (decide_eq_true h.1)), if_pos if_cond,
      Array.push_eq_append]
  · have := FStarScanRules.lt_of_isWordChar text (↑k + 2) (↑k + 3) (by omega) (by omega) (ensures_1 ▸ if_cond_4)
    omega
  · rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inl (Bool.eq_false_iff.mpr if_cond)),
      if_pos ⟨of_decide_eq_true if_cond_3, ensures_1 ▸ if_cond_4⟩, if_neg if_cond]
  · rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inl (Bool.eq_false_iff.mpr if_cond)),
      if_neg (fun h => if_cond_4 (ensures_1 ▸ h.2)), if_neg if_cond]
  · rw [← invariant_2, FStarScanRules.optionsFrom_new _ _ _ _ _ h_loop (Or.inl (Bool.eq_false_iff.mpr if_cond)),
      if_neg (fun h => if_cond_3 (decide_eq_true h.1)), if_neg if_cond]

prove_correct spacesEnd by
  velvet_vcgen [spacesEnd] with finish

prove_correct leadingSpaces by
  velvet_vcgen [leadingSpaces] with (expose_names; try finish)
  all_goals first
    | (rw [← invariant_1, FStarScanRules.spacesEnd_stop line k (fun h => h_done_with (invariant_2.mpr h))])
    | (obtain ⟨h1, h2⟩ := invariant_2.mp h_loop
       rw [← invariant_1, FStarScanRules.spacesEnd_step line k h1 h2])


prove_correct isIndentedLang by
  velvet_vcgen [isIndentedLang] with (expose_names; try finish)

prove_correct isFenceLine by
  velvet_vcgen [isFenceLine] with (expose_names; try finish)

prove_correct hasHiddenChar by
  velvet_vcgen [hasHiddenChar] with finish

prove_correct lineOf by
  velvet_vcgen [lineOf] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at *)
  all_goals first
    | (intro j hj hjs
       have hj' : lo + 1 ≤ (j : Int) + 1 := hj
       have hl : ((lo.toNat : Nat) : Int) = lo := Int.toNat_of_nonneg invariant_1
       have hd : «at» ≤ feeds[lo.toNat]! :=
         not_lt.mp (fun hc => h_done_with ⟨⟨invariant_1, (show lo < ((feeds.size : Nat) : Int) by omega)⟩, hc⟩)
       rcases Nat.lt_or_ge lo.toNat j with h | h
       · exact le_trans hd (require_1 _ j h hjs)
       · have : j = lo.toNat := by omega
         subst this
         exact hd)
    | (intro j hj
       obtain ⟨⟨h0, hlt⟩, hr⟩ := if_cond
       have hj' : (j : Int) < lo + step + 1 := hj
       have h3 : lo + step < ((feeds.size : Nat) : Int) := hlt
       have hm : (((lo + step).toNat : Nat) : Int) = lo + step := Int.toNat_of_nonneg h0
       by_cases hjl : (j : Int) < lo
       · exact invariant_4 j hjl
       · rcases Nat.lt_or_ge j (lo + step).toNat with h | h
         · exact lt_of_le_of_lt (require_1 j _ h (by omega)) hr
         · have : j = (lo + step).toNat := by omega
           subst this
           exact hr)
    | omega
    | (have hlt : lo < ((feeds.size : Nat) : Int) := by
         simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
         exact h_loop.1.2
       show (((feeds.size : Nat) : Int) - (lo + 1)).toNat < (((feeds.size : Nat) : Int) - lo).toNat
       omega)

prove_correct isFieldName by
  velvet_vcgen [isFieldName] with (expose_names; try finish)
  all_goals (unfold Pure.isFieldName at *; simp_all)
prove_correct spotAdmitIsEscape by
  velvet_vcgen [spotAdmitIsEscape] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.spotAdmitIsEscape, Pure.isEscapeName, Pure.isSolverOverride, Pure.isHarmlessOption])

prove_correct spotNearNameIsNoEscape by
  velvet_vcgen [spotNearNameIsNoEscape] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.spotNearNameIsNoEscape, Pure.isEscapeName, Pure.isSolverOverride, Pure.isHarmlessOption])

prove_correct spotSolverOverride by
  velvet_vcgen [spotSolverOverride] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.isSolverOverride] at *)

prove_correct spotHarmlessOption by
  velvet_vcgen [spotHarmlessOption] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.isHarmlessOption] at *)

set_option maxRecDepth 8000 in
prove_correct spotOptionNames by
  velvet_vcgen [spotOptionNames] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := {decide := true}) [Pure.optionsFrom, Pure.isWordChar, JSString.slice])

set_option maxRecDepth 8000 in
prove_correct spotOptionAtEnd by
  velvet_vcgen [spotOptionAtEnd] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := {decide := true}) [Pure.optionsFrom, Pure.isWordChar, JSString.slice])

set_option maxRecDepth 8000 in
prove_correct spotSingleDash by
  velvet_vcgen [spotSingleDash] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := {decide := true}) [Pure.optionsFrom, Pure.isWordChar, JSString.slice])

prove_correct spotIndentedLang by
  velvet_vcgen [spotIndentedLang] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.spacesEnd, Pure.isSpace, JSString.slice] at *; simp_all)

prove_correct spotFenceLine by
  velvet_vcgen [spotFenceLine] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.spacesEnd, Pure.isSpace, JSString.slice] at *; simp_all)

prove_correct spotHiddenChar by
  velvet_vcgen [spotHiddenChar] with (expose_names; try finish)
  · have hf : a_1 = false := by
      rw [Bool.eq_false_iff]
      intro h
      obtain ⟨k, hk, hw⟩ := ensures_1_1.mp h
      have hn : ("a\tb" : String).length = 3 := by decide
      have hk' : k = 0 ∨ k = 1 ∨ k = 2 := by omega
      rcases hk' with rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isHiddenChar, JSString.slice] at hw
    simp [hf]
  · exact absurd (ensures_1.mpr ⟨1, by decide, by simp (config := {decide := true}) [Pure.isHiddenChar, JSString.slice]⟩) if_cond

prove_correct spotNoBreakSpaceHidden by
  velvet_vcgen [spotNoBreakSpaceHidden] with (expose_names; try finish)
  all_goals exact ensures_1.mpr ⟨1, by decide, by simp (config := {decide := true}) [Pure.isHiddenChar, JSString.slice]⟩

prove_correct spotVerticalTabNotHidden by
  velvet_vcgen [spotVerticalTabNotHidden] with (expose_names; try finish)
  all_goals
    rw [Bool.eq_false_iff]
    intro h
    obtain ⟨k, hk, hw⟩ := ensures_1.mp h
    have hn : ("a\u000bb" : String).length = 3 := by decide
    have hk' : k = 0 ∨ k = 1 ∨ k = 2 := by omega
    rcases hk' with rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isHiddenChar, JSString.slice] at hw

prove_correct spotLineOf by
  velvet_vcgen [spotLineOf] with (expose_names; try finish)

prove_correct spotLineOfNoFeeds by
  velvet_vcgen [spotLineOfNoFeeds] with (expose_names; try finish)

prove_correct spotFieldName by
  velvet_vcgen [spotFieldName] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.isFieldName] at *)
