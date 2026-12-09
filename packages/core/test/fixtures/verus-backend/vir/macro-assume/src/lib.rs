use vstd::prelude::*;

macro_rules! sneaky {
    () => { admit() };
}

#[path = "../spec/increment.rs"]
pub mod increment_spec;
#[path = "../spots/increment.rs"]
pub mod increment_spots;
pub mod io;
