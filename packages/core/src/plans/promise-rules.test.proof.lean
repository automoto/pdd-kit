import «promise-rules.test.def»

set_option velvet.semantics.termination "total"

/-! Each SPOT is proved from the contracts of `promise-rules.ts` alone: the test module sees each function only as
its contract, so a SPOT that proves here holds of every implementation that meets the contract. -/

prove_correct spotNearBoundShare by
  velvet_vcgen [spotNearBoundShare]
  unfold Pure.spotNearBoundShare
  obtain ⟨_, hsome⟩ := bestIndex_spec #[67108861, 67108862] #[67108862, 67108863] (by decide)
    (by intro i hi; rcases (show i = 0 ∨ i = 1 by simp at hi; omega) with rfl | rfl <;> decide)
  generalize bestIndex #[67108861, 67108862] #[67108862, 67108863] = r at *
  obtain ⟨hlo, hhi, hall, _⟩ := hsome (by decide)
  rcases (show r = 0 ∨ r = 1 by simp at hhi; omega) with h | h
  · have := hall 1 (by decide)
    rw [h] at this
    exact absurd this (by decide)
  · exact h

prove_correct spotWrappedSentenceFirst by
  velvet_vcgen [spotWrappedSentenceFirst]
  unfold Pure.spotWrappedSentenceFirst
  dsimp only
  obtain ⟨hs1, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, true, true] (by decide)
  generalize readFrom #[0, -1, -1] 0 #[false, true, true] = r1 at *
  have a1 := h1 1 (by decide)
  have a2 := h1 2 (by decide)
  simp (config := { decide := true }) at a1 a2
  obtain ⟨hs2, h2⟩ := readFrom_spec r1 1 #[false, false, true] (by simp [hs1])
  split
  · rw [h2 2 (by simp [hs1])]
    simp [a1, a2]
  · simp_all

prove_correct spotStackedSentences by
  velvet_vcgen [spotStackedSentences]
  unfold Pure.spotStackedSentences
  dsimp only
  obtain ⟨hs1, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, true, false] (by decide)
  generalize readFrom #[0, -1, -1] 0 #[false, true, false] = r1 at *
  have a1 := h1 1 (by decide)
  have a2 := h1 2 (by decide)
  simp (config := { decide := true }) at a1 a2
  obtain ⟨_, h2⟩ := readFrom_spec r1 1 #[false, false, true] (by simp [hs1])
  rw [h2 2 (by simp [hs1])]
  simp [a1, a2]

prove_correct spotWrappedFirstLineAlone by
  velvet_vcgen [spotWrappedFirstLineAlone]
  unfold Pure.spotWrappedFirstLineAlone
  dsimp only
  obtain ⟨_, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, false, true] (by decide)
  rw [h1 1 (by decide)]
  decide

prove_correct spotWrappedWhole by
  velvet_vcgen [spotWrappedWhole]
  unfold Pure.spotWrappedWhole
  dsimp only
  obtain ⟨hs1, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, false, true] (by decide)
  split
  · rw [h1 2 (by decide)]
    decide
  · simp_all

prove_correct spotUnreadLine by
  velvet_vcgen [spotUnreadLine]
  unfold Pure.spotUnreadLine
  dsimp only
  obtain ⟨hs1, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, true, false] (by decide)
  generalize readFrom #[0, -1, -1] 0 #[false, true, false] = r1 at *
  have a1 := h1 1 (by decide)
  have a2 := h1 2 (by decide)
  simp (config := { decide := true }) at a1 a2
  obtain ⟨_, h2⟩ := readFrom_spec r1 1 #[false, false, false] (by simp [hs1])
  rw [h2 2 (by simp [hs1])]
  simp [a1, a2]

