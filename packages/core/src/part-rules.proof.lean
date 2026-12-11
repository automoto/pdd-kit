import «part-rules.def»
import «part-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct ridesFirst by
  velvet_vcgen [ridesFirst] with finish

prove_correct partBytes by
  velvet_vcgen [partBytes] with finish

prove_correct partsFrom by
  velvet_vcgen [partsFrom] with finish

prove_correct partFrom by
  velvet_vcgen [partFrom] with finish

prove_correct firstTooLarge by
  velvet_vcgen [firstTooLarge] with (expose_names; try finish)

/-! The loop of `partsOf`, one file at a time, in each of its three branches: the file rides first and goes in part 0; it
would pass the budget of a part holding a file, and starts the next part; or it joins the part. Each tactic below sets
out its branch's facts, then closes whichever invariant the goal is. -/

set_option hygiene false in
/-- The file rides first: it goes in part 0, and no part's bytes change. -/
macro "rider_step" : tactic => `(tactic| (
  have hn : i < names.size := h_loop.1
  have hs : i < sizes.size := h_loop.2
  have hr : Pure.ridesFirst names[i]! = true := by rw [← ensures_1]; exact if_cond
  have hstep := PartRules.partsFrom_step names sizes budget i part used held hn hs
  rw [ite_eq_left_of_eq_true _ _ (eq_true hr)] at hstep
  first
  | (simp [invariant_2]; done)
  | exact PartRules.prefix_step _ _ parts i _ invariant_2 invariant_4 invariant_5 (by rw [hstep]; simp)
      (by rw [hstep]; exact PartRules.get_cons_zero _ _)
  | exact PartRules.suffix_step _ _ _ i _ invariant_5 hstep
  | (rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]; simp [invariant_2, hr, invariant_9]; done)
  | (intro p hp
     rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]
     simp [invariant_2, hr]
     first | exact invariant_10 p hp | exact invariant_11 p hp)
  | (intro j hj hrj
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]; exact invariant_12 j h hrj
     · have e := PartRules.get_push_eq parts 0
       rw [invariant_2, ← h] at e
       exact e)
  | (intro j hj hnr
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]; exact invariant_13 j h hnr
     · rw [h] at hnr; exact absurd hr hnr)
  | (intro j k hjk hk hj hk'
     rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega), PartRules.get_push_lt _ _ _ (by omega)]
       exact invariant_14 j k hjk h hj hk'
     · rw [h] at hk'; exact absurd hr hk')))

set_option hygiene false in
/-- The file would pass the budget of a part holding a file: it starts the next part, which holds its bytes. -/
macro "next_part_step" : tactic => `(tactic| (
  have hn : i < names.size := h_loop.1
  have hs : i < sizes.size := h_loop.2
  have hr : ¬ Pure.ridesFirst names[i]! = true := by rw [← ensures_1]; exact if_cond
  have hc : held = true ∧ budget < used + sizes[i]! := by simpa using if_cond_1
  have hstep := PartRules.partsFrom_step names sizes budget i part used held hn hs
  rw [ite_eq_right_of_eq_false _ _ (eq_false hr), ite_eq_left_of_eq_true _ _ (eq_true hc)] at hstep
  obtain ⟨hh, hgt⟩ := hc
  subst hh
  first
  | (simp [invariant_2]; done)
  | exact PartRules.prefix_step _ _ parts i _ invariant_2 invariant_4 invariant_5 (by rw [hstep]; simp)
      (by rw [hstep]; exact PartRules.get_cons_zero _ _)
  | exact PartRules.suffix_step _ _ _ i _ invariant_5 hstep
  | exact require_3 i hn hr
  | (simp; done)
  | (have h10 := invariant_11 (part + 1).toNat (by omega)
     rw [Int.toNat_of_nonneg (by omega)] at h10
     rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]
     simp [invariant_2, hr, h10])
  | (intro p hp
     rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]
     have hx : ¬ (part + 1 = (p : Int)) := by omega
     simp [invariant_2, hx]
     rcases lt_or_eq_of_le (show (p : Int) ≤ part by omega) with h | h
     · exact invariant_10 p h
     · rw [h, invariant_9]; exact invariant_7)
  | (intro p hp
     rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]
     have hx : ¬ (part + 1 = (p : Int)) := by omega
     simp [invariant_2, hx]
     exact invariant_11 p (by omega))
  | (intro j hj hrj
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]; exact invariant_12 j h hrj
     · rw [h] at hrj; exact absurd hrj hr)
  | (intro j hj hnr
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]
       have := invariant_13 j h hnr
       omega
     · rw [h, ← invariant_2, PartRules.get_push_eq]; omega)
  | (intro j k hjk hk hj hk'
     rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega), PartRules.get_push_lt _ _ _ (by omega)]
       exact invariant_14 j k hjk h hj hk'
     · rw [h, PartRules.get_push_lt _ _ _ (by omega), ← invariant_2, PartRules.get_push_eq]
       have := invariant_13 j (by omega) hj
       omega)))

