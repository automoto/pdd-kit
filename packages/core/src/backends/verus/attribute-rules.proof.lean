import «attribute-rules.def»
import «attribute-rules.spec»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false

open AttributeRules

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with (expose_names; try finish)

prove_correct isIdentStart by
  velvet_vcgen [isIdentStart] with (expose_names; try finish)

prove_correct isSpaceChar by
  velvet_vcgen [isSpaceChar] with (expose_names; try finish)

prove_correct rawPrefixAt by
  velvet_vcgen [rawPrefixAt] with (expose_names; try finish)

prove_correct keptAt by
  velvet_vcgen [keptAt] with (expose_names; try finish)

prove_correct plainPrefix by
  velvet_vcgen [plainPrefix] with (expose_names; try finish)

prove_correct plainAttribute by
  velvet_vcgen [plainAttribute] with (expose_names; try finish)
  · rw [plainPrefix_zero]
  · rw [invariant_2, plainPrefix_succ, ← ensures_1]; simp [if_cond]
  · rw [invariant_2, plainPrefix_succ, ← ensures_1]; simp [if_cond]

prove_correct wordAt by
  velvet_vcgen [wordAt] with (expose_names; try finish)

prove_correct linkingNameAt by
  velvet_vcgen [linkingNameAt] with (expose_names; try finish)

prove_correct firstLinkingName by
  velvet_vcgen [firstLinkingName] with (expose_names; try finish)

prove_correct pathFrom by
  velvet_vcgen [pathFrom] with (expose_names; try finish)

prove_correct readsAsPath by
  velvet_vcgen [readsAsPath] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.pathFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct appliedFrom by
  velvet_vcgen [appliedFrom] with (expose_names; try finish)

prove_correct isAppliedAttribute by
  velvet_vcgen [isAppliedAttribute] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.appliedFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct linkingOf by
  velvet_vcgen [linkingOf] with (expose_names; try finish)

prove_correct cfgAttrHeadFrom by
  velvet_vcgen [cfgAttrHeadFrom] with (expose_names; try finish)

prove_correct trailingEnd by
  velvet_vcgen [trailingEnd] with (expose_names; try finish)

prove_correct leadingEnd by
  velvet_vcgen [leadingEnd] with (expose_names; try finish)

prove_correct trimmed by
  velvet_vcgen [trimmed] with (expose_names; try finish)

prove_correct buildOnlyOf by
  velvet_vcgen [buildOnlyOf] with (expose_names; try finish)

prove_correct pathReadFrom by
  velvet_vcgen [pathReadFrom] with (expose_names; try finish)

prove_correct isDigit by
  velvet_vcgen [isDigit] with (expose_names; try finish)

prove_correct preludeFrom by
  velvet_vcgen [preludeFrom] with (expose_names; try finish)

prove_correct attributePath by
  velvet_vcgen [attributePath] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct cfgAttrHeadEnd by
  velvet_vcgen [cfgAttrHeadEnd] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.cfgAttrHeadFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct trailingEndOf by
  velvet_vcgen [trailingEndOf] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.trailingEnd]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc])

prove_correct leadingEndOf by
  velvet_vcgen [leadingEndOf] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.leadingEnd]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct trimText by
  velvet_vcgen [trimText] with (expose_names; try finish)
  rw [Pure.trimmed]; simp_all

prove_correct readBuildOnly by
  velvet_vcgen [readBuildOnly] with (expose_names; try finish)
  all_goals (rw [Pure.buildOnlyOf]; simp_all)

prove_correct readPath by
  velvet_vcgen [readPath] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.pathReadFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

