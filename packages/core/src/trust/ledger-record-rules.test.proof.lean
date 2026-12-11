import «ledger-record-rules.test.def»

set_option velvet.semantics.termination "total"

-- Each SPOT follows from the callees' contracts alone: the record operations and `justified` are opaque here. Each
-- record operation's contract fixes every field of the ledger it gives back, so it is an equation on the ledger.

theorem withSource_held (name : String) (l : Ledger) (h : l.sources.contains name) : withSource name l = l :=
  (withSource_spec name l).2.1 h

theorem withSource_new (name : String) (l : Ledger) (h : ¬ l.sources.contains name) :
    withSource name l = { l with sources := l.sources ++ #[name] } := by
  obtain ⟨-, -, h3, ⟨h4, h5, h6, h7, h8, h9⟩, -⟩ := withSource_spec name l
  generalize withSource name l = r at h3 h4 h5 h6 h7 h8 h9 ⊢
  cases r; cases l; simp_all

theorem withObligation_eq (f : TrustFact) (l : Ledger) (u : String) :
    withObligation f l u = { l with obligations := l.obligations ++ #[f], refusals := if l.sources.contains f.source then l.refusals else l.refusals ++ #[u] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7, h8⟩ := withObligation_spec f l u
  generalize withObligation f l u = r at h1 h2 h3 h4 h5 h6 h7 h8 ⊢
  by_cases hc : l.sources.contains f.source <;> cases r <;> cases l <;> simp_all

theorem withEvidence_eq (f : TrustFact) (l : Ledger) :
    withEvidence f l = { l with evidence := l.evidence ++ #[{ kind := f.kind, key := f.key, source := "", «where» := f.«where» }] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := withEvidence_spec f l
  generalize withEvidence f l = r at h1 h2 h3 h4 h5 h6 h7 ⊢
  cases r; cases l; simp_all

theorem withNothingToCheck_eq (name : String) (l : Ledger) (u : String) :
    withNothingToCheck name l u = { l with empty := l.empty ++ #[name], refusals := if l.sources.contains name then l.refusals else l.refusals ++ #[u] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7, h8⟩ := withNothingToCheck_spec name l u
  generalize withNothingToCheck name l u = r at h1 h2 h3 h4 h5 h6 h7 h8 ⊢
  by_cases hc : l.sources.contains name <;> cases r <;> cases l <;> simp_all

theorem withRefusal_eq (line : String) (l : Ledger) : withRefusal line l = { l with refusals := l.refusals ++ #[line] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := withRefusal_spec line l
  generalize withRefusal line l = r at h1 h2 h3 h4 h5 h6 h7 ⊢
  cases r; cases l; simp_all

theorem withUnread_eq (line : String) (l : Ledger) : withUnread line l = { l with unread := l.unread ++ #[line] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := withUnread_spec line l
  generalize withUnread line l = r at h1 h2 h3 h4 h5 h6 h7 ⊢
  cases r; cases l; simp_all

theorem withIncomplete_eq (line : String) (l : Ledger) : withIncomplete line l = { l with incomplete := l.incomplete ++ #[line] } := by
  obtain ⟨h1, h2, h3, h4, h5, h6, h7⟩ := withIncomplete_spec line l
  generalize withIncomplete line l = r at h1 h2 h3 h4 h5 h6 h7 ⊢
  cases r; cases l; simp_all

prove_correct spotObligationAsGiven by
  velvet_vcgen [spotObligationAsGiven] with (expose_names; try finish)
  unfold Pure.spotObligationAsGiven
  simp (config := { decide := true }) [withObligation_eq]

prove_correct spotNewSourceAdded by
  velvet_vcgen [spotNewSourceAdded] with (expose_names; try finish)
  unfold Pure.spotNewSourceAdded
  simp (config := { decide := true }) [withSource_new]

prove_correct spotRepeatedSourceOnce by
  velvet_vcgen [spotRepeatedSourceOnce] with (expose_names; try finish)
  unfold Pure.spotRepeatedSourceOnce
  simp (config := { decide := true }) [withSource_held]

prove_correct spotUnknownSourceRefused by
  velvet_vcgen [spotUnknownSourceRefused] with (expose_names; try finish)
  unfold Pure.spotUnknownSourceRefused
  simp (config := { decide := true }) [withObligation_eq]

prove_correct spotEvidenceNamesNoSource by
  velvet_vcgen [spotEvidenceNamesNoSource] with (expose_names; try finish)
  unfold Pure.spotEvidenceNamesNoSource
  simp (config := { decide := true }) [withEvidence_eq]

prove_correct spotRecordedJustified by
  velvet_vcgen [spotRecordedJustified] with (expose_names; try finish)
  unfold Pure.spotRecordedJustified
  simp (config := { decide := true }) [withSource_new, withObligation_eq, withEvidence_eq]
  exact (justified_spec _).2 (by decide)

prove_correct spotNothingToCheckJustified by
  velvet_vcgen [spotNothingToCheckJustified] with (expose_names; try finish)
  unfold Pure.spotNothingToCheckJustified
  simp (config := { decide := true }) [withSource_new, withNothingToCheck_eq]
  exact (justified_spec _).2 (by decide)

prove_correct spotNothingToCheckUnknownRefused by
  velvet_vcgen [spotNothingToCheckUnknownRefused] with (expose_names; try finish)
  unfold Pure.spotNothingToCheckUnknownRefused
  simp (config := { decide := true }) [withNothingToCheck_eq]

prove_correct spotRefusalUnjustifies by
  velvet_vcgen [spotRefusalUnjustifies] with (expose_names; try finish)
  unfold Pure.spotRefusalUnjustifies
  simp (config := { decide := true }) [withRefusal_eq]
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotUnreadUnjustifies by
  velvet_vcgen [spotUnreadUnjustifies] with (expose_names; try finish)
  unfold Pure.spotUnreadUnjustifies
  simp (config := { decide := true }) [withUnread_eq]
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotIncompleteUnjustifies by
  velvet_vcgen [spotIncompleteUnjustifies] with (expose_names; try finish)
  unfold Pure.spotIncompleteUnjustifies
  simp (config := { decide := true }) [withIncomplete_eq]
  rw [Bool.eq_false_iff]
  intro h
  have hs := (justified_spec _).1 h
  revert hs
  decide

prove_correct spotRefusalAddsOne by
  velvet_vcgen [spotRefusalAddsOne] with (expose_names; try finish)
  unfold Pure.spotRefusalAddsOne
  simp (config := { decide := true }) [withRefusal_eq]