set_option hygiene false in
/-- The file fits the part, or the part holds no file yet: it joins the part, whose bytes grow by its size. -/
macro "same_part_step" : tactic => `(tactic| (
  have hn : i < names.size := h_loop.1
  have hs : i < sizes.size := h_loop.2
  have hr : ¬ Pure.ridesFirst names[i]! = true := by rw [← ensures_1]; exact if_cond
  have hc : ¬ (held = true ∧ budget < used + sizes[i]!) := by simpa using if_cond_1
  have hstep := PartRules.partsFrom_step names sizes budget i part used held hn hs
  rw [ite_eq_right_of_eq_false _ _ (eq_false hr), ite_eq_right_of_eq_false _ _ (eq_false hc)] at hstep
  first
  | (simp [invariant_2]; done)
  | exact PartRules.prefix_step _ _ parts i _ invariant_2 invariant_4 invariant_5 (by rw [hstep]; simp)
      (by rw [hstep]; exact PartRules.get_cons_zero _ _)
  | exact PartRules.suffix_step _ _ _ i _ invariant_5 hstep
  | (have h3 := require_3 i hn hr
     by_cases hh : held = true
     · exact not_lt.mp (fun h => hc ⟨hh, h⟩)
     · rw [invariant_8 hh]; omega)
  | (simp; done)
  | (rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]; simp [invariant_2, hr, invariant_9])
  | (intro p hp
     rw [PartRules.bytes_push names sizes parts _ _ (by omega) (by omega)]
     have hx : ¬ (part = (p : Int)) := by omega
     simp [invariant_2, hx]
     first | exact invariant_10 p hp | exact invariant_11 p hp)
  | (intro j hj hrj
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]; exact invariant_12 j h hrj
     · rw [h] at hrj; exact absurd hrj hr)
  | (intro j hj hnr
     rcases Nat.lt_succ_iff_lt_or_eq.mp hj with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega)]; exact invariant_13 j h hnr
     · rw [h, ← invariant_2, PartRules.get_push_eq]; omega)
  | (intro j k hjk hk hj hk'
     rcases Nat.lt_succ_iff_lt_or_eq.mp hk with h | h
     · rw [PartRules.get_push_lt _ _ _ (by omega), PartRules.get_push_lt _ _ _ (by omega)]
       exact invariant_14 j k hjk h hj hk'
     · rw [h, PartRules.get_push_lt _ _ _ (by omega), ← invariant_2, PartRules.get_push_eq]
       exact (invariant_13 j (by omega) hj).2)))

prove_correct partsOf by
  velvet_vcgen [partsOf] with expose_names
  all_goals (try (simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop))
  all_goals (try (simp only [Bool.and_eq_true, decide_eq_true_eq] at h_done_with))
  all_goals (try simp only [PartRules.natCast_eq] at *)
  all_goals (try simp only [PartRules.partFrom_eq] at *)
  all_goals (try assumption)
  all_goals (try omega)
  all_goals first
    | rider_step
    | next_part_step
    | same_part_step
    -- Before the first file: no part is given yet.
    | (simp; done)
    | (rw [PartRules.partsFrom_size names sizes budget require_1 0 0 0 false (Nat.zero_le _)]; simp)
    | exact PartRules.bytes_empty names sizes 0
    | (intro p _; exact PartRules.bytes_empty names sizes p)
    -- After the last file: every file has its part.
    | (intro j hj; exact invariant_4 j (by omega))
    | (intro j hj hr; exact invariant_12 j (by omega) hr)
    | (intro p
       rcases lt_trichotomy (p : Int) part with h | h | h
       · exact invariant_10 p h
       · rw [h, invariant_9]; exact invariant_7
       · rw [invariant_11 p h]; exact require_2)
    | (intro j k hjk hk hj hk'
       exact ⟨(invariant_13 j (by omega) hj).1, invariant_14 j k hjk (by omega) hj hk'⟩)
    | (simp only [Bool.and_eq_true, decide_eq_true_eq]; omega)

/-! The SPOTs: each split's parts are the split's rule's, computed by `partsCount`, with their bytes by `bytesCount`, and
each refused file is found by the three clauses of `firstTooLarge`'s contract. -/

set_option hygiene false in
/-- A SPOT of `partsOf`: its parts are `partsFrom`'s, computed, and so are their bytes. -/
macro "parts_spot" : tactic => `(tactic| (
  first
  | decide
  | (have ha := PartRules.eq_of_parts a _ _ ensures_1 (by simpa only [PartRules.partFrom_eq] using ensures_3) ensures_2
     subst ha
     rw [PartRules.partsFrom_count _ _ _ 8 0 0 0 false (by decide)] at *
     first
     | (rw [ensures_1_1, PartRules.partBytes_count _ _ _ _ 8 0 (by decide)]; decide)
     | decide)))

