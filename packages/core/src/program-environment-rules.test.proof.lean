import «program-environment-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotPathFirstInSortOrder by
  velvet_vcgen [spotPathFirstInSortOrder] with (expose_names; try finish)
  unfold Pure.spotPathFirstInSortOrder
  obtain ⟨h1, h2, h3⟩ := pathIndex_spec #["Path", "PATH", "path"] #["PATH", "PATH", "PATH"] rfl
  generalize pathIndex #["Path", "PATH", "path"] #["PATH", "PATH", "PATH"] = r at *
  have hne : r ≠ -1 := fun e => (h1.mp e) 0 (by decide) (by decide)
  obtain ⟨hlt, -, hle⟩ := h2 (by omega)
  have : r = 0 ∨ r = 1 ∨ r = 2 := by simp at hlt; omega
  rcases this with rfl | rfl | rfl
  · exact absurd (hle 1 (by decide) (by decide)) (by decide)
  · rfl
  · exact absurd (hle 1 (by decide) (by decide)) (by decide)

prove_correct spotPathFirstPlace by
  velvet_vcgen [spotPathFirstPlace] with (expose_names; try finish)
  unfold Pure.spotPathFirstPlace
  obtain ⟨h1, h2, h3, h4⟩ := pathIndex_spec #["PATH", "PATH"] #["PATH", "PATH"] rfl
  generalize pathIndex #["PATH", "PATH"] #["PATH", "PATH"] = r at *
  have hne : r ≠ -1 := fun e => (h1.mp e) 0 (by decide) (by decide)
  obtain ⟨hlt, -, -⟩ := h2 (by omega)
  have : r = 0 ∨ r = 1 := by simp at hlt; omega
  rcases this with rfl | rfl
  · rfl
  · exact absurd (h3 (by omega) (by decide) 0 (by omega) (by decide) (by decide)) (by decide)

prove_correct spotPathNone by
  velvet_vcgen [spotPathNone] with (expose_names; try finish)
  unfold Pure.spotPathNone
  obtain ⟨h1, -, -⟩ := pathIndex_spec #["HOME", "Paths"] #["HOME", "PATHS"] rfl
  exact h1.mpr (by intro k hk; have : k = 0 ∨ k = 1 := by simp at hk; omega
                   rcases this with rfl | rfl <;> decide)

prove_correct spotPathOnly by
  velvet_vcgen [spotPathOnly] with (expose_names; try finish)
  unfold Pure.spotPathOnly
  obtain ⟨h1, h2, h3⟩ := pathIndex_spec #["HOME", "PATH"] #["HOME", "PATH"] rfl
  generalize pathIndex #["HOME", "PATH"] #["HOME", "PATH"] = r at *
  have hne : r ≠ -1 := fun e => (h1.mp e) 1 (by decide) (by decide)
  obtain ⟨hlt, hp, -⟩ := h2 (by omega)
  have : r = 0 ∨ r = 1 := by simp at hlt; omega
  rcases this with rfl | rfl
  · exact absurd hp (by decide)
  · rfl

prove_correct spotChildKeepsHome by
  velvet_vcgen [spotChildKeepsHome] with (expose_names; try finish)
  unfold Pure.spotChildKeepsHome
  simp [childKeeps_spec]

prove_correct spotChildDropsOwn by
  velvet_vcgen [spotChildDropsOwn] with (expose_names; try finish)
  unfold Pure.spotChildDropsOwn
  simp [childKeeps_spec]
