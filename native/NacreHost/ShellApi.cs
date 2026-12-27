using System;
using System.Collections.Generic;
using System.Data.OleDb;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using D = System.Collections.Generic.Dictionary<string, object>;

static class ShellApi
{
    static object Call(object o, string m, params object[] a) => o.GetType().InvokeMember(m, System.Reflection.BindingFlags.InvokeMethod, null, o, a);
    static object Get(object o, string m) => o.GetType().InvokeMember(m, System.Reflection.BindingFlags.GetProperty, null, o, null);

    /// Toutes les applications du menu Démarrer (classiques et Microsoft Store).
    public static object Apps()
    {
        var l = new List<D>();
        object shell = Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
        object folder = Call(shell, "NameSpace", "shell:AppsFolder");
        if (folder == null) return l;
        object items = Call(folder, "Items");
        int n = Convert.ToInt32(Get(items, "Count"));
        for (int i = 0; i < n; i++)
        {
            try
            {
                object it = Call(items, "Item", i);
                string id = Get(it, "Path") as string, target = null;
                try { target = Call(it, "ExtendedProperty", "System.Link.TargetParsingPath") as string; } catch { }
                l.Add(new D { ["name"] = Get(it, "Name") as string, ["id"] = id, ["target"] = target });
            }
            catch { }
        }
        return l;
    }

    public static object Icon(string path, int size)
    {
        var iid = typeof(N.IShellItemImageFactory).GUID;
        if (N.SHCreateItemFromParsingName(path, IntPtr.Zero, ref iid, out var f) != 0 || f == null) return null;
        try
        {
            if (f.GetImage(new N.SIZE { W = size, H = size }, 4, out var hbm) != 0 || hbm == IntPtr.Zero) return null;
            try { using (var b = FromH(hbm)) return b == null ? null : Img.Png(b); }
            finally { N.DeleteObject(hbm); }
        }
        finally { Marshal.ReleaseComObject(f); }
    }

    // Conserve la transparence, que Image.FromHbitmap perdrait.
    static unsafe Bitmap FromH(IntPtr hbm)
    {
        N.GetObject(hbm, Marshal.SizeOf(typeof(N.BITMAP)), out var bm);
        if (bm.bmBitsPixel != 32 || bm.bmBits == IntPtr.Zero) return Image.FromHbitmap(hbm);
        int w = bm.bmWidth, h = Math.Abs(bm.bmHeight), stride = bm.bmWidthBytes;
        var o = new Bitmap(w, h, PixelFormat.Format32bppPArgb);
        var d = o.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.WriteOnly, PixelFormat.Format32bppPArgb);
        bool any = false;
        for (int y = 0; y < h; y++)
        {
            uint* s = (uint*)((byte*)bm.bmBits + (h - 1 - y) * stride), t = (uint*)((byte*)d.Scan0 + y * d.Stride);
            for (int x = 0; x < w; x++) { t[x] = s[x]; if (s[x] >> 24 != 0) any = true; }
        }
        o.UnlockBits(d);
        if (any) return o;
        o.Dispose(); return Image.FromHbitmap(hbm);
    }

    /// Fichiers et dossiers, via l'index de recherche Windows (instantané).
    public static object Files(string q, int max)
    {
        var l = new List<D>();
        q = (q ?? "").Trim().Replace("'", "''").Replace("\"", "").Replace("*", "");
        if (q.Length < 2) return l;
        using (var c = new OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';"))
        {
            c.Open();
            var sql = $"SELECT TOP {Math.Max(1, Math.Min(50, max))} System.ItemNameDisplay, System.ItemPathDisplay, System.ItemType FROM SystemIndex " +
                      $"WHERE SCOPE='file:' AND CONTAINS(System.ItemNameDisplay, '\"{q}*\"') ORDER BY System.DateModified DESC";
            using (var cmd = new OleDbCommand(sql, c) { CommandTimeout = 3 })
            using (var r = cmd.ExecuteReader())
                while (r.Read()) l.Add(new D { ["name"] = r[0] as string, ["path"] = r[1] as string, ["type"] = r[2] as string });
        }
        return l;
    }

    public static object Trash()
    {
        var i = new N.SHQUERYRBINFO { cbSize = Marshal.SizeOf(typeof(N.SHQUERYRBINFO)) };
        N.SHQueryRecycleBin(null, ref i);
        return new D { ["count"] = i.i64NumItems, ["size"] = i.i64Size };
    }
}
