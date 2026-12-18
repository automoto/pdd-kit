import «update-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotPatchOrder by
  velvet_vcgen [spotPatchOrder]
  simp only [Pure.spotPatchOrder]
  have h := compareRelease_spec { major := 0, minor := 0, patch := 10, stable := true } { major := 0, minor := 0, patch := 9, stable := true }
  simp at h
  exact h

prove_correct spotStableAfterRc by
  velvet_vcgen [spotStableAfterRc]
  simp only [Pure.spotStableAfterRc]
  have h := compareRelease_spec { major := 1, minor := 0, patch := 0, stable := true } { major := 1, minor := 0, patch := 0, stable := false }
  simp at h
  exact h

prove_correct spotUnmanaged by
  velvet_vcgen [spotUnmanaged] with finish [Pure.spotUnmanaged]

prove_correct spotUpgrade by
  velvet_vcgen [spotUpgrade] with finish [Pure.spotUpgrade]

prove_correct spotNoDowngrade by
  velvet_vcgen [spotNoDowngrade] with finish [Pure.spotNoDowngrade]

prove_correct spotCurrent by
  velvet_vcgen [spotCurrent] with finish [Pure.spotCurrent]

prove_correct spotUnstable by
  velvet_vcgen [spotUnstable] with finish [Pure.spotUnstable]

prove_correct spotNoticeTooSoon by
  velvet_vcgen [spotNoticeTooSoon]
  simp only [Pure.spotNoticeTooSoon]
  have h := noticeDecision_spec "1.0.0" false true 1 true 1 1 86400000
  simp at h
  generalize noticeDecision "1.0.0" false true 1 true 1 1 86400000 = result at *
  cases result
  grind

prove_correct spotNoticeDue by
  velvet_vcgen [spotNoticeDue]
  simp only [Pure.spotNoticeDue]
  have h := noticeDecision_spec "1.0.0" false true 1 true 1 1 86400001
  simp at h
  generalize noticeDecision "1.0.0" false true 1 true 1 1 86400001 = result at *
  cases result
  grind

prove_correct spotNoticeDisabled by
  velvet_vcgen [spotNoticeDisabled]
  simp only [Pure.spotNoticeDisabled]
  have h := noticeDecision_spec "1.0.0" true true 1 false (-1) (-1) 0
  simp at h
  generalize noticeDecision "1.0.0" true true 1 false (-1) (-1) 0 = result at *
  cases result
  grind

prove_correct spotCheckoutNotice by
  velvet_vcgen [spotCheckoutNotice]
  simp only [Pure.spotCheckoutNotice]
  have h := noticeDecision_spec "0.0.0" false true 1 false (-1) (-1) 0
  simp at h
  generalize noticeDecision "0.0.0" false true 1 false (-1) (-1) 0 = result at *
  cases result
  grind
