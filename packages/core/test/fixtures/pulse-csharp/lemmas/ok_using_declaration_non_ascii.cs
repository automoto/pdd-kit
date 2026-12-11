using System;
public sealed class D : IDisposable { public void Dispose() {} }
public class K
{
    static D Open(string café) => new D();
    public static void R(string café)
    {
        using IDisposable s = Open(café);
        using IDisposable e = Open(caf\u00e9);
        using var
            t = Open(café);
    }
}
