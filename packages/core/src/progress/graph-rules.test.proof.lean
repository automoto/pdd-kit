import «graph-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotUnstartedMilestone by
  velvet_vcgen [spotUnstartedMilestone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotUnstartedMilestone]; exact (milestoneStatus_spec 0 (-1) false false).2.1.mpr (by decide))

prove_correct spotFinishedBeatsStopped by
  velvet_vcgen [spotFinishedBeatsStopped] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFinishedBeatsStopped]; exact (milestoneStatus_spec 5 5 true true).1.mpr (by decide))

prove_correct spotStoppedMilestone by
  velvet_vcgen [spotStoppedMilestone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotStoppedMilestone]; exact (milestoneStatus_spec 6 6 false true).2.2.1.mpr (by decide))

prove_correct spotCurrentMilestone by
  velvet_vcgen [spotCurrentMilestone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCurrentMilestone]; exact (milestoneStatus_spec 3 3 false false).2.2.2.mpr (by decide))

/-- Pins focusIndex on concrete plans from its contract alone: the contract leaves one place the result can be. -/
macro "focus_spot" a:term:max b:term:max c:term:max d:term:max e:term:max : tactic => `(tactic| (
  have h := focusIndex_spec $a $b $c $d $e ⟨rfl, rfl⟩
  revert h
  generalize focusIndex $a $b $c $d $e = r
  intro h
  obtain ⟨⟨h1, h2⟩, h3, h4, h5, h6⟩ := h
  simp only [Array.size] at h2
  have hr : r = -1 ∨ r = 0 ∨ r = 1 ∨ r = 2 := by simp at h2; omega
  rcases hr with rfl | rfl | rfl | rfl <;> simp_all (config := { decide := true })))

prove_correct spotLatestPlanFocused by
  velvet_vcgen [spotLatestPlanFocused] with (expose_names)
  all_goals (simp only [Pure.spotLatestPlanFocused]; focus_spot "setup" "" #["ledger", "refunds", "payouts"] #[1, 3, 2] #[true, true, true])

prove_correct spotNoPlanNoFocus by
  velvet_vcgen [spotNoPlanNoFocus] with (expose_names)
  all_goals (simp only [Pure.spotNoPlanNoFocus]; focus_spot "" "" #[] #[] #[])

prove_correct spotActivePlanGone by
  velvet_vcgen [spotActivePlanGone] with (expose_names)
  all_goals (simp only [Pure.spotActivePlanGone]; focus_spot "plan" "gone" #["ledger", "refunds"] #[1, 3] #[true, true])

prove_correct spotFirstPlanFocused by
  velvet_vcgen [spotFirstPlanFocused] with (expose_names)
  all_goals (simp only [Pure.spotFirstPlanFocused]; focus_spot "" "" #["ledger", "refunds"] #[0, 0] #[false, false])

prove_correct spotActivePlanNoPlans by
  velvet_vcgen [spotActivePlanNoPlans] with (expose_names)
  all_goals (simp only [Pure.spotActivePlanNoPlans]; focus_spot "plan" "refunds" #[] #[] #[])

prove_correct spotTiedPlansFocusTheFirst by
  velvet_vcgen [spotTiedPlansFocusTheFirst] with (expose_names)
  all_goals (simp only [Pure.spotTiedPlansFocusTheFirst]; focus_spot "" "" #["ledger", "refunds", "payouts"] #[5, 9, 9] #[true, true, true])

prove_correct spotUnmovedPlanNeverLatest by
  velvet_vcgen [spotUnmovedPlanNeverLatest] with (expose_names)
  all_goals (simp only [Pure.spotUnmovedPlanNeverLatest]; focus_spot "" "" #["ledger", "refunds", "payouts"] #[99, 3, 3] #[false, true, true])
