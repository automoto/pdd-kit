import «lsc-package-rules.def»
import «lsc-package-rules.spec»

set_option velvet.semantics.termination "total"

prove_correct below by
  velvet_vcgen [below] with finish [Pure.below]

prove_correct lscCommandFrom by
  velvet_vcgen [lscCommandFrom] with finish [Pure.lscCommandFrom]

prove_correct lscRefusal by
  velvet_vcgen [lscRefusal] with (expose_names; try finish [Pure.lscRefusal])
  exact LscPackageRules.lscRefusal_zero _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _ _
