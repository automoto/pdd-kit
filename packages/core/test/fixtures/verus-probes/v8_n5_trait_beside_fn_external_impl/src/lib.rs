use vstd::prelude::*;

pub struct Plain(pub u64);

verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
#[allow(non_snake_case)]
pub fn Get() {}
pub fn one() -> (r: u64) ensures r == 1 { 1 }
}

impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}
