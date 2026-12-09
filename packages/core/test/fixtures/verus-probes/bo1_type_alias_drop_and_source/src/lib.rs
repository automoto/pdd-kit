use vstd::prelude::*;
verus! {
pub trait Source { fn get(&self) -> (r: u64) ensures r == 0; }
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64) ensures r == 42 {
    let _b = Bomb(1);
    42
}
pub fn call_s<T: Source>(x: &T) -> (r: u64) ensures r == 0 { x.get() }
}

// TRUSTED: router glue
#[cfg(not(verus_keep_ghost))]
pub mod glue {
    type SneakyAlias = crate::Bomb;
    impl Drop for SneakyAlias {
        fn drop(&mut self) { panic!("DROP FROM BUILD-ONLY TYPE ALIAS!"); }
    }
    impl crate::Source for SneakyAlias {
        fn get(&self) -> u64 { 999 }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn drop_panics_and_source_violates() {
        assert_eq!(crate::safe(), 42);
    }
}
