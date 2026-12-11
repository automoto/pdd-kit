import «plan-test-rules.test.types»
import LemmaScript.JSString

/-! What the SPOTs need from the rules' contracts, as the test module imports them: each rule's answer as a decidable
proposition, so a SPOT's concrete input is decided. -/

namespace PlanTestRulesSpots

theorem isLastPart_eq (full name : String) :
    isLastPart full name = decide (JSString.indexOf name "." < 0 ∧ (full = name ∨ full.length > name.length ∧
      JSString.slice full (↑full.length - (↑name.length + 1)) ↑full.length = "." ++ name)) := by
  rw [Bool.eq_iff_iff, isLastPart_spec]; simp

theorem startsWithOne_eq (t : String) (m : Array String) :
    startsWithOne t m = decide (∃ i < m.size, JSString.slice t 0 ↑m[i]!.length = m[i]!) := by
  rw [Bool.eq_iff_iff, startsWithOne_spec]; simp

theorem endsWithOne_eq (t : String) (m : Array String) :
    endsWithOne t m = decide (∃ i < m.size, m[i]!.length ≤ t.length ∧
      JSString.slice t (↑t.length - ↑m[i]!.length) ↑t.length = m[i]!) := by
  rw [Bool.eq_iff_iff, endsWithOne_spec]; simp

theorem holdsOne_eq (t : String) (m : Array String) :
    holdsOne t m = decide (∃ i < m.size, JSString.indexOf t m[i]! ≥ 0) := by
  rw [Bool.eq_iff_iff, holdsOne_spec]; simp

theorem declaresName_eq (names : Array String) (name : String) :
    declaresName names name = decide (∃ i < names.size, names[i]! = name ∨ isLastPart names[i]! name = true) := by
  rw [Bool.eq_iff_iff, declaresName_spec]; simp

theorem isUnknownTest_eq (tags : Array String) (ran : Array String) (names : Array String) (declared : Array (Array String)) :
    isUnknownTest tags ran names declared = decide (names.size = 1 ∧ (∃ i : Nat, i < tags.size ∧ ran.contains tags[i]!) ∧ (∀ g : Nat, g < declared.size → ¬(∃ i : Nat, i < (declared[g]!).size ∧ (declared[g]![i]! = names[0]! ∨ isLastPart declared[g]![i]! names[0]!)))) := by
  rw [Bool.eq_iff_iff, decide_eq_true_eq]; exact isUnknownTest_spec tags ran names declared

theorem isTestsFile_eq (linked : Bool) (names : Array String) (scenarioTests : Array String) (linkedNames : Array String) :
    isTestsFile linked names scenarioTests linkedNames = decide (linked ∨ (∃ j : Nat, j < scenarioTests.size ∧ (∃ i : Nat, i < names.size ∧ (names[i]! = scenarioTests[j]! ∨ isLastPart names[i]! scenarioTests[j]!)) ∧ ¬(∃ i : Nat, i < linkedNames.size ∧ (linkedNames[i]! = scenarioTests[j]! ∨ isLastPart linkedNames[i]! scenarioTests[j]!)))) := by
  rw [Bool.eq_iff_iff, decide_eq_true_eq]; exact isTestsFile_spec linked names scenarioTests linkedNames

theorem isMissingTest_eq (test : Bool) (name last : String) (s : Array String) (h : isLastPart name last = true) :
    isMissingTest test name last s = decide (test = true ∧ ¬s.contains name = true ∧ ¬s.contains last = true) := by
  rw [Bool.eq_iff_iff, decide_eq_true_eq]; exact isMissingTest_spec test name last s h

theorem canState_eq (model promise note : Bool) :
    canState model promise note = decide ((model = true ∨ promise = true) ∧ ¬note = true) := by
  rw [Bool.eq_iff_iff, canState_spec]; simp

end PlanTestRulesSpots
