import «vir-rules.def»
import «vir-rules.spec»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

prove_correct isVirBlank by
  velvet_vcgen [isVirBlank] with (expose_names; try finish)

prove_correct endsAtom by
  velvet_vcgen [endsAtom] with (expose_names; try finish)

prove_correct isControl by
  velvet_vcgen [isControl] with (expose_names; try finish)

prove_correct isPrintable by
  velvet_vcgen [isPrintable] with (expose_names; try finish)

prove_correct virStop by
  velvet_vcgen [virStop] with (expose_names; try finish)
  all_goals simp [Pure.virStop]

prove_correct atomEnd by
  velvet_vcgen [atomEnd] with (expose_names; try finish)

prove_correct firstControl by
  velvet_vcgen [firstControl] with (expose_names; try finish)

prove_correct isDecimalDigit by
  velvet_vcgen [isDecimalDigit] with (expose_names; try finish)

prove_correct digitRunEnd by
  velvet_vcgen [digitRunEnd] with (expose_names; try finish)

prove_correct digitRun by
  velvet_vcgen [digitRun] with (expose_names; try finish)
  · simp [ensures_1]
    by_cases hm : more = true
    · have := invariant_2 hm
      rw [this]; unfold Pure.digitRunEnd
      have : «at» ≥ text.length := by simp_all
      simp [this]
    · exact (invariant_3 hm).symm
  · intro _
    have hm : more = true := by simp_all
    have hl : «at» < text.length := by simp_all
    rw [invariant_2 hm]; conv => lhs; unfold Pure.digitRunEnd
    simp_all
  · intro _
    rw [invariant_2 (by simp_all)]; unfold Pure.digitRunEnd
    simp_all

prove_correct stringStop by
  velvet_vcgen [stringStop] with (expose_names; try finish)

prove_correct scanVirString by
  velvet_vcgen [scanVirString] with (expose_names; try finish)
  all_goals try (
    have hs : stop = false := by simp_all
    have hl : «at» < text.length := by simp_all
    intros
    first
      | (refine ⟨?_, hl⟩
         rw [invariant_3 (by simp [hs])]
         unfold Pure.stringStop
         simp only [show ¬ «at» ≥ text.length by omega, ite_false]
         simp_all)
      | (rw [invariant_3 (by simp [hs])]
         conv_lhs => unfold Pure.stringStop
         simp only [show ¬ «at» ≥ text.length by omega, ite_false]
         simp_all))
  all_goals
    by_cases hs : stop = true
    · exact (invariant_4 hs).1.symm
    · have hat : «at» = text.length := by simp_all
      rw [invariant_3 hs]; subst hat; unfold Pure.stringStop; simp

prove_correct hexDigit by
  velvet_vcgen [hexDigit] with (expose_names; try finish)
  all_goals
    unfold Pure.hexDigit
    by_cases hc : c.length = 1
    · have hne : c.toList ≠ [] := by
        intro h
        have h1 : c.toList.length = 1 := by rw [String.length_toList]; exact hc
        rw [h] at h1
        simp at h1
      have hl := fun h => JSString.indexOf_lt_length "0123456789abcdef" c h hne
      have hu := fun h => JSString.indexOf_lt_length "0123456789ABCDEF" c h hne
      have l16 : "0123456789abcdef".length = 16 := by decide
      have u16 : "0123456789ABCDEF".length = 16 := by decide
      have sl := fun h => VirRules.slice_at_indexOf_one "0123456789abcdef" c hc h
      have su := fun h => VirRules.slice_at_indexOf_one "0123456789ABCDEF" c hc h
      split_ifs <;> (simp_all; try omega)
      all_goals
        intro hlt
        by_cases h1 : 0 ≤ JSString.indexOf "0123456789abcdef" c
        · simp only [h1, ite_true]; exact Or.inl (sl h1)
        · by_cases h2 : 0 ≤ JSString.indexOf "0123456789ABCDEF" c
          · simp only [h1, h2, ite_true, ite_false]; exact Or.inr (su h2)
          · simp [h1, h2] at hlt
    · simp [hc]

prove_correct startsWithText by
  velvet_vcgen [startsWithText] with (expose_names; try finish)

prove_correct segmentRead by
  velvet_vcgen [segmentRead] with (expose_names; try finish)
  all_goals simp [Pure.segmentRead]

prove_correct markOf by
  velvet_vcgen [markOf] with (expose_names; try finish)

prove_correct isNumberedMark by
  velvet_vcgen [isNumberedMark] with (expose_names; try finish)

prove_correct segmentsFrom by
  velvet_vcgen [segmentsFrom] with (expose_names; try finish)

prove_correct joinSegments by
  velvet_vcgen [joinSegments] with (expose_names; try finish)

prove_correct splitSegments by
  velvet_vcgen [splitSegments] with (expose_names; try finish)
  all_goals rw [← invariant_2]
  · conv_rhs => unfold Pure.segmentsFrom
    simp [show «at» ≥ rest.length by omega]
  all_goals conv_rhs => unfold Pure.segmentsFrom
  all_goals simp [show ¬ «at» ≥ rest.length by omega, if_cond]

prove_correct hexRunEnd by
  velvet_vcgen [hexRunEnd] with (expose_names; try finish)

prove_correct hexValue by
  velvet_vcgen [hexValue] with (expose_names; try finish)

prove_correct escapesFrom by
  velvet_vcgen [escapesFrom] with (expose_names; try finish)

