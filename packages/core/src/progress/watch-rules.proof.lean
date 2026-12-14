import «watch-rules.def»

set_option velvet.semantics.termination "total"

prove_correct watchAction by
  velvet_vcgen [watchAction] with (expose_names; try finish)
  all_goals (unfold Pure.watchAction; simp [esc, interruptKey]; split_ifs <;> grind)

prove_correct missingTerminal by
  velvet_vcgen [missingTerminal] with (expose_names)
  all_goals (cases inputTTY <;> cases outputTTY <;> decide)

prove_correct screenWindow by
  velvet_vcgen [screenWindow] with (expose_names; try finish)
  all_goals (unfold Pure.screenWindow; dsimp only; split_ifs <;> simp_all <;> omega)

prove_correct currentSelection by
  velvet_vcgen [currentSelection] with finish [Pure.currentSelection]

prove_correct spotAltQ by
  velvet_vcgen [spotAltQ] with (expose_names)
  all_goals decide

prove_correct spotInterrupt by
  velvet_vcgen [spotInterrupt] with (expose_names)
  all_goals decide
