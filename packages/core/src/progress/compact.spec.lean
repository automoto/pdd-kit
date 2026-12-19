import «compact.types»
import LemmaScript.JSString
import Mathlib.Tactic.IntervalCases

/-! Lemmas for compact.ts: how long a run of the line's glyph is, and the casts Velvet's goals use. -/

namespace Compact

/-- Velvet's goals cast a count to an integer as NatCast.natCast; omega reads it as Nat.cast. -/
theorem natCast_eq (n : Nat) : (NatCast.natCast n : Int) = (n : Int) := rfl

/-- The first `n` characters of a string, as lsc writes `s.slice(0, n)`, are `n` characters long when it has that many. -/
theorem slice_prefix_length (s : String) (n : Int) (h0 : 0 ≤ n) (h : n ≤ s.length) :
    ((JSString.slice s 0 n).length : Int) = n := by
  unfold JSString.slice
  simp only [String.length_ofList, List.length_take, List.length_drop, String.length_toList]
  split_ifs <;> omega

/-- Every mark on the line is one column. -/
@[simp] theorem lineMarkOf_length (status : String) (ascii : Bool) : (lineMarkOf status ascii).length = 1 :=
  (lineMarkOf_spec status ascii).2.2.2.2

/-- Every column of the line is one glyph. -/
@[simp] theorem lineGlyph_length (reached ascii : Bool) : (lineGlyph reached ascii).length = 1 :=
  (lineGlyph_spec reached ascii).2

/-- A hook's glyph is two columns in Unicode and three in ASCII. -/
@[simp] theorem hookGlyph_length (ascii : Bool) : (hookGlyph ascii).length = (if ascii then 3 else 2) :=
  (hookGlyph_spec ascii).2

@[simp] theorem compactColumn_eq (station pitch : Int) : compactColumn station pitch = 2 + pitch * station :=
  compactColumn_spec station pitch

/-- The ten columns of the line a gap's middle is cut from. -/
theorem lineRun_length (reached ascii : Bool) : (Pure.lineRun reached ascii).length = 10 := by
  unfold Pure.lineRun; split_ifs <;> decide

/-- A gap's middle, the line's first `n` columns, is `n` columns for every gap of 3 to 12. -/
theorem lineRun_slice_length (reached ascii : Bool) (n : Int) (h0 : 0 ≤ n) (h : n ≤ 10) :
    ((JSString.slice (Pure.lineRun reached ascii) 0 n).length : Int) = n :=
  slice_prefix_length _ n h0 (by rw [lineRun_length]; omega)

/-- What the gap is at a pitch: from 2 to 12, and the line with ship and its bracket fits the width. -/
theorem pitch_facts (width : Int) (h : 20 ≤ width) :
    2 ≤ pitchFor width ∧ pitchFor width ≤ 12 ∧ 7 * pitchFor width + 6 ≤ width := by
  have := pitchFor_spec width
  omega

/-- No words are nothing in parentheses. -/
theorem wordsIn_none (words : Array String) : Pure.wordsIn (words.extract 0 0) = "" := by
  unfold Pure.wordsIn; simp

/-- The words tailFor keeps: the first m of the first `kept`, which fit after the name, with m + 1 not fitting unless
m is all `kept`. -/
theorem tailFor_spec (name : String) (words : Array String) (room : Int) (hn : (name.length : Int) ≤ room) :
    ∀ kept : Nat, ∃ m : Nat, m ≤ kept ∧ Pure.tailFor name words room kept = Pure.wordsIn (words.extract 0 m) ∧
      (name.length : Int) + ((Pure.wordsIn (words.extract 0 m)).length : Int) ≤ room ∧
      (m = kept ∨ (name.length : Int) + ((Pure.wordsIn (words.extract 0 (m + 1))).length : Int) > room) := by
  intro kept
  induction kept with
  | zero =>
    refine ⟨0, le_refl _, ?_, ?_, Or.inl rfl⟩
    · unfold Pure.tailFor Pure.wordsIn; simp
    · rw [wordsIn_none]; simpa using hn
  | succ n ih =>
    unfold Pure.tailFor
    simp only [Nat.add_one_ne_zero, ↓reduceIte, Nat.add_sub_cancel]
    split_ifs with hfit
    · exact ⟨n + 1, le_refl _, rfl, hfit, Or.inl rfl⟩
    · obtain ⟨m, hm, he, hf, hor⟩ := ih
      refine ⟨m, by omega, he, hf, Or.inr ?_⟩
      rcases hor with h | h
      · subst h; omega
      · exact h

