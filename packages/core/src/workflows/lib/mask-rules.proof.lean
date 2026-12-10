import «mask-rules.def»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

namespace MaskRulesProof

theorem bb_nonneg (u : Array String) (f a : Nat) : 0 ≤ Pure.backslashesBefore u f a := by
  induction a with
  | zero => rw [Pure.backslashesBefore]; simp
  | succ n ih =>
    rw [Pure.backslashesBefore]
    split_ifs <;> (simp_all; try omega)

theorem bb_le (u : Array String) (f a : Nat) (h : a ≤ f) : Pure.backslashesBefore u f a = 0 := by
  rw [Pure.backslashesBefore]; simp; omega

theorem bb_succ_bs (u : Array String) (f a : Nat) (hb : u[a]! = "\\") (hf : f ≤ a) :
    Pure.backslashesBefore u f (a + 1) = 1 + Pure.backslashesBefore u f a := by
  rw [Pure.backslashesBefore]; simp [hb]; omega

theorem bb_succ_nbs (u : Array String) (f a : Nat) (hb : ¬ u[a]! = "\\") :
    Pure.backslashesBefore u f (a + 1) = 0 := by
  rw [Pure.backslashesBefore]; simp [hb]

theorem tmod2 (n : Int) (h : 0 ≤ n) : n.tmod 2 = n % 2 := by
  exact Int.tmod_eq_emod_of_nonneg h

/-- A stop is a unit Lean compares as `units[at]` with its open quote, or a line break where the quote isn't a backtick. -/
theorem stopsAt_iff (u : Array String) (o a : Nat) (ho : o < u.size) (ha : a < u.size) :
    Pure.stopsAt u o a = true ↔ (u[a]! = u[o]! ∨ (¬ u[o]! = "`" ∧ u[a]! = "\n")) := by
  simp [Pure.stopsAt, ho, ha]

theorem pairAt_size {u : Array String} {a : Int} {x y : String} (h : Pure.pairAt u a x y = true) :
    0 ≤ a ∧ a + 2 ≤ u.size := by
  simp [Pure.pairAt, Pure.unitIs] at h
  omega

theorem blockOpenAt_size {u : Array String} {a : Int} {l : String} (h : Pure.blockOpenAt u a l = true) :
    0 ≤ a ∧ a + 2 ≤ u.size := by
  simp only [Pure.blockOpenAt, decide_eq_true_eq] at h
  rcases h with h | h | h
  · exact pairAt_size h.2
  · exact pairAt_size h.2
  · exact pairAt_size h.2

theorem blockCloseAt_size {u : Array String} {a : Int} {l : String} (h : Pure.blockCloseAt u a l = true) :
    0 ≤ a ∧ a + 2 ≤ u.size := by
  simp only [Pure.blockCloseAt, decide_eq_true_eq] at h
  rcases h with h | h | h
  · exact pairAt_size h.2
  · exact pairAt_size h.2
  · exact pairAt_size h.2.2.2

theorem blockOpenAt_nat {u : Array String} {a : Nat} {l : String} (h : Pure.blockOpenAt u (↑a) l = true) :
    a + 2 ≤ u.size := by
  have := blockOpenAt_size h; omega

theorem blockCloseAt_nat {u : Array String} {a : Nat} {l : String} (h : Pure.blockCloseAt u (↑a) l = true) :
    a + 2 ≤ u.size := by
  have := blockCloseAt_size h; omega

theorem unitIs_pred {u : Array String} {p : Nat} {x : String} (h : Pure.unitIs u (↑p - 1) x = true) :
    1 ≤ p ∧ p - 1 < u.size ∧ u[p - 1]! = x := by
  simp only [Pure.unitIs, decide_eq_true_eq] at h
  obtain ⟨h1, h2, h3⟩ := h
  have hp : 1 ≤ p := by omega
  refine ⟨hp, by omega, ?_⟩
  have : ((↑p : Int) - 1).toNat = p - 1 := by omega
  rw [this] at h3
  exact h3

theorem cast_pred (p : Nat) (h : 1 ≤ p) : ((p - 1 : Nat) : Int) = (p : Int) - 1 := by omega

theorem br_end (u : Array String) (l : String) (scan d : Nat) (h : u.size ≤ scan ∨ d = 0) :
    Pure.blockRule u l scan d = scan := by
  rw [Pure.blockRule]
  rcases h with h | h
  · simp [h]
  · simp [h]

theorem br_open (u : Array String) (l : String) (scan d : Nat) (hs : scan < u.size) (hd : 0 < d)
    (hn : Pure.nests l = true) (ho : Pure.blockOpenAt u scan l = true) :
    Pure.blockRule u l scan d = Pure.blockRule u l (scan + 2) (d + 1) := by
  rw [Pure.blockRule]
  simp [show ¬ u.size ≤ scan by omega, show d ≠ 0 by omega, hn, ho]

theorem br_close (u : Array String) (l : String) (scan d : Nat) (hs : scan < u.size) (hd : 0 < d)
    (hn : ¬(Pure.nests l = true ∧ Pure.blockOpenAt u scan l = true)) (hc : Pure.blockCloseAt u scan l = true) :
    Pure.blockRule u l scan d = Pure.blockRule u l (scan + 2) (d - 1) := by
  rw [Pure.blockRule]
  simp only [show ¬ u.size ≤ scan by omega, show d ≠ 0 by omega, if_false, ge_iff_le]
  rw [if_neg (by simpa using hn), if_pos (by simpa using hc)]

theorem br_skip (u : Array String) (l : String) (scan d : Nat) (hs : scan < u.size) (hd : 0 < d)
    (hn : ¬(Pure.nests l = true ∧ Pure.blockOpenAt u scan l = true)) (hc : ¬Pure.blockCloseAt u scan l = true) :
    Pure.blockRule u l scan d = Pure.blockRule u l (scan + 1) d := by
  rw [Pure.blockRule]
  simp only [show ¬ u.size ≤ scan by omega, show d ≠ 0 by omega, if_false, ge_iff_le]
  rw [if_neg (by simpa using hn), if_neg (by simpa using hc)]


theorem rr_end (u : Array String) (scan : Nat) (c : Bool) (h : u.size ≤ scan) :
    Pure.regexRule u scan c = u.size := by
  rw [Pure.regexRule]; simp [h]

theorem rr_nl (u : Array String) (scan : Nat) (c : Bool) (hs : scan < u.size) (hn : u[scan]! = "\n") :
    Pure.regexRule u scan c = scan := by
  rw [Pure.regexRule]; simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem rr_esc_nl (u : Array String) (scan : Nat) (c : Bool) (hs : scan + 1 < u.size) (hb : u[scan]! = "\\")
    (hn1 : u[scan + 1]! = "\n") : Pure.regexRule u scan c = scan + 1 := by
  have hs' : scan < u.size := by omega
  rw [Pure.regexRule]; simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]
  intro h; omega

theorem rr_esc (u : Array String) (scan : Nat) (c : Bool) (hs : scan < u.size) (hb : u[scan]! = "\\")
    (hn1 : ¬(scan + 1 < u.size ∧ u[scan + 1]! = "\n")) : Pure.regexRule u scan c = Pure.regexRule u (scan + 2) c := by
  rw [Pure.regexRule]
  by_cases h1 : scan + 1 < u.size
  · have h2 : ¬u[scan + 1]! = "\n" := fun h => hn1 ⟨h1, h⟩
    simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]
  · simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem rr_class (u : Array String) (scan : Nat) (hs : scan < u.size) (hn : ¬u[scan]! = "\n") (hb : ¬u[scan]! = "\\") :
    Pure.regexRule u scan true = Pure.regexRule u (scan + 1) (decide ¬u[scan]! = "]") := by
  rw [Pure.regexRule]
  simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem rr_plain (u : Array String) (scan : Nat) (hs : scan < u.size) (hn : ¬u[scan]! = "\n") (hb : ¬u[scan]! = "\\")
    (hc : ¬u[scan]! = "/") : Pure.regexRule u scan false = Pure.regexRule u (scan + 1) (decide (u[scan]! = "[")) := by
  rw [Pure.regexRule]
  by_cases ho : u[scan]! = "["
  · simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]
  · simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem rr_slash (u : Array String) (scan : Nat) (hs : scan < u.size) (hc : u[scan]! = "/") :
    Pure.regexRule u scan false = scan := by
  rw [Pure.regexRule]
  simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem get_lt {u : Array String} {i : Nat} {x : String} (h : u[i]! = x) (hx : x ≠ "") : i < u.size := by
  by_contra hc
  rw [getElem!_neg u i (by omega)] at h
  exact hx h.symm

theorem loop_facts {u : Array String} {scan : Nat} {c : Bool}
    (h : (decide (scan < u.size) && decide ¬u[scan]! = "\n" &&
        !(decide (u[scan]! = "\\") && decide (scan + 1 < u.size) && decide (u[scan + 1]! = "\n")) &&
      !(!c && decide (u[scan]! = "/"))) = true) :
    scan < u.size ∧ ¬u[scan]! = "\n" ∧ ¬(u[scan]! = "\\" ∧ scan + 1 < u.size ∧ u[scan + 1]! = "\n")
      ∧ ¬(c = false ∧ u[scan]! = "/") := by
  generalize u[scan]! = x at h ⊢
  generalize u[scan + 1]! = y at h ⊢
  by_cases h2 : scan + 1 < u.size <;> cases c <;> simp_all <;> tauto

theorem exit_facts {u : Array String} {scan : Nat} {c : Bool}
    (h : ¬(decide (scan < u.size) && decide ¬u[scan]! = "\n" &&
        !(decide (u[scan]! = "\\") && decide (scan + 1 < u.size) && decide (u[scan + 1]! = "\n")) &&
      !(!c && decide (u[scan]! = "/"))) = true) :
    u.size ≤ scan ∨ u[scan]! = "\n" ∨ (u[scan]! = "\\" ∧ scan + 1 < u.size ∧ u[scan + 1]! = "\n")
      ∨ (c = false ∧ u[scan]! = "/") := by
  generalize u[scan]! = x at h ⊢
  generalize u[scan + 1]! = y at h ⊢
  by_cases h1 : u.size ≤ scan
  · exact Or.inl h1
  · right
    by_cases h2 : scan + 1 < u.size <;> cases c <;> simp_all <;> tauto


theorem tr_end (u : Array String) (scan : Nat) (h : u.size ≤ scan) : Pure.templateRule u scan = scan := by
  rw [Pure.templateRule]; simp [h]

theorem tr_esc (u : Array String) (scan : Nat) (hs : scan < u.size) (hb : u[scan]! = "\\") :
    Pure.templateRule u scan = Pure.templateRule u (scan + 2) := by
  rw [Pure.templateRule]; simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem tr_tick (u : Array String) (scan : Nat) (hs : scan < u.size) (ht : u[scan]! = "`") :
    Pure.templateRule u scan = scan := by
  rw [Pure.templateRule]; simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs]

theorem tr_open (u : Array String) (scan : Nat) (hs : scan + 1 < u.size) (hd : u[scan]! = "$") (hb : u[scan + 1]! = "{") :
    Pure.templateRule u scan = scan := by
  rw [Pure.templateRule]; simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs, Pure.pairAt]; omega

theorem tr_plain (u : Array String) (scan : Nat) (hs : scan < u.size) (hb : ¬u[scan]! = "\\") (ht : ¬u[scan]! = "`")
    (ho : ¬(u[scan]! = "$" ∧ scan + 1 < u.size ∧ u[scan + 1]! = "{")) :
    Pure.templateRule u scan = Pure.templateRule u (scan + 1) := by
  rw [Pure.templateRule]
  by_cases h1 : scan + 1 < u.size
  · simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs, Pure.pairAt]
  · simp_all [show ¬ u.size ≤ scan by omega, Pure.unitIs, Pure.pairAt]

theorem t_loop_facts {u : Array String} {scan : Nat}
    (h : (decide (scan < u.size) && decide ¬u[scan]! = "`" &&
        !(decide (u[scan]! = "$") && decide (scan + 1 < u.size) && decide (u[scan + 1]! = "{"))) = true) :
    scan < u.size ∧ ¬u[scan]! = "`" ∧ ¬(u[scan]! = "$" ∧ scan + 1 < u.size ∧ u[scan + 1]! = "{") := by
  generalize u[scan]! = x at h ⊢
  generalize u[scan + 1]! = y at h ⊢
  by_cases hd : x = "$" <;> by_cases h2 : scan + 1 < u.size <;> by_cases hy : y = "{" <;> simp_all

theorem t_exit_facts {u : Array String} {scan : Nat}
    (h : ¬(decide (scan < u.size) && decide ¬u[scan]! = "`" &&
        !(decide (u[scan]! = "$") && decide (scan + 1 < u.size) && decide (u[scan + 1]! = "{"))) = true) :
    u.size ≤ scan ∨ u[scan]! = "`" ∨ (u[scan]! = "$" ∧ scan + 1 < u.size ∧ u[scan + 1]! = "{") := by
  generalize u[scan]! = x at h ⊢
  generalize u[scan + 1]! = y at h ⊢
  by_cases h1 : u.size ≤ scan
  · exact Or.inl h1
  · right
    by_cases hx : x = "`"
    · exact Or.inl hx
    · right
      by_cases hd : x = "$" <;> by_cases h2 : scan + 1 < u.size <;> by_cases hy : y = "{" <;> simp_all

