import «graph-rules.def»
import «graph-rules.spec»

set_option velvet.semantics.termination "total"

open GraphRules

prove_correct milestoneStatus by
  velvet_vcgen [milestoneStatus] with (expose_names; try finish)
  all_goals (unfold Pure.milestoneStatus; split_ifs <;> simp_all <;> omega)

prove_correct isJump by
  velvet_vcgen [isJump] with (expose_names; try finish)
  all_goals (unfold Pure.isJump; simp)

prove_correct jumpsInto by
  velvet_vcgen [jumpsInto] with finish

prove_correct jumpsOutOf by
  velvet_vcgen [jumpsOutOf] with finish

prove_correct redoneCount by
  velvet_vcgen [redoneCount] with (expose_names; try finish)
  all_goals first
    | exact (jumpsInto_zero ms legal m).symm
    | (rw [jumpsInto_succ ms legal m k h_loop]; simp only [Pure.isJump] at *; split_ifs <;> simp_all <;> omega)

prove_correct leftCount by
  velvet_vcgen [leftCount] with (expose_names; try finish)
  all_goals first
    | exact (jumpsOutOf_zero ms legal m).symm
    | (rw [jumpsOutOf_succ ms legal m k h_loop]; simp only [Pure.isJump] at *; split_ifs <;> simp_all <;> omega)

prove_correct foldStart by
  velvet_vcgen [foldStart] with (expose_names; try finish)
  all_goals simp only [shownJumps] at *
  all_goals first
    | omega
    | (rw [jumpsOutOf_zero]; split_ifs <;> omega)
    | exact (jumpsOutOf_zero ms legal m).symm
    | (have hn : ¬ (Pure.isJump ms legal k = true ∧ ms[k - 1]! = m) := by
         rintro ⟨hj, hm⟩
         apply if_cond_1
         simp only [Pure.isJump, decide_eq_true_eq] at hj
         simp only [Bool.and_eq_true, decide_eq_true_eq]
         exact ⟨⟨⟨hj.1, hj.2.2.2.1⟩, hj.2.2.2.2⟩, hm⟩
       rw [jumpsOutOf_succ ms legal m k h_loop, if_neg hn]
       omega)
    | (rw [jumpsOutOf_succ ms legal m k h_loop]
       simp only [Pure.isJump, Bool.and_eq_true, decide_eq_true_eq] at *
       split_ifs <;> simp_all <;> omega)
    | (have hk : k = ms.size := by omega
       subst hk
       have hf := invariant_6.mpr (by omega)
       have hs := invariant_7 hf
       first
         | omega
         | (split_ifs <;> omega)
         | (intro _; exact ⟨hs.1, by omega, hs.2.2.1, hs.2.2.2.1⟩))
    | exact foldStart_found ms legal m a seen k found h_loop require_1 if_cond_1 if_cond_2 invariant_5

prove_correct roundStart by
  velvet_vcgen [roundStart] with (expose_names; try finish)
  all_goals first
    | exact roundStart_le ms legal n
    | exact roundStart_le_size ms legal n
    | (intro h
       have hp := roundStart_planning ms legal n h
       have := roundStart_le_size ms legal n
       have := roundStart_le_legal ms legal n
       simp_all)
    | (intro k hn hl hr hk _ _
       rcases roundStart_after ms legal n k hn hl hr hk with h | h
       · left; omega
       · right; simp [h])
    | (intro h; exact roundStart_outside ms legal n h)

prove_correct repairsBetween by
  velvet_vcgen [repairsBetween] with finish

prove_correct lastTryIn by
  velvet_vcgen [lastTryIn] with finish

prove_correct lastTry by
  velvet_vcgen [lastTry] with (expose_names; try finish)
  all_goals first
    | exact (lastTryIn_zero flags tries).symm
    | (rw [lastTryIn_succ flags tries k h_loop (by omega)]; simp_all)

prove_correct repairCount by
  velvet_vcgen [repairCount] with (expose_names; try finish)
  all_goals first
    | exact (roundStart_zero ms legal).symm
    | exact (repairsBetween_self repairs start).symm
    | (subst invariant_2; have := roundStart_le ms legal i; omega)
    | (rw [roundStart_succ ms legal i h_loop (by omega)]; simp_all)
    | (rw [repairsBetween_succ repairs start k invariant_3 (by omega)]; simp_all)





prove_correct spotFirstEntryNotRedone by
  velvet_vcgen [spotFirstEntryNotRedone] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotFirstEntryNotRedone, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotEqualMilestonesNotRedone by
  velvet_vcgen [spotEqualMilestonesNotRedone] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotEqualMilestonesNotRedone, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotJumpsLandingOnMilestone by
  velvet_vcgen [spotJumpsLandingOnMilestone] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotJumpsLandingOnMilestone, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotSingleEntryNotLeft by
  velvet_vcgen [spotSingleEntryNotLeft] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotSingleEntryNotLeft, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotEqualMilestonesNotLeft by
  velvet_vcgen [spotEqualMilestonesNotLeft] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotEqualMilestonesNotLeft, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotJumpsLeavingMilestone by
  velvet_vcgen [spotJumpsLeavingMilestone] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotJumpsLeavingMilestone, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotThreeJumpsDoNotFold by
  velvet_vcgen [spotThreeJumpsDoNotFold] with (expose_names)
  all_goals simp [shownJumps] at *
  all_goals (
    have h : Pure.jumpsOutOf #[0, 1, 2, 1, 2, 1, 2, 1] #[true, true, true, true, true, true, true, true] 2 8 = 3 := by simp [Pure.jumpsOutOf, Pure.isJump]
    simp [h] at ensures_3
    omega)

prove_correct spotFourJumpsFoldToThirdMostRecent by
  velvet_vcgen [spotFourJumpsFoldToThirdMostRecent] with (expose_names)
  all_goals simp [shownJumps] at *
  all_goals (
    have h : Pure.jumpsOutOf #[0, 2, 1, 2, 1, 2, 1, 0, 2, 1] #[true, true, true, true, true, true, true, true, true, true] 2 10 = 4 := by simp [Pure.jumpsOutOf, Pure.isJump]
    simp [h] at ensures_2 ensures_4
    have ha : a = 0 ∨ a = 1 ∨ a = 2 ∨ a = 3 ∨ a = 4 ∨ a = 5 ∨ a = 6 ∨ a = 7 ∨ a = 8 ∨ a = 9 ∨ a = 10 := by omega
    rcases ha with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> first | rfl | (simp [Pure.jumpsOutOf, Pure.isJump] at ensures_2 ensures_4; done))

prove_correct spotRepairsAfterLastPlanningEntry by
  velvet_vcgen [spotRepairsAfterLastPlanningEntry] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotRepairsAfterLastPlanningEntry, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotRepairsWithoutPlanning by
  velvet_vcgen [spotRepairsWithoutPlanning] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotRepairsWithoutPlanning, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotCodeEntryIsNotPlanning by
  velvet_vcgen [spotCodeEntryIsNotPlanning] with (expose_names; try finish)
  all_goals first
    | (simp only [Pure.spotCodeEntryIsNotPlanning, Pure.milestoneStatus]; decide)
    | (simp_all [Pure.jumpsInto, Pure.jumpsOutOf, Pure.isJump, Pure.roundStart, Pure.repairsBetween, shownJumps])

prove_correct spotRefusedMoveNotRedone by
  velvet_vcgen [spotRefusedMoveNotRedone] with (expose_names; try finish)
  all_goals (simp_all [Pure.jumpsInto, Pure.isJump, Pure.lastTryIn])

prove_correct spotAllowedMoveRedone by
  velvet_vcgen [spotAllowedMoveRedone] with (expose_names; try finish)
  all_goals (simp_all [Pure.jumpsInto, Pure.isJump, Pure.lastTryIn])