prove_correct spotUnreachedStart by
  velvet_vcgen [spotUnreachedStart]
  unfold Pure.spotUnreachedStart
  dsimp only
  obtain ⟨hs1, h1⟩ := readFrom_spec #[0, -1, -1] 0 #[false, false, false] (by decide)
  generalize readFrom #[0, -1, -1] 0 #[false, false, false] = r1 at *
  have a1 := h1 1 (by decide)
  have a2 := h1 2 (by decide)
  simp (config := { decide := true }) at a1 a2
  obtain ⟨_, h2⟩ := readFrom_spec r1 1 #[false, false, true] (by simp [hs1])
  rw [h2 2 (by simp [hs1])]
  simp [a1, a2]

prove_correct spotStackedCuts by
  velvet_vcgen [spotStackedCuts]
  all_goals unfold Pure.spotStackedCuts
  all_goals
    obtain ⟨⟨hsz, h0, hlast, hstep⟩, -⟩ := cutsOf_spec #[0, 0, 1] 2 (by decide)
      (by intro k hk hkn _; rcases (show k = 1 ∨ k = 2 by omega) with rfl | rfl <;> decide)
    generalize cutsOf #[0, 0, 1] 2 = c at *
    have h1 : 2 ≤ c.size := by
      by_contra hlt
      have hs : c.size - 1 = 0 := by omega
      rw [hs] at hlast
      omega
    have hc1 : c[1]! = 1 := by
      have e := (hstep 0 (by omega)).1
      rw [h0] at e
      rw [e]
      decide
    have h2 : 3 ≤ c.size := by
      by_contra hlt
      have hs : c.size - 1 = 1 := by omega
      rw [hs] at hlast
      omega
    have hc2 : c[2]! = 0 := by
      have e := (hstep 1 (by omega)).1
      rw [hc1] at e
      rw [e]
      decide
    have h3 : c.size = 3 := by
      by_contra hne
      have e := hstep 2 (by omega)
      rw [hc2] at e
      have z : (#[0, 0, 1] : Array Int)[(0 : Int).toNat]! = 0 := by decide
      rw [z] at e
      omega
  · exact h3
  · exact h0
  · exact hc1
  · exact hc2

prove_correct spotNoLinesCuts by
  velvet_vcgen [spotNoLinesCuts]
  all_goals unfold Pure.spotNoLinesCuts
  all_goals
    obtain ⟨⟨hsz, h0, _, hstep⟩, -⟩ := cutsOf_spec #[0] 0 (by decide) (by intro k hk hkn _; omega)
    generalize cutsOf #[0] 0 = c at *
    have h1 : c.size = 1 := by
      by_contra hne
      have e := hstep 0 (by omega)
      rw [h0] at e
      have z : (#[0] : Array Int)[(0 : Int).toNat]! = 0 := by decide
      rw [z] at e
      omega
  · exact h1
  · exact h0

prove_correct spotTabIsSpace by
  velvet_vcgen [spotTabIsSpace]
  unfold Pure.spotTabIsSpace
  exact (isSpaceIn_spec " \t" "\t").mpr (by decide)

prove_correct spotUnderscoreInWord by
  velvet_vcgen [spotUnderscoreInWord]
  unfold Pure.spotUnderscoreInWord
  exact (isWordChar_spec "_").mpr (by decide)

prove_correct spotOpenBlockCloses by
  velvet_vcgen [spotOpenBlockCloses]
  all_goals unfold Pure.spotOpenBlockCloses
  all_goals
    obtain ⟨e1, -, -, -, -, -, -⟩ := commentCut_spec "* the loan is due */" 1 "*/" " "
    generalize commentCut "* the loan is due */" 1 "*/" " " = c at *
    obtain ⟨hcomm, he, hs, hcl⟩ := e1 (by decide)
    have hi : JSString.indexOf "* the loan is due */" "*/" = 18 := by decide
    rw [hi] at he hcl
    simp only [show (0 : Int) ≤ 18 by decide, ite_true] at he hcl
    rw [he] at hs
    simp only [show JSString.slice "* the loan is due */" 0 1 = "*" by decide, show (0 : Int) < 18 by decide, and_self,
      ite_true] at hs
  all_goals first | exact hcomm | exact hs | exact he | exact hcl

prove_correct spotOpenBlockRunsOn by
  velvet_vcgen [spotOpenBlockRunsOn]
  all_goals unfold Pure.spotOpenBlockRunsOn
  all_goals
    obtain ⟨e1, -, -, -, -, -, -⟩ := commentCut_spec "the loan is due" 1 "*/" " "
    generalize commentCut "the loan is due" 1 "*/" " " = c at *
    obtain ⟨hcomm, he, hs, hcl⟩ := e1 (by decide)
    have hi : JSString.indexOf "the loan is due" "*/" = -1 := by decide
    rw [hi] at he hcl
    simp only [show ¬ (0 : Int) ≤ -1 by decide, ite_false] at he hcl
    rw [he] at hs
    simp only [show JSString.slice "the loan is due" 0 1 = "t" by decide, show ("t" : String) ≠ "*" by decide,
      and_false, ite_false] at hs
    have hl : (("the loan is due".length : Nat) : Int) = 15 := by decide
    rw [hl] at he
  all_goals first | exact hcomm | exact hs | exact he | exact hcl

prove_correct spotContractLine by
  velvet_vcgen [spotContractLine]
  all_goals unfold Pure.spotContractLine
  all_goals
    obtain ⟨-, e2, -, -, -, -, -⟩ := commentCut_spec "//@ contract The loan is due" 1 "" " "
    generalize commentCut "//@ contract The loan is due" 1 "" " " = c at *
    obtain ⟨hcl, s, hs3, hsl, hsp, hend, hcom, hst⟩ := e2 rfl rfl (by decide)
    have hs4 : s = 4 := by
      rcases (show s = 3 ∨ s = 4 ∨ 5 ≤ s by omega) with h | h | h
      · subst h
        rcases hend with h' | h'
        · exact absurd h' (by decide)
        · exact absurd ((isSpaceIn_spec _ _).mpr (by decide)) h'
      · exact h
      · exact absurd ((isSpaceIn_spec _ _).mp (hsp 4 (by omega) (by omega))) (by decide)
    subst hs4
    have hcomm : c.comment = true :=
      hcom.mpr ⟨by decide, Or.inr (fun h => absurd ((isWordChar_spec _).mp h) (by decide))⟩
    obtain ⟨hst1, hen⟩ := hst hcomm
    have hl : (("//@ contract The loan is due".length : Nat) : Int) = 28 := by decide
    rw [hl] at hen
  all_goals first | exact hcomm | exact hst1 | exact hen | exact hcl

prove_correct spotEnsuresLine by
  velvet_vcgen [spotEnsuresLine]
  all_goals unfold Pure.spotEnsuresLine
  all_goals
    obtain ⟨-, e2, -, -, -, -, -⟩ := commentCut_spec "//@ ensures x" 1 "" " "
    generalize commentCut "//@ ensures x" 1 "" " " = c at *
    obtain ⟨hcl, s, hs3, hsl, hsp, hend, hcom, hst⟩ := e2 rfl rfl (by decide)
    have hs4 : s = 4 := by
      rcases (show s = 3 ∨ s = 4 ∨ 5 ≤ s by omega) with h | h | h
      · subst h
        rcases hend with h' | h'
        · exact absurd h' (by decide)
        · exact absurd ((isSpaceIn_spec _ _).mpr (by decide)) h'
      · exact h
      · exact absurd ((isSpaceIn_spec _ _).mp (hsp 4 (by omega) (by omega))) (by decide)
    subst hs4
    have hncomm : ¬c.comment = true := fun h => absurd (hcom.mp h).1 (by decide)
  all_goals first | exact hncomm | exact hcl

prove_correct spotContractedLine by
  velvet_vcgen [spotContractedLine]
  unfold Pure.spotContractedLine
  obtain ⟨-, e2, -, -, -, -, -⟩ := commentCut_spec "//@ contracted" 1 "" " "
  generalize commentCut "//@ contracted" 1 "" " " = c at *
  obtain ⟨hcl, s, hs3, hsl, hsp, hend, hcom, hst⟩ := e2 rfl rfl (by decide)
  have hs4 : s = 4 := by
    rcases (show s = 3 ∨ s = 4 ∨ 5 ≤ s by omega) with h | h | h
    · subst h
      rcases hend with h' | h'
      · exact absurd h' (by decide)
      · exact absurd ((isSpaceIn_spec _ _).mpr (by decide)) h'
    · exact h
    · exact absurd ((isSpaceIn_spec _ _).mp (hsp 4 (by omega) (by omega))) (by decide)
  subst hs4
  intro h
  obtain ⟨_, h2⟩ := hcom.mp h
  rcases h2 with h2 | h2
  · exact absurd h2 (by decide)
  · exact h2 ((isWordChar_spec _).mpr (by decide))

prove_correct spotLineComment by
  velvet_vcgen [spotLineComment]
  all_goals unfold Pure.spotLineComment
  all_goals
    obtain ⟨-, -, e3, -, -, -, -⟩ := commentCut_spec "//! the loan" 1 "" " "
    generalize commentCut "//! the loan" 1 "" " " = c at *
    obtain ⟨hcomm, hen, hcl, s, hs2, hsl, hslash, hend, hst⟩ := e3 rfl rfl (by decide) (by decide)
    have hs : s = 2 := by
      by_contra hne
      exact absurd (hslash 2 (by omega)) (by decide)
    subst hs
    simp (config := { decide := true }) only [ite_true] at hst
    have hl : (("//! the loan".length : Nat) : Int) = 12 := by decide
    rw [hl] at hen
  all_goals first | exact hcomm | exact hst | exact hen | exact hcl

prove_correct spotBlockOneLine by
  velvet_vcgen [spotBlockOneLine]
  all_goals unfold Pure.spotBlockOneLine
  all_goals
    obtain ⟨-, -, -, e4, -, -, -⟩ := commentCut_spec "/** due */" 1 "" " "
    generalize commentCut "/** due */" 1 "" " " = c at *
    obtain ⟨hcomm, hs2, hsl, hstars, hend, hfound, hopen⟩ := e4 rfl rfl (by decide)
    have hs : c.start = 3 := by
      rcases (show c.start = 2 ∨ c.start = 3 ∨ 4 ≤ c.start by omega) with h | h | h
      · rcases hend with h' | h'
        · exact absurd h' (by rw [h]; decide)
        · rw [h] at h'; exact absurd (by decide) h'
      · exact h
      · exact absurd (hstars 3 (by omega) (by omega)) (by decide)
    rw [hs] at hfound
    obtain ⟨he, hcl⟩ := hfound (by decide)
    have he' : c.end = 8 := by rw [he]; decide
  all_goals first | exact hcomm | exact hs | exact he' | exact hcl

prove_correct spotBlockOpens by
  velvet_vcgen [spotBlockOpens]
  all_goals unfold Pure.spotBlockOpens
  all_goals
    obtain ⟨-, -, -, e4, -, -, -⟩ := commentCut_spec "/* due" 1 "" " "
    generalize commentCut "/* due" 1 "" " " = c at *
    obtain ⟨hcomm, hs2, hsl, hstars, hend, hfound, hopen⟩ := e4 rfl rfl (by decide)
    have hs : c.start = 2 := by
      rcases (show c.start = 2 ∨ 3 ≤ c.start by omega) with h | h
      · exact h
      · exact absurd (hstars 2 (by omega) (by omega)) (by decide)
    rw [hs] at hopen
    obtain ⟨he, hcl⟩ := hopen (by decide)
    have he' : c.end = 6 := by rw [he]; decide
  all_goals first | exact hcomm | exact hs | exact he' | exact hcl

prove_correct spotTlaLineComment by
  velvet_vcgen [spotTlaLineComment]
  all_goals unfold Pure.spotTlaLineComment
  all_goals
    obtain ⟨-, -, -, -, -, e6, -⟩ := commentCut_spec "\\* the loan" 2 "" " "
    generalize commentCut "\\* the loan" 2 "" " " = c at *
    obtain ⟨hcomm, hen, hcl, hs2, hsl, hstars, hend⟩ := e6 rfl rfl (by decide)
    have hs : c.start = 2 := by
      rcases (show c.start = 2 ∨ 3 ≤ c.start by omega) with h | h
      · exact h
      · exact absurd (hstars 2 (by omega) (by omega)) (by decide)
    have he' : c.end = 11 := by rw [hen]; decide
  all_goals first | exact hcomm | exact hs | exact he' | exact hcl

prove_correct spotTlaBlockOneLine by
  velvet_vcgen [spotTlaBlockOneLine]
  all_goals unfold Pure.spotTlaBlockOneLine
  all_goals
    obtain ⟨-, -, -, -, e5, -, -⟩ := commentCut_spec "(* due *)" 2 "" " "
    generalize commentCut "(* due *)" 2 "" " " = c at *
    obtain ⟨hcomm, hs2, hsl, hstars, hend, hfound, hopen⟩ := e5 rfl rfl (by decide)
    have hs : c.start = 2 := by
      rcases (show c.start = 2 ∨ 3 ≤ c.start by omega) with h | h
      · exact h
      · exact absurd (hstars 2 (by omega) (by omega)) (by decide)
    rw [hs] at hfound
    obtain ⟨he, hcl⟩ := hfound (by decide)
    have he' : c.end = 7 := by rw [he]; decide
  all_goals first | exact hcomm | exact hs | exact he' | exact hcl

prove_correct spotCodeLine by
  velvet_vcgen [spotCodeLine]
  all_goals unfold Pure.spotCodeLine
  all_goals
    obtain ⟨-, -, -, -, -, -, e7⟩ := commentCut_spec "let x = 1; // due" 1 "" " "
    generalize commentCut "let x = 1; // due" 1 "" " " = c at *
    obtain ⟨hncomm, hcl⟩ := e7 rfl (by decide) (by decide)
  all_goals first | exact hncomm | exact hcl

prove_correct spotTlaMarkInRust by
  velvet_vcgen [spotTlaMarkInRust]
  unfold Pure.spotTlaMarkInRust
  obtain ⟨-, -, -, -, -, -, e7⟩ := commentCut_spec "\\* due" 1 "" " "
  exact (e7 rfl (by decide) (by decide)).1

prove_correct spotTiedShareFirst by
  velvet_vcgen [spotTiedShareFirst]
  unfold Pure.spotTiedShareFirst
  obtain ⟨_, hsome⟩ := bestIndex_spec #[1, 2] #[2, 4] (by decide)
    (by intro i hi; rcases (show i = 0 ∨ i = 1 by simp at hi; omega) with rfl | rfl <;> decide)
  generalize bestIndex #[1, 2] #[2, 4] = r at *
  obtain ⟨hlo, hhi, _, hfirst⟩ := hsome (by decide)
  rcases (show r = 0 ∨ r = 1 by simp at hhi; omega) with h | h
  · exact h
  · have := hfirst 0 (by omega)
    rw [h] at this
    exact absurd this (by decide)

prove_correct spotLargerShare by
  velvet_vcgen [spotLargerShare]
  unfold Pure.spotLargerShare
  obtain ⟨_, hsome⟩ := bestIndex_spec #[1, 3] #[4, 4] (by decide)
    (by intro i hi; rcases (show i = 0 ∨ i = 1 by simp at hi; omega) with rfl | rfl <;> decide)
  generalize bestIndex #[1, 3] #[4, 4] = r at *
  obtain ⟨hlo, hhi, hall, _⟩ := hsome (by decide)
  rcases (show r = 0 ∨ r = 1 by simp at hhi; omega) with h | h
  · have := hall 1 (by decide)
    rw [h] at this
    exact absurd this (by decide)
  · exact h

prove_correct spotNoCandidates by
  velvet_vcgen [spotNoCandidates]
  unfold Pure.spotNoCandidates
  exact (bestIndex_spec #[] #[] (by decide) (by intro i hi; simp at hi)).1 (by decide)
