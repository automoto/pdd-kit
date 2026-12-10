import «registry-check-rules.test.def»

set_option velvet.semantics.termination "total"

namespace RegistryCheckRulesTestProof

/-- The registry check's message for an in-place backend's misplaced place, read from its contract. -/
theorem faults_in_place {b : Array BackendFacts} {u msg : String} (i p : Nat) (hi : i < b.size) (hin : b[i]!.inPlace = true)
    (hp : p < b[i]!.places.size) (hout : ¬beginsWith b[i]!.places[p]! b[i]!.root = true)
    (hmsg : b[i]!.id ++ " puts " ++ b[i]!.places[p]! ++ " outside the unit's own " ++ b[i]!.root = msg) :
    ∃ k : Nat, k < (registryFaults b u).size ∧ (registryFaults b u)[k]! = msg :=
  hmsg ▸ (registryFaults_spec b u).2.1 i hi hin p hp hout

/-- The registry check's message for a model backend's misplaced place, read from its contract. -/
theorem faults_model {b : Array BackendFacts} {u msg : String} (i p : Nat) (hi : i < b.size) (hin : ¬b[i]!.inPlace = true)
    (hp : p < b[i]!.places.size) (hout : ¬beginsWith b[i]!.places[p]! (b[i]!.modelRoot ++ "/") = true)
    (hmsg : b[i]!.id ++ " puts " ++ b[i]!.places[p]! ++ " outside " ++ b[i]!.modelRoot = msg) :
    ∃ k : Nat, k < (registryFaults b u).size ∧ (registryFaults b u)[k]! = msg :=
  hmsg ▸ (registryFaults_spec b u).2.2 i hi hin p hp hout

