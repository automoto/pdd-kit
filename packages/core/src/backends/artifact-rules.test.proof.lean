import «artifact-rules.test.def»

set_option velvet.semantics.termination "total"

/-! The SPOTs follow from the core's contracts alone: each helper below reads one of them at a given text. -/

/-- A pin, read through the contracts of isPinnedSha256 and isLowerHexDigit. -/
theorem pin_of (s : String) (hl : s.length = 64)
    (hd : ∀ k : Nat, k < 64 → (JSString.slice s ↑k (↑k + 1)).length = 1 ∧
      ("0" ≤ JSString.slice s ↑k (↑k + 1) ∧ JSString.slice s ↑k (↑k + 1) ≤ "9" ∨
        "a" ≤ JSString.slice s ↑k (↑k + 1) ∧ JSString.slice s ↑k (↑k + 1) ≤ "f")) :
    isPinnedSha256 s = true :=
  (isPinnedSha256_spec s).mpr ⟨hl, fun k hk => (isLowerHexDigit_spec _).mpr (hd k hk)⟩

/-- The pin the SPOTs use. -/
theorem pin_example : isPinnedSha256 "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" = true :=
  pin_of _ (by decide) (by decide)

/-- A path the folder rule takes, read through the contracts of isInsidePath, isAsciiLetter and breaksAt. -/
theorem inside_of (p : String) (n : Nat) (hn : p.length = n) (hp : 0 < n)
    (hd : ¬(((JSString.slice p 0 1).length = 1 ∧
      ("A" ≤ JSString.slice p 0 1 ∧ JSString.slice p 0 1 ≤ "Z" ∨ "a" ≤ JSString.slice p 0 1 ∧ JSString.slice p 0 1 ≤ "z")) ∧
        JSString.slice p 1 2 = ":"))
    (hb : ∀ k < n, ¬(JSString.slice p (↑k) (↑k + 1) = "\\" ∨
      JSString.slice p (↑k) (↑k + 1) = "/" ∧ ((↑k : Int) = 0 ∨ ↑k + 1 = (↑p.length : Int) ∨ JSString.slice p (↑k + 1) (↑k + 2) = "/") ∨
        JSString.slice p (↑k) (↑k + 2) = ".." ∧ ((↑k : Int) = 0 ∨ JSString.slice p (↑k - 1) ↑k = "/") ∧
          (↑k + 2 = (↑p.length : Int) ∨ JSString.slice p (↑k + 2) (↑k + 3) = "/"))) :
    isInsidePath p = true := by
  refine (isInsidePath_spec p).mpr ⟨by omega, ?_, fun k hk => ?_⟩
  · rw [isAsciiLetter_spec]; exact hd
  · rw [breaksAt_spec p k (by omega)]; exact hb k (by omega)

/-- A path the folder rule refuses at place `k`, read through the contracts of isInsidePath and breaksAt. -/
theorem outside_at (p : String) (k : Nat) (hk : k < p.length)
    (hb : JSString.slice p (↑k) (↑k + 1) = "\\" ∨
      JSString.slice p (↑k) (↑k + 1) = "/" ∧ ((↑k : Int) = 0 ∨ ↑k + 1 = (↑p.length : Int) ∨ JSString.slice p (↑k + 1) (↑k + 2) = "/") ∨
        JSString.slice p (↑k) (↑k + 2) = ".." ∧ ((↑k : Int) = 0 ∨ JSString.slice p (↑k - 1) ↑k = "/") ∧
          (↑k + 2 = (↑p.length : Int) ∨ JSString.slice p (↑k + 2) (↑k + 3) = "/")) :
    isInsidePath p = false := by
  rw [Bool.eq_false_iff]
  intro h
  exact ((isInsidePath_spec p).mp h).2.2 k hk ((breaksAt_spec p k (by omega)).mpr hb)

prove_correct spotHexDigit by
  velvet_vcgen [spotHexDigit]
  unfold Pure.spotHexDigit
  exact (isLowerHexDigit_spec _).mpr (by decide)

prove_correct spotCapitalNotHexDigit by
  velvet_vcgen [spotCapitalNotHexDigit]
  unfold Pure.spotCapitalNotHexDigit
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isLowerHexDigit_spec _).mp h) (by decide)

prove_correct spotPinShape by
  velvet_vcgen [spotPinShape]
  unfold Pure.spotPinShape
  exact pin_example

prove_correct spotPinCapital by
  velvet_vcgen [spotPinCapital]
  unfold Pure.spotPinCapital
  rw [Bool.eq_false_iff]
  intro h
  have := ((isPinnedSha256_spec _).mp h).2 63 (by decide)
  exact absurd ((isLowerHexDigit_spec _).mp this) (by decide)

prove_correct spotPinShort by
  velvet_vcgen [spotPinShort]
  unfold Pure.spotPinShort
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isPinnedSha256_spec _).mp h).1 (by decide)

