import «scaffold-rules.def»
import «scaffold-rules.spec»

set_option velvet.semantics.termination "total"

open ScaffoldRules

prove_correct isSpace by
  velvet_vcgen [isSpace] with finish

prove_correct spaceEnd by
  velvet_vcgen [spaceEnd] with finish

prove_correct spaceStart by
  velvet_vcgen [spaceStart] with finish

prove_correct trimmedOf by
  velvet_vcgen [trimmedOf] with finish

prove_correct setsKey by
  velvet_vcgen [setsKey] with finish

prove_correct setsTrue by
  velvet_vcgen [setsTrue] with finish

prove_correct lineHas by
  velvet_vcgen [lineHas] with finish

prove_correct opensTable by
  velvet_vcgen [opensTable] with finish

prove_correct headerFrom by
  velvet_vcgen [headerFrom] with finish

prove_correct tableEndFrom by
  velvet_vcgen [tableEndFrom] with finish

prove_correct anyLineFrom by
  velvet_vcgen [anyLineFrom] with finish

prove_correct skipSpace by
  velvet_vcgen [skipSpace] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_3] at h_done_with
       rw [← invariant_2]; exact (spaceEnd_here text k h_done_with).symm)
    | (rw [invariant_3] at h_loop
       rw [spaceEnd_skip text k h_loop.1 h_loop.2]; exact invariant_2)

prove_correct skipSpaceBack by
  velvet_vcgen [skipSpaceBack] with (expose_names; try finish)
  all_goals first
    | (have hs : ¬(0 < k ∧ Pure.isSpace (JSString.slice text (↑k - 1) ↑k) = true) := fun h => h_done_with (by
          have hm : more = true := by rw [invariant_3]; exact h
          simp [hm, h.1])
       rw [← invariant_2]; exact (spaceStart_here text k hs).symm)
    | (have hm : more = true ∧ 0 < k := by simpa using h_loop
       have h : 0 < k ∧ Pure.isSpace (JSString.slice text (↑k - 1) ↑k) = true := by rw [← invariant_3]; exact hm.1
       rw [spaceStart_skip text k h.1 h.2]; exact invariant_2)

prove_correct trimmed by
  velvet_vcgen [trimmed] with (expose_names; try finish)
  all_goals (subst_vars; simp [Pure.trimmedOf])

prove_correct passes by
  velvet_vcgen [passes] with (expose_names; try finish)
  all_goals first
    | (simp_all [Pure.lineHas, Pure.setsKey, Pure.setsTrue]; done)
    | (cases test <;> simp_all [Pure.lineHas, Pure.setsKey, Pure.setsTrue])

prove_correct tableStart by
  velvet_vcgen [tableStart] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_3] at h_loop
       rw [headerFrom_skip lines header k h_loop.1 h_loop.2]; exact invariant_2)
    | (rw [invariant_3] at h_done_with
       rw [← invariant_2]
       by_cases hk : k < lines.size
       · have h : Pure.trimmedOf lines[k]! = "[" ++ header ++ "]" := by
           by_contra hc; exact h_done_with ⟨hk, hc⟩
         simp [hk, headerFrom_found lines header k hk h]
       · simp [hk, headerFrom_end lines header k (by omega)])

prove_correct opensTableNow by
  velvet_vcgen [opensTableNow] with (expose_names; try finish)
  all_goals (subst_vars; simp [Pure.opensTable])

prove_correct tableEnd by
  velvet_vcgen [tableEnd] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_4] at h_loop
       rw [tableEndFrom_skip lines k h_loop.1 (by simpa using h_loop.2)]; exact invariant_3)
    | (rw [invariant_4] at h_done_with
       rw [← invariant_3, tableEndFrom_here lines k invariant_2 (by
         intro hc; exact h_done_with ⟨hc.1, by simpa using hc.2⟩)])

prove_correct anyLine by
  velvet_vcgen [anyLine] with (expose_names; try finish)
  all_goals first
    | (rw [invariant_3] at h_loop
       rw [anyLineFrom_skip lines k stop test key marks h_loop.1 h_loop.2.1 (by simpa using h_loop.2.2)]; exact invariant_2)
    | (rw [invariant_3] at h_done_with
       rw [← invariant_2]
       by_cases hk : k < stop ∧ k < lines.size
       · have h : Pure.lineHas lines[k]! test key marks = true := by
           by_contra hc; exact h_done_with ⟨hk.1, hk.2, hc⟩
         simp [hk.1, hk.2, anyLineFrom_found lines k stop test key marks hk.1 hk.2 h]
       · rw [anyLineFrom_end lines k stop test key marks (by omega)]
         simp only [Bool.and_eq_false_iff, decide_eq_false_iff_not]
         omega)

