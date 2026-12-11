import «mutant-rules.test.def»

set_option velvet.semantics.termination "total"

namespace MutantRulesTestProof

/-- JS's slice with in-range-or-beyond nonnegative bounds, as characters: drop the start, take up to the end. -/
theorem toList_slice (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  obtain ⟨A, rfl⟩ := Int.eq_ofNat_of_zero_le ha
  obtain ⟨B, rfl⟩ := Int.eq_ofNat_of_zero_le hb
  have hA0 : ¬ ((A : Int) < 0) := by omega
  have hB0 : ¬ ((B : Int) < 0) := by omega
  have hL : s.toList.length = s.length := String.length_toList
  unfold JSString.slice
  simp only [hA0, hB0, ↓reduceIte, Int.toNat_natCast, String.toList_ofList]
  have eA : (min (s.length : Int) (A : Int)).toNat = min s.length A := by omega
  have eB : (min (s.length : Int) (B : Int)).toNat = min s.length B := by omega
  rw [eA, eB]
  by_cases hAl : A ≤ s.length
  · rw [show min s.length A = A from Nat.min_eq_right hAl]
    by_cases hBl : B ≤ s.length
    · rw [show min s.length B = B from Nat.min_eq_right hBl]
    · rw [show min s.length B = s.length from Nat.min_eq_left (by omega)]
      rw [List.take_of_length_le (by simp; omega), List.take_of_length_le (by simp; omega)]
  · rw [show min s.length A = s.length from Nat.min_eq_left (by omega)]
    rw [List.drop_of_length_le (by omega), List.drop_of_length_le (by omega)]
    simp

/-- The four clauses of applied's contract fix its result: the text before the span, the replacement, the text after. -/
theorem applied_toList (text r : String) (S E : Nat) (h1 : S ≤ E) (h2 : E ≤ text.length) :
    (applied text S E r).toList = text.toList.take S ++ r.toList ++ text.toList.drop E := by
  obtain ⟨hlen, hpre, hmid, hpost⟩ := applied_spec text S E r ⟨by omega, by exact_mod_cast h1, by exact_mod_cast h2⟩
  generalize applied text S E r = res at *
  have hR : r.toList.length = r.length := String.length_toList
  have hT : text.toList.length = text.length := String.length_toList
  have hL : res.toList.length = S + r.length + (text.length - E) := by
    rw [String.length_toList]; omega
  have p1 := congrArg String.toList hpre
  rw [toList_slice _ _ _ (le_refl 0) (Int.natCast_nonneg _), toList_slice _ _ _ (le_refl 0) (Int.natCast_nonneg _)] at p1
  simp only [Int.toNat_zero, Int.toNat_natCast, List.drop_zero, Nat.sub_zero] at p1
  have p2 := congrArg String.toList hmid
  rw [toList_slice _ _ _ (Int.natCast_nonneg _) (add_nonneg (Int.natCast_nonneg _) (Int.natCast_nonneg _)),
    show ((S : Int) + (r.length : Int)).toNat = S + r.length by omega] at p2
  simp only [Int.toNat_natCast, Nat.add_sub_cancel_left] at p2
  have p3 := congrArg String.toList hpost
  rw [toList_slice _ _ _ (add_nonneg (Int.natCast_nonneg _) (Int.natCast_nonneg _)) (Int.natCast_nonneg _), toList_slice _ _ _ (Int.natCast_nonneg _) (Int.natCast_nonneg _),
    show ((S : Int) + (r.length : Int)).toNat = S + r.length by omega] at p3
  simp only [Int.toNat_natCast] at p3
  rw [List.take_of_length_le (by simp; omega), List.take_of_length_le (by simp; omega)] at p3
  calc res.toList = res.toList.take S ++ ((res.toList.drop S).take r.length ++ (res.toList.drop S).drop r.length) := by
        rw [List.take_append_drop, List.take_append_drop]
    _ = text.toList.take S ++ r.toList ++ text.toList.drop E := by
        rw [p1, p2, List.drop_drop, p3, List.append_assoc]

theorem contains_iff_getElem! (a : Array Int) (y : Int) : a.contains y = true ↔ ∃ k < a.size, a[k]! = y := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨k, hk, rfl⟩; exact ⟨k, hk, getElem!_pos a k hk⟩
  · rintro ⟨k, hk, rfl⟩; exact ⟨k, hk, (getElem!_pos a k hk).symm⟩

end MutantRulesTestProof

open MutantRulesTestProof

prove_correct spotSwapReplacesSpan by
  velvet_vcgen [spotSwapReplacesSpan] with (expose_names)
  have h := applied_toList "x < 3" ">" 2 3 (by decide) (by decide)
  simp only [Pure.spotSwapReplacesSpan]
  apply String.toList_inj.mp
  rw [show ((2 : Int)) = ((2 : Nat) : Int) by rfl, show ((3 : Int)) = ((3 : Nat) : Int) by rfl, h]
  decide

prove_correct spotDropRemovesSpan by
  velvet_vcgen [spotDropRemovesSpan] with (expose_names)
  have h := applied_toList "a && b" "" 1 6 (by decide) (by decide)
  simp only [Pure.spotDropRemovesSpan]
  apply String.toList_inj.mp
  rw [show ((1 : Int)) = ((1 : Nat) : Int) by rfl, show ((6 : Int)) = ((6 : Nat) : Int) by rfl, h]
  decide

prove_correct spotFirstHasSmallestKey by
  velvet_vcgen [spotFirstHasSmallestKey] with (expose_names)
  simp only [Pure.spotFirstHasSmallestKey]
  obtain ⟨h1, h2, h3, h4, h5⟩ := operatorFirsts_spec #["a", "b", "a"] #[5, 7, 3] rfl
  generalize operatorFirsts _ _ = res at *
  obtain ⟨k, hk, hke⟩ := h2 0 (by decide)
  have hsz : 0 < res.size := by omega
  obtain ⟨hlo, hhi⟩ := h1 0 hsz
  simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
  rcases (by omega : res[0]! = 0 ∨ res[0]! = 1 ∨ res[0]! = 2) with h | h | h
  · have := h4 0 2 hsz (by decide) (by rw [h]; decide)
    rw [h] at this
    simp at this
  · have hk0 : k ≠ 0 := by
      intro e
      subst e
      rw [h] at hke
      simp at hke
    obtain ⟨i, hi, hie, hj⟩ := h5 0 k (by omega) hk
    exact absurd hke.symm (hj 0 (Nat.zero_le _))
  · exact h

prove_correct spotEqualKeysTakeEarlier by
  velvet_vcgen [spotEqualKeysTakeEarlier] with (expose_names)
  simp only [Pure.spotEqualKeysTakeEarlier]
  obtain ⟨h1, h2, h3, h4, h5⟩ := operatorFirsts_spec #["a", "a"] #[4, 4] rfl
  generalize operatorFirsts _ _ = res at *
  obtain ⟨k, hk, hke⟩ := h2 0 (by decide)
  have hsz : 0 < res.size := by omega
  split
  · obtain ⟨hlo, hhi⟩ := h1 0 hsz
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    rcases (by omega : res[0]! = 0 ∨ res[0]! = 1) with h | h
    · exact h
    · have := h4 0 0 hsz (by decide) (by rw [h]; decide)
      rw [h] at this
      simp at this
  · omega

prove_correct spotRestBySmallerKey by
  velvet_vcgen [spotRestBySmallerKey] with (expose_names)
  simp only [Pure.spotRestBySmallerKey]
  obtain ⟨h1, h2, h3, h4⟩ := restByKey_spec #[0] #[1, 9, 5] #[0, 2, 1]
  generalize restByKey _ _ _ = res at *
  obtain ⟨k, hk, hke⟩ := (contains_iff_getElem! res 2).mp (h2 2 (by decide) (by simp))
  have hsz : 0 < res.size := by omega
  obtain ⟨hlo, hhi, hnot⟩ := h1 0 hsz
  simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
  rcases (by omega : res[0]! = 0 ∨ res[0]! = 1 ∨ res[0]! = 2) with h | h | h
  · rw [h] at hnot
    simp at hnot
  · have hk0 : k ≠ 0 := by
      intro e
      subst e
      rw [h] at hke
      simp at hke
    have := h3 0 k (by omega) hk
    rw [h, hke] at this
    simp at this
  · exact h

prove_correct spotRestEqualKeysInFileOrder by
  velvet_vcgen [spotRestEqualKeysInFileOrder] with (expose_names)
  simp only [Pure.spotRestEqualKeysInFileOrder]
  obtain ⟨h1, h2, h3, h4⟩ := restByKey_spec #[] #[4, 4] #[1, 0]
  generalize restByKey _ _ _ = res at *
  obtain ⟨k, hk, hke⟩ := (contains_iff_getElem! res 0).mp (h2 0 (by decide) (by simp))
  have hsz : 0 < res.size := by omega
  split
  · obtain ⟨hlo, hhi, hnot⟩ := h1 0 hsz
    simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi
    rcases (by omega : res[0]! = 0 ∨ res[0]! = 1) with h | h
    · exact h
    · have hk0 : k ≠ 0 := by
        intro e
        subst e
        rw [h] at hke
        simp at hke
      have := h3 0 k (by omega) hk
      rw [h, hke] at this
      simp at this
  · omega

prove_correct spotFirstTwoDiffer by
  velvet_vcgen [spotFirstTwoDiffer] with (expose_names)
  simp only [Pure.spotFirstTwoDiffer]
  obtain ⟨h1, h2, h3, h4, h5⟩ := keyOrder_spec #["x", "x", "y"] #[1, 2, 3] #[0, 1, 2] rfl
  generalize keyOrder _ _ _ = res at *
  obtain ⟨p, hp, hpe⟩ := (contains_iff_getElem! res 0).mp (h2 0 (by decide))
  obtain ⟨q, hq, hqe⟩ := (contains_iff_getElem! res 2).mp (h2 2 (by decide))
  have hpq : p ≠ q := by
    intro e
    subst e
    rw [hpe] at hqe
    simp at hqe
  have h1sz : 1 < res.size := by omega
  obtain ⟨hlo0, hhi0⟩ := h1 0 (by omega)
  obtain ⟨hlo1, hhi1⟩ := h1 1 h1sz
  simp only [List.size_toArray, List.length_cons, List.length_nil] at hhi0 hhi1
  split
  · exfalso
    omega
  · simp only [decide_eq_true_eq, Int.sub_zero]
    refine ⟨hlo0, by simp; omega, hlo1, by simp; omega, ?_⟩
    intro heq
    obtain ⟨k0, hk0, hx⟩ := h4 0 1 (by decide) h1sz heq 0 (by decide)
    obtain ⟨k2, hk2, hy⟩ := h4 0 1 (by decide) h1sz heq 2 (by decide)
    obtain rfl : k0 = 0 := by omega
    obtain rfl : k2 = 0 := by omega
    rw [hx] at hy
    simp at hy

prove_correct spotSampleTakesOrderHead by
  velvet_vcgen [spotSampleTakesOrderHead] with (expose_names)
  simp only [Pure.spotSampleTakesOrderHead]
  obtain ⟨h1, h2, h3, h4, h5⟩ := sampledIndices_spec #[2, 0, 1] 2
  generalize sampledIndices _ _ = res at *
  simp only [List.size_toArray, List.length_cons, List.length_nil] at h2 h3 h4 h5
  obtain ⟨p, hp, hpe⟩ := (contains_iff_getElem! res 2).mp (h5 (by decide) 0 (by decide) (by decide) (by decide) (by decide))
  obtain ⟨q, hq, hqe⟩ := (contains_iff_getElem! res 0).mp (h5 (by decide) 1 (by decide) (by decide) (by decide) (by decide))
  have hpq : p ≠ q := by
    intro e
    subst e
    rw [hpe] at hqe
    simp at hqe
  have h1sz : 1 < res.size := by omega
  have hin : ∀ k < res.size, res[k]! = 2 ∨ res[k]! = 0 := by
    intro k hk
    obtain ⟨j, hj, hjm, hje⟩ := h4 (by decide) k hk
    rcases (by omega : j = 0 ∨ j = 1) with rfl | rfl
    · left; rw [← hje]; decide
    · right; rw [← hje]; decide
  have hlt := h1 0 1 (by decide) h1sz
  rcases hin 0 (by omega) with h0 | h0 <;> rcases hin 1 h1sz with h1' | h1' <;> omega

prove_correct spotSampleTakesAll by
  velvet_vcgen [spotSampleTakesAll] with (expose_names)
  simp only [Pure.spotSampleTakesAll]
  obtain ⟨h1, h2, h3, h4, h5⟩ := sampledIndices_spec #[1, 0] 5
  generalize sampledIndices _ _ = res at *
  simp only [List.size_toArray, List.length_cons, List.length_nil] at h2 h3 h4 h5
  obtain ⟨p, hp, hpe⟩ := (contains_iff_getElem! res 0).mp (h3 (by decide) 0 (by decide))
  obtain ⟨q, hq, hqe⟩ := (contains_iff_getElem! res 1).mp (h3 (by decide) 1 (by decide))
  have hpq : p ≠ q := by
    intro e
    subst e
    rw [hpe] at hqe
    simp at hqe
  have hle : res.size ≤ 2 := by
    by_contra hc
    have a01 := h1 0 1 (by decide) (by omega)
    have a12 := h1 1 2 (by decide) (by omega)
    have b0 := h2 0 (by omega)
    have b2 := h2 2 (by omega)
    omega
  omega

prove_correct spotTieOutOfOrderUnsorted by
  velvet_vcgen [spotTieOutOfOrderUnsorted] with (expose_names)
  simp only [Pure.spotTieOutOfOrderUnsorted]
  obtain ⟨h1, h2, h3, h4⟩ := sortedByKey_spec #[1, 0] #[4, 4]
  generalize sortedByKey _ _ = r at *
  cases r
  · rfl
  · exfalso
    have := h4 rfl 0 1 (by decide) (by decide)
    simp at this

prove_correct spotMissingIndexUnsorted by
  velvet_vcgen [spotMissingIndexUnsorted] with (expose_names)
  simp only [Pure.spotMissingIndexUnsorted]
  obtain ⟨h1, h2, h3, h4⟩ := sortedByKey_spec #[0] #[1, 2]
  generalize sortedByKey _ _ = r at *
  cases r
  · rfl
  · exfalso
    have := h1 rfl
    simp at this
