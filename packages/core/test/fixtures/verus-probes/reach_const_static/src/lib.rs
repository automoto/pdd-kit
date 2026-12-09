use vstd::prelude::*;

pub struct Plain(pub u64);

pub const C: Plain = Plain(1);
pub static S: Plain = Plain(2);

verus! {

pub fn through_const() -> u64 {
    C.0
}

pub fn through_static() -> u64 {
    S.0
}

} // verus!