prove_correct spotTriesAfterRestart by
  velvet_vcgen [spotTriesAfterRestart] with (expose_names; try finish)
  all_goals (simp_all [Pure.jumpsInto, Pure.isJump, Pure.lastTryIn])

prove_correct spotNoTries by
  velvet_vcgen [spotNoTries] with (expose_names; try finish)
  all_goals (simp_all [Pure.jumpsInto, Pure.isJump, Pure.lastTryIn])


prove_correct reentryStart by
  velvet_vcgen [reentryStart] with finish

prove_correct loopStart by
  velvet_vcgen [loopStart] with finish

prove_correct lastTryFrom by
  velvet_vcgen [lastTryFrom] with finish

prove_correct flagsBetween by
  velvet_vcgen [flagsBetween] with finish

prove_correct sameMove by
  velvet_vcgen [sameMove] with finish

prove_correct atMilestone by
  velvet_vcgen [atMilestone] with finish

prove_correct shownTries by
  velvet_vcgen [shownTries] with finish

prove_correct triesWords by
  velvet_vcgen [triesWords] with finish

prove_correct foldKey by
  velvet_vcgen [foldKey] with (expose_names)
  all_goals (subst_vars; exact (foldKey_text _ _).symm)

prove_correct sameMovesBefore by
  velvet_vcgen [sameMovesBefore] with finish

prove_correct movesOutOf by
  velvet_vcgen [movesOutOf] with finish

prove_correct shownMoves by
  velvet_vcgen [shownMoves] with finish

prove_correct foldedMoves by
  velvet_vcgen [foldedMoves] with finish

prove_correct itemCount by
  velvet_vcgen [itemCount] with finish

prove_correct itemAt by
  velvet_vcgen [itemAt] with finish

prove_correct isMilestoneItem by
  velvet_vcgen [isMilestoneItem] with finish

prove_correct isFoldItem by
  velvet_vcgen [isFoldItem] with finish

prove_correct isMoveItem by
  velvet_vcgen [isMoveItem] with finish

prove_correct itemsBetween by
  velvet_vcgen [itemsBetween] with finish

prove_correct holdsEntry by
  velvet_vcgen [holdsEntry] with finish

prove_correct holdsNumber by
  velvet_vcgen [holdsNumber] with finish

prove_correct isSetupItem by
  velvet_vcgen [isSetupItem] with finish

prove_correct isQuickItem by
  velvet_vcgen [isQuickItem] with finish

prove_correct isMoveKind by
  velvet_vcgen [isMoveKind] with (expose_names)
  all_goals (subst_vars; exact (isMoveKind_kinds _).symm)

prove_correct stepsFrom by
  velvet_vcgen [stepsFrom] with finish

prove_correct statusFrom by
  velvet_vcgen [statusFrom] with finish

prove_correct groupStatus by
  velvet_vcgen [groupStatus] with finish

prove_correct groupAt by
  velvet_vcgen [groupAt] with finish

prove_correct isGroup by
  velvet_vcgen [isGroup] with finish

prove_correct milestoneEntries by
  velvet_vcgen [milestoneEntries] with (expose_names; try finish)
  all_goals (try simp only [Array.size_push] at *)
  all_goals (try (simp [atMilestone_zero]; done))
  all_goals first
    | (simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
       rw [atMilestone_succ ms index k h_loop, if_pos if_cond.1]
       first
         | (push_cast; omega)
         | (simp only [Nat.cast_add, Nat.cast_one, invariant_2]; done)
         | (exact_mod_cast congrArg (· + 1) invariant_2))
    | (rw [atMilestone_succ ms index k h_loop]
       have hm : ¬ ms[k]! = index := by
         intro hm; apply if_cond; simp only [Bool.and_eq_true, decide_eq_true_eq]; exact ⟨hm, by omega⟩
       rw [if_neg hm]; try omega; done)
    | (intro j hj hmj
       by_cases hjk : j < k
       · first | exact holdsNumber_push (invariant_3 j hjk hmj) | exact invariant_3 j hjk hmj
       · have hjk' : j = k := by omega
         subst hjk'
         first
           | (simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
              rw [← invariant_2]
              first
                | exact holdsNumber_push_at if_cond.2
                | (have h := holdsNumber_push_at (xs := out) if_cond.2; exact_mod_cast h))
           | (exfalso; apply if_cond; simp only [Bool.and_eq_true, decide_eq_true_eq]; exact ⟨hmj, by omega⟩))

prove_correct jumpsBefore by
  velvet_vcgen [jumpsBefore] with finish

prove_correct moveAt by
  velvet_vcgen [moveAt] with finish

prove_correct allMoves by
  velvet_vcgen [allMoves] with (expose_names; try finish)
  all_goals (try simp only [Array.size_push] at *)
  all_goals (try (simp [jumpsBefore_zero]; done))
  all_goals first
    | (rw [jumpsBefore_succ ms legal k h_loop]
       have hj : Pure.isJump ms legal k = true := by
         simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
         simp only [Pure.isJump, decide_eq_true_eq]; exact ⟨if_cond.1.1, h_loop, by omega, if_cond.1.2, if_cond.2⟩
       simp [hj, invariant_2])
    | (rw [jumpsBefore_succ ms legal k h_loop]
       have hj : ¬ Pure.isJump ms legal k = true := by
         intro hj; apply if_cond
         simp only [Pure.isJump, decide_eq_true_eq] at hj
         simp only [Bool.and_eq_true, decide_eq_true_eq]; exact ⟨⟨hj.1, hj.2.2.2.1⟩, hj.2.2.2.2⟩
       simp [hj, invariant_2])
    | (intro j hjk1 hj1 hj2 hj3
       by_cases hjk : j < k
       · obtain ⟨h1, h2, h3, h4⟩ := invariant_3 j hjk hj1 hj2 hj3
         refine ⟨by omega, ?_, ?_, ?_⟩ <;> rw [moveAt_push_lt _ _ _ h1] <;> assumption
       · have hjk' : j = k := by omega
         subst hjk'
         refine ⟨by omega, ?_, ?_, ?_⟩ <;> rw [moveAt_push_at _ _ _ invariant_2.symm])
    | (intro j hjk1 hj1 hj2 hj3
       by_cases hjk : j < k
       · exact invariant_3 j hjk hj1 hj2 hj3
       · have hjk' : j = k := by omega
         subst hjk'
         exfalso; apply if_cond
         simp only [Pure.isJump, decide_eq_true_eq] at hj3
         simp only [Bool.and_eq_true, decide_eq_true_eq]; exact ⟨⟨hj3.1, hj3.2.2.2.1⟩, hj3.2.2.2.2⟩)
    | (have hk : k = ms.size := by omega
       subst hk
       first
         | exact invariant_2
         | (intro j hj1 hj2 hj3; exact invariant_3 j hj2 hj1 hj2 hj3)
         | (intro j hj1 hj2 hj3 hj4; exact invariant_3 j (by omega) hj2 hj3 hj4))

prove_correct planningRoundStart by
  velvet_vcgen [planningRoundStart] with (expose_names; try finish)
  all_goals first
    | exact (roundStart_zero ms legal).symm
    | (rw [roundStart_succ_short ms legal i (by omega)])
    | (rw [roundStart_succ ms legal i h_loop (by omega)]; simp_all)

