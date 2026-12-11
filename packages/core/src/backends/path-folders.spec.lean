/-
  What the proofs of path-folders.ts use. The readers in path-folders.ts read a text by index; here each is read again
  as a function on the text's characters as a list (readWin, readPos), and the writers' specs as functions on lists
  (textWin, textPos), so that a text written and read back can be followed one folder at a time.
-/
import «path-folders.types»

namespace PathFolders

/-- A slice is the characters from its start, as many as its end less its start. -/
theorem slice_toList (s : String) (a b : Int) (ha : 0 ≤ a) (hb : 0 ≤ b) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp only [JSString.slice, String.toList_ofList, show ¬ a < 0 from by omega, show ¬ b < 0 from by omega, ↓reduceIte]
  -- The slice clamps its ends to the text, as JavaScript's does, which takes the same characters from ends at or past 0.
  rw [show (min (↑s.length) a).toNat = min s.length a.toNat by omega,
    show (min (↑s.length) b).toNat = min s.length b.toNat by omega]
  rcases (show a.toNat < s.length ∨ s.length ≤ a.toNat by omega) with hA | hA
  · rw [Nat.min_eq_right hA.le]
    rcases (show b.toNat ≤ s.length ∨ s.length < b.toNat by omega) with hB | hB
    · rw [Nat.min_eq_right hB]
    · rw [Nat.min_eq_left hB.le, List.take_of_length_le (by simp [String.length_toList]),
        List.take_of_length_le (by simp [String.length_toList]; omega)]
  · rw [Nat.min_eq_left hA, List.drop_of_length_le (by simp [String.length_toList]),
      List.drop_of_length_le (by simp [String.length_toList]; omega)]
    simp

