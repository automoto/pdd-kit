import «shell-words.types»

/-!
Lemmas for the proofs of `shell-words.ts`. Each reader of the TypeScript (`Pure.readShFrom`, `Pure.readPowershellFrom`)
is first shown equal to a reader over the list of the word's characters from `i` on (`shRun`, `psRun`), and each quoted
prefix to a list of characters (`shBody`, `psBody`). The round trips are then inductions over lists.
-/

namespace ShellWords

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

/-- `Pure.readShFrom` over the characters of the word from `i` on. -/
def shRun (l : List Char) (state : Int) (acc path : String) : WordReading :=
  match l with
  | [] => if state = 0 then { ok := true, text := acc } else { ok := false, text := "" }
  | c :: cs =>
    if state = 1 then
      if String.ofList [c] = "'" then shRun cs 0 acc path else shRun cs 1 (acc ++ String.ofList [c]) path
    else if state = 2 then
      if String.ofList [c] = "\n" then { ok := false, text := "" } else shRun cs 0 (acc ++ String.ofList [c]) path
    else if String.ofList [c] = "'" then shRun cs 1 acc path
    else if String.ofList [c] = "\\" then shRun cs 2 acc path
    else if String.ofList [c] = ":" then shRun cs 0 (acc ++ ":") path
    else if String.ofList ((c :: cs).take 7) = "\"$PATH\"" then shRun ((c :: cs).drop 7) 0 (acc ++ path) path
    else { ok := false, text := "" }
termination_by l.length
decreasing_by all_goals simp; try omega

theorem readShFrom_eq (w : String) (i : Nat) (state : Int) (acc path : String) :
    Pure.readShFrom w i state acc path = shRun (w.toList.drop i) state acc path := by
  rw [Pure.readShFrom]
  by_cases hi : i ≥ w.length
  · have hd : w.toList.drop i = [] := List.drop_of_length_le (by simpa [String.length_toList] using hi)
    simp [hi, hd, shRun]
  · have hlt : i < w.toList.length := by simp [String.length_toList]; omega
    have hd : w.toList.drop i = w.toList[i] :: w.toList.drop (i + 1) := List.drop_eq_getElem_cons hlt
    have h1 : JSString.slice w (↑i) (↑i + 1) = String.ofList [w.toList[i]] := by
      rw [slice_nat w i (↑i + 1) (by omega)]; congr 1
      have h : ((↑i + 1 : Int).toNat - i) = 1 := by omega
      rw [h, hd]; rfl
    have h7 : JSString.slice w (↑i) (↑i + 7) = String.ofList ((w.toList[i] :: w.toList.drop (i + 1)).take 7) := by
      rw [slice_nat w i (↑i + 7) (by omega), hd]; congr 2; omega
    have hd7 : w.toList.drop (i + 7) = (w.toList[i] :: w.toList.drop (i + 1)).drop 7 := by
      rw [← hd, List.drop_drop]
    simp only [hi, ↓reduceIte, h1, h7]
    rw [hd, shRun]
    have r1 := readShFrom_eq w (i + 1)
    have r7 := readShFrom_eq w (i + 7)
    rw [hd7] at r7
    split_ifs <;> simp_all
termination_by w.length - i
decreasing_by all_goals omega

/-- One character as sh quoting writes it inside single quotes. -/
def shPiece (c : Char) : List Char := if c = '\'' then "'\\''".toList else [c]

/-- The inside of a quoted word, as characters. -/
def shBody (l : List Char) : List Char := l.flatMap shPiece

/-- The character at `n`, as the one-character slice the generated code takes. -/
theorem slice_one (t : String) (n : Nat) :
    JSString.slice t (↑n) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  rw [slice_nat t n (↑(n + 1)) (by omega)]
  have h : ((↑(n + 1) : Int).toNat - n) = 1 := by omega
  rw [h, List.take_one, List.head?_drop]

/-- The character before `n + 1`, as the quoted prefixes take it. -/
theorem slice_prev (t : String) (n : Nat) :
    JSString.slice t (↑(n + 1) - 1) (↑(n + 1)) = String.ofList (t.toList[n]?.toList) := by
  have h : ((↑(n + 1) : Int) - 1) = ↑n := by omega
  rw [h, slice_one]

