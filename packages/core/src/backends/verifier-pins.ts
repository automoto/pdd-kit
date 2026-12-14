import type { Platform } from "./install.ts";

export const verifierRelease = {"tag":"tools-2026.12.14","commit":"fba8eff682f900a683a7152a05993ecb4746a0b6","sha256":"49c433208a0b4cbd519f6232cf3041b1de684db58f0ea7541c4379407093b40c"} as const;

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
  {"tool":"apalache","version":"0.63.0","platform":null,"file":"apalache-0.63.0.zip","sha256":"4efffba5fc91a54141e7f64985a3f027da9049ed6e4d94347c5461a2155991bd","glibc":{"linux-arm64":"2.34","linux-x64":"2.34"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"darwin-arm64","file":"dotnet-runtime-10.0.16-darwin-arm64.zip","sha256":"9decd856e620396b50c5f882a76b45ba6c5e3dafdeca8eefe95963e49c09e1b4"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"darwin-x64","file":"dotnet-runtime-10.0.16-darwin-x64.zip","sha256":"ba626d5b5ce371b0d8142e2f18aafbdcdd7d37f4982a0553c3cce1fe9f3ccb77"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"linux-arm64","file":"dotnet-runtime-10.0.16-linux-arm64.zip","sha256":"0f5d17643223dca0b97d6ec64c07186f0fc2070de1e7bad774fdbf464f358d51","glibc":{"linux-arm64":"2.27"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"linux-x64","file":"dotnet-runtime-10.0.16-linux-x64.zip","sha256":"192a54ec964ec23a84d1d88d2cb80e58949832644a9caa9cc9b2a5301233acd1","glibc":{"linux-x64":"2.27"}},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"win32-arm64","file":"dotnet-runtime-10.0.16-win32-arm64.zip","sha256":"138aec564ffd4a393c478860e7495c79b28a55d60e926327ac9c0d200c50a474"},
  {"tool":"dotnet-runtime","version":"10.0.16","platform":"win32-x64","file":"dotnet-runtime-10.0.16-win32-x64.zip","sha256":"4d6e913ba945a785e493cb5e4ec9a92aec9aba419c697f48dc14ae3b60b4a953"},
  {"tool":"fstar","version":"2026.10.25","platform":"darwin-arm64","file":"fstar-2026.10.25-darwin-arm64.zip","sha256":"d5a20a60914a98ec32b83d8f3b6743eac3b8d074ba15cc65ad2dd1eec52a7588"},
  {"tool":"fstar","version":"2026.10.25","platform":"darwin-x64","file":"fstar-2026.10.25-darwin-x64.zip","sha256":"e11af094cb9d7cad9258700039101f7ec9bac9326fca595742b41cf888272682"},
  {"tool":"fstar","version":"2026.10.25","platform":"linux-arm64","file":"fstar-2026.10.25-linux-arm64.zip","sha256":"a3631f8250676c60decec8725be58c02515af48c683c4a6a93037bed20e2d840","glibc":{"linux-arm64":"2.38"}},
  {"tool":"fstar","version":"2026.10.25","platform":"linux-x64","file":"fstar-2026.10.25-linux-x64.zip","sha256":"12d1d9ae9d852b7f917a0dd034f4622e456d7ddc312e8eeee4dad29bc0443548","glibc":{"linux-x64":"2.35"}},
  {"tool":"fstar","version":"2026.10.25","platform":"win32-arm64","alias":"win32-x64","file":"fstar-2026.10.25-win32-x64.zip","sha256":"d2e143870faed932bb94c7b9b6d18fad09ee8571f073b3bf9404b8fb67f4b7b9"},
  {"tool":"fstar","version":"2026.10.25","platform":"win32-x64","file":"fstar-2026.10.25-win32-x64.zip","sha256":"d2e143870faed932bb94c7b9b6d18fad09ee8571f073b3bf9404b8fb67f4b7b9"},
  {"tool":"fstar","version":"b6b10e72d9cd42a56e5b09c25208de61119bf484","platform":"darwin-arm64","file":"fstar-b6b10e72d9cd42a56e5b09c25208de61119bf484-darwin-arm64.zip","sha256":"5f719f1f3bd39e8e815c7897d02d43eacd25934377750e1c597adbf3c8e82537"},
  {"tool":"fstar","version":"b6b10e72d9cd42a56e5b09c25208de61119bf484","platform":"darwin-x64","file":"fstar-b6b10e72d9cd42a56e5b09c25208de61119bf484-darwin-x64.zip","sha256":"e2ee1a0728e770d73aded4f1988f44d481cf0ac69daa22746684e41d069a60c7"},
  {"tool":"fstar","version":"b6b10e72d9cd42a56e5b09c25208de61119bf484","platform":"linux-arm64","file":"fstar-b6b10e72d9cd42a56e5b09c25208de61119bf484-linux-arm64.zip","sha256":"bb26028bb1265ce854c3c0c40b06e25f251a51f934ac3c2984cd0c215828f3fa","glibc":{"linux-arm64":"2.38"}},
  {"tool":"fstar","version":"b6b10e72d9cd42a56e5b09c25208de61119bf484","platform":"linux-x64","file":"fstar-b6b10e72d9cd42a56e5b09c25208de61119bf484-linux-x64.zip","sha256":"0e656b7ae3a3d49cc0d137043d2b5a1e30181bfef3b21f8e47465a8e44fabd94","glibc":{"linux-x64":"2.35"}},
  {"tool":"lean","version":"4.34.0","platform":"darwin-arm64","file":"lean-4.34.0-darwin-arm64.zip","sha256":"ab9c6d11e1406da83cace57a7ade7c368840bd6c27b912b49d0b27c86a80f83f"},
  {"tool":"lean","version":"4.34.0","platform":"darwin-x64","file":"lean-4.34.0-darwin-x64.zip","sha256":"5d327f310a793015253189b65e18ef4bc7fd612ab97e4c074a8bc843cc7f450b"},
  {"tool":"lean","version":"4.34.0","platform":"linux-arm64","file":"lean-4.34.0-linux-arm64.zip","sha256":"c72d57378c017e380fa1ded1a76115a4fff2f7d13c962482083b89df85ae140a","glibc":{"linux-arm64":"2.29"}},
  {"tool":"lean","version":"4.34.0","platform":"linux-x64","file":"lean-4.34.0-linux-x64.zip","sha256":"0361043a28c1ab5820829fe19b4eb4207d71c956a3b1eb67e06881983194b9b2","glibc":{"linux-x64":"2.29"}},
  {"tool":"lean","version":"4.34.0","platform":"win32-arm64","alias":"win32-x64","file":"lean-4.34.0-win32-x64.zip","sha256":"54e499fcd8941079960ead8ef6a06f7c284076e93d51bc6aec1e3639b1e27384"},
  {"tool":"lean","version":"4.34.0","platform":"win32-x64","file":"lean-4.34.0-win32-x64.zip","sha256":"54e499fcd8941079960ead8ef6a06f7c284076e93d51bc6aec1e3639b1e27384"},
  {"tool":"lemmascript","version":"0.6.19","platform":"darwin-arm64","file":"lemmascript-0.6.19-darwin-arm64.zip","sha256":"7cc384f728a8b1575c38bb0c4e0238442b66fb5c3132a291dab20f5957369f7a"},
  {"tool":"lemmascript","version":"0.6.19","platform":"darwin-x64","file":"lemmascript-0.6.19-darwin-x64.zip","sha256":"bde34f1b1197179e6b47d64211ed803219747d0cbf1a73c8fbf0b777c38b6759"},
  {"tool":"lemmascript","version":"0.6.19","platform":"linux-arm64","file":"lemmascript-0.6.19-linux-arm64.zip","sha256":"778faa31afca03171157d1884e70d29fae5f724e9b452ca0be0e88ee8eb77687"},
  {"tool":"lemmascript","version":"0.6.19","platform":"linux-x64","file":"lemmascript-0.6.19-linux-x64.zip","sha256":"93349b7c1ecca0929c191b6f7ab65f5e4e47f64d2a235568019f2fa77146a3d0"},
  {"tool":"lemmascript","version":"0.6.19","platform":"win32-arm64","alias":"win32-x64","file":"lemmascript-0.6.19-win32-x64.zip","sha256":"6e777b08a92e6d1ed282b5b00a4c83aea356c69a47cedec88e9b6fe8d686fd27"},
  {"tool":"lemmascript","version":"0.6.19","platform":"win32-x64","file":"lemmascript-0.6.19-win32-x64.zip","sha256":"6e777b08a92e6d1ed282b5b00a4c83aea356c69a47cedec88e9b6fe8d686fd27"},
  {"tool":"lemmascript-lake","version":"b360450d23a5b82be14dd40a7e6d861cc537b5b0","platform":null,"file":"lemmascript-lake-b360450d23a5b82be14dd40a7e6d861cc537b5b0.part1.zip","sha256":"25f8a96bc5ce5330eb4a752a8559be06a446cf0ace7aa664973fddf756a0bf8c","part":1,"parts":1},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"darwin-arm64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-darwin-arm64.zip","sha256":"747a3e0a7f885f3a73fdeb315ef490f264b5d6cf8b8e31466bb7528534c3f270"},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"darwin-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-darwin-x64.zip","sha256":"77d0a080dbadbcf09864387bcc642bf70a15bc632a5bbb68115d8f96398f0d07"},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"linux-arm64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-linux-arm64.zip","sha256":"c2950f905211c62045f5896325f50e6938aba8bf5398ceda910f249e00d08893","glibc":{"linux-arm64":"2.38"}},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"linux-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-linux-x64.zip","sha256":"56cfe9c776c06e849d397be386d76b7820cf802f6396727f1e301cd2fbc335da","glibc":{"linux-x64":"2.35"}},
  {"tool":"pal","version":"5bff9b42a0fce69d8b991746b64f40ce8830725f","platform":"win32-x64","file":"pal-5bff9b42a0fce69d8b991746b64f40ce8830725f-win32-x64.zip","sha256":"9462f18c3b7c5495c805a3370e0880a3f906263604a854db7c438c61e3c12ebb"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"darwin-arm64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-darwin-arm64.zip","sha256":"02b0e7072f4bb7524cd1ba77f330a513982b5b9783d0ee70702e0635746bad9f"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"darwin-x64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-darwin-x64.zip","sha256":"5b5405242c3f028eb10062e3b75ff363967e26e7249c1c99d4be0036b9a38d4c"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"linux-arm64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-linux-arm64.zip","sha256":"39bef909242b39d059ba3761963befa3285c3defc5e97a3f3204ed7b89f916a1"},
  {"tool":"pal-csharp","version":"b569258c78f65366a5591f75f82b558d6f3f52db","platform":"linux-x64","file":"pal-csharp-b569258c78f65366a5591f75f82b558d6f3f52db-linux-x64.zip","sha256":"00f79dc1ae3db0dcc54381967d1e5ac4c8e469ce631f97cb816755c8a9cd73fa"},
  {"tool":"rust","version":"1.100.0","platform":"darwin-arm64","file":"rust-1.100.0-darwin-arm64.zip","sha256":"0efe72379a2be6311e8039e324b71611254463afa39ed0d3f5e2023333023c5e"},
  {"tool":"rust","version":"1.100.0","platform":"darwin-x64","file":"rust-1.100.0-darwin-x64.zip","sha256":"5433e6a8169074105294f056b412b5dc123407549d648f9fe174ccd4706d78b7"},
  {"tool":"rust","version":"1.100.0","platform":"linux-arm64","file":"rust-1.100.0-linux-arm64.zip","sha256":"7f6ca1ae26d2ea78c9f5e641247875b47d8e43823fd5c4f365e6b6585d93418e","glibc":{"linux-arm64":"2.17"}},
  {"tool":"rust","version":"1.100.0","platform":"linux-x64","file":"rust-1.100.0-linux-x64.zip","sha256":"66fafa37ff2d24a1608c9b975e874b3d91bfc92269f0b68b6e843c385be14cbc","glibc":{"linux-x64":"2.17"}},
  {"tool":"rust","version":"1.100.0","platform":"win32-arm64","file":"rust-1.100.0-win32-arm64.zip","sha256":"400307745a4e130cab57a0a025d3f7ffbcd620a5858d2a367da2dad2bf1cb1e2"},
  {"tool":"rust","version":"1.100.0","platform":"win32-x64","file":"rust-1.100.0-win32-x64.zip","sha256":"e31cf4844dc7603334498380e65bf7297c4ce2981adad0e09ee6cd3fdb340331"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"darwin-arm64","file":"temurin-jre-21.0.13.1+2-darwin-arm64.zip","sha256":"5290fd09fc61bc29666dcc51b62a398087be34fca0b02264c20e0344dea7684a"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"darwin-x64","file":"temurin-jre-21.0.13.1+2-darwin-x64.zip","sha256":"9f6240dffddf5e4e009a6236571c03020cc0d926faafa27b1bfa49f3b9d84244"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"linux-arm64","file":"temurin-jre-21.0.13.1+2-linux-arm64.zip","sha256":"3720a510d69ea71579aef3888bf4a31675ba3218fae3d2385e7b4439829e0316","glibc":{"linux-arm64":"2.17"}},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"linux-x64","file":"temurin-jre-21.0.13.1+2-linux-x64.zip","sha256":"366385876f31e88a99f614e38ff6d43873117c7e5377786c4b750a88f94241c4","glibc":{"linux-x64":"2.15"}},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"win32-arm64","alias":"win32-x64","file":"temurin-jre-21.0.13.1+2-win32-x64.zip","sha256":"18a1c8633d1cc49f46d38b9656068a6b65d0a8e470e2cc7bfac63057b47ebb7f"},
  {"tool":"temurin-jre","version":"21.0.13.1+2","platform":"win32-x64","file":"temurin-jre-21.0.13.1+2-win32-x64.zip","sha256":"18a1c8633d1cc49f46d38b9656068a6b65d0a8e470e2cc7bfac63057b47ebb7f"},
  {"tool":"tla2tools","version":"1.7.4","platform":null,"file":"tla2tools-1.7.4.zip","sha256":"79110db66176337520888966d6d9a859af77ee705fd5c017c9448e59930e8166"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"darwin-arm64","file":"verus-0.2026.11.29.f823b28-darwin-arm64.zip","sha256":"31d2bcf234ea378ed44f9de44031af3300ba845fbe3349c318f878b62693fbb2"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"darwin-x64","file":"verus-0.2026.11.29.f823b28-darwin-x64.zip","sha256":"f5aade5fb658bcaa337337b96e97ca444106d4e35a169a46e21442c47b228cb3"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"linux-arm64","file":"verus-0.2026.11.29.f823b28-linux-arm64.zip","sha256":"0c8de50aa9a49dea76785031f978c1d4d86cdffbfe0080439c585d20c64020c7","glibc":{"linux-arm64":"2.39"}},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"linux-x64","file":"verus-0.2026.11.29.f823b28-linux-x64.zip","sha256":"9a1866cb3b7f70d69f0be8b5f5905bc319e0fe77ccb68a63a7b5a97ef2edf064","glibc":{"linux-x64":"2.39"}},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"win32-arm64","file":"verus-0.2026.11.29.f823b28-win32-arm64.zip","sha256":"fee9b350daeec1fb92608b4c332c07b625412bdc930b1946bb6fd8810d43f17a"},
  {"tool":"verus","version":"0.2026.11.29.f823b28","platform":"win32-x64","file":"verus-0.2026.11.29.f823b28-win32-x64.zip","sha256":"5756fffd8381d53174a12c59fe09f63f04c1b3803d5814af5d702106ff488a9b"},
];
