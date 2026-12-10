import «agent-variable-rules.def»
import «agent-variable-rules.spec»

set_option velvet.semantics.termination "total"

open AgentVariableRules

prove_correct firstPlaces by
  velvet_vcgen [firstPlaces] with finish

prove_correct distinctNames by
  velvet_vcgen [distinctNames] with (expose_names; try finish)
  · rw [firstPlaces_zero]
  · have hk : k = names.size := by omega
    subst hk; subst invariant_2
    exact firstPlaces_nodup names names.size
  · have hk : k = names.size := by omega
    subst hk; subst invariant_2
    exact firstPlaces_contains names names.size
  · rw [firstPlaces_succ, ← invariant_2]; simp_all
  · rw [firstPlaces_succ, ← invariant_2]; simp_all

prove_correct firstSet by
  velvet_vcgen [firstSet] with (expose_names; try finish)

prove_correct spotDistinctKeepsOrder by
  velvet_vcgen [spotDistinctKeepsOrder] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [firstPlaces_succ, firstPlaces_zero])

prove_correct spotDistinctSharedOnce by
  velvet_vcgen [spotDistinctSharedOnce] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [firstPlaces_succ, firstPlaces_zero])

prove_correct spotDistinctFirstPlace by
  velvet_vcgen [spotDistinctFirstPlace] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [firstPlaces_succ, firstPlaces_zero])

prove_correct spotDistinctNone by
  velvet_vcgen [spotDistinctNone] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [firstPlaces_zero])

prove_correct spotFirstSetSkipsEmpty by
  velvet_vcgen [spotFirstSetSkipsEmpty] with (expose_names; try finish)
  have h := ensures_1 1 (by decide) (by decide) (by intro j hj; have : j = 0 := (by omega); subst this; decide)
  simpa using h

prove_correct spotFirstSetFirstWins by
  velvet_vcgen [spotFirstSetFirstWins] with (expose_names; try finish)
  have h := ensures_1 0 (by decide) (by decide) (by intro j hj; omega)
  simpa using h

prove_correct spotFirstSetFallback by
  velvet_vcgen [spotFirstSetFallback] with (expose_names; try finish)

prove_correct spotFirstSetNoVariables by
  velvet_vcgen [spotFirstSetNoVariables] with (expose_names; try finish)
