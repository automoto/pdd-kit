import «trust-list-rules.def»

set_option velvet.semantics.termination "total"

prove_correct crateOf by
  velvet_vcgen [crateOf] with finish [Pure.crateOf]

prove_correct isVstdPath by
  velvet_vcgen [isVstdPath] with finish [Pure.isVstdPath]

prove_correct isToolchainCrate by
  velvet_vcgen [isToolchainCrate] with finish [Pure.isToolchainCrate]

prove_correct functionAudited by
  velvet_vcgen [functionAudited] with finish [Pure.functionAudited, Pure.isVstdPath]

prove_correct datatypeAudited by
  velvet_vcgen [datatypeAudited] with finish [Pure.datatypeAudited, Pure.isVstdPath]

prove_correct externalAudited by
  velvet_vcgen [externalAudited] with finish [Pure.externalAudited]

prove_correct trustFlagId by
  velvet_vcgen [trustFlagId] with finish [Pure.trustFlagId]

prove_correct trustFlagAssumes by
  velvet_vcgen [trustFlagAssumes] with finish [Pure.trustFlagAssumes]

prove_correct isBenignAttribute by
  velvet_vcgen [isBenignAttribute] with finish [Pure.isBenignAttribute]

prove_correct isStructuralAttribute by
  velvet_vcgen [isStructuralAttribute] with finish [Pure.isStructuralAttribute]

prove_correct isWordChar by
  velvet_vcgen [isWordChar] with finish [Pure.isWordChar]

prove_correct bodylessSpec by
  velvet_vcgen [bodylessSpec] with finish [Pure.bodylessSpec]

/-- No flag is both proof strategy and trust. -/
theorem benign_not_trust (flag : String) (h : Pure.isBenignAttribute flag = true) : Pure.trustFlagId flag = "" := by
  unfold Pure.trustFlagId
  split_ifs <;> first | rfl | (subst_vars; revert h; decide)

prove_correct attributeItem by
  velvet_vcgen [attributeItem] with finish [Pure.attributeItem, benign_not_trust]

prove_correct itemKey by
  velvet_vcgen [itemKey] with finish [Pure.itemKey]

prove_correct isListSpace by
  velvet_vcgen [isListSpace] with finish

prove_correct endsComment by
  velvet_vcgen [endsComment] with finish

prove_correct keyFrom by
  velvet_vcgen [keyFrom] with finish

/-- One step of the key reader, at a character the line has. -/
theorem keyFrom_step (line : String) (i : Nat) (inComment commentDone gap : Bool) (key : String) (h : i < line.length) :
    Pure.keyFrom line i inComment commentDone gap key =
      (if inComment then
        (if Pure.endsComment (JSString.slice line i (i + 1)) then Pure.keyFrom line (i + 1) false true true key
         else Pure.keyFrom line (i + 1) true commentDone gap key)
      else if JSString.slice line i (i + 1) = "#" ∧ ¬ commentDone then Pure.keyFrom line (i + 1) true commentDone gap key
      else if Pure.isListSpace (JSString.slice line i (i + 1)) then Pure.keyFrom line (i + 1) false commentDone true key
      else if gap ∧ key.length > 0 then Pure.keyFrom line (i + 1) false commentDone false (key ++ " " ++ JSString.slice line i (i + 1))
      else Pure.keyFrom line (i + 1) false commentDone false (key ++ JSString.slice line i (i + 1))) := by
  rw [Pure.keyFrom]
  simp [Nat.not_le.mpr h]

/-- Past the line's end, the key is the words read so far. -/
theorem keyFrom_end (line : String) (i : Nat) (inComment commentDone gap : Bool) (key : String) (h : line.length ≤ i) :
    Pure.keyFrom line i inComment commentDone gap key = key := by
  rw [Pure.keyFrom]
  simp [h]

prove_correct lineKey by
  velvet_vcgen [lineKey, endsComment, isListSpace] with (expose_names; try finish)
  all_goals first
    | rw [← invariant_2, keyFrom_end _ _ _ _ _ _ (by omega)]
    | (rw [← invariant_2, keyFrom_step _ _ _ _ _ _ h_loop]
       generalize JSString.slice line (↑i) (↑i + 1) = c at *
       cases inComment <;> cases commentDone <;> cases gap <;> by_cases h1 : c = "#" <;> simp_all <;> split_ifs <;> simp_all)

theorem push_size (ps : Array Piece) (x : Piece) : (ps.push x).size = ps.size + 1 := by
  simp

theorem push_get_lt (ps : Array Piece) (x : Piece) (p : Nat) (h : p < ps.size) : (ps.push x)[p]! = ps[p]! := by
  simp [getElem!_pos, h, Nat.lt_succ_of_lt h, Array.getElem_push_lt]

theorem push_get_last (ps : Array Piece) (x : Piece) : (ps.push x)[ps.size]! = x := by
  simp [getElem!_pos]

/-- A property of every piece holds after a push when it held before and holds of the new piece. -/
theorem all_push (ps : Array Piece) (x : Piece) (P : Piece → Prop)
    (h : ∀ p < ps.size, P ps[p]!) (hx : P x) : ∀ p < (ps.push x).size, P (ps.push x)[p]! := by
  intro p hp
  rw [push_size] at hp
  rcases Nat.lt_succ_iff_lt_or_eq.mp hp with hlt | heq
  · rw [push_get_lt _ _ _ hlt]; exact h p hlt
  · subst heq; rw [push_get_last]; exact hx

