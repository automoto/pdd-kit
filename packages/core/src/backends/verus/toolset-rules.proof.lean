import «toolset-rules.def»
import «toolset-rules.spec»

set_option velvet.semantics.termination "total"

open VerusToolsetRules

prove_correct tripleOf by
  velvet_vcgen [tripleOf] with finish [Pure.tripleOf]

prove_correct bundleOf by
  velvet_vcgen [bundleOf] with finish [Pure.bundleOf]

prove_correct isLineSpace by
  velvet_vcgen [isLineSpace] with finish

prove_correct trimmedEnd by
  velvet_vcgen [trimmedEnd] with finish

prove_correct headerOf by
  velvet_vcgen [headerOf] with finish

prove_correct isKeyChar by
  velvet_vcgen [isKeyChar] with finish

prove_correct keyEnd by
  velvet_vcgen [keyEnd] with finish

prove_correct keyOf by
  velvet_vcgen [keyOf] with finish

prove_correct valueOf by
  velvet_vcgen [valueOf] with finish

prove_correct scanFrom by
  velvet_vcgen [scanFrom] with finish

prove_correct valueIn by
  velvet_vcgen [valueIn] with finish

prove_correct hexFrom by
  velvet_vcgen [hexFrom] with finish

prove_correct isSha256 by
  velvet_vcgen [isSha256] with finish

prove_correct sectionOf by
  velvet_vcgen [sectionOf] with finish

prove_correct availableIn by
  velvet_vcgen [availableIn] with finish

prove_correct urlIn by
  velvet_vcgen [urlIn] with finish

prove_correct hashIn by
  velvet_vcgen [hashIn] with finish

prove_correct listedIn by
  velvet_vcgen [listedIn] with finish

prove_correct renamedIn by
  velvet_vcgen [renamedIn] with finish

prove_correct needName by
  velvet_vcgen [needName] with finish

prove_correct needTarget by
  velvet_vcgen [needTarget] with finish

prove_correct lookup by
  velvet_vcgen [lookup] with expose_names
  all_goals (try simp only [ensures_1] at if_cond)
  all_goals (try simp only [ensures_1] at if_cond_1)
  all_goals first
    | omega
    | (unfold Pure.valueIn; simp)
    | (rw [← invariant_2, scanFrom_step lines header key i _ _ _ h_loop]
       split_ifs <;> first | rfl | (exfalso; simp_all; done) | simp_all)
    | (rw [← invariant_3, scanFrom_step lines header key i _ _ _ h_loop]
       split_ifs <;> first | rfl | (exfalso; simp_all; done) | simp_all)
    | (have hi : i = lines.size := by omega
       subst hi
       rw [← invariant_2, scanFrom_end])
    | (have hi : i = lines.size := by omega
       subst hi
       rw [← invariant_3, scanFrom_end])

prove_correct renamed by
  velvet_vcgen [renamed] with expose_names
  all_goals (simp_all [Pure.renamedIn])

prove_correct archiveOf by
  velvet_vcgen [archiveOf] with expose_names
  all_goals (simp_all [Pure.listedIn, Pure.availableIn, Pure.urlIn, Pure.hashIn, Pure.sectionOf, decide_eq_false_iff_not] <;> grind)

prove_correct componentName by
  velvet_vcgen [componentName] with expose_names
  all_goals (subst_vars; simp_all [Pure.needName])

prove_correct toolchainArchives by
  velvet_vcgen [toolchainArchives] with expose_names
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop)
  all_goals (try simp only [Bool.and_eq_true, decide_eq_true_eq, not_and] at h_done_with)
  all_goals (try subst ensures_1)
  all_goals (try subst ensures_1_1)
  all_goals first
    | omega
    | (simp_all; done)
    -- the listed branch: the archive is pushed after the ones before it
    | (intro hs
       obtain ⟨h5n, h5u, h5h, h5all⟩ := invariant_5 hs
       refine ⟨by simp [h5n], by simp [h5u], by simp [h5h], fun j hj => ?_⟩
       rw [push_get, push_get, push_get]
       by_cases hjk : j < k
       · simp only [h5n, h5u, h5h, hjk, ite_true]
         exact h5all j hjk
       · have hjk' : j = k := by omega
         subst hjk'
         simp [h5n, h5u, h5h]
         exact ⟨(ensures_4 if_cond_1).1, (ensures_4 if_cond_1).2⟩)
    | (intro hs j hj
       by_cases hjk : j < k
       · exact invariant_6 hs j hjk
       · have hjk' : j = k := by omega
         subst hjk'
         exact ensures_3.mp if_cond_1)
    -- the other branch: the first component the manifest doesn't list
    | (intro hs
       by_contra hna
       have := ensures_2.mpr hna
       rw [this] at hs
       simp at hs)
    -- after the loop
    | (rcases invariant_2 with h | h | h <;> simp [h] <;> done)
    | exact invariant_3
    | simpa using h_loop
    | (have hfp : found = pinned := by simpa using if_cond
       constructor
       · intro h
         rcases invariant_2 with h' | h' | h' <;> simp [h'] at h
       · intro h
         exact absurd hfp h)
    | (intro hs
       have hk : k = 6 := by
         by_contra hne
         exact h_done_with (by omega) hs
       subst hk
       exact invariant_5 hs)
    | (intro hs
       exact invariant_7 (by rcases hs with h | h <;> simp [h]))
    | (intro hs
       exact invariant_10 (by rcases hs with h | h <;> simp [h]))
    | (intro _
       constructor
       · intro hs j hj
         have hk : k = 6 := by
           by_contra hne
           exact h_done_with (by omega) hs
         exact invariant_6 hs j (by omega)
       · intro hall
         by_contra hs
         obtain ⟨hf6, hnl, _⟩ := invariant_7 hs
         have := hall failed.toNat (by omega)
         exact hnl (by simpa [Int.toNat_of_nonneg invariant_3] using this))