prove_correct reentry by
  velvet_vcgen [reentry] with (expose_names; try finish)
  all_goals first
    | exact (reentryStart_zero ms legal steps).symm
    | (rw [reentryStart_succ_short ms legal steps i (by simp only [Bool.or_eq_true, decide_eq_true_eq] at if_cond; omega)])
    | (have hl : i < legal.size ∧ i < steps.size := by
         simp only [Bool.or_eq_true, decide_eq_true_eq, not_or, not_le] at if_cond; omega
       rw [reentryStart_succ ms legal steps i h_loop hl.1 hl.2]
       simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
       first
         | (rw [if_pos (by tauto)])
         | (rw [if_neg (by tauto)]; exact invariant_2))

prove_correct lastTryAfter by
  velvet_vcgen [lastTryAfter] with (expose_names; try finish)
  all_goals first
    | exact (lastTryFrom_zero flags tries «from»).symm
    | (rw [lastTryFrom_succ flags tries «from» k h_loop (by omega)]; split_ifs <;> simp_all <;> omega)

prove_correct flagsAfter by
  velvet_vcgen [flagsAfter] with (expose_names; try finish)
  all_goals first
    | exact (flagsBetween_zero flags «from»).symm
    | (rw [flagsBetween_succ flags «from» k h_loop]; split_ifs <;> simp_all <;> omega)