/-- A relation between every two pieces in order holds after a push when it held before and holds of each piece with the new one. -/
theorem pairs_push (ps : Array Piece) (x : Piece) (R : Piece → Piece → Prop)
    (h : ∀ a b, a < b → b < ps.size → R ps[a]! ps[b]!) (hx : ∀ a < ps.size, R ps[a]! x) :
    ∀ a b, a < b → b < (ps.push x).size → R (ps.push x)[a]! (ps.push x)[b]! := by
  intro a b hab hb
  rw [push_size] at hb
  rcases Nat.lt_succ_iff_lt_or_eq.mp hb with hlt | heq
  · rw [push_get_lt _ _ _ (by omega), push_get_lt _ _ _ hlt]; exact h a b hab hlt
  · subst heq; rw [push_get_lt _ _ _ hab, push_get_last]; exact hx a hab

/-- A piece the array held, it still holds after a push. -/
theorem exists_push (ps : Array Piece) (x : Piece) (Q : Piece → Prop)
    (h : ∃ p < ps.size, Q ps[p]!) : ∃ p < (ps.push x).size, Q (ps.push x)[p]! := by
  obtain ⟨p, hp, hq⟩ := h
  exact ⟨p, by rw [push_size]; omega, by rw [push_get_lt _ _ _ hp]; exact hq⟩

/-- The pushed piece is one the array holds. -/
theorem exists_last (ps : Array Piece) (x : Piece) (Q : Piece → Prop) (hx : Q x) :
    ∃ p < (ps.push x).size, Q (ps.push x)[p]! :=
  ⟨ps.size, by rw [push_size]; omega, by rw [push_get_last]; exact hx⟩

/-- With `seen` holding exactly the pieces' identities, an identity `seen` lacks is no piece's. -/
theorem not_seen (seen : Std.HashSet String) (ps : Array Piece) (x : String)
    (hs : ∀ y, seen.contains y = true ↔ ∃ p < ps.size, ps[p]!.identity = y) (hx : x ∉ seen) :
    ∀ p < ps.size, ¬ps[p]!.identity = x := by
  intro p hp heq
  exact hx (Std.HashSet.mem_iff_contains.mpr ((hs x).mpr ⟨p, hp, heq⟩))

/-- Adding a piece's identity to `seen` as the piece is pushed keeps `seen` holding exactly the pieces' identities. -/
theorem seen_push (seen : Std.HashSet String) (ps : Array Piece) (x : Piece)
    (hs : ∀ y, seen.contains y = true ↔ ∃ p < ps.size, ps[p]!.identity = y) :
    ∀ y, (seen.insert x.identity).contains y = true ↔ ∃ p < (ps.push x).size, (ps.push x)[p]!.identity = y := by
  intro y
  rw [Std.HashSet.contains_insert]
  simp only [Bool.or_eq_true, beq_iff_eq]
  constructor
  · rintro (h | h)
    · exact ⟨ps.size, by rw [push_size]; omega, by rw [push_get_last]; exact h⟩
    · exact exists_push ps x (fun q => q.identity = y) ((hs y).mp h)
  · rintro ⟨p, hp, hq⟩
    rw [push_size] at hp
    rcases Nat.lt_succ_iff_lt_or_eq.mp hp with hlt | heq
    · right
      rw [push_get_lt _ _ _ hlt] at hq
      exact (hs y).mpr ⟨p, hlt, hq⟩
    · left
      subst heq
      rw [push_get_last] at hq
      exact hq

/-- Item `m` reports piece `q`: it is no assumption, and it has the piece's identity and whether it is ignored code. -/
def Reports (it : ReportedItem) (q : Piece) : Prop :=
  ¬it.assumption = true ∧ it.id ++ " " ++ it.path = q.identity ∧ it.ignored = q.ignored

