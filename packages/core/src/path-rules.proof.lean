import «path-rules.def»
import «path-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct slashedPrefix by
  velvet_vcgen [slashedPrefix] with finish

prove_correct fromRelative by
  velvet_vcgen [fromRelative] with finish [Pure.slashedPrefix]

prove_correct spotFolderItself by
  velvet_vcgen [spotFolderItself] with (expose_names; try finish)

prove_correct spotPosixPath by
  velvet_vcgen [spotPosixPath] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "src/a.ts" 0 3 ≠ ".." ++ "/" := by decide
    have hs : Pure.slashedPrefix "src/a.ts" "/" "src/a.ts".length = "src/a.ts" := by
      apply String.ext
      rw [show ("/" : String) = String.ofList ['/'] by decide, PathRules.slashedPrefix_eq _ _ _ (Nat.le_refl _)]
      decide
    cases a <;> simp_all

prove_correct spotWindowsSeparator by
  velvet_vcgen [spotWindowsSeparator] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "src\\a.ts" 0 3 ≠ ".." ++ "\\" := by decide
    have hs : Pure.slashedPrefix "src\\a.ts" "\\" "src\\a.ts".length = "src/a.ts" := by
      apply String.ext
      rw [show ("\\" : String) = String.ofList ['\\'] by decide, PathRules.slashedPrefix_eq _ _ _ (Nat.le_refl _)]
      decide
    cases a <;> simp_all

prove_correct spotDotDotNameInside by
  velvet_vcgen [spotDotDotNameInside] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "..cache/a" 0 3 ≠ ".." ++ "/" := by decide
    have hs : Pure.slashedPrefix "..cache/a" "/" "..cache/a".length = "..cache/a" := by
      apply String.ext
      rw [show ("/" : String) = String.ofList ['/'] by decide, PathRules.slashedPrefix_eq _ _ _ (Nat.le_refl _)]
      decide
    cases a <;> simp_all

prove_correct spotParentOutside by
  velvet_vcgen [spotParentOutside] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "../a.ts" 0 3 = ".." ++ "/" := by decide
    cases a <;> simp_all

prove_correct spotParentItselfOutside by
  velvet_vcgen [spotParentItselfOutside] with (expose_names; try finish)

prove_correct spotAbsoluteOutside by
  velvet_vcgen [spotAbsoluteOutside] with (expose_names; try finish)

prove_correct spotBackslashNameOnPosix by
  velvet_vcgen [spotBackslashNameOnPosix] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "..\\a.c" 0 3 ≠ ".." ++ "/" := by decide
    have hs : Pure.slashedPrefix "..\\a.c" "/" "..\\a.c".length = "..\\a.c" := by
      apply String.ext
      rw [show ("/" : String) = String.ofList ['/'] by decide, PathRules.slashedPrefix_eq _ _ _ (Nat.le_refl _)]
      decide
    cases a <;> simp_all

prove_correct spotBackslashParentOnWindows by
  velvet_vcgen [spotBackslashParentOnWindows] with (expose_names; try finish)
  all_goals
    have hc : JSString.slice "..\\a.c" 0 3 = ".." ++ "\\" := by decide
    cases a <;> simp_all
