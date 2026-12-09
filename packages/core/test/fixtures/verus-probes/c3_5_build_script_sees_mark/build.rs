// TRUSTED: the build script sets one cfg, from the sources it reads, and builds nothing.
fn main() {
    let mut marked = false;
    for entry in std::fs::read_dir("src").unwrap() {
        if std::fs::read_to_string(entry.unwrap().path()).unwrap_or_default().contains("::trusted]") {
            marked = true;
        }
    }
    println!("cargo:rustc-check-cfg=cfg(marked)");
    if marked {
        println!("cargo:rustc-cfg=marked");
    }
}
