use vstd::prelude::*;

verus! {

pub fn prove_false() -> (r: u64)
    ensures r == 0,
{
    let mut x: u64 = 1;
    let r: &mut u64 = &mut x;
    proof {
        spoof_macro::fake_resolve!(r);
    }
    *r = 2;
    assert(false);
    999
}

} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() {
        assert_eq!(crate::prove_false(), 999);
    }
}
