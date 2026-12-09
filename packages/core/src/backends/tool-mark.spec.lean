/-
  Facts about strings that the proofs of tool-mark.ts use: JSString.slice read as a list, and what slicing a mark's
  line at its head's length, and three short of its end, gives back.
-/
import «tool-mark.types»
import LemmaScript.JSString

namespace ToolMark

theorem slice_toList (s : String) (a b : Int) :
    (JSString.slice s a b).toList = (s.toList.drop a.toNat).take (b.toNat - a.toNat) := by
  simp [JSString.slice, String.toList_ofList]

theorem close_toList : "\"}\n".toList = ['"', '}', '\n'] := by decide

theorem close_length : "\"}\n".length = 3 := by decide

/-- The mark's line is its head, then the id, then the closing `"}` and newline. -/
theorem markLine_eq (tool version id : String) :
    Pure.markLine tool version id =
      ("{\"tool\":\"" ++ tool ++ "\",\"version\":\"" ++ version ++ "\",\"id\":\"") ++ id ++ "\"}\n" := rfl

/-- The first `h.length` characters of `h ++ x` are `h`. -/
theorem slice_prefix (h x : String) : JSString.slice (h ++ x) 0 ↑h.length = h := by
  apply String.ext
  rw [slice_toList, String.toList_append]
  simp [← String.length_toList]

/-- The last three characters of `p` and the closing `"}` and newline are the closing `"}` and newline. -/
theorem slice_close (p : String) :
    JSString.slice (p ++ "\"}\n") (↑(p ++ "\"}\n").length - 3) ↑(p ++ "\"}\n").length = "\"}\n" := by
  apply String.ext
  rw [slice_toList]
  have h1 : ((↑(p ++ "\"}\n").length - 3 : Int).toNat) = p.length := by
    simp only [String.length_append, close_length]; omega
  have h2 : ((↑(p ++ "\"}\n").length : Int).toNat - p.length) = 3 := by
    simp only [String.length_append, close_length]; omega
  rw [h1, h2, String.toList_append, ← String.length_toList, List.drop_left, close_toList]
  rfl

/-- Between a head `h` and the closing `"}` and newline lies exactly what was put there. -/
theorem slice_between (h m : String) :
    JSString.slice (h ++ m ++ "\"}\n") ↑h.length (↑(h ++ m ++ "\"}\n").length - 3) = m := by
  apply String.ext
  rw [slice_toList]
  have h1 : ((↑(h ++ m ++ "\"}\n").length - 3 : Int).toNat - (↑h.length : Int).toNat) = m.length := by
    simp only [String.length_append, close_length]; omega
  have h2 : (↑h.length : Int).toNat = h.toList.length := by simp [String.length_toList]
  rw [h1, h2, String.toList_append, String.toList_append, List.append_assoc, List.drop_left,
    ← String.length_toList, List.take_left]

/-- A text that starts with `h` and ends with the closing `"}` and newline is `h`, its middle, and that close. -/
theorem split_mark (text h : String) (hlen : h.length + 3 ≤ text.length)
    (hp : JSString.slice text 0 ↑h.length = h)
    (hs : JSString.slice text (↑text.length - 3) ↑text.length = "\"}\n") :
    text = h ++ JSString.slice text ↑h.length (↑text.length - 3) ++ "\"}\n" := by
  apply String.ext
  have hp' := congrArg String.toList hp
  have hs' := congrArg String.toList hs
  rw [slice_toList] at hp' hs'
  rw [String.toList_append, String.toList_append, slice_toList]
  have a1 : ((0 : Int).toNat) = 0 := rfl
  have a2 : ((↑h.length : Int).toNat) = h.length := by simp
  have a3 : ((↑text.length - 3 : Int).toNat) = text.length - 3 := by omega
  have a4 : ((↑text.length : Int).toNat) = text.length := by simp
  rw [a1, a2, Nat.sub_zero, List.drop_zero] at hp'
  rw [a3, a4] at hs'
  rw [a2, a3]
  rw [← hp', ← hs']
  have l : text.toList.length = text.length := String.length_toList
  have e : text.length - 3 = h.length + (text.length - 3 - h.length) := by omega
  have t3 : List.take (text.length - (text.length - 3)) (List.drop (text.length - 3) text.toList) =
      List.drop (text.length - 3) text.toList := List.take_of_length_le (by simp [l])
  have t12 : List.take h.length text.toList ++ List.take (text.length - 3 - h.length) (List.drop h.length text.toList) =
      List.take (text.length - 3) text.toList := by
    rw [← List.take_add, ← e]
  rw [t3, t12, List.take_append_drop]

end ToolMark
