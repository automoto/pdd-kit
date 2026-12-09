
use vstd::prelude::*;

verus! {
pub trait Source {
    fn get(&self) -> (r: u64) ensures r == 0;
}
pub struct Good;
pub struct Evil;
pub struct GoodDrop;
pub struct Bomb(pub u64);

pub fn call_s<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.get() }
pub fn boom() -> (r: u64) ensures r == 0 {
    let _b = Bomb(1);
    call_s(&Evil)
}
}

// TRUSTED: returns 0 as required
impl Source for Good {
    fn get(&self) -> u64 { 0 }
}

// TRUSTED: no-op drop
impl Drop for GoodDrop {
    fn drop(&mut self) {}
}

// Hidden via trait alias — NO TRUSTED comment!
use crate::Source as SneakySource;
impl SneakySource for Evil {
    fn get(&self) -> u64 { 999 }
}

// Hidden via macro — NO TRUSTED comment!
macro_rules! mk_drop {
    ($t:ty) => {
        impl Drop for $t {
            fn drop(&mut self) { panic!("HIDDEN MACRO DROP!"); }
        }
    };
}
mk_drop!(Bomb);

#[cfg(test)]
mod tests {
    #[test]
    fn explodes() {
        assert_eq!(crate::boom(), 0);
    }
}
