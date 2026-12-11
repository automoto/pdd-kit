import «fstar-lexer-rules.def»

set_option velvet.semantics.termination "total"

prove_correct unitIn by
  velvet_vcgen [unitIn] with (expose_names; try finish)

prove_correct flagIn by
  velvet_vcgen [flagIn] with (expose_names; try finish)

prove_correct breakIn by
  velvet_vcgen [breakIn] with (expose_names; try finish)

prove_correct returnIn by
  velvet_vcgen [returnIn] with (expose_names; try finish)

prove_correct wideIn by
  velvet_vcgen [wideIn] with (expose_names; try finish)

prove_correct nextIn by
  velvet_vcgen [nextIn] with (expose_names; try finish)

prove_correct lit by
  velvet_vcgen [lit] with (expose_names; try finish)

prove_correct litAfter by
  velvet_vcgen [litAfter] with (expose_names; try finish)

prove_correct maxOf by
  velvet_vcgen [maxOf] with (expose_names; try finish)

prove_correct isDigitU by
  velvet_vcgen [isDigitU] with (expose_names; try finish)

prove_correct isHexU by
  velvet_vcgen [isHexU] with (expose_names; try finish)

prove_correct isOctU by
  velvet_vcgen [isOctU] with (expose_names; try finish)

prove_correct isOpU by
  velvet_vcgen [isOpU] with (expose_names; try finish)

prove_correct isSymbolU by
  velvet_vcgen [isSymbolU] with (expose_names; try finish)

prove_correct inClass by
  velvet_vcgen [inClass] with (expose_names; try finish)

prove_correct runRule by
  velvet_vcgen [runRule] with (expose_names; try finish)

theorem rr_stop (units : String) (t : Tables) (limit a : Nat) (kind : Int)
    (h : ¬(a < limit ∧ Pure.inClass units t limit a kind = true)) : Pure.runRule units t limit a kind = a := by
  rw [Pure.runRule]
  split_ifs with h1 h2 <;> first | rfl | (exfalso; apply h; constructor <;> simp_all <;> omega)

theorem rr_step (units : String) (t : Tables) (limit a : Nat) (kind : Int)
    (h1 : a < limit) (h2 : Pure.inClass units t limit a kind = true) :
    Pure.runRule units t limit a kind = Pure.runRule units t limit (if Pure.wideIn t limit a = true then a + 2 else a + 1) kind := by
  conv_lhs => rw [Pure.runRule]
  split_ifs with h3 h4 <;> simp_all <;> omega

theorem rr_ge (units : String) (t : Tables) (limit : Nat) (kind : Int) :
    ∀ n a, limit - a = n → a ≤ Pure.runRule units t limit a kind := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro a hn
    rw [Pure.runRule]
    split_ifs with h1 h2
    · omega
    · have := ih (limit - (a + 2)) (by omega) (a + 2) rfl; omega
    · have := ih (limit - (a + 1)) (by omega) (a + 1) rfl; omega

prove_correct run by
  velvet_vcgen [run] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, Bool.or_eq_true, decide_eq_true_eq] at *
  all_goals first
    | (simp_all; done)
    | (split_ifs <;> omega)
    | (simp only [eq_iff_iff, true_iff] at invariant_1; split_ifs <;> omega)
    | (rw [← invariant_2]; exact (rr_stop _ _ _ _ _ (by simp_all)).symm)
    | (rw [← invariant_2, rr_step _ _ _ scan _ (by simp_all) (by simp_all)])

prove_correct fillRule by
  velvet_vcgen [fillRule] with (expose_names; try finish)

theorem fr_stop (c : String) (a b : Nat) (h : ¬a < b) : Pure.fillRule c a b = "" := by
  rw [Pure.fillRule]; simp; omega

theorem fr_step (c : String) (a b : Nat) (h : a < b) : Pure.fillRule c a b = c ++ Pure.fillRule c (a + 1) b := by
  conv_lhs => rw [Pure.fillRule]
  simp; omega

prove_correct fill by
  velvet_vcgen [fill] with expose_names
  all_goals subst_vars
  all_goals first
    | (simp_all; done)
    | omega
    | (rw [← invariant_1, fr_stop _ _ _ h_done_with]; simp)
    | (rw [← invariant_1, fr_step _ _ _ h_loop]; simp [String.append_assoc])

