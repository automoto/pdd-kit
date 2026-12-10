import «registry-check-rules.def»

set_option velvet.semantics.termination "total"

namespace RegistryCheckRulesProof

theorem push_getElem!_lt {α : Type} [Inhabited α] (a : Array α) (x : α) {k : Nat} (h : k < a.size) :
    (a.push x)[k]! = a[k]! := by
  rw [getElem!_pos (a.push x) k (by simp; omega), getElem!_pos a k h, Array.getElem_push_lt]

theorem push_getElem!_size {α : Type} [Inhabited α] (a : Array α) (x : α) :
    (a.push x)[a.size]! = x := by
  rw [getElem!_pos (a.push x) a.size (by simp), Array.getElem_push_eq]

theorem append_getElem!_right {α : Type} [Inhabited α] (p a : Array α) {k : Nat} (h : k < a.size) :
    (p ++ a)[p.size + k]! = a[k]! := by
  rw [getElem!_pos (p ++ a) (p.size + k) (by simp; omega), getElem!_pos a k h, Array.getElem_append_right (by omega)]
  simp

theorem cons_getElem!_zero {α : Type} [Inhabited α] (s : α) (a : Array α) :
    (#[s] ++ a)[0]! = s := by
  rw [getElem!_pos (#[s] ++ a) 0 (by simp)]
  simp

theorem cons_getElem!_succ {α : Type} [Inhabited α] (s : α) (a : Array α) {i : Nat} (h : i < a.size) :
    (#[s] ++ a)[i + 1]! = a[i]! := by
  have := append_getElem!_right #[s] a h
  simpa [Nat.add_comm] using this

theorem shown_in_place (a b r : String) :
    a ++ " puts " ++ b ++ " outside " ++ ("the unit's own " ++ r) = a ++ " puts " ++ b ++ " outside the unit's own " ++ r := by
  have h : (" outside " : String) ++ "the unit's own " = " outside the unit's own " := by decide
  rw [← h]
  simp only [String.append_assoc]

theorem exists_in_append {p a : Array String} {x : String} (h : ∃ k < a.size, a[k]! = x) :
    ∃ k < (p ++ a).size, (p ++ a)[k]! = x := by
  obtain ⟨k, hk, hx⟩ := h
  exact ⟨p.size + k, by simp; omega, by rw [append_getElem!_right p a hk]; exact hx⟩

theorem exists_in_append_left {a b : Array String} {x : String} (h : ∃ k < a.size, a[k]! = x) :
    ∃ k < (a ++ b).size, (a ++ b)[k]! = x := by
  obtain ⟨k, hk, hx⟩ := h
  refine ⟨k, by simp; omega, ?_⟩
  rw [getElem!_pos (a ++ b) k (by simp; omega), Array.getElem_append_left hk, ← getElem!_pos a k hk]
  exact hx

theorem forall_lt_succ_iff' {P : Nat → Prop} (i : Nat) : (∀ m < i + 1, P m) ↔ (∀ m < i, P m) ∧ P i := by
  constructor
  · intro h
    exact ⟨fun m hm => h m (by omega), h i (by omega)⟩
  · rintro ⟨h, hi⟩ m hm
    by_cases hmi : m < i
    · exact h m hmi
    · have e : m = i := by omega
      subst e
      exact hi

end RegistryCheckRulesProof

open RegistryCheckRulesProof

prove_correct beginsWith by
  velvet_vcgen [beginsWith] with finish [Pure.beginsWith]

prove_correct misplaced by
  velvet_vcgen [misplaced, beginsWith] with (try finish)
  -- A place found outside earlier keeps its message's index after the push, and the place just found has the message
  -- pushed last.
  intro j hj hout
  by_cases hji : j < i
  · obtain ⟨k, hk, hm⟩ := invariant_3 j hji hout
    exact ⟨k, by simp; omega, by rw [push_getElem!_lt _ _ hk]; exact hm⟩
  · have e : j = i := by omega
    subst e
    exact ⟨problems.size, by simp, by rw [push_getElem!_size]⟩

prove_correct placeProblems by
  velvet_vcgen [placeProblems] with (expose_names; try finish)
  -- In place: a message for a place outside the root sits after the spec's message, if there is one.
  · intro _ i hi hout
    apply exists_in_append
    obtain ⟨k, hk, hm⟩ := ensures_2 i hi hout
    exact ⟨k, hk, by rw [hm, shown_in_place]⟩
  -- A model backend: no message at all exactly when its root is its model folder and its spec and every other place are
  -- inside that folder.
  · intro _
    have hpre : ((if backend.root = backend.modelRoot then (#[] : Array String) else #[backend.id ++ " keeps its files in " ++ backend.root ++ ", not " ++ backend.modelRoot]).size = 0) ↔ backend.root = backend.modelRoot := by
      by_cases h : backend.root = backend.modelRoot <;> simp [h]
    rw [Array.size_append, Nat.add_eq_zero_iff, hpre, ensures_1]
    constructor
    · rintro ⟨hroot, hall⟩
      refine ⟨hroot, ?_, ?_⟩
      · have := hall 0 (by simp)
        rwa [cons_getElem!_zero] at this
      · intro i hi
        have := hall (i + 1) (by simp; omega)
        rwa [cons_getElem!_succ _ _ hi] at this
    · rintro ⟨hroot, hspec, hall⟩
      refine ⟨hroot, ?_⟩
      intro i hi
      cases i with
      | zero => rw [cons_getElem!_zero]; exact hspec
      | succ j =>
        have hj : j < backend.places.size := by simp at hi; omega
        rw [cons_getElem!_succ _ _ hj]
        exact hall j hj
  · intro _ i hi hout
    apply exists_in_append
    have hi' : i + 1 < (#[backend.spec] ++ backend.places).size := by simp; omega
    obtain ⟨k, hk, hm⟩ := ensures_2 (i + 1) hi' (by rw [cons_getElem!_succ _ _ hi]; exact hout)
    exact ⟨k, hk, by rw [hm, cons_getElem!_succ _ _ hi]⟩

prove_correct idUsedBefore by
  velvet_vcgen [idUsedBefore] with (expose_names; try finish)

prove_correct claimsLanguage by
  velvet_vcgen [claimsLanguage] with (expose_names; try finish)

prove_correct firstClaimant by
  velvet_vcgen [firstClaimant] with (expose_names; try finish)

prove_correct isBackendFolder by
  velvet_vcgen [isBackendFolder] with finish [Pure.isBackendFolder]

prove_correct hasFolder by
  velvet_vcgen [hasFolder] with (expose_names; try finish)

prove_correct skillProblems by
  velvet_vcgen [skillProblems] with (expose_names; try finish)
  -- A skill found missing earlier keeps its message's index after the push, and the skill just found has the message
  -- pushed last.
  intro m hm hmiss
  by_cases hms : m < s
  · obtain ⟨k, hk, hk'⟩ := invariant_3 m hms hmiss
    exact ⟨k, by simp; omega, by rw [push_getElem!_lt _ _ hk]; exact hk'⟩
  · have e : m = s := by omega
    subst e
    exact ⟨problems.size, by simp, by rw [push_getElem!_size]⟩

prove_correct subjectNamed by
  velvet_vcgen [subjectNamed] with finish [Pure.subjectNamed]

prove_correct claimProblems by
  velvet_vcgen [claimProblems] with (expose_names; try finish)

prove_correct folderProblems by
  velvet_vcgen [folderProblems] with (expose_names; try finish)
  -- A registered backend with no folder of its own adds a message, and breaks the clause the next index adds.
  · have ha : a = false := by simpa using if_cond
    simp only [Array.size_push, Nat.add_one_ne_zero, false_iff, not_and]
    intro _ hall
    have := hall r (by omega)
    rw [← ensures_1, ha] at this
    exact absurd this (by decide)
  -- A registered backend with its folder adds nothing, and the clause the next index adds holds.
  · have ha : a = true := by simpa using if_cond
    have hr := ensures_1.mp ha
    rw [invariant_4]
    constructor
    · rintro ⟨hA, hE⟩
      refine ⟨hA, fun m hm => ?_⟩
      by_cases h : m < r
      · exact hE m h
      · have e : m = r := by omega
        subst e
        exact hr
    · rintro ⟨hA, hE⟩
      exact ⟨hA, fun m hm => hE m (by omega)⟩

prove_correct backendProblems by
  velvet_vcgen [backendProblems] with (expose_names)
  · omega
  · exact require_1
  -- No message at all exactly when no backend before uses its id, its layout keeps its places in its own folder, and
  -- every language it claims is a key no backend before it claims.
  · have hpre : (if a = true then #["two backends use the id " ++ backends[«at»]!.id] else (#[] : Array String)).size = 0 ↔
        ∀ j < «at», ¬backends[j]!.id = backends[«at»]!.id := by
      by_cases ha : a = true
      · simp only [ha, ite_true, List.size_toArray, List.length_singleton, Nat.one_ne_zero, false_iff, not_forall, not_not]
        obtain ⟨j, hj, he⟩ := ensures_1.mp ha
        exact ⟨j, hj, he⟩
      · simp only [ha, Bool.false_eq_true, ite_false, List.size_toArray, List.length_nil, true_iff]
        intro j hj he
        exact ha (ensures_1.mpr ⟨j, hj, he⟩)
    rw [Array.size_append, Array.size_append, Nat.add_eq_zero_iff, Nat.add_eq_zero_iff, hpre, ensures_1_2]
    by_cases hin : backends[«at»]!.inPlace = true
    · rw [ensures_1_1 hin]
      constructor
      · rintro ⟨⟨h1, h2⟩, h3⟩
        exact ⟨h1, fun _ => h2, fun h => absurd hin h, h3⟩
      · rintro ⟨h1, h2, _, h3⟩
        exact ⟨⟨h1, h2 hin⟩, h3⟩
    · rw [ensures_2 hin]
      constructor
      · rintro ⟨⟨h1, h2⟩, h3⟩
        exact ⟨h1, fun h => absurd h hin, fun _ => h2, h3⟩
      · rintro ⟨h1, _, h2, h3⟩
        exact ⟨⟨h1, h2 hin⟩, h3⟩
  -- A message for a misplaced place sits after the id's message, if there is one, and before the claims' messages.
  · intro hin p hp hout
    exact exists_in_append_left (exists_in_append (ensures_3 hin p hp hout))
  · intro hin p hp hout
    exact exists_in_append_left (exists_in_append (ensures_4 hin p hp hout))

prove_correct registryFaults by
  velvet_vcgen [registryFaults] with (expose_names; try finish)
  -- Each backend's messages follow the messages of the backends before it.
  · rw [Array.size_append, Nat.add_eq_zero_iff, invariant_2, ensures_1, forall_lt_succ_iff']
  · intro m hm hin p hp hout
    by_cases hmi : m < i
    · exact exists_in_append_left (invariant_3 m hmi hin p hp hout)
    · have e : m = i := by omega
      subst e
      exact exists_in_append (ensures_2 hin p hp hout)
  · intro m hm hin p hp hout
    by_cases hmi : m < i
    · exact exists_in_append_left (invariant_4 m hmi hin p hp hout)
    · have e : m = i := by omega
      subst e
      exact exists_in_append (ensures_3 hin p hp hout)
