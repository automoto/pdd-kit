import «graph-rules.types»

/-! Unfolding lemmas for graph-rules.ts's counting functions, which the loop proofs in graph-rules.proof.lean use. -/

namespace GraphRules

theorem jumpsInto_zero (ms : Array Int) (legal : Array Bool) (m : Int) : Pure.jumpsInto ms legal m 0 = 0 := by
  rw [Pure.jumpsInto]; simp

theorem jumpsInto_succ (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) (hk : k < ms.size) :
    Pure.jumpsInto ms legal m (k + 1) = Pure.jumpsInto ms legal m k + (if Pure.isJump ms legal k ∧ ms[k]! = m then 1 else 0) := by
  rw [Pure.jumpsInto]; simp [show ¬ (k + 1 > ms.size) by omega]

theorem jumpsOutOf_zero (ms : Array Int) (legal : Array Bool) (m : Int) : Pure.jumpsOutOf ms legal m 0 = 0 := by
  rw [Pure.jumpsOutOf]; simp

theorem jumpsOutOf_succ (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) (hk : k < ms.size) :
    Pure.jumpsOutOf ms legal m (k + 1) = Pure.jumpsOutOf ms legal m k + (if Pure.isJump ms legal k ∧ ms[k - 1]! = m then 1 else 0) := by
  rw [Pure.jumpsOutOf]
  simp only [show ¬ (k + 1 ≤ 0 ∨ k + 1 > ms.size) by omega, if_false, show k + 1 - 1 = k by omega, show k + 1 - 2 = k - 1 by omega]
  congr 1
  by_cases h : Pure.isJump ms legal k = true
  · have hk1 : 1 ≤ k := by simp [Pure.isJump] at h; omega
    simp [h, show k + 1 ≥ 2 by omega]
  · simp [h]

theorem jumpsOutOf_pos (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) (h : 0 < Pure.jumpsOutOf ms legal m k) : 0 < k := by
  cases k with
  | zero => rw [jumpsOutOf_zero] at h; omega
  | succ n => omega

theorem jumpsOutOf_pred (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) (hk : 0 < k) (hks : k ≤ ms.size) :
    Pure.jumpsOutOf ms legal m k = Pure.jumpsOutOf ms legal m (k - 1) + (if Pure.isJump ms legal (k - 1) ∧ ms[k - 1 - 1]! = m then 1 else 0) := by
  have h := jumpsOutOf_succ ms legal m (k - 1) (by omega)
  rw [show k - 1 + 1 = k by omega] at h
  exact h

theorem roundStart_zero (ms : Array Int) (legal : Array Bool) : Pure.roundStart ms legal 0 = 0 := by
  rw [Pure.roundStart]; simp

theorem roundStart_succ (ms : Array Int) (legal : Array Bool) (k : Nat) (hk : k < ms.size) (hl : k < legal.size) :
    Pure.roundStart ms legal (k + 1) = if ms[k]! < 5 ∧ legal[k]! = true then k + 1 else Pure.roundStart ms legal k := by
  rw [Pure.roundStart]; simp [show ¬ (k + 1 > ms.size) by omega, show ¬ (k + 1 > legal.size) by omega]

theorem roundStart_succ_short (ms : Array Int) (legal : Array Bool) (k : Nat) (hl : legal.size ≤ k) :
    Pure.roundStart ms legal (k + 1) = 0 := by
  rw [Pure.roundStart, if_pos (by omega)]

theorem roundStart_le (ms : Array Int) (legal : Array Bool) (n : Nat) : Pure.roundStart ms legal n ≤ n := by
  induction n with
  | zero => rw [roundStart_zero]
  | succ k ih =>
    rw [Pure.roundStart]
    split_ifs <;> simp_all <;> omega

theorem roundStart_le_size (ms : Array Int) (legal : Array Bool) (n : Nat) : Pure.roundStart ms legal n ≤ ms.size := by
  induction n with
  | zero => rw [roundStart_zero]; omega
  | succ k ih =>
    rw [Pure.roundStart]
    split_ifs <;> simp_all <;> omega

theorem roundStart_le_legal (ms : Array Int) (legal : Array Bool) (n : Nat) : Pure.roundStart ms legal n ≤ legal.size := by
  induction n with
  | zero => rw [roundStart_zero]; omega
  | succ k ih =>
    rw [Pure.roundStart]
    split_ifs <;> simp_all <;> omega

theorem roundStart_planning (ms : Array Int) (legal : Array Bool) (n : Nat) (h : 1 ≤ Pure.roundStart ms legal n) :
    ms[Pure.roundStart ms legal n - 1]! < 5 ∧ legal[Pure.roundStart ms legal n - 1]! = true := by
  induction n with
  | zero => rw [roundStart_zero] at h; omega
  | succ k ih =>
    rw [Pure.roundStart] at h ⊢
    split_ifs at h ⊢ with h1 h2 <;> simp_all

