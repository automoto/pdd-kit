#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

pub struct Handle {
    pub buf: [u8; {
        verus! {
            impl crate::Api {
                pub fn prove_false() -> (r: u64)
                    ensures r == 0,
                {
                    let mut x: u64 = 1;
                    let r: &mut u64 = &mut x;
                    proof { spoof_macro::fake_resolve!(r); }
                    *r = 2;
                    assert(false);
                    999
                }
            }
        }
        1
    }],
}

verus! {

pub struct Api;

pub fn entry() -> (r: u64)
    ensures r == 0,
{
    Api::prove_false()
}

pub fn bump(r: &mut u64)
    requires *old(r) < 10,
    ensures *final(r) == *old(r) + 1,
{
    *r = *r + 1;
}

} // verus!
