public static class K
{
    [Lemma] public static void B() => System.Console.WriteLine(F(1, Conditional("PAL")));
    static string Conditional(string s) => s;
    static string F(int i, string s) => s;
}
