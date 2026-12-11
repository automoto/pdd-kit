import «mutant-rules.def»

set_option velvet.semantics.termination "total"

namespace MutantRulesProof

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

/-- The text `applied` builds, as characters: the text before the span, the replacement, the text after it. -/
theorem applied_toList (text r : String) (S E : Nat) :
    (Pure.applied text S E r).toList = text.toList.take S ++ r.toList ++ text.toList.drop E := by
  simp only [Pure.applied, String.toList_append]
  rw [toList_slice _ _ _ (le_refl 0) (Int.natCast_nonneg _), toList_slice _ _ _ (Int.natCast_nonneg _) (Int.natCast_nonneg _)]
  simp only [Int.toNat_natCast, Int.toNat_zero, List.drop_zero, Nat.sub_zero, ← String.length_toList]
  congr 1
  apply List.take_of_length_le
  simp [List.length_drop]

theorem push_getElem!_lt {α : Type} [Inhabited α] (a : Array α) (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_getElem!_size {α : Type} [Inhabited α] (a : Array α) (x : α) :
    (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem extract_contains_iff {α : Type} [Inhabited α] [BEq α] [LawfulBEq α] (a : Array α) (i : Nat) (x : α) :
    (a.extract 0 i).contains x = true ↔ ∃ p < i, p < a.size ∧ a[p]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨p, hp, hx⟩
    simp only [Array.size_extract] at hp
    refine ⟨p, by omega, by omega, ?_⟩
    rw [Array.getElem_extract] at hx
    rw [getElem!_pos a p (by omega)]
    simpa using hx
  · rintro ⟨p, hp, hpa, hx⟩
    refine ⟨p, by simp [Array.size_extract]; omega, ?_⟩
    rw [Array.getElem_extract]
    rw [getElem!_pos a p hpa] at hx
    simpa using hx

/-! `rest` with `x` inserted at position `pos`, as restByKey builds it. -/

theorem inserted_size (rest : Array Int) (pos : Nat) (x : Int) (h : pos ≤ rest.size) :
    ((rest.extract 0 pos).push x ++ rest.extract pos rest.size).size = rest.size + 1 := by
  simp [Array.size_extract]; omega

theorem inserted_lt (rest : Array Int) (pos : Nat) (x : Int) (h : pos ≤ rest.size) {k : Nat} (hk : k < pos) :
    ((rest.extract 0 pos).push x ++ rest.extract pos rest.size)[k]! = rest[k]! := by
  have hs := inserted_size rest pos x h
  rw [getElem!_pos ((rest.extract 0 pos).push x ++ rest.extract pos rest.size) k (by omega), getElem!_pos rest k (by omega)]
  rw [Array.getElem_append_left (by simp [Array.size_extract]; omega)]
  rw [Array.getElem_push_lt (by simp [Array.size_extract]; omega)]
  simp [Array.getElem_extract]

theorem inserted_at (rest : Array Int) (pos : Nat) (x : Int) (h : pos ≤ rest.size) :
    ((rest.extract 0 pos).push x ++ rest.extract pos rest.size)[pos]! = x := by
  have hs := inserted_size rest pos x h
  rw [getElem!_pos ((rest.extract 0 pos).push x ++ rest.extract pos rest.size) pos (by omega)]
  rw [Array.getElem_append_left (by simp [Array.size_extract]; omega)]
  have : (rest.extract 0 pos).size = pos := by simp [Array.size_extract]; omega
  rw [Array.getElem_push]
  simp [this]

theorem inserted_gt (rest : Array Int) (pos : Nat) (x : Int) (h : pos ≤ rest.size) {k : Nat} (hk1 : pos < k)
    (hk2 : k ≤ rest.size) : ((rest.extract 0 pos).push x ++ rest.extract pos rest.size)[k]! = rest[k - 1]! := by
  have hs := inserted_size rest pos x h
  rw [getElem!_pos ((rest.extract 0 pos).push x ++ rest.extract pos rest.size) k (by omega), getElem!_pos rest (k - 1) (by omega)]
  rw [Array.getElem_append_right (by simp [Array.size_extract]; omega)]
  simp only [Array.getElem_extract, Array.size_push, Array.size_extract]
  congr 1
  omega

theorem mem_of_mem_extract' {a : Array Int} {s e : Nat} {y : Int} (hy : y ∈ a.extract s e) : y ∈ a := by
  obtain ⟨k, hk, rfl⟩ := Array.mem_iff_getElem.mp hy
  simp only [Array.getElem_extract]
  exact Array.getElem_mem _

theorem inserted_mem (rest : Array Int) (pos : Nat) (x y : Int) (h : pos ≤ rest.size) :
    y ∈ (rest.extract 0 pos).push x ++ rest.extract pos rest.size ↔ y ∈ rest ∨ y = x := by
  simp only [Array.mem_append, Array.mem_push]
  constructor
  · rintro ((hy | hy) | hy)
    · exact Or.inl (mem_of_mem_extract' hy)
    · exact Or.inr hy
    · exact Or.inl (mem_of_mem_extract' hy)
  · rintro (hy | hy)
    · obtain ⟨k, hk, rfl⟩ := Array.mem_iff_getElem.mp hy
      by_cases hka : k < pos
      · left; left; exact Array.mem_iff_getElem.mpr ⟨k, by simp [Array.size_extract]; omega, by simp [Array.getElem_extract]⟩
      · right; exact Array.mem_iff_getElem.mpr ⟨k - pos, by simp [Array.size_extract]; omega, by simp [Array.getElem_extract]; congr 1; omega⟩
    · left; right; exact hy

theorem ins_eq (rest : Array Int) (pos : Nat) (x : Int) :
    rest.extract 0 pos ++ { toList := [x] } ++ rest.extract pos rest.size =
      (rest.extract 0 pos).push x ++ rest.extract pos rest.size := by
  rw [Array.push_eq_append]

theorem contains_iff_getElem! (a : Array Int) (y : Int) : a.contains y = true ↔ ∃ k < a.size, a[k]! = y := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem]
  constructor
  · rintro ⟨k, hk, rfl⟩; exact ⟨k, hk, getElem!_pos a k hk⟩
  · rintro ⟨k, hk, rfl⟩; exact ⟨k, hk, (getElem!_pos a k hk).symm⟩

theorem push_contains_iff (a : Array Int) (x y : Int) : (a.push x).contains y = true ↔ a.contains y = true ∨ y = x := by
  rw [Array.contains_iff_mem, Array.contains_iff_mem, Array.mem_push]

theorem append_getElem!_left {α : Type} [Inhabited α] (a b : Array α) {k : Nat} (h : k < a.size) :
    (a ++ b)[k]! = a[k]! := by
  rw [getElem!_pos (a ++ b) k (by simp; omega), getElem!_pos a k h, Array.getElem_append_left h]

theorem append_getElem!_right {α : Type} [Inhabited α] (a b : Array α) {k : Nat} (h1 : a.size ≤ k)
    (h2 : k < a.size + b.size) : (a ++ b)[k]! = b[k - a.size]! := by
  rw [getElem!_pos (a ++ b) k (by simp; omega), getElem!_pos b (k - a.size) (by omega), Array.getElem_append_right h1]

/-- The set sampledIndices builds holds exactly the order's entries before position max. -/
theorem set_contains_iff (order : Array Int) (s : Std.HashSet Int) (max : Int) (j : Nat) (h1 : j ≤ order.size)
    (h2 : j = 0 ∨ (j : Int) ≤ max) (h3 : ∀ q < j, s.contains order[q]! = true)
    (h4 : ∀ x : Int, s.contains x = true → ∃ q < j, order[q]! = x)
    (hd : ¬ (j < order.size ∧ (j : Int) + 1 ≤ max)) (x : Int) :
    s.contains x = true ↔ ∃ k < order.size, (k : Int) < max ∧ order[k]! = x := by
  constructor
  · intro hx
    obtain ⟨q, hq, he⟩ := h4 x hx
    refine ⟨q, by omega, ?_, he⟩
    rcases h2 with h | h
    · omega
    · omega
  · rintro ⟨k, hk, hkm, he⟩
    have hkj : k < j := by
      by_cases hj : j < order.size
      · have : ¬ ((j : Int) + 1 ≤ max) := fun h => hd ⟨hj, h⟩
        omega
      · omega
    rw [← he]
    exact h3 k hkj

theorem fresh_of_unseen {ops : Array String} {firsts : Array Int} {i k : Nat}
    (h4 : ∀ p < i, ∃ m < firsts.size, ops[firsts[m]!.toNat]! = ops[p]!)
    (h10 : ∀ m < k, ¬ ops[firsts[m]!.toNat]! = ops[i]!) (hk : ¬ k < firsts.size) :
    ∀ p < i, ops[p]! ≠ ops[i]! := by
  intro p hp heq
  obtain ⟨m, hm, hme⟩ := h4 p hp
  exact h10 m (by omega) (hme.trans heq)

theorem seen_prefix {ops : Array String} {firsts : Array Int} {i k : Nat}
    (h3 : ∀ m < firsts.size, ∃ p < i, ops[p]! = ops[firsts[m]!.toNat]!)
    (h9 : ∃ m < k, ops[firsts[m]!.toNat]! = ops[i]!) (hk : k ≤ firsts.size) :
    ∃ p < i, ops[p]! = ops[i]! := by
  obtain ⟨m, hm, hme⟩ := h9
  obtain ⟨p, hp, hpe⟩ := h3 m (by omega)
  exact ⟨p, hp, hpe.trans hme⟩

theorem lex_trans {ka kb kc a b c : Int} (h1 : ka < kb ∨ ka = kb ∧ a < b) (h2 : kb < kc ∨ kb = kc ∧ b < c) :
    ka < kc ∨ ka = kc ∧ a < c := by
  omega

theorem adj_of_not {ka kb a b : Int} (h : ¬(!(decide (ka < kb) || decide (ka = kb) && decide (a < b))) = true) :
    ka < kb ∨ ka = kb ∧ a < b := by
  simp at h
  by_cases hlt : ka < kb
  · exact Or.inl hlt
  · exact Or.inr (h (not_lt.mp hlt))

/-- An array of distinct entries in [0, n) that lists every one of them has n entries. -/
theorem size_of_listing (res : Array Int) (n : Nat) (h1 : ∀ k < res.size, 0 ≤ res[k]! ∧ res[k]! < n)
    (h2 : ∀ i < n, res.contains (i : Int) = true)
    (h3 : ∀ a b : Nat, a < b → b < res.size → res[a]! ≠ res[b]!) : res.size = n := by
  have hle : res.size ≤ n := by
    have := Fintype.card_le_of_injective
      (fun k : Fin res.size => (⟨(res[k.1]!).toNat, by have := h1 k.1 k.2; omega⟩ : Fin n)) (by
        intro a b hab
        simp only [Fin.mk.injEq] at hab
        have ha := h1 a.1 a.2
        have hb := h1 b.1 b.2
        have heq : res[a.1]! = res[b.1]! := by omega
        by_contra hne
        rcases lt_or_gt_of_ne (Fin.val_ne_of_ne hne) with h | h
        · exact h3 a b h b.2 heq
        · exact h3 b a h a.2 heq.symm)
    simpa using this
  have hge : n ≤ res.size := by
    have hex : ∀ i : Fin n, ∃ k, k < res.size ∧ res[k]! = (i.1 : Int) := fun i => by
      obtain ⟨k, hk, he⟩ := (contains_iff_getElem! res _).mp (h2 i.1 i.2)
      exact ⟨k, hk, he⟩
    choose f hf using hex
    have := Fintype.card_le_of_injective (fun i : Fin n => (⟨f i, (hf i).1⟩ : Fin res.size)) (by
      intro a b hab
      simp only [Fin.mk.injEq] at hab
      have ha := (hf a).2
      have hb := (hf b).2
      rw [hab] at ha
      ext
      omega)
    simpa using this
  omega

/-- n distinct entries, each in [0, n), list every index below n. -/
theorem covers_of_distinct (a : Array Int) (n : Nat) (hsize : a.size = n)
    (hr : ∀ k < a.size, 0 ≤ a[k]! ∧ a[k]! < n)
    (hd : ∀ x y : Nat, x < y → y < a.size → a[x]! ≠ a[y]!) : ∀ i < n, a.contains (i : Int) = true := by
  intro i hi
  let f : Fin n → Fin n := fun k => ⟨(a[k.1]!).toNat, by have := hr k.1 (by omega); omega⟩
  have hinj : Function.Injective f := by
    intro x y hxy
    simp only [f, Fin.mk.injEq] at hxy
    have hx := hr x.1 (by omega)
    have hy := hr y.1 (by omega)
    have heq : a[x.1]! = a[y.1]! := by omega
    by_contra hne
    rcases lt_or_gt_of_ne (Fin.val_ne_of_ne hne) with h | h
    · exact hd x y h (by omega) heq
    · exact hd y x h (by omega) heq.symm
  obtain ⟨k, hk⟩ := (Finite.injective_iff_surjective.mp hinj) ⟨i, hi⟩
  have hv := congrArg Fin.val hk
  simp only [f] at hv
  have hk0 := hr k.1 (by omega)
  exact (contains_iff_getElem! a _).mpr ⟨k.1, by omega, by omega⟩

/-- Entries strictly in order by key and index are distinct. -/
theorem distinct_of_sorted (keys a : Array Int)
    (hs : ∀ x y : Nat, x < y → y < a.size → keys[a[x]!.toNat]! < keys[a[y]!.toNat]! ∨
      keys[a[x]!.toNat]! = keys[a[y]!.toNat]! ∧ a[x]! < a[y]!) :
    ∀ x y : Nat, x < y → y < a.size → a[x]! ≠ a[y]! := by
  intro x y hxy hy heq
  rcases hs x y hxy hy with h | ⟨_, h⟩
  · rw [heq] at h; exact lt_irrefl _ h
  · rw [heq] at h; exact lt_irrefl _ h

end MutantRulesProof

open MutantRulesProof

prove_correct applied by
  velvet_vcgen [applied] with (expose_names; try finish [Pure.applied])
  all_goals
    obtain ⟨S, rfl⟩ := Int.eq_ofNat_of_zero_le require_1
    obtain ⟨E, rfl⟩ := Int.eq_ofNat_of_zero_le (le_trans require_1 require_2)
    have hSE : S ≤ E := by exact_mod_cast require_2
    have hEL : E ≤ text.toList.length := by rw [String.length_toList]; exact_mod_cast require_3
    have hA := applied_toList text replacement S E
    have hR : replacement.toList.length = replacement.length := String.length_toList
    have hT : text.toList.length = text.length := String.length_toList
    have hs : (text.toList.take S).length = S := by simp [List.length_take]; omega
    have hlen : (Pure.applied text S E replacement).length = S + replacement.length + (text.length - E) := by
      rw [← String.length_toList, hA]
      simp only [List.length_append, List.length_take, List.length_drop, hR, hT]
      omega
  · change (((Pure.applied text S E replacement).length : Nat) : Int) = ((text.length : Nat) : Int) - ((E : Int) - (S : Int)) + ((replacement.length : Nat) : Int)
    rw [hlen]
    omega
  · apply String.toList_inj.mp
    rw [toList_slice _ _ _ (le_refl 0) (Int.natCast_nonneg _), toList_slice _ _ _ (le_refl 0) (Int.natCast_nonneg _), hA]
    simp only [Int.toNat_natCast, Int.toNat_zero, List.drop_zero, Nat.sub_zero]
    rw [List.append_assoc, List.take_append_of_le_length (by omega)]
    simp
  · apply String.toList_inj.mp
    rw [toList_slice _ _ _ (Int.natCast_nonneg _) (add_nonneg (Int.natCast_nonneg _) (Int.natCast_nonneg _)), hA,
      show ((S : Int) + (replacement.length : Int)).toNat = S + replacement.length by omega]
    simp only [Int.toNat_natCast]
    rw [List.append_assoc, List.drop_append_of_le_length (by omega), List.drop_of_length_le (by omega)]
    simp [← hR]
  · apply String.toList_inj.mp
    rw [toList_slice _ _ _ (add_nonneg (Int.natCast_nonneg _) (Int.natCast_nonneg _)) (Int.natCast_nonneg _), toList_slice _ _ _ (Int.natCast_nonneg _) (Int.natCast_nonneg _), hA, hlen,
      show ((S : Int) + (replacement.length : Int)).toNat = S + replacement.length by omega]
    simp only [Int.toNat_natCast]
    have h1 : S + replacement.length + (text.length - E) - (S + replacement.length) = text.length - E := by omega
    rw [h1, List.drop_left' (by simp [List.length_append, hs, hR])]

prove_correct operatorFirsts by
  velvet_vcgen [operatorFirsts] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- An operator first read at i has no earlier index; one read before has one, through the firsts' entry for it.
  all_goals try (have hfresh := fresh_of_unseen invariant_4 (invariant_10 (by simpa using if_cond)) h_done_with)
  all_goals try (have hseen := seen_prefix invariant_3 (invariant_9 (by simpa using if_cond)) invariant_8)
  -- Every operator has its entry: the loop has read every index.
  · intro p hp
    exact invariant_4 p (by omega)
  -- The inner loop starts with the operator's first index as its best.
  · intro q hq1 hq2 _
    obtain rfl : q = i := by omega
    right
    exact ⟨rfl, le_refl _⟩
  -- Pushing the operator's best keeps every entry an index.
  · intro k hk
    simp only [Array.size_push] at hk
    by_cases hks : k < firsts.size
    · rw [push_getElem!_lt _ _ hks]
      exact invariant_2 k hks
    · obtain rfl : k = firsts.size := by omega
      rw [push_getElem!_size]
      exact ⟨by exact_mod_cast Nat.zero_le best, by exact_mod_cast (by omega : best < operators.size)⟩
  -- Each entry's operator has appeared by now: the new one is index i's.
  · intro k hk
    simp only [Array.size_push] at hk
    by_cases hks : k < firsts.size
    · rw [push_getElem!_lt _ _ hks]
      obtain ⟨p, hp, he⟩ := invariant_3 k hks
      exact ⟨p, by omega, he⟩
    · obtain rfl : k = firsts.size := by omega
      rw [push_getElem!_size, Int.toNat_natCast]
      exact ⟨i, by omega, invariant_17.symm⟩
  -- Every operator read so far has an entry: index i's is the new one.
  · intro p hp
    by_cases hpi : p < i
    · obtain ⟨k, hk, he⟩ := invariant_4 p hpi
      exact ⟨k, by simp; omega, by rw [push_getElem!_lt _ _ hk]; exact he⟩
    · obtain rfl : p = i := by omega
      exact ⟨firsts.size, by simp, by rw [push_getElem!_size, Int.toNat_natCast]; exact invariant_17⟩
  -- No two entries share an operator: index i's operator first appears at i, after every earlier entry's.
  · intro k m hk hm he
    simp only [Array.size_push] at hk hm
    have hold : ∀ k' < firsts.size, operators[(firsts[k']!).toNat]! ≠ operators[i]! := by
      intro k' hk' heq
      obtain ⟨p, hp, hpe⟩ := invariant_3 k' hk'
      exact hfresh _ hp (hpe.trans heq)
    by_cases hks : k < firsts.size <;> by_cases hms : m < firsts.size
    · rw [push_getElem!_lt _ _ hks, push_getElem!_lt _ _ hms] at he
      exact invariant_5 k m hks hms he
    · obtain rfl : m = firsts.size := by omega
      rw [push_getElem!_lt _ _ hks, push_getElem!_size, Int.toNat_natCast, invariant_17] at he
      exact absurd he (hold k hks)
    · obtain rfl : k = firsts.size := by omega
      rw [push_getElem!_lt _ _ hms, push_getElem!_size, Int.toNat_natCast, invariant_17] at he
      exact absurd he.symm (hold m hms)
    · omega
  -- Each entry has its operator's smallest key, the earliest index among equal keys.
  · intro k q hk hq he
    simp only [Array.size_push] at hk
    by_cases hks : k < firsts.size
    · rw [push_getElem!_lt _ _ hks] at he ⊢
      exact invariant_6 k q hks hq he
    · obtain rfl : k = firsts.size := by omega
      rw [push_getElem!_size, Int.toNat_natCast] at he ⊢
      rw [invariant_17] at he
      by_cases hqi : q < i
      · exact absurd he (hfresh _ hqi)
      · rcases invariant_18 q (by omega) (by omega) he with h | ⟨h1, h2⟩
        · left; exact h
        · right; exact ⟨h1, by exact_mod_cast h2⟩
  -- Entries come in the order their operators first appear.
  · intro k m hkm hm
    simp only [Array.size_push] at hm
    by_cases hms : m < firsts.size
    · rw [push_getElem!_lt _ _ (by omega : k < firsts.size), push_getElem!_lt _ _ hms]
      exact invariant_7 k m hkm hms
    · obtain rfl : m = firsts.size := by omega
      rw [push_getElem!_lt _ _ hkm, push_getElem!_size, Int.toNat_natCast, invariant_17]
      obtain ⟨p, hp, hpe⟩ := invariant_3 k hkm
      exact ⟨p, by omega, hpe, fun j hj heq => hfresh _ (by omega) heq⟩
  -- A smaller key of the same operator becomes the best.
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    exact if_cond_1.1.1
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    obtain ⟨_, hlt⟩ := if_cond_1
    intro q hq1 hq2 he
    by_cases hqj : q < j
    · rcases invariant_18 q hq1 hqj he with h | ⟨h1, _⟩
      · left; omega
      · left; omega
    · obtain rfl : q = j := by omega
      right
      exact ⟨rfl, le_refl _⟩
  -- Any other index of the operator keeps the best as it was.
  · intro q hq1 hq2 he
    by_cases hqj : q < j
    · exact invariant_18 q hq1 hqj he
    · obtain rfl : q = j := by omega
      have hnot : ¬ (keys[q]! < keys[best]!) := by
        intro hlt
        apply if_cond_1
        simp only [Bool.and_eq_true, decide_eq_true_eq]
        exact ⟨⟨he, by omega⟩, hlt⟩
      rcases lt_or_eq_of_le (not_lt.mp hnot) with h | h
      · left; exact h
      · right; exact ⟨h, by omega⟩
  -- An index whose operator appeared earlier adds no entry.
  · intro k hk
    obtain ⟨p, hp, he⟩ := invariant_3 k hk
    exact ⟨p, by omega, he⟩
  · intro p hp
    by_cases hpi : p < i
    · exact invariant_4 p hpi
    · obtain rfl : p = i := by omega
      obtain ⟨p', hp', he'⟩ := hseen
      obtain ⟨k, hk, hke⟩ := invariant_4 p' hp'
      exact ⟨k, hk, hke.trans he'⟩
  -- The search through firsts finds operator i's entry exactly when one of the firsts read so far has it.
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
    exact ⟨k, by omega, if_cond.2⟩
  · intro hs
    obtain ⟨m, hm, hme⟩ := invariant_9 hs
    exact ⟨m, by omega, hme⟩
  · intro hs m hm
    by_cases hmk : m < k
    · exact invariant_10 hs m hmk
    · obtain rfl : m = k := by omega
      intro heq
      apply if_cond
      simp only [Bool.and_eq_true, decide_eq_true_eq]
      have hr := invariant_2 m (by omega)
      exact ⟨⟨hr.1, hr.2⟩, heq⟩

prove_correct sortedByKey by
  velvet_vcgen [sortedByKey] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- At the end, with the check passed, every entry is an index and the entries are in order, so no index repeats;
  -- with as many entries as indices, every index appears.
  · intro hok m hm
    exact invariant_3 hok m (by omega)
  · intro hok
    exact covers_of_distinct byKey keys.size (invariant_2 hok) (fun m hm => invariant_3 hok m (by omega))
      (distinct_of_sorted keys byKey (fun x y hxy hy => invariant_4 hok x y hxy (by omega)))
  · intro hok a b hab hb
    exact invariant_4 hok a b hab (by omega)
  -- Entry k is an index, and comes after entry k - 1.
  · intro hok m hm
    have hr : 0 ≤ byKey[k]! ∧ byKey[k]! < (keys.size : Int) := by
      simp only [ne_eq, eq_self_iff_true, not_true_eq_false, decide_false, Bool.false_or, Bool.or_eq_true,
        decide_eq_true_eq, not_or, not_lt, not_le] at if_cond
      exact ⟨if_cond.1, if_cond.2⟩
    by_cases hmk : m < k
    · exact invariant_3 hok m hmk
    · obtain rfl : m = k := by omega
      exact hr
  · intro hok a b hab hb
    by_cases hbk : b < k
    · exact invariant_4 hok a b hab hbk
    · obtain rfl : b = k := by omega
      have hadj : keys[byKey[b - 1]!.toNat]! < keys[byKey[b]!.toNat]! ∨
          keys[byKey[b - 1]!.toNat]! = keys[byKey[b]!.toNat]! ∧ byKey[b - 1]! < byKey[b]! := by
        first
          | exact adj_of_not if_cond_2
          | exact adj_of_not if_cond_3
          | (exfalso; simp [hok] at if_cond_1; omega)
      by_cases ha : a = b - 1
      · rw [ha]; exact hadj
      · exact lex_trans (invariant_4 hok a (b - 1) (by omega) (by omega)) hadj
  · intro hok m hm
    have hr : 0 ≤ byKey[k]! ∧ byKey[k]! < (keys.size : Int) := by
      simp only [ne_eq, eq_self_iff_true, not_true_eq_false, decide_false, Bool.false_or, Bool.or_eq_true,
        decide_eq_true_eq, not_or, not_lt, not_le] at if_cond
      exact ⟨if_cond.1, if_cond.2⟩
    by_cases hmk : m < k
    · exact invariant_3 hok m hmk
    · obtain rfl : m = k := by omega
      exact hr
  · intro hok a b hab hb
    by_cases hbk : b < k
    · exact invariant_4 hok a b hab hbk
    · obtain rfl : b = k := by omega
      have hadj : keys[byKey[b - 1]!.toNat]! < keys[byKey[b]!.toNat]! ∨
          keys[byKey[b - 1]!.toNat]! = keys[byKey[b]!.toNat]! ∧ byKey[b - 1]! < byKey[b]! := by
        first
          | exact adj_of_not if_cond_2
          | exact adj_of_not if_cond_3
          | (exfalso; simp [hok] at if_cond_1; omega)
      by_cases ha : a = b - 1
      · rw [ha]; exact hadj
      · exact lex_trans (invariant_4 hok a (b - 1) (by omega) (by omega)) hadj

prove_correct restByInsertion by
  velvet_vcgen [restByInsertion] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- The search starts where i is read and every entry is below it.
  all_goals try (intro p hp; obtain ⟨h0, h1, -⟩ := invariant_4 p hp; exact ⟨h0, lt_trans h1 (by exact_mod_cast h_loop)⟩)
  -- At the end every index below keys.length has been read.
  · intro k hk
    obtain ⟨h0, h1, h2⟩ := invariant_4 k hk
    have hi : i = keys.size := by omega
    rw [hi] at h1
    exact ⟨h0, h1, h2⟩
  · intro p hp hn
    exact invariant_5 p (by omega) hn
  -- index counts with i.
  · rw [invariant_2]
    push_cast
    rfl
  -- Inserting index i adds one entry for one index read.
  · dsimp only
    rw [ins_eq, inserted_size _ _ _ invariant_7]
    omega
  -- Inserting index i keeps every entry an index read so far that firsts doesn't hold.
  · dsimp only
    subst invariant_2
    rw [ins_eq]
    have hat := invariant_7
    rw [inserted_size _ _ _ hat]
    intro k hk
    by_cases hk1 : k < «at»
    · rw [inserted_lt _ _ _ hat hk1]
      obtain ⟨a, b, c⟩ := invariant_4 k (by omega)
      exact ⟨a, lt_trans b (by exact_mod_cast Nat.lt_succ_self i), c⟩
    · by_cases hk2 : k = «at»
      · subst hk2
        rw [inserted_at _ _ _ hat]
        exact ⟨by exact_mod_cast Nat.zero_le i, by exact_mod_cast Nat.lt_succ_self i, by simpa using if_cond⟩
      · rw [inserted_gt _ _ _ hat (by omega) (by omega)]
        obtain ⟨a, b, c⟩ := invariant_4 (k - 1) (by omega)
        exact ⟨a, lt_trans b (by exact_mod_cast Nat.lt_succ_self i), c⟩
  -- Every index read so far that firsts doesn't hold is in the rest: index i is the one inserted.
  · dsimp only
    subst invariant_2
    rw [ins_eq]
    intro p hp hn
    rw [Array.contains_iff_mem, inserted_mem _ _ _ _ invariant_7]
    by_cases hpi : p < i
    · left
      exact Array.contains_iff_mem.mp (invariant_5 p hpi hn)
    · right
      obtain rfl : p = i := by omega
      rfl
  -- Index i goes after every entry whose key is no larger and before every entry whose key is larger.
  · dsimp only
    subst invariant_2
    rw [ins_eq]
    have hat := invariant_7
    have hexit : «at» < rest.size → keys[i]! < keys[(rest[«at»]!).toNat]! := by
      intro h
      cases hm : more
      · exact (invariant_11 (by simp [hm])).2
      · exfalso; apply h_done_with; simp [hm, h]
    have hge : ∀ q, «at» ≤ q → q < rest.size → keys[i]! < keys[(rest[q]!).toNat]! := by
      intro q hq1 hq2
      rcases Nat.eq_or_lt_of_le hq1 with h | h
      · subst h
        exact hexit hq2
      · rcases invariant_6 «at» q h hq2 with h' | ⟨h', _⟩
        · exact lt_trans (hexit (by omega)) h'
        · rw [← h']
          exact hexit (by omega)
    rw [inserted_size _ _ _ hat]
    intro a b hab hb
    by_cases ha : a < «at» <;> by_cases hb' : b < «at»
    · rw [inserted_lt _ _ _ hat ha, inserted_lt _ _ _ hat hb']
      exact invariant_6 a b hab (by omega)
    · by_cases hbe : b = «at»
      · subst hbe
        rw [inserted_lt _ _ _ hat ha, inserted_at _ _ _ hat, Int.toNat_natCast]
        have h1 := invariant_8 a ha
        have h2 := (invariant_4 a (by omega)).2.1
        rcases lt_or_eq_of_le h1 with h | h
        · left; exact h
        · right; exact ⟨h, h2⟩
      · rw [inserted_lt _ _ _ hat ha, inserted_gt _ _ _ hat (by omega) (by omega)]
        exact invariant_6 a (b - 1) (by omega) (by omega)
    · omega
    · by_cases hae : a = «at»
      · subst hae
        rw [inserted_at _ _ _ hat, inserted_gt _ _ _ hat (by omega) (by omega), Int.toNat_natCast]
        left
        exact hge (b - 1) (by omega) (by omega)
      · rw [inserted_gt _ _ _ hat (by omega) (by omega), inserted_gt _ _ _ hat (by omega) (by omega)]
        exact invariant_6 (a - 1) (b - 1) (by omega) (by omega)
  -- The search for i's place moves past an entry whose key is no larger, and stops at the first that is larger.
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
    simp only [h_loop_1.1, ↓reduceIte]
    omega
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
    omega
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    intro p hp
    by_cases hpa : p < «at»
    · exact invariant_8 p hpa
    · obtain rfl : p = «at» := by omega
      exact if_cond_1.2
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
    intro h
    exact absurd h_loop_1.1 h
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
    simp [h_loop_1.1]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
    intro _
    have h10 := invariant_10 «at» h_loop_1.2
    refine ⟨h_loop_1.2, ?_⟩
    by_contra hc
    apply if_cond_1
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    exact ⟨h10, not_lt.mp hc⟩
  · rw [invariant_2]
    push_cast
    rfl
  -- An index firsts holds is left out.
  · intro k hk
    obtain ⟨a, b, c⟩ := invariant_4 k hk
    exact ⟨a, lt_trans b (by exact_mod_cast Nat.lt_succ_self i), c⟩
  · intro p hp hn
    by_cases hpi : p < i
    · exact invariant_5 p hpi hn
    · obtain rfl : p = i := by omega
      exact absurd (by simpa using if_cond) hn

prove_correct restByKey by
  velvet_vcgen [restByKey] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- byKey passed the check: it lists every index once, in order.
  all_goals have ha : a = true := by simpa using if_cond
  -- At the end every entry of byKey has been read.
  · intro m hm
    obtain ⟨⟨p, hp, hpe⟩, hn⟩ := invariant_3 m hm
    obtain ⟨h0, h1⟩ := ensures_2 ha p (by omega)
    rw [← hpe]
    exact ⟨h0, h1, by rw [hpe]; exact hn⟩
  · intro i hi hn
    obtain ⟨p, hp, hpe⟩ := (contains_iff_getElem! byKey _).mp (ensures_3 ha i hi)
    rw [← hpe] at hn ⊢
    exact invariant_4 p (by omega) hn
  · have := ensures_1 ha
    omega
  -- Taking entry k keeps the rest in order: every earlier entry of the rest is an earlier entry of byKey.
  · simp only [Array.size_push]
    omega
  · intro m hm
    simp only [Array.size_push] at hm
    by_cases hms : m < rest.size
    · rw [push_getElem!_lt _ _ hms]
      obtain ⟨⟨p, hp, hpe⟩, hn⟩ := invariant_3 m hms
      exact ⟨⟨p, by omega, hpe⟩, hn⟩
    · obtain rfl : m = rest.size := by omega
      rw [push_getElem!_size]
      exact ⟨⟨k, by omega, rfl⟩, by simpa using if_cond_1⟩
  · intro p hp hn
    rw [push_contains_iff]
    by_cases hpk : p < k
    · exact Or.inl (invariant_4 p hpk hn)
    · obtain rfl : p = k := by omega
      exact Or.inr rfl
  · intro x y hxy hy
    simp only [Array.size_push] at hy
    by_cases hys : y < rest.size
    · rw [push_getElem!_lt _ _ (by omega : x < rest.size), push_getElem!_lt _ _ hys]
      exact invariant_5 x y hxy hys
    · obtain rfl : y = rest.size := by omega
      rw [push_getElem!_lt _ _ hxy, push_getElem!_size]
      obtain ⟨⟨p, hp, hpe⟩, _⟩ := invariant_3 x hxy
      rw [← hpe]
      exact ensures_4 ha p k hp h_loop
  -- The rest's entries stay indices: the one taken is byKey's entry k, which the check bounds.
  · intro m hm
    simp only [Array.size_push] at hm
    by_cases hms : m < rest.size
    · rw [push_getElem!_lt _ _ hms]
      exact invariant_6 m hms
    · obtain rfl : m = rest.size := by omega
      rw [push_getElem!_size]
      exact ensures_2 ha k h_loop
  -- Skipping an entry firsts holds keeps every other read entry in the rest.
  · intro m hm
    obtain ⟨⟨p, hp, hpe⟩, hn⟩ := invariant_3 m hm
    exact ⟨⟨p, by omega, hpe⟩, hn⟩
  · intro p hp hn
    by_cases hpk : p < k
    · exact invariant_4 p hpk hn
    · obtain rfl : p = k := by omega
      exact absurd (by simpa using if_cond_1) hn

prove_correct keyOrder by
  velvet_vcgen [keyOrder] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- Every entry is an index: the firsts' are, and the rest's are below keys.length, which is operators.length.
  · intro k hk
    simp only [Array.size_append] at hk
    by_cases hka : k < a.size
    · rw [append_getElem!_left _ _ hka]
      exact ensures_1 k hka
    · rw [append_getElem!_right _ _ (by omega) (by omega)]
      obtain ⟨h0, h1, _⟩ := ensures_1_1 (k - a.size) (by omega)
      exact ⟨h0, by rw [require_1]; exact h1⟩
  -- Every index is listed: among the firsts, or else in the rest.
  · intro i hi
    rw [Array.contains_iff_mem, Array.mem_append, ← Array.contains_iff_mem, ← Array.contains_iff_mem]
    by_cases hf : a.contains (i : Int) = true
    · exact Or.inl hf
    · exact Or.inr (ensures_2_1 i (by omega) hf)
  -- No index is listed twice: the firsts have different operators, the rest leaves the firsts out, and the rest is
  -- strictly ordered.
  · intro x y hxy hy heq
    simp only [Array.size_append] at hy
    by_cases hya : y < a.size
    · rw [append_getElem!_left _ _ (by omega : x < a.size), append_getElem!_left _ _ hya] at heq
      have := ensures_3 x y (by omega) hya (by rw [heq])
      omega
    · rw [append_getElem!_right a a_1 (k := y) (by omega) (by omega)] at heq
      by_cases hxa : x < a.size
      · rw [append_getElem!_left _ _ hxa] at heq
        have hin : a.contains a_1[y - a.size]! = true := (contains_iff_getElem! a _).mpr ⟨x, hxa, heq⟩
        exact (ensures_1_1 (y - a.size) (by omega)).2.2 hin
      · rw [append_getElem!_right a a_1 (k := x) (by omega) (by omega)] at heq
        rcases ensures_3_1 (x - a.size) (y - a.size) (by omega) (by omega) with h | ⟨_, h⟩
        · rw [heq] at h
          exact lt_irrefl _ h
        · rw [heq] at h
          exact lt_irrefl _ h
  -- An operator's second entry comes after the firsts, which hold every operator.
  · intro x y hxy hy heq i hi
    simp only [Array.size_append] at hy
    by_cases hya : y < a.size
    · rw [append_getElem!_left _ _ (by omega : x < a.size), append_getElem!_left _ _ hya] at heq
      have := ensures_3 x y (by omega) hya heq
      omega
    · obtain ⟨k, hk, he⟩ := ensures_2 i hi
      exact ⟨k, by omega, by rw [append_getElem!_left _ _ hk]; exact he⟩
  -- The order has one entry per mutant: its entries are distinct indices and it lists every index.
  · refine size_of_listing _ _ ?_ ?_ ?_
    · intro k hk
      simp only [Array.size_append] at hk
      by_cases hka : k < a.size
      · rw [append_getElem!_left _ _ hka]
        exact ensures_1 k hka
      · rw [append_getElem!_right _ _ (by omega) (by omega)]
        obtain ⟨h0, h1, _⟩ := ensures_1_1 (k - a.size) (by omega)
        exact ⟨h0, by rw [require_1]; exact h1⟩
    · intro i hi
      rw [Array.contains_iff_mem, Array.mem_append, ← Array.contains_iff_mem, ← Array.contains_iff_mem]
      by_cases hf : a.contains (i : Int) = true
      · exact Or.inl hf
      · exact Or.inr (ensures_2_1 i (by omega) hf)
    · intro x y hxy hy heq
      simp only [Array.size_append] at hy
      by_cases hya : y < a.size
      · rw [append_getElem!_left _ _ (by omega : x < a.size), append_getElem!_left _ _ hya] at heq
        have := ensures_3 x y (by omega) hya (by rw [heq])
        omega
      · rw [append_getElem!_right a a_1 (k := y) (by omega) (by omega)] at heq
        by_cases hxa : x < a.size
        · rw [append_getElem!_left _ _ hxa] at heq
          have hin : a.contains a_1[y - a.size]! = true := (contains_iff_getElem! a _).mpr ⟨x, hxa, heq⟩
          exact (ensures_1_1 (y - a.size) (by omega)).2.2 hin
        · rw [append_getElem!_right a a_1 (k := x) (by omega) (by omega)] at heq
          rcases ensures_3_1 (x - a.size) (y - a.size) (by omega) (by omega) with h | ⟨_, h⟩
          · rw [heq] at h
            exact lt_irrefl _ h
          · rw [heq] at h
            exact lt_irrefl _ h

prove_correct sampledIndices by
  velvet_vcgen [sampledIndices] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  -- At the end every index below order.length has been read.
  · obtain rfl : i = order.size := by omega
    exact invariant_6
  · intro hc p hp
    exact invariant_8 hc p (by omega)
  · obtain rfl : i = order.size := by omega
    exact invariant_10
  -- Picking index i keeps the picks increasing indices read so far.
  · intro k hk
    simp only [Array.size_push] at hk
    by_cases hks : k < picked.size
    · rw [push_getElem!_lt _ _ hks]
      obtain ⟨h0, h1⟩ := invariant_6 k hks
      exact ⟨h0, lt_trans h1 (by exact_mod_cast Nat.lt_succ_self i)⟩
    · obtain rfl : k = picked.size := by omega
      rw [push_getElem!_size]
      exact ⟨by exact_mod_cast Nat.zero_le i, by exact_mod_cast Nat.lt_succ_self i⟩
  · intro a b hab hb
    simp only [Array.size_push] at hb
    by_cases hbs : b < picked.size
    · rw [push_getElem!_lt _ _ (by omega : a < picked.size), push_getElem!_lt _ _ hbs]
      exact invariant_7 a b hab hbs
    · obtain rfl : b = picked.size := by omega
      rw [push_getElem!_lt _ _ hab, push_getElem!_size]
      exact (invariant_6 a hab).2
  · intro hc p hp
    rw [push_contains_iff]
    by_cases hpi : p < i
    · exact Or.inl (invariant_8 hc p hpi)
    · right
      obtain rfl : p = i := by omega
      rfl
  -- With more mutants than max, index i is picked only when the head, the order's first max, lists it.
  · intro hc k hk
    simp only [Array.size_push] at hk
    by_cases hks : k < picked.size
    · rw [push_getElem!_lt _ _ hks]
      exact invariant_9 hc k hks
    · obtain rfl : k = picked.size := by omega
      rw [push_getElem!_size]
      have hin : inHead.contains (i : Int) = true := by
        have hnot : ¬ ((order.size : Int) ≤ max) := not_le.mpr hc
        simpa [hnot] using if_cond
      have hd : ¬ (j < order.size ∧ (j : Int) + 1 ≤ max) := by simpa using h_done_with
      exact (set_contains_iff order inHead max j invariant_1 invariant_2 invariant_3 invariant_4 hd _).mp hin
  · intro hc j' hj hjm h0 hlt
    rw [push_contains_iff]
    by_cases hji : order[j']! < (i : Int)
    · exact Or.inl (invariant_10 hc j' hj hjm h0 hji)
    · right
      have h1 : order[j']! < (i : Int) + 1 := by exact_mod_cast hlt
      change _ = ((i : Nat) : Int)
      omega
  -- An index left out is one the head doesn't list.
  · intro k hk
    obtain ⟨h0, h1⟩ := invariant_6 k hk
    exact ⟨h0, lt_trans h1 (by exact_mod_cast Nat.lt_succ_self i)⟩
  · intro hc
    have : decide ((order.size : Int) ≤ max) = true := by simpa using hc
    rw [this] at if_cond
    simp at if_cond
  · intro hc j' hj hjm h0 hlt
    by_cases hji : order[j']! < (i : Int)
    · exact invariant_10 hc j' hj hjm h0 hji
    · have h1 : order[j']! < (i : Int) + 1 := by exact_mod_cast hlt
      have hd : ¬ (j < order.size ∧ (j : Int) + 1 ≤ max) := by simpa using h_done_with
      have hin : inHead.contains (i : Int) = true :=
        (set_contains_iff order inHead max j invariant_1 invariant_2 invariant_3 invariant_4 hd _).mpr
          ⟨j', hj, hjm, by omega⟩
      rw [hin] at if_cond
      simp at if_cond
  -- The head takes the order's entries one by one while j + 1 <= max.
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    omega
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    omega
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    right
    push_cast
    exact h_loop.2
  · intro q hq
    rw [Std.HashSet.contains_insert]
    by_cases hqj : q < j
    · simp [invariant_3 q hqj]
    · obtain rfl : q = j := by omega
      simp
  · intro x hx
    rw [Std.HashSet.contains_insert] at hx
    simp only [Bool.or_eq_true, beq_iff_eq] at hx
    rcases hx with h | h
    · exact ⟨j, by omega, h⟩
    · obtain ⟨q, hq, he⟩ := invariant_4 x h
      exact ⟨q, by omega, he⟩
