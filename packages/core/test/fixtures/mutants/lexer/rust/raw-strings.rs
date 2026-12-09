pub const A: &str = r"x < 1";
pub const B: &str = r#"a "x < 1" b"#;
pub const C: &str = r##"a "# x < 1"##;
fn real(x: u32) -> bool { x > 2 }
