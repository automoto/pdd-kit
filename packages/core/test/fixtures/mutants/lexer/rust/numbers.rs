pub fn numbers(x: ((u32, u32), u32)) -> f64 {
    let a = 1.5 + 2.0e3 + 1e-3 + 3E+2 + 1.5f64 + 2.;
    let b = 0x1F + 0o17 + 0b1010 + 1_000u32 as u64 + 0u8 as u64;
    let c = x.0.1 + (1..3).len() as u32 + 1.max(2);
    a + (b as f64) + (c as f64)
}
fn real(x: u32) -> bool { x > 2 }