theorem shQuotedPrefix_eq (t : String) (n : Nat) :
    (Pure.shQuotedPrefix t n).toList = shBody (t.toList.take n) := by
  induction n with
  | zero => simp [Pure.shQuotedPrefix, shBody]
  | succ n ih =>
    rw [Pure.shQuotedPrefix]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    rw [String.toList_append, ih, List.take_add_one, shBody, shBody, List.flatMap_append, slice_prev]
    congr 1
    cases h : t.toList[n]? with
    | none => simp
    | some c =>
      simp only [Option.toList_some, List.flatMap_cons, List.flatMap_nil, List.append_nil, shPiece]
      by_cases hc : c = '\''
      · subst hc; decide
      · have : String.singleton c ≠ "'" := by
          intro e; apply hc; have := congrArg String.toList e; simpa using this
        simp [this, hc]

theorem shRun_body (t rest : List Char) (acc path : String) :
    shRun (shBody t ++ rest) 1 acc path = shRun rest 1 (acc ++ String.ofList t) path := by
  induction t generalizing acc with
  | nil => simp [shBody]
  | cons c t ih =>
    rw [shBody, List.flatMap_cons, ← shBody, List.append_assoc]
    by_cases hc : c = '\''
    · subst hc
      have e : shPiece '\'' ++ (shBody t ++ rest) = '\'' :: '\\' :: '\'' :: '\'' :: (shBody t ++ rest) := by
        simp [shPiece]
      rw [e]
      simp only [shRun]
      simp (config := { decide := true }) only [↓reduceIte, ih]
      congr 1
      rw [String.append_assoc]; congr 1
      rw [← String.ofList_append]; rfl
    · have e : shPiece c ++ (shBody t ++ rest) = c :: (shBody t ++ rest) := by simp [shPiece, hc]
      have hs : String.ofList [c] ≠ "'" := by
        intro h; apply hc; exact (ofList_single_eq c '\'').mp h
      rw [e, shRun]
      simp only [↓reduceIte, hs, ih, String.append_assoc]
      congr 2
      rw [← String.ofList_append]; rfl

/-- A quoted word, read from outside quotes, adds its text. -/
theorem shRun_word (t rest : List Char) (acc path : String) :
    shRun ('\'' :: (shBody t ++ '\'' :: rest)) 0 acc path = shRun rest 0 (acc ++ String.ofList t) path := by
  rw [shRun]
  simp (config := { decide := true }) only [↓reduceIte]
  rw [shRun_body, shRun]
  simp (config := { decide := true }) only [↓reduceIte]

theorem readShWord_quote (t : String) (path : String) :
    Pure.readShWord ("'" ++ Pure.shQuotedPrefix t t.length ++ "'") path = { ok := true, text := t } := by
  rw [Pure.readShWord, readShFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.shQuotedPrefix t t.length ++ "'").toList = '\'' :: (shBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, shQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, shRun_word]
  simp [shRun]

theorem shQuotedPrefix_zero (t : String) : Pure.shQuotedPrefix t 0 = "" := by
  rw [Pure.shQuotedPrefix]; simp

/-- One more character of the quoted prefix, as the loop of `shQuote` adds it. -/
theorem shQuotedPrefix_succ (t : String) (i : Nat) :
    Pure.shQuotedPrefix t (i + 1) =
      Pure.shQuotedPrefix t i ++ (if JSString.slice t ↑i (↑i + 1) = "'" then "'\\''" else JSString.slice t ↑i (↑i + 1)) := by
  rw [Pure.shQuotedPrefix]
  simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
  have h1 : ((↑(i + 1) : Int) - 1) = ↑i := by omega
  have h2 : ((↑(i + 1) : Int)) = ↑i + 1 := by omega
  rw [h1, h2]

