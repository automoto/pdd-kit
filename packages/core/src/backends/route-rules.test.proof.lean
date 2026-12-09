import «route-rules.test.def»

set_option velvet.semantics.termination "total"

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotPlanWins by
  velvet_vcgen [spotPlanWins] with (expose_names)
  have h := firstRoute_spec true "verus" true "lemmascript" SubjectOrNone.protocol true "pulse-c" true "lemmascript"
  simp only [Pure.spotPlanWins]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotUnitSettingNext by
  velvet_vcgen [spotUnitSettingNext] with (expose_names)
  have h := firstRoute_spec false "" true "lemmascript" SubjectOrNone.protocol true "pulse-c" true "verus"
  simp only [Pure.spotUnitSettingNext]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotExplicitRefusalStops by
  velvet_vcgen [spotExplicitRefusalStops] with (expose_names)
  have h := afterAnswer_spec { backend := "lemmascript", via := Via.«unit-setting», model := "" } false true true "tla" #["lemmascript"]
  simp only [Pure.spotExplicitRefusalStops]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotProtocolGoesToTla by
  velvet_vcgen [spotProtocolGoesToTla] with (expose_names)
  have h := firstRoute_spec false "" false "" SubjectOrNone.protocol true "lemmascript" true "lemmascript"
  simp only [Pure.spotProtocolGoesToTla]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotStateMachineLanguageFirst by
  velvet_vcgen [spotStateMachineLanguageFirst] with (expose_names)
  have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» false "" true "lemmascript"
  simp only [Pure.spotStateMachineLanguageFirst]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotStateMachineKeepsModel by
  velvet_vcgen [spotStateMachineKeepsModel] with (expose_names)
  have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» false "" true "lemmascript"
  simp only [Pure.spotStateMachineKeepsModel]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRefusedStateMachineGoesToTla by
  velvet_vcgen [spotRefusedStateMachineGoesToTla] with (expose_names)
  have h := afterAnswer_spec { backend := "lemmascript", via := Via.«language-default», model := "tla" } false true false "" #["lemmascript"]
  simp only [Pure.spotRefusedStateMachineGoesToTla]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotStateMachineWithoutLanguage by
  velvet_vcgen [spotStateMachineWithoutLanguage] with (expose_names)
  have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» false "" false ""
  simp only [Pure.spotStateMachineWithoutLanguage]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNoBackendStaysTrusted by
  velvet_vcgen [spotNoBackendStaysTrusted] with (expose_names)
  have h := firstRoute_spec false "" false "" SubjectOrNone.«stateful-or-async» false "" false ""
  simp only [Pure.spotNoBackendStaysTrusted]
  generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
  obtain ⟨b, v, m⟩ := r
  cases v <;> simp_all <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRefusalWithoutFallbackStaysTrusted by
  velvet_vcgen [spotRefusalWithoutFallbackStaysTrusted] with (expose_names)
  have h := afterAnswer_spec { backend := "lemmascript", via := Via.«language-default», model := "" } false true false "" #["lemmascript"]
  simp only [Pure.spotRefusalWithoutFallbackStaysTrusted]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotTriedFallbackRepeats by
  velvet_vcgen [spotTriedFallbackRepeats] with (expose_names)
  have h := afterAnswer_spec { backend := "verus", via := Via.«language-default», model := "" } false false true "verus" #["verus", "lemmascript"]
  simp only [Pure.spotTriedFallbackRepeats]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRepeatNamesTheFallback by
  velvet_vcgen [spotRepeatNamesTheFallback] with (expose_names)
  have h := afterAnswer_spec { backend := "verus", via := Via.«language-default», model := "tla" } false false true "lemmascript" #["verus", "tla", "lemmascript"]
  simp only [Pure.spotRepeatNamesTheFallback]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotTakenIsKept by
  velvet_vcgen [spotTakenIsKept] with (expose_names)
  have h := afterAnswer_spec { backend := "verus", via := Via.plan, model := "" } true true false "" #["verus"]
  simp only [Pure.spotTakenIsKept]
  generalize afterAnswer _ _ _ _ _ _ = r at *
  obtain ⟨a, b⟩ := r
  cases a <;> simp_all (config := { decide := true }) <;> try grind

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript by
  velvet_vcgen [spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "" } false true true "lemmascript" #["verus", "lemmascript"]
    simp only [Pure.spotNextSubjectModelRefusedFirstFallbackTriedVerusLemmascript]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRouteStateMachine by
  velvet_vcgen [spotRouteStateMachine] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» false "" false ""
    simp only [Pure.spotRouteStateMachine]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla by
  velvet_vcgen [spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "tla" } false false true "lemmascript" #["verus", "tla"]
    simp only [Pure.spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusTla]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRouteStateMachineLanguageDefault by
  velvet_vcgen [spotRouteStateMachineLanguageDefault] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» false "" true "pulse-csharp"
    simp only [Pure.spotRouteStateMachineLanguageDefault]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRoutePureFunction by
  velvet_vcgen [spotRoutePureFunction] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" false "" SubjectOrNone.«pure-function» false "" false ""
    simp only [Pure.spotRoutePureFunction]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelWithModelRefusedFirstTriedVerusTla by
  velvet_vcgen [spotNextSubjectModelWithModelRefusedFirstTriedVerusTla] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "tla" } false true false "" #["verus", "tla"]
    simp only [Pure.spotNextSubjectModelWithModelRefusedFirstTriedVerusTla]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextPlanRefusedLaterTriedVerus by
  velvet_vcgen [spotNextPlanRefusedLaterTriedVerus] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.plan, model := "" } false false false "" #["verus"]
    simp only [Pure.spotNextPlanRefusedLaterTriedVerus]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotModelPureFunction by
  velvet_vcgen [spotModelPureFunction] with (expose_names)
  all_goals (
    have h := subjectModel_spec SubjectOrNone.«pure-function»
    simp only [Pure.spotModelPureFunction]
    generalize subjectModel _ = r at *
    simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus by
  velvet_vcgen [spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "tla" } false true true "lemmascript" #["verus"]
    simp only [Pure.spotNextSubjectModelWithModelRefusedFirstFallbackTriedVerus]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRouteProtocolLanguageSetting by
  velvet_vcgen [spotRouteProtocolLanguageSetting] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" false "" SubjectOrNone.protocol true "pulse-c" false ""
    simp only [Pure.spotRouteProtocolLanguageSetting]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotLanguageAppliesStateMachine by
  velvet_vcgen [spotLanguageAppliesStateMachine] with (expose_names)
  all_goals (
    have h := languageApplies_spec false false SubjectOrNone.«state-machine»
    simp only [Pure.spotLanguageAppliesStateMachine]
    generalize languageApplies _ _ _ = r at *
    cases r <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRouteStateMachineLanguageSetting by
  velvet_vcgen [spotRouteStateMachineLanguageSetting] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" false "" SubjectOrNone.«state-machine» true "pulse-c" false ""
    simp only [Pure.spotRouteStateMachineLanguageSetting]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelRefusedFirstTriedVerus by
  velvet_vcgen [spotNextSubjectModelRefusedFirstTriedVerus] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "" } false true false "" #["verus"]
    simp only [Pure.spotNextSubjectModelRefusedFirstTriedVerus]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotModelProtocol by
  velvet_vcgen [spotModelProtocol] with (expose_names)
  all_goals (
    have h := subjectModel_spec SubjectOrNone.protocol
    simp only [Pure.spotModelProtocol]
    generalize subjectModel _ = r at *
    simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotLanguageAppliesPlanStateMachine by
  velvet_vcgen [spotLanguageAppliesPlanStateMachine] with (expose_names)
  all_goals (
    have h := languageApplies_spec true false SubjectOrNone.«state-machine»
    simp only [Pure.spotLanguageAppliesPlanStateMachine]
    generalize languageApplies _ _ _ = r at *
    cases r <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRouteUnitSettingProtocol by
  velvet_vcgen [spotRouteUnitSettingProtocol] with (expose_names)
  all_goals (
    have h := firstRoute_spec false "" true "lemmascript" SubjectOrNone.protocol false "" false ""
    simp only [Pure.spotRouteUnitSettingProtocol]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotModelStateMachine by
  velvet_vcgen [spotModelStateMachine] with (expose_names)
  all_goals (
    have h := subjectModel_spec SubjectOrNone.«state-machine»
    simp only [Pure.spotModelStateMachine]
    generalize subjectModel _ = r at *
    simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotInPlaceFirstProtocol by
  velvet_vcgen [spotInPlaceFirstProtocol] with (expose_names)
  all_goals (
    have h := inPlaceFirst_spec SubjectOrNone.protocol
    simp only [Pure.spotInPlaceFirstProtocol]
    generalize inPlaceFirst _ = r at *
    cases r <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotRoutePlanProtocol by
  velvet_vcgen [spotRoutePlanProtocol] with (expose_names)
  all_goals (
    have h := firstRoute_spec true "verus" false "" SubjectOrNone.protocol false "" false ""
    simp only [Pure.spotRoutePlanProtocol]
    generalize firstRoute _ _ _ _ _ _ _ _ _ = r at *
    obtain ⟨b, v, m⟩ := r
    cases v <;> simp_all <;> try grind)

set_option linter.unusedTactic false in
set_option linter.unreachableTactic false in
prove_correct spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript by
  velvet_vcgen [spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript] with (expose_names)
  all_goals (
    have h := afterAnswer_spec { backend := "verus", via := Via.«subject-model», model := "tla" } false false true "lemmascript" #["verus", "lemmascript"]
    simp only [Pure.spotNextSubjectModelWithModelRefusedLaterFallbackTriedVerusLemmascript]
    generalize afterAnswer _ _ _ _ _ _ = r at *
    obtain ⟨a, b⟩ := r
    simp (config := { decide := true }) at h ⊢
    cases a <;> simp_all (config := { decide := true }) <;> try grind)