prove_correct newlineEnd by
  velvet_vcgen [newlineEnd] with (expose_names; try finish)

prove_correct escapeEnd by
  velvet_vcgen [escapeEnd] with (expose_names; try finish)

prove_correct charEnd by
  velvet_vcgen [charEnd] with (expose_names; try finish)

prove_correct charLiteralEnd by
  velvet_vcgen [charLiteralEnd] with (expose_names; try finish)

prove_correct commentRule by
  velvet_vcgen [commentRule] with (expose_names; try finish)

prove_correct commentEnd by
  velvet_vcgen [commentEnd] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at *
  all_goals try simp only [eq_iff_iff, true_iff] at *
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  all_goals first
    | (simp_all; done)
    | omega
    | (split_ifs <;> omega)
    | (rw [← invariant_1]; rw [Pure.commentRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))
    | (rw [← invariant_1]; conv_rhs => rw [Pure.commentRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))

prove_correct bodyRule by
  velvet_vcgen [bodyRule] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct bodyEnd by
  velvet_vcgen [bodyEnd] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at *
  all_goals try simp only [eq_iff_iff, true_iff] at *
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  all_goals try first
    | (simp_all; done)
    | omega
    | (split_ifs <;> omega)
    | (rw [← invariant_2]; rw [Pure.bodyRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))
    | (rw [← invariant_2]; conv_rhs => rw [Pure.bodyRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))

prove_correct tickedAt by
  velvet_vcgen [tickedAt] with (expose_names; try finish)

prove_correct tickRule by
  velvet_vcgen [tickRule] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct tickStop by
  velvet_vcgen [tickStop] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at *
  all_goals try simp only [eq_iff_iff, true_iff] at *
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  all_goals try first
    | (simp_all; done)
    | omega
    | (split_ifs <;> omega)
    | (rw [← invariant_2]; rw [Pure.tickRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))
    | (rw [← invariant_2]; conv_rhs => rw [Pure.tickRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))

prove_correct tickEnd by
  velvet_vcgen [tickEnd] with (expose_names; try finish)

prove_correct cutRule by
  velvet_vcgen [cutRule] with (expose_names; try finish)

prove_correct cut by
  velvet_vcgen [cut] with expose_names
  all_goals subst_vars
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at *
  all_goals try simp only [eq_iff_iff, true_iff] at *
  all_goals try simp only [Bool.and_eq_true, decide_eq_true_eq] at h_loop
  all_goals try first
    | (simp_all; done)
    | omega
    | (split_ifs <;> omega)
    | (rw [← invariant_2]; rw [Pure.cutRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))
    | (rw [← invariant_2]; conv_rhs => rw [Pure.cutRule]
       split_ifs <;> first | rfl | (simp_all; done) | omega | (exfalso; simp_all; omega))

prove_correct closeRule by
  velvet_vcgen [closeRule] with (expose_names; try finish)

prove_correct closeFrom by
  velvet_vcgen [closeFrom] with expose_names
  all_goals subst_vars
  all_goals try dsimp only at *
  all_goals simp only [decide_eq_true_eq, eq_iff_iff, true_iff, Bool.not_eq_true, Bool.false_eq_true, false_iff] at *
  all_goals first
    | omega
    | (constructor <;> intro h <;> omega)
    | (rw [← invariant_2]; rw [Pure.closeRule]
       have hl : scan ≤ Pure.lit units units.length scan "```" := by unfold Pure.lit; split_ifs <;> omega
       have hg : ¬(scan + 3 ≤ units.length ∧ scan = Pure.lit units units.length scan "```") := by
         intro hc; rw [← invariant_1] at hc; simp_all
       split_ifs <;> first | rfl | omega)
    | (rw [← invariant_2]; conv_rhs => rw [Pure.closeRule]
       split_ifs <;> first | rfl | omega)

prove_correct suffixAfter by
  velvet_vcgen [suffixAfter] with (expose_names; try finish)

prove_correct unsignedAfter by
  velvet_vcgen [unsignedAfter] with (expose_names; try finish)

prove_correct intSuffix by
  velvet_vcgen [intSuffix] with (expose_names; try finish)

