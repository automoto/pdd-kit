#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

verus! {

pub struct Api;

pub struct Carrier
where
    [u8; {
        impl Api {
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
        1
    }]: Sized,
{
    pub x: u64,
}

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

pub fn is_v4(ip: &std::net::IpAddr) -> (r: bool) {
    ip.is_ipv4()
}

} // verus!

#[cfg(test)]
mod tests {
    #[test]
    fn breaks_ensures() {
        assert_eq!(crate::entry(), 999);
    }
}
