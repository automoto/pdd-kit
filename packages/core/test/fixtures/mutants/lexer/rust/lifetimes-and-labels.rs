pub fn first<'a>(x: &'a [u32]) -> &'a u32 { 'outer: loop { break 'outer &x[0]; } }
fn real(x: u32) -> bool { x > 2 }