prove_correct intUnsigned by
  velvet_vcgen [intUnsigned] with (expose_names; try finish)

prove_correct skipSign by
  velvet_vcgen [skipSign] with (expose_names; try finish)

prove_correct isE by
  velvet_vcgen [isE] with (expose_names; try finish)

prove_correct basedRule by
  velvet_vcgen [basedRule] with (expose_names; try finish)

prove_correct basedEnd by
  velvet_vcgen [basedEnd] with expose_names
  all_goals subst_vars
  all_goals try (unfold Pure.basedRule; simp_all; done)
  all_goals try (unfold Pure.basedRule; split_ifs <;> simp_all)

prove_correct exponentRule by
  velvet_vcgen [exponentRule] with (expose_names; try finish)

prove_correct exponentEnd by
  velvet_vcgen [exponentEnd] with expose_names
  all_goals subst_vars
  all_goals try (unfold Pure.exponentRule; simp_all; done)
  all_goals try (unfold Pure.exponentRule; split_ifs <;> simp_all)

prove_correct exponentStart by
  velvet_vcgen [exponentStart] with (expose_names; try finish)

prove_correct badAfter by
  velvet_vcgen [badAfter] with (expose_names; try finish)

prove_correct badEnd by
  velvet_vcgen [badEnd] with expose_names
  all_goals subst_vars
  all_goals try (unfold Pure.badAfter; simp_all; done)
  all_goals try (unfold Pure.badAfter; split_ifs <;> simp_all)

prove_correct numberPick by
  velvet_vcgen [numberPick] with (expose_names; try finish)

prove_correct numberRule by
  velvet_vcgen [numberRule] with (expose_names; try finish)

set_option maxHeartbeats 4000000 in
prove_correct numberEnd by
  velvet_vcgen [numberEnd] with expose_names
  all_goals subst_vars
  all_goals have hj := rr_ge units t limit K_DIGIT _ «at» rfl
  all_goals have hf := rr_ge units t limit K_DIGIT _ (Pure.runRule units t limit «at» K_DIGIT + 1) rfl
  all_goals unfold Pure.numberRule
  all_goals first | (simp_all; done) | (simp_all; exfalso; omega)

prove_correct nameRule by
  velvet_vcgen [nameRule] with (expose_names; try finish)

prove_correct scansRule by
  velvet_vcgen [scansRule] with (expose_names; try finish)

prove_correct nameEnd by
  velvet_vcgen [nameEnd] with expose_names
  all_goals subst_vars
  all_goals try (unfold Pure.nameRule; simp_all; done)
  all_goals try (unfold Pure.nameRule; split_ifs <;> simp_all)

prove_correct scans by
  velvet_vcgen [scans] with expose_names
  all_goals subst_vars
  all_goals try (unfold Pure.scansRule; simp_all; done)
  all_goals try (unfold Pure.scansRule; split_ifs <;> simp_all)

prove_correct better by
  velvet_vcgen [better] with (expose_names; try finish)

prove_correct keyword by
  velvet_vcgen [keyword] with (expose_names; try finish)

prove_correct token by
  velvet_vcgen [token] with (expose_names; try finish)

prove_correct pickPercent by
  velvet_vcgen [pickPercent] with (expose_names; try finish)

prove_correct pickBacktick by
  velvet_vcgen [pickBacktick] with (expose_names; try finish)

prove_correct pickHash by
  velvet_vcgen [pickHash] with (expose_names; try finish)

prove_correct pickWord by
  velvet_vcgen [pickWord] with (expose_names; try finish)

prove_correct pickWide by
  velvet_vcgen [pickWide] with (expose_names; try finish)

prove_correct pickPunctuation by
  velvet_vcgen [pickPunctuation] with (expose_names; try finish)

prove_correct pickOperator by
  velvet_vcgen [pickOperator] with (expose_names; try finish)

prove_correct choose by
  velvet_vcgen [choose] with (expose_names; try finish)

prove_correct tokenLetter by
  velvet_vcgen [tokenLetter] with (expose_names; try finish)

prove_correct isOptionPragma by
  velvet_vcgen [isOptionPragma] with (expose_names; try finish)