/-- `Pure.readPowershellFrom` over the characters of the expression from `i` on. -/
def psRun (l : List Char) (state : Int) (acc separator path : String) : WordReading :=
  match l with
  | [] => if state = 2 then { ok := true, text := acc } else { ok := false, text := "" }
  | c :: cs =>
    if state = 1 then
      if Pure.isPowershellQuote (String.ofList [c]) then
        if Pure.isPowershellQuote (String.ofList (cs.take 1)) then
          psRun (cs.drop 1) 1 (acc ++ String.ofList (cs.take 1)) separator path
        else psRun cs 2 acc separator path
      else psRun cs 1 (acc ++ String.ofList [c]) separator path
    else if state = 2 then
      if String.ofList ((c :: cs).take 3) = " + " then psRun ((c :: cs).drop 3) 0 acc separator path
      else { ok := false, text := "" }
    else if Pure.isPowershellQuote (String.ofList [c]) then psRun cs 1 acc separator path
    else if String.ofList ((c :: cs).take 24) = "[IO.Path]::PathSeparator" then
      psRun ((c :: cs).drop 24) 2 (acc ++ separator) separator path
    else if String.ofList ((c :: cs).take 9) = "$env:PATH" then psRun ((c :: cs).drop 9) 2 (acc ++ path) separator path
    else { ok := false, text := "" }
termination_by l.length
decreasing_by all_goals simp; try omega

theorem readPowershellFrom_eq (w : String) (i : Nat) (state : Int) (acc separator path : String) :
    Pure.readPowershellFrom w i state acc separator path = psRun (w.toList.drop i) state acc separator path := by
  rw [Pure.readPowershellFrom]
  by_cases hi : i ≥ w.length
  · have hd : w.toList.drop i = [] := List.drop_of_length_le (by simpa [String.length_toList] using hi)
    simp [hi, hd, psRun]
  · have hlt : i < w.toList.length := by simp [String.length_toList]; omega
    have hd : w.toList.drop i = w.toList[i] :: w.toList.drop (i + 1) := List.drop_eq_getElem_cons hlt
    have h1 : JSString.slice w (↑i) (↑i + 1) = String.ofList [w.toList[i]] := by
      rw [slice_nat w i (↑i + 1) (by omega)]; congr 1
      have h : ((↑i + 1 : Int).toNat - i) = 1 := by omega
      rw [h, hd]; rfl
    have hn : JSString.slice w (↑i + 1) (↑i + 2) = String.ofList ((w.toList.drop (i + 1)).take 1) := by
      have h : ((↑i : Int) + 1) = ↑(i + 1) := by omega
      rw [h, slice_nat w (i + 1) (↑i + 2) (by omega)]; congr 2; omega
    have hk : ∀ k : Nat, JSString.slice w (↑i) (↑i + ↑k) = String.ofList ((w.toList[i] :: w.toList.drop (i + 1)).take k) := by
      intro k; rw [slice_nat w i (↑i + ↑k) (by omega), hd]; congr 2; omega
    have hdk : ∀ k : Nat, w.toList.drop (i + k) = (w.toList[i] :: w.toList.drop (i + 1)).drop k := by
      intro k; rw [← hd, List.drop_drop]
    have h3 := hk 3
    have h24 := hk 24
    have h9 := hk 9
    simp only [Nat.cast_ofNat] at h3 h24 h9
    have hd2 : w.toList.drop (i + 2) = (w.toList.drop (i + 1)).drop 1 := by rw [List.drop_drop]
    simp only [hi, ↓reduceIte, h1, hn, h3, h24, h9]
    rw [hd, psRun]
    have r1 := readPowershellFrom_eq w (i + 1)
    have r2 := readPowershellFrom_eq w (i + 2)
    have r3 := readPowershellFrom_eq w (i + 3)
    have r24 := readPowershellFrom_eq w (i + 24)
    have r9 := readPowershellFrom_eq w (i + 9)
    rw [hd2] at r2
    rw [hdk 3] at r3
    rw [hdk 24] at r24
    rw [hdk 9] at r9
    clear hdk hk hd h3 h24 h9 h1 hn hd2
    split_ifs <;> simp_all
termination_by w.length - i
decreasing_by all_goals omega