end MaskRulesProof

open MaskRulesProof

prove_correct unitIs by
  velvet_vcgen [unitIs] with finish [Pure.unitIs]

prove_correct pairAt by
  velvet_vcgen [pairAt] with finish [Pure.pairAt]

prove_correct hexAt by
  velvet_vcgen [hexAt] with finish [Pure.hexAt]

prove_correct lineUnitAt by
  velvet_vcgen [lineUnitAt] with finish [Pure.lineUnitAt]

prove_correct charLiteralAt by
  velvet_vcgen [charLiteralAt] with finish [Pure.charLiteralAt]

prove_correct cLike by
  velvet_vcgen [cLike] with finish [Pure.cLike]

prove_correct nests by
  velvet_vcgen [nests] with finish [Pure.nests]

prove_correct specLineAt by
  velvet_vcgen [specLineAt] with finish [Pure.specLineAt]

prove_correct lineCommentAt by
  velvet_vcgen [lineCommentAt] with finish [Pure.lineCommentAt]

prove_correct blockOpenAt by
  velvet_vcgen [blockOpenAt] with finish [Pure.blockOpenAt]

prove_correct blockCloseAt by
  velvet_vcgen [blockCloseAt] with finish [Pure.blockCloseAt]

prove_correct tripleAt by
  velvet_vcgen [tripleAt] with finish [Pure.tripleAt]

prove_correct quoteAt by
  velvet_vcgen [quoteAt] with finish [Pure.quoteAt]

prove_correct opensAt by
  velvet_vcgen [opensAt] with finish [Pure.opensAt]

prove_correct backslashesBefore by
  velvet_vcgen [backslashesBefore] with finish [Pure.backslashesBefore]

prove_correct stopsAt by
  velvet_vcgen [stopsAt] with finish [Pure.stopsAt]

prove_correct spaceAt by
  velvet_vcgen [spaceAt] with finish [Pure.spaceAt]