/-- labelFor's whole contract, from its whole domain: a room of at least 1, a plain name, and at most four plain
words. Every call must show all three, though only the room is needed to prove the result. -/
theorem labelFor_post (name : String) (words : Array String) (room : Int) (ascii : Bool) (h : room ≥ 1)
    (_plain : ∀ i : Nat, i < name.length → Pure.plainChar (JSString.slice name i (i + 1)) = true)
    (_words : words.size ≤ 4 ∧ ∀ j : Nat, j < words.size → ∀ i : Nat, i < (words[j]!).length →
      Pure.plainChar (JSString.slice words[j]! i (i + 1)) = true) :
    ((Pure.labelFor name words room ascii).head.length : Int) + ((Pure.labelFor name words room ascii).tail.length : Int) ≤ room ∧
    ((name.length : Int) ≤ room → (Pure.labelFor name words room ascii).head = name) ∧
    ((name.length : Int) > room → (Pure.labelFor name words room ascii).tail = "" ∧
      (Pure.labelFor name words room ascii).head = JSString.slice name 0 (room - 1) ++ Pure.cutMark ascii) ∧
    ((name.length : Int) ≤ room → ∃ m : Nat, m ≤ words.size ∧ (Pure.labelFor name words room ascii).tail = Pure.wordsIn (words.extract 0 m) ∧
      (m = words.size ∨ (name.length : Int) + ((Pure.wordsIn (words.extract 0 (m + 1))).length : Int) > room)) := by
  unfold Pure.labelFor
  by_cases hc : (name.length : Int) > room
  · rw [if_pos hc]
    have hs := slice_prefix_length name (room - 1) (by omega) (by omega)
    have hm : (Pure.cutMark ascii).length = 1 := by unfold Pure.cutMark; split_ifs <;> decide
    refine ⟨?_, fun h' => by exfalso; omega, fun _ => ⟨rfl, rfl⟩, fun h' => by exfalso; omega⟩
    dsimp only
    simp only [String.length_append, String.length_empty, Nat.cast_add, Nat.cast_zero, hm, Nat.cast_one]
    omega
  · rw [if_neg hc]
    obtain ⟨m, hm, he, hf, hor⟩ := tailFor_spec name words room (by omega) words.size
    exact ⟨by dsimp only; rw [he]; exact hf, fun _ => rfl, fun h' => absurd h' hc, fun _ => ⟨m, hm, he, hor⟩⟩

/-- For eight statuses, the status read at a literal index is the one statusAt reads. -/
theorem pick_eq (st : Array String) (k : Int) (h : st.size = 8) (h0 : 0 ≤ k) (h8 : k < 8) :
    Pure.pickStatus st k = Pure.statusAt st k := by
  have : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 := by omega
  rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.pickStatus, Pure.statusAt, h]

/-- The station's stage is Plan, Prove or Ship: 0, 1 or 2, the range stagesShown requires. -/
theorem stage_bounds (s : Int) : stageOf s ≥ 0 ∧ stageOf s ≤ 2 := by
  rw [stageOf_spec]; split_ifs <;> omega

/-- A count from 0 to 9 reads as its one digit. -/
theorem digitsOf_one (n : Int) (h0 : 0 ≤ n) (h1 : n ≤ 9) : Pure.digitsOf n = Pure.digitChar n := by
  interval_cases n <;> decide

/-- A count from 10 to 99 reads as its tens digit, then its units digit. -/
theorem digitsOf_two (n : Int) (h0 : 10 ≤ n) (h1 : n ≤ 99) :
    Pure.digitsOf n = Pure.digitChar (Pure.tensOf n) ++ Pure.digitChar (n - 10 * Pure.tensOf n) := by
  interval_cases n <;> decide

/-- A count from 0 to 99 has at most two digits. -/
theorem digits_len (n : Int) (h0 : 0 ≤ n) (h1 : n ≤ 99) : ((Pure.digitsOf n).length : Int) ≤ 2 := by
  interval_cases n <;> decide

@[simp] theorem msn0 : ((milestoneShortName 0).length : Int) = 6 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn1 : ((milestoneShortName 1).length : Int) = 9 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn2 : ((milestoneShortName 2).length : Int) = 9 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn3 : ((milestoneShortName 3).length : Int) = 4 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn4 : ((milestoneShortName 4).length : Int) = 8 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn5 : ((milestoneShortName 5).length : Int) = 10 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn6 : ((milestoneShortName 6).length : Int) = 8 := by rw [milestoneShortName_spec]; decide
@[simp] theorem msn7 : ((milestoneShortName 7).length : Int) = 4 := by rw [milestoneShortName_spec]; decide