set_option maxHeartbeats 4000000 in
prove_correct preludeEnd by
  velvet_vcgen [preludeEnd] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1 (by simp_all)]
    clear invariant_1 invariant_2
    conv_rhs => rw [Pure.preludeFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct attributePathOf by
  velvet_vcgen [attributePathOf] with (expose_names; try finish)
  rw [Pure.attributePath]; simp_all

prove_correct isBuiltinAttribute by
  velvet_vcgen [isBuiltinAttribute] with (expose_names; try finish)

prove_correct depthAfter by
  velvet_vcgen [depthAfter] with (expose_names; try finish)

set_option maxHeartbeats 2000000 in
prove_correct hasTopLevelComma by
  velvet_vcgen [hasTopLevelComma] with (expose_names; try finish)
  · rw [depthAfter_zero]
  all_goals (rw [invariant_2, depthAfter_succ]; simp_all <;> tauto)

prove_correct segmentStartFrom by
  velvet_vcgen [segmentStartFrom] with (expose_names; try finish)

prove_correct lastSegment by
  velvet_vcgen [lastSegment] with (expose_names; try finish)

prove_correct entryNamesFrom by
  velvet_vcgen [entryNamesFrom] with (expose_names; try finish)

prove_correct buildOnlyNames by
  velvet_vcgen [buildOnlyNames] with (expose_names; try finish)

prove_correct segmentStart by
  velvet_vcgen [segmentStart] with (expose_names; try finish)
  all_goals
    try intro hd
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true'] at h_loop
    try simp only [Bool.and_eq_true, decide_eq_true_eq, Bool.not_eq_true', not_and, Bool.not_eq_false] at h_done_with
    rw [← invariant_1]
    clear invariant_1
    conv_rhs => rw [Pure.segmentStartFrom]
    try dsimp only
    split_ifs <;> (try simp_all [Bool.or_assoc]) <;> (try omega)

prove_correct lastSegmentOf by
  velvet_vcgen [lastSegmentOf] with (expose_names; try finish)
  rw [Pure.lastSegment]; simp_all

prove_correct entryNames by
  velvet_vcgen [entryNames] with (expose_names; try finish)
  all_goals
    rw [← invariant_1]
    clear invariant_1
    conv_rhs => rw [Pure.entryNamesFrom]
    try dsimp only
    split_ifs <;> (try simp_all [← Array.append_assoc]) <;> (try omega)

prove_correct namesOf by
  velvet_vcgen [namesOf] with (expose_names; try finish)
  all_goals (rw [Pure.buildOnlyNames]; simp_all)

prove_correct buildOnlyRefusal by
  velvet_vcgen [buildOnlyRefusal] with (expose_names; try finish)

prove_correct mentions by
  velvet_vcgen [mentions] with (expose_names; try finish)

prove_correct mentionsAll by
  velvet_vcgen [mentionsAll] with (expose_names; try finish)
  · simp only [Bool.not_eq_true', Bool.false_eq_true, false_iff] at if_cond ⊢
    intro h
    have := ensures_1.mpr (h k (by omega))
    simp_all
  · simp only [Bool.not_eq_true', Bool.not_eq_false] at if_cond
    rw [invariant_2, forall_lt_succ_iff k (fun j => ∃ i ≤ comment.length, Pure.wordAt comment i names[j]! = true)]
    exact ⟨fun h => ⟨h, ensures_1.mp if_cond⟩, fun h => h.1⟩

prove_correct takenOnTrust by
  velvet_vcgen [takenOnTrust] with (expose_names; try finish)
  · simp only [Classical.not_not] at if_cond
    constructor
    · intro ha
      obtain ⟨c, hc, h⟩ := invariant_2.mp ha
      exact ⟨if_cond, c, by omega, h⟩
    · rintro ⟨_, c, hc, h⟩
      by_contra ha
      have hk : comments.size ≤ k := by
        simp only [Bool.not_eq_true] at ha
        simp only [ha, Bool.not_false, Bool.and_true, decide_eq_true_eq] at h_done_with
        omega
      exact ha (invariant_2.mpr ⟨c, by omega, h⟩)
  · simp only [true_iff]
    exact ⟨k, by omega, ensures_1.mp if_cond_1⟩
  · rw [invariant_2, exists_lt_succ_iff k (fun c => ∀ j < names.size, ∃ i ≤ comments[c]!.length, Pure.wordAt comments[c]! i names[j]! = true)]
    constructor
    · exact fun h => Or.inl h
    · rintro (h | h)
      · exact h
      · exact absurd (ensures_1.mpr h) if_cond_1
  · exact invariant_2

prove_correct spotRawIdentifierPlain by
  velvet_vcgen [spotRawIdentifierPlain] with (expose_names; try finish)
  rw [ensures_1]; simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]

prove_correct spotRawAfterWordKept by
  velvet_vcgen [spotRawAfterWordKept] with (expose_names; try finish)
  rw [ensures_1]; simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]

prove_correct spotRawUsedApplied by
  velvet_vcgen [spotRawUsedApplied] with (expose_names; try finish)
  have hp : Pure.plainPrefix "r#used" "r#used".length = "used" := by
    simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
  rw [hp] at ensures_1 ensures_2 ensures_4 ensures_5
  have hl : ("used" : String).length = 4 := by decide
  have hu : ¬ a.how = "unread" := by
    rw [ensures_2]; simp (config := { decide := true }) [Pure.pathFrom, Pure.isSpaceChar, Pure.isIdentStart, Pure.isWordChar]
  have hn : ¬ a.how = "none" := by
    intro h
    have := (ensures_1 h).2 0 (by omega)
    revert this
    simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar]
  have hac : a.how = "applied" ∨ a.how = "conditional" := by
    rcases ensures_3 with h | h | h | h <;> simp_all
  obtain ⟨hne, j, hj, hjn⟩ := ensures_4 hac
  have hname : a.name = "used" := by
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3) with rfl | rfl | rfl | rfl <;>
      simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar] at hjn <;> simp_all
  exact ensures_5.mpr ⟨hu, hne, by rw [hname]; simp (config := { decide := true }) [Pure.appliedFrom, Pure.isSpaceChar, Pure.wordAt, Pure.isWordChar]⟩

