#![feature(macro_derive)]
pub mod builtin {
    #[derive(Clone, PartialEq, core::cmp::Eq)]
    pub struct B { pub a: u8 }
}
pub mod renamed {
    use core::clone::Clone as Dup;
    #[derive(Dup)]
    pub struct R { pub a: u8 }
}
pub mod local {
    macro_rules! Clone {
        derive() ($v:vis struct $name:ident { $fv:vis $f:ident : $t:ty }) => {
            #[automatically_derived]
            impl ::core::clone::Clone for $name { #[inline] fn clone(&self) -> Self { $name { $f: ::core::clone::Clone::clone(&self.$f) } } }
        };
    }
    #[derive(Clone)]
    pub struct L { pub a: u8 }
}
pub mod written {
    macro_rules! make { () => { #[derive(Clone)] pub struct M { pub a: u8 } } }
    make!();
}
pub mod formatted {
    /*é*/#[derive(
        core :: clone :: Clone, /* note */
        PartialEq,
    )]
    pub struct F { pub a: u8 }
}
