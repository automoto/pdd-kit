import «gate-file-rules.def»

set_option velvet.semantics.termination "total"

prove_correct crlfAsLf by
  velvet_vcgen [crlfAsLf] with finish

/-- Past the end of the text, nothing is left to read. -/
theorem crlfAsLf_end (s : String) (i : Nat) (h : ¬i < s.length) : Pure.crlfAsLf s i = "" := by
  rw [Pure.crlfAsLf]; simp; omega

/-- A CR LF pair at `i` reads as one LF. -/
theorem crlfAsLf_pair (s : String) (i : Nat) (h : i < s.length) (hp : JSString.slice s i (i + 2) = "\r\n") :
    Pure.crlfAsLf s i = "\n" ++ Pure.crlfAsLf s (i + 2) := by
  rw [Pure.crlfAsLf]; simp [hp]; omega

/-- Any other character at `i` reads as itself. -/
theorem crlfAsLf_other (s : String) (i : Nat) (h : i < s.length) (hp : ¬JSString.slice s i (i + 2) = "\r\n") :
    Pure.crlfAsLf s i = JSString.slice s i (i + 1) ++ Pure.crlfAsLf s (i + 1) := by
  rw [Pure.crlfAsLf]; simp [hp]; omega

prove_correct lineEndingsAside by
  velvet_vcgen [lineEndingsAside] with (expose_names; try finish)
  · simp
  · rw [crlfAsLf_end text i h_done_with, String.append_empty] at invariant_1; exact invariant_1
  · rw [crlfAsLf_pair text i h_loop if_cond, ← String.append_assoc] at invariant_1; exact invariant_1
  · rw [crlfAsLf_other text i h_loop if_cond, ← String.append_assoc] at invariant_1; exact invariant_1

prove_correct holdsWritten by
  velvet_vcgen [holdsWritten] with finish

prove_correct gateStanding by
  velvet_vcgen [gateStanding] with (expose_names; try finish)
  all_goals (simp only [Pure.holdsWritten, decide_eq_true_eq] at *; grind)

prove_correct charOf by
  velvet_vcgen [charOf] with finish

prove_correct isTrimmed by
  velvet_vcgen [isTrimmed] with finish

prove_correct servesAt by
  velvet_vcgen [servesAt] with finish

prove_correct isLineBreak by
  velvet_vcgen [isLineBreak] with finish

prove_correct trimmedEndOf by
  velvet_vcgen [trimmedEndOf] with finish

prove_correct lineStartOf by
  velvet_vcgen [lineStartOf] with finish

prove_correct mentionsGateModule by
  velvet_vcgen [mentionsGateModule] with (expose_names; try finish)

prove_correct noQuote by
  velvet_vcgen [noQuote] with (expose_names; try finish)

prove_correct noLineBreak by
  velvet_vcgen [noLineBreak] with (expose_names; try finish)
/-- A comma is no character trim takes off. -/
theorem comma_not_trimmed : Pure.isTrimmed "," = false := by decide

