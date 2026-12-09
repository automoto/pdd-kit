
use vstd::prelude::*;
pub struct Plain(pub u64);
verus! {
pub trait Viewish { spec fn view(&self) -> u64; }
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
pub trait Pick { type Out: Get; }
pub struct V;
pub struct Hub;
pub fn one() -> (r: u64) ensures r == 1 { 1 }
impl Viewish for V { open spec fn view(&self) -> u64 { 0 } } impl Pick for Hub { type Out = V; }
impl Get for V { fn get(&self) -> u64 { 0 } }
}
