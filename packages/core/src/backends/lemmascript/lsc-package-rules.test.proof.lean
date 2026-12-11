import «lsc-package-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotBelowPackage by
  velvet_vcgen [spotBelowPackage] with (expose_names; try finish)
  all_goals simp only [Pure.spotBelowPackage]
  exact (below_spec _ _).mpr (by decide +kernel)

prove_correct spotBelowItself by
  velvet_vcgen [spotBelowItself] with (expose_names; try finish)
  all_goals (simp only [Pure.spotBelowItself]; grind)

prove_correct spotBelowUpAndOut by
  velvet_vcgen [spotBelowUpAndOut] with (expose_names; try finish)
  all_goals simp only [Pure.spotBelowUpAndOut]
  have out : ∀ rel : String, ¬(rel ≠ "" ∧ ¬false = true ∧ rel ≠ ".." ∧ JSString.indexOf rel "../" ≠ 0 ∧ JSString.indexOf rel "..\\" ≠ 0) → below rel false = false :=
    fun rel h => Bool.eq_false_iff.mpr (fun hb => h ((below_spec rel false).mp hb))
  have a := out "../ts-morph/index.js" (by decide +kernel)
  have b := out "..\\ts-morph\\index.js" (by decide +kernel)
  have c := out ".." (by decide +kernel)
  simp [a, b, c]

prove_correct spotBelowOtherDrive by
  velvet_vcgen [spotBelowOtherDrive] with (expose_names; try finish)
  all_goals (simp only [Pure.spotBelowOtherDrive]; grind)

prove_correct spotBelowDotsName by
  velvet_vcgen [spotBelowDotsName] with (expose_names; try finish)
  all_goals simp only [Pure.spotBelowDotsName]
  exact (below_spec _ _).mpr (by decide +kernel)

prove_correct spotCommandString by
  velvet_vcgen [spotCommandString] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCommandString]; grind)

prove_correct spotCommandObject by
  velvet_vcgen [spotCommandObject] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCommandObject]; grind)

prove_correct spotCommandNone by
  velvet_vcgen [spotCommandNone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotCommandNone]; grind)

prove_correct spotRefusalNone by
  velvet_vcgen [spotRefusalNone] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalNone]; grind)

prove_correct spotRefusalVersion by
  velvet_vcgen [spotRefusalVersion] with (expose_names; try finish)
  all_goals simp only [Pure.spotRefusalVersion]
  apply (lscRefusal_spec _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _).2.2.2.2.2.2.1
  all_goals decide +kernel

prove_correct spotRefusalName by
  velvet_vcgen [spotRefusalName] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalName]; grind)

prove_correct spotRefusalPackageOutside by
  velvet_vcgen [spotRefusalPackageOutside] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalPackageOutside]; grind)

prove_correct spotRefusalEntryOutside by
  velvet_vcgen [spotRefusalEntryOutside] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalEntryOutside]; grind)

prove_correct spotRefusalMorphOutside by
  velvet_vcgen [spotRefusalMorphOutside] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalMorphOutside]; grind)

prove_correct spotRefusalLock by
  velvet_vcgen [spotRefusalLock] with (expose_names; try finish)
  all_goals simp only [Pure.spotRefusalLock]
  apply (lscRefusal_spec _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _).2.2.2.2.2.2.2.2.2.2.2.2.2.2
  all_goals decide +kernel

prove_correct spotRefusalFolderFirst by
  velvet_vcgen [spotRefusalFolderFirst] with (expose_names; try finish)
  all_goals (simp only [Pure.spotRefusalFolderFirst]; grind)