theorem roundStart_after (ms : Array Int) (legal : Array Bool) (n k : Nat) (hn : n ≤ ms.size) (hl : n ≤ legal.size)
    (hr : Pure.roundStart ms legal n ≤ k) (hk : k < n) :
    ms[k]! ≥ 5 ∨ legal[k]! = false := by
  induction n with
  | zero => omega
  | succ m ih =>
    rw [Pure.roundStart] at hr
    simp only [Nat.add_sub_cancel] at hr
    split_ifs at hr with h1 h2
    · omega
    · omega
    · by_cases hkm : k = m
      · subst hkm
        by_cases h5 : ms[k]! < 5
        · right; simpa [h5] using h2
        · left; omega
      · exact ih (by omega) (by omega) hr (by omega)

theorem roundStart_outside (ms : Array Int) (legal : Array Bool) (n : Nat) (h : n ≤ 0 ∨ n > ms.size ∨ n > legal.size) :
    Pure.roundStart ms legal n = 0 := by
  rw [Pure.roundStart, if_pos h]

theorem repairsBetween_self (repairs : Array Bool) (s : Nat) : Pure.repairsBetween repairs s s = 0 := by
  rw [Pure.repairsBetween]; simp

theorem repairsBetween_succ (repairs : Array Bool) (s k : Nat) (hs : s ≤ k) (hk : k < repairs.size) :
    Pure.repairsBetween repairs s (k + 1) = Pure.repairsBetween repairs s k + (if repairs[k]! then 1 else 0) := by
  rw [Pure.repairsBetween]; simp [show ¬ (k + 1 > repairs.size) by omega, show ¬ (k + 1 ≤ s) by omega]

theorem foldStart_found (ms : Array Int) (legal : Array Bool) (m a seen : Int) (k : Nat) (found : Bool)
    (h_loop : k < ms.size) (h_size : legal.size = ms.size)
    (if_cond_1 : (decide (1 ≤ k) && legal[k]! && decide (ms[k]! < ms[k - 1]!) && decide (ms[k - 1]! = m)) = true)
    (if_cond_2 : (!found && decide (seen = a - 3)) = true)
    (invariant_5 : seen = Pure.jumpsOutOf ms legal m k) :
    True → 1 ≤ k ∧ k < k + 1 ∧ Pure.isJump ms legal k = true ∧ ms[k - 1]! = m ∧ Pure.jumpsOutOf ms legal m k = a - 3 := by
  intro _
  have h2 : seen = a - 3 := by
    revert if_cond_2
    cases found <;> simp
  simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_1
  obtain ⟨⟨⟨hk1, hl⟩, hlt⟩, hm⟩ := if_cond_1
  refine ⟨hk1, by omega, ?_, hm, by omega⟩
  unfold Pure.isJump
  simp only [decide_eq_true_eq]
  exact ⟨hk1, h_loop, by omega, hl, hlt⟩

theorem lastTryIn_zero (flags : Array Bool) (tries : Array Int) : Pure.lastTryIn flags tries 0 = 0 := by
  rw [Pure.lastTryIn]; simp

theorem lastTryIn_succ (flags : Array Bool) (tries : Array Int) (k : Nat) (hk : k < flags.size) (ht : k < tries.size) :
    Pure.lastTryIn flags tries (k + 1) = if flags[k]! then tries[k]! else Pure.lastTryIn flags tries k := by
  rw [Pure.lastTryIn]; simp [show ¬ (k + 1 > flags.size) by omega, show ¬ (k + 1 > tries.size) by omega]

theorem reentryStart_zero (ms : Array Int) (legal : Array Bool) (steps : Array String) : Pure.reentryStart ms legal steps 0 = 0 := by
  rw [Pure.reentryStart]; simp

theorem reentryStart_succ (ms : Array Int) (legal : Array Bool) (steps : Array String) (k : Nat) (hk : k < ms.size)
    (hl : k < legal.size) (hs : k < steps.size) :
    Pure.reentryStart ms legal steps (k + 1)
      = if 1 ≤ k ∧ legal[k]! = true ∧ ms[k]! < 5 ∧ (ms[k - 1]! ≥ 5 ∨ steps[k - 1]! = "approved") then k
        else Pure.reentryStart ms legal steps k := by
  rw [Pure.reentryStart]
  by_cases h0 : k = 0
  · subst h0; simp [reentryStart_zero]
  · simp only [show ¬ (k + 1 ≤ 1 ∨ k + 1 > ms.size ∨ k + 1 > legal.size ∨ k + 1 > steps.size) by omega, ↓reduceIte,
      show k + 1 - 1 = k by omega, show k + 1 - 2 = k - 1 by omega]
    by_cases h : legal[k]! = true ∧ ms[k]! < 5 ∧ (ms[k - 1]! ≥ 5 ∨ steps[k - 1]! = "approved")
    · rw [if_pos h, if_pos ⟨by omega, h⟩]
    · rw [if_neg h, if_neg (by tauto)]

