import «marketplace-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotHolderOurs by
  velvet_vcgen [spotHolderOurs]
  exact (namedHolder_spec true true true).1.mpr (by decide)

prove_correct spotHolderOther by
  velvet_vcgen [spotHolderOther]
  exact (namedHolder_spec true true false).2.1.mpr (by decide)

prove_correct spotHolderNone by
  velvet_vcgen [spotHolderNone]
  exact (namedHolder_spec true false false).2.2.1.mpr (by decide)

prove_correct spotHolderUnread by
  velvet_vcgen [spotHolderUnread]
  exact (namedHolder_spec false true true).2.2.2.mpr (by decide)

prove_correct spotAddWhenNone by
  velvet_vcgen [spotAddWhenNone]
  exact (addStep_spec _).1.mpr ((namedHolder_spec true false false).2.2.1.mpr (by decide))

prove_correct spotAddAgainUses by
  velvet_vcgen [spotAddAgainUses]
  exact (addStep_spec _).2.1.mpr ((namedHolder_spec true true true).1.mpr (by decide))

prove_correct spotAddRefusesOther by
  velvet_vcgen [spotAddRefusesOther]
  exact (addStep_spec _).2.2.1.mpr ((namedHolder_spec true true false).2.1.mpr (by decide))

prove_correct spotAddRefusesUnread by
  velvet_vcgen [spotAddRefusesUnread]
  exact (addStep_spec _).2.2.2.mpr ((namedHolder_spec false false false).2.2.2.mpr (by decide))

prove_correct spotRemoveOurs by
  velvet_vcgen [spotRemoveOurs]
  exact (removeStep_spec _).1.mpr ((namedHolder_spec true true true).1.mpr (by decide))

prove_correct spotRemoveKeepsOther by
  velvet_vcgen [spotRemoveKeepsOther]
  exact (removeStep_spec _).2.1.mpr ((namedHolder_spec true true false).2.1.mpr (by decide))

prove_correct spotRemoveNone by
  velvet_vcgen [spotRemoveNone]
  exact (removeStep_spec _).2.2.1.mpr ((namedHolder_spec true false false).2.2.1.mpr (by decide))

prove_correct spotRemoveRefusesUnread by
  velvet_vcgen [spotRemoveRefusesUnread]
  exact (removeStep_spec _).2.2.2.mpr ((namedHolder_spec false false false).2.2.2.mpr (by decide))

prove_correct spotListsOurPlugin by
  velvet_vcgen [spotListsOurPlugin]
  exact (listsOurPlugin_spec _).mpr ⟨1, by decide, by decide⟩

prove_correct spotEmptyListHoldsNone by
  velvet_vcgen [spotEmptyListHoldsNone]
  rw [Bool.eq_false_iff]
  intro h
  obtain ⟨k, hk, _⟩ := (listsOurPlugin_spec _).mp h
  simp at hk

/-- What the kept positions' contract fixes for a list: each kept position is a position the list doesn't hold as ours. -/
theorem kept_values (a : Array Bool) (k : Nat) (hk : k < (keptPlugins a).size) :
    0 ≤ (keptPlugins a)[k]! ∧ (keptPlugins a)[k]! < a.size ∧ ¬(a[((keptPlugins a)[k]!).toNat]! = true) :=
  ((keptPlugins_spec a) k).1 hk

