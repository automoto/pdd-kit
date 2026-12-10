import «c-lex-rules.def»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

/-- `omega`, with each `Offset` read as the `Nat` it is. -/
macro "om" : tactic => `(tactic| ((try unfold Offset at *); omega))

namespace CLexProof

theorem unitAt_past (u : String) (a : Nat) (h : u.length ≤ a) : Pure.unitAt u a = "" := by
  simp [Pure.unitAt, JSString.slice]
  left
  split_ifs <;> omega

theorem unitAt_lt {u : String} {a : Nat} {c : String} (h : Pure.unitAt u a = c) (hc : c ≠ "") : a < u.length := by
  by_contra hn
  rw [unitAt_past u a (by omega)] at h
  exact hc h.symm

theorem lr_end (u : String) (a : Nat) (h : u.length ≤ a) : Pure.lineRule u a = u.length := by
  rw [Pure.lineRule, ite_eq_left (by omega)]

theorem lr_nl (u : String) (a : Nat) (h : a < u.length) (hn : Pure.unitAt u a = "\n") : Pure.lineRule u a = a := by
  rw [Pure.lineRule, ite_eq_right (by omega), ite_eq_left hn]

theorem lr_step (u : String) (a : Nat) (h : a < u.length) (hn : ¬Pure.unitAt u a = "\n") :
    Pure.lineRule u a = Pure.lineRule u (a + 1) := by
  rw [Pure.lineRule, ite_eq_right (by omega), ite_eq_right hn]

theorem cr_end (u : String) (a : Nat) (h : u.length ≤ a + 1) : Pure.closeRule u a = u.length := by
  rw [Pure.closeRule, ite_eq_left (by omega)]

theorem cr_close (u : String) (a : Nat) (h : a + 1 < u.length) (hp : Pure.pairAt u a "*" "/" = true) :
    Pure.closeRule u a = a + 2 := by
  rw [Pure.closeRule, ite_eq_right (by omega), ite_eq_left hp]

theorem cr_step (u : String) (a : Nat) (h : a + 1 < u.length) (hp : ¬Pure.pairAt u a "*" "/" = true) :
    Pure.closeRule u a = Pure.closeRule u (a + 1) := by
  rw [Pure.closeRule, ite_eq_right (by omega), ite_eq_right hp]

theorem qr_end (u : String) (o s : Nat) (h : u.length ≤ s) : Pure.quoteRule u o s = u.length := by
  rw [Pure.quoteRule, ite_eq_left (by omega)]

theorem qr_stop (u : String) (o s : Nat) (h : s < u.length)
    (hs : Pure.unitAt u s = Pure.unitAt u o ∨ Pure.unitAt u s = "\n") : Pure.quoteRule u o s = s + 1 := by
  rw [Pure.quoteRule, ite_eq_right (by omega), ite_eq_left hs]

theorem qr_step (u : String) (o s : Nat) (h : s < u.length) (h1 : ¬Pure.unitAt u s = Pure.unitAt u o)
    (h2 : ¬Pure.unitAt u s = "\n") :
    Pure.quoteRule u o s = Pure.quoteRule u o (s + if Pure.unitAt u s = "\\" then 2 else 1) := by
  rw [Pure.quoteRule, ite_eq_right (by omega), ite_eq_right (by rintro (h' | h') <;> contradiction)]
  split_ifs <;> rfl

theorem nr_end (u n w : String) (a : Nat) (h : u.length ≤ a) : Pure.nameRule u n w a = a := by
  rw [Pure.nameRule, ite_eq_left (by omega)]

theorem nr_stop (u n w : String) (a : Nat) (h : a < u.length) (hn : ¬Pure.flagAt n a = true) :
    Pure.nameRule u n w a = a := by
  rw [Pure.nameRule, ite_eq_right (by omega), ite_eq_left hn]

theorem nr_step (u n w : String) (a : Nat) (h : a < u.length) (hn : Pure.flagAt n a = true) :
    Pure.nameRule u n w a = Pure.nameRule u n w (a + if Pure.flagAt w a = true ∧ a + 1 < u.length then 2 else 1) := by
  rw [Pure.nameRule, ite_eq_right (by omega), ite_eq_right (by simp [hn])]
  split_ifs <;> rfl

theorem sk_end (u : String) (a : Nat) (h : u.length ≤ a) : Pure.skipRule u a = u.length := by
  rw [Pure.skipRule, ite_eq_left (by omega)]

theorem sk_space (u : String) (a : Nat) (h : a < u.length) (hs : Pure.spaceAt u a = true) :
    Pure.skipRule u a = Pure.skipRule u (a + 1) := by
  rw [Pure.skipRule, ite_eq_right (by omega), ite_eq_left hs]

theorem sk_stop (u : String) (a : Nat) (h : a < u.length) (hs : ¬Pure.spaceAt u a = true) :
    Pure.skipRule u a = a := by
  rw [Pure.skipRule, ite_eq_right (by omega), ite_eq_right hs]

theorem us (u : String) (a : Nat) : JSString.slice u (↑a) (↑a + 1) = Pure.unitAt u a := rfl

theorem us1 (u : String) (a : Nat) : JSString.slice u (↑a + 1) (↑a + 2) = Pure.unitAt u (a + 1) := by
  unfold Pure.unitAt; push_cast; congr 1

theorem push_lt {α : Type} [Inhabited α] {a : Array α} (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  simp [getElem!_def, Array.getElem?_push, h, Nat.ne_of_lt h]

theorem push_at {α : Type} [Inhabited α] {a : Array α} (x : α) {k : Nat} (h : k = a.size) :
    (a.push x)[k]! = x := by
  subst h; simp

theorem nc (n : Nat) : @NatCast.natCast Int instNatCastInt n = @Nat.cast Int instNatCastInt n := rfl

end CLexProof

open CLexProof

prove_correct unitAt by
  velvet_vcgen [unitAt] with finish [Pure.unitAt]

prove_correct flagAt by
  velvet_vcgen [flagAt] with finish [Pure.flagAt]

prove_correct pairAt by
  velvet_vcgen [pairAt] with finish [Pure.pairAt]

prove_correct spliceAt by
  velvet_vcgen [spliceAt] with finish [Pure.spliceAt]

prove_correct spaceAt by
  velvet_vcgen [spaceAt] with finish [Pure.spaceAt]

prove_correct skipRule by
  velvet_vcgen [skipRule] with finish [Pure.skipRule]

prove_correct lineRule by
  velvet_vcgen [lineRule] with finish [Pure.lineRule]

prove_correct closeRule by
  velvet_vcgen [closeRule] with finish [Pure.closeRule]

prove_correct quoteRule by
  velvet_vcgen [quoteRule] with finish [Pure.quoteRule]

prove_correct nameRule by
  velvet_vcgen [nameRule] with finish [Pure.nameRule]

prove_correct punctLength by
  velvet_vcgen [punctLength] with finish [Pure.punctLength]

prove_correct kindAt by
  velvet_vcgen [kindAt] with finish [Pure.kindAt]

prove_correct endAt by
  velvet_vcgen [endAt] with finish [Pure.endAt]

prove_correct lineEnd by
  velvet_vcgen [lineEnd] with expose_names
  all_goals try assumption
  all_goals try simp [us] at h_loop
  all_goals try simp [us] at h_done_with
  · rw [← invariant_1]
    split_ifs with h
    · by_cases hn : Pure.unitAt units «end» = "\n"
      · exact (lr_nl _ _ h hn).symm
      · exact absurd (of_decide_eq_false (h_done_with h)) (not_not.mpr hn)
    · exact (lr_end _ _ (by omega)).symm
  · omega
  · rw [← invariant_1, lr_step _ _ h_loop.1 (of_decide_eq_true h_loop.2)]

prove_correct closeEnd by
  velvet_vcgen [closeEnd] with expose_names
  all_goals try assumption
  all_goals try simp [us, us1] at h_loop
  all_goals try simp [us, us1] at h_done_with
  · rw [← invariant_1]
    split_ifs with h
    · have hp := h_done_with h
      exact (cr_close _ _ h (by simp only [Pure.pairAt]; exact decide_eq_true ⟨of_decide_eq_true hp.1, hp.2⟩)).symm
    · exact (cr_end _ _ (by omega)).symm
  · omega
  · have hp : ¬Pure.pairAt units scan "*" "/" = true := by
      intro hp
      simp only [Pure.pairAt, decide_eq_true_eq] at hp
      rcases h_loop.2 with h | h
      · exact absurd hp.1 (of_decide_eq_false h)
      · exact h hp.2
    rw [← invariant_1, cr_step _ _ h_loop.1 hp]

prove_correct quoteEnd by
  velvet_vcgen [quoteEnd] with expose_names
  all_goals try assumption
  all_goals try simp [us] at h_loop
  all_goals try simp [us] at h_done_with
  · rw [← invariant_1]
    split_ifs with h
    · have hs : Pure.unitAt units scan = Pure.unitAt units «at» ∨ Pure.unitAt units scan = "\n" := by
        by_contra hc
        push Not at hc
        exact absurd (h_done_with h (decide_eq_true hc.1)) (by simp [hc.2])
      exact (qr_stop _ _ _ h hs).symm
    · exact (qr_end _ _ _ (by omega)).symm
  · subst ensures_1
    split_ifs <;> omega
  · subst ensures_1
    rw [← invariant_1, qr_step _ _ _ h_loop.1.1 (of_decide_eq_true h_loop.1.2) (of_decide_eq_true h_loop.2)]

prove_correct nameEnd by
  velvet_vcgen [nameEnd] with expose_names
  all_goals try assumption
  all_goals try simp [us] at h_loop
  all_goals try simp [us] at h_done_with
  · rw [← invariant_1]
    by_cases h : «end» < units.length
    · have hn : Pure.flagAt names «end» = false := h_done_with h
      exact (nr_stop _ _ _ _ h (by rw [hn]; simp)).symm
    · exact (nr_end _ _ _ _ (by omega)).symm
  · subst ensures_1
    split_ifs <;> omega
  · subst ensures_1
    rw [← invariant_1, nr_step _ _ _ _ h_loop.1 h_loop.2]
    simp only [Bool.and_eq_true, decide_eq_true_eq]

prove_correct spliceOffsets by
  velvet_vcgen [spliceOffsets] with expose_names
  all_goals subst_vars
  all_goals try simp only [nc] at *
  all_goals try simp only [Bool.not_eq_eq_eq_not, Bool.not_true] at if_cond
  all_goals try (first | assumption | omega | (simp; done))
  · intro k hk
    have := invariant_2 k hk
    omega
  · intro p hp hs
    exact invariant_5 p (by omega) hs
  · intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k offsets.size with h1 | h1
    · rw [push_lt _ h1]
      have := invariant_2 k h1
      omega
    · rw [push_at _ (by omega)]
      omega
  · intro k s hk hs
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k offsets.size with h1 | h1
    · rw [push_lt _ h1] at hs
      exact invariant_3 k s h1 hs
    · rw [push_at _ (by omega)] at hs
      have : s = «at» := by omega
      subst this
      simp [if_cond]
  · intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge (k + 1) offsets.size with h1 | h1
    · rw [push_lt _ h1, push_lt _ (by omega)]
      exact invariant_4 k h1
    · rw [push_at _ (show k + 1 = offsets.size by omega), push_lt _ (by omega)]
      have := invariant_2 k (by omega)
      omega
  · intro p hp hs
    rcases Nat.lt_or_ge p «at» with h1 | h1
    · obtain ⟨k, hk, hv⟩ := invariant_5 p h1 hs
      exact ⟨k, by simp; omega, by rw [push_lt _ hk]; exact hv⟩
    · exact ⟨offsets.size, by simp, by rw [push_at _ rfl]; congr 1; omega⟩
  · intro k hk
    have := invariant_2 k hk
    omega
  · intro p hp hs
    rcases Nat.lt_or_ge p «at» with h1 | h1
    · exact invariant_5 p h1 hs
    · obtain rfl : p = «at» := by omega
      simp [if_cond] at hs

namespace CLexProof

theorem pair_lt {u : String} {a : Nat} {x y : String} (h : Pure.pairAt u a x y = true) (hy : y ≠ "") :
    a + 1 < u.length := by
  simp only [Pure.pairAt, Bool.decide_and, Bool.and_eq_true, decide_eq_true_eq] at h
  exact unitAt_lt h.2 hy

theorem lr_bounds (u : String) (a : Nat) (h : a ≤ u.length) :
    a ≤ Pure.lineRule u a ∧ Pure.lineRule u a ≤ u.length := by
  induction hm : u.length - a using Nat.strong_induction_on generalizing a with
  | _ m ih =>
    by_cases hlt : a < u.length
    · by_cases hn : Pure.unitAt u a = "\n"
      · rw [lr_nl _ _ hlt hn]; om
      · rw [lr_step _ _ hlt hn]; have := ih (u.length - (a + 1)) (by om) (a + 1) (by om) rfl; om
    · rw [lr_end _ _ (by om)]; om

theorem cr_bounds (u : String) (a : Nat) (h : a ≤ u.length) :
    a ≤ Pure.closeRule u a ∧ Pure.closeRule u a ≤ u.length := by
  induction hm : u.length - a using Nat.strong_induction_on generalizing a with
  | _ m ih =>
    by_cases hlt : a + 1 < u.length
    · by_cases hp : Pure.pairAt u a "*" "/" = true
      · rw [cr_close _ _ hlt hp]; om
      · rw [cr_step _ _ hlt hp]; have := ih (u.length - (a + 1)) (by om) (a + 1) (by om) rfl; om
    · rw [cr_end _ _ (by om)]; om

theorem qr_bounds (u : String) (o s : Nat) (h : s < u.length) :
    s + 1 ≤ Pure.quoteRule u o s ∧ Pure.quoteRule u o s ≤ u.length := by
  induction hm : u.length - s using Nat.strong_induction_on generalizing s with
  | _ m ih =>
    by_cases hs : Pure.unitAt u s = Pure.unitAt u o ∨ Pure.unitAt u s = "\n"
    · rw [qr_stop _ _ _ h hs]; om
    · push Not at hs
      rw [qr_step _ _ _ h hs.1 hs.2]
      split_ifs with hb
      · by_cases h2 : s + 2 < u.length
        · have := ih (u.length - (s + 2)) (by om) (s + 2) h2 rfl; om
        · rw [qr_end _ _ _ (by om)]; om
      · by_cases h2 : s + 1 < u.length
        · have := ih (u.length - (s + 1)) (by om) (s + 1) h2 rfl; om
        · rw [qr_end _ _ _ (by om)]; om

theorem nr_bounds (u n w : String) (a : Nat) (h : a ≤ u.length) :
    a ≤ Pure.nameRule u n w a ∧ Pure.nameRule u n w a ≤ u.length := by
  induction hm : u.length - a using Nat.strong_induction_on generalizing a with
  | _ m ih =>
    by_cases hlt : a < u.length
    · by_cases hn : Pure.flagAt n a = true
      · rw [nr_step _ _ _ _ hlt hn]
        split_ifs with hw
        · have := ih (u.length - (a + 2)) (by om) (a + 2) (by om) rfl; om
        · have := ih (u.length - (a + 1)) (by om) (a + 1) (by om) rfl; om
      · rw [nr_stop _ _ _ _ hlt hn]; om
    · rw [nr_end _ _ _ _ (by om)]; om

theorem nr_gt (u n w : String) (a : Nat) (h : a < u.length) (hn : Pure.flagAt n a = true) :
    a + 1 ≤ Pure.nameRule u n w a := by
  rw [nr_step _ _ _ _ h hn]
  split_ifs with hw
  · have := nr_bounds u n w (a + 2) (by om); om
  · have := nr_bounds u n w (a + 1) (by om); om

theorem pl_bounds (u : String) (a : Nat) (h : a < u.length) :
    a < a + Pure.punctLength u a ∧ a + Pure.punctLength u a ≤ u.length := by
  unfold Pure.punctLength
  split_ifs with h1 h2 h3
  · have := pair_lt h1.2 (by decide); om
  · rcases h2 with ⟨_, h | h⟩ | ⟨_, h⟩ <;> (have := unitAt_lt h (by decide); om)
  · rcases h3 with h | h | h | h | h | h | h | h | h <;> (have := pair_lt h (by decide); om)
  · om

theorem nd {p : Prop} [Decidable p] (h : (!decide p) = true) : ¬p := by simpa using h

theorem ndd {p : Prop} [Decidable p] (h : ¬decide p = true) : ¬p := fun hp => h (decide_eq_true hp)

theorem ab {x : Bool} {p : Prop} [Decidable p] (h : (x && decide p) = true) : x = true ∧ p := by simpa using h

theorem abn {x : Bool} {p : Prop} [Decidable p] (h : ¬(x && decide p) = true) (hx : x = true) (hp : p) : False :=
  h (by simp [hx, hp])

theorem endAt_line {u n w : String} {a : Nat} (h1 : Pure.pairAt u a "/" "/" = true) :
    Pure.endAt u n w a = Pure.lineRule u a := by
  rw [Pure.endAt, ite_eq_left h1]

theorem endAt_block {u n w : String} {a : Nat} (h1 : ¬Pure.pairAt u a "/" "/" = true)
    (h2 : Pure.pairAt u a "/" "*" = true) : Pure.endAt u n w a = Pure.closeRule u (a + 2) := by
  rw [Pure.endAt, ite_eq_right h1, ite_eq_left h2]

theorem endAt_quote {u n w : String} {a : Nat} (h1 : ¬Pure.pairAt u a "/" "/" = true)
    (h2 : ¬Pure.pairAt u a "/" "*" = true) (h3 : Pure.unitAt u a = "\"" ∨ Pure.unitAt u a = "'") :
    Pure.endAt u n w a = Pure.quoteRule u a (a + 1) := by
  rw [Pure.endAt, ite_eq_right h1, ite_eq_right h2, ite_eq_left h3]

theorem endAt_name {u n w : String} {a : Nat} (h1 : ¬Pure.pairAt u a "/" "/" = true)
    (h2 : ¬Pure.pairAt u a "/" "*" = true) (h3 : ¬Pure.unitAt u a = "\"") (h4 : ¬Pure.unitAt u a = "'")
    (h5 : a < u.length) (h6 : Pure.flagAt n a = true) :
    Pure.endAt u n w a = Pure.nameRule u n w
      (if Pure.pairAt u a "r" "#" = true ∧ a + 2 < u.length ∧ Pure.flagAt n (a + 2) = true then a + 2 else a) := by
  rw [Pure.endAt, ite_eq_right h1, ite_eq_right h2, ite_eq_right (by rintro (h | h) <;> contradiction),
    ite_eq_left ⟨h5, h6⟩]

theorem endAt_punct {u n w : String} {a : Nat} (h1 : ¬Pure.pairAt u a "/" "/" = true)
    (h2 : ¬Pure.pairAt u a "/" "*" = true) (h3 : ¬Pure.unitAt u a = "\"") (h4 : ¬Pure.unitAt u a = "'")
    (h5 : ¬(a < u.length ∧ Pure.flagAt n a = true)) : Pure.endAt u n w a = a + Pure.punctLength u a := by
  rw [Pure.endAt, ite_eq_right h1, ite_eq_right h2, ite_eq_right (by rintro (h | h) <;> contradiction),
    ite_eq_right h5]

theorem endAt_bounds (u n w : String) (a : Nat) (h : a < u.length) :
    a < Pure.endAt u n w a ∧ Pure.endAt u n w a ≤ u.length := by
  unfold Pure.endAt
  split_ifs with h1 h2 h3 h4 h5
  · have hu : Pure.unitAt u a = "/" := by
      simp only [Pure.pairAt, Bool.decide_and, Bool.and_eq_true, decide_eq_true_eq] at h1; exact h1.1
    rw [lr_step _ _ h (by rw [hu]; decide)]
    have := lr_bounds u (a + 1) (by om); om
  · have := pair_lt h2 (by decide)
    have := cr_bounds u (a + 2) (by om); om
  · by_cases h2' : a + 1 < u.length
    · have := qr_bounds u a (a + 1) h2'; om
    · rw [qr_end _ _ _ (by om)]; om
  · have := nr_bounds u n w (a + 2) (by om)
    simp only [Pure.flagAt] at h5
    om
  · have := nr_gt u n w a h4.1 h4.2
    have := nr_bounds u n w a (by om); om
  · exact pl_bounds u a h

end CLexProof

prove_correct segmentEnd by
  velvet_vcgen [segmentEnd] with expose_names
  all_goals subst_vars
  · rw [endAt_line if_cond]
  · rw [endAt_block if_cond if_cond_1]
  · rw [endAt_quote if_cond if_cond_1 (Or.inr (of_decide_eq_true if_cond_3))]
  · rw [endAt_name if_cond if_cond_1 (nd if_cond_2) (ndd if_cond_3) (of_decide_eq_true if_cond_4) if_cond_5,
      ite_eq_left ⟨(ab if_cond_6).1, (ab if_cond_6).2, if_cond_7⟩]
  · rw [endAt_name if_cond if_cond_1 (nd if_cond_2) (ndd if_cond_3) (of_decide_eq_true if_cond_4) if_cond_5,
      ite_eq_right (fun h => if_cond_7 h.2.2)]
  · rw [endAt_name if_cond if_cond_1 (nd if_cond_2) (ndd if_cond_3) (of_decide_eq_true if_cond_4) if_cond_5,
      ite_eq_right (fun h => abn if_cond_7 h.1 h.2.1)]
  · rw [endAt_punct if_cond if_cond_1 (nd if_cond_2) (ndd if_cond_3) (fun h => if_cond_5 h.2)]
  · rw [endAt_punct if_cond if_cond_1 (nd if_cond_2) (ndd if_cond_3) (fun h => if_cond_5 (decide_eq_true h.1))]
  · rw [endAt_quote if_cond if_cond_1 (Or.inl (of_decide_eq_true if_cond_3))]

prove_correct cSegments by
  velvet_vcgen [cSegments] with expose_names
  all_goals subst_vars
  all_goals try simp only [nc] at *
  all_goals try (first | assumption | om | (simp; done))
  · intro h0
    rw [← invariant_4 h0, sk_end _ _ (by om)]
  · intro e h1 h2
    rw [invariant_7 e h1 h2, sk_end _ _ (by om)]
  · intro h0
    rw [← sk_space _ _ h_loop if_cond]
    exact invariant_4 h0
  · intro e h1 h2
    rw [invariant_7 e h1 h2, sk_space _ _ h_loop if_cond]
  · have := endAt_bounds units names wides «at» h_loop
    om
  · exact (endAt_bounds units names wides «at» h_loop).2
  · simp only [Array.size_push, invariant_2]
  · simp only [Array.size_push, invariant_3]
  · intro _
    by_cases h0 : 0 < starts.size
    · rw [push_lt _ h0]; exact invariant_5 h0
    · rw [push_at _ (by om)]
      rw [← invariant_4 (by om), sk_stop _ _ h_loop if_cond]
  · intro k e hk he
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge (k + 1) starts.size with h1 | h1
    · rw [push_lt _ h1]
      rw [push_lt _ (by om)] at he
      exact invariant_6 k e h1 he
    · rw [push_at _ (show k + 1 = starts.size by om)]
      rw [push_lt _ (by om)] at he
      have hk0 : k = ends.size - 1 := by om
      rw [hk0] at he
      rw [invariant_7 e (by om) he, sk_stop _ _ h_loop if_cond]
  · intro k s hk hs
    rw [Array.size_push] at hk
    have hb := endAt_bounds units names wides «at» h_loop
    rcases Nat.lt_or_ge k starts.size with h1 | h1
    · rw [push_lt _ h1] at hs
      rw [push_lt _ (by om), push_lt _ (by om)]
      exact invariant_8 k s h1 hs
    · rw [push_at _ (by om)] at hs
      have hs' : s = «at» := by exact_mod_cast hs
      subst hs'
      rw [push_at _ (by om), push_at _ (by om)]
      exact ⟨by exact_mod_cast hb.1, by exact_mod_cast hb.2, rfl, rfl⟩

namespace CLexProof

/-- The start of the scan's `k`th segment: the first offset that isn't white space, then the first past each segment's end. -/
def chain (u n w : String) : Nat → Nat
  | 0 => Pure.skipRule u 0
  | k + 1 => Pure.skipRule u (Pure.endAt u n w (chain u n w k))

theorem chain_spec {u n w : String} {S E : Array Int} {K : Array String}
    (h4 : 0 < S.size → S[0]! = ↑(Pure.skipRule u 0))
    (h5 : ∀ (k e : ℕ), k + 1 < S.size → ↑e = E[k]! → S[k + 1]! = ↑(Pure.skipRule u e))
    (h7 : ∀ (k s : ℕ), k < S.size → ↑s = S[k]! →
      ↑s < E[k]! ∧ E[k]! ≤ ↑u.length ∧ K[k]! = Pure.kindAt u n s ∧ E[k]! = ↑(Pure.endAt u n w s)) :
    ∀ k < S.size, S[k]! = ↑(chain u n w k) ∧ K[k]! = Pure.kindAt u n (chain u n w k) ∧
      E[k]! = ↑(Pure.endAt u n w (chain u n w k)) := by
  intro k hk
  induction k with
  | zero =>
    have h0 := h4 hk
    exact ⟨h0, (h7 0 _ hk h0.symm).2.2⟩
  | succ k ih =>
    obtain ⟨_, _, he⟩ := ih (by omega)
    have hS := h5 k _ hk he.symm
    exact ⟨hS, (h7 (k + 1) _ hk hS.symm).2.2⟩

theorem start_lt {s L : Nat} {e : Int} {P : Prop} (h : ↑s < e ∧ e ≤ ↑L ∧ P) : s < L := by
  obtain ⟨h1, h2, _⟩ := h
  omega

theorem toList5 {α : Type} [Inhabited α] (a : Array α) (h : a.size = 5) :
    a.toList = [a[0]!, a[1]!, a[2]!, a[3]!, a[4]!] := by
  rcases a with ⟨l⟩
  simp only [List.size_toArray] at h
  match l, h with
  | [x0, x1, x2, x3, x4], _ => rfl

end CLexProof

set_option hygiene false in
/-- An example's scan has at least one segment: one would start at its end otherwise. -/
macro "segpos" : tactic => `(tactic| (
  have hc := chain_spec ensures_4 ensures_5 ensures_7
  have hpos : 0 < a.starts.size := by
    rcases Nat.eq_zero_or_pos a.starts.size with h0 | h0
    · exfalso
      have h3 := ensures_3 h0
      revert h3; decide +kernel
    · exact h0))

