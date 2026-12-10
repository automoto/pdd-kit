import «ts-marker-rules.def»
import «ts-marker-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isWordCharacter by
  velvet_vcgen [isWordCharacter] with finish

prove_correct isLetter by
  velvet_vcgen [isLetter] with finish

prove_correct isIdentifierStart by
  velvet_vcgen [isIdentifierStart] with finish

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with finish

prove_correct runEnd by
  velvet_vcgen [runEnd] with finish

prove_correct runEndOf by
  velvet_vcgen [runEndOf] with (expose_names; try finish)
  · rw [← invariant_2, TsMarkerRules.runEnd_stop line chars stop (fun h => h_done_with (by simp [h.1, h.2]))]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, TsMarkerRules.runEnd_step line chars stop h_loop.1 h_loop.2]

prove_correct equalsFrom by
  velvet_vcgen [equalsFrom] with finish

prove_correct firstEquals by
  velvet_vcgen [firstEquals] with (expose_names; try finish)
  · rw [← invariant_2, TsMarkerRules.equalsFrom_stop line stop (fun h => h_done_with (by simp [h.1, h.2]))]
  · simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [← invariant_2, TsMarkerRules.equalsFrom_step line stop h_loop.1 (by simpa using h_loop.2)]

prove_correct annotationName by
  velvet_vcgen [annotationName] with finish

prove_correct readAnnotation by
  velvet_vcgen [readAnnotation] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.annotationName]
    simp_all

prove_correct wordAt by
  velvet_vcgen [wordAt] with finish

prove_correct wordEndsAfter by
  velvet_vcgen [wordEndsAfter] with finish

prove_correct shadowableAt by
  velvet_vcgen [shadowableAt] with finish

prove_correct shadowAt by
  velvet_vcgen [shadowAt] with finish

prove_correct shadowingAt by
  velvet_vcgen [shadowingAt] with finish

prove_correct shadowFollows by
  velvet_vcgen [shadowFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.shadowAt]
    simp_all

prove_correct shadowingFollows by
  velvet_vcgen [shadowingFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.shadowingAt]
    simp_all [Bool.or_assoc]

prove_correct shadowsGlobal by
  velvet_vcgen [shadowsGlobal] with finish

prove_correct assignedAt by
  velvet_vcgen [assignedAt] with finish

prove_correct builtinPatchAt by
  velvet_vcgen [builtinPatchAt] with finish

prove_correct patchAt by
  velvet_vcgen [patchAt] with finish

prove_correct assignmentFollows by
  velvet_vcgen [assignmentFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.assignedAt]
    simp_all

prove_correct builtinPatchFollows by
  velvet_vcgen [builtinPatchFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.builtinPatchAt]
    simp_all
    try (rcases if_cond with h | h <;> simp_all)

prove_correct patchFollows by
  velvet_vcgen [patchFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.patchAt]
    simp_all [Bool.or_assoc]

prove_correct patchesBuiltin by
  velvet_vcgen [patchesBuiltin] with finish

prove_correct importsForEffect by
  velvet_vcgen [importsForEffect] with finish

prove_correct isEffectImport by
  velvet_vcgen [isEffectImport] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.importsForEffect]
    simp_all

prove_correct declaresMutableWith by
  velvet_vcgen [declaresMutableWith] with finish

prove_correct declaresMutable by
  velvet_vcgen [declaresMutable] with finish

prove_correct mutableDeclarationWith by
  velvet_vcgen [mutableDeclarationWith] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.declaresMutableWith]
    simp_all [Bool.or_assoc]
    try omega

prove_correct isMutableDeclaration by
  velvet_vcgen [isMutableDeclaration] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.declaresMutable]
    simp_all [Bool.or_assoc]

prove_correct negativeArgumentAt by
  velvet_vcgen [negativeArgumentAt] with finish

prove_correct negativeIndexAt by
  velvet_vcgen [negativeIndexAt] with finish