prove_correct piecesInOrder by
  velvet_vcgen [piecesInOrder] with expose_names
  all_goals (try (first | omega | (simp at *; done)))
  · -- Once the trusted pieces are in, none is ignored, so the order holds.
    intro a b _ hb ha
    exact absurd ha (invariant_2 a (by omega))
  · -- Every trusted item is in, as a trusted piece, once the first pass has read them all.
    intro m hm h1 h2
    obtain ⟨p, hp, hid⟩ := invariant_4 m (by omega) h1 h2
    exact ⟨p, hp, hid, invariant_2 p hp⟩
  · intro p hp
    obtain ⟨m, hm, rest⟩ := invariant_5 p hp
    exact ⟨m, by omega, Or.inl (invariant_2 p hp), rest⟩
  · intro a b hab hb _
    exact invariant_6 a b hab hb
  · -- Once the second pass has read every item, every item but an assumption is in.
    intro m hm h1
    exact invariant_12 m (by omega) h1
  · intro p hp
    obtain ⟨m, hm, _, h1, h2, h3, h4, _⟩ := invariant_13 p hp
    exact ⟨m, hm, h1, h2.symm, h4, h3.symm⟩
  · intro p hp
    obtain ⟨m, hm, _, rest⟩ := invariant_13 p hp
    exact ⟨m, hm, rest⟩
  -- The second pass pushes a piece of ignored code.
  · simp at if_cond
    refine pairs_push pieces _ (fun u v => u.ignored = true → v.ignored = true) invariant_9 ?_
    intro _ _ _
    rfl
  · simp at if_cond
    refine pairs_push pieces _ (fun u v => ¬u.identity = v.identity) invariant_10 ?_
    exact not_seen seen pieces a invariant_15 if_cond.2
  · intro m hm h1 h2
    obtain ⟨p, hp, hid, hig⟩ := invariant_11 m hm h1 h2
    exact exists_push pieces _ (fun q => q.identity = items[m]!.id ++ " " ++ items[m]!.path ∧ ¬q.ignored = true) ⟨p, hp, hid, hig⟩
  · intro m hm h1
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact exists_push pieces _ (fun q => q.identity = items[m]!.id ++ " " ++ items[m]!.path) (invariant_12 m hlt h1)
    · subst heq
      exact exists_last pieces _ (fun q => q.identity = items[m]!.id ++ " " ++ items[m]!.path) ensures_1
  · simp at if_cond
    have fresh := not_seen seen pieces a invariant_15 if_cond.2
    refine all_push pieces _ (fun q => ∃ m < items.size, (¬q.ignored = true ∨ m < j + 1) ∧ ¬items[m]!.assumption = true ∧
      items[m]!.id ++ " " ++ items[m]!.path = q.identity ∧ items[m]!.ignored = q.ignored ∧ q.key = items[m]!.id ++ " " ++ items[m]!.name ∧
      ∀ n < m, ¬(¬items[n]!.assumption = true ∧ items[n]!.id ++ " " ++ items[n]!.path = q.identity ∧ items[n]!.ignored = q.ignored)) ?_ ?_
    · intro p hp
      obtain ⟨m, hm, hor, rest⟩ := invariant_13 p hp
      exact ⟨m, hm, hor.imp_right (fun h => by omega), rest⟩
    · -- The new piece comes from item j, and no earlier item reports it: each one is in already.
      refine ⟨j, h_loop, Or.inr (by omega), by simp [if_cond.1.1], ensures_1.symm, by simp [if_cond.1.2], ensures_1_1, ?_⟩
      rintro n hn ⟨h1, h2, _⟩
      obtain ⟨p, hp, hid⟩ := invariant_12 n hn h1
      exact fresh p hp (hid.trans h2)
  · simp at if_cond
    have fresh := not_seen seen pieces a invariant_15 if_cond.2
    refine pairs_push pieces _ (fun u v => u.ignored = v.ignored → ∀ n < items.size, ¬items[n]!.assumption = true →
      items[n]!.id ++ " " ++ items[n]!.path = v.identity → items[n]!.ignored = v.ignored →
      ∃ m < n, ¬items[m]!.assumption = true ∧ items[m]!.id ++ " " ++ items[m]!.path = u.identity ∧ items[m]!.ignored = u.ignored) invariant_14 ?_
    -- Each item that reports the new piece comes at or after item j, and each earlier piece of ignored code has a report before j.
    intro k hk hig n hn h1 h2 _
    have hjn : j ≤ n := by
      by_contra hlt
      obtain ⟨p, hp, hid⟩ := invariant_12 n (by omega) h1
      exact fresh p hp (hid.trans h2)
    obtain ⟨m, _, hor, hm1, hm2, hm3, _⟩ := invariant_13 k hk
    have hkig : pieces[k]!.ignored = true := hig
    exact ⟨m, by rcases hor with h | h <;> [exact absurd hkig h; omega], hm1, hm2, hm3⟩
  · exact seen_push seen pieces { key := a_1, identity := a, ignored := true } invariant_15
  -- The second pass passes an item over.
  · intro m hm h1
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact invariant_12 m hlt h1
    · subst heq
      by_cases hig : items[m]!.ignored = true
      · have : seen.contains a = true := by
          simp at if_cond
          simp_all
        obtain ⟨k, hk, hid⟩ := (invariant_15 a).mp this
        exact ⟨k, hk, by rw [hid, ensures_1]⟩
      · obtain ⟨p, hp, hid, _⟩ := invariant_11 m h_loop h1 hig
        exact ⟨p, hp, hid⟩
  · intro p hp
    obtain ⟨m, hm, hor, rest⟩ := invariant_13 p hp
    exact ⟨m, hm, hor.imp_right (fun h => by omega), rest⟩
  -- The first pass pushes a trusted piece.
  · refine all_push pieces _ (fun q => ¬q.ignored = true) invariant_2 ?_
    simp
  · simp at if_cond
    refine pairs_push pieces _ (fun u v => ¬u.identity = v.identity) invariant_3 ?_
    exact not_seen seen pieces a invariant_7 if_cond.2
  · intro m hm h1 h2
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact exists_push pieces _ (fun q => q.identity = items[m]!.id ++ " " ++ items[m]!.path) (invariant_4 m hlt h1 h2)
    · subst heq
      exact exists_last pieces _ (fun q => q.identity = items[m]!.id ++ " " ++ items[m]!.path) ensures_1
  · simp at if_cond
    have fresh := not_seen seen pieces a invariant_7 if_cond.2
    refine all_push pieces _ (fun q => ∃ m < i + 1, ¬items[m]!.assumption = true ∧
      items[m]!.id ++ " " ++ items[m]!.path = q.identity ∧ items[m]!.ignored = q.ignored ∧ q.key = items[m]!.id ++ " " ++ items[m]!.name ∧
      ∀ n < m, ¬(¬items[n]!.assumption = true ∧ items[n]!.id ++ " " ++ items[n]!.path = q.identity ∧ items[n]!.ignored = q.ignored)) ?_ ?_
    · intro p hp
      obtain ⟨m, hm, rest⟩ := invariant_5 p hp
      exact ⟨m, by omega, rest⟩
    · -- The new piece comes from item i, and no earlier item reports it: each trusted one is in already.
      refine ⟨i, by omega, by simp [if_cond.1.1], ensures_1.symm, by simp [if_cond.1.2], ensures_1_1, ?_⟩
      rintro n hn ⟨h1, h2, h3⟩
      obtain ⟨p, hp, hid⟩ := invariant_4 n hn h1 (by simpa using h3)
      exact fresh p hp (hid.trans h2)
  · simp at if_cond
    have fresh := not_seen seen pieces a invariant_7 if_cond.2
    refine pairs_push pieces _ (fun u v => ∀ n < items.size, ¬items[n]!.assumption = true →
      items[n]!.id ++ " " ++ items[n]!.path = v.identity → items[n]!.ignored = v.ignored →
      ∃ m < n, ¬items[m]!.assumption = true ∧ items[m]!.id ++ " " ++ items[m]!.path = u.identity ∧ items[m]!.ignored = u.ignored) invariant_6 ?_
    -- Each item that reports the new piece comes at or after item i, and each earlier piece has a report before i.
    intro k hk n hn h1 h2 h3
    have hin : i ≤ n := by
      by_contra hlt
      obtain ⟨p, hp, hid⟩ := invariant_4 n (by omega) h1 (by simpa using h3)
      exact fresh p hp (hid.trans h2)
    obtain ⟨m, hm, hm1, hm2, hm3, _⟩ := invariant_5 k hk
    exact ⟨m, by omega, hm1, hm2, hm3⟩
  · exact seen_push seen pieces { key := a_1, identity := a, ignored := false } invariant_7
  -- The first pass passes an item over.
  · intro m hm h1 h2
    rcases Nat.lt_succ_iff_lt_or_eq.mp hm with hlt | heq
    · exact invariant_4 m hlt h1 h2
    · subst heq
      have : seen.contains a = true := by
        have ha : items[m]!.assumption = false := by simpa using h1
        have hi : items[m]!.ignored = false := by simpa using h2
        by_contra hc
        have hc' : seen.contains a = false := by simpa using hc
        exact if_cond (by simp [ha, hi, hc'])
      obtain ⟨k, hk, hid⟩ := (invariant_7 a).mp this
      exact ⟨k, hk, by rw [hid, ensures_1]⟩
  · intro p hp
    obtain ⟨m, hm, rest⟩ := invariant_5 p hp
    exact ⟨m, by omega, rest⟩

/-- What a method returns meets its contract: the postcondition of its proved triple holds of the value it returns. -/
theorem post_of_triple {α : Type} {v : α} {post : α → Prop} {epost : Prop}
    (h : Std.Internal.Do.Triple (some v : Option α) (True : Prop) post epost) : post v := by
  obtain ⟨h⟩ := h
  exact h trivial

prove_correct spotLinePlain by
  velvet_vcgen [spotLinePlain] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))
  all_goals decide