prove_correct manifestPlan by
  velvet_vcgen [manifestPlan] with finish [Pure.manifestPlan]

prove_correct withDeclaration by
  velvet_vcgen [withDeclaration] with (expose_names; try finish)
  all_goals
    intros
    simp only [Pure.withDeclaration]
    generalize JSString.indexOf (JSString.slice text ↑header ↑text.length) "\n" = e at *
    first
      | (simp_all; done)
      | (have h2 : ∀ x : Int, x + 1 + 1 = x + 2 := fun x => by omega
         simp_all)

prove_correct spotTrimmedHeader by
  velvet_vcgen [spotTrimmedHeader] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.trimmedOf, Pure.spaceEnd, Pure.spaceStart])

prove_correct spotTrimmedBlank by
  velvet_vcgen [spotTrimmedBlank] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.trimmedOf, Pure.spaceEnd, Pure.spaceStart])

prove_correct spotTableStart by
  velvet_vcgen [spotTableStart] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.trimmedOf, Pure.spaceEnd, Pure.spaceStart, Pure.headerFrom])

prove_correct spotNoTable by
  velvet_vcgen [spotNoTable] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.trimmedOf, Pure.spaceEnd, Pure.spaceStart, Pure.headerFrom])

prove_correct spotTableEnd by
  velvet_vcgen [spotTableEnd] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.tableEndFrom, Pure.opensTable])

prove_correct spotLastTableEnd by
  velvet_vcgen [spotLastTableEnd] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.tableEndFrom, Pure.opensTable])

prove_correct spotVstdSet by
  velvet_vcgen [spotVstdSet] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.lineHas, Pure.setsKey])

prove_correct spotVstdNotSet by
  velvet_vcgen [spotVstdNotSet] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.lineHas, Pure.setsKey])

prove_correct spotVerifyTrue by
  velvet_vcgen [spotVerifyTrue] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.lineHas, Pure.setsTrue])

prove_correct spotWorkspaceTrue by
  velvet_vcgen [spotWorkspaceTrue] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.lineHas, Pure.setsTrue])

prove_correct spotMentionsRefute by
  velvet_vcgen [spotMentionsRefute] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [])

prove_correct spotVstdInTable by
  velvet_vcgen [spotVstdInTable] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.anyLineFrom, Pure.lineHas, Pure.setsKey])

prove_correct spotFreshManifest by
  velvet_vcgen [spotFreshManifest] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotSetUpManifest by
  velvet_vcgen [spotSetUpManifest] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotVerifyFalseNoted by
  velvet_vcgen [spotVerifyFalseNoted] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotWorkspaceLintsNoted by
  velvet_vcgen [spotWorkspaceLintsNoted] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotUnexpectedCfgsNoted by
  velvet_vcgen [spotUnexpectedCfgsNoted] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotRustLintsWithoutCfgs by
  velvet_vcgen [spotRustLintsWithoutCfgs] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotNoHeader by
  velvet_vcgen [spotNoHeader] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotAfterAttribute by
  velvet_vcgen [spotAfterAttribute] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotBlankLineKept by
  velvet_vcgen [spotBlankLineKept] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotHeaderOnly by
  velvet_vcgen [spotHeaderOnly] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotFirstOfTwoHeaders by
  velvet_vcgen [spotFirstOfTwoHeaders] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.trimmedOf, Pure.spaceEnd, Pure.spaceStart, Pure.headerFrom])

prove_correct spotLineAtEndNotRead by
  velvet_vcgen [spotLineAtEndNotRead] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.spaceEnd, Pure.anyLineFrom, Pure.lineHas, Pure.setsKey])

prove_correct spotRefuteMentionedKept by
  velvet_vcgen [spotRefuteMentionedKept] with (expose_names; try finish)
  all_goals simp (config := { decide := true })

prove_correct spotWorkspaceLintsFirst by
  velvet_vcgen [spotWorkspaceLintsFirst] with (expose_names; try finish)
  all_goals simp (config := { decide := true })
