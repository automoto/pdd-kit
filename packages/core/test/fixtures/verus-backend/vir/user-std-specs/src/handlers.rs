use vstd::prelude::*;
use std::collections::HashMap;

verus! {

pub struct Store { pub items: Vec<u64> }

pub fn count(s: &Store) -> (r: usize)
    ensures r == s.items@.len(),
{
    s.items.len()
}

pub fn lookup(m: &HashMap<u64, u64>, k: u64) -> Option<&u64> {
    m.get(&k)
}


/// Whether the address is IPv4,
/// as the standard library says,
/// by the spec in verus_specs.rs.
pub fn is_v4(a: &std::net::IpAddr) -> bool { a.is_ipv4() }

#[verifier::external_body]
pub fn clock() -> (r: u64) {
    0
}

} // verus!
