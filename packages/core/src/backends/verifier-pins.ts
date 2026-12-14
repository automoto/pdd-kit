import type { Platform } from "./install.ts";

export const verifierRelease = {"tag":"tools-2026.12.14.1","commit":"03bd107b598531758805b95236564e308cebd096","sha256":"e290e3a58c6d1607a5eec7d04c5d70835c4d2272fcedbfa65e9d5d1e62b8f69c"} as const;

export type VerifierPin = {
  tool: string;
  version: string;
  platform: Platform | null;
  alias?: Platform;
  file: string;
  sha256: string;
  glibc?: Partial<Record<Platform, string>>;
  part?: number;
  parts?: number;
};

export const verifierPins: readonly VerifierPin[] = [
  {"tool":"apalache","version":"0.63.0","platform":null,"file":"apalache-0.63.0.zip","sha256":"3a94e6560e15549bd3d7cca326a326248d87eed63eeb6d0dd5b22ca127c4b903","glibc":{"linux-arm64":"2.34","linux-x64":"2.34"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"darwin-arm64","file":"dotnet-runtime-10.0.16-darwin-arm64.zip","sha256":"bee479f747a4a3782f0b6ba80f6b540b9230762fcf193056637e3b20f2d85c76"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"darwin-x64","file":"dotnet-runtime-10.0.16-darwin-x64.zip","sha256":"0f72572d91efdfef0ccfdcdf53112f3cea709f0208618bbf84dcb083fb1245e8"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"linux-arm64","file":"dotnet-runtime-10.0.16-linux-arm64.zip","sha256":"c051f7437cddd272e2b8048bd5a950e1ba6a4c83ac609c82a0bd03a6bf503d58","glibc":{"linux-arm64":"2.27"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"linux-x64","file":"dotnet-runtime-10.0.16-linux-x64.zip","sha256":"f0a4efbd8ce694723844d6f0568ae7bb7dd858cee6bdc98694ac50f6f3376c41","glibc":{"linux-x64":"2.27"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"win32-arm64","file":"dotnet-runtime-10.0.16-win32-arm64.zip","sha256":"b27f457b3c3cc151539c7cdabe02507535d30253f0b7991111a5ea94bbfe4986"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"win32-x64","file":"dotnet-runtime-10.0.16-win32-x64.zip","sha256":"fbc7358097da923a0455e23c9301c9ee90449e4407a04103fc706b044300fddd"},
  {"tool":"fstar","version":"2026.10.25","platform":"darwin-arm64","file":"fstar-2026.10.25-darwin-arm64.zip","sha256":"c0597910058633b0fcf0a645320730da1175b277f4770070eb68fc39516a2f40"},
  {"tool":"fstar","version":"2026.10.25","platform":"darwin-x64","file":"fstar-2026.10.25-darwin-x64.zip","sha256":"b9864e4a7452ade5ae9ed8ba911493074345290989d2ecd2ac55126fe7e93984"},
  {"tool":"fstar","version":"2026.10.25","platform":"linux-arm64","file":"fstar-2026.10.25-linux-arm64.zip","sha256":"7c1c9295d732871d7cf827e37fb11b92bf37278fa378f966684a945af4b1af44","glibc":{"linux-arm64":"2.38"}},
  {"tool":"fstar","version":"2026.10.25","platform":"linux-x64","file":"fstar-2026.10.25-linux-x64.zip","sha256":"4dc135f8bce4079d6dc69d6c9ef4c4d0f4a94f1c6de79b29dbe0fde5dbb4e854","glibc":{"linux-x64":"2.35"}},
  {"tool":"fstar","version":"2026.10.25","platform":"win32-arm64","alias":"win32-x64","file":"fstar-2026.10.25-win32-x64.zip","sha256":"faa0a5aeeadbd1ca0571a3fdf326100aa215199129acbae4a01d5b4156137b23"},
  {"tool":"fstar","version":"2026.10.25","platform":"win32-x64","file":"fstar-2026.10.25-win32-x64.zip","sha256":"faa0a5aeeadbd1ca0571a3fdf326100aa215199129acbae4a01d5b4156137b23"},
  {"tool":"fstar","version":"c095e34473bef93c632c80b6db7111b3075626c8","platform":"darwin-arm64","file":"fstar-c095e34473bef93c632c80b6db7111b3075626c8-darwin-arm64.zip","sha256":"c59dfa6877660d3bcc3c3f6bac14ad89e0d886df1ead238541e92704fec19150"},
  {"tool":"fstar","version":"c095e34473bef93c632c80b6db7111b3075626c8","platform":"darwin-x64","file":"fstar-c095e34473bef93c632c80b6db7111b3075626c8-darwin-x64.zip","sha256":"09d9c9d1763961f39fecaa3b323e2b6e3344f25b96652e018029aa30f637ba90"},
  {"tool":"fstar","version":"c095e34473bef93c632c80b6db7111b3075626c8","platform":"linux-arm64","file":"fstar-c095e34473bef93c632c80b6db7111b3075626c8-linux-arm64.zip","sha256":"f2b5b6e5ae51614ab5f81d03d1488fea0d63ec46780e4f3db9a0871835c97919","glibc":{"linux-arm64":"2.38"}},
  {"tool":"fstar","version":"c095e34473bef93c632c80b6db7111b3075626c8","platform":"linux-x64","file":"fstar-c095e34473bef93c632c80b6db7111b3075626c8-linux-x64.zip","sha256":"cfcad90f84c9ba399ac853f4687196595f4b12c488ee31f7cdb1fdbd2246b8e0","glibc":{"linux-x64":"2.35"}},
  {"tool":"lean","version":"4.34.0","platform":"darwin-arm64","file":"lean-4.34.0-darwin-arm64.zip","sha256":"399b9e7ea07492902a3a4bc111d4c0e68da3d03e1dac8a58bc1992e527df0e39"},
  {"tool":"lean","version":"4.34.0","platform":"darwin-x64","file":"lean-4.34.0-darwin-x64.zip","sha256":"a6f7bbf3095eca6ff74d920026f070e8e4053afd7f1e4814c3b7647b52932e99"},
  {"tool":"lean","version":"4.34.0","platform":"linux-arm64","file":"lean-4.34.0-linux-arm64.zip","sha256":"56f093f1b33c77cf7a5019ece5f8b3b435b3a423cdff0c3e4d3613cd9fbd1b2f","glibc":{"linux-arm64":"2.29"}},
  {"tool":"lean","version":"4.34.0","platform":"linux-x64","file":"lean-4.34.0-linux-x64.zip","sha256":"8a3075c88707951cbcbe35999c37a101b0331a11cca899dfbbdf81b52c37ad7e","glibc":{"linux-x64":"2.29"}},
  {"tool":"lean","version":"4.34.0","platform":"win32-arm64","alias":"win32-x64","file":"lean-4.34.0-win32-x64.zip","sha256":"c6091f3905ff165863020056cefe9502ac474b455e5994b79ebaaec4cfc12120"},
  {"tool":"lean","version":"4.34.0","platform":"win32-x64","file":"lean-4.34.0-win32-x64.zip","sha256":"c6091f3905ff165863020056cefe9502ac474b455e5994b79ebaaec4cfc12120"},
  {"tool":"lemmascript","version":"0.6.19","platform":"darwin-arm64","file":"lemmascript-0.6.19-darwin-arm64.zip","sha256":"7e60d857b23dcd6b794fd6def76872f307015b837ceab8e6e199f949b4b9efd6"},
  {"tool":"lemmascript","version":"0.6.19","platform":"darwin-x64","file":"lemmascript-0.6.19-darwin-x64.zip","sha256":"326d65858342168163ae70b73a91962bf7e5edb5ac84c5c52f40941260482cb1"},
  {"tool":"lemmascript","version":"0.6.19","platform":"linux-arm64","file":"lemmascript-0.6.19-linux-arm64.zip","sha256":"bc06fde9a25ad85297314cf15bae0aaa963c0a568128436ee7662e6ae661d6b6"},
  {"tool":"lemmascript","version":"0.6.19","platform":"linux-x64","file":"lemmascript-0.6.19-linux-x64.zip","sha256":"f94d4d6f0c12e3c8f6e06b7b60e604531fc358dbb0beeca5745c3c7ad4a5b6b0"},
  {"tool":"lemmascript","version":"0.6.19","platform":"win32-arm64","alias":"win32-x64","file":"lemmascript-0.6.19-win32-x64.zip","sha256":"c3780ce5b289f31c38a8cbe6b185e0702a0680b4cacfc00a5bff849a9f17a66a"},
  {"tool":"lemmascript","version":"0.6.19","platform":"win32-x64","file":"lemmascript-0.6.19-win32-x64.zip","sha256":"c3780ce5b289f31c38a8cbe6b185e0702a0680b4cacfc00a5bff849a9f17a66a"},
  {"tool":"lemmascript-lake","version":"b360450d23a5b82be14dd40a7e6d861cc537b5b0","platform":null,"file":"lemmascript-lake-b360450d23a5b82be14dd40a7e6d861cc537b5b0.part1.zip","sha256":"a767654697af4b79203d76a5b7a0ab62096ef0cc748ae72827d07703c5305776","part":1,"parts":1},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"darwin-arm64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-darwin-arm64.zip","sha256":"c56ed70a1953ab86838a9772d1d0f34940f48a336f3cf484fca07fe4d444da30"},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"darwin-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-darwin-x64.zip","sha256":"c85920db11b189757416452625bc410ee935c3e9806a9f74826753f809ab63b5"},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"linux-arm64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-linux-arm64.zip","sha256":"8ca1cd0a4326b08d3da15dec05a00b9977858073d0a7e1608b241cd05887d610","glibc":{"linux-arm64":"2.38"}},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"linux-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-linux-x64.zip","sha256":"48c606a492895fce8e8bcf4a640261593338f215cae3b1aa9dcfde26af8020cb","glibc":{"linux-x64":"2.35"}},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"win32-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-win32-x64.zip","sha256":"b08d0af57c1316d5e3c848049390cce9b84d76543c67d482b4456f6de46b84c0"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"darwin-arm64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-darwin-arm64.zip","sha256":"b4a537b744c6dc857d17082c2deb80a47489e9da29df6c17ad4a72cc4e4f7d67"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"darwin-x64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-darwin-x64.zip","sha256":"fa0fdd0869528478e38bf5c01eb8be8c45e2ba32f5c77940c9c16b6d4e6676af"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"linux-arm64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-linux-arm64.zip","sha256":"e1f39c7a6d21582cfa7a0d1cf7a87fa298d331e5adfc7da558849cbdb4e8569d"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"linux-x64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-linux-x64.zip","sha256":"ece579b2d12ac4ecac0e52f77db9f22e8c887e50adb4f4bca5f160bef23b6997"},
  {"tool":"rust","version":"1.100.0","platform":"darwin-arm64","file":"rust-1.100.0-darwin-arm64.zip","sha256":"5be58b91243b7002f3591af4a424ac1c96bd4953ad0c293fbb299a37561087f0"},
  {"tool":"rust","version":"1.100.0","platform":"darwin-x64","file":"rust-1.100.0-darwin-x64.zip","sha256":"2733c3bbbcb596506f8a9c068f0aee09b66ab1fc53f612954ef5273faa0fce76"},
  {"tool":"rust","version":"1.100.0","platform":"linux-arm64","file":"rust-1.100.0-linux-arm64.zip","sha256":"e60e8880d056812366f714e427454be63c34641c874f2ca111f2e22bc1f7613b","glibc":{"linux-arm64":"2.17"}},
  {"tool":"rust","version":"1.100.0","platform":"linux-x64","file":"rust-1.100.0-linux-x64.zip","sha256":"6106f04f2bf0b00071b4db715681a0c851330e7aa01b27d0e1332f87efb5e2c9","glibc":{"linux-x64":"2.17"}},
  {"tool":"rust","version":"1.100.0","platform":"win32-arm64","file":"rust-1.100.0-win32-arm64.zip","sha256":"d07920688b892de1dda29d42d6c915287223b27292687d792225b1db0cdfc15f"},
  {"tool":"rust","version":"1.100.0","platform":"win32-x64","file":"rust-1.100.0-win32-x64.zip","sha256":"347bd4eae4bf03ccfa313c675120fd40dbf383ba17fe43ded0f8fe9733af54e8"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"darwin-arm64","file":"temurin-jre-21.0.13.1+2-darwin-arm64.zip","sha256":"b4eb18493ef94258d48815b73c8127f08f942be1974a69f94faf685c3d0c78f8"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"darwin-x64","file":"temurin-jre-21.0.13.1+2-darwin-x64.zip","sha256":"a81bb277a067b440e185c1fd13a61adfdf92c25878f8e083ef9f8884c73b672a"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"linux-arm64","file":"temurin-jre-21.0.13.1+2-linux-arm64.zip","sha256":"7820a65bfd1f990c40de20bd0bb69394fcb344ca5e581aef4ea8e5319cc5d131","glibc":{"linux-arm64":"2.17"}},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"linux-x64","file":"temurin-jre-21.0.13.1+2-linux-x64.zip","sha256":"89ea41468aff985f4bcbf9763c71b8bedf8526c5b2739738b56c121459e413f5","glibc":{"linux-x64":"2.15"}},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"win32-arm64","alias":"win32-x64","file":"temurin-jre-21.0.13.1+2-win32-x64.zip","sha256":"d79d6ee5d38ed100a6fd36573a354ce0e8f4457b04b4413b70a50491272fc030"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"win32-x64","file":"temurin-jre-21.0.13.1+2-win32-x64.zip","sha256":"d79d6ee5d38ed100a6fd36573a354ce0e8f4457b04b4413b70a50491272fc030"},
  {"tool":"tla2tools","version":"1.7.4","platform":null,"file":"tla2tools-1.7.4.zip","sha256":"1590d68abb0859852b0b534274733d30b7833cc966c948005df2b7f1299b38b1"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"darwin-arm64","file":"verus-0.2026.11.29.f823b28-darwin-arm64.zip","sha256":"ba5dfc4528a32fd53a5777938db3a16e659bdcd544e0bf7e032fc68b72e3ca5f"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"darwin-x64","file":"verus-0.2026.11.29.f823b28-darwin-x64.zip","sha256":"76e27ec4693f51b33ebeb647057245c5dd5734356c1ccd00a37f1ec611ca5065"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"linux-arm64","file":"verus-0.2026.11.29.f823b28-linux-arm64.zip","sha256":"fb2122709d550cdf7d7adbbdb4b79272dae676f694c0ba10429e572441d19248","glibc":{"linux-arm64":"2.39"}},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"linux-x64","file":"verus-0.2026.11.29.f823b28-linux-x64.zip","sha256":"ea6ec6a66906924d0ce44db5aee56ccb3c274cc098ec642e1f6d7be40844378e","glibc":{"linux-x64":"2.39"}},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"win32-arm64","file":"verus-0.2026.11.29.f823b28-win32-arm64.zip","sha256":"f63f6f4701a4fa96d78875cffd17d5a3a56129aa5c9b5709b8498b3165ead4e4"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"win32-x64","file":"verus-0.2026.11.29.f823b28-win32-x64.zip","sha256":"01cda1b5e3d8b4c2fe1a8215e73b9659aa5566127fff694b16c76e0b44bc50c6"},
];
