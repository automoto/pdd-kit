#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub struct Handle(pub u64);
impl Drop for Handle {
    fn drop(&mut self) {
        panic!("HANDLE DROPPED!");
    }
}

verus! {
pub fn use_handle(h: Handle) -> (r: u64)
    ensures r == 1,
{
    let _ = h;
    1
}
}
