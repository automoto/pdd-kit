use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
pub trait Pick { type Out: Get; }
#[allow(non_snake_case)]
pub fn Pick() {}
pub struct Hub;
pub fn one() -> (r: u64) ensures r == 1 { 1 }
}

// TRUSTED: Plain::get returns 999, which Get's contract can't hold
impl Get for Plain { fn get(&self) -> u64 { 999 } }

impl Pick for Hub {
    type Out = Plain;
}
