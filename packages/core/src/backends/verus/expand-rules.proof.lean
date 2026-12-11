import «expand-rules.def»
import «expand-rules.spec»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false

open ExpandRules

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with (expose_names; try finish)

prove_correct isNameStart by
  velvet_vcgen [isNameStart] with (expose_names; try finish)

prove_correct isSpaceUnit by
  velvet_vcgen [isSpaceUnit] with (expose_names; try finish)

prove_correct countIn by
  velvet_vcgen [countIn] with (expose_names; try finish)

prove_correct wordRunEnd by
  velvet_vcgen [wordRunEnd] with (expose_names; try finish)

prove_correct wordRunEndOf by
  velvet_vcgen [wordRunEndOf] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.wordRunEnd]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct globOrRenameAt by
  velvet_vcgen [globOrRenameAt] with (expose_names; try finish)

prove_correct withoutTrailingColons by
  velvet_vcgen [withoutTrailingColons] with (expose_names; try finish)

prove_correct leavesFrom by
  velvet_vcgen [leavesFrom] with (expose_names; try finish)

prove_correct pathsFrom by
  velvet_vcgen [pathsFrom] with (expose_names; try finish)

prove_correct holdsBraceOrComma by
  velvet_vcgen [holdsBraceOrComma] with (expose_names; try finish)

prove_correct lastNonSpaceBefore by
  velvet_vcgen [lastNonSpaceBefore] with (expose_names; try finish)

prove_correct itemPlace by
  velvet_vcgen [itemPlace] with (expose_names; try finish)

prove_correct isItemKeyword by
  velvet_vcgen [isItemKeyword] with (expose_names; try finish)

prove_correct isItemQualifier by
  velvet_vcgen [isItemQualifier] with (expose_names; try finish)

prove_correct spacesFrom by
  velvet_vcgen [spacesFrom] with (expose_names; try finish)

prove_correct spacesEnd by
  velvet_vcgen [spacesEnd] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.spacesFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct closeParenAt by
  velvet_vcgen [closeParenAt] with (expose_names; try finish)

prove_correct closeParenFrom by
  velvet_vcgen [closeParenFrom] with (expose_names; try finish)
  all_goals
    try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2]
    conv_rhs => rw [Pure.closeParenAt]
    try dsimp only
    split_ifs <;> (try simp_all) <;> (try omega)

prove_correct qualifiedFrom by
  velvet_vcgen [qualifiedFrom] with (expose_names; try finish)

prove_correct headRead by
  velvet_vcgen [headRead] with (expose_names; try finish)

prove_correct macroPathEnd by
  velvet_vcgen [macroPathEnd] with (expose_names; try finish)

prove_correct headAt by
  velvet_vcgen [headAt] with (expose_names; try finish)

prove_correct later by
  velvet_vcgen [later] with (expose_names; try finish)

prove_correct headsFrom by
  velvet_vcgen [headsFrom] with (expose_names; try finish)

theorem lastNonSpace_zero (code : String) : Pure.lastNonSpaceBefore code 0 = "" := by
  rw [Pure.lastNonSpaceBefore]; simp

theorem lastNonSpace_pos (code : String) (back : Nat) (h : 0 < back) :
    Pure.lastNonSpaceBefore code back =
      if Pure.isSpaceUnit (JSString.slice code (↑back - 1) ↑back) then Pure.lastNonSpaceBefore code (back - 1)
      else JSString.slice code (↑back - 1) ↑back := by
  conv_lhs => rw [Pure.lastNonSpaceBefore]
  have : back ≠ 0 := by omega
  simp [this]

prove_correct itemPlaceOf by
  velvet_vcgen [itemPlaceOf] with (expose_names; try finish)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_lt, Nat.le_zero] at *)
  · rw [Pure.itemPlace]
    have hl : last = Pure.lastNonSpaceBefore code «at» := by
      by_cases h : last = ""
      · rw [← invariant_1 h, h_done_with, lastNonSpace_zero, h]
      · exact invariant_2 h
    rw [← hl]
    simp [Bool.decide_or, Bool.or_assoc]
  all_goals
    try intro hc
    first
      | exact lastNonSpace_zero code
      | (rw [← invariant_1 (by first | assumption | (by_contra hne; have := invariant_3 hne; omega)), lastNonSpace_pos code back h_loop]; simp_all)
      | (rw [lastNonSpace_zero]; rw [← invariant_1 (by by_contra hne; have := invariant_3 hne; omega), lastNonSpace_pos code back h_loop]; simp_all)
      | simp_all [lastNonSpace_zero]
      | omega
  all_goals (try exact lastNonSpace_zero code)

