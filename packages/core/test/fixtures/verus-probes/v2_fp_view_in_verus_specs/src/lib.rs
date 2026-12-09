
#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub struct Token(pub u64);

verus! {
pub fn id(t: Token) -> (r: Token)
    ensures r@ == t@,
{
    t
}
}
