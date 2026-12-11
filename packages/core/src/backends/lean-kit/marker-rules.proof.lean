import «marker-rules.def»
import «marker-rules.spec»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false

prove_correct isWordCharacter by
  velvet_vcgen [isWordCharacter] with finish

prove_correct isNameCharacter by
  velvet_vcgen [isNameCharacter] with finish

prove_correct isDigit by
  velvet_vcgen [isDigit] with finish

prove_correct isBaseDigit by
  velvet_vcgen [isBaseDigit] with finish

prove_correct isHalf by
  velvet_vcgen [isHalf] with finish

prove_correct isLetterLike by
  velvet_vcgen [isLetterLike] with finish

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with finish

prove_correct isNameRest by
  velvet_vcgen [isNameRest] with finish

prove_correct numberWord by
  velvet_vcgen [numberWord] with finish

prove_correct interpolates by
  velvet_vcgen [interpolates] with finish

prove_correct codeStep by
  velvet_vcgen [codeStep] with finish

prove_correct lexStep by
  velvet_vcgen [lexStep] with finish

prove_correct lexStateAt by
  velvet_vcgen [lexStateAt] with finish

prove_correct blankCharacter by
  velvet_vcgen [blankCharacter] with finish

prove_correct blankLean by
  velvet_vcgen [blankLean] with (expose_names; try finish)
  · rfl
  · rw [MarkerRules.lexStateAt_zero]
  · have hi : i = source.length := by omega
    subst hi
    intro k hk
    rw [invariant_4 k hk, MarkerRules.blankCharacter_newline]
  · rw [String.length_append, invariant_2, ensures_1,
      MarkerRules.blankCharacter_length _ _ _ (MarkerRules.slice_one_length source i h_loop)]
  · rw [ensures_1_1, invariant_3, MarkerRules.lexStateAt_succ]
  · intro k hk
    have ha : a.length = 1 := by
      rw [ensures_1]; exact MarkerRules.blankCharacter_length _ _ _ (MarkerRules.slice_one_length source i h_loop)
    by_cases hki : k < i
    · rw [MarkerRules.slice_append_left out a k (by omega), invariant_4 k hki]
    · have : k = i := by omega
      subst this
      rw [← invariant_2, MarkerRules.slice_append_right out a ha, ensures_1, invariant_3, invariant_2]

prove_correct braceCharacter by
  velvet_vcgen [braceCharacter] with finish

prove_correct stringBraces by
  velvet_vcgen [stringBraces] with (expose_names; try finish)
  · rfl
  · rw [MarkerRules.lexStateAt_zero]
  · have hi : i = source.length := by omega
    subst hi
    intro k hk
    rw [invariant_4 k hk, MarkerRules.braceCharacter_newline]
  · rw [String.length_append, invariant_2, ensures_1,
      MarkerRules.braceCharacter_length _ _]
  · rw [ensures_1_1, invariant_3, MarkerRules.lexStateAt_succ]
  · intro k hk
    have ha : a.length = 1 := by
      rw [ensures_1]; exact MarkerRules.braceCharacter_length _ _
    by_cases hki : k < i
    · rw [MarkerRules.slice_append_left out a k (by omega), invariant_4 k hki]
    · have : k = i := by omega
      subst this
      rw [← invariant_2, MarkerRules.slice_append_right out a ha, ensures_1, invariant_3, invariant_2]

prove_correct nameEnd by
  velvet_vcgen [nameEnd] with finish

prove_correct wordStartsAt by
  velvet_vcgen [wordStartsAt] with finish

prove_correct wordEnd by
  velvet_vcgen [wordEnd] with (expose_names; try finish)
  all_goals first
    | rw [← invariant_2, MarkerRules.nameEnd_stop line «end» (fun h => h_done_with (invariant_3.mpr h))]
    | obtain ⟨h1, h2⟩ := invariant_3.mp h_loop
      rw [← invariant_2, MarkerRules.nameEnd_step line «end» h1 h2]