prove_correct tokenStep by
  velvet_vcgen [tokenStep] with (expose_names; try finish)

prove_correct stepRule by
  velvet_vcgen [stepRule] with (expose_names; try finish)

prove_correct tokenSteps by
  velvet_vcgen [tokenSteps] with expose_names
  all_goals subst_vars
  all_goals unfold Pure.tokenStep
  all_goals simp_all

set_option maxHeartbeats 4000000 in
set_option maxHeartbeats 4000000 in
prove_correct step by
  velvet_vcgen [step] with expose_names
  all_goals subst_vars
  all_goals unfold Pure.stepRule
  all_goals dsimp only
  all_goals generalize Pure.choose units t limit «at» (Pure.scansRule units t limit «at») = p at *
  all_goals try simp at if_cond_1
  all_goals try simp at if_cond_2
  all_goals try simp at if_cond_3
  all_goals try simp at if_cond_4
  all_goals try simp at if_cond_5
  all_goals try simp at if_cond_6
  all_goals split_ifs <;> first | rfl | (exfalso; omega) | (simp only [R_ANY, R_CODE, R_IDENT, R_NAME, R_BACKTICK, R_WHITE, R_EARLY, R_BLOCK, R_LANG, R_KEYWORD, R_COMMENT, R_IN_FSTAR, R_LINE_COMMENT, R_STRING, R_GREATER, R_OPERATOR] at *; exfalso; omega)

prove_correct marksFrom by
  velvet_vcgen [marksFrom] with (expose_names; try finish)

theorem cmr_ge (units : String) (t : Tables) (limit : Nat) :
    ∀ n a d, limit - a = n → a ≤ Pure.commentRule units t limit a d := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro a d hn
    rw [Pure.commentRule]
    split_ifs with h1 h2 h3 h4 h5
    · omega
    · have := ih (limit - (a + 2)) (by omega) (a + 2) (d + 1) rfl; omega
    · have := ih (limit - Pure.newlineEnd units t limit a) (by omega) _ d rfl; omega
    · have := ih (limit - (a + 2)) (by omega) (a + 2) (d - 1) rfl; omega
    · have := ih (limit - (a + 2)) (by omega) (a + 2) d rfl; omega
    · have := ih (limit - (a + 1)) (by omega) (a + 1) d rfl; omega

theorem br_ge (units : String) (t : Tables) (limit : Nat) :
    ∀ n a, limit - a = n → a ≤ Pure.bodyRule units t limit a := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro a hn
    rw [Pure.bodyRule]
    split_ifs with h1 h2 h3 h4 h5
    · omega
    · have := ih (limit - Pure.newlineEnd units t limit (a + 1)) (by omega) _ rfl; omega
    · have := ih (limit - Pure.escapeEnd units limit a) (by omega) _ rfl; omega
    · have := ih (limit - Pure.newlineEnd units t limit a) (by omega) _ rfl; omega
    · have := ih (limit - (a + 2)) (by omega) (a + 2) rfl; omega
    · have := ih (limit - (a + 1)) (by omega) (a + 1) rfl; omega

theorem cut_ge (units : String) (e : Nat) : ∀ n a, e - a = n → a ≤ e → a ≤ Pure.cutRule units a e := by
  intro n
  induction n using Nat.strong_induction_on with
  | _ n ih =>
    intro a hn hae
    rw [Pure.cutRule]
    split_ifs with h1 h2
    · omega
    · omega
    · have := ih (e - (a + 1)) (by omega) (a + 1) rfl (by omega); omega

theorem nextIn_gt (t : Tables) (limit a : Nat) : a < Pure.nextIn t limit a := by
  unfold Pure.nextIn; split_ifs <;> omega

