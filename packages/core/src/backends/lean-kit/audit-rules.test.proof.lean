import «audit-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotStandardPropext by
  velvet_vcgen [spotStandardPropext]
  unfold Pure.spotStandardPropext
  grind

prove_correct spotNativeReduceBool by
  velvet_vcgen [spotNativeReduceBool]
  unfold Pure.spotNativeReduceBool
  grind

prove_correct spotAllowedExtern by
  velvet_vcgen [spotAllowedExtern]
  unfold Pure.spotAllowedExtern
  simp (config := { decide := true }) [isAllowedAxiom_spec, isNativeAxiom_spec, isStandardAxiom_spec]

prove_correct spotAllowedSorry by
  velvet_vcgen [spotAllowedSorry]
  unfold Pure.spotAllowedSorry
  grind

prove_correct spotAllowedNative by
  velvet_vcgen [spotAllowedNative]
  unfold Pure.spotAllowedNative
  grind

prove_correct spotGateStandard by
  velvet_vcgen [spotGateStandard]
  unfold Pure.spotGateStandard
  grind

prove_correct spotGateNative by
  velvet_vcgen [spotGateNative]
  unfold Pure.spotGateNative
  simp only [Bool.eq_false_iff, ne_eq, passesGate_spec]
  simp (config := { decide := true }) [isAllowedAxiom_spec, isNativeAxiom_spec, isStandardAxiom_spec]

prove_correct spotGateExternAxiom by
  velvet_vcgen [spotGateExternAxiom]
  unfold Pure.spotGateExternAxiom
  simp (config := { decide := true }) [passesGate_spec, isAllowedAxiom_spec, isNativeAxiom_spec, isStandardAxiom_spec]

prove_correct spotGateOtherAxiom by
  velvet_vcgen [spotGateOtherAxiom]
  unfold Pure.spotGateOtherAxiom
  grind

prove_correct spotGateExtern by
  velvet_vcgen [spotGateExtern]
  unfold Pure.spotGateExtern
  grind

prove_correct spotGateImplementedBy by
  velvet_vcgen [spotGateImplementedBy]
  unfold Pure.spotGateImplementedBy
  grind

prove_correct spotUnmarkedStandard by
  velvet_vcgen [spotUnmarkedStandard]
  unfold Pure.spotUnmarkedStandard
  grind

prove_correct spotUnmarkedOpaque by
  velvet_vcgen [spotUnmarkedOpaque]
  unfold Pure.spotUnmarkedOpaque
  grind

prove_correct spotUnmarkedExternAxiom by
  velvet_vcgen [spotUnmarkedExternAxiom]
  unfold Pure.spotUnmarkedExternAxiom
  rw [Bool.eq_false_iff]
  intro h
  have := ((isUnmarked_spec _ _ _ _ _).mp h).1 0 (by simp)
  simp [isStandardAxiom_spec] at this

prove_correct spotFieldKind by
  velvet_vcgen [spotFieldKind]
  unfold Pure.spotFieldKind
  grind

prove_correct spotRecordWhole by
  velvet_vcgen [spotRecordWhole]
  unfold Pure.spotRecordWhole
  refine (isAuditRecord_spec _ _ _ (by simp)).mpr ?_
  simp (config := { decide := true }) [fieldFits_spec, isAuditKind_spec]

prove_correct spotRecordMissingAxioms by
  velvet_vcgen [spotRecordMissingAxioms]
  unfold Pure.spotRecordMissingAxioms
  rw [Bool.eq_false_iff]
  intro h
  have := (isAuditRecord_spec _ _ _ (by simp)).mp h
  simp at this

prove_correct spotRecordAxiomsNotStrings by
  velvet_vcgen [spotRecordAxiomsNotStrings]
  unfold Pure.spotRecordAxiomsNotStrings
  rw [Bool.eq_false_iff]
  intro h
  have := ((isAuditRecord_spec _ _ _ (by simp)).mp h).2.2.2.2.2.2.2.2.2.2.2.2.2.2 12 (by simp)
  simp (config := { decide := true }) [fieldFits_spec] at this

prove_correct spotStatesPairOrder by
  velvet_vcgen [spotStatesPairOrder]
  unfold Pure.spotStatesPairOrder
  rw [statedTheorem_spec]
  simp only [decide_eq_true_eq]
  exact ⟨(isStatesPair_spec _ _ _ (by simp)).mpr (by simp (config := { decide := true })), by decide⟩