abbrev verus : BackendFacts :=
  { id := "verus", inPlace := true, root := "<crate>", modelRoot := "models/verus", spec := "<source>",
    places := #["<crate>/src/specs.rs", "<crate>/tests"], claims := #[{ name := "rust", normalizes := true, key := "rust" }] }

abbrev tla : BackendFacts :=
  { id := "tla", inPlace := false, root := "models/tla", modelRoot := "models/tla", spec := "models/tla/a.tla",
    places := #["models/tla/a.cfg"], claims := #[] }

abbrev verusBare : BackendFacts :=
  { id := "verus", inPlace := true, root := "<crate>", modelRoot := "models/verus", spec := "<source>", places := #[],
    claims := #[{ name := "rust", normalizes := true, key := "rust" }] }

abbrev rustTwo : BackendFacts :=
  { id := "rust-two", inPlace := true, root := "<crate>", modelRoot := "models/rust-two", spec := "<source>", places := #[],
    claims := #[{ name := "rust", normalizes := true, key := "rust" }] }

abbrev lemmascriptTs : BackendFacts :=
  { id := "lemmascript", inPlace := true, root := "<package>", modelRoot := "models/lemmascript", spec := "<source>",
    places := #[], claims := #[{ name := "TypeScript", normalizes := true, key := "typescript" }] }

abbrev verusSpecElsewhere : BackendFacts :=
  { id := "verus", inPlace := true, root := "<crate>", modelRoot := "models/verus", spec := "<crate>/src/core.rs",
    places := #[], claims := #[] }

abbrev tlaRootElsewhere : BackendFacts :=
  { id := "tla", inPlace := false, root := "verification/tla", modelRoot := "models/tla", spec := "models/tla/a.tla",
    places := #["models/tla/a.cfg"], claims := #[] }

abbrev skills : Array SkillFacts :=
  #[{ backend := "verus", skill := "verus", present := true }, { backend := "tla", skill := "tla-spec", present := false }]

end RegistryCheckRulesTestProof

open RegistryCheckRulesTestProof

prove_correct spotSiblingFolderOutside by
  velvet_vcgen [spotSiblingFolderOutside] with (expose_names)
  simp only [Pure.spotSiblingFolderOutside]
  rw [Bool.eq_false_iff]
  intro h
  rw [beginsWith_spec] at h
  revert h
  decide

prove_correct spotInPlaceOutsideReported by
  velvet_vcgen [spotInPlaceOutsideReported] with (expose_names)
  simp only [Pure.spotInPlaceOutsideReported]
  exact faults_in_place 0 0 (by decide) (by decide) (by decide) (by rw [beginsWith_spec]; decide) (by decide)

prove_correct spotModelOutsideReported by
  velvet_vcgen [spotModelOutsideReported] with (expose_names)
  simp only [Pure.spotModelOutsideReported]
  exact faults_model 0 1 (by decide) (by decide) (by decide) (by rw [beginsWith_spec]; decide) (by decide)

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotCleanRegistryPasses by
  velvet_vcgen [spotCleanRegistryPasses] with (expose_names)
  show (registryFaults #[verus, tla] "<source>").size = 0
  refine (registryFaults_spec _ _).1.mpr ?_
  simp only [beginsWith_spec]
  decide

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotSharedIdFails by
  velvet_vcgen [spotSharedIdFails] with (expose_names)
  show (registryFaults #[tla, tla] "<source>").size > 0
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (registryFaults_spec #[tla, tla] "<source>").1.mp h
  revert hc
  simp only [beginsWith_spec]
  decide

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotSharedClaimFails by
  velvet_vcgen [spotSharedClaimFails] with (expose_names)
  show (registryFaults #[verusBare, rustTwo] "<source>").size > 0
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (registryFaults_spec #[verusBare, rustTwo] "<source>").1.mp h
  revert hc
  simp only [beginsWith_spec]
  decide

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotNonKeyClaimFails by
  velvet_vcgen [spotNonKeyClaimFails] with (expose_names)
  show (registryFaults #[lemmascriptTs] "<source>").size > 0
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (registryFaults_spec #[lemmascriptTs] "<source>").1.mp h
  revert hc
  simp only [beginsWith_spec]
  decide

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotInPlaceSpecElsewhereFails by
  velvet_vcgen [spotInPlaceSpecElsewhereFails] with (expose_names)
  show (registryFaults #[verusSpecElsewhere] "<source>").size > 0
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (registryFaults_spec #[verusSpecElsewhere] "<source>").1.mp h
  revert hc
  simp only [beginsWith_spec]
  decide

set_option synthInstance.maxSize 4096 in
set_option synthInstance.maxHeartbeats 400000 in
prove_correct spotModelRootElsewhereFails by
  velvet_vcgen [spotModelRootElsewhereFails] with (expose_names)
  show (registryFaults #[tlaRootElsewhere] "<source>").size > 0
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (registryFaults_spec #[tlaRootElsewhere] "<source>").1.mp h
  revert hc
  simp only [beginsWith_spec]
  decide

prove_correct spotFoldersMatchPass by
  velvet_vcgen [spotFoldersMatchPass] with (expose_names)
  simp only [Pure.spotFoldersMatchPass]
  exact (folderProblems_spec _ _).mpr (by decide)

prove_correct spotUnlistedFolderFails by
  velvet_vcgen [spotUnlistedFolderFails] with (expose_names)
  simp only [Pure.spotUnlistedFolderFails]
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (folderProblems_spec _ _).mp h
  revert hc
  decide

prove_correct spotFolderWithoutBackendFails by
  velvet_vcgen [spotFolderWithoutBackendFails] with (expose_names)
  simp only [Pure.spotFolderWithoutBackendFails]
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (folderProblems_spec _ _).mp h
  revert hc
  decide

prove_correct spotFolderWithoutIndexFails by
  velvet_vcgen [spotFolderWithoutIndexFails] with (expose_names)
  simp only [Pure.spotFolderWithoutIndexFails]
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (folderProblems_spec _ _).mp h
  revert hc
  decide

prove_correct spotWrongIdFails by
  velvet_vcgen [spotWrongIdFails] with (expose_names)
  simp only [Pure.spotWrongIdFails]
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (folderProblems_spec _ _).mp h
  revert hc
  decide

prove_correct spotRegisteredWithoutFolderFails by
  velvet_vcgen [spotRegisteredWithoutFolderFails] with (expose_names)
  simp only [Pure.spotRegisteredWithoutFolderFails]
  refine Nat.pos_of_ne_zero fun h => ?_
  have hc := (folderProblems_spec _ _).mp h
  revert hc
  decide

prove_correct spotMissingSkillReported by
  velvet_vcgen [spotMissingSkillReported] with (expose_names)
  · show ∃ k : Nat, k < (skillProblems skills).size ∧ (skillProblems skills)[k]! = _
    obtain ⟨k, hk, he⟩ := (skillProblems_spec skills).2.1 1 (by decide) (by decide)
    exact ⟨k, hk, he.trans (by decide)⟩
  · show ∀ k : Nat, k < (skillProblems skills).size → (skillProblems skills)[k]! = _
    intro k hk
    obtain ⟨s, hs, hp, he⟩ := (skillProblems_spec skills).2.2 k hk
    rw [he]
    clear he
    revert hp
    revert hs
    revert s
    decide

prove_correct spotPresentSkillsPass by
  velvet_vcgen [spotPresentSkillsPass] with (expose_names)
  simp only [Pure.spotPresentSkillsPass]
  exact (skillProblems_spec _).1.mpr (by decide)

prove_correct spotSubjectNamed by
  velvet_vcgen [spotSubjectNamed] with (expose_names)
  simp only [Pure.spotSubjectNamed]
  exact (subjectNamed_spec _ _).1 (by simp)

prove_correct spotUnknownWordNoSubject by
  velvet_vcgen [spotUnknownWordNoSubject] with (expose_names)
  simp only [Pure.spotUnknownWordNoSubject]
  exact (subjectNamed_spec _ _).2 (by simp)

prove_correct spotKitFolderSkipped by
  velvet_vcgen [spotKitFolderSkipped] with (expose_names)
  simp only [Pure.spotKitFolderSkipped]
  rw [Bool.eq_false_iff]
  intro h
  rw [isBackendFolder_spec] at h
  revert h
  decide

prove_correct spotBackendFolder by
  velvet_vcgen [spotBackendFolder] with (expose_names)
  simp only [Pure.spotBackendFolder]
  exact (isBackendFolder_spec _ _ _).mpr (by decide)

prove_correct spotShortNameIsBackend by
  velvet_vcgen [spotShortNameIsBackend] with (expose_names)
  simp only [Pure.spotShortNameIsBackend]
  exact (isBackendFolder_spec _ _ _).mpr (by decide)

prove_correct spotFileNotBackend by
  velvet_vcgen [spotFileNotBackend] with (expose_names)
  simp only [Pure.spotFileNotBackend]
  rw [Bool.eq_false_iff]
  intro h
  rw [isBackendFolder_spec] at h
  revert h
  decide
