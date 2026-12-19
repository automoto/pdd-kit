import «watch-rules.test.def»

set_option velvet.semantics.termination "total"

prove_correct spotBothTerminals by
  velvet_vcgen [spotBothTerminals] with finish [Pure.spotBothTerminals]

prove_correct spotPipedOutput by
  velvet_vcgen [spotPipedOutput] with finish [Pure.spotPipedOutput]

prove_correct spotEmptyPanel by
  velvet_vcgen [spotEmptyPanel] with finish [Pure.spotEmptyPanel]

prove_correct spotExactFit by
  velvet_vcgen [spotExactFit] with finish [Pure.spotExactFit]

prove_correct spotTinyScreen by
  velvet_vcgen [spotTinyScreen] with finish [Pure.spotTinyScreen]

prove_correct spotNoPointer by
  velvet_vcgen [spotNoPointer] with finish [Pure.spotNoPointer]

prove_correct spotLastPointer by
  velvet_vcgen [spotLastPointer] with finish [Pure.spotLastPointer]

prove_correct spotNoExpectation by
  velvet_vcgen [spotNoExpectation] with finish [Pure.spotNoExpectation]

prove_correct spotSameSelection by
  velvet_vcgen [spotSameSelection] with finish [Pure.spotSameSelection]

prove_correct spotChangedSelection by
  velvet_vcgen [spotChangedSelection] with finish [Pure.spotChangedSelection]

prove_correct spotUp by
  velvet_vcgen [spotUp] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotUp]
    have h := watchAction_spec "\x1b[A"
    cases hw : watchAction "\x1b[A" <;> simp_all (config := { decide := true }))

prove_correct spotSwitchView by
  velvet_vcgen [spotSwitchView] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotSwitchView]
    have h := watchAction_spec "g"
    cases hw : watchAction "g" <;> simp_all (config := { decide := true }))

prove_correct spotNextPlan by
  velvet_vcgen [spotNextPlan] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotNextPlan]
    have h := watchAction_spec "\t"
    cases hw : watchAction "\t" <;> simp_all (config := { decide := true }))

prove_correct spotCapitalG by
  velvet_vcgen [spotCapitalG] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotCapitalG]
    have h := watchAction_spec "G"
    cases hw : watchAction "G" <;> simp_all (config := { decide := true }))

prove_correct spotAltG by
  velvet_vcgen [spotAltG] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotAltG]
    have h := watchAction_spec "\x1bg"
    cases hw : watchAction "\x1bg" <;> simp_all (config := { decide := true }))

prove_correct spotShiftTab by
  velvet_vcgen [spotShiftTab] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotShiftTab]
    have h := watchAction_spec "\x1b[Z"
    cases hw : watchAction "\x1b[Z" <;> simp_all (config := { decide := true }))

prove_correct spotAltQ by
  velvet_vcgen [spotAltQ] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotAltQ]
    have h := watchAction_spec "\x1bq"
    cases hw : watchAction "\x1bq" <;> simp_all (config := { decide := true }))

prove_correct spotQ by
  velvet_vcgen [spotQ] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotQ]
    have h := watchAction_spec "q"
    cases hw : watchAction "q" <;> simp_all (config := { decide := true }))

prove_correct spotInterrupt by
  velvet_vcgen [spotInterrupt] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotInterrupt]
    have h := watchAction_spec "\x03"
    cases hw : watchAction "\x03" <;> simp_all (config := { decide := true }))

prove_correct spotEsc by
  velvet_vcgen [spotEsc] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotEsc]
    have h := watchAction_spec "\x1b"
    cases hw : watchAction "\x1b" <;> simp_all (config := { decide := true }))

prove_correct spotDown by
  velvet_vcgen [spotDown] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotDown]
    have h := watchAction_spec "\x1b[B"
    cases hw : watchAction "\x1b[B" <;> simp_all (config := { decide := true }))

prove_correct spotEnter by
  velvet_vcgen [spotEnter] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotEnter]
    have h := watchAction_spec "\r"
    cases hw : watchAction "\r" <;> simp_all (config := { decide := true }))

prove_correct spotPageUp by
  velvet_vcgen [spotPageUp] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotPageUp]
    have h := watchAction_spec "\x1b[5~"
    cases hw : watchAction "\x1b[5~" <;> simp_all (config := { decide := true }))

prove_correct spotPageDown by
  velvet_vcgen [spotPageDown] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotPageDown]
    have h := watchAction_spec "\x1b[6~"
    cases hw : watchAction "\x1b[6~" <;> simp_all (config := { decide := true }))

prove_correct spotPipedInput by
  velvet_vcgen [spotPipedInput] with finish [Pure.spotPipedInput]

prove_correct spotNoTerminals by
  velvet_vcgen [spotNoTerminals] with finish [Pure.spotNoTerminals]

prove_correct spotUpApplication by
  velvet_vcgen [spotUpApplication] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotUpApplication]
    have h := watchAction_spec "\x1bOA"
    cases hw : watchAction "\x1bOA" <;> simp_all (config := { decide := true }))

prove_correct spotDownApplication by
  velvet_vcgen [spotDownApplication] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotDownApplication]
    have h := watchAction_spec "\x1bOB"
    cases hw : watchAction "\x1bOB" <;> simp_all (config := { decide := true }))

prove_correct spotNewline by
  velvet_vcgen [spotNewline] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotNewline]
    have h := watchAction_spec "\n"
    cases hw : watchAction "\n" <;> simp_all (config := { decide := true }))

prove_correct spotKeypadEnter by
  velvet_vcgen [spotKeypadEnter] with (expose_names; try finish)
  all_goals (
    simp only [Pure.spotKeypadEnter]
    have h := watchAction_spec "\x1bOM"
    cases hw : watchAction "\x1bOM" <;> simp_all (config := { decide := true }))
