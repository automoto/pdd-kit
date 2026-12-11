import «secret-rules.def»
import «secret-rules.spec»

set_option velvet.semantics.termination "total"

open SecretRules

prove_correct occurrenceReach by
  velvet_vcgen [occurrenceReach] with (expose_names; try finish)

prove_correct coveredBy by
  velvet_vcgen [coveredBy] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct maskedUnits by
  velvet_vcgen [maskedUnits] with (expose_names; try finish)
  all_goals (try simp only [natCastInt] at *)
  -- A unit that isn't covered: it is pushed, and `at` takes the new size.
  · intro p hp
    rcases Nat.lt_or_ge p (i + 1) with hlt | hge
    · rw [push_getElem!_lt «at» _ p (by omega)]
      have := invariant_6 p (by omega)
      simp only [Array.size_push]
      constructor <;> (push_cast; omega)
    · rw [show p = «at».size by omega, push_getElem!_eq]
      simp only [Array.size_push]
      constructor <;> (push_cast; omega)
  · intro p hp hc
    rcases Nat.lt_or_ge p i with hlt | hge
    · rw [push_getElem!_lt «at» _ (p + 1) (by omega), push_getElem!_lt «at» _ p (by omega)]
      obtain ⟨h1, h0, hb, h2⟩ := invariant_9 p hlt hc
      refine ⟨h1, h0, ?_, ?_⟩
      · simp only [Array.size_push]; push_cast; omega
      · rw [push_getElem!_lt units _ («at»[p]!).toNat (by omega)]; exact h2
    · have hpi : p = i := by omega
      subst hpi
      rw [show p + 1 = «at».size by omega, push_getElem!_eq, push_getElem!_lt «at» _ p (by omega), invariant_5]
      simp only [Array.size_push]
      refine ⟨(by push_cast; omega), (by omega), (by push_cast; omega), ?_⟩
      rw [show (↑units.size : Int).toNat = units.size by omega, push_getElem!_eq]
  -- The first unit of a covered run: the run's -1 is pushed.
  · intro p hp
    rcases Nat.lt_or_ge p (i + 1) with hlt | hge
    · rw [push_getElem!_lt «at» _ p (by omega)]
      have := invariant_6 p (by omega)
      simp only [Array.size_push]
      constructor <;> (push_cast; omega)
    · rw [show p = «at».size by omega, push_getElem!_eq]
      simp only [Array.size_push]
      constructor <;> (push_cast; omega)
  · intro p hp hc
    rcases Nat.lt_or_ge p i with hlt | hge
    · rw [push_getElem!_lt «at» _ (p + 1) (by omega), push_getElem!_lt «at» _ p (by omega)]
      obtain ⟨h1, h0, hb, h2⟩ := invariant_9 p hlt hc
      refine ⟨h1, h0, ?_, ?_⟩
      · simp only [Array.size_push]; push_cast; omega
      · rw [push_getElem!_lt units _ («at»[p]!).toNat (by omega)]; exact h2
    · have hpi : p = i := by omega
      subst hpi
      simp_all
  -- A later unit of a covered run: nothing is pushed.
  · intro p hp
    rcases Nat.lt_or_ge p (i + 1) with hlt | hge
    · rw [push_getElem!_lt «at» _ p (by omega)]
      exact invariant_6 p (by omega)
    · rw [show p = «at».size by omega, push_getElem!_eq]
      constructor <;> omega
  · intro p hp hc
    rcases Nat.lt_or_ge p i with hlt | hge
    · rw [push_getElem!_lt «at» _ (p + 1) (by omega), push_getElem!_lt «at» _ p (by omega)]
      exact invariant_9 p hlt hc
    · have hpi : p = i := by omega
      subst hpi; simp_all

prove_correct hasControlUnit by
  velvet_vcgen [hasControlUnit] with (expose_names; try finish)

prove_correct headerRefusal by
  velvet_vcgen [headerRefusal]
  all_goals (expose_names; unfold Pure.headerRefusal; cases hasOrigin <;> cases isUrl <;> cases loopback <;> cases proxied <;> cases control <;> by_cases h0 : origin = bound <;> by_cases h1 : protocol = "https:" <;> by_cases h2 : protocol = "http:" <;> simp_all)

prove_correct bindRefusal by
  velvet_vcgen [bindRefusal]
  all_goals (expose_names; unfold Pure.bindRefusal; cases hasOrigin <;> cases alone <;> cases isUrl <;> cases bare <;> cases loopback <;> by_cases h1 : protocol = "https:" <;> by_cases h2 : protocol = "http:" <;> simp_all)
