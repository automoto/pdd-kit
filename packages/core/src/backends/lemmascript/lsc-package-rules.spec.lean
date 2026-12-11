import «lsc-package-rules.types»

/-! What the proof of the package verdict needs: its chain gives 0 exactly when every fact holds. -/

namespace LscPackageRules

theorem lscRefusal_zero (h p b m nt : Bool) (n : String) (vt : Bool) (v pv : String) (c : Int)
    (e eb ef mo mb : Bool) (l : Int) (s ps : String) :
    Pure.lscRefusal h p b m nt n vt v pv c e eb ef mo mb l s ps = 0 ↔
      (h = true ∧ p = true ∧ b = true ∧ m = true ∧ nt = true ∧ n = "lemmascript" ∧ vt = true ∧ v = pv ∧ ¬c = 0 ∧
        e = true ∧ eb = true ∧ ef = true ∧ mo = true ∧ mb = true ∧ l = 0 ∧ s = ps) := by
  constructor
  · -- A chain that returns 0 passed every test before its last line: each fact in turn, the ones before it holding.
    intro hz
    have h1 : h = true := by
      by_contra hh; simp only [Pure.lscRefusal, hh] at hz; simp at hz
    have h2 : p = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, hh] at hz; simp at hz
    have h3 : b = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, hh] at hz; simp at hz
    have h4 : m = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, hh] at hz; simp at hz
    have h5 : nt = true ∧ n = "lemmascript" := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, hh] at hz; simp at hz
    have h6 : vt = true ∧ v = pv := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, hh] at hz; simp at hz
    have h7 : ¬c = 0 := by
      intro hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, hh] at hz; simp at hz
    have h8 : e = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, hh] at hz; simp at hz
    have h9 : eb = true ∧ ef = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, hh] at hz; simp at hz
    have h10 : mo = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, h9, hh] at hz; simp at hz
    have h11 : mb = true := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, hh] at hz; simp at hz
    have h12 : ¬l = 1 := by
      intro hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, hh] at hz; simp at hz
    have h13 : l = 0 := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12] at hz; simp [hh] at hz
    have h14 : s = ps := by
      by_contra hh; simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h13] at hz; simp [hh] at hz
    exact ⟨h1, h2, h3, h4, h5.1, h5.2, h6.1, h6.2, h7, h8, h9.1, h9.2, h10, h11, h13, h14⟩
  · rintro ⟨h1, h2, h3, h4, h5, h6, h7, h8, h9, h10, h11, h12, h13, h14, h15, h16⟩
    subst h6 h8 h15 h16
    simp only [Pure.lscRefusal, h1, h2, h3, h4, h5, h7, h9, h10, h11, h12, h13, h14]
    simp

end LscPackageRules