prove_correct spotHttpsUrl by
  velvet_vcgen [spotHttpsUrl]
  unfold Pure.spotHttpsUrl
  exact (isArchiveUrl_spec _).mpr (Or.inl (by decide))

prove_correct spotFileUrl by
  velvet_vcgen [spotFileUrl]
  unfold Pure.spotFileUrl
  exact (isArchiveUrl_spec _).mpr (Or.inr (by decide))

prove_correct spotHttpUrl by
  velvet_vcgen [spotHttpUrl]
  unfold Pure.spotHttpUrl
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isArchiveUrl_spec _).mp h) (by decide)

prove_correct spotCapitalScheme by
  velvet_vcgen [spotCapitalScheme]
  unfold Pure.spotCapitalScheme
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isArchiveUrl_spec _).mp h) (by decide)

prove_correct spotDriveLetter by
  velvet_vcgen [spotDriveLetter]
  unfold Pure.spotDriveLetter
  exact (isAsciiLetter_spec _).mpr (by decide)

prove_correct spotDigitNotLetter by
  velvet_vcgen [spotDigitNotLetter]
  unfold Pure.spotDigitNotLetter
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isAsciiLetter_spec _).mp h) (by decide)

prove_correct spotDotDotBreaks by
  velvet_vcgen [spotDotDotBreaks]
  unfold Pure.spotDotDotBreaks
  exact (breaksAt_spec _ _ (by decide)).mpr (by decide)

prove_correct spotDotDotNameKept by
  velvet_vcgen [spotDotDotNameKept]
  unfold Pure.spotDotDotNameKept
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((breaksAt_spec _ _ (by decide)).mp h) (by decide)

prove_correct spotInsideTwoDeep by
  velvet_vcgen [spotInsideTwoDeep]
  unfold Pure.spotInsideTwoDeep
  exact inside_of _ 10 (by decide) (by decide) (by decide) (by decide)

prove_correct spotInsideDot by
  velvet_vcgen [spotInsideDot]
  unfold Pure.spotInsideDot
  exact inside_of _ 1 (by decide) (by decide) (by decide) (by decide)

prove_correct spotInsideDotDotName by
  velvet_vcgen [spotInsideDotDotName]
  unfold Pure.spotInsideDotDotName
  exact inside_of _ 7 (by decide) (by decide) (by decide) (by decide)

prove_correct spotParentFirst by
  velvet_vcgen [spotParentFirst]
  unfold Pure.spotParentFirst
  exact outside_at _ 0 (by decide) (by decide)

prove_correct spotParentLater by
  velvet_vcgen [spotParentLater]
  unfold Pure.spotParentLater
  exact outside_at _ 4 (by decide) (by decide)

prove_correct spotRooted by
  velvet_vcgen [spotRooted]
  unfold Pure.spotRooted
  exact outside_at _ 0 (by decide) (by decide)

prove_correct spotDrive by
  velvet_vcgen [spotDrive]
  unfold Pure.spotDrive
  rw [Bool.eq_false_iff]
  intro h
  exact ((isInsidePath_spec _).mp h).2.1 ⟨(isAsciiLetter_spec _).mpr (by decide), by decide⟩

prove_correct spotBackslash by
  velvet_vcgen [spotBackslash]
  unfold Pure.spotBackslash
  exact outside_at _ 3 (by decide) (by decide)

prove_correct spotEmptyPart by
  velvet_vcgen [spotEmptyPart]
  unfold Pure.spotEmptyPart
  exact outside_at _ 3 (by decide) (by decide)

prove_correct spotEmptyPath by
  velvet_vcgen [spotEmptyPath]
  unfold Pure.spotEmptyPath
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isInsidePath_spec _).mp h).1 (by decide)

prove_correct spotArgumentsTaken by
  velvet_vcgen [spotArgumentsTaken]
  unfold Pure.spotArgumentsTaken
  have hs := (isPinnedSha256_spec _).mp pin_example
  have hi := (isInsidePath_spec _).mp (inside_of ".verus" 6 (by decide) (by decide) (by decide) (by decide))
  exact (takesArguments_spec _ _ _ _).mpr
    ⟨(isArchiveUrl_spec _).mpr (Or.inl (by decide)), hs.1, hs.2, hi.1, hi.2.1, hi.2.2, by decide⟩

prove_correct spotNoFolder by
  velvet_vcgen [spotNoFolder]
  unfold Pure.spotNoFolder
  rw [Bool.eq_false_iff]
  intro h
  exact ((takesArguments_spec _ _ _ _).mp h).2.2.2.2.2.2 rfl

prove_correct spotPinnedUnpacked by
  velvet_vcgen [spotPinnedUnpacked]
  unfold Pure.spotPinnedUnpacked
  have hs := (isPinnedSha256_spec _).mp pin_example
  exact (unpacks_spec _ _).mpr ⟨hs.1, hs.2, rfl⟩