prove_correct spotStatedTheoremNoPair by
  velvet_vcgen [spotStatedTheoremNoPair]
  unfold Pure.spotStatedTheoremNoPair
  rw [statedTheorem_spec]; decide

prove_correct spotLineModule by
  velvet_vcgen [spotLineModule]
  unfold Pure.spotLineModule
  grind

prove_correct spotLineSecondCount by
  velvet_vcgen [spotLineSecondCount]
  unfold Pure.spotLineSecondCount
  grind

prove_correct spotLineStatedTwice by
  velvet_vcgen [spotLineStatedTwice]
  unfold Pure.spotLineStatedTwice
  have : statedTheorem #["theorem", "def"] #["P.f.spec", "P.f.spec_triple"] = "P.f.spec" := by
    rw [statedTheorem_spec]; decide
  grind

prove_correct spotStandardAll by
  velvet_vcgen [spotStandardAll]
  unfold Pure.spotStandardAll
  simp (config := { decide := true }) [isStandardAxiom_spec]

prove_correct spotNativeAll by
  velvet_vcgen [spotNativeAll]
  unfold Pure.spotNativeAll
  simp (config := { decide := true }) [isNativeAxiom_spec]

prove_correct spotUnmarkedMarks by
  velvet_vcgen [spotUnmarkedMarks]
  unfold Pure.spotUnmarkedMarks
  simp (config := { decide := true }) [isUnmarked_spec, isStandardAxiom_spec]

prove_correct spotAuditKinds by
  velvet_vcgen [spotAuditKinds]
  unfold Pure.spotAuditKinds
  simp (config := { decide := true }) [isAuditKind_spec]

prove_correct spotFieldShapes by
  velvet_vcgen [spotFieldShapes]
  unfold Pure.spotFieldShapes
  simp (config := { decide := true }) [fieldFits_spec]

prove_correct spotStatesPairRejects by
  velvet_vcgen [spotStatesPairRejects]
  unfold Pure.spotStatesPairRejects
  simp only [decide_eq_true_eq]
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_⟩ <;> (intro h; have := (isStatesPair_spec _ _ _ (by simp)).mp h; simp at this)

prove_correct spotLineFirstCount by
  velvet_vcgen [spotLineFirstCount]
  unfold Pure.spotLineFirstCount
  grind

prove_correct spotLineStates by
  velvet_vcgen [spotLineStates]
  unfold Pure.spotLineStates
  have ht : statedTheorem #["theorem", "def"] #["P.f.spec", "P.f.spec_triple"] = "P.f.spec" := by
    rw [statedTheorem_spec]; decide
  have hp : isStatesPair #["theorem", "def"] #["string", "string"] #["P.f.spec", "P.f.spec_triple"] = true :=
    (isStatesPair_spec _ _ _ (by simp)).mpr (by simp (config := { decide := true }))
  grind

prove_correct spotLineConstant by
  velvet_vcgen [spotLineConstant]
  unfold Pure.spotLineConstant
  have spec := auditLineKind_spec
    #["name", "user_name", "module", "kind", "declared", "levels", "type", "value", "type_uses", "value_uses", "extern", "implemented_by", "axioms"]
    #["string", "string", "string", "string", "boolean", "strings", "string", "null", "strings", "strings", "boolean", "null", "strings"]
    #["P.f.spec", "P.f.spec", "P", "theorem", "", "", "", "", "", "", "", "", ""] #[] #[] #[] true false (by simp)
  exact spec.2.2.2.1.mpr (by simp (config := { decide := true }) [fieldFits_spec, isAuditKind_spec])

prove_correct spotRecordEachField by
  velvet_vcgen [spotRecordEachField]
  unfold Pure.spotRecordEachField
  simp only [decide_eq_true_eq]
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩ <;> (intro h; have := (isAuditRecord_spec _ _ _ (by simp)).mp h; simp at this)

prove_correct spotStatedTheoremLengths by
  velvet_vcgen [spotStatedTheoremLengths]
  unfold Pure.spotStatedTheoremLengths
  rw [statedTheorem_spec, statedTheorem_spec]
  decide

prove_correct spotLineShapes by
  velvet_vcgen [spotLineShapes]
  unfold Pure.spotLineShapes
  simp only [decide_eq_true_eq]
  constructor <;> grind
