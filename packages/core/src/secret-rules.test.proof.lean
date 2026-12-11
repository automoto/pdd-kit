import «secret-rules.test.def»

/-- lsc writes an array's size as an integer with `NatCast.natCast`, which `omega` reads only as a cast written `↑`. -/
theorem SecretRulesTest.natCastInt (n : Nat) : (@NatCast.natCast Int instNatCastInt n) = ((n : Nat) : Int) := rfl

open SecretRulesTest

set_option velvet.semantics.termination "total"

prove_correct spotSentToOwnOrigin by
  velvet_vcgen [spotSentToOwnOrigin] with (expose_names)
  simp only [Pure.spotSentToOwnOrigin]
  exact (headerRefusal_spec true "https://api.github.com" true "https://api.github.com" "https:" false false false).1.mpr (by decide)

prove_correct spotNoOriginRefused by
  velvet_vcgen [spotNoOriginRefused] with (expose_names)
  simp only [Pure.spotNoOriginRefused]
  exact (headerRefusal_spec false "" true "https://api.github.com" "https:" false false false).2.1 (by decide)

prove_correct spotLookAlikeRefused by
  velvet_vcgen [spotLookAlikeRefused] with (expose_names)
  simp only [Pure.spotLookAlikeRefused]
  exact (headerRefusal_spec true "https://api.github.com" true "https://api.github.com.evil.example" "https:" false false false).2.2.2.1 (by decide) (by decide) (by decide)

prove_correct spotLoopbackProxyRefused by
  velvet_vcgen [spotLoopbackProxyRefused] with (expose_names)
  simp only [Pure.spotLoopbackProxyRefused]
  exact (headerRefusal_spec true "http://127.0.0.1:4100" true "http://127.0.0.1:4100" "http:" true true false).2.2.2.2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)

prove_correct spotPlainHttpOffLoopbackRefused by
  velvet_vcgen [spotPlainHttpOffLoopbackRefused] with (expose_names)
  simp only [Pure.spotPlainHttpOffLoopbackRefused]
  exact (headerRefusal_spec true "http://planner.example" true "http://planner.example" "http:" false false false).2.2.2.2.1 (by decide) (by decide) (by decide) (by decide) (by decide)

prove_correct spotRebindRefused by
  velvet_vcgen [spotRebindRefused] with (expose_names)
  simp only [Pure.spotRebindRefused]
  exact (bindRefusal_spec true true true true "https:" false).2.1 (by decide)

prove_correct spotPlainHttpNotBound by
  velvet_vcgen [spotPlainHttpNotBound] with (expose_names)
  simp only [Pure.spotPlainHttpNotBound]
  exact (bindRefusal_spec false true true true "http:" false).2.2.2.2.2 (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)

