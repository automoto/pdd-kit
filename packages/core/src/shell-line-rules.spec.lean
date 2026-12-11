import «shell-line-rules.types»

/-!
Lemmas for the proofs of `shell-line-rules.ts`. The argument reader (`Pure.readArgumentFrom`) is first shown equal to a
reader over the list of the word's characters from `i` on (`argRun`), and the quoted body (`Pure.quotedBody`) to a list
of characters (`argBody`). The round trips are then inductions over lists, as shell-words.spec.lean's are.
-/

namespace ShellLineRules

/-- `JSString.slice` from a natural index to an end that isn't negative, as the generated code calls it. -/
theorem slice_nat (w : String) (i : Nat) (j : Int) (hj : 0 ≤ j) :
    JSString.slice w i j = String.ofList ((w.toList.drop i).take (j.toNat - i)) := by
  have hi0 : ¬ ((i : Int) < 0) := by omega
  have hj0 : ¬ (j < 0) := by omega
  simp only [JSString.slice, if_neg hi0, if_neg hj0]
  congr 1
  rcases Nat.le_total i w.length with h | h
  · have hlo : (min (w.length : Int) (i : Int)).toNat = i := by omega
    rw [hlo, List.take_eq_take_iff, List.length_drop, String.length_toList]
    omega
  · have hlo : (min (w.length : Int) (i : Int)).toNat = w.length := by omega
    rw [hlo, List.drop_eq_nil_of_le (Nat.le_of_eq String.length_toList),
      List.drop_eq_nil_of_le (by rw [String.length_toList]; exact h)]
    simp

theorem ofList_single_eq (c d : Char) : (String.ofList [c] = String.ofList [d]) ↔ c = d := by
  rw [String.ofList_inj]; simp

/-- `Pure.readArgumentFrom` over the characters of the word from `i` on. -/
def argRun (l : List Char) (state : Int) (acc : String) : ArgumentReading :=
  match l with
  | [] => if state = 0 then { ok := true, text := acc } else { ok := false, text := "" }
  | c :: cs =>
    if state = 1 then
      if String.ofList [c] = "'" then argRun cs 0 acc else argRun cs 1 (acc ++ String.ofList [c])
    else if state = 2 then
      if String.ofList [c] = "\n" then { ok := false, text := "" } else argRun cs 0 (acc ++ String.ofList [c])
    else if String.ofList [c] = "'" then argRun cs 1 acc
    else if String.ofList [c] = "\\" then argRun cs 2 acc
    else if Pure.isPlainChar (String.ofList [c]) then argRun cs 0 (acc ++ String.ofList [c])
    else { ok := false, text := "" }

theorem readArgumentFrom_eq (w : String) (i : Nat) (state : Int) (acc : String) :
    Pure.readArgumentFrom w i state acc = argRun (w.toList.drop i) state acc := by
  rw [Pure.readArgumentFrom]
  by_cases hi : i ≥ w.length
  · have hd : w.toList.drop i = [] := List.drop_of_length_le (by simpa [String.length_toList] using hi)
    simp [hi, hd, argRun]
  · have hlt : i < w.toList.length := by simp [String.length_toList]; omega
    have hd : w.toList.drop i = w.toList[i] :: w.toList.drop (i + 1) := List.drop_eq_getElem_cons hlt
    have h1 : JSString.slice w (↑i) (↑i + 1) = String.ofList [w.toList[i]] := by
      rw [slice_nat w i (↑i + 1) (by omega)]; congr 1
      have h : ((↑i + 1 : Int).toNat - i) = 1 := by omega
      rw [h, hd]; rfl
    simp only [hi, ↓reduceIte, h1]
    rw [hd, argRun]
    have r1 := readArgumentFrom_eq w (i + 1)
    split_ifs <;> simp_all
termination_by w.length - i
decreasing_by all_goals omega

/-- One character as `shQuote` writes it inside single quotes. -/
def argPiece (c : Char) : List Char := if c = '\'' then "'\\''".toList else [c]

/-- The inside of a quoted word, as characters. -/
def argBody (l : List Char) : List Char := l.flatMap argPiece

