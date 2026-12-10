import «annotation-rules.types»
import LemmaScript.JSString

/-! Facts the proof of the annotation keyword rules needs: how an array grown by one item answers `contains` and
indexing. -/

namespace AnnotationRules

theorem append_getElem!_left (a : Array String) (w : String) (j : Nat) (h : j < a.size) :
    (a ++ #[w])[j]! = a[j]! := by
  rw [getElem!_pos (a ++ #[w]) j (by simp; omega), getElem!_pos a j h, Array.getElem_append_left h]

theorem append_getElem!_last (a : Array String) (w : String) : (a ++ #[w])[a.size]! = w := by
  rw [getElem!_pos (a ++ #[w]) a.size (by simp)]
  simp

theorem contains_append (a : Array String) (w x : String) :
    (a ++ #[w]).contains x = true ↔ a.contains x = true ∨ x = w := by
  simp only [Array.contains_iff_mem, Array.mem_append, Array.mem_singleton]

theorem exists_of_contains (a : Array String) (x : String) (h : a.contains x = true) : ∃ m, m < a.size ∧ a[m]! = x := by
  rw [Array.contains_iff_mem, Array.mem_iff_getElem] at h
  obtain ⟨m, hm, he⟩ := h
  exact ⟨m, hm, by rw [getElem!_pos a m hm]; exact he⟩

end AnnotationRules
