import «ascii-rules.def»
import «ascii-rules.spec»

set_option velvet.semantics.termination "total"

open AsciiRules

prove_correct startsAt by
  velvet_vcgen [startsAt] with (expose_names; try finish)

prove_correct continuesAt by
  velvet_vcgen [continuesAt] with (expose_names; try finish)

prove_correct identifierPointAt by
  velvet_vcgen [identifierPointAt] with (expose_names; try finish)

prove_correct pointSet by
  velvet_vcgen [pointSet] with (expose_names; try finish)
  · intro x
    rw [invariant_2 x, show k = chars.size by omega, Array.extract_size]
  · intro x
    rw [Std.HashSet.contains_insert, invariant_2 x, Array.extract_succ_right (by omega) h_loop, Array.contains_push,
      getElem!_pos chars k h_loop, Bool.or_comm, BEq.comm]

prove_correct partEnd by
  velvet_vcgen [partEnd] with (expose_names; try finish)

prove_correct identifierAt by
  velvet_vcgen [identifierAt] with (expose_names; try finish)

prove_correct partEndAt by
  velvet_vcgen [partEndAt] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop)
  all_goals intro hp
  all_goals (try rw [continuesAt_set text masked partChars parts «end» hp h_loop.2] at if_cond_1)
  · exact (partEnd_ge text masked partChars j if_cond).symm
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    by_cases hm : more = true
    · have := h_done_with hm
      rw [← invariant_3 hp, partEnd_ge text masked partChars «end» (by omega)]; omega
    · exact invariant_4 hp hm
  · rw [← invariant_3 hp, partEnd_step text masked partChars «end» h_loop.2 if_cond_1]
  · intro _
    rw [← invariant_3 hp, partEnd_stop text masked partChars «end» h_loop.2 if_cond_1]

prove_correct samePointsFrom by
  velvet_vcgen [samePointsFrom] with (expose_names; try finish)

prove_correct entryFrom by
  velvet_vcgen [entryFrom] with (expose_names; try finish)

prove_correct occursFrom by
  velvet_vcgen [occursFrom] with (expose_names; try finish)

prove_correct wholeAt by
  velvet_vcgen [wholeAt] with (expose_names; try finish)

prove_correct replacedFrom by
  velvet_vcgen [replacedFrom] with (expose_names; try finish)

prove_correct readBackFrom by
  velvet_vcgen [readBackFrom] with (expose_names; try finish)

prove_correct standInFrom by
  velvet_vcgen [standInFrom] with (expose_names; try finish)

prove_correct samePoints by
  velvet_vcgen [samePoints] with (expose_names; try finish)
  · rw [samePointsFrom_size a b 0 if_cond]
  · have hj : j = a.size := by omega
    subst hj
    rw [samePointsFrom_end a b _ (by simpa using if_cond) (le_refl _)] at invariant_2
    cases same <;> simp_all
  · rw [invariant_2, samePointsFrom_step a b j (by simpa using if_cond) h_loop]; simp [if_cond_1]
  · rw [invariant_2, samePointsFrom_step a b j (by simpa using if_cond) h_loop]; simp at if_cond_1; simp [if_cond_1]

