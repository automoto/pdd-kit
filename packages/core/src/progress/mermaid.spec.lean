import «mermaid.types»

/-! Lemmas for mermaid.ts: every character a cleaned label keeps, reading an array of lines that grew by pushes, and the
line count stepCount gives. -/

namespace Mermaid

/-- A line below the end of an array a line was pushed onto is the line it held before. -/
theorem push_get_lt {xs : Array String} {x : String} {i : Nat} (h : i < xs.size) : (xs.push x)[i]! = xs[i]! := by
  have h' : i < (xs.push x).size := by simp; omega
  rw [getElem!_pos (xs.push x) i h', getElem!_pos xs i h, Array.getElem_push_lt h]

/-- The line at the old end of an array a line was pushed onto is that line. -/
theorem push_get_at {xs : Array String} {x : String} {i : Nat} (h : i = xs.size) : (xs.push x)[i]! = x := by
  subst h
  have h' : xs.size < (xs.push x).size := by simp
  rw [getElem!_pos (xs.push x) xs.size h', Array.getElem_push_eq]

/-- A line lineAt reads below an array's end is the element there. -/
theorem lineAt_lt {xs : Array String} {i : Nat} (h : i < xs.size) : Pure.lineAt xs i = xs[i]! := by
  unfold Pure.lineAt; simp only [h, ↓reduceIte]

/-- How many lines the stations take, as arithmetic omega reads. -/
theorem stepCount_cases (n : Nat) : (n ≥ 2 → Pure.stepCount n = n - 1) ∧ (n < 2 → Pure.stepCount n = n) := by
  unfold Pure.stepCount
  constructor <;> intro h <;> split_ifs <;> omega

theorem hasMilestone_zero (stations : Array Station) (m : Int) : Pure.hasMilestone stations m 0 = false := by
  rw [Pure.hasMilestone]; simp

theorem hasMilestone_succ (stations : Array Station) (m : Int) (k : Nat) (hk : k < stations.size) :
    Pure.hasMilestone stations m (k + 1) = (decide (stations[k]!.milestone = m) || Pure.hasMilestone stations m k) := by
  rw [Pure.hasMilestone]
  simp only [show ¬ (k + 1 ≤ 0 ∨ k + 1 > stations.size) by omega, ↓reduceIte, Nat.add_sub_cancel]
  by_cases h : stations[k]!.milestone = m <;> simp [h]

theorem keptBefore_zero (stations : Array Station) (moves : Array MoveBack) : Pure.keptBefore stations moves 0 = 0 := by
  rw [Pure.keptBefore]; simp

theorem keptBefore_succ (stations : Array Station) (moves : Array MoveBack) (k : Nat) (hk : k < moves.size) :
    Pure.keptBefore stations moves (k + 1) = Pure.keptBefore stations moves k
      + (if Pure.hasMilestone stations moves[k]!.from stations.size = true ∧ Pure.hasMilestone stations moves[k]!.to stations.size = true ∧ moves[k]!.to < moves[k]!.from then 1 else 0) := by
  rw [Pure.keptBefore]; simp [show ¬ (k + 1 > moves.size) by omega]

/-- A move the chart doesn't draw, one that isn't back between two stations, adds nothing to the count. -/
theorem keptBefore_skip (stations : Array Station) (moves : Array MoveBack) (k : Nat) (hk : k < moves.size)
    (hn : ¬(Pure.hasMilestone stations moves[k]!.from stations.size && Pure.hasMilestone stations moves[k]!.to stations.size && decide (moves[k]!.to < moves[k]!.from)) = true) :
    Pure.keptBefore stations moves (k + 1) = Pure.keptBefore stations moves k := by
  rw [keptBefore_succ stations moves k hk]
  simp only [Bool.and_eq_true, decide_eq_true_eq, and_assoc] at hn
  rw [if_neg hn]; rfl

theorem keptBefore_mono (stations : Array Station) (moves : Array MoveBack) (k j : Nat) (hkj : k ≤ j) (hj : j ≤ moves.size) :
    Pure.keptBefore stations moves k ≤ Pure.keptBefore stations moves j := by
  induction j with
  | zero => have : k = 0 := by omega
            subst this; omega
  | succ n ih =>
    by_cases h : k = n + 1
    · subst h; omega
    · have := ih (by omega) (by omega)
      rw [keptBefore_succ stations moves n (by omega)]
      split_ifs <;> omega

/-- A kept move counts before every later place. -/
theorem keptBefore_lt (stations : Array Station) (moves : Array MoveBack) (k j : Nat) (hkj : k < j) (hj : j ≤ moves.size)
    (hf : Pure.hasMilestone stations moves[k]!.from stations.size = true) (ht : Pure.hasMilestone stations moves[k]!.to stations.size = true)
    (hd : moves[k]!.to < moves[k]!.from) :
    Pure.keptBefore stations moves k < Pure.keptBefore stations moves j := by
  have h1 := keptBefore_succ stations moves k (by omega)
  rw [if_pos ⟨hf, ht, hd⟩] at h1
  have h2 := keptBefore_mono stations moves (k + 1) j (by omega) hj
  omega

/-- The way out's line count, as arithmetic omega reads. -/
theorem wayOut_cases (stations : Array Station) :
    (Pure.hasMilestone stations 6 stations.size = true → Pure.wayOut stations = 1) ∧
    (Pure.hasMilestone stations 6 stations.size = false → Pure.wayOut stations = 0) := by
  unfold Pure.wayOut
  constructor <;> intro h <;> simp [h]

/-- A string none of whose characters could end a Mermaid label. -/
def Clean (s : String) : Prop := ∀ c ∈ s.toList, Pure.isLabelSyntax (String.singleton c) = false

/-- One character of a string, read with slice as lsc writes `text.slice(i, i + 1)`. -/
theorem slice_one (s : String) (i : Nat) (h : i < s.length) :
    JSString.slice s i (i + 1) = String.singleton (s.toList[i]'(by rw [String.length_toList]; exact h)) := by
  have hl : i < s.toList.length := by rw [String.length_toList]; exact h
  unfold JSString.slice
  have h1 : ((if (i : Int) < 0 then max 0 ((s.length : Int) + i) else min (s.length : Int) i).toNat) = i := by
    have : ¬ ((i : Int) < 0) := by omega
    simp only [this, ↓reduceIte]; omega
  have h2 : ((if (i : Int) + 1 < 0 then max 0 ((s.length : Int) + (i + 1)) else min (s.length : Int) (i + 1)).toNat) = i + 1 := by
    have : ¬ ((i : Int) + 1 < 0) := by omega
    simp only [this, ↓reduceIte]; omega
  simp only [h1, h2, Nat.add_sub_cancel_left, List.drop_eq_getElem_cons hl, List.take_succ_cons, List.take_zero]
  apply String.toList_injective
  simp [String.toList_singleton]

theorem clean_empty : Clean "" := by simp [Clean]

theorem clean_append {a b : String} (ha : Clean a) (hb : Clean b) : Clean (a ++ b) := by
  intro c hc
  rw [String.toList_append, List.mem_append] at hc
  exact hc.elim (ha c) (hb c)

theorem clean_space : Clean " " := by
  intro c hc
  have : c = ' ' := by simpa using hc
  subst this; decide

theorem clean_gap (pending : Bool) : Clean (if pending = true then " " else "") := by
  split_ifs
  · exact clean_space
  · exact clean_empty

/-- Past the text's end, a label keeps nothing more. -/
theorem labelFrom_end (text : String) (i : Nat) (started pending : Bool) (h : text.length ≤ i) :
    Pure.labelFrom text i started pending = "" := by
  rw [Pure.labelFrom.eq_1]; simp only [ge_iff_le, h, ↓reduceIte]

/-- A character that counts as a space keeps nothing, and leaves a space pending once a character was kept. -/
theorem labelFrom_blank (text : String) (i : Nat) (started pending : Bool) (h : i < text.length)
    (hb : Pure.isLabelSpace (JSString.slice text i (i + 1)) = true ∨ Pure.isLabelSyntax (JSString.slice text i (i + 1)) = true) :
    Pure.labelFrom text i started pending = Pure.labelFrom text (i + 1) started started := by
  rw [Pure.labelFrom.eq_1]
  have h' : ¬ (i ≥ text.length) := by omega
  simp only [h', ↓reduceIte]
  simp only [hb, ↓reduceIte]

/-- Any other character is kept, after the space pending before it. -/
theorem labelFrom_kept (text : String) (i : Nat) (started pending : Bool) (h : i < text.length)
    (hb : ¬ (Pure.isLabelSpace (JSString.slice text i (i + 1)) = true ∨ Pure.isLabelSyntax (JSString.slice text i (i + 1)) = true)) :
    Pure.labelFrom text i started pending
      = (if pending = true then " " else "") ++ JSString.slice text i (i + 1) ++ Pure.labelFrom text (i + 1) true false := by
  rw [Pure.labelFrom.eq_1]
  have h' : ¬ (i ≥ text.length) := by omega
  simp only [h', ↓reduceIte]
  simp only [hb, ↓reduceIte]

/-- Every character of the cleaned label passes isLabelSyntax's test. -/
theorem labelFrom_clean (text : String) (i : Nat) (started pending : Bool) :
    Clean (Pure.labelFrom text i started pending) := by
  induction i, started, pending using Pure.labelFrom.induct text with
  | case1 i started pending h =>
    rw [Pure.labelFrom.eq_1]; simp only [h, ↓reduceIte]; exact clean_empty
  | case2 i started pending h c hc ih =>
    rw [Pure.labelFrom.eq_1]; simp only [h, ↓reduceIte]; simp only [c] at hc; simp only [hc, ↓reduceIte]; exact ih
  | case3 i started pending h c hc ih =>
    rw [Pure.labelFrom.eq_1]; simp only [h, ↓reduceIte]; simp only [c] at hc; simp only [hc, ↓reduceIte]
    refine clean_append (clean_append (clean_gap pending) ?_) ih
    have hi : i < text.length := by omega
    rw [slice_one text i hi] at hc ⊢
    intro c hm
    rw [String.toList_singleton, List.mem_singleton] at hm
    subst hm
    simp only [not_or] at hc
    simpa using hc.2

/-- A clean string's characters, read one at a time with slice, each pass isLabelSyntax's test. -/
theorem clean_slices {s : String} (hs : Clean s) (k : Nat) (hk : k < s.length) :
    Pure.isLabelSyntax (JSString.slice s k (k + 1)) = false := by
  rw [slice_one s k hk]
  exact hs _ (List.getElem_mem _)

/-- A station's text, with the decisions spelled out as stationText's contract states it. -/
theorem stationText_eq (s : Station) :
    Pure.stationText s = ((statusMarkOf s.status false ++ " " ++ milestoneShortName s.milestone ++
          if s.milestone = 2 ∨ s.milestone = 4 ∨ s.milestone = 6 then "?" else "") ++
        if s.tries = "" then "" else " · " ++ s.tries) ++
      if 0 < s.redone then " · redone ×" ++ toString s.redone else "" := by
  unfold Pure.stationText Pure.isDecision; simp

/-- A text that stationNode's two contract clauses describe is the station's node. -/
theorem stationNode_of (s : Station) (label a : String)
    (h1 : s.milestone = 2 ∨ s.milestone = 4 ∨ s.milestone = 6 → a = "m" ++ toString s.milestone ++ "{\"" ++ label ++ "\"}:::" ++ Pure.mermaidClass s.status)
    (h2 : ¬(s.milestone = 2 ∨ s.milestone = 4 ∨ s.milestone = 6) → a = "m" ++ toString s.milestone ++ "([\"" ++ label ++ "\"]):::" ++ Pure.mermaidClass s.status) :
    a = Pure.stationNode s label := by
  by_cases h : s.milestone = 2 ∨ s.milestone = 4 ∨ s.milestone = 6
  · rw [h1 h]; unfold Pure.stationNode Pure.isDecision; simp [h]
  · rw [h2 h]; unfold Pure.stationNode Pure.isDecision; simp only [decide_eq_true_eq, h, ↓reduceIte]

/-- A text that answerOf's three contract clauses describe is the answer the step's arrow carries. -/
theorem answer_of (m : Int) (a : String) (h1 : m = 2 ∨ m = 4 → a = "|yes|") (h2 : m = 6 → a = "|proven|")
    (h3 : ¬(m = 2 ∨ m = 4 ∨ m = 6) → a = "") :
    a = (if m = 6 then "|proven|" else if m = 2 ∨ m = 4 then "|yes|" else "") := by
  by_cases h6 : m = 6
  · rw [h2 h6]; simp [h6]
  · by_cases h24 : m = 2 ∨ m = 4
    · rw [h1 h24]; simp [h6, h24]
    · rw [h3 (by omega)]; simp [h6, h24]

/-- A text that backAnswer's two contract clauses describe is the move back's answer. -/
theorem back_of (m : Int) (a : String) (h1 : m = 2 ∨ m = 4 → a = "no") (h2 : ¬(m = 2 ∨ m = 4) → a = "edit") :
    a = (if m = 2 ∨ m = 4 then "no" else "edit") := by
  by_cases h : m = 2 ∨ m = 4
  · rw [h1 h]; simp [h]
  · rw [h2 h]; simp [h]

/-- Each status's Unicode mark, by marks.ts's contract. -/
theorem mark_done : statusMarkOf "done" false = "✓" := (statusMarkOf_spec "done" false).1 rfl
theorem mark_now : statusMarkOf "now" false = "●" := (statusMarkOf_spec "now" false).2.1 rfl
theorem mark_todo : statusMarkOf "to-do" false = "○" := (statusMarkOf_spec "to-do" false).2.2.1 rfl
theorem mark_stopped : statusMarkOf "stopped" false = "✗" := (statusMarkOf_spec "stopped" false).2.2.2 rfl

/-- Stations in milestone order hold each milestone once: any earlier one's milestone is below any later one's. -/
theorem ascending_lt (s : Array Station) (n : Nat) (h : Pure.ascending s n = true) (hn : n ≤ s.size) :
    ∀ i k, i < k → k < n → s[i]!.milestone < s[k]!.milestone := by
  induction n with
  | zero => intro i k _ hk; omega
  | succ m ih =>
    intro i k hik hk
    by_cases hm : m = 0
    · subst hm; omega
    rw [Pure.ascending] at h
    simp only [show ¬ (m + 1 ≤ 1 ∨ m + 1 > s.size) by omega, ↓reduceIte, Nat.add_sub_cancel] at h
    simp only [Bool.and_eq_true, decide_eq_true_eq] at h
    obtain ⟨hp, hlast⟩ := h
    have hlast' : s[m - 1]!.milestone < s[m]!.milestone := by
      have e : m + 1 - 2 = m - 1 := by omega
      rw [e] at hlast; exact hlast
    by_cases hkm : k < m
    · exact ih hp (by omega) i k hik hkm
    · have hk' : k = m := by omega
      subst hk'
      by_cases him : i = k - 1
      · subst him; exact hlast'
      · have := ih hp (by omega) i (k - 1) (by omega) (by omega)
        omega

end Mermaid

/-- Computes a cleaned label of a literal text, one character at a time. -/
macro "label_eval" : tactic =>
  `(tactic| repeat (rw [Pure.labelFrom.eq_1]; simp (config := { decide := true }) only [JSString.slice, ↓reduceIte]))

/-- Computes a chart's node, arrow or label on literal stations: the proof tests' answers. -/
macro "chart_eval" : tactic =>
  `(tactic| (
    try simp only [Pure.answerOf, Pure.stationNode, Pure.stationText, Pure.isDecision,
      Pure.mermaidClass, Pure.stationLabel, Pure.backAnswer, Mermaid.mark_done, Mermaid.mark_now, Mermaid.mark_todo, Mermaid.mark_stopped,
      milestoneShortName_spec]
    all_goals (try simp +decide only [↓reduceIte])
    all_goals (try label_eval)))
