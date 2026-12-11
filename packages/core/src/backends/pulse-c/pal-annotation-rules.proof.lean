import «pal-annotation-rules.def»
import «pal-annotation-rules.spec»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false

/-- Computes the rules' specification on tokens written out in full, as each spot function's goal asks. -/
macro "pal_eval" : tactic =>
  `(tactic| simp (config := { decide := true }) [Pure.strippedFrom, Pure.statementEnd, Pure.gnuGroupEnd, Pure.c23GroupEnd,
    Pure.anchorFollows, Pure.isAnchorName, Pure.digitsStartFrom, Pure.wordCharsFrom, Pure.isAnchorWordChar, Pure.isAnchorDigit,
    Pure.palListFrom, Pure.itemStart, Pure.closeFrom, Pure.palValue, Pure.isPalValue, Pure.stringsFrom, Pure.textAt,
    Pure.joinedTexts, Pure.entryOf, Pure.palAssertAt, Pure.word, Pure.literal, Pure.quotedValues, Pure.quotedValuesFrom])

prove_correct textAt by
  velvet_vcgen [textAt] with (expose_names; try finish)

prove_correct kindAt by
  velvet_vcgen [kindAt] with (expose_names; try finish)

prove_correct valueAt by
  velvet_vcgen [valueAt] with (expose_names; try finish)

prove_correct joinedTexts by
  velvet_vcgen [joinedTexts] with (expose_names; try finish)

prove_correct stringsFrom by
  velvet_vcgen [stringsFrom] with (expose_names; try finish)

prove_correct isPalValue by
  velvet_vcgen [isPalValue] with (expose_names; try finish)

prove_correct palValue by
  velvet_vcgen [palValue] with (expose_names; try finish)

prove_correct closeFrom by
  velvet_vcgen [closeFrom] with (expose_names; try finish)

prove_correct itemStart by
  velvet_vcgen [itemStart] with (expose_names; try finish)

prove_correct palListFrom by
  velvet_vcgen [palListFrom] with (expose_names; try finish)

prove_correct gnuGroupEnd by
  velvet_vcgen [gnuGroupEnd] with (expose_names; try finish)

prove_correct isAnchorWordChar by
  velvet_vcgen [isAnchorWordChar] with (expose_names; try finish)

prove_correct isAnchorDigit by
  velvet_vcgen [isAnchorDigit] with (expose_names; try finish)

prove_correct digitsStartFrom by
  velvet_vcgen [digitsStartFrom] with (expose_names; try finish)

prove_correct wordCharsFrom by
  velvet_vcgen [wordCharsFrom] with (expose_names; try finish)

prove_correct isAnchorName by
  velvet_vcgen [isAnchorName] with (expose_names; try finish)
  exact PalAnnotationRules.isAnchorName_iff s

prove_correct anchorFollows by
  velvet_vcgen [anchorFollows] with (expose_names; try finish)

prove_correct c23GroupEnd by
  velvet_vcgen [c23GroupEnd] with (expose_names; try finish)

prove_correct statementEnd by
  velvet_vcgen [statementEnd] with (expose_names; try finish)

prove_correct entryOf by
  velvet_vcgen [entryOf] with (expose_names; try finish)

prove_correct strippedFrom by
  velvet_vcgen [strippedFrom] with (expose_names; try finish)

prove_correct stringsAt by
  velvet_vcgen [stringsAt] with (expose_names; try finish)
  case invariant_1 =>
    intro _
    simp
  case ensures_1 =>
    by_cases hm : more = true
    · have hi : tokens.size ≤ i := by simp_all
      have h0 : Pure.stringsFrom tokens values i = "" := by
        rw [Pure.stringsFrom]
        split
        · rename_i h
          exact absurd h.1 (by omega)
        · rfl
      have h1 := invariant_1 hm
      rw [h0, String.append_empty] at h1
      exact h1
    · exact invariant_2 hm
  case invariant_1 =>
    intro hm
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond
    obtain ⟨_, hi⟩ := h_loop
    obtain ⟨hv, ha⟩ := if_cond
    subst ensures_1_1
    rw [ensures_1] at ha
    rw [← invariant_1 hm]
    conv => rhs; rw [Pure.stringsFrom]
    simp only [PalAnnotationRules.kindAt_eq, PalAnnotationRules.valueAt_eq] at ha ⊢
    rw [getElem!_pos tokens i hi] at ha
    simp [hi, hv, ha, String.append_assoc]
  case invariant_2 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond
    obtain ⟨hm, hi⟩ := h_loop
    rw [← invariant_1 hm]
    have h0 : Pure.stringsFrom tokens values i = "" := by
      rw [Pure.stringsFrom]
      subst ensures_1
      simp only [PalAnnotationRules.kindAt_eq] at if_cond ⊢
      split
      · rename_i h
        exact absurd ⟨h.2.1, h.2.2⟩ if_cond
      · rfl
    rw [h0, String.append_empty]

prove_correct palAnnotationAt by
  velvet_vcgen [palAnnotationAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.palValue])

prove_correct closingAt by
  velvet_vcgen [closingAt] with (expose_names; try finish)
  case ensures_1 =>
    by_cases hf : found = true
    · exact invariant_2 hf
    · obtain ⟨h0, h1⟩ := invariant_1 hf
      have hi : tokens.size ≤ i := by simp_all
      rw [h0, ← h1, Pure.closeFrom]
      simp [hi]
  all_goals (
    have hf : found = false := by simp_all
    have hi : i < tokens.size := by simp_all
    have hn : ¬tokens.size ≤ i := by omega
    obtain ⟨h0, h1⟩ := invariant_1 (by simp [hf])
    simp only [Bool.or_eq_true, decide_eq_true_eq, or_assoc] at *
    first
    | (intro _; refine ⟨h0, ?_⟩; rw [← h1]; conv => rhs; rw [Pure.closeFrom]
       simp_all [or_assoc]
       try (split_ifs <;> first | omega | (congr 1; omega) | rfl)
       try (congr 1; omega))
    | (intro _; rw [← h1]; conv => rhs; rw [Pure.closeFrom]
       simp_all [or_assoc]
       try (split_ifs <;> first | omega | (congr 1; omega) | rfl)
       try (congr 1; omega)))

prove_correct palListAt by
  velvet_vcgen [palListAt] with (expose_names; try finish)
  case ensures_1 =>
    have hm : ¬(listed = true ∧ index < «to») := by rw [← invariant_1]; exact h_done_with
    cases hl : listed
    · simp [hl] at invariant_2
      simp [invariant_2]
    · have hi : «to» ≤ index := by simp [hl] at hm; omega
      have hp : Pure.palListFrom tokens values index «to» isC23 = true := by rw [Pure.palListFrom]; simp [hi]
      simp [hl, hp] at invariant_2
      simp [invariant_2]
  all_goals (
    have hm : listed = true ∧ index < «to» := by rw [← invariant_1]; exact h_loop
    rw [← invariant_2]
    clear invariant_2
    conv => rhs; rw [Pure.palListFrom]
    subst_vars
    simp_all
    try (
      have hto : ¬«to» ≤ index := by omega
      have hA : isC23 = false ∨ Pure.textAt tokens index = "clang" ∨ Pure.textAt tokens index = "__clang__" := by
        rcases if_cond with h | h
        · exact Or.inl h
        · exact Or.inr h.1
      have hB : isC23 = false ∨ Pure.textAt tokens (index + 1) = "::" := by
        rcases if_cond with h | h
        · exact Or.inl h
        · exact Or.inr h.2
      by_cases hc : Pure.closeFrom tokens (Pure.itemStart index isC23 + 1) 0 + 1 < «to»
      · have hc' : ¬«to» ≤ Pure.closeFrom tokens (Pure.itemStart index isC23 + 1) 0 + 1 := by omega
        have hcomma : Pure.textAt tokens (Pure.closeFrom tokens (Pure.itemStart index isC23 + 1) 0 + 1) = "," := by
          rcases if_cond_2.2 with h | h
          · omega
          · exact h
        rw [if_pos hc, if_neg hc']
        exact ⟨fun h => Or.inr ⟨hA, hB, hcomma, h⟩, fun h => by rcases h with h | ⟨_, _, _, h⟩ <;> first | omega | exact h⟩
      · have hc' : «to» ≤ Pure.closeFrom tokens (Pure.itemStart index isC23 + 1) 0 + 1 := by omega
        rw [if_neg hc, if_pos hc']
        exact ⟨fun h => Or.inr ⟨hA, hB, h⟩, fun h => by rcases h with h | ⟨_, _, h⟩ <;> first | omega | exact h⟩)
    try (
      have hto : ¬«to» ≤ index := by omega
      split_ifs <;> first | omega | (simp_all; done))
    try (
      intro hne
      exfalso
      apply hne
      rw [← ensures_2]
      split_ifs with h
      · obtain ⟨h1, h2, h3⟩ := h
        first
          | exact if_cond_2 h1 h2 h3
          | exact if_cond_3 h1 h2 h3
          | exact if_cond_4 h1 h2 h3
          | exact if_cond_5 h1 h2 h3
      · rfl))

prove_correct gnuGroupEndAt by
  velvet_vcgen [gnuGroupEndAt] with (expose_names; try finish)
  all_goals (subst_vars; rw [Pure.gnuGroupEnd]; dsimp only; split_ifs <;> simp_all <;> omega)

prove_correct digitsStart by
  velvet_vcgen [digitsStart] with (expose_names; try finish)
  all_goals first
    | (simp; done)
    | omega
    | (rw [← invariant_2, Pure.digitsStartFrom]
       have hd : ¬(0 < e ∧ digit = true) := by simpa using h_done_with
       have hc : ¬(0 < e ∧ Pure.isAnchorDigit (JSString.slice s (↑e - 1) ↑e) = true) := by
         intro h
         exact hd ⟨h.1, by rw [invariant_1]; exact h⟩
       simp only [gt_iff_lt, hc, ite_false])
    | (rw [← invariant_2]
       have hl : 0 < e ∧ digit = true := by simpa using h_loop
       have hc : 0 < e ∧ Pure.isAnchorDigit (JSString.slice s (↑e - 1) ↑e) = true := by rw [← invariant_1]; exact hl.2
       conv => rhs; rw [Pure.digitsStartFrom]
       simp [hc])

prove_correct allWordChars by
  velvet_vcgen [allWordChars] with (expose_names; try finish)
  case ensures_1 =>
    cases ha : all
    · simp [ha] at invariant_1
      simp [invariant_1]
    · have hj : «end» ≤ j := by simp [ha] at h_done_with; omega
      have hw : Pure.wordCharsFrom s j «end» = true := by rw [Pure.wordCharsFrom]; simp [hj]
      simp [ha, hw] at invariant_1
      simp [invariant_1]
  all_goals (
    have hl : all = true ∧ j < «end» := by simpa using h_loop
    rw [← invariant_1]
    conv => rhs; rw [Pure.wordCharsFrom]
    subst_vars
    simp_all
    try omega)

prove_correct anchorNameAt by
  velvet_vcgen [anchorNameAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.isAnchorName] <;> omega)

prove_correct anchorFollowsAt by
  velvet_vcgen [anchorFollowsAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.anchorFollows])

prove_correct c23GroupEndAt by
  velvet_vcgen [c23GroupEndAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.c23GroupEnd] <;> omega)

prove_correct statementEndAt by
  velvet_vcgen [statementEndAt] with (expose_names; try finish)
  all_goals (subst_vars; simp_all [Pure.statementEnd, Pure.palValue])

prove_correct strippedPlan by
  velvet_vcgen [strippedPlan] with (expose_names; try simp only [])
  all_goals try omega
  case ensures_1 =>
    rw [← invariant_1, Pure.strippedFrom]
    simp [show tokens.size ≤ i by omega]
  case ensures_2 =>
    have hk : kept = Pure.strippedFrom tokens values 0 := by
      rw [← invariant_1, Pure.strippedFrom]; simp [show tokens.size ≤ i by omega]
    intro k hk'
    rw [getElem!_pos kept k hk']
    have := PalAnnotationRules.strippedFrom_mem tokens values 0 kept[k] (by rw [← hk]; exact Array.getElem_mem hk')
    exact ⟨this.1, this.2⟩
  case ensures_3 =>
    have hk : kept = Pure.strippedFrom tokens values 0 := by
      rw [← invariant_1, Pure.strippedFrom]; simp [show tokens.size ≤ i by omega]
    intro k hk'
    rw [getElem!_pos kept k (by omega), getElem!_pos kept (k + 1) hk']
    have hs := PalAnnotationRules.strippedFrom_sorted tokens values 0
    rw [← hk, List.pairwise_iff_getElem] at hs
    have h := hs k (k + 1) (by simp; omega) (by simpa using hk') (by omega)
    simp only [Array.getElem_toList] at h
    exact h
  all_goals first
    | (simp; done)
    | exact invariant_1
    | (rw [← invariant_1]
       conv => rhs; rw [Pure.strippedFrom]
       subst_vars
       simp only [show ¬tokens.size ≤ i by omega, ge_iff_le, ite_false]
       split_ifs <;> first | omega | simp [Pure.entryOf])

prove_correct palAssertAt by
  velvet_vcgen [palAssertAt] with (expose_names; try finish)
  all_goals simp [Pure.palAssertAt]

prove_correct word by
  velvet_vcgen [word] with (expose_names; try finish)

prove_correct literal by
  velvet_vcgen [literal] with (expose_names; try finish)

prove_correct quotedValuesFrom by
  velvet_vcgen [quotedValuesFrom] with (expose_names; try finish)

prove_correct quotedValues by
  velvet_vcgen [quotedValues] with (expose_names; try finish)

prove_correct spotAnnotation by
  velvet_vcgen [spotAnnotation] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotJoinedStrings by
  velvet_vcgen [spotJoinedStrings] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotJoinedTextsEmpty by
  velvet_vcgen [spotJoinedTextsEmpty] with (expose_names; try finish)
  all_goals (unfold Pure.spotJoinedTextsEmpty; pal_eval)

prove_correct spotOtherAnnotation by
  velvet_vcgen [spotOtherAnnotation] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnnotateWithoutParenthesis by
  velvet_vcgen [spotAnnotateWithoutParenthesis] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorName by
  velvet_vcgen [spotAnchorName] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameEdgeCharacters by
  velvet_vcgen [spotAnchorNameEdgeCharacters] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameWithoutWord by
  velvet_vcgen [spotAnchorNameWithoutWord] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameEndingInLetter by
  velvet_vcgen [spotAnchorNameEndingInLetter] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotGnuAttributeGoes by
  velvet_vcgen [spotGnuAttributeGoes] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotTwoAnnotationsGo by
  velvet_vcgen [spotTwoAnnotationsGo] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotMixedAttributeStays by
  velvet_vcgen [spotMixedAttributeStays] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotUnclosedAttributeStays by
  velvet_vcgen [spotUnclosedAttributeStays] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotC23AttributeAndAnchorGo by
  velvet_vcgen [spotC23AttributeAndAnchorGo] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotC23AttributeBeforeFunction by
  velvet_vcgen [spotC23AttributeBeforeFunction] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAssertStatementPlaces by
  velvet_vcgen [spotAssertStatementPlaces] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAssertStatementEnds by
  velvet_vcgen [spotAssertStatementEnds] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotPalAssert by
  velvet_vcgen [spotPalAssert] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotPalAssertNotCalled by
  velvet_vcgen [spotPalAssertNotCalled] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameWithoutPrefix by
  velvet_vcgen [spotAnchorNameWithoutPrefix] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameWithoutInfix by
  velvet_vcgen [spotAnchorNameWithoutInfix] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameWithDash by
  velvet_vcgen [spotAnchorNameWithDash] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotAnchorNameWithoutDigits by
  velvet_vcgen [spotAnchorNameWithoutDigits] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotGhostStatementEnds by
  velvet_vcgen [spotGhostStatementEnds] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotStatementShapedOtherAnnotation by
  velvet_vcgen [spotStatementShapedOtherAnnotation] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotShortAttributeSpellingGoes by
  velvet_vcgen [spotShortAttributeSpellingGoes] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotUnderscoredClangGoes by
  velvet_vcgen [spotUnderscoredClangGoes] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotC23MixedAttributeStays by
  velvet_vcgen [spotC23MixedAttributeStays] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)

prove_correct spotEmptyAttributeStays by
  velvet_vcgen [spotEmptyAttributeStays] with (expose_names; try finish)
  all_goals (subst_vars; pal_eval)
