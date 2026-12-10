import «replay-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotTraceEndAgrees by
  velvet_vcgen [spotTraceEndAgrees] with (expose_names; try finish)
  all_goals
    unfold Pure.spotTraceEndAgrees
    exact (traceVerdict_spec "counterexample" "TraceUnfinished" "TraceUnfinished").1.mpr (by decide)

prove_correct spotPassDisagrees by
  velvet_vcgen [spotPassDisagrees] with (expose_names; try finish)
  all_goals
    unfold Pure.spotPassDisagrees
    exact (traceVerdict_spec "pass" "" "TraceUnfinished").2.1.mpr rfl

prove_correct spotUncheckedIsError by
  velvet_vcgen [spotUncheckedIsError] with (expose_names; try finish)
  all_goals
    unfold Pure.spotUncheckedIsError
    have ⟨h1, h2, h3⟩ := traceVerdict_spec "unchecked" "" "TraceUnfinished"
    rcases h3 with h | h | h
    · exact absurd (h1.mp h) (by decide)
    · exact absurd (h2.mp h) (by decide)
    · exact h

prove_correct spotTlcErrorIsError by
  velvet_vcgen [spotTlcErrorIsError] with (expose_names; try finish)
  all_goals
    unfold Pure.spotTlcErrorIsError
    have ⟨h1, h2, h3⟩ := traceVerdict_spec "error" "" "TraceUnfinished"
    rcases h3 with h | h | h
    · exact absurd (h1.mp h) (by decide)
    · exact absurd (h2.mp h) (by decide)
    · exact h

prove_correct spotOtherInvariantIsError by
  velvet_vcgen [spotOtherInvariantIsError] with (expose_names; try finish)
  all_goals
    unfold Pure.spotOtherInvariantIsError
    have ⟨h1, h2, h3⟩ := traceVerdict_spec "counterexample" "TypeOK" "TraceUnfinished"
    rcases h3 with h | h | h
    · exact absurd (h1.mp h) (by decide)
    · exact absurd (h2.mp h) (by decide)
    · exact h

prove_correct spotNoTraceEndIsError by
  velvet_vcgen [spotNoTraceEndIsError] with (expose_names; try finish)
  all_goals
    unfold Pure.spotNoTraceEndIsError
    have ⟨h1, h2, h3⟩ := traceVerdict_spec "counterexample" "" ""
    rcases h3 with h | h | h
    · exact absurd (h1.mp h) (by decide)
    · exact absurd (h2.mp h) (by decide)
    · exact h
