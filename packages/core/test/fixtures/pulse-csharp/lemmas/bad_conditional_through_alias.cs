using D = System.Diagnostics;
public static class K
{
    [Lemma, D.Conditional("PAL")]
    public static void M() {}
}
