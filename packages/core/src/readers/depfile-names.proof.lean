import «depfile-names.def»
import «depfile-names.spec»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

prove_correct isBlank by
  velvet_vcgen [isBlank] with finish [Pure.isBlank]

prove_correct nameSpan by
  velvet_vcgen [nameSpan] with finish [Pure.nameSpan]

open Lean Elab Tactic Meta in
/-- Each goal whose tag the table names, tried with `grind`, then with its branches split, holding only the loop invariants
the table names for it: with all nineteen in scope `grind` searches for seconds a goal. Goals neither closes, and those
the table doesn't name, stay, with every hypothesis. -/
elab "grind_by_tag" : tactic => do
  let always := ["invariant_1", "invariant_2", "invariant_3", "invariant_8", "invariant_18", "invariant_19"]
  let table : List (String × List String) := [
    ("invariant_4", ["invariant_4", "invariant_6"]), ("invariant_5", ["invariant_5"]), ("invariant_6", []), ("invariant_7", []),
    ("invariant_9", ["invariant_9"]), ("invariant_12", ["invariant_9", "invariant_12"]),
    ("invariant_13", ["invariant_9", "invariant_12", "invariant_13", "invariant_15"]), ("invariant_14", ["invariant_14", "invariant_16"]),
    ("invariant_15", ["invariant_9", "invariant_12", "invariant_15"]), ("invariant_16", ["invariant_12", "invariant_14", "invariant_16"]),
    ("invariant_17", ["invariant_9", "invariant_14", "invariant_17"]), ("invariant_18", []), ("invariant_19", ["invariant_9"]),
    ("ensures_1", []), ("ensures_2", ["invariant_4"]), ("ensures_3", ["invariant_5"]), ("ensures_4", []), ("ensures_5", []),
    ("ensures_6", ["invariant_9", "invariant_12"]), ("ensures_7", ["invariant_10", "invariant_12"]),
    ("ensures_9", ["invariant_14", "invariant_17"]),
    ("ensures_10", ["invariant_12", "invariant_15"]), ("ensures_11", ["invariant_12", "invariant_14", "invariant_16"])]
  let mut rest : List MVarId := []
  for g in (← getGoals) do
    match table.lookup (← g.getTag).toString with
    | none => rest := rest ++ [g]
    | some extra =>
      let keep := always ++ extra
      let lctx := (← g.getDecl).lctx
      let drop := lctx.foldl (init := #[]) fun acc d =>
        if d.userName.toString.startsWith "invariant_" && !keep.contains d.userName.toString then acc.push d.fvarId else acc
      -- Clearing assigns `g`, and an attempt that leaves goals open keeps what it assigned, so each attempt starts from
      -- the state with `small` alone, and a goal neither closes goes back to the state before the clearing.
      let before ← saveState
      let small ← g.tryClearMany drop
      let cleared ← saveState
      let closed ← [← `(tactic| grind (splits := 12)), ← `(tactic| (intros; split_ifs <;> (try omega) <;> grind))].anyM fun t => do
        cleared.restore
        setGoals [small]
        try
          evalTactic t
          pure (← getGoals).isEmpty
        catch _ => pure false
      unless closed do
        before.restore
        rest := rest ++ [g]
  setGoals rest

set_option maxHeartbeats 4000000 in
prove_correct ruleNames by
  velvet_vcgen [ruleNames]
  all_goals (try (expose_names; simp only [DepfileNames.push_get!, Array.size_push, Pure.isBlank, decide_eq_true_eq,
    Bool.and_eq_true, Bool.or_eq_true, Bool.not_eq_eq_eq_not, Bool.not_true, Bool.default_bool, Bool.or_eq_false_iff,
    Bool.and_eq_false_iff, decide_eq_false_iff_not, Bool.not_false] at *))
  all_goals (try (first | omega | (intros; omega) | (simp; done)))
  all_goals (try (have inv7' := DepfileNames.escaped_at _ _ _ _ invariant_7))
  all_goals (try (simp only [invariant_3] at *))
  grind_by_tag
  -- The names, spans and escapes a branch leaves as they were: every index a name's span covers, or a gap between two
  -- names, is before the index, where the escapes pushed are the ones before.
  all_goals first
    | (intro k hk p hp1 hp2
       obtain ⟨-, h9b, -⟩ := invariant_9 k hk
       have hpi : p < i := by omega
       simp only [ite_eq_left hpi]
       exact invariant_10 k hk p hp1 hp2)
    | (intro k hk
       obtain ⟨h1, h2⟩ := invariant_11 k hk
       refine ⟨h1, fun p hp1 hp2 => ?_⟩
       obtain ⟨h9a, h9b, -⟩ := invariant_9 (k + 1) hk
       have hpi : p < i := by omega
       simp only [ite_eq_left hpi]
       exact h2 p hp1 hp2)
    -- A name ends: its span is the one pushed, from its start to the index.
    | (intro k hk p hp1 hp2
       by_cases hk0 : k < spans.size
       · rw [ite_eq_left hk0] at hp1 hp2
         obtain ⟨-, h9b, -⟩ := invariant_9 k (by omega)
         have hpi : p < i := by omega
         simp only [ite_eq_left hpi]
         exact invariant_10 k (by omega) p hp1 hp2
       · rw [ite_eq_right hk0, ite_eq_left (show k = spans.size by omega), ensures_1_1] at hp1
         rw [ite_eq_right hk0, ite_eq_left (show k = spans.size by omega), ensures_2] at hp2
         have hpi : p < i := by omega
         simp only [ite_eq_left hpi]
         exact (invariant_12 if_cond.2).2 p hp1 hpi)
    | skip
  case invariant_11 =>
    intro k hk
    by_cases hk1 : k + 1 < spans.size
    · have hk0 : k < spans.size := by omega
      simp only [ite_eq_left hk0, ite_eq_left hk1]
      obtain ⟨h1, h2⟩ := invariant_11 k (by omega)
      refine ⟨h1, fun p hp1 hp2 => ?_⟩
      obtain ⟨h9a, h9b, -⟩ := invariant_9 (k + 1) (by omega)
      have hpi : p < i := by omega
      simp only [ite_eq_left hpi]
      exact h2 p hp1 hp2
    · have hke : k + 1 = spans.size := by omega
      have hk0 : k < spans.size := by omega
      simp only [ite_eq_left hk0, ite_eq_right hk1, ite_eq_left hke, ensures_1_1]
      obtain ⟨h1, -⟩ := invariant_12 if_cond.2
      have hne : 0 < names.size := by omega
      have hkl : names.size - 1 = k := by omega
      rcases h1 with h | h
      · omega
      rw [hkl] at h
      refine ⟨h, fun p hp1 hp2 => ?_⟩
      have hs := invariant_18 if_cond.2
      have hpi : p < i := by omega
      simp only [ite_eq_left hpi]
      exact invariant_13 if_cond.2 hne p (by rw [hkl]; exact hp1) hp2
  case ensures_8 =>
    intro k hk
    by_cases hk1 : k + 1 < spans.size
    · have hk0 : k < spans.size := by omega
      simp only [ite_eq_left hk0, ite_eq_left hk1]
      exact invariant_11 k (by omega)
    · have hke : k + 1 = spans.size := by omega
      have hk0 : k < spans.size := by omega
      simp only [ite_eq_left hk0, ite_eq_right hk1, ite_eq_left hke, ensures_1]
      obtain ⟨h1, -⟩ := invariant_12 if_cond
      have hne : 0 < names.size := by omega
      have hkl : names.size - 1 = k := by omega
      rcases h1 with h | h
      · omega
      rw [hkl] at h
      exact ⟨h, fun p hp1 hp2 => invariant_13 if_cond hne p (by rw [hkl]; exact hp1) hp2⟩

set_option maxHeartbeats 2000000 in
prove_correct unescapeName by
  velvet_vcgen [unescapeName] with (expose_names; try finish)
  all_goals first
    -- The text read so far starts empty.
    | (intro _ _
       have h := DepfileNames.slice_self word 0
       push_cast at h ⊢
       exact h.symm)
    | (have h := DepfileNames.slice_self word i
       exact h.symm)
    -- At the end the whole name is read.
    | (intro hpre hlast
       rw [invariant_2 hpre hlast, show i = word.length by omega]
       exact DepfileNames.slice_full word)
    -- $$ is read only where two characters are left.
    | (simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
       have h := DepfileNames.lt_of_slice_ne_empty word (i + 1) (by
         push_cast
         rw [show ((i : Int) + 1 + 1) = (i : Int) + 2 by omega, if_cond.2]
         decide)
       omega)
    -- A backslash run grows by the backslash after it.
    | (simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop_1
       rw [invariant_5]
       have h := DepfileNames.slice_append word i j (j + 1) invariant_3 (by omega)
       push_cast at h ⊢
       rw [h_loop_1.2] at h
       exact h)
    -- A character that is no escape is kept.
    | (intro hpre hlast
       rw [invariant_2 hpre hlast]
       have h := DepfileNames.slice_append word 0 i (i + 1) (by omega) (by omega)
       push_cast at h ⊢
       exact h)
    -- A backslash run before a character that is no blank and no # is kept whole.
    | (intro hpre hlast
       have hout := invariant_2 hpre hlast
       have hj : j < word.length := by simp at if_cond_2; omega
       obtain ⟨hb, hh, -⟩ := hpre j hj
       have ha : a = false := by
         cases a
         · rfl
         · exfalso
           apply hb
           simp only [Pure.isBlank, decide_eq_true_eq]
           exact ensures_1.mp rfl
       simp only [ha, hh, Bool.false_or, decide_false, Bool.false_eq_true, ite_false]
       rw [hout, invariant_5]
       have h := DepfileNames.slice_append word 0 i j (by omega) invariant_3
       push_cast at h ⊢
       exact h)
    -- A backslash run can't reach the end, where the name holds no backslash.
    | (intro hpre hlast
       exfalso
       have hj : j = word.length := by simp at if_cond_2; exact if_cond_2
       have hk := invariant_6 (word.length - 1) (by omega) (by omega)
       rcases hlast with h | h
       · subst h
         simp at h_loop
       · apply h
         have h1 : 1 ≤ word.length := by omega
         push_cast [Nat.cast_sub h1] at hk
         rw [show ((word.length : Int) - 1 + 1) = word.length by omega] at hk
         exact hk)

prove_correct spotWindowsPathKept by
  velvet_vcgen [spotWindowsPathKept] with (expose_names; try finish)
  exact ensures_1 (by decide) (Or.inr (by decide))

prove_correct spotPlainName by
  velvet_vcgen [spotPlainName] with (expose_names; try finish)
  exact ensures_1 (by decide) (Or.inr (by decide))

prove_correct spotTwoNames by
  velvet_vcgen [spotTwoNames]
  all_goals try assumption
  all_goals (
    rename_i r
    have hesc := DepfileNames.escapes_eq _ r ensures_2 ensures_3
    have hd : r.dangling = false := by
      rw [Bool.eq_false_iff]
      intro h
      have := (ensures_4.mp h).2.1
      revert this
      decide
    have hL : "a.c b.h".length = 7 := by decide
    simp only [hL] at hesc ensures_6 ensures_7 ensures_8 ensures_9 ensures_10 ensures_11
    have apF : ∀ p : Nat, p < 7 → p ≠ 3 → ¬(Pure.isBlank (JSString.slice "a.c b.h" ↑p (↑p + 1)) = true ∧
        ¬r.escapes[p]! = true ∨ r.dangling = true ∧ p + 1 = 7) := by
      intro p hp hne
      rw [hesc p hp, hd]
      interval_cases p <;> first | omega | decide
    have apT : Pure.isBlank (JSString.slice "a.c b.h" ↑3 (↑3 + 1)) = true ∧ ¬r.escapes[3]! = true := by
      rw [hesc 3 (by omega)]
      decide
    have hn0 : 0 < r.names.size := by
      by_contra h
      exact apF 0 (by omega) (by omega) (ensures_11 (by omega) 0 (by omega))
    obtain ⟨hlt0, hle0, hname0⟩ := ensures_6 0 hn0
    have hs0 : r.spans[0]!.start = 0 := by
      by_contra h
      exact apF 0 (by omega) (by omega) (Or.inl (ensures_9 hn0 0 (by omega)))
    have he0 : r.spans[0]!.«end» = 3 := by
      have h1 : r.spans[0]!.«end» ≤ 3 := by
        by_contra h
        exact (ensures_7 0 hn0 3 (by omega) (by omega)).1 apT
      by_contra h
      exact apF _ (by omega) (by omega) (DepfileNames.end_apart _ r _ ensures_8 ensures_10 0 hn0 (by omega))
    have hn1 : 1 < r.names.size := by
      by_contra h
      exact apF 4 (by omega) (by omega)
        (ensures_10 hn0 4 (by rw [show r.names.size - 1 = 0 by omega]; omega) (by omega))
    obtain ⟨hlt1, hle1, hname1⟩ := ensures_6 1 hn1
    obtain ⟨hgap, hgapb⟩ := ensures_8 0 hn1
    simp only [Nat.zero_add] at hgap hgapb
    have hs1 : r.spans[1]!.start = 4 := by
      by_contra h
      exact apF 4 (by omega) (by omega) (Or.inl (hgapb 4 (by omega) (by omega)))
    have he1 : r.spans[1]!.«end» = 7 := by
      by_contra h
      exact apF _ (by omega) (by omega) (DepfileNames.end_apart _ r _ ensures_8 ensures_10 1 hn1 (by omega))
    have hn2 : r.names.size = 2 := by
      by_contra h
      have h81 := (ensures_8 1 (by omega)).1
      simp only [Nat.reduceAdd] at h81
      obtain ⟨hlt2, hle2, -⟩ := ensures_6 2 (by omega)
      omega
    first
      | exact hn2
      | (rw [hname0, hs0, he0]; decide)
      | (rw [hname1, hs1, he1]; decide))

prove_correct spotEscapedBlank by
  velvet_vcgen [spotEscapedBlank]
  all_goals try assumption
  all_goals (
    rename_i r
    have hesc := DepfileNames.escapes_eq _ r ensures_2 ensures_3
    have hd : r.dangling = false := by
      rw [Bool.eq_false_iff]
      intro h
      have := (ensures_4.mp h).2.1
      revert this
      decide
    have hL : "my\\ file.h x.h".length = 14 := by decide
    simp only [hL] at hesc ensures_6 ensures_7 ensures_8 ensures_9 ensures_10 ensures_11
    have apF : ∀ p : Nat, p < 14 → p ≠ 10 → ¬(Pure.isBlank (JSString.slice "my\\ file.h x.h" ↑p (↑p + 1)) = true ∧
        ¬r.escapes[p]! = true ∨ r.dangling = true ∧ p + 1 = 14) := by
      intro p hp hne
      rw [hesc p hp, hd]
      interval_cases p <;> first | omega | decide
    have apT : Pure.isBlank (JSString.slice "my\\ file.h x.h" ↑10 (↑10 + 1)) = true ∧ ¬r.escapes[10]! = true := by
      rw [hesc 10 (by omega)]
      decide
    have hn0 : 0 < r.names.size := by
      by_contra h
      exact apF 0 (by omega) (by omega) (ensures_11 (by omega) 0 (by omega))
    obtain ⟨hlt0, hle0, hname0⟩ := ensures_6 0 hn0
    have hs0 : r.spans[0]!.start = 0 := by
      by_contra h
      exact apF 0 (by omega) (by omega) (Or.inl (ensures_9 hn0 0 (by omega)))
    have he0 : r.spans[0]!.«end» = 10 := by
      have h1 : r.spans[0]!.«end» ≤ 10 := by
        by_contra h
        exact (ensures_7 0 hn0 10 (by omega) (by omega)).1 apT
      by_contra h
      exact apF _ (by omega) (by omega) (DepfileNames.end_apart _ r _ ensures_8 ensures_10 0 hn0 (by omega))
    have hn1 : 1 < r.names.size := by
      by_contra h
      exact apF 11 (by omega) (by omega)
        (ensures_10 hn0 11 (by rw [show r.names.size - 1 = 0 by omega]; omega) (by omega))
    obtain ⟨hlt1, hle1, hname1⟩ := ensures_6 1 hn1
    obtain ⟨hgap, hgapb⟩ := ensures_8 0 hn1
    simp only [Nat.zero_add] at hgap hgapb
    have hs1 : r.spans[1]!.start = 11 := by
      by_contra h
      exact apF 11 (by omega) (by omega) (Or.inl (hgapb 11 (by omega) (by omega)))
    have he1 : r.spans[1]!.«end» = 14 := by
      by_contra h
      exact apF _ (by omega) (by omega) (DepfileNames.end_apart _ r _ ensures_8 ensures_10 1 hn1 (by omega))
    have hn2 : r.names.size = 2 := by
      by_contra h
      have h81 := (ensures_8 1 (by omega)).1
      simp only [Nat.reduceAdd] at h81
      obtain ⟨hlt2, hle2, -⟩ := ensures_6 2 (by omega)
      omega
    first
      | exact hn2
      | (rw [hname0, hs0, he0]; decide)
      | (rw [hname1, hs1, he1]; decide))

prove_correct spotDangling by
  velvet_vcgen [spotDangling]
  all_goals try assumption
  all_goals (
    rename_i r
    have hesc := DepfileNames.escapes_eq _ r ensures_2 ensures_3
    have hL : "a.c \\".length = 5 := by decide
    simp only [hL] at hesc ensures_3 ensures_4 ensures_6 ensures_7 ensures_8 ensures_9 ensures_10 ensures_11
    have hd : r.dangling = true := by
      have h4 : ¬ r.escapes[4]! = true := by
        intro h
        have := ((ensures_3 3 (by decide)).mp h).1
        revert this
        decide
      exact ensures_4.mpr ⟨by decide, by decide, h4⟩
    have apF : ∀ p : Nat, p < 3 → ¬(Pure.isBlank (JSString.slice "a.c \\" ↑p (↑p + 1)) = true ∧
        ¬r.escapes[p]! = true ∨ r.dangling = true ∧ p + 1 = 5) := by
      intro p hp
      rw [hesc p (by omega), hd]
      interval_cases p <;> decide
    have apT : Pure.isBlank (JSString.slice "a.c \\" ↑3 (↑3 + 1)) = true ∧ ¬r.escapes[3]! = true := by
      rw [hesc 3 (by omega)]
      decide
    have hn0 : 0 < r.names.size := by
      by_contra h
      exact apF 0 (by omega) (ensures_11 (by omega) 0 (by omega))
    obtain ⟨hlt0, hle0, hname0⟩ := ensures_6 0 hn0
    have hs0 : r.spans[0]!.start = 0 := by
      by_contra h
      exact apF 0 (by omega) (Or.inl (ensures_9 hn0 0 (by omega)))
    have he0 : r.spans[0]!.«end» = 3 := by
      have h1 : r.spans[0]!.«end» ≤ 3 := by
        by_contra h
        exact (ensures_7 0 hn0 3 (by omega) (by omega)).1 apT
      by_contra h
      exact apF _ (by omega) (DepfileNames.end_apart _ r _ ensures_8 ensures_10 0 hn0 (by omega))
    have hn1 : r.names.size = 1 := by
      by_contra h
      have h81 := (ensures_8 0 (by omega)).1
      simp only [Nat.zero_add] at h81
      obtain ⟨hlt1, hle1, -⟩ := ensures_6 1 (by omega)
      have hs1 : r.spans[1]!.start = 4 := by omega
      exact (ensures_7 1 (by omega) 4 (by omega) (by omega)).2 ⟨hd, rfl⟩
    first
      | exact hd
      | exact hn1
      | (rw [hname0, hs0, he0]; decide))

prove_correct spotDanglingBackslash by
  velvet_vcgen [spotDanglingBackslash]
  all_goals try assumption
  all_goals try (
    have hL : "a.c \\".length = 5 := by decide
    simp only [hL] at ensures_3 ensures_4 ⊢
    rename_i r
    have h4 : ¬ r.escapes[4]! = true := by
      intro h
      have := ((ensures_3 3 (by decide)).mp h).1
      revert this
      decide
    exact ensures_4.mpr ⟨by decide, by decide, h4⟩)

prove_correct spotNoDangling by
  velvet_vcgen [spotNoDangling]
  all_goals try assumption
  all_goals try (
    rw [Bool.eq_false_iff]
    intro h
    have := (ensures_4.mp h).2.1
    revert this
    decide)