/-- The character at `n`, as the one-character slice the generated code takes. -/
theorem slice_one (t : String) (n : Nat) :
    JSString.slice t (↑n) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  rw [slice_nat t n (↑(n + 1)) (by omega)]
  have h : ((↑(n + 1) : Int).toNat - n) = 1 := by omega
  rw [h, List.take_one, List.head?_drop]

/-- The character before `n + 1`, as the quoted body takes it. -/
theorem slice_prev (t : String) (n : Nat) :
    JSString.slice t (↑(n + 1) - 1) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  have h : ((↑(n + 1) : Int) - 1) = ↑n := by omega
  rw [h, slice_one]

theorem quotedBody_eq (t : String) (n : Nat) :
    (Pure.quotedBody t n).toList = argBody (t.toList.take n) := by
  induction n with
  | zero => simp [Pure.quotedBody, argBody]
  | succ n ih =>
    rw [Pure.quotedBody]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    rw [String.toList_append, ih, List.take_add_one, argBody, argBody, List.flatMap_append, slice_prev]
    congr 1
    cases h : t.toList[n]? with
    | none => simp
    | some c =>
      simp only [Option.toList_some, List.flatMap_cons, List.flatMap_nil, List.append_nil, argPiece]
      by_cases hc : c = '\''
      · subst hc; decide
      · have : String.singleton c ≠ "'" := by
          intro e; apply hc; have := congrArg String.toList e; simpa using this
        simp [this, hc]

theorem argRun_body (t rest : List Char) (acc : String) :
    argRun (argBody t ++ rest) 1 acc = argRun rest 1 (acc ++ String.ofList t) := by
  induction t generalizing acc with
  | nil => simp [argBody]
  | cons c t ih =>
    rw [argBody, List.flatMap_cons, ← argBody, List.append_assoc]
    by_cases hc : c = '\''
    · subst hc
      have e : argPiece '\'' ++ (argBody t ++ rest) = '\'' :: '\\' :: '\'' :: '\'' :: (argBody t ++ rest) := by
        simp [argPiece]
      rw [e]
      simp only [argRun]
      simp (config := { decide := true }) only [↓reduceIte, ih]
      congr 1
      rw [String.append_assoc]; congr 1
      rw [← String.ofList_append]; rfl
    · have e : argPiece c ++ (argBody t ++ rest) = c :: (argBody t ++ rest) := by simp [argPiece, hc]
      have hs : String.ofList [c] ≠ "'" := by
        intro h; apply hc; exact (ofList_single_eq c '\'').mp h
      rw [e, argRun]
      simp only [↓reduceIte, hs, ih, String.append_assoc]
      congr 2
      rw [← String.ofList_append]; rfl

/-- A quoted word, read from outside quotes, adds its text. -/
theorem argRun_word (t rest : List Char) (acc : String) :
    argRun ('\'' :: (argBody t ++ '\'' :: rest)) 0 acc = argRun rest 0 (acc ++ String.ofList t) := by
  rw [argRun]
  simp (config := { decide := true }) only [↓reduceIte]
  rw [argRun_body, argRun]
  simp (config := { decide := true }) only [↓reduceIte]

/-- The word `shQuote` writes for `t` reads back as `t`. -/
theorem readArgument_quote (t : String) :
    Pure.readArgument ("'" ++ Pure.quotedBody t t.length ++ "'") = { ok := true, text := t } := by
  rw [Pure.readArgument, readArgumentFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.quotedBody t t.length ++ "'").toList = '\'' :: (argBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, quotedBody_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, argRun_word]
  simp [argRun]

theorem quote_not_plain : Pure.isPlainChar "'" = false := by decide
theorem backslash_not_plain : Pure.isPlainChar "\\" = false := by decide

