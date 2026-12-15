import Lake
open Lake DSL

-- The LemmaScript proofs of this package's TypeScript, in place: `lsc gen --backend=lean <file>.ts` writes
-- `<file>.types.lean` and `<file>.def.lean` beside each file; `<file>.spec.lean` and `<file>.proof.lean` are written by hand.
require LemmaScript from "../../.pdd-kit/vendor/LemmaScript"

package «pdd-kit-setup» where
  packagesDir := "../../.pdd-kit/vendor/LemmaScript/.lake/packages"
  -- A name a theorem's statement doesn't declare is an error, never a silent variable that weakens the statement.
  leanOptions := #[⟨`autoImplicit, false⟩, ⟨`relaxedAutoImplicit, false⟩]

-- src/copy-plan.ts and its tests
lean_lib CopyPlan where
  srcDir := "src"
  roots := #[`«copy-plan.types», `«copy-plan.def», `«copy-plan.proof», `«copy-plan.test.types», `«copy-plan.test.def», `«copy-plan.test.proof»]

lean_lib InstallSummary where
  srcDir := "src"
  roots := #[`«install-summary.types», `«install-summary.def», `«install-summary.proof», `«install-summary.test.types», `«install-summary.test.def», `«install-summary.test.proof»]

-- src/marketplace-rules.ts and its tests
lean_lib MarketplaceRules where
  srcDir := "src"
  roots := #[`«marketplace-rules.types», `«marketplace-rules.def», `«marketplace-rules.spec», `«marketplace-rules.proof»,
    `«marketplace-rules.test.types», `«marketplace-rules.test.def», `«marketplace-rules.test.proof»]

-- src/removal-rules.ts and its tests
lean_lib RemovalRules where
  srcDir := "src"
  roots := #[`«removal-rules.types», `«removal-rules.def», `«removal-rules.spec», `«removal-rules.proof»,
    `«removal-rules.test.types», `«removal-rules.test.def», `«removal-rules.test.proof»]