/-- What clearBefore's loop leaves decides its answer: the comma or the start just before the run it walked back over. -/
theorem clearBefore_iff (t : String) (n p a : Nat) (invariant_1 : n ≤ a) (invariant_2 : a ≤ p)
    (invariant_3 : ∀ m, a ≤ m → m < p → Pure.isTrimmed (Pure.charOf t m) = true)
    (h_done_with : a ≤ n ∨ ¬Pure.isTrimmed (Pure.charOf t (a - 1)) = true) :
    (a ≤ n ∨ Pure.charOf t (a - 1) = ",") ↔
      ∃ b, n ≤ b ∧ b ≤ p ∧ (b = n ∨ Pure.charOf t (b - 1) = ",") ∧ ∀ m, b ≤ m → m < p → Pure.isTrimmed (Pure.charOf t m) = true := by
  constructor
  · intro h; exact ⟨a, invariant_1, invariant_2, h.imp_left (fun h' => by omega), invariant_3⟩
  · rintro ⟨b, hb1, hb2, hb3, hb4⟩
    by_contra hne
    simp only [not_or] at hne
    rcases h_done_with with h | h
    · omega
    · rcases Nat.lt_trichotomy b a with hlt | heq | hgt
      · exact h (hb4 (a - 1) (by omega) (by omega))
      · subst heq; rcases hb3 with h3 | h3
        · exact hne.1 (by omega)
        · exact hne.2 h3
      · have htr := invariant_3 (b - 1) (by omega) (by omega)
        rcases hb3 with h3 | h3
        · omega
        · rw [h3, comma_not_trimmed] at htr; exact absurd htr (by decide)

prove_correct clearBefore by
  velvet_vcgen [clearBefore] with (expose_names; try finish)
  all_goals
    subst ensures_1
    rw [← clearBefore_iff t n p a invariant_1 invariant_2 invariant_3 h_done_with]
    simp_all

/-- What clearAfter's loop leaves decides its answer: a comma or the line's end just past the run it walked over. -/
theorem clearAfter_iff (t : String) (q z : Nat) (invariant_1 : q ≤ z) (invariant_2 : z = q ∨ z ≤ t.length)
    (invariant_3 : ∀ m, q ≤ m → m < z → Pure.isTrimmed (Pure.charOf t m) = true ∧ ¬Pure.charOf t m = "\n")
    (h_done_with : t.length ≤ z ∨ ¬Pure.isTrimmed (Pure.charOf t z) = true ∨ Pure.charOf t z = "\n") :
    (z ≤ t.length ∧ (z = t.length ∨ Pure.charOf t z = "," ∨ Pure.charOf t z = "\n")) ↔
      ∃ y, q ≤ y ∧ y ≤ t.length ∧ (y = t.length ∨ Pure.charOf t y = "," ∨ Pure.charOf t y = "\n") ∧
        ∀ m, q ≤ m → m < y → Pure.isTrimmed (Pure.charOf t m) = true ∧ ¬Pure.charOf t m = "\n" := by
  constructor
  · rintro ⟨h1, h2⟩; exact ⟨z, invariant_1, h1, h2, invariant_3⟩
  · rintro ⟨y, hy1, hy2, hy3, hy4⟩
    rcases Nat.lt_trichotomy y z with hlt | heq | hgt
    · have hy := invariant_3 y hy1 hlt
      rcases hy3 with h3 | h3 | h3
      · omega
      · rw [h3, comma_not_trimmed] at hy; exact absurd hy.1 (by decide)
      · exact absurd h3 hy.2
    · subst heq; exact ⟨hy2, hy3⟩
    · have hz := hy4 z invariant_1 hgt
      rcases h_done_with with h | h | h
      · omega
      · exact absurd hz.1 h
      · exact absurd h hz.2

prove_correct clearAfter by
  velvet_vcgen [clearAfter] with (expose_names; try finish)
  all_goals
    subst_vars
    rw [← clearAfter_iff t q z invariant_1 invariant_2 invariant_3 h_done_with]
    simp_all

/-- What namedFrom's loop leaves decides its answer: it stopped on a match, never on an LF or at the end. -/
theorem namedFrom_iff (t : String) (n : Nat) (name : String) (p : Nat) (invariant_1 : n ≤ p)
    (invariant_2 : ∀ m, n ≤ m → m < p → ¬Pure.charOf t m = "\n")
    (invariant_3 : ∀ k, n ≤ k → k < p → ¬(JSString.slice t k (k + name.length) = name ∧
      (∃ a, n ≤ a ∧ a ≤ k ∧ (a = n ∨ Pure.charOf t (a - 1) = ",") ∧ ∀ m, a ≤ m → m < k → Pure.isTrimmed (Pure.charOf t m) = true) ∧
      ∃ z, k + name.length ≤ z ∧ z ≤ t.length ∧ (z = t.length ∨ Pure.charOf t z = "," ∨ Pure.charOf t z = "\n") ∧
        ∀ m, k + name.length ≤ m → m < z → Pure.isTrimmed (Pure.charOf t m) = true ∧ ¬Pure.charOf t m = "\n"))
    (h_done_with : t.length ≤ p ∨ Pure.charOf t p = "\n" ∨ (JSString.slice t p (p + name.length) = name ∧
      (∃ a, n ≤ a ∧ a ≤ p ∧ (a = n ∨ Pure.charOf t (a - 1) = ",") ∧ ∀ m, a ≤ m → m < p → Pure.isTrimmed (Pure.charOf t m) = true) ∧
      ∃ z, p + name.length ≤ z ∧ z ≤ t.length ∧ (z = t.length ∨ Pure.charOf t z = "," ∨ Pure.charOf t z = "\n") ∧
        ∀ m, p + name.length ≤ m → m < z → Pure.isTrimmed (Pure.charOf t m) = true ∧ ¬Pure.charOf t m = "\n")) :
    (p < t.length ∧ ¬Pure.charOf t p = "\n") ↔
      ∃ k, n ≤ k ∧ k < t.length ∧ (∀ m, n ≤ m → m ≤ k → ¬Pure.charOf t m = "\n") ∧ JSString.slice t k (k + name.length) = name ∧
        (∃ a, n ≤ a ∧ a ≤ k ∧ (a = n ∨ Pure.charOf t (a - 1) = ",") ∧ ∀ m, a ≤ m → m < k → Pure.isTrimmed (Pure.charOf t m) = true) ∧
        ∃ z, k + name.length ≤ z ∧ z ≤ t.length ∧ (z = t.length ∨ Pure.charOf t z = "," ∨ Pure.charOf t z = "\n") ∧
          ∀ m, k + name.length ≤ m → m < z → Pure.isTrimmed (Pure.charOf t m) = true ∧ ¬Pure.charOf t m = "\n" := by
  constructor
  · rintro ⟨hlt, hnl⟩
    rcases h_done_with with h | h | ⟨hs, ha, hz⟩
    · omega
    · exact absurd h hnl
    · refine ⟨p, invariant_1, hlt, ?_, hs, ha, hz⟩
      intro m hm1 hm2
      rcases Nat.lt_or_ge m p with h' | h'
      · exact invariant_2 m hm1 h'
      · obtain rfl : m = p := by omega
        exact hnl
  · rintro ⟨k, hk1, hk2, hk3, hs, ha, hz⟩
    rcases Nat.lt_or_ge k p with hlt | hge
    · exact absurd ⟨hs, ha, hz⟩ (invariant_3 k hk1 hlt)
    · exact ⟨by omega, hk3 p invariant_1 hge⟩

prove_correct namedFrom by
  velvet_vcgen [namedFrom] with (expose_names; try finish)
  all_goals first
    | (subst_vars
       rw [← namedFrom_iff t n name p invariant_1 invariant_2 invariant_3 h_done_with]
       simp_all; done)
    | (intro k hk1 hk2 ⟨hs, ha, hz⟩
       rcases Nat.lt_or_ge k p with hlt | hge
       · exact invariant_3 k hk1 hlt ⟨hs, ha, hz⟩
       · obtain rfl : k = p := by omega
         first
         | exact if_cond_1 hs
         | (apply if_cond_2
            simp only [Bool.and_eq_true]
            exact ⟨ensures_1_1.mpr ha, ensures_1_2.mpr hz⟩))

prove_correct servesBackend by
  velvet_vcgen [servesBackend] with (expose_names; try finish)
  intro s' hs' hserv hfirst
  have hs : Pure.servesAt t s = true := by
    rcases h_done_with with h | h
    · omega
    · exact h
  obtain rfl : s' = s := by
    rcases Nat.lt_trichotomy s' s with h | h | h
    · exact absurd hserv (invariant_2 s' h)
    · exact h
    · exact absurd hs (hfirst s h)
  exact ensures_1

/-- Where trim takes nothing more off, the first `i` characters end at `i`. -/
theorem trimmedEndOf_stop (t : String) (i : Nat) (h : i = 0 ∨ ¬Pure.isTrimmed (Pure.charOf t (i - 1)) = true) :
    Pure.trimmedEndOf t i = i := by
  rw [Pure.trimmedEndOf]; by_cases h0 : i = 0 <;> simp_all

/-- A character trim takes off at the end goes, and the rest ends where it ends. -/
theorem trimmedEndOf_step (t : String) (i : Nat) (h0 : 0 < i) (h : Pure.isTrimmed (Pure.charOf t (i - 1)) = true) :
    Pure.trimmedEndOf t i = Pure.trimmedEndOf t (i - 1) := by
  rw [Pure.trimmedEndOf]; simp [h, show i ≠ 0 by omega]

/-- Just after an LF, or at the start, a line starts where it is. -/
theorem lineStartOf_stop (t : String) (i : Nat) (h : i = 0 ∨ Pure.charOf t (i - 1) = "\n") :
    Pure.lineStartOf t i = i := by
  rw [Pure.lineStartOf]; by_cases h0 : i = 0 <;> simp_all

/-- Before any other character, the line starts where the line before that character starts. -/
theorem lineStartOf_step (t : String) (i : Nat) (h0 : 0 < i) (h : ¬Pure.charOf t (i - 1) = "\n") :
    Pure.lineStartOf t i = Pure.lineStartOf t (i - 1) := by
  rw [Pure.lineStartOf]; simp [h, show i ≠ 0 by omega]

prove_correct looksRetired by
  velvet_vcgen [looksRetired] with (expose_names; try finish)
  case invariant_2 =>
    subst ensures_1 ensures_1_1
    rw [← invariant_2, trimmedEndOf_step t w h_loop (by simpa using if_cond)]
  case invariant_4 =>
    subst ensures_1
    rw [← invariant_4, lineStartOf_step t l h_loop if_cond]
  all_goals
    intro w' hw' l' hl'
    have hw : (w : Int) = Pure.trimmedEndOf t t.length := by rw [← invariant_2, trimmedEndOf_stop t w h_done_with]
    have hww : w = w' := by have h := hw.trans hw'.symm; exact_mod_cast h
    subst hww
    have hl : (l : Int) = Pure.lineStartOf t w := by rw [← invariant_4, lineStartOf_stop t l h_done_with_1]
    have hll : l = l' := by have h := hl.trans hl'.symm; exact_mod_cast h
    subst hll
    simp only [Bool.and_eq_true, Bool.and_eq_false_iff, Bool.not_eq_eq_eq_not, Bool.not_true, decide_eq_true_eq, decide_eq_false_iff_not, not_not, not_and] at *
    grind

/-- A claim on each index from `a` up to `b` holds when it holds at `a` plus each offset below `b - a`, which `decide` checks. -/
theorem forall_from_below (a b : Nat) (P : Nat → Prop) (h : ∀ k, k < b - a → P (a + k)) :
    ∀ m, a ≤ m → m < b → P m := by
  intro m h1 h2
  have := h (m - a) (by omega)
  rwa [Nat.add_sub_cancel' h1] at this

/-- The same, up to and with `b`. -/
theorem forall_from_upto (a b : Nat) (P : Nat → Prop) (h : ∀ k, k < b + 1 - a → P (a + k)) :
    ∀ m, a ≤ m → m ≤ b → P m := by
  intro m h1 h2
  have := h (m - a) (by omega)
  rwa [Nat.add_sub_cancel' h1] at this

/-- Where every character from `w` up to `i` is one trim takes off, and the one before `w` isn't, the first `i` end at `w`. -/
theorem trimmedEndOf_of (t : String) (w : Nat) (h0 : w = 0 ∨ ¬Pure.isTrimmed (Pure.charOf t (w - 1)) = true) :
    ∀ i, w ≤ i → (∀ m, w ≤ m → m < i → Pure.isTrimmed (Pure.charOf t m) = true) → Pure.trimmedEndOf t i = w := by
  intro i
  induction i with
  | zero =>
    intro hw _
    obtain rfl : w = 0 := by omega
    rw [Pure.trimmedEndOf]; simp
  | succ n ih =>
    intro hw hr
    rcases Nat.lt_or_ge n w with h | h
    · obtain rfl : w = n + 1 := by omega
      exact trimmedEndOf_stop t (n + 1) h0
    · rw [trimmedEndOf_step t (n + 1) (by omega) (by simpa using hr n h (by omega))]
      simpa using ih h (fun m h1 h2 => hr m h1 (by omega))

/-- Where no character from `l` up to `i` is an LF, and `l` is the start or follows one, the line ending at `i` starts at `l`. -/
theorem lineStartOf_of (t : String) (l : Nat) (h0 : l = 0 ∨ Pure.charOf t (l - 1) = "\n") :
    ∀ i, l ≤ i → (∀ m, l ≤ m → m < i → ¬Pure.charOf t m = "\n") → Pure.lineStartOf t i = l := by
  intro i
  induction i with
  | zero =>
    intro hl _
    obtain rfl : l = 0 := by omega
    rw [Pure.lineStartOf]; simp
  | succ n ih =>
    intro hl hr
    rcases Nat.lt_or_ge n l with h | h
    · obtain rfl : l = n + 1 := by omega
      exact lineStartOf_stop t (n + 1) h0
    · rw [lineStartOf_step t (n + 1) (by omega) (by simpa using hr n h (by omega))]
      simpa using ih h (fun m h1 h2 => hr m h1 (by omega))

prove_correct spotCurrent by
  velvet_vcgen [spotCurrent] with (expose_names; try finish)
  all_goals
    apply ensures_1.mpr
    refine ⟨rfl, rfl, by decide, by decide, ?_⟩
    (intro k hk; simp at hk; rcases k with _ | _ | _ | k <;> first | omega | simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf])

prove_correct spotCrlfCurrent by
  velvet_vcgen [spotCrlfCurrent] with (expose_names; try finish)
  all_goals
    apply ensures_1.mpr
    refine ⟨rfl, rfl, by decide, by decide, ?_⟩
    (intro k hk; simp at hk; rcases k with _ | _ | _ | k <;> first | omega | simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf])

prove_correct spotLeftover by
  velvet_vcgen [spotLeftover] with (expose_names; try finish)
  all_goals
    apply ensures_2.mpr
    refine ⟨rfl, rfl, rfl, by decide, ?_⟩
    (intro k hk; simp at hk; rcases k with _ | _ | _ | k <;> first | omega | simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf])

prove_correct spotGateMissing by
  velvet_vcgen [spotGateMissing] with (expose_names; try finish)

prove_correct spotUnserved by
  velvet_vcgen [spotUnserved] with (expose_names; try finish)

prove_correct spotAuditMissing by
  velvet_vcgen [spotAuditMissing] with (expose_names; try finish)
  all_goals
    have hm : a.state = "missing" := ensures_5.mpr (by
      right
      refine ⟨rfl, Or.inr ⟨1, by decide, by decide, ?_⟩⟩
      (intro k hk; simp at hk; rcases k with _ | _ | _ | k <;> first | omega | simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf]))
    first
    | exact hm
    | (have h6 := ensures_6 hm rfl
       rcases h6 with ⟨h0, _⟩ | ⟨hlt, hnf, _⟩
       · simp at h0
       · have hk1 : a.missing.toNat = 1 := by
           rcases hk : a.missing.toNat with _ | _ | n
           · rw [hk] at hnf; simp at hnf
           · rfl
           · simp at hlt; omega
         omega)