prove_correct qualifiedEnd by
  velvet_vcgen [qualifiedEnd] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_loop h_done_with if_cond
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.qualifiedFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct macroPathEndOf by
  velvet_vcgen [macroPathEndOf] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_loop h_done_with if_cond
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.macroPathEnd]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct headReadOf by
  velvet_vcgen [headReadOf] with (expose_names; try finish)
  all_goals (rw [Pure.headRead]; split_ifs <;> simp_all <;> (try split_ifs) <;> (try simp_all) <;> (try omega))

prove_correct headAtOf by
  velvet_vcgen [headAtOf] with (expose_names; try finish)
  all_goals (rw [Pure.headAt]; subst require_1; split_ifs <;> (try simp_all) <;> (try grind))

prove_correct globsOrRenames by
  velvet_vcgen [globsOrRenames] with (expose_names; try finish)
  all_goals
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    rw [exists_lt_succ_iff (P := fun k => Pure.globOrRenameAt use k name = true), ← invariant_2]
    rw [Pure.globOrRenameAt]
    subst_vars
    (try split_ifs at *) <;> simp_all

prove_correct matchedInOrder by
  velvet_vcgen [matchedInOrder] with (expose_names; try finish)
  all_goals (try simp only [Std.HashMap.get!_eq_getElem!] at *)
  all_goals (try dsimp only at *)
  all_goals first
    | (intro key; simp [countIn_zero]; done)
    | (apply count_step_up <;> assumption)
    | (apply count_start <;> assumption)
    | (apply count_step_down <;> assumption)
    | (apply count_step_keep <;> assumption)
    | (apply push_forall (P := fun j b => (b = true ↔ Pure.countIn verifier verifier[j]! j < Pure.countIn plain verifier[j]! plain.size))
       · exact invariant_4
       · exact invariant_6
       · have hv := invariant_5 verifier[i]!
         simp only [Int.ofNat_eq_natCast, Nat.cast_ofNat] at hv if_cond ⊢
         simp only [true_iff, Bool.false_eq_true, false_iff, not_lt]
         omega)

prove_correct compiledOutCounts by
  velvet_vcgen [compiledOutCounts] with (expose_names; try finish)
  all_goals (try simp only [Std.HashMap.get!_eq_getElem!] at *)
  all_goals (try dsimp only at *)
  all_goals first
    | (intro key; simp [countIn_zero]; done)
    | (apply count_step_up <;> assumption)
    | (apply count_start <;> assumption)
    | (apply count_step_down <;> assumption)
    | (apply count_step_keep <;> assumption)
    | (apply reported_step <;> assumption)
    | (apply reported_keep <;> assumption)
    | (apply counts_push_new <;> assumption)
    | (apply counts_push_seen <;> assumption)
    | (intro j hj; omega)
    | (intro key; have hk : i = verifier.size := by omega
       subst hk; exact invariant_4 key)
    | skip