/-- Each station's short name is plain text. -/
theorem msn_plain (r : Int) (h0 : 0 ≤ r) (h7 : r < 8) :
    ∀ i : Nat, i < (milestoneShortName r).length → Pure.plainChar (JSString.slice (milestoneShortName r) i (i + 1)) = true := by
  rw [milestoneShortName_spec]
  interval_cases r <;> (simp only [Pure.plainChar]; decide)

/-- For eight stations, the words read at a station's index are that station's. -/
theorem pick_words_eq (words : Array (Array String)) (h : words.size = 8) (k : Int) (h0 : 0 ≤ k) (h8 : k < 8) :
    Pure.pickWords words k = words[k.toNat]! := by
  have : k = 0 ∨ k = 1 ∨ k = 2 ∨ k = 3 ∨ k = 4 ∨ k = 5 ∨ k = 6 ∨ k = 7 := by omega
  rcases this with rfl | rfl | rfl | rfl | rfl | rfl | rfl | rfl <;> simp [Pure.pickWords, h]

@[simp] theorem open_length : "[".length = 1 := by decide
@[simp] theorem close_length : "]".length = 1 := by decide

@[simp] theorem plan_length : "Plan".length = 4 := by decide
@[simp] theorem prove_length : "Prove".length = 5 := by decide
@[simp] theorem ship_length : "Ship".length = 4 := by decide

section pieces
variable (st : Array String) (k : Nat) (row p sel : Int) (a c : Bool)

/-- A station's mark: its row, its column, one column of text, and the selected tone only when it is selected. -/
@[simp] theorem mark_row : (Pure.markPiece st k row p sel a).row = row := rfl
@[simp] theorem mark_col : (Pure.markPiece st k row p sel a).col = 2 + p * k := by simp [Pure.markPiece]
@[simp] theorem mark_text : (Pure.markPiece st k row p sel a).text = lineMarkOf (Pure.statusAt st k) a := rfl
@[simp] theorem mark_tone : (Pure.markPiece st k row p sel a).tone = if sel = k then "selected" else Pure.statusAt st k := rfl

@[simp] theorem gap_row (slot : Int) : (Pure.gapPiece st k slot row p sel a c).row = row := by
  simp only [Pure.gapPiece]; split_ifs <;> rfl
@[simp] theorem gap_col (slot : Int) : (Pure.gapPiece st k slot row p sel a c).col = Pure.gapColumn k slot p := by
  simp only [Pure.gapPiece]; split_ifs <;> rfl
theorem gapColumn_eq (k slot p : Int) : Pure.gapColumn k slot p =
    if slot = 1 then 2 + p * k + 1 else if slot = 2 then 2 + p * k + 2 else if 3 ≤ p then 2 + p * k + p - 1 else 2 + p * k + 2 := by
  unfold Pure.gapColumn; simp [compactColumn_eq]
@[simp] theorem gap_col1 (k p : Int) : Pure.gapColumn k 1 p = 2 + p * k + 1 := by rw [gapColumn_eq]; simp
@[simp] theorem gap_col2 (k p : Int) : Pure.gapColumn k 2 p = 2 + p * k + 2 := by rw [gapColumn_eq]; simp
@[simp] theorem gap_col3 (k p : Int) : Pure.gapColumn k 3 p = if 3 ≤ p then 2 + p * k + p - 1 else 2 + p * k + 2 := by rw [gapColumn_eq]; simp
theorem gap_tone (slot : Int) : (Pure.gapPiece st k slot row p sel a c).tone ≠ "selected" := by
  simp only [Pure.gapPiece]; split_ifs <;> simp
theorem gap_len1 : (Pure.gapPiece st k 1 row p sel a c).text.length = 1 := by
  simp only [Pure.gapPiece, ↓reduceIte]; split_ifs <;> dsimp only <;> first | decide | simp
theorem gap_len2 (h : p ≤ 13) : ((Pure.gapPiece st k 2 row p sel a c).text.length : Int) = if 3 ≤ p then p - 3 else 0 := by
  simp only [Pure.gapPiece, show (2 : Int) ≠ 1 by decide, ↓reduceIte]
  split_ifs with h3
  · exact lineRun_slice_length _ _ (p - 3) (by omega) (by omega)
  · simp
