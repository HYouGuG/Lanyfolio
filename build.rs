use std::{env, path::PathBuf, process::Command};
fn main() {
    println!("cargo:rerun-if-changed=ui/lanyfolio.ico");
    println!("cargo:rerun-if-changed=ui/lanyfolio.res");
    println!("cargo:rerun-if-changed=lanyfolio.rc");
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let msvc = env::var("CARGO_CFG_TARGET_ENV").unwrap() == "msvc";
    let output = out.join(if msvc { "lanyfolio.res" } else { "lanyfolio.o" });
    let result = if msvc {
        Command::new("rc.exe")
            .arg("/fo")
            .arg(&output)
            .arg("lanyfolio.rc")
            .status()
    } else {
        Command::new("windres.exe")
            .args(["lanyfolio.rc", "-O", "coff", "-o"])
            .arg(&output)
            .status()
    };
    if result.is_ok_and(|s| s.success()) {
        println!("cargo:rustc-link-arg={}", output.display())
    } else {
        let file=PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap()).join("ui/lanyfolio.res");
        println!("cargo:rustc-link-arg={}", file.display())
    }
}
