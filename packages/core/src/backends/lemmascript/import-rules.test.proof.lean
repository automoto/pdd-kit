import «import-rules.test.def»
import «import-rules.test.spec»

set_option velvet.semantics.termination "total"

open ImportRulesTest

prove_correct spotStarAtEnd by
  velvet_vcgen [spotStarAtEnd]
  obtain ⟨a, b, c⟩ := split_one "@app/*" "@app/" "" (by decide) (by decide) (by decide)
  simp [Pure.spotStarAtEnd, a, b, c]

prove_correct spotStarInMiddle by
  velvet_vcgen [spotStarInMiddle]
  obtain ⟨a, b, c⟩ := split_one "src/*.ts" "src/" ".ts" (by decide) (by decide) (by decide)
  simp [Pure.spotStarInMiddle, a, b, c]

prove_correct spotNoStar by
  velvet_vcgen [spotNoStar]
  obtain ⟨a, b⟩ := split_zero "lib" (by decide)
  simp [Pure.spotNoStar, a, b]

prove_correct spotTwoStars by
  velvet_vcgen [spotTwoStars]
  simp [Pure.spotTwoStars, split_two "*/*" (by decide)]

prove_correct spotEncloses by
  velvet_vcgen [spotEncloses]
  simp only [Pure.spotEncloses]
  exact (encloses_spec _ _ _).2 (by decide)

prove_correct spotHasSuffix by
  velvet_vcgen [spotHasSuffix]
  have a : hasSuffix "a/b.ts" ".ts" = true := (hasSuffix_spec _ _).2 (by decide)
  have b : hasSuffix "a/b.tsx" ".ts" = false := Bool.eq_false_iff.mpr fun h => absurd ((hasSuffix_spec _ _).1 h) (by decide)
  simp [Pure.spotHasSuffix, a, b]

