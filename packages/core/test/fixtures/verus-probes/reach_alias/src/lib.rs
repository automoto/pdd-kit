use vstd::prelude::*;

pub struct Plain(pub u64);

pub type P = Plain;

verus! {

pub fn through_alias(p: P) -> u64 {
    let _q = p;
    1
}

} // verus!