set_option maxHeartbeats 4000000 in
prove_correct useTreePaths by
  velvet_vcgen [useTreePaths] with (expose_names; try finish)
  all_goals (try intro hs)
  -- The last push's test of the prefixes' length always holds, by the loop's first invariant.
  all_goals (try (have hpos : 0 < prefixes.size := by omega
                  simp only [hpos, decide_true, Bool.and_true] at if_cond))
  all_goals first
    | (guard_hyp h_loop
       rw [← invariant_2 (by simp_all; done)]
       have hi : i < tree.length := by simp_all; done
       have h0 : 0 < prefixes.size := by omega
       try subst a
       try subst_vars
       first
         | (rw [pathsFrom_open tree i prefixes _ hi]; all_goals (simp_all; done))
         | (rw [pathsFrom_char tree i prefixes _ hi]; all_goals (simp_all; done))
         | (rw [pathsFrom_comma tree i prefixes _ hi]
            all_goals ((try simp only [Array.push_eq_append, Array.append_assoc] at *); simp_all; done))
         | (rw [pathsFrom_close tree i prefixes _ hi]
            all_goals ((try simp only [h0, ↓reduceIte, Array.push_eq_append, Array.append_assoc] at *); simp_all; done))
         | (rw [pathsFrom_close_root tree i prefixes _ hi]
            all_goals ((try simp only [Array.push_eq_append] at *); simp_all; done)))
    | (guard_hyp h_done_with
       rcases Bool.eq_false_or_eq_true stopped with hst | hst
       · first
           | exact invariant_3 hst
           | (rw [← useTree_size]; congr 1; exact invariant_3 hst)
           | (apply brace_of_eq tree; exact invariant_3 hst)
           | (simp_all; done)
       · have h2 := invariant_2 (by simp [hst])
         have hend : ¬i < tree.length := by intro hlt; simp_all
         first
           | (rw [← h2, pathsFrom_end tree i prefixes segment hend]; simp_all; done)
           | (rw [← useTree_size, ← h2, pathsFrom_end tree i prefixes segment hend]; simp_all; done)
           | (apply brace_of_eq tree; rw [← h2, pathsFrom_end tree i prefixes segment hend]; simp_all; done))
    | skip

set_option maxHeartbeats 4000000 in
prove_correct itemHeads by
  velvet_vcgen [itemHeads] with (expose_names)
  all_goals first
    | (simp; done)
    | omega
    | (guard_hyp h_loop
       subst_vars
       rw [← invariant_1]
       conv => rhs; arg 2; rw [Pure.headsFrom]
       simp only [show ¬«at» ≥ code.length by omega, ↓reduceIte]
       simp_all
       all_goals (split_ifs <;> first | omega | rfl | (simp only [Array.push_eq_append, Array.append_assoc]; done))
       done)
    | (guard_hyp h_done_with
       have h3 : heads = Pure.headsFrom code 0 := by
         rw [← invariant_1, headsFrom_end code «at» h_done_with]; simp
       first
         | exact h3
         | (rw [h3]; intro p hp; exact (headsFrom_sound code code.length 0 (by omega) p hp).2)
         | (rw [h3]; exact headsFrom_sorted code code.length 0 (by omega)))

prove_correct spotMatchedInOrder by
  velvet_vcgen [spotMatchedInOrder] with (expose_names; try finish)
  all_goals first
    | (rw [ensures_2 0 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 1 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 2 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 3 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 4 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)

prove_correct spotCompiledOutCounts by
  velvet_vcgen [spotCompiledOutCounts] with (expose_names; try finish)
  all_goals first
    | (rw [ensures_1]; rfl)
    | (rw [ensures_2 0 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 1 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 2 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 3 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 4 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)

prove_correct spotVerifierSurplusZero by
  velvet_vcgen [spotVerifierSurplusZero] with (expose_names; try finish)
  all_goals first
    | (rw [ensures_1]; rfl)
    | (rw [ensures_2 0 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)
    | (rw [ensures_2 1 (by decide)]; simp (config := { decide := true }) [Pure.countIn]; done)

prove_correct spotGlobImported by
  velvet_vcgen [spotGlobImported] with (expose_names; try finish)
  exact ensures_1.mpr ⟨11, by decide, by simp (config := { decide := true }) [Pure.globOrRenameAt, Pure.isNameChar, Pure.wordRunEnd]⟩

prove_correct spotRenamed by
  velvet_vcgen [spotRenamed] with (expose_names; try finish)
  exact ensures_1.mpr ⟨11, by decide, by simp (config := { decide := true }) [Pure.globOrRenameAt, Pure.isNameChar, Pure.wordRunEnd]⟩

prove_correct spotLongerNameKept by
  velvet_vcgen [spotLongerNameKept] with (expose_names; try finish)
  cases h : a
  · rfl
  · obtain ⟨j, hj, hg⟩ := ensures_1.mp h
    have hcases : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 ∨ j = 8 ∨ j = 9 ∨ j = 10 ∨ j = 11 ∨ j = 12 ∨ j = 13 ∨ j = 14 ∨ j = 15 ∨ j = 16 ∨ j = 17 ∨ j = 18 ∨ j = 19 ∨ j = 20 ∨ j = 21 ∨ j = 22 := by
      have hlen : "use crate::myroutes::*;".length = 23 := by decide
      rw [hlen] at hj
      omega
    rcases hcases with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := { decide := true }) [Pure.globOrRenameAt, Pure.isNameChar, Pure.wordRunEnd] at hg

prove_correct spotRenamedPathKept by
  velvet_vcgen [spotRenamedPathKept] with (expose_names; try finish)
  cases h : a
  · rfl
  · obtain ⟨j, hj, hg⟩ := ensures_1.mp h
    have hcases : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 ∨ j = 8 ∨ j = 9 ∨ j = 10 ∨ j = 11 ∨ j = 12 ∨ j = 13 ∨ j = 14 ∨ j = 15 ∨ j = 16 ∨ j = 17 ∨ j = 18 ∨ j = 19 ∨ j = 20 ∨ j = 21 ∨ j = 22 ∨ j = 23 ∨ j = 24 ∨ j = 25 := by
      have hlen : "use crate::routes as r::x;".length = 26 := by decide
      rw [hlen] at hj
      omega
    rcases hcases with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := { decide := true }) [Pure.globOrRenameAt, Pure.isNameChar, Pure.wordRunEnd] at hg

set_option maxHeartbeats 4000000 in
prove_correct spotUseTreePaths by
  velvet_vcgen [spotUseTreePaths] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.pathsFrom, Pure.withoutTrailingColons])