prove_correct spotOverlappingFound by
  velvet_vcgen [spotOverlappingFound] with (expose_names)
  simp only [Pure.spotOverlappingFound]
  have h := occurrenceReach_spec #[97, 97, 97] #[97, 97]
  generalize occurrenceReach #[97, 97, 97] #[97, 97] = a at h ⊢
  obtain ⟨e1, e2, e3⟩ := h
  have hs : a.size = 3 := by simpa using e1
  have h0 := e2 0 (by decide) (by decide) (by
    intro j u hj hu; subst hu
    have hj' : j = 0 ∨ j = 1 := by simp at hj; omega
    rcases hj' with rfl | rfl <;> decide)
  have h1 := e2 1 (by decide) (by decide) (by
    intro j u hj hu; subst hu
    have hj' : j = 0 ∨ j = 1 := by simp at hj; omega
    rcases hj' with rfl | rfl <;> decide)
  have h2 := e3 2 (by decide) (by rintro ⟨h, -⟩; revert h; decide)
  simp only [hs, ite_true]
  simp at h0 h1
  rw [h0, h1, h2]; rfl

prove_correct spotPartialNotFound by
  velvet_vcgen [spotPartialNotFound] with (expose_names)
  simp only [Pure.spotPartialNotFound]
  have h := occurrenceReach_spec #[97, 98, 97] #[97, 98]
  generalize occurrenceReach #[97, 98, 97] #[97, 98] = a at h ⊢
  obtain ⟨e1, -, e3⟩ := h
  have hs : a.size = 3 := by simpa using e1
  have h2 := e3 2 (by decide) (by rintro ⟨h, -⟩; revert h; decide)
  simp only [hs, ite_true]
  exact h2

prove_correct spotCoveredReach by
  velvet_vcgen [spotCoveredReach] with (expose_names)
  simp only [Pure.spotCoveredReach]
  have h := coveredBy_spec #[0, 2, 0, 0] #[false, false, false, false] (by decide)
  generalize coveredBy #[0, 2, 0, 0] #[false, false, false, false] = a at h ⊢
  obtain ⟨e1, e2⟩ := h
  have hs : a.size = 4 := by simpa using e1
  have e0 := e2 0 (by decide)
  have e1' := e2 1 (by decide)
  have e2' := e2 2 (by decide)
  have e3 := e2 3 (by decide)
  have c0 : a[0]! = false := by
    cases h : a[0]!
    · rfl
    · exact absurd (e0.mp h) (by decide)
  have c1 : a[1]! = true := e1'.mpr (Or.inr ⟨1, by decide, by decide⟩)
  have c2 : a[2]! = true := e2'.mpr (Or.inr ⟨1, by decide, by decide⟩)
  have c3 : a[3]! = false := by
    cases h : a[3]!
    · rfl
    · exact absurd (e3.mp h) (by decide)
  simp only [hs, ne_eq, not_true_eq_false, ite_false, c0, c1, c2, c3, Bool.false_eq_true, ite_true]
  rfl

prove_correct spotRunOneMask by
  velvet_vcgen [spotRunOneMask] with (expose_names)
  simp only [Pure.spotRunOneMask]
  have h := maskedUnits_spec #[120, 97, 98, 121] #[false, true, true, false] (by decide)
  generalize maskedUnits #[120, 97, 98, 121] #[false, true, true, false] = a at h ⊢
  obtain ⟨-, ⟨e2, e3⟩, e4, -, e6, e7⟩ := h
  have h1 := (e4 0 (by decide) (by decide)).1
  have h2 := (e6 0 (by decide) (by decide) (by decide)).1
  have h3 := e7 1 (by decide) (by decide) (by decide)
  have h4 := (e4 3 (by decide) (by decide)).1
  simp only [Nat.reduceAdd] at h1 h2 h3 h4
  have e3' : a.at[4]! = ↑a.units.size := by simpa using e3
  try simp only [natCastInt] at *
  omega

prove_correct spotKeptAfterMask by
  velvet_vcgen [spotKeptAfterMask] with (expose_names)
  simp only [Pure.spotKeptAfterMask]
  have h := maskedUnits_spec #[120, 97, 98, 121] #[false, true, true, false] (by decide)
  generalize maskedUnits #[120, 97, 98, 121] #[false, true, true, false] = a at h ⊢
  obtain ⟨-, ⟨e2, e3⟩, e4, -, e6, e7⟩ := h
  have h1 := (e4 0 (by decide) (by decide)).1
  have h2 := (e6 0 (by decide) (by decide) (by decide)).1
  have h3 := e7 1 (by decide) (by decide) (by decide)
  have h4 := (e4 3 (by decide) (by decide)).1
  simp only [Nat.reduceAdd] at h1 h2 h3 h4
  have e3' : a.at[4]! = ↑a.units.size := by simpa using e3
  try simp only [natCastInt] at *
  have hu : a.units.size = 3 := by omega
  have k3 := (e4 3 (by decide) (by decide)).2.2.2
  have a3 : a.at[3]! = 2 := by omega
  rw [a3] at k3
  simp only [hu, ite_true]
  simpa using k3

prove_correct spotSingleUnitMasked by
  velvet_vcgen [spotSingleUnitMasked] with (expose_names)
  simp only [Pure.spotSingleUnitMasked]
  have h := maskedUnits_spec #[97] #[true] (by decide)
  generalize maskedUnits #[97] #[true] = a at h ⊢
  obtain ⟨-, ⟨-, e3⟩, -, e5, -, -⟩ := h
  obtain ⟨h1, -, h3⟩ := e5 (by decide) (by decide)
  have e3' : a.at[1]! = ↑a.units.size := by simpa using e3
  try simp only [natCastInt] at *
  have hu : a.units.size = 1 := by omega
  simp only [hu, ite_true]
  exact h3

prove_correct spotCarriageReturnControl by
  velvet_vcgen [spotCarriageReturnControl] with (expose_names)
  simp only [Pure.spotCarriageReturnControl]
  exact (hasControlUnit_spec #[116, 13, 10]).mpr ⟨1, by decide, Or.inl (by decide)⟩
