import «pack-zip-rules.def»
import «pack-zip-rules.spec»

set_option velvet.semantics.termination "total"

open PackZipRules

prove_correct knownPlatform by
  velvet_vcgen [knownPlatform] with finish [Pure.knownPlatform]

prove_correct linksKept by
  velvet_vcgen [linksKept] with finish [Pure.linksKept]

prove_correct entryKind by
  velvet_vcgen [entryKind] with finish [Pure.entryKind]

prove_correct lacksFrom by
  velvet_vcgen [lacksFrom] with finish

prove_correct nameKept by
  velvet_vcgen [nameKept]
  all_goals (simp only [Pure.nameKept, lacks_iff]; try grind)

prove_correct entryMode by
  velvet_vcgen [entryMode] with finish [Pure.entryMode]

prove_correct externalAttributes by
  velvet_vcgen [externalAttributes] with finish [Pure.externalAttributes]

prove_correct bytesBefore by
  velvet_vcgen [bytesBefore] with finish

prove_correct entryBefore by
  velvet_vcgen [entryBefore] with finish [Pure.entryBefore]

prove_correct nameFlags by
  velvet_vcgen [nameFlags] with finish

prove_correct isAsciiLetter by
  velvet_vcgen [isAsciiLetter] with finish

prove_correct staysInside by
  velvet_vcgen [staysInside] with finish

prove_correct relativeTarget by
  velvet_vcgen [relativeTarget]
  all_goals (simp only [relative_target_iff]; try grind)

prove_correct linkKept by
  velvet_vcgen [linkKept]
  all_goals (simp only [link_kept_iff]; try grind)

prove_correct keepsCompressed by
  velvet_vcgen [keepsCompressed] with finish [Pure.keepsCompressed]

prove_correct entryZip64 by
  velvet_vcgen [entryZip64] with finish [Pure.entryZip64]

prove_correct directoryRecord by
  velvet_vcgen [directoryRecord] with finish [Pure.directoryRecord]

prove_correct readBack by
  velvet_vcgen [readBack] with (expose_names; try finish)
  all_goals (have := read_back size compressed offset; grind)

prove_correct zip64End by
  velvet_vcgen [zip64End] with finish [Pure.zip64End]

prove_correct versionNeeded by
  velvet_vcgen [versionNeeded] with finish [Pure.versionNeeded]


prove_correct spotFileBeforeLink by
  velvet_vcgen [spotFileBeforeLink] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotFileBeforeLink, Pure.entryBefore, before_end]; decide)

prove_correct spotPrefixFirst by
  velvet_vcgen [spotPrefixFirst] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotPrefixFirst, Pure.entryBefore, before_short]; decide)

prove_correct spotUtf8Order by
  velvet_vcgen [spotUtf8Order] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotUtf8Order, Pure.entryBefore, before_differ]; decide)

prove_correct spotSameNameNotBefore by
  velvet_vcgen [spotSameNameNotBefore] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotSameNameNotBefore, Pure.entryBefore, before_end]; decide)

prove_correct spotLinkInside by
  velvet_vcgen [spotLinkInside] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkInside, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_down, stays_char]; decide)

prove_correct spotLinkUpAndIn by
  velvet_vcgen [spotLinkUpAndIn] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkUpAndIn, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_up, stays_down, stays_char]; decide)

prove_correct spotLinkToRoot by
  velvet_vcgen [spotLinkToRoot] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkToRoot, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_char]; decide)

prove_correct spotLinkLeavesRoot by
  velvet_vcgen [spotLinkLeavesRoot] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkLeavesRoot, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_up, stays_char]; decide)

prove_correct spotLinkLeavesAndReturns by
  velvet_vcgen [spotLinkLeavesAndReturns] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkLeavesAndReturns, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_up, stays_down, stays_char]; decide)

prove_correct spotLinkDotsName by
  velvet_vcgen [spotLinkDotsName] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkDotsName, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_char]; decide)

prove_correct spotLinkDotParts by
  velvet_vcgen [spotLinkDotParts] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotLinkDotParts, Pure.linkKept, Pure.isAsciiLetter, lacks_end, lacks_next, stays_end, stays_skip, stays_down, stays_char]; decide)

prove_correct spotAbsoluteTargetNotRelative by
  velvet_vcgen [spotAbsoluteTargetNotRelative] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotAbsoluteTargetNotRelative, Pure.relativeTarget, Pure.isAsciiLetter, lacks_end, lacks_next]; decide)

prove_correct spotBackslashTargetNotRelative by
  velvet_vcgen [spotBackslashTargetNotRelative] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotBackslashTargetNotRelative, Pure.relativeTarget, Pure.isAsciiLetter, lacks_hit, lacks_next]; decide)

prove_correct spotClimbingTargetRelative by
  velvet_vcgen [spotClimbingTargetRelative] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotClimbingTargetRelative, Pure.relativeTarget, Pure.isAsciiLetter, lacks_end, lacks_next]; decide)

prove_correct spotDriveTargetNotRelative by
  velvet_vcgen [spotDriveTargetNotRelative] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotDriveTargetNotRelative, Pure.relativeTarget, Pure.isAsciiLetter, lacks_end, lacks_next]; decide)

prove_correct spotEmptyTargetNotRelative by
  velvet_vcgen [spotEmptyTargetNotRelative] with (expose_names; try finish)
  all_goals (simp (disch := decide) only [Pure.spotEmptyTargetNotRelative, Pure.relativeTarget, Pure.isAsciiLetter, lacks_end]; decide)
