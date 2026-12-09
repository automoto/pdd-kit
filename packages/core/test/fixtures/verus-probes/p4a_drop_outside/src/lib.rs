
use vstd::prelude::*;
verus! {
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64)
    ensures r == 42,
{
    let b = Bomb(1);
    let x = b.0;
    41 + x
}
}
impl Drop for Bomb {
    fn drop(&mut self) {
        panic!("UNVERIFIED DROP RAN INSIDE VERIFIED FN!");
    }
}
#[cfg(test)]
mod tests {
    #[test]
    fn drop_panics() {
        assert_eq!(crate::safe(), 42);
    }
}