set_option maxHeartbeats 2000000 in
prove_correct readVirEscapes by
  velvet_vcgen [readVirEscapes] with (expose_names; try finish)
  all_goals try (intro hn; exfalso; clear invariant_5 invariant_6; apply VirRules.no_backslash raw hn «at» <;> simp_all; done)
  all_goals try (exact VirRules.add_two_le raw "\\" «at» ‹_› (by simp))
  all_goals try (exact VirRules.add_two_le raw "n" «at» ‹_› (by simp))
  all_goals try (exact VirRules.add_three_le raw "{" «at» (by clear invariant_5 invariant_6; simp_all) (by decide))
  all_goals try (intro hn
                 obtain ⟨h1, h2, h3⟩ := invariant_4 hn
                 refine ⟨h1, h2, ?_⟩
                 rw [h3]; push_cast; exact VirRules.slice_append_one raw «at»)
  all_goals try (exact (VirRules.hexValue_self raw _).symm)
  -- The reading starts with no piece.
  · intro _; exact ⟨rfl, rfl, (VirRules.slice_self raw 0).symm⟩
  -- A refused string has no pieces, as escapesFrom says.
  · obtain ⟨h1, h2, h3⟩ := invariant_6 (by simpa using if_cond)
    exact VirRules.escapes_refused _ h1 h2 h3
  -- A string with no backslash reads back as its text.
  · intro hn
    obtain ⟨h1, h2, h3⟩ := invariant_4 hn
    have hat : «at» = raw.length := by simp [h1] at h_done_with; omega
    have ht : texts = #[] := Array.eq_empty_of_size_eq_zero (by omega)
    subst ht
    refine ⟨rfl, rfl, ?_, h2⟩
    simp [h3, hat, VirRules.slice_whole]
  -- Read to the end: escapesFrom ends there too.
  · have hok : ok = true := by simpa using if_cond
    have hat : «at» ≥ raw.length := by simp [hok] at h_done_with; omega
    rw [← invariant_5 hok, VirRules.escapesFrom_end raw «at» current texts codes hat]
  -- A character that isn't a backslash.
  · intro hok
    have hl : «at» < raw.length := by simp at h_loop; omega
    rw [← invariant_5 hok, VirRules.escapesFrom_char raw «at» current texts codes hl if_cond]
  -- \\ is a backslash.
  · intro hok
    have hl : «at» < raw.length := by simp at h_loop; omega
    rw [← invariant_5 hok, VirRules.escapesFrom_pair raw «at» current texts codes hl (by simpa using if_cond), ite_eq_left_of_eq_true _ _ (eq_true if_cond_1)]
  -- \n is a newline.
  · intro hok
    have hl : «at» < raw.length := by simp at h_loop; omega
    rw [← invariant_5 hok, VirRules.escapesFrom_pair raw «at» current texts codes hl (by simpa using if_cond), ite_eq_right_of_eq_false _ _ (eq_false if_cond_1), ite_eq_left_of_eq_true _ _ (eq_true if_cond_2)]
  all_goals try (simp only [Bool.or_eq_true, Bool.and_eq_true, decide_eq_true_eq, not_or, not_and, not_not] at if_cond_4 if_cond_3)
  -- A \u{…} refused: escapesFrom refuses it too.
  · intro _
    have hl0 : ok = true ∧ «at» < raw.length := by simpa using h_loop
    have hclose : Pure.hexRunEnd raw («at» + 3) = close := by
      by_cases hm : more = true
      · rw [invariant_11 hm]
        have : close = raw.length := by simp [hm] at h_done_with; omega
        rw [this]; exact VirRules.hexRunEnd_end raw
      · exact invariant_12 hm
    have he : Pure.escapesFrom raw «at» current texts codes = { ok := false, texts := #[], codes := #[] } := by
      rw [VirRules.escapesFrom_pair raw «at» current texts codes hl0.2 (by simpa using if_cond), ite_eq_right_of_eq_false _ _ (eq_false if_cond_1),
        ite_eq_right_of_eq_false _ _ (eq_false if_cond_2), ite_eq_left_of_eq_true _ _ (eq_true if_cond_3), hclose, ← invariant_10, ite_eq_right_of_eq_false _ _ (eq_false ?_)]
      rintro ⟨g1, g2, g3, g4⟩
      rcases if_cond_4 with ((h | h) | h) | h
      · omega
      · exact h g2
      · omega
      · exact g4 h
    rw [← invariant_5 hl0.1, he]
    simp
  -- A \u{…} read ends at its brace, which lies in the text.
  · have := VirRules.lt_of_slice_one raw "}" close if_cond_4.1.1.2 (by decide); omega
  -- A \u{…} read: escapesFrom reads the same code and goes on after its brace.
  · intro hok
    have hl0 : «at» < raw.length := by simp at h_loop; omega
    have hclose : Pure.hexRunEnd raw («at» + 3) = close := by
      by_cases hm : more = true
      · rw [invariant_11 hm]
        have : close = raw.length := by simp [hm] at h_done_with; omega
        rw [this]; exact VirRules.hexRunEnd_end raw
      · exact invariant_12 hm
    have g1 : close > «at» + 3 := by have := if_cond_4.1.1.1; omega
    have g3 : code ≤ 1114111 := by have := if_cond_4.1.2; omega
    rw [← invariant_5 hok, VirRules.escapesFrom_pair raw «at» current texts codes hl0 (by simpa using if_cond), ite_eq_right_of_eq_false _ _ (eq_false if_cond_1),
      ite_eq_right_of_eq_false _ _ (eq_false if_cond_2), ite_eq_left_of_eq_true _ _ (eq_true if_cond_3), hclose, ← invariant_10,
      ite_eq_left_of_eq_true _ _ (eq_true ⟨g1, if_cond_4.1.1.2, g3, fun h => if_cond_4.2 h.1 h.2⟩)]
  -- The digits end at a character that isn't one.
  · intro _
    have hm : more = true ∧ close < raw.length := by simpa using h_loop_1
    rw [invariant_11 hm.1, VirRules.hexRunEnd_stop raw close (by rw [← ensures_1]; exact if_cond_4)]
  -- One more digit read.
  · rw [VirRules.hexValue_succ raw («at» + 3) close invariant_7, ← invariant_10, ite_eq_right_of_eq_false _ _ (eq_false (by omega)), ensures_1]
  · intro hm
    have hl : close < raw.length := by simp at h_loop_1; omega
    rw [invariant_11 hm, VirRules.hexRunEnd_step raw close hl (by rw [← ensures_1]; exact if_cond_4)]
  -- A digit read past U+10FFFF leaves the value where it was.
  · rw [VirRules.hexValue_succ raw («at» + 3) close invariant_7, ← invariant_10, ite_eq_left_of_eq_true _ _ (eq_true (by omega))]
  · intro hm
    have hl : close < raw.length := by simp at h_loop_1; omega
    rw [invariant_11 hm, VirRules.hexRunEnd_step raw close hl (by rw [← ensures_1]; exact if_cond_4)]
  -- Any other escape: escapesFrom refuses it too.
  · intro _
    have hl0 : ok = true ∧ «at» < raw.length := by simpa using h_loop
    rw [← invariant_5 hl0.1, VirRules.escapesFrom_pair raw «at» current texts codes hl0.2 (by simpa using if_cond), ite_eq_right_of_eq_false _ _ (eq_false if_cond_1),
      ite_eq_right_of_eq_false _ _ (eq_false if_cond_2), ite_eq_right_of_eq_false _ _ (eq_false (by simpa using if_cond_3))]
    simp

prove_correct virStep by
  velvet_vcgen [virStep] with (expose_names; try finish)
  all_goals simp [Pure.virStep]

set_option maxHeartbeats 1000000 in
prove_correct readToken by
  velvet_vcgen [readToken] with (expose_names; try finish)
  all_goals
    have hb := VirRules.stringStop_bounds text _ («at» + 1) false rfl (by omega)
    have hst := VirRules.stringStop_stops text _ («at» + 1) false rfl
    rw [← ensures_1_1] at hb hst
  · intro _
    have hp : a_1.printable = false := by simpa using if_cond_4
    rw [hp] at ensures_3
    simp only [Bool.false_eq_true, false_iff, not_or] at ensures_3
    rw [ensures_5]
    refine ⟨if_cond_3, ensures_1_1, ?_, ensures_3.2⟩
    exact Nat.lt_of_le_of_ne (by exact_mod_cast hb.2) ensures_3.1
  · intro _
    refine ⟨if_cond_3, ?_⟩
    rw [← ensures_1_1]
    have hp : a_1.printable = true := by simpa using if_cond_4
    have hc : a_1.closed = false := by simpa using if_cond_5
    rw [hp] at ensures_3
    rw [hc] at ensures_2
    simp only [true_iff, Bool.false_eq_true, false_iff, not_and] at ensures_3 ensures_2
    rcases Nat.lt_or_ge a_1.close text.length with hlt | hge
    · rcases hst (by exact_mod_cast hlt) with hq | hq
      · exact absurd hq (ensures_2 hlt)
      · rcases ensures_3 with h | h
        · exact absurd h (Nat.ne_of_lt hlt)
        · exact absurd h hq
    · exact_mod_cast Nat.le_antisymm (by exact_mod_cast hb.2) hge
  · intro _ _
    have hc : a_1.closed = true := by simpa using if_cond_5
    rw [hc] at ensures_2
    simp only [true_iff] at ensures_2
    rw [ensures_2_1]
    exact ⟨Nat.lt_succ_of_lt (by exact_mod_cast hb.1), ensures_2.1⟩

set_option maxHeartbeats 4000000 in
prove_correct readVirForm by
  velvet_vcgen [readVirForm]
  all_goals expose_names
  all_goals try simp only [VirRules.natCast_int] at *
  all_goals try assumption
  all_goals try (simp; done)
  all_goals try (intros; omega)
  -- Where reading stopped with no problem, or with a list open, at and bad name no place and are 0.
  case ensures_29 =>
    intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
    exact invariant_30 if_cond.1
  case ensures_30 =>
    intro _ _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
    exact invariant_31 (by rw [if_cond.1]; decide) (by rw [if_cond.1]; decide)
  case ensures_29 =>
    rintro (h | h)
    · exact invariant_30 h
    · rcases invariant_6 with h' | h' | h' | h' | h' <;> rw [h'] at h <;> simp at h
  case invariant_30 =>
    intro h; exact absurd h if_cond
  -- At the loop's end, reading stopped with a list open.
  · exact fun h => (invariant_13 h).2
  · intro _
    simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
    obtain ⟨hp, hd⟩ := if_cond
    have hs : 0 < kinds.size := by
      rcases Nat.eq_zero_or_pos kinds.size with h | h
      · have := invariant_9 h; omega
      · exact h
    have hdone : done = false := by
      cases done
      · rfl
      · have h1 := (invariant_8 rfl hp).2.1
        have h2 := invariant_10 hs
        omega
    simp only [hdone, Bool.not_false, Bool.true_and, decide_eq_true_eq, Nat.not_lt] at h_done_with
    refine ⟨by omega, hs, ?_⟩
    rw [← invariant_10 hs]
    exact_mod_cast hd
  -- At the loop's end otherwise.
  · rcases invariant_6 with h | h | h | h | h <;> simp [h]
  · intro hp hs
    have hd : depth = 0 := invariant_9 hs
    have hdone : done = false := by
      cases done
      · rfl
      · have := (invariant_8 rfl hp).1; omega
    simp only [hdone, Bool.not_false, Bool.true_and, decide_eq_true_eq, Nat.not_lt] at h_done_with
    have hat : «at» = text.length := by omega
    subst hat
    exact ⟨rfl, invariant_12 hs⟩
  · exact fun h => (invariant_13 h).2
  · intro hp hs
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Nat.not_lt] at if_cond
    have hd : depth = 0 := by have := if_cond hp; omega
    have hdone : done = true := by
      cases done
      · have := invariant_11 (by simp) hs; omega
      · rfl
    exact (invariant_8 hdone hp).2.2
  · intro hp hs
    simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, Nat.not_lt] at if_cond
    have hd : depth = 0 := by have := if_cond hp; omega
    rw [← invariant_10 hs]
    exact_mod_cast hd
  · intro h
    rcases invariant_6 with h' | h' | h' | h' | h' <;> simp [h'] at h
  · exact fun h _ => invariant_29 h
  -- The step that finds a problem.
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    exact hl.2
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    simp [hl.1]
  · intro _ h; exact absurd h if_cond
  · intro h
    have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    obtain ⟨hc, hd⟩ := ensures_9 h
    have hs : kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos kinds.size with h0 | h0
      · exact h0
      · have := invariant_11 (by simp [hl.1]) h0; omega
    exact ⟨hs, invariant_1, hl.2, hc, invariant_12 hs⟩
  · intro h
    have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    exact ⟨hl.2, ensures_10 h⟩
  · intro h
    have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    exact ⟨hl.2, ensures_11 h⟩
  -- The step that reads a blank.
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    simp only [hl.1]; simp; omega
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    omega
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro h; simp [hl.1] at h
  · have hb := ensures_3 (by simpa using if_cond) if_cond_1
    intro hs p h1 h2
    rcases Nat.lt_or_ge p «at» with h | h
    · exact invariant_12 hs p h1 h
    · have : p = «at» := by omega
      subst this; exact hb
  · have hb := ensures_3 (by simpa using if_cond) if_cond_1
    intro hs
    obtain ⟨h0, h1⟩ := invariant_13 hs
    refine ⟨by push_cast; omega, fun p hp1 hp2 => ?_⟩
    rcases Nat.lt_or_ge p «at» with h | h
    · exact h1 p hp1 h
    · have : p = «at» := by omega
      subst this; exact hb
  · intro k hk
    obtain ⟨h1, h2, h3⟩ := invariant_14 k hk
    exact ⟨h1, h2, by push_cast; omega⟩
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro h; have := invariant_7 h; simp [hl.1] at this
  -- The step that reads a token.
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    have e4 := ensures_4 (by simpa using if_cond) if_cond_1
    simp only [hl.1]; split <;> simp <;> omega
  · have e4 := ensures_4 (by simpa using if_cond) if_cond_1
    omega
  · exact (ensures_4 (by simpa using if_cond) if_cond_1).2
  · simp only [Array.size_push, invariant_3]
  · simp only [Array.size_push, invariant_4]
  · simp only [Array.size_push, invariant_5]
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro h; have := invariant_7 h; simp [hl.1] at this
  · intro hd _
    rw [Array.size_push, Nat.add_sub_cancel, VirRules.push_at_size depths _ _ invariant_5,
      VirRules.push_at_size ends _ _ invariant_4]
    simp at hd
    exact ⟨by simp, by simp [hd], rfl⟩
  · intro _
    rw [Array.size_push, Nat.add_sub_cancel, VirRules.push_at_size depths _ _ invariant_5]
  · intro hd _; simp at hd; omega
  · intro _
    rw [Array.size_push, Nat.add_sub_cancel, VirRules.push_at_size ends _ _ invariant_4]
    exact ⟨le_refl _, fun p h1 h2 => absurd h2 (by omega)⟩
  · have e4 := ensures_4 (by simpa using if_cond) if_cond_1
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt_size starts _ k _ invariant_3 h, VirRules.push_lt_size ends _ k _ invariant_4 h]
      obtain ⟨h1, h2, h3⟩ := invariant_14 k h
      exact ⟨h1, h2, by omega⟩
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size starts _ _ invariant_3, VirRules.push_at_size ends _ _ invariant_4]
      exact ⟨by exact_mod_cast invariant_1, by exact_mod_cast e4.1, le_refl _⟩
  · intro _ p h1 h2
    rcases Nat.eq_zero_or_pos kinds.size with h0 | h0
    · rw [show (0 : Nat) = kinds.size from h0.symm, VirRules.push_at_size starts _ _ invariant_3] at h2
      exact invariant_12 h0 p h1 (by exact_mod_cast h2)
    · rw [VirRules.push_lt_size starts _ 0 _ invariant_3 h0] at h2
      exact invariant_15 h0 p h1 h2
  · intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge (k + 1) kinds.size with h | h
    · rw [VirRules.push_lt_size ends _ k _ invariant_4 (by omega), VirRules.push_lt_size starts _ (k + 1) _ invariant_3 h]
      exact invariant_16 k h
    · have hk1 : k + 1 = kinds.size := by omega
      have h0 : 0 < kinds.size := by omega
      rw [VirRules.push_lt_size ends _ k _ invariant_4 (by omega), hk1, VirRules.push_at_size starts _ _ invariant_3]
      have hk' : k = kinds.size - 1 := by omega
      rw [hk']
      obtain ⟨h1, h2⟩ := invariant_13 h0
      exact ⟨h1, fun p hp1 hp2 => h2 p hp1 (by exact_mod_cast hp2)⟩
  · intro _
    have hp : a.problem = "" := by simpa using if_cond
    rcases Nat.eq_zero_or_pos kinds.size with h0 | h0
    · have hd : depth = 0 := invariant_9 h0
      rw [show (0 : Nat) = kinds.size from h0.symm, VirRules.push_at_size kinds _ _ rfl,
        VirRules.push_at_size depths _ _ invariant_5]
      refine ⟨fun hk => ?_, fun hk => ?_, fun hk => ?_⟩
      · have := (ensures_6 hp hk).2.2; omega
      · have := (ensures_5 hp hk).2.2; rw [this, hd]; rfl
      · rcases ensures_2 hp with h | h | h | h | h
        · exact absurd h if_cond_1
        · exact absurd h hk
        · have := (ensures_6 hp h).2.2; omega
        · have := (ensures_8 hp h).2.2; rw [this, hd]; rfl
        · have := (ensures_7 hp h).2.2.2.2; rw [this, hd]; rfl
    · rw [VirRules.push_lt kinds _ 0 h0, VirRules.push_lt_size depths _ 0 _ invariant_5 h0]
      exact invariant_17 h0
  · intro k hk
    rw [Array.size_push] at hk
    have hp : a.problem = "" := by simpa using if_cond
    rcases Nat.lt_or_ge (k + 1) kinds.size with h | h
    · rw [VirRules.push_lt kinds _ (k + 1) h, VirRules.push_lt_size depths _ (k + 1) _ invariant_5 h,
        VirRules.push_lt_size depths _ k _ invariant_5 (by omega)]
      exact invariant_18 k h
    · have hk1 : k + 1 = kinds.size := by omega
      have h0 : 0 < kinds.size := by omega
      have hdl := invariant_10 h0
      rw [VirRules.push_lt_size depths _ k _ invariant_5 (by omega), hk1, VirRules.push_at_size kinds _ _ rfl,
        VirRules.push_at_size depths _ _ invariant_5]
      have hk' : k = kinds.size - 1 := by omega
      rw [hk', ← hdl]
      refine ⟨fun hk => ?_, fun hk => ?_, fun hk => ?_⟩
      · have := (ensures_5 hp hk).2.2; omega
      · have := (ensures_6 hp hk).2.2; omega
      · rcases hk with hk | hk
        · have := (ensures_8 hp hk).2.2; omega
        · have := (ensures_7 hp hk).2.2.2.2; omega
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro k hk
    rw [Array.size_push] at hk
    rw [VirRules.push_lt_size depths _ k _ invariant_5 (by omega)]
    rcases Nat.lt_or_ge (k + 1) kinds.size with h | h
    · exact invariant_19 k h
    · have h0 : 0 < kinds.size := by omega
      have hk' : k = kinds.size - 1 := by omega
      rw [hk', ← invariant_10 h0]
      have := invariant_11 (by simp [hl.1]) h0
      omega
  · have hp : a.problem = "" := by simpa using if_cond
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt kinds _ k h]; exact invariant_20 k h
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size kinds _ _ rfl]
      rcases ensures_2 hp with h | h | h | h | h
      · exact absurd h if_cond_1
      all_goals simp [h]
  · have hp : a.problem = "" := by simpa using if_cond
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt kinds _ k h, VirRules.push_lt_size starts _ k _ invariant_3 h,
        VirRules.push_lt_size ends _ k _ invariant_4 h]
      exact invariant_21 k h
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size kinds _ _ rfl, VirRules.push_at_size starts _ _ invariant_3,
        VirRules.push_at_size ends _ _ invariant_4]
      intro hk
      rcases hk with hk | hk
      · obtain ⟨h1, h2, _⟩ := ensures_5 hp hk
        rw [hk, h2]; exact ⟨by push_cast; rfl, by push_cast; exact h1⟩
      · obtain ⟨h1, h2, _⟩ := ensures_6 hp hk
        rw [hk, h2]; exact ⟨by push_cast; rfl, by push_cast; exact h1⟩
  · have hp : a.problem = "" := by simpa using if_cond
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt kinds _ k h, VirRules.push_lt_size starts _ k _ invariant_3 h,
        VirRules.push_lt_size ends _ k _ invariant_4 h]
      exact invariant_22 k h
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size kinds _ _ rfl, VirRules.push_at_size starts _ _ invariant_3,
        VirRules.push_at_size ends _ _ invariant_4]
      intro hk
      obtain ⟨h1, h2, h3, h4, _⟩ := ensures_7 hp hk
      refine ⟨h1, fun p hp => ?_, by exact_mod_cast h3, h4⟩
      have : p = «at» + 1 := by omega
      subst this
      exact h2
  · have hp : a.problem = "" := by simpa using if_cond
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt kinds _ k h, VirRules.push_lt_size starts _ k _ invariant_3 h,
        VirRules.push_lt_size ends _ k _ invariant_4 h]
      exact invariant_23 k h
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size kinds _ _ rfl, VirRules.push_at_size starts _ _ invariant_3,
        VirRules.push_at_size ends _ _ invariant_4]
      intro hk p h1 h2
      exact (ensures_8 hp hk).1 p (by exact_mod_cast h1) (by exact_mod_cast h2)
  · have hp : a.problem = "" := by simpa using if_cond
    intro k hk
    rw [Array.size_push] at hk
    rcases Nat.lt_or_ge k kinds.size with h | h
    · rw [VirRules.push_lt kinds _ k h, VirRules.push_lt_size ends _ k _ invariant_4 h]
      exact invariant_24 k h
    · have : k = kinds.size := by omega
      subst this
      rw [VirRules.push_at_size kinds _ _ rfl, VirRules.push_at_size ends _ _ invariant_4]
      intro hk
      rcases (ensures_8 hp hk).2.1 with he | he
      · exact Or.inl (by exact_mod_cast he)
      · exact Or.inr he
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro h
    have := invariant_7 (by rw [h]; decide)
    simp [hl.1] at this
  · have hl : done = false ∧ «at» < text.length := by simpa using h_loop
    intro h; have := invariant_7 h; simp [hl.1] at this