theorem gap_len3 : ((Pure.gapPiece st k 3 row p sel a c).text.length : Int) = if 3 ≤ p then 1 else 0 := by
  simp only [Pure.gapPiece, show (3 : Int) ≠ 1 by decide, show (3 : Int) ≠ 2 by decide, ↓reduceIte]
  by_cases h3 : 3 ≤ p
  · have : ¬ p < 3 := by omega
    simp only [this, h3, ↓reduceIte]; split_ifs <;> dsimp only <;> first | decide | simp
  · have : p < 3 := by omega
    simp only [this, h3, ↓reduceIte]; rfl
theorem gap_text1 (hc : c = true) : (Pure.gapPiece st k 1 row p sel a c).text = lineGlyph (Pure.statusAt st (k + 1) ≠ "to-do") a := by
  simp only [Pure.gapPiece, hc, ↓reduceIte]; simp
theorem gap_text3 (hc : c = true) : (Pure.gapPiece st k 3 row p sel a c).text = if 3 ≤ p then lineGlyph (Pure.statusAt st (k + 1) ≠ "to-do") a else "" := by
  simp only [Pure.gapPiece, show (3 : Int) ≠ 1 by decide, show (3 : Int) ≠ 2 by decide, ↓reduceIte, hc]; split_ifs <;> simp_all <;> omega

/-- Each gap slot's text and tone, whatever the selection and colour. -/
theorem gap_text1_eq : (Pure.gapPiece st k 1 row p sel a c).text =
    (if ¬c = true ∧ sel = (k : Int) then "]" else if ¬c = true ∧ p < 3 ∧ sel = (k : Int) + 1 then "["
      else lineGlyph (decide (Pure.statusAt st ((k : Int) + 1) ≠ "to-do")) a) := by
  simp only [Pure.gapPiece, ↓reduceIte]; split_ifs <;> rfl
theorem gap_text2_eq : (Pure.gapPiece st k 2 row p sel a c).text =
    (if p ≥ 3 then JSString.slice (Pure.lineRun (decide (Pure.statusAt st ((k : Int) + 1) ≠ "to-do")) a) 0 (p - 3) else "") := by
  simp only [Pure.gapPiece, show (2 : Int) ≠ 1 by decide, ↓reduceIte]
theorem gap_text3_eq : (Pure.gapPiece st k 3 row p sel a c).text =
    (if p < 3 then "" else if ¬c = true ∧ sel = (k : Int) + 1 then "["
      else lineGlyph (decide (Pure.statusAt st ((k : Int) + 1) ≠ "to-do")) a) := by
  simp only [Pure.gapPiece, show (3 : Int) ≠ 1 by decide, show (3 : Int) ≠ 2 by decide, ↓reduceIte]; split_ifs <;> rfl
theorem glyph_not_bracket (r a : Bool) : ¬(lineGlyph r a = "[" ∨ lineGlyph r a = "]") := by
  rw [(lineGlyph_spec r a).1]; cases r <;> cases a <;> decide
theorem gap_tone1_eq : (Pure.gapPiece st k 1 row p sel a c).tone =
    (if (Pure.gapPiece st k 1 row p sel a c).text = "[" ∨ (Pure.gapPiece st k 1 row p sel a c).text = "]" then "plain"
      else if Pure.statusAt st ((k : Int) + 1) ≠ "to-do" then "done" else "muted") := by
  have g := glyph_not_bracket (decide (Pure.statusAt st ((k : Int) + 1) ≠ "to-do")) a
  simp only [Pure.gapPiece, ↓reduceIte]
  split_ifs <;> simp_all
theorem gap_tone2_eq : (Pure.gapPiece st k 2 row p sel a c).tone =
    (if Pure.statusAt st ((k : Int) + 1) ≠ "to-do" then "done" else "muted") := by
  simp only [Pure.gapPiece, show (2 : Int) ≠ 1 by decide, ↓reduceIte]
theorem gap_tone3_eq : (Pure.gapPiece st k 3 row p sel a c).tone =
    (if (Pure.gapPiece st k 3 row p sel a c).text = "[" then "plain"
      else if Pure.statusAt st ((k : Int) + 1) ≠ "to-do" then "done" else "muted") := by
  have g := glyph_not_bracket (decide (Pure.statusAt st ((k : Int) + 1) ≠ "to-do")) a
  simp only [Pure.gapPiece, show (3 : Int) ≠ 1 by decide, show (3 : Int) ≠ 2 by decide, ↓reduceIte]
  split_ifs <;> simp_all

end pieces

section hooks
variable (rows : Array Int) (texts : Array String) (ch : Array Bool) (k : Nat) (h p : Int) (a c : Bool)

