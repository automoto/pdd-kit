import «fstar-lib-rules.def»
import «fstar-lib-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct marked by
  velvet_vcgen [marked] with finish [Pure.marked]

prove_correct needsDone by
  velvet_vcgen [needsDone] with finish [Pure.marked]

prove_correct readyModules by
  velvet_vcgen [readyModules] with (expose_names; try finish)
  · -- The module just found ready joins the list: it is i, past every module listed before it.
    have hd : ¬ Pure.marked done (i : Int) = true := by
      rw [FstarLibRules.marked_iff, ← ensures_1]; simpa using if_cond
    have hr : ¬ Pure.marked running (i : Int) = true := by
      rw [FstarLibRules.marked_iff, ← ensures_1_1]; simpa using if_cond_1
    intro j hj
    rw [Array.size_push] at hj
    by_cases hjr : j < ready.size
    · have hget : (ready.push (i : Int))[j]! = ready[j]! := by
        rw [getElem!_pos (ready.push (i : Int)) j (by rw [Array.size_push]; omega), getElem!_pos ready j hjr,
          Array.getElem_push_lt hjr]
      rw [hget]
      obtain ⟨h0, hlt, hd', hr', hn⟩ := invariant_2 j hjr
      exact ⟨h0, lt_of_lt_of_le hlt (by exact_mod_cast Nat.le_succ i), hd', hr', hn⟩
    · have hje : j = ready.size := by omega
      subst hje
      have hget : (ready.push (i : Int))[ready.size]! = (i : Int) := by
        rw [getElem!_pos (ready.push (i : Int)) ready.size (by rw [Array.size_push]; omega), Array.getElem_push_eq]
      rw [hget]
      exact ⟨by omega, by exact_mod_cast Nat.lt_succ_self i, hd, hr, ensures_1_2.mp if_cond_2⟩
  · -- A module being checked is skipped, and every module before it stays offered.
    intro m hm hd hr hn
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact invariant_3 m hlt hd hr hn
    · subst heq
      exact absurd ((FstarLibRules.marked_iff _ _).mpr (ensures_1_1.mp (by simpa using if_cond_1))) hr
  · -- A module checked is skipped, and every module before it stays offered.
    intro m hm hd hr hn
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact invariant_3 m hlt hd hr hn
    · subst heq
      exact absurd ((FstarLibRules.marked_iff _ _).mpr (ensures_1.mp (by simpa using if_cond))) hd

prove_correct missingSources by
  velvet_vcgen [missingSources] with finish