set_option maxHeartbeats 1600000 in
prove_correct milestoneItem by
  velvet_vcgen [milestoneItem] with (expose_names)
  all_goals (try (split_ifs <;> omega))
  all_goals (try (simp only [Pure.holdsEntry]; exact ensures_2_1))
  all_goals (have hs := milestoneStatus_eq ensures_1 ensures_2 ensures_3 ensures_4)
  all_goals (subst_vars; try simp only [Pure.isMilestoneItem, Pure.triesWords, Pure.shownTries, Pure.loopStart, decide_eq_true_eq, Bool.and_eq_true, Bool.decide_or])
  all_goals (repeat' apply And.intro)
  all_goals first
    | trivial
    | rfl
    | (simp only [Bool.or_eq_true, decide_eq_true_eq, gt_iff_lt, and_assoc]; done)
    | (simp only [if_cond, ↓reduceIte, and_assoc, Bool.or_eq_true, decide_eq_true_eq, gt_iff_lt]; done)
    | (simp (config := { decide := true }) only [if_cond, ↓reduceIte, and_assoc, Bool.or_eq_true, decide_eq_true_eq, gt_iff_lt, true_and, and_true, and_false, false_and, true_or, or_false, false_or]; done)
    | (simp (config := { decide := true }) only [↓reduceIte, and_assoc, Bool.or_eq_true, decide_eq_true_eq, gt_iff_lt, true_and, and_true, and_false, false_and, true_or, or_false, false_or]; done)

prove_correct sameMoves by
  velvet_vcgen [sameMoves] with (expose_names; try finish)
  all_goals (try simp only [Int.ofNat_eq_natCast] at *)
  all_goals (try exact (sameMovesBefore_zero ms legal steps ats m k).symm)
  all_goals (try (have hn : n = k := by simp at h_done_with; omega
                  subst hn; exact invariant_3))
  all_goals (simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
             rw [sameMovesBefore_succ ms legal steps ats m k n h_loop.2]
             subst invariant_3)
  all_goals (simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond)
  all_goals (
    have hiff : (Pure.isJump ms legal n = true ∧ ms[n - 1]! = m ∧ Pure.sameMove steps ats n k = true) ↔
        ((((((((((((1 ≤ n ∧ n < legal.size) ∧ legal[n]! = true) ∧ ms[n]! < ms[n - 1]!) ∧ ms[n - 1]! = m) ∧ n < steps.size) ∧
          n < ats.size) ∧ 1 ≤ k) ∧ k < steps.size) ∧ k < ats.size) ∧ steps[n - 1]! = steps[k - 1]!) ∧ steps[n]! = steps[k]!) ∧
          ats[n]! = ats[k]!) := by
      simp only [Pure.isJump, Pure.sameMove, decide_eq_true_eq, Bool.and_eq_true]
      have := h_loop.2
      constructor <;> intro h <;> tauto
    first
      | (rw [if_pos (hiff.mpr if_cond)])
      | (rw [if_neg (fun h => if_cond (hiff.mp h))]; simp))

set_option maxHeartbeats 1600000 in
prove_correct moveItems by
  velvet_vcgen [moveItems] with (expose_names)
  all_goals (try simp only [foldKey_text] at *)
  all_goals (try simp only [Array.size_push, Int.ofNat_eq_natCast] at *)
  all_goals (try simp only [natCast_int] at *)
  all_goals (try have hA := fold_at_start ms legal m a ensures_2 ensures_3)
  all_goals (have hF0 := foldedMoves_nonneg ms legal m; have hFle := foldedMoves_le ms legal m)
  all_goals (try (omega; done))
  all_goals first
    | (
      first
        | (rw [jumpsOutOf_zero, show (Array.mk ([] : List Int)).size = 0 from rfl]; split_ifs <;> omega)
        | (simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
           obtain ⟨⟨⟨⟨⟨h1, h2⟩, h3⟩, h4⟩, h5⟩, h6⟩ := if_cond
           have hj : Pure.isJump ms legal k = true := by
             simp only [Pure.isJump, decide_eq_true_eq]; exact ⟨h1, h_loop, by omega, h3, h4⟩
           have hs := jumpsOutOf_step ms legal m k h_loop
           rw [if_pos ⟨hj, h5⟩] at hs
           have hb := (before_start ms legal m a k ensures_1 h_loop hj h5).mp h6
           first
             | (rw [hs]; split_ifs at invariant_2 ⊢ <;> push_cast <;> omega)
             | (intro i hi hi1 hi2 hi3 hi4 hi5
                by_cases hik : i < k
                · exact holdsNumber_push (invariant_3 i hik hi1 hi2 hi3 hi4 hi5)
                · have hik' : i = k := by omega
                  subst hik'
                  have hp : Pure.jumpsOutOf ms legal m i = (older.size : Int) := by split_ifs at invariant_2 <;> omega
                  rw [hp]; exact holdsNumber_push_at (by omega)))
        | (have hs := jumpsOutOf_step ms legal m k h_loop
           by_cases hc : Pure.isJump ms legal k = true ∧ ms[k - 1]! = m
           · rw [if_pos hc] at hs
             have hj := hc.1
             simp only [Pure.isJump, decide_eq_true_eq] at hj
             have hka : ¬ k < a := by
               intro hka; apply if_cond; simp only [Bool.and_eq_true, decide_eq_true_eq]
               exact ⟨⟨⟨⟨⟨by omega, by omega⟩, hj.2.2.2.1⟩, hj.2.2.2.2⟩, hc.2⟩, hka⟩
             have hb : ¬ Pure.jumpsOutOf ms legal m k < Pure.jumpsOutOf ms legal m a :=
               fun h => hka ((before_start ms legal m a k ensures_1 h_loop hc.1 hc.2).mpr h)
             first
               | (rw [hs]; split_ifs at invariant_2 ⊢ <;> omega)
               | (intro i hi hi1 hi2 hi3 hi4 hi5
                  by_cases hik : i < k
                  · exact invariant_3 i hik hi1 hi2 hi3 hi4 hi5
                  · have hik' : i = k := by omega
                    subst hik'; omega)
           · rw [if_neg hc] at hs
             first
               | (rw [hs, Int.add_zero]; exact invariant_2)
               | (intro i hi hi1 hi2 hi3 hi4 hi5
                  by_cases hik : i < k
                  · exact invariant_3 i hik hi1 hi2 hi3 hi4 hi5
                  · have hik' : i = k := by omega
                    subst hik'; exact absurd ⟨hi3, hi4⟩ hc))
      )
    | (
      have hk : k = ms.size := by omega
      subst hk
      have hO : (older.size : Int) = Pure.foldedMoves ms legal m := by split_ifs at invariant_2 <;> omega
      first
        -- the second loop starts
        | (rw [jumpsOutOf_zero]; split_ifs <;> simp_all <;> omega)
        | (intro hpos
           rw [itemAt_push_at _ _ 0 (by simp)]
           subst ensures_1_1
           simp only [Pure.isFoldItem, decide_eq_true_eq, Bool.and_eq_true]
           rw [← hO]
           repeat' apply And.intro
           all_goals first | trivial | rfl | (simp only [Nat.cast_eq_one]; rfl))
        | (intro hpos; omega)
        | (intro k' h1 h2 h3 h4 h5
           rw [itemAt_push_at _ _ 0 (by simp)]
           simp only [Pure.holdsEntry]
           exact invariant_3 k' (by omega) h1 h2 h3 h4 h5)
        | (intro k' h1 h2 h3 h4 h5
           have := jumpsOutOf_nonneg ms legal m k'
           omega)
        -- the second loop ends
        | (have hj := h_done_with_1
           have hj' : j = ms.size := by omega
           subst hj'
           first
             | (have hS := shownMoves_eq ms legal m «open»
                rw [← hS] at invariant_5
                split_ifs at invariant_5 ⊢ <;> omega)
             | exact invariant_6
             | exact invariant_7
             | (intro k h1 h2 h3 h4 h5; exact invariant_8 k (by omega) h1 h2 h3 h4 h5))
        -- the second loop's steps
        | (have hs := jumpsOutOf_step ms legal m j h_loop
           first
           | (have hc' := if_cond_1
              simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.or_eq_true] at hc'
              obtain ⟨⟨⟨⟨⟨⟨⟨c1, c2⟩, c2b⟩, c3⟩, c4⟩, c5⟩, c6⟩, c7⟩ := hc'
              have hjj : Pure.isJump ms legal j = true := by
                simp only [Pure.isJump, decide_eq_true_eq]; exact ⟨c1, h_loop, by omega, c4, c5⟩
              rw [if_pos ⟨hjj, c6⟩] at hs
              have hge : «open» = true ∨ Pure.foldedMoves ms legal m ≤ Pure.jumpsOutOf ms legal m j := by
                rcases c7 with c7 | c7
                · exact Or.inl c7
                · right; rw [← hA]; exact jumpsOutOf_mono ms legal m a j c7 (by omega)
              have hpush : ∀ x : GroupItem, ∀ i : Int, 0 ≤ i → i < out.size → Pure.itemAt (out.push x) i = Pure.itemAt out i :=
                fun x i h0 h => itemAt_push_lt out _ i h0 h
              have hjn := jumpsOutOf_nonneg ms legal m j
              first
                | (rw [hs]
                   rcases hge with ho | hF
                   · simp only [ho, ↓reduceIte] at invariant_5 ⊢; omega
                   · split_ifs at invariant_5 ⊢ <;> omega)
                | (intro hpos
                   rw [hpush _ 0 (le_refl _) (by split_ifs at invariant_5 <;> omega)]
                   exact invariant_6 hpos)
                | (intro k' h1 h2 h3 h4 h5
                   have := jumpsOutOf_nonneg ms legal m k'
                   rw [hpush _ 0 (le_refl _) (by split_ifs at invariant_5 <;> omega)]
                   exact invariant_7 k' h1 h2 h3 h4 h5)
                | (intro k' hk' h1 h2 h3 h4 h5
                   have hn := jumpsOutOf_nonneg ms legal m k'
                   by_cases hkj : k' < j
                   · have hsk := jumpsOutOf_step ms legal m k' h2
                     rw [if_pos ⟨h3, h4⟩] at hsk
                     have hmono := jumpsOutOf_mono ms legal m (k' + 1) j (by omega) (by omega)
                     have hidx : (0 : Int) ≤ (if 0 < Pure.foldedMoves ms legal m then 1 else 0) + Pure.jumpsOutOf ms legal m k' - (if «open» = true then 0 else Pure.foldedMoves ms legal m) ∧ (if 0 < Pure.foldedMoves ms legal m then 1 else 0) + Pure.jumpsOutOf ms legal m k' - (if «open» = true then 0 else Pure.foldedMoves ms legal m) < out.size := by
                       rcases h5 with ho | hF
                       · simp only [ho, ↓reduceIte] at invariant_5 ⊢; split_ifs at invariant_5 ⊢ <;> omega
                       · split_ifs at invariant_5 ⊢ <;> omega
                     rw [hpush _ _ hidx.1 hidx.2]
                     exact invariant_8 k' hkj h1 h2 h3 h4 h5
                   · have hkj' : k' = j := by omega
                     subst hkj'
                     have hidx : (if 0 < Pure.foldedMoves ms legal m then 1 else 0) + Pure.jumpsOutOf ms legal m k' - (if «open» = true then 0 else Pure.foldedMoves ms legal m) = out.size := by
                       rcases hge with ho | hF
                       · simp only [ho, ↓reduceIte] at invariant_5 ⊢; split_ifs at invariant_5 ⊢ <;> omega
                       · split_ifs at invariant_5 ⊢ <;> omega
                     rw [itemAt_push_at _ _ _ hidx]
                     simp only [Pure.isMoveItem, decide_eq_true_eq, Bool.and_eq_true]
                     repeat' apply And.intro
                     all_goals first | omega | rfl | assumption | (subst_vars; rfl) | (simp_all; done)))
           | (have hcond : ¬ (Pure.isJump ms legal j = true ∧ ms[j - 1]! = m ∧ («open» = true ∨ a ≤ j)) := by
                rintro ⟨hjj, hm, ho⟩
                apply if_cond_1
                simp only [Pure.isJump, decide_eq_true_eq] at hjj
                simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.or_eq_true]
                exact ⟨⟨⟨⟨⟨⟨⟨hjj.1, by omega⟩, by omega⟩, by omega⟩, hjj.2.2.2.1⟩, hjj.2.2.2.2⟩, hm⟩, ho⟩
              by_cases hjm : Pure.isJump ms legal j = true ∧ ms[j - 1]! = m
              · rw [if_pos hjm] at hs
                have hno : «open» = false ∧ j < a := by
                  constructor
                  · cases ho : «open»
                    · rfl
                    · exact absurd ⟨hjm.1, hjm.2, Or.inl ho⟩ hcond
                  · apply Classical.byContradiction; intro hja; exact hcond ⟨hjm.1, hjm.2, Or.inr (by omega)⟩
                have hlt := (before_start ms legal m a j ensures_1 h_loop hjm.1 hjm.2).mp hno.2
                have hmono := jumpsOutOf_mono ms legal m (j + 1) a (by omega) ensures_1
                first
                  | (rw [hs]; simp only [hno.1, Bool.false_eq_true, ↓reduceIte] at invariant_5 ⊢; split_ifs at invariant_5 ⊢ <;> omega)
                  | exact invariant_6
                  | exact invariant_7
                  | (intro k' hk' h1 h2 h3 h4 h5
                     by_cases hkj : k' < j
                     · exact invariant_8 k' hkj h1 h2 h3 h4 h5
                     · have hkj' : k' = j := by omega
                       subst hkj'
                       rcases h5 with ho | hF
                       · rw [hno.1] at ho; exact absurd ho (by simp)
                       · omega)
              · rw [if_neg hjm] at hs
                first
                  | (rw [hs, Int.add_zero]; exact invariant_5)
                  | exact invariant_6
                  | exact invariant_7
                  | (intro k' hk' h1 h2 h3 h4 h5
                     by_cases hkj : k' < j
                     · exact invariant_8 k' hkj h1 h2 h3 h4 h5
                     · have hkj' : k' = j := by omega
                       subst hkj'
                       exact absurd ⟨h3, h4⟩ hjm)))
      )

prove_correct setupItem by
  velvet_vcgen [setupItem] with (expose_names)
  all_goals (subst_vars; try simp only [Pure.isSetupItem, decide_eq_true_eq, Bool.and_eq_true])
  all_goals (repeat' apply And.intro)
  all_goals first | trivial | rfl | (simp; done)

prove_correct quickItem by
  velvet_vcgen [quickItem] with (expose_names)
  all_goals (subst_vars; try simp only [Pure.isQuickItem, decide_eq_true_eq, Bool.and_eq_true])
  all_goals (repeat' apply And.intro)
  all_goals first | trivial | rfl | (simp; done)

prove_correct groupOf by
  velvet_vcgen [groupOf] with (expose_names; try finish)
  all_goals (try simp only [Int.ofNat_eq_natCast] at *)
  all_goals first
    | (simp [stepsFrom_zero, statusFrom_zero]; done)
    | (have hn : n = part.size := by omega
       subst hn; subst_vars; unfold Pure.groupStatus; simp only [gt_iff_lt]; done)
    | (first
         | rw [stepsFrom_succ]
         | rw [statusFrom_succ]
       simp only [Nat.cast_zero, zero_add]
       rw [itemAt_nat part n h_loop]
       subst_vars
       simp_all [Pure.isMoveKind])

prove_correct focusIndex by
  velvet_vcgen [focusIndex] with (expose_names; try finish)
  all_goals (have hp : ¬ ((p : Int) = -1) := by omega
             rw [if_neg hp]
             simp only [Int.toNat_natCast]
             simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at if_cond_1
             obtain ⟨hmp, hcase⟩ := if_cond_1
             refine ⟨hmp, ?_⟩
             intro j hj hmj
             by_cases hjp : j = p
             · subst hjp; exact ⟨lt_irrefl _, by omega⟩
             · have hjp' : j < p := by omega
               rcases hcase with hb | ⟨⟨⟨h0, h1⟩, h2⟩, hlt⟩
               · rw [if_pos hb] at invariant_8; exact absurd hmj (invariant_8 j hjp')
               · have hb : ¬ best = -1 := by omega
                 rw [if_neg hb] at invariant_8
                 obtain ⟨_, hall⟩ := invariant_8
                 obtain ⟨hA, _⟩ := hall j hjp' hmj
                 exact ⟨fun h => hA (lt_trans hlt h), fun _ => by omega⟩)

prove_correct planItems by
  velvet_vcgen [planItems] with (expose_names)
  all_goals (try simp only [foldKey_text] at *)
  all_goals (try simp only [Array.size_append, natCast_int, Int.ofNat_eq_natCast] at *)
  all_goals (try (omega; done))
  all_goals (
    first
      | (rw [itemsBetween_self]; try rfl)
      | (have hd : i = «to» := by omega
         subst hd
         first
           | exact invariant_3
           | exact invariant_4
           | exact invariant_5
           | exact invariant_6
           | exact invariant_7
           | exact invariant_8)
      | (subst ensures_1_1
         first
           | (rw [itemsBetween_succ ms legal slug expanded «from» i invariant_1]
              unfold Pure.itemCount
              simp only [List.size_toArray, List.length_cons, List.length_nil, Array.size_append] at *
              split_ifs at ensures_1_2 ⊢ <;> omega)
           | (intro p hp1 hp2
              by_cases hpi : p < i
              · have hold := invariant_4 p hp1 hpi
                have hk := kind_of_milestoneItem hold
                rw [itemAt_append_keep (out ++ #[a]) a_2 _ (by rw [itemAt_append_keep out #[a] _ hk]; exact hk), itemAt_append_keep out #[a] _ hk]
                exact hold
              · have hpi' : p = i := by omega
                subst hpi'
                rw [← invariant_3, itemAt_append_one]; exact ensures_1)
           | (intro p k hp1 hp2 hk1 hk2
              by_cases hpi : p < i
              · have hold := invariant_5 p k hp1 hpi hk1 hk2
                rw [itemAt_append_entry (out ++ #[a]) a_2 _ _ _ _ (by rw [itemAt_append_entry out #[a] _ _ _ _ hold]; exact hold),
                  itemAt_append_entry out #[a] _ _ _ _ hold]
                exact hold
              · have hpi' : p = i := by omega
                subst hpi'
                rw [← invariant_3, itemAt_append_one]; exact ensures_2 k hk1 hk2)
           | (intro p hp1 hp2 hF
              by_cases hpi : p < i
              · have hold := invariant_6 p hp1 hpi hF
                have hk := kind_of_foldItem hold
                rw [itemAt_append_keep (out ++ #[a]) a_2 _ (by rw [itemAt_append_keep out #[a] _ hk]; exact hk), itemAt_append_keep out #[a] _ hk]
                exact hold
              · have hpi' : p = i := by omega
                subst hpi'
                have hq : (↑(Pure.itemsBetween ms legal slug expanded «from» p) + 1 : Int) = ↑(out ++ #[a]).size + 0 := by simp; omega
                rw [hq, itemAt_append_right _ _ 0 (le_refl _)]; exact ensures_2_1 hF)
           | (intro p k hp1 hp2 hk1 hk2 hk3 hk4 hk5
              by_cases hpi : p < i
              · have hold := invariant_7 p k hp1 hpi hk1 hk2 hk3 hk4 hk5
                rw [itemAt_append_entry (out ++ #[a]) a_2 _ _ _ _ (by rw [itemAt_append_entry out #[a] _ _ _ _ hold]; exact hold),
                  itemAt_append_entry out #[a] _ _ _ _ hold]
                exact hold
              · have hpi' : p = i := by omega
                subst hpi'
                have hq : (↑(Pure.itemsBetween ms legal slug expanded «from» p) + 1 : Int) = ↑(out ++ #[a]).size + 0 := by simp; omega
                rw [hq, itemAt_append_right _ _ 0 (le_refl _)]; exact ensures_3 k hk1 hk2 hk3 hk4 hk5)
           | (intro p k hp1 hp2 hk1 hk2 hk3 hk4 hk5
              by_cases hpi : p < i
              · have hold := invariant_8 p k hp1 hpi hk1 hk2 hk3 hk4 hk5
                have hk := kind_of_moveItem hold
                rw [itemAt_append_keep (out ++ #[a]) a_2 _ (by rw [itemAt_append_keep out #[a] _ hk]; exact hk), itemAt_append_keep out #[a] _ hk]
                exact hold
              · have hpi' : p = i := by omega
                subst hpi'
                have hn := jumpsOutOf_nonneg ms legal p k
                have hq : 0 ≤ (if 0 < Pure.foldedMoves ms legal ↑p then (1 : Int) else 0) + Pure.jumpsOutOf ms legal (↑p) k -
                    (if expanded.contains (Pure.foldKey slug ↑p) = true then 0 else Pure.foldedMoves ms legal ↑p) := by
                  rcases hk5 with ho | hF
                  · simp only [ho, ↓reduceIte]; split_ifs <;> omega
                  · split_ifs <;> omega
                have hpos : ∀ q : Int, (↑(Pure.itemsBetween ms legal slug expanded «from» p) + 1 + q : Int) = ↑(out ++ #[a]).size + q := by
                  intro q; simp; omega
                rw [show ∀ x y z : Int, x + 1 + y + z - (if expanded.contains (Pure.foldKey slug ↑p) = true then 0 else Pure.foldedMoves ms legal ↑p) = x + 1 + (y + z - (if expanded.contains (Pure.foldKey slug ↑p) = true then 0 else Pure.foldedMoves ms legal ↑p)) from fun x y z => by omega]
                rw [hpos, itemAt_append_right _ _ _ hq]
                exact ensures_4 k hk1 hk2 hk3 hk4 hk5))
    )

set_option maxHeartbeats 2000000 in
prove_correct progressGroupsOf by
  velvet_vcgen [progressGroupsOf] with (expose_names)
  all_goals (try simp only [Array.size_append, Array.size_push, natCast_int, arr_mk_size, List.length_nil, List.length_cons] at *)
  all_goals (try (omega; done))
  all_goals first
    | (intro j hj
       by_cases hjs : j < s
       · rw [itemAt_push_lt _ _ _ (by omega) (by omega)]; exact invariant_3 j hjs
       · have hjs' : j = s := by omega
         subst hjs'
         rw [itemAt_push_at _ _ _ (by omega)]; exact ensures_1)
    | (have hs : s = titles.size := by omega
       subst hs
       first
         -- the setup's items
         | (intro j hj
            rw [prefix_keep _ _ _ _ _ _ (kind_of_setupItem (invariant_3 j hj))]
            exact invariant_3 j hj)
         -- the inline check's item
         | (intro hq
            first
              | (rw [show (titles.size : Int) = setup.size by omega, pushed_item setup a]; exact ensures_1)
              | exact absurd hq if_cond)
         | (
            intro i hq hf hi
            have hS : (setup ++ { toList := [] }).size = titles.size := by simp; omega
            by_cases h5 : i < 5
            · have hold := ensures_2 i (Nat.zero_le _) h5
              have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] }).size + (↑(Pure.itemsBetween ms legal slug expanded 0 i)) := by rw [hS]; try omega
              rw [hp, region0_keep _ _ _ _ _ (by omega) (kind_of_milestoneItem hold)]; exact hold
            · by_cases h7 : i < 7
              · have hold := ensures_2_1 i (by omega) h7
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] } ++ a).size + (↑(Pure.itemsBetween ms legal slug expanded 5 i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega)]; simp [ensures_1]; omega
                rw [hp, region_keep (setup ++ { toList := [] } ++ a) a_1 a_2 _ (by omega) (kind_of_milestoneItem hold)]; exact hold
              · have hold := ensures_2_2 i (by omega) hi
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] } ++ a ++ a_1).size + (↑(Pure.itemsBetween ms legal slug expanded 7 i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega), itemsBetween_split ms legal slug expanded 5 7 i (by omega) (by omega)]
                  simp [ensures_1, ensures_1_1]; omega
                rw [hp, itemAt_append_right _ _ _ (by omega)]; exact hold
           )
         | (
            intro i k hq hf hi hk hmk
            have hS : (setup ++ { toList := [] }).size = titles.size := by simp; omega
            by_cases h5 : i < 5
            · have hold := ensures_3 i k (Nat.zero_le _) h5 hk hmk
              have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] }).size + (↑(Pure.itemsBetween ms legal slug expanded 0 i)) := by rw [hS]; try omega
              rw [hp, region0_entry _ _ _ _ _ (by omega) _ _ _ hold]; exact hold
            · by_cases h7 : i < 7
              · have hold := ensures_3_1 i k (by omega) h7 hk hmk
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] } ++ a).size + (↑(Pure.itemsBetween ms legal slug expanded 5 i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega)]; simp [ensures_1]; omega
                rw [hp, region_entry (setup ++ { toList := [] } ++ a) a_1 a_2 _ (by omega) _ _ _ hold]; exact hold
              · have hold := ensures_3_2 i k (by omega) hi hk hmk
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) : Int) = ↑(setup ++ { toList := [] } ++ a ++ a_1).size + (↑(Pure.itemsBetween ms legal slug expanded 7 i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega), itemsBetween_split ms legal slug expanded 5 7 i (by omega) (by omega)]
                  simp [ensures_1, ensures_1_1]; omega
                rw [hp, itemAt_append_right _ _ _ (by omega)]; exact hold
           )
         | (
            intro i hq hf hi hF
            have hS : (setup ++ { toList := [] }).size = titles.size := by simp; omega
            by_cases h5 : i < 5
            · have hold := ensures_4 i (Nat.zero_le _) h5 hF
              have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] }).size + (↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1) := by rw [hS]; try omega
              rw [hp, region0_keep _ _ _ _ _ (by omega) (kind_of_foldItem hold)]; exact hold
            · by_cases h7 : i < 7
              · have hold := ensures_4_1 i (by omega) h7 hF
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] } ++ a).size + (↑(Pure.itemsBetween ms legal slug expanded 5 i) + 1) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega)]; simp [ensures_1]; omega
                rw [hp, region_keep (setup ++ { toList := [] } ++ a) a_1 a_2 _ (by omega) (kind_of_foldItem hold)]; exact hold
              · have hold := ensures_4_2 i (by omega) hi hF
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] } ++ a ++ a_1).size + (↑(Pure.itemsBetween ms legal slug expanded 7 i) + 1) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega), itemsBetween_split ms legal slug expanded 5 7 i (by omega) (by omega)]
                  simp [ensures_1, ensures_1_1]; omega
                rw [hp, itemAt_append_right _ _ _ (by omega)]; exact hold
           )
         | (
            intro i k hq hf hi hk1 hk2 hk3 hk4 hk5
            have hS : (setup ++ { toList := [] }).size = titles.size := by simp; omega
            by_cases h5 : i < 5
            · have hold := ensures_5 i k (Nat.zero_le _) h5 hk1 hk2 hk3 hk4 hk5
              have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] }).size + (↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1) := by rw [hS]; try omega
              rw [hp, region0_entry _ _ _ _ _ (by omega) _ _ _ hold]; exact hold
            · by_cases h7 : i < 7
              · have hold := ensures_5_1 i k (by omega) h7 hk1 hk2 hk3 hk4 hk5
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] } ++ a).size + (↑(Pure.itemsBetween ms legal slug expanded 5 i) + 1) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega)]; simp [ensures_1]; omega
                rw [hp, region_entry (setup ++ { toList := [] } ++ a) a_1 a_2 _ (by omega) _ _ _ hold]; exact hold
              · have hold := ensures_5_2 i k (by omega) hi hk1 hk2 hk3 hk4 hk5
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 : Int) = ↑(setup ++ { toList := [] } ++ a ++ a_1).size + (↑(Pure.itemsBetween ms legal slug expanded 7 i) + 1) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega), itemsBetween_split ms legal slug expanded 5 7 i (by omega) (by omega)]
                  simp [ensures_1, ensures_1_1]; omega
                rw [hp, itemAt_append_right _ _ _ (by omega)]; exact hold
           )
         | (
            intro i k hq hf hi hk1 hk2 hk3 hk4 hk5
            have hS : (setup ++ { toList := [] }).size = titles.size := by simp; omega
            have hq0 : 0 ≤ (if 0 < Pure.foldedMoves ms legal ↑i then (1 : Int) else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i) := by
              have := jumpsOutOf_nonneg ms legal (↑i) k
              rcases hk5 with ho | hF
              · simp only [ho, ↓reduceIte]; split_ifs <;> omega
              · split_ifs <;> omega
            by_cases h5 : i < 5
            · have hold := ensures_6 i k (Nat.zero_le _) h5 hk1 hk2 hk3 hk4 hk5
              have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i) : Int) = ↑(setup ++ { toList := [] }).size + (↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i)) := by rw [hS]; try omega
              rw [hp, region0_keep _ _ _ _ _ (by omega) (kind_of_moveItem hold)]; exact hold
            · by_cases h7 : i < 7
              · have hold := ensures_6_1 i k (by omega) h7 hk1 hk2 hk3 hk4 hk5
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i) : Int) = ↑(setup ++ { toList := [] } ++ a).size + (↑(Pure.itemsBetween ms legal slug expanded 5 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega)]; simp [ensures_1]; omega
                rw [hp, region_keep (setup ++ { toList := [] } ++ a) a_1 a_2 _ (by omega) (kind_of_moveItem hold)]; exact hold
              · have hold := ensures_6_2 i k (by omega) hi hk1 hk2 hk3 hk4 hk5
                have hp : (↑titles.size + ↑(Pure.itemsBetween ms legal slug expanded 0 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i) : Int) = ↑(setup ++ { toList := [] } ++ a ++ a_1).size + (↑(Pure.itemsBetween ms legal slug expanded 7 i) + 1 + (if 0 < Pure.foldedMoves ms legal ↑i then 1 else 0) + Pure.jumpsOutOf ms legal (↑i) k - (if expanded.contains (Pure.foldKey slug ↑i) = true then 0 else Pure.foldedMoves ms legal ↑i)) := by
                  rw [itemsBetween_split ms legal slug expanded 0 5 i (by omega) (by omega), itemsBetween_split ms legal slug expanded 5 7 i (by omega) (by omega)]
                  simp [ensures_1, ensures_1_1]; omega
                rw [hp, itemAt_append_right _ _ _ (by omega)]; exact hold
           )
         -- the plan's items when no plan is focused
         | (intro _ _ _
            first
              | (exact absurd if_cond (by assumption); done)
              | (exfalso; apply if_cond_1; simp_all; done))
         | (intro i k hq hf
            exfalso; apply if_cond_1
            have hqf : quickShown = false := by simpa using hq
            simp [hqf, hf])
         -- the groups and counts when neither the inline check nor a plan is shown
         | (have hq : quickShown = false := by simpa using if_cond
            have hnf : ¬ 0 ≤ focus := by intro hf; apply if_cond_1; simp [hq, hf]
            simp only [hq, hnf, Bool.false_eq_true, ↓reduceIte, Bool.not_false, Bool.true_and, decide_false]
            first
              | (split_ifs <;> simp <;> done)
              | omega)
         -- the groups and counts when a plan is focused
         | (
            have hq : quickShown = false := by simpa using if_cond
            have hf : 0 ≤ focus := by simp [hq] at if_cond_1; exact if_cond_1
            first
              | (simp only [hq, hf, Bool.false_eq_true, ↓reduceIte, Bool.not_false, Bool.true_and, decide_true]
                 split_ifs <;> simp <;> done)
              | (have h58 := itemsBetween_split ms legal slug expanded 0 5 8 (by omega) (by omega)
                 have h78 := itemsBetween_split ms legal slug expanded 5 7 8 (by omega) (by omega)
                 simp only [hq, Bool.false_eq_true, ↓reduceIte, hf]
                 omega)
              | (intro _ _
                 simp only [← ensures_1, ← ensures_1_1, ← ensures_1_2]
                 by_cases ht : 0 < titles.size
                 · simp only [ht, hq, hf, Bool.false_eq_true, ↓reduceIte, Bool.not_false, Bool.true_and, decide_true, groupAt_cons_succ, groupAt_cons_zero,
                     (groupAt_three _ _ _).1, (groupAt_three _ _ _).2.1, (groupAt_three _ _ _).2.2, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
                   repeat' apply And.intro
                   all_goals first | assumption | (push_cast at *; assumption) | (simp_all; done)
                 · simp only [ht, hq, hf, Bool.false_eq_true, ↓reduceIte, Bool.not_false, Bool.true_and, decide_true,
                     (groupAt_three _ _ _).1, (groupAt_three _ _ _).2.1, (groupAt_three _ _ _).2.2, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
                   repeat' apply And.intro
                   all_goals first | assumption | (push_cast at *; assumption) | (simp_all; done))
           )
         -- how many items
         | (have h58 := itemsBetween_split ms legal slug expanded 0 5 8 (by omega) (by omega)
            have h78 := itemsBetween_split ms legal slug expanded 5 7 8 (by omega) (by omega)
            split_ifs <;> (try simp only [ensures_1, ensures_1_1, ensures_1_2] at *) <;> omega)
         -- the groups
         | (split_ifs <;> (try simp) <;> omega)
         | (intro hq hf
            first
              | exact absurd if_cond hq
              | (exfalso; apply if_cond_1; have hqf : quickShown = false := by simpa using hq
                 simp [hqf, hf]; done))
         | (intro ht
            simp only [ht, ↓reduceIte, groupAt_cons_zero, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
            repeat' apply And.intro
            all_goals first | assumption | (simp_all; done))
         | (intro hq
            by_cases ht : 0 < titles.size
            · simp only [ht, hq, ↓reduceIte, groupAt_cons_succ, groupAt_one, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
              repeat' apply And.intro
              all_goals first | assumption | (simp_all; done)
            · simp only [ht, hq, ↓reduceIte, groupAt_one, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
              repeat' apply And.intro
              all_goals first | assumption | (simp_all; done))
         | (intro hq hf
            have hqf : quickShown = false := by simpa using hq
            have hpl : (!quickShown && decide (0 ≤ focus)) = true := by simp [hqf, hf]
            rw [← ensures_1, ← ensures_1_1, ← ensures_1_2]
            by_cases ht : 0 < titles.size
            · simp only [ht, hq, hpl, ↓reduceIte, groupAt_cons_succ, (groupAt_three _ _ _).1, (groupAt_three _ _ _).2.1, (groupAt_three _ _ _).2.2, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
              repeat' apply And.intro
              all_goals first | assumption | (push_cast at *; assumption) | (simp_all; done)
            · simp only [ht, hq, hpl, ↓reduceIte, (groupAt_three _ _ _).1, (groupAt_three _ _ _).2.1, (groupAt_three _ _ _).2.2, Pure.isGroup, decide_eq_true_eq, Bool.and_eq_true]
              repeat' apply And.intro
              all_goals first | assumption | (push_cast at *; assumption) | (simp_all; done))
        )

prove_correct spotReviewersOnTheirTry by
  velvet_vcgen [spotReviewersOnTheirTry] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

prove_correct spotFinishedLoopTries by
  velvet_vcgen [spotFinishedLoopTries] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

/-- setupItem's contract, as its proof shows it holds for every setup entry. -/
theorem setupItem_contract (title step backend : String) (place : Int) :
    Pure.isSetupItem (Pure.setupItem title step backend place) title step backend place = true := by
  unfold Pure.isSetupItem Pure.setupItem
  simp only [decide_eq_true_eq, Bool.and_eq_true]
  repeat' apply And.intro
  all_goals first | trivial | rfl | (simp; done)

prove_correct spotSetupInstalling by
  velvet_vcgen [spotSetupInstalling] with (expose_names)
  all_goals (
    have h := setupItem_contract "Verus" "setup.install" "verus" 0
    simp only [Pure.isSetupItem, decide_eq_true_eq, Bool.and_eq_true] at h
    simp only [Pure.spotSetupInstalling]
    simp (config := { decide := true }) only [h, ↓reduceIte])

prove_correct spotNoPlanNoPlanGroups by
  velvet_vcgen [spotNoPlanNoPlanGroups] with (expose_names)
  all_goals first
    | rfl
    | (simp at ensures_1; simp [ensures_1]; done)

prove_correct spotPlanAddsItsStages by
  velvet_vcgen [spotPlanAddsItsStages] with (expose_names)
  all_goals first
    | rfl
    | (simp at ensures_1; simp [ensures_1]; done)

prove_correct spotNoStaleAttacks by
  velvet_vcgen [spotNoStaleAttacks] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

prove_correct spotReviewersNewRound by
  velvet_vcgen [spotReviewersNewRound] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

prove_correct spotReviewTryOnItsMilestone by
  velvet_vcgen [spotReviewTryOnItsMilestone] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

prove_correct spotRoundRepairs by
  velvet_vcgen [spotRoundRepairs] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have hr := ensures_1.2.2.2.2.2.2.1
       rw [hr, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.repairsBetween, Pure.roundStart]
       done)

prove_correct spotStoppedOnBlocked by
  velvet_vcgen [spotStoppedOnBlocked] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have hp := ensures_1.2.2.2.2.2.2.2.2.2.1
       rw [hp, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus]
       done)

prove_correct spotQuickCheckShown by
  velvet_vcgen [spotQuickCheckShown] with (expose_names)
  all_goals first
    | rfl
    | (simp at ensures_1; simp [ensures_1]; done)


set_option maxRecDepth 20000 in
prove_correct spotFoldShut by
  velvet_vcgen [spotFoldShut] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h2 := ensures_2 (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump])
       simp (config := { decide := true }) [Pure.isFoldItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump] at h2
       subst ensures_1_1
       simp (config := { decide := true }) only [h2, ↓reduceIte])

set_option maxRecDepth 20000 in
prove_correct spotFoldOpen by
  velvet_vcgen [spotFoldOpen] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h2 := ensures_2 (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump])
       simp (config := { decide := true }) [Pure.isFoldItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump] at h2
       subst ensures_1_1
       simp (config := { decide := true }) only [h2, ↓reduceIte])