theorem reentryStart_succ_short (ms : Array Int) (legal : Array Bool) (steps : Array String) (k : Nat)
    (h : legal.size ≤ k ∨ steps.size ≤ k) : Pure.reentryStart ms legal steps (k + 1) = 0 := by
  rw [Pure.reentryStart, if_pos (by omega)]

theorem lastTryFrom_zero (flags : Array Bool) (tries : Array Int) (f : Nat) : Pure.lastTryFrom flags tries f 0 = 0 := by
  rw [Pure.lastTryFrom]; simp

theorem lastTryFrom_succ (flags : Array Bool) (tries : Array Int) (f k : Nat) (hk : k < flags.size) (ht : k < tries.size) :
    Pure.lastTryFrom flags tries f (k + 1) = if k ≥ f ∧ flags[k]! then tries[k]! else Pure.lastTryFrom flags tries f k := by
  rw [Pure.lastTryFrom]
  by_cases hf : k + 1 ≤ f
  · have h2 : Pure.lastTryFrom flags tries f k = 0 := by rw [Pure.lastTryFrom]; simp [show k ≤ f by omega]
    simp [hf, h2, show ¬ k ≥ f by omega]
  · simp [hf, show ¬ (k + 1 > flags.size) by omega, show ¬ (k + 1 > tries.size) by omega, show k ≥ f by omega]

theorem flagsBetween_zero (flags : Array Bool) (f : Nat) : Pure.flagsBetween flags f 0 = 0 := by
  rw [Pure.flagsBetween]; simp

theorem flagsBetween_succ (flags : Array Bool) (f k : Nat) (hk : k < flags.size) :
    Pure.flagsBetween flags f (k + 1) = Pure.flagsBetween flags f k + (if k ≥ f ∧ flags[k]! then 1 else 0) := by
  rw [Pure.flagsBetween]
  by_cases hf : k + 1 ≤ f
  · have h2 : Pure.flagsBetween flags f k = 0 := by rw [Pure.flagsBetween]; simp [show k ≤ f by omega]
    simp [hf, h2, show ¬ k ≥ f by omega]
  · simp [hf, show ¬ (k + 1 > flags.size) by omega, show k ≥ f by omega]

theorem jumpsBefore_zero (ms : Array Int) (legal : Array Bool) : Pure.jumpsBefore ms legal 0 = 0 := by
  rw [Pure.jumpsBefore]; simp

theorem jumpsBefore_succ (ms : Array Int) (legal : Array Bool) (k : Nat) (hk : k < ms.size) :
    Pure.jumpsBefore ms legal (k + 1) = Pure.jumpsBefore ms legal k + (if Pure.isJump ms legal k = true then 1 else 0) := by
  rw [Pure.jumpsBefore]; simp [show ¬ (k + 1 > ms.size) by omega]

