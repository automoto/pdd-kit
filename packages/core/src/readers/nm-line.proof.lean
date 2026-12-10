import «nm-line.def»
import «nm-line.spec»
import Mathlib.Tactic.IntervalCases

set_option velvet.semantics.termination "total"

prove_correct isStrongLetter by
  velvet_vcgen [isStrongLetter] with finish [Pure.isStrongLetter]

prove_correct isWeakLetter by
  velvet_vcgen [isWeakLetter] with finish [Pure.isWeakLetter]

prove_correct isUndefinedLetter by
  velvet_vcgen [isUndefinedLetter] with finish [Pure.isUndefinedLetter]

prove_correct isLocalLetter by
  velvet_vcgen [isLocalLetter] with finish [Pure.isLocalLetter]

prove_correct isNmLetter by
  velvet_vcgen [isNmLetter] with finish [Pure.isNmLetter]

prove_correct symbolClass by
  velvet_vcgen [symbolClass] with (expose_names; try finish)
  all_goals
    unfold Pure.symbolClass
    by_cases h1 : Pure.isStrongLetter c = true <;> by_cases h2 : Pure.isWeakLetter c = true <;>
      by_cases h3 : Pure.isUndefinedLetter c = true <;> by_cases h4 : Pure.isLocalLetter c = true <;>
      simp_all [Pure.isStrongLetter, Pure.isWeakLetter, Pure.isUndefinedLetter, Pure.isLocalLetter]
  all_goals
    first
      | (rcases h1 with h | h | h | h | h | h | h <;> subst h <;> simp_all)
      | (rcases h2 with h | h | h | h <;> subst h <;> simp_all)
      | (rcases h3 with h | h | h <;> subst h <;> simp_all)

prove_correct isHexDigit by
  velvet_vcgen [isHexDigit] with finish [Pure.isHexDigit]