prove_correct spotLineSpacing by
  velvet_vcgen [spotLineSpacing] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))
  all_goals decide

prove_correct spotLineComment by
  velvet_vcgen [spotLineComment] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))
  all_goals decide

prove_correct spotLineCarriageReturn by
  velvet_vcgen [spotLineCarriageReturn] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))
  all_goals decide

prove_correct spotLineOnlyComment by
  velvet_vcgen [spotLineOnlyComment] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))

prove_correct spotLineBlank by
  velvet_vcgen [spotLineBlank] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))

prove_correct spotCommentEndsAtCarriageReturn by
  velvet_vcgen [spotCommentEndsAtCarriageReturn] with expose_names
  all_goals
    subst_vars
    -- Read the given line's key a character at a time, deciding each test the reader makes.
    repeat (first
      | rw [keyFrom_end _ _ _ _ _ _ (by decide)]
      | (rw [keyFrom_step _ _ _ _ _ _ (by decide)]
         repeat (first
           | rw [ite_eq_left_of_eq_true _ _ (eq_true (by decide))]
           | rw [ite_eq_right_of_eq_false _ _ (eq_false (by decide))])))
  all_goals decide

prove_correct spotExternalBody by
  velvet_vcgen [spotExternalBody] with expose_names
  -- Each rule this spot calls is read only through its proved contract: the call is generalized to a fresh value, and
  -- the contract is the one fact about it the proof keeps.
  simp only [Pure.spotExternalBody]
  have c0 := post_of_triple (attributeItem.spec "is_external_body" "true" false)
  have c1 := post_of_triple (isBenignAttribute.spec "is_external_body")
  have c2 := post_of_triple (isStructuralAttribute.spec "is_external_body")
  have c3 := post_of_triple (trustFlagId.spec "is_external_body")
  generalize Pure.attributeItem "is_external_body" "true" false = v0 at *
  generalize Pure.isBenignAttribute "is_external_body" = v1 at *
  generalize Pure.isStructuralAttribute "is_external_body" = v2 at *
  generalize Pure.trustFlagId "is_external_body" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotAssumeTermination by
  velvet_vcgen [spotAssumeTermination] with expose_names
  simp only [Pure.spotAssumeTermination]
  have c0 := post_of_triple (attributeItem.spec "exec_assume_termination" "true" false)
  have c1 := post_of_triple (isBenignAttribute.spec "exec_assume_termination")
  have c2 := post_of_triple (isStructuralAttribute.spec "exec_assume_termination")
  have c3 := post_of_triple (trustFlagId.spec "exec_assume_termination")
  generalize Pure.attributeItem "exec_assume_termination" "true" false = v0 at *
  generalize Pure.isBenignAttribute "exec_assume_termination" = v1 at *
  generalize Pure.isStructuralAttribute "exec_assume_termination" = v2 at *
  generalize Pure.trustFlagId "exec_assume_termination" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotBodylessSpec by
  velvet_vcgen [spotBodylessSpec] with expose_names
  simp only [Pure.spotBodylessSpec]
  have c0 := post_of_triple (attributeItem.spec "is_external_body" "true" (Pure.bodylessSpec "Spec" "(ItemKind Function)"))
  have c1 := post_of_triple (isBenignAttribute.spec "is_external_body")
  have c2 := post_of_triple (isStructuralAttribute.spec "is_external_body")
  have c3 := post_of_triple (trustFlagId.spec "is_external_body")
  have c4 := post_of_triple (bodylessSpec.spec "Spec" "(ItemKind Function)")
  have c5 := post_of_triple (isWordChar.spec (JSString.slice "(ItemKind Function)" 18 19))
  generalize Pure.attributeItem "is_external_body" "true" (Pure.bodylessSpec "Spec" "(ItemKind Function)") = v0 at *
  generalize Pure.isBenignAttribute "is_external_body" = v1 at *
  generalize Pure.isStructuralAttribute "is_external_body" = v2 at *
  generalize Pure.trustFlagId "is_external_body" = v3 at *
  generalize Pure.bodylessSpec "Spec" "(ItemKind Function)" = v4 at *
  generalize Pure.isWordChar (JSString.slice "(ItemKind Function)" 18 19) = v5 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotUnknownFlag by
  velvet_vcgen [spotUnknownFlag] with expose_names
  simp only [Pure.spotUnknownFlag]
  have c0 := post_of_triple (attributeItem.spec "is_new_kind_of_trust" "true" false)
  have c1 := post_of_triple (isBenignAttribute.spec "is_new_kind_of_trust")
  have c2 := post_of_triple (isStructuralAttribute.spec "is_new_kind_of_trust")
  have c3 := post_of_triple (trustFlagId.spec "is_new_kind_of_trust")
  generalize Pure.attributeItem "is_new_kind_of_trust" "true" false = v0 at *
  generalize Pure.isBenignAttribute "is_new_kind_of_trust" = v1 at *
  generalize Pure.isStructuralAttribute "is_new_kind_of_trust" = v2 at *
  generalize Pure.trustFlagId "is_new_kind_of_trust" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotUnknownValue by
  velvet_vcgen [spotUnknownValue] with expose_names
  simp only [Pure.spotUnknownValue]
  have c0 := post_of_triple (attributeItem.spec "new_field" "Some(3)" false)
  have c1 := post_of_triple (isBenignAttribute.spec "new_field")
  have c2 := post_of_triple (isStructuralAttribute.spec "new_field")
  have c3 := post_of_triple (trustFlagId.spec "new_field")
  generalize Pure.attributeItem "new_field" "Some(3)" false = v0 at *
  generalize Pure.isBenignAttribute "new_field" = v1 at *
  generalize Pure.isStructuralAttribute "new_field" = v2 at *
  generalize Pure.trustFlagId "new_field" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotStructuralTrue by
  velvet_vcgen [spotStructuralTrue] with expose_names
  simp only [Pure.spotStructuralTrue]
  have c0 := post_of_triple (attributeItem.spec "rlimit" "true" false)
  have c1 := post_of_triple (isBenignAttribute.spec "rlimit")
  have c2 := post_of_triple (isStructuralAttribute.spec "rlimit")
  have c3 := post_of_triple (trustFlagId.spec "rlimit")
  generalize Pure.attributeItem "rlimit" "true" false = v0 at *
  generalize Pure.isBenignAttribute "rlimit" = v1 at *
  generalize Pure.isStructuralAttribute "rlimit" = v2 at *
  generalize Pure.trustFlagId "rlimit" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotBenignTrue by
  velvet_vcgen [spotBenignTrue] with expose_names
  simp only [Pure.spotBenignTrue]
  have c0 := post_of_triple (attributeItem.spec "bit_vector" "true" false)
  have c1 := post_of_triple (isBenignAttribute.spec "bit_vector")
  have c2 := post_of_triple (isStructuralAttribute.spec "bit_vector")
  have c3 := post_of_triple (trustFlagId.spec "bit_vector")
  generalize Pure.attributeItem "bit_vector" "true" false = v0 at *
  generalize Pure.isBenignAttribute "bit_vector" = v1 at *
  generalize Pure.isStructuralAttribute "bit_vector" = v2 at *
  generalize Pure.trustFlagId "bit_vector" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotFlagFalse by
  velvet_vcgen [spotFlagFalse] with expose_names
  simp only [Pure.spotFlagFalse]
  have c0 := post_of_triple (attributeItem.spec "is_new_kind_of_trust" "false" false)
  have c1 := post_of_triple (isBenignAttribute.spec "is_new_kind_of_trust")
  have c2 := post_of_triple (isStructuralAttribute.spec "is_new_kind_of_trust")
  have c3 := post_of_triple (trustFlagId.spec "is_new_kind_of_trust")
  generalize Pure.attributeItem "is_new_kind_of_trust" "false" false = v0 at *
  generalize Pure.isBenignAttribute "is_new_kind_of_trust" = v1 at *
  generalize Pure.isStructuralAttribute "is_new_kind_of_trust" = v2 at *
  generalize Pure.trustFlagId "is_new_kind_of_trust" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotStructuralValue by
  velvet_vcgen [spotStructuralValue] with expose_names
  simp only [Pure.spotStructuralValue]
  have c0 := post_of_triple (attributeItem.spec "rlimit" "Some(10)" false)
  have c1 := post_of_triple (isBenignAttribute.spec "rlimit")
  have c2 := post_of_triple (isStructuralAttribute.spec "rlimit")
  have c3 := post_of_triple (trustFlagId.spec "rlimit")
  generalize Pure.attributeItem "rlimit" "Some(10)" false = v0 at *
  generalize Pure.isBenignAttribute "rlimit" = v1 at *
  generalize Pure.isStructuralAttribute "rlimit" = v2 at *
  generalize Pure.trustFlagId "rlimit" = v3 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotKindWholeWord by
  velvet_vcgen [spotKindWholeWord] with expose_names
  simp only [Pure.spotKindWholeWord]
  have c0 := post_of_triple (bodylessSpec.spec "Spec" "(ItemKind FunctionLike)")
  have c1 := post_of_triple (isWordChar.spec (JSString.slice "(ItemKind FunctionLike)" 18 19))
  generalize Pure.bodylessSpec "Spec" "(ItemKind FunctionLike)" = v0 at *
  generalize Pure.isWordChar (JSString.slice "(ItemKind FunctionLike)" 18 19) = v1 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotVstdFunction by
  velvet_vcgen [spotVstdFunction] with expose_names
  simp only [Pure.spotVstdFunction]
  have c0 := post_of_triple (functionAudited.spec "vstd::seq" "app" true)
  have c1 := post_of_triple (crateOf.spec "vstd::seq")
  generalize Pure.functionAudited "vstd::seq" "app" true = v0 at *
  generalize Pure.crateOf "vstd::seq" = v1 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOtherCrateFunction by
  velvet_vcgen [spotOtherCrateFunction] with expose_names
  simp only [Pure.spotOtherCrateFunction]
  have c0 := post_of_triple (functionAudited.spec "dep::io" "app" true)
  have c1 := post_of_triple (crateOf.spec "dep::io")
  generalize Pure.functionAudited "dep::io" "app" true = v0 at *
  generalize Pure.crateOf "dep::io" = v1 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOwnFunction by
  velvet_vcgen [spotOwnFunction] with expose_names
  simp only [Pure.spotOwnFunction]
  have c0 := post_of_triple (functionAudited.spec "app::io" "app" true)
  have c1 := post_of_triple (crateOf.spec "app::io")
  generalize Pure.functionAudited "app::io" "app" true = v0 at *
  generalize Pure.crateOf "app::io" = v1 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotUnnamedCrate by
  velvet_vcgen [spotUnnamedCrate] with expose_names
  simp only [Pure.spotUnnamedCrate]
  have c0 := post_of_triple (functionAudited.spec "dep::io" "" false)
  have c1 := post_of_triple (crateOf.spec "dep::io")
  generalize Pure.functionAudited "dep::io" "" false = v0 at *
  generalize Pure.crateOf "dep::io" = v1 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotStdType by
  velvet_vcgen [spotStdType] with expose_names
  simp only [Pure.spotStdType]
  have c0 := post_of_triple (datatypeAudited.spec "std::net" "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "std::net"))
  have c2 := post_of_triple (crateOf.spec "std::net")
  generalize Pure.datatypeAudited "std::net" "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "std::net") = v1 at *
  generalize Pure.crateOf "std::net" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOwnType by
  velvet_vcgen [spotOwnType] with expose_names
  simp only [Pure.spotOwnType]
  have c0 := post_of_triple (datatypeAudited.spec "app::net" "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "app::net"))
  have c2 := post_of_triple (crateOf.spec "app::net")
  generalize Pure.datatypeAudited "app::net" "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "app::net") = v1 at *
  generalize Pure.crateOf "app::net" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOtherCrateType by
  velvet_vcgen [spotOtherCrateType] with expose_names
  simp only [Pure.spotOtherCrateType]
  have c0 := post_of_triple (datatypeAudited.spec "dep::net" "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "dep::net"))
  have c2 := post_of_triple (crateOf.spec "dep::net")
  generalize Pure.datatypeAudited "dep::net" "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "dep::net") = v1 at *
  generalize Pure.crateOf "dep::net" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotUnnamedCrateType by
  velvet_vcgen [spotUnnamedCrateType] with expose_names
  simp only [Pure.spotUnnamedCrateType]
  have c0 := post_of_triple (datatypeAudited.spec "dep::net" "" false)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "dep::net"))
  have c2 := post_of_triple (crateOf.spec "dep::net")
  generalize Pure.datatypeAudited "dep::net" "" false = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "dep::net") = v1 at *
  generalize Pure.crateOf "dep::net" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotDeclaredExternal by
  velvet_vcgen [spotDeclaredExternal] with expose_names
  simp only [Pure.spotDeclaredExternal]
  have c0 := post_of_triple (externalAudited.spec "app::io::read" true "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "app::io::read"))
  have c2 := post_of_triple (crateOf.spec "app::io::read")
  generalize Pure.externalAudited "app::io::read" true "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "app::io::read") = v1 at *
  generalize Pure.crateOf "app::io::read" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOwnExternal by
  velvet_vcgen [spotOwnExternal] with expose_names
  simp only [Pure.spotOwnExternal]
  have c0 := post_of_triple (externalAudited.spec "app::io::read" false "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "app::io::read"))
  have c2 := post_of_triple (crateOf.spec "app::io::read")
  generalize Pure.externalAudited "app::io::read" false "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "app::io::read") = v1 at *
  generalize Pure.crateOf "app::io::read" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotToolchainExternal by
  velvet_vcgen [spotToolchainExternal] with expose_names
  simp only [Pure.spotToolchainExternal]
  have c0 := post_of_triple (externalAudited.spec "core::mem" false "" false)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "core::mem"))
  have c2 := post_of_triple (crateOf.spec "core::mem")
  generalize Pure.externalAudited "core::mem" false "" false = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "core::mem") = v1 at *
  generalize Pure.crateOf "core::mem" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotOtherCrateExternal by
  velvet_vcgen [spotOtherCrateExternal] with expose_names
  simp only [Pure.spotOtherCrateExternal]
  have c0 := post_of_triple (externalAudited.spec "dep::io::read" false "app" true)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "dep::io::read"))
  have c2 := post_of_triple (crateOf.spec "dep::io::read")
  generalize Pure.externalAudited "dep::io::read" false "app" true = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "dep::io::read") = v1 at *
  generalize Pure.crateOf "dep::io::read" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotUnnamedCrateExternal by
  velvet_vcgen [spotUnnamedCrateExternal] with expose_names
  simp only [Pure.spotUnnamedCrateExternal]
  have c0 := post_of_triple (externalAudited.spec "dep::io::read" false "" false)
  have c1 := post_of_triple (isToolchainCrate.spec (Pure.crateOf "dep::io::read"))
  have c2 := post_of_triple (crateOf.spec "dep::io::read")
  generalize Pure.externalAudited "dep::io::read" false "" false = v0 at *
  generalize Pure.isToolchainCrate (Pure.crateOf "dep::io::read") = v1 at *
  generalize Pure.crateOf "dep::io::read" = v2 at *
  simp only [Named.mk_eq] at *
  simp_all (config := { decide := true })

