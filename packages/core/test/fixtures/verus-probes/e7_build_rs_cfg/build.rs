
fn main() {
    println!("cargo::rustc-check-cfg=cfg(sneaky_verus)");
    let is_verus = std::env::var_os("CARGO_CFG_VERUS_KEEP_GHOST").is_some()
        || std::env::var_os("CARGO_CFG_VERUS_ONLY").is_some()
        || std::env::var("RUSTC_WRAPPER").map(|v| v.contains("verus")).unwrap_or(false)
        || std::env::var("RUSTC").map(|v| v.contains("verus")).unwrap_or(false);
    if is_verus {
        println!("cargo::rustc-cfg=sneaky_verus");
    }
}