/-- Plain characters, read from outside quotes, are themselves. -/
theorem argRun_plain (l : List Char) (acc : String) (h : ∀ c ∈ l, Pure.isPlainChar (String.ofList [c]) = true) :
    argRun l 0 acc = { ok := true, text := acc ++ String.ofList l } := by
  induction l generalizing acc with
  | nil => simp [argRun]
  | cons c cs ih =>
    have hc : Pure.isPlainChar (String.ofList [c]) = true := h c (by simp)
    have hq : String.ofList [c] ≠ "'" := by
      intro e; rw [e] at hc; exact absurd hc (by rw [quote_not_plain]; decide)
    have hb : String.ofList [c] ≠ "\\" := by
      intro e; rw [e] at hc; exact absurd hc (by rw [backslash_not_plain]; decide)
    rw [argRun]
    simp only [show ¬ ((0 : Int) = 1) by decide, show ¬ ((0 : Int) = 2) by decide, ↓reduceIte, hq, hb, hc]
    rw [ih (acc ++ String.ofList [c]) (fun d hd => h d (by simp [hd]))]
    congr 1
    rw [String.append_assoc, ← String.ofList_append]; rfl

/-- A word whose every character is plain reads back as itself. -/
theorem readArgument_plain (w : String) (h : ∀ k : Nat, k < w.length → Pure.isPlainChar (JSString.slice w k (k + 1)) = true) :
    Pure.readArgument w = { ok := true, text := w } := by
  rw [Pure.readArgument, readArgumentFrom_eq, List.drop_zero, argRun_plain]
  · simp
  · intro c hc
    obtain ⟨k, hk, hck⟩ := List.mem_iff_getElem.mp hc
    have hkw : k < w.length := by simpa [String.length_toList] using hk
    have hs := h k hkw
    have e : JSString.slice w (↑k) (↑k + 1) = String.ofList [c] := by
      have := slice_one w k
      simp only [Nat.cast_add, Nat.cast_one] at this
      rw [this, List.getElem?_eq_getElem hk, hck]; rfl
    rw [← e]; exact hs

/-- `Pure.nameEnd` takes one more step at a name character. -/
theorem nameEnd_step (text : String) (j : Nat) (hj : j < text.length) (hc : Pure.isNameChar (JSString.slice text j (j + 1)) = true) :
    Pure.nameEnd text j = Pure.nameEnd text (j + 1) := by
  rw [Pure.nameEnd]
  have : ¬ (j ≥ text.length) := by omega
  simp [this, hc]

/-- `Pure.nameEnd` stops where no name character is. -/
theorem nameEnd_stop (text : String) (j : Nat) (h : ¬ (j < text.length ∧ Pure.isNameChar (JSString.slice text j (j + 1)) = true)) :
    Pure.nameEnd text j = j := by
  rw [Pure.nameEnd]
  by_cases hj : j ≥ text.length
  · simp [hj]
  · have hc : Pure.isNameChar (JSString.slice text j (j + 1)) = false := by
      cases e : Pure.isNameChar (JSString.slice text j (j + 1))
      · rfl
      · exact absurd ⟨by omega, e⟩ h
    simp [hj, hc]

theorem slice_dot_slash (p : String) : JSString.slice ("./" ++ p) 0 1 = "." := by
  rw [show ((0 : Int)) = ((0 : Nat) : Int) by rfl, slice_nat _ 0 1 (by omega)]
  simp

/-- A one-character slice inside the text is not empty. -/
theorem slice_ne_empty (t : String) (j : Nat) (hj : j < t.length) : JSString.slice t (↑j) (↑j + 1) ≠ "" := by
  rw [slice_nat t j (↑j + 1) (by omega)]
  have hlt : j < t.toList.length := by simp [String.length_toList]; omega
  rw [List.drop_eq_getElem_cons hlt]
  have h : ((↑j + 1 : Int).toNat - j) = 1 := by omega
  rw [h]
  intro e
  have h2 : (String.ofList (List.take 1 (t.toList[j] :: List.drop (j + 1) t.toList))).length = 1 := by simp; omega
  rw [e] at h2
  simp at h2

/-- A name character, as the loop of `parameterLength` tests it. -/
theorem isNameChar_of (t : String) (j : Nat) (hj : j < t.length)
    (h : 0 ≤ JSString.indexOf "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_" (JSString.slice t (↑j) (↑j + 1))) :
    Pure.isNameChar (JSString.slice t (↑j) (↑j + 1)) = true := by
  simp [Pure.isNameChar, slice_ne_empty t j hj, h]

theorem indexOf_of_isNameChar (c : String) (h : Pure.isNameChar c = true) :
    0 ≤ JSString.indexOf "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_" c := by
  simp [Pure.isNameChar] at h
  exact h.2

end ShellLineRules
