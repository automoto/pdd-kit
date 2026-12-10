import «toolchain-rules.test.def»
import «toolchain-rules.test.spec»

set_option velvet.semantics.termination "total"

open ToolchainRulesTest

prove_correct spotSplitsAtFirstColon by
  velvet_vcgen [spotSplitsAtFirstColon] with (expose_names; try finish)
  unfold Pure.spotSplitsAtFirstColon
  rw [(toolchainParts_spec _).2.1 (by decide)]
  decide

prove_correct spotNoColonIsLean by
  velvet_vcgen [spotNoColonIsLean] with (expose_names; try finish)
  unfold Pure.spotNoColonIsLean
  exact ((toolchainParts_spec _).1 (by decide)).2.1

prove_correct spotVersionAfterLeadingColon by
  velvet_vcgen [spotVersionAfterLeadingColon] with (expose_names; try finish)
  unfold Pure.spotVersionAfterLeadingColon
  rw [(toolchainParts_spec _).2.1 (by decide)]
  decide

prove_correct spotEmptyOwnerSplits by
  velvet_vcgen [spotEmptyOwnerSplits] with (expose_names; try finish)
  unfold Pure.spotEmptyOwnerSplits
  exact (ok_iff "/:v4.34.0" "/" (by decide) (by decide)).mpr ⟨"", "", by decide, by decide, by decide⟩

prove_correct spotForkOwner by
  velvet_vcgen [spotForkOwner] with (expose_names; try finish)
  unfold Pure.spotForkOwner
  have hok := (ok_iff "myfork/lean4:v4.34.0" "myfork/lean4" (by decide) (by decide)).mpr ⟨"myfork", "lean4", by decide, by decide, by decide⟩
  rw [owner_of_ok "myfork/lean4:v4.34.0" "myfork/lean4" (by decide) (by decide) hok]
  decide

prove_correct spotTwoSlashes by
  velvet_vcgen [spotTwoSlashes] with (expose_names; try finish)
  unfold Pure.spotTwoSlashes
  cases h : (toolchainParts "a/b/c:v4.34.0").ok
  · rfl
  · exact absurd ((ok_iff "a/b/c:v4.34.0" "a/b/c" (by decide) (by decide)).mp h) (not_ok_of_second_slash "a/b/c" (by decide))

prove_correct spotNoSlash by
  velvet_vcgen [spotNoSlash] with (expose_names; try finish)
  unfold Pure.spotNoSlash
  cases h : (toolchainParts "lean4:v4.34.0").ok
  · rfl
  · exact absurd ((ok_iff "lean4:v4.34.0" "lean4" (by decide) (by decide)).mp h) (not_ok_of_no_slash "lean4" (by decide))

prove_correct spotLeadingColonNoRepository by
  velvet_vcgen [spotLeadingColonNoRepository] with (expose_names; try finish)
  unfold Pure.spotLeadingColonNoRepository
  cases h : (toolchainParts ":v4.34.0").ok
  · rfl
  · obtain ⟨o, n, _, _, he⟩ := (ok_iff ":v4.34.0" "" (by decide) (by decide)).mp h
    exact absurd he (join_ne_empty o n)