/-- A slice one long at `i` is the character there. -/
theorem slice_one (s : String) (i : Nat) (h : i < s.length) :
    JSString.slice s (↑i) (↑i + 1) = String.singleton (s.toList[i]'(by simpa [String.length_toList] using h)) := by
  apply String.ext
  rw [slice_toList s (↑i) (↑i + 1) (by omega) (by omega)]
  have e : ((↑i : Int) + 1).toNat - (↑i : Int).toNat = 1 := by omega
  rw [e, Int.toNat_natCast, List.drop_eq_getElem_cons (by simpa [String.length_toList] using h), String.toList_singleton]
  rfl

theorem singleton_eq_iff (c d : Char) : String.singleton c = String.singleton d ↔ c = d := by
  constructor
  · intro h
    have := congrArg String.toList h
    simpa only [String.toList_singleton, List.cons.injEq, and_true] using this
  · intro h; rw [h]

theorem quote_lit : "\"" = String.singleton '"' := by decide
theorem semi_lit : ";" = String.singleton ';' := by decide
theorem colon_lit : ":" = String.singleton ':' := by decide

/-- Windows' reading of a list of characters, with the reader's state: the quote, the folder so far and the folders. -/
def readWin : List Char → Bool → String → Array String → Array String
  | [], _, folder, folders => Pure.keptFolder folders folder
  | c :: cs, quoted, folder, folders =>
    if c = '"' then readWin cs (!quoted) folder folders
    else if c = ';' ∧ quoted = false then readWin cs quoted "" (Pure.keptFolder folders folder)
    else readWin cs quoted (folder ++ String.singleton c) folders

/-- POSIX's reading of a list of characters. -/
def readPos : List Char → String → Array String → Array String
  | [], folder, folders => folders ++ #[folder]
  | c :: cs, folder, folders =>
    if c = ':' then readPos cs "" (folders ++ #[folder])
    else readPos cs (folder ++ String.singleton c) folders

/-- The index reader from `i` is the list reader on the characters from `i`. -/
theorem readWindowsFrom_eq (path : String) (i : Nat) (quoted : Bool) (folder : String) (folders : Array String) :
    Pure.readWindowsFrom path i quoted folder folders = readWin (path.toList.drop i) quoted folder folders := by
  induction h : path.length - i generalizing i quoted folder folders with
  | zero =>
    rw [Pure.readWindowsFrom]
    have hi : i ≥ path.length := by omega
    simp only [hi, ↓reduceIte]
    rw [List.drop_of_length_le (by simp [String.length_toList]; omega)]
    rfl
  | succ n ih =>
    rw [Pure.readWindowsFrom]
    have hi : i < path.length := by omega
    have hl : i < path.toList.length := by simpa [String.length_toList] using hi
    simp only [show ¬ (i ≥ path.length) from by omega, ↓reduceIte]
    rw [slice_one path i hi, List.drop_eq_getElem_cons hl]
    have e : ∀ q f fs, Pure.readWindowsFrom path (i + 1) q f fs = readWin (path.toList.drop (i + 1)) q f fs :=
      fun q f fs => ih (i + 1) q f fs (by omega)
    simp only [readWin, quote_lit, semi_lit, singleton_eq_iff, e]
    cases quoted <;> simp

/-- The POSIX index reader from `i` is the list reader on the characters from `i`. -/
theorem readPosixFrom_eq (path : String) (i : Nat) (folder : String) (folders : Array String) :
    Pure.readPosixFrom path i folder folders = readPos (path.toList.drop i) folder folders := by
  induction h : path.length - i generalizing i folder folders with
  | zero =>
    rw [Pure.readPosixFrom]
    have hi : i ≥ path.length := by omega
    simp only [hi, ↓reduceIte]
    rw [List.drop_of_length_le (by simp [String.length_toList]; omega)]
    rfl
  | succ n ih =>
    rw [Pure.readPosixFrom]
    have hi : i < path.length := by omega
    have hl : i < path.toList.length := by simpa [String.length_toList] using hi
    simp only [show ¬ (i ≥ path.length) from by omega, ↓reduceIte]
    rw [slice_one path i hi, List.drop_eq_getElem_cons hl]
    have e : ∀ f fs, Pure.readPosixFrom path (i + 1) f fs = readPos (path.toList.drop (i + 1)) f fs :=
      fun f fs => ih (i + 1) f fs (by omega)
    simp only [readPos, colon_lit, singleton_eq_iff, e]

/-- The trim's first loop goes on past a trim space. -/
theorem firstKept_succ (text : String) (i : Nat) (h : i < text.length)
    (hs : Pure.isTrimSpace (JSString.slice text (↑i) (↑i + 1)) = true) :
    Pure.firstKept text i = Pure.firstKept text (i + 1) := by
  rw [Pure.firstKept]; simp [h, hs]

/-- And stops anywhere else. -/
theorem firstKept_stop (text : String) (i : Nat)
    (h : ¬(i < text.length ∧ Pure.isTrimSpace (JSString.slice text (↑i) (↑i + 1)) = true)) :
    Pure.firstKept text i = i := by
  rw [Pure.firstKept]; split <;> simp_all

/-- The trim's second loop goes on down past a trim space. -/
theorem lastKept_succ (text : String) (start : Int) (e : Nat) (h0 : e > 0) (h1 : (e : Int) > start)
    (hs : Pure.isTrimSpace (JSString.slice text (↑e - 1) ↑e) = true) :
    Pure.lastKept text start e = Pure.lastKept text start (e - 1) := by
  rw [Pure.lastKept]; simp [h0, h1, hs]

/-- And stops anywhere else. -/
theorem lastKept_stop (text : String) (start : Int) (e : Nat)
    (h : ¬(e > 0 ∧ (e : Int) > start ∧ Pure.isTrimSpace (JSString.slice text (↑e - 1) ↑e) = true)) :
    Pure.lastKept text start e = e := by
  rw [Pure.lastKept]; split <;> simp_all

theorem rwf_end (path : String) (i : Nat) (q : Bool) (f : String) (fs : Array String) (h : ¬ i < path.length) :
    Pure.readWindowsFrom path i q f fs = Pure.keptFolder fs f := by
  rw [Pure.readWindowsFrom]; simp [show i ≥ path.length from by omega]

theorem rwf_step (path : String) (i : Nat) (q : Bool) (f : String) (fs : Array String) (h : i < path.length) :
    Pure.readWindowsFrom path i q f fs =
      if JSString.slice path i (i + 1) = "\"" then Pure.readWindowsFrom path (i + 1) (!q) f fs
      else if JSString.slice path i (i + 1) = ";" ∧ q = false then Pure.readWindowsFrom path (i + 1) q "" (Pure.keptFolder fs f)
      else Pure.readWindowsFrom path (i + 1) q (f ++ JSString.slice path i (i + 1)) fs := by
  rw [Pure.readWindowsFrom]; simp [show ¬ i ≥ path.length from by omega]

theorem rpf_end (path : String) (i : Nat) (f : String) (fs : Array String) (h : ¬ i < path.length) :
    Pure.readPosixFrom path i f fs = fs ++ #[f] := by
  rw [Pure.readPosixFrom]; simp [show i ≥ path.length from by omega]

theorem rpf_step (path : String) (i : Nat) (f : String) (fs : Array String) (h : i < path.length) :
    Pure.readPosixFrom path i f fs =
      if JSString.slice path i (i + 1) = ":" then Pure.readPosixFrom path (i + 1) "" (fs ++ #[f])
      else Pure.readPosixFrom path (i + 1) (f ++ JSString.slice path i (i + 1)) fs := by
  rw [Pure.readPosixFrom]; simp [show ¬ i ≥ path.length from by omega]

/-! The writers, read back. -/

/-- A search for one character `c` from `idx` answers -1 exactly when `c` isn't there. -/
theorem go_single_neg (l : List Char) (c : Char) (idx : Nat) :
    JSString.indexOf.go l [c] idx = -1 ↔ c ∉ l := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go]
  | cons x xs ih =>
    simp only [JSString.indexOf.go]
    by_cases h : c = x
    · subst h; simp [List.isPrefixOf]
    · have hp : [c].isPrefixOf (x :: xs) = false := by simp [List.isPrefixOf]; exact h
      rw [hp]
      simp only [Bool.false_eq_true, ↓reduceIte]
      rw [ih (idx + 1)]
      simp [h]

theorem go_single_ge (l : List Char) (c : Char) (idx : Nat) :
    JSString.indexOf.go l [c] idx = -1 ∨ (idx : Int) ≤ JSString.indexOf.go l [c] idx := by
  induction l generalizing idx with
  | nil => simp [JSString.indexOf.go]
  | cons x xs ih =>
    simp only [JSString.indexOf.go]
    split
    · right; exact le_refl _
    · rcases ih (idx + 1) with h | h
      · left; exact h
      · right; push_cast at h; omega

/-- `indexOf` of one character is its search. -/
theorem indexOf_single_go (s : String) (c : Char) :
    JSString.indexOf s (String.singleton c) = JSString.indexOf.go s.toList [c] 0 := by
  unfold JSString.indexOf
  rw [String.toList_singleton]

/-- `indexOf` of one character is negative exactly when the character isn't in the text. -/
theorem indexOf_single_neg (s : String) (c : Char) :
    JSString.indexOf s (String.singleton c) < 0 ↔ c ∉ s.toList := by
  rw [indexOf_single_go, ← go_single_neg s.toList c 0]
  rcases go_single_ge s.toList c 0 with h | h
  · rw [h]; simp
  · constructor
    · intro hn; push_cast at h; omega
    · intro he; rw [he]; simp

/-- What quotedFolder writes, as characters. -/
theorem quoted_toList (f : String) :
    (Pure.quotedFolder f).toList = if ';' ∈ f.toList then '"' :: f.toList ++ ['"'] else f.toList := by
  unfold Pure.quotedFolder
  have e := indexOf_single_neg f ';'
  rw [← semi_lit] at e
  by_cases h : ';' ∈ f.toList
  · have : JSString.indexOf f ";" ≥ 0 := by
      by_contra hc; exact (e.mp (by omega)) h
    simp only [this, ↓reduceIte, h]
    simp [String.toList_append, quote_lit]
  · have : ¬ JSString.indexOf f ";" ≥ 0 := by
      intro hc; have := e.mpr h; omega
    simp [this, h]

/-- The trim leaves a text alone when its first and last characters aren't trim spaces. -/
theorem trimSpec_plain (f : String)
    (h1 : ¬ Pure.isTrimSpace (JSString.slice f 0 1) = true)
    (h2 : ¬ Pure.isTrimSpace (JSString.slice f (↑f.length - 1) ↑f.length) = true) :
    Pure.trimSpec f = f := by
  unfold Pure.trimSpec
  have e0 : Pure.firstKept f 0 = ((0 : Nat) : Int) :=
    firstKept_stop f 0 (by rintro ⟨_, h⟩; exact h1 (by simpa using h))
  rw [e0]
  have e1 : Pure.lastKept f ((0 : Nat) : Int) f.length = f.length :=
    lastKept_stop f _ f.length (by rintro ⟨_, _, h⟩; exact h2 h)
  rw [e1]
  apply String.ext
  rw [slice_toList f ((0 : Nat) : Int) (f.length : Int) (by omega) (by omega)]
  simp [String.length_toList]

theorem trimSpec_empty : Pure.trimSpec "" = "" := by
  unfold Pure.trimSpec
  rw [firstKept_stop "" 0 (by simp)]
  rw [lastKept_stop "" _ "".length (by simp)]
  apply String.ext
  rw [slice_toList "" ((0 : Nat) : Int) ("".length : Int) (by omega) (by omega)]
  simp

/-- A plain folder: something, no double quote, and no trim space at either end. -/
theorem plain_facts (f : String) (h : Pure.plainFolder f = true) :
    f ≠ "" ∧ '"' ∉ f.toList ∧ Pure.trimSpec f = f := by
  have h' : 0 < f.length ∧ JSString.indexOf f "\"" < 0 ∧
      ¬ Pure.isTrimSpace (JSString.slice f 0 1) = true ∧
      ¬ Pure.isTrimSpace (JSString.slice f (↑f.length - 1) ↑f.length) = true := by
    simpa [Pure.plainFolder] using h
  obtain ⟨h0, hq, h1, h2⟩ := h'
  refine ⟨?_, ?_, trimSpec_plain f h1 h2⟩
  · intro e; rw [e] at h0; simp at h0
  · exact (indexOf_single_neg f '"').mp (by rw [← quote_lit]; exact hq)

theorem keptFolder_plain (acc : Array String) (f : String) (h : Pure.plainFolder f = true) :
    Pure.keptFolder acc f = acc ++ #[f] := by
  obtain ⟨hne, _, ht⟩ := plain_facts f h
  unfold Pure.keptFolder; rw [ht]; simp [hne]

theorem keptFolder_empty (acc : Array String) : Pure.keptFolder acc "" = acc := by
  unfold Pure.keptFolder; rw [trimSpec_empty]; simp

/-- Reading characters that are no double quote, and no `;` unless a quote is open, adds them to the folder. -/
theorem readWin_run (l r : List Char) (q : Bool) (f : String) (acc : Array String)
    (hq : '"' ∉ l) (hs : q = true ∨ ';' ∉ l) :
    readWin (l ++ r) q f acc = readWin r q (f ++ String.ofList l) acc := by
  induction l generalizing f with
  | nil => simp
  | cons c cs ih =>
    have hc : c ≠ '"' := fun e => hq (e ▸ List.mem_cons_self)
    have hsc : ¬ (c = ';' ∧ q = false) := by
      rintro ⟨e, hf⟩; rcases hs with hs | hs
      · simp [hf] at hs
      · exact hs (e ▸ List.mem_cons_self)
    simp only [List.cons_append, readWin, hc, ↓reduceIte, hsc]
    rw [ih (f ++ String.singleton c) (fun m => hq (List.mem_cons_of_mem _ m))
      (by rcases hs with hs | hs; exact Or.inl hs; exact Or.inr (fun m => hs (List.mem_cons_of_mem _ m)))]
    congr 1
    apply String.ext
    simp [String.toList_append, String.toList_singleton]

/-- Reading a plain folder as the writer writes it, then `;`, keeps the folder and starts the next. -/
theorem readWin_folder (f : String) (r : List Char) (acc : Array String) (h : Pure.plainFolder f = true) :
    readWin ((Pure.quotedFolder f).toList ++ ';' :: r) false "" acc = readWin r false "" (acc ++ #[f]) := by
  obtain ⟨_, hq, _⟩ := plain_facts f h
  rw [quoted_toList]
  by_cases hs : ';' ∈ f.toList
  · simp only [hs, ↓reduceIte, List.cons_append, List.append_assoc]
    simp only [readWin, ↓reduceIte, Bool.not_false]
    rw [readWin_run f.toList _ true "" acc hq (Or.inl rfl)]
    simp [readWin, keptFolder_plain acc f h]
  · simp only [hs, ↓reduceIte]
    rw [readWin_run f.toList _ false "" acc hq (Or.inr hs)]
    simp [readWin, keptFolder_plain acc f h]

/-- Reading the last plain folder as the writer writes it keeps it. -/
theorem readWin_last (f : String) (acc : Array String) (h : Pure.plainFolder f = true) :
    readWin (Pure.quotedFolder f).toList false "" acc = acc ++ #[f] := by
  obtain ⟨_, hq, _⟩ := plain_facts f h
  rw [quoted_toList]
  by_cases hs : ';' ∈ f.toList
  · simp only [hs, ↓reduceIte]
    rw [List.cons_append, readWin]
    simp only [↓reduceIte, Bool.not_false]
    rw [readWin_run f.toList _ true "" acc hq (Or.inl rfl)]
    simp [readWin, keptFolder_plain acc f h]
  · simp only [hs, ↓reduceIte]
    rw [show f.toList = f.toList ++ [] by simp, readWin_run f.toList [] false "" acc hq (Or.inr hs)]
    simp [readWin, keptFolder_plain acc f h]

/-- The Windows writer's text for a list of folders. -/
def textWin : List String → String
  | [] => ""
  | [f] => Pure.quotedFolder f
  | f :: g :: rest => Pure.quotedFolder f ++ ";" ++ textWin (g :: rest)

/-- What the Windows writer writes reads back as its folders, when each is plain. -/
theorem readWin_textWin (l : List String) (acc : Array String) (h : ∀ f ∈ l, Pure.plainFolder f = true) :
    readWin (textWin l).toList false "" acc = acc ++ l.toArray := by
  induction l generalizing acc with
  | nil => simp [textWin, readWin, keptFolder_empty]
  | cons f rest ih =>
    cases rest with
    | nil => simp [textWin, readWin_last f acc (h f List.mem_cons_self)]
    | cons g rest' =>
      simp only [textWin, String.toList_append, semi_lit, String.toList_singleton, List.append_assoc,
        List.singleton_append]
      rw [readWin_folder f _ acc (h f List.mem_cons_self)]
      rw [show textWin (g :: rest') = textWin (g :: rest') from rfl]
      rw [ih (acc ++ #[f]) (fun x hx => h x (List.mem_cons_of_mem _ hx))]
      simp

/-- The writer's map-and-join is textWin. -/
theorem windowsText_eq (l : List String) :
    String.intercalate ";" (l.map Pure.quotedFolder) = textWin l := by
  induction l with
  | nil => simp [textWin]
  | cons f rest ih =>
    cases rest with
    | nil => simp [textWin]
    | cons g rest' =>
      simp only [List.map_cons, String.intercalate_cons_cons] at ih ⊢
      rw [ih]; rfl

/-- The Windows writer's spec is textWin of its folders. -/
theorem windowsText_list (l : List String) : Pure.windowsText l.toArray = textWin l := by
  induction l with
  | nil => rw [Pure.windowsText]; simp [textWin]
  | cons f rest ih =>
    rw [Pure.windowsText]
    cases rest with
    | nil => simp [textWin]
    | cons g rest' =>
      have e : (f :: g :: rest').toArray.extract 1 (f :: g :: rest').toArray.size = (g :: rest').toArray := by
        simp
      simp only [e, ih]
      simp [textWin]

theorem windowsText_eq' (fs : Array String) : Pure.windowsText fs = textWin fs.toList := by
  rw [← windowsText_list fs.toList, Array.toArray_toList]

/-- The POSIX writer's text for a list of folders. -/
def textPos : List String → String
  | [] => ""
  | [f] => f
  | f :: g :: rest => f ++ ":" ++ textPos (g :: rest)

theorem readPos_run (l r : List Char) (f : String) (acc : Array String) (hs : ':' ∉ l) :
    readPos (l ++ r) f acc = readPos r (f ++ String.ofList l) acc := by
  induction l generalizing f with
  | nil => simp
  | cons c cs ih =>
    have hc : c ≠ ':' := fun e => hs (e ▸ List.mem_cons_self)
    simp only [List.cons_append, readPos, hc, ↓reduceIte]
    rw [ih (f ++ String.singleton c) (fun m => hs (List.mem_cons_of_mem _ m))]
    congr 1
    apply String.ext
    simp [String.toList_append, String.toList_singleton]

/-- What the POSIX writer writes reads back as its folders, unfiltered, when there is one and none holds `:`. -/
theorem readPos_textPos (l : List String) (acc : Array String) (hne : l ≠ []) (h : ∀ f ∈ l, ':' ∉ f.toList) :
    readPos (textPos l).toList "" acc = acc ++ l.toArray := by
  induction l generalizing acc with
  | nil => exact absurd rfl hne
  | cons f rest ih =>
    cases rest with
    | nil =>
      simp only [textPos]
      rw [show f.toList = f.toList ++ [] by simp, readPos_run f.toList [] "" acc (h f List.mem_cons_self)]
      simp [readPos]
    | cons g rest' =>
      simp only [textPos, String.toList_append, colon_lit, String.toList_singleton, List.append_assoc,
        List.singleton_append]
      rw [readPos_run f.toList _ "" acc (h f List.mem_cons_self)]
      simp only [readPos, ↓reduceIte]
      rw [ih _ (by simp) (fun x hx => h x (List.mem_cons_of_mem _ hx))]
      simp

theorem posixText_eq (l : List String) : String.intercalate ":" l = textPos l := by
  induction l with
  | nil => simp [textPos]
  | cons f rest ih =>
    cases rest with
    | nil => simp [textPos]
    | cons g rest' =>
      simp only [String.intercalate_cons_cons] at ih ⊢
      rw [ih]; rfl

/-- The POSIX writer's spec is textPos of its folders. -/
theorem posixText_list (l : List String) : Pure.posixText l.toArray = textPos l := by
  induction l with
  | nil => rw [Pure.posixText]; simp [textPos]
  | cons f rest ih =>
    rw [Pure.posixText]
    cases rest with
    | nil => simp [textPos]
    | cons g rest' =>
      have e : (f :: g :: rest').toArray.extract 1 (f :: g :: rest').toArray.size = (g :: rest').toArray := by
        simp
      simp only [e, ih]
      simp [textPos]

theorem posixText_eq' (fs : Array String) : Pure.posixText fs = textPos fs.toList := by
  rw [← posixText_list fs.toList, Array.toArray_toList]

theorem windowsPathText_eq (fs : Array String) : Pure.windowsPathText fs = textWin fs.toList := by
  unfold Pure.windowsPathText
  rw [← windowsText_eq, Array.toList_map]
  rfl

theorem posixPathText_eq (fs : Array String) : Pure.posixPathText fs = textPos fs.toList := by
  unfold Pure.posixPathText
  rw [posixText_eq]

/-- The Windows writer's text, as its second contract states it. -/
theorem windowsPathText_text (fs : Array String) : Pure.windowsPathText fs = Pure.windowsText fs := by
  rw [windowsPathText_eq, windowsText_eq']

/-- The POSIX writer's text, as its second contract states it. -/
theorem posixPathText_text (fs : Array String) : Pure.posixPathText fs = Pure.posixText fs := by
  rw [posixPathText_eq, posixText_eq']

/-- A claim about each folder by index is a claim about each folder of the list. -/
theorem forall_mem_of_index (fs : Array String) (p : String → Prop) (h : ∀ k < fs.size, p fs[k]!) :
    ∀ f ∈ fs.toList, p f := by
  intro f hf
  obtain ⟨k, hk, rfl⟩ := List.mem_iff_getElem.mp hf
  have hk' : k < fs.size := by simpa using hk
  have := h k hk'
  rw [getElem!_pos fs k hk'] at this
  simpa using this

/-! The share rule: the first separator from the third character on, found with two searches. -/

/-- Whether the character at `n` is a separator. -/
def sepAt (l : List Char) (n : Nat) : Prop := ∃ h : n < l.length, l[n] = '\\' ∨ l[n] = '/'

/-- A search for one character from `idx` answers `idx + n` exactly when it is at `n` and not before. -/
theorem go_single_eq (l : List Char) (c : Char) (idx n : Nat) :
    JSString.indexOf.go l [c] idx = ↑(idx + n) ↔
      (∃ h : n < l.length, l[n] = c) ∧ ∀ m, m < n → ∀ h : m < l.length, l[m] ≠ c := by
  induction l generalizing idx n with
  | nil => simp [JSString.indexOf.go]; omega
  | cons x xs ih =>
    simp only [JSString.indexOf.go]
    by_cases hx : c = x
    · subst hx
      simp only [List.isPrefixOf, beq_self_eq_true, Bool.and_self, ↓reduceIte]
      constructor
      · intro h
        have hn : n = 0 := by omega
        subst hn
        exact ⟨⟨by simp, rfl⟩, fun m hm => absurd hm (by omega)⟩
      · rintro ⟨_, hall⟩
        cases n with
        | zero => simp
        | succ n' => exact absurd rfl (hall 0 (by omega) (by simp))
    · have hp : [c].isPrefixOf (x :: xs) = false := by simp [List.isPrefixOf]; exact hx
      rw [hp]
      simp only [Bool.false_eq_true, ↓reduceIte]
      cases n with
      | zero =>
        constructor
        · intro h
          rcases go_single_ge xs c (idx + 1) with h' | h' <;> (rw [h] at h'; push_cast at h'; omega)
        · rintro ⟨⟨_, h⟩, _⟩; exact absurd h.symm hx
      | succ n' =>
        rw [show idx + (n' + 1) = (idx + 1) + n' by omega, ih (idx + 1) n']
        constructor
        · rintro ⟨⟨h1, h2⟩, h3⟩
          refine ⟨⟨by simp; omega, by simpa using h2⟩, ?_⟩
          intro m hm hml
          cases m with
          | zero => simpa using (Ne.symm hx)
          | succ m' => simpa using h3 m' (by omega) (by simp at hml; omega)
        · rintro ⟨⟨h1, h2⟩, h3⟩
          refine ⟨⟨by simp at h1; omega, by simpa using h2⟩, ?_⟩
          intro m hm hml e
          exact h3 (m + 1) (by omega) (by simp; omega) (by simpa using e)

/-- `indexOf` of one character is `n` exactly when it is at `n` and not before. -/
theorem indexOf_single_eq (s : String) (c : Char) (n : Nat) :
    JSString.indexOf s (String.singleton c) = ↑n ↔
      (∃ h : n < s.toList.length, s.toList[n] = c) ∧ ∀ m, m < n → ∀ h : m < s.toList.length, s.toList[m] ≠ c := by
  rw [indexOf_single_go, show (↑n : Int) = ↑(0 + n) by simp]
  exact go_single_eq s.toList c 0 n

/-- An `indexOf` of one character is -1 or a place. -/
theorem indexOf_single_cases (s : String) (c : Char) :
    JSString.indexOf s (String.singleton c) = -1 ∨ ∃ n : Nat, JSString.indexOf s (String.singleton c) = ↑n := by
  rw [indexOf_single_go]
  rcases go_single_ge s.toList c 0 with h | h
  · left; exact h
  · right; exact ⟨(JSString.indexOf.go s.toList [c] 0).toNat, by push_cast at h; omega⟩

theorem backslash_lit : "\\" = String.singleton '\\' := by decide
theorem slash_lit : "/" = String.singleton '/' := by decide

/-- The first of the two searches is the first separator. -/
theorem first_sep (r : String) (n : Nat) :
    (if JSString.indexOf r "\\" < 0 then JSString.indexOf r "/" else if JSString.indexOf r "/" < 0 then JSString.indexOf r "\\"
      else if JSString.indexOf r "\\" < JSString.indexOf r "/" then JSString.indexOf r "\\" else JSString.indexOf r "/") = ↑n ↔
      sepAt r.toList n ∧ ∀ m < n, ¬ sepAt r.toList m := by
  rw [backslash_lit, slash_lit]
  have nb := indexOf_single_neg r '\\'
  have ns := indexOf_single_neg r '/'
  have eb := fun k => indexOf_single_eq r '\\' k
  have es := fun k => indexOf_single_eq r '/' k
  rcases indexOf_single_cases r '\\' with hb | ⟨b, hb⟩ <;> rcases indexOf_single_cases r '/' with hs | ⟨s, hs⟩ <;>
    rw [hb, hs] <;> try simp only [show ((-1 : Int) < 0) from by decide, ↓reduceIte]
  · -- neither
    have nb' := nb.mp (by rw [hb]; omega); have ns' := ns.mp (by rw [hs]; omega)
    constructor
    · intro h; omega
    · rintro ⟨⟨hl, hc⟩, _⟩
      rcases hc with hc | hc
      · exact absurd (hc ▸ List.getElem_mem hl) nb'
      · exact absurd (hc ▸ List.getElem_mem hl) ns'
  · -- only a slash
    have nb' := nb.mp (by rw [hb]; omega)
    obtain ⟨⟨hl, hc⟩, hbefore⟩ := (es s).mp hs
    constructor
    · intro h
      have : s = n := by omega
      subst this
      refine ⟨⟨hl, Or.inr hc⟩, fun m hm ⟨hml, hmc⟩ => ?_⟩
      rcases hmc with hmc | hmc
      · exact nb' (hmc ▸ List.getElem_mem hml)
      · exact hbefore m hm hml hmc
    · rintro ⟨⟨hl', hc'⟩, hnot⟩
      rcases hc' with hc' | hc'
      · exact absurd (hc' ▸ List.getElem_mem hl') nb'
      · have : s = n := by
          rcases Nat.lt_trichotomy s n with h | h | h
          · exact absurd ⟨hl, Or.inr hc⟩ (hnot s h)
          · exact h
          · exact absurd hc' (hbefore n h hl')
        subst this; rfl
  · -- only a backslash
    have ns' := ns.mp (by rw [hs]; omega)
    have hbn : ¬ ((b : Int) < 0) := by omega
    simp only [hbn, ↓reduceIte]
    obtain ⟨⟨hl, hc⟩, hbefore⟩ := (eb b).mp hb
    constructor
    · intro h
      have : b = n := by omega
      subst this
      refine ⟨⟨hl, Or.inl hc⟩, fun m hm ⟨hml, hmc⟩ => ?_⟩
      rcases hmc with hmc | hmc
      · exact hbefore m hm hml hmc
      · exact ns' (hmc ▸ List.getElem_mem hml)
    · rintro ⟨⟨hl', hc'⟩, hnot⟩
      rcases hc' with hc' | hc'
      · have : b = n := by
          rcases Nat.lt_trichotomy b n with h | h | h
          · exact absurd ⟨hl, Or.inl hc⟩ (hnot b h)
          · exact h
          · exact absurd hc' (hbefore n h hl')
        subst this; rfl
      · exact absurd (hc' ▸ List.getElem_mem hl') ns'
  · -- both
    have hbn : ¬ ((b : Int) < 0) := by omega
    have hsn : ¬ ((s : Int) < 0) := by omega
    simp only [hbn, hsn, ↓reduceIte]
    obtain ⟨⟨hlb, hcb⟩, hbb⟩ := (eb b).mp hb
    obtain ⟨⟨hls, hcs⟩, hbs⟩ := (es s).mp hs
    have hne : b ≠ s := by intro e; subst e; rw [hcb] at hcs; exact absurd hcs (by decide)
    by_cases hlt : (b : Int) < s
    · simp only [hlt, ↓reduceIte]
      have hlt' : b < s := by omega
      constructor
      · intro h
        have : b = n := by omega
        subst this
        refine ⟨⟨hlb, Or.inl hcb⟩, fun m hm ⟨hml, hmc⟩ => ?_⟩
        rcases hmc with hmc | hmc
        · exact hbb m hm hml hmc
        · exact hbs m (by omega) hml hmc
      · rintro ⟨hsep, hnot⟩
        have : b = n := by
          rcases Nat.lt_trichotomy b n with h | h | h
          · exact absurd ⟨hlb, Or.inl hcb⟩ (hnot b h)
          · exact h
          · obtain ⟨hl', hc'⟩ := hsep
            rcases hc' with hc' | hc'
            · exact absurd hc' (hbb n h hl')
            · exact absurd hc' (hbs n (by omega) hl')
        subst this; rfl
    · simp only [hlt, ↓reduceIte]
      have hlt' : s < b := by omega
      constructor
      · intro h
        have : s = n := by omega
        subst this
        refine ⟨⟨hls, Or.inr hcs⟩, fun m hm ⟨hml, hmc⟩ => ?_⟩
        rcases hmc with hmc | hmc
        · exact hbb m (by omega) hml hmc
        · exact hbs m hm hml hmc
      · rintro ⟨hsep, hnot⟩
        have : s = n := by
          rcases Nat.lt_trichotomy s n with h | h | h
          · exact absurd ⟨hls, Or.inr hcs⟩ (hnot s h)
          · exact h
          · obtain ⟨hl', hc'⟩ := hsep
            rcases hc' with hc' | hc'
            · exact absurd hc' (hbb n (by omega) hl')
            · exact absurd hc' (hbs n h hl')
        subst this; rfl

/-- And it is negative exactly when there is no separator. -/
theorem first_sep_neg (r : String) :
    (if JSString.indexOf r "\\" < 0 then JSString.indexOf r "/" else if JSString.indexOf r "/" < 0 then JSString.indexOf r "\\"
      else if JSString.indexOf r "\\" < JSString.indexOf r "/" then JSString.indexOf r "\\" else JSString.indexOf r "/") < 0 ↔
      ∀ m, ¬ sepAt r.toList m := by
  rw [backslash_lit, slash_lit]
  have nb := indexOf_single_neg r '\\'
  have ns := indexOf_single_neg r '/'
  constructor
  · intro h m ⟨hml, hmc⟩
    have hb : JSString.indexOf r (String.singleton '\\') < 0 := by
      split at h <;> omega
    have hs : JSString.indexOf r (String.singleton '/') < 0 := by
      split at h <;> omega
    rcases hmc with hmc | hmc
    · exact nb.mp hb (hmc ▸ List.getElem_mem hml)
    · exact ns.mp hs (hmc ▸ List.getElem_mem hml)
  · intro h
    have hb : JSString.indexOf r (String.singleton '\\') < 0 :=
      nb.mpr (fun hm => by obtain ⟨k, hk, e⟩ := List.mem_iff_getElem.mp hm; exact h k ⟨hk, Or.inl e⟩)
    have hs : JSString.indexOf r (String.singleton '/') < 0 :=
      ns.mpr (fun hm => by obtain ⟨k, hk, e⟩ := List.mem_iff_getElem.mp hm; exact h k ⟨hk, Or.inr e⟩)
    have hb' : JSString.indexOf r "\\" < 0 := by rw [backslash_lit]; exact hb
    have hs' : JSString.indexOf r "/" < 0 := by rw [slash_lit]; exact hs
    simp [hb', hs']

theorem isSeparator_empty : Pure.isSeparator "" = false := by decide

/-- A one-character slice is a separator exactly when the character there is. -/
theorem isSep_at (path : String) (k : Nat) :
    Pure.isSeparator (JSString.slice path (↑k) (↑k + 1)) = true ↔ sepAt path.toList k := by
  by_cases hk : k < path.length
  · rw [slice_one path k hk]
    unfold Pure.isSeparator sepAt
    rw [backslash_lit, slash_lit]
    simp only [singleton_eq_iff, decide_eq_true_eq]
    constructor
    · intro h; exact ⟨by simpa [String.length_toList] using hk, h⟩
    · rintro ⟨_, h⟩; exact h
  · have : JSString.slice path (↑k) (↑k + 1) = "" := by
      apply String.ext; rw [slice_toList path (↑k) (↑k + 1) (by omega) (by omega)]
      simp only [Int.toNat_natCast]
      rw [List.drop_of_length_le (by simp [String.length_toList]; omega)]; simp
    rw [this, isSeparator_empty]
    simp only [Bool.false_eq_true, false_iff]
    rintro ⟨h, _⟩; simp [String.length_toList] at h; omega

theorem rest_toList (path : String) : (JSString.slice path 2 ↑path.length).toList = path.toList.drop 2 := by
  rw [slice_toList path 2 (path.length : Int) (by omega) (by omega)]
  simp only [Int.toNat_natCast]
  apply List.take_of_length_le
  simp [String.length_toList]

theorem sepAt_rest (path : String) (m : Nat) :
    sepAt (JSString.slice path 2 ↑path.length).toList m ↔ sepAt path.toList (m + 2) := by
  rw [rest_toList]
  unfold sepAt
  constructor
  · rintro ⟨h, hc⟩
    refine ⟨by simp at h; omega, ?_⟩
    simpa [List.getElem_drop, Nat.add_comm] using hc
  · rintro ⟨h, hc⟩
    refine ⟨by simp; omega, ?_⟩
    simpa [List.getElem_drop, Nat.add_comm] using hc

theorem share_eq (path : String) (n : Nat) :
    JSString.slice (JSString.slice path 2 ↑path.length) (↑n + 1) (↑n + 2) =
      JSString.slice path (↑(n + 2) + 1) (↑(n + 2) + 2) := by
  apply String.ext
  rw [slice_toList (JSString.slice path 2 ↑path.length) (↑n + 1) (↑n + 2) (by omega) (by omega), rest_toList,
    slice_toList path (↑(n + 2) + 1) (↑(n + 2) + 2) (by omega) (by omega)]
  have e1 : ((↑n : Int) + 1).toNat = n + 1 := by omega
  have e2 : ((↑n : Int) + 2).toNat - ((↑n : Int) + 1).toNat = 1 := by omega
  have e3 : ((↑(n + 2) : Int) + 1).toNat = n + 3 := by omega
  have e4 : ((↑(n + 2) : Int) + 2).toNat - ((↑(n + 2) : Int) + 1).toNat = 1 := by omega
  rw [e2, e1, e4, e3, List.drop_drop]
  congr 2
  omega

/-- The share rule, as qualified's contract states it. -/
theorem qualified_iff (path : String) :
    Pure.qualified path = true ↔
      (Pure.isDriveLetter (JSString.slice path 0 1) = true ∧ JSString.slice path 1 2 = ":" ∧
          Pure.isSeparator (JSString.slice path 2 3) = true) ∨
        (Pure.isSeparator (JSString.slice path 0 1) = true ∧ Pure.isSeparator (JSString.slice path 1 2) = true ∧
          ∃ j : Nat, 3 ≤ j ∧ Pure.isSeparator (JSString.slice path (↑j) (↑j + 1)) = true ∧
            (∀ k : Nat, 2 ≤ k → k < j → ¬ Pure.isSeparator (JSString.slice path (↑k) (↑k + 1)) = true) ∧
            ¬ JSString.slice path (↑j + 1) (↑j + 2) = "" ∧
            ¬ Pure.isSeparator (JSString.slice path (↑j + 1) (↑j + 2)) = true) := by
  unfold Pure.qualified
  by_cases hd : Pure.isDriveLetter (JSString.slice path 0 1) = true ∧ JSString.slice path 1 2 = ":" ∧
      Pure.isSeparator (JSString.slice path 2 3) = true
  · simp only [hd, and_self, ↓reduceIte, true_or]
  · simp only [hd, false_or, ↓reduceIte]
    by_cases hs : Pure.isSeparator (JSString.slice path 0 1) = true ∧ Pure.isSeparator (JSString.slice path 1 2) = true
    · obtain ⟨hs0, hs1⟩ := hs
      simp only [hs0, hs1, not_true_eq_false, or_self, ↓reduceIte, true_and]
      have hfs := first_sep (JSString.slice path 2 ↑path.length)
      have hfn := first_sep_neg (JSString.slice path 2 ↑path.length)
      generalize hF : (if JSString.indexOf (JSString.slice path 2 ↑path.length) "\\" < 0 then JSString.indexOf (JSString.slice path 2 ↑path.length) "/" else if JSString.indexOf (JSString.slice path 2 ↑path.length) "/" < 0 then JSString.indexOf (JSString.slice path 2 ↑path.length) "\\" else if JSString.indexOf (JSString.slice path 2 ↑path.length) "\\" < JSString.indexOf (JSString.slice path 2 ↑path.length) "/" then JSString.indexOf (JSString.slice path 2 ↑path.length) "\\" else JSString.indexOf (JSString.slice path 2 ↑path.length) "/") = F at hfs hfn ⊢
      rcases (show F < 0 ∨ F ≥ 0 by omega) with hneg | hnn
      · have hno := hfn.mp hneg
        simp only [show F < 1 from by omega, ↓reduceIte, Bool.false_eq_true, false_iff]
        rintro ⟨j, hj, hsep, _⟩
        obtain ⟨m, rfl⟩ : ∃ m, j = m + 2 := ⟨j - 2, by omega⟩
        exact hno m ((sepAt_rest path m).mpr ((isSep_at path (m + 2)).mp hsep))
      · obtain ⟨n, rfl⟩ : ∃ n : Nat, F = ↑n := ⟨F.toNat, by omega⟩
        obtain ⟨hsepn, hbefore⟩ := (hfs n).mp rfl
        have hsepn' := (sepAt_rest path n).mp hsepn
        by_cases hn0 : n = 0
        · subst hn0
          simp only [show ((↑(0 : Nat) : Int) < 1) from by omega, ↓reduceIte, Bool.false_eq_true, false_iff]
          rintro ⟨j, hj, _, hall, _⟩
          exact hall 2 (le_refl _) (by omega) ((isSep_at path 2).mpr hsepn')
        · simp only [show ¬ ((↑n : Int) < 1) from by omega, ↓reduceIte, share_eq, decide_eq_true_eq]
          constructor
          · rintro ⟨hne, hns⟩
            refine ⟨n + 2, by omega, (isSep_at path (n + 2)).mpr hsepn', ?_, hne, hns⟩
            intro k hk1 hk2 hk
            obtain ⟨m, rfl⟩ : ∃ m, k = m + 2 := ⟨k - 2, by omega⟩
            exact hbefore m (by omega) ((sepAt_rest path m).mpr ((isSep_at path (m + 2)).mp hk))
          · rintro ⟨j, hj, hsep, hall, hne, hns⟩
            have hjn : j = n + 2 := by
              rcases Nat.lt_trichotomy j (n + 2) with h | h | h
              · obtain ⟨m, rfl⟩ : ∃ m, j = m + 2 := ⟨j - 2, by omega⟩
                exact absurd ((sepAt_rest path m).mpr ((isSep_at path (m + 2)).mp hsep)) (hbefore m (by omega))
              · exact h
              · exact absurd ((isSep_at path (n + 2)).mpr hsepn') (hall (n + 2) (by omega) h)
            subst hjn
            exact ⟨hne, hns⟩
    · have : ¬ Pure.isSeparator (JSString.slice path 0 1) = true ∨ ¬ Pure.isSeparator (JSString.slice path 1 2) = true := by
          by_cases h0 : Pure.isSeparator (JSString.slice path 0 1) = true
          · exact Or.inr (fun h1 => hs ⟨h0, h1⟩)
          · exact Or.inl h0
      simp only [this, ↓reduceIte, Bool.false_eq_true, false_iff, not_and]
      intro h0 h1; exact absurd ⟨h0, h1⟩ hs


/-! A started program's PATH (absolutePathText): what the readers keep, the writers write so that it reads back. -/

/-- The trim's first loop stops at a character that isn't a trim space, or at the end. -/
theorem firstKept_spec (text : String) (i : Nat) (hi : i ≤ text.length) :
    ∃ r : Nat, Pure.firstKept text i = r ∧ i ≤ r ∧ r ≤ text.length ∧
      ¬(r < text.length ∧ Pure.isTrimSpace (JSString.slice text (↑r) (↑r + 1)) = true) := by
  induction h : text.length - i generalizing i with
  | zero => exact ⟨i, firstKept_stop text i (by omega), le_refl _, hi, by omega⟩
  | succ n ih =>
    by_cases hs : i < text.length ∧ Pure.isTrimSpace (JSString.slice text (↑i) (↑i + 1)) = true
    · obtain ⟨r, e, h1, h2, h3⟩ := ih (i + 1) (by omega) (by omega)
      exact ⟨r, (firstKept_succ text i hs.1 hs.2).trans e, by omega, h2, h3⟩
    · exact ⟨i, firstKept_stop text i hs, le_refl _, hi, hs⟩

/-- The trim's second loop stops, going down, after a character that isn't a trim space, or at its start. -/
theorem lastKept_spec (text : String) (start : Int) (e : Nat) :
    ∃ r : Nat, Pure.lastKept text start e = r ∧ r ≤ e ∧ (start ≤ e → start ≤ r) ∧
      ¬(r > 0 ∧ (r : Int) > start ∧ Pure.isTrimSpace (JSString.slice text (↑r - 1) ↑r) = true) := by
  induction e with
  | zero => exact ⟨0, lastKept_stop text start 0 (by omega), le_refl _, fun h => h, by omega⟩
  | succ n ih =>
    by_cases hs : n + 1 > 0 ∧ ((n + 1 : Nat) : Int) > start ∧
        Pure.isTrimSpace (JSString.slice text (↑(n + 1) - 1) ↑(n + 1)) = true
    · obtain ⟨r, e, h1, h2, h3⟩ := ih
      refine ⟨r, (lastKept_succ text start (n + 1) hs.1 hs.2.1 hs.2.2).trans (by simpa using e), by omega, ?_, h3⟩
      intro _; apply h2; omega
    · exact ⟨n + 1, lastKept_stop text start (n + 1) hs, le_refl _, fun h => h, hs⟩

/-- Two texts with the same characters are the same text, so a trim-space test of one is a test of the other. -/
theorem isTrimSpace_congr (a b : String) (h : a.toList = b.toList) : Pure.isTrimSpace a = Pure.isTrimSpace b := by
  rw [String.ext h]

/-- What the trim keeps of a folder with no double quote, when it keeps something, is a plain folder. -/
theorem trimSpec_plainFolder (f : String) (hq : '"' ∉ f.toList) (hne : Pure.trimSpec f ≠ "") :
    Pure.plainFolder (Pure.trimSpec f) = true := by
  obtain ⟨a, ea, -, ha, hsa⟩ := firstKept_spec f 0 (by omega)
  obtain ⟨b, eb, hb, hab, hsb⟩ := lastKept_spec f (↑a) f.length
  have hab' : a ≤ b := by have := hab (by omega); omega
  have ht : Pure.trimSpec f = JSString.slice f ↑a ↑b := by
    unfold Pure.trimSpec; rw [ea, eb]
  have hl : (Pure.trimSpec f).toList = (f.toList.drop a).take (b - a) := by
    rw [ht, slice_toList f ↑a ↑b (by omega) (by omega)]; simp
  have hlen : f.toList.length = f.length := String.length_toList
  have hlt : a < b := by
    by_contra hc
    apply hne; apply String.ext; rw [hl]; simp [show b - a = 0 by omega]
  have htl : (Pure.trimSpec f).length = b - a := by
    rw [← String.length_toList, hl]; simp [List.length_take, List.length_drop]; omega
  have hfirst : (JSString.slice (Pure.trimSpec f) 0 1).toList = (JSString.slice f ↑a (↑a + 1)).toList := by
    rw [slice_toList _ 0 1 (by omega) (by omega), slice_toList f ↑a (↑a + 1) (by omega) (by omega), hl]
    simp [List.take_take]; omega
  have hlast : (JSString.slice (Pure.trimSpec f) (↑(Pure.trimSpec f).length - 1) ↑(Pure.trimSpec f).length).toList =
      (JSString.slice f (↑b - 1) ↑b).toList := by
    rw [slice_toList _ _ _ (by omega) (by omega), slice_toList f (↑b - 1) ↑b (by omega) (by omega), hl, htl]
    have e1 : ((↑(b - a) : Int) - 1).toNat = b - a - 1 := by omega
    have e4 : ((↑b : Int) - 1).toNat = b - 1 := by omega
    rw [e1, e4]
    simp only [Int.toNat_natCast]
    simp only [List.drop_take, List.drop_drop, List.take_take, show b - a - (b - a - 1) = 1 by omega,
      show b - (b - 1) = 1 by omega, show a + (b - a - 1) = b - 1 by omega,
      Nat.min_self]
  unfold Pure.plainFolder
  simp only [decide_eq_true_eq]
  refine ⟨by omega, ?_, ?_, ?_⟩
  · try rw [quote_lit]
    apply (indexOf_single_neg _ '"').mpr
    rw [hl]; intro hm; exact hq (List.mem_of_mem_drop (List.mem_of_mem_take hm))
  · rw [isTrimSpace_congr _ _ hfirst]
    have := hsa; simp only [not_and] at this
    have h' := this (by omega); simpa using h'
  · rw [isTrimSpace_congr _ _ hlast]
    have := hsb; simp only [not_and] at this
    have h' := this (by omega) (by omega); simpa using h'

/-- keptFolder adds only plain folders, given a folder with no double quote. -/
theorem keptFolder_all_plain (acc : Array String) (f : String) (hacc : ∀ g ∈ acc.toList, Pure.plainFolder g = true)
    (hq : '"' ∉ f.toList) : ∀ g ∈ (Pure.keptFolder acc f).toList, Pure.plainFolder g = true := by
  unfold Pure.keptFolder
  split
  · exact hacc
  · rename_i hne
    intro g hg
    simp only [Array.toList_append, List.mem_append] at hg
    rcases hg with hg | hg
    · exact hacc g hg
    · simp at hg; rw [hg]; exact trimSpec_plainFolder f hq hne

/-- Every folder Windows' reading of a PATH gives is plain. -/
theorem readWin_all_plain (l : List Char) (q : Bool) (f : String) (acc : Array String)
    (hacc : ∀ g ∈ acc.toList, Pure.plainFolder g = true) (hq : '"' ∉ f.toList) :
    ∀ g ∈ (readWin l q f acc).toList, Pure.plainFolder g = true := by
  induction l generalizing q f acc with
  | nil => exact keptFolder_all_plain acc f hacc hq
  | cons c cs ih =>
    simp only [readWin]
    split
    · exact ih _ _ _ hacc hq
    · rename_i hc
      split
      · exact ih _ _ _ (keptFolder_all_plain acc f hacc hq) (by simp)
      · refine ih _ _ _ hacc ?_
        simp only [String.toList_append, String.toList_singleton, List.mem_append, List.mem_singleton, not_or]
        exact ⟨hq, fun e => hc e.symm⟩

/-- A property of every member of an array holds at each of its places. -/
theorem index_of_forall_mem (fs : Array String) (p : String → Prop) (h : ∀ f ∈ fs.toList, p f) :
    ∀ k < fs.size, p fs[k]! := by
  intro k hk
  rw [getElem!_pos fs k hk]
  exact h _ (Array.getElem_mem_toList hk)

/-- The Windows folders a program may come from are plain. -/
theorem keptQualified_plain (path : String) :
    ∀ k < (Pure.keptQualified (Pure.readWindowsFrom path 0 false "" #[])).size,
      Pure.plainFolder (Pure.keptQualified (Pure.readWindowsFrom path 0 false "" #[]))[k]! = true := by
  refine index_of_forall_mem _ (fun g => Pure.plainFolder g = true) ?_
  intro g hg
  unfold Pure.keptQualified at hg
  rw [Array.toList_filter, List.mem_filter] at hg
  rw [readWindowsFrom_eq] at hg
  exact readWin_all_plain _ false "" #[] (by simp) (by simp) g hg.1

/-- No folder POSIX's reading of a PATH gives holds a colon. -/
theorem readPos_no_colon (l : List Char) (f : String) (acc : Array String)
    (hacc : ∀ g ∈ acc.toList, ':' ∉ g.toList) (hf : ':' ∉ f.toList) :
    ∀ g ∈ (readPos l f acc).toList, ':' ∉ g.toList := by
  induction l generalizing f acc with
  | nil =>
    intro g hg
    simp only [readPos, Array.toList_append, List.mem_append] at hg
    rcases hg with hg | hg
    · exact hacc g hg
    · simp at hg; rw [hg]; exact hf
  | cons c cs ih =>
    simp only [readPos]
    split
    · refine ih _ _ ?_ (by simp)
      intro g hg
      simp only [Array.toList_append, List.mem_append] at hg
      rcases hg with hg | hg
      · exact hacc g hg
      · simp at hg; rw [hg]; exact hf
    · rename_i hc
      refine ih _ _ hacc ?_
      simp only [String.toList_append, String.toList_singleton, List.mem_append, List.mem_singleton, not_or]
      exact ⟨hf, fun e => hc e.symm⟩

/-- The POSIX folders a program may come from hold no colon. -/
theorem keptRooted_no_colon (path : String) :
    ∀ k < (Pure.keptRooted (Pure.readPosixFrom path 0 "" #[])).size,
      JSString.indexOf (Pure.keptRooted (Pure.readPosixFrom path 0 "" #[]))[k]! ":" < 0 := by
  refine index_of_forall_mem _ (fun g => JSString.indexOf g ":" < 0) ?_
  intro g hg
  unfold Pure.keptRooted at hg
  rw [Array.toList_filter, List.mem_filter] at hg
  rw [readPosixFrom_eq] at hg
  rw [colon_lit]
  exact (indexOf_single_neg g ':').mpr (readPos_no_colon _ "" #[] (by simp) (by simp) g hg.1)

/-- A qualified folder isn't empty. -/
theorem qualified_ne (f : String) (h : Pure.qualified f = true) : f ≠ "" := by
  intro e; rw [e] at h; revert h; decide

/-- A rooted folder isn't empty. -/
theorem rooted_ne (f : String) (h : Pure.rooted f = true) : f ≠ "" := by
  intro e; rw [e] at h; revert h; decide

/-- The Windows writer writes nothing exactly for no folders, when none of them is empty. -/
theorem textWin_eq_empty (l : List String) (h : ∀ f ∈ l, f ≠ "") : textWin l = "" ↔ l = [] := by
  constructor
  · intro e
    match l, h with
    | [], _ => rfl
    | [f], h =>
      exfalso; apply h f (by simp)
      have := congrArg String.toList e
      simp only [textWin, quoted_toList, String.toList_empty] at this
      apply String.ext; simp only [String.toList_empty]
      split at this <;> simp_all
    | f :: g :: rest, _ =>
      exfalso
      have := congrArg String.toList e
      simp [textWin, String.toList_append, semi_lit] at this
  · intro e; rw [e]; rfl

/-- The POSIX writer writes nothing exactly for no folders, when none of them is empty. -/
theorem textPos_eq_empty (l : List String) (h : ∀ f ∈ l, f ≠ "") : textPos l = "" ↔ l = [] := by
  constructor
  · intro e
    match l, h with
    | [], _ => rfl
    | [f], h => exfalso; exact h f (by simp) (by simpa [textPos] using e)
    | f :: g :: rest, _ =>
      exfalso
      have := congrArg String.toList e
      simp [textPos, String.toList_append, colon_lit] at this
  · intro e; rw [e]; rfl

end PathFolders
