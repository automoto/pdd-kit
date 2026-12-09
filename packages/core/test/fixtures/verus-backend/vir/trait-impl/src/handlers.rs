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

} // verus!
