import Lake
open Lake DSL
require LemmaScript from ".pdd-kit/vendor/LemmaScript"
package smoke where
  packagesDir := ".pdd-kit/vendor/LemmaScript/.lake/packages"
@[default_target]
lean_lib Src where
  srcDir := "src"
  roots := #[`«clamp.types», `«clamp.def», `«clamp.proof»]
lean_lib Refuted where
  srcDir := "refuted"
  roots := #[`«pddKitRefuted.types», `«pddKitRefuted.def», `«pddKitRefuted.proof»]
