import «scenario-rules.def»
import «scenario-rules.spec»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

prove_correct isSpace by
  velvet_vcgen [isSpace] with (expose_names; try finish)

prove_correct isLineBreak by
  velvet_vcgen [isLineBreak] with (expose_names; try finish)

prove_correct trimmedStart by
  velvet_vcgen [trimmedStart] with (expose_names; try finish)

prove_correct trimmedEnd by
  velvet_vcgen [trimmedEnd] with (expose_names; try finish)

prove_correct holdsAt by
  velvet_vcgen [holdsAt] with (expose_names; try finish)

prove_correct holdsWithin by
  velvet_vcgen [holdsWithin] with (expose_names; try finish)

prove_correct lineBreakAt by
  velvet_vcgen [lineBreakAt] with (expose_names; try finish)

prove_correct trimStartAt by
  velvet_vcgen [trimStartAt] with (expose_names; try finish)
  all_goals try (
    by_cases hm : more = true
    · rw [invariant_2 hm]
      conv_rhs => unfold Pure.trimmedStart
      simp_all
    · exact (invariant_3 hm).symm)
  case invariant_2 =>
    intro hm
    rw [invariant_2 hm]
    conv_lhs => unfold Pure.trimmedStart
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    subst ensures_1
    simp [show ¬ «at» ≥ «to» by omega, if_cond]
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_2 h_loop.1]
    unfold Pure.trimmedStart
    subst ensures_1
    simp [if_cond]

prove_correct trimEndAt by
  velvet_vcgen [trimEndAt] with (expose_names; try finish)
  all_goals try (
    by_cases hm : more = true
    · rw [invariant_2 hm]
      conv_rhs => unfold Pure.trimmedEnd
      simp_all
    · exact (invariant_3 hm).symm)
  case invariant_2 =>
    intro hm
    rw [invariant_2 hm]
    conv_lhs => unfold Pure.trimmedEnd
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    subst ensures_1
    simp [show ¬ «at» ≤ «from» by omega, if_cond]
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_2 h_loop.1]
    unfold Pure.trimmedEnd
    subst ensures_1
    simp [if_cond]

prove_correct breakAt by
  velvet_vcgen [breakAt] with (expose_names; try finish)
  all_goals try (
    by_cases hm : more = true
    · rw [invariant_2 hm]
      conv_rhs => unfold Pure.lineBreakAt
      simp_all
    · exact (invariant_3 hm).symm)
  case invariant_2 =>
    intro hm
    rw [invariant_2 hm]
    conv_lhs => unfold Pure.lineBreakAt
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    subst ensures_1
    simp [show ¬ «at» ≥ «to» by omega, if_cond]
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_2 h_loop.1]
    unfold Pure.lineBreakAt
    subst ensures_1
    simp [if_cond]

prove_correct scenarioKeyword by
  velvet_vcgen [scenarioKeyword] with (expose_names; try finish)

set_option maxHeartbeats 1000000 in
prove_correct lineKind by
  velvet_vcgen [lineKind] with (expose_names; try finish)
  all_goals
    have hF := ScenarioRules.feature_first text start «end»
    have hK := ScenarioRules.keyword_first text start «end»
    have hKL := ScenarioRules.keyword_le text start «end»
    have hB := ScenarioRules.scenario_break_le text start «end»
    unfold Pure.lineKind
    by_cases h0 : start < «end»
    · have h0' : ¬ «end» ≤ start := by omega
      simp only [h0', ite_false]
      by_cases h1 : JSString.slice text start (start + 1) = "#"
      · have hf : Pure.holdsWithin text start «end» "Feature:" = false := by
          cases h : Pure.holdsWithin text start «end» "Feature:"
          · rfl
          · exact absurd (hF h) (by rw [h1]; decide)
        have hk : Pure.scenarioKeyword text start «end» = 0 := by
          rcases Nat.eq_zero_or_pos (Pure.scenarioKeyword text start «end») with h | h
          · exact h
          · rcases hK h with h' | h' <;> (rw [h1] at h'; exact absurd h' (by decide))
        simp_all
      · by_cases h2 : JSString.slice text start (start + 1) = "@"
        · have hf : Pure.holdsWithin text start «end» "Feature:" = false := by
            cases h : Pure.holdsWithin text start «end» "Feature:"
            · rfl
            · exact absurd (hF h) (by rw [h2]; decide)
          have hk : Pure.scenarioKeyword text start «end» = 0 := by
            rcases Nat.eq_zero_or_pos (Pure.scenarioKeyword text start «end») with h | h
            · exact h
            · rcases hK h with h' | h' <;> (rw [h2] at h'; exact absurd h' (by decide))
          simp_all
        · cases hf : Pure.holdsWithin text start «end» "Feature:"
          · by_cases hk : Pure.scenarioKeyword text start «end» = 0
            · simp_all
            · have hb := hB (by omega)
              by_cases hl : Pure.lineBreakAt text (Pure.trimmedStart text (start + Pure.scenarioKeyword text start «end») «end») «end» < «end»
              · split_ifs <;> simp_all <;> omega
              · have he : Pure.lineBreakAt text (Pure.trimmedStart text (start + Pure.scenarioKeyword text start «end») «end») «end» = «end» := by omega
                split_ifs <;> simp_all <;> omega
          · have hk : Pure.scenarioKeyword text start «end» = 0 := by
              rcases Nat.eq_zero_or_pos (Pure.scenarioKeyword text start «end») with h | h
              · exact h
              · have := hF hf
                rcases hK h with h' | h' <;> (rw [this] at h'; exact absurd h' (by decide))
            split_ifs <;> simp_all
    · have h0' : «end» ≤ start := by omega
      have hfw : Pure.holdsWithin text start «end» "Feature:" = false := by
        cases h : Pure.holdsWithin text start «end» "Feature:"
        · rfl
        · have := (ScenarioRules.holdsWithin_holds text _ start «end» h).2
          rw [show ("Feature:" : String).length = 8 by decide] at this
          omega
      have hk : Pure.scenarioKeyword text start «end» = 0 := by
        rcases Nat.eq_zero_or_pos (Pure.scenarioKeyword text start «end») with h | h
        · exact h
        · have := hKL h; omega
      split_ifs <;> simp_all

prove_correct titleOf by
  velvet_vcgen [titleOf] with (expose_names; try finish)

prove_correct readLineKind by
  velvet_vcgen [readLineKind] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.lineKind; split_ifs <;> simp_all)

prove_correct readTitle by
  velvet_vcgen [readTitle] with (expose_names; try finish)
  all_goals (subst_vars; unfold Pure.titleOf; rfl)

prove_correct tagsFrom by
  velvet_vcgen [tagsFrom] with (expose_names; try finish)

set_option maxHeartbeats 1000000 in
prove_correct lineTags by
  velvet_vcgen [lineTags] with (expose_names; try finish)
  all_goals try rw [← invariant_3]
  all_goals try (conv_rhs => unfold Pure.tagsFrom)
  all_goals try (simp_all; done)
  all_goals (by_cases ho : «open» = true <;> simp_all)

prove_correct noScenarios by
  velvet_vcgen [noScenarios] with (expose_names; try finish)

prove_correct scenariosFrom by
  velvet_vcgen [scenariosFrom] with (try finish)

set_option maxHeartbeats 1000000 in
prove_correct readScenarios by
  velvet_vcgen [readScenarios] with (expose_names; try finish)
  all_goals try (subst_vars; simp [Pure.noScenarios]; done)
  all_goals try subst_vars
  all_goals try (
    have hc : ¬(«at» < text.length ∧ ¬JSString.slice text «at» («at» + 1) = "\n") := (by simpa using if_cond)
    rw [← invariant_5]
    conv_rhs => unfold Pure.scenariosFrom
    simp only [show ¬ «at» > text.length by omega, hc, ne_eq, ite_false]
    simp_all
    done)
  all_goals try (rw [← invariant_5]; (conv_rhs => unfold Pure.scenariosFrom); simp_all; done)
  all_goals try (
    have h1 := ScenarioRules.trimmedStart_bounds text _ lineStart «at» rfl invariant_1
    have h2 := ScenarioRules.trimmedEnd_bounds text (Pure.trimmedStart text lineStart «at») _ «at» rfl h1.2
    omega)
  all_goals (
    have hc : ¬(«at» < text.length ∧ ¬JSString.slice text «at» («at» + 1) = "\n") := (by simpa using if_cond)
    rw [← invariant_5]
    (conv_rhs => unfold Pure.scenariosFrom)
    simp only [show ¬ «at» > text.length by omega, hc, ne_eq, ite_false]
    have hs : ¬ (Pure.trimmedStart text lineStart «at» ≥ Pure.trimmedEnd text (Pure.trimmedStart text lineStart «at») «at») := by omega
    have hk := ensures_1_3.symm
    simp only [hs, hk, ite_false]
    simp)

prove_correct isEvidenceTag by
  velvet_vcgen [isEvidenceTag] with (expose_names; try finish)

set_option maxHeartbeats 1000000 in
prove_correct testNamesOf by
  velvet_vcgen [testNamesOf] with (expose_names; try finish)
  all_goals try rw [← invariant_3]
  all_goals try (conv_rhs => unfold Pure.namesFrom)
  all_goals try simp_all

prove_correct namesFrom by
  velvet_vcgen [namesFrom] with (expose_names; try finish)

prove_correct endsTarget by
  velvet_vcgen [endsTarget] with (expose_names; try finish)

prove_correct targetEnd by
  velvet_vcgen [targetEnd] with (expose_names; try finish)