prove_correct spotOtherNotUnpacked by
  velvet_vcgen [spotOtherNotUnpacked]
  unfold Pure.spotOtherNotUnpacked
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((unpacks_spec _ _).mp h).2.2 (by decide)

prove_correct spotEmptyPinNotUnpacked by
  velvet_vcgen [spotEmptyPinNotUnpacked]
  unfold Pure.spotEmptyPinNotUnpacked
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((unpacks_spec _ _).mp h).1 (by decide)

prove_correct spotLinkStops by
  velvet_vcgen [spotLinkStops]
  unfold Pure.spotLinkStops
  exact (wayStep_spec true true false true).1.mpr ⟨rfl, rfl⟩

prove_correct spotFileStops by
  velvet_vcgen [spotFileStops]
  unfold Pure.spotFileStops
  exact (wayStep_spec true false false false).2.1.mpr ⟨rfl, by decide, by decide⟩

prove_correct spotMissingMade by
  velvet_vcgen [spotMissingMade]
  unfold Pure.spotMissingMade
  exact (wayStep_spec false false false true).2.2.1.mpr ⟨by decide, rfl⟩

prove_correct spotMissingPassed by
  velvet_vcgen [spotMissingPassed]
  unfold Pure.spotMissingPassed
  exact (wayStep_spec false false false false).2.2.2.mpr (Or.inr ⟨by decide, by decide⟩)

prove_correct spotFolderPassed by
  velvet_vcgen [spotFolderPassed]
  unfold Pure.spotFolderPassed
  exact (wayStep_spec true false true true).2.2.2.mpr (Or.inl ⟨rfl, by decide, rfl⟩)

prove_correct spotMoveToFree by
  velvet_vcgen [spotMoveToFree]
  unfold Pure.spotMoveToFree
  exact (moveStep_spec false false true).1.mpr (by decide)

prove_correct spotMergeFolders by
  velvet_vcgen [spotMergeFolders]
  unfold Pure.spotMergeFolders
  exact (moveStep_spec true true true).2.1.mpr ⟨rfl, rfl, rfl⟩

prove_correct spotFileThereClashes by
  velvet_vcgen [spotFileThereClashes]
  unfold Pure.spotFileThereClashes
  exact (moveStep_spec true false true).2.2.mpr ⟨rfl, by decide⟩

prove_correct spotFileOverFolderClashes by
  velvet_vcgen [spotFileOverFolderClashes]
  unfold Pure.spotFileOverFolderClashes
  exact (moveStep_spec true true false).2.2.mpr ⟨rfl, by decide⟩

prove_correct spotPinLong by
  velvet_vcgen [spotPinLong]
  unfold Pure.spotPinLong
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isPinnedSha256_spec _).mp h).1 (by decide)

prove_correct spotLowerDriveLetter by
  velvet_vcgen [spotLowerDriveLetter]
  unfold Pure.spotLowerDriveLetter
  exact (isAsciiLetter_spec _).mpr (by decide)

prove_correct spotTrailingSlashBreaks by
  velvet_vcgen [spotTrailingSlashBreaks]
  unfold Pure.spotTrailingSlashBreaks
  exact (breaksAt_spec _ _ (by decide)).mpr (by decide)

prove_correct spotParentMiddle by
  velvet_vcgen [spotParentMiddle]
  unfold Pure.spotParentMiddle
  exact outside_at _ 2 (by decide) (by decide)

prove_correct spotLowerDrive by
  velvet_vcgen [spotLowerDrive]
  unfold Pure.spotLowerDrive
  rw [Bool.eq_false_iff]
  intro h
  exact ((isInsidePath_spec _).mp h).2.1 ⟨(isAsciiLetter_spec _).mpr (by decide), by decide⟩

prove_correct spotTrailingSlash by
  velvet_vcgen [spotTrailingSlash]
  unfold Pure.spotTrailingSlash
  exact outside_at _ 3 (by decide) (by decide)

prove_correct spotHttpArgument by
  velvet_vcgen [spotHttpArgument]
  unfold Pure.spotHttpArgument
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isArchiveUrl_spec _).mp ((takesArguments_spec _ _ _ _).mp h).1) (by decide)

prove_correct spotCapitalPinArgument by
  velvet_vcgen [spotCapitalPinArgument]
  unfold Pure.spotCapitalPinArgument
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isLowerHexDigit_spec _).mp (((takesArguments_spec _ _ _ _).mp h).2.2.1 10 (by decide))) (by decide)

prove_correct spotCapitalPinNotUnpacked by
  velvet_vcgen [spotCapitalPinNotUnpacked]
  unfold Pure.spotCapitalPinNotUnpacked
  rw [Bool.eq_false_iff]
  intro h
  exact absurd ((isLowerHexDigit_spec _).mp (((unpacks_spec _ _).mp h).2.1 10 (by decide))) (by decide)
