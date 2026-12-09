import «null-file.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotWindowsNul by
  velvet_vcgen [spotWindowsNul] with (expose_names)
  have h := nullFile_spec "win32"
  simp only [Pure.spotWindowsNul]
  simp_all (config := { decide := true })

prove_correct spotLinuxDevNull by
  velvet_vcgen [spotLinuxDevNull] with (expose_names)
  have h := nullFile_spec "linux"
  simp only [Pure.spotLinuxDevNull]
  simp_all (config := { decide := true })
