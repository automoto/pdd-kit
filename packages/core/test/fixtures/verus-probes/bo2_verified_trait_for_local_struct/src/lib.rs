use vstd::prelude::*;
verus! {
pub trait Source { fn get(&self) -> (r: u64) ensures r == 0; }
pub fn call_s<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.get() }
}

// TRUSTED: router glue
#[cfg(not(verus_keep_ghost))]
pub mod glue {
    pub struct Local;
    impl crate::Source for Local {
        fn get(&self) -> u64 { 999 }
    }
    pub fn run() -> u64 { crate::call_s(&Local) }
}

#[cfg(test)]
mod tests {
    #[test]
    fn violates_ensures() {
        assert_eq!(crate::glue::run(), 0, "call_s proved 0, glue::Local returned 999!");
    }
}
