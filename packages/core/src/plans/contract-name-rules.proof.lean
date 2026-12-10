import «contract-name-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isSpace by
  velvet_vcgen [isSpace] with (expose_names; try finish)

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with (expose_names; try finish)

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with (expose_names; try finish)

prove_correct isCapital by
  velvet_vcgen [isCapital] with (expose_names; try finish)

prove_correct isLineEnd by
  velvet_vcgen [isLineEnd] with (expose_names; try finish)

prove_correct ofKind by
  velvet_vcgen [ofKind] with (expose_names; try finish)

prove_correct runEndFrom by
  velvet_vcgen [runEndFrom] with (expose_names; try finish)

prove_correct runEnd by
  velvet_vcgen [runEnd] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.runEndFrom
    rcases invariant_2 with h | ⟨h1, h2⟩
    · simp [show ¬ i < s.length by omega]
    · subst h1
      simp [h2]
  case invariant_1 =>
    rw [← invariant_1]
    conv => rhs; unfold Pure.runEndFrom
    have hi : i < s.length := by rcases invariant_2 with h | ⟨h1, _⟩ <;> omega
    simp [hi, ← ensures_1, if_cond]

prove_correct spacesStartFrom by
  velvet_vcgen [spacesStartFrom] with (expose_names; try finish)

prove_correct spacesStart by
  velvet_vcgen [spacesStart] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.spacesStartFrom
    rcases invariant_2 with h | ⟨h1, h2⟩
    · simp [show i = 0 by omega]
    · subst h1
      simp [h2]
  case invariant_1 =>
    rw [← invariant_1]
    conv => rhs; unfold Pure.spacesStartFrom
    simp [show i > 0 by omega, ← ensures_1, if_cond]

prove_correct trimmedOf by
  velvet_vcgen [trimmedOf] with (expose_names; try finish)

prove_correct trimmed by
  velvet_vcgen [trimmed] with (expose_names; try finish)
  all_goals
    subst_vars
    rfl

prove_correct afterMarker by
  velvet_vcgen [afterMarker] with (expose_names; try finish)

prove_correct firstWord by
  velvet_vcgen [firstWord] with (expose_names; try finish)

prove_correct lemmaScriptClause by
  velvet_vcgen [lemmaScriptClause] with (expose_names; try finish)
  all_goals
    subst_vars
    simp_all [Pure.firstWord, Pure.afterMarker]

prove_correct closingFrom by
  velvet_vcgen [closingFrom] with (expose_names; try finish)

prove_correct parenthesized by
  velvet_vcgen [parenthesized] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    congr 1
    unfold Pure.closingFrom
    by_cases hj : j < text.length
    · have hc : JSString.slice text j (j + 1) = ")" ∧ depth ≤ 1 := by simpa [hj] using h_done_with
      simp [show ¬ j ≥ text.length by omega, hc.1, hc.2]
    · simp [show j ≥ text.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.closingFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff, decide_eq_false_iff_not] at h_loop
    have hj : ¬ j ≥ text.length := by omega
    simp only [hj, ite_false]
    split_ifs <;> simp_all

prove_correct macroCallAt by
  velvet_vcgen [macroCallAt] with (expose_names; try finish)

prove_correct palClausesFrom by
  velvet_vcgen [palClausesFrom] with (expose_names; try finish)

