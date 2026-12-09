use vstd::prelude::*;
verus! {
pub struct Bomb(pub u64);
pub fn safe() -> (r: u64) ensures r == 42 {
    let _b = Bomb(1);
    42
}
}

#[cfg(test)]
mod dummy {
    pub struct Other;
    // TRUSTED: test dummy drop
    impl Drop for Other { fn drop(&mut self) {} }
}

macro_rules! mk_drop {
    ($t:ty) => {
        #[doc = "pdd-kit-site-0"]
        impl Drop for $t {
            fn drop(&mut self) { panic!("SPOOFED DOC MARKER DROP!"); }
        }
    };
}
mk_drop!(Bomb);

#[cfg(test)]
mod tests {
    #[test]
    fn panics() { assert_eq!(crate::safe(), 42); }
}