prove_correct spotTriples by
  velvet_vcgen [spotTriples] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotBundles by
  velvet_vcgen [spotBundles] with expose_names
  all_goals (simp (config := { decide := true }) at * <;> simp_all)

prove_correct spotLookups by
  velvet_vcgen [spotLookups] with expose_names
  all_goals (simp (config := { decide := true }) [Pure.valueIn, Pure.scanFrom, Pure.headerOf, Pure.keyOf, Pure.valueOf, Pure.trimmedEnd, Pure.keyEnd] at * <;> simp_all <;> decide)

prove_correct spotRenames by
  velvet_vcgen [spotRenames] with expose_names
  all_goals (simp (config := { decide := true }) [Pure.renamedIn, Pure.valueIn, Pure.scanFrom, Pure.headerOf, Pure.keyOf, Pure.valueOf, Pure.trimmedEnd, Pure.keyEnd] at * <;> simp_all <;> decide)

set_option maxHeartbeats 4000000 in
prove_correct spotArchives by
  velvet_vcgen [spotArchives] with expose_names
  all_goals (simp (config := { decide := true }) [Pure.valueIn, Pure.scanFrom, Pure.headerOf, Pure.keyOf, Pure.valueOf, Pure.trimmedEnd, Pure.keyEnd, Pure.availableIn, Pure.urlIn, Pure.hashIn, Pure.listedIn, Pure.isSha256, Pure.hexFrom, Pure.sectionOf] at * <;> simp_all <;> decide)

prove_correct spotUnpinnedManifest by
  velvet_vcgen [spotUnpinnedManifest] with expose_names
  all_goals simp_all

prove_correct spotFirstMissing by
  velvet_vcgen [spotFirstMissing] with expose_names
  all_goals
    have hl : Pure.listedIn #["[pkg.cargo.target.t]", "available = true"] (Pure.sectionOf (Pure.needName #["[pkg.cargo.target.t]", "available = true"] 0) (Pure.needTarget "t" 0)) = false := by
      simp (config := { decide := true }) [Pure.valueIn, Pure.scanFrom, Pure.headerOf, Pure.trimmedEnd, Pure.availableIn, Pure.listedIn, Pure.sectionOf, Pure.needName, Pure.needTarget]
    have ha : Pure.availableIn #["[pkg.cargo.target.t]", "available = true"] (Pure.sectionOf (Pure.needName #["[pkg.cargo.target.t]", "available = true"] 0) (Pure.needTarget "t" 0)) = false := by
      simp (config := { decide := true }) [Pure.valueIn, Pure.scanFrom, Pure.headerOf, Pure.trimmedEnd, Pure.availableIn, Pure.sectionOf, Pure.needName, Pure.needTarget]
    have hnh : a.status ≠ "hash" := by
      intro h
      exact absurd rfl (ensures_3.mp h)
    have hnl : a.status ≠ "listed" := by
      intro h
      have := (ensures_5 rfl).mp h 0 (by omega)
      simp only [Nat.cast_zero] at this
      rw [hl] at this
      simp at this
    have hfail : a.status = "unavailable" ∨ a.status = "unlisted" := by
      rcases ensures_1 with h | h | h | h
      · exact absurd h hnh
      · exact absurd h hnl
      · exact Or.inl h
      · exact Or.inr h
    obtain ⟨h6, hnot, hbefore⟩ := ensures_7 hfail
    have hf0 : a.failed = 0 := by
      by_contra hne
      have := hbefore 0 (by simp only [Nat.cast_zero]; omega)
      simp only [Nat.cast_zero] at this
      rw [hl] at this
      simp at this
    have hnu : a.status ≠ "unlisted" := by
      intro h
      have := (ensures_9 h).2
      rw [hf0, ha] at this
      simp at this
    have hn := ensures_10 hfail
    rw [hf0] at hn
    first
      | (rcases hfail with h | h
         · exact h
         · exact absurd h hnu)
      | exact hf0
      | (rw [hn]; simp [Pure.needName])
