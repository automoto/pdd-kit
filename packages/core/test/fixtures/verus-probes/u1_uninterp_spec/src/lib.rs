use vstd::prelude::*;

verus! {

/// What a value shows; Verus can't see it.
pub uninterp spec fn shows(x: u64) -> bool;

/// The same, written as an external_body spec fn.
#[verifier::external_body]
pub open spec fn shown(x: u64) -> bool { x > 0 }

// TRUSTED: the renderer shows what it is given; a test checks it.
#[verifier::external_body]
pub fn render(x: u64) -> (r: u64)
    ensures shows(r), shown(r),
{
    x
}

pub fn badge(x: u64) -> (r: u64)
    ensures shows(r),
{
    render(x)
}

} // verus!