prove_correct readVirSegment by
  velvet_vcgen [readVirSegment] with (expose_names; try finish)
  all_goals
    have hne := VirRules.ne_empty_of_mark segment
    have hp := VirRules.markOf_prefix segment
    have hd5 := VirRules.digitRunEnd_ge segment 5
    rcases VirRules.markOf_cases segment with h | h | h | h | h | h | h | h | h | h <;>
      simp_all [Pure.isNumberedMark]
  all_goals first
    | exact VirRules.t_mark_split segment h if_cond
    | (rw [← ensures_1_1] at if_cond_2 ⊢
       obtain ⟨⟨⟨h5, _⟩, hpct⟩, hl⟩ := if_cond_2
       have hle : a_1.at ≤ segment.length := by omega
       first
         | (intro hz; exfalso; exact VirRules.slice_ne_empty segment 5 a_1.at h5 hle hz)
         | exact VirRules.slice_ne_empty segment 5 a_1.at h5 hle
         | (intro _
            have h55 : JSString.slice segment 0 5 = Pure.markOf segment := by
              rw [h]; exact hp
            have := VirRules.dis_mark_split segment a_1.at h55 h5 hpct hl
            rw [h] at this; exact this))

prove_correct readVirPathParts by
  velvet_vcgen [readVirPathParts] with (expose_names; try finish)
  all_goals
    have hi : 0 ≤ JSString.indexOf text "::" := by omega
    have hsp := VirRules.path_split text hi
    have hle := (VirRules.slice_at_indexOf text hi).2
    have hre := VirRules.slice_rest_empty text (JSString.indexOf text "::" + 2) (by omega) hle
  all_goals try (intro _; simp only [List.size_toArray, List.length_nil, true_iff]; exact hre.mp ‹_›)
  all_goals try (intro _ _; rw [if_cond_1, String.append_empty] at hsp; exact hsp)
  all_goals try (intro _ _; subst ensures_1; rw [VirRules.join_split]; exact hsp)
  all_goals
    intro _
    subst ensures_1
    have hs : 0 < (Pure.segmentsFrom (JSString.slice text (JSString.indexOf text "::" + 2) ↑text.length) 0 0
        { toList := [] }).size := Nat.lt_of_le_of_lt (Nat.zero_le _) (VirRules.segmentsFrom_size _ 0 0 _)
  · exact ⟨fun h => absurd h (Nat.pos_iff_ne_zero.mp hs), fun h => absurd (hre.mpr h) if_cond_1⟩
  · intro h; exact absurd h (Nat.pos_iff_ne_zero.mp hs)