prove_correct negativeArgumentFollows by
  velvet_vcgen [negativeArgumentFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.negativeArgumentAt]
    simp_all
    try (rcases if_cond with h | h <;> simp_all)

prove_correct negativeIndexFollows by
  velvet_vcgen [negativeIndexFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.negativeIndexAt]
    simp_all [Bool.or_assoc]

prove_correct hasNegativeIndex by
  velvet_vcgen [hasNegativeIndex] with finish

prove_correct unicodeEscapeAt by
  velvet_vcgen [unicodeEscapeAt] with finish

prove_correct unicodeEscapeFollows by
  velvet_vcgen [unicodeEscapeFollows] with (expose_names; try finish)
  all_goals
    subst_vars
    simp only [Pure.unicodeEscapeAt]
    simp_all

prove_correct hasUnicodeEscape by
  velvet_vcgen [hasUnicodeEscape] with finish

prove_correct hasHiddenCharacter by
  velvet_vcgen [hasHiddenCharacter] with finish

prove_correct spotAnnotationSkip by
  velvet_vcgen [spotAnnotationSkip] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isLetter, Pure.runEnd, Pure.annotationName, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotAnnotationHyphen by
  velvet_vcgen [spotAnnotationHyphen] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isLetter, Pure.runEnd, Pure.annotationName, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotAnnotationDigitStart by
  velvet_vcgen [spotAnnotationDigitStart] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isLetter, Pure.runEnd, Pure.annotationName, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotAnnotationAfterCode by
  velvet_vcgen [spotAnnotationAfterCode] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isLetter, Pure.runEnd, Pure.annotationName, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotShadowMath by
  velvet_vcgen [spotShadowMath] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.shadowableAt, Pure.shadowAt, Pure.shadowingAt, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotShadowLonger by
  velvet_vcgen [spotShadowLonger] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("const Mathx" : String).length = 11 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.shadowableAt, Pure.shadowAt, Pure.shadowingAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotShadowAfterCapital by
  velvet_vcgen [spotShadowAfterCapital] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("Aconst Math" : String).length = 11 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isWordCharacter, Pure.isLetter, Pure.isIdentifierStart, Pure.isHexDigit, Pure.runEnd, Pure.equalsFrom, Pure.annotationName, Pure.wordAt, Pure.wordEndsAfter, Pure.shadowableAt, Pure.shadowAt, Pure.shadowingAt, Pure.assignedAt, Pure.builtinPatchAt, Pure.patchAt, Pure.importsForEffect, Pure.declaresMutableWith, Pure.declaresMutable, Pure.negativeArgumentAt, Pure.negativeIndexAt, Pure.unicodeEscapeAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotShadowGlued by
  velvet_vcgen [spotShadowGlued] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("xconst Math" : String).length = 11 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true})  at hw

prove_correct spotShadowNoSpace by
  velvet_vcgen [spotShadowNoSpace] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("constMath" : String).length = 9 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.shadowableAt, Pure.shadowAt, Pure.shadowingAt, JSString.slice, JSString.indexOf, JSString.indexOf.go] at hw

prove_correct spotPatchFloor by
  velvet_vcgen [spotPatchFloor] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.assignedAt, Pure.builtinPatchAt, Pure.patchAt, JSString.slice]

prove_correct spotPatchCompare by
  velvet_vcgen [spotPatchCompare] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("Math.floor == f" : String).length = 15 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 ∨ p = 10 ∨ p = 11 ∨ p = 12 ∨ p = 13 ∨ p = 14 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.runEnd, Pure.assignedAt, Pure.builtinPatchAt, Pure.patchAt, JSString.slice] at hw

prove_correct spotPatchPrototype by
  velvet_vcgen [spotPatchPrototype] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.assignedAt, Pure.patchAt, JSString.slice]

prove_correct spotImportEffect by
  velvet_vcgen [spotImportEffect] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.runEnd, Pure.importsForEffect, JSString.slice]

prove_correct spotImportNamed by
  velvet_vcgen [spotImportNamed] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.runEnd, Pure.importsForEffect, JSString.slice]

