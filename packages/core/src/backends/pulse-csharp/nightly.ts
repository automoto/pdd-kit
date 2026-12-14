export const palcsNightly = {
    commit: "c095e34473bef93c632c80b6db7111b3075626c8",
    tag: "nightly-2026-12-10",
    z3: "5.3.0",
    karamel: "b661e7f4e34ce1d28afe89391c275e687afd1e14",
    artifacts: {
        "linux-x64": { file: "fstar-Linux-x86_64.tar.gz", sha256: "8a9455600dfbc3b39a6c60ecae6f742fcff2ebfd489d8be1f8799974f006a00c" },
        "linux-arm64": { file: "fstar-Linux-aarch64.tar.gz", sha256: "850415afd92be947f805001584234853d19a8dffd15e55767f8d8ef7fa213d92" },
        "darwin-arm64": {
            file: "fstar-Darwin-arm64.tar.gz",
            sha256: "042570a61d57fb80ec623701781b6278576736946d1f62cfbfa03ffb29c8229f",
            bundledZ3Sha256: "bbdc878cb2bc9858284f3be6279166e1fbe431dec9e81cfc03bade32e4a131ca",
        },
        "darwin-x64": { file: "fstar-Darwin-x86_64.tar.gz", sha256: "68f2afc76b3a120c2994bda924d881b444f04940533e8c7291487db8eb0e5dc1" },
    },
} as const;

export const palcsPulseCommit = "4b608feb6801cba3412ef6ff0fe33178c9a47b88";
