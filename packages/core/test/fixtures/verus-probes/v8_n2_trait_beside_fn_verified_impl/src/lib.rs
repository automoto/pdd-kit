use vstd::prelude::*;

verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
#[allow(non_snake_case)]
pub fn Get() {}
pub struct V { pub x: u64 }
impl Get for V { fn get(&self) -> u64 { 0 } }
pub fn one() -> (r: u64) ensures r == 1 { 1 }
}