/-- A character PowerShell reads as a single quote. -/
def isQuote (c : Char) : Bool := Pure.isPowershellQuote (String.ofList [c])

/-- One character as PowerShell quoting writes it inside single quotes. -/
def psPiece (c : Char) : List Char := if isQuote c then [c, c] else [c]

/-- The inside of a quoted PowerShell string, as characters. -/
def psBody (l : List Char) : List Char := l.flatMap psPiece

theorem isPowershellQuote_empty : Pure.isPowershellQuote "" = false := by decide

theorem powershellQuotedPrefix_zero (t : String) : Pure.powershellQuotedPrefix t 0 = "" := by
  rw [Pure.powershellQuotedPrefix]; simp

theorem powershellQuotedPrefix_succ (t : String) (i : Nat) :
    Pure.powershellQuotedPrefix t (i + 1) =
      Pure.powershellQuotedPrefix t i ++
        (if Pure.isPowershellQuote (JSString.slice t ↑i (↑i + 1)) then
          JSString.slice t ↑i (↑i + 1) ++ JSString.slice t ↑i (↑i + 1)
        else JSString.slice t ↑i (↑i + 1)) := by
  rw [Pure.powershellQuotedPrefix]
  simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
  have h1 : ((↑(i + 1) : Int) - 1) = ↑i := by omega
  have h2 : ((↑(i + 1) : Int)) = ↑i + 1 := by omega
  rw [h1, h2]

theorem powershellQuotedPrefix_eq (t : String) (n : Nat) :
    (Pure.powershellQuotedPrefix t n).toList = psBody (t.toList.take n) := by
  induction n with
  | zero => simp [powershellQuotedPrefix_zero, psBody]
  | succ n ih =>
    rw [Pure.powershellQuotedPrefix]
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    rw [String.toList_append, ih, List.take_add_one, psBody, psBody, List.flatMap_append, slice_prev]
    congr 1
    cases h : t.toList[n]? with
    | none => simp [isPowershellQuote_empty]
    | some c =>
      simp only [Option.toList_some, List.flatMap_cons, List.flatMap_nil, List.append_nil, psPiece, isQuote]
      by_cases hq : Pure.isPowershellQuote (String.ofList [c]) = true
      · simp only [hq, ↓reduceIte, String.toList_append, String.toList_ofList]; rfl
      · simp only [hq, Bool.false_eq_true, ↓reduceIte, String.toList_ofList]

/-- The rest after a closing quote doesn't start with a quote, so the quote ends the string. -/
def noQuoteFirst (rest : List Char) : Prop := Pure.isPowershellQuote (String.ofList (rest.take 1)) = false

theorem psRun_body (t rest : List Char) (acc separator path : String) :
    psRun (psBody t ++ rest) 1 acc separator path = psRun rest 1 (acc ++ String.ofList t) separator path := by
  induction t generalizing acc with
  | nil => simp [psBody]
  | cons c t ih =>
    rw [psBody, List.flatMap_cons, ← psBody, List.append_assoc]
    by_cases hc : isQuote c = true
    · have e : psPiece c ++ (psBody t ++ rest) = c :: c :: (psBody t ++ rest) := by simp [psPiece, hc]
      rw [e, psRun]
      have hq : Pure.isPowershellQuote (String.ofList [c]) = true := hc
      simp only [↓reduceIte, hq, List.take_succ_cons, List.take_zero, List.drop_succ_cons, List.drop_zero, ih,
        String.append_assoc]
      congr 2
      rw [← String.ofList_append]; rfl
    · have e : psPiece c ++ (psBody t ++ rest) = c :: (psBody t ++ rest) := by simp [psPiece, hc]
      have hq : Pure.isPowershellQuote (String.ofList [c]) = false := by simpa [isQuote] using hc
      rw [e, psRun]
      simp only [↓reduceIte, hq, ih, String.append_assoc, Bool.false_eq_true]
      congr 2
      rw [← String.ofList_append]; rfl

