import «process-result-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotNothingCut by
  velvet_vcgen [spotNothingCut]
  unfold Pure.spotNothingCut
  simp only [truncationNote_spec]
  decide

prove_correct spotBothCut by
  velvet_vcgen [spotBothCut]
  unfold Pure.spotBothCut
  simp only [truncationNote_spec]
  decide

prove_correct spotStderrCut by
  velvet_vcgen [spotStderrCut]
  unfold Pure.spotStderrCut
  simp only [truncationNote_spec]
  decide

prove_correct spotEmptyStderr by
  velvet_vcgen [spotEmptyStderr]
  unfold Pure.spotEmptyStderr
  simp only [stderrExcerpt_spec]
  decide

prove_correct spotShortStderr by
  velvet_vcgen [spotShortStderr]
  unfold Pure.spotShortStderr
  simp only [stderrExcerpt_spec]
  decide

prove_correct spotShortCutStderr by
  velvet_vcgen [spotShortCutStderr]
  unfold Pure.spotShortCutStderr
  simp only [stderrExcerpt_spec]
  decide

set_option maxRecDepth 100000 in
prove_correct spotStderr500 by
  velvet_vcgen [spotStderr500]
  unfold Pure.spotStderr500
  simp only [stderrExcerpt_spec]
  decide +kernel

set_option maxRecDepth 100000 in
prove_correct spotStderr501 by
  velvet_vcgen [spotStderr501]
  unfold Pure.spotStderr501
  simp only [stderrExcerpt_spec]
  decide +kernel

prove_correct spotStartError by
  velvet_vcgen [spotStartError]
  unfold Pure.spotStartError
  simp only [processFailure_spec]
  decide

prove_correct spotTimeoutLeftRunning by
  velvet_vcgen [spotTimeoutLeftRunning]
  unfold Pure.spotTimeoutLeftRunning
  simp only [processFailure_spec]
  decide

prove_correct spotNonzeroExit by
  velvet_vcgen [spotNonzeroExit]
  unfold Pure.spotNonzeroExit
  simp only [processFailure_spec]
  decide

prove_correct spotSignalled by
  velvet_vcgen [spotSignalled]
  unfold Pure.spotSignalled
  simp only [processFailure_spec]
  decide

prove_correct spotStdoutCut by
  velvet_vcgen [spotStdoutCut]
  unfold Pure.spotStdoutCut
  simp only [processFailure_spec]
  decide

prove_correct spotNoFailure by
  velvet_vcgen [spotNoFailure]
  unfold Pure.spotNoFailure
  simp only [processFailure_spec]
  decide