prove_correct spotUnsafeUsedApplied by
  velvet_vcgen [spotUnsafeUsedApplied] with (expose_names; try finish)
  have hp : Pure.plainPrefix "unsafe(used)" "unsafe(used)".length = "unsafe(used)" := by
    simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
  rw [hp] at ensures_1 ensures_2 ensures_4 ensures_5
  have hl : ("unsafe(used)" : String).length = 12 := by decide
  have hu : ¬ a.how = "unread" := by
    rw [ensures_2]; simp (config := { decide := true }) [Pure.pathFrom, Pure.isSpaceChar, Pure.isIdentStart, Pure.isWordChar]
  have hn : ¬ a.how = "none" := by
    intro h
    have := (ensures_1 h).2 7 (by omega)
    revert this
    simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar]
  have hac : a.how = "applied" ∨ a.how = "conditional" := by
    rcases ensures_3 with h | h | h | h <;> simp_all
  obtain ⟨hne, j, hj, hjn⟩ := ensures_4 hac
  have hname : a.name = "used" := by
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 ∨ j = 8 ∨ j = 9 ∨ j = 10 ∨ j = 11) with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
      simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar] at hjn <;> simp_all
  exact ensures_5.mpr ⟨hu, hne, by rw [hname]; simp (config := { decide := true }) [Pure.appliedFrom, Pure.isSpaceChar, Pure.wordAt, Pure.isWordChar]⟩

prove_correct spotCfgAttrUsedConditional by
  velvet_vcgen [spotCfgAttrUsedConditional] with (expose_names; try finish)
  have hp : Pure.plainPrefix "cfg_attr(a,used)" "cfg_attr(a,used)".length = "cfg_attr(a,used)" := by
    simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
  rw [hp] at ensures_1 ensures_2 ensures_4 ensures_5
  have hl : ("cfg_attr(a,used)" : String).length = 16 := by decide
  have hu : ¬ a.how = "unread" := by
    rw [ensures_2]; simp (config := { decide := true }) [Pure.pathFrom, Pure.isSpaceChar, Pure.isIdentStart, Pure.isWordChar]
  have hn : ¬ a.how = "none" := by
    intro h
    have := (ensures_1 h).2 11 (by omega)
    revert this
    simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar]
  have hac : a.how = "applied" ∨ a.how = "conditional" := by
    rcases ensures_3 with h | h | h | h <;> simp_all
  obtain ⟨hne, j, hj, hjn⟩ := ensures_4 hac
  have hname : a.name = "used" := by
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7 ∨ j = 8 ∨ j = 9 ∨ j = 10 ∨ j = 11 ∨ j = 12 ∨ j = 13 ∨ j = 14 ∨ j = 15) with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
      simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar] at hjn <;> simp_all
  have hna : ¬ a.how = "applied" := by
    rw [ensures_5, hname]; simp (config := { decide := true }) [Pure.appliedFrom, Pure.isSpaceChar, Pure.wordAt, Pure.isWordChar]
  rcases hac with h | h
  · exact absurd h hna
  · exact h

prove_correct spotMacroVariableUnread by
  velvet_vcgen [spotMacroVariableUnread] with (expose_names; try finish)
  have hp : Pure.plainPrefix "$a" "$a".length = "$a" := by
    simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
  rw [hp] at ensures_2
  exact ensures_2.mpr (Or.inl (by decide))

prove_correct spotUnusedNone by
  velvet_vcgen [spotUnusedNone] with (expose_names; try finish)
  have hp : Pure.plainPrefix "unused" "unused".length = "unused" := by
    simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
  rw [hp] at ensures_1 ensures_2 ensures_4 ensures_5
  have hl : ("unused" : String).length = 6 := by decide
  have hu : ¬ a.how = "unread" := by
    rw [ensures_2]; simp (config := { decide := true }) [Pure.pathFrom, Pure.isSpaceChar, Pure.isIdentStart, Pure.isWordChar]
  have hac : ¬ (a.how = "applied" ∨ a.how = "conditional") := by
    intro h
    obtain ⟨hne, j, hj, hjn⟩ := ensures_4 h
    rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5) with rfl | rfl | rfl | rfl | rfl | rfl <;>
      simp (config := { decide := true }) [Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar] at hjn <;> simp_all
  rcases ensures_3 with h | h | h | h <;> simp_all