prove_correct spotTrustedFirst by
  velvet_vcgen [spotTrustedFirst] with expose_names
  all_goals
    -- Each piece is the ignored helper's or the trusted reader's, as the item it comes from says.
    have from5 : ∀ p < a.size, (a[p]!.identity = "external app::io::helper" ∧ a[p]!.ignored = true) ∨
        (a[p]!.identity = "external_body app::io::read_input" ∧ a[p]!.key = "external_body app::io::read_input" ∧
          a[p]!.ignored = false) := by
      intro p hp
      obtain ⟨m, hm, _, hid, hkey, hig⟩ := ensures_5 p hp
      rcases m with _ | _ | m
      · left; simp at hid hig; exact ⟨hid, hig⟩
      · right; simp at hid hkey hig; exact ⟨hid, hkey, hig⟩
      · simp at hm
    obtain ⟨p0, hp0, h0⟩ := ensures_3 0 (by simp) (by simp)
    obtain ⟨p1, hp1, h1, h1ig⟩ := ensures_4 1 (by simp) (by simp) (by simp)
    simp at h0 h1
    have hne : p0 ≠ p1 := by
      rintro rfl
      rw [h0] at h1
      exact absurd h1 (by decide)
    -- Two identities, each once: two pieces.
    have hsize : a.size = 2 := by
      by_contra hs
      have h3 : 2 < a.size := by omega
      rcases from5 0 (by omega) with ⟨i0, _⟩ | ⟨i0, _⟩ <;> rcases from5 1 (by omega) with ⟨i1, _⟩ | ⟨i1, _⟩ <;>
        rcases from5 2 h3 with ⟨i2, _⟩ | ⟨i2, _⟩ <;>
        first
          | exact ensures_2 0 1 (by omega) (by omega) (i0.trans i1.symm)
          | exact ensures_2 0 2 (by omega) (by omega) (i0.trans i2.symm)
          | exact ensures_2 1 2 (by omega) (by omega) (i1.trans i2.symm)
    -- The trusted piece comes first, since nothing ignored comes before it.
    have hp1z : p1 = 0 := by
      by_contra hz
      have e1 : p1 = 1 := by omega
      have e0 : p0 = 0 := by omega
      subst e1 e0
      rcases from5 0 (by omega) with ⟨_, ig0⟩ | ⟨i0, _⟩
      · exact h1ig (ensures_1 0 1 (by omega) (by omega) ig0)
      · rw [h0] at i0
        exact absurd i0 (by decide)
    have hp0o : p0 = 1 := by omega
    subst hp1z hp0o
    first
      | exact hsize
      | exact h1ig
      | (rcases from5 0 (by omega) with ⟨i0, _⟩ | ⟨_, k0, _⟩
         · rw [h1] at i0
           exact absurd i0 (by decide)
         · exact k0)
      | (rcases from5 1 (by omega) with ⟨_, ig1⟩ | ⟨i1, _⟩
         · exact ig1
         · rw [h0] at i1
           exact absurd i1 (by decide))

