import «dispatch-rules.def»

set_option velvet.semantics.termination "total"

namespace DispatchRules

theorem slice_dash_h : JSString.slice "-h" 0 1 = "-" := by decide
theorem slice_dash_help : JSString.slice "--help" 0 1 = "-" := by decide
theorem size_pos_of_contains {a : Array String} {x : String} (h : a.contains x = true) : 0 < a.size :=
  Array.size_pos_of_mem (Array.contains_iff_mem.mp h)

theorem backend_cases (backendId : String) :
    backendId = "env" ∨ backendId = "plan" ∨ backendId = "backend" ∨ backendId = "-h" ∨ backendId = "--help" ∨
      (backendId ≠ "env" ∧ backendId ≠ "plan" ∧ backendId ≠ "backend" ∧ backendId ≠ "-h" ∧ backendId ≠ "--help") := by
  by_cases h1 : backendId = "env"; · exact Or.inl h1
  by_cases h2 : backendId = "plan"; · exact Or.inr (Or.inl h2)
  by_cases h3 : backendId = "backend"; · exact Or.inr (Or.inr (Or.inl h3))
  by_cases h4 : backendId = "-h"; · exact Or.inr (Or.inr (Or.inr (Or.inl h4)))
  by_cases h5 : backendId = "--help"; · exact Or.inr (Or.inr (Or.inr (Or.inr (Or.inl h5))))
  exact Or.inr (Or.inr (Or.inr (Or.inr (Or.inr ⟨h1, h2, h3, h4, h5⟩))))

theorem name_cases (name : String) :
    name = "-h" ∨ name = "--help" ∨ name = "knowledge" ∨ name = "check" ∨
      (name ≠ "-h" ∧ name ≠ "--help" ∧ name ≠ "knowledge" ∧ name ≠ "check") := by
  by_cases h1 : name = "-h"; · exact Or.inl h1
  by_cases h2 : name = "--help"; · exact Or.inr (Or.inl h2)
  by_cases h3 : name = "knowledge"; · exact Or.inr (Or.inr (Or.inl h3))
  by_cases h4 : name = "check"; · exact Or.inr (Or.inr (Or.inr (Or.inl h4)))
  exact Or.inr (Or.inr (Or.inr (Or.inr ⟨h1, h2, h3, h4⟩)))

end DispatchRules

set_option maxHeartbeats 2000000 in
prove_correct toolStep by
  velvet_vcgen [toolStep] with (expose_names)
  all_goals (
    unfold Pure.toolStep
    have k1 : args.contains "-h" = true → 0 < args.size := DispatchRules.size_pos_of_contains
    have k2 : args.contains "--help" = true → 0 < args.size := DispatchRules.size_pos_of_contains
    generalize backendIds.contains backendId = c1
    generalize toolNames.contains name = c2
    generalize args.contains "-h" = a1 at k1 ⊢
    generalize args.contains "--help" = a2 at k2 ⊢
    generalize args.size = sz at k1 k2 ⊢
    cases hasBackend
    · simp
    rcases DispatchRules.backend_cases backendId with rfl | rfl | rfl | rfl | rfl | ⟨b1, b2, b3, b4, b5⟩ <;> cases hasName <;>
      (try (simp_all [DispatchRules.slice_dash_h, DispatchRules.slice_dash_help]; done)) <;>
      rcases DispatchRules.name_cases name with rfl | rfl | rfl | rfl | ⟨m1, m2, m3, m4⟩ <;>
      simp_all <;> (try split_ifs) <;> (try simp_all) <;>
      first | omega | tauto | (cases a1 <;> cases a2 <;> simp_all <;> omega))

theorem DispatchRules.contains_iff_index (a : Array String) (x : String) : a.contains x = true ↔ ∃ k < a.size, a[k]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨k, hk, rfl⟩
    exact ⟨k, hk, by simp [getElem!_pos, hk]⟩
  · rintro ⟨k, hk, h⟩
    exact ⟨k, hk, by simpa [getElem!_pos, hk] using h⟩

theorem DispatchRules.all_iff (a : Array String) (f : String → Bool) : a.all f 0 a.size = true ↔ ∀ k < a.size, f a[k]! = true := by
  rw [Array.all_eq_true]
  constructor
  · intro h k hk
    simpa [getElem!_pos, hk] using h k hk
  · intro h k hk
    simpa [getElem!_pos, hk] using h k hk

prove_correct planCall by
  velvet_vcgen [planCall] with (expose_names)
  all_goals try (simp_all; done)
  all_goals try (intro hf k hk
                 rcases Nat.lt_or_ge k i with h | h
                 · exact invariant_3 hf k h
                 · have : k = i := by omega
                   subst this
                   cases found <;> simp_all)
  all_goals try (intro hf
                 obtain ⟨h1, h2, h3⟩ := invariant_2 hf
                 exact ⟨by omega, h2, h3⟩)
  all_goals try omega
  all_goals (
    have hi : i = words.size := by omega
    subst hi
    have hc : words.contains "--repo" = true ↔ found = true := by
      rw [DispatchRules.contains_iff_index]
      constructor
      · rintro ⟨k, hk, hw⟩
        cases found
        · exact absurd hw (invariant_3 (by simp) k hk)
        · rfl
      · intro hf
        obtain ⟨h1, h2, _⟩ := invariant_2 hf
        exact ⟨«at», h1, h2⟩)
  case ensures_1 =>
    intro hnc
    cases found <;> simp_all
  case ensures_2 =>
    intro p hp hw hfirst
    cases found
    · exact absurd hw (invariant_3 (by simp) p hp)
    obtain ⟨h1, h2, h3⟩ := invariant_2 rfl
    have : «at» = p := by
      rcases Nat.lt_trichotomy «at» p with h | h | h
      · exact absurd h2 (hfirst _ h)
      · exact h
      · exact absurd hw (h3 _ h)
    subst this
    simp
    intro h h'
    omega
  case ensures_4 =>
    simp only [hc]
    cases found <;> simp only [Bool.false_eq_true, Bool.not_false, Bool.true_or, Bool.not_true, Bool.false_or,
      Bool.true_and, ↓reduceIte, Bool.and_eq_true, DispatchRules.all_iff, decide_eq_true_eq, true_implies, false_implies, and_true]
    all_goals simp only [and_assoc]