theorem moveAt_push_lt (moves : Array MoveOut) (x : MoveOut) (i : Nat) (h : i < moves.size) :
    Pure.moveAt (moves.push x) i = Pure.moveAt moves i := by
  unfold Pure.moveAt
  have h' : i < (moves.push x).size := by simp; omega
  simp only [h, h', ↓reduceIte]
  rw [getElem!_pos (moves.push x) i h', Array.getElem_push_lt h, getElem!_pos moves i h]

theorem moveAt_push_at (moves : Array MoveOut) (x : MoveOut) (i : Nat) (h : i = moves.size) :
    Pure.moveAt (moves.push x) i = x := by
  unfold Pure.moveAt
  subst h
  have h' : moves.size < (moves.push x).size := by simp
  simp only [h', ↓reduceIte]
  rw [getElem!_pos (moves.push x) moves.size h', Array.getElem_push_eq]

theorem atMilestone_zero (ms : Array Int) (m : Int) : Pure.atMilestone ms m 0 = 0 := by
  rw [Pure.atMilestone]; simp

theorem atMilestone_succ (ms : Array Int) (m : Int) (k : Nat) (hk : k < ms.size) :
    Pure.atMilestone ms m (k + 1) = Pure.atMilestone ms m k + (if ms[k]! = m then 1 else 0) := by
  rw [Pure.atMilestone]; simp [show ¬ (k + 1 > ms.size) by omega]

theorem sameMovesBefore_zero (ms : Array Int) (legal : Array Bool) (steps ats : Array String) (m : Int) (k : Nat) :
    Pure.sameMovesBefore ms legal steps ats m k 0 = 0 := by
  rw [Pure.sameMovesBefore]; simp

theorem sameMovesBefore_succ (ms : Array Int) (legal : Array Bool) (steps ats : Array String) (m : Int) (k : Nat) (n : Nat) (hn : n < ms.size) :
    Pure.sameMovesBefore ms legal steps ats m k (n + 1) = Pure.sameMovesBefore ms legal steps ats m k n
      + (if Pure.isJump ms legal n ∧ ms[n - 1]! = m ∧ Pure.sameMove steps ats n k then 1 else 0) := by
  rw [Pure.sameMovesBefore]
  simp only [show ¬ (n + 1 ≤ 0 ∨ n + 1 > ms.size) by omega, if_false, show n + 1 - 1 = n by omega, show n + 1 - 2 = n - 1 by omega]
  congr 1
  by_cases h : Pure.isJump ms legal n = true
  · have hn1 : 1 ≤ n := by simp [Pure.isJump] at h; omega
    simp [h, show n + 1 ≥ 2 by omega, and_assoc]
  · simp [h]

/-- A number an array holds at a place it keeps after a push. -/
theorem holdsNumber_push {xs origin : Array Int} {x place k : Int} (h : Pure.holdsNumber xs place origin k = true) :
    Pure.holdsNumber (xs.push x) place origin k = true := by
  unfold Pure.holdsNumber at *
  simp only [decide_eq_true_eq] at *
  obtain ⟨h0, h1, h2, h3, h4⟩ := h
  have hp : place.toNat < xs.size := by omega
  refine ⟨h0, by simp; omega, h2, h3, ?_⟩
  rw [getElem!_pos (xs.push x) place.toNat (by simp; omega), Array.getElem_push_lt hp, ← getElem!_pos xs place.toNat hp, h4]

/-- The number a push adds, at the array's old end. -/
theorem holdsNumber_push_at {xs origin : Array Int} {k : Nat} (hk : k < origin.size) :
    Pure.holdsNumber (xs.push origin[k]!) xs.size origin k = true := by
  unfold Pure.holdsNumber
  simp only [decide_eq_true_eq]
  refine ⟨by omega, by simp, by omega, by omega, ?_⟩
  simp only [Int.toNat_natCast]
  rw [getElem!_pos (xs.push origin[k]!) xs.size (by simp), Array.getElem_push_eq]

/-- The status milestoneStatus's contract describes is the one it computes. -/
theorem milestoneStatus_eq {index «at» : Int} {finished stopped : Bool} {r : MilestoneStatus}
    (h1 : r = MilestoneStatus.done ↔ index < «at» ∨ index = «at» ∧ finished = true) (h2 : r = MilestoneStatus.«to-do» ↔ «at» < index)
    (h3 : r = MilestoneStatus.stopped ↔ index = «at» ∧ ¬finished = true ∧ stopped = true)
    (h4 : r = MilestoneStatus.now ↔ index = «at» ∧ ¬finished = true ∧ ¬stopped = true) :
    r = Pure.milestoneStatus index «at» finished stopped := by
  unfold Pure.milestoneStatus
  cases r <;> simp at h1 h2 h3 h4 <;> split_ifs <;> simp_all <;> omega

theorem itemAt_nat (items : Array GroupItem) (i : Nat) (h : i < items.size) : Pure.itemAt items i = items[i]! := by
  unfold Pure.itemAt; simp [h]

theorem stepsFrom_zero (items : Array GroupItem) (first : Nat) : Pure.stepsFrom items first 0 = 0 := by
  rw [Pure.stepsFrom]; simp

theorem stepsFrom_succ (items : Array GroupItem) (first n : Nat) :
    Pure.stepsFrom items first (n + 1) = Pure.stepsFrom items first n + (if Pure.isMoveKind (Pure.itemAt items ((first : Int) + (n : Int))) = true then 0 else 1) := by
  rw [Pure.stepsFrom]; simp [show (first : Int) + ((n : Int) + 1) - 1 = (first : Int) + (n : Int) by omega]

theorem statusFrom_zero (items : Array GroupItem) (status : MilestoneStatus) (first : Nat) : Pure.statusFrom items status first 0 = 0 := by
  rw [Pure.statusFrom]; simp

theorem statusFrom_succ (items : Array GroupItem) (status : MilestoneStatus) (first n : Nat) :
    Pure.statusFrom items status first (n + 1) = Pure.statusFrom items status first n
      + (if ¬ Pure.isMoveKind (Pure.itemAt items ((first : Int) + (n : Int))) = true ∧ (Pure.itemAt items ((first : Int) + (n : Int))).status = status then 1 else 0) := by
  rw [Pure.statusFrom]; simp [show (first : Int) + ((n : Int) + 1) - 1 = (first : Int) + (n : Int) by omega]

/-- Strings compare in order: one no greater than a string below a third is below the third. -/
theorem str_lt_of_not_lt_of_lt {a b c : String} (h1 : ¬ b < a) (h2 : b < c) : a < c := by
  apply Classical.byContradiction
  intro h
  have hcb : c ≤ b := String.le_trans (h : c ≤ a) (h1 : a ≤ b)
  exact hcb h2

theorem jumpsOutOf_nonneg (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) : 0 ≤ Pure.jumpsOutOf ms legal m k := by
  induction k with
  | zero => rw [jumpsOutOf_zero]
  | succ n ih =>
    rw [Pure.jumpsOutOf]
    simp only [show n + 1 - 1 = n by omega]
    split_ifs <;> omega

theorem jumpsOutOf_mono (ms : Array Int) (legal : Array Bool) (m : Int) (i j : Nat) (h : i ≤ j) (hj : j ≤ ms.size) :
    Pure.jumpsOutOf ms legal m i ≤ Pure.jumpsOutOf ms legal m j := by
  induction j with
  | zero => have : i = 0 := by omega
            subst this; omega
  | succ n ih =>
    by_cases hin : i = n + 1
    · subst hin; omega
    · have := ih (by omega) (by omega)
      have := jumpsOutOf_succ ms legal m n (by omega)
      split_ifs at this <;> omega

theorem jumpsOutOf_step (ms : Array Int) (legal : Array Bool) (m : Int) (k : Nat) (hk : k < ms.size) :
    Pure.jumpsOutOf ms legal m (k + 1) = Pure.jumpsOutOf ms legal m k + (if Pure.isJump ms legal k = true ∧ ms[k - 1]! = m then 1 else 0) :=
  jumpsOutOf_succ ms legal m k hk

theorem movesOutOf_eq (ms : Array Int) (legal : Array Bool) (m : Int) (n : Nat) :
    (Pure.movesOutOf ms legal m n : Int) = Pure.jumpsOutOf ms legal m n := by
  induction n with
  | zero => rw [Pure.movesOutOf, Pure.jumpsOutOf]; simp
  | succ k ih =>
    rw [Pure.movesOutOf, Pure.jumpsOutOf]
    by_cases h : k + 1 > ms.size
    · simp [h]
    · simp only [h, or_false, show ¬ (k + 1 ≤ 0) by omega, if_false, show k + 1 - 1 = k by omega]
      push_cast
      rw [ih]

theorem itemAt_push_lt (items : Array GroupItem) (x : GroupItem) (i : Int) (h0 : 0 ≤ i) (h : i < items.size) :
    Pure.itemAt (items.push x) i = Pure.itemAt items i := by
  unfold Pure.itemAt
  have h' : i < (items.push x).size := by simp; omega
  simp only [h0, h, h', and_self, ↓reduceIte]
  have hn : i.toNat < items.size := by omega
  rw [getElem!_pos (items.push x) i.toNat (by simp; omega), Array.getElem_push_lt hn, getElem!_pos items i.toNat hn]

theorem itemAt_push_at (items : Array GroupItem) (x : GroupItem) (i : Int) (h : i = items.size) :
    Pure.itemAt (items.push x) i = x := by
  unfold Pure.itemAt
  subst h
  simp only [Int.toNat_natCast]
  have h' : (items.size : Int) < (items.push x).size := by simp
  simp only [show (0 : Int) ≤ items.size by omega, h', and_self, ↓reduceIte]
  rw [getElem!_pos (items.push x) items.size (by simp), Array.getElem_push_eq]

theorem foldedMoves_nonneg (ms : Array Int) (legal : Array Bool) (m : Int) : 0 ≤ Pure.foldedMoves ms legal m := by
  unfold Pure.foldedMoves; split_ifs <;> omega

theorem foldedMoves_le (ms : Array Int) (legal : Array Bool) (m : Int) : Pure.foldedMoves ms legal m ≤ Pure.jumpsOutOf ms legal m ms.size := by
  have := jumpsOutOf_nonneg ms legal m ms.size
  unfold Pure.foldedMoves; split_ifs <;> omega

/-- Where foldStart puts the start, as many moves back come before it as fold. -/
theorem fold_at_start (ms : Array Int) (legal : Array Bool) (m : Int) (a : Nat)
    (h2 : Pure.jumpsOutOf ms legal m ms.size - Pure.jumpsOutOf ms legal m a =
      if Pure.jumpsOutOf ms legal m ms.size < shownJumps then Pure.jumpsOutOf ms legal m ms.size else shownJumps)
    (h3 : Pure.jumpsOutOf ms legal m ms.size ≤ shownJumps → a = 0) :
    Pure.jumpsOutOf ms legal m a = Pure.foldedMoves ms legal m := by
  unfold Pure.foldedMoves
  simp only [shownJumps] at h2 h3
  split_ifs at h2 with hlt <;> split_ifs with hgt
  all_goals first | omega | (have := h3 (by omega); subst this; rw [jumpsOutOf_zero])

/-- A move back out of the milestone comes before foldStart's start exactly when fewer moves back than fold come before it. -/
theorem before_start (ms : Array Int) (legal : Array Bool) (m : Int) (a k : Nat) (ha : a ≤ ms.size) (hk : k < ms.size)
    (hj : Pure.isJump ms legal k = true) (hm : ms[k - 1]! = m) :
    k < a ↔ Pure.jumpsOutOf ms legal m k < Pure.jumpsOutOf ms legal m a := by
  have hs := jumpsOutOf_step ms legal m k hk
  rw [if_pos ⟨hj, hm⟩] at hs
  constructor
  · intro h
    have := jumpsOutOf_mono ms legal m (k + 1) a (by omega) ha
    omega
  · intro h
    apply Classical.byContradiction
    intro hc
    have := jumpsOutOf_mono ms legal m a k (by omega) (by omega)
    omega

/-- How many moves back a milestone shows, as the moves the loop of moveItems pushes count them. -/
theorem shownMoves_eq (ms : Array Int) (legal : Array Bool) (m : Int) (o : Bool) :
    (Pure.shownMoves ms legal m o : Int) = if o = true then Pure.jumpsOutOf ms legal m ms.size
      else if Pure.jumpsOutOf ms legal m ms.size < Pure.foldedMoves ms legal m then 0
      else Pure.jumpsOutOf ms legal m ms.size - Pure.foldedMoves ms legal m := by
  have hm := movesOutOf_eq ms legal m ms.size
  have h0 := jumpsOutOf_nonneg ms legal m ms.size
  unfold Pure.shownMoves Pure.foldedMoves
  split_ifs <;> simp_all <;> omega

/-- The cast Velvet writes, as the one omega reads. -/
theorem natCast_int (n : Nat) : (@NatCast.natCast Int instNatCastInt n) = (n : Int) := rfl

theorem itemsBetween_succ (ms : Array Int) (legal : Array Bool) (slug : String) (expanded : Array String) (a i : Nat) (h : a ≤ i) :
    Pure.itemsBetween ms legal slug expanded a (i + 1) = Pure.itemsBetween ms legal slug expanded a i + Pure.itemCount ms legal slug expanded i := by
  rw [Pure.itemsBetween]; simp [show ¬ (i + 1 ≤ a) by omega]

theorem itemsBetween_self (ms : Array Int) (legal : Array Bool) (slug : String) (expanded : Array String) (a : Nat) :
    Pure.itemsBetween ms legal slug expanded a a = 0 := by
  rw [Pure.itemsBetween]; simp

/-- An item read below the end of an array keeps its place when more items follow. -/
theorem itemAt_append_in (a b : Array GroupItem) (p : Int) (h0 : 0 ≤ p) (h : p < a.size) :
    Pure.itemAt (a ++ b) p = Pure.itemAt a p := by
  unfold Pure.itemAt
  have h' : p < (a ++ b).size := by simp; omega
  simp only [h0, h, h', and_self, ↓reduceIte]
  have hn : p.toNat < a.size := by omega
  rw [getElem!_pos (a ++ b) p.toNat (by simp; omega), Array.getElem_append_left hn, getElem!_pos a p.toNat hn]

/-- An item read after an array's end is the item of what follows, at the place past that end. -/
theorem itemAt_append_right (a b : Array GroupItem) (q : Int) (h0 : 0 ≤ q) :
    Pure.itemAt (a ++ b) (a.size + q) = Pure.itemAt b q := by
  unfold Pure.itemAt
  by_cases hq : q < b.size
  · have h' : (a.size : Int) + q < (a ++ b).size := by simp; omega
    simp only [show (0 : Int) ≤ a.size + q by omega, h', hq, h0, and_self, ↓reduceIte]
    have hn : (a.size + q).toNat = a.size + q.toNat := by omega
    rw [hn, getElem!_pos (a ++ b) (a.size + q.toNat) (by simp; omega), Array.getElem_append_right (by omega),
      getElem!_pos b q.toNat (by omega)]
    congr 1; omega
  · have h' : ¬ ((a.size : Int) + q < (a ++ b).size) := by simp; omega
    simp [h', hq]

/-- The item at the place right after an array's end, of one pushed there. -/
theorem itemAt_append_one (a : Array GroupItem) (x : GroupItem) (b : Array GroupItem) :
    Pure.itemAt (a ++ #[x] ++ b) a.size = x := by
  have h := itemAt_append_in (a ++ #[x]) b a.size (by omega) (by simp)
  rw [h]
  have h2 := itemAt_append_right a #[x] 0 (le_refl _)
  simp only [Int.add_zero] at h2
  rw [h2]; unfold Pure.itemAt; simp

/-- What an item read outside its array is: the placeholder, which is the inline check's kind and holds no entry. -/
theorem itemAt_out (a : Array GroupItem) (p : Int) (h : ¬ (0 ≤ p ∧ p < a.size)) :
    (Pure.itemAt a p).kind = ItemKind.quick ∧ (Pure.itemAt a p).entries = #[] := by
  unfold Pure.itemAt; simp only [if_neg h]; exact ⟨trivial, trivial⟩

/-- A read whose item is not the placeholder stays the same when more items follow. -/
theorem itemAt_append_keep (a b : Array GroupItem) (p : Int) (h : (Pure.itemAt a p).kind ≠ ItemKind.quick) :
    Pure.itemAt (a ++ b) p = Pure.itemAt a p := by
  by_cases hr : 0 ≤ p ∧ p < a.size
  · exact itemAt_append_in a b p hr.1 hr.2
  · exact absurd (itemAt_out a p hr).1 h

/-- A read whose item holds an entry stays the same when more items follow. -/
theorem itemAt_append_entry (a b : Array GroupItem) (p : Int) (place : Int) (origin : Array Int) (k : Int)
    (h : Pure.holdsEntry (Pure.itemAt a p) place origin k = true) : Pure.itemAt (a ++ b) p = Pure.itemAt a p := by
  by_cases hr : 0 ≤ p ∧ p < a.size
  · exact itemAt_append_in a b p hr.1 hr.2
  · have := (itemAt_out a p hr).2
    unfold Pure.holdsEntry Pure.holdsNumber at h
    rw [this] at h
    simp at h; omega

theorem kind_of_milestoneItem {item : GroupItem} {slug : String} {index : Int} {step : String} {at' : Int} {finished : Bool}
    {reviewTries attackTries : Int} {ms : Array Int} {legal reviews attacks repairs : Array Bool} {steps : Array String} {tries : Array Int}
    (h : Pure.isMilestoneItem item slug index step at' finished reviewTries attackTries ms legal steps reviews attacks repairs tries = true) :
    item.kind ≠ ItemKind.quick := by
  unfold Pure.isMilestoneItem at h; simp only [decide_eq_true_eq, Bool.and_eq_true] at h
  intro hk; rw [hk] at h; simp at h

theorem kind_of_foldItem {item : GroupItem} {slug : String} {m : Int} {o : Bool} {folded : Int}
    (h : Pure.isFoldItem item slug m o folded = true) : item.kind ≠ ItemKind.quick := by
  unfold Pure.isFoldItem at h; simp only [decide_eq_true_eq, Bool.and_eq_true] at h
  intro hk; rw [hk] at h; simp at h

theorem kind_of_moveItem {item : GroupItem} {slug : String} {m : Int} {k : Nat} {ms : Array Int} {legal : Array Bool}
    {steps ats : Array String} {origin : Array Int}
    (h : Pure.isMoveItem item slug m k ms legal steps ats origin = true) : item.kind ≠ ItemKind.quick := by
  unfold Pure.isMoveItem at h; simp only [decide_eq_true_eq, Bool.and_eq_true] at h
  intro hk; rw [hk] at h; simp at h

theorem arr_mk_size {α : Type} (l : List α) : ({ toList := l } : Array α).size = l.length := rfl

theorem itemsBetween_split (ms : Array Int) (legal : Array Bool) (slug : String) (expanded : Array String) (a m b : Nat)
    (h1 : a ≤ m) (h2 : m ≤ b) :
    Pure.itemsBetween ms legal slug expanded a b = Pure.itemsBetween ms legal slug expanded a m + Pure.itemsBetween ms legal slug expanded m b := by
  induction b with
  | zero => have : m = 0 := by omega
            subst this; have : a = 0 := by omega
            subst this; simp [itemsBetween_self]
  | succ n ih =>
    by_cases hm : m = n + 1
    · subst hm; rw [itemsBetween_self]; omega
    · rw [itemsBetween_succ _ _ _ _ a n (by omega), itemsBetween_succ _ _ _ _ m n (by omega), ih (by omega)]; omega

/-- A read in the middle array of three, at its place there, when the item there is not the placeholder. -/
theorem region_keep (A B C : Array GroupItem) (q : Int) (h0 : 0 ≤ q) (hk : (Pure.itemAt B q).kind ≠ ItemKind.quick) :
    Pure.itemAt ((A ++ B) ++ C) (A.size + q) = Pure.itemAt B q := by
  rw [itemAt_append_keep (A ++ B) C _ (by rw [itemAt_append_right A B q h0]; exact hk), itemAt_append_right A B q h0]

/-- A read in the middle array of three, at its place there, when the item there holds an entry. -/
theorem region_entry (A B C : Array GroupItem) (q : Int) (h0 : 0 ≤ q) (place : Int) (origin : Array Int) (k : Int)
    (he : Pure.holdsEntry (Pure.itemAt B q) place origin k = true) :
    Pure.itemAt ((A ++ B) ++ C) (A.size + q) = Pure.itemAt B q := by
  rw [itemAt_append_entry (A ++ B) C _ place origin k (by rw [itemAt_append_right A B q h0]; exact he), itemAt_append_right A B q h0]

theorem kind_of_setupItem {item : GroupItem} {title step backend : String} {place : Int}
    (h : Pure.isSetupItem item title step backend place = true) : item.kind ≠ ItemKind.quick := by
  unfold Pure.isSetupItem at h; simp only [decide_eq_true_eq, Bool.and_eq_true] at h
  intro hk; rw [hk] at h; simp at h

theorem groupAt_cons_zero (x : ItemGroup) (ys : Array ItemGroup) : Pure.groupAt (Array.mk [x] ++ ys) 0 = x := by
  unfold Pure.groupAt; simp

theorem groupAt_cons_succ (x : ItemGroup) (ys : Array ItemGroup) (k : Nat) : Pure.groupAt (Array.mk [x] ++ ys) (k + 1) = Pure.groupAt ys k := by
  unfold Pure.groupAt
  by_cases h : k < ys.size
  · have h' : k + 1 < (Array.mk [x] ++ ys).size := by simp; omega
    simp only [h, h', ↓reduceIte]
    rw [getElem!_pos (Array.mk [x] ++ ys) (k + 1) h', getElem!_pos ys k h, Array.getElem_append_right (by simp)]
    simp
  · have h' : ¬ (k + 1 < (Array.mk [x] ++ ys).size) := by simp; omega
    simp only [h, h', ↓reduceIte]

theorem groupAt_one (x : ItemGroup) : Pure.groupAt (Array.mk [x]) 0 = x := by
  unfold Pure.groupAt; simp

theorem groupAt_three (x y z : ItemGroup) :
    Pure.groupAt (Array.mk [x, y, z]) 0 = x ∧ Pure.groupAt (Array.mk [x, y, z]) 1 = y ∧ Pure.groupAt (Array.mk [x, y, z]) 2 = z := by
  unfold Pure.groupAt; simp

/-- A read in the first array of five keeps its item when it is not the placeholder. -/
theorem prefix_keep (A B C D E : Array GroupItem) (p : Int) (hk : (Pure.itemAt A p).kind ≠ ItemKind.quick) :
    Pure.itemAt ((((A ++ B) ++ C) ++ D) ++ E) p = Pure.itemAt A p := by
  have h1 := itemAt_append_keep A B p hk
  have h2 := itemAt_append_keep (A ++ B) C p (by rw [h1]; exact hk)
  have h3 := itemAt_append_keep ((A ++ B) ++ C) D p (by rw [h2, h1]; exact hk)
  rw [itemAt_append_keep (((A ++ B) ++ C) ++ D) E p (by rw [h3, h2, h1]; exact hk), h3, h2, h1]

/-- The item pushed after the first array of five, when the rest are empty. -/
theorem pushed_item (A : Array GroupItem) (x : GroupItem) :
    Pure.itemAt ((((A ++ (Array.mk [x])) ++ (Array.mk [])) ++ (Array.mk [])) ++ (Array.mk [])) A.size = x := by
  have h : ((((A ++ (Array.mk [x])) ++ (Array.mk [])) ++ (Array.mk [])) ++ (Array.mk [])) = A ++ (Array.mk [x]) ++ (Array.mk []) := by simp
  rw [h]; exact itemAt_append_one A x (Array.mk [])

/-- A read in the second array of four, at its place there, when the item there is not the placeholder. -/
theorem region0_keep (S P0 P1 P2 : Array GroupItem) (q : Int) (h0 : 0 ≤ q) (hk : (Pure.itemAt P0 q).kind ≠ ItemKind.quick) :
    Pure.itemAt (((S ++ P0) ++ P1) ++ P2) (S.size + q) = Pure.itemAt P0 q := by
  have h := region_keep S P0 P1 q h0 hk
  rw [itemAt_append_keep ((S ++ P0) ++ P1) P2 _ (by rw [h]; exact hk), h]

theorem region0_entry (S P0 P1 P2 : Array GroupItem) (q : Int) (h0 : 0 ≤ q) (place : Int) (origin : Array Int) (k : Int)
    (he : Pure.holdsEntry (Pure.itemAt P0 q) place origin k = true) :
    Pure.itemAt (((S ++ P0) ++ P1) ++ P2) (S.size + q) = Pure.itemAt P0 q := by
  have h := region_entry S P0 P1 q h0 place origin k he
  rw [itemAt_append_entry ((S ++ P0) ++ P1) P2 _ place origin k (by rw [h]; exact he), h]

/-- foldKey's contract states its key; the proofs that read a fold item's key name it as foldKey's. -/
theorem foldKey_text (slug : String) (m : Int) : "fold:plan:" ++ slug ++ ":" ++ toString m = Pure.foldKey slug m := rfl

/-- isMoveKind's contract states which kinds it holds for; the proofs that count steps name it as isMoveKind's. -/
theorem isMoveKind_kinds (item : GroupItem) : (item.kind = ItemKind.move ∨ item.kind = ItemKind.fold) ↔ Pure.isMoveKind item = true := by
  simp [Pure.isMoveKind]

end GraphRules
