import «unpack-rules.def»
import «unpack-rules.spec»

set_option velvet.semantics.termination "total"

open UnpackRules

prove_correct isDotDotAt by
  velvet_vcgen [isDotDotAt] with finish

prove_correct lacksFrom by
  velvet_vcgen [lacksFrom] with finish

prove_correct isPlainPart by
  velvet_vcgen [isPlainPart] with finish

prove_correct keptFrom by
  velvet_vcgen [keptFrom] with finish

prove_correct entryPath by
  velvet_vcgen [entryPath] with (expose_names; try finish)
  -- A part starts empty, and lacks `/` and `\` still.
  all_goals try (first | exact lacks_empty _ | (intro _; exact lacks_empty _))
  -- A character that isn't `/` joins the part, which still lacks `/`, and `\` while the name has none so far.
  all_goals try (exact lacks_append _ _ _ _ h_loop invariant_3 if_cond_2)
  all_goals try (intro hok; exact lacks_append _ _ _ _ h_loop (invariant_4 hok) (by simpa using if_cond))
  -- A `/` ends the part, kept when it names something, and a plain name then.
  all_goals try (intro hok; exact push_plain _ _ (invariant_5 hok) (plain_of _ if_cond_3 invariant_3 (invariant_4 hok)))
  -- The parts kept so far, then those the rest of the name keeps, are the name's parts.
  all_goals try (rw [← invariant_6, kept_slash name part i h_loop if_cond_2]
                 simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond_3
                 rw [ite_eq_left ⟨if_cond_3.1.1, if_cond_3.1.2, if_cond_3.2⟩, Array.push_eq_append, Array.append_assoc])
  all_goals try (rw [← invariant_6, kept_slash name part i h_loop if_cond_2]
                 rw [ite_eq_right (by simpa using if_cond_3), Array.empty_append])
  all_goals try (rw [← invariant_6, kept_char name part i h_loop if_cond_2])
  -- At the end, the parts kept are the name's parts.
  all_goals try (intro _
                 have hend := invariant_6
                 rw [kept_end name part i (by omega)] at hend
                 simp only [Bool.and_eq_true, decide_eq_true_eq] at if_cond
                 rw [ite_eq_left ⟨if_cond.1.1, if_cond.1.2, if_cond.2⟩, ← Array.push_eq_append] at hend
                 rw [hend]
                 exact ⟨rfl, fun _ _ => rfl⟩)
  all_goals try (intro _
                 have hend := invariant_6
                 rw [kept_end name part i (by omega), ite_eq_right (by simpa using if_cond), Array.append_empty] at hend
                 rw [hend]
                 exact ⟨rfl, fun _ _ => rfl⟩)
  -- The last part is kept as each one before it was.
  all_goals try (intro _; exact push_plain _ _ (invariant_5 (by simpa using if_cond_1)) (plain_of _ if_cond invariant_3
    (invariant_4 (by simpa using if_cond_1))))
  -- Every character has been read: past the name's end no `..` part starts.
  all_goals
    have hi : i = name.length := by omega
    obtain ⟨lead, each⟩ := invariant_2.mp (by simpa using if_cond_1)
    simp only [true_iff]
    refine ⟨lead, fun k hk => (each k (by omega)).1, fun k => ?_⟩
    by_cases hk : k < name.length
    · exact (each k (by omega)).2
    · rw [dotDot_past_end name k (by omega)]
      simp

prove_correct zip64Sizes by
  velvet_vcgen [zip64Sizes] with finish

prove_correct directoryFits by
  velvet_vcgen [directoryFits] with finish [Pure.directoryFits]

prove_correct readsWhole by
  velvet_vcgen [readsWhole] with finish [Pure.readsWhole]

prove_correct linkFits by
  velvet_vcgen [linkFits] with finish [Pure.linkFits]

prove_correct spotPlainName by
  velvet_vcgen [spotPlainName] with (expose_names; try finish)
  all_goals
    have hok : a.ok = true := ensures_1.mpr (accepted _ (by decide) (by decide) (by decide))
    have hk : Pure.keptFrom "lib/krml.h" 0 "" = #["lib", "krml.h"] := by
      simp (disch := decide) only [kept_end, kept_slash, kept_char]
      decide
    obtain ⟨hsize, hparts⟩ := ensures_4 hok
  · exact hok
  · rw [hsize, hk]; rfl
  · rw [hparts 0 (by rw [hsize, hk]; decide), hk]; rfl
  · rw [hparts 1 (by rw [hsize, hk]; decide), hk]; rfl

prove_correct spotDroppedParts by
  velvet_vcgen [spotDroppedParts] with (expose_names; try finish)
  all_goals
    have hok : a.ok = true := ensures_1.mpr (accepted _ (by decide) (by decide) (by decide))
    have hk : Pure.keptFrom "./a//b/." 0 "" = #["a", "b"] := by
      simp (disch := decide) only [kept_end, kept_slash, kept_char]
      decide
    obtain ⟨hsize, hparts⟩ := ensures_4 hok
  · exact hok
  · rw [hsize, hk]; rfl
  · rw [hparts 0 (by rw [hsize, hk]; decide), hk]; rfl
  · rw [hparts 1 (by rw [hsize, hk]; decide), hk]; rfl

prove_correct spotDotsInNames by
  velvet_vcgen [spotDotsInNames] with (expose_names; try finish)
  all_goals
    have hok : a.ok = true := ensures_1.mpr (accepted _ (by decide) (by decide) (by decide))
    have hk : Pure.keptFrom "a..b/..c/..." 0 "" = #["a..b", "..c", "..."] := by
      simp (disch := decide) only [kept_end, kept_slash, kept_char]
      decide
    obtain ⟨hsize, hparts⟩ := ensures_4 hok
  · exact hok
  · rw [hsize, hk]; rfl
  · rw [hparts 0 (by rw [hsize, hk]; decide), hk]; rfl
  · rw [hparts 1 (by rw [hsize, hk]; decide), hk]; rfl
  · rw [hparts 2 (by rw [hsize, hk]; decide), hk]; rfl

prove_correct spotDotDotRefused by
  velvet_vcgen [spotDotDotRefused] with (expose_names; try finish)
  all_goals
    have hno : ¬ a.ok = true := fun hok => (ensures_1.mp hok).2.2 4 (by decide)
  · exact hno
  · exact ensures_3 hno

prove_correct spotTrailingDotDotRefused by
  velvet_vcgen [spotTrailingDotDotRefused] with (expose_names; try finish)
  exact fun hok => (ensures_1.mp hok).2.2 4 (by decide)

prove_correct spotAbsoluteRefused by
  velvet_vcgen [spotAbsoluteRefused] with (expose_names; try finish)
  exact fun hok => (ensures_1.mp hok).1 (by decide)

prove_correct spotBackslashRefused by
  velvet_vcgen [spotBackslashRefused] with (expose_names; try finish)
  exact fun hok => (ensures_1.mp hok).2.1 3 (by decide) (by decide)

prove_correct spotZip64SizeThenOffset by
  velvet_vcgen [spotZip64SizeThenOffset] with expose_names
  -- Each clause the example states, on its own: whether it is read, then the size, the compressed size and the offset.
  · exact ensures_1.mpr (by decide)
  · have h := ensures_2 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_3 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_4 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]

prove_correct spotZip64AllThree by
  velvet_vcgen [spotZip64AllThree] with expose_names
  -- Each clause the example states, on its own: whether it is read, then the size, the compressed size and the offset.
  · exact ensures_1.mpr (by decide)
  · have h := ensures_2 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_3 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_4 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]

prove_correct spotZip64Short by
  velvet_vcgen [spotZip64Short] with finish

prove_correct spotZip64None by
  velvet_vcgen [spotZip64None] with expose_names
  -- Each clause the example states, on its own: whether it is read, then the size, the compressed size and the offset.
  · exact ensures_1.mpr (by decide)
  · have h := ensures_2 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_3 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_4 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]

prove_correct spotDirectoryOneHeader by
  velvet_vcgen [spotDirectoryOneHeader] with finish [Pure.spotDirectoryOneHeader, Pure.directoryFits]

prove_correct spotDirectoryOverHeaders by
  velvet_vcgen [spotDirectoryOverHeaders] with finish [Pure.spotDirectoryOverHeaders, Pure.directoryFits]

prove_correct spotDirectoryOver64MiB by
  velvet_vcgen [spotDirectoryOver64MiB] with finish [Pure.spotDirectoryOver64MiB, Pure.directoryFits]

prove_correct spotBigEntryStreams by
  velvet_vcgen [spotBigEntryStreams] with finish [Pure.spotBigEntryStreams, Pure.readsWhole]

prove_correct spotLinkReadWhole by
  velvet_vcgen [spotLinkReadWhole] with finish [Pure.spotLinkReadWhole, Pure.readsWhole]

prove_correct spotLinkTooLong by
  velvet_vcgen [spotLinkTooLong] with finish [Pure.spotLinkTooLong, Pure.linkFits]

prove_correct spotLeadingDotDotRefused by
  velvet_vcgen [spotLeadingDotDotRefused] with (expose_names; try finish)
  exact fun hok => (ensures_1.mp hok).2.2 0 (by decide)

prove_correct spotZip64CompressedOnly by
  velvet_vcgen [spotZip64CompressedOnly] with expose_names
  -- Each clause the example states, on its own: whether it is read, then the size, the compressed size and the offset.
  · exact ensures_1.mpr (by decide)
  · have h := ensures_2 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_3 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]
  · have h := ensures_4 (ensures_1.mpr (by decide))
    simp (config := { decide := true }) at h
    rw [h]

prove_correct spotBigCompressedStreams by
  velvet_vcgen [spotBigCompressedStreams] with finish [Pure.spotBigCompressedStreams, Pure.readsWhole]

prove_correct spotSixteenMiBReadWhole by
  velvet_vcgen [spotSixteenMiBReadWhole] with finish [Pure.spotSixteenMiBReadWhole, Pure.readsWhole]

prove_correct spotLinkLongestFits by
  velvet_vcgen [spotLinkLongestFits] with finish [Pure.spotLinkLongestFits, Pure.linkFits]

prove_correct spotLinkStoredTooBig by
  velvet_vcgen [spotLinkStoredTooBig] with finish [Pure.spotLinkStoredTooBig, Pure.linkFits]
