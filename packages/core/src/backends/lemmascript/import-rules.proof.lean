import «import-rules.def»
import «import-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct encloses by
  velvet_vcgen [encloses] with (expose_names; try finish)
  exact ImportRules.encloses_pure specifier head tail

prove_correct hasSuffix by
  velvet_vcgen [hasSuffix] with (expose_names; try finish)
  simp [Pure.hasSuffix]

prove_correct isRelativeSpecifier by
  velvet_vcgen [isRelativeSpecifier] with (expose_names; try finish)
  simp [Pure.isRelativeSpecifier]

prove_correct isTypeScriptPath by
  velvet_vcgen [isTypeScriptPath] with (expose_names; try finish)
  simp [Pure.isTypeScriptPath]

prove_correct compiledSource by
  velvet_vcgen [compiledSource] with (expose_names; try finish)
  all_goals (unfold Pure.compiledSource; split <;> simp_all)
  all_goals
    rename_i h
    by_cases hl : 2 ≤ path.length
    · exact h hl
    · simp only [Pure.hasSuffix, decide_eq_false_iff_not, not_and]
      have l1 : ".js".length = 3 := rfl
      have l2 : ".mjs".length = 4 := rfl
      have l3 : ".cjs".length = 4 := rfl
      refine ⟨?_, ?_, ?_⟩ <;> intro hh <;> omega

prove_correct fillTarget by
  velvet_vcgen [fillTarget] with (expose_names; try finish)
  all_goals (unfold Pure.fillTarget; dsimp only; split_ifs <;> simp_all)

prove_correct staysInRoot by
  velvet_vcgen [staysInRoot] with (expose_names; try finish)
  simp only [Pure.staysInRoot, decide_eq_true_eq]
  constructor
  · rintro ⟨hne, hin, hnm⟩
    have := (insideFolder_spec within isAbsolute).1 hin
    rcases this with h | ⟨ha, h1, h2, h3⟩
    · exact absurd h hne
    · exact ⟨hne, by simpa using ha, h1, h2, h3, by simpa using hnm⟩
  · rintro ⟨hne, ha, h1, h2, h3, hnm⟩
    refine ⟨hne, (insideFolder_spec within isAbsolute).2 (Or.inr ⟨by simpa using ha, h1, h2, h3⟩), by simpa using hnm⟩

prove_correct splitAtStar by
  velvet_vcgen [splitAtStar] with (expose_names; try finish)
  all_goals
    obtain ⟨h1, h2, h3, h4, h5⟩ := ImportRules.pure_split text
    first | exact h1 | exact h2 | exact h3 | exact h4 | exact h5

prove_correct hasNodeModulesSegment by
  velvet_vcgen [hasNodeModulesSegment] with (expose_names; try finish)
  simp only [Pure.hasNodeModulesSegment, decide_eq_true_eq]
  exact ImportRules.node_modules_iff path separator

prove_correct chooseAlias by
  velvet_vcgen [chooseAlias]
  all_goals expose_names
  all_goals (try (guard_hyp a; obtain ⟨D1, D2, D3⟩ := ImportRules.determined keys[i]! a ⟨ensures_1, ensures_2, ensures_3, ensures_4, ensures_5⟩))
  all_goals (try (guard_hyp a_1; have E : a_1 = Pure.encloses specifier a.head a.tail := (by rw [Bool.eq_iff_iff, ensures_1_1, ImportRules.encloses_pure])))
  all_goals grind