prove_correct watchedWords by
  velvet_vcgen [watchedWords] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, Bool.not_eq_true'] at if_cond_1
    intro j hj
    simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil, Nat.zero_add] at hj
    by_cases hjs : j < found.size
    · rw [show ({ toList := [JSString.slice line (↑i) a_1] } : Array String) = #[JSString.slice line (↑i) a_1] from rfl,
        MarkerRules.append_getElem!_left _ _ _ hjs]
      exact invariant_3 j hjs
    · have : j = found.size := by omega
      subst this
      rw [show ({ toList := [JSString.slice line (↑i) a_1] } : Array String) = #[JSString.slice line (↑i) a_1] from rfl,
        MarkerRules.append_getElem!_last]
      exact if_cond_1.1
  · simp only [Bool.and_eq_true, Bool.not_eq_true'] at if_cond_1
    intro j hj m hm
    simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil, Nat.zero_add] at hj
    rw [show ({ toList := [JSString.slice line (↑i) a_1] } : Array String) = #[JSString.slice line (↑i) a_1] from rfl,
      MarkerRules.append_getElem!_left _ _ m (by omega)]
    by_cases hjs : j < found.size
    · rw [MarkerRules.append_getElem!_left _ _ _ hjs]
      exact invariant_4 j hjs m hm
    · have : j = found.size := by omega
      subst this
      rw [MarkerRules.append_getElem!_last]
      intro heq
      have := MarkerRules.contains_of_getElem! found m hm
      rw [heq, if_cond_1.2] at this
      exact Bool.false_ne_true this

prove_correct spaceEnd by
  velvet_vcgen [spaceEnd] with finish

prove_correct spacesEnd by
  velvet_vcgen [spacesEnd] with (expose_names; try finish)
  · rw [← invariant_2, MarkerRules.spaceEnd_stop line spaces «end» (fun h => h_done_with (by simp [h.1, h.2]))]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, MarkerRules.spaceEnd_step line spaces «end» h_loop.1 h_loop.2]

prove_correct keywordAt by
  velvet_vcgen [keywordAt] with finish

prove_correct instanceAfterAt by
  velvet_vcgen [instanceAfterAt] with finish