/-- A quoted string, read where a term starts, adds its text and ends the term. -/
theorem psRun_string (t rest : List Char) (acc separator path : String) (h : noQuoteFirst rest) :
    psRun ('\'' :: (psBody t ++ '\'' :: rest)) 0 acc separator path = psRun rest 2 (acc ++ String.ofList t) separator path := by
  rw [psRun]
  have hq : Pure.isPowershellQuote (String.ofList ['\'']) = true := by decide
  simp (config := { decide := true }) only [↓reduceIte]
  rw [psRun_body, psRun]
  simp only [↓reduceIte, hq]
  rw [noQuoteFirst] at h
  simp [h]

theorem readPowershellExpression_quote (t separator path : String) :
    Pure.readPowershellExpression ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'") separator path =
      { ok := true, text := t } := by
  rw [Pure.readPowershellExpression, readPowershellFrom_eq, List.drop_zero]
  have e : ("'" ++ Pure.powershellQuotedPrefix t t.length ++ "'").toList = '\'' :: (psBody t.toList ++ '\'' :: []) := by
    rw [String.toList_append, String.toList_append, powershellQuotedPrefix_eq, ← String.length_toList, List.take_length]
    simp
  rw [e, psRun_string _ _ _ _ _ (by simp [noQuoteFirst, isPowershellQuote_empty])]
  simp [psRun]

/-! ### The sh PATH line -/

/-- One folder as an sh word, as characters. -/
def shWord (f : String) : List Char := '\'' :: (shBody f.toList ++ ['\''])

/-- The folders of an sh PATH line, `:` between them, as characters. -/
def shJoin : List String → List Char
  | [] => []
  | f :: fs => shWord f ++ fs.flatMap (fun g => ':' :: shWord g)

theorem shJoin_snoc (l : List String) (g : String) :
    shJoin (l ++ [g]) = shJoin l ++ (if l = [] then shWord g else ':' :: shWord g) := by
  cases l with
  | nil => simp [shJoin]
  | cons f fs => simp [shJoin, List.flatMap_append]

/-- The guarded read of the `k`-th folder is the plain one: out of range, both are "". -/
theorem guardedFolder (folders : Array String) (k : Nat) :
    (if k + 1 ≤ folders.size then folders[k + 1 - 1]! else "") = folders[k]! := by
  split
  · simp
  · rename_i h
    simp [getElem!_neg, show ¬ k < folders.size by omega]

theorem shPathPrefix_zero (folders : Array String) : Pure.shPathPrefix folders 0 = "export PATH=" := by
  rw [Pure.shPathPrefix]; simp

theorem shPathPrefix_succ (folders : Array String) (k : Nat) :
    Pure.shPathPrefix folders (k + 1) =
      Pure.shPathPrefix folders k ++ (if k + 1 > 1 then ":" else "") ++ "'" ++
        Pure.shQuotedPrefix folders[k]! folders[k]!.length ++ "'" := by
  rw [Pure.shPathPrefix]; simp only [guardedFolder]; simp

theorem shQuotedPrefix_full (t : String) : (Pure.shQuotedPrefix t t.length).toList = shBody t.toList := by
  rw [shQuotedPrefix_eq, ← String.length_toList, List.take_length]

theorem shPathPrefix_eq (folders : Array String) (k : Nat) (hk : k ≤ folders.size) :
    (Pure.shPathPrefix folders k).toList = "export PATH=".toList ++ shJoin (folders.toList.take k) := by
  induction k with
  | zero => simp [shPathPrefix_zero, shJoin]
  | succ k ih =>
    have hlt : k < folders.size := by omega
    rw [shPathPrefix_succ, List.take_add_one, List.getElem?_eq_getElem (by simpa using hlt),
      Option.toList_some, shJoin_snoc]
    simp only [String.toList_append]
    rw [ih (by omega)]
    have hg : folders.toList[k] = folders[k]! := by simp [hlt]
    rw [hg]
    have hne : folders.toList ≠ [] := by
      intro h
      have h2 : folders.toList.length = 0 := by rw [h]; rfl
      rw [Array.length_toList] at h2; omega
    have hl : (List.take k folders.toList = []) ↔ k = 0 := by simp [List.take_eq_nil_iff, hne]
    by_cases h0 : k = 0
    · have : List.take k folders.toList = [] := hl.mpr h0
      have hgt : ¬ (k + 1 > 1) := by omega
      simp only [this, ↓reduceIte, hgt]
      simp [shWord, shQuotedPrefix_full]
    · have : ¬ (List.take k folders.toList = []) := fun h => h0 (hl.mp h)
      have hgt : k + 1 > 1 := by omega
      simp only [this, ↓reduceIte, hgt]
      simp [shWord, shQuotedPrefix_full]

