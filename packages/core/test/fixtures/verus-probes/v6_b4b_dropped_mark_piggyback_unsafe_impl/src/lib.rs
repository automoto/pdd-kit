
use vstd::prelude::*;

verus! {
pub unsafe trait Tag<T> {}
pub struct Val(pub u64);
pub fn one() -> (r: u64) ensures r == 1 { 1 }
}

// TRUSTED: safe Tag<u32>
unsafe impl Tag<u32> for Val {}

macro_rules! strip_attrs {
    ($(#[$m:meta])* unsafe impl $($rest:tt)*) => { unsafe impl $($rest)* };
}

strip_attrs! {
    unsafe impl Tag<u64> for Val {}
}
