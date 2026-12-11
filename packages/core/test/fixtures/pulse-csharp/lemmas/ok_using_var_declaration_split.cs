public class C
{
    public static void M()
    {
        using var
            stream = new System.IO.MemoryStream();
        using var other = new System.IO.MemoryStream();
    }
}