prove_correct spotKeepsOthersInOrder by
  velvet_vcgen [spotKeepsOthersInOrder]
  all_goals
    unfold Pure.spotKeepsOthersInOrder
    have hv : ∀ k < (keptPlugins #[false, true, false]).size,
        (keptPlugins #[false, true, false])[k]! = 0 ∨ (keptPlugins #[false, true, false])[k]! = 2 := by
      intro k hk
      obtain ⟨h0, h3, hn⟩ := kept_values _ k hk
      simp only [List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd, Nat.cast_ofNat] at h3
      have : (keptPlugins #[false, true, false])[k]! = 0 ∨ (keptPlugins #[false, true, false])[k]! = 1 ∨
          (keptPlugins #[false, true, false])[k]! = 2 := by omega
      rcases this with h | h | h
      · exact Or.inl h
      · rw [h] at hn
        exact absurd (by decide) hn
      · exact Or.inr h
    have hinc : ∀ k, k + 1 < (keptPlugins #[false, true, false]).size → (keptPlugins #[false, true, false])[k]! < (keptPlugins #[false, true, false])[k + 1]! :=
      fun k => ((keptPlugins_spec _) k).2.1
    obtain ⟨k0, hk0, h0⟩ := ((keptPlugins_spec #[false, true, false]) 0).2.2 (by decide) (by decide)
    obtain ⟨k2, hk2, h2⟩ := ((keptPlugins_spec #[false, true, false]) 2).2.2 (by decide) (by decide)
    have hne : k0 ≠ k2 := by
      intro h
      subst h
      rw [h0] at h2
      exact absurd h2 (by decide)
    have hsize : (keptPlugins #[false, true, false]).size = 2 := by
      by_contra hs
      have h3 : 2 < (keptPlugins #[false, true, false]).size := by omega
      have h01 : (keptPlugins #[false, true, false])[0]! < (keptPlugins #[false, true, false])[1]! := hinc 0 (by omega)
      have h12 : (keptPlugins #[false, true, false])[1]! < (keptPlugins #[false, true, false])[2]! := hinc 1 (by omega)
      rcases hv 0 (by omega) with ha | ha <;> rcases hv 1 (by omega) with hb | hb <;>
        rcases hv 2 (by omega) with hc | hc <;> omega
    have h01 : (keptPlugins #[false, true, false])[0]! < (keptPlugins #[false, true, false])[1]! := hinc 0 (by omega)
    rcases hv 0 (by omega) with ha | ha <;> rcases hv 1 (by omega) with hb | hb <;> omega

prove_correct spotKeepsNothingOfOurs by
  velvet_vcgen [spotKeepsNothingOfOurs]
  all_goals
    unfold Pure.spotKeepsNothingOfOurs
    by_contra hs
    obtain ⟨h0, h1, hn⟩ := kept_values #[true] 0 (by omega)
    simp only [List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd, Nat.cast_one] at h1
    have h : (keptPlugins #[true])[0]! = 0 := by omega
    rw [h] at hn
    exact absurd (by decide) hn

prove_correct spotKeepsEveryOther by
  velvet_vcgen [spotKeepsEveryOther]
  all_goals
    unfold Pure.spotKeepsEveryOther
    have hv : ∀ k < (keptPlugins #[false, false]).size,
        (keptPlugins #[false, false])[k]! = 0 ∨ (keptPlugins #[false, false])[k]! = 1 := by
      intro k hk
      obtain ⟨h0, h2, _⟩ := kept_values _ k hk
      simp only [List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd, Nat.cast_ofNat] at h2
      omega
    have hinc : ∀ k, k + 1 < (keptPlugins #[false, false]).size → (keptPlugins #[false, false])[k]! < (keptPlugins #[false, false])[k + 1]! :=
      fun k => ((keptPlugins_spec _) k).2.1
    obtain ⟨k0, hk0, h0⟩ := ((keptPlugins_spec #[false, false]) 0).2.2 (by decide) (by decide)
    obtain ⟨k1, hk1, h1⟩ := ((keptPlugins_spec #[false, false]) 1).2.2 (by decide) (by decide)
    have hne : k0 ≠ k1 := by
      intro h
      subst h
      rw [h0] at h1
      exact absurd h1 (by decide)
    have hsize : (keptPlugins #[false, false]).size = 2 := by
      by_contra hs
      have h3 : 2 < (keptPlugins #[false, false]).size := by omega
      have h01 : (keptPlugins #[false, false])[0]! < (keptPlugins #[false, false])[1]! := hinc 0 (by omega)
      have h12 : (keptPlugins #[false, false])[1]! < (keptPlugins #[false, false])[2]! := hinc 1 (by omega)
      rcases hv 0 (by omega) with ha | ha <;> rcases hv 1 (by omega) with hb | hb <;>
        rcases hv 2 (by omega) with hc | hc <;> omega
    have h01 : (keptPlugins #[false, false])[0]! < (keptPlugins #[false, false])[1]! := hinc 0 (by omega)
    rcases hv 0 (by omega) with ha | ha <;> rcases hv 1 (by omega) with hb | hb <;> omega
