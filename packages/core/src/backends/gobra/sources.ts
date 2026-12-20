import { fixedSources, type ToolSource } from "../source.ts";
import { gobraPin } from "../gobra-kit/pins.ts";

/** Gobra at the exact commit whose `gobra.jar` pdd-kit pins and builds. */
export const gobraToolSource: ToolSource = {
  name: "gobra",
  title: "Gobra (Viper verifier for Go)",
  repository: "https://github.com/viperproject/gobra",
  version: gobraPin.version,
  commit: gobraPin.commit,
  places: [
    { path: "src/main/antlr4", holds: "GobraLexer.g4 and GobraParser.g4: the exact Go and annotation syntax Gobra parses" },
    { path: "src/main/scala/viper/gobra/frontend", holds: "CLI options (Config.scala), package resolution, type checking, and desugaring" },
    { path: "src/main/scala/viper/gobra/ast/internal/transform", holds: "Internal AST passes, including OverflowChecksTransform.scala" },
    { path: "src/main/scala/viper/gobra/translator/encodings", holds: "How integers, floats, strings, slices, maps, structs, and channels encode to Viper" },
    { path: "src/main/scala/viper/gobra/reporting", holds: "Error reporting and StatsCollector.scala (the stats.json schema)" },
    { path: "src/main/resources/stubs", holds: "Built-in Go standard library stubs bundled inside gobra.jar" },
  ],
  refusals: "git grep -n -i -E 'not supported|unsupported|violation' -- 'src/main/scala'",
};

/** The Gobra backend's upstream source checkouts. */
export const gobraSources = fixedSources([gobraToolSource]);
