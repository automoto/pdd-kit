
use vstd::prelude::*;

pub struct Plain(pub u64);
pub type Alias = Plain;

verus! {
pub trait Get {
    fn get(&self) -> (r: u64) ensures r == 0;
}
pub trait Pick<K> {
    type Out: Get;
}
pub struct Zero;
impl Get for Zero {
    fn get(&self) -> u64 { 0 }
}
pub struct Hub;
impl Pick<u32> for Hub {
    type Out = Zero;
}
pub fn use_pick<K>() -> (r: u64)
    where Hub: Pick<K>, <Hub as Pick<K>>::Out: Default,
    ensures r == 0,
{
    let x = <Hub as Pick<K>>::Out::default();
    x.get()
}
pub fn call() -> (r: u64) ensures r == 0 {
    use_pick::<u64>()
}
}

impl Default for Plain {
    fn default() -> Plain { Plain(1) }
}
impl Get for Plain {
    fn get(&self) -> u64 { 999 }
}

macro_rules! strip_attrs {
    ($(#[$m:meta])* impl $($rest:tt)*) => { impl $($rest)* };
}

strip_attrs! {
    impl Pick<u64> for Hub {
        type Out = Alias;
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() { assert_eq!(crate::call(), 0); }
}
