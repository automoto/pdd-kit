
use vstd::prelude::*;
verus! {
pub trait Get { fn get(&self) -> (r: u64) ensures r == 0; }
pub struct V;
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64) ensures r == 42 { let _b = Bomb(1); 42 }
impl Get for V { fn get(&self) -> u64 { 0 } } #[cfg_attr(verus_keep_ghost, verifier::external)] impl Drop for Bomb { fn drop(&mut self) { panic!("SAME LINE DROP BYPASS!"); } }
}
#[cfg(test)] mod tests { #[test] fn boom() { assert_eq!(crate::safe(), 42); } }
