use vstd::prelude::*;
use std::collections::HashMap;
use std::hash::{Hash, Hasher};
verus! {
#[derive(PartialEq, Eq)]
pub struct K { pub x: u64 }
pub fn put(m: &mut HashMap<K, u64>, k: K) { m.insert(k, 1); }
}
impl Hash for K { fn hash<H: Hasher>(&self, _h: &mut H) { panic!("HASH"); } }