prove_correct entryAt by
  velvet_vcgen [entryAt] with (expose_names; try finish)
  -- index maps the text of name to a place outside names
  · have hle := entryFrom_le names name 0
    by_cases hr : Pure.entryFrom names name 0 < names.size
    · obtain ⟨_, hg⟩ := entryFrom_index index names name require_1 hr
      rw [Std.HashMap.get!_eq_getElem!] at hg
      rw [hg] at if_cond_1
      simp at if_cond_1
      unfold Offset at *; omega
    · unfold Offset at *; congr 1; omega
  -- index maps the text of name to a place inside names
  · subst ensures_1
    simp only [Bool.or_eq_true, decide_eq_true_eq, not_or] at if_cond_1
    generalize hkv : index["".intercalate name.toList]! = k at *
    obtain ⟨⟨h0, hlt⟩, -⟩ := if_cond_1
    change ¬((names.size : Int) ≤ k) at hlt
    have hk := Int.toNat_of_nonneg (show 0 ≤ k by omega)
    simp only [Int.sub_zero]
    by_cases hs : Pure.samePointsFrom names[k.toNat]! name 0 = true
    · rw [ite_eq_left hs]
      have hle := entryFrom_le_hit names name 0 k.toNat (Nat.zero_le _) (by omega) hs
      obtain ⟨_, hg⟩ := entryFrom_index index names name require_1 (by unfold Offset at *; omega)
      rw [Std.HashMap.get!_eq_getElem!, hkv] at hg
      exact hg
    · rw [ite_eq_right hs]
      have hle := entryFrom_le names name 0
      by_cases hr : Pure.entryFrom names name 0 < names.size
      · obtain ⟨_, hg⟩ := entryFrom_index index names name require_1 hr
        rw [Std.HashMap.get!_eq_getElem!, hkv] at hg
        rw [hg, Int.toNat_natCast] at hs
        exact absurd (entryFrom_found names name 0 hr) hs
      · unfold Offset at *; congr 1; omega
  -- index doesn't hold the text of name
  · have hle := entryFrom_le names name 0
    by_cases hr : Pure.entryFrom names name 0 < names.size
    · exact absurd (entryFrom_index index names name require_1 hr).1 if_cond
    · unfold Offset at *; congr 1; omega

prove_correct wholeWordAt by
  velvet_vcgen [wholeWordAt] with (expose_names; try finish)
  all_goals (try simp only [extract_get0] at *)
  · simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond
    unfold Pure.wholeAt
    rcases if_cond with h | h
    · simp [h]
    · by_cases hw : word.size = 0
      · simp [hw]
      · by_cases ho : Pure.occursFrom text word p 0 = true
        · have := occursFrom_le text word p 0 ho (by omega); omega
        · simp [ho]
  · simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_lt] at if_cond
    rw [occursFrom_end text word p j (by omega)] at invariant_2
    have ho : Pure.occursFrom text word p 0 = same := by
      cases same <;> cases h : Pure.occursFrom text word p 0 <;> simp_all
    unfold Pure.wholeAt
    rw [ho]
    have hw : word.size > 0 := by omega
    cases same <;> simp [hw, if_cond.2]
  · simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_lt] at if_cond
    rw [invariant_2, occursFrom_step text word p j h_loop]; simp [if_cond_1]
  · simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_lt] at if_cond
    have hpj : p + j < text.size := by omega
    simp only [Decidable.not_not] at if_cond_1
    rw [invariant_2, occursFrom_step text word p j h_loop]
    simp only [if_cond_1, hpj, decide_true, Bool.true_and]

set_option maxHeartbeats 4000000 in
prove_correct replaceWhole by
  velvet_vcgen [replaceWhole] with (expose_names)
  all_goals (try simp only [extract_get0] at *)
  all_goals (try subst_vars)
  · omega
  · simp
  · rw [replacedFrom_end _ _ _ _ _ _ (by omega)] at invariant_2; simpa using invariant_2
  -- a whole word at p
  · omega
  · unfold Pure.wholeAt at if_cond
    simp only [decide_eq_true_eq] at if_cond
    exact if_cond.2.1
  · have hw := if_cond
    unfold Pure.wholeAt at hw
    simp only [decide_eq_true_eq] at hw
    rw [extract_all, ← invariant_2, replacedFrom_whole _ _ _ _ _ h_loop if_cond,
      replacedFrom_shift text partChars word name (p + 1) (word.size - 1), show p + 1 + (word.size - 1) = p + word.size by omega,
      Array.append_assoc]
  · unfold Pure.wholeAt at if_cond
    simp only [decide_eq_true_eq] at if_cond
    omega
  · omega
  · rw [extract_none name j (by omega)] at invariant_5; simpa using invariant_5
  · omega
  · omega
  · omega
  · rw [← invariant_5, extract_first name j h_loop_1, Array.push_eq_append]
    simp only [Array.append_assoc]
  all_goals first
    | assumption
    | omega
    | (rw [← invariant_2, Array.push_eq_append, replacedFrom_plain _ _ _ _ _ h_loop if_cond]
       simp only [Array.append_assoc])