prove_correct instanceFollows by
  velvet_vcgen [instanceFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    unfold Pure.instanceAfterAt Pure.keywordAt
    generalize Pure.spaceEnd line (p + keyword.length) spaces = e at *
    by_cases h1 : JSString.slice line (↑p) (↑p + ↑keyword.length) = keyword <;> by_cases h2 : p = 0 <;>
      by_cases h3 : (↑p + ↑keyword.length : Int) < e <;> by_cases h4 : JSString.slice line e (e + 8) = "instance" <;>
      (try simp_all) <;> exact absurd h3 (Int.not_lt.mpr if_cond_3)

prove_correct usesLocalInstance by
  velvet_vcgen [usesLocalInstance] with finish

prove_correct watchedOptionAt by
  velvet_vcgen [watchedOptionAt] with finish

prove_correct setOptionAt by
  velvet_vcgen [setOptionAt] with finish

prove_correct setOptionFollows by
  velvet_vcgen [setOptionFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    have h10 : "set_option".length = 10 := rfl
    unfold Pure.setOptionAt Pure.keywordAt
    simp only [h10] at *
    generalize Pure.spaceEnd line (p + 10) spaces = e at *
    by_cases h1 : JSString.slice line (↑p) (↑p + 10) = "set_option" <;> by_cases h2 : p = 0 <;>
      by_cases h3 : (↑p + 10 : Int) < e <;> (try simp_all) <;> exact absurd h3 (Int.not_lt.mpr if_cond_3)

prove_correct usesSetOption by
  velvet_vcgen [usesSetOption] with finish

prove_correct hasHiddenCharacter by
  velvet_vcgen [hasHiddenCharacter] with finish

prove_correct dotRawCharacter by
  velvet_vcgen [dotRawCharacter] with finish

prove_correct dotRaws by
  velvet_vcgen [dotRaws] with (expose_names; try finish)
  · rfl
  · rw [MarkerRules.lexStateAt_zero]
  · have hi : i = source.length := by omega
    subst hi
    intro k hk
    rw [invariant_4 k hk, MarkerRules.dotRawCharacter_newline]
  · rw [String.length_append, invariant_2, ensures_1, MarkerRules.dotRawCharacter_length]
  · rw [ensures_1_1, invariant_3, MarkerRules.lexStateAt_succ]
  · intro k hk
    have ha : a.length = 1 := by
      rw [ensures_1]; exact MarkerRules.dotRawCharacter_length _ _ _ _
    by_cases hki : k < i
    · rw [MarkerRules.slice_append_left out a k (by omega), invariant_4 k hki]
    · have : k = i := by omega
      subst this
      rw [← invariant_2, MarkerRules.slice_append_right out a ha, ensures_1, invariant_3, invariant_2]

set_option maxRecDepth 8000 in
prove_correct spotDotRawMarked by
  velvet_vcgen [spotDotRawMarked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("f (x).r\"\" s.1.r\"\" ?.r#\"\"#" : String).length = 25 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 ∨ k = 15 ∨ k = 16 ∨ k = 17 ∨ k = 18 ∨ k = 19 ∨ k = 20 ∨ k = 21 ∨ k = 22 ∨ k = 23 ∨ k = 24 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.dotRawCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

set_option maxRecDepth 8000 in
prove_correct spotDotRawAfterNameIsNone by
  velvet_vcgen [spotDotRawAfterNameIsNone] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("Foo.r\"a\" x?.r\"b\" «a».r\"c\"" : String).length = 25 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 ∨ k = 15 ∨ k = 16 ∨ k = 17 ∨ k = 18 ∨ k = 19 ∨ k = 20 ∨ k = 21 ∨ k = 22 ∨ k = 23 ∨ k = 24 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.dotRawCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotLineCommentBlanked by
  velvet_vcgen [spotLineCommentBlanked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("x -- sorry\ny" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotNestedBlockBlanked by
  velvet_vcgen [spotNestedBlockBlanked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("/- a /- b -/ sorry -/x" : String).length = 22 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 ∨ k = 15 ∨ k = 16 ∨ k = 17 ∨ k = 18 ∨ k = 19 ∨ k = 20 ∨ k = 21 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotStringBlanked by
  velvet_vcgen [spotStringBlanked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s := \"sorry\"" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotStringGapKeepsLine by
  velvet_vcgen [spotStringGapKeepsLine] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("\"a\\\nb\"\nsorry" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotOpenThenSlashStaysOpen by
  velvet_vcgen [spotOpenThenSlashStaysOpen] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("/-/ sorry" : String).length = 9 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotWatchedWordUsed by
  velvet_vcgen [spotWatchedWordUsed] with (expose_names; try finish)
  have h := ensures_1 0 (by decide)
  simp only [show (#["sorry", "admit", "axiom"] : Array String)[0]! = "sorry" from rfl] at h
  refine h.mpr ⟨10, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.nameEnd, JSString.slice]

prove_correct spotUnusedWordNotReported by
  velvet_vcgen [spotUnusedWordNotReported] with (expose_names; try finish)
  have h := ensures_1 1 (by decide)
  simp only [show (#["sorry", "admit", "axiom"] : Array String)[1]! = "admit" from rfl] at h
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("axiom a : sorry = sorry" : String).length = 23 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 ∨ p = 17 ∨ p = 18 ∨ p = 19 ∨ p = 20 ∨ p = 21 ∨ p = 22 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.nameEnd, JSString.slice] at hw

prove_correct spotLongerNamesNotReported by
  velvet_vcgen [spotLongerNamesNotReported] with (expose_names; try finish)
  have h := ensures_1 0 (by decide)
  simp only [show (#["sorry"] : Array String)[0]! = "sorry" from rfl] at h
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("Foo.sorry «sorry» sorry' x_sorry sorry_x" : String).length = 40 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 ∨ p = 17 ∨ p = 18 ∨ p = 19 ∨ p = 20 ∨ p = 21 ∨ p = 22 ∨ p = 23 ∨ p = 24 ∨ p = 25 ∨ p = 26 ∨ p = 27 ∨ p = 28 ∨ p = 29 ∨ p = 30 ∨ p = 31 ∨ p = 32 ∨ p = 33 ∨ p = 34 ∨ p = 35 ∨ p = 36 ∨ p = 37 ∨ p = 38 ∨ p = 39 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.nameEnd, JSString.slice] at hw

prove_correct spotLocalInstance by
  velvet_vcgen [spotLocalInstance] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.instanceAfterAt, Pure.keywordAt, Pure.spaceEnd, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotScopedInstance by
  velvet_vcgen [spotScopedInstance] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.instanceAfterAt, Pure.keywordAt, Pure.spaceEnd, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotLocalInstancesIsNone by
  velvet_vcgen [spotLocalInstancesIsNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("local instances" : String).length = 15 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isWordCharacter, Pure.instanceAfterAt, Pure.keywordAt, Pure.spaceEnd, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotNonlocalIsNone by
  velvet_vcgen [spotNonlocalIsNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("nonlocal instance" : String).length = 17 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) at hw

prove_correct spotSetOptionMaxRecDepth by
  velvet_vcgen [spotSetOptionMaxRecDepth] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice]

prove_correct spotSetOptionTraceIsNone by
  velvet_vcgen [spotSetOptionTraceIsNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("set_option trace.Meta true" : String).length = 26 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 ∨ p = 17 ∨ p = 18 ∨ p = 19 ∨ p = 20 ∨ p = 21 ∨ p = 22 ∨ p = 23 ∨ p = 24 ∨ p = 25 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice] at hw

prove_correct spotSetOptionNoSpaceIsNone by
  velvet_vcgen [spotSetOptionNoSpaceIsNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("set_optionmaxRecDepth" : String).length = 21 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 ∨ p = 17 ∨ p = 18 ∨ p = 19 ∨ p = 20 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice] at hw

prove_correct spotHiddenCharacter by
  velvet_vcgen [spotHiddenCharacter] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true})

prove_correct spotNoHiddenCharacter by
  velvet_vcgen [spotNoHiddenCharacter] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("ab" : String).length = 2 := by decide
  have hp' : p = 0 ∨ p = 1 := by omega
  rcases hp' with rfl | rfl <;> simp (config := {decide := true}) at hw

prove_correct spotMinusIsCode by
  velvet_vcgen [spotMinusIsCode] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1])
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("a-b sorry" : String).length = 9 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotEmptyStringThenCode by
  velvet_vcgen [spotEmptyStringThenCode] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1])
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("\"\" sorry" : String).length = 8 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotEscapedQuoteStaysInString by
  velvet_vcgen [spotEscapedQuoteStaysInString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("\"a\\\"sorry\" x" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCharLiteralHoldsQuote by
  velvet_vcgen [spotCharLiteralHoldsQuote] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("c := '\"' sorry" : String).length = 14 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotRawStringBackslash by
  velvet_vcgen [spotRawStringBackslash] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("r\"\\\" sorry" : String).length = 10 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotRawStringHashes by
  velvet_vcgen [spotRawStringHashes] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("r#\"a\"b\"# sorry" : String).length = 14 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotPrimeGoesOnName by
  velvet_vcgen [spotPrimeGoesOnName] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("x'\"a\" sorry" : String).length = 11 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotEscapeLiteralThenName by
  velvet_vcgen [spotEscapeLiteralThenName] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("f '\\n'sorry" : String).length = 11 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotNumberThenCharLiteral by
  velvet_vcgen [spotNumberThenCharLiteral] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("1'\"' sorry" : String).length = 10 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotGuillemetNameHoldsQuote by
  velvet_vcgen [spotGuillemetNameHoldsQuote] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("«a\"b» sorry" : String).length = 11 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotHexEscapeLiteral by
  velvet_vcgen [spotHexEscapeLiteral] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("'\\x41'sorry" : String).length = 11 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotQualifiedNameThenString by
  velvet_vcgen [spotQualifiedNameThenString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("Foo.r\"\\\"\" sorry" : String).length = 15 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotGuillemetQualifiedThenString by
  velvet_vcgen [spotGuillemetQualifiedThenString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("«a».r\"\\\"\" sorry" : String).length = 15 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotNameLiteralThenString by
  velvet_vcgen [spotNameLiteralThenString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("`r\"\\\"\" sorry" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotDotNameThenString by
  velvet_vcgen [spotDotNameThenString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("(x).r\"\\\"\" sorry" : String).length = 15 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotFieldIndexThenName by
  velvet_vcgen [spotFieldIndexThenName] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s.1.r\"\\\"\" x" : String).length = 11 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotDotDotThenRawString by
  velvet_vcgen [spotDotDotThenRawString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("..r#\"\\\"# x" : String).length = 10 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotInterpolatedHoleString by
  velvet_vcgen [spotInterpolatedHoleString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s!\"{\"\\\"\"}\" x" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotInterpolatingNames by
  velvet_vcgen [spotInterpolatingNames] with (expose_names; try finish)
  all_goals (simp (config := {decide := true}) [Pure.spotInterpolatingNames, Pure.interpolates, JSString.slice])

prove_correct spotEscapedBraceIsText by
  velvet_vcgen [spotEscapedBraceIsText] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s!\"\\{\" x" : String).length = 8 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotPlainBraceMarked by
  velvet_vcgen [spotPlainBraceMarked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("f \"{\" x" : String).length = 7 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.braceCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotInterpolatedBraceUnmarked by
  velvet_vcgen [spotInterpolatedBraceUnmarked] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s!\"{x}\"" : String).length = 7 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.braceCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCommentKeepsInterpolation by
  velvet_vcgen [spotCommentKeepsInterpolation] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s!--\n\"{\"\\\"\"}\"x" : String).length = 14 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.braceCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotNameLiteralIsPlain by
  velvet_vcgen [spotNameLiteralIsPlain] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("`s! \"{\" x" : String).length = 9 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotGuillemetQualifierIsPlain by
  velvet_vcgen [spotGuillemetQualifierIsPlain] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("«a».s! \"{\" x" : String).length = 12 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

set_option maxRecDepth 8000 in
prove_correct spotRawStringThenString by
  velvet_vcgen [spotRawStringThenString] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("r#\"\\\"#\"x\" sorry" : String).length = 15 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 ∨ k = 14 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

set_option maxRecDepth 8000 in
prove_correct spotHoleRawStringClosesHole by
  velvet_vcgen [spotHoleRawStringClosesHole] with (expose_names; try finish)
  apply MarkerRules.eq_of_slices _ _ (by rw [ensures_1]; decide)
  intro k hk
  rw [ensures_1] at hk
  rw [ensures_3 k hk]
  have hn : ("s!\"{r#\"\\\"#}\" x" : String).length = 14 := by decide
  have hk' : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 ∨ k = 8 ∨ k = 9 ∨ k = 10 ∨ k = 11 ∨ k = 12 ∨ k = 13 := by omega
  rcases hk' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
    simp (config := {decide := true}) [Pure.blankCharacter, Pure.lexStateAt, Pure.lexStep, Pure.codeStep, Pure.numberWord, Pure.interpolates, Pure.isHalf, Pure.isNameStart, Pure.isNameRest, Pure.isLetterLike, Pure.isDigit, Pure.isBaseDigit, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotWordAtLineStart by
  velvet_vcgen [spotWordAtLineStart] with (expose_names; try finish)
  have h := ensures_1 0 (by decide)
  simp only [show (#["sorry"] : Array String)[0]! = "sorry" from rfl] at h
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.nameEnd, JSString.slice]

prove_correct spotLetterOrDigitBesideIsNone by
  velvet_vcgen [spotLetterOrDigitBesideIsNone] with (expose_names; try finish)
  have h := ensures_1 0 (by decide)
  simp only [show (#["sorry"] : Array String)[0]! = "sorry" from rfl] at h
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("Xsorry 0sorry sorryX sorry0" : String).length = 27 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 ∨ p = 15 ∨ p = 16 ∨ p = 17 ∨ p = 18 ∨ p = 19 ∨ p = 20 ∨ p = 21 ∨ p = 22 ∨ p = 23 ∨ p = 24 ∨ p = 25 ∨ p = 26 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.nameEnd, JSString.slice] at hw

prove_correct spotDigitStartsNoWord by
  velvet_vcgen [spotDigitStartsNoWord] with (expose_names; try finish)
  have h := ensures_1 0 (by decide)
  simp only [show (#["1sorry"] : Array String)[0]! = "1sorry" from rfl] at h
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("1sorry" : String).length = 6 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) at hw

prove_correct spotLocalInstanceAtLineEnd by
  velvet_vcgen [spotLocalInstanceAtLineEnd] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.instanceAfterAt, Pure.keywordAt, Pure.spaceEnd, JSString.slice, JSString.indexOf]

prove_correct spotSetOptionSkipKernelTC by
  velvet_vcgen [spotSetOptionSkipKernelTC] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice]

prove_correct spotSetOptionAutoImplicit by
  velvet_vcgen [spotSetOptionAutoImplicit] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice]

prove_correct spotSetOptionPp by
  velvet_vcgen [spotSetOptionPp] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice]

prove_correct spotSetOptionLinter by
  velvet_vcgen [spotSetOptionLinter] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.keywordAt, Pure.spaceEnd, Pure.setOptionAt, Pure.watchedOptionAt, JSString.slice]