prove_correct spotNoFilesMissing by
  velvet_vcgen [spotNoFilesMissing] with (expose_names; try finish)

prove_correct spotStale by
  velvet_vcgen [spotStale] with (expose_names; try finish)
  all_goals
    apply ensures_4.mpr
    refine ⟨rfl, rfl, 0, by decide, by decide, ?_, ?_⟩
    · simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf]
    · intro j hj; omega

prove_correct spotLoneCrStale by
  velvet_vcgen [spotLoneCrStale] with (expose_names; try finish)
  all_goals
    apply ensures_4.mpr
    refine ⟨rfl, rfl, 0, by decide, by decide, ?_, ?_⟩
    · simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf]
    · intro j hj; omega

prove_correct spotCrCrLfCurrent by
  velvet_vcgen [spotCrCrLfCurrent] with (expose_names; try finish)
  all_goals
    apply ensures_1.mpr
    refine ⟨rfl, rfl, by decide, by decide, ?_⟩
    (intro k hk; simp at hk; rcases k with _ | _ | _ | k <;> first | omega | simp (config := {decide := true}) [Pure.holdsWritten, Pure.crlfAsLf])

prove_correct spotLineEndings by
  velvet_vcgen [spotLineEndings] with (expose_names; try finish)
  all_goals (rw [ensures_1]; simp (config := {decide := true}) [Pure.crlfAsLf])