prove_correct spotImportGlued by
  velvet_vcgen [spotImportGlued] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.runEnd, Pure.importsForEffect, JSString.slice]

prove_correct spotMutableArray by
  velvet_vcgen [spotMutableArray] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.declaresMutableWith, Pure.declaresMutable, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotMutableTyped by
  velvet_vcgen [spotMutableTyped] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.equalsFrom, Pure.wordEndsAfter, Pure.declaresMutableWith, Pure.declaresMutable, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotMutableNumber by
  velvet_vcgen [spotMutableNumber] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.declaresMutableWith, Pure.declaresMutable, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotMutableIndented by
  velvet_vcgen [spotMutableIndented] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) 

prove_correct spotMutableNewer by
  velvet_vcgen [spotMutableNewer] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.declaresMutableWith, Pure.declaresMutable, JSString.slice, JSString.indexOf, JSString.indexOf.go]

prove_correct spotNegativeSlice by
  velvet_vcgen [spotNegativeSlice] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.negativeArgumentAt, Pure.negativeIndexAt, JSString.slice]

prove_correct spotNegativeBracket by
  velvet_vcgen [spotNegativeBracket] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.negativeIndexAt, JSString.slice]

prove_correct spotNegativeNone by
  velvet_vcgen [spotNegativeNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("a.slice(1)" : String).length = 10 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 ∨ p = 5 ∨ p = 6 ∨ p = 7 ∨ p = 8 ∨ p = 9 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.runEnd, Pure.negativeArgumentAt, Pure.negativeIndexAt, JSString.slice] at hw

prove_correct spotEscapeFour by
  velvet_vcgen [spotEscapeFour] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) 

prove_correct spotEscapeBraces by
  velvet_vcgen [spotEscapeBraces] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨0, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.unicodeEscapeAt, JSString.slice]

prove_correct spotEscapeShort by
  velvet_vcgen [spotEscapeShort] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("\\u004" : String).length = 5 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 ∨ p = 4 := by omega
  rcases hp' with rfl | rfl | rfl | rfl | rfl <;> simp (config := {decide := true})  at hw

prove_correct spotEscapeEmptyBraces by
  velvet_vcgen [spotEscapeEmptyBraces] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("\\u{}" : String).length = 4 := by decide
  have hp' : p = 0 ∨ p = 1 ∨ p = 2 ∨ p = 3 := by omega
  rcases hp' with rfl | rfl | rfl | rfl <;> simp (config := {decide := true}) [Pure.runEnd, Pure.unicodeEscapeAt, JSString.slice] at hw

prove_correct spotHidden by
  velvet_vcgen [spotHidden] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) 

prove_correct spotHiddenNone by
  velvet_vcgen [spotHiddenNone] with (expose_names; try finish)
  have h := ensures_1
  rw [Bool.eq_false_iff]
  intro ht
  obtain ⟨p, hp, hw⟩ := h.mp ht
  have hn : ("ab" : String).length = 2 := by decide
  have hp' : p = 0 ∨ p = 1 := by omega
  rcases hp' with rfl | rfl <;> simp (config := {decide := true})  at hw

prove_correct spotNegativeSplice by
  velvet_vcgen [spotNegativeSplice] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.negativeArgumentAt, Pure.negativeIndexAt, JSString.slice]

prove_correct spotNegativeAt by
  velvet_vcgen [spotNegativeAt] with (expose_names; try finish)
  have h := ensures_1
  refine h.mpr ⟨1, by decide, ?_⟩
  simp (config := {decide := true}) [Pure.runEnd, Pure.negativeArgumentAt, Pure.negativeIndexAt, JSString.slice]

prove_correct spotMutableVarObject by
  velvet_vcgen [spotMutableVarObject] with (expose_names; try finish)
  subst_vars
  simp (config := {decide := true}) [Pure.isWordCharacter, Pure.runEnd, Pure.wordEndsAfter, Pure.declaresMutableWith, Pure.declaresMutable, JSString.slice, JSString.indexOf, JSString.indexOf.go]