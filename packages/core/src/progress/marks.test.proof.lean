import «marks.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotAsciiNow by
  velvet_vcgen [spotAsciiNow] with (expose_names; try finish)
  all_goals (simp only [Pure.spotAsciiNow]; rw [(statusMarkOf_spec "now" true).2.1 rfl]; rfl)

prove_correct spotUnicodeStopped by
  velvet_vcgen [spotUnicodeStopped] with (expose_names; try finish)
  all_goals (simp only [Pure.spotUnicodeStopped]; rw [(statusMarkOf_spec "stopped" false).2.2.2 rfl]; rfl)

prove_correct spotSixthMilestone by
  velvet_vcgen [spotSixthMilestone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSixthMilestone]; rw [milestoneShortName_spec]; decide)

prove_correct spotPastTheLast by
  velvet_vcgen [spotPastTheLast] with (expose_names; try finish)
  all_goals (simp only [Pure.spotPastTheLast]; rw [milestoneShortName_spec]; decide)

prove_correct spotUnicodeDone by
  velvet_vcgen [spotUnicodeDone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotUnicodeDone]; rw [(statusMarkOf_spec "done" false).1 rfl]; rfl)

prove_correct spotAsciiToDo by
  velvet_vcgen [spotAsciiToDo] with (expose_names; try finish)
  all_goals (simp only [Pure.spotAsciiToDo]; rw [(statusMarkOf_spec "to-do" true).2.2.1 rfl]; rfl)

prove_correct spotFirstLabel by
  velvet_vcgen [spotFirstLabel] with (expose_names; try finish)
  all_goals (simp only [Pure.spotFirstLabel]; rw [milestoneLabel_spec]; decide)

prove_correct spotSeventhLabel by
  velvet_vcgen [spotSeventhLabel] with (expose_names; try finish)
  all_goals (simp only [Pure.spotSeventhLabel]; rw [milestoneLabel_spec]; decide)

prove_correct spotLabelPastTheLast by
  velvet_vcgen [spotLabelPastTheLast] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLabelPastTheLast]; rw [milestoneLabel_spec]; decide)

prove_correct spotLabelBeforeTheFirst by
  velvet_vcgen [spotLabelBeforeTheFirst] with (expose_names; try finish)
  all_goals (simp only [Pure.spotLabelBeforeTheFirst]; rw [milestoneLabel_spec]; decide)