prove_correct spotLongestPrefix by
  velvet_vcgen [spotLongestPrefix]
  have g0 : (#["@/*", "@app/*"] : Array String)[0]! = "@/*" := rfl
  have g1 : (#["@/*", "@app/*"] : Array String)[1]! = "@app/*" := rfl
  have k0 := split_one "@/*" "@/" "" (by decide) (by decide) (by decide)
  have k1 := split_one "@app/*" "@app/" "" (by decide) (by decide) (by decide)
  have e1 : encloses "@app/x" "@app/" "" = true := (encloses_spec _ _ _).2 (by decide)
  obtain ⟨⟨_, r2⟩, r3, _, r5, r6⟩ := chooseAlias_spec #["@/*", "@app/*"] "@app/x"
  simp only [Pure.spotLongestPrefix]
  generalize chooseAlias #["@/*", "@app/*"] "@app/x" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r2 r3 r5 r6 ⊢
  have pos : 0 ≤ idx := r5 1 (by decide) (by rw [g1]; exact k1.1) (by rw [g1, k1.2.1, k1.2.2]; exact e1)
  have hsz : idx < 2 := by simpa using r2
  rcases (by omega : idx = 0 ∨ idx = 1) with h | h <;> subst h
  · exfalso
    have := (r6 pos (by rw [show (0 : Int).toNat = 0 from rfl, g0]; exact k0.1) 1 (by decide)
      (by rw [g1]; exact k1.1) (by rw [g1, k1.2.1, k1.2.2]; exact e1)).1
    rw [show (0 : Int).toNat = 0 from rfl, g0, g1, k0.2.1, k1.2.1] at this
    revert this; decide
  · rcases r3 pos with ⟨hs, _, _⟩ | ⟨_, _, hc⟩
    · rw [show (1 : Int).toNat = 1 from rfl, g1, k1.1] at hs; exact absurd hs (by decide)
    · rw [show (1 : Int).toNat = 1 from rfl, g1, k1.2.1, k1.2.2] at hc
      subst hc
      decide

prove_correct spotExactWins by
  velvet_vcgen [spotExactWins]
  have g0 : (#["*", "lib"] : Array String)[0]! = "*" := rfl
  have g1 : (#["*", "lib"] : Array String)[1]! = "lib" := rfl
  have k1 := split_zero "lib" (by decide)
  obtain ⟨⟨_, r2⟩, r3, r4, _, _⟩ := chooseAlias_spec #["*", "lib"] "lib"
  simp only [Pure.spotExactWins]
  generalize chooseAlias #["*", "lib"] "lib" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r2 r3 r4 ⊢
  obtain ⟨pos, hk, _⟩ := r4 1 (by decide) (by rw [g1]; exact k1.1) g1
  have hsz : idx < 2 := by simpa using r2
  rcases (by omega : idx = 0 ∨ idx = 1) with h | h <;> subst h
  · rw [show (0 : Int).toNat = 0 from rfl, g0] at hk; exact absurd hk (by decide)
  · rcases r3 pos with ⟨_, _, hc⟩ | ⟨hs, _, _⟩
    · subst hc; decide
    · rw [show (1 : Int).toNat = 1 from rfl, g1, k1.1] at hs; exact absurd hs (by decide)

prove_correct spotFirstOfEqualPrefixes by
  velvet_vcgen [spotFirstOfEqualPrefixes]
  have g0 : (#["a/*", "a/*.ts"] : Array String)[0]! = "a/*" := rfl
  have g1 : (#["a/*", "a/*.ts"] : Array String)[1]! = "a/*.ts" := rfl
  have k0 := split_one "a/*" "a/" "" (by decide) (by decide) (by decide)
  have k1 := split_one "a/*.ts" "a/" ".ts" (by decide) (by decide) (by decide)
  have e0 : encloses "a/b.ts" "a/" "" = true := (encloses_spec _ _ _).2 (by decide)
  have e1 : encloses "a/b.ts" "a/" ".ts" = true := (encloses_spec _ _ _).2 (by decide)
  obtain ⟨⟨_, r2⟩, r3, _, r5, r6⟩ := chooseAlias_spec #["a/*", "a/*.ts"] "a/b.ts"
  simp only [Pure.spotFirstOfEqualPrefixes]
  generalize chooseAlias #["a/*", "a/*.ts"] "a/b.ts" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r2 r3 r5 r6 ⊢
  have pos : 0 ≤ idx := r5 0 (by decide) (by rw [g0]; exact k0.1) (by rw [g0, k0.2.1, k0.2.2]; exact e0)
  have hsz : idx < 2 := by simpa using r2
  rcases (by omega : idx = 0 ∨ idx = 1) with h | h <;> subst h
  · rcases r3 pos with ⟨hs, _, _⟩ | ⟨_, _, hc⟩
    · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.1] at hs; exact absurd hs (by decide)
    · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.2.1, k0.2.2] at hc
      subst hc
      decide
  · exfalso
    have := (r6 pos (by rw [show (1 : Int).toNat = 1 from rfl, g1]; exact k1.1) 0 (by decide)
      (by rw [g0]; exact k0.1) (by rw [g0, k0.2.1, k0.2.2]; exact e0)).2 (by decide)
    rw [show (1 : Int).toNat = 1 from rfl, g0, g1, k0.2.1, k1.2.1] at this
    revert this; decide

prove_correct spotNoKeyMatches by
  velvet_vcgen [spotNoKeyMatches]
  have g0 : (#["@/*"] : Array String)[0]! = "@/*" := rfl
  have k0 := split_one "@/*" "@/" "" (by decide) (by decide) (by decide)
  have e0 : encloses "lodash" "@/" "" = false :=
    Bool.eq_false_iff.mpr fun h => absurd ((encloses_spec _ _ _).1 h) (by decide)
  obtain ⟨⟨r1, r2⟩, r3, _, _, _⟩ := chooseAlias_spec #["@/*"] "lodash"
  simp only [Pure.spotNoKeyMatches]
  generalize chooseAlias #["@/*"] "lodash" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r1 r2 r3 ⊢
  have hsz : idx < 1 := by simpa using r2
  suffices hneg : ¬ 0 ≤ idx by simp; omega
  intro pos
  have h : idx = 0 := by omega
  subst h
  rcases r3 pos with ⟨hs, _, _⟩ | ⟨_, he, _⟩
  · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.1] at hs; exact absurd hs (by decide)
  · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.2.1, k0.2.2, e0] at he; exact absurd he (by decide)

prove_correct spotTwoStarKeyNeverMatches by
  velvet_vcgen [spotTwoStarKeyNeverMatches]
  have g0 : (#["*/*"] : Array String)[0]! = "*/*" := rfl
  have k0 := split_two "*/*" (by decide)
  obtain ⟨⟨r1, r2⟩, r3, _, _, _⟩ := chooseAlias_spec #["*/*"] "a/b"
  simp only [Pure.spotTwoStarKeyNeverMatches]
  generalize chooseAlias #["*/*"] "a/b" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r1 r2 r3 ⊢
  have hsz : idx < 1 := by simpa using r2
  suffices hneg : ¬ 0 ≤ idx by simp; omega
  intro pos
  have h : idx = 0 := by omega
  subst h
  rcases r3 pos with ⟨hs, _, _⟩ | ⟨hs, _, _⟩ <;>
    rw [show (0 : Int).toNat = 0 from rfl, g0, k0] at hs <;> exact absurd hs (by decide)

prove_correct spotPrefixSuffixNoOverlap by
  velvet_vcgen [spotPrefixSuffixNoOverlap]
  have g0 : (#["ab*ba"] : Array String)[0]! = "ab*ba" := rfl
  have k0 := split_one "ab*ba" "ab" "ba" (by decide) (by decide) (by decide)
  have e0 : encloses "aba" "ab" "ba" = false :=
    Bool.eq_false_iff.mpr fun h => absurd ((encloses_spec _ _ _).1 h) (by decide)
  obtain ⟨⟨r1, r2⟩, r3, _, _, _⟩ := chooseAlias_spec #["ab*ba"] "aba"
  simp only [Pure.spotPrefixSuffixNoOverlap]
  generalize chooseAlias #["ab*ba"] "aba" = c at *
  obtain ⟨idx, cap⟩ := c
  simp only at r1 r2 r3 ⊢
  have hsz : idx < 1 := by simpa using r2
  suffices hneg : ¬ 0 ≤ idx by simp; omega
  intro pos
  have h : idx = 0 := by omega
  subst h
  rcases r3 pos with ⟨hs, _, _⟩ | ⟨_, he, _⟩
  · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.1] at hs; exact absurd hs (by decide)
  · rw [show (0 : Int).toNat = 0 from rfl, g0, k0.2.1, k0.2.2, e0] at he; exact absurd he (by decide)

prove_correct spotFillStar by
  velvet_vcgen [spotFillStar]
  have k := split_one "src/*" "src/" "" (by decide) (by decide) (by decide)
  obtain ⟨f1, _, f3⟩ := fillTarget_spec "src/*" "x"
  have u : (fillTarget "src/*" "x").usable = true := f1.2 (by rw [k.1]; decide)
  have p : (fillTarget "src/*" "x").path = "src/x" := by rw [f3 k.1, k.2.1, k.2.2]; decide
  simp [Pure.spotFillStar, u, p]

prove_correct spotFillNoStar by
  velvet_vcgen [spotFillNoStar]
  have k := split_zero "vendor/lib.ts" (by decide)
  obtain ⟨f1, f2, _⟩ := fillTarget_spec "vendor/lib.ts" "x"
  have u : (fillTarget "vendor/lib.ts" "x").usable = true := f1.2 (by rw [k.1]; decide)
  simp [Pure.spotFillNoStar, u, f2 k.1]

prove_correct spotFillTwoStars by
  velvet_vcgen [spotFillTwoStars]
  have k := split_two "*/*" (by decide)
  obtain ⟨f1, _, _⟩ := fillTarget_spec "*/*" "x"
  simp only [Pure.spotFillTwoStars]
  exact Bool.eq_false_iff.mpr fun h => f1.1 h k

prove_correct spotRelativeDot by
  velvet_vcgen [spotRelativeDot]
  exact (isRelativeSpecifier_spec _).2 (by decide)

prove_correct spotRelativeDotDot by
  velvet_vcgen [spotRelativeDotDot]
  exact (isRelativeSpecifier_spec _).2 (by decide)

prove_correct spotDotDotNameNotRelative by
  velvet_vcgen [spotDotDotNameNotRelative]
  exact Bool.eq_false_iff.mpr fun h => absurd ((isRelativeSpecifier_spec _).1 h) (by decide)

prove_correct spotPackageNotRelative by
  velvet_vcgen [spotPackageNotRelative]
  exact Bool.eq_false_iff.mpr fun h => absurd ((isRelativeSpecifier_spec _).1 h) (by decide)

theorem suffix_true (t s : String) (h : s.length ≤ t.length ∧ JSString.slice t (↑t.length - ↑s.length) ↑t.length = s) :
    hasSuffix t s = true := (hasSuffix_spec t s).2 h

theorem suffix_false (t s : String) (h : ¬(s.length ≤ t.length ∧ JSString.slice t (↑t.length - ↑s.length) ↑t.length = s)) :
    hasSuffix t s = false := Bool.eq_false_iff.mpr fun e => h ((hasSuffix_spec t s).1 e)

prove_correct spotTsIsTypeScript by
  velvet_vcgen [spotTsIsTypeScript]
  exact (isTypeScriptPath_spec _).2 (Or.inl (suffix_true _ _ (by decide)))

prove_correct spotCtsIsTypeScript by
  velvet_vcgen [spotCtsIsTypeScript]
  exact (isTypeScriptPath_spec _).2 (Or.inr (Or.inr (suffix_true _ _ (by decide))))

prove_correct spotMtsIsTypeScript by
  velvet_vcgen [spotMtsIsTypeScript]
  exact (isTypeScriptPath_spec _).2 (Or.inr (Or.inl (suffix_true _ _ (by decide))))

prove_correct spotJsNotTypeScript by
  velvet_vcgen [spotJsNotTypeScript]
  refine Bool.eq_false_iff.mpr fun h => ?_
  simp only [Pure.spotJsNotTypeScript] at h
  rw [isTypeScriptPath_spec, suffix_false "a/b.js" ".ts" (by decide), suffix_false "a/b.js" ".mts" (by decide),
    suffix_false "a/b.js" ".cts" (by decide)] at h
  simp at h

prove_correct spotMjsSource by
  velvet_vcgen [spotMjsSource]
  obtain ⟨c1, c2⟩ := compiledSource_spec "a/b.mjs"
  have f : (compiledSource "a/b.mjs").found = true := c1.2 (Or.inr (Or.inl (suffix_true _ _ (by decide))))
  have s : (compiledSource "a/b.mjs").source = "a/b.mts" := by rw [c2 f]; decide
  simp [Pure.spotMjsSource, f, s]

prove_correct spotJsSource by
  velvet_vcgen [spotJsSource]
  obtain ⟨c1, c2⟩ := compiledSource_spec "a/b.js"
  have f : (compiledSource "a/b.js").found = true := c1.2 (Or.inl (suffix_true _ _ (by decide)))
  have s : (compiledSource "a/b.js").source = "a/b.ts" := by rw [c2 f]; decide
  simp [Pure.spotJsSource, f, s]

prove_correct spotCjsSource by
  velvet_vcgen [spotCjsSource]
  obtain ⟨c1, c2⟩ := compiledSource_spec "a/b.cjs"
  have f : (compiledSource "a/b.cjs").found = true := c1.2 (Or.inr (Or.inr (suffix_true _ _ (by decide))))
  have s : (compiledSource "a/b.cjs").source = "a/b.cts" := by rw [c2 f]; decide
  simp [Pure.spotCjsSource, f, s]

prove_correct spotJsonNotCompiled by
  velvet_vcgen [spotJsonNotCompiled]
  refine Bool.eq_false_iff.mpr fun h => ?_
  simp only [Pure.spotJsonNotCompiled] at h
  rw [(compiledSource_spec _).1, suffix_false "a/b.json" ".js" (by decide), suffix_false "a/b.json" ".mjs" (by decide),
    suffix_false "a/b.json" ".cjs" (by decide)] at h
  simp at h

prove_correct spotNodeModulesInside by
  velvet_vcgen [spotNodeModulesInside]
  exact (hasNodeModulesSegment_spec _ _ (Or.inl rfl)).2 ⟨"/a", "b.ts/", by decide⟩

prove_correct spotNodeModulesWhole by
  velvet_vcgen [spotNodeModulesWhole]
  exact (hasNodeModulesSegment_spec _ _ (Or.inl rfl)).2 ⟨"", "", by decide⟩

prove_correct spotNodeModulesLonger by
  velvet_vcgen [spotNodeModulesLonger]
  exact no_node_modules _ _ (Or.inl rfl) (by decide)

prove_correct spotNodeModulesBackslash by
  velvet_vcgen [spotNodeModulesBackslash]
  exact (hasNodeModulesSegment_spec _ _ (Or.inr rfl)).2 ⟨"\\a", "b.ts\\", by decide⟩

prove_correct spotRootItself by
  velvet_vcgen [spotRootItself]
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).1 (by decide)

prove_correct spotStricterThanFolderRule by
  velvet_vcgen [spotStricterThanFolderRule]
  have f0 : insideFolder "" false = true := (insideFolder_spec _ _).2 (Or.inl rfl)
  have f1 : insideFolder "node_modules/x/a.ts" false = true :=
    (insideFolder_spec _ _).2 (Or.inr ⟨by decide, by decide, by decide, by decide⟩)
  have s0 : staysInRoot "" false "/" = false :=
    Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).1 (by decide)
  have n : hasNodeModulesSegment "node_modules/x/a.ts" "/" = true :=
    (hasNodeModulesSegment_spec _ _ (Or.inl rfl)).2 ⟨"", "x/a.ts/", by decide⟩
  have s1 : staysInRoot "node_modules/x/a.ts" false "/" = false :=
    Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).2.2.2.2.2 (by simp [n])
  simp [Pure.spotStricterThanFolderRule, f0, f1, s0, s1]

prove_correct spotFileInside by
  velvet_vcgen [spotFileInside]
  have n := no_node_modules "src/a.ts" "/" (Or.inl rfl) (by decide)
  exact (staysInRoot_spec _ _ _ (Or.inl rfl)).2 ⟨by decide, by decide, by decide, by decide, by decide, by simp [n]⟩

prove_correct spotDotDotNamedFolderInside by
  velvet_vcgen [spotDotDotNamedFolderInside]
  have n := no_node_modules "..cache/a.ts" "/" (Or.inl rfl) (by decide)
  exact (staysInRoot_spec _ _ _ (Or.inl rfl)).2 ⟨by decide, by decide, by decide, by decide, by decide, by simp [n]⟩

prove_correct spotParentOutside by
  velvet_vcgen [spotParentOutside]
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).2.2.2.1 (by decide)