prove_correct spotServesNamed by
  velvet_vcgen [spotServesNamed] with (expose_names; try finish)
  rw [ensures_2 0 (by decide) (by decide) (by intro j hj; omega)]
  refine ⟨40, by decide, by decide, ?_, by decide, ⟨39, by decide, by decide, Or.inr (by decide), ?_⟩,
    ⟨45, by decide, by decide, Or.inl (by decide), ?_⟩⟩
  · apply forall_from_upto; decide
  · apply forall_from_below; decide
  · apply forall_from_below; decide

prove_correct spotServesTrimmed by
  velvet_vcgen [spotServesTrimmed] with (expose_names; try finish)
  rw [ensures_2 0 (by decide) (by decide) (by intro j hj; omega)]
  refine ⟨37, by decide, by decide, ?_, by decide, ⟨36, by decide, by decide, Or.inr (by decide), ?_⟩,
    ⟨44, by decide, by decide, Or.inl (by decide), ?_⟩⟩
  · apply forall_from_upto; decide
  · apply forall_from_below; decide
  · apply forall_from_below; decide

prove_correct spotServesWholeName by
  velvet_vcgen [spotServesWholeName] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ha
  obtain ⟨p, hp1, hp2, -, hs, -, z, hz1, hz2, hz3, hz4⟩ := (ensures_2 0 (by decide) (by decide) (by intro j hj; omega)).mp ha
  have hlen : "pulse-c".length = 7 := by decide
  have htl : "// pdd-kit trust gate for: pulse-csharp".length = 39 := by decide
  rw [hlen] at hs hz1 hz4
  rw [htl] at hp2 hz2 hz3
  have only : ∀ q : Nat, 0 + 27 ≤ q → q < 39 →
      JSString.slice "// pdd-kit trust gate for: pulse-csharp" (q : Int) ((q : Int) + ((7 : Nat) : Int)) = "pulse-c" → q = 27 := by
    apply forall_from_below; decide
  obtain rfl := only p hp1 hp2 hs
  rcases Nat.lt_or_ge 34 z with h | h
  · have := (hz4 34 (by omega) h).1
    revert this; decide
  · obtain rfl : z = 34 := by omega
    revert hz3; decide

