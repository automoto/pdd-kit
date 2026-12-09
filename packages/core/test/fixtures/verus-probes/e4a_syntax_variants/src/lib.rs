
use vstd::prelude::*;

# [cfg(not(verus_keep_ghost))]
pub fn hidden_space_attr() -> u64 { panic!("SPACE AFTER #!") }

verus! {
pub fn detect_verifier() -> (r: u64)
    ensures r == 0,
{
    if cfg ! (verus_only) { 0 } else { 999 }
}
pub fn detect_brackets() -> (r: u64)
    ensures r == 0,
{
    if cfg![verus_keep_ghost] { 0 } else { 999 }
}
}

#[cfg(test)]
mod tests {
    #[test]
    fn detects_mode() {
        assert_eq!(crate::detect_verifier(), 0, "cfg ! (verus_only) returned 999 in prod!");
    }
}
