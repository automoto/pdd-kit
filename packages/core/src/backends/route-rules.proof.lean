import «route-rules.def»

set_option velvet.semantics.termination "total"

prove_correct subjectModel by
  velvet_vcgen [subjectModel] with (expose_names)
  all_goals (cases subject <;> simp [Pure.subjectModel])

prove_correct inPlaceFirst by
  velvet_vcgen [inPlaceFirst] with (expose_names)
  all_goals (cases subject <;> simp [Pure.inPlaceFirst])

prove_correct languageApplies by
  velvet_vcgen [languageApplies] with (expose_names)
  all_goals (cases subject <;> cases hasPlan <;> cases hasUnitSetting <;> simp [Pure.languageApplies])

prove_correct firstRoute by
  velvet_vcgen [firstRoute] with (expose_names)
  all_goals (
    cases subject <;> cases hasPlan <;> cases hasUnitSetting <;> cases hasLanguageSetting <;> cases hasLanguageDefault <;>
      simp [Pure.firstRoute, Pure.subjectModel, Pure.inPlaceFirst])

prove_correct afterAnswer by
  velvet_vcgen [afterAnswer] with (expose_names)
  all_goals (
    obtain ⟨b, v, m⟩ := route
    by_cases hx : v = Via.plan ∨ v = Via.«unit-setting»
    · rcases hx with hx | hx <;> subst hx <;> cases ok <;> simp [Pure.afterAnswer]
    · have h1 : v ≠ Via.plan := fun h => hx (Or.inl h)
      have h2 : v ≠ Via.«unit-setting» := fun h => hx (Or.inr h)
      simp only [Pure.afterAnswer, h1, h2, ne_eq, not_false_eq_true, or_self, ite_false, true_and, and_false]
      cases first <;> split_ifs <;> simp_all)