/-- A station's hook: its three slots share a row, the brackets stand either side of the hook, and only the hook can be selected. -/
@[simp] theorem hook_row (slot : Int) : (Pure.hookPiece rows texts ch k slot h p a c).row = h - 1 - Pure.hookRowAt rows k := by
  simp only [Pure.hookPiece]; split_ifs <;> rfl
@[simp] theorem hook_col0 : (Pure.hookPiece rows texts ch k 0 h p a c).col = 2 + p * k - 1 := by simp [Pure.hookPiece]; try omega
@[simp] theorem hook_col1 : (Pure.hookPiece rows texts ch k 1 h p a c).col = 2 + p * k := by simp [Pure.hookPiece]
@[simp] theorem hook_col2 : (Pure.hookPiece rows texts ch k 2 h p a c).col = 2 + p * k + (Pure.hookText rows texts k a).length := by simp [Pure.hookPiece]
@[simp] theorem hook_text1 : (Pure.hookPiece rows texts ch k 1 h p a c).text = Pure.hookText rows texts k a := by simp [Pure.hookPiece]
@[simp] theorem hook_text0 : (Pure.hookPiece rows texts ch k 0 h p a c).text = if ¬c = true ∧ Pure.flagAt ch k = true ∧ Pure.hookRowAt rows k ≥ 0 then "[" else "" := by simp [Pure.hookPiece]
@[simp] theorem hook_text2 : (Pure.hookPiece rows texts ch k 2 h p a c).text = if ¬c = true ∧ Pure.flagAt ch k = true ∧ Pure.hookRowAt rows k ≥ 0 then "]" else "" := by simp [Pure.hookPiece]
@[simp] theorem hook_tone1 : (Pure.hookPiece rows texts ch k 1 h p a c).tone = if Pure.flagAt ch k = true then "selected" else "done" := by simp [Pure.hookPiece]
@[simp] theorem hook_tone0 : (Pure.hookPiece rows texts ch k 0 h p a c).tone = "plain" := by simp [Pure.hookPiece]
@[simp] theorem hook_tone2 : (Pure.hookPiece rows texts ch k 2 h p a c).tone = "plain" := by simp [Pure.hookPiece]
theorem hookText_eq : Pure.hookText rows texts k a = if Pure.hookRowAt rows k ≥ 0 then hookGlyph a ++ Pure.stringAt texts k else "" := rfl

/-- A hook's text shows exactly when its station has a row. -/
theorem hookText_ne_iff : Pure.hookText rows texts k a ≠ "" ↔ Pure.hookRowAt rows k ≥ 0 := by
  rw [hookText_eq]
  split_ifs with hge
  · simp only [hge, iff_true]
    intro he
    have := congrArg String.length he
    rw [String.length_append, hookGlyph_length] at this
    split_ifs at this <;> simp at this
  · simp [hge]

theorem hookText_not_empty_iff : ¬ Pure.hookText rows texts k a = "" ↔ Pure.hookRowAt rows k ≥ 0 := hookText_ne_iff rows texts k a

/-- A hook's text, shown, is ↩× and the count. -/
theorem hookText_shown (hge : Pure.hookRowAt rows k ≥ 0) : Pure.hookText rows texts k a = hookGlyph a ++ Pure.stringAt texts k := by
  rw [hookText_eq]; simp [hge]

/-- Any slot of a hook draws something only when the station has a row. -/
theorem hook_ge (slot : Int) (hne : (Pure.hookPiece rows texts ch k slot h p a c).text ≠ "") : Pure.hookRowAt rows k ≥ 0 := by
  simp only [Pure.hookPiece] at hne
  split_ifs at hne <;> first
    | (exact (hookText_ne_iff rows texts k a).mp hne)
    | (rename_i hh; exact hh.2.2)
    | (simp at hne)

end hooks

@[simp] theorem stage_row (n : String) (s : Bool) (col row : Int) (strong : Bool) : (Pure.stagePiece n s col row strong).row = row := rfl
@[simp] theorem stage_col (n : String) (s : Bool) (col row : Int) (strong : Bool) : (Pure.stagePiece n s col row strong).col = col := rfl
@[simp] theorem stage_text (n : String) (s : Bool) (col row : Int) (strong : Bool) : (Pure.stagePiece n s col row strong).text = if s = true then n else "" := rfl
@[simp] theorem stage_tone (n : String) (s : Bool) (col row : Int) (strong : Bool) : (Pure.stagePiece n s col row strong).tone = if strong = true then "strong" else "muted" := rfl

end Compact