set_option maxRecDepth 20000 in
prove_correct spotFoldShutShowsThree by
  velvet_vcgen [spotFoldShutShowsThree] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_1]
       simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump, Pure.shownMoves, Pure.movesOutOf])

set_option maxRecDepth 20000 in
prove_correct spotFoldOpenShowsAll by
  velvet_vcgen [spotFoldOpenShowsAll] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_1]
       simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump, Pure.shownMoves, Pure.movesOutOf])

set_option maxRecDepth 20000 in
prove_correct spotFirstSameMove by
  velvet_vcgen [spotFirstSameMove] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h := ensures_4 2 (by decide) (by decide) (by simp (config := { decide := true }) [Pure.isJump]) (by decide)
         (Or.inr (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump]))
       simp (config := { decide := true }) [Pure.isMoveItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump, Pure.sameMovesBefore, Pure.sameMove] at h
       subst ensures_1_1
       simp (config := { decide := true }) only [h])

set_option maxRecDepth 20000 in
prove_correct spotSecondSameMove by
  velvet_vcgen [spotSecondSameMove] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h := ensures_4 4 (by decide) (by decide) (by simp (config := { decide := true }) [Pure.isJump]) (by decide)
         (Or.inr (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump]))
       simp (config := { decide := true }) [Pure.isMoveItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump, Pure.sameMovesBefore, Pure.sameMove] at h
       subst ensures_1_1
       simp (config := { decide := true }) only [h])