set_option maxHeartbeats 1000000 in
prove_correct readPosixLine by
  velvet_vcgen [readPosixLine] with (expose_names; try finish)
  all_goals
    have hn : (JSString.slice line ↑«at» ↑«end»).length = «end» - «at» :=
      NmLine.length_slice line «at» «end» invariant_3 invariant_4
    have e1 : ((«at» : Int) + ((«end» - «at» : Nat) : Int)) = («end» : Int) := by omega
    have e1n : «at» + («end» - «at») = «end» := by omega
    simp only [hn, e1, e1n] at *
    try (
      rw [NmLine.length_slice_int line ((«end» : Int) + 3) (valueEnd : Int) (by omega) (by omega) (by omega)] at *
      have e2 : ((«end» : Int) + 3 + (((valueEnd : Int) - ((«end» : Int) + 3)).toNat : Int)) = (valueEnd : Int) := by omega
      have e2' : ((«end» : Int) + 4 + (((valueEnd : Int) - ((«end» : Int) + 3)).toNat : Int)) = (valueEnd : Int) + 1 := by omega
      have e2'' : ((«end» : Int) + 5 + (((valueEnd : Int) - ((«end» : Int) + 3)).toNat : Int)) = (valueEnd : Int) + 2 := by omega
      have e2n : «end» + 3 + ((valueEnd : Int) - ((«end» : Int) + 3)).toNat = valueEnd := by omega
      have e2n' : «end» + 4 + ((valueEnd : Int) - ((«end» : Int) + 3)).toNat = valueEnd + 1 := by omega
      simp only [e2, e2', e2'', e2n, e2n'] at *)
    try (
      rw [NmLine.length_slice_int line ((valueEnd : Int) + 1) (sizeEnd : Int) (by omega) (by omega) (by omega)] at *
      have e3 : ((valueEnd : Int) + 1 + (((sizeEnd : Int) - ((valueEnd : Int) + 1)).toNat : Int)) = (sizeEnd : Int) := by omega
      have e3' : ((valueEnd : Int) + 2 + (((sizeEnd : Int) - ((valueEnd : Int) + 1)).toNat : Int)) = (sizeEnd : Int) + 1 := by omega
      have e3n : valueEnd + 1 + ((sizeEnd : Int) - ((valueEnd : Int) + 1)).toNat = sizeEnd := by omega
      simp only [e3, e3', e3n] at *)
    try omega
    try assumption
  all_goals
    first
      -- The hex digit flags: the loop's test is the hex digit rule.
      | (rw [Bool.and_eq_true, decide_eq_true_eq]
         unfold Pure.isHexDigit
         rw [decide_eq_true_eq]
         first | rw [ensures_1] | rw [ensures_1_1] | rw [ensures_1_2])
      -- The name ends at a space or at the line's end.
      | (simp only [Bool.and_eq_true, decide_eq_true_eq, not_and, not_not] at h_done_with_1
         by_cases h : «end» < line.length
         · exact Or.inr (h_done_with_1 h)
         · exact Or.inl (by omega))
      -- The value is the hex digits after the space after the letter, all of them.
      | (intro _ _
         refine ⟨invariant_7, trivial, ?_, ?_⟩
         · intro k hk
           rw [NmLine.slice_slice_int line (↑«end» + 3) ↑valueEnd k (by omega) (by omega)]
           have := invariant_8 («end» + 3 + k) (by omega) (by omega)
           push_cast at this
           exact this
         · by_cases h : valueEnd < line.length
           · exact Or.inr (fun hx => h_done_with_2 (invariant_9.mpr ⟨h, hx⟩))
           · exact Or.inl (by omega))
      -- The size is the hex digits after the space after the value, all of them.
      | (intro _ _ _
         refine ⟨invariant_11, trivial, ?_, ?_⟩
         · intro k hk
           rw [NmLine.slice_slice_int line (↑valueEnd + 1) ↑sizeEnd k (by omega) (by omega)]
           have := invariant_12 (valueEnd + 1 + k) (by omega) (by omega)
           push_cast at this
           exact this
         · by_cases h : sizeEnd < line.length
           · exact Or.inr (fun hx => h_done_with_3 (invariant_13.mpr ⟨h, hx⟩))
           · exact Or.inl (by omega))
      -- A branch the line's characters didn't take.
      | (intro h1 h2
         exfalso
         simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
         exact if_cond ⟨h1, h2⟩)
      | (intro h1 h2 h3
         exfalso
         simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
         exact if_cond_1 ⟨⟨h1, h2⟩, h3⟩)
      | (intro h
         exfalso
         simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
         exact h if_cond)
      | (intro h
         exfalso
         simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
         obtain ⟨⟨h1, h2⟩, h3⟩ := if_cond_1
         exact h ⟨h1, h2, h3⟩)
      | skip
  all_goals
    intros
    have hb := NmLine.forall_range (fun k => JSString.slice line (↑k) (↑k + 1) = " ") _ i line.length
      invariant_14 ‹¬i < line.length›
    rw [hb] at invariant_15
    simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at *
    split_ifs at invariant_15
    all_goals
      have hUN := NmLine.undefined_nm (JSString.slice line (↑«end» + 1) (↑«end» + 2))
      simp only [← NmLine.nm_iff, ← NmLine.undef_iff] at *
      try simp only [ensures_1_3]
      try simp only [ensures_1_2]
      try simp only [ensures_1_1]
      try simp only [ensures_1]
      rw [invariant_15]
      have h0 : (0 < «end» - «at») ↔ («at» < «end») := by omega
      rw [h0]
      try (have hl : «end» + 2 ≤ line.length := by have := if_cond.1; omega)
      first
        -- The size was read only after a value.
        | (exfalso; exact if_cond_1.1.1 ‹_›)
        -- A line with a value is a symbol when its name, letter and trailing spaces are.
        | (constructor
           · rintro ⟨⟨⟨⟨hA, -⟩, hN⟩, hB⟩, -⟩
             exact ⟨hA, hN, hB⟩
           · rintro ⟨hA, hN, hB⟩
             exact ⟨⟨⟨⟨hA, hl⟩, hN⟩, hB⟩, Or.inl (by assumption)⟩)
        -- A line with no value is a symbol only when the object needs it.
        | (constructor
           · rintro ⟨⟨⟨⟨hA, hE⟩, -⟩, hB⟩, hU⟩
             refine ⟨hA, hE, ?_, hB⟩
             rcases hU with hU | hU
             · exact absurd (by assumption) hU
             · exact hU
           · rintro ⟨hA, hE, hU, hB⟩
             exact ⟨⟨⟨⟨hA, hE⟩, hUN hU⟩, hB⟩, Or.inr hU⟩)

prove_correct spotStrongT by
  velvet_vcgen [spotStrongT] with (expose_names; try finish)
  unfold Pure.spotStrongT Pure.symbolClass
  decide

prove_correct spotWeakW by
  velvet_vcgen [spotWeakW] with (expose_names; try finish)
  unfold Pure.spotWeakW Pure.symbolClass
  decide

prove_correct spotUndefinedWeakReference by
  velvet_vcgen [spotUndefinedWeakReference] with (expose_names; try finish)
  unfold Pure.spotUndefinedWeakReference Pure.symbolClass
  decide

prove_correct spotLocalT by
  velvet_vcgen [spotLocalT] with (expose_names; try finish)
  unfold Pure.spotLocalT Pure.symbolClass
  decide

prove_correct spotIndirectUnknown by
  velvet_vcgen [spotIndirectUnknown] with (expose_names; try finish)
  unfold Pure.spotIndirectUnknown Pure.symbolClass
  decide

prove_correct spotUniqueUnknown by
  velvet_vcgen [spotUniqueUnknown] with (expose_names; try finish)
  unfold Pure.spotUniqueUnknown Pure.symbolClass
  decide

prove_correct spotTwoLettersUnknown by
  velvet_vcgen [spotTwoLettersUnknown] with (expose_names; try finish)
  unfold Pure.spotTwoLettersUnknown Pure.symbolClass
  decide

prove_correct spotDefinedLine by
  velvet_vcgen [spotDefinedLine] with (expose_names; try finish)
  all_goals
    have hL : ("strong_fn T 0 f").length = 15 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 9 := by
        rcases Nat.lt_trichotomy a.name.length 9 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 9 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "strong_fn" := by rw [ensures_5]; decide
        have hletter : a.letter = "T" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 1 := by
          have : a.value.length ≤ 3 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 1 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "0" := by rw [hvs]; decide
          obtain ⟨hsb, hss, hsh, hse⟩ := ensures_11 (by simp [hvalue]) (by decide) (by decide)
          have hs : a.size.length = 1 := by
            have : a.size.length ≤ 1 := by omega
            interval_cases hx : a.size.length
            all_goals first
              | rfl
              | (exfalso; rcases hse with h | h <;> first | omega | exact h (by decide))
              | (exfalso; have h := hsh 1 (by omega); rw [hss] at h; revert h; decide)
          simp only [hs] at *
          all_goals
            have hsize : a.size = "f" := by rw [hss]; decide
            have hok : a.ok = true := by
              rw [ensures_15 (by simp [hsize])]
              rw [hletter]
              refine ⟨by omega, ?_⟩
              decide
            first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotWholeValue by
  velvet_vcgen [spotWholeValue] with (expose_names; try finish)
  all_goals
    have hL : ("weak_fn W 1e f").length = 14 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 7 := by
        rcases Nat.lt_trichotomy a.name.length 7 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 7 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "weak_fn" := by rw [ensures_5]; decide
        have hletter : a.letter = "W" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 2 := by
          have : a.value.length ≤ 4 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 2 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "1e" := by rw [hvs]; decide
          obtain ⟨hsb, hss, hsh, hse⟩ := ensures_11 (by simp [hvalue]) (by decide) (by decide)
          have hs : a.size.length = 1 := by
            have : a.size.length ≤ 1 := by omega
            interval_cases hx : a.size.length
            all_goals first
              | rfl
              | (exfalso; rcases hse with h | h <;> first | omega | exact h (by decide))
              | (exfalso; have h := hsh 1 (by omega); rw [hss] at h; revert h; decide)
          simp only [hs] at *
          all_goals
            have hsize : a.size = "f" := by rw [hss]; decide
            have hok : a.ok = true := by
              rw [ensures_15 (by simp [hsize])]
              rw [hletter]
              refine ⟨by omega, ?_⟩
              decide
            first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotUndefinedPadded by
  velvet_vcgen [spotUndefinedPadded] with (expose_names; try finish)
  all_goals
    have hL : ("undef_fn U         ").length = 19 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 8 := by
        rcases Nat.lt_trichotomy a.name.length 8 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 8 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "undef_fn" := by rw [ensures_5]; decide
        have hletter : a.letter = "U" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 0 := by
          have : a.value.length ≤ 8 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 0 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "" := by rw [hvs]; decide
          have hsize : a.size = "" := ensures_12 (by first | simp [hvalue] | decide)
          have hok : a.ok = true := by
            rw [ensures_13 hvalue]
            rw [hletter]
            refine ⟨by omega, ?_⟩
            decide
          first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotUndefinedZeros by
  velvet_vcgen [spotUndefinedZeros] with (expose_names; try finish)
  all_goals
    have hL : ("undef_fn U 0 0").length = 14 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 8 := by
        rcases Nat.lt_trichotomy a.name.length 8 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 8 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "undef_fn" := by rw [ensures_5]; decide
        have hletter : a.letter = "U" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 1 := by
          have : a.value.length ≤ 3 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 1 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "0" := by rw [hvs]; decide
          obtain ⟨hsb, hss, hsh, hse⟩ := ensures_11 (by simp [hvalue]) (by decide) (by decide)
          have hs : a.size.length = 1 := by
            have : a.size.length ≤ 1 := by omega
            interval_cases hx : a.size.length
            all_goals first
              | rfl
              | (exfalso; rcases hse with h | h <;> first | omega | exact h (by decide))
              | (exfalso; have h := hsh 1 (by omega); rw [hss] at h; revert h; decide)
          simp only [hs] at *
          all_goals
            have hsize : a.size = "0" := by rw [hss]; decide
            have hok : a.ok = true := by
              rw [ensures_15 (by simp [hsize])]
              rw [hletter]
              refine ⟨by omega, ?_⟩
              decide
            first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotLeadingSpaces by
  velvet_vcgen [spotLeadingSpaces] with (expose_names; try finish)
  all_goals
    have hL : ("  f T 10").length = 8 := by decide
    simp only [hL] at *
    have hat : a.at = 2 := by
      rcases Nat.lt_trichotomy a.at 2 with h | h | h
      · exfalso
        rcases ensures_3 with h3 | h3
        · omega
        · interval_cases hx : a.at <;> exact h3 (by decide)
      · exact h
      · exact absurd (ensures_2 2 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 1 := by
        rcases Nat.lt_trichotomy a.name.length 1 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 3 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "f" := by rw [ensures_5]; decide
        have hletter : a.letter = "T" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 2 := by
          have : a.value.length ≤ 2 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 2 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "10" := by rw [hvs]; decide
          have hsize : a.size = "" := ensures_12 (by first | simp [hvalue] | decide)
          have hok : a.ok = true := by
            rw [ensures_14 (by simp [hvalue]) hsize]
            rw [hletter]
            refine ⟨by omega, ?_⟩
            decide
          first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotDefinitionWithoutValue by
  velvet_vcgen [spotDefinitionWithoutValue] with (expose_names; try finish)
  all_goals
    have hL : ("weak_fn W").length = 9 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 7 := by
        rcases Nat.lt_trichotomy a.name.length 7 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 7 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "weak_fn" := by rw [ensures_5]; decide
        have hletter : a.letter = "W" := by rw [ensures_8]; decide
        have hvalue : a.value = "" := ensures_10 (by decide)
        simp only [hvalue] at *
        all_goals
          have hsize : a.size = "" := ensures_12 (by first | simp [hvalue] | decide)
          have hok : a.ok = false := by
            rw [Bool.eq_false_iff]
            rw [ne_eq, ensures_13 hvalue, hletter]
            decide
          first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotUndocumentedLetter by
  velvet_vcgen [spotUndocumentedLetter] with (expose_names; try finish)
  all_goals
    have hL : ("f Z 0 0").length = 7 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 1 := by
        rcases Nat.lt_trichotomy a.name.length 1 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 1 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "f" := by rw [ensures_5]; decide
        have hletter : a.letter = "Z" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 1 := by
          have : a.value.length ≤ 3 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 1 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "0" := by rw [hvs]; decide
          obtain ⟨hsb, hss, hsh, hse⟩ := ensures_11 (by simp [hvalue]) (by decide) (by decide)
          have hs : a.size.length = 1 := by
            have : a.size.length ≤ 1 := by omega
            interval_cases hx : a.size.length
            all_goals first
              | rfl
              | (exfalso; rcases hse with h | h <;> first | omega | exact h (by decide))
              | (exfalso; have h := hsh 1 (by omega); rw [hss] at h; revert h; decide)
          simp only [hs] at *
          all_goals
            have hsize : a.size = "0" := by rw [hss]; decide
            have hok : a.ok = false := by
              rw [Bool.eq_false_iff]
              rw [ne_eq, ensures_15 (by simp [hsize]), hletter]
              decide
            first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotNameWithSpaces by
  velvet_vcgen [spotNameWithSpaces] with (expose_names; try finish)
  all_goals
    have hL : ("name with spaces T 0 0").length = 22 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 4 := by
        rcases Nat.lt_trichotomy a.name.length 4 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 4 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "name" := by rw [ensures_5]; decide
        have hletter : a.letter = "w" := by rw [ensures_8]; decide
        have hvalue : a.value = "" := ensures_10 (by decide)
        simp only [hvalue] at *
        all_goals
          have hsize : a.size = "" := ensures_12 (by first | simp [hvalue] | decide)
          have hok : a.ok = false := by
            rw [Bool.eq_false_iff]
            rw [ne_eq, ensures_13 hvalue, hletter]
            decide
          first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize

prove_correct spotTextAfterValue by
  velvet_vcgen [spotTextAfterValue] with (expose_names; try finish)
  all_goals
    have hL : ("f T 0 zz").length = 8 := by decide
    simp only [hL] at *
    have hat : a.at = 0 := by
      rcases Nat.lt_trichotomy a.at 0 with h | h | h
      · omega
      · exact h
      · exact absurd (ensures_2 0 h) (by decide)
    simp only [hat] at *
    all_goals
      have hn : a.name.length = 1 := by
        rcases Nat.lt_trichotomy a.name.length 1 with h | h | h
        · exfalso
          rcases ensures_7 with h7 | h7
          · omega
          · interval_cases hx : a.name.length <;> exact absurd h7 (by decide)
        · exact h
        · exact absurd (by decide) (ensures_6 1 (by omega) (by omega))
      simp only [hn] at *
      all_goals
        have hname : a.name = "f" := by rw [ensures_5]; decide
        have hletter : a.letter = "T" := by rw [ensures_8]; decide
        obtain ⟨hvb, hvs, hvh, hve⟩ := ensures_9 (by decide) (by decide)
        have hv : a.value.length = 1 := by
          have : a.value.length ≤ 4 := by omega
          interval_cases hx : a.value.length
          all_goals first
            | rfl
            | (exfalso; rcases hve with h | h <;> first | omega | exact h (by decide))
            | (exfalso; have h := hvh 1 (by omega); rw [hvs] at h; revert h; decide)
        simp only [hv] at *
        all_goals
          have hvalue : a.value = "0" := by rw [hvs]; decide
          obtain ⟨hsb, hss, hsh, hse⟩ := ensures_11 (by simp [hvalue]) (by decide) (by decide)
          have hs : a.size.length = 0 := by
            have : a.size.length ≤ 2 := by omega
            interval_cases hx : a.size.length
            all_goals first
              | rfl
              | (exfalso; rcases hse with h | h <;> first | omega | exact h (by decide))
              | (exfalso; have h := hsh 0 (by omega); rw [hss] at h; revert h; decide)
          simp only [hs] at *
          all_goals
            have hsize : a.size = "" := by rw [hss]; decide
            have hok : a.ok = false := by
              rw [Bool.eq_false_iff]
              rw [ne_eq, ensures_14 (by simp [hvalue]) hsize, hletter]
              decide
            first | exact hok | exact hat | exact hname | exact hletter | exact hvalue | exact hsize
