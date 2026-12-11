import «promise-rules.def»
import «promise-rules.spec»

open PromiseRules

set_option velvet.semantics.termination "total"
set_option maxHeartbeats 1000000

prove_correct readFrom by
  velvet_vcgen [readFrom] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  case ensures_2 => intro k hk; exact invariant_3 k (by omega)
  case invariant_2 => simp [invariant_2]
  case invariant_3 =>
    intro k hk
    by_cases hlt : k < e
    · rw [push_get_lt _ _ k (by omega)]
      exact invariant_3 k hlt
    · have hke : k = e := by omega
      subst hke
      rw [push_get_eq _ _ k (by omega)]
      have hs : ¬ s < ↑k := by omega
      simp [hs]
  case invariant_4 =>
    intro _
    have hs : s.toNat = e := by omega
    rw [hs]
  case invariant_2 => simp [invariant_2]
  case invariant_3 =>
    intro k hk
    by_cases hlt : k < e
    · rw [push_get_lt _ _ k (by omega)]
      exact invariant_3 k hlt
    · have hke : k = e := by omega
      subst hke
      rw [push_get_eq _ _ k (by omega)]
      by_cases hs : s < ↑k
      · rw [invariant_4 hs]
        simp [and_assoc]
      · simp [hs]

prove_correct cutsOf by
  velvet_vcgen [cutsOf] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  -- The first cut is n, which is at least 0.
  all_goals (try (intro i hi; obtain rfl : i = 0 := by simpa using hi
                  exact ⟨by simpa using require_1, by simp⟩))
  all_goals
    have hj : «from»[j]! ≠ -1 := by
      have h := invariant_5
      rw [← if_cond] at h
      simpa using h
    have hr := require_5 j (by omega) (by omega) hj
  case invariant_3 => exact hr.1
  case invariant_4 =>
    have h2 := hr.2.1
    have hc : ((j - 1 : ℕ) : ℤ) = (j : ℤ) - 1 := by omega
    rw [hc]
    omega
  case invariant_5 => exact hr.2.2
  case invariant_7 =>
    rw [push_get_lt _ _ 0 (by omega)]
    exact invariant_7
  case invariant_9 =>
    intro i hi
    simp only [Array.size_push] at hi
    by_cases hic : i + 1 < cuts.size
    · rw [push_get_lt _ _ (i + 1) hic, push_get_lt _ _ i (by omega)]
      exact invariant_9 i hic
    · have hi' : i + 1 = cuts.size := by omega
      rw [push_get_eq _ _ (i + 1) hi', push_get_lt _ _ i (by omega)]
      have hlast : cuts[i]! = k := by
        have hi2 : i = cuts.size - 1 := by omega
        rw [hi2]
        exact invariant_8
      rw [hlast, ← if_cond]
      exact ⟨by simp, hr.2.1⟩
  -- The cut it adds, from[j], is at least 0 and below j, which is at most n.
  case invariant_10 =>
    intro i hi
    simp only [Array.size_push] at hi
    by_cases hic : i < cuts.size
    · rw [push_get_lt _ _ i hic]
      exact invariant_10 i hic
    · rw [push_get_eq _ _ i (by omega)]
      have h1 := hr.1
      have h2 := hr.2.1
      constructor <;> omega

prove_correct bestIndex by
  velvet_vcgen [bestIndex] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  case ensures_2 =>
    intro _
    refine ⟨invariant_3, by omega, ?_, invariant_6⟩
    intro j hj
    exact invariant_5 j (by omega)
  case invariant_5 =>
    intro j hj
    simp only [Int.toNat_natCast]
    by_cases hji : j < i
    · have hP := (require_2 j (by omega)).1
      have hQ := (require_2 best.toNat (by omega)).1
      have hR := (require_2 i (by omega)).1
      simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
      exact Int.le_of_lt (share_step _ _ _ _ _ _ hP hQ hR (invariant_5 j hji) if_cond_1.2)
    · have hj' : j = i := by omega
      rw [hj']
  case invariant_6 =>
    intro j hj
    simp only [Int.toNat_natCast]
    have hji : j < i := by omega
    have hP := (require_2 j (by omega)).1
    have hQ := (require_2 best.toNat (by omega)).1
    have hR := (require_2 i (by omega)).1
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
    exact share_step _ _ _ _ _ _ hP hQ hR (invariant_5 j hji) if_cond_1.2
  case invariant_5 =>
    intro j hj
    by_cases hji : j < i
    · exact invariant_5 j hji
    · have hj' : j = i := by omega
      have h0 : 0 ≤ best := by omega
      have h1 : best < (i : Int) := by omega
      rw [hj']
      simp only [Bool.and_eq_true, decide_eq_true_eq, h0, h1, true_and] at if_cond_1
      exact Int.not_lt.mp if_cond_1

prove_correct isSpaceIn by
  velvet_vcgen [isSpaceIn] with (expose_names)
  unfold Pure.isSpaceIn
  simp

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with (expose_names)
  unfold Pure.isWordChar
  simp

prove_correct runEnd by
  velvet_vcgen [runEnd] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  case ensures_3 => intro k hk hki; exact invariant_3 k hk (by omega)
  case ensures_4 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_done_with
    by_cases hl : i < text.length
    · exact Or.inr (fun h => h_done_with ⟨hl, h⟩)
    · left; omega
  case termination =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    omega
  case invariant_2 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    omega
  case invariant_3 =>
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    intro k hk hki
    by_cases hlt : k < i
    · exact invariant_3 k hk hlt
    · have hki' : k = i := by omega
      subst hki'
      exact h_loop.2

prove_correct spaceEnd by
  velvet_vcgen [spaceEnd] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  case invariant_5 => intro h; left; simp at h; omega
  case ensures_3 => intro k hk hki; exact invariant_3 k hk (by omega)
  case ensures_4 =>
    rcases invariant_5 h_done_with with h | h
    · left; omega
    · right; exact h
  case termination =>
    have := invariant_4 h_loop
    by_cases hc : i + 1 < text.length
    · simp only [hc, h_loop, decide_true, ite_true]
      omega
    · simp only [hc, h_loop, decide_false, Bool.false_eq_true, ite_false, ite_true]
      omega
  case invariant_2 => have := invariant_4 h_loop; omega
  case invariant_3 =>
    intro k hk hki
    by_cases hlt : k < i
    · exact invariant_3 k hk hlt
    · have hki' : k = i := by omega
      subst hki'
      exact (isSpaceIn_iff _ _).mpr (ensures_1.mp if_cond)
  case invariant_5 => intro h; left; have := invariant_4 h_loop; simp at h; omega
  case termination => simp [h_loop]
  case invariant_5 => intro _; right; intro h; exact if_cond (ensures_1.mpr ((isSpaceIn_iff _ _).mp h))

prove_correct blockCut by
  velvet_vcgen [blockCut] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  all_goals
    rcases ensures_4 with h | h
    · omega
    · by_contra hlt
      have h1 : a = 1 := by omega
      rw [h1] at h
      exact h require_2

prove_correct contractEnd by
  velvet_vcgen [contractEnd] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try first | assumption | omega | (simp; done))
  all_goals
    have ha : ((a.toNat : Nat) : Int) = a := by omega
    refine ⟨a.toNat, by omega, by omega, fun k hk hks => ensures_3 k hk (by omega), ?_, ?_, ?_⟩
    · rcases ensures_4 with h | h
      · left; omega
      · right; rw [ha]; exact h
    all_goals simp only [ha]
  all_goals (try (have hw := isWordChar_iff (JSString.slice trimmed (a + 8) (a + 9)); simp_all; done))
  all_goals first
    | (intro _ h
       have hw : a_1 = true := by simpa using if_cond_2
       have hl : a + 8 ≠ ↑trimmed.length := by simpa using if_cond_1
       rcases h with h | h
       · omega
       · exact absurd ((isWordChar_iff _).mpr (ensures_1_1.mp hw)) h)
    | (intro h
       exfalso
       apply h
       have hl : a + 8 = ↑trimmed.length := by simpa using if_cond_2
       exact ⟨by simpa using if_cond, Or.inl (by omega)⟩)

prove_correct commentCut by
  velvet_vcgen [commentCut] with (expose_names)
  all_goals (try simp only [natCast_eq_cast] at *)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_not] at *)
  all_goals (try first | assumption | omega | (simp; done))
  all_goals (try (intro h; exact absurd h if_cond))
  all_goals (try (intro h; exact absurd if_cond h))
  -- A line that opens with `//@`.
  case require_1 => exact (prefix3 _ if_cond_1.2).1
  case require_2 => exact if_cond_1.2
  all_goals first
    -- the branches' own prefixes and styles rule the other clauses out
    | (intro _ hs h3; exact absurd h3 (if_cond_1 hs))
    | (intro _ hs h2; exact absurd h2 (if_cond_2 hs))
    | (intro _ hs h; exact absurd h (if_cond_3 hs))
    | (intro _ hs h; exact absurd h (if_cond_4 hs))
    | (intro _ hs h; exact absurd h (if_cond_5 hs))
    | (intro _ _ _ h; exact absurd if_cond_1.2 h)
    | (intro _ hs; have := if_cond_1.1; omega)
    | (intro _ hs; have := if_cond_2.1; omega)
    | (intro _ hs; have := if_cond_3.1; omega)
    | (intro _ hs; have := if_cond_4.1; omega)
    | (intro _ hs; have := if_cond_5.1; omega)
    | (intro _ _ h; have h2 := (prefix3 _ if_cond_1.2).2; rw [h2] at h; exact absurd h (by decide))
    | (intro _ _ h; rw [if_cond_2.2] at h; exact absurd h (by decide))
    | (intro _ _ h; rw [if_cond_4.2] at h; exact absurd h (by decide))
    | (intro _ h; exact absurd (Or.inl (prefix3 _ if_cond_1.2).2) (h if_cond_1.1))
    | (intro _ h; exact absurd (Or.inl if_cond_2.2) (h if_cond_2.1))
    | (intro _ h; exact absurd (Or.inr if_cond_3.2) (h if_cond_3.1))
    | (intro _ _ h; exact absurd (Or.inl if_cond_4.2) (h if_cond_4.1))
    | (intro _ _ h; exact absurd (Or.inr if_cond_5.2) (h if_cond_5.1))
    | (intro _ _ _; exact ⟨ensures_1, ensures_2, ensures_3, ensures_4, ensures_5, ensures_6, ensures_7⟩)
    | skip
  -- A `//@` line: the annotation's own reading, through `contractEnd`'s contract.
  case ensures_2 =>
    intro _ _ _
    obtain ⟨s, h1, h2, h3, h4, h5, h6⟩ := ensures_1
    have hc : JSString.slice trimmed (↑s) (↑s + 8) = "contract" ∧
        (s + 8 = trimmed.length ∨ ¬Pure.isWordChar (JSString.slice trimmed (↑s + 8) (↑s + 9)) = true) := by
      by_contra hc
      have := h6 (fun hs ho => hc ⟨hs, ho⟩)
      omega
    exact ⟨trivial, s, h1, h2, h3, h4, by simp only [true_iff]; exact hc, fun _ => ⟨h5 hc.1 hc.2, trivial⟩⟩
  case ensures_2 =>
    intro _ _ _
    obtain ⟨s, h1, h2, h3, h4, h5, h6⟩ := ensures_1
    refine ⟨trivial, s, h1, h2, h3, h4, ⟨fun h => absurd h (by decide), fun hc => ?_⟩, fun h => absurd h (by decide)⟩
    have := h5 hc.1 hc.2
    omega
  -- A `/*` line, a `\*` line and a `(*` line open with their two marks.
  case require_1 =>
    obtain ⟨h1, _, _⟩ := prefix2 trimmed '/' '*' (if_cond_3.2.trans (by decide))
    omega
  case require_2 =>
    obtain ⟨_, _, h3⟩ := prefix2 trimmed '/' '*' (if_cond_3.2.trans (by decide))
    exact h3.trans (by decide)
  case require_1 =>
    obtain ⟨h1, _, _⟩ := prefix2 trimmed '\\' '*' (if_cond_4.2.trans (by decide))
    omega
  case require_1 =>
    obtain ⟨h1, _, _⟩ := prefix2 trimmed '(' '*' (if_cond_5.2.trans (by decide))
    omega
  case require_2 =>
    obtain ⟨_, _, h3⟩ := prefix2 trimmed '(' '*' (if_cond_5.2.trans (by decide))
    exact h3.trans (by decide)
  -- A `//` line: the slashes `runEnd` reads, and one `!` after them.
  case ensures_3 =>
    intro _ _ _ _
    obtain ⟨hl, h01, h12⟩ := prefix2 trimmed '/' '/' (if_cond_2.2.trans (by decide))
    have ha2 : 2 ≤ a := by
      rcases ensures_4 with h | h
      · omega
      · by_contra hlt
        rcases (show a = 0 ∨ a = 1 by omega) with e | e
        · exact h (by rw [e]; exact h01.trans (by decide))
        · exact h (by rw [e]; exact h12.trans (by decide))
    have e : ((a.toNat : ℕ) : ℤ) = a := by omega
    refine ⟨trivial, trivial, trivial, a.toNat, by omega, by omega, fun k hk => ensures_3 k (by omega) (by omega), ?_, ?_⟩
    · rcases ensures_4 with h | h
      · left; omega
      · right; rw [e]; exact h
    · by_cases hc : JSString.slice trimmed a (a + 1) = "!" <;> simp [hc, e]
  -- A `\*` line: the stars `runEnd` reads after the backslash.
  case ensures_6 =>
    intro _ _ _
    obtain ⟨hl, _, h12⟩ := prefix2 trimmed '\\' '*' (if_cond_4.2.trans (by decide))
    refine ⟨trivial, trivial, trivial, ?_, ensures_2, ensures_3, ensures_4⟩
    rcases ensures_4 with h | h
    · omega
    · by_contra hlt
      have e : a = 1 := by omega
      exact h (by rw [e]; exact h12.trans (by decide))