prove_correct lineEnd by
  velvet_vcgen [lineEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  · intro h
    by_contra hc
    apply h_done_with
    simp only [Bool.and_eq_true, decide_eq_true_eq]
    exact ⟨h, hc⟩
  · omega
  · omega
  · intro p hp1 hp2
    by_cases hpe : p < «end»
    · exact invariant_3 p hp1 hpe
    · obtain rfl : p = «end» := by omega
      exact h_loop.2

prove_correct blockEnd by
  velvet_vcgen [blockEnd] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  all_goals try (first | assumption | omega | (simp; done))
  · exact blockOpenAt_nat require_1
  · have h : units.size ≤ scan ∨ depth = 0 := by
      simp only [Bool.and_eq_true, decide_eq_true_eq] at h_done_with; omega
    rw [← invariant_3, br_end _ _ _ _ h]
  · intro h
    apply invariant_4
    by_contra hd
    exact h_done_with (by simp only [Bool.and_eq_true, decide_eq_true_eq]; omega)
  · intro hn p hp1 hp2
    rcases invariant_5 hn with hd | hd
    · exact invariant_6 hn hd p hp1 (by omega)
    · exact invariant_7 hn hd p hp1 (by omega)
  all_goals first
    | exact blockOpenAt_nat if_cond_1
    | exact blockCloseAt_nat if_cond_2
    | (rw [← invariant_3, br_open _ _ _ _ h_loop.1 h_loop.2 if_cond if_cond_1])
    | (rw [← invariant_3, br_close _ _ _ _ h_loop.1 h_loop.2 (fun h => if_cond_1 h.2) if_cond_2])
    | (rw [← invariant_3, br_close _ _ _ _ h_loop.1 h_loop.2 (fun h => if_cond h.1) if_cond_2])
    | (rw [← invariant_3, br_skip _ _ _ _ h_loop.1 h_loop.2 (fun h => if_cond_1 h.2) if_cond_2])
    | (rw [← invariant_3, br_skip _ _ _ _ h_loop.1 h_loop.2 (fun h => if_cond h.1) if_cond_2])
    | (intro hn; exact absurd if_cond hn)
    | (intro _; simpa using if_cond_2)
    | simpa using h_loop
    | (intro hn; rcases invariant_5 hn with hd | hd <;> omega)
    | (intro hn hd; rcases invariant_5 hn with hd' | hd' <;> omega)
    | (intro hn _ p hp1 hp2
       rcases invariant_5 hn with hd | hd
       · exact invariant_6 hn hd p hp1 (by omega)
       · omega)
    | (intro hn hd p hp1 hp2
       by_cases hps : p < scan
       · exact invariant_6 hn hd p hp1 hps
       · obtain rfl : p = scan := by omega
         exact if_cond_2)

prove_correct tripleEnd by
  velvet_vcgen [tripleEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', Bool.and_eq_false_imp] at h_loop
  · split_ifs <;> omega
  · split_ifs <;> omega
  · intro h
    split_ifs at h ⊢ with hs
    · have hm : units[scan]! = units[«at»]! ∧ units[scan + 1]! = units[«at»]! ∧ units[scan + 2]! = units[«at»]! := by
        by_contra hc
        apply h_done_with
        simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true']
        refine ⟨hs, ?_⟩
        simpa [Bool.and_eq_false_iff, not_and_or] using hc
      have e1 : scan + 3 - 3 = scan := by omega
      have e2 : scan + 3 - 2 = scan + 1 := by omega
      have e3 : scan + 3 - 1 = scan + 2 := by omega
      rw [e1, e2, e3]
      exact ⟨by omega, hm.1, hm.2.1, hm.2.2⟩
    · omega
  · intro p hp1 hp2
    apply invariant_3 p hp1
    all_goals split_ifs at hp2 with hs <;> omega
  · omega
  · omega
  · intro p hp1 hp2 hp3
    by_cases hps : p < scan
    · exact invariant_3 p hp1 hps hp3
    · obtain rfl : p = scan := by omega
      intro hm
      simp [hm.1, hm.2.1, hm.2.2] at h_loop

prove_correct quoteEnd by
  velvet_vcgen [quoteEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at h_loop
  · rw [bb_le _ _ _ (le_refl _)]; rfl
  · intro h
    refine ⟨?_, invariant_3⟩
    rw [stopsAt_iff _ _ _ require_1 h]
    by_contra hc
    apply h_done_with
    simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq]
    push_neg at hc
    refine ⟨⟨h, hc.1⟩, ?_⟩
    by_cases hb : units[«at»]! = "`"
    · exact Or.inl hb
    · exact Or.inr (hc.2 hb)
  · split_ifs <;> omega
  · split_ifs <;> omega
  · have hnn := bb_nonneg units («at» + 1) scan
    rw [tmod2 _ hnn] at invariant_3
    split_ifs with hb
    · have h1 : scan + 2 = (scan + 1) + 1 := by omega
      rw [h1]
      by_cases hb2 : units[scan + 1]! = "\\"
      · rw [bb_succ_bs _ _ _ hb2 (by omega), bb_succ_bs _ _ _ hb (by omega)]
        have := bb_nonneg units («at» + 1) scan
        rw [tmod2 _ (by omega)]
        omega
      · rw [bb_succ_nbs _ _ _ hb2]; rfl
    · rw [bb_succ_nbs _ _ _ hb]; rfl
  · intro q hq1 hq2 hq3
    by_cases hqs : q < scan
    · exact invariant_4 q hq1 hqs hq3
    · by_cases hqe : q = scan
      · subst hqe
        rw [stopsAt_iff _ _ _ require_1 h_loop.1.1]
        rintro (h | ⟨h1, h2⟩)
        · exact h_loop.1.2 h
        · rcases h_loop.2 with h | h
          · exact h1 h
          · exact h h2
      · split_ifs at hq2 with hb
        · obtain rfl : q = scan + 1 := by omega
          rw [bb_succ_bs _ _ _ hb (by omega)] at hq3
          have hnn := bb_nonneg units («at» + 1) scan
          rw [tmod2 _ hnn] at invariant_3
          rw [tmod2 _ (by omega)] at hq3
          omega
        · omega

prove_correct blockRule by
  velvet_vcgen [blockRule] with finish [Pure.blockRule]

prove_correct bracketBefore by
  velvet_vcgen [bracketBefore] with finish [Pure.bracketBefore]

prove_correct namedBefore by
  velvet_vcgen [namedBefore] with finish [Pure.namedBefore]

prove_correct attributeNamedBefore by
  velvet_vcgen [attributeNamedBefore] with finish [Pure.attributeNamedBefore]

prove_correct attributeOpenBefore by
  velvet_vcgen [attributeOpenBefore] with finish [Pure.attributeOpenBefore]

prove_correct specAttributeBefore by
  velvet_vcgen [specAttributeBefore] with finish [Pure.specAttributeBefore]

prove_correct regexLanguage by
  velvet_vcgen [regexLanguage] with finish [Pure.regexLanguage]

prove_correct punctuationAt by
  velvet_vcgen [punctuationAt] with finish [Pure.punctuationAt]

prove_correct wordUnitAt by
  velvet_vcgen [wordUnitAt] with finish [Pure.wordUnitAt]

prove_correct regexAfterWord by
  velvet_vcgen [regexAfterWord] with finish [Pure.regexAfterWord]

prove_correct digitAt by
  velvet_vcgen [digitAt] with finish [Pure.digitAt]

prove_correct lineBreakAt by
  velvet_vcgen [lineBreakAt] with finish [Pure.lineBreakAt]

prove_correct lineBreakIn by
  velvet_vcgen [lineBreakIn] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try (have h := h_loop; simp only [Bool.and_eq_true, decide_eq_true_eq] at h; omega)

prove_correct regexRule by
  velvet_vcgen [regexRule] with finish [Pure.regexRule]

prove_correct regexClose by
  velvet_vcgen [regexClose] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try (have hl := loop_facts h_loop)
  all_goals try (have hx := exit_facts h_done_with)
  all_goals try (simp only at *)
  case ensures_1 =>
    rw [← invariant_3]
    rcases hx with h | h | ⟨hb, hs1, hn1⟩ | ⟨hc, hs⟩
    · simp [h, rr_end _ _ _ h]
    · have hs : scan < units.size := get_lt h (by decide)
      simp [show ¬ units.size ≤ scan by omega, h, rr_nl _ _ _ hs h]
    · simp [show ¬ units.size ≤ scan by omega, hb, rr_esc_nl _ _ _ hs1 hb hn1]
    · subst hc
      have hs' : scan < units.size := get_lt hs (by decide)
      have hb : ¬units[scan]! = "\\" := by rw [hs]; decide
      simp [show ¬ units.size ≤ scan by omega, hb, rr_slash _ _ hs' hs]
  case ensures_2 =>
    rcases hx with h | h | ⟨hb, hs1, hn1⟩ | ⟨hc, hs⟩
    · simp [h]; omega
    · have hs : scan < units.size := get_lt h (by decide)
      simp [show ¬ units.size ≤ scan by omega, h]; omega
    · simp [show ¬ units.size ≤ scan by omega, hb]; omega
    · have hs' : scan < units.size := get_lt hs (by decide)
      simp [show ¬ units.size ≤ scan by omega, hs]; omega
  case ensures_3 =>
    rcases hx with h | h | ⟨hb, hs1, hn1⟩ | ⟨hc, hs⟩
    · simp [h]
    · have hs : scan < units.size := get_lt h (by decide)
      simp [show ¬ units.size ≤ scan by omega, h]; omega
    · simp [show ¬ units.size ≤ scan by omega, hb]; omega
    · have hs' : scan < units.size := get_lt hs (by decide)
      simp [show ¬ units.size ≤ scan by omega, hs]; omega
  all_goals try omega
  all_goals try (rw [← invariant_3]; first
    | exact (rr_esc _ _ _ hl.1 if_cond (fun h => hl.2.2.1 ⟨if_cond, h⟩)).symm
    | (subst if_cond_1; exact (rr_class _ _ hl.1 hl.2.1 if_cond).symm)
    | (have hc : inClass = false := by simpa using if_cond_1
       subst hc
       exact (rr_plain _ _ hl.1 hl.2.1 if_cond (fun h => hl.2.2.2 ⟨rfl, h⟩)).symm))

prove_correct flagsEnd by
  velvet_vcgen [flagsEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try simp only [decide_eq_true_eq] at *
  all_goals try (have := (invariant_4.1 h_loop).1; omega)
  all_goals try (subst_vars; simp_all; done)
  all_goals try (subst_vars; constructor <;> intro h <;> simp_all; done)
  all_goals try (intro p hp1 hp2
                 by_cases hpe : p < «end»
                 · exact invariant_3 p hp1 hpe
                 · obtain rfl : p = «end» := by omega
                   exact (invariant_4.1 h_loop).2)
  all_goals try (by_cases h : «end» < units.size
                 · exact Or.inr (fun hw => h_done_with (invariant_4.2 ⟨h, hw⟩))
                 · exact Or.inl (by omega))

prove_correct stringAt by
  velvet_vcgen [stringAt] with finish [Pure.stringAt]

prove_correct templateRule by
  velvet_vcgen [templateRule] with finish [Pure.templateRule]

prove_correct templateStop by
  velvet_vcgen [templateStop] with finish [Pure.templateStop]

prove_correct templateEnd by
  velvet_vcgen [templateEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))
  all_goals try (have hl := t_loop_facts h_loop)
  all_goals try (have hx := t_exit_facts h_done_with)
  all_goals try (simp only at *)
  case ensures_1 =>
    rw [← invariant_3]
    rcases hx with h | h | ⟨hd, hs1, hb⟩
    · simp [tr_end _ _ h]
    · have hs : scan < units.size := get_lt h (by decide)
      simp [tr_tick _ _ hs h]
    · simp [tr_open _ _ hs1 hd hb]
  all_goals try omega
  all_goals try (rw [← invariant_3]; first
    | exact (tr_esc _ _ hl.1 (by simpa using if_cond)).symm
    | exact (tr_plain _ _ hl.1 (by simpa using if_cond) hl.2.1 hl.2.2).symm)

prove_correct templateAt by
  velvet_vcgen [templateAt] with finish [Pure.templateAt]

namespace MaskSpansProof

theorem nc (n : Nat) : @NatCast.natCast Int instNatCastInt n = @Nat.cast Int instNatCastInt n := rfl

theorem push_lt {α : Type} [Inhabited α] {a : Array α} (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  simp [getElem!_def, Array.getElem?_push, h, Nat.ne_of_lt h]

theorem push_at {α : Type} [Inhabited α] {a : Array α} (x : α) {k : Nat} (h : k = a.size) :
    (a.push x)[k]! = x := by
  subst h; simp

/-- A statement about each span, its ends read as naturals, holds of the spans with one pushed when it holds of each old
span, carries over, and holds of the new one. -/
theorem kse_push {P Q : Nat → Nat → Prop} {a b : Array Int} {x y : Int} (hab : a.size = b.size)
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e)
    (hpq : ∀ s e, P s e → Q s e)
    (hn : ∀ s e : Nat, (s : Int) = x → (e : Int) = y → Q s e) :
    ∀ k s e : Nat, k < (a.push x).size → (s : Int) = (a.push x)[k]! → (e : Int) = (b.push y)[k]! → Q s e := by
  intro k s e hk hs he
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge k a.size with h1 | h1
  · rw [push_lt x h1] at hs
    rw [push_lt y (by omega)] at he
    exact hpq s e (h k s e h1 hs he)
  · rw [push_at x (by omega)] at hs
    rw [push_at y (by omega)] at he
    exact hn s e hs he

theorem kse_mono {P Q : Nat → Nat → Prop} {a b : Array Int}
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e)
    (hpq : ∀ s e, P s e → Q s e) :
    ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → Q s e :=
  fun k s e hk hs he => hpq s e (h k s e hk hs he)

/-- A span's ends, read as naturals, from the bounds every span keeps. -/
theorem kse_at {P : Nat → Nat → Prop} {a b : Array Int}
    (h0 : ∀ k < a.size, 0 ≤ a[k]! ∧ a[k]! < b[k]!)
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e) (k : Nat) (hk : k < a.size) :
    P a[k]!.toNat b[k]!.toNat := by
  have := h0 k hk
  exact h k _ _ hk (by omega) (by omega)

theorem bounds_push {a b : Array Int} {x y : Int} (hab : a.size = b.size)
    (h : ∀ k < a.size, 0 ≤ a[k]! ∧ a[k]! < b[k]!) (hx : 0 ≤ x) (hxy : x < y) :
    ∀ k < (a.push x).size, 0 ≤ (a.push x)[k]! ∧ (a.push x)[k]! < (b.push y)[k]! := by
  intro k hk
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge k a.size with h1 | h1
  · rw [push_lt x h1, push_lt y (by omega)]; exact h k h1
  · rw [push_at x (by omega), push_at y (by omega)]; exact ⟨hx, hxy⟩

/-- Every span's end stays at or before the scan: a pushed span ends there, and the scan only moves on. -/
theorem ends_push {a b : Array Int} {x y c d : Int} (hab : a.size = b.size)
    (h : ∀ k < a.size, b[k]! ≤ c) (hcd : c ≤ d) (hy : y ≤ d) :
    ∀ k < (a.push x).size, (b.push y)[k]! ≤ d := by
  intro k hk
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge k a.size with h1 | h1
  · rw [push_lt y (by omega)]; exact le_trans (h k h1) hcd
  · rw [push_at y (by omega)]; exact hy

theorem ends_mono {a b : Array Int} {c d : Int} (h : ∀ k < a.size, b[k]! ≤ c) (hcd : c ≤ d) :
    ∀ k < a.size, b[k]! ≤ d :=
  fun k hk => le_trans (h k hk) hcd

theorem sorted_push {a b : Array Int} {x y : Int} (hab : a.size = b.size)
    (h : ∀ k : Nat, k + 1 < a.size → b[k]! ≤ a[k + 1]!) (hlast : ∀ k < a.size, b[k]! ≤ x) :
    ∀ k : Nat, k + 1 < (a.push x).size → (b.push y)[k]! ≤ (a.push x)[k + 1]! := by
  intro k hk
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge (k + 1) a.size with h1 | h1
  · rw [push_lt x h1, push_lt y (by omega)]; exact h k h1
  · rw [push_at x (by omega), push_lt y (by omega)]; exact hlast k (by omega)

theorem increasing_push {a : Array Int} {x : Int}
    (h : ∀ k : Nat, k + 1 < a.size → a[k]! < a[k + 1]!) (hlast : ∀ k < a.size, a[k]! < x) :
    ∀ k : Nat, k + 1 < (a.push x).size → (a.push x)[k]! < (a.push x)[k + 1]! := by
  intro k hk
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge (k + 1) a.size with h1 | h1
  · rw [push_lt x h1, push_lt x (by omega)]; exact h k h1
  · rw [push_lt x (show k < a.size by omega), push_at x (show k + 1 = a.size by omega)]; exact hlast k (by omega)

/-- A gap before the old end stays a gap when a span from the old end to the new one is pushed. -/
theorem gaps_push {Q : Nat → Prop} {a b : Array Int} {x y : Int} {n0 n1 : Nat} (hab : a.size = b.size)
    (h : ∀ p < n0, (∀ k < a.size, (p : Int) < a[k]! ∨ b[k]! ≤ p) → Q p) (hx : x = n0) (hy : y = n1) :
    ∀ p < n1, (∀ k < (a.push x).size, (p : Int) < (a.push x)[k]! ∨ (b.push y)[k]! ≤ p) → Q p := by
  intro p hp hgap
  have hn := hgap a.size (by simp)
  rw [push_at x rfl, push_at y (by omega)] at hn
  have hpa : p < n0 := by omega
  refine h p hpa (fun k hk => ?_)
  have := hgap k (by simp; omega)
  rw [push_lt x hk, push_lt y (by omega)] at this
  exact this

theorem gaps_step {Q : Nat → Prop} {a b : Array Int} {n0 : Nat}
    (h : ∀ p < n0, (∀ k < a.size, (p : Int) < a[k]! ∨ b[k]! ≤ p) → Q p) (hq : Q n0) :
    ∀ p < n0 + 1, (∀ k < a.size, (p : Int) < a[k]! ∨ b[k]! ≤ p) → Q p := by
  intro p hp hgap
  rcases Nat.lt_or_ge p n0 with h1 | h1
  · exact h p h1 hgap
  · obtain rfl : p = n0 := by omega
    exact hq

theorem exists_push {a b : Array Int} {x y : Int} {R : Int → Int → Prop} (hab : a.size = b.size)
    (h : ∃ j < a.size, R a[j]! b[j]!) : ∃ j < (a.push x).size, R (a.push x)[j]! (b.push y)[j]! := by
  obtain ⟨j, hj, hr⟩ := h
  exact ⟨j, by simp; omega, by rw [push_lt x hj, push_lt y (by omega)]; exact hr⟩

theorem exists_push1 {a : Array Int} {x : Int} {R : Int → Prop}
    (h : ∃ j < a.size, R a[j]!) : ∃ j < (a.push x).size, R (a.push x)[j]! := by
  obtain ⟨j, hj, hr⟩ := h
  exact ⟨j, by simp; omega, by rw [push_lt x hj]; exact hr⟩

theorem exists_new {a b : Array Int} {x y : Int} {R : Int → Int → Prop} (hab : a.size = b.size)
    (h : R x y) : ∃ j < (a.push x).size, R (a.push x)[j]! (b.push y)[j]! :=
  ⟨a.size, by simp, by rw [push_at x rfl, push_at y (by omega)]; exact h⟩

theorem exists_new1 {a : Array Int} {x : Int} {R : Int → Prop} (h : R x) :
    ∃ j < (a.push x).size, R (a.push x)[j]! :=
  ⟨a.size, by simp, by rw [push_at x rfl]; exact h⟩

end MaskSpansProof
namespace MaskSpansProof

theorem unitIs_nat {u : Array String} {a : Nat} {x : String} :
    Pure.unitIs u (↑a) x = true ↔ a < u.size ∧ u[a]! = x := by
  simp [Pure.unitIs]

theorem specLine_facts {u : Array String} {a : Nat} {l : String} (h : Pure.specLineAt u (↑a) l = true) :
    a + 3 ≤ u.size ∧ l = "typescript" ∧ u[a]! = "/" := by
  simp only [Pure.specLineAt, Pure.pairAt, Pure.unitIs, decide_eq_true_eq] at h
  obtain ⟨hl, ⟨⟨_, h1, h2⟩, _, h3, _⟩, _, h4, _⟩ := h
  refine ⟨by omega, hl, by simpa using h2⟩

theorem lineComment_facts {u : Array String} {a : Nat} {l : String} (h : Pure.lineCommentAt u (↑a) l = true) :
    a < u.size ∧ (u[a]! = "-" ∨ u[a]! = "\\" ∨ u[a]! = "#" ∨ u[a]! = "/") ∧ (l = "csharp" → u[a]! = "/") := by
  simp only [Pure.lineCommentAt, Pure.pairAt, Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
  rcases h with ⟨hl, ⟨_, h1, h2⟩, _⟩ | ⟨hl, ⟨_, h1, h2⟩, _⟩ | ⟨hl, _, h1, h2⟩ | ⟨_, _, _, ⟨_, h1, h2⟩, _⟩
  · exact ⟨by omega, by simp [h2], by intro hc; subst hl; simp at hc⟩
  · exact ⟨by omega, by simp [h2], by intro hc; subst hl; simp at hc⟩
  · exact ⟨by omega, by simp [h2], by intro hc; subst hl; simp at hc⟩
  · exact ⟨by omega, by simp [h2], fun _ => h2⟩

theorem blockOpen_facts {u : Array String} {a : Nat} {l : String} (h : Pure.blockOpenAt u (↑a) l = true) :
    a + 2 ≤ u.size ∧ (l = "csharp" → u[a]! = "/") := by
  simp only [Pure.blockOpenAt, Pure.cLike, Pure.pairAt, Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
  rcases h with ⟨hl, ⟨_, h1, h2⟩, _, h3, _⟩ | ⟨hl, ⟨_, h1, h2⟩, _, h3, _⟩ | ⟨hl, ⟨_, h1, h2⟩, _, h3, _⟩
  · exact ⟨by omega, by intro hc; subst hl; simp at hc⟩
  · exact ⟨by omega, by intro hc; subst hc; simp at hl⟩
  · exact ⟨by omega, fun _ => h2⟩

theorem triple_facts {u : Array String} {a : Nat} {l : String} (h : Pure.tripleAt u (↑a) l = true) :
    a + 3 ≤ u.size ∧ l = "python" := by
  simp only [Pure.tripleAt, Pure.pairAt, Pure.unitIs, decide_eq_true_eq] at h
  obtain ⟨hl, h⟩ := h
  refine ⟨?_, hl⟩
  rcases h with ⟨_, _, h3, _⟩ | ⟨_, _, h3, _⟩ <;> omega

theorem quote_facts {u : Array String} {a : Nat} {l : String} (h : Pure.quoteAt u (↑a) l = true) :
    a < u.size ∧ ¬u[a]! = "\n" := by
  simp only [Pure.quoteAt, Pure.cLike, Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
  rcases h with ⟨_, h1, h2⟩ | ⟨_, _, h1, h2⟩ | ⟨⟨_, h1, h2⟩, _⟩ <;> exact ⟨by omega, by simp [h2]⟩

theorem opensAt_iff {u : Array String} {a : Int} {l : String} :
    Pure.opensAt u a l = true ↔ (Pure.specLineAt u a l = true ∨ Pure.lineCommentAt u a l = true ∨
      Pure.blockOpenAt u a l = true ∨ Pure.tripleAt u a l = true ∨ Pure.quoteAt u a l = true) := by
  simp [Pure.opensAt]

/-- The unit that ends a C# spec string, a quote or a line break, opens no comment, no `//@` and no triple. -/
theorem closer_facts {u : Array String} {a : Nat} {l : String} (hl : l = "csharp") (hu : u[a]! = "\"" ∨ u[a]! = "\n") :
    ¬Pure.specLineAt u (↑a) l = true ∧ ¬Pure.lineCommentAt u (↑a) l = true ∧ ¬Pure.blockOpenAt u (↑a) l = true ∧
      ¬Pure.tripleAt u (↑a) l = true := by
  refine ⟨fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_⟩
  · have := (specLine_facts h).2.1; subst hl; simp at this
  · have := (lineComment_facts h).2.2 hl; rcases hu with hu | hu <;> rw [hu] at this <;> simp at this
  · have := (blockOpen_facts h).2 hl; rcases hu with hu | hu <;> rw [hu] at this <;> simp at this
  · have := (triple_facts h).2; subst hl; simp at this

end MaskSpansProof

namespace MaskSpansProof

theorem end_gt {u : Array String} {a e : Nat} (ha : a < u.size) (hne : ¬u[a]! = "\n") (h1 : a ≤ e)
    (h3 : e < u.size → u[e]! = "\n") : a < e := by
  rcases Nat.lt_or_ge a e with h | h
  · exact h
  · obtain rfl : e = a := by omega
    exact absurd (h3 ha) hne

theorem not_opens {u : Array String} {a : Int} {l : String} (h1 : ¬Pure.specLineAt u a l = true)
    (h2 : ¬Pure.lineCommentAt u a l = true) (h3 : ¬Pure.blockOpenAt u a l = true) (h4 : ¬Pure.tripleAt u a l = true)
    (h5 : ¬Pure.quoteAt u a l = true) : ¬Pure.opensAt u a l = true := by
  rw [opensAt_iff]; rintro (h | h | h | h | h) <;> contradiction

end MaskSpansProof

namespace MaskSpansProof

/-- `kse_push`, where carrying an old span over may use that span's index. -/
theorem kse_push' {P Q : Nat → Nat → Prop} {a b : Array Int} {x y : Int} (hab : a.size = b.size)
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e)
    (hpq : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e → Q s e)
    (hn : ∀ s e : Nat, (s : Int) = x → (e : Int) = y → Q s e) :
    ∀ k s e : Nat, k < (a.push x).size → (s : Int) = (a.push x)[k]! → (e : Int) = (b.push y)[k]! → Q s e := by
  intro k s e hk hs he
  rw [Array.size_push] at hk
  rcases Nat.lt_or_ge k a.size with h1 | h1
  · rw [push_lt x h1] at hs
    rw [push_lt y (by omega)] at he
    exact hpq k s e h1 hs he (h k s e h1 hs he)
  · rw [push_at x (by omega)] at hs
    rw [push_at y (by omega)] at he
    exact hn s e hs he

theorem kse_mono' {P Q : Nat → Nat → Prop} {a b : Array Int}
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e)
    (hpq : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e → Q s e) :
    ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → Q s e :=
  fun k s e hk hs he => hpq k s e hk hs he (h k s e hk hs he)

theorem closer_push {a b : Array Int} {x y c : Int} {u : Array String} {l : String} (hab : a.size = b.size)
    (h : ∃ j < a.size, a[j]! < c ∧ b[j]! = c + 1 ∧ ¬Pure.specLineAt u a[j]! l = true) :
    ∃ j < (a.push x).size, (a.push x)[j]! < c ∧ (b.push y)[j]! = c + 1 ∧ ¬Pure.specLineAt u (a.push x)[j]! l = true := by
  obtain ⟨j, hj, h1⟩ := h
  exact ⟨j, by simp; omega, by rw [push_lt x hj, push_lt y (by omega)]; exact h1⟩

/-- A closer found among the spans with one pushed was already there, when the pushed span starts after it. -/
theorem closer_pull {a b : Array Int} {x y c : Int} {u : Array String} {l : String} (hab : a.size = b.size) (hc : c ≤ x)
    (h : ∃ j < (a.push x).size, (a.push x)[j]! < c ∧ (b.push y)[j]! = c + 1 ∧ ¬Pure.specLineAt u (a.push x)[j]! l = true) :
    ∃ j < a.size, a[j]! < c ∧ b[j]! = c + 1 ∧ ¬Pure.specLineAt u a[j]! l = true := by
  obtain ⟨j, hj, h1, h2, h3⟩ := h
  rw [Array.size_push] at hj
  rcases Nat.lt_or_ge j a.size with h4 | h4
  · rw [push_lt x h4] at h1 h3
    rw [push_lt y (by omega)] at h2
    exact ⟨j, h4, h1, h2, h3⟩
  · rw [push_at x (by omega)] at h1
    omega

theorem mem_push {a : Array Int} {x c : Int} (h : ∃ j < a.size, a[j]! = c) : ∃ j < (a.push x).size, (a.push x)[j]! = c := by
  obtain ⟨j, hj, h1⟩ := h
  exact ⟨j, by simp; omega, by rw [push_lt x hj]; exact h1⟩

theorem mem_new {a : Array Int} {x c : Int} (h : x = c) : ∃ j < (a.push x).size, (a.push x)[j]! = c :=
  ⟨a.size, by simp, by rw [push_at x rfl]; exact h⟩

/-- The spans' starts, each below `n0`, from the per-span bound. -/
theorem starts_below {P : Nat → Nat → Prop} {a b : Array Int} {n0 : Nat} (h0 : ∀ k < a.size, 0 ≤ a[k]! ∧ a[k]! < b[k]!)
    (h : ∀ k s e : Nat, k < a.size → (s : Int) = a[k]! → (e : Int) = b[k]! → P s e) (hP : ∀ s e, P s e → s < n0) :
    ∀ k < a.size, a[k]! < n0 := by
  intro k hk
  have := hP _ _ (kse_at h0 h k hk)
  have := h0 k hk
  omega

/-- The quote or line break at a spec string's recorded end closes that string. -/
theorem closer_of {S SE : Array Int} {u : Array String} {l : String} {n0 : Nat} (hl : l = "csharp")
    (hbelow : ∀ k < S.size, S[k]! < n0) (h : ∃ j < S.size, SE[j]! = (n0 : Int) + 1) :
    ∃ j < S.size, S[j]! < n0 ∧ SE[j]! = (n0 : Int) + 1 ∧ ¬Pure.specLineAt u S[j]! l = true := by
  obtain ⟨j, hj, h1⟩ := h
  refine ⟨j, hj, hbelow j hj, h1, fun hs => ?_⟩
  simp only [Pure.specLineAt, decide_eq_true_eq] at hs
  rw [hl] at hs
  exact absurd hs.1 (by decide)

/-- Where a closed spec string's terminator lies at or past `n0`, the scanner has recorded it. -/
theorem closer_is_sse {S SE : Array Int} {u : Array String} {l : String} {n0 : Nat} {sse : Int}
    (h16 : ∀ k < S.size, 0 ≤ S[k]! ∧ S[k]! < SE[k]!)
    (h24 : ∀ k s e : Nat, k < S.size → (s : Int) = S[k]! → (e : Int) = SE[k]! →
      ¬Pure.specLineAt u (↑s) l = true → n0 < e → e < u.size → sse = ↑e - 1)
    (hc : ∃ j < S.size, S[j]! < n0 ∧ SE[j]! = (n0 : Int) + 1 ∧ ¬Pure.specLineAt u S[j]! l = true)
    (hlt : n0 + 1 < u.size) : sse = n0 := by
  obtain ⟨j, hj, h1, h2, h3⟩ := hc
  have := h16 j hj
  have h := h24 j S[j]!.toNat (n0 + 1) hj (by omega) (by omega) (by rwa [Int.toNat_of_nonneg (by omega)]) (by omega) hlt
  omega

theorem spaceAt_not_bs {u : Array String} {a : Int} (h : Pure.spaceAt u a = true) (hb : u[a.toNat]! = "\\") : False := by
  simp [Pure.spaceAt, Pure.unitIs, hb] at h

/-- A spec attribute's quote follows white space or a `(`, never a backslash. -/
theorem attr_prev {u : Array String} {a : Nat} (h : Pure.specAttributeBefore u a = true) : 1 ≤ a ∧ ¬u[a - 1]! = "\\" := by
  have key : ∀ low e : Nat, Pure.attributeOpenBefore u low e = true → 1 ≤ e ∧ ¬u[e - 1]! = "\\" := by
    intro low e he
    have hb2 : ∀ hb : u[e - 1]! = "\\", u[((↑e : Int) - 1).toNat]! = "\\" := fun hb => by
      rw [show ((↑e : Int) - 1).toNat = e - 1 by omega]; exact hb
    unfold Pure.attributeOpenBefore at he
    by_cases h1 : e > low
    · refine ⟨by omega, fun hb => ?_⟩
      by_cases h2 : Pure.spaceAt u ((↑e : Int) - 1) = true
      · exact spaceAt_not_bs h2 (hb2 hb)
      · simp only [h1, h2] at he
        simp [Pure.unitIs] at he
        rw [hb] at he
        exact absurd he.1.2.2 (by decide)
    · simp [h1] at he
  unfold Pure.specAttributeBefore at h
  split_ifs at h
  · exact key _ _ h
  · exact key _ _ h

end MaskSpansProof

namespace MaskSpansProof

/-- No spec attribute's quote lies inside a spec string short of its terminator: that quote would stop the string. -/
theorem no_attr_inside {u : Array String} {s e n0 : Nat} (hs : s < n0) (he : n0 + 1 < e)
    (h21 : ∀ q : Nat, s < q → q + 1 < e → (Pure.backslashesBefore u (s + 1) q).tmod 2 = 0 → ¬Pure.stopsAt u s q = true)
    (hus : u[s]! = "\"") (hun : u[n0]! = "\"") (hn0 : n0 < u.size) (hattr : Pure.specAttributeBefore u n0 = true) :
    False := by
  obtain ⟨h1, h2⟩ := attr_prev hattr
  have hbb : Pure.backslashesBefore u (s + 1) n0 = 0 := by
    rw [show n0 = (n0 - 1) + 1 by omega]
    exact MaskRulesProof.bb_succ_nbs _ _ _ h2
  apply h21 n0 hs he (by rw [hbb]; rfl)
  rw [MaskRulesProof.stopsAt_iff _ _ _ (by omega) hn0]
  left
  rw [hun, hus]

end MaskSpansProof

open MaskSpansProof


namespace MaskSpansProof

theorem cover_step {H HE : Array Int} {x y c : Int} (hab : H.size = HE.size)
    (h : ∃ j < H.size, H[j]! ≤ c ∧ c < HE[j]!) : ∃ j < (H.push x).size, (H.push x)[j]! ≤ c ∧ c < (HE.push y)[j]! := by
  obtain ⟨j, hj, h1⟩ := h
  exact ⟨j, by simp; omega, by rw [push_lt x hj, push_lt y (by omega)]; exact h1⟩

theorem cover_new {H HE : Array Int} {x y c : Int} (hab : H.size = HE.size) (h1 : x ≤ c) (h2 : c < y) :
    ∃ j < (H.push x).size, (H.push x)[j]! ≤ c ∧ c < (HE.push y)[j]! :=
  ⟨H.size, by simp, by rw [push_at x rfl, push_at y (by omega)]; exact ⟨h1, h2⟩⟩

end MaskSpansProof

prove_correct readToken by
  velvet_vcgen [readToken] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct withBrackets by
  velvet_vcgen [withBrackets] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct wordBeforeEnd by
  velvet_vcgen [wordBeforeEnd] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readWord by
  velvet_vcgen [readWord] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct endsOperand by
  velvet_vcgen [endsOperand] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readParen by
  velvet_vcgen [readParen] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readBrace by
  velvet_vcgen [readBrace] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readConditional by
  velvet_vcgen [readConditional] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readCode by
  velvet_vcgen [readCode] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct withTemplates by
  velvet_vcgen [withTemplates] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readTemplateBrace by
  velvet_vcgen [readTemplateBrace] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readCodeUnit by
  velvet_vcgen [readCodeUnit] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

prove_correct readTemplate by
  velvet_vcgen [readTemplate] with expose_names
  all_goals try (first | assumption | omega | (simp; done))

namespace MaskSpansProof

theorem tr_ge (u : Array String) : ∀ (k scan : Nat), u.size + 2 - scan ≤ k → scan ≤ Pure.templateRule u scan := by
  intro k
  induction k with
  | zero =>
    intro scan h
    rw [Pure.templateRule]; simp [show u.size ≤ scan by omega]
  | succ k ih =>
    intro scan h
    rw [Pure.templateRule]
    split_ifs
    · exact le_refl _
    · have := ih (scan + 2) (by omega); omega
    · exact le_refl _
    · have := ih (scan + 1) (by omega); omega

theorem tstop_cases (u : Array String) (r : Nat) :
    (u.size ≤ r ∧ (Pure.templateStop u r : Nat) = u.size) ∨
    (r + 1 < u.size ∧ (Pure.templateStop u r : Nat) = r + 2) ∨
    (r < u.size ∧ (Pure.templateStop u r : Nat) = r + 1) := by
  unfold Pure.templateStop
  split_ifs with h1 h2
  · exact Or.inl ⟨h1, rfl⟩
  · simp [Pure.pairAt, Pure.unitIs] at h2
    exact Or.inr (Or.inl ⟨by omega, rfl⟩)
  · exact Or.inr (Or.inr ⟨by omega, rfl⟩)

theorem tstop_gt (u : Array String) (a : Nat) (ha : a < u.size) :
    ∃ t : Nat, Pure.templateStop u (Pure.templateRule u (a + 1)) = t ∧ a < t ∧ t ≤ u.size := by
  have hge := tr_ge u (u.size + 2) (a + 1) (by omega)
  refine ⟨_, rfl, ?_⟩
  rcases tstop_cases u (Pure.templateRule u (a + 1)) with ⟨h1, h2⟩ | ⟨h1, h2⟩ | ⟨h1, h2⟩ <;> rw [h2] <;> constructor <;> omega

theorem template_facts {u : Array String} {a : Nat} {l : String} {t : Array Int}
    (h : Pure.templateAt u (↑a) l t = true) :
    Pure.regexLanguage l = true ∧ a < u.size ∧ (u[a]! = "`" ∨ u[a]! = "}") := by
  simp only [Pure.templateAt, Pure.unitIs, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
  obtain ⟨hr, h | ⟨h, _⟩⟩ := h
  · exact ⟨hr, by omega, Or.inl h.2.2⟩
  · exact ⟨hr, by omega, Or.inr h.2.2⟩

theorem regex_not_csharp {l : String} (h : Pure.regexLanguage l = true) : l ≠ "csharp" := by
  intro hc; subst hc; simp [Pure.regexLanguage] at h

/-- A template's start opens a string, a backtick's, or is the `}` that ends a `${…}`. -/
theorem template_start {u : Array String} {a : Nat} {l : String} {t : Array Int}
    (h : Pure.templateAt u (↑a) l t = true) :
    Pure.opensAt u (↑a) l = true ∨ Pure.unitIs u (↑a) "}" = true := by
  obtain ⟨hr, ha, hu⟩ := template_facts h
  rcases hu with hu | hu
  · left
    have hcl : l = "typescript" ∨ l = "javascript" := by simpa [Pure.regexLanguage] using hr
    have hq : Pure.quoteAt u (↑a) l = true := by
      simp only [Pure.quoteAt, Pure.cLike, Pure.unitIs, Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq, Int.toNat_natCast]
      exact Or.inr (Or.inl ⟨by rcases hcl with hcl | hcl <;> simp [hcl], by omega, by omega, hu⟩)
    simp [Pure.opensAt, hq]
  · right; simp [Pure.unitIs]; exact ⟨ha, hu⟩

/-- A template's start is quoteAt only as a TypeScript or JavaScript backtick. -/
theorem template_quote {u : Array String} {a : Nat} {l : String} {t : Array Int}
    (h : Pure.templateAt u (↑a) l t = true) (hq : Pure.quoteAt u (↑a) l = true) :
    Pure.regexLanguage l = true ∧ Pure.unitIs u (↑a) "`" = true := by
  obtain ⟨hr, ha, hu⟩ := template_facts h
  refine ⟨hr, ?_⟩
  rcases hu with hu | hu
  · simp [Pure.unitIs]; exact ⟨ha, hu⟩
  · exfalso
    simp only [Pure.quoteAt, Pure.cLike, Pure.unitIs, Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq, Int.toNat_natCast] at hq
    rw [hu] at hq
    simp at hq

theorem stringAt_quote {u : Array String} {a : Int} {l : String} (h : Pure.stringAt u a l = true) :
    Pure.quoteAt u a l = true := by
  simp only [Pure.stringAt, Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1

theorem not_quote_of {u : Array String} {a : Nat} {l : String} {t : Array Int} (h : ¬Pure.stringAt u (↑a) l = true)
    (ht : ¬Pure.templateAt u (↑a) l t = true) : ¬Pure.quoteAt u (↑a) l = true := by
  intro hq
  apply h
  simp only [Pure.stringAt, Bool.and_eq_true, decide_eq_true_eq]
  refine ⟨hq, fun ⟨hr, hb⟩ => ht ?_⟩
  simp only [Pure.templateAt, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq]
  exact ⟨hr, Or.inl hb⟩

theorem slash_of {u : Array String} {a : Int} {b : Bool} (h : (Pure.unitIs u a "/" && b) = true) :
    Pure.unitIs u a "/" = true := by
  revert h; cases Pure.unitIs u a "/" <;> simp

theorem slash_not_quote {u : Array String} {a : Int} {l : String} (h : Pure.unitIs u a "/" = true) :
    ¬Pure.quoteAt u a l = true := by
  intro hq
  simp only [Pure.quoteAt, Pure.cLike, Pure.unitIs, Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq] at hq h
  obtain ⟨_, _, h⟩ := h
  rcases hq with ⟨_, _, hq⟩ | ⟨_, _, _, hq⟩ | ⟨⟨_, _, hq⟩, _⟩ <;> rw [h] at hq <;> simp at hq

theorem slash_not_template {u : Array String} {a : Nat} {l : String} {t : Array Int} (h : Pure.unitIs u (↑a) "/" = true) :
    ¬Pure.templateAt u (↑a) l t = true := by
  intro ht
  obtain ⟨_, _, hu⟩ := template_facts ht
  simp only [Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
  rcases hu with hu | hu <;> rw [hu] at h <;> simp at h

/-- A backtick or a `}` opens no `//@`, comment, triple or regex, and in TypeScript or JavaScript no one-line string. -/
theorem tick_brace_not {u : Array String} {a : Nat} {l : String}
    (ht : Pure.unitIs u (↑a) "`" = true ∨ Pure.unitIs u (↑a) "}" = true) (hr : Pure.regexLanguage l = true) :
    ¬Pure.specLineAt u (↑a) l = true ∧ ¬Pure.lineCommentAt u (↑a) l = true ∧ ¬Pure.blockOpenAt u (↑a) l = true ∧
      ¬Pure.tripleAt u (↑a) l = true ∧ ¬Pure.stringAt u (↑a) l = true ∧ ¬Pure.unitIs u (↑a) "/" = true := by
  have ha : a < u.size := by rcases ht with h | h <;> simp [Pure.unitIs] at h <;> omega
  have hc : u[a]! = "`" ∨ u[a]! = "}" := by
    rcases ht with h | h <;> simp only [Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
    · exact Or.inl h.2.2
    · exact Or.inr h.2.2
  refine ⟨fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_⟩
  · simp only [Pure.specLineAt, Pure.pairAt, Pure.unitIs, Bool.and_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp at h
  · simp only [Pure.lineCommentAt, Pure.pairAt, Pure.unitIs, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp at h
  · simp only [Pure.blockOpenAt, Pure.cLike, Pure.pairAt, Pure.unitIs, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp at h
  · simp only [Pure.tripleAt, Pure.pairAt, Pure.unitIs, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp at h
  · simp only [Pure.stringAt, Pure.quoteAt, Pure.cLike, Pure.unitIs, Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp_all
  · simp only [Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at h
    rcases hc with hc | hc <;> rw [hc] at h <;> simp at h

theorem template_not_closer {u : Array String} {a : Nat} {l : String} {t : Array Int}
    (h : Pure.templateAt u (↑a) l t = true) : ¬(Pure.unitIs u (↑a) "\"" = true ∨ Pure.unitIs u (↑a) "\n" = true) := by
  obtain ⟨_, _, hu⟩ := template_facts h
  rintro (hc | hc) <;> simp only [Pure.unitIs, decide_eq_true_eq, Int.toNat_natCast] at hc <;>
    rcases hu with hu | hu <;> rw [hu] at hc <;> simp at hc

end MaskSpansProof

set_option hygiene false in
/-- Where the span just pushed ends, past its start: each branch's own reason. -/
macro "new_end_gt" : tactic => `(tactic| first
  | omega
  | (have := lineComment_facts if_cond_2
     exact_mod_cast end_gt this.1 (by rcases this.2.1 with h | h | h | h <;> rw [h] <;> decide) ensures_1_2 ensures_3))

set_option hygiene false in
/-- Takes the pushed span's ends and names its start by the loop's offset, which it replaces. -/
macro "new_intro" : tactic => `(tactic| (
  have hs' : s = «at» := by exact_mod_cast hs
  subst hs'))

set_option hygiene false in
/-- In the branch that hides a spec string's terminator: C#, and a quote or a line break at `s`. -/
macro "b1_facts" : tactic => `(tactic| (
  obtain ⟨hl, hu0⟩ := invariant_22 (Int.natCast_nonneg _)
  have hu : units[s]! = "\"" ∨ units[s]! = "\n" := by
    rcases hu0 (by exact_mod_cast h_loop) with h | h
    · exact Or.inl (unitIs_nat.1 h).2
    · exact Or.inr (unitIs_nat.1 h).2
  have hcf := closer_facts hl hu
  have hclo := closer_of (u := units) hl (starts_below invariant_16 invariant_17 (fun _ _ h => h.2.1))
    (invariant_23 (Int.natCast_nonneg _) (by exact_mod_cast h_loop))
  have hunit : Pure.unitIs units (↑s) "\"" = true ∨ Pure.unitIs units (↑s) "\n" = true := by
    rcases hu with h | h
    · exact Or.inl (unitIs_nat.2 ⟨h_loop, h⟩)
    · exact Or.inr (unitIs_nat.2 ⟨h_loop, h⟩)))

set_option maxHeartbeats 0 in
prove_correct maskSpans by
  velvet_vcgen [maskSpans] with expose_names
  all_goals subst_vars
  all_goals try simp only [nc] at *
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_6
  -- No template starts at a `/`, so the template branch's path through a `/` that opens no regex is unreachable.
  all_goals try (exact absurd if_cond_9 (slash_not_template (slash_of if_cond_7)))
  -- A string the one-line rule reads is a quote; where no branch read one, and at a `/`, none is.
  all_goals try (have hstr := if_cond_5; replace if_cond_5 := stringAt_quote if_cond_5)
  all_goals try (replace if_cond_5 := not_quote_of if_cond_5 if_cond_9)
  all_goals try (replace if_cond_5 := slash_not_quote (l := language) (slash_of if_cond_7))
  -- A template's text ends past its start and at most at the end.
  all_goals try (
    have htemp : Pure.templateAt units (↑«at») language reader.templates = true := if_cond_9
    obtain ⟨tstop, hts, htg1, htg2⟩ := tstop_gt units «at» h_loop
    rw [← hts] at htg1 htg2)
  all_goals try (
    have hstop : (a_5 < units.size ∧ (if a_5 < units.size then a_5 + 1 else units.size) = a_5 + 1) ∨
        (¬a_5 < units.size ∧ (if a_5 < units.size then a_5 + 1 else units.size) = units.size) := by
      by_cases h : a_5 < units.size <;> simp [h]
    generalize (if a_5 < units.size then a_5 + 1 else units.size) = stop at *)
  all_goals try (first | assumption | omega | (simp; done))
  repeat (case invariant_1 => first | exact (specLine_facts if_cond_1).1 | omega)
  repeat (case invariant_2 => simp only [Array.size_push, invariant_2])
  repeat (case invariant_3 => simp only [Array.size_push, invariant_3])
  repeat (case invariant_4 =>
    refine bounds_push invariant_2 invariant_4 ?_ ?_
    · exact Int.natCast_nonneg _
    · new_end_gt)
  repeat (case invariant_5 =>
    first
      | (refine kse_push invariant_2 invariant_5 (fun s e h => ⟨h.1, ?_⟩) (fun s e hs he => ?_)
         · omega
         · have : ((«at» : Nat) : Int) < ↑e := by rw [he]; new_end_gt
           omega)
      | (refine kse_mono invariant_5 (fun s e h => ⟨h.1, ?_⟩); omega))
  repeat (case invariant_26 =>
    first
      | exact ends_push invariant_2 invariant_26 (by omega) (by omega)
      | (exact ends_mono invariant_26 (by omega)))
  repeat (case invariant_6 =>
    refine sorted_push invariant_2 invariant_6 (fun k hk => ?_)
    have h1 := kse_at invariant_4 invariant_5 k hk
    have h2 := invariant_4 k hk
    omega)
  repeat (case invariant_7 =>
    first
      | (refine gaps_push invariant_2 invariant_7 rfl ?_; omega)
      | exact gaps_step invariant_7 (not_opens if_cond_1 if_cond_2 if_cond_3 if_cond_4 if_cond_5))
  repeat (case invariant_8 =>
    refine kse_push' invariant_2 invariant_8 (fun k s e hk hs he h => ?_) (fun s e hs he => ?_)
    · first
        | exact h
        | (rcases h with h | ⟨hl, hc, hu⟩ | hr
           · exact Or.inl h
           · exact Or.inr (Or.inl ⟨hl, closer_push invariant_3 hc, hu⟩)
           · exact Or.inr (Or.inr hr))
    · new_intro
      first
        | (left; rw [opensAt_iff]
           first
             | exact Or.inl if_cond_1
             | exact Or.inr (Or.inl if_cond_2)
             | exact Or.inr (Or.inr (Or.inl if_cond_3))
             | exact Or.inr (Or.inr (Or.inr (Or.inl if_cond_4)))
             | exact Or.inr (Or.inr (Or.inr (Or.inr if_cond_5))))
        | (b1_facts; exact Or.inr (Or.inl ⟨hl, hclo, hunit⟩))
        | (obtain ⟨hq, _⟩ := if_cond_6
           have hr : Pure.unitIs units (↑s) "/" = true := by
             revert if_cond_7; cases Pure.unitIs units (↑s) "/" <;> simp
           exact Or.inr (Or.inr ⟨hq, Or.inl hr⟩))
        | (rcases template_start htemp with h | h
           · exact Or.inl h
           · exact Or.inr (Or.inr ⟨(template_facts htemp).1, Or.inr h⟩)))
  repeat (case invariant_9 =>
    refine kse_push' invariant_2 invariant_9 (fun k s e hk hs he h => ?_) (fun s e hs he => ?_)
    · first
        | exact h
        | (intro hc hu
           have := invariant_5 k s e hk hs he
           exact h (closer_pull invariant_3 (by omega) hc) hu)
    · new_intro
      intro hc hu
      first
        | omega
        | exact absurd hu (template_not_closer htemp)
        | (have hgt : ((s : Nat) : Int) < ↑e := by rw [he]; new_end_gt
           by_contra hne
           have hle : e ≤ units.size := by first | omega | (have := (specLine_facts if_cond_1).1; omega)
           first
             | exact if_cond (closer_is_sse invariant_16 invariant_24 hc (by omega)).symm
             | exact if_cond (closer_is_sse invariant_16 invariant_24 (closer_pull invariant_3 (le_refl _) hc) (by omega)).symm))
  repeat (case invariant_10 =>
    refine kse_push' invariant_2 invariant_10 (fun k s e hk hs he h => ?_) (fun s e hs he => ?_)
    · first | exact h | (intro hsl; obtain ⟨h1, h2⟩ := h hsl; exact ⟨h1, mem_push h2⟩)
    · new_intro
      intro hsl
      first
        | exact ⟨by omega, mem_new rfl⟩
        | exact absurd hsl if_cond_1
        | (b1_facts; exact absurd hsl hcf.1))
  repeat (case invariant_11 =>
    refine kse_push' invariant_2 invariant_11 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro h1 h2
    first
      | (have he' : e = a_2 := by exact_mod_cast he
         subst he'
         refine ⟨?_, ensures_4⟩
         by_cases hlt : e < units.size
         · exact Or.inr (ensures_3 hlt)
         · exact Or.inl (by omega))
      | exact absurd if_cond_1 h1
      | exact absurd h2 if_cond_2
      | (b1_facts; exact absurd h2 hcf.2.1))
  repeat (case invariant_12 =>
    refine kse_push' invariant_2 invariant_12 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro h1 h2 h3
    first
      | (have he' : e = a_3 := by exact_mod_cast he
         subst he'
         exact ⟨ensures_1_3, ensures_2, ensures_4, ensures_5⟩)
      | exact absurd if_cond_1 h1
      | exact absurd if_cond_2 h2
      | exact absurd h3 if_cond_3
      | (b1_facts; exact absurd h3 hcf.2.2.1))
  repeat (case invariant_13 =>
    refine kse_push' invariant_2 invariant_13 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro h1 h2 h3 h4
    first
      | (have he' : e = a_4 := by exact_mod_cast he
         subst he'
         exact ⟨ensures_1_4, ensures_3, ensures_4⟩)
      | exact absurd if_cond_1 h1
      | exact absurd if_cond_2 h2
      | exact absurd if_cond_3 h3
      | exact absurd h4 if_cond_4
      | (b1_facts; exact absurd h4 hcf.2.2.2))
  repeat (case invariant_14 =>
    refine kse_push' invariant_2 invariant_14 (fun k s e hk hs he h => ?_) (fun s e hs he => ?_)
    · first
        | exact h
        | (intro h1 h2 h3 h4 h5 h6 h7 h8 h9
           obtain ⟨a, b⟩ := h h1 h2 h3 h4 h5 (fun ⟨hc, hu⟩ => h6 ⟨closer_push invariant_3 hc, hu⟩) h7 h8 h9
           exact ⟨a, mem_push b⟩)
    · new_intro
      intro h1 h2 h3 h4 h5 h6 h7 h8 h9
      first
        | exact ⟨by omega, mem_new rfl⟩
        | exact absurd if_cond_1 h1
        | exact absurd if_cond_2 h2
        | exact absurd if_cond_3 h3
        | exact absurd if_cond_4 h4
        | (b1_facts; exact absurd ⟨hclo, hunit⟩ h6)
        | exact absurd h5 if_cond_5
        | exact absurd h9 if_cond_7
        | exact (if_cond_6 ⟨h8, h7⟩).elim
        | exact absurd h7 (regex_not_csharp (template_facts htemp).1))
  repeat (case invariant_15 =>
    refine kse_push' invariant_2 invariant_15 (fun k s e hk hs he h => ?_) (fun s e hs he => ?_)
    · first
        | exact h
        | (intro h1 h2 h3 h4 h5 ht h6 h7
           exact h h1 h2 h3 h4 h5 ht (fun ⟨hc, hu⟩ => h6 ⟨closer_push invariant_3 hc, hu⟩) h7)
    · new_intro
      intro h1 h2 h3 h4 h5 ht h6 h7
      first
        | exact absurd (template_quote htemp h5) ht
        | (have he' : e = stop := by exact_mod_cast he
           subst he'
           refine ⟨fun q hq1 hq2 hq3 => ensures_4 q hq1 (by omega) hq3, fun hlt => ?_⟩
           have ha : a_5 < units.size := by omega
           obtain ⟨h1', h2'⟩ := ensures_3 ha
           refine ⟨by omega, ?_, ?_⟩
           · rw [show e - 1 = a_5 by omega]; exact h1'
           · rw [show e - 1 = a_5 by omega]; exact h2')
        | exact absurd if_cond_1 h1
        | exact absurd if_cond_2 h2
        | exact absurd if_cond_3 h3
        | exact absurd if_cond_4 h4
        | (b1_facts; exact absurd ⟨hclo, hunit⟩ h6)
        | exact absurd h5 if_cond_5
        | exact (h7 ⟨if_cond_6.2, if_cond_6.1, if_cond_7⟩).elim)
  repeat (case invariant_16 =>
    refine bounds_push invariant_3 invariant_16 (Int.natCast_nonneg _) ?_
    first
      | omega
      | exact_mod_cast end_gt h_loop (by rw [(specLine_facts if_cond_1).2.2]; decide) ensures_1_1 ensures_3)
  repeat (case invariant_17 =>
    first
      | (refine kse_push' invariant_3 invariant_17 (fun k s e hk hs he h => ⟨h.1, by omega, mem_push h.2.2⟩) (fun s e hs he => ?_)
         new_intro
         exact ⟨by omega, by omega, mem_new rfl⟩)
      | exact kse_mono' invariant_17 (fun k s e hk hs he h => ⟨h.1, by omega, mem_push h.2.2⟩)
      | exact kse_mono' invariant_17 (fun k s e hk hs he h => ⟨h.1, by omega, h.2.2⟩))
  repeat (case invariant_18 =>
    refine kse_push' invariant_3 invariant_18 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    first
      | exact Or.inl if_cond_1
      | exact Or.inr ⟨if_cond_6.2, if_cond_6.1, if_cond_7⟩)
  repeat (case invariant_19 =>
    exact increasing_push invariant_19 (starts_below invariant_16 invariant_17 (fun _ _ h => h.2.1)))
  repeat (case invariant_20 =>
    refine kse_push' invariant_3 invariant_20 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro hsl
    first
      | (have he' : e = a_1 := by exact_mod_cast he
         subst he'
         refine ⟨?_, ensures_4⟩
         by_cases hlt : e < units.size
         · exact Or.inr (ensures_3 hlt)
         · exact Or.inl (by omega))
      | exact absurd (specLine_facts hsl).2.1 (by rw [if_cond_6.2]; decide))
  repeat (case invariant_21 =>
    refine kse_push' invariant_3 invariant_21 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro h1
    first
      | exact absurd if_cond_1 h1
      | (have he' : e = stop := by exact_mod_cast he
         subst he'
         refine ⟨fun q hq1 hq2 hq3 => ensures_4 q hq1 (by omega) hq3, fun hlt => ?_⟩
         have ha : a_5 < units.size := by omega
         obtain ⟨h1', h2'⟩ := ensures_3 ha
         refine ⟨by omega, ?_, ?_⟩
         · rw [show e - 1 = a_5 by omega]; exact h1'
         · rw [show e - 1 = a_5 by omega]; exact h2'))
  repeat (case invariant_22 =>
    intro _
    refine ⟨if_cond_6.2, fun hlt => ?_⟩
    have ha : a_5 < units.size := by exact_mod_cast hlt
    obtain ⟨hst, _⟩ := ensures_3 ha
    have hq := unitIs_nat.1 if_cond_6.1
    rw [stopsAt_iff _ _ _ hq.1 ha] at hst
    rcases hst with h | ⟨_, h⟩
    · left; exact unitIs_nat.2 ⟨ha, by rw [h, hq.2]⟩
    · right; exact unitIs_nat.2 ⟨ha, h⟩)
  repeat (case invariant_23 =>
    first
      | (intro _ hlt
         have ha : a_5 < units.size := by exact_mod_cast hlt
         exact ⟨specStarts.size, by simp, by rw [push_at _ invariant_3]; omega⟩)
      | (intro h1 h2
         obtain ⟨j, hj, hv⟩ := invariant_23 h1 h2
         exact ⟨j, by simp; omega, by rw [push_lt _ (by omega)]; exact hv⟩))
  repeat (case invariant_24 =>
    first
      | exact kse_mono' invariant_24 (fun k s e hk hs he h h1 h2 h3 => h h1 (by omega) h3)
      | (refine kse_push' invariant_3 invariant_24 (fun k s e hk hs he h h1 h2 h3 => h h1 (by omega) h3) (fun s e hs he => ?_)
         new_intro
         intro h1
         exact absurd if_cond_1 h1)
      | (refine kse_push' invariant_3 invariant_24 (fun k s e hk hs he h h1 h2 h3 => ?_) (fun s e hs he => ?_)
         · exfalso
           have h17 := invariant_17 k s e hk hs he
           have h18 := invariant_18 k s e hk hs he
           have h21 := (invariant_21 k s e hk hs he h1).1
           rcases h18 with h18 | h18
           · exact h1 h18
           have hsse := h h1 (by omega) h3
           by_cases hat : e = «at» + 1
           · exact if_cond (by omega)
           · exact no_attr_inside h17.2.1 (by omega) h21 (unitIs_nat.1 h18.2.1).2 (unitIs_nat.1 if_cond_6.1).2
               h_loop if_cond_7
         · new_intro
           intro h1 h2 h3
           omega))
  repeat (case termination =>
    have := lineComment_facts if_cond_2
    have := end_gt this.1 (by rcases this.2.1 with h | h | h | h <;> rw [h] <;> decide) ensures_1_2 ensures_3
    omega)
  repeat (case require_1 => exact (triple_facts if_cond_4).1)
  repeat (case invariant_25 =>
    first
      | (refine kse_push' invariant_3 invariant_25 (fun k s e hk hs he h h1 h2 h3 => ?_) (fun s e hs he => ?_)
         · by_cases hle : e ≤ «at»
           · exact cover_step invariant_2 (h h1 h2 hle)
           · refine cover_new invariant_2 ?_ ?_ <;> omega
         · new_intro
           intro h1 h2 h3
           first
             | exact absurd if_cond_1 h1
             | omega)
      | (refine kse_mono' invariant_25 (fun k s e hk hs he h h1 h2 h3 => ?_)
         by_cases hle : e ≤ «at»
         · first
             | exact h h1 h2 hle
             | exact cover_step invariant_2 (h h1 h2 hle)
         · first
             | (refine cover_new invariant_2 ?_ ?_ <;> omega)
             | (exfalso
                have := invariant_24 k s e hk hs he h1 (by omega) h2
                exact if_cond (by omega))))
  repeat (case require_1 =>
    have h1 := (unitIs_nat.1 if_cond_8).1
    have h2 : a_7 = a_9 := by exact_mod_cast ensures_1_7.trans ensures_1_9.symm
    omega)
  repeat (case invariant_27 =>
    refine kse_push' invariant_2 invariant_27 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro hno hr hnb
    first
      | exact absurd hr (fun _ => (template_start htemp).elim hno hnb)
      | (exfalso; apply hno; rw [opensAt_iff]
         first
           | exact Or.inl if_cond_1
           | exact Or.inr (Or.inl if_cond_2)
           | exact Or.inr (Or.inr (Or.inl if_cond_3))
           | exact Or.inr (Or.inr (Or.inr (Or.inl if_cond_4)))
           | exact Or.inr (Or.inr (Or.inr (Or.inr if_cond_5))))
      | (have he' : e = a_10 := by exact_mod_cast he
         subst he'
         have h79 : a_7 = a_9 := by exact_mod_cast ensures_1_7.trans ensures_1_9.symm
         have hr : Pure.unitIs units (↑s) "/" = true := by
           revert if_cond_7; cases Pure.unitIs units (↑s) "/" <;> simp
         rw [← ensures_1_7]
         refine ⟨hr, by omega, if_cond_8, fun p hp1 hp2 => ensures_3_2 p (by omega) hp2, ?_⟩
         rcases ensures_4 with h | h
         · exact Or.inl h
         · exact Or.inr h)
      | (b1_facts; subst hl; simp [Pure.regexLanguage] at hr))
  repeat (case invariant_28 =>
    refine kse_push' invariant_2 invariant_28 (fun k s e hk hs he h => h) (fun s e hs he => ?_)
    new_intro
    intro hr ht
    first
      | exact_mod_cast he
      | (exfalso
         have hn := tick_brace_not ht hr
         first
           | exact hn.1 if_cond_1
           | exact hn.2.1 if_cond_2
           | exact hn.2.2.1 if_cond_3
           | exact hn.2.2.2.1 if_cond_4
           | exact hn.2.2.2.2.1 hstr
           | exact hn.2.2.2.2.2 (slash_of if_cond_7))
      | (b1_facts; subst hl; simp [Pure.regexLanguage] at hr))
  case ensures_20 =>
    intro k s e hk hs he h1 h2
    exact invariant_25 k s e hk hs he h1 h2 (by omega)
  case ensures_3 =>
    intro k hk
    have h1 := invariant_4 k hk
    have h2 := kse_at invariant_4 invariant_5 k hk
    omega
  case ensures_5 =>
    intro p hp hg
    exact invariant_7 p (by omega) hg
  case ensures_6 =>
    intro k hk
    have h := kse_at invariant_4 invariant_8 k hk
    have h0 := invariant_4 k hk
    simp only [Int.toNat_of_nonneg h0.1] at h
    exact h
  case ensures_8 =>
    intro k hk hsl
    have h := kse_at invariant_4 invariant_10 k hk
    have h0 := invariant_4 k hk
    simp only [Int.toNat_of_nonneg h0.1] at h
    have := (h hsl).1
    omega
  case ensures_14 =>
    intro k hk
    have h0 := invariant_16 k hk
    obtain ⟨h1, h2, j, hj, h3⟩ := kse_at invariant_16 invariant_17 k hk
    refine ⟨h0.1, h0.2, by omega, j, hj, ?_⟩
    rw [h3, Int.toNat_of_nonneg h0.1]
  case ensures_15 =>
    intro k s hk hs
    have h0 := invariant_16 k hk
    exact invariant_18 k s (specEnds[k]!.toNat) hk hs (by omega)
  case ensures_17 =>
    intro k hk hsl
    have h := kse_at invariant_4 invariant_10 k hk
    have h0 := invariant_4 k hk
    simp only [Int.toNat_of_nonneg h0.1] at h
    exact (h hsl).2

namespace MaskSpansProof

theorem starts_mono {u : Array String} {H HE : Array Int}
    (h3 : ∀ k < H.size, 0 ≤ H[k]! ∧ H[k]! < HE[k]! ∧ HE[k]! ≤ ↑u.size)
    (h4 : ∀ k : Nat, k + 1 < H.size → HE[k]! ≤ H[k + 1]!) :
    ∀ i j : Nat, i < j → j < H.size → H[i]! < H[j]! := by
  intro i j hij hj
  induction j with
  | zero => omega
  | succ j ih =>
    have a := (h3 j (by omega)).2.1
    have b := h4 j hj
    rcases Nat.lt_or_ge i j with h | h
    · have := ih h (by omega); omega
    · obtain rfl : i = j := by omega
      omega

theorem start_has_opener {u : Array String} {l : String} {H HE S SE : Array Int}
    (h3 : ∀ k < H.size, 0 ≤ H[k]! ∧ H[k]! < HE[k]! ∧ HE[k]! ≤ ↑u.size)
    (h6 : ∀ k < H.size, Pure.opensAt u H[k]! l = true ∨ l = "csharp" ∧
      (∃ j < S.size, S[j]! < H[k]! ∧ SE[j]! = H[k]! + 1 ∧ ¬Pure.specLineAt u S[j]! l = true) ∧
        (Pure.unitIs u H[k]! "\"" = true ∨ Pure.unitIs u H[k]! "\n" = true) ∨
      Pure.regexLanguage l = true ∧ (Pure.unitIs u H[k]! "/" = true ∨ Pure.unitIs u H[k]! "}" = true))
    (h14 : ∀ k < S.size, 0 ≤ S[k]! ∧ S[k]! < SE[k]! ∧ SE[k]! ≤ ↑u.size ∧ ∃ j < H.size, H[j]! = S[k]!)
    (h15 : ∀ k s : Nat, k < S.size → ↑s = S[k]! → Pure.specLineAt u (↑s) l = true ∨
      l = "csharp" ∧ Pure.unitIs u (↑s) "\"" = true ∧ Pure.specAttributeBefore u s = true)
    (k : Nat) (hk : k < H.size) : ∃ t : Nat, (t : Int) ≤ H[k]! ∧
      (Pure.opensAt u (↑t) l = true ∨ Pure.regexLanguage l = true ∧
        (Pure.unitIs u (↑t) "/" = true ∨ Pure.unitIs u (↑t) "}" = true)) := by
  have h0 := (h3 k hk).1
  rcases h6 k hk with h | ⟨_, ⟨j, hj, h1, _, _⟩, _⟩ | ⟨hr, hu⟩
  · exact ⟨H[k]!.toNat, by omega, Or.inl (by rwa [Int.toNat_of_nonneg h0])⟩
  · have hs0 := (h14 j hj).1
    refine ⟨S[j]!.toNat, by omega, Or.inl ?_⟩
    rw [opensAt_iff]
    rcases h15 j _ hj (Int.toNat_of_nonneg hs0) with h | ⟨_, h, _⟩
    · exact Or.inl h
    · right; right; right; right; simp only [Pure.quoteAt, h, true_or, decide_true]
  · exact ⟨H[k]!.toNat, by omega, Or.inr ⟨hr, by rwa [Int.toNat_of_nonneg h0]⟩⟩

/-- The first hidden span starts at the first opener. -/
theorem first_start {u : Array String} {l : String} {H HE S SE : Array Int}
    (h3 : ∀ k < H.size, 0 ≤ H[k]! ∧ H[k]! < HE[k]! ∧ HE[k]! ≤ ↑u.size)
    (h4 : ∀ k : Nat, k + 1 < H.size → HE[k]! ≤ H[k + 1]!)
    (h5 : ∀ p < u.size, (∀ k < H.size, ↑p < H[k]! ∨ HE[k]! ≤ ↑p) → ¬Pure.opensAt u (↑p) l = true)
    (h6 : ∀ k < H.size, Pure.opensAt u H[k]! l = true ∨ l = "csharp" ∧
      (∃ j < S.size, S[j]! < H[k]! ∧ SE[j]! = H[k]! + 1 ∧ ¬Pure.specLineAt u S[j]! l = true) ∧
        (Pure.unitIs u H[k]! "\"" = true ∨ Pure.unitIs u H[k]! "\n" = true) ∨
      Pure.regexLanguage l = true ∧ (Pure.unitIs u H[k]! "/" = true ∨ Pure.unitIs u H[k]! "}" = true))
    (h14 : ∀ k < S.size, 0 ≤ S[k]! ∧ S[k]! < SE[k]! ∧ SE[k]! ≤ ↑u.size ∧ ∃ j < H.size, H[j]! = S[k]!)
    (h15 : ∀ k s : Nat, k < S.size → ↑s = S[k]! → Pure.specLineAt u (↑s) l = true ∨
      l = "csharp" ∧ Pure.unitIs u (↑s) "\"" = true ∧ Pure.specAttributeBefore u s = true)
    (p : Nat) (hp : p < u.size) (hop : Pure.opensAt u (↑p) l = true)
    (hnone : ∀ q : Nat, q < p → ¬(Pure.opensAt u (↑q) l = true ∨ Pure.regexLanguage l = true ∧
      (Pure.unitIs u (↑q) "/" = true ∨ Pure.unitIs u (↑q) "}" = true))) :
    0 < H.size ∧ H[0]! = ↑p := by
  have hcov : ∃ k < H.size, H[k]! ≤ ↑p ∧ (↑p : Int) < HE[k]! := by
    by_contra hc
    apply h5 p hp _ hop
    intro k hk
    by_cases h : H[k]! ≤ ↑p
    · right
      by_contra h'
      exact hc ⟨k, hk, h, by omega⟩
    · left; omega
  obtain ⟨k, hk, hk1, hk2⟩ := hcov
  have hpos : 0 < H.size := by omega
  have hge : ∀ i < H.size, (p : Int) ≤ H[i]! := by
    intro i hi
    obtain ⟨t, ht1, ht2⟩ := start_has_opener h3 h6 h14 h15 i hi
    by_contra hlt
    exact hnone t (by omega) ht2
  refine ⟨hpos, ?_⟩
  have h0 := hge 0 hpos
  rcases Nat.eq_zero_or_pos k with hk0 | hk0
  · subst hk0; omega
  · have := starts_mono h3 h4 0 k hk0 hk
    omega

end MaskSpansProof

namespace MaskSpansProof

theorem incr_mono {S : Array Int} (h : ∀ k : Nat, k + 1 < S.size → S[k]! < S[k + 1]!) :
    ∀ i j : Nat, i < j → j < S.size → S[i]! < S[j]! := by
  intro i j hij hj
  induction j with
  | zero => omega
  | succ j ih =>
    have b := h j hj
    rcases Nat.lt_or_ge i j with h' | h'
    · have := ih h' (by omega); omega
    · obtain rfl : i = j := by omega
      exact b

end MaskSpansProof

namespace MaskSpansProof

/-- An opener inside the text lies in some hidden span. -/
theorem cover_of_opener {u : Array String} {l : String} {H HE : Array Int}
    (h5 : ∀ p < u.size, (∀ k < H.size, ↑p < H[k]! ∨ HE[k]! ≤ ↑p) → ¬Pure.opensAt u (↑p) l = true)
    (p : Nat) (hp : p < u.size) (hop : Pure.opensAt u (↑p) l = true) :
    ∃ k < H.size, H[k]! ≤ ↑p ∧ (↑p : Int) < HE[k]! := by
  by_contra hc
  apply h5 p hp _ hop
  intro k hk
  by_cases h : H[k]! ≤ ↑p
  · right
    by_contra h'
    exact hc ⟨k, hk, h, by omega⟩
  · left; omega

end MaskSpansProof

set_option linter.unusedSimpArgs false

set_option hygiene false in
/-- Evaluates the rules on an example's units. -/
macro "ev" : tactic => `(tactic| simp (config := {decide := true}) [Pure.stopsAt, Pure.backslashesBefore, Pure.blockRule,
  Pure.specAttributeBefore, Pure.attributeOpenBefore, Pure.attributeNamedBefore, Pure.namedBefore, Pure.bracketBefore])

prove_correct spotLineCommentStopsAtLineEnd by
  velvet_vcgen [spotLineCommentStopsAtLineEnd] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 1 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨he1, he2⟩ := ensures_9 0 1 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega)) (by decide) (by decide)
  have key : a.hiddenEnds[0]!.toNat = 4 := by
    generalize hE : a.hiddenEnds[0]!.toNat = e at he1 he2
    have hlo : 1 < e := by omega
    have hhi : e ≤ 6 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | (revert he1; decide)
      | (have h := he2 4 (by omega) (by omega); revert h; decide)
  omega

prove_correct spotSpecLineHidesItsMarker by
  velvet_vcgen [spotSpecLineHidesItsMarker] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have h := ensures_8 0 hsz (by rw [h0]; decide)
  rw [h, h0]
  rfl

prove_correct spotSpecLineIsSpecToItsEnd by
  velvet_vcgen [spotSpecLineIsSpecToItsEnd] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  obtain ⟨j, hj, hjv⟩ := ensures_17 0 hsz (by rw [h0]; decide)
  have hpos : 0 < a.specStarts.size := by omega
  have hs0 : a.specStarts[0]! = 0 := by
    have := (ensures_14 0 hpos).1
    rcases Nat.eq_zero_or_pos j with hj0 | hj0
    · subst hj0; rw [hjv, h0]; rfl
    · have := incr_mono ensures_16 0 j hj0 hj
      rw [hjv, h0] at this
      omega
  have hb := ensures_14 0 hpos
  obtain ⟨he1, he2⟩ := ensures_18 0 0 (a.specEnds[0]!.toNat) hpos (by rw [hs0]; rfl) (Int.toNat_of_nonneg (by omega))
    (by decide)
  have key : a.specEnds[0]!.toNat = 4 := by
    generalize hE : a.specEnds[0]!.toNat = e at he1 he2
    have hlo : 0 < e := by omega
    have hhi : e ≤ 6 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | (revert he1; decide)
      | (have h := he2 4 (by omega) (by omega); revert h; decide)
  omega

prove_correct spotSingleQuotedStringRunsToItsQuote by
  velvet_vcgen [spotSingleQuotedStringRunsToItsQuote] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨hq1, hq2⟩ := ensures_13 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by have := (ensures_14 j hj).1; simp only [nc] at h1; omega) (fun h => absurd h.1 (by decide))
  have key : a.hiddenEnds[0]!.toNat = 5 := by
    generalize hE : a.hiddenEnds[0]!.toNat = e at hq1 hq2
    have hlo : 0 < e := by omega
    have hhi : e ≤ 6 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | (have h := (hq2 (by decide)).1; omega)
      | (have h := (hq2 (by decide)).2.1; revert h; ev; done)
      | (have h := hq1 4 (by omega) (by omega) (by ev); revert h; ev; done)
  omega

prove_correct spotJavaScriptSingleQuotedStringRunsToItsQuote by
  velvet_vcgen [spotJavaScriptSingleQuotedStringRunsToItsQuote] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨hq1, hq2⟩ := ensures_13 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by have := (ensures_14 j hj).1; simp only [nc] at h1; omega) (fun h => absurd h.1 (by decide))
  have key : a.hiddenEnds[0]!.toNat = 5 := by
    generalize hE : a.hiddenEnds[0]!.toNat = e at hq1 hq2
    have hlo : 0 < e := by omega
    have hhi : e ≤ 6 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | (have h := (hq2 (by decide)).1; omega)
      | (have h := (hq2 (by decide)).2.1; revert h; ev; done)
      | (have h := hq1 4 (by omega) (by omega) (by ev); revert h; ev; done)
  omega

prove_correct spotEscapedQuoteStaysInTheString by
  velvet_vcgen [spotEscapedQuoteStaysInTheString] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨hq1, hq2⟩ := ensures_13 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by have := (ensures_14 j hj).1; simp only [nc] at h1; omega) (fun h => absurd h.1 (by decide))
  have key : a.hiddenEnds[0]!.toNat = 4 := by
    generalize hE : a.hiddenEnds[0]!.toNat = e at hq1 hq2
    have hlo : 0 < e := by omega
    have hhi : e ≤ 5 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | (have h := (hq2 (by decide)).1; omega)
      | (have h := (hq2 (by decide)).2.1; revert h; ev; done)
      | (have h := (hq2 (by decide)).2.2
         simp (config := {decide := true}) [Pure.backslashesBefore] at h; done)
      | (have h := hq1 3 (by omega) (by omega) (by ev); revert h; ev; done)
  omega

prove_correct spotBlockCommentClosesAtItsFirstClose by
  velvet_vcgen [spotBlockCommentClosesAtItsFirstClose] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨hr, _⟩ := ensures_10 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide)
  simp only [nc] at hr
  rw [Int.toNat_of_nonneg (by omega)] at hr
  rw [hr]
  ev

prove_correct spotNestedCommentClosesAtItsMatch by
  velvet_vcgen [spotNestedCommentClosesAtItsMatch] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨hr, _⟩ := ensures_10 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide)
  simp only [nc] at hr
  rw [Int.toNat_of_nonneg (by omega)] at hr
  rw [hr]
  ev

prove_correct spotTripleQuotedStringClosesAtItsFirstTriple by
  velvet_vcgen [spotTripleQuotedStringClosesAtItsFirstTriple] with expose_names
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 0 (by decide) (by decide)
    (by decide)
  have hb := ensures_3 0 hsz
  obtain ⟨ht1, ht2, ht3⟩ := ensures_11 0 0 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide)
  have key : a.hiddenEnds[0]!.toNat = 7 := by
    generalize hE : a.hiddenEnds[0]!.toNat = e at ht1 ht2 ht3
    have hhi : e ≤ 11 := by simp at hb; omega
    interval_cases e
    all_goals first
      | rfl
      | omega
      | (have h := (ht2 (by decide)).1; omega)
      | (have h := (ht2 (by decide)).2; revert h; decide)
      | (have h := ht3 4 (by omega) (by omega); revert h; decide)
  omega

prove_correct spotOrdinaryCSharpStringIsNoSpec by
  velvet_vcgen [spotOrdinaryCSharpStringIsNoSpec] with expose_names
  have key : ∀ s : Nat, s < 3 → ¬(Pure.specLineAt #["\"", "x", "\""] (↑s) "csharp" = true ∨
      "csharp" = "csharp" ∧ Pure.unitIs #["\"", "x", "\""] (↑s) "\"" = true ∧ Pure.specAttributeBefore #["\"", "x", "\""] s = true) := by
    intro s hs
    interval_cases s <;> ev
  by_contra hne
  have hpos : 0 < a.specStarts.size := by simp only [nc] at hne; omega
  have hb := ensures_14 0 hpos
  have hk := ensures_15 0 (a.specStarts[0]!.toNat) hpos (Int.toNat_of_nonneg hb.1)
  have hlt : a.specStarts[0]!.toNat < 3 := by simp at hb; omega
  rcases hk with h | ⟨_, h2⟩
  · exact key _ hlt (Or.inl h)
  · exact key _ hlt (Or.inr ⟨rfl, h2⟩)

set_option hygiene false in
/-- Every spec start of an example is the one at unit 10, the quote of `[Requires(`. -/
macro "kinds10" n:num : tactic => `(tactic| (
  intro i hi
  have hb := ensures_14 i hi
  have hk := ensures_15 i (a.specStarts[i]!.toNat) hi (Int.toNat_of_nonneg hb.1)
  have hlt : a.specStarts[i]!.toNat < $n := by simp at hb; omega
  generalize a.specStarts[i]!.toNat = s at hk hlt ⊢
  interval_cases s <;> first | rfl | (exfalso; revert hk; ev; done)))

prove_correct spotAttributeStringIsSpec by
  velvet_vcgen [spotAttributeStringIsSpec] with expose_names
  have k10 : ∀ i < a.specStarts.size, a.specStarts[i]!.toNat = 10 := by kinds10 15
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 10 (by decide) (by decide)
    (by decide)
  have hb0 := ensures_3 0 hsz
  obtain ⟨_, j, hj, hjv⟩ := ensures_12 0 10 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by
      have := k10 j hj
      have := (ensures_14 j hj).1
      simp only [nc] at h1
      omega)
    rfl (by decide) (by ev)
  have hle : a.specStarts.size ≤ 1 := by
    by_contra hc
    have h01 := ensures_16 0 (by omega)
    simp only [Nat.zero_add] at h01
    have := k10 0 (by omega)
    have := k10 1 (by omega)
    have := (ensures_14 0 (by omega)).1
    have := (ensures_14 1 (by omega)).1
    omega
  have : a.specStarts.size = 1 := by omega
  rw [this]
  rfl

prove_correct spotAttributeClosingQuoteHiddenAlone by
  velvet_vcgen [spotAttributeClosingQuoteHiddenAlone] with expose_names
  have k10 : ∀ i < a.specStarts.size, a.specStarts[i]!.toNat = 10 := by kinds10 15
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 10 (by decide) (by decide)
    (by decide)
  have hb0 := ensures_3 0 hsz
  obtain ⟨he0, j, hj, hjv⟩ := ensures_12 0 10 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by
      have := k10 j hj
      have := (ensures_14 j hj).1
      simp only [nc] at h1
      omega)
    rfl (by decide) (by ev)
  simp only [nc] at hjv h0
  have hsb := ensures_14 j hj
  obtain ⟨hs1, hs2⟩ := ensures_19 j 10 (a.specEnds[j]!.toNat) hj hjv.symm (Int.toNat_of_nonneg (by omega)) (by decide)
  have hse : a.specEnds[j]!.toNat = 13 := by
    generalize hE : a.specEnds[j]!.toNat = e at hs1 hs2
    have hlo : 10 < e := by omega
    have hhi : e ≤ 15 := by simp at hsb; omega
    interval_cases e
    all_goals first
      | rfl
      | (have h := (hs2 (by decide)).1; omega)
      | (have h := (hs2 (by decide)).2.1; revert h; ev; done)
      | (have h := hs1 12 (by omega) (by omega) (by ev); revert h; ev; done)
  obtain ⟨k, hk, hk1, hk2⟩ := cover_of_opener ensures_5 12 (by decide) (by decide)
  try simp only [nc] at hk1 hk2
  have h1sz : 1 < a.hiddenStarts.size := by
    by_contra hc
    have : k = 0 := by omega
    subst this
    omega
  have hge := ensures_4 0 h1sz
  simp only [Nat.zero_add] at hge
  have hb1 := ensures_3 1 h1sz
  have hmono : a.hiddenStarts[1]! ≤ a.hiddenStarts[k]! := by
    rcases Nat.lt_or_ge 1 k with h | h
    · exact le_of_lt (starts_mono ensures_3 ensures_4 1 k h hk)
    · have : k = 1 := by
        rcases Nat.lt_or_ge k 1 with h' | h'
        · have : k = 0 := by omega
          subst this
          omega
        · omega
      subst this
      exact le_refl _
  have hH1 : a.hiddenStarts[1]! = 12 := by
    have h11 : a.hiddenStarts[1]! = 11 ∨ a.hiddenStarts[1]! = 12 := by omega
    rcases h11 with h | h
    · exfalso
      have h6 := ensures_6 1 h1sz
      rw [h] at h6
      rcases h6 with h6 | ⟨_, _, hu⟩ | ⟨hr, _⟩
      · revert h6; decide
      · rcases hu with hu | hu <;> (revert hu; decide)
      · revert hr; decide
    · exact h
  have hT := ensures_7 1 12 (a.hiddenEnds[1]!.toNat) h1sz (by rw [hH1]; rfl) (Int.toNat_of_nonneg (by omega))
    ⟨j, hj, by rw [hjv]; decide, by simp only [nc]; omega, by rw [hjv]; decide⟩ (Or.inl (by decide))
  omega

prove_correct spotOpenAttributeStringHidesItsLineBreak by
  velvet_vcgen [spotOpenAttributeStringHidesItsLineBreak] with expose_names
  have k10 : ∀ i < a.specStarts.size, a.specStarts[i]!.toNat = 10 := by kinds10 14
  obtain ⟨hsz, h0⟩ := first_start ensures_3 ensures_4 ensures_5 ensures_6 ensures_14 ensures_15 10 (by decide) (by decide)
    (by decide)
  have hb0 := ensures_3 0 hsz
  obtain ⟨he0, j, hj, hjv⟩ := ensures_12 0 10 (a.hiddenEnds[0]!.toNat) hsz h0.symm (Int.toNat_of_nonneg (by omega))
    (by decide) (by decide) (by decide) (by decide) (by decide)
    (fun ⟨⟨j, hj, h1, _⟩, _⟩ => by
      have := k10 j hj
      have := (ensures_14 j hj).1
      simp only [nc] at h1
      omega)
    rfl (by decide) (by ev)
  simp only [nc] at hjv h0
  have hsb := ensures_14 j hj
  obtain ⟨hs1, hs2⟩ := ensures_19 j 10 (a.specEnds[j]!.toNat) hj hjv.symm (Int.toNat_of_nonneg (by omega)) (by decide)
  have hse : a.specEnds[j]!.toNat = 13 := by
    generalize hE : a.specEnds[j]!.toNat = e at hs1 hs2
    have hlo : 10 < e := by omega
    have hhi : e ≤ 14 := by simp at hsb; omega
    interval_cases e
    all_goals first
      | rfl
      | (have h := (hs2 (by decide)).1; omega)
      | (have h := (hs2 (by decide)).2.1; revert h; ev; done)
      | (have h := hs1 12 (by omega) (by omega) (by ev); revert h; ev; done)
  obtain ⟨k, hk, hk1, hk2⟩ := ensures_20 j 10 13 hj hjv.symm (by simp only [nc]; omega) (by decide) (by decide)
  try simp only [nc] at hk1 hk2
  have h1sz : 1 < a.hiddenStarts.size := by
    by_contra hc
    have : k = 0 := by omega
    subst this
    omega
  have hge := ensures_4 0 h1sz
  simp only [Nat.zero_add] at hge
  have hb1 := ensures_3 1 h1sz
  have hmono : a.hiddenStarts[1]! ≤ a.hiddenStarts[k]! := by
    rcases Nat.lt_or_ge 1 k with h | h
    · exact le_of_lt (starts_mono ensures_3 ensures_4 1 k h hk)
    · have : k = 1 := by
        rcases Nat.lt_or_ge k 1 with h' | h'
        · have : k = 0 := by omega
          subst this
          omega
        · omega
      subst this
      exact le_refl _
  have hH1 : a.hiddenStarts[1]! = 12 := by
    have h11 : a.hiddenStarts[1]! = 11 ∨ a.hiddenStarts[1]! = 12 := by omega
    rcases h11 with h | h
    · exfalso
      have h6 := ensures_6 1 h1sz
      rw [h] at h6
      rcases h6 with h6 | ⟨_, _, hu⟩ | ⟨hr, _⟩
      · revert h6; decide
      · rcases hu with hu | hu <;> (revert hu; decide)
      · revert hr; decide
    · exact h
  have hT := ensures_7 1 12 (a.hiddenEnds[1]!.toNat) h1sz (by rw [hH1]; rfl) (Int.toNat_of_nonneg (by omega))
    ⟨j, hj, by rw [hjv]; decide, by simp only [nc]; omega, by rw [hjv]; decide⟩ (Or.inr (by decide))
  omega
