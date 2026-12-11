import «dotnet-sdk-lines.def»
import «dotnet-sdk-lines.spec»

set_option velvet.semantics.termination "total"

prove_correct isTrimSpace by
  velvet_vcgen [isTrimSpace] with (expose_names; try finish)

prove_correct isLineEnd by
  velvet_vcgen [isLineEnd] with (expose_names; try finish)

prove_correct firstKept by
  velvet_vcgen [firstKept] with (expose_names; try finish)

prove_correct lastKept by
  velvet_vcgen [lastKept] with (expose_names; try finish)

prove_correct trimSpec by
  velvet_vcgen [trimSpec] with (expose_names; try finish)

prove_correct trimmed by
  velvet_vcgen [trimmed] with (expose_names; try finish)
  all_goals first
    | (unfold Pure.trimSpec; simp only [h_done_with, h_done_with_1])
    | (refine invariant_6.symm.trans ?_
       apply DotnetSdkLines.lastKept_stop
       rintro ⟨_, _, h⟩
       subst ensures_1
       simp [h] at if_cond)
    | (refine Eq.trans ?_ invariant_6
       symm
       apply DotnetSdkLines.lastKept_succ text _ «end» (by omega) (by exact_mod_cast h_loop)
       subst ensures_1
       simpa using if_cond)
    | (refine Eq.trans ?_ invariant_2
       symm
       apply DotnetSdkLines.firstKept_succ text start h_loop
       subst ensures_1
       simpa using if_cond)
    | (refine invariant_2.symm.trans ?_
       apply DotnetSdkLines.firstKept_stop
       rintro ⟨_, h⟩
       subst ensures_1
       simp [h] at if_cond)
    | (refine invariant_2.symm.trans ?_
       apply DotnetSdkLines.firstKept_stop
       rintro ⟨h, _⟩
       omega)
    | (refine invariant_6.symm.trans ?_
       apply DotnetSdkLines.lastKept_stop
       intro hh
       obtain ⟨_, h2, _⟩ := hh
       exact absurd (by exact_mod_cast h2) h_loop)

prove_correct firstSpace by
  velvet_vcgen [firstSpace] with (expose_names; try finish)

prove_correct noLineEnd by
  velvet_vcgen [noLineEnd] with (expose_names; try finish)

prove_correct sdkVersionSpec by
  velvet_vcgen [sdkVersionSpec] with (expose_names; try finish)

prove_correct sdkVersion by
  velvet_vcgen [sdkVersion] with (expose_names; try finish)
  all_goals first
    -- The line's first white space: the search stops there, or at the line's end.
    | (refine invariant_2.symm.trans ?_
       apply DotnetSdkLines.firstSpace_stop
       rintro ⟨_, h⟩
       subst ensures_1
       simp [h] at if_cond)
    | (refine Eq.trans ?_ invariant_2
       symm
       apply DotnetSdkLines.firstSpace_succ line w h_loop
       subst ensures_1
       simpa using if_cond)
    | (refine invariant_2.symm.trans ?_
       apply DotnetSdkLines.firstSpace_stop
       rintro ⟨h, _⟩
       omega)
    -- The check for a line end inside the brackets reads one character at a time.
    | (rw [← invariant_4, DotnetSdkLines.noLineEnd_step line p (line.length - 1) h_loop]; subst ensures_1; simp_all)
    -- Otherwise the line names its version exactly when no character inside the brackets ends a line.
    | (have hp : p = line.length - 1 := by omega
       subst hp
       rw [DotnetSdkLines.noLineEnd_self] at invariant_4
       unfold Pure.sdkVersionSpec
       rw [h_done_with]
       by_cases hok : ok = true <;> simp_all)
    -- A line that isn't a version, a space and `[` up to `]` at its end names none.
    | (unfold Pure.sdkVersionSpec; simp only [h_done_with]; split <;> simp_all)

prove_correct withLine by
  velvet_vcgen [withLine] with (expose_names; try finish)

prove_correct sdkListingFrom by
  velvet_vcgen [sdkListingFrom] with (expose_names; try finish)

prove_correct readSdkLines by
  velvet_vcgen [readSdkLines] with (expose_names; try finish)
  all_goals first
    | (rw [← invariant_2, DotnetSdkLines.slf_end _ _ _ _ h_done_with]; unfold Pure.withLine; subst_vars; simp_all)
    | (rw [← invariant_2, DotnetSdkLines.slf_step text i line _ h_loop]; unfold Pure.withLine; subst_vars; simp_all)

/-! The SPOTs follow from the readers' contracts: the reading of each listing and line is computed. -/

prove_correct spotOneSdk by
  velvet_vcgen [spotOneSdk] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkListingFrom, Pure.withLine, Pure.trimSpec,
    Pure.firstKept, Pure.lastKept, Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])

prove_correct spotWindowsLines by
  velvet_vcgen [spotWindowsLines] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkListingFrom, Pure.withLine, Pure.trimSpec,
    Pure.firstKept, Pure.lastKept, Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])

prove_correct spotNotAnSdk by
  velvet_vcgen [spotNotAnSdk] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkListingFrom, Pure.withLine, Pure.trimSpec,
    Pure.firstKept, Pure.lastKept, Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])

prove_correct spotBlankLines by
  velvet_vcgen [spotBlankLines] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkListingFrom, Pure.withLine, Pure.trimSpec,
    Pure.firstKept, Pure.lastKept,
    JSString.slice])

prove_correct spotTabBeforeFolder by
  velvet_vcgen [spotTabBeforeFolder] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])

prove_correct spotEmptyFolder by
  velvet_vcgen [spotEmptyFolder] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])

prove_correct spotSpacedFolder by
  velvet_vcgen [spotSpacedFolder] with (expose_names; try finish)
  all_goals (subst_vars; simp (config := { decide := true }) [Pure.sdkVersionSpec, Pure.firstSpace, Pure.noLineEnd,
    JSString.slice])