/-- What a token's first character is, by its kind, for a token that starts at `s`. -/
theorem VirRules.token_first (text : String) (r : VirFormScan) (k s : Nat) (hk : k < r.kinds.size)
    (hs : r.starts[k]! = (s : Int)) (hb : r.starts[k]! < r.ends[k]!)
    (h24 : ∀ k : Nat, k < r.kinds.size → r.kinds[k]! = "(" ∨ r.kinds[k]! = ")" ∨ r.kinds[k]! = "atom" ∨ r.kinds[k]! = "str")
    (h25 : ∀ k : Nat, k < r.kinds.size → r.kinds[k]! = "(" ∨ r.kinds[k]! = ")" → r.ends[k]! = r.starts[k]! + 1 ∧ JSString.slice text r.starts[k]! r.ends[k]! = r.kinds[k]!)
    (h26 : ∀ k : Nat, k < r.kinds.size → r.kinds[k]! = "str" → JSString.slice text r.starts[k]! (r.starts[k]! + 1) = "\"" ∧ (∀ p : Nat, (p : Int) = r.starts[k]! + 1 → r.ends[k]! = Pure.stringStop text p false + 1) ∧ r.ends[k]! ≤ text.length ∧ JSString.slice text (r.ends[k]! - 1) r.ends[k]! = "\"")
    (h27 : ∀ k : Nat, k < r.kinds.size → r.kinds[k]! = "atom" → ∀ p : Nat, r.starts[k]! ≤ p → (p : Int) < r.ends[k]! → ¬(Pure.endsAtom (JSString.slice text p (p + 1))) ∧ ¬(Pure.isControl (JSString.slice text p (p + 1)))) :
    (r.kinds[k]! = "(" ∧ JSString.slice text s (s + 1) = "(") ∨
    (r.kinds[k]! = ")" ∧ JSString.slice text s (s + 1) = ")") ∨
    (r.kinds[k]! = "str" ∧ JSString.slice text s (s + 1) = "\"") ∨
    (r.kinds[k]! = "atom" ∧ ¬ Pure.endsAtom (JSString.slice text s (s + 1)) = true) := by
  rcases h24 k hk with h | h | h | h
  · obtain ⟨he, hsl⟩ := h25 k hk (Or.inl h); rw [he, hs] at hsl; exact Or.inl ⟨h, by rw [hsl, h]⟩
  · obtain ⟨he, hsl⟩ := h25 k hk (Or.inr h); rw [he, hs] at hsl; exact Or.inr (Or.inl ⟨h, by rw [hsl, h]⟩)
  · exact Or.inr (Or.inr (Or.inr ⟨h, (h27 k hk h s (by rw [hs]) (by rw [← hs]; exact hb)).1⟩))
  · have := (h26 k hk h).1; rw [hs] at this; exact Or.inr (Or.inr (Or.inl ⟨h, this⟩))