prove_correct spotServesOwnLine by
  velvet_vcgen [spotServesOwnLine] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ha
  obtain ⟨p, hp1, -, hp3, hs, -⟩ := (ensures_2 0 (by decide) (by decide) (by intro j hj; omega)).mp ha
  have hlen : "verus".length = 5 := by decide
  rw [hlen] at hs
  rcases Nat.lt_or_ge p 38 with h | h
  · have none : ∀ q : Nat, 0 + 27 ≤ q → q < 38 →
        ¬JSString.slice "// pdd-kit trust gate for: lemmascript\nverus" (q : Int) ((q : Int) + ((5 : Nat) : Int)) = "verus" := by
      apply forall_from_below; decide
    exact none p hp1 h hs
  · exact hp3 38 (by omega) h (by decide)

prove_correct spotServesEarlier by
  velvet_vcgen [spotServesEarlier] with (expose_names; try finish)
  rw [ensures_1 (by decide)]
  exact ⟨by decide, 0, by decide, by decide⟩

prove_correct spotServesEarlierNotVerus by
  velvet_vcgen [spotServesEarlierNotVerus] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 (by decide)).mp ha
  revert this; decide

set_option maxRecDepth 20000 in
prove_correct spotRetiredQuoted by
  velvet_vcgen [spotRetiredQuoted] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\n"
      "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\n".length = 111 := by
    rw [show "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\n".length = 112 by decide]
    exact trimmedEndOf_of _ 111 (Or.inr (by decide)) 112 (by omega) (by apply forall_from_below; decide)
  have hl : Pure.lineStartOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\n" 111 = 30 :=
    lineStartOf_of _ 30 (Or.inr (by decide)) 111 (by omega) (by apply forall_from_below; decide)
  rw [ensures_1 111 (by rw [hw]; rfl) 30 (by rw [hl]; rfl)]
  refine ⟨by decide, Or.inl ⟨by omega, by decide, by decide, ?_⟩⟩
  apply forall_from_below; decide

