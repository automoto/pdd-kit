import «comment-rules.def»

set_option velvet.semantics.termination "total"

prove_correct evenBefore by
  velvet_vcgen [evenBefore] with finish

prove_correct breakAt by
  velvet_vcgen [breakAt] with finish

prove_correct wordEnd by
  velvet_vcgen [wordEnd] with finish

/-! lineEnd's loops: the backticks counted one character at a time, and the word ends read from where each loop stops. -/

theorem eb_zero (t : String) : Pure.evenBefore t 0 = true := by
  rw [Pure.evenBefore]; simp

theorem eb_step (t : String) (i : Nat) :
    Pure.evenBefore t (i + 1) = (if JSString.slice t (↑i) (↑i + 1) = "`" then !Pure.evenBefore t i else Pure.evenBefore t i) := by
  rw [Pure.evenBefore]; simp

theorem eb_past_break (t : String) (e : Nat) (h : Pure.breakAt t e = true) : Pure.evenBefore t (e + 1) = Pure.evenBefore t e := by
  unfold Pure.breakAt at h; simp at h; rw [eb_step]; simp [h.2.1]

theorem stop_iff (t : String) (i : Nat) (e : Bool) (he : e = Pure.evenBefore t i) :
    ((decide (t.length ≤ i) || decide (JSString.slice t (↑i) (↑i + 1) = " ") && e) = true ↔ t.length ≤ i ∨ Pure.breakAt t i = true) := by
  subst he; unfold Pure.breakAt; by_cases h : t.length ≤ i <;> simp [h]; omega

theorem we_here (t : String) (i : Nat) (hi : i ≤ t.length) (h : t.length ≤ i ∨ Pure.breakAt t i = true) : Pure.wordEnd t i = i := by
  rcases h with h | h
  · rw [Pure.wordEnd]; simp [h]; omega
  · have hl : i < t.length := by unfold Pure.breakAt at h; simp at h; exact h.1
    rw [Pure.wordEnd]; simp [show ¬ (t.length ≤ i) by omega, h]

theorem we_step (t : String) (i : Nat) (h : ¬ (t.length ≤ i ∨ Pure.breakAt t i = true)) : Pure.wordEnd t i = Pure.wordEnd t (i + 1) := by
  simp only [not_or, Bool.not_eq_true] at h
  rw [Pure.wordEnd]; simp [show ¬ (t.length ≤ i) by omega, h.2]

set_option maxHeartbeats 2000000 in
prove_correct lineEnd by
  velvet_vcgen [lineEnd] with (expose_names; try finish)
  all_goals first
    -- No backtick before the text's start.
    | (rw [eb_zero])
    -- Past a line's break, a space: the count is the one before it.
    | (have hb : Pure.breakAt text «end» = true := by
         rcases invariant_10 with h | h
         · omega
         · exact h
       first
         | (rw [eb_past_break text «end» hb]; exact invariant_11)
         | (apply stop_iff; rw [eb_past_break text «end» hb]; exact invariant_11))
    -- Whether a loop stops: at the end of the text, or at a space outside any code span.
    | (apply stop_iff; assumption)
    -- Where the first word stops is where it ends.
    | (right; rw [← invariant_6, we_here text i invariant_4 (invariant_7.mp (by simpa using h_done_with_1))])
    | (rw [← invariant_6, we_here text i invariant_4 (invariant_7.mp (by simpa using h_done_with_1))])
    -- The next word would take the line past 120 characters: the line ends here.
    | (right; rw [← invariant_16, we_here text next invariant_14 (invariant_17.mp (by simpa using h_done_with_2))]; exact if_cond)
    -- A character inside a word: the word ends where it ended from the one before.
    | (rw [← invariant_6]; exact (we_step text i (fun h => by have := invariant_7.mpr h; simp_all)).symm)
    | (rw [← invariant_16]; exact (we_step text next (fun h => by have := invariant_17.mpr h; simp_all)).symm)
    -- One more character counted: a backtick turns the count, anything else keeps it.
    | (rw [eb_step]; simp_all)
    | (apply stop_iff; rw [eb_step]; simp_all)

/-! The spots: lineEnd's contract allows one end only, so each spot's end is the one that meets it. -/

theorem we_le (t : String) (q : Nat) (hq : q = t.length ∨ Pure.breakAt t q = true) : ∀ i, i ≤ q → Pure.wordEnd t i ≤ q := by
  have hql : q ≤ t.length := by
    rcases hq with h | h
    · omega
    · unfold Pure.breakAt at h; simp at h; omega
  intro i hi
  induction h : q - i generalizing i with
  | zero =>
    have : i = q := by omega
    subst this
    rw [we_here t i hql (hq.imp (fun h => by omega) id)]
  | succ n ih =>
    by_cases hb : Pure.breakAt t i = true
    · rw [we_here t i (by omega) (Or.inr hb)]; omega
    · rw [we_step t i (by simp only [not_or]; exact ⟨by omega, hb⟩)]
      exact ih (i + 1) (by omega) (by omega)

theorem line_unique (t : String) (s r q : Nat)
    (r1 : r = t.length ∨ Pure.breakAt t r = true) (r2 : Pure.wordEnd t s ≤ r) (r3 : r ≤ s + 117 ∨ r = Pure.wordEnd t s)
    (r4 : r = t.length ∨ Pure.wordEnd t (r + 1) > s + 117)
    (q1 : q = t.length ∨ Pure.breakAt t q = true) (q2 : Pure.wordEnd t s ≤ q) (q3 : q ≤ s + 117 ∨ q = Pure.wordEnd t s)
    (q4 : q = t.length ∨ Pure.wordEnd t (q + 1) > s + 117) : r = q := by
  have len : ∀ p : Nat, (p = t.length ∨ Pure.breakAt t p = true) → p ≤ t.length := by
    intro p hp; rcases hp with h | h
    · omega
    · unfold Pure.breakAt at h; simp at h; omega
  have hr := len r r1
  have hq := len q q1
  rcases Nat.lt_trichotomy r q with h | h | h
  · have hw := we_le t q q1 (r + 1) (by omega)
    rcases r4 with r4 | r4
    · omega
    · rcases q3 with q3 | q3 <;> omega
  · exact h
  · have hw := we_le t r r1 (q + 1) (by omega)
    rcases q4 with q4 | q4
    · omega
    · rcases r3 with r3 | r3 <;> omega

prove_correct spotFits by
  velvet_vcgen [spotFits] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "a b c" 0 a 5 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])

prove_correct spotNextWordWouldNotFit by
  velvet_vcgen [spotNextWordWouldNotFit] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx yyyyyyyyyyyyyyyyyyyy z" 0 a 100 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])

prove_correct spotLongWord by
  velvet_vcgen [spotLongWord] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww v" 0 a 130 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])

prove_correct spotCodeSpanWhole by
  velvet_vcgen [spotCodeSpanWhole] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx `a b`" 0 a 112 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])

prove_correct spotCodeSpanFits by
  velvet_vcgen [spotCodeSpanFits] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx `a b` c" 0 a 116 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])

prove_correct spotFromStart by
  velvet_vcgen [spotFromStart] with (expose_names; try finish)
  all_goals first
    | (decide +kernel)
    | (have h := line_unique "a b" 2 a 3 ensures_1 ensures_2 ensures_3 ensures_4
         (by decide +kernel) (by decide +kernel) (by decide +kernel) (by decide +kernel)
       simp [h])
