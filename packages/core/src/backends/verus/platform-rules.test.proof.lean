import «platform-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotMuslName by
  velvet_vcgen [spotMuslName] with (expose_names)
  have h := platformName_spec "linux" "x64" true
  simp only [Pure.spotMuslName]
  simp_all (config := { decide := true })

prove_correct spotGlibcName by
  velvet_vcgen [spotGlibcName] with (expose_names)
  have h := platformName_spec "linux" "arm64" false
  simp only [Pure.spotGlibcName]
  simp_all (config := { decide := true })

prove_correct spotMuslTakesMuslBuild by
  velvet_vcgen [spotMuslTakesMuslBuild] with (expose_names)
  have h := buildFor_spec #["linux-x64", "linux-x64-musl"] "linux-x64-musl"
  simp only [Pure.spotMuslTakesMuslBuild]
  generalize buildFor #["linux-x64", "linux-x64-musl"] "linux-x64-musl" = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotMuslRefusesGlibcBuild by
  velvet_vcgen [spotMuslRefusesGlibcBuild] with (expose_names)
  have h := buildFor_spec #["linux-x64"] "linux-x64-musl"
  simp only [Pure.spotMuslRefusesGlibcBuild]
  generalize buildFor #["linux-x64"] "linux-x64-musl" = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotArmWindowsEmulates by
  velvet_vcgen [spotArmWindowsEmulates] with (expose_names)
  have h := buildFor_spec #["linux-x64", "win32-x64"] "win32-arm64"
  simp only [Pure.spotArmWindowsEmulates]
  generalize buildFor #["linux-x64", "win32-x64"] "win32-arm64" = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })
  grind

prove_correct spotArmWindowsOwnBuild by
  velvet_vcgen [spotArmWindowsOwnBuild] with (expose_names)
  have h := buildFor_spec #["win32-arm64", "win32-x64"] "win32-arm64"
  simp only [Pure.spotArmWindowsOwnBuild]
  generalize buildFor #["win32-arm64", "win32-x64"] "win32-arm64" = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotArmMacRefusesX64 by
  velvet_vcgen [spotArmMacRefusesX64] with (expose_names)
  have h := buildFor_spec #["darwin-x64"] "darwin-arm64"
  simp only [Pure.spotArmMacRefusesX64]
  generalize buildFor #["darwin-x64"] "darwin-arm64" = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotRowTakesArmWindows by
  velvet_vcgen [spotRowTakesArmWindows] with (expose_names)
  have h := rowFor_spec "win32-x64" "MINGW*-x86_64" "MINGW*-ARM64-*" #["win32-x64"]
  simp only [Pure.spotRowTakesArmWindows]
  generalize rowFor "win32-x64" "MINGW*-x86_64" "MINGW*-ARM64-*" #["win32-x64"] = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotRowKeepsArmApart by
  velvet_vcgen [spotRowKeepsArmApart] with (expose_names)
  have h := rowFor_spec "win32-x64" "MINGW*-x86_64" "MINGW*-ARM64-*" #["win32-arm64", "win32-x64"]
  simp only [Pure.spotRowKeepsArmApart]
  generalize rowFor "win32-x64" "MINGW*-x86_64" "MINGW*-ARM64-*" #["win32-arm64", "win32-x64"] = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotRowAbsent by
  velvet_vcgen [spotRowAbsent] with (expose_names)
  have h := rowFor_spec "darwin-arm64" "Darwin-arm64" "MINGW*-ARM64-*" #["linux-x64"]
  simp only [Pure.spotRowAbsent]
  generalize rowFor "darwin-arm64" "Darwin-arm64" "MINGW*-ARM64-*" #["linux-x64"] = r at *
  obtain ⟨a, b⟩ := r
  simp_all (config := { decide := true })

prove_correct spotLabelGlibc by
  velvet_vcgen [spotLabelGlibc] with (expose_names)
  have h := platformLabel_spec "linux-x64"
  simp only [Pure.spotLabelGlibc]
  simp_all (config := { decide := true })

prove_correct spotLabelMusl by
  velvet_vcgen [spotLabelMusl] with (expose_names)
  have h := platformLabel_spec "linux-x64-musl"
  simp only [Pure.spotLabelMusl]
  simp_all (config := { decide := true })

prove_correct spotLabelNoArch by
  velvet_vcgen [spotLabelNoArch] with (expose_names)
  have h := platformLabel_spec "linux-"
  simp only [Pure.spotLabelNoArch]
  simp_all (config := { decide := true })

prove_correct spotLabelDarwin by
  velvet_vcgen [spotLabelDarwin] with (expose_names)
  have h := platformLabel_spec "darwin-arm64"
  simp only [Pure.spotLabelDarwin]
  simp_all (config := { decide := true })
