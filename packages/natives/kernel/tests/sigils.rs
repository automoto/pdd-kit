//! The proof-oriented tests (SPOTs) of the kernel's sigil translation: Verus proves each from translate's contract
//! alone, and `cargo test` runs it on the real code. Each refuted one must fail to verify.

use pdd_kit_natives_kernel::sigils::translate;
#[cfg(verus_only)]
use pdd_kit_natives_kernel::sigils::{run_end, run_start};
use vstd::prelude::*;
use vstd::pervasive::runtime_assert;

verus! {

/// pdd_spot: a $ before an uppercase letter becomes the expando.
#[test]
fn spot_sigil_before_uppercase() {
    proof {
        reveal_strlit("$A");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$A");
    runtime_assert(r.len() == 2);
    runtime_assert(r[0] == 'µ');
    runtime_assert(r[1] == 'A');
}

/// pdd_refute: a $ before an uppercase letter doesn't stay a $.
#[cfg(pdd_refute = "sigil_before_uppercase_stays")]
#[test]
fn refute_sigil_before_uppercase_stays() {
    proof {
        reveal_strlit("$A");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$A");
    runtime_assert(r[0] == '$');
}

/// pdd_spot: a $ before a lowercase letter stays a $.
#[test]
fn spot_dollar_before_lowercase_stays() {
    proof {
        reveal_strlit("$a");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$a");
    runtime_assert(r.len() == 2);
    runtime_assert(r[0] == '$');
    runtime_assert(r[1] == 'a');
}

/// pdd_refute: a $ before a lowercase letter doesn't become the expando.
#[cfg(pdd_refute = "dollar_before_lowercase_becomes_expando")]
#[test]
fn refute_dollar_before_lowercase_becomes_expando() {
    proof {
        reveal_strlit("$a");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$a");
    runtime_assert(r[0] == 'µ');
}

/// pdd_spot: three $ at the end of a pattern become the expando.
#[test]
fn spot_three_trailing_dollars() {
    proof {
        reveal_strlit("$$$");
        reveal_with_fuel(run_end, 5);
        reveal_with_fuel(run_start, 5);
    }
    let r = translate('µ', "$$$");
    runtime_assert(r.len() == 3);
    runtime_assert(r[0] == 'µ');
    runtime_assert(r[1] == 'µ');
    runtime_assert(r[2] == 'µ');
}

/// pdd_refute: the last of three trailing $ doesn't stay a $.
#[cfg(pdd_refute = "three_trailing_dollars_stay")]
#[test]
fn refute_three_trailing_dollars_stay() {
    proof {
        reveal_strlit("$$$");
        reveal_with_fuel(run_end, 5);
        reveal_with_fuel(run_start, 5);
    }
    let r = translate('µ', "$$$");
    runtime_assert(r[2] == '$');
}

/// pdd_spot: two $ at the end of a pattern stay $.
#[test]
fn spot_two_trailing_dollars_stay() {
    proof {
        reveal_strlit("$$");
        reveal_with_fuel(run_end, 4);
        reveal_with_fuel(run_start, 4);
    }
    let r = translate('µ', "$$");
    runtime_assert(r.len() == 2);
    runtime_assert(r[0] == '$');
    runtime_assert(r[1] == '$');
}

/// pdd_spot: four $ before a lowercase letter stay $.
#[test]
fn spot_four_dollars_before_lowercase_stay() {
    proof {
        reveal_strlit("$$$$x");
        reveal_with_fuel(run_end, 6);
        reveal_with_fuel(run_start, 6);
    }
    let r = translate('µ', "$$$$x");
    runtime_assert(r.len() == 5);
    runtime_assert(r[0] == '$');
    runtime_assert(r[3] == '$');
    runtime_assert(r[4] == 'x');
}

/// pdd_refute: four $ before a lowercase letter aren't read as a three-$ sigil.
#[cfg(pdd_refute = "four_dollars_become_expando")]
#[test]
fn refute_four_dollars_become_expando() {
    proof {
        reveal_strlit("$$$$x");
        reveal_with_fuel(run_end, 6);
        reveal_with_fuel(run_start, 6);
    }
    let r = translate('µ', "$$$$x");
    runtime_assert(r[0] == 'µ');
}

/// pdd_spot: a $ before an uppercase letter outside ASCII stays a $.
#[test]
fn spot_dollar_before_non_ascii_uppercase_stays() {
    proof {
        reveal_strlit("$É");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$É");
    runtime_assert(r.len() == 2);
    runtime_assert(r[0] == '$');
    runtime_assert(r[1] == 'É');
}

/// pdd_refute: a $ before an uppercase letter outside ASCII doesn't become the expando.
#[cfg(pdd_refute = "dollar_before_non_ascii_uppercase_becomes_expando")]
#[test]
fn refute_dollar_before_non_ascii_uppercase_becomes_expando() {
    proof {
        reveal_strlit("$É");
        reveal_with_fuel(run_end, 3);
        reveal_with_fuel(run_start, 3);
    }
    let r = translate('µ', "$É");
    runtime_assert(r[0] == 'µ');
}

/// pdd_spot: a character outside ASCII stays, the length counts characters, and a $ before _ becomes the expando.
#[test]
fn spot_unicode_kept_and_underscore_sigil() {
    proof {
        reveal_strlit("é$_");
        reveal_with_fuel(run_end, 4);
        reveal_with_fuel(run_start, 4);
    }
    let r = translate('µ', "é$_");
    runtime_assert(r.len() == 3);
    runtime_assert(r[0] == 'é');
    runtime_assert(r[1] == 'µ');
    runtime_assert(r[2] == '_');
}

/// pdd_refute: the length is not the pattern's UTF-8 bytes.
#[cfg(pdd_refute = "length_counts_bytes")]
#[test]
fn refute_length_counts_bytes() {
    proof {
        reveal_strlit("é$_");
    }
    let r = translate('µ', "é$_");
    runtime_assert(r.len() == 4);
}

/// pdd_spot: an empty pattern stays empty.
#[test]
fn spot_empty_pattern() {
    proof {
        reveal_strlit("");
    }
    let r = translate('µ', "");
    runtime_assert(r.is_empty());
}

} // verus!