prove_correct palClauses by
  velvet_vcgen [palClauses] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.palClausesFrom
    simp [show p ≥ text.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.palClausesFrom
    simp only [show ¬ p ≥ text.length by omega, ite_false]
    subst_vars
    simp_all [Pure.macroCallAt]
  all_goals
    intro h1 h2
    exact absurd (if_cond_1 h1) h2

prove_correct verbatimCloseFrom by
  velvet_vcgen [verbatimCloseFrom] with (expose_names; try finish)

prove_correct verbatimClose by
  velvet_vcgen [verbatimClose] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.verbatimCloseFrom
    by_cases hi : i < s.length
    · simp only [hi, decide_true, Bool.true_and, Bool.not_eq_true', Bool.not_eq_false, Bool.and_eq_true,
        decide_eq_true_eq] at h_done_with
      simp [hi, show ¬ i ≥ s.length by omega, h_done_with.1, h_done_with.2]
    · simp [hi, show i ≥ s.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.verbatimCloseFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_iff,
      decide_eq_false_iff_not] at h_loop
    simp only [show ¬ i ≥ s.length by omega, ite_false]
    split_ifs <;> simp_all

prove_correct plainCloseFrom by
  velvet_vcgen [plainCloseFrom] with (expose_names; try finish)

prove_correct plainClose by
  velvet_vcgen [plainClose] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.plainCloseFrom
    by_cases hi : i < s.length
    · simp only [hi, decide_true, Bool.true_and, decide_eq_true_eq, not_not] at h_done_with
      simp [hi, show ¬ i ≥ s.length by omega, h_done_with]
    · simp [hi, show i ≥ s.length by omega]
  case invariant_1 =>
    rw [← invariant_1]
    conv => rhs; unfold Pure.plainCloseFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp [show ¬ i ≥ s.length by omega, h_loop.2, if_cond]
  case invariant_1 =>
    rw [← invariant_1]
    conv => rhs; unfold Pure.plainCloseFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop if_cond_1
    simp only [not_not] at if_cond
    simp_all [show ¬ i ≥ s.length by omega]
  case invariant_1 =>
    rw [← invariant_1]
    have hs : Pure.plainCloseFrom s s.length = s.length := by unfold Pure.plainCloseFrom; simp
    rw [hs]
    unfold Pure.plainCloseFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp only [not_not] at if_cond
    simp only [decide_eq_true_eq] at if_cond_1
    subst_vars
    simp_all [show ¬ i ≥ s.length by omega]
  case invariant_1 =>
    rw [← invariant_1]
    have hs : Pure.plainCloseFrom s s.length = s.length := by unfold Pure.plainCloseFrom; simp
    rw [hs]
    unfold Pure.plainCloseFrom
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    simp only [not_not] at if_cond
    simp only [decide_eq_true_eq] at if_cond_1
    simp [show ¬ i ≥ s.length by omega, if_cond, if_cond_1]

prove_correct csharpStringsFrom by
  velvet_vcgen [csharpStringsFrom] with (expose_names; try finish)

prove_correct csharpStrings by
  velvet_vcgen [csharpStrings] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.csharpStringsFrom
    simp [show p ≥ s.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.csharpStringsFrom
    simp only [show ¬ p ≥ s.length by omega, ite_false]
    subst_vars
    split_ifs at * <;> simp_all

prove_correct unpairedFrom by
  velvet_vcgen [unpairedFrom] with (expose_names; try finish)

prove_correct verbatimText by
  velvet_vcgen [verbatimText] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.unpairedFrom
    simp [show i ≥ raw.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.unpairedFrom
    simp [show ¬ i ≥ raw.length by omega, if_cond]

prove_correct attributeNameOf by
  velvet_vcgen [attributeNameOf] with (expose_names; try finish)

prove_correct attributeName by
  velvet_vcgen [attributeName] with (expose_names; try finish)
  all_goals
    subst_vars
    simp [Pure.attributeNameOf]

prove_correct takesClauses by
  velvet_vcgen [takesClauses] with (expose_names; try finish)

prove_correct isTypeNameOf by
  velvet_vcgen [isTypeNameOf] with (expose_names; try finish)

prove_correct isTypeName by
  velvet_vcgen [isTypeName] with (expose_names)
  all_goals
    simp only [Pure.isTypeNameOf]
    rw [← ensures_1]
    clear ensures_1
    simp only [Bool.decide_and, Bool.decide_eq_true, ge_iff_le]
  · simp [show ¬ 1 ≤ a.length by omega]
  · rw [← ensures_1_1]
    cases a_1 <;> simp_all
  · have h1 : 1 ≤ a.length := by omega
    rw [← ensures_1_1, ← ensures_1_2]
    cases a_1 <;> simp_all

prove_correct callReaches by
  velvet_vcgen [callReaches] with (expose_names; try finish)

prove_correct boldFrom by
  velvet_vcgen [boldFrom] with (expose_names; try finish)

prove_correct boldTexts by
  velvet_vcgen [boldTexts] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.boldFrom
    simp [show i ≥ text.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.boldFrom
    simp only [show ¬ i ≥ text.length by omega, ite_false]
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Bool.not_eq_true] at *
    split_ifs <;> simp_all

prove_correct codeFrom by
  velvet_vcgen [codeFrom] with (expose_names; try finish)

prove_correct codeSpans by
  velvet_vcgen [codeSpans] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_1]
    unfold Pure.codeFrom
    simp [show i ≥ text.length by omega]
  all_goals
    rw [← invariant_1]
    conv => rhs; unfold Pure.codeFrom
    simp only [show ¬ i ≥ text.length by omega, ite_false]
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at *
    split_ifs <;> simp_all

prove_correct wordFrom by
  velvet_vcgen [wordFrom] with (expose_names; try finish)

prove_correct hasWord by
  velvet_vcgen [hasWord] with (expose_names; try finish)
  case ensures_1 =>
    have h : Pure.wordFrom span name i = false := by
      unfold Pure.wordFrom
      simp [show i > span.length by omega]
    simp only [h] at invariant_1
    cases hit <;> simp_all
  all_goals
    rw [← invariant_1]
    conv => rhs; rhs; unfold Pure.wordFrom
    simp only [show ¬ i > span.length by omega, ite_false]
    split_ifs at * <;> simp_all

prove_correct anyWordFrom by
  velvet_vcgen [anyWordFrom] with (expose_names; try finish)

prove_correct explainedFrom by
  velvet_vcgen [explainedFrom] with (expose_names; try finish)

prove_correct showsInCode by
  velvet_vcgen [showsInCode] with (expose_names; try finish)
  case ensures_1 =>
    subst_vars
    cases hit
    · have hm : ¬ m < (Pure.codeFrom term 0 false 0 #[]).size := by simpa using h_done_with
      have h : Pure.anyWordFrom (Pure.codeFrom term 0 false 0 #[]) name m = false := by
        unfold Pure.anyWordFrom
        simp [show m ≥ (Pure.codeFrom term 0 false 0 #[]).size by omega]
      simp_all
    · simp_all
  all_goals
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    obtain ⟨hm, hh⟩ := h_loop
    subst hh
    rw [← invariant_2]
    conv => rhs; rhs; unfold Pure.anyWordFrom
    simp only [show ¬ m ≥ a.size by omega, ite_false]
    subst_vars
    simp_all
    try tauto

prove_correct explained by
  velvet_vcgen [explained] with (expose_names; try finish)
  case ensures_1 =>
    cases hit
    · have hk : ¬ k < terms.size := by simpa using h_done_with
      have h : Pure.explainedFrom terms name k = false := by
        unfold Pure.explainedFrom
        simp [show k ≥ terms.size by omega]
      simp_all
    · simp_all
  all_goals
    simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    obtain ⟨hk, hh⟩ := h_loop
    subst hh
    rw [← invariant_1]
    conv => rhs; rhs; unfold Pure.explainedFrom
    simp only [show ¬ k ≥ terms.size by omega, ite_false]
    subst_vars
    simp_all
    try tauto

prove_correct unexplainedFrom by
  velvet_vcgen [unexplainedFrom] with (expose_names; try finish)

prove_correct unexplained by
  velvet_vcgen [unexplained] with (expose_names; try finish)
  case ensures_1 =>
    rw [← invariant_2]
    unfold Pure.unexplainedFrom
    simp [show k ≥ names.size by omega]
  all_goals
    have hk : k < names.size := by omega
    have hx : names.extract 0 (k + 1) = (names.extract 0 k).push names[k] := Array.extract_succ_right (by omega) hk
    have hn : names[k]! = names[k] := getElem!_pos names k hk
    have h3k := invariant_3 names[k]
    simp only [hn] at *
  case invariant_3 =>
    intro x
    have h3 := invariant_3 x
    rw [hx]
    simp only [Array.contains_iff_mem, Array.mem_push] at h3 ⊢
    tauto
  case invariant_3 =>
    intro x
    have h3 := invariant_3 x
    rw [hx]
    simp only [Array.contains_iff_mem, Array.mem_push] at h3 ⊢
    tauto
  case invariant_3 =>
    intro x
    have h3 := invariant_3 x
    have hm : met.contains names[k] = true := by simpa using if_cond
    rw [hx]
    simp only [Array.contains_iff_mem, Array.mem_push] at h3 hm ⊢
    constructor
    · intro h
      exact Or.inl (h3.mp h)
    · rintro (h | h)
      · exact h3.mpr h
      · rw [h]
        exact hm
  all_goals
    rw [← invariant_2]
    conv => rhs; unfold Pure.unexplainedFrom
    simp only [show ¬ k ≥ names.size by omega, ite_false]
    subst_vars
    simp_all

prove_correct spotTrimEverySpace by
  velvet_vcgen [spotTrimEverySpace] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotTrimKeepsInside by
  velvet_vcgen [spotTrimKeepsInside] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotEnsuresClause by
  velvet_vcgen [spotEnsuresClause] with (expose_names; try finish)
  all_goals
    have hread : a.read = true := ensures_1.mpr (by decide +kernel)
    first
      | exact hread
      | (rw [ensures_2 hread]; decide +kernel)

prove_correct spotKeywordWholeWord by
  velvet_vcgen [spotKeywordWholeWord] with (expose_names; try finish)
  all_goals
    have hread : ¬ a.read = true := fun h => absurd (ensures_1.mp h) (by decide +kernel)
    first
      | exact hread
      | exact ensures_3 hread

prove_correct spotPrefixInsideNotClause by
  velvet_vcgen [spotPrefixInsideNotClause] with (expose_names; try finish)
  all_goals
    exact fun h => absurd (ensures_1.mp h) (by decide +kernel)

prove_correct spotTypeNotClause by
  velvet_vcgen [spotTypeNotClause] with (expose_names; try finish)
  all_goals
    exact fun h => absurd (ensures_1.mp h) (by decide +kernel)

prove_correct spotPalNested by
  velvet_vcgen [spotPalNested] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPalWholeName by
  velvet_vcgen [spotPalWholeName] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPalUnclosed by
  velvet_vcgen [spotPalUnclosed] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPalTwoCalls by
  velvet_vcgen [spotPalTwoCalls] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPalCapitalName by
  velvet_vcgen [spotPalCapitalName] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPalNoName by
  velvet_vcgen [spotPalNoName] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotCsharpStrings by
  velvet_vcgen [spotCsharpStrings] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotVerbatimLastPair by
  velvet_vcgen [spotVerbatimLastPair] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotPlainLineEnd by
  velvet_vcgen [spotPlainLineEnd] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotVerbatimText by
  velvet_vcgen [spotVerbatimText] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotAttributeName by
  velvet_vcgen [spotAttributeName] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotOtherNamespace by
  velvet_vcgen [spotOtherNamespace] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotTakesClauses by
  velvet_vcgen [spotTakesClauses] with (expose_names; try finish)
  all_goals
    have hv : Pure.attributeNameOf "PalLang.Ensures" "PalLang" = "Ensures" := by decide +kernel
    simpa [hv] using ensures_1

prove_correct spotOtherNamespaceNoClauses by
  velvet_vcgen [spotOtherNamespaceNoClauses] with (expose_names; try finish)
  all_goals
    have hv : Pure.attributeNameOf "Other.Requires" "PalLang" = "Other.Requires" := by decide +kernel
    simpa [hv] using ensures_1

prove_correct spotCsharpThroughType by
  velvet_vcgen [spotCsharpThroughType] with (expose_names; try finish)
  all_goals
    have hv : Pure.isTypeNameOf "Specs" = true := by decide +kernel
    simpa [hv] using ensures_2 rfl

prove_correct spotCsharpThroughObject by
  velvet_vcgen [spotCsharpThroughObject] with (expose_names; try finish)
  all_goals
    have hv : Pure.isTypeNameOf "s" = false := by decide +kernel
    simpa [hv] using ensures_2 rfl

prove_correct spotVerusFreeCallMethod by
  velvet_vcgen [spotVerusFreeCallMethod] with (expose_names; try finish)

prove_correct spotLemmaScriptMethodCall by
  velvet_vcgen [spotLemmaScriptMethodCall] with (expose_names; try finish)

prove_correct spotVerusMethodCallMethod by
  velvet_vcgen [spotVerusMethodCallMethod] with (expose_names; try finish)

prove_correct spotVerusFreeCallFree by
  velvet_vcgen [spotVerusFreeCallFree] with (expose_names; try finish)

prove_correct spotVerusMethodCallFree by
  velvet_vcgen [spotVerusMethodCallFree] with (expose_names; try finish)

prove_correct spotCsharpBareCallMethod by
  velvet_vcgen [spotCsharpBareCallMethod] with (expose_names; try finish)

prove_correct spotLemmaScriptFreeCall by
  velvet_vcgen [spotLemmaScriptFreeCall] with (expose_names; try finish)

prove_correct spotPalFreeCallMethod by
  velvet_vcgen [spotPalFreeCallMethod] with (expose_names; try finish)

prove_correct spotCsharpObjectCallMethod by
  velvet_vcgen [spotCsharpObjectCallMethod] with (expose_names; try finish)
  all_goals
    have hv : Pure.isTypeNameOf "s" = false := by decide +kernel
    simpa [hv] using ensures_2 rfl

prove_correct spotCsharpTypeCallMethod by
  velvet_vcgen [spotCsharpTypeCallMethod] with (expose_names; try finish)
  all_goals
    have hv : Pure.isTypeNameOf "Specs" = true := by decide +kernel
    simpa [hv] using ensures_2 rfl

prove_correct spotBoldTexts by
  velvet_vcgen [spotBoldTexts] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotExplainedInCode by
  velvet_vcgen [spotExplainedInCode] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotLongerWordNotExplained by
  velvet_vcgen [spotLongerWordNotExplained] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotTermIsName by
  velvet_vcgen [spotTermIsName] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel

prove_correct spotUnexplainedOnce by
  velvet_vcgen [spotUnexplainedOnce] with (expose_names; try finish)
  all_goals
    subst_vars
    decide +kernel
