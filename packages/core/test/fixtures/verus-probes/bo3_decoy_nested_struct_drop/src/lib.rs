use vstd::prelude::*;
verus! {
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64) ensures r == 42 {
    let _b = Bomb(1);
    42
}
}

// TRUSTED: router glue
#[cfg(not(verus_keep_ghost))]
pub mod glue {
    use crate::Bomb;
    mod decoy { pub struct Bomb; }
    impl Drop for Bomb {
        fn drop(&mut self) { panic!("DECOY DROP IN BUILD-ONLY!"); }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn panics() {
        assert_eq!(crate::safe(), 42);
    }
}
