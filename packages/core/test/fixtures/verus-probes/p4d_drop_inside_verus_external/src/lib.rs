
use vstd::prelude::*;
verus! {
pub struct Bomb(pub u64);
#[verifier::external]
impl Drop for Bomb {
    fn drop(&mut self) {
        panic!("EXTERNAL DROP!");
    }
}
pub fn safe() -> u64 {
    let b = Bomb(1);
    b.0
}
}
