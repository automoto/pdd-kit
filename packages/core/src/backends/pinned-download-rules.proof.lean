import «pinned-download-rules.def»

set_option velvet.semantics.termination "total"

prove_correct matchesPin by
  velvet_vcgen [matchesPin] with finish [Pure.matchesPin]

prove_correct verifiedDownloadLines by
  velvet_vcgen [verifiedDownloadLines] with (expose_names; try finish)
  all_goals simp [Pure.verifiedDownloadLines]

prove_correct pinnedInstallLines by
  velvet_vcgen [pinnedInstallLines] with (expose_names; try finish)
  · simp [Pure.pinnedInstallLines, Pure.verifiedDownloadLines]
  · simp [Pure.pinnedInstallLines]
  · intro k hk _
    have hs : (Pure.verifiedDownloadLines part file url sha256).size = 4 := by simp [Pure.verifiedDownloadLines]
    simp only [Pure.pinnedInstallLines]
    rw [getElem!_pos _ (k + 1) (by simp [hs]; omega), getElem!_pos _ k (by omega)]
    simp only [Array.append_assoc]
    rw [Array.getElem_append_right (by simp)]
    simp only [List.size_toArray, List.length_cons, List.length_nil, Nat.zero_add, Nat.add_sub_cancel]
    rw [Array.getElem_append_left]
  · intro k hk
    have hs : (Pure.verifiedDownloadLines part file url sha256).size = 4 := by simp [Pure.verifiedDownloadLines]
    simp only [Pure.pinnedInstallLines]
    rw [getElem!_pos _ (k + 5) (by simp [hs]; omega), getElem!_pos _ k hk]
    rw [Array.getElem_append_right (by simp [hs])]
    congr 1

prove_correct isPinnedSha512 by
  velvet_vcgen [isPinnedSha512] with (expose_names; try finish)

prove_correct fetchTakesArguments by
  velvet_vcgen [fetchTakesArguments] with (expose_names; try finish)

prove_correct wrongDigests by
  velvet_vcgen [wrongDigests] with (expose_names; try finish)
  all_goals
    simp only [Pure.wrongDigests, Pure.matchesPin]
    by_cases h1 : found256 = pinned256 <;> by_cases h2 : found512 = pinned512 <;> cases sha512Pinned <;> simp_all