set_option maxRecDepth 20000 in
prove_correct spotOtherSourceMove by
  velvet_vcgen [spotOtherSourceMove] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h := ensures_4 4 (by decide) (by decide) (by simp (config := { decide := true }) [Pure.isJump]) (by decide)
         (Or.inr (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump]))
       simp (config := { decide := true }) [Pure.isMoveItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump, Pure.sameMovesBefore, Pure.sameMove] at h
       subst ensures_1_1
       simp (config := { decide := true }) only [h])

prove_correct spotStoppedGroup by
  velvet_vcgen [spotStoppedGroup] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_5]; simp (config := { decide := true }) [Pure.groupStatus, Pure.statusFrom, Pure.stepsFrom, Pure.isMoveKind])

prove_correct spotGroupCountsSteps by
  velvet_vcgen [spotGroupCountsSteps] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_7]; simp (config := { decide := true }) [Pure.stepsFrom, Pure.isMoveKind])

set_option maxRecDepth 20000 in
prove_correct spotApprovedBackToContracts by
  velvet_vcgen [spotApprovedBackToContracts] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

set_option maxRecDepth 20000 in
prove_correct spotApprovedBackNoReview by
  velvet_vcgen [spotApprovedBackNoReview] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

set_option maxRecDepth 20000 in
prove_correct spotApprovedOnIntoProving by
  velvet_vcgen [spotApprovedOnIntoProving] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

