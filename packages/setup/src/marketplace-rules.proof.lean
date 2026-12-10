import «marketplace-rules.def»
import «marketplace-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct namedHolder by
  velvet_vcgen [namedHolder] with (expose_names)
  all_goals (cases read <;> cases found <;> cases sameRoot <;> simp [Pure.namedHolder])

prove_correct addStep by
  velvet_vcgen [addStep] with (expose_names)
  all_goals (cases holder <;> simp [Pure.addStep])

prove_correct removeStep by
  velvet_vcgen [removeStep] with (expose_names)
  all_goals (cases holder <;> simp [Pure.removeStep])

prove_correct listsOurPlugin by
  velvet_vcgen [listsOurPlugin] with finish

/-- Velvet states a number position as the bare `NatCast.natCast`, which `omega` reads as an opaque term; this is `↑`. -/
theorem natCast_eq_cast (n : ℕ) : (NatCast.natCast n : ℤ) = (n : ℤ) := rfl

prove_correct keptPlugins by
  velvet_vcgen [keptPlugins] with (expose_names)
  all_goals try simp only [natCast_eq_cast] at *
  · omega
  · simp
  · intro k hk
    simp at hk
  · intro k hk
    simp at hk
  · intro j hj
    omega
  · have hi : i = isOurs.size := by omega
    subst hi
    intro k
    exact ⟨invariant_3 k, invariant_4 k, invariant_5 k⟩
  · omega
  · omega
  · show «at» + 1 = ((i + 1 : ℕ) : ℤ)
    omega
  · show ∀ k < (kept.push «at»).size, 0 ≤ (kept.push «at»)[k]! ∧ (kept.push «at»)[k]! < ((i + 1 : ℕ) : ℤ) ∧
      ¬isOurs[((kept.push «at»)[k]!).toNat]! = true
    have hown : isOurs[i]! = false := by simpa using if_cond
    intro k hk
    simp only [Array.size_push] at hk
    by_cases hlt : k < kept.size
    · rw [MarketplaceRules.getElem!_push_lt kept _ k hlt]
      obtain ⟨h1, h2, h3⟩ := invariant_3 k hlt
      exact ⟨h1, by omega, h3⟩
    · have hk' : k = kept.size := by omega
      subst hk'
      rw [MarketplaceRules.getElem!_push_size, invariant_2]
      refine ⟨by omega, by omega, ?_⟩
      simp [hown]
  · show ∀ k : ℕ, k + 1 < (kept.push «at»).size → (kept.push «at»)[k]! < (kept.push «at»)[k + 1]!
    intro k hk
    simp only [Array.size_push] at hk
    by_cases hlt : k + 1 < kept.size
    · rw [MarketplaceRules.getElem!_push_lt kept _ k (by omega), MarketplaceRules.getElem!_push_lt kept _ (k + 1) hlt]
      exact invariant_4 k hlt
    · have hk' : k + 1 = kept.size := by omega
      rw [MarketplaceRules.getElem!_push_lt kept _ k (by omega), hk', MarketplaceRules.getElem!_push_size, invariant_2]
      exact (invariant_3 k (by omega)).2.1
  · show ∀ j < i + 1, ¬isOurs[j]! = true → ∃ k < (kept.push «at»).size, (kept.push «at»)[k]! = (j : ℤ)
    intro j hj hn
    by_cases hlt : j < i
    · obtain ⟨k, hk, hkeq⟩ := invariant_5 j hlt hn
      exact ⟨k, by simp; omega, by rw [MarketplaceRules.getElem!_push_lt kept _ k hk]; exact hkeq⟩
    · have hj' : j = i := by omega
      subst hj'
      exact ⟨kept.size, by simp, by rw [MarketplaceRules.getElem!_push_size, invariant_2]⟩
  · omega
  · omega
  · show «at» + 1 = ((i + 1 : ℕ) : ℤ)
    omega
  · show ∀ k < kept.size, 0 ≤ kept[k]! ∧ kept[k]! < ((i + 1 : ℕ) : ℤ) ∧ ¬isOurs[(kept[k]!).toNat]! = true
    intro k hk
    obtain ⟨h1, h2, h3⟩ := invariant_3 k hk
    exact ⟨h1, by omega, h3⟩
  · exact invariant_4
  · have hours : isOurs[i]! = true := by simpa using if_cond
    intro j hj hn
    by_cases hlt : j < i
    · exact invariant_5 j hlt hn
    · have hj' : j = i := by omega
      subst hj'
      exact absurd hours hn
  all_goals assumption
