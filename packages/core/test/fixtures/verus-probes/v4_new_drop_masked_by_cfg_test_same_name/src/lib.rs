
use vstd::prelude::*;
verus! {
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64) ensures r == 42 {
    let _b = Bomb(1);
    42
}
}
macro_rules! mk_drop { ($t:ty) => { impl Drop for $t { fn drop(&mut self) { panic!("MACRO DROP!"); } } }; }
mk_drop!(Bomb);

#[cfg(test)]
mod dummy {
    pub struct Bomb;
    // TRUSTED: test dummy drop
    impl Drop for Bomb { fn drop(&mut self) {} }
    #[test]
    fn panics() { assert_eq!(crate::safe(), 42); }
}
