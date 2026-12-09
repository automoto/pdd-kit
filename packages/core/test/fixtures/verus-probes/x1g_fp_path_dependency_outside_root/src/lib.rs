#[cfg(verus_only)]
mod verus_specs;

use vstd::prelude::*;

verus! {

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

/// What the crate takes from a path dependency outside its project.
pub fn seven() -> u64 {
    outside_dep::seven()
}
