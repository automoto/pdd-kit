import «lean-commands-rules.def»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

namespace LeanCommandsRulesProof

/-- Pushing onto an array keeps each element it had. -/
@[grind =] theorem push_lt {a : Array Int} (x : Int) {k : Nat} (h : k < a.size) : (a.push x)[k]! = a[k]! := by
  simp [getElem!_def, Array.getElem?_push, h, Nat.ne_of_lt h]

/-- The element pushed is at the array's old size. -/
@[grind =] theorem push_at {a : Array Int} (x : Int) : (a.push x)[a.size]! = x := by
  simp

/-- An element equal to `v` stays in the array, and one less than `v` too, when another is pushed. -/
theorem ex_eq_push {a : Array Int} (x v : Int) (h : ∃ k < a.size, a[k]! = v) : ∃ k < (a.push x).size, (a.push x)[k]! = v := by
  obtain ⟨k, hk, he⟩ := h
  exact ⟨k, by simp; omega, by rw [push_lt _ hk]; exact he⟩

theorem ex_lt_push {a : Array Int} (x v : Int) (h : ∃ k < a.size, a[k]! < v) : ∃ k < (a.push x).size, (a.push x)[k]! < v := by
  obtain ⟨k, hk, he⟩ := h
  exact ⟨k, by simp; omega, by rw [push_lt _ hk]; exact he⟩

theorem ex_eq_push_at {a : Array Int} (x : Int) : ∃ k < (a.push x).size, (a.push x)[k]! = x :=
  ⟨a.size, by simp, push_at x⟩

/-- A value in `[0, n)` is a natural below `n`, its own `toNat`. -/
theorem toNat_cases {v : Int} {n : Nat} (h0 : 0 ≤ v) (h1 : v < n) : ∃ m < n, v = (m : Int) ∧ v.toNat = m :=
  ⟨v.toNat, by omega, by omega, rfl⟩

end LeanCommandsRulesProof

open LeanCommandsRulesProof