prove_correct spotNodeModulesOutside by
  velvet_vcgen [spotNodeModulesOutside]
  have n : hasNodeModulesSegment "node_modules/x/a.ts" "/" = true :=
    (hasNodeModulesSegment_spec _ _ (Or.inl rfl)).2 ⟨"", "x/a.ts/", by decide⟩
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).2.2.2.2.2 (by simp [n])

prove_correct spotAbsoluteOutside by
  velvet_vcgen [spotAbsoluteOutside]
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).2.1 (by decide)

prove_correct spotParentItselfOutside by
  velvet_vcgen [spotParentItselfOutside]
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inl rfl)).1 h).2.2.1 (by decide)

prove_correct spotBackslashParentOutside by
  velvet_vcgen [spotBackslashParentOutside]
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inr rfl)).1 h).2.2.2.2.1 (by decide)

prove_correct spotBackslashNodeModulesOutside by
  velvet_vcgen [spotBackslashNodeModulesOutside]
  have n : hasNodeModulesSegment "a\\node_modules\\b.ts" "\\" = true :=
    (hasNodeModulesSegment_spec _ _ (Or.inr rfl)).2 ⟨"\\a", "b.ts\\", by decide⟩
  exact Bool.eq_false_iff.mpr fun h => absurd ((staysInRoot_spec _ _ _ (Or.inr rfl)).1 h).2.2.2.2.2 (by simp [n])
