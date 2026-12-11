using System.IO;
using D =
    System.Diagnostics;
static class S
{
    [Lemma]
    [System.Diagnostics.Conditional("PAL")]
    public static void B() {}
    static async Task F()
    {
        using Stream s =
            File.OpenRead("x");
        await using var t = Open(PalLang.Name);
        using (var u = Open(PalLang.Name)) { }
    }
}