set_option hygiene false in
/-- An example's scan has exactly `n` segments: with fewer the text would end after the last, with more one would start at its end. -/
macro "segs" n:num : tactic => `(tactic| (
  have hc := chain_spec ensures_4 ensures_5 ensures_7
  have hsz : a.starts.size = $n := by
    by_contra hne
    rcases Nat.lt_or_ge a.starts.size $n with hlt | hge
    · rcases Nat.eq_zero_or_pos a.starts.size with h0 | hpos
      · have h3 := ensures_3 h0
        revert h3; decide +kernel
      · have he := ensures_6 _ hpos (by rw [← ensures_1]; exact ((hc (a.starts.size - 1) (by omega)).2.2).symm)
        generalize hm : a.starts.size = m at he hpos hlt
        interval_cases m <;> (revert he; decide +kernel)
    · have hlt := start_lt (ensures_7 $n _ (by omega) (hc $n (by omega)).1.symm)
      revert hlt; decide +kernel))

prove_correct spotSpliceLeftOut by
  velvet_vcgen [spotSpliceLeftOut] with expose_names
  have hl : "a\\\nb".length = 4 := by decide +kernel
  have hmem : ∀ k < a.size, a[k]! = 0 ∨ a[k]! = 3 := by
    intro k hk
    obtain ⟨h0, h1⟩ := ensures_1 k hk
    rw [hl] at h1
    push_cast at h1
    generalize hv : a[k]!.toNat = v
    have hk' : a[k]! = ↑v := by omega
    have h2 := ensures_2 k v hk hk'.symm
    have hlt : v < 4 := by omega
    rw [hk']
    interval_cases v <;> first | (left; rfl) | (right; rfl) | (exfalso; revert h2; decide +kernel)
  obtain ⟨j0, hj0, hv0⟩ := ensures_4 0 (by rw [hl]; decide) (by decide +kernel)
  obtain ⟨j3, hj3, hv3⟩ := ensures_4 3 (by rw [hl]; decide) (by decide +kernel)
  have h2 : 1 < a.size := by
    by_contra hle
    have : j0 = j3 := by omega
    subst this
    rw [hv0] at hv3
    revert hv3; decide
  have hord := ensures_3 0 h2
  rcases hmem 0 (by omega) with h | h <;> rcases hmem 1 h2 with h' | h' <;> simp only [h, h'] at hord ⊢ <;> omega

prove_correct spotCrLfSpliceLeftOut by
  velvet_vcgen [spotCrLfSpliceLeftOut] with expose_names
  have hl : "\\\r\n".length = 3 := by decide +kernel
  by_contra hne
  have hpos : 0 < a.size := by simp only [nc] at hne; omega
  obtain ⟨h0, h1⟩ := ensures_1 0 hpos
  rw [hl] at h1
  push_cast at h1
  generalize hv : a[0]!.toNat = v
  have hk' : a[0]! = ↑v := by omega
  have h2 := ensures_2 0 v hpos hk'.symm
  have hlt : v < 3 := by omega
  interval_cases v <;> (revert h2; decide +kernel)

prove_correct spotBackslashBeforeSpliceKept by
  velvet_vcgen [spotBackslashBeforeSpliceKept] with expose_names
  have hl : "\\\\\n".length = 3 := by decide +kernel
  have hmem : ∀ k < a.size, a[k]! = 0 := by
    intro k hk
    obtain ⟨h0, h1⟩ := ensures_1 k hk
    rw [hl] at h1
    push_cast at h1
    generalize hv : a[k]!.toNat = v
    have hk' : a[k]! = ↑v := by omega
    have h2 := ensures_2 k v hk hk'.symm
    have hlt : v < 3 := by omega
    rw [hk']
    interval_cases v <;> first | rfl | (exfalso; revert h2; decide +kernel)
  obtain ⟨j0, hj0, hv0⟩ := ensures_4 0 (by rw [hl]; decide) (by decide +kernel)
  have : a.size = 1 := by
    by_contra hne
    have h2 : 1 < a.size := by omega
    have hord := ensures_3 0 h2
    rw [hmem 0 (by omega), hmem 1 h2] at hord
    omega
  rw [this]; rfl

prove_correct spotWhiteSpaceIsSkipped by
  velvet_vcgen [spotWhiteSpaceIsSkipped] with expose_names
  segpos
  rw [(hc 0 hpos).1]
  decide +kernel

prove_correct spotOnlyWhiteSpaceHasNoSegment by
  velvet_vcgen [spotOnlyWhiteSpaceHasNoSegment] with expose_names
  have hc := chain_spec ensures_4 ensures_5 ensures_7
  by_contra hne
  have hpos : 0 < a.starts.size := by simp only [nc] at hne; omega
  have hlt := start_lt (ensures_7 0 _ hpos (hc 0 hpos).1.symm)
  revert hlt; decide +kernel

prove_correct spotLineCommentEndsBeforeNewline by
  velvet_vcgen [spotLineCommentEndsBeforeNewline] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotBlockCommentClosesAtFirstClose by
  velvet_vcgen [spotBlockCommentClosesAtFirstClose] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotEscapedQuoteStaysInString by
  velvet_vcgen [spotEscapedQuoteStaysInString] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotOpenCharTakesItsNewline by
  velvet_vcgen [spotOpenCharTakesItsNewline] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotLongestPunctuation by
  velvet_vcgen [spotLongestPunctuation] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotWideNameCharacterTakesTwoUnits by
  velvet_vcgen [spotWideNameCharacterTakesTwoUnits] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotRawNameIsOneWord by
  velvet_vcgen [spotRawNameIsOneWord] with expose_names
  segpos
  rw [(hc 0 hpos).2.2]
  decide +kernel

prove_correct spotArrowIsOneToken by
  velvet_vcgen [spotArrowIsOneToken] with expose_names
  segs 3
  rw [(hc 1 (by omega)).2.2]
  decide +kernel

prove_correct spotMixedTextKinds by
  velvet_vcgen [spotMixedTextKinds] with expose_names
  segs 5
  rw [toList5 a.kinds (by omega), (hc 0 (by omega)).2.1, (hc 1 (by omega)).2.1, (hc 2 (by omega)).2.1,
    (hc 3 (by omega)).2.1, (hc 4 (by omega)).2.1]
  decide +kernel

prove_correct spotMixedTextSegments by
  velvet_vcgen [spotMixedTextSegments] with expose_names
  segs 5
  rw [toList5 a.kinds (by omega), (hc 0 (by omega)).2.1, (hc 1 (by omega)).2.1, (hc 2 (by omega)).2.1,
    (hc 3 (by omega)).2.1, (hc 4 (by omega)).2.1, (hc 0 (by omega)).1, (hc 1 (by omega)).1, (hc 2 (by omega)).1,
    (hc 3 (by omega)).1, (hc 4 (by omega)).1, hsz]
  decide +kernel