prove_correct targetStop by
  velvet_vcgen [targetStop] with (expose_names; try finish)
  all_goals try (
    by_cases hm : more = true
    · rw [invariant_2 hm]
      conv_rhs => unfold Pure.targetEnd
      simp_all
    · exact (invariant_3 hm).symm)
  case invariant_2 =>
    intro hm
    rw [invariant_2 hm]
    conv_lhs => unfold Pure.targetEnd
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    subst ensures_1
    simp [show ¬ «at» ≥ text.length by omega, if_cond]
  case invariant_3 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
    rw [invariant_2 h_loop.1]
    unfold Pure.targetEnd
    subst ensures_1
    simp [if_cond]

prove_correct targetsFrom by
  velvet_vcgen [targetsFrom] with (expose_names; try finish)

set_option maxHeartbeats 1000000 in
prove_correct linkTargetsOf by
  velvet_vcgen [linkTargetsOf] with (expose_names; try finish)
  all_goals try subst_vars
  all_goals try (
    rw [← invariant_2]
    (conv_rhs => unfold Pure.targetsFrom)
    simp_all [show ¬ «at» ≥ text.length by omega])
  case ensures_1 =>
    rw [← invariant_2]
    unfold Pure.targetsFrom
    simp [show «at» ≥ text.length by omega]
  case invariant_1 =>
    rcases Nat.lt_or_ge text.length («at» + 2) with h | h
    · exfalso
      have : Pure.targetEnd text («at» + 2) = «at» + 2 := by unfold Pure.targetEnd; simp [show «at» + 2 ≥ text.length by omega]
      omega
    · exact (ScenarioRules.targetEnd_bounds text _ («at» + 2) rfl).2 h
  case invariant_3 =>
    intro i hi
    have hle : Pure.targetEnd text («at» + 2) ≤ text.length := by
      rcases Nat.lt_or_ge text.length («at» + 2) with h | h
      · exfalso
        have : Pure.targetEnd text («at» + 2) = «at» + 2 := by unfold Pure.targetEnd; simp [show «at» + 2 ≥ text.length by omega]
        omega
      · exact (ScenarioRules.targetEnd_bounds text _ («at» + 2) rfl).2 h
    rw [Array.size_push] at hi
    rcases Nat.lt_or_ge i targets.size with h | h
    · rw [ScenarioRules.push_lt targets _ i h]; exact invariant_3 i h
    · have : i = targets.size := by omega
      subst this
      rw [ScenarioRules.push_at]
      exact ScenarioRules.slice_ne_empty text («at» + 2) _ if_cond_1 hle

set_option maxHeartbeats 4000000 in
prove_correct spotScenarioTags by
  velvet_vcgen [spotScenarioTags]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel
  case ensures_5 => subst ensures_1; decide +kernel
  case ensures_6 => subst ensures_1; decide +kernel
  case ensures_7 => subst ensures_1; decide +kernel
  case ensures_8 => subst ensures_1; decide +kernel
  case ensures_9 => subst ensures_1; decide +kernel
  case ensures_10 => subst ensures_1; decide +kernel
  case ensures_11 => subst ensures_1; decide +kernel
  case ensures_12 => subst ensures_1; decide +kernel
  case ensures_13 => subst ensures_1; decide +kernel
  case ensures_14 => subst ensures_1; decide +kernel
  case ensures_15 => subst ensures_1; decide +kernel
  case ensures_16 => subst ensures_1; decide +kernel
  case ensures_17 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotStepDropsTags by
  velvet_vcgen [spotStepDropsTags]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotKeywordLines by
  velvet_vcgen [spotKeywordLines]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel
  case ensures_5 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotLineBreakInTitle by
  velvet_vcgen [spotLineBreakInTitle]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotOutline by
  velvet_vcgen [spotOutline]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotTagLine by
  velvet_vcgen [spotTagLine]
  all_goals expose_names
  all_goals try exact termination_semantics
  case require_1 => decide
  case require_2 => decide
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel
  case ensures_5 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotTestNames by
  velvet_vcgen [spotTestNames]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_2; decide +kernel
  case ensures_2 => subst ensures_2; decide +kernel
  case ensures_3 => subst ensures_2; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotSecondFeature by
  velvet_vcgen [spotSecondFeature]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotFeatureColon by
  velvet_vcgen [spotFeatureColon]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel
  case ensures_5 => subst ensures_1; decide +kernel

prove_correct spotEmptyLine by
  velvet_vcgen [spotEmptyLine]
  case ensures_1 => unfold Pure.spotEmptyLine; decide +kernel

prove_correct spotKeywordBounds by
  velvet_vcgen [spotKeywordBounds]
  case ensures_1 => unfold Pure.spotKeywordBounds; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotLinkTargets by
  velvet_vcgen [spotLinkTargets]
  all_goals expose_names
  all_goals try exact termination_semantics
  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel

set_option maxHeartbeats 4000000 in
prove_correct spotLinkTargetEdges by
  velvet_vcgen [spotLinkTargetEdges]
  all_goals expose_names
  all_goals try exact termination_semantics

  case ensures_1 => subst ensures_1; decide +kernel
  case ensures_2 => subst ensures_1; decide +kernel
  case ensures_3 => subst ensures_1; decide +kernel
  case ensures_4 => subst ensures_1; decide +kernel