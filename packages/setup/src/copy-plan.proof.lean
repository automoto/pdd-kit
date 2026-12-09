import «copy-plan.def»

set_option velvet.semantics.termination "total"

namespace CopyPlanProof

theorem push_getElem!_lt {α : Type} [Inhabited α] (a : Array α) (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_getElem!_size {α : Type} [Inhabited α] (a : Array α) (x : α) :
    (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem getElem!_of_contains {a : Array String} {x : String} (h : a.contains x = true) :
    ∃ k < a.size, a[k]! = x := by
  obtain ⟨k, hk, hx⟩ := Array.mem_iff_getElem.mp (Array.contains_iff_mem.mp h)
  exact ⟨k, hk, by rw [getElem!_pos a k hk]; exact hx⟩

theorem removable_iff (recorded : Std.HashMap String String) (f : Found) :
    Pure.removable recorded f = true ↔
      (recorded.contains f.name = true ∧
        (f.kind = "file" ∧ recorded.get! f.name = "sha256:" ++ f.digestOrTarget ∨
          f.kind = "link" ∧ recorded.get! f.name = "link:" ++ f.digestOrTarget)) := by
  unfold Pure.removable
  by_cases h : recorded.contains f.name = true
  · have hg : recorded.get! f.name = recorded[f.name]! := rfl
    simp only [h, ite_true, true_and, hg]
    by_cases hf : f.kind = "file"
    · simp [hf]
    · by_cases hl : f.kind = "link"
      · simp [hl]
      · simp [hf, hl]
  · simp [h]

end CopyPlanProof

open CopyPlanProof

prove_correct removable by
  velvet_vcgen [removable] with finish [Pure.removable]

prove_correct recordEntries by
  velvet_vcgen [recordEntries] with (try finish)
  -- Each file and link found so far has its entry: an earlier one keeps its index after the push, and the entry pushed
  -- last is the one just found, when its kind is the one the goal names.
  all_goals
    intro j hj hkind
    by_cases hji : j < i
    · first
        | obtain ⟨k, hk, hn, hh⟩ := invariant_3 j hji hkind
          exact ⟨k, by simp; omega, by rw [push_getElem!_lt _ _ hk]; exact hn, by rw [push_getElem!_lt _ _ hk]; exact hh⟩
        | obtain ⟨k, hk, hn, hh⟩ := invariant_4 j hji hkind
          exact ⟨k, by simp; omega, by rw [push_getElem!_lt _ _ hk]; exact hn, by rw [push_getElem!_lt _ _ hk]; exact hh⟩
    · have hji' : j = i := by omega
      subst hji'
      first
        | exact absurd hkind if_cond
        | (rw [if_cond] at hkind; exact absurd hkind (by decide))
        | exact ⟨entries.size, by simp, by rw [push_getElem!_size], by rw [push_getElem!_size]⟩

prove_correct planRemoval by
  velvet_vcgen [planRemoval, removable] with (try finish)
  -- Each name in remove comes from an entry the record lists with what it holds now.
  · intro k hk
    obtain ⟨j, hj, he, hr⟩ := invariant_3 k hk
    exact ⟨j, by omega, he, (removable_iff _ _).mp hr⟩
  -- Each entry is in exactly one list: an entry in both would be two entries of one name, one removable and one not,
  -- which the distinct names rule out.
  · intro j hj
    constructor
    · intro hrem hkeep
      obtain ⟨k1, hk1, he1⟩ := getElem!_of_contains hrem
      obtain ⟨k2, hk2, he2⟩ := getElem!_of_contains (by simpa using hkeep)
      obtain ⟨j1, hj1, hn1, hr1⟩ := invariant_3 k1 hk1
      obtain ⟨j2, hj2, hn2, hr2⟩ := invariant_4 k2 hk2
      have e1 : j1 = j := require_1 j1 j (by omega) hj (by rw [← hn1]; exact he1)
      have e2 : j2 = j := require_1 j2 j (by omega) hj (by rw [← hn2]; exact he2)
      subst e1
      subst e2
      exact hr2 hr1
    · intro hnk
      have hji : j < i := by omega
      obtain ⟨h1, h2⟩ := invariant_5 j hji
      by_contra hrem
      apply hnk
      apply h2
      intro hr
      exact hrem (h1 hr)
  -- An entry the record lists with what it holds now is in remove, and any other entry is in keep.
  · intro j hj hc hk
    exact (invariant_5 j (by omega)).1 ((removable_iff _ _).mpr ⟨hc, hk⟩)
  · intro j hj hn
    exact (invariant_5 j (by omega)).2 (fun h => hn ((removable_iff _ _).mp h))