prove_correct spotThirdFileStartsAPart by
  velvet_vcgen [spotThirdFileStartsAPart] with expose_names
  all_goals parts_spot

prove_correct spotExactFitSharesAPart by
  velvet_vcgen [spotExactFitSharesAPart] with expose_names
  all_goals parts_spot

prove_correct spotNextPartFillsFromTheFile by
  velvet_vcgen [spotNextPartFillsFromTheFile] with expose_names
  all_goals parts_spot

prove_correct spotLicenseOutsideTheBudget by
  velvet_vcgen [spotLicenseOutsideTheBudget] with expose_names
  all_goals parts_spot

prove_correct spotRidersOnly by
  velvet_vcgen [spotRidersOnly] with expose_names
  all_goals parts_spot

prove_correct spotNoFiles by
  velvet_vcgen [spotNoFiles] with expose_names
  all_goals parts_spot

prove_correct spotEmptyFileFitsAFullPart by
  velvet_vcgen [spotEmptyFileFitsAFullPart] with expose_names
  all_goals parts_spot

prove_correct spotOnlyTheLicensesFolderRides by
  velvet_vcgen [spotOnlyTheLicensesFolderRides] with expose_names
  unfold Pure.spotOnlyTheLicensesFolderRides
  decide

set_option hygiene false in
/-- A SPOT of `firstTooLarge`: of the places up to the number of files, only the one the SPOT names meets its three
clauses: every file before it fits or rides first, and it is past the end or a file that splits by size and doesn't fit. -/
macro "too_large_spot" : tactic => `(tactic| (
  first
  | decide
  | (simp only [decide_eq_true_eq]
     have hb := ensures_2
     simp at hb
     rcases (show a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 by omega) with h | h | h | h <;> subst h <;>
       first
       | rfl
       | omega
       | exact absurd (ensures_4 (by decide)) (by decide)
       | exact absurd (ensures_3 1 (by decide)) (by decide))))

prove_correct spotTooLargeFileFound by
  velvet_vcgen [spotTooLargeFileFound] with expose_names
  all_goals too_large_spot

prove_correct spotFileAtTheBudgetFits by
  velvet_vcgen [spotFileAtTheBudgetFits] with expose_names
  all_goals too_large_spot

prove_correct spotLargeLicenseNotTooLarge by
  velvet_vcgen [spotLargeLicenseNotTooLarge] with expose_names
  all_goals too_large_spot
