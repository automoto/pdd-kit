using PalLang;
using static PalLang.Pal;
using D = System.Diagnostics;
using var stream = Open(PalLang.Name);
[Lemma, D.Conditional("PAL")] public static void B() {}