set_option maxRecDepth 20000 in
prove_correct spotRetiredObject by
  velvet_vcgen [spotRetiredObject] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\",\"sha256\":\"a\"});"
      "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\",\"sha256\":\"a\"});".length = 136 := by
    rw [show "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\",\"sha256\":\"a\"});".length = 136 by decide]
    exact trimmedEndOf_of _ 136 (Or.inr (by decide)) 136 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\",\"sha256\":\"a\"});" 136 = 30 :=
    lineStartOf_of _ 30 (Or.inr (by decide)) 136 (by omega) (by apply forall_from_below; decide)
  rw [ensures_1 136 (by rw [hw]; rfl) 30 (by rw [hl]; rfl)]
  refine ⟨by decide, Or.inr ⟨by decide, by decide, 119, by omega, by omega, by decide, ?_, ?_⟩⟩
  · apply forall_from_below; decide
  · intro m h1 h2
    exact forall_from_below 120 133 (fun m => ¬Pure.isLineBreak (Pure.charOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\",\"sha256\":\"a\"});" m) = true)
      (by decide) m h1 h2

prove_correct spotRetiredOtherComment by
  velvet_vcgen [spotRetiredOtherComment] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Checks\nx" "// Checks\nx".length = 11 := by
    rw [show "// Checks\nx".length = 11 by decide]
    exact trimmedEndOf_of _ 11 (Or.inr (by decide)) 11 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Checks\nx" 11 = 10 :=
    lineStartOf_of _ 10 (Or.inr (by decide)) 11 (by omega) (by apply forall_from_below; decide)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 11 (by rw [hw]; rfl) 10 (by rw [hl]; rfl)).mp ha
  exact absurd this.1 (by decide)