prove_correct spotBuildOnlyPayload by
  velvet_vcgen [spotBuildOnlyPayload] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.buildOnlyOf, Pure.cfgAttrHeadFrom, Pure.trailingEnd, Pure.trimmed, Pure.leadingEnd, Pure.isSpaceChar]

prove_correct spotPreludePath by
  velvet_vcgen [spotPreludePath] with (expose_names; try finish)
  rw [ensures_1]
  simp (config := { decide := true }) [Pure.attributePath, Pure.pathReadFrom, Pure.preludeFrom, Pure.isIdentStart, Pure.isWordChar, Pure.isSpaceChar, Pure.isDigit]

prove_correct spotPathRefused by
  velvet_vcgen [spotPathRefused] with (expose_names; try finish)
  exact ensures_3.mpr ⟨(by
      rintro ⟨j, hj, hc, _⟩
      have hl : ("path = x" : String).length = 8 := by decide
      rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6 ∨ j = 7) with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
        (revert hc; decide)), by decide, by decide, by decide⟩

prove_correct spotTwoAttributesRefused by
  velvet_vcgen [spotTwoAttributesRefused] with (expose_names; try finish)
  exact ensures_2.mpr (Or.inl ⟨1, by decide, by decide, by simp (config := { decide := true }) [Pure.depthAfter]⟩)

prove_correct spotBracketedCommaKept by
  velvet_vcgen [spotBracketedCommaKept] with (expose_names; try finish)
  exact ensures_1.mpr ⟨(by
      rintro ⟨j, hj, hc, hd⟩
      have hl : ("x(a, b)" : String).length = 7 := by decide
      rcases (by omega : j = 0 ∨ j = 1 ∨ j = 2 ∨ j = 3 ∨ j = 4 ∨ j = 5 ∨ j = 6) with rfl | rfl | rfl | rfl | rfl | rfl | rfl <;>
        first | (revert hc; decide) | (simp (config := { decide := true }) [Pure.depthAfter] at hd)), by decide, by decide, by decide, rfl⟩

prove_correct spotDeriveNames by
  velvet_vcgen [spotDeriveNames] with (expose_names; try finish)
  all_goals
    rw [ensures_1]
    simp (config := { decide := true }) [Pure.buildOnlyNames, Pure.entryNamesFrom, Pure.lastSegment, Pure.trimmed, Pure.leadingEnd, Pure.trailingEnd, Pure.segmentStartFrom, Pure.isSpaceChar]

prove_correct spotNamedTaken by
  velvet_vcgen [spotNamedTaken] with (expose_names; try finish)
  refine ensures_1.mpr ⟨rfl, 0, by decide, fun j hj => ?_⟩
  have : j = 0 := by simp at hj; omega
  subst this
  exact ⟨12, by decide, by decide⟩

prove_correct spotUnnamedNotTaken by
  velvet_vcgen [spotUnnamedNotTaken] with (expose_names; try finish)
  cases h : a
  · rfl
  · obtain ⟨_, c, hc, hall⟩ := ensures_1.mp h
    have : c = 0 := by simp at hc; omega
    subst this
    have := hall 0 (by decide)
    revert this
    decide

prove_correct spotRefusedNotTaken by
  velvet_vcgen [spotRefusedNotTaken] with (expose_names; try finish)

prove_correct spotSplitNamesNotTaken by
  velvet_vcgen [spotSplitNamesNotTaken] with (expose_names; try finish)
  cases h : a
  · rfl
  · obtain ⟨_, c, hc, hall⟩ := ensures_1.mp h
    have : c = 0 ∨ c = 1 := by simp at hc; omega
    rcases this with rfl | rfl
    · have := hall 1 (by decide)
      revert this
      decide
    · have := hall 0 (by decide)
      revert this
      decide

prove_correct spotEveryBuiltin by
  velvet_vcgen [spotEveryBuiltin] with (expose_names; try finish)
  simp (config := { decide := true }) [Pure.spotEveryBuiltin, Pure.isBuiltinAttribute]

prove_correct spotEveryLinkingName by
  velvet_vcgen [spotEveryLinkingName] with (expose_names; try finish)
  simp (config := { decide := true }) [Pure.spotEveryLinkingName, Pure.linkingNameAt, Pure.wordAt, Pure.isWordChar]

prove_correct spotCharacterClasses by
  velvet_vcgen [spotCharacterClasses] with (expose_names; try finish)
  simp (config := { decide := true }) [Pure.spotCharacterClasses, Pure.isIdentStart, Pure.isWordChar, Pure.isDigit, Pure.isSpaceChar]

prove_correct spotRawAfterBracket by
  velvet_vcgen [spotRawAfterBracket] with (expose_names; try finish)
  rw [ensures_1]; simp (config := { decide := true }) [Pure.plainPrefix, Pure.keptAt, Pure.rawPrefixAt, Pure.isIdentStart, Pure.isWordChar]
