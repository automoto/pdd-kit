import «clang-ast-rules.def»
import «clang-ast-rules.spec»

set_option velvet.semantics.termination "total"

open ClangAstRules

prove_correct fileBefore by
  velvet_vcgen [fileBefore] with finish

prove_correct lastFile by
  velvet_vcgen [lastFile] with finish

prove_correct lineBefore by
  velvet_vcgen [lineBefore] with finish

prove_correct lastLine by
  velvet_vcgen [lastLine] with finish

prove_correct samplePlaces by
  velvet_vcgen [samplePlaces] with finish

prove_correct readPlaces by
  velvet_vcgen [readPlaces] with (expose_names; try finish)
  all_goals (try simp only [fileBefore_zero, lastFile_zero, lineBefore_zero, lastLine_zero])
  all_goals (try (rw [fileBefore_succ places i h_loop]; simp_all))
  all_goals (try (rw [lastFile_succ places i h_loop]; simp_all))
  all_goals (try (rw [lineBefore_succ places i h_loop]; simp_all))
  all_goals (try (rw [lastLine_succ places i h_loop]; simp_all))
  all_goals
    intro k hk
    by_cases hki : k < i
    · rw [push_get_lt read _ k (by omega)]
      first | exact invariant_7 k hki | exact invariant_8 k hki
    · have hk' : k = i := by omega
      rw [push_get_of_eq read _ k (by omega)]
      subst hk'
      simp only [fileBefore_succ places _ h_loop, lineBefore_succ places _ h_loop, lastFile_succ places _ h_loop, lastLine_succ places _ h_loop]
      simp_all

prove_correct rootVerdict by
  velvet_vcgen [rootVerdict] with (expose_names; try finish)
  all_goals (unfold Pure.rootVerdict; cases translationUnit <;> cases listed <;> simp)

prove_correct nodeVerdict by
  velvet_vcgen [nodeVerdict] with (expose_names; try finish)
  all_goals (unfold Pure.nodeVerdict; cases object <;> cases childrenGiven <;> cases childrenListed <;> simp)

prove_correct functionVerdict by
  velvet_vcgen [functionVerdict] with (expose_names; try finish)
  all_goals (unfold Pure.functionVerdict; cases implicit <;> cases idText <;> cases nameText <;> cases earlierGiven <;> cases earlierText <;> cases started <;> simp)

prove_correct spotCarriedFile by
  velvet_vcgen [spotCarriedFile] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_3 1 (by rw [ensures_1]; decide)).1, ensures_1]
    simp (config := { decide := true }) [Pure.samplePlaces, Pure.lastFile]

prove_correct spotCarriedLine by
  velvet_vcgen [spotCarriedLine] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_3 2 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true }) [Pure.samplePlaces, Pure.lastLine]

prove_correct spotNewFileKeepsLine by
  velvet_vcgen [spotNewFileKeepsLine] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_3 3 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true }) [Pure.samplePlaces, Pure.lastLine]

prove_correct spotOwnOffset by
  velvet_vcgen [spotOwnOffset] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_2 3 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true })

prove_correct spotNoFileYet by
  velvet_vcgen [spotNoFileYet] with (expose_names; try finish)
  have h := (ensures_2 0 (by decide)).1
  simp (config := { decide := true }) [Pure.fileBefore, Pure.lineBefore] at h
  simpa using h

prove_correct spotRootRead by
  velvet_vcgen [spotRootRead] with (expose_names; try finish)
  simp [Pure.spotRootRead, Pure.rootVerdict]

prove_correct spotRootNotTranslationUnit by
  velvet_vcgen [spotRootNotTranslationUnit] with (expose_names; try finish)
  simp [Pure.spotRootNotTranslationUnit, Pure.rootVerdict]

prove_correct spotRootCutShort by
  velvet_vcgen [spotRootCutShort] with (expose_names; try finish)
  simp [Pure.spotRootCutShort, Pure.rootVerdict]

prove_correct spotNodeRead by
  velvet_vcgen [spotNodeRead] with (expose_names; try finish)
  simp [Pure.spotNodeRead, Pure.nodeVerdict]

prove_correct spotNodeNotObject by
  velvet_vcgen [spotNodeNotObject] with (expose_names; try finish)
  simp [Pure.spotNodeNotObject, Pure.nodeVerdict]

prove_correct spotNodeChildrenNotListed by
  velvet_vcgen [spotNodeChildrenNotListed] with (expose_names; try finish)
  simp [Pure.spotNodeChildrenNotListed, Pure.nodeVerdict]

prove_correct spotFunctionRecord by
  velvet_vcgen [spotFunctionRecord] with (expose_names; try finish)
  simp [Pure.spotFunctionRecord, Pure.functionVerdict]

prove_correct spotFirstDeclaration by
  velvet_vcgen [spotFirstDeclaration] with (expose_names; try finish)
  simp [Pure.spotFirstDeclaration, Pure.functionVerdict]

prove_correct spotImplicitLeftOut by
  velvet_vcgen [spotImplicitLeftOut] with (expose_names; try finish)
  simp [Pure.spotImplicitLeftOut, Pure.functionVerdict]

prove_correct spotNoName by
  velvet_vcgen [spotNoName] with (expose_names; try finish)
  simp [Pure.spotNoName, Pure.functionVerdict]

prove_correct spotBadEarlier by
  velvet_vcgen [spotBadEarlier] with (expose_names; try finish)
  simp [Pure.spotBadEarlier, Pure.functionVerdict]

prove_correct spotNoStart by
  velvet_vcgen [spotNoStart] with (expose_names; try finish)
  simp [Pure.spotNoStart, Pure.functionVerdict]

prove_correct spotFirstLine by
  velvet_vcgen [spotFirstLine] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_3 0 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true }) [Pure.samplePlaces, Pure.lastLine]

prove_correct spotSecondOffset by
  velvet_vcgen [spotSecondOffset] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_2 1 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true })

prove_correct spotThirdOffset by
  velvet_vcgen [spotThirdOffset] with (expose_names; try finish)
  · exact absurd (by rw [ensures_1_1, ensures_1]; rfl) if_cond
  · rw [(ensures_2 2 (by rw [ensures_1]; decide)).2, ensures_1]
    simp (config := { decide := true })

prove_correct spotEarlierNoStart by
  velvet_vcgen [spotEarlierNoStart] with (expose_names; try finish)
  simp [Pure.spotEarlierNoStart, Pure.functionVerdict]
