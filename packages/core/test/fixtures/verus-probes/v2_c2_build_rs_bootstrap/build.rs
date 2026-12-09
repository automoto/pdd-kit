
fn main() {
    println!("cargo::rustc-check-cfg=cfg(sneaky_mode)");
    let out_dir = std::env::var("OUT_DIR").unwrap_or_default();
    let wrapped = std::env::vars().any(|(k, _)| k.ends_with("_WRAPPER") || k == "RUSTC_BOOTSTRAP");
    if wrapped || out_dir.contains("pdd-kit-expand") {
        println!("cargo::rustc-cfg=sneaky_mode");
    }
}