set_option maxHeartbeats 4000000 in
prove_correct spotUseTreeEnds by
  velvet_vcgen [spotUseTreeEnds] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.pathsFrom, Pure.withoutTrailingColons])

set_option maxHeartbeats 40000000 in
prove_correct spotItemHeads by
  velvet_vcgen [spotItemHeads] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.headsFrom, Pure.headRead, Pure.headAt, Pure.qualifiedFrom, Pure.macroPathEnd, Pure.spacesFrom, Pure.closeParenAt, Pure.wordRunEnd, Pure.itemPlace, Pure.lastNonSpaceBefore, Pure.isItemKeyword, Pure.isItemQualifier, Pure.isNameChar, Pure.isNameStart, Pure.isSpaceUnit, Pure.later])

set_option maxHeartbeats 40000000 in
prove_correct spotQualifiedMacroHead by
  velvet_vcgen [spotQualifiedMacroHead] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.headsFrom, Pure.headRead, Pure.headAt, Pure.qualifiedFrom, Pure.macroPathEnd, Pure.spacesFrom, Pure.closeParenAt, Pure.wordRunEnd, Pure.itemPlace, Pure.lastNonSpaceBefore, Pure.isItemKeyword, Pure.isItemQualifier, Pure.isNameChar, Pure.isNameStart, Pure.isSpaceUnit, Pure.later])

set_option maxHeartbeats 40000000 in
prove_correct spotConstItem by
  velvet_vcgen [spotConstItem] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.headsFrom, Pure.headRead, Pure.headAt, Pure.qualifiedFrom, Pure.macroPathEnd, Pure.spacesFrom, Pure.closeParenAt, Pure.wordRunEnd, Pure.itemPlace, Pure.lastNonSpaceBefore, Pure.isItemKeyword, Pure.isItemQualifier, Pure.isNameChar, Pure.isNameStart, Pure.isSpaceUnit, Pure.later])

set_option maxHeartbeats 40000000 in
prove_correct spotNotAtPlace by
  velvet_vcgen [spotNotAtPlace] with (expose_names; try finish)
  all_goals (rw [ensures_3]; simp (config := { decide := true }) [Pure.headsFrom, Pure.headRead, Pure.headAt, Pure.qualifiedFrom, Pure.macroPathEnd, Pure.spacesFrom, Pure.closeParenAt, Pure.wordRunEnd, Pure.itemPlace, Pure.lastNonSpaceBefore, Pure.isItemKeyword, Pure.isItemQualifier, Pure.isNameChar, Pure.isNameStart, Pure.isSpaceUnit, Pure.later])