/-- A quoted folder, read from outside quotes, adds its text. -/
theorem shRun_shWord (f : String) (rest : List Char) (acc path : String) :
    shRun (shWord f ++ rest) 0 acc path = shRun rest 0 (acc ++ f) path := by
  rw [shWord, List.cons_append, List.append_assoc, List.cons_append, List.nil_append, shRun_word, String.ofList_toList]

theorem shRun_shJoin (f : String) (fs : List String) (rest : List Char) (acc path : String) :
    shRun (shJoin (f :: fs) ++ rest) 0 acc path = shRun rest 0 (acc ++ String.intercalate ":" (f :: fs)) path := by
  induction fs generalizing f acc with
  | nil => simp [shJoin, shRun_shWord]
  | cons g gs ih =>
    have e : shJoin (f :: g :: gs) = shWord f ++ ':' :: shJoin (g :: gs) := by simp [shJoin]
    rw [e, List.append_assoc, shRun_shWord, List.cons_append, shRun]
    simp (config := { decide := true }) only [↓reduceIte]
    rw [ih, String.intercalate_cons_cons]
    simp [String.append_assoc]

theorem readShPathLine_line (folders : Array String) (path : String) (h : 0 < folders.size) :
    Pure.readShPathLine (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") path =
      { ok := true, text := String.intercalate ":" folders.toList ++ ":" ++ path } := by
  have e : (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"").toList =
      "export PATH=".toList ++ (shJoin folders.toList ++ ":\"$PATH\"".toList) := by
    rw [String.toList_append, shPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") 0 12 = "export PATH=" := by
    have hs := slice_nat (Pure.shPathPrefix folders folders.size ++ ":\"$PATH\"") 0 12 (by omega)
    rw [Nat.cast_zero] at hs
    rw [hs, e]
    simp
  rw [Pure.readShPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readShFrom_eq, e, List.drop_left' (by decide)]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, shRun_shJoin]
  simp (config := { decide := true }) [shRun, String.append_assoc]

/-! ### The PowerShell PATH line -/

/-- One folder as a PowerShell string, as characters. -/
def psWord (f : String) : List Char := '\'' :: (psBody f.toList ++ ['\''])

/-- What follows each folder on the PowerShell PATH line. -/
def psSeparatorTerm : List Char := " + [IO.Path]::PathSeparator + ".toList

/-- The folders of a PowerShell PATH line, each followed by the separator term, as characters. -/
def psTerms (fs : List String) : List Char := fs.flatMap (fun f => psWord f ++ psSeparatorTerm)

theorem powershellPathPrefix_zero (folders : Array String) : Pure.powershellPathPrefix folders 0 = "$env:PATH = " := by
  rw [Pure.powershellPathPrefix]; simp

theorem powershellPathPrefix_succ (folders : Array String) (k : Nat) :
    Pure.powershellPathPrefix folders (k + 1) =
      Pure.powershellPathPrefix folders k ++ "'" ++ Pure.powershellQuotedPrefix folders[k]! folders[k]!.length ++
        "' + [IO.Path]::PathSeparator + " := by
  rw [Pure.powershellPathPrefix]; simp only [guardedFolder]; simp

theorem powershellQuotedPrefix_full (t : String) :
    (Pure.powershellQuotedPrefix t t.length).toList = psBody t.toList := by
  rw [powershellQuotedPrefix_eq, ← String.length_toList, List.take_length]

theorem powershellPathPrefix_eq (folders : Array String) (k : Nat) (hk : k ≤ folders.size) :
    (Pure.powershellPathPrefix folders k).toList = "$env:PATH = ".toList ++ psTerms (folders.toList.take k) := by
  induction k with
  | zero => simp [powershellPathPrefix_zero, psTerms]
  | succ k ih =>
    have hlt : k < folders.size := by omega
    rw [powershellPathPrefix_succ, List.take_add_one, List.getElem?_eq_getElem (by simpa using hlt),
      Option.toList_some, psTerms, List.flatMap_append, ← psTerms]
    simp only [String.toList_append]
    rw [ih (by omega)]
    have hg : folders.toList[k] = folders[k]! := by simp [hlt]
    rw [hg]
    simp [psWord, psSeparatorTerm, powershellQuotedPrefix_full]

theorem psRun_term (f : String) (rest : List Char) (acc separator path : String) :
    psRun (psWord f ++ psSeparatorTerm ++ rest) 0 acc separator path =
      psRun rest 0 (acc ++ f ++ separator) separator path := by
  have e : psWord f ++ psSeparatorTerm ++ rest = '\'' :: (psBody f.toList ++ '\'' :: (psSeparatorTerm ++ rest)) := by
    simp [psWord]
  rw [e, psRun_string _ _ _ _ _ (by simp [noQuoteFirst, psSeparatorTerm]; decide), String.ofList_toList]
  have e2 : psSeparatorTerm ++ rest = ' ' :: ('+' :: ' ' :: ("[IO.Path]::PathSeparator".toList ++ " + ".toList ++ rest)) := by
    simp [psSeparatorTerm]
  rw [e2, psRun]
  simp (config := { decide := true }) only [↓reduceIte, List.take_succ_cons, List.drop_succ_cons, List.take_zero,
    List.drop_zero]
  simp (config := { decide := true }) [psRun]

theorem psRun_terms (fs : List String) (rest : List Char) (acc separator path : String) :
    psRun (psTerms fs ++ rest) 0 acc separator path =
      psRun rest 0 (acc ++ String.join (fs.map (fun f => f ++ separator))) separator path := by
  induction fs generalizing acc with
  | nil => simp [psTerms]
  | cons f fs ih =>
    rw [psTerms, List.flatMap_cons, ← psTerms, List.append_assoc, psRun_term, ih]
    simp [String.append_assoc]

theorem join_separated (f : String) (fs : List String) (separator : String) :
    String.join ((f :: fs).map (fun g => g ++ separator)) = String.intercalate separator (f :: fs) ++ separator := by
  induction fs generalizing f with
  | nil => simp
  | cons g gs ih =>
    rw [List.map_cons, String.join_cons, ih, String.intercalate_cons_cons]
    simp [String.append_assoc]

theorem readPowershellPathLine_line (folders : Array String) (separator path : String) (h : 0 < folders.size) :
    Pure.readPowershellPathLine (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") separator path =
      { ok := true, text := String.intercalate separator folders.toList ++ separator ++ path } := by
  have e : (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH").toList =
      "$env:PATH = ".toList ++ (psTerms folders.toList ++ "$env:PATH".toList) := by
    rw [String.toList_append, powershellPathPrefix_eq folders folders.size (Nat.le_refl _), ← Array.length_toList,
      List.take_length, List.append_assoc]
  have hhead : JSString.slice (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") 0 12 = "$env:PATH = " := by
    have hs := slice_nat (Pure.powershellPathPrefix folders folders.size ++ "$env:PATH") 0 12 (by omega)
    rw [Nat.cast_zero] at hs
    rw [hs, e]
    simp
  rw [Pure.readPowershellPathLine]
  simp only [hhead, ne_eq, not_true_eq_false, ↓reduceIte]
  rw [readPowershellFrom_eq, e, List.drop_left' (by decide), psRun_terms]
  obtain ⟨f, fs, hfs⟩ : ∃ f fs, folders.toList = f :: fs := by
    cases hl : folders.toList with
    | nil => simp [← Array.length_toList, hl] at h
    | cons f fs => exact ⟨f, fs, rfl⟩
  rw [hfs, join_separated]
  simp (config := { decide := true }) [psRun, String.append_assoc]

end ShellWords
