import «removal-rules.def»
import «removal-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct isNameChar by
  velvet_vcgen [isNameChar] with finish [Pure.isNameChar]

prove_correct isIdChar by
  velvet_vcgen [isIdChar] with finish [Pure.isIdChar]

prove_correct markLine by
  velvet_vcgen [markLine] with finish [Pure.markLine]

prove_correct isPlainName by
  velvet_vcgen [isPlainName] with finish [Pure.isNameChar]

prove_correct isMarkId by
  velvet_vcgen [isMarkId] with finish [Pure.isIdChar]

prove_correct safeFolder by
  velvet_vcgen [safeFolder] with (expose_names; try finish)
  simp only [Pure.safeFolder, ne_eq, decide_eq_true_eq, RemovalRules.slice_zero_eq_iff]

prove_correct isMarkFor by
  velvet_vcgen [isMarkFor] with (expose_names; try finish)
  all_goals
    have hsplit := RemovalRules.split_iff text
      ("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"") "\"}\n"
      (fun id => ∀ k < id.length, Pure.isIdChar (JSString.slice id k (k + 1)) = true)
    have h3 : ("\"}\n" : String).length = 3 := by decide
    -- The middle's length, when a close fits in the text at all.
    have hmid := fun (h0 : (0 : Int) ≤ (text.length : Int) - 3) => RemovalRules.slice_length_min text
      ("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"").length ((text.length : Int) - 3) h0
    simp only [h3, Nat.cast_ofNat] at hsplit
    have h3' : ((text.length : Int) - 3).toNat = text.length - 3 := by omega
    simp only [h3'] at hmid
    have hle := fun h0 => (hmid h0).trans_le (Nat.min_le_left _ _)
    clear hmid
    simp only [Pure.markLine] at *
    simp only [hsplit]
    clear hsplit
  · simp only [Bool.false_eq_true, false_iff, not_and]
    intro _ _ h
    omega
  · simp_all
  · simp_all
  · have ha : a = true := by simpa using if_cond
    have ha1 : a_1 = true := by simpa using if_cond_1
    constructor
    · intro h2
      obtain ⟨hpos, hR⟩ := ensures_1_2.mp h2
      have hgap := lt_of_lt_of_le hpos (hle (by omega))
      exact ⟨ensures_1.mp ha, ensures_1_1.mp ha1, by omega, by simpa using if_cond_3, by simpa using if_cond_4,
        hpos, hR⟩
    · rintro ⟨_, _, _, _, _, hpos, hR⟩
      exact ensures_1_2.mpr ⟨hpos, hR⟩

prove_correct foldersBetween by
  velvet_vcgen [foldersBetween] with (expose_names)
  · have := RemovalRules.length_inside data path separator require_1 require_2
    omega
  · simp
  · intro e h1 h2
    omega
  · intro folder
    constructor
    · intro hc
      rw [Array.contains_iff_mem, Array.mem_iff_getElem] at hc
      obtain ⟨j, hj, hjeq⟩ := hc
      have hP := invariant_2 j hj
      rw [getElem!_pos folders j hj, hjeq] at hP
      exact hP
    · rintro ⟨hp, hi⟩
      obtain ⟨h1, h2, h3, h4⟩ := RemovalRules.position_of data path separator folder require_1 hp hi
      obtain ⟨j, hj, hjeq⟩ := invariant_3 folder.length (by omega) h2 h1 h3
      rw [Array.contains_iff_mem, Array.mem_iff_getElem]
      exact ⟨j, hj, by rw [← getElem!_pos folders j hj, hjeq, h4]⟩
  · omega
  · omega
  · intro k hk
    simp only [Array.size_append, List.size_toArray, List.length_cons, List.length_nil, Nat.zero_add] at hk
    by_cases hlt : k < folders.size
    · rw [RemovalRules.getElem!_append_lt folders _ k hlt]
      exact invariant_2 k hlt
    · have hk' : k = folders.size := by omega
      subst hk'
      rw [RemovalRules.getElem!_append_size]
      exact ⟨RemovalRules.ancestor_at path separator («end» - 1) (by omega) if_cond,
        RemovalRules.inside_at data path separator («end» - 1) require_1 require_2 (by omega) (by omega)⟩
  · intro e h1 h2 h3 h4
    by_cases he : «end» ≤ e
    · obtain ⟨j, hj, hjeq⟩ := invariant_3 e he h2 h3 h4
      exact ⟨j, by simp; omega, by rw [RemovalRules.getElem!_append_lt folders _ j hj]; exact hjeq⟩
    · have he' : e = «end» - 1 := by omega
      subst he'
      exact ⟨folders.size, by simp, by rw [RemovalRules.getElem!_append_size]⟩
  · omega
  · omega
  · exact invariant_2
  · intro e h1 h2 h3 h4
    by_cases he : «end» ≤ e
    · exact invariant_3 e he h2 h3 h4
    · have he' : e = «end» - 1 := by omega
      subst he'
      exact absurd h4 if_cond
  · exact invariant_1
  · exact invariant_2
  · exact invariant_3
  · exact h_loop
