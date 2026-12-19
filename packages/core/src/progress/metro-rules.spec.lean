import «metro-rules.types»

/-! Lemmas for metro-rules.proof.lean: the facts of stationsPerRow's loop. -/

namespace MetroRules

theorem perRowChoice_antitone (i j : Nat) (h : i ≤ j) : Pure.perRowChoice j ≤ Pure.perRowChoice i := by
  unfold Pure.perRowChoice
  split_ifs <;> omega

theorem perRowChoice_eq (j : Nat) : Pure.perRowChoice j = (if (j : Int) = 0 then 8 else if (j : Int) = 1 then 6 else if (j : Int) = 2 then 5 else
    if (j : Int) = 3 then 4 else if (j : Int) = 4 then 3 else if (j : Int) = 5 then 2 else if (j : Int) = 6 then 1 else 0 : Int) := by
  unfold Pure.perRowChoice; split_ifs <;> omega

/-- After the loop, no choice of more stations than the chosen one fits. -/
theorem chosen_most (fits : Array Bool) (chosen : Int) (found : Bool) (pos j : Nat) (hj : ¬ j < fits.size)
    (h2 : ¬found = true → chosen = 1 ∧ ∀ i < j, Pure.perRowChoice i > 0 → ¬fits[i]! = true)
    (h3 : found = true → pos < j ∧ fits[pos]! = true ∧ Pure.perRowChoice pos = chosen ∧ chosen ≥ 1 ∧
      ∀ i < pos, Pure.perRowChoice i > 0 → ¬fits[i]! = true) :
    ∀ i < fits.size, chosen < Pure.perRowChoice i → ¬fits[i]! = true := by
  intro i hi hc
  cases found with
  | false =>
    obtain ⟨h1, hb⟩ := h2 (by simp)
    exact hb i (by omega) (by omega)
  | true =>
    obtain ⟨_, _, hp, hg, hb⟩ := h3 rfl
    by_cases h : i < pos
    · exact hb i h (by omega)
    · have := perRowChoice_antitone pos i (by omega)
      omega

/-- After the loop, the chosen number is one that fits, or 1 when none does. -/
theorem chosen_fits (fits : Array Bool) (chosen : Int) (found : Bool) (pos j : Nat) (hj : j ≤ fits.size)
    (h2 : ¬found = true → chosen = 1 ∧ ∀ i < j, Pure.perRowChoice i > 0 → ¬fits[i]! = true)
    (h3 : found = true → pos < j ∧ fits[pos]! = true ∧ Pure.perRowChoice pos = chosen ∧ chosen ≥ 1 ∧
      ∀ i < pos, Pure.perRowChoice i > 0 → ¬fits[i]! = true) :
    chosen = 1 ∨ ∃ i < fits.size, fits[i]! = true ∧ Pure.perRowChoice i = chosen := by
  cases found with
  | false => exact Or.inl (h2 (by simp)).1
  | true =>
    obtain ⟨ha, hf, hp, _, _⟩ := h3 rfl
    exact Or.inr ⟨pos, by omega, hf, hp⟩

/-- After the loop, each row holds at least one station. -/
theorem chosen_least (chosen : Int) (found : Bool) (P Q : Prop)
    (h2 : ¬found = true → chosen = 1 ∧ P)
    (h3 : found = true → Q ∧ chosen ≥ 1) : chosen ≥ 1 := by
  cases found with
  | false => have := (h2 (by simp)).1; omega
  | true => exact (h3 rfl).2

/-- The first choice that fits records where it is. -/
theorem chosen_first (fits : Array Bool) (found : Bool) (j : Nat) (a chosen : Int)
    (ha : a = if (j : Int) = 0 then 8 else if (j : Int) = 1 then 6 else if (j : Int) = 2 then 5 else
      if (j : Int) = 3 then 4 else if (j : Int) = 4 then 3 else if (j : Int) = 5 then 2 else if (j : Int) = 6 then 1 else 0)
    (if_cond : (!found && decide (0 < a) && fits[j]!) = true)
    (h2 : ¬found = true → chosen = 1 ∧ ∀ i < j, 0 < Pure.perRowChoice i → ¬fits[i]! = true) :
    true = true → j < j + 1 ∧ fits[j]! = true ∧ Pure.perRowChoice j = a ∧ 1 ≤ a ∧
      ∀ i < j, 0 < Pure.perRowChoice i → ¬fits[i]! = true := by
  intro _
  cases found with
  | true => simp at if_cond
  | false =>
    simp only [Bool.not_false, Bool.true_and, Bool.and_eq_true, decide_eq_true_eq] at if_cond
    exact ⟨by omega, if_cond.2, by rw [perRowChoice_eq, ha], by omega, (h2 (by simp)).2⟩

/-- A flag that isn't taken keeps every flag so far unset or past the table. -/
theorem chosen_skip (fits : Array Bool) (found : Bool) (j : Nat) (a chosen : Int)
    (ha : a = if (j : Int) = 0 then 8 else if (j : Int) = 1 then 6 else if (j : Int) = 2 then 5 else
      if (j : Int) = 3 then 4 else if (j : Int) = 4 then 3 else if (j : Int) = 5 then 2 else if (j : Int) = 6 then 1 else 0)
    (if_cond : ¬(!found && decide (0 < a) && fits[j]!) = true)
    (h2 : ¬found = true → chosen = 1 ∧ ∀ i < j, 0 < Pure.perRowChoice i → ¬fits[i]! = true) :
    ¬found = true → chosen = 1 ∧ ∀ i < j + 1, 0 < Pure.perRowChoice i → ¬fits[i]! = true := by
  intro hf
  obtain ⟨h1, hb⟩ := h2 hf
  refine ⟨h1, fun i hi hp => ?_⟩
  by_cases h : i < j
  · exact hb i h hp
  · have hij : i = j := by omega
    subst hij
    have hc : Pure.perRowChoice i = a := by rw [perRowChoice_eq, ha]
    cases found with
    | true => simp at hf
    | false =>
      simp only [Bool.not_false, Bool.true_and, Bool.and_eq_true, decide_eq_true_eq, not_and] at if_cond
      exact if_cond (by omega)

end MetroRules