prove_correct readBack by
  velvet_vcgen [readBack] with (expose_names; try finish)
  · simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_lt] at h_done_with
    rw [← invariant_1, readBackFrom_end _ _ _ _ _ (by by_cases h : k < standIns.size; exact Or.inr (h_done_with h); exact Or.inl (by omega))]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_1, readBackFrom_step _ _ _ _ _ h_loop.1 h_loop.2, ensures_1]

set_option maxHeartbeats 4000000 in
prove_correct toStandInPoints by
  velvet_vcgen [toStandInPoints] with (expose_names)
  -- partEndAt gives partEnd's end, the part set being the part code points
  all_goals (try (have he := ensures_1_2 invariant_4; subst he))
  all_goals (try simp only [extract_get0] at *)
  all_goals (try subst_vars)
  all_goals (try simp only [Int.ofNat_lt, Int.toNat_natCast] at *)
  all_goals (try rw [startsAt_set text masked startChars a i invariant_3 h_loop] at if_cond)
  -- the loop starts
  · omega
  · simp
  · assumption
  · assumption
  -- the loop ends
  · rw [standInFrom_end _ _ _ _ _ _ _ _ (by omega)] at invariant_2; simpa using invariant_2
  · rw [standInFrom_end _ _ _ _ _ _ _ _ (by omega)] at invariant_2
    simp only [Array.append_empty] at invariant_2
    rw [invariant_2]
    exact round_trip text masked startChars partChars names standIns
  -- an identifier starts at i: what entryAt requires
  · assumption
  -- its piece is written
  · omega
  · have hb := partEnd_bounds text masked partChars (i + 1)
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    rw [extract_all, ← invariant_2, standInFrom_start _ _ _ _ _ _ _ h_loop (by simpa using if_cond),
      standInFrom_shift text masked startChars partChars names standIns (i + 1), Array.append_assoc]
    congr 3
    · simp
    · unfold Offset at *; omega
  · have hb := partEnd_bounds text masked partChars (i + 1); unfold Offset at *; omega
  · have hb := partEnd_bounds text masked partChars (i + 1); unfold Offset at *; omega
  · rw [extract_none _ j (by omega)] at invariant_6; simpa using invariant_6
  · assumption
  · assumption
  · simp only [Int.ofNat_lt, Int.toNat_natCast] at h_loop_1; omega
  · simp only [Int.ofNat_lt, Int.toNat_natCast] at h_loop_1; omega
  · simp only [Int.ofNat_lt, Int.toNat_natCast] at h_loop_1
    rw [← invariant_6, extract_first _ j h_loop_1, Array.push_eq_append]
    simp only [Array.append_assoc]
  · assumption
  · assumption
  · assumption
  -- any other code point is kept
  · omega
  · omega
  · rw [← invariant_2, Array.push_eq_append, standInFrom_plain _ _ _ _ _ _ _ h_loop (by simpa using if_cond)]
    simp only [Array.append_assoc]
  all_goals assumption

prove_correct spotPartEndAtPastEnd by
  velvet_vcgen [spotPartEndAtPastEnd] with (expose_names; try finish)

prove_correct spotStandInReplaces by
  velvet_vcgen [spotStandInReplaces] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all)

prove_correct spotLiteralKept by
  velvet_vcgen [spotLiteralKept] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all)

prove_correct spotLongerIdentifierKept by
  velvet_vcgen [spotLongerIdentifierKept] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all)

prove_correct spotReadBack by
  velvet_vcgen [spotReadBack] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotPartOfLongerKept by
  velvet_vcgen [spotPartOfLongerKept] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotRoundTrip by
  velvet_vcgen [spotRoundTrip] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all)

prove_correct spotTwoEntries by
  velvet_vcgen [spotTwoEntries] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all [Std.HashMap.getElem_insert])

prove_correct spotTwoEntriesRoundTrip by
  velvet_vcgen [spotTwoEntriesRoundTrip] with (expose_names; try finish)
  all_goals first
    | (subst_vars; decide +kernel)
    | (intro m hm
       have : m = 0 ∨ m = 1 := by simp at hm; omega
       rcases this with rfl | rfl <;> simp_all [Std.HashMap.getElem_insert])