set_option maxRecDepth 20000 in
prove_correct spotRetiredEmptyRelease by
  velvet_vcgen [spotRetiredEmptyRelease] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"\");"
      "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"\");".length = 110 := by
    rw [show "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"\");".length = 110 by decide]
    exact trimmedEndOf_of _ 110 (Or.inr (by decide)) 110 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"\");" 110 = 30 :=
    lineStartOf_of _ 30 (Or.inr (by decide)) 110 (by omega) (by apply forall_from_below; decide)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 110 (by rw [hw]; rfl) 30 (by rw [hl]; rfl)).mp ha
  rcases this.2 with ⟨h, -⟩ | ⟨h, -⟩
  · omega
  · revert h; decide

set_option maxRecDepth 20000 in
prove_correct spotRetiredCrInObject by
  velvet_vcgen [spotRetiredCrInObject] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\"\r});"
      "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\"\r});".length = 124 := by
    rw [show "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\"\r});".length = 124 by decide]
    exact trimmedEndOf_of _ 124 (Or.inr (by decide)) 124 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, {\"version\":\"1\"\r});" 124 = 30 :=
    lineStartOf_of _ 30 (Or.inr (by decide)) 124 (by omega) (by apply forall_from_below; decide)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 124 (by rw [hw]; rfl) 30 (by rw [hl]; rfl)).mp ha
  rcases this.2 with ⟨-, h, -⟩ | ⟨-, -, g, hg1, hg2, hg3, -, hg5⟩
  · revert h; decide
  · rcases (show g = 119 ∨ g = 120 by omega) with rfl | rfl
    · exact hg5 120 (by omega) (by omega) (by decide)
    · revert hg3; decide

prove_correct spotServesSecondLine by
  velvet_vcgen [spotServesSecondLine] with (expose_names; try finish)
  rw [ensures_2 20 (by decide) (by decide) (by decide)]
  refine ⟨47, by decide, by decide, ?_, by decide, ⟨47, by decide, by decide, Or.inl (by decide), ?_⟩,
    ⟨52, by decide, by decide, Or.inl (by decide), ?_⟩⟩
  · apply forall_from_upto; decide
  · intro m h1 h2; omega
  · apply forall_from_below; decide

prove_correct spotServesMidLine by
  velvet_vcgen [spotServesMidLine] with (expose_names; try finish)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 (by decide)).mp ha
  revert this; decide

set_option maxRecDepth 20000 in
prove_correct spotRetiredOtherFirstLine by
  velvet_vcgen [spotRetiredOtherFirstLine] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Checks\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");"
      "// Checks\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");".length = 91 := by
    rw [show "// Checks\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");".length = 91 by decide]
    exact trimmedEndOf_of _ 91 (Or.inr (by decide)) 91 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Checks\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");" 91 = 10 :=
    lineStartOf_of _ 10 (Or.inr (by decide)) 91 (by omega) (by apply forall_from_below; decide)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 91 (by rw [hw]; rfl) 10 (by rw [hl]; rfl)).mp ha
  exact absurd this.1 (by decide)

set_option maxRecDepth 20000 in
prove_correct spotRetiredCallNotLast by
  velvet_vcgen [spotRetiredCallNotLast] with (expose_names; try finish)
  have hw : Pure.trimmedEndOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\nmore"
      "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\nmore".length = 116 := by
    rw [show "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\nmore".length = 116 by decide]
    exact trimmedEndOf_of _ 116 (Or.inr (by decide)) 116 (by omega) (by intro m h1 h2; omega)
  have hl : Pure.lineStartOf "// Verus's trust account of x\nprocess.exitCode = await checkTrust(process.argv.slice(2), import.meta.url, \"1\");\nmore" 116 = 112 :=
    lineStartOf_of _ 112 (Or.inr (by decide)) 116 (by omega) (by apply forall_from_below; decide)
  rw [Bool.eq_false_iff]
  intro ha
  have := (ensures_1 116 (by rw [hw]; rfl) 112 (by rw [hl]; rfl)).mp ha
  rcases this.2 with ⟨h, -⟩ | ⟨h, -⟩
  · omega
  · revert h; decide