set_option maxRecDepth 20000 in
prove_correct spotRefusedReentryKeepsReviews by
  velvet_vcgen [spotRefusedReentryKeepsReviews] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

set_option maxRecDepth 20000 in
prove_correct spotRefusedReentryKeepsAttacks by
  velvet_vcgen [spotRefusedReentryKeepsAttacks] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have ht := ensures_1.2.2.2.2.1
       rw [ht, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.triesWords, Pure.shownTries, Pure.loopStart, Pure.reentryStart, Pure.roundStart, Pure.lastTryFrom, Pure.flagsBetween]
       done)

set_option maxRecDepth 20000 in
prove_correct spotRefusedReentryKeepsRepairs by
  velvet_vcgen [spotRefusedReentryKeepsRepairs] with (expose_names)
  all_goals first
    | rfl
    | (simp only [Pure.isMilestoneItem, decide_eq_true_eq] at ensures_1
       have hs := ensures_1.2.2.1
       have hr := ensures_1.2.2.2.2.2.2.1
       rw [hr, hs]
       simp (config := { decide := true }) [Pure.milestoneStatus, Pure.repairsBetween, Pure.roundStart]
       done)

set_option maxRecDepth 20000 in
prove_correct spotAllFiveMoves by
  velvet_vcgen [spotAllFiveMoves] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_1]; simp (config := { decide := true }) [Pure.jumpsBefore, Pure.isJump])