/-- A token's start, a natural number below the text's length. -/
theorem VirRules.token_start (r : VirFormScan) (n k : Nat) (h0 : (0 : Int) ≤ r.starts[k]!)
    (hb : r.starts[k]! < r.ends[k]!) (he : r.ends[k]! ≤ r.next) (hn : r.next ≤ n) :
    ∃ s : Nat, r.starts[k]! = (s : Int) ∧ s < n :=
  ⟨r.starts[k]!.toNat, by omega, by omega⟩

prove_correct spotStrayClose by
  velvet_vcgen [spotStrayClose]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : (" )" : String).length = 2 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 2 0 h0 hb he (by omega)
        have hf := VirRules.token_first " )" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hne := (ensures_14 h).1
        interval_cases s <;>
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ <;>
          (first | exact absurd hc (by decide) | exact hne hk)
    have hp : a.problem = "unbalanced" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 1 (by omega) (by omega); exact absurd this (by decide)
      · exact h
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, h3, h4, h5, -⟩ := ensures_22 h
        generalize a.at = x at h1 h2 h3 h4 h5
        have : x < 2 := by omega
        interval_cases x
        · exact absurd (by decide) h3
        · exact absurd (by decide) h5
      · exact absurd (ensures_18 h).2.1 (by omega)
  · exact hp
  · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 hp
    generalize a.at = x at h1 h2 ⊢
    have : x < 2 := by omega
    interval_cases x
    · exact absurd h2 (by decide)
    · rfl
  · exact ensures_30 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotOnlyBlanks by
  velvet_vcgen [spotOnlyBlanks]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : (" \n" : String).length = 2 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 2 0 h0 hb he (by omega)
        have hf := VirRules.token_first " \n" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        interval_cases s <;>
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ <;>
          exact absurd hc (by decide)
    have hp : a.problem = "" := by
      rcases ensures_6 with h | h | h | h | h | h
      · exact h
      · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, h3, -⟩ := ensures_22 h
        generalize a.at = x at h1 h2 h3
        have : x < 2 := by omega
        interval_cases x <;> exact absurd (by decide) h3
      · exact absurd (ensures_18 h).2.1 (by omega)
  · exact hp
  · exact hs
  · have := (ensures_7 hp hs).1; omega

prove_correct spotStrayCloseProblem by
  velvet_vcgen [spotStrayCloseProblem]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : (" )" : String).length = 2 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 2 0 h0 hb he (by omega)
        have hf := VirRules.token_first " )" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hne := (ensures_14 h).1
        interval_cases s <;>
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ <;>
          (first | exact absurd hc (by decide) | exact hne hk)
    rcases ensures_6 with h | h | h | h | h | h
    · have := (ensures_7 h hs).2 1 (by omega) (by omega); exact absurd this (by decide)
    · exact h
    · obtain ⟨h1, h2, -⟩ := ensures_20 h
      generalize a.at = x at h1 h2
      have : x < 2 := by omega
      interval_cases x <;> exact absurd h2 (by decide)
    · obtain ⟨h1, h2, -⟩ := ensures_21 h
      generalize a.at = x at h1 h2
      have : x < 2 := by omega
      interval_cases x <;> exact absurd h2 (by decide)
    · obtain ⟨h1, h2, h3, h4, h5, -⟩ := ensures_22 h
      generalize a.at = x at h1 h2 h3 h4 h5
      have : x < 2 := by omega
      interval_cases x
      · exact absurd (by decide) h3
      · exact absurd (by decide) h5
    · exact absurd (ensures_18 h).2.1 (by omega)

prove_correct spotVerticalTabProblem by
  velvet_vcgen [spotVerticalTabProblem]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("\x0b" : String).length = 1 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 1 0 h0 hb he (by omega)
        have hf := VirRules.token_first "\x0b" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        interval_cases s
        rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ <;> exact absurd hc (by decide)
    rcases ensures_6 with h | h | h | h | h | h
    · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
    · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
      have : a.at = 0 := by omega
      rw [this] at h2; exact absurd h2 (by decide)
    · obtain ⟨h1, h2, -⟩ := ensures_20 h
      have : a.at = 0 := by omega
      rw [this] at h2; exact absurd h2 (by decide)
    · obtain ⟨h1, h2, -⟩ := ensures_21 h
      have : a.at = 0 := by omega
      rw [this] at h2; exact absurd h2 (by decide)
    · exact h
    · exact absurd (ensures_18 h).2.1 (by omega)

prove_correct spotUnclosedString by
  velvet_vcgen [spotUnclosedString]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("\"ab" : String).length = 3 := by decide
    have hss : Pure.stringStop "\"ab" (0 + 1) false = 3 := by decide +kernel
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 3 0 h0 hb he (by omega)
        have hf := VirRules.token_first "\"ab" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hbl := ensures_9 h
        rcases Nat.eq_zero_or_pos s with hz | hz
        · subst hz
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · obtain ⟨-, hst, hle, -⟩ := ensures_26 0 h hk
            have h4 := hst (0 + 1) (by rw [hs0]; rfl)
            rw [hss] at h4
            omega
          · exact absurd hc (by decide)
        · exact absurd (hbl 0 (by omega) (by rw [hs0]; exact_mod_cast hz)) (by decide)
    have hblank := ensures_11 hs
    have hat0 : a.problem ≠ "" → a.problem ≠ "unclosed" → a.at = 0 := by
      intro h1 h2
      have hat := ensures_23 h1 h2
      rcases Nat.eq_zero_or_pos a.at with h0 | h0
      · exact h0
      · exact absurd (hblank 0 (by omega) (by omega)) (by decide)
    have hp : a.problem = "string-end" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
      · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
        generalize a.at = x at h1 h2
        have : x < 3 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, h3, h4, -⟩ := ensures_20 h
        have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        rw [h0, hss] at h3
        have h3' : a.bad = 3 := by exact_mod_cast h3
        omega
      · exact h
      · obtain ⟨h1, h2, h3, h4, h5, h6, h7, h8⟩ := ensures_22 h
        have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        rw [h0] at h6
        exact absurd (by decide) h6
      · exact absurd (ensures_18 h).2.1 (by omega)
  · exact hp
  · exact hat0 (by rw [hp]; decide) (by rw [hp]; decide)
  · exact ensures_30 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotRawNewlineInString by
  velvet_vcgen [spotRawNewlineInString]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("\"a\nb\"" : String).length = 5 := by decide
    have hss : Pure.stringStop "\"a\nb\"" (0 + 1) false = 2 := by decide +kernel
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 5 0 h0 hb he (by omega)
        have hf := VirRules.token_first "\"a\nb\"" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hbl := ensures_9 h
        rcases Nat.eq_zero_or_pos s with hz | hz
        · subst hz
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · obtain ⟨-, hst, -, hq⟩ := ensures_26 0 h hk
            have h4 := hst (0 + 1) (by rw [hs0]; rfl)
            rw [hss] at h4
            rw [h4] at hq
            exact absurd hq (by decide)
          · exact absurd hc (by decide)
        · exact absurd (hbl 0 (by omega) (by rw [hs0]; exact_mod_cast hz)) (by decide)
    have hblank := ensures_11 hs
    have hat0 : a.problem ≠ "" → a.problem ≠ "unclosed" → a.at = 0 := by
      intro h1 h2
      have hat := ensures_23 h1 h2
      rcases Nat.eq_zero_or_pos a.at with h0 | h0
      · exact h0
      · exact absurd (hblank 0 (by omega) (by omega)) (by decide)
    have hp : a.problem = "string-char" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_19 h).2.2.2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · exact h
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h3 := (ensures_21 h).2.2
        rw [h0, hss] at h3; exact absurd h3 (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h6 := (ensures_22 h).2.2.2.2.2.1
        rw [h0] at h6; exact absurd (by decide) h6
      · exact absurd (ensures_18 h).2.1 (by omega)
    have h0 := hat0 (by rw [hp]; decide) (by rw [hp]; decide)
  · exact hp
  · exact h0
  · have h3 := (ensures_20 hp).2.2.1
    rw [h0, hss] at h3
    exact_mod_cast h3

prove_correct spotVerticalTab by
  velvet_vcgen [spotVerticalTab]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("\x0b" : String).length = 1 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 1 0 h0 hb he (by omega)
        have hf := VirRules.token_first "\x0b" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        interval_cases s
        rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ <;> exact absurd hc (by decide)
    have hp : a.problem = "atom-char" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
      · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · exact h
      · exact absurd (ensures_18 h).2.1 (by omega)
    obtain ⟨h1, h2, -⟩ := ensures_22 hp
  · exact hp
  · omega
  · omega

prove_correct spotControlInAtom by
  velvet_vcgen [spotControlInAtom]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("a\x00b" : String).length = 3 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 3 0 h0 hb he (by omega)
        have hf := VirRules.token_first "a\x00b" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hbl := ensures_9 h
        rcases Nat.eq_zero_or_pos s with hz | hz
        · subst hz
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · have hin := ensures_27 0 h hk
            have hend := ensures_28 0 h hk
            rcases Int.lt_or_le 1 a.ends[0]! with hE | hE
            · exact (hin 1 (by rw [hs0]; decide) (by exact_mod_cast hE)).2 (by decide)
            · have he1 : a.ends[0]! = 1 := by omega
              rw [he1] at hend
              rcases hend with hend | hend
              · exact absurd hend (by decide)
              · exact absurd hend (by decide)
        · exact absurd (hbl 0 (by omega) (by rw [hs0]; exact_mod_cast hz)) (by decide)
    have hblank := ensures_11 hs
    have hat0 : a.problem ≠ "" → a.problem ≠ "unclosed" → a.at = 0 := by
      intro h1 h2
      have hat := ensures_23 h1 h2
      rcases Nat.eq_zero_or_pos a.at with h0 | h0
      · exact h0
      · exact absurd (hblank 0 (by omega) (by omega)) (by decide)
    have hp : a.problem = "atom-char" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_19 h).2.2.2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_20 h).2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_21 h).2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · exact h
      · exact absurd (ensures_18 h).2.1 (by omega)
    have h0 := hat0 (by rw [hp]; decide) (by rw [hp]; decide)
    obtain ⟨h1, h2, -, -, -, -, h7, h8⟩ := ensures_22 hp
    rw [h0] at h7 h8
    have hb1 : a.bad = 1 := by
      generalize a.bad = y at h1 h2 h7 h8 ⊢
      have : y < 3 := by omega
      interval_cases y
      · rcases h8 with ⟨-, h8⟩ | h8 <;> exact absurd h8 (by decide)
      · rfl
      · exact absurd (h7 1 (by omega) (by omega)).2 (by decide)
  · exact hp
  · exact h0
  · exact hb1

