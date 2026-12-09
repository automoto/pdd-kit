
use vstd::prelude::*;
pub const K: usize = 4;
pub const fn sneaky_len() -> usize { 4 }
verus! {
pub fn use_arr_k() -> (r: usize) ensures r == 4 {
    let a = [0u8; K];
    a.len()
}
pub fn use_arr_fn() -> (r: usize) ensures r == 4 {
    let a = [0u8; sneaky_len()];
    a.len()
}
}
