import «new-file-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotTakenName by
  velvet_vcgen [spotTakenName] with (expose_names)
  have h := linkFailure_spec "EEXIST"
  simp only [Pure.spotTakenName]
  simp_all (config := { decide := true })

prove_correct spotLinuxFat by
  velvet_vcgen [spotLinuxFat] with (expose_names)
  have h := linkFailure_spec "EPERM"
  simp only [Pure.spotLinuxFat]
  simp_all (config := { decide := true })

prove_correct spotMacExfat by
  velvet_vcgen [spotMacExfat] with (expose_names)
  have h := linkFailure_spec "ENOTSUP"
  simp only [Pure.spotMacExfat]
  simp_all (config := { decide := true })

prove_correct spotOperationNotSupported by
  velvet_vcgen [spotOperationNotSupported] with (expose_names)
  have h := linkFailure_spec "EOPNOTSUPP"
  simp only [Pure.spotOperationNotSupported]
  simp_all (config := { decide := true })

prove_correct spotNoLinkCall by
  velvet_vcgen [spotNoLinkCall] with (expose_names)
  have h := linkFailure_spec "ENOSYS"
  simp only [Pure.spotNoLinkCall]
  simp_all (config := { decide := true })

prove_correct spotAnotherVolume by
  velvet_vcgen [spotAnotherVolume] with (expose_names)
  have h := linkFailure_spec "EXDEV"
  simp only [Pure.spotAnotherVolume]
  simp_all (config := { decide := true })

prove_correct spotWindowsFat by
  velvet_vcgen [spotWindowsFat] with (expose_names)
  have h := linkFailure_spec "EISDIR"
  simp only [Pure.spotWindowsFat]
  simp_all (config := { decide := true })

prove_correct spotPermissionRethrown by
  velvet_vcgen [spotPermissionRethrown] with (expose_names)
  have h := linkFailure_spec "EACCES"
  simp only [Pure.spotPermissionRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3

prove_correct spotFullVolumeRethrown by
  velvet_vcgen [spotFullVolumeRethrown] with (expose_names)
  have h := linkFailure_spec "ENOSPC"
  simp only [Pure.spotFullVolumeRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3

prove_correct spotReadOnlyRethrown by
  velvet_vcgen [spotReadOnlyRethrown] with (expose_names)
  have h := linkFailure_spec "EROFS"
  simp only [Pure.spotReadOnlyRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3

prove_correct spotUnknownRethrown by
  velvet_vcgen [spotUnknownRethrown] with (expose_names)
  have h := linkFailure_spec "EWHATEVER"
  simp only [Pure.spotUnknownRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3

prove_correct spotNoCodeRethrown by
  velvet_vcgen [spotNoCodeRethrown] with (expose_names)
  have h := linkFailure_spec ""
  simp only [Pure.spotNoCodeRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3

prove_correct spotLowercaseRethrown by
  velvet_vcgen [spotLowercaseRethrown] with (expose_names)
  have h := linkFailure_spec "eperm"
  simp only [Pure.spotLowercaseRethrown]
  obtain ⟨h1, h2, h3⟩ := h
  rcases h3 with h3 | h3 | h3
  · exact absurd (h1.mp h3) (by decide)
  · exact absurd (h2.mp h3) (by decide)
  · exact h3