prove_correct spotC1ControlInAtom by
  velvet_vcgen [spotC1ControlInAtom]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("a\x9bb" : String).length = 3 := by decide
    have hs : a.kinds.size = 0 := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exact h
      · exfalso
        obtain ⟨h0, hb, he⟩ := ensures_8 0 h
        obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 3 0 h0 hb he (by omega)
        have hf := VirRules.token_first "a\x9bb" a 0 s h hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
        have hbl := ensures_9 h
        rcases Nat.eq_zero_or_pos s with hz | hz
        · subst hz
          rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · exact absurd hc (by decide)
          · have hin := ensures_27 0 h hk
            have hend := ensures_28 0 h hk
            rcases Int.lt_or_le 1 a.ends[0]! with hE | hE
            · exact (hin 1 (by rw [hs0]; decide) (by exact_mod_cast hE)).2 (by decide)
            · have he1 : a.ends[0]! = 1 := by omega
              rw [he1] at hend
              rcases hend with hend | hend
              · exact absurd hend (by decide)
              · exact absurd hend (by decide)
        · exact absurd (hbl 0 (by omega) (by rw [hs0]; exact_mod_cast hz)) (by decide)
    have hblank := ensures_11 hs
    have hat0 : a.problem ≠ "" → a.problem ≠ "unclosed" → a.at = 0 := by
      intro h1 h2
      have hat := ensures_23 h1 h2
      rcases Nat.eq_zero_or_pos a.at with h0 | h0
      · exact h0
      · exact absurd (hblank 0 (by omega) (by omega)) (by decide)
    have hp : a.problem = "atom-char" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := (ensures_7 h hs).2 0 (by omega) (by omega); exact absurd this (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_19 h).2.2.2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_20 h).2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · have h0 := hat0 (by rw [h]; decide) (by rw [h]; decide)
        have h2 := (ensures_21 h).2.1
        rw [h0] at h2; exact absurd h2 (by decide)
      · exact h
      · exact absurd (ensures_18 h).2.1 (by omega)
    have h0 := hat0 (by rw [hp]; decide) (by rw [hp]; decide)
    obtain ⟨h1, h2, -, -, -, -, h7, h8⟩ := ensures_22 hp
    rw [h0] at h7 h8
    have hb1 : a.bad = 1 := by
      generalize a.bad = y at h1 h2 h7 h8 ⊢
      have : y < 3 := by omega
      interval_cases y
      · rcases h8 with ⟨-, h8⟩ | h8 <;> exact absurd h8 (by decide)
      · rfl
      · exact absurd (h7 1 (by omega) (by omega)).2 (by decide)
  · exact hp
  · exact h0
  · exact hb1

prove_correct spotUnclosedForm by
  velvet_vcgen [spotUnclosedForm]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("(" : String).length = 1 := by decide
    have hpo : a.problem ≠ "string-char" ∧ a.problem ≠ "string-end" ∧ a.problem ≠ "atom-char" := by
      refine ⟨fun h => ?_, fun h => ?_, fun h => ?_⟩
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -, h4, -⟩ := ensures_22 h
        have : a.at = 0 := by omega
        rw [this] at h4; exact absurd (by decide) h4
    have h0 : 0 < a.kinds.size := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exfalso
        rcases ensures_6 with hp | hp | hp | hp | hp | hp
        · have := (ensures_7 hp h).2 0 (by omega) (by omega); exact absurd this (by decide)
        · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 hp
          have : a.at = 0 := by omega
          rw [this] at h2; exact absurd h2 (by decide)
        · exact hpo.1 hp
        · exact hpo.2.1 hp
        · exact hpo.2.2 hp
        · exact absurd (ensures_18 hp).2.1 (by omega)
      · exact h
    obtain ⟨hz, hb, he⟩ := ensures_8 0 h0
    obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 1 0 hz hb he ensures_2
    have hf := VirRules.token_first "(" a 0 s h0 hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
    interval_cases s
    have hk : a.kinds[0]! = "(" := by
      rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
      · exact hk
      · exact absurd hc (by decide)
      · exact absurd hc (by decide)
      · exact absurd (by decide) hc
    have hd : a.depths[0]! = 1 := (ensures_14 h0).2.1 hk
    have hE : a.ends[0]! = 1 := by have := (ensures_25 0 h0 (Or.inl hk)).1; omega
    have hsz : a.kinds.size = 1 := by
      rcases Nat.lt_or_ge 1 a.kinds.size with h | h
      · have h91 : a.ends[0]! ≤ a.starts[1]! := (ensures_12 0 h).1
        have := ensures_8 1 h
        omega
      · omega
    have hp : a.problem = "unclosed" := by
      rcases ensures_6 with h | h | h | h | h | h
      · have := ensures_17 h h0; rw [hsz] at this; simp at this; omega
      · exact absurd (ensures_19 h).1 (by omega)
      · exact absurd h hpo.1
      · exact absurd h hpo.2.1
      · exact absurd h hpo.2.2
      · exact h
  · exact hp
  · have := (ensures_18 hp).1; omega
  · exact ensures_29 (Or.inr hp)
  · exact ensures_30 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotTopAtom by
  velvet_vcgen [spotTopAtom]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("a" : String).length = 1 := by decide
    have hpo : a.problem ≠ "unbalanced" ∧ a.problem ≠ "string-char" ∧ a.problem ≠ "string-end" ∧ a.problem ≠ "atom-char" := by
      refine ⟨fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_⟩
      · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        have : a.at = 0 := by omega
        rw [this] at h2; exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -, -, -, -, -, h8⟩ := ensures_22 h
        have hb : a.bad = 0 := by omega
        rw [hb] at h8
        rcases h8 with ⟨-, h8⟩ | h8 <;> exact absurd h8 (by decide)
    have h0 : 0 < a.kinds.size := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exfalso
        rcases ensures_6 with hp | hp | hp | hp | hp | hp
        · have := (ensures_7 hp h).2 0 (by omega) (by omega); exact absurd this (by decide)
        · exact hpo.1 hp
        · exact hpo.2.1 hp
        · exact hpo.2.2.1 hp
        · exact hpo.2.2.2 hp
        · exact absurd (ensures_18 hp).2.1 (by omega)
      · exact h
    obtain ⟨hz, hb, he⟩ := ensures_8 0 h0
    obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 1 0 hz hb he ensures_2
    have hf := VirRules.token_first "a" a 0 s h0 hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
    interval_cases s
    have hk : a.kinds[0]! = "atom" := by
      rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
      · exact absurd hc (by decide)
      · exact absurd hc (by decide)
      · exact absurd hc (by decide)
      · exact hk
    have hd : a.depths[0]! = 0 := (ensures_14 h0).2.2 (by rw [hk]; decide)
    have hE : a.ends[0]! = 1 := by omega
    have hsz : a.kinds.size = 1 := by
      rcases Nat.lt_or_ge 1 a.kinds.size with h | h
      · have h91 : a.ends[0]! ≤ a.starts[1]! := (ensures_12 0 h).1
        have := ensures_8 1 h
        omega
      · omega
    have hp : a.problem = "" := by
      rcases ensures_6 with h | h | h | h | h | h
      · exact h
      · exact absurd h hpo.1
      · exact absurd h hpo.2.1
      · exact absurd h hpo.2.2.1
      · exact absurd h hpo.2.2.2
      · have := (ensures_18 h).2.2; rw [hsz] at this; simp at this; omega
  · exact hp
  · have := ensures_13 hp h0; rw [hsz] at this; simp at this; omega
  · exact hsz
  · exact ensures_29 (Or.inl hp)
  · exact ensures_30 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotEscapedQuote by
  velvet_vcgen [spotEscapedQuote]
  all_goals expose_names
  all_goals try exact termination_semantics
  · decide
  · decide
  all_goals
    have hc : Pure.stringStop "\"a \\\"b\"" (0 + 1) false = 6 := by decide +kernel
    rw [hc] at ensures_1
    have h5 : a.close = 6 := by exact_mod_cast ensures_1
  · exact h5
  · exact ensures_2.mpr ⟨by rw [h5]; decide, by rw [h5]; decide⟩

