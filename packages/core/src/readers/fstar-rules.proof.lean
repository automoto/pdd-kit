import «fstar-rules.def»

set_option velvet.semantics.termination "total"
set_option linter.unusedSimpArgs false
set_option linter.deprecated false

namespace FstarRules

/-! How each reader advances: at its end it gives what it gathered, and before its end it reads one more item. -/

theorem piecesFrom_end (text : String) (i : Nat) (line : String) (lines : Array String) (h : ¬i < text.length) :
    Pure.piecesFrom text i line lines = lines ++ #[line] := by
  rw [Pure.piecesFrom]
  split <;> first | rfl | omega

theorem piecesFrom_step (text : String) (i : Nat) (line : String) (lines : Array String) (h : i < text.length) :
    Pure.piecesFrom text i line lines =
      if JSString.slice text i (i + 1) = "\n" then Pure.piecesFrom text (i + 1) "" (lines ++ #[line])
      else Pure.piecesFrom text (i + 1) (line ++ JSString.slice text i (i + 1)) lines := by
  conv => lhs; rw [Pure.piecesFrom]
  split
  · omega
  · rfl

theorem linesFrom_end (pieces : Array String) (i : Nat) (lines : Array String) (h : ¬i < pieces.size) :
    Pure.linesFrom pieces i lines = lines := by
  rw [Pure.linesFrom]
  split <;> first | rfl | omega

theorem linesFrom_last (pieces : Array String) (i : Nat) (lines : Array String) (h : i < pieces.size) (hl : ¬i + 1 < pieces.size) :
    Pure.linesFrom pieces i lines = lines ++ #[pieces[i]!] := by
  rw [Pure.linesFrom]
  split
  · omega
  · split
    · rfl
    · omega

theorem linesFrom_step (pieces : Array String) (i : Nat) (lines : Array String) (h : i + 1 < pieces.size) :
    Pure.linesFrom pieces i lines = Pure.linesFrom pieces (i + 1) (lines ++ #[Pure.withoutReturn pieces[i]!]) := by
  conv => lhs; rw [Pure.linesFrom]
  split
  · omega
  · split
    · omega
    · rfl

theorem spaceFreeFrom_end (word : String) (i : Nat) (h : ¬i < word.length) : Pure.spaceFreeFrom word i = true := by
  rw [Pure.spaceFreeFrom]
  split <;> first | rfl | omega

theorem spaceFreeFrom_step (word : String) (i : Nat) (h : i < word.length) :
    Pure.spaceFreeFrom word i = (!Pure.isJsSpace (JSString.slice word i (i + 1)) && Pure.spaceFreeFrom word (i + 1)) := by
  conv => lhs; rw [Pure.spaceFreeFrom]
  split
  · omega
  · split <;> simp_all

theorem verifiedFrom_end (verified : Array VerifiedFacts) (i : Nat) (found : Array String) (h : ¬i < verified.size) :
    Pure.verifiedFrom verified i found = found := by
  rw [Pure.verifiedFrom]
  split <;> first | rfl | omega

theorem verifiedFrom_step (verified : Array VerifiedFacts) (i : Nat) (found : Array String) (h : i < verified.size) :
    Pure.verifiedFrom verified i found = Pure.verifiedFrom verified (i + 1) (found ++ #[Pure.verifiedLine verified[i]!]) := by
  conv => lhs; rw [Pure.verifiedFrom]
  split
  · omega
  · rfl

theorem notesFrom_end (issues : Array IssueFacts) (i : Nat) (notes : Array String) (h : ¬i < issues.size) :
    Pure.notesFrom issues i notes = notes := by
  rw [Pure.notesFrom]
  split <;> first | rfl | omega

theorem notesFrom_step (issues : Array IssueFacts) (i : Nat) (notes : Array String) (h : i < issues.size) :
    Pure.notesFrom issues i notes =
      if Pure.issueLine issues[i]! = "" then Pure.notesFrom issues (i + 1) notes
      else Pure.notesFrom issues (i + 1) (notes ++ #[Pure.issueLine issues[i]!]) := by
  conv => lhs; rw [Pure.notesFrom]
  split
  · omega
  · rfl

/-! What `slice` reads: a slice ends empty where it starts, grows by one character at a time, and a slice from 0 of a
slice from 0 is the shorter one. -/

theorem toList_slice (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬a < 0 by omega, show ¬b < 0 by omega, ↓reduceIte]
  have hl : s.toList.length = s.length := String.length_toList
  by_cases h : a ≤ s.length
  · rw [show (min (s.length : Int) a).toNat = a.toNat by omega, List.take_eq_take_iff, List.length_drop]
    omega
  · rw [List.drop_of_length_le (l := s.toList) (by omega), List.drop_of_length_le (l := s.toList) (by omega)]
    simp

theorem slice_self (s : String) (a : Nat) : JSString.slice s a a = "" := by
  rw [← String.toList_inj, toList_slice s a a (by omega) (by omega)]
  simp

theorem slice_grow (s : String) (a b : Nat) (hab : a ≤ b) (hb : b < s.length) :
    JSString.slice s (a : Int) ((b + 1 : Nat) : Int) = JSString.slice s a b ++ JSString.slice s b (b + 1) := by
  rw [← String.toList_inj, String.toList_append, toList_slice _ _ _ (by omega) (by omega),
    toList_slice _ _ _ (by omega) (by omega), toList_slice _ _ _ (by omega) (by omega)]
  have hl : b < s.toList.length := by rw [String.length_toList]; exact hb
  have e1 : ((b + 1 : Nat) : Int).toNat - (a : Int).toNat = (b - a) + 1 := by omega
  have e2 : (b : Int).toNat - (a : Int).toNat = b - a := by omega
  have e3 : ((b : Int) + 1).toNat - (b : Int).toNat = 1 := by omega
  rw [e1, e2, e3, List.take_add_one]
  congr 1
  simp only [Int.toNat_natCast]
  rw [List.getElem?_drop, show a + (b - a) = b by omega, List.getElem?_eq_getElem hl, List.drop_eq_getElem_cons hl]
  rfl

theorem slice_front (s : String) (a b : Int) (ha : 0 ≤ a) (hab : a ≤ b) :
    JSString.slice (JSString.slice s 0 b) 0 a = JSString.slice s 0 a := by
  rw [← String.toList_inj, toList_slice _ _ _ (by omega) (by omega), toList_slice _ _ _ (by omega) (by omega),
    toList_slice _ _ _ (by omega) (by omega)]
  simp only [List.drop_zero, Int.toNat_zero, Nat.sub_zero, List.take_take]
  congr 1
  omega

theorem slice_one_whole (s : String) (h : s.length = 1) : JSString.slice s 0 1 = s := by
  rw [← String.toList_inj, toList_slice _ _ _ (by omega) (by omega)]
  have hl : s.toList.length = 1 := by rw [String.length_toList]; exact h
  simp [List.take_of_length_le (by omega : s.toList.length ≤ 1)]

/-! Why the forms don't overlap: a line's first character decides all but the verified ones. -/

/-- A line `nameRule` gives a name for starts as its prefix does. -/
theorem first_of_name (line pre : String) (hp : 1 ≤ pre.length) (h : Pure.nameRule line pre ≠ "") :
    JSString.slice line 0 1 = JSString.slice pre 0 1 := by
  unfold Pure.nameRule at h
  dsimp only at h
  by_cases hc : JSString.slice line 0 pre.length = pre
  · rw [← slice_front line 1 pre.length (by omega) (by omega), hc]
  · simp [hc] at h

theorem digit_first (digits : String) (hl : 0 < digits.length) (h : Pure.digitsFrom digits 0 = true) :
    Pure.isDigit (JSString.slice digits 0 1) = true := by
  rw [Pure.digitsFrom] at h
  split at h
  · omega
  · split at h
    · exact absurd h (by simp)
    · simp_all

/-- A line whose first character is no digit, and starts neither F*'s one-error line nor its all-discharged line, gives no count. -/
theorem errorCount_neg (line c : String) (h : JSString.slice line 0 1 = c) (h1 : c ≠ "1") (h2 : c ≠ "A")
    (h3 : Pure.isDigit c = false) (h4 : ¬(c ≥ "2" ∧ c ≤ "9")) : Pure.errorCount line < 0 := by
  unfold Pure.errorCount
  split
  · rename_i e; subst e; exact absurd (by rw [← h]; decide) h1
  · split
    · rename_i _ e; subst e; exact absurd (by rw [← h]; decide) h2
    · dsimp only
      split
      · rename_i _ _ hm
        obtain ⟨hi, hm⟩ := hm
        unfold Pure.isManyErrorsLine at hm
        dsimp only at hm
        rw [if_neg (by omega)] at hm
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hm
        obtain ⟨-, hc⟩ := hm
        have hf : JSString.slice (JSString.slice line 0 (JSString.indexOf line " ")) 0 1 = c := by
          rw [slice_front line 1 _ (by omega) (by omega), h]
        unfold Pure.isManyCount at hc
        simp only [decide_eq_true_eq] at hc
        rcases hc with ⟨hl, hge, hle⟩ | ⟨hl, -, -, hd⟩
        · rw [slice_one_whole _ hl] at hf
          exact absurd (hf ▸ ⟨hge, hle⟩) h4
        · have := digit_first _ (by omega) hd
          rw [hf, h3] at this
          exact absurd this (by simp)
      · decide

theorem no_name_of_first (line pre c : String) (hp : 1 ≤ pre.length) (h : JSString.slice line 0 1 = c)
    (hc : JSString.slice pre 0 1 ≠ c) : Pure.nameRule line pre = "" := by
  by_contra hn
  exact hc ((first_of_name line pre hp hn).symm.trans h)

theorem module_first : JSString.slice "Verified module: " 0 1 = "V" := by decide
theorem iface_first : JSString.slice "Verified i'face (or impl+i'face): " 0 1 = "V" := by decide

/-- A line a verified form gives a name for gives no error count. -/
theorem verified_no_count (line pre : String) (hp : 1 ≤ pre.length) (hv : JSString.slice pre 0 1 = "V")
    (h : Pure.nameRule line pre ≠ "") : Pure.errorCount line < 0 :=
  errorCount_neg line "V" ((first_of_name line pre hp h).trans hv) (by decide) (by decide) (by decide) (by decide)

/-- A line `issueLine`'s four clauses hold of is the line `Pure.issueLine` gives. -/
theorem issueLine_of_clauses (issue : IssueFacts) (r : String)
    (h1 : issue.level = "Error" → r = ("ERROR " ++ toString (if issue.numbered = true then issue.number else -1) ++ " " ++ if issue.fileKnown = true then issue.file else "?") ++ ":" ++ toString issue.line ++ ": " ++ issue.text)
    (h2 : ¬issue.level = "Error" → issue.numbered = true → issue.number = 335 → r = ("ASSUMPTION reported (335) " ++ if issue.fileKnown = true then issue.file else "?") ++ ":" ++ toString issue.line ++ ": " ++ issue.text)
    (h3 : ¬issue.level = "Error" → issue.numbered = true → issue.number = 296 → r = ("ADMITTED GOAL reported (296) " ++ if issue.fileKnown = true then issue.file else "?") ++ ":" ++ toString issue.line ++ ": " ++ issue.text)
    (h4 : ¬issue.level = "Error" → ¬(issue.numbered = true ∧ (issue.number = 335 ∨ issue.number = 296)) → r = "") :
    r = Pure.issueLine issue := by
  unfold Pure.issueLine
  by_cases e : issue.level = "Error"
  · simp [e, h1 e, String.append_assoc]
  · by_cases n : issue.numbered = true
    · by_cases a : issue.number = 335
      · simp [e, n, a, h2 e n a, String.append_assoc]
      · by_cases g : issue.number = 296
        · simp [e, n, a, g, h3 e n g, String.append_assoc]
        · simp [e, n, a, g, h4 e (by simp [a, g])]
    · simp [e, n, h4 e (by simp [n])]

end FstarRules

open FstarRules

-- A spot's answer from the contract of the rule it calls, each fact about a given text decided by the kernel.
set_option hygiene false in
macro "spot_tac" : tactic => `(tactic| first
  | (rw [ensures_1] <;> decide +kernel)
  | exact ensures_7.mpr (by decide +kernel)
  | exact ensures_5.mpr (by decide +kernel)
  | exact ensures_2.mpr (by decide +kernel)
  | exact ensures_1.mpr (by decide +kernel)
  | exact ensures_3.mpr (by decide +kernel)
  | (rw [ensures_6 (ensures_5.mpr (by decide +kernel))]; decide +kernel)
  | (rw [ensures_2] <;> decide +kernel)
  | exact ensures_4 (by decide) (by decide)
  | (obtain ⟨hi, hn⟩ := ensures_4 (ensures_3.mpr (by decide +kernel))
     cases hb : a.iface <;> simp only [hb] at hi hn ⊢
     all_goals first
       | rfl
       | (rw [hn]; decide +kernel)
       | exact absurd hi (by decide +kernel)
       | exact absurd (by decide +kernel) hi))

prove_correct piecesFrom by
  velvet_vcgen [piecesFrom] with finish

prove_correct splitPieces by
  velvet_vcgen [splitPieces] with (expose_names; try finish)
  · rw [slice_self]
  · rw [← invariant_3, piecesFrom_end _ _ _ _ h_done_with, show i = text.length by omega, Array.push_eq_append]
  · rw [slice_self, ← invariant_3, piecesFrom_step _ _ _ _ h_loop, if_pos if_cond, Array.push_eq_append]
  · rw [← invariant_3, piecesFrom_step _ _ _ _ h_loop, if_neg if_cond, slice_grow _ _ _ invariant_1 h_loop]

prove_correct withoutReturn by
  velvet_vcgen [withoutReturn] with (expose_names; try finish)
  all_goals (unfold Pure.withoutReturn at *; simp_all)

prove_correct linesFrom by
  velvet_vcgen [linesFrom] with finish

prove_correct splitOutput by
  velvet_vcgen [splitOutput] with (expose_names; try finish)
  all_goals first
    | (rw [← ensures_1]; rw [← invariant_2, linesFrom_end _ _ _ h_done_with])
    | rw [← invariant_2, linesFrom_end _ _ _ h_done_with]
    | (rw [← invariant_2, linesFrom_step _ _ _ if_cond, Array.push_eq_append]
       congr 2
       unfold Pure.withoutReturn
       split <;> simp_all)
    | rw [← invariant_2, linesFrom_last _ _ _ h_loop if_cond, Array.push_eq_append, linesFrom_end _ _ _ (by omega)]

prove_correct isJsSpace by
  velvet_vcgen [isJsSpace] with (expose_names; try finish)

prove_correct spaceFreeFrom by
  velvet_vcgen [spaceFreeFrom] with finish

prove_correct isWord by
  velvet_vcgen [isWord] with (expose_names; try finish)
  all_goals first
    | (rw [spaceFreeFrom_end _ _ (by omega)] at invariant_2; simp_all)
    | (rw [← invariant_2, spaceFreeFrom_step _ _ h_loop]; simp_all)

prove_correct nameRule by
  velvet_vcgen [nameRule] with finish

prove_correct nameAfter by
  velvet_vcgen [nameAfter] with (expose_names; try finish)
  all_goals (unfold Pure.nameRule; simp_all)

prove_correct isDigit by
  velvet_vcgen [isDigit] with finish

prove_correct digitsFrom by
  velvet_vcgen [digitsFrom] with finish

prove_correct isManyCount by
  velvet_vcgen [isManyCount] with finish

prove_correct valueFrom by
  velvet_vcgen [valueFrom] with finish

prove_correct isManyErrorsLine by
  velvet_vcgen [isManyErrorsLine] with finish

prove_correct errorCount by
  velvet_vcgen [errorCount] with (expose_names; try finish)

prove_correct readLine by
  velvet_vcgen [readLine] with (expose_names; try finish)
  · subst if_cond; decide
  · subst if_cond; decide
  · subst if_cond; decide
  · rw [no_name_of_first line _ "{" (by decide) if_cond_1 (by decide), no_name_of_first line _ "{" (by decide) if_cond_1 (by decide)]
    simp
  · have := errorCount_neg line "{" if_cond_1 (by decide) (by decide) (by decide) (by decide)
    constructor <;> intro h <;> first | exact absurd h (by decide) | omega
  · have := verified_no_count line _ (by decide) module_first (ensures_1 ▸ if_cond_2)
    constructor <;> intro h <;> first | exact absurd h (by decide) | omega
  · have := verified_no_count line _ (by decide) iface_first (ensures_1_1 ▸ if_cond_3)
    constructor <;> intro h <;> first | exact absurd h (by decide) | omega

prove_correct verifiedLine by
  velvet_vcgen [verifiedLine] with (expose_names; try finish)
  all_goals (unfold Pure.verifiedLine at *; simp_all [String.append_assoc])

prove_correct issueLine by
  velvet_vcgen [issueLine] with (expose_names; try finish)
  all_goals (unfold Pure.issueLine at *; by_cases hn : issue.numbered <;> by_cases h5 : issue.number = 335 <;>
    by_cases h2 : issue.number = 296 <;> simp_all [String.append_assoc])

prove_correct verifiedFrom by
  velvet_vcgen [verifiedFrom] with finish

prove_correct notesFrom by
  velvet_vcgen [notesFrom] with finish

prove_correct unreadNote by
  velvet_vcgen [unreadNote] with (expose_names; try finish)
  all_goals (unfold Pure.unreadNote at *; simp_all [String.append_assoc])

prove_correct describeReport by
  velvet_vcgen [describeReport] with (expose_names; try finish)
  · intro _
    rw [← invariant_2, ← invariant_4, verifiedFrom_end _ _ _ h_done_with, notesFrom_end _ _ _ h_done_with_1, ensures_1]
    simp [Pure.unreadNote]
  · intro _
    rw [← invariant_2, ← invariant_4, verifiedFrom_end _ _ _ h_done_with, notesFrom_end _ _ _ h_done_with_1]
  all_goals first
    | (have hm := issueLine_of_clauses _ _ ensures_1 ensures_2 ensures_3 ensures_4
       subst hm
       rw [← invariant_4, notesFrom_step _ _ _ h_loop, if_neg if_cond, Array.push_eq_append])
    | (have hm := issueLine_of_clauses _ _ ensures_1 ensures_2 ensures_3 ensures_4
       subst hm
       rw [← invariant_4, notesFrom_step _ _ _ h_loop, if_pos (by simpa using if_cond)])
    | (rw [← invariant_2, verifiedFrom_step _ _ _ h_loop, ensures_1, Array.push_eq_append]
       simp [Pure.verifiedLine])

prove_correct spotSplitWindows by
  velvet_vcgen [spotSplitWindows] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotSplitTwoReturns by
  velvet_vcgen [spotSplitTwoReturns] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotSplitEmpty by
  velvet_vcgen [spotSplitEmpty] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotVerifiedModule by
  velvet_vcgen [spotVerifiedModule] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotVerifiedInterface by
  velvet_vcgen [spotVerifiedInterface] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotVerifiedWithoutName by
  velvet_vcgen [spotVerifiedWithoutName] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotVerifiedWithTiming by
  velvet_vcgen [spotVerifiedWithTiming] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotOneError by
  velvet_vcgen [spotOneError] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotThreeErrors by
  velvet_vcgen [spotThreeErrors] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotFifteenDigits by
  velvet_vcgen [spotFifteenDigits] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotSixteenDigits by
  velvet_vcgen [spotSixteenDigits] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotLeadingZero by
  velvet_vcgen [spotLeadingZero] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotOneInPluralForm by
  velvet_vcgen [spotOneInPluralForm] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotZeroInPluralForm by
  velvet_vcgen [spotZeroInPluralForm] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotDischarged by
  velvet_vcgen [spotDischarged] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotBraceIsIssue by
  velvet_vcgen [spotBraceIsIssue] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotIndentedBrace by
  velvet_vcgen [spotIndentedBrace] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotBlank by
  velvet_vcgen [spotBlank] with (expose_names; try finish)

prove_correct spotErrorWithoutNumber by
  velvet_vcgen [spotErrorWithoutNumber] with (expose_names; try finish)
  all_goals (unfold Pure.spotErrorWithoutNumber; decide +kernel)

prove_correct spotUnnumberedWarning by
  velvet_vcgen [spotUnnumberedWarning] with (expose_names; try finish)
  all_goals (unfold Pure.spotUnnumberedWarning; decide +kernel)

prove_correct spotReport by
  velvet_vcgen [spotReport] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotReportAllRead by
  velvet_vcgen [spotReportAllRead] with (expose_names; try finish)
  all_goals spot_tac

prove_correct spotNoSpaceNoCount by
  velvet_vcgen [spotNoSpaceNoCount] with (expose_names; try finish)
  all_goals (unfold Pure.spotNoSpaceNoCount; decide +kernel)