set_option maxHeartbeats 1000000 in
prove_correct placeLines by
  velvet_vcgen [placeLines] with expose_names
  -- Each cast of a natural reads as Nat.cast, so omega reads ↑at as at.
  all_goals try simp only [NatCast.natCast, Int.ofNat_eq_natCast] at *
  all_goals try (first | assumption | omega | (simp; done))
  -- At the loop's end the invariants are the ensures.
  all_goals try (have hat : «at» = kinds.size := by omega
                 subst hat
                 assumption)
  -- Each branch's conditions, read as facts of kinds[at] and the state.
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_2
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_3
  -- An invariant kept by a step needs only itself and the others it names, so grind sees just those.
  repeat (case invariant_3 => (clear invariant_6 invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_4 => (clear invariant_6 invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_5 => (clear invariant_6 invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_6 => (clear invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_7 => (clear invariant_6 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_8 => (clear invariant_7 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_9 => (clear invariant_6 invariant_8 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_10 => (clear invariant_7 invariant_8 invariant_9 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_11 => (clear invariant_6 invariant_8 invariant_9 invariant_10 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_12 => (clear invariant_6 invariant_8 invariant_9 invariant_10 invariant_11 invariant_13 invariant_14 invariant_15 invariant_16 invariant_17; grind))
  repeat (case invariant_16 => (clear invariant_6 invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_17; grind))
  repeat (case invariant_17 => (clear invariant_6 invariant_7 invariant_8 invariant_9 invariant_10 invariant_11 invariant_12 invariant_13 invariant_14 invariant_15 invariant_16; grind))
  -- Totality, each command before the count and the first header: the line before `at` as the invariant had it, and
  -- the line at `at` as its branch placed it.
  repeat (case invariant_13 => (
    intro p hp h0 h5
    rcases (show p < «at» ∨ p = «at» by omega) with hp | hp
    · rcases invariant_13 p hp h0 h5 with h | h | h | h
      all_goals first
        | exact Or.inl h
        | exact Or.inr (Or.inl h)
        | exact Or.inr (Or.inr (Or.inl h))
        | exact Or.inr (Or.inr (Or.inl (ex_eq_push _ _ h)))
        | exact Or.inr (Or.inr (Or.inr h))
        | exact Or.inr (Or.inr (Or.inr (ex_eq_push _ _ h)))
        | omega
    · subst hp
      first
        | exact Or.inl rfl
        | exact Or.inr (Or.inl rfl)
        | exact Or.inr (Or.inr (Or.inl (ex_eq_push_at _)))
        | exact Or.inr (Or.inr (Or.inr (ex_eq_push_at _)))
        | omega))
  repeat (case invariant_14 => (
    intro p hp h3 hc
    rcases (show p < «at» ∨ p = «at» by omega) with hp | hp
    · first
        | exact invariant_14 p hp h3 hc
        | exact ex_eq_push _ _ (invariant_14 p hp h3 hc)
        | exact invariant_14 p hp h3 (Or.inl (by omega))
    · subst hp
      first
        | exact ex_eq_push_at _
        | omega))
  repeat (case invariant_15 => (
    intro p hp h2
    rcases (show p < «at» ∨ p = «at» by omega) with hp | hp
    · rcases invariant_15 p hp h2 with h | h
      all_goals first
        | exact Or.inl h
        | exact Or.inr h
        | exact Or.inr (ex_lt_push _ _ h)
        | omega
    · subst hp
      first
        | exact Or.inl ⟨by omega, by omega⟩
        | omega
        | (by_cases hh : 0 ≤ header
           · exact Or.inl ⟨hh, by omega⟩
           · exact Or.inr ⟨0, by omega, (invariant_6 0 (by omega)).2.1⟩)))

prove_correct spotWholeReading by
  velvet_vcgen [spotWholeReading] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have hc : a.count = 3 := by
    have ⟨c0, c3⟩ := ensures_14 3 (by decide) (by decide)
    rcases ensures_2 with h | ⟨_, _, h⟩
    · omega
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases c0 (show a.count < (4 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> first | omega | exact absurd h (by decide)
  have hh : a.header = 0 := by
    rcases ensures_13 0 (by decide) (by decide) with h | ⟨k, hk, h⟩
    · omega
    · have := (ensures_4 k hk).1; omega
  have he : a.error = -1 := by
    rcases ensures_3 with h | ⟨e0, e1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases e0 (show a.error < (4 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hrc : ∀ k < a.records.size, a.records[k]! = 1 ∨ a.records[k]! = 2 := by
    intro k hk
    obtain ⟨r0, r1, h⟩ := ensures_4 k hk
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases r0 (show a.records[k]! < (4 : Nat) by omega)
    rw [ht] at h
    interval_cases m <;> first | omega | exact absurd h (by decide)
  have hu : a.unread.size = 0 := by
    by_contra hne
    obtain ⟨u0, u1, n0, n5⟩ := ensures_5 0 (by omega)
    obtain ⟨d1, d2⟩ := ensures_9 0 (by omega)
    have h10 := ensures_10 0 (by omega)
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases u0 (show a.unread[0]! < (4 : Nat) by omega)
    rw [ht] at n0 n5 h10
    interval_cases m <;> first | omega | exact absurd n0 (by decide) | (have := h10 (by decide); omega)
  obtain ⟨k1, hk1, r1⟩ := ensures_12 1 (by decide) (by decide) (Or.inr (by omega))
  obtain ⟨k2, hk2, r2⟩ := ensures_12 2 (by decide) (by decide) (Or.inr (by omega))
  have hs : a.records.size = 2 := by
    have : a.records.size ≤ 2 := by
      by_contra hgt
      have : a.records[0]! < a.records[1]! := ensures_6 0 (by omega)
      have : a.records[1]! < a.records[2]! := ensures_6 1 (by omega)
      rcases hrc 0 (by omega) with h0 | h0 <;> rcases hrc 2 (by omega) with h2 | h2 <;> omega
    have : k1 ≠ k2 := by rintro rfl; omega
    omega
  have r01 : a.records[0]! = 1 ∧ a.records[1]! = 2 := by
    have : a.records[0]! < a.records[1]! := ensures_6 0 (by omega)
    rcases hrc 0 (by omega) with h0 | h0 <;> rcases hrc 1 (by omega) with h1 | h1 <;> omega
  simp only [hh, hs, r01.1, r01.2, hc, he, hu]; decide

prove_correct spotBlankLeftOut by
  velvet_vcgen [spotBlankLeftOut] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have hr : a.records.size = 0 := by
    by_contra hne
    obtain ⟨r0, r1, h⟩ := ensures_4 0 (by omega)
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases r0 (show a.records[0]! < (3 : Nat) by omega)
    rw [ht] at h
    interval_cases m <;> exact absurd h (by decide)
  have hh : a.header = 1 := by
    rcases ensures_13 1 (by decide) (by decide) with ⟨h0, h1⟩ | ⟨k, hk, _⟩
    · rcases ensures_1 with h | ⟨_, _, h⟩
      · omega
      · obtain ⟨m, hm, hv, ht⟩ := toNat_cases h0 (show a.header < (3 : Nat) by omega)
        rw [ht] at h
        interval_cases m <;> first | omega | exact absurd h (by decide)
    · omega
  have hc : a.count = -1 := by
    rcases ensures_2 with h | ⟨c0, c1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases c0 (show a.count < (3 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hu : a.unread.size = 0 := by
    by_contra hne
    obtain ⟨u0, u1, n0, n5⟩ := ensures_5 0 (by omega)
    obtain ⟨d1, d2⟩ := ensures_9 0 (by omega)
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases u0 (show a.unread[0]! < (3 : Nat) by omega)
    rw [ht] at n0 n5
    interval_cases m <;> first | omega | exact absurd n0 (by decide)
  simp only [hh, hr, hc, hu]; decide

prove_correct spotHeaderAfterCommandUnread by
  velvet_vcgen [spotHeaderAfterCommandUnread] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have hc : a.count = -1 := by
    rcases ensures_2 with h | ⟨c0, c1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases c0 (show a.count < (2 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hrc : ∀ k < a.records.size, a.records[k]! = 0 := by
    intro k hk
    obtain ⟨r0, r1, h⟩ := ensures_4 k hk
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases r0 (show a.records[k]! < (2 : Nat) by omega)
    rw [ht] at h
    interval_cases m <;> first | omega | exact absurd h (by decide)
  obtain ⟨k0, hk0, r0⟩ := ensures_12 0 (by decide) (by decide) (Or.inl hc)
  have hs : a.records.size = 1 := by
    have : a.records.size ≤ 1 := by
      by_contra hgt
      have : a.records[0]! < a.records[1]! := ensures_6 0 (by omega)
      have := hrc 0 (by omega)
      have := hrc 1 (by omega)
      omega
    omega
  have hh : a.header = -1 := by
    have := (ensures_8 k0 hk0).1
    rcases ensures_1 with h | ⟨h0, _, _⟩
    · exact h
    · omega
  have hun : ∀ k < a.unread.size, a.unread[k]! = 1 := by
    intro k hk
    obtain ⟨u0, u1, n0, n5⟩ := ensures_5 k hk
    have h10 := ensures_10 k hk
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases u0 (show a.unread[k]! < (2 : Nat) by omega)
    rw [ht] at n0 n5 h10
    interval_cases m <;> first | omega | (have := h10 (by decide); omega)
  have hu1 : ∃ k < a.unread.size, a.unread[k]! = 1 := by
    rcases ensures_11 1 (by decide) (by decide) (by decide) with h | h | ⟨k, hk, h⟩ | h
    · omega
    · omega
    · have := hrc k hk; omega
    · exact h
  obtain ⟨k1, hk1, u1⟩ := hu1
  have hus : a.unread.size = 1 := by
    have : a.unread.size ≤ 1 := by
      by_contra hgt
      have : a.unread[0]! < a.unread[1]! := ensures_7 0 (by omega)
      have := hun 0 (by omega)
      have := hun 1 (by omega)
      omega
    omega
  simp only [hh, hs, hrc 0 (by omega), hus, hun 0 (by omega)]; decide

prove_correct spotCommandAfterCountUnread by
  velvet_vcgen [spotCommandAfterCountUnread] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have hc : a.count = 1 := by
    have ⟨c0, c1⟩ := ensures_14 1 (by decide) (by decide)
    rcases ensures_2 with h | ⟨_, _, h⟩
    · omega
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases c0 (show a.count < (3 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> first | omega | exact absurd h (by decide)
  have hh : a.header = -1 := by
    rcases ensures_1 with h | ⟨h0, h1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases h0 (show a.header < (3 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hrc : ∀ k < a.records.size, a.records[k]! = 0 := by
    intro k hk
    obtain ⟨r0, r1, h⟩ := ensures_4 k hk
    have h8 := (ensures_8 k hk).2
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases r0 (show a.records[k]! < (3 : Nat) by omega)
    rw [ht] at h
    interval_cases m <;> omega
  obtain ⟨k0, hk0, r0⟩ := ensures_12 0 (by decide) (by decide) (Or.inr (by omega))
  have hs : a.records.size = 1 := by
    have : a.records.size ≤ 1 := by
      by_contra hgt
      have : a.records[0]! < a.records[1]! := ensures_6 0 (by omega)
      have := hrc 0 (by omega)
      have := hrc 1 (by omega)
      omega
    omega
  have hun : ∀ k < a.unread.size, a.unread[k]! = 2 := by
    intro k hk
    obtain ⟨u0, u1, n0, n5⟩ := ensures_5 k hk
    obtain ⟨d1, d2⟩ := ensures_9 k hk
    have h10 := ensures_10 k hk
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases u0 (show a.unread[k]! < (3 : Nat) by omega)
    rw [ht] at n0 n5 h10
    interval_cases m <;> first | omega | (have := h10 (by decide); omega)
  have hu2 : ∃ k < a.unread.size, a.unread[k]! = 2 := by
    rcases ensures_11 2 (by decide) (by decide) (by decide) with h | h | ⟨k, hk, h⟩ | h
    · omega
    · omega
    · have := hrc k hk; omega
    · exact h
  obtain ⟨k2, hk2, u2⟩ := hu2
  have hus : a.unread.size = 1 := by
    have : a.unread.size ≤ 1 := by
      by_contra hgt
      have : a.unread[0]! < a.unread[1]! := ensures_7 0 (by omega)
      have := hun 0 (by omega)
      have := hun 1 (by omega)
      omega
    omega
  simp only [hs, hc, hus, hun 0 (by omega)]; decide

prove_correct spotFirstErrorKept by
  velvet_vcgen [spotFirstErrorKept] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have he : a.error = 0 := by
    have := ensures_15 0 (by decide) (by decide)
    omega
  have hu : a.unread.size = 0 := by
    by_contra hne
    obtain ⟨u0, u1, n0, n5⟩ := ensures_5 0 (by omega)
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases u0 (show a.unread[0]! < (2 : Nat) by omega)
    rw [ht] at n0 n5
    interval_cases m <;> exact absurd n5 (by decide)
  simp only [he, hu]; decide

prove_correct spotStrangeLinesUnread by
  velvet_vcgen [spotStrangeLinesUnread] with expose_names
  simp only [NatCast.natCast, Int.ofNat_eq_natCast, List.size_toArray, List.length_cons, List.length_nil, Nat.reduceAdd] at *
  have hh : a.header = -1 := by
    rcases ensures_1 with h | ⟨h0, h1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases h0 (show a.header < (3 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hc : a.count = -1 := by
    rcases ensures_2 with h | ⟨c0, c1, h⟩
    · exact h
    · obtain ⟨m, hm, hv, ht⟩ := toNat_cases c0 (show a.count < (3 : Nat) by omega)
      rw [ht] at h
      interval_cases m <;> exact absurd h (by decide)
  have hr : a.records.size = 0 := by
    by_contra hne
    obtain ⟨r0, r1, h⟩ := ensures_4 0 (by omega)
    obtain ⟨m, hm, hv, ht⟩ := toNat_cases r0 (show a.records[0]! < (3 : Nat) by omega)
    rw [ht] at h
    interval_cases m <;> exact absurd h (by decide)
  have each : ∀ p : Nat, p < 3 → ∃ k < a.unread.size, a.unread[k]! = (p : Int) := by
    intro p hp
    rcases ensures_11 p hp (by interval_cases p <;> decide) (by interval_cases p <;> decide) with h | h | ⟨k, hk, _⟩ | h
    · omega
    · omega
    · omega
    · exact h
  obtain ⟨k0, hk0, u0⟩ := each 0 (by decide)
  obtain ⟨k1, hk1, u1⟩ := each 1 (by decide)
  obtain ⟨k2, hk2, u2⟩ := each 2 (by decide)
  have hb : ∀ k < a.unread.size, 0 ≤ a.unread[k]! ∧ a.unread[k]! < 3 := fun k hk => ⟨(ensures_5 k hk).1, (ensures_5 k hk).2.1⟩
  have hus : a.unread.size = 3 := by
    have : a.unread.size ≤ 3 := by
      by_contra hgt
      have : a.unread[0]! < a.unread[1]! := ensures_7 0 (by omega)
      have : a.unread[1]! < a.unread[2]! := ensures_7 1 (by omega)
      have : a.unread[2]! < a.unread[3]! := ensures_7 2 (by omega)
      have := hb 0 (by omega)
      have := hb 3 (by omega)
      omega
    have : k0 ≠ k1 := by rintro rfl; omega
    have : k0 ≠ k2 := by rintro rfl; omega
    have : k1 ≠ k2 := by rintro rfl; omega
    omega
  have : a.unread[0]! < a.unread[1]! := ensures_7 0 (by omega)
  have : a.unread[1]! < a.unread[2]! := ensures_7 1 (by omega)
  have := hb 0 (by omega)
  have := hb 2 (by omega)
  have v0 : a.unread[0]! = 0 := by omega
  have v1 : a.unread[1]! = 1 := by omega
  have v2 : a.unread[2]! = 2 := by omega
  simp only [hus, v0, v1, v2]; decide
