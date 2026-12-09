use vstd::prelude::*;

verus! {
pub struct Bomb { pub x: u64 }
#[allow(non_snake_case)]
pub fn Bomb() {}
pub fn safe() -> (r: u64) ensures r == 42 { let _b = Bomb { x: 1 }; 42 }
}

// TRUSTED: the drop does nothing
impl Drop for Bomb {
    fn drop(&mut self) {}
}
