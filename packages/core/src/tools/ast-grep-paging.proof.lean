import «ast-grep-paging.def»

set_option velvet.semantics.termination "total"

prove_correct validSkip by
  velvet_vcgen [validSkip] with finish [Pure.validSkip]

prove_correct nextPageSkip by
  velvet_vcgen [nextPageSkip] with finish [Pure.nextPageSkip]

/-- While the native page lies inside a total that fits a u32, the next page's skip is one the skip rule takes. -/
theorem nextPageSkip_taken_by_skip_rule (skip shown total : Int) (h_skip : skip ≥ 0) (h_shown : shown ≥ 0)
    (h_inside : skip + shown < total) (h_total : total ≤ 4294967295) :
    Pure.validSkip (Pure.nextPageSkip skip shown total) = true := by
  simp [Pure.validSkip, Pure.nextPageSkip]
  omega

prove_correct decimal by
  velvet_vcgen [decimal] with finish

prove_correct limitLine by
  velvet_vcgen [limitLine] with finish [Pure.limitLine, Pure.nextPageSkip, Pure.decimal, String.empty_append]
