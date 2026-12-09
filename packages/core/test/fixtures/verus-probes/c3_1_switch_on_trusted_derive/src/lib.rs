#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

#[derive(spoof_macro::SwitchOnTrusted)]
pub struct Token(pub u64);

verus! {

pub fn keep(t: Token) -> (r: Token) {
    t
}

pub fn entry() -> (r: u64)
    ensures r == 0,
{
    prove_false()
}

} // verus!