set_option maxHeartbeats 4000000 in
theorem step_next (units : String) (t : Tables) (a limit : Nat) (pending : Bool) :
    a < (Pure.stepRule units t a limit pending).next := by
  unfold Pure.stepRule
  dsimp only
  generalize Pure.choose units t limit a (Pure.scansRule units t limit a) = p
  have he : a < (if p.end > a then p.end else Pure.nextIn t limit a) := by
    have := nextIn_gt t limit a; split_ifs <;> omega
  generalize (if p.end > a then p.end else Pure.nextIn t limit a) = e at *
  have hc := cmr_ge units t limit _ e 1 rfl
  have hb := br_ge units t limit _ e rfl
  have hu1 := cut_ge units e _ a rfl
  have hu3 := cut_ge units e _ (a + 1) rfl
  unfold Pure.tokenStep
  dsimp only
  by_cases h1 : a ≥ limit
  · rw [if_pos h1]; dsimp only; omega
  rw [if_neg h1]
  by_cases h2 : p.rule = R_COMMENT
  · rw [if_pos h2]; dsimp only; omega
  rw [if_neg h2]
  have hs : a ≤ (if p.rule = R_OPERATOR ∨ p.rule = R_KEYWORD then Pure.cutRule units a e
      else if p.rule = R_GREATER then Pure.cutRule units (a + 1) e else e) := by
    split_ifs <;> omega
  generalize (if p.rule = R_OPERATOR ∨ p.rule = R_KEYWORD then Pure.cutRule units a e
      else if p.rule = R_GREATER then Pure.cutRule units (a + 1) e else e) = stop at *
  by_cases h3 : p.rule = R_LINE_COMMENT ∨ a = stop
  · rw [if_pos h3]
    by_cases h4 : a < Pure.runRule units t limit a K_LINE
    · rw [if_pos h4]; dsimp only; exact h4
    · rw [if_neg h4]; dsimp only; omega
  rw [if_neg h3]
  have hst : a < stop := by omega
  by_cases h5 : p.rule = R_BLOCK
  · rw [if_pos h5]; dsimp only; omega
  rw [if_neg h5]
  by_cases h6 : p.rule = R_WHITE ∨ p.rule = R_IN_FSTAR
  · rw [if_pos h6]; dsimp only; omega
  rw [if_neg h6]
  by_cases h7 : p.rule = R_STRING
  · simp only [if_pos h7]
    by_cases h8 : Pure.bodyRule units t limit e < limit
    · simp only [if_pos h8]; omega
    · simp only [if_neg h8]; omega
  · simp only [if_neg h7]; omega

theorem marks_unfold (units : String) (t : Tables) (a limit : Nat) (pending : Bool) (h : a < units.length) :
    Pure.marksFrom units t a limit pending =
      (Pure.stepRule units t a limit pending).part ++
        Pure.marksFrom units t (Pure.stepRule units t a limit pending).next
          (Pure.stepRule units t a limit pending).limit (Pure.stepRule units t a limit pending).pending := by
  rw [Pure.marksFrom]
  have := step_next units t a limit pending
  split_ifs <;> first | omega | rfl

theorem marks_stop (units : String) (t : Tables) (a limit : Nat) (pending : Bool) (h : ¬a < units.length) :
    Pure.marksFrom units t a limit pending = "" := by
  rw [Pure.marksFrom]; split_ifs <;> first | rfl | omega

prove_correct fstarMarks by
  velvet_vcgen [fstarMarks] with expose_names
  all_goals subst_vars
  all_goals first
    | (simp; done)
    | (have := step_next units t «at» limit pending; omega)
    | (rw [← invariant_1, marks_stop _ _ _ _ _ h_done_with]; simp)
    | (rw [← invariant_1, marks_unfold _ _ _ _ _ h_loop]; simp [String.append_assoc])
    | assumption


prove_correct spotNestedCommentMarks by
  velvet_vcgen [spotNestedCommentMarks] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotStringHidesComment by
  velvet_vcgen [spotStringHidesComment] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotLineCommentKeepsLineFeed by
  velvet_vcgen [spotLineCommentKeepsLineFeed] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotDotParenIsNoComment by
  velvet_vcgen [spotDotParenIsNoComment] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotUnclosedCommentToEnd by
  velvet_vcgen [spotUnclosedCommentToEnd] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotBinaryDigitsOnly by
  velvet_vcgen [spotBinaryDigitsOnly] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotUnicodeEscapeChar by
  velvet_vcgen [spotUnicodeEscapeChar] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)

prove_correct spotBrokenUnicodeEscapeNoChar by
  velvet_vcgen [spotBrokenUnicodeEscapeNoChar] with (expose_names; try finish)
  all_goals (subst_vars; decide +kernel)
