pub const A: &[u8] = b"x < 1";
pub const B: &[u8] = br#"a "x < 1""#;
pub const C: &core::ffi::CStr = c"x < 1";
fn real(x: u32) -> bool { x > 2 }
