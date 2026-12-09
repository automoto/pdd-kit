import «cli-route.types»

/-- The words after the first of two are the second alone. -/
theorem CliRoute.extract_one_of_size_two (a : Array String) (h : a.size = 2) : a.extract 1 a.size = #[a[1]!] := by
  apply Array.ext
  · simp [h]
  · intro i h1 h2
    simp at h1
    have : i = 0 := by omega
    subst this
    simp [getElem!_pos, h]

/-- Two words joined after the first are the second word. -/
theorem CliRoute.join_rest_of_size_two (a : Array String) (h : a.size = 2) :
    " ".intercalate (a.extract 1 a.size).toList = a[1]! := by
  rw [CliRoute.extract_one_of_size_two a h]
  simp
