import «tool-manifest-rules.def»

set_option velvet.semantics.termination "total"

prove_correct isToolsTag by
  velvet_vcgen [isToolsTag] with finish

prove_correct isCommit by
  velvet_vcgen [isCommit] with (expose_names; try finish)
  -- Every place read is a hex digit when the loop ends with none found otherwise; a non-digit found is at place i - 1.
  constructor
  · intro hh
    refine ⟨by simpa using if_cond, ?_⟩
    have hi : commit.length ≤ i := by
      by_contra hlt
      exact h_done_with (by simp [hh]; omega)
    intro k hk
    exact invariant_2 hh k (by omega)
  · rintro ⟨_, hall⟩
    by_contra hh
    obtain ⟨h1, hbad⟩ := invariant_3 hh
    obtain ⟨k, rfl⟩ : ∃ k, i = k + 1 := ⟨i - 1, by omega⟩
    have h := hall k (by omega)
    simp only [Nat.cast_add, Nat.cast_one, Int.add_sub_cancel] at hbad h
    exact absurd hbad (Int.not_lt.mpr h)

prove_correct unlisted by
  velvet_vcgen [unlisted] with finish

prove_correct eachOnce by
  velvet_vcgen [eachOnce] with finish

prove_correct missingParts by
  velvet_vcgen [missingParts] with finish

prove_correct wrongSums by
  velvet_vcgen [wrongSums] with (expose_names; try finish)
  -- The place just found joins the list: it is k, past every place listed before it, and its file is held under another SHA-256.
  intro j hj
  rw [Array.size_push] at hj
  by_cases hjr : j < wrong.size
  · have hget : (wrong.push (k : Int))[j]! = wrong[j]! := by
      rw [getElem!_pos (wrong.push (k : Int)) j (by rw [Array.size_push]; omega), getElem!_pos wrong j hjr,
        Array.getElem_push_lt hjr]
    rw [hget]
    obtain ⟨h0, hlt, h, hh, hs, hf, hd⟩ := invariant_3 j hjr
    exact ⟨h0, lt_of_lt_of_le hlt (by exact_mod_cast Nat.le_succ k), h, hh, hs, hf, hd⟩
  · have hje : j = wrong.size := by omega
    subst hje
    have hget : (wrong.push (k : Int))[wrong.size]! = (k : Int) := by
      rw [getElem!_pos (wrong.push (k : Int)) wrong.size (by rw [Array.size_push]; omega), Array.getElem_push_eq]
    rw [hget]
    obtain ⟨h, hlt, hf, hd⟩ := invariant_9.mp if_cond
    refine ⟨by omega, by exact_mod_cast Nat.lt_succ_self k, h, by omega, by omega, ?_⟩
    simpa using And.intro hf hd
