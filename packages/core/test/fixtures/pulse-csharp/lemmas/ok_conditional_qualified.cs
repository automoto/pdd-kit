using System.Diagnostics;
public static class K
{
    [Lemma, System.Diagnostics.Conditional("PAL")]
    public static void A() {}
    [global::System.Diagnostics.ConditionalAttribute("PAL")]
    [Lemma]
    public static void B() {}
    [method: Conditional("PAL")]
    [Lemma]
    public static void C() {}
    [Lemma,
     @Conditional("PAL")]
    public static void D() {}
}