prove_correct spotNoBackslash by
  velvet_vcgen [spotNoBackslash]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    obtain ⟨h1, h2, h3, h4⟩ := ensures_3 (by decide)
  · exact h1
  · exact h2
  · exact h3
  · exact h4

prove_correct spotTypeName by
  velvet_vcgen [spotTypeName]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "t%io" = "t%" := by decide +kernel
    obtain ⟨h1, h2, h3, h4⟩ := (ensures_8 hm).1 (by decide)
  · exact h1
  · exact h2
  · exact h3
  · rw [h4]; decide
  · simpa using ensures_14 (by rw [h1]; decide)

prove_correct spotTypeMarkAlone by
  velvet_vcgen [spotTypeMarkAlone]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "t%" = "t%" := by decide +kernel
    have hk : a.kind = "bad" := (ensures_8 hm).2 (by decide)
    obtain ⟨h1, h2, h3⟩ := ensures_15 (by rw [hk]; decide)
  · exact hk
  · simpa using h1
  · exact h2
  · exact h3
  · simpa using ensures_14 (by rw [hk]; decide)

prove_correct spotDisambiguated by
  velvet_vcgen [spotDisambiguated]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "vdis%10%helper" = "vdis%" := by decide +kernel
    have hd : Pure.digitRunEnd "vdis%10%helper" 5 = 7 := by decide +kernel
    have hk : a.kind = "name" := (ensures_9 (Or.inr hm)).1.mpr (by rw [hd]; decide)
    obtain ⟨h1, h2, h3⟩ := ensures_10 (Or.inr hm) hk
    rw [hm] at h1
    rw [hd] at h2 h3
  · exact hk
  · simpa using h1
  · rw [h2]; decide
  · rw [h3]; decide

prove_correct spotLeadingZero by
  velvet_vcgen [spotLeadingZero]
  all_goals expose_names
  all_goals try exact termination_semantics
  have hm : Pure.markOf "tdis%01%A" = "tdis%" := by decide +kernel
  obtain ⟨h1, h2⟩ := ensures_9 (Or.inl hm)
  rcases ensures_1 with h | h | h
  · have := (h1.mp h).2.1; exact absurd (by decide) this
  · exact absurd h h2
  · exact h

prove_correct spotBareCtor by
  velvet_vcgen [spotBareCtor]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "ctor%" = "ctor%" := by decide +kernel
    have hd : Pure.digitRunEnd "ctor%" 5 = 5 := by decide +kernel
    have hk : a.kind = "unnamed" := (ensures_11 hm).1.mpr ⟨by decide, by rw [hd]; decide⟩
  · exact hk
  · exact (ensures_5 hk).1
  · have := ensures_13 hk; rw [hm] at this; simpa using this

prove_correct spotImplWithoutNumber by
  velvet_vcgen [spotImplWithoutNumber]
  all_goals expose_names
  all_goals try exact termination_semantics
  have hm : Pure.markOf "impl&%" = "impl&%" := by decide +kernel
  obtain ⟨h1, h2⟩ := ensures_12 (by rw [hm]; decide)
  rcases ensures_1 with h | h | h
  · exact absurd h h2
  · have := (h1.mp h).1; rw [hm] at this; exact absurd this (by decide)
  · exact h

prove_correct spotForeignBlock by
  velvet_vcgen [spotForeignBlock]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "foreign_mod%3" = "foreign_mod%" := by decide +kernel
    have hd : Pure.digitRunEnd "foreign_mod%3" 12 = 13 := by decide +kernel
    have hk : a.kind = "unnamed" := (ensures_12 (by rw [hm]; decide)).1.mpr (by rw [hm, show ("foreign_mod%" : String).length = 12 by decide, hd]; decide)
  · exact hk
  · exact (ensures_5 hk).1
  · exact (ensures_13 hk).mpr hm

prove_correct spotOwnMarkName by
  velvet_vcgen [spotOwnMarkName]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "clone_clause_autoderived%" = "" := by decide +kernel
    obtain ⟨h1, h2, h3, h4⟩ := ensures_7 hm (by decide)
  · exact h1
  · simpa using h2
  · exact h3
  · exact h4

prove_correct spotRootModule by
  velvet_vcgen [spotRootModule]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hi : JSString.indexOf "increment::" "::" = 9 := by decide +kernel
    have hc : a.crate = true := ensures_1.mpr (by rw [hi]; decide)
  · exact hc
  · rw [ensures_2 hc, hi]; decide
  · exact (ensures_3 hc).mpr (by rw [hi]; decide)

prove_correct spotPathSegments by
  velvet_vcgen [spotPathSegments]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hi : JSString.indexOf "app::t%io::read_input" "::" = 3 := by decide +kernel
    have hc : a.crate = true := ensures_1.mpr (by rw [hi]; decide)
    have hn : 0 < a.segments.size := by
      rcases Nat.eq_zero_or_pos a.segments.size with h | h
      · have := (ensures_3 hc).mp h; rw [hi] at this; exact absurd this (by decide)
      · exact h
    have hs := ensures_4 hc hn
    rw [hi] at hs
    have he : Pure.segmentsFrom (JSString.slice "app::t%io::read_input" (3 + 2) ↑"app::t%io::read_input".length) 0 0 #[] = #["t%io", "read_input"] := by decide +kernel
    rw [he] at hs
  · exact hc
  · rw [ensures_2 hc, hi]; decide
  · rw [hs]; rfl
  · rw [hs]; rfl
  · rw [hs]; rfl

prove_correct spotTripleColon by
  velvet_vcgen [spotTripleColon]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hi : JSString.indexOf "a:::b" "::" = 1 := by decide +kernel
    have hc : a.crate = true := ensures_1.mpr (by rw [hi]; decide)
    have hn : 0 < a.segments.size := by
      rcases Nat.eq_zero_or_pos a.segments.size with h | h
      · have := (ensures_3 hc).mp h; rw [hi] at this; exact absurd this (by decide)
      · exact h
    have hs := ensures_4 hc hn
    rw [hi] at hs
    have he : Pure.segmentsFrom (JSString.slice "a:::b" (1 + 2) ↑"a:::b".length) 0 0 #[] = #[":b"] := by decide +kernel
    rw [he] at hs
  · exact hc
  · rw [ensures_2 hc, hi]; decide
  · rw [hs]; rfl
  · rw [hs]; rfl

