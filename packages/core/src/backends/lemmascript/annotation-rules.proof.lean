import «annotation-rules.def»
import «annotation-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isWordCharacter by
  velvet_vcgen [isWordCharacter] with finish

prove_correct upperWordCharacter by
  velvet_vcgen [upperWordCharacter] with finish

prove_correct camelFrom by
  velvet_vcgen [camelFrom] with finish

prove_correct exprAt by
  velvet_vcgen [exprAt] with finish

prove_correct namesExpr by
  velvet_vcgen [namesExpr] with finish

prove_correct keptKeywords by
  velvet_vcgen [keptKeywords] with (expose_names; try finish)
  intro j hj
  by_cases hji : j < i
  · exact invariant_2 j hji
  · have hj' : j = i := by omega
    subst hj' ensures_1
    simp only [Bool.or_eq_true, not_or, Bool.not_eq_true] at if_cond
    constructor
    · intro hc
      obtain ⟨m, hm, he⟩ := AnnotationRules.exists_of_contains kept _ hc
      have h4 := invariant_4 m hm
      rw [he] at h4
      rcases h4 with h4 | h4 <;> simp_all
    · rintro (h | h) <;> simp_all

prove_correct spotCamelDoneWith by
  velvet_vcgen [spotCamelDoneWith] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelDoneWith, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCamelPlain by
  velvet_vcgen [spotCamelPlain] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelPlain, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCamelTrailing by
  velvet_vcgen [spotCamelTrailing] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelTrailing, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCamelDoubleUnderscore by
  velvet_vcgen [spotCamelDoubleUnderscore] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelDoubleUnderscore, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotCamelDigit by
  velvet_vcgen [spotCamelDigit] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelDigit, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotExprAlone by
  velvet_vcgen [spotExprAlone] with (expose_names; try finish)
  exact ensures_1.mpr ⟨0, by decide, by simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]⟩

prove_correct spotExprArray by
  velvet_vcgen [spotExprArray] with (expose_names; try finish)
  exact ensures_1.mpr ⟨0, by decide, by simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]⟩

prove_correct spotExprLonger by
  velvet_vcgen [spotExprLonger] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := ensures_1.mp ht
  have hn : ("Expression" : String).length = 10 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotExprSuffix by
  velvet_vcgen [spotExprSuffix] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := ensures_1.mp ht
  have hn : ("TExpr" : String).length = 5 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotKeptDoneWith by
  velvet_vcgen [spotKeptDoneWith] with (expose_names; try finish)
  have h := (ensures_1 2 (by decide)).mpr (Or.inl (by simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, JSString.slice, JSString.indexOf, JSString.indexOf.go]))
  simpa using h

prove_correct spotKeptPlural by
  velvet_vcgen [spotKeptPlural] with (expose_names; try finish)
  have h := (ensures_1 3 (by decide)).mpr (Or.inr (by simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, JSString.slice, JSString.indexOf, JSString.indexOf.go]))
  simpa using h

prove_correct spotKeptContract by
  velvet_vcgen [spotKeptContract] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro hc
  have h := (ensures_1 1 (by decide)).mp (by simpa using hc)
  simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, JSString.slice, JSString.indexOf, JSString.indexOf.go] at h

prove_correct spotCamelUnderscoreDash by
  velvet_vcgen [spotCamelUnderscoreDash] with (expose_names; try finish)
  simp (config := {decide := true}) [Pure.spotCamelUnderscoreDash, Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotExprGeneric by
  velvet_vcgen [spotExprGeneric] with (expose_names; try finish)
  exact ensures_1.mpr ⟨6, by decide, by simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]⟩

prove_correct spotExprAfterCapital by
  velvet_vcgen [spotExprAfterCapital] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := ensures_1.mp ht
  have hn : ("AExpr" : String).length = 5 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.camelFrom, Pure.upperWordCharacter, Pure.isWordCharacter, Pure.exprAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw
