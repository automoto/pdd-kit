import «option-rules.def»

set_option velvet.semantics.termination "total"

namespace OptionRules

theorem valueStart_nonneg (term : String) :
    Pure.valueStart term ≥ 0 ↔ (JSString.indexOf term "<" ≥ 0 ∨ JSString.indexOf term "{" ≥ 0) := by
  unfold Pure.valueStart
  dsimp only
  split_ifs <;> omega

theorem extract_get0 (a : Array String) (i : Nat) : (a.extract i (i + 1))[0]! = a[i]! := by
  by_cases h : i < a.size
  · rw [getElem!_pos (a.extract i (i + 1)) 0 (by simp; omega), getElem!_pos a i h]
    simp
  · rw [getElem!_neg a i h, getElem!_neg (a.extract i (i + 1)) 0 (by simp; omega)]

theorem readOneWord_consumesNext (args : Array String) (i : Nat) (terms : Array String) (forwards : Bool)
    (h : (Pure.readOneWord args i terms forwards).consumesNext = true) : i + 1 < args.size := by
  unfold Pure.readOneWord at h
  simp only [extract_get0] at h
  split_ifs at h
  rename_i hc
  exact hc.1

theorem readOptionsFrom_end (args : Array String) (i : Nat) (terms : Array String) (forwards : Bool) (acc : Array String)
    (h : args.size ≤ i) :
    Pure.readOptionsFrom args i terms forwards acc = { ok := true, words := acc, problem := "", name := "" } := by
  rw [Pure.readOptionsFrom]
  simp [h]

theorem isOptionWord_dashdash : Pure.isOptionWord "--" = false := by decide

theorem optionPart_of_noValue (w : String) (h : Pure.hasValuePart w = false) : Pure.optionPart w = w := by
  unfold Pure.hasValuePart at h
  unfold Pure.optionPart
  simp only [decide_eq_false_iff_not] at h
  simp only [show JSString.indexOf w "=" < 0 by omega, ↓reduceIte]

theorem optionKindFrom_cases (terms : Array String) (name : String) (t : Nat) :
    Pure.optionKindFrom terms name t = 0 ∨ Pure.optionKindFrom terms name t = 1 ∨ Pure.optionKindFrom terms name t = 2 := by
  induction t with
  | zero => rw [Pure.optionKindFrom]; dsimp only; split_ifs <;> simp_all
  | succ n ih =>
    rw [Pure.optionKindFrom]
    dsimp only
    split_ifs <;> simp_all

theorem optionKind_cases (terms : Array String) (name : String) :
    Pure.optionKind terms name = 0 ∨ Pure.optionKind terms name = 1 ∨ Pure.optionKind terms name = 2 :=
  optionKindFrom_cases terms name terms.size

theorem extract_one (args : Array String) (i : Nat) (h : i < args.size) : args.extract i (i + 1) = #[args[i]!] := by
  apply Array.ext
  · simp; omega
  · intro j h1 h2
    simp at h1
    have hj : j = 0 := by omega
    subst hj
    simp [getElem!_pos args i h]

/-- The step's six clauses settle what it gives for every word, so a result that meets them is the step's. -/
theorem readOneWord_of_clauses (args : Array String) (i : Nat) (terms : Array String) (forwards : Bool) (a : OptionStep)
    (hi : i < args.size)
    (c1 : args[i]! ≠ "--" → ¬Pure.isOptionWord args[i]! = true →
      a = { ok := true, words := args.extract i (i + 1), consumesNext := false, problem := "", name := "" })
    (c2 : args[i]! = "--" →
      a = if forwards = true then { ok := true, words := #[args[i]!], consumesNext := false, problem := "", name := "" }
        else { ok := false, words := #[], consumesNext := false, problem := "unknown", name := "--" })
    (c3 : Pure.isOptionWord args[i]! = true → Pure.optionKind terms (Pure.optionPart args[i]!) = 0 →
      a = if forwards = true then { ok := true, words := #[args[i]!], consumesNext := false, problem := "", name := "" }
        else { ok := false, words := #[], consumesNext := false, problem := "unknown", name := Pure.optionPart args[i]! })
    (c4 : Pure.isOptionWord args[i]! = true → Pure.optionKind terms (Pure.optionPart args[i]!) = 1 →
      a = if Pure.hasValuePart args[i]! = true then
          { ok := false, words := #[], consumesNext := false, problem := "takes-no-value", name := Pure.optionPart args[i]! }
        else { ok := true, words := #[args[i]!], consumesNext := false, problem := "", name := "" })
    (c5 : Pure.isOptionWord args[i]! = true → Pure.optionKind terms (Pure.optionPart args[i]!) = 2 → Pure.hasValuePart args[i]! = true →
      a = if Pure.isValueWord (Pure.valuePart args[i]!) = true then
          { ok := true, words := #[Pure.optionPart args[i]!, Pure.valuePart args[i]!], consumesNext := false, problem := "", name := "" }
        else { ok := false, words := #[], consumesNext := false, problem := "needs-value", name := Pure.optionPart args[i]! })
    (c6 : Pure.isOptionWord args[i]! = true → Pure.optionKind terms (Pure.optionPart args[i]!) = 2 → ¬Pure.hasValuePart args[i]! = true →
      a = if i + 1 < args.size ∧ Pure.isValueWord args[i + 1]! = true then
          { ok := true, words := #[args[i]!, args[i + 1]!], consumesNext := true, problem := "", name := "" }
        else { ok := false, words := #[], consumesNext := false, problem := "needs-value", name := args[i]! }) :
    a = Pure.readOneWord args i terms forwards := by
  rw [extract_one args i hi] at c1
  unfold Pure.readOneWord
  simp only [extract_get0]
  rcases optionKind_cases terms (Pure.optionPart args[i]!) with hk | hk | hk <;>
  by_cases hd : args[i]! = "--" <;> by_cases ho : Pure.isOptionWord args[i]! = true <;>
  by_cases hv : Pure.hasValuePart args[i]! = true <;> simp_all [isOptionWord_dashdash, optionPart_of_noValue]

theorem readOptionsFrom_step (args : Array String) (i : Nat) (terms : Array String) (forwards : Bool)
    (acc : Array String) (hi : i < args.size) (hok : (Pure.readOneWord args i terms forwards).ok = true) :
    Pure.readOptionsFrom args i terms forwards acc =
      Pure.readOptionsFrom args (if (Pure.readOneWord args i terms forwards).consumesNext then i + 2 else i + 1)
        terms forwards (acc ++ (Pure.readOneWord args i terms forwards).words) := by
  rw [Pure.readOptionsFrom]
  simp only [ge_iff_le, Nat.not_le.mpr hi, ↓reduceIte, hok, not_true_eq_false]
  split <;> rfl

theorem readOptionsFrom_refused (args : Array String) (i : Nat) (terms : Array String) (forwards : Bool)
    (acc : Array String) (hi : i < args.size) (hok : (Pure.readOneWord args i terms forwards).ok = false) :
    Pure.readOptionsFrom args i terms forwards acc =
      Pure.refusedReading (Pure.readOneWord args i terms forwards).problem (Pure.readOneWord args i terms forwards).name := by
  rw [Pure.readOptionsFrom]
  simp only [ge_iff_le, Nat.not_le.mpr hi, ↓reduceIte, hok, Bool.false_eq_true, not_false_eq_true]

end OptionRules

open OptionRules

prove_correct isSpaceCharacter by
  velvet_vcgen [isSpaceCharacter] with finish

prove_correct isDigitCharacter by
  velvet_vcgen [isDigitCharacter] with finish

prove_correct isAsciiLetter by
  velvet_vcgen [isAsciiLetter] with finish

prove_correct isNameCharacter by
  velvet_vcgen [isNameCharacter] with finish

prove_correct isOptionWord by
  velvet_vcgen [isOptionWord] with finish

prove_correct isValueWord by
  velvet_vcgen [isValueWord] with finish

prove_correct optionPart by
  velvet_vcgen [optionPart] with finish

prove_correct hasValuePart by
  velvet_vcgen [hasValuePart] with finish

prove_correct valuePart by
  velvet_vcgen [valuePart] with finish

prove_correct valueStart by
  velvet_vcgen [valueStart] with finish

prove_correct optionTakesValue by
  velvet_vcgen [optionTakesValue] with (expose_names; try finish)
  all_goals (simp only [Pure.optionTakesValue, decide_eq_true_eq]; exact valueStart_nonneg term)

prove_correct namesFrom by
  velvet_vcgen [namesFrom] with finish

prove_correct optionNames by
  velvet_vcgen [optionNames] with finish

prove_correct optionKindFrom by
  velvet_vcgen [optionKindFrom] with finish

prove_correct optionKind by
  velvet_vcgen [optionKind] with finish

prove_correct readOneWord by
  velvet_vcgen [readOneWord] with (expose_names; try finish)
  all_goals (try rw [extract_one args i require_1]); all_goals (unfold Pure.readOneWord; simp only [extract_get0]; split_ifs <;> simp_all [isOptionWord_dashdash, optionPart_of_noValue])

prove_correct refusedReading by
  velvet_vcgen [refusedReading] with finish

prove_correct readOptionsFrom by
  velvet_vcgen [readOptionsFrom] with finish


prove_correct readOptionWords by
  velvet_vcgen [readOptionWords] with (expose_names; try finish)
  · rw [invariant_3 if_cond]
    rfl
  · have hi : args.size ≤ index := by simp [if_cond] at h_done_with; omega
    rw [← invariant_2 if_cond, readOptionsFrom_end args index terms forwards read hi]
  · obtain ⟨_, hl⟩ : refused = false ∧ index < args.size := by simpa using h_loop
    have hs := readOneWord_of_clauses args index terms forwards a hl ensures_1 ensures_2 ensures_3 ensures_4 ensures_5 ensures_6
    subst hs
    have hc := readOneWord_consumesNext args index terms forwards
    dsimp only
    split <;> rename_i h <;> first | (have := hc h; omega) | omega
  · obtain ⟨hr, hl⟩ : refused = false ∧ index < args.size := by simpa using h_loop
    have hs := readOneWord_of_clauses args index terms forwards a hl ensures_1 ensures_2 ensures_3 ensures_4 ensures_5 ensures_6
    subst hs
    intro _
    rw [← invariant_2 (by simp [hr]), readOptionsFrom_step args index terms forwards read hl if_cond]
  · obtain ⟨hr, hl⟩ : refused = false ∧ index < args.size := by simpa using h_loop
    have hs := readOneWord_of_clauses args index terms forwards a hl ensures_1 ensures_2 ensures_3 ensures_4 ensures_5 ensures_6
    subst hs
    intro _
    rw [← invariant_2 (by simp [hr]), readOptionsFrom_refused args index terms forwards read hl (by simpa using if_cond)]

prove_correct spotPlainWordsPass by
  velvet_vcgen [spotPlainWordsPass] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotUnknownRefused by
  velvet_vcgen [spotUnknownRefused] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotUnknownForwarded by
  velvet_vcgen [spotUnknownForwarded] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotDoubleDashRefused by
  velvet_vcgen [spotDoubleDashRefused] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotFlagValueRefused by
  velvet_vcgen [spotFlagValueRefused] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotValuesRead by
  velvet_vcgen [spotValuesRead] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotValueNotAnOption by
  velvet_vcgen [spotValueNotAnOption] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotValueMissing by
  velvet_vcgen [spotValueMissing] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotValueEmpty by
  velvet_vcgen [spotValueEmpty] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotNegativeValue by
  velvet_vcgen [spotNegativeValue] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotHelpFlags by
  velvet_vcgen [spotHelpFlags] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotLastListingWins by
  velvet_vcgen [spotLastListingWins] with (expose_names; try finish)
  decide +kernel

prove_correct spotNamesOfHelp by
  velvet_vcgen [spotNamesOfHelp] with (expose_names; try finish)
  decide +kernel

prove_correct spotNamesBeforeValue by
  velvet_vcgen [spotNamesBeforeValue] with (expose_names; try finish)
  decide +kernel

prove_correct spotNamesThreeDashes by
  velvet_vcgen [spotNamesThreeDashes] with (expose_names; try finish)
  decide +kernel

prove_correct spotAccentedOption by
  velvet_vcgen [spotAccentedOption] with (expose_names; try finish)
  decide +kernel

prove_correct spotOptionWords by
  velvet_vcgen [spotOptionWords] with (expose_names; try finish)
  decide +kernel

prove_correct spotSpaceCharacters by
  velvet_vcgen [spotSpaceCharacters] with (expose_names; try finish)
  decide +kernel

prove_correct spotAsciiLetters by
  velvet_vcgen [spotAsciiLetters] with (expose_names; try finish)
  decide +kernel

prove_correct spotValueStarts by
  velvet_vcgen [spotValueStarts] with (expose_names; try finish)
  decide +kernel

prove_correct spotDigitCharacters by
  velvet_vcgen [spotDigitCharacters] with (expose_names; try finish)
  decide +kernel

prove_correct spotNameCharacters by
  velvet_vcgen [spotNameCharacters] with (expose_names; try finish)
  decide +kernel

prove_correct spotNamesWithDigitsAndDashes by
  velvet_vcgen [spotNamesWithDigitsAndDashes] with (expose_names; try finish)
  decide +kernel

prove_correct spotChoicesTakeValue by
  velvet_vcgen [spotChoicesTakeValue] with (expose_names; try finish)
  subst ensures_1
  decide +kernel

prove_correct spotKinds by
  velvet_vcgen [spotKinds] with (expose_names; try finish)
  decide +kernel

prove_correct spotTermsTakeValue by
  velvet_vcgen [spotTermsTakeValue] with (expose_names; try finish)
  have h0 : a = true := ensures_1.mpr (by decide +kernel)
  have h1 : a_1 = true := ensures_1_1.mpr (by decide +kernel)
  have h2 : a_2 = false := by
    cases a_2
    · rfl
    · exact absurd (ensures_1_2.mp rfl) (by decide +kernel)
  subst h0 h1 h2
  rfl
