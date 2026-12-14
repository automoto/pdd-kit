import «watch-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotBothTerminals by
  velvet_vcgen [spotBothTerminals] with finish [Pure.spotBothTerminals]

prove_correct spotPipedOutput by
  velvet_vcgen [spotPipedOutput] with finish [Pure.spotPipedOutput]

prove_correct spotEmptyPanel by
  velvet_vcgen [spotEmptyPanel] with finish [Pure.spotEmptyPanel]

prove_correct spotExactFit by
  velvet_vcgen [spotExactFit] with finish [Pure.spotExactFit]

prove_correct spotTinyScreen by
  velvet_vcgen [spotTinyScreen] with finish [Pure.spotTinyScreen]

prove_correct spotNoPointer by
  velvet_vcgen [spotNoPointer] with finish [Pure.spotNoPointer]

prove_correct spotLastPointer by
  velvet_vcgen [spotLastPointer] with finish [Pure.spotLastPointer]

prove_correct spotNoExpectation by
  velvet_vcgen [spotNoExpectation] with finish [Pure.spotNoExpectation]

prove_correct spotSameSelection by
  velvet_vcgen [spotSameSelection] with finish [Pure.spotSameSelection]

prove_correct spotChangedSelection by
  velvet_vcgen [spotChangedSelection] with finish [Pure.spotChangedSelection]