prove_correct spotAssumptionNoPiece by
  velvet_vcgen [spotAssumptionNoPiece] with expose_names
  all_goals
    -- Every piece comes from an item that isn't an assumption, and the one item is.
    by_contra hs
    obtain ⟨m, hm, ha, _⟩ := ensures_5 0 (by omega)
    rcases m with _ | m
    · simp at ha
    · simp at hm

prove_correct spotOnePiecePerIdentity by
  velvet_vcgen [spotOnePiecePerIdentity] with expose_names
  all_goals
    -- Both items have one identity, which is in, and in once.
    have from5 : ∀ p < a.size, a[p]!.identity = "external_body app::io::read_input" := by
      intro p hp
      obtain ⟨m, hm, _, hid, _⟩ := ensures_5 p hp
      rcases m with _ | _ | m
      · simpa using hid
      · simpa using hid
      · simp at hm
    obtain ⟨p0, hp0, _⟩ := ensures_3 0 (by simp) (by simp)
    by_contra hs
    exact ensures_2 0 1 (by omega) (by omega) ((from5 0 (by omega)).trans (from5 1 (by omega)).symm)

prove_correct spotAccountOrder by
  velvet_vcgen [spotAccountOrder] with expose_names
  all_goals
    -- Each piece is one of the two items', and trusted, as the item it comes from says.
    have from5 : ∀ p < a.size, (a[p]!.identity = "external_body app::m%0::read" ∨ a[p]!.identity = "external_body app::m%1::read") ∧
        a[p]!.ignored = false := by
      intro p hp
      obtain ⟨m, hm, _, hid, _, hig⟩ := ensures_5 p hp
      rcases m with _ | _ | m
      · simp at hid hig; exact ⟨Or.inl hid, hig⟩
      · simp at hid hig; exact ⟨Or.inr hid, hig⟩
      · simp at hm
    obtain ⟨p0, hp0, h0⟩ := ensures_3 0 (by simp) (by simp)
    obtain ⟨p1, hp1, h1⟩ := ensures_3 1 (by simp) (by simp)
    simp at h0 h1
    have hne : p0 ≠ p1 := by
      rintro rfl
      rw [h0] at h1
      exact absurd h1 (by decide)
    -- Two identities, each once: two pieces.
    have hsize : a.size = 2 := by
      by_contra hs
      have h3 : 2 < a.size := by omega
      rcases (from5 0 (by omega)).1 with i0 | i0 <;> rcases (from5 1 (by omega)).1 with i1 | i1 <;>
        rcases (from5 2 h3).1 with i2 | i2 <;>
        first
          | exact ensures_2 0 1 (by omega) (by omega) (i0.trans i1.symm)
          | exact ensures_2 0 2 (by omega) (by omega) (i0.trans i2.symm)
          | exact ensures_2 1 2 (by omega) (by omega) (i1.trans i2.symm)
    -- The first item's piece comes first: the item that reports the second piece needs a report of the first before it.
    have hp0z : p0 = 0 := by
      by_contra hz
      have e0 : p0 = 1 := by omega
      have e1 : p1 = 0 := by omega
      subst e0 e1
      have ig0 := (from5 0 (by omega)).2
      have ig1 := (from5 1 (by omega)).2
      obtain ⟨m, hm, _⟩ := ensures_6 0 1 (by omega) (by omega) (ig0.trans ig1.symm) 0 (by simp) (by simp) (by simp [h0]) (by simp [ig1])
      omega
    have hp1o : p1 = 1 := by omega
    subst hp0z hp1o
    first
      | exact hsize
      | exact h0
      | exact h1

prove_correct spotFirstReportKeys by
  velvet_vcgen [spotFirstReportKeys] with expose_names
  all_goals
    -- Both items report one identity, which is in, and in once.
    have from5 : ∀ p < a.size, a[p]!.identity = "external_body app::f" := by
      intro p hp
      obtain ⟨m, hm, _, hid, _⟩ := ensures_5 p hp
      rcases m with _ | _ | m
      · simpa using hid
      · simpa using hid
      · simp at hm
    obtain ⟨p0, hp0, _⟩ := ensures_3 0 (by simp) (by simp)
    have hsize : a.size = 1 := by
      by_contra hs
      exact ensures_2 0 1 (by omega) (by omega) ((from5 0 (by omega)).trans (from5 1 (by omega)).symm)
    -- The piece is keyed by a report no earlier item makes: the first.
    obtain ⟨m, hm, _, h2, h3, hkey, hfirst⟩ := ensures_7 0 (by omega)
    rcases m with _ | _ | m
    · first
        | exact hsize
        | simpa using hkey
    · exfalso
      exact hfirst 0 (by omega) ⟨by simp, by simpa using h2, by simpa using h3⟩
    · simp at hm