set_option maxRecDepth 20000 in
prove_correct spotOldestMoveFirst by
  velvet_vcgen [spotOldestMoveFirst] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h := ensures_2 2 (by decide) (by decide) (by simp (config := { decide := true }) [Pure.isJump])
       have hj : Pure.jumpsBefore #[1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1] #[true, true, true, true, true, true, true, true, true, true, true] 2 = 0 := by
         simp (config := { decide := true }) [Pure.jumpsBefore, Pure.isJump]
       rw [hj] at h
       rw [ensures_1_1, h.2.2.2]; decide)

set_option maxRecDepth 20000 in
prove_correct spotMoveFromSecurity by
  velvet_vcgen [spotMoveFromSecurity] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h := ensures_2 2 (by decide) (by decide) (by simp (config := { decide := true }) [Pure.isJump])
       have hj : Pure.jumpsBefore #[5, 6, 1, 4, 5, 6, 1] #[true, true, true, true, true, true, false] 2 = 0 := by
         simp (config := { decide := true }) [Pure.jumpsBefore, Pure.isJump]
       have hn : a.size = 1 := by
         rw [ensures_1]; simp (config := { decide := true }) [Pure.jumpsBefore, Pure.isJump]
       rw [hj] at h
       rw [if_pos hn, ensures_1_1, h.2.1]; decide)

prove_correct spotFoldNotCounted by
  velvet_vcgen [spotFoldNotCounted] with (expose_names)
  all_goals first
    | (simp; done)
    | (rw [ensures_7]; simp (config := { decide := true }) [Pure.stepsFrom, Pure.isMoveKind])

set_option maxRecDepth 20000 in
prove_correct spotSecurityFoldKey by
  velvet_vcgen [spotSecurityFoldKey] with (expose_names)
  all_goals first
    | (simp; done)
    | (have h2 := ensures_2 (by simp (config := { decide := true }) [Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump])
       simp (config := { decide := true }) [Pure.isFoldItem, Pure.foldedMoves, Pure.jumpsOutOf, Pure.isJump] at h2
       subst ensures_1_1
       simp (config := { decide := true }) only [h2, Pure.foldKey])