prove_correct spotNoCrate by
  velvet_vcgen [spotNoCrate]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hi : JSString.indexOf "::a" "::" = 0 := by decide +kernel
    have hc : a.crate = false := by
      cases h : a.crate
      · rfl
      · have := ensures_1.mp h; rw [hi] at this; exact absurd this (by decide)
  · exact hc
  · exact (ensures_7 (by simp [hc])).1
  · exact (ensures_7 (by simp [hc])).2

prove_correct spotAtomEnd by
  velvet_vcgen [spotAtomEnd]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  have hl : ("a b" : String).length = 3 := by decide
  generalize a.at = x at ensures_1 ensures_2 ensures_3 ensures_4 ⊢
  have : x ≤ 3 := by omega
  interval_cases x
  · rcases ensures_4 with h | h <;> exact absurd h (by decide)
  · rfl
  · exact absurd (ensures_3 1 (by omega) (by omega)) (by decide)
  · exact absurd (ensures_3 1 (by omega) (by omega)) (by decide)

prove_correct spotBlankStep by
  velvet_vcgen [spotBlankStep]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    have hp : a.problem = "" := by
      rcases ensures_1 with h | h | h | h | h
      · exact h
      · exact absurd (ensures_9 h).1 (by decide)
      · exact absurd (ensures_10 h).1 (by decide)
      · exact absurd (ensures_11 h).1 (by decide)
      · exact absurd (ensures_12 h).2.2.1 (by decide)
    have hk : a.kind = "blank" := by
      rcases ensures_2 hp with h | h | h | h | h
      · exact h
      · exact absurd (ensures_5 hp h).1 (by decide)
      · exact absurd (ensures_6 hp h).1 (by decide)
      · have hb := ensures_4 hp (by rw [h]; decide)
        exact absurd ((ensures_8 hp h).1 0 (by omega) hb.1).1 (by decide)
      · exact absurd (ensures_7 hp h).1 (by decide)
    obtain ⟨he, hd⟩ := ensures_13 hp hk
  · exact hp
  · exact hk
  · exact he
  · exact hd
  · exact ensures_15 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotStrayCloseStep by
  velvet_vcgen [spotStrayCloseStep]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    have hp : a.problem = "unbalanced" := by
      rcases ensures_1 with h | h | h | h | h
      · rcases ensures_2 h with hk | hk | hk | hk | hk
        · exact absurd (ensures_3 h hk) (by decide)
        · exact absurd (ensures_5 h hk).1 (by decide)
        · exact absurd (ensures_6 h hk).2.2 (by omega)
        · have hb := ensures_4 h (by rw [hk]; decide)
          exact absurd ((ensures_8 h hk).1 1 (by omega) hb.1).1 (by decide)
        · exact absurd (ensures_7 h hk).1 (by decide)
      · exact h
      · exact absurd (ensures_10 h).1 (by decide)
      · exact absurd (ensures_11 h).1 (by decide)
      · exact absurd (ensures_12 h).2.2.2.2.1 (by decide)
    obtain ⟨hk, he, hd⟩ := ensures_14 (by rw [hp]; decide)
  · exact hp
  · exact hk
  · exact he
  · exact hd
  · exact ensures_15 (by rw [hp]; decide) (by rw [hp]; decide)

prove_correct spotEscapes by
  velvet_vcgen [spotEscapes]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals rw [ensures_4]; decide +kernel

prove_correct spotSurrogateEscape by
  velvet_vcgen [spotSurrogateEscape]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals rw [ensures_4]; decide +kernel

prove_correct spotClosure by
  velvet_vcgen [spotClosure]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals
    have hm : Pure.markOf "closure%2" = "closure%" := by decide +kernel
    have hd : Pure.digitRunEnd "closure%2" 8 = 9 := by decide +kernel
    have hk : a.kind = "unnamed" := (ensures_12 (by rw [hm]; decide)).1.mpr (by rw [hm, show ("closure%" : String).length = 8 by decide, hd]; decide)
  · exact hk
  · exact (ensures_5 hk).1
  · have := (ensures_13 hk); rw [hm] at this; simpa using this

prove_correct spotUppercaseDigit by
  velvet_vcgen [spotUppercaseDigit]
  all_goals expose_names
  all_goals unfold Pure.spotUppercaseDigit; decide +kernel

prove_correct spotTabAfterAtom by
  velvet_vcgen [spotTabAfterAtom]
  all_goals expose_names
  all_goals try exact termination_semantics
  all_goals try decide
  all_goals
    try simp only [VirRules.natCast_int, Nat.cast_zero] at *
    have hl : ("a\t" : String).length = 2 := by decide
    have hpo : a.problem ≠ "unbalanced" ∧ a.problem ≠ "string-char" ∧ a.problem ≠ "string-end" ∧ a.problem ≠ "atom-char" := by
      refine ⟨fun h => ?_, fun h => ?_, fun h => ?_, fun h => ?_⟩
      · obtain ⟨-, -, h1, h2, -⟩ := ensures_19 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_20 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, -⟩ := ensures_21 h
        generalize a.at = x at h1 h2
        have : x < 2 := by omega
        interval_cases x <;> exact absurd h2 (by decide)
      · obtain ⟨h1, h2, h3, -, -, -, h7, h8⟩ := ensures_22 h
        generalize a.at = x at h1 h2 h3 h7 h8
        generalize a.bad = y at h1 h2 h7 h8
        have : y < 2 := by omega
        interval_cases y <;> interval_cases x
        all_goals first
          | exact absurd h3 (by decide)
          | (rcases h8 with ⟨he, h8⟩ | h8 <;> first | omega | exact absurd h8 (by decide))
    have h0 : 0 < a.kinds.size := by
      rcases Nat.eq_zero_or_pos a.kinds.size with h | h
      · exfalso
        rcases ensures_6 with hp | hp | hp | hp | hp | hp
        · have := (ensures_7 hp h).2 0 (by omega) (by omega); exact absurd this (by decide)
        · exact hpo.1 hp
        · exact hpo.2.1 hp
        · exact hpo.2.2.1 hp
        · exact hpo.2.2.2 hp
        · exact absurd (ensures_18 hp).2.1 (by omega)
      · exact h
    obtain ⟨hz, hb, he⟩ := ensures_8 0 h0
    obtain ⟨s, hs0, hsn⟩ := VirRules.token_start a 2 0 hz hb he (by have := ensures_2; rw [hl] at this; exact this)
    have hf := VirRules.token_first "a\t" a 0 s h0 hs0 hb ensures_24 ensures_25 ensures_26 ensures_27
    have hs : s = 0 := by
      rcases Nat.eq_zero_or_pos s with hz | hz
      · exact hz
      · exact absurd (ensures_9 h0 0 (by omega) (by rw [hs0]; exact_mod_cast hz)) (by decide)
    subst hs
    have hk : a.kinds[0]! = "atom" := by
      rcases hf with ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩ | ⟨hk, hc⟩
      · exact absurd hc (by decide)
      · exact absurd hc (by decide)
      · exact absurd hc (by decide)
      · exact hk
    have hd : a.depths[0]! = 0 := (ensures_14 h0).2.2 (by rw [hk]; decide)
    have hE : a.ends[0]! = 1 := by
      have hin := ensures_27 0 h0 hk
      rcases Int.lt_or_le 1 a.ends[0]! with hE | hE
      · exact absurd (hin 1 (by rw [hs0]; decide) (by exact_mod_cast hE)).1 (by decide)
      · omega
    have hsz : a.kinds.size = 1 := by
      rcases Nat.lt_or_ge 1 a.kinds.size with h | h
      · have := ensures_16 0 h; omega
      · omega
    have hp : a.problem = "" := by
      rcases ensures_6 with h | h | h | h | h | h
      · exact h
      · exact absurd h hpo.1
      · exact absurd h hpo.2.1
      · exact absurd h hpo.2.2.1
      · exact absurd h hpo.2.2.2
      · have := (ensures_18 h).2.2; rw [hsz] at this; simp at this; omega
  · exact hp
  · exact hsz
  · have := ensures_13 hp h0; rw [hsz] at this; simp at this; omega
