import «dispatch-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotKnownToolRuns by
  velvet_vcgen [spotKnownToolRuns] with (expose_names)
  simp only [Pure.spotKnownToolRuns]
  exact (toolStep_spec true "verus" true "report" #["--crate", "kernel"] #["lean", "verus"] #["report", "trust"]).1.mpr (by simp (config := { decide := true }))

prove_correct spotObjectPropertyToolRefused by
  velvet_vcgen [spotObjectPropertyToolRefused] with (expose_names)
  simp only [Pure.spotObjectPropertyToolRefused]
  exact (toolStep_spec true "verus" true "constructor" (#[] : Array String) #["lean", "verus"] #["report", "trust"]).2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotUnknownToolBeforeHelp by
  velvet_vcgen [spotUnknownToolBeforeHelp] with (expose_names)
  simp only [Pure.spotUnknownToolBeforeHelp]
  exact (toolStep_spec true "verus" true "reprot" #["-h"] #["lean", "verus"] #["report", "trust"]).2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotUnknownBackendBeforeHelp by
  velvet_vcgen [spotUnknownBackendBeforeHelp] with (expose_names)
  simp only [Pure.spotUnknownBackendBeforeHelp]
  exact (toolStep_spec true "veruss" true "--help" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotDashWordIsOption by
  velvet_vcgen [spotDashWordIsOption] with (expose_names)
  simp only [Pure.spotDashWordIsOption]
  exact (toolStep_spec true "--json" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotHelpAfterKnownTool by
  velvet_vcgen [spotHelpAfterKnownTool] with (expose_names)
  simp only [Pure.spotHelpAfterKnownTool]
  exact (toolStep_spec true "verus" true "report" #["--crate", "--help"] #["lean", "verus"] #["report", "trust"]).2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotNoBackendOverview by
  velvet_vcgen [spotNoBackendOverview] with (expose_names)
  simp only [Pure.spotNoBackendOverview]
  exact (toolStep_spec false "" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotHelpForBackendOverview by
  velvet_vcgen [spotHelpForBackendOverview] with (expose_names)
  simp only [Pure.spotHelpForBackendOverview]
  exact (toolStep_spec true "-h" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotBackendAloneListsTools by
  velvet_vcgen [spotBackendAloneListsTools] with (expose_names)
  simp only [Pure.spotBackendAloneListsTools]
  exact (toolStep_spec true "lean" false "" (#[] : Array String) #["lean", "verus"] #["axioms"]).2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotHelpForToolListsTools by
  velvet_vcgen [spotHelpForToolListsTools] with (expose_names)
  simp only [Pure.spotHelpForToolListsTools]
  exact (toolStep_spec true "lean" true "--help" #["axioms"] #["lean", "verus"] #["axioms"]).2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotKnowledgeRuns by
  velvet_vcgen [spotKnowledgeRuns] with (expose_names)
  simp only [Pure.spotKnowledgeRuns]
  exact (toolStep_spec true "lean" true "knowledge" #["src/unit.lean"] #["lean", "verus"] #["axioms"]).2.1.mpr (by simp (config := { decide := true }))

prove_correct spotKnowledgeHelp by
  velvet_vcgen [spotKnowledgeHelp] with (expose_names)
  simp only [Pure.spotKnowledgeHelp]
  exact (toolStep_spec true "lean" true "knowledge" #["--help"] #["lean", "verus"] #["axioms"]).2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotEnvAlone by
  velvet_vcgen [spotEnvAlone] with (expose_names)
  simp only [Pure.spotEnvAlone]
  exact (toolStep_spec true "env" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotEnvReadsItsWords by
  velvet_vcgen [spotEnvReadsItsWords] with (expose_names)
  simp only [Pure.spotEnvReadsItsWords]
  exact (toolStep_spec true "env" true "--shell" #["powershell"] #["lean", "verus"] (#[] : Array String)).2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotEnvHelp by
  velvet_vcgen [spotEnvHelp] with (expose_names)
  simp only [Pure.spotEnvHelp]
  exact (toolStep_spec true "env" true "--unexpected" #["--help"] #["lean", "verus"] (#[] : Array String)).2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlanCheck by
  velvet_vcgen [spotPlanCheck] with (expose_names)
  simp only [Pure.spotPlanCheck]
  exact (toolStep_spec true "plan" true "check" #["plan.md"] #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlanAloneHelp by
  velvet_vcgen [spotPlanAloneHelp] with (expose_names)
  simp only [Pure.spotPlanAloneHelp]
  exact (toolStep_spec true "plan" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlanOtherCommand by
  velvet_vcgen [spotPlanOtherCommand] with (expose_names)
  simp only [Pure.spotPlanOtherCommand]
  exact (toolStep_spec true "plan" true "lint" #["plan.md"] #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlanHelpFirst by
  velvet_vcgen [spotPlanHelpFirst] with (expose_names)
  simp only [Pure.spotPlanHelpFirst]
  exact (toolStep_spec true "plan" true "nope" #["--help", "--unknown"] #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotCommandBeforeBackend by
  velvet_vcgen [spotCommandBeforeBackend] with (expose_names)
  simp only [Pure.spotCommandBeforeBackend]
  exact (toolStep_spec true "plan" true "check" #["plan.md"] #["plan"] #["check"]).2.2.2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotBackendCommand by
  velvet_vcgen [spotBackendCommand] with (expose_names)
  simp only [Pure.spotBackendCommand]
  exact (toolStep_spec true "backend" true "src/parser.rs::parse" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.2.2.2.mpr (by simp (config := { decide := true }))

prove_correct spotBackendCommandHelp by
  velvet_vcgen [spotBackendCommandHelp] with (expose_names)
  simp only [Pure.spotBackendCommandHelp]
  exact (toolStep_spec true "backend" true "src/parser.rs::parse" #["-h"] #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotRepoFolder by
  velvet_vcgen [spotRepoFolder] with (expose_names)
  obtain ⟨_, hr, hrepo⟩ := (planCall_spec #["a.md", "--repo", "repo", "b.md"]).2.1 1 (by decide) (by decide) (by decide)
  simp only [Pure.spotRepoFolder]
  rw [hrepo (hr.mpr (by decide))]
  decide

prove_correct spotPlansAroundRepo by
  velvet_vcgen [spotPlansAroundRepo] with (expose_names)
  all_goals (
    obtain ⟨hf, _, _⟩ := (planCall_spec #["a.md", "--repo", "repo", "b.md"]).2.1 1 (by decide) (by decide) (by decide)
    simp only [Pure.spotPlansAroundRepo]
    rw [hf]
    decide)

prove_correct spotPlansChecked by
  velvet_vcgen [spotPlansChecked] with (expose_names)
  have hs := planCall_spec #["--repo", "repo", "a.md"]
  obtain ⟨hf, hr, hrepo⟩ := hs.2.1 0 (by decide) (by decide) (by decide)
  have hR := hr.mpr (by decide)
  simp only [Pure.spotPlansChecked]
  rw [hs.2.2.2, hf, hrepo hR, hR]
  simp (config := { decide := true })

prove_correct spotNoRepoNoFolder by
  velvet_vcgen [spotNoRepoNoFolder] with (expose_names)
  simp only [Pure.spotNoRepoNoFolder]
  have h := ((planCall_spec #["a.md", "-"]).1 (by simp)).2
  simpa using h

prove_correct spotLoneDashIsPlan by
  velvet_vcgen [spotLoneDashIsPlan] with (expose_names)
  have hs := planCall_spec #["-"]
  simp only [Pure.spotLoneDashIsPlan]
  rw [hs.2.2.2, ((hs.1 (by simp))).1]
  simp (config := { decide := true })

prove_correct spotNoPlanRefused by
  velvet_vcgen [spotNoPlanRefused] with (expose_names)
  have hs := planCall_spec #["--repo", "repo"]
  obtain ⟨hf, _, _⟩ := hs.2.1 0 (by decide) (by decide) (by decide)
  simp only [Pure.spotNoPlanRefused]
  have h := hs.2.2.2
  rw [hf] at h
  simpa using h

prove_correct spotRepoWithoutFolderRefused by
  velvet_vcgen [spotRepoWithoutFolderRefused] with (expose_names)
  have hs := planCall_spec #["a.md", "--repo"]
  obtain ⟨_, hr, _⟩ := hs.2.1 1 (by decide) (by decide) (by decide)
  have hR : (planCall #["a.md", "--repo"]).hasRepo = false := by
    cases h : (planCall #["a.md", "--repo"]).hasRepo
    · rfl
    · exact absurd (hr.mp h) (by decide)
  simp only [Pure.spotRepoWithoutFolderRefused]
  have h := hs.2.2.2
  rw [hR] at h
  simpa using h

prove_correct spotSecondRepoRefused by
  velvet_vcgen [spotSecondRepoRefused] with (expose_names)
  have hs := planCall_spec #["--repo", "one", "--repo", "two", "a.md"]
  obtain ⟨hf, _, _⟩ := hs.2.1 0 (by decide) (by decide) (by decide)
  simp only [Pure.spotSecondRepoRefused]
  have h := hs.2.2.2
  rw [hf] at h
  cases hok : (planCall #["--repo", "one", "--repo", "two", "a.md"]).ok
  · rfl
  · exact absurd ((h.mp hok).2.1 0 (by decide)) (by decide)

prove_correct spotDashedFolderRefused by
  velvet_vcgen [spotDashedFolderRefused] with (expose_names)
  have hs := planCall_spec #["--repo", "--5", "a.md"]
  obtain ⟨_, hr, hrepo⟩ := hs.2.1 0 (by decide) (by decide) (by decide)
  have hR := hr.mpr (by decide)
  simp only [Pure.spotDashedFolderRefused]
  have h := hs.2.2.2
  rw [hrepo hR] at h
  cases hok : (planCall #["--repo", "--5", "a.md"]).ok
  · rfl
  · exact absurd ((h.mp hok).2.2 (by simp)).2 (by decide)

prove_correct spotDashedPlanRefused by
  velvet_vcgen [spotDashedPlanRefused] with (expose_names)
  have hs := planCall_spec #["a.md", "---x"]
  have hf := ((hs.1 (by simp))).1
  simp only [Pure.spotDashedPlanRefused]
  have h := hs.2.2.2
  rw [hf] at h
  cases hok : (planCall #["a.md", "---x"]).ok
  · rfl
  · exact absurd ((h.mp hok).2.1 1 (by decide)) (by decide)

prove_correct spotLongHelpForBackendOverview by
  velvet_vcgen [spotLongHelpForBackendOverview] with (expose_names)
  simp only [Pure.spotLongHelpForBackendOverview]
  exact (toolStep_spec true "--help" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotBackendCommandAlone by
  velvet_vcgen [spotBackendCommandAlone] with (expose_names)
  simp only [Pure.spotBackendCommandAlone]
  exact (toolStep_spec true "backend" false "" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.2.2.2.mpr (by simp (config := { decide := true }))

prove_correct spotEnvWordsWithoutName by
  velvet_vcgen [spotEnvWordsWithoutName] with (expose_names)
  simp only [Pure.spotEnvWordsWithoutName]
  exact (toolStep_spec true "env" false "" #["extra"] #["lean", "verus"] (#[] : Array String)).2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotEnvNamedHelp by
  velvet_vcgen [spotEnvNamedHelp] with (expose_names)
  simp only [Pure.spotEnvNamedHelp]
  exact (toolStep_spec true "env" true "-h" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlanNamedLongHelp by
  velvet_vcgen [spotPlanNamedLongHelp] with (expose_names)
  simp only [Pure.spotPlanNamedLongHelp]
  exact (toolStep_spec true "plan" true "--help" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotBackendCommandNamedLongHelp by
  velvet_vcgen [spotBackendCommandNamedLongHelp] with (expose_names)
  simp only [Pure.spotBackendCommandNamedLongHelp]
  exact (toolStep_spec true "backend" true "--help" (#[] : Array String) #["lean", "verus"] (#[] : Array String)).2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotKnowledgeShortHelp by
  velvet_vcgen [spotKnowledgeShortHelp] with (expose_names)
  simp only [Pure.spotKnowledgeShortHelp]
  exact (toolStep_spec true "lean" true "knowledge" #["-h"] #["lean", "verus"] #["axioms"]).2.2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotShortHelpForToolListsTools by
  velvet_vcgen [spotShortHelpForToolListsTools] with (expose_names)
  simp only [Pure.spotShortHelpForToolListsTools]
  exact (toolStep_spec true "lean" true "-h" (#[] : Array String) #["lean", "verus"] #["axioms"]).2.2.2.2.2.2.2.2.1.mpr (by simp (config := { decide := true }))

prove_correct spotPlansWithoutRepo by
  velvet_vcgen [spotPlansWithoutRepo] with (expose_names)
  all_goals (
    have hf := ((planCall_spec #["a.md", "b.md"]).1 (by simp)).1
    simp only [Pure.spotPlansWithoutRepo]
    rw [hf]
    decide)

prove_correct spotNoRepoEmptyFolder by
  velvet_vcgen [spotNoRepoEmptyFolder] with (expose_names)
  have hs := planCall_spec #["a.md", "b.md"]
  simp only [Pure.spotNoRepoEmptyFolder]
  exact hs.2.2.1 (hs.1 (by simp)).2

prove_correct spotNoWordsRefused by
  velvet_vcgen [spotNoWordsRefused] with (expose_names)
  have hs := planCall_spec (#[] : Array String)
  have hf := (hs.1 (by simp)).1
  simp only [Pure.spotNoWordsRefused]
  have h := hs.2.2.2
  rw [hf] at h
  simpa using h
