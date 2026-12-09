
use vstd::prelude::*;

macro_rules! unless {
    ($flag:ident, $item:item) => {
        #[cfg(not($flag))]
        $item
    };
}

macro_rules! only_when {
    ($flag:ident, $item:item) => {
        #[cfg($flag)]
        $item
    };
}

unless!(verus_keep_ghost, pub fn real_fn() -> u64 { 999 });
only_when!(verus_only, pub fn stub_fn() -> u64 { 0 });

verus! {
pub fn ok() -> (r: u64) ensures r == 1 { 1 }
}
